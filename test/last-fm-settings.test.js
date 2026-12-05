'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createCipheriv, createDecipheriv, randomBytes } = require('node:crypto');
const { lastFmCredentials, readLastFmCredentials, saveLastFmCredentials } = require('../last-fm-settings');

test('Last.fm keeps protected credentials through restart and a failed replacement', (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cobre-lastfm-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const valid = lastFmCredentials('A'.repeat(32), 'B'.repeat(32));
  assert.equal(lastFmCredentials('bad', 'also bad'), null);
  const key = randomBytes(32);
  function protect(value) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
  }
  function unprotect(data) {
    const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12)).setAuthTag(data.subarray(12, 28));
    return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
  }
  saveLastFmCredentials(folder, valid, protect);
  const file = fs.readFileSync(path.join(folder, 'last-fm.bin'));
  assert.ok(!file.includes(valid.apiSecret));
  assert.deepEqual(readLastFmCredentials(folder, unprotect), valid);
  assert.throws(() => saveLastFmCredentials(folder, lastFmCredentials('C'.repeat(32), 'D'.repeat(32)), () => { throw new Error('unavailable'); }));
  assert.deepEqual(readLastFmCredentials(folder, unprotect), valid);
});
