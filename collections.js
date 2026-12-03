'use strict';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const albumId = /^[0-9a-f]{64}$/;
const trackId = (id) => Number.isInteger(id) && id >= 0 && id <= 0x7fffffff;
const trackList = (ids) => Array.isArray(ids) && ids.length <= 1000 && ids.every(trackId);
const kinds = new Set(['album', 'track', 'playlist']);

function createCollections({ db, now, transaction, error }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS collection_bindings(
      host_id TEXT PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
      library_id TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS collection_revisions(
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      host_id TEXT NOT NULL,
      revision INTEGER NOT NULL, PRIMARY KEY(user_id,host_id)
    );
    CREATE TABLE IF NOT EXISTS collection_entries(
      user_id TEXT NOT NULL, host_id TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL,
      version INTEGER NOT NULL, value TEXT,
      PRIMARY KEY(user_id,host_id,kind,id),
      FOREIGN KEY(user_id,host_id) REFERENCES collection_revisions(user_id,host_id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS collection_operations(
      sequence INTEGER PRIMARY KEY, user_id TEXT NOT NULL, host_id TEXT NOT NULL, op TEXT NOT NULL,
      result TEXT NOT NULL, UNIQUE(user_id,host_id,op),
      FOREIGN KEY(user_id,host_id) REFERENCES collection_revisions(user_id,host_id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS ix_collection_operations_recent ON collection_operations(user_id,host_id,sequence DESC);
    CREATE TABLE IF NOT EXISTS collection_recent(
      user_id TEXT NOT NULL, host_id TEXT NOT NULL, track_id INTEGER NOT NULL, played_at INTEGER NOT NULL,
      PRIMARY KEY(user_id,host_id,track_id),
      FOREIGN KEY(user_id,host_id) REFERENCES collection_revisions(user_id,host_id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS collection_playback(
      user_id TEXT NOT NULL, host_id TEXT NOT NULL, value TEXT NOT NULL,
      PRIMARY KEY(user_id,host_id),
      FOREIGN KEY(user_id,host_id) REFERENCES collection_revisions(user_id,host_id) ON DELETE CASCADE
    );
  `);
  const binding = db.prepare('SELECT library_id FROM collection_bindings WHERE host_id=?');
  const bind = db.prepare('INSERT OR IGNORE INTO collection_bindings VALUES(?,?)');
  const revision = db.prepare('SELECT revision FROM collection_revisions WHERE user_id=? AND host_id=?');
  const ensure = db.prepare('INSERT OR IGNORE INTO collection_revisions VALUES(?,?,0)');
  const advance = db.prepare('UPDATE collection_revisions SET revision=revision+1 WHERE user_id=? AND host_id=? RETURNING revision');
  const entry = db.prepare('SELECT * FROM collection_entries WHERE user_id=? AND host_id=? AND kind=? AND id=?');
  const list = db.prepare('SELECT kind,id,version,value FROM collection_entries WHERE user_id=? AND host_id=? AND value IS NOT NULL ORDER BY kind,id');
  const count = db.prepare('SELECT count(*) AS total FROM collection_entries WHERE user_id=? AND host_id=? AND kind=? AND value IS NOT NULL');
  const write = db.prepare(`INSERT INTO collection_entries(user_id,host_id,kind,id,version,value) VALUES(?,?,?,?,?,?)
    ON CONFLICT(user_id,host_id,kind,id) DO UPDATE SET version=excluded.version,value=excluded.value`);
  const operation = db.prepare('SELECT result FROM collection_operations WHERE user_id=? AND host_id=? AND op=?');
  const recordOperation = db.prepare('INSERT INTO collection_operations(user_id,host_id,op,result) VALUES(?,?,?,?)');
  const trimOperations = db.prepare(`DELETE FROM collection_operations WHERE sequence IN
    (SELECT sequence FROM collection_operations WHERE user_id=? AND host_id=? ORDER BY sequence DESC LIMIT -1 OFFSET 2048)`);
  const remove = db.prepare('DELETE FROM collection_entries WHERE user_id=? AND host_id=? AND kind=? AND id=?');
  const trimDeleted = db.prepare(`DELETE FROM collection_entries WHERE user_id=? AND host_id=? AND value IS NULL AND id IN
    (SELECT id FROM collection_entries WHERE user_id=? AND host_id=? AND value IS NULL ORDER BY version DESC LIMIT -1 OFFSET 300)`);
  const play = db.prepare(`INSERT INTO collection_playback VALUES(?,?,?)
    ON CONFLICT(user_id,host_id) DO UPDATE SET value=excluded.value`);
  const getPlay = db.prepare('SELECT value FROM collection_playback WHERE user_id=? AND host_id=?');
  const record = db.prepare(`INSERT INTO collection_recent VALUES(?,?,?,?)
    ON CONFLICT(user_id,host_id,track_id) DO UPDATE SET played_at=excluded.played_at`);
  const recent = db.prepare('SELECT track_id AS trackId,played_at AS playedAt FROM collection_recent WHERE user_id=? AND host_id=? ORDER BY played_at DESC,track_id LIMIT 40');
  const trimRecent = db.prepare(`DELETE FROM collection_recent WHERE user_id=? AND host_id=? AND track_id IN
    (SELECT track_id FROM collection_recent WHERE user_id=? AND host_id=? ORDER BY played_at DESC,track_id LIMIT -1 OFFSET 40)`);

  function apply(keys, change) {
    const { kind, id, base, op, value } = change || {};
    if (!kinds.has(kind) || typeof id !== 'string' || typeof op !== 'string' || !uuid.test(op) ||
        (kind === 'album' && !albumId.test(id)) ||
        (kind === 'track' && (!trackId(Number(id)) || String(Number(id)) !== id)) ||
        (kind === 'playlist' && (!uuid.test(id) || !Number.isSafeInteger(base) || base < 0))) {
      throw error(400, 'bad_collection_change', 'Alteração da coleção inválida.');
    }
    const known = operation.get(...keys, op);
    if (known) return known.result;
    const finish = (result) => {
      recordOperation.run(...keys, op, result);
      trimOperations.run(...keys);
      return result;
    };
    const previous = entry.get(...keys, kind, id);
    if (kind === 'playlist' && (previous?.version || 0) !== base) return finish('conflict');
    let data = null;
    if (kind === 'playlist' && value !== null) {
      const name = typeof value?.name === 'string' ? value.name.trim() : '';
      if (!name || name.length > 120 || !trackList(value.trackIds)) throw error(400, 'bad_playlist', 'A playlist precisa de um nome e pode ter até 1.000 faixas.');
      data = JSON.stringify({ name, trackIds: value.trackIds });
    } else if (kind !== 'playlist') {
      if (typeof value !== 'boolean') throw error(400, 'bad_favorite', 'Favorito inválido.');
      data = value ? 'true' : null;
    }
    if (data === (previous?.value ?? null)) return finish('applied');
    if (data !== null && !previous?.value && count.get(...keys, kind).total >= (kind === 'playlist' ? 100 : 2048)) {
      return finish('limit');
    }
    if (data === null && kind !== 'playlist') {
      remove.run(...keys, kind, id);
      advance.get(...keys);
    } else {
      const next = advance.get(...keys).revision;
      write.run(...keys, kind, id, next, data);
      if (data === null) trimDeleted.run(...keys, ...keys);
    }
    return finish('applied');
  }

  return (userId, hostId, data, isDesktop) => transaction(() => {
    if (isDesktop) {
      if (typeof data.libraryId !== 'string' || !uuid.test(data.libraryId)) {
        throw error(400, 'bad_library', 'A biblioteca precisa de uma identidade estável.');
      }
      bind.run(hostId, data.libraryId);
    }
    const libraryId = binding.get(hostId)?.library_id;
    if (!libraryId) throw error(409, 'collection_not_ready', 'Abra o Desktop atualizado e entre na Conta Cobre para ativar a coleção.');
    if (isDesktop && libraryId !== data.libraryId) throw error(409, 'collection_library_changed', 'O Desktop já vinculou outra biblioteca.');
    const keys = [userId, libraryId];
    let result;
    if (data.change !== undefined || data.playback !== undefined) ensure.run(...keys);
    if (data.change !== undefined) result = apply(keys, data.change);
    if (data.playback !== undefined) {
      const { trackIds, index, positionMs } = data.playback || {};
      if (!trackList(trackIds) || !Number.isInteger(index) || index < 0 || index >= trackIds.length ||
          !Number.isSafeInteger(positionMs) || positionMs < 0 || positionMs > 604_800_000) {
        throw error(400, 'bad_playback', 'Posição de reprodução inválida.');
      }
      const time = now();
      play.run(...keys, JSON.stringify({ trackIds, index, positionMs, updatedAt: time }));
      record.run(...keys, trackIds[index], time);
      trimRecent.run(...keys, ...keys);
    }
    const current = revision.get(...keys)?.revision || 0;
    const last = getPlay.get(...keys);
    return {
      revision: current, recent: recent.all(...keys), playback: last ? JSON.parse(last.value) : null,
      ...(data.revision !== current || result === 'conflict' ? {
        entries: list.all(...keys).map(({ kind, id, version, value }) => ({ kind, id, version, value: JSON.parse(value) })),
      } : {}),
      ...(result ? { result } : {}),
    };
  });
}

module.exports = { createCollections };
