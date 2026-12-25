'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { rootCertificates } = require('node:tls');
const { randomUUID, X509Certificate } = require('node:crypto');
const { createServer } = require('../server');

test('the approved TV can receive the phone queue, host a Jam and accept remote commands', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'cobre-phone-connect-'));
  const server = createServer({ dataDir: folder });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    server.close_db();
    rmSync(folder, { recursive: true, force: true });
  });
  async function call(route, body, token, method = 'POST') {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/v1/' + route, {
      method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: JSON.stringify(body),
    });
    return [response.status, await response.json()];
  }
  const credentials = { email: 'share@cobre.test', password: 'senha-isolada-do-teste' };
  const [, phone] = await call('register', { ...credentials, device: { type: 'mobile', name: 'Celular' } });
  const [, tv] = await call('login', { ...credentials, device: { type: 'tv', name: 'TV' } });
  const [, other] = await call('login', { ...credentials, device: { type: 'tv', name: 'Outra TV' } });
  const [, pc] = await call('login', { ...credentials, device: { type: 'desktop', name: 'PC' } });
  const host = phone.device.id;
  const instance = randomUUID();
  assert.equal((await call('mobile-library', { instance, targetId: tv.device.id, host: '192.168.0.5',
    port: 19000, token: 'a'.repeat(64), cert: new X509Certificate(rootCertificates[0]).raw.toString('base64') },
  phone.accessToken, 'PUT'))[0], 200);
  const queue = { hostId: host, trackIds: Array.from({ length: 1000 }, (_, i) => i.toString(16).padStart(64, '0')), index: 0, positionMs: 12_345, repeatMode: 0, playing: true, shuffle: false };
  const track = { title: 'Faixa', artist: 'Artista', playing: true, durationSeconds: 180, positionSeconds: 12 };
  const poll = (d, extra = {}) => call('connect/receiver', { libraryId: host, grantId: instance, handoffVersion: 2,
    ...(d === tv && { mobileControllerVersion: 1 }), ...extra }, d.accessToken);
  const transfer = (dest) => call('connect/handoff', { from: host, to: dest.device.id }, phone.accessToken);
  await poll(phone, { canSendQueue: true, nowPlaying: track });
  await poll(other);
  assert.equal((await transfer(other))[0], 409);
  await call('presence', { meta: { desktopHostActive: true } }, pc.accessToken);
  const requests = 'hosts/' + pc.device.id + '/access-requests';
  const [, pending] = await call(requests, { scopes: ['library.read', 'stream'] }, tv.accessToken);
  await call(requests + '/' + pending.requestId + '/approve', {}, pc.accessToken);
  const [, grant] = await call(requests + '/' + pending.requestId, undefined, tv.accessToken, 'GET');
  assert.ok(grant.grantId);
  const desktopPrimary = { handoffVersion: 1, phoneHandoffVersion: 2, libraryId: pc.device.id, grantId: grant.grantId,
    extraLibraryId: host, extraGrantId: instance };
  await poll(tv, { handoffVersion: 1, libraryId: pc.device.id, grantId: grant.grantId });
  const [incompatible, reason] = await transfer(tv);
  assert.equal(incompatible, 409);
  assert.equal(reason.error, 'handoff_requires_phone_queue');
  await poll(tv, desktopPrimary);
  assert.equal((await transfer(tv))[0], 202);
  const offer = (await poll(phone, { canSendQueue: true, nowPlaying: track }))[1].handoff;
  assert.equal(offer.phase, 'offer');
  await poll(phone, { nowPlaying: track, handoffAck: { id: offer.id, phase: 'offer', queue } });
  const load = (await poll(tv, desktopPrimary))[1].handoff;
  assert.equal(load.hostId, host);
  assert.deepEqual(load.queue, queue);
  await poll(tv, { nowPlaying: track, canPlay: true, handoffAck: { id: offer.id, phase: 'load', result: 'applied' } });
  assert.equal((await poll(phone, { nowPlaying: track }))[1].handoff.phase, 'pause');
  assert.equal((await call('connect/command', { deviceId: tv.device.id, action: 'pause' }, phone.accessToken))[0], 202);
  assert.equal((await poll(tv, { nowPlaying: track, canPlay: true }))[1].command.action, 'pause');
  const open = { action: 'open', libraryId: host, grantId: instance };
  assert.equal((await call('jam/host', open, other.accessToken))[0], 403);
  const [, room] = await call('jam/host', open, tv.accessToken);
  assert.equal(room.phone, true);
  const [, seat] = await call('jam/join', { code: room.code });
  await call('jam/guest', { action: 'sync', query: 'Faixa' }, seat.token);
  const [, snapshot] = await call('jam/host', { action: 'sync', room: room.id }, tv.accessToken);
  await call('jam/host', { action: 'sync', room: room.id, answers: [
    { id: snapshot.searches[0].id, tracks: [{ trackId: -123, title: track.title }, { trackId: 123, title: 'Outra fonte' }] },
  ] }, tv.accessToken);
  const [, added] = await call('jam/guest', { action: 'add', trackId: -123 }, seat.token);
  assert.equal(added.queue[0].trackId, -123);
  assert.equal((await call('jam/guest', { action: 'add', trackId: 123 }, seat.token))[0], 400);
  await call('mobile-library/stop', { instance }, phone.accessToken);
  assert.equal((await call('jam/guest', { action: 'sync' }, seat.token))[0], 410);
});
