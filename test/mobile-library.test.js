'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { rootCertificates } = require('node:tls');
const { randomUUID, X509Certificate } = require('node:crypto');
const { createMobileLibrary } = require('../mobile-library');

test('only the approved computer can open the mobile share, including after renewal', () => {
  const uid = randomUUID();
  const mobile = { did: randomUUID(), uid };
  const desktop = { did: randomUUID(), uid };
  const other = { did: randomUUID(), uid };
  const devices = new Map([
    [mobile.did, { user_id: uid, type: 'mobile', name: 'Celular' }],
    [desktop.did, { user_id: uid, type: 'desktop' }],
    [other.did, { user_id: uid, type: 'desktop' }],
  ]);
  let now = 100_000;
  class HttpError extends Error { constructor(status) { super(); this.status = status; } }
  const directory = createMobileLibrary(() => now, id => devices.get(id), HttpError);
  const share = {
    instance: randomUUID(), desktopId: desktop.did, host: '192.168.1.24', port: 18176,
    token: 'a'.repeat(64), cert: new X509Certificate(rootCertificates[0]).raw.toString('base64'),
  };
  assert.throws(() => directory.publish(desktop, share), { status: 403 });
  assert.throws(() => directory.publish(mobile, { ...share, host: '127.0.0.1' }), { status: 400 });
  assert.throws(() => directory.publish(mobile, { ...share, host: '100.80.0.1' }), { status: 400 });
  directory.publish(mobile, share);
  assert.deepEqual(directory.list(desktop), { sources: [{ id: mobile.did, name: 'Celular' }] });
  assert.deepEqual(directory.list(other), { sources: [] });
  assert.throws(() => directory.grant(other, { id: mobile.did }), { status: 404 });
  assert.equal(directory.grant(desktop, { id: mobile.did }).token, share.token);
  const renewal = { ...share, token: 'b'.repeat(64) };
  now += 30_000;
  directory.publish(mobile, renewal);
  assert.equal(directory.grant(desktop, { id: mobile.did }).token, renewal.token);
  now += 60_000;
  assert.deepEqual(directory.list(desktop).sources, []);
  directory.publish(mobile, { ...share, instance: randomUUID() });
  directory.stop(mobile, share);
  assert.equal(directory.list(desktop).sources.length, 1);
  devices.delete(desktop.did);
  assert.deepEqual(directory.list(desktop).sources, []);
});

test('a mobile can authorize a paired TV without exposing the library to other devices', () => {
  const uid = randomUUID();
  const phone = { did: randomUUID(), uid };
  const tv = { did: randomUUID(), uid };
  const pc = { did: randomUUID(), uid };
  const guest = { did: randomUUID(), uid: randomUUID() };
  const devices = new Map([
    [phone.did, { user_id: uid, type: 'mobile', name: 'Celular' }],
    [tv.did, { user_id: uid, type: 'tv' }],
    [pc.did, { user_id: uid, type: 'desktop' }],
    [guest.did, { user_id: guest.uid, type: 'tv' }],
  ]);
  class HttpError extends Error { constructor(status) { super(); this.status = status; } }
  const directory = createMobileLibrary(() => 50_000, id => devices.get(id), HttpError);
  const share = {
    instance: randomUUID(), host: '10.0.0.4', port: 18176, token: 'b'.repeat(64),
    cert: new X509Certificate(rootCertificates[0]).raw.toString('base64'),
  };
  assert.throws(() => directory.publish(phone, { ...share, targetId: guest.did }), { status: 403 });
  assert.throws(() => directory.publish(phone, { ...share, desktopId: tv.did }), { status: 403 });
  directory.publish(phone, { ...share, desktopId: pc.did });
  directory.publish(phone, { ...share, targetId: tv.did });
  assert.deepEqual(directory.list(tv).sources, [{ id: phone.did, name: 'Celular' }]);
  assert.equal(directory.grant(tv, { id: phone.did }).token, share.token);
  assert.throws(() => directory.grant(pc, { id: phone.did }), { status: 404 });
  assert.throws(() => directory.grant(guest, { id: phone.did }), { status: 404 });
  devices.delete(tv.did);
  assert.deepEqual(directory.list(tv).sources, []);
});
