'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server');

test('sincroniza a coleção somente com aparelhos autorizados e preserva a biblioteca após login', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cobre-collections-'));
  let clock = Date.now();
  const server = createServer({ dataDir: dir, now: () => clock });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    server.close_db();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const address = 'http://127.0.0.1:' + server.address().port;
  async function call(route, device, body, method = 'POST') {
    const response = await fetch(address + route, {
      method, headers: { 'content-type': 'application/json', ...(device && { authorization: 'Bearer ' + device.accessToken }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return [response.status, await response.json()];
  }
  const credentials = { email: 'colecao@cobre.test', password: 'senha-teste-colecao' };
  const sign = async (type, create = false, login = credentials) =>
    (await call(create ? '/v1/register' : '/v1/login', null, { ...login, device: { name: type, type } }))[1];
  let desktop = await sign('desktop', true);
  const mobile = await sign('mobile');
  const tv = await sign('tv');
  const stranger = await sign('mobile', true, { ...credentials, email: 'outra@cobre.test' });
  const libraryId = randomUUID();
  let hostId = desktop.device.id;
  const desktopSync = (body) => call('/v1/collection', desktop, { hostId, libraryId, ...body });

  async function authorize(client) {
    const api = '/v1/hosts/' + hostId + '/access-requests';
    await call('/v1/presence', desktop, { meta: { desktopHostActive: true } });
    const [, pending] = await call(api, client, { scopes: ['library.read', 'stream'] });
    assert.ok(pending.requestId);
    assert.equal((await call(api + '/' + pending.requestId + '/approve', desktop, {}))[0], 200);
    const [, redeemed] = await call(api + '/' + pending.requestId, client, undefined, 'GET');
    assert.ok(redeemed.grantId);
    return redeemed.grantId;
  }
  const mobileGrant = await authorize(mobile);
  const tvGrant = await authorize(tv);
  const sync = (device, grantId, body) => call('/v1/collection', device, { hostId, grantId, ...body });
  assert.equal((await sync(mobile, mobileGrant, {}))[0], 409);
  assert.equal((await desktopSync({}))[0], 200);
  assert.equal((await sync(tv, mobileGrant, {}))[0], 403);
  assert.equal((await sync(stranger, mobileGrant, {}))[0], 403);

  const album = { kind: 'album', id: 'a'.repeat(64), op: randomUUID(), value: true };
  assert.equal((await sync(mobile, mobileGrant, { change: album }))[1].result, 'applied');
  assert.equal((await sync(tv, tvGrant, {}))[1].entries[0].id, album.id);
  assert.equal((await sync(tv, tvGrant, { change: { ...album, op: randomUUID(), value: false } }))[1].result, 'applied');
  assert.deepEqual((await sync(mobile, mobileGrant, { change: album }))[1].entries, []);

  const creation = { kind: 'playlist', id: randomUUID(), base: 0, op: randomUUID(), value: { name: 'Café', trackIds: [0, 12, 0] } };
  const [, created] = await sync(tv, tvGrant, { change: creation });
  const version = created.entries[0].version;
  assert.deepEqual(created.entries[0].value.trackIds, [0, 12, 0]);
  const update = { ...creation, op: randomUUID(), base: version, value: { name: 'Café com música', trackIds: [12, 0] } };
  await desktopSync({ change: update, playback: { trackIds: [12, 0], index: 1, positionMs: 9812 } });
  const [, conflict] = await sync(mobile, mobileGrant, { change: { ...creation, op: randomUUID(), base: version, value: null } });
  assert.equal(conflict.result, 'conflict');
  assert.deepEqual(conflict.entries[0].value.trackIds, [12, 0]);
  assert.equal(conflict.playback.positionMs, 9812);
  assert.equal(conflict.recent[0].trackId, 0);

  clock += 1000;
  await sync(tv, tvGrant, { playback: { trackIds: [0], index: 0, positionMs: 11727 } });
  const [, fresh] = await desktopSync({ revision: conflict.revision });
  assert.equal(fresh.entries, undefined);
  assert.equal(fresh.recent.length, 1);
  assert.equal(fresh.playback.positionMs, 11727);
  await call('/v1/hosts/' + hostId + '/access-grants/' + tvGrant, desktop, undefined, 'DELETE');
  assert.equal((await sync(tv, tvGrant, {}))[0], 403);

  const edit = (device, grantId, body) => call('/v1/library-edits', device, { hostId, grantId, ...body });
  const edition = 'a'.repeat(64);
  const key = 'track:12';
  const change = { key, value: { edition, year: 1992, disc: 1, number: 7 } };
  const write = (device, grant, base, ...changes) => edit(device, grant, { action: 'write', base, changes });
  const snapshot = (device, grantId, known) => edit(device, grantId, { action: 'snapshot', known });
  assert.equal((await write(tv, tvGrant, 0, change))[0], 403);
  assert.equal((await write(stranger, mobileGrant, 0, change))[0], 403);
  assert.equal((await write(mobile, mobileGrant, 0, { key, value: { edition: [edition], year: 1992 } }))[0], 400);
  assert.equal((await write(mobile, mobileGrant, 0, { key: 'cover:' + edition, value: { jpeg: 'bmFvLWUtanBlZw==' } }))[0], 400);
  assert.deepEqual(await write(mobile, mobileGrant, 0, change), [200, { revision: 1 }]);
  assert.equal((await write(mobile, mobileGrant, 0, change))[0], 409);
  assert.deepEqual(await snapshot(desktop, undefined), [200, { revision: 1, rows: [change] }]);
  assert.deepEqual(await snapshot(desktop, undefined, 1), [200, { revision: 1, unchanged: true }]);
  assert.deepEqual(await write(mobile, mobileGrant, 1, change), [200, { revision: 1 }]);
  assert.deepEqual(await write(mobile, mobileGrant, 1, { key, value: null }), [200, { revision: 2 }]);
  assert.deepEqual(await snapshot(desktop, undefined), [200, { revision: 2, rows: [] }]);
  await call('/v1/hosts/' + hostId + '/access-grants/' + mobileGrant, desktop, undefined, 'DELETE');
  assert.equal((await write(mobile, mobileGrant, 2, change))[0], 403);

  await call('/v1/logout', desktop, {});
  desktop = await sign('desktop');
  assert.notEqual(desktop.device.id, hostId);
  hostId = desktop.device.id;
  const [, restored] = await desktopSync({});
  assert.equal(restored.entries[0].value.name, 'Café com música');
  assert.equal(restored.playback.positionMs, 11727);
});
