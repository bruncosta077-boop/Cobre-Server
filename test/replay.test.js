'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { createReplay } = require('../replay');

test('Replay requires opt-in and combines accounts and devices only within the same account', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec("CREATE TABLE users(id TEXT PRIMARY KEY); INSERT INTO users VALUES('alice'),('bob')");
    let time = Date.UTC(2026, 10, 1);
    const replay = createReplay({ db, now: () => time, secret: Buffer.alloc(32, 5), error: (status, code) => Object.assign(new Error(code), { status }) });
    const event = { title: 'Faixa', artist: 'Artista', album: 'Álbum', durationSeconds: 100, playing: true };
    const accounts = [{ uid: 'alice', did: 'computer' }, { uid: 'alice', did: 'phone' }, { uid: 'bob', did: 'tv' }];
    async function runSamples() {
      for (let positionSeconds = 0; positionSeconds <= 36; positionSeconds += 3) {
        accounts.forEach((account, index) => replay.observe(account, ['desktop', 'mobile', 'tv'][index], { ...event, positionSeconds }));
        time += 3000;
      }
    }
    const summary = (uid) => replay.handle({ uid }, { action: 'summary', year: 2026 });
    await runSamples();
    assert.equal((await summary('alice')).summary.plays, 0);
    await replay.handle(accounts[0], { action: 'history', enabled: true });
    await runSamples();
    const local = await summary('alice');
    assert.equal(local.summary.plays, 2);
    assert.equal(local.summary.artists[0].plays, 2);
    assert.equal(local.summary.listeningMinutes, 1);
    assert.equal((await summary('bob')).summary.plays, 0);
    await replay.handle(accounts[0], { action: 'history', enabled: false });
    await runSamples();
    assert.equal((await summary('alice')).summary.plays, 2);
  } finally { db.close(); }
});

test('Last.fm link keeps its session private and scrobbles a TV track only after the required listening time', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec("CREATE TABLE users(id TEXT PRIMARY KEY); INSERT INTO users VALUES('alice')");
    let time = Date.UTC(2026, 10, 1);
    const calls = [];
    const replay = createReplay({ db, now: () => time, secret: Buffer.alloc(32, 5),
      error: (status, code) => Object.assign(new Error(code), { status }),
      apiKey: '1'.repeat(32), apiSecret: '2'.repeat(32), fetchApi: async (_, req) => {
        calls.push(req.body);
        const method = req.body.get('method');
        const response = method === 'auth.getToken' ? { token: 'a'.repeat(32) } :
          method === 'auth.getSession' ? { session: { name: 'listener', key: 'test-private-session' } } :
          { scrobbles: { scrobble: { ignoredMessage: { code: '0' } } } };
        return new Response(JSON.stringify(response));
      },
    });
    const account = { uid: 'alice', did: 'tv' };
    const pending = await replay.handle(account, { action: 'lastfm-start' });
    assert.equal(new URL(pending.url).hostname, 'www.last.fm');
    assert.deepEqual(await replay.handle(account, { action: 'lastfm-finish' }), {
      enabled: false, lastFmAvailable: true, lastFmName: 'listener', lastFmPending: 0, lastFmLastSent: null,
    });
    const saved = db.prepare('SELECT lastfm_session FROM replay_preferences').get().lastfm_session;
    assert.ok(saved && !saved.includes('test-private-session'));
    const track = { title: 'Música', artist: 'Banda', durationSeconds: 80, playing: true };
    for (let positionSeconds = 0; positionSeconds <= 40; positionSeconds += 2) {
      replay.observe(account, 'tv', { ...track, positionSeconds });
      time += 2000;
    }
    const play = calls.find((params) => params.get('method') === 'track.scrobble');
    assert.equal(calls.filter((params) => params.get('method') === 'track.updateNowPlaying').length, 1);
    assert.equal(play.get('artist[0]'), 'Banda');
    assert.equal(play.get('sk'), 'test-private-session');
    assert.match(play.get('api_sig'), /^[a-f0-9]{32}$/);
    assert.equal((await replay.handle(account, { action: 'summary', year: 2026 })).summary.plays, 0);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(db.prepare('SELECT count(*) AS count FROM replay_scrobbles').get().count, 0);
    assert.ok((await replay.handle(account, { action: 'summary', year: 2026 })).lastFmLastSent > 0);
  } finally { db.close(); }
});

test('Replay usa o ano do relógio local, como a TV', async () => {
  const db = new DatabaseSync(':memory:');
  const zone = process.env.TZ;
  process.env.TZ = 'America/Sao_Paulo';
  try {
    db.exec("CREATE TABLE users(id TEXT PRIMARY KEY); INSERT INTO users VALUES('alice')");
    let time = Date.parse('2026-12-31T22:00:00-03:00');
    const replay = createReplay({ db, now: () => time, secret: Buffer.alloc(32, 5), error: (status, code) => Object.assign(new Error(code), { status }) });
    await replay.handle({ uid: 'alice' }, { action: 'history', enabled: true });
    for (let positionSeconds = 0; positionSeconds <= 36; positionSeconds += 3) {
      replay.observe({ uid: 'alice', did: 'tv' }, 'tv', { title: 'Faixa', artist: 'Artista', durationSeconds: 100, playing: true, positionSeconds });
      time += 3000;
    }
    const plays = async (year) => (await replay.handle({ uid: 'alice' }, { action: 'summary', year })).summary.plays;
    assert.equal(await plays(2026), 1);
    assert.equal(await plays(2027), 0);
  } finally {
    if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone;
    db.close();
  }
});
