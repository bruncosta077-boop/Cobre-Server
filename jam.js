'use strict';

const { randomBytes, randomInt, randomUUID } = require('node:crypto');

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const roomLifetime = 4 * 60 * 60_000;
const hostTimeout = 75_000;
const guestTimeout = 3 * 60_000;
const maxQueue = 80;
const maxGuests = 16;
const idPattern = /^[a-f0-9-]{36}$/;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const trackId = (value, phone) => Number.isInteger(value) &&
  (phone ? value >= -0x80000000 && value < 0 : value >= 0 && value <= 0x7fffffff);
const label = (value) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120) : '';
const inviteCode = () => Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join('');

function createJam({ now, device, libraryOf, error }) {
  const rooms = new Map();
  const invitations = new Map();
  const hosts = new Map();
  const seats = new Map();
  const attempts = new Map();
  const fail = (status, code, message) => { throw error(status, code, message); };
  const ended = () => fail(410, 'jam_ended', 'A sessão Jam terminou. Peça um novo convite na TV.');

  function leave(room, token) {
    room.guests.delete(token);
    seats.delete(token);
  }

  function close(room) {
    rooms.delete(room.id);
    invitations.delete(room.code);
    hosts.delete(room.host);
    for (const token of room.guests.keys()) leave(room, token);
  }

  function active(room, time) {
    return room && time < room.expires && time - room.seen < hostTimeout &&
      libraryOf(device(room.host), room.library, room.grant) === room.library;
  }

  function sweep(time = now()) {
    for (const room of rooms.values()) {
      if (!active(room, time)) close(room);
      else for (const [token, guest] of room.guests) {
        if (time - guest.seen >= guestTimeout) leave(room, token);
      }
    }
    for (const [ip, bucket] of attempts) if (time >= bucket.until) attempts.delete(ip);
  }

  function getRoom(room) {
    if (!active(room, now())) {
      if (room) close(room);
      ended();
    }
    return room;
  }

  function view(room) {
    return { name: room.name, queue: room.queue, revision: room.revision, guests: room.guests.size };
  }

  function hostView(room) {
    return {
      ...view(room), id: room.id,
      code: room.code.slice(0, 4) + '-' + room.code.slice(4), expiresAt: room.expires, phone: room.phone,
      searches: [...room.guests.values()].flatMap((guest) =>
        guest.search && guest.results === null ? [{ id: guest.search.id, query: guest.search.query }] : []),
    };
  }

  function host(account, body) {
    const owner = device(account.did);
    if (owner?.type !== 'tv') fail(403, 'jam_tv_only', 'Abra o Jam no Cobre TV.');
    if (body.action === 'open') {
      sweep();
      if (typeof body.libraryId !== 'string' || libraryOf(owner, body.libraryId, body.grantId) !== body.libraryId) {
        fail(403, 'jam_library_required', 'Autorize a TV em uma biblioteca antes de abrir o Jam.');
      }
      const old = rooms.get(hosts.get(owner.id));
      if (old?.library === body.libraryId && old.grant === body.grantId) {
        old.seen = now();
        return hostView(old);
      }
      if (old) close(old);
      if (rooms.size >= 64) fail(429, 'jam_busy', 'O servidor atingiu o limite de sessões Jam.');
      let code = inviteCode();
      while (invitations.has(code)) code = inviteCode();
      const time = now();
      const room = { id: randomUUID(), code, host: owner.id, name: label(owner.name) || 'Cobre TV',
        library: body.libraryId, grant: body.grantId, phone: device(body.libraryId)?.type === 'mobile',
        revision: 0, nextGuest: 1, guests: new Map(),
        queue: [], seen: time, expires: time + roomLifetime };
      hosts.set(owner.id, room.id);
      rooms.set(room.id, room);
      invitations.set(code, room);
      return hostView(room);
    }

    const room = rooms.get(body.room);
    if (!room || room.host !== owner.id) ended();
    getRoom(room);
    room.seen = now();
    if (body.action === 'close') {
      close(room);
      return { closed: true };
    }
    if (body.action === 'sync') {
      if (Array.isArray(body.played)) {
        const played = new Set(body.played.slice(0, maxQueue));
        const upcoming = room.queue.filter((entry) => !played.has(entry.id));
        if (upcoming.length !== room.queue.length) {
          room.queue = upcoming;
          room.revision++;
        }
      }
      if (Array.isArray(body.answers)) {
        const byId = new Map([...room.guests.values()].map((g) => [g.search?.id, g]));
        for (const answer of body.answers.slice(0, maxGuests)) {
          const guest = byId.get(answer?.id);
          if (!guest || guest.results !== null || !Array.isArray(answer?.tracks)) continue;
          const found = new Map();
          for (const row of answer.tracks.slice(0, 20)) {
            const title = label(row?.title);
            if (trackId(row?.trackId, room.phone) && title) {
              found.set(row.trackId, { trackId: row.trackId, title, artist: label(row.artist), album: label(row.album) });
            }
          }
          guest.results = [...found.values()];
        }
      }
      return hostView(room);
    }
    if (!['remove', 'move'].includes(body.action) || typeof body.entry !== 'string' || !idPattern.test(body.entry)) {
      fail(400, 'jam_invalid', 'Ação da fila inválida.');
    }
    const index = room.queue.findIndex((entry) => entry.id === body.entry);
    if (index < 0) return hostView(room);
    if (body.action === 'remove') {
      room.queue.splice(index, 1);
      room.revision++;
    } else {
      if (body.direction !== -1 && body.direction !== 1) fail(400, 'jam_invalid', 'Direção inválida.');
      const next = index + body.direction;
      if (next >= 0 && next < room.queue.length) {
        [room.queue[index], room.queue[next]] = [room.queue[next], room.queue[index]];
        room.revision++;
      }
    }
    return hostView(room);
  }

  function join(ip, body) {
    const time = now();
    let bucket = attempts.get(ip);
    if (!bucket || time >= bucket.until) {
      if (attempts.size >= 4096) sweep(time);
      if (attempts.size >= 4096) fail(429, 'jam_join_limit', 'Aguarde um minuto antes de tentar novamente.');
      bucket = { count: 0, until: time + 60_000 };
      attempts.set(ip, bucket);
    }
    if (++bucket.count > 24) fail(429, 'jam_join_limit', 'Aguarde um minuto antes de tentar novamente.');
    const code = typeof body.code === 'string' && body.code.length <= 12 ? body.code.toUpperCase().replace(/[\s-]/g, '') : '';
    const room = getRoom(invitations.get(code));
    for (const [token, guest] of room.guests) if (time - guest.seen >= guestTimeout) leave(room, token);
    if (room.guests.size >= maxGuests) fail(409, 'jam_full', 'Esta sessão já está cheia.');
    const token = randomBytes(32).toString('base64url');
    const guest = { name: 'Convidado ' + room.nextGuest++, seen: time, search: null, results: [], lastSearch: null };
    room.guests.set(token, guest);
    seats.set(token, room);
    return { ...view(room), token };
  }

  function guest(header, body) {
    const token = /^Bearer (.*)$/.exec(header || '')?.[1] || '';
    if (!tokenPattern.test(token)) ended();
    const room = getRoom(seats.get(token));
    const guest = room.guests.get(token);
    const time = now();
    if (time - guest.seen >= guestTimeout) { leave(room, token); ended(); }
    guest.seen = time;
    if (body.action === 'leave') {
      leave(room, token);
      return { left: true };
    }
    if (body.action === 'sync') {
      const query = label(body.query).slice(0, 80);
      if (query.length < 2) {
        guest.search = null;
        guest.results = [];
      } else if (guest.search?.query !== query && (guest.lastSearch === null || time - guest.lastSearch >= 650)) {
        guest.search = { id: randomUUID(), query };
        guest.results = null;
        guest.lastSearch = time;
      }
      return { ...view(room), query: guest.search?.query || '', results: guest.results || [], searching: guest.results === null };
    }
    if (body.action !== 'add' || !trackId(body.trackId, room.phone)) fail(400, 'jam_invalid', 'Ação do convidado inválida.');
    const entry = guest.results?.find((result) => result.trackId === body.trackId);
    if (!entry) fail(409, 'jam_search_required', 'Busque novamente esta faixa antes de adicionar.');
    if (room.queue.some((item) => item.trackId === entry.trackId)) return view(room);
    if (room.queue.length >= maxQueue || room.queue.filter((item) => item.by === guest.name).length >= 8) {
      fail(409, 'jam_queue_limit', 'A fila atingiu o limite. Aguarde as próximas faixas.');
    }
    room.queue.push({ ...entry, id: randomUUID(), by: guest.name });
    room.revision++;
    return view(room);
  }

  return { host, join, guest, sweep };
}

module.exports = { createJam };
