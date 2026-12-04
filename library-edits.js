'use strict';

const { createHash } = require('node:crypto');
const editions = /^[a-f0-9]{64}$/;
const trackIds = /^(?:0|[1-9]\d{0,9})$/;
const coordinate = (n) => Number.isSafeInteger(n) && n >= 0 && n <= 9999;
const cleanText = (value) => typeof value === 'string' && value.length > 0 &&
  value.length <= 180 && !/[\u0000-\u001f\u007f]/.test(value) && value.trim().length > 0;
const coverLimit = 128 * 1024;

function validJpeg(image) {
  if (image.length < 12 || image.length > coverLimit || image.readUInt16BE(0) !== 0xffd8 ||
    image.readUInt16BE(image.length - 2) !== 0xffd9) return false;
  let i = 2;
  while (i + 9 < image.length) {
    if (image[i++] !== 0xff) return false;
    while (i < image.length && image[i] === 0xff) i++;
    const marker = image[i++];
    if (i + 2 > image.length) return false;
    const length = image.readUInt16BE(i);
    if (length < 2 || i + length > image.length) return false;
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (length < 8 || image[i + 2] !== 8 || image[i + 7] !== 3) return false;
      const height = image.readUInt16BE(i + 3), width = image.readUInt16BE(i + 5);
      return height >= 64 && width >= 64 && height <= 720 && width <= 720;
    }
    if (marker === 0xda) return false;
    i += length;
  }
  return false;
}

function createLibraryEdits({ db, transaction, error }) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS metadata_revisions (' +
    ' user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, ' +
    ' host_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE, ' +
    ' revision INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id,host_id)); ' +
    'CREATE TABLE IF NOT EXISTS metadata_edits (' +
    ' user_id TEXT NOT NULL, host_id TEXT NOT NULL, key TEXT NOT NULL, owner TEXT NOT NULL, ' +
    ' value TEXT NOT NULL, image BLOB, PRIMARY KEY(user_id,host_id,key), ' +
    ' FOREIGN KEY(user_id,host_id) REFERENCES metadata_revisions(user_id,host_id) ON DELETE CASCADE);'
  );
  const rev = db.prepare('SELECT revision FROM metadata_revisions WHERE user_id=? AND host_id=?');
  const ensure = db.prepare('INSERT OR IGNORE INTO metadata_revisions(user_id,host_id) VALUES (?,?)');
  const increment = db.prepare('UPDATE metadata_revisions SET revision=revision+1 WHERE user_id=? AND host_id=? RETURNING revision');
  const list = db.prepare('SELECT key,value FROM metadata_edits WHERE user_id=? AND host_id=? AND key>? ORDER BY key LIMIT 161');
  const one = db.prepare('SELECT owner,value,image FROM metadata_edits WHERE user_id=? AND host_id=? AND key=?');
  const count = db.prepare('SELECT count(*) AS total FROM metadata_edits WHERE user_id=? AND host_id=? AND key LIKE ?');
  const remove = db.prepare('DELETE FROM metadata_edits WHERE user_id=? AND host_id=? AND key=? AND owner=?');
  const put = db.prepare('INSERT INTO metadata_edits VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,host_id,key) ' +
    'DO UPDATE SET owner=excluded.owner,value=excluded.value,image=excluded.image');
  const bad = () => error(400, 'bad_metadata_edit', 'Correção de biblioteca inválida.');

  function parse(change) {
    const { key, value } = change || {};
    if (typeof key !== 'string') throw bad();
    const [type, id, extra] = key.split(':');
    if (extra !== undefined || !((type === 'track' && trackIds.test(id || '') && Number(id) <= 0x7fffffff) ||
      (type === 'cover' && editions.test(id || '')))) throw bad();
    if (value === null) return { key, value: null };
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad();
    if (type === 'cover') {
      const { jpeg } = value;
      if (typeof jpeg !== 'string' || jpeg.length > Math.ceil(coverLimit / 3) * 4 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(jpeg)) throw bad();
      const image = Buffer.from(jpeg, 'base64');
      if (!validJpeg(image)) throw bad();
      return { key, value: JSON.stringify({ hash: createHash('sha256').update(image).digest('hex') }), image };
    }
    if (typeof value.edition !== 'string' || !editions.test(value.edition)) throw bad();
    const patch = { edition: value.edition };
    for (const field of ['title', 'artist', 'album', 'albumArtist']) {
      if (value[field] === undefined) continue;
      if (!cleanText(value[field])) throw bad();
      patch[field] = value[field].trim();
    }
    for (const field of ['year', 'disc', 'number']) {
      if (value[field] === undefined) continue;
      if (!coordinate(value[field])) throw bad();
      patch[field] = value[field];
    }
    if (Object.keys(patch).length === 1) throw bad();
    return { key, value: JSON.stringify(patch), image: null };
  }

  return (user, host, device, body) => {
    const keys = [user, host];
    const current = () => rev.get(...keys)?.revision || 0;
    const conflict = () => error(409, 'metadata_revision_changed', 'As correções mudaram. Consulte a biblioteca e tente novamente.');
    if (body.action === 'revision') return { revision: current() };
    if (body.action === 'snapshot') {
      const revision = current();
      if (body.known === revision && body.after === undefined) return { revision, unchanged: true };
      if (body.after !== undefined && (typeof body.after !== 'string' || body.after.length > 70 || body.revision !== revision)) throw conflict();
      const entries = list.all(...keys, body.after || '');
      const rows = entries.slice(0, 160).map((entry) => ({ key: entry.key, value: JSON.parse(entry.value) }));
      return { revision, rows, ...(entries.length > rows.length ? { next: rows.at(-1).key } : {}) };
    }
    if (body.action === 'artwork') {
      if (typeof body.edition !== 'string' || !editions.test(body.edition) ||
        typeof body.hash !== 'string' || !editions.test(body.hash)) throw bad();
      const entry = one.get(...keys, 'cover:' + body.edition);
      if (!entry || JSON.parse(entry.value).hash !== body.hash || !entry.image) throw error(404, 'artwork_missing', 'Capa indisponível.');
      return { jpeg: Buffer.from(entry.image).toString('base64') };
    }
    if (body.action !== 'write' || device.type !== 'mobile') throw error(403, 'metadata_read_only', 'As correções são publicadas pelo Cobre Mobile.');
    if (!Array.isArray(body.changes) || body.changes.length < 1 || body.changes.length > 160 ||
      !Number.isSafeInteger(body.base) || body.base < 0) throw bad();
    const changes = body.changes.map(parse);
    if (new Set(changes.map((item) => item.key)).size !== changes.length) throw bad();
    return transaction(() => {
      if (current() !== body.base) throw conflict();
      ensure.run(...keys);
      let wrote = false;
      let tracks = count.get(...keys, 'track:%').total, covers = count.get(...keys, 'cover:%').total;
      for (const { key, value, image } of changes) {
        const prior = one.get(...keys, key);
        const track = key.startsWith('track:');
        if (value === null) {
          if (remove.run(...keys, key, device.id).changes) {
            if (track) tracks--; else covers--;
            wrote = true;
          }
        } else if (!prior || prior.value !== value || prior.owner !== device.id) {
          if (!prior && (track ? ++tracks > 12000 : ++covers > 256)) throw error(409, 'metadata_limit', 'O limite de correções da biblioteca foi atingido.');
          put.run(...keys, key, device.id, value, image);
          wrote = true;
        }
      }
      return { revision: wrote ? increment.get(...keys).revision : current() };
    });
  };
}

module.exports = { createLibraryEdits, validJpeg };
