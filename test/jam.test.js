'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server');

test('Jam scopes the invitation to one TV and keeps playback order under host control', async (t) => {
  let clock = Date.now();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cobre-jam-'));
  const server = createServer({ dataDir: dir, now: () => clock });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    server.close_db();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  async function call(route, token, body, method = 'POST') {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/v1/' + route, {
      method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return [res.status, await res.json()];
  }
  const credentials = { email: 'jam@cobre.test', password: 'senha-isolada-apenas-teste' };
  async function sign(type, create = false) {
    const [status, result] = await call(create ? 'register' : 'login', null, { ...credentials, device: { type, name: type } });
    assert.ok(status >= 200 && status < 300);
    return result;
  }
  const desktop = await sign('desktop', true);
  const tv = await sign('tv');
  const otherTv = await sign('tv');
  const libraryId = desktop.device.id;
  await call('presence', desktop.accessToken, { meta: { desktopHostActive: true } });
  const requestPath = 'hosts/' + libraryId + '/access-requests';
  const [, request] = await call(requestPath, tv.accessToken, { scopes: ['library.read', 'stream'] });
  const target = requestPath + '/' + request.requestId;
  assert.equal((await call(target + '/approve', desktop.accessToken, {}))[0], 200);
  const [, grant] = await call(target, tv.accessToken, undefined, 'GET');

  const open = { action: 'open', libraryId, grantId: grant.grantId };
  assert.equal((await call('jam/host', null, open))[0], 401);
  assert.equal((await call('jam/host', desktop.accessToken, open))[0], 403);
  assert.equal((await call('jam/host', otherTv.accessToken, open))[0], 403);
  const [created, room] = await call('jam/host', tv.accessToken, open);
  assert.equal(created, 200);
  assert.match(room.code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  assert.equal((await call('jam/host', tv.accessToken, open))[1].id, room.id);
  const host = (action, more = {}, token = tv.accessToken) => call('jam/host', token, { action, room: room.id, ...more });
  assert.equal((await host('sync', {}, otherTv.accessToken))[0], 410);
  assert.equal((await call('jam/join', null, { code: 'inexistente' }))[0], 410);
  const [, first] = await call('jam/join', null, { code: room.code });
  const [, second] = await call('jam/join', null, { code: room.code.toLowerCase() });
  assert.ok(first.token !== second.token && second.guests === 2);
  assert.equal(first.id, undefined);
  assert.equal(first.grantToken, undefined);
  const guest = (seat, action, more = {}) => call('jam/guest', seat.token, { action, ...more });
  assert.equal((await guest(first, 'add', { trackId: 12 }))[0], 409);
  assert.equal((await guest(first, 'sync', { query: 'faixa' }))[1].searching, true);
  const [, pending] = await host('sync');
  const items = [{ trackId: 12, title: 'Faixa A', album: 'Álbum', artist: 'Artista', path: 'arquivo interno' },
    { trackId: 13, title: 'Faixa B', album: 'Álbum', artist: 'Artista' }];
  await host('sync', { answers: [{ id: pending.searches[0].id, tracks: items }] });
  const [, results] = await guest(first, 'sync', { query: 'faixa' });
  assert.equal(results.results.length, 2);
  assert.equal(results.results[0].path, undefined);
  assert.equal((await guest(second, 'add', { trackId: 12 }))[0], 409);
  const [, added] = await guest(first, 'add', { trackId: 12 });
  assert.ok(added.queue[0].id);
  assert.equal((await guest(first, 'add', { trackId: 12 }))[1].queue.length, 1);
  const [, both] = await guest(first, 'add', { trackId: 13 });
  assert.equal((await guest(first, 'move', { entry: both.queue[1].id, direction: -1 }))[0], 400);
  const [, moved] = await host('move', { entry: both.queue[1].id, direction: -1 });
  assert.deepEqual(moved.queue.map(row => row.trackId), [13, 12]);
  const [, played] = await host('sync', { played: [moved.queue[0].id] });
  assert.deepEqual(played.queue.map(row => row.trackId), [12]);
  assert.deepEqual((await host('remove', { entry: played.queue[0].id }))[1].queue, []);
  assert.equal((await guest(second, 'leave'))[0], 200);
  assert.equal((await guest(second, 'sync'))[0], 410);
  assert.equal((await host('close'))[0], 200);
  assert.equal((await guest(first, 'sync'))[0], 410);
  assert.equal((await call('jam/join', null, { code: room.code }))[0], 410);

  const [, reopen] = await call('jam/host', tv.accessToken, open);
  const [, seat] = await call('jam/join', null, { code: reopen.code });
  clock += 76_000;
  assert.equal((await guest(seat, 'sync'))[0], 410);
  const [, newRoom] = await call('jam/host', tv.accessToken, open);
  const [, newSeat] = await call('jam/join', null, { code: newRoom.code });
  assert.equal((await call('hosts/' + libraryId + '/access-grants/' + grant.grantId, desktop.accessToken, undefined, 'DELETE'))[0], 200);
  assert.equal((await guest(newSeat, 'sync'))[0], 410);
});
