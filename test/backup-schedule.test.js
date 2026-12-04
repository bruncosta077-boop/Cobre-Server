'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createAutomaticBackups } = require('../backup-schedule');
const { openBackup } = require('../backup');

test('daily backups survive restart, keep seven copies and preserve the last valid copy on failure', t => {
  const temporary = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(temporary, 'cobre-backup-schedule-test-'));
  let db;
  t.after(() => {
    db?.close();
    if (path.dirname(root) === temporary && path.basename(root).startsWith('cobre-backup-schedule-test-')) {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
  const dataDirectory = path.join(root, 'data');
  const output = path.join(root, 'output');
  fs.mkdirSync(dataDirectory);
  fs.mkdirSync(output);
  fs.writeFileSync(path.join(dataDirectory, 'secret.key'), 'f'.repeat(64));
  db = new DatabaseSync(path.join(dataDirectory, 'test.db'));
  db.exec('CREATE TABLE sample (title TEXT); INSERT INTO sample VALUES (\'Cobre\')');
  let today = Date.UTC(2026, 0, 1);
  let fail = false;
  const passphrase = 'senha do teste diário';
  const opts = {
    dataDirectory, version: '1.13.0', now: () => today,
    makeSnapshot: file => {
      if (fail) throw new Error('test failure');
      db.prepare('VACUUM INTO ?').run(file);
    },
    protect: value => Buffer.from(value).toString('base64'),
    unprotect: ciphertext => Buffer.from(ciphertext, 'base64').toString('utf8'),
  };
  const first = createAutomaticBackups(opts).enable(output, passphrase);
  assert.equal(first.enabled, true);
  assert.equal(first.lastValidAt, new Date(today).toISOString());
  const backup = createAutomaticBackups(opts);
  backup.tick();
  assert.equal(backup.state().lastFile, first.lastFile);
  for (let index = 0; index < 8; index++) {
    today += 86400000;
    backup.tick();
  }
  const last = backup.state();
  assert.equal(fs.readdirSync(path.dirname(last.lastFile)).length, 7);
  const restored = openBackup(fs.readFileSync(last.lastFile), passphrase);
  const restoredFile = path.join(root, 'restored.db');
  fs.writeFileSync(restoredFile, restored.database);
  const recovered = new DatabaseSync(restoredFile, { readOnly: true });
  try {
    assert.equal(recovered.prepare('SELECT title FROM sample').get().title, 'Cobre');
  } finally { recovered.close(); }
  today += 86400000;
  fail = true;
  backup.tick();
  assert.equal(backup.state().lastValidAt, last.lastValidAt);
  assert.match(backup.state().error, /falhou/);
  assert.equal(backup.disable().enabled, false);
  assert.equal(fs.readdirSync(path.dirname(last.lastFile)).length, 7);
});
