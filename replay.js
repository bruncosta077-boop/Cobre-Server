'use strict';

const { createCipheriv, createDecipheriv, createHmac, createHash, randomBytes, randomUUID } = require('node:crypto');

const dayMs = 86_400_000;
const minimumMs = 30_000;
const lastFmEndpoint = 'https://ws.audioscrobbler.com/2.0/';

function createReplay({ db, now, secret, error, apiKey, apiSecret, credentials = () => ({ apiKey, apiSecret }), fetchApi = fetch }) {
  const configuration = () => {
    const value = credentials();
    return value && [value.apiKey, value.apiSecret].every((part) => typeof part === 'string' && /^[a-f0-9]{32}$/i.test(part)) ? value : null;
  };
  const key = createHmac('sha256', secret).update('cobre:last-fm:session:v1').digest();
  db.exec(`
    CREATE TABLE IF NOT EXISTS replay_preferences(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      enabled INTEGER NOT NULL DEFAULT 0, lastfm_name TEXT, lastfm_session TEXT);
    CREATE TABLE IF NOT EXISTS replay_plays(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      id TEXT NOT NULL, played_at INTEGER NOT NULL, duration INTEGER NOT NULL, artist TEXT NOT NULL,
      album TEXT NOT NULL, title TEXT NOT NULL, PRIMARY KEY(user_id,id));
    CREATE INDEX IF NOT EXISTS ix_replay_year ON replay_plays(user_id,played_at DESC);
    CREATE TABLE IF NOT EXISTS replay_scrobbles(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      id TEXT NOT NULL, played_at INTEGER NOT NULL, artist TEXT NOT NULL, album TEXT NOT NULL,
      title TEXT NOT NULL, PRIMARY KEY(user_id,id));
  `);
  const columns = db.prepare('PRAGMA table_info(replay_preferences)').all().map((column) => column.name);
  if (!columns.includes('lastfm_app')) db.exec('ALTER TABLE replay_preferences ADD COLUMN lastfm_app TEXT');
  if (!columns.includes('lastfm_sent_at')) db.exec('ALTER TABLE replay_preferences ADD COLUMN lastfm_sent_at INTEGER');
  const preferences = db.prepare('SELECT enabled,lastfm_name,lastfm_session,lastfm_app,lastfm_sent_at FROM replay_preferences WHERE user_id=?');
  const toggle = db.prepare('INSERT INTO replay_preferences(user_id,enabled) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled');
  const link = db.prepare(`INSERT INTO replay_preferences(user_id,lastfm_name,lastfm_session,lastfm_app)
    VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET lastfm_name=excluded.lastfm_name,lastfm_session=excluded.lastfm_session,
    lastfm_app=excluded.lastfm_app,lastfm_sent_at=NULL`);
  const sent = db.prepare('UPDATE replay_preferences SET lastfm_sent_at=? WHERE user_id=? AND lastfm_session=?');
  const store = db.prepare(`INSERT INTO replay_plays(user_id,id,played_at,duration,artist,album,title)
    VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET duration=excluded.duration`);
  const prune = db.prepare('DELETE FROM replay_plays WHERE user_id=? AND played_at<?');
  const pruneExcess = db.prepare(`DELETE FROM replay_plays WHERE user_id=? AND id IN
    (SELECT id FROM replay_plays WHERE user_id=? ORDER BY played_at DESC,id LIMIT -1 OFFSET 60000)`);
  const stats = db.prepare(`SELECT count(*) AS plays,coalesce(sum(duration),0) AS duration
    FROM replay_plays WHERE user_id=? AND played_at>=? AND played_at<?`);
  const rank = (key, artist) => db.prepare(`SELECT min(${key}) AS name,${artist ? 'min(artist)' : "''"} AS artist,count(*) AS plays
    FROM replay_plays WHERE user_id=? AND played_at>=? AND played_at<? AND ${key}<>''
    GROUP BY lower(${key})${artist ? ',lower(artist)' : ''} ORDER BY plays DESC,name LIMIT 5`);
  const ranks = [rank('artist', false), rank('album', true), rank('title', true)];
  const queue = db.prepare('INSERT OR IGNORE INTO replay_scrobbles(user_id,id,played_at,artist,album,title) VALUES(?,?,?,?,?,?)');
  const outstanding = db.prepare('SELECT * FROM replay_scrobbles WHERE user_id=? ORDER BY played_at LIMIT 25');
  const pop = db.prepare('DELETE FROM replay_scrobbles WHERE user_id=? AND id=?');
  const clearQueue = db.prepare('DELETE FROM replay_scrobbles WHERE user_id=?');
  const queueCount = db.prepare('SELECT count(*) AS total FROM replay_scrobbles WHERE user_id=?');
  const purgeQueue = db.prepare('DELETE FROM replay_scrobbles WHERE user_id=? AND played_at<?');
  const samples = new Map();
  const authorizations = new Map();
  const active = new Set();
  const nextSync = new Map();
  const linking = new Set();
  const announcing = new Set();
  let observations = 0;

  function encrypted(uid, session) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, nonce).setAAD(Buffer.from(uid));
    const data = Buffer.concat([cipher.update(session, 'utf8'), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), data]).toString('base64');
  }

  function decrypted(uid, session) {
    const data = Buffer.from(session, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12))
      .setAAD(Buffer.from(uid)).setAuthTag(data.subarray(12, 28));
    return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
  }

  async function callLastFm(config, method, args = {}) {
    const params = { api_key: config.apiKey, method, ...args };
    const signature = Object.keys(params).sort().map((name) => name + params[name]).join('') + config.apiSecret;
    const body = new URLSearchParams({ ...params, api_sig: createHash('md5').update(signature, 'utf8').digest('hex'), format: 'json' });
    const response = await fetchApi(lastFmEndpoint, { method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(6000) });
    const result = await response.json();
    if (!response.ok || result.error) throw Object.assign(new Error('O Last.fm não confirmou a solicitação.'), { lastFmCode: result.error });
    return result;
  }

  function availableLink(saved, config) {
    return !!config && !!saved?.lastfm_session && (saved.lastfm_app == null || saved.lastfm_app === config.apiKey);
  }

  function settings(uid) {
    const config = configuration();
    const saved = preferences.get(uid);
    const linked = availableLink(saved, config);
    return { enabled: saved?.enabled === 1, lastFmAvailable: !!config, lastFmName: linked ? saved.lastfm_name : null,
      ...(linked && { lastFmPending: queueCount.get(uid).total, lastFmLastSent: saved.lastfm_sent_at ?? null }) };
  }

  function summary(uid, year) {
    const bounds = [uid, new Date(year, 0, 1).getTime(), new Date(year + 1, 0, 1).getTime()]; // ano no fuso local, como na TV
    const total = stats.get(...bounds);
    return { plays: total.plays, listeningMinutes: Math.floor(total.duration / 60_000),
      artists: ranks[0].all(...bounds), albums: ranks[1].all(...bounds), tracks: ranks[2].all(...bounds) };
  }

  async function handle({ uid }, body) {
    if (body.action === 'history' && typeof body.enabled === 'boolean') {
      toggle.run(uid, body.enabled ? 1 : 0);
      for (const [did, draft] of samples) if (draft.uid === uid) samples.delete(did);
      return settings(uid);
    }
    if (body.action === 'summary' && Number.isInteger(body.year) && body.year >= 2020 && body.year <= 2100) {
      return { ...settings(uid), summary: summary(uid, body.year) };
    }
    if (body.action === 'lastfm-unlink') {
      link.run(uid, null, null, null);
      clearQueue.run(uid);
      authorizations.delete(uid);
      return settings(uid);
    }
    const config = configuration();
    if (!config) throw error(409, 'lastfm_unavailable', 'Configure o Last.fm no Cobre Server.');
    if (linking.has(uid)) throw error(429, 'lastfm_wait', 'Aguarde o Last.fm responder.');
    linking.add(uid);
    try {
      if (body.action === 'lastfm-start') {
        if (settings(uid).lastFmName) throw error(409, 'lastfm_linked', 'Desvincule a conta atual para conectar outra.');
        const existing = authorizations.get(uid);
        const token = existing?.expires > now() && existing.apiKey === config.apiKey
          ? existing.token : (await callLastFm(config, 'auth.getToken')).token;
        if (typeof token !== 'string' || !/^[a-z0-9]{32}$/i.test(token)) throw error(502, 'lastfm_token', 'O Last.fm devolveu um código inválido.');
        authorizations.set(uid, { token, apiKey: config.apiKey, expires: now() + 10 * 60_000 });
        const url = new URL('https://www.last.fm/api/auth/');
        url.search = new URLSearchParams({ api_key: config.apiKey, token }).toString();
        return { url: url.href };
      }
      if (body.action === 'lastfm-finish') {
        const pending = authorizations.get(uid);
        if (!pending || pending.expires <= now() || pending.apiKey !== config.apiKey) throw error(409, 'lastfm_expired', 'Gere outro QR para vincular o Last.fm.');
        const response = await callLastFm(config, 'auth.getSession', { token: pending.token });
        const { name, key: session } = response.session || {};
        if (typeof name !== 'string' || !name || typeof session !== 'string' || !session) throw error(502, 'lastfm_session', 'O Last.fm não confirmou a conta.');
        if (authorizations.get(uid) !== pending || configuration()?.apiKey !== config.apiKey) {
          throw error(409, 'lastfm_expired', 'A autorização foi cancelada.');
        }
        const previous = preferences.get(uid);
        if (previous?.lastfm_name !== name) clearQueue.run(uid);
        link.run(uid, name.slice(0, 100), encrypted(uid, session), config.apiKey);
        authorizations.delete(uid);
        return settings(uid);
      }
      throw error(400, 'bad_replay_action', 'Ação de reprodução inválida.');
    } catch (failure) {
      if (failure.lastFmCode === 14) throw error(409, 'lastfm_pending', 'Autorize pelo QR do Last.fm e confirme aqui.');
      if (failure.lastFmCode === 15) {
        authorizations.delete(uid);
        throw error(409, 'lastfm_expired', 'A autorização expirou. Gere outro QR.');
      }
      if (failure.status) throw failure;
      throw error(502, 'lastfm_unavailable', 'O Last.fm está indisponível. Tente novamente em instantes.');
    } finally {
      linking.delete(uid);
    }
  }

  function drain(uid, saved, config) {
    if (!saved?.lastfm_session || active.has(uid) || (nextSync.get(uid) ?? 0) > now()) return;
    purgeQueue.run(uid, now() - 14 * dayMs);
    const items = outstanding.all(uid);
    if (!items.length) return;
    active.add(uid);
    nextSync.set(uid, now() + 60_000);
    void (async () => {
      try {
        const params = { sk: decrypted(uid, saved.lastfm_session) };
        items.forEach((row, i) => {
          params[`artist[${i}]`] = row.artist;
          params[`track[${i}]`] = row.title;
          if (row.album) params[`album[${i}]`] = row.album;
          params[`timestamp[${i}]`] = Math.floor(row.played_at / 1000);
        });
        const result = await callLastFm(config, 'track.scrobble', params);
        const list = result.scrobbles?.scrobble;
        const receipts = Array.isArray(list) ? list : list ? [list] : [];
        if (receipts.length === items.length) receipts.forEach((entry, index) => {
          const code = entry.ignoredMessage?.code;
          if (code === undefined || String(code) === '5') return;
          pop.run(uid, items[index].id);
          if (String(code) === '0') sent.run(now(), uid, saved.lastfm_session);
        });
      } catch (failure) {
        if (failure.lastFmCode === 9 && preferences.get(uid)?.lastfm_session === saved.lastfm_session) {
          link.run(uid, null, null, null);
          clearQueue.run(uid);
        }
      } finally {
        active.delete(uid);
      }
    })().catch(() => {});
  }

  function announce(uid, saved, config, track, sample) {
    if (sample.announced || announcing.has(uid) || sample.listened < 2000 || !track.playing) return;
    sample.announced = true;
    announcing.add(uid);
    const params = { artist: track.artist, track: track.title };
    if (track.album) params.album = track.album;
    if (track.durationSeconds > 0) params.duration = track.durationSeconds;
    void (async () => {
      try {
        params.sk = decrypted(uid, saved.lastfm_session);
        await callLastFm(config, 'track.updateNowPlaying', params);
      } catch { /* O scrobble continua disponível quando a API voltar. */ }
      finally { announcing.delete(uid); }
    })();
  }

  function observe({ uid, did }, deviceType, track) {
    const time = now();
    if (++observations % 256 === 0) {
      for (const [id, draft] of samples) if (time - draft.seen > 90_000) samples.delete(id);
      for (const [account, pending] of authorizations) if (pending.expires < time) authorizations.delete(account);
      for (const [account, retry] of nextSync) if (retry < time) nextSync.delete(account);
    }
    const saved = preferences.get(uid);
    const replay = saved?.enabled === 1;
    const config = deviceType === 'tv' ? configuration() : null;
    const lastFm = availableLink(saved, config);
    if (!replay && !lastFm) return;
    if (!track?.title || !track.artist) {
      samples.delete(did);
      if (lastFm) drain(uid, saved, config);
      return;
    }
    const label = JSON.stringify([track.title, track.artist, track.album ?? '']);
    const current = samples.get(did);
    const elapsed = current ? time - current.seen : 0;
    const delta = current ? (track.positionSeconds - current.position) * 1000 : 0;
    if (!current || current.uid !== uid || current.label !== label || elapsed > 90_000 || delta < -2000 && track.positionSeconds <= 2) {
      if (track.playing) samples.set(did, { uid, label, id: randomUUID(), started: time, seen: time, position: track.positionSeconds,
        playing: true, listened: 0, saved: 0, queued: false });
      else samples.delete(did);
      return;
    }
    if (current.playing && delta > 0 && elapsed > 0 && delta <= elapsed + 1700) current.listened += Math.min(delta, elapsed);
    Object.assign(current, { seen: time, position: track.positionSeconds, playing: track.playing });
    if (replay && current.listened >= minimumMs &&
        (current.saved === 0 || current.listened - current.saved >= 15_000 || !track.playing && current.listened > current.saved)) {
      store.run(uid, current.id, current.started, current.listened, track.artist, track.album ?? '', track.title);
      if (current.saved === 0) {
        prune.run(uid, time - 730 * dayMs);
        pruneExcess.run(uid, uid);
      }
      current.saved = current.listened;
    }
    if (lastFm && !current.queued && track.durationSeconds > 30 &&
        current.listened >= Math.min(track.durationSeconds * 500, 240_000)) {
      queue.run(uid, current.id, current.started, track.artist, track.album ?? '', track.title);
      current.queued = true;
    }
    if (lastFm) {
      announce(uid, saved, config, track, current);
      drain(uid, saved, config);
    }
  }

  return { handle, observe };
}

module.exports = { createReplay };
