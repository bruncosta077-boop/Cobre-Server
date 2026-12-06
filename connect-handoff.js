'use strict';
const { randomUUID } = require('node:crypto');

const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const activePhases = new Set(['offer', 'load', 'pause']);
const transferWindowMs = 45_000;
const historyWindowMs = 60_000;

function readQueue(input, hostId, phone) {
  const validTrack = phone ? (id) => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id) :
    (id) => Number.isInteger(id) && id >= 0 && id <= 2147483647;
  if (!input || input.hostId !== hostId || !Array.isArray(input.trackIds) ||
      !input.trackIds.length || input.trackIds.length > 1000 ||
      input.trackIds.some((id) => !validTrack(id)) ||
      !Number.isInteger(input.index) || input.index < 0 || input.index >= input.trackIds.length ||
      !Number.isInteger(input.positionMs) || input.positionMs < 0 || input.positionMs > 86400000 ||
      ![0, 1, 2].includes(input.repeatMode)) return null;
  return { hostId, trackIds: input.trackIds, index: input.index, positionMs: input.positionMs,
    repeatMode: input.repeatMode, shuffle: input.shuffle === true, playing: input.playing === true };
}

function createHandoffs({ now, device, libraryOf, session, error }) {
  const byDevice = new Map();

  function status(transfer) {
    if (activePhases.has(transfer.phase) && transfer.until <= now()) {
      transfer.phase = transfer.phase === 'pause' ? 'source_not_paused' : 'expired';
      delete transfer.queue;
    }
    return transfer.phase;
  }

  function finish(transfer, phase) {
    transfer.phase = phase;
    delete transfer.queue;
  }

  function permitted(transfer, requireOnline = false) {
    return [transfer.from, transfer.to].every((id) => {
      const participant = device(id);
      const state = session(id);
      const match = state?.libraryId === transfer.hostId ? state.grantId :
        id === transfer.to && state?.extraLibraryId === transfer.hostId ? state.extraGrantId : undefined;
      return participant?.user_id === transfer.owner &&
        (!requireOnline || state?.expiresAt > now()) && match !== undefined &&
        libraryOf(participant, transfer.hostId, match) === transfer.hostId;
    });
  }

  function start(account, from, to) {
    if (typeof from !== 'string' || typeof to !== 'string' || from === to ||
        !idPattern.test(from) || !idPattern.test(to) || ![from, to].includes(account.did)) {
      throw error(400, 'bad_handoff', 'Escolha outro aparelho para transferir a reprodução.');
    }
    if ([from, to].some((id) => device(id)?.user_id !== account.uid)) {
      throw error(404, 'not_found', 'Aparelho não encontrado.');
    }
    const hostId = session(from)?.libraryId;
    const phone = !!hostId && device(hostId)?.type === 'mobile';
    if (!hostId || !session(from)?.canSendQueue) {
      throw error(409, 'handoff_unavailable', 'Abra o Cobre nos dois aparelhos e conecte-os à mesma biblioteca.');
    }
    if (phone && session(to)?.expiresAt > now() && session(to)?.handoffVersion === 1) {
      throw error(409, 'handoff_requires_phone_queue', 'Atualize o aparelho de destino para receber filas da biblioteca do celular. A transferência pela biblioteca do computador ainda funciona.');
    }
    if ((phone && [from, to].some((id) => session(id)?.handoffVersion !== 2)) ||
        !permitted({ from, to, owner: account.uid, hostId }, true)) {
      throw error(409, 'handoff_unavailable', 'Abra o Cobre nos dois aparelhos e conecte-os à mesma biblioteca.');
    }
    for (const id of [from, to]) {
      const previous = byDevice.get(id);
      if (previous && activePhases.has(status(previous))) {
        throw error(409, 'handoff_pending', 'Já existe uma transferência em andamento.');
      }
    }
    const transfer = { id: randomUUID(), from, to, hostId, phone, owner: account.uid, phase: 'offer', until: now() + transferWindowMs };
    byDevice.set(from, transfer);
    byDevice.set(to, transfer);
    return { id: transfer.id };
  }

  function exchange(account, ack) {
    const transfer = byDevice.get(account.did);
    if (!transfer || transfer.owner !== account.uid || !activePhases.has(status(transfer))) return null;
    const { id, from, to, hostId } = transfer;
    if (!permitted(transfer)) {
      finish(transfer, transfer.phase === 'pause' ? 'source_not_paused' : 'unavailable');
      return null;
    }
    const expected = transfer.phase === 'load' ? to : from;
    const phase = transfer.phase;
    if (expected === account.did && ack?.id === id && ack.phase === phase) {
      if (phase === 'offer') {
        transfer.queue = readQueue(ack.queue, hostId, transfer.phone);
        if (transfer.queue) transfer.phase = 'load';
        else finish(transfer, 'unavailable');
      } else if (phase === 'load') {
        if (ack.result !== 'applied') finish(transfer, 'unavailable');
        else if (!transfer.queue.playing) finish(transfer, 'applied');
        else transfer.phase = 'pause';
      } else {
        finish(transfer, ack.result === 'applied' ? 'applied' : 'source_not_paused');
      }
      return null;
    }
    if (expected !== account.did) return null;
    return { id, phase, hostId, ...(phase === 'offer' ? {} : { queue: transfer.queue }),
      remainingMs: transfer.until - now() };
  }

  function view(id, current) {
    if (id !== current) return undefined;
    const transfer = byDevice.get(id);
    return transfer && { id: transfer.id, status: status(transfer) };
  }

  function sweep() {
    for (const [id, transfer] of byDevice) {
      if (transfer.until + historyWindowMs <= now()) byDevice.delete(id);
      else status(transfer);
    }
  }
  return { start, exchange, view, sweep };
}

module.exports = { createHandoffs, idPattern };
