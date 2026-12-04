'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createBackup, openBackup, checkPassphrase } = require('./backup');

const DAY = 24 * 60 * 60 * 1000;
const HOUR = DAY / 24;
const COPIES = 7;
const ID = /^[a-f0-9-]{36}$/;
const EMPTY = { enabled: false, lastValidAt: null, lastFile: null, error: null };

function atomicWrite(destination, contents) {
  const temporary = destination + '.' + crypto.randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temporary, contents, { flag: 'wx', mode: 0o600 });
    fs.renameSync(temporary, destination);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

function createAutomaticBackups({ dataDirectory, makeSnapshot, version, protect, unprotect, now = Date.now }) {
  const settings = path.join(dataDirectory, 'automatic-backups.json');
  let plan = null;
  let issue = null;
  let lastAttempt = 0;
  try {
    const saved = JSON.parse(fs.readFileSync(settings, 'utf8'));
    if (!saved || !ID.test(saved.id) || !path.isAbsolute(saved.folder) ||
      typeof saved.password !== 'string' || saved.password.length > 4096 ||
      !Number.isSafeInteger(saved.sequence) || saved.sequence < 0 ||
      !Number.isFinite(saved.lastValidAt) || saved.lastValidAt < 0) {
      throw new Error('Configuração de backup automático inválida.');
    }
    plan = saved;
  } catch (error) {
    if (error.code !== 'ENOENT') issue = 'Abra as configurações para refazer o agendamento.';
  }

  function state() {
    if (!plan) return { ...EMPTY, error: issue };
    const lastFile = plan.sequence > 0 ? copyPath(plan, plan.sequence - 1) : null;
    const accessible = lastFile && fs.existsSync(lastFile);
    return {
      enabled: true, folder: plan.folder,
      lastValidAt: accessible ? new Date(plan.lastValidAt).toISOString() : null,
      lastFile: accessible ? lastFile : null,
      error: issue || (lastFile && !accessible ? 'A última cópia está indisponível na pasta escolhida.' : null),
    };
  }

  function copyPath(config, sequence) {
    return path.join(config.folder, 'Cobre-Server-' + config.id, 'Diario-' + (1 + sequence % COPIES) + '.cobre-backup');
  }

  function writeCopy(config, passphrase) {
    const dir = fs.mkdtempSync(path.join(dataDirectory, '.backup-'));
    const snapshot = path.join(dir, 'cobre-id.db');
    const createdAt = now();
    const output = copyPath(config, config.sequence);
    try {
      makeSnapshot(snapshot);
      const database = fs.readFileSync(snapshot);
      const secretKey = fs.readFileSync(path.join(dataDirectory, 'secret.key'));
      const archive = createBackup({ database, secretKey, passphrase, version, createdAt: new Date(createdAt).toISOString() });
      const restored = openBackup(archive, passphrase);
      if (!restored.database.equals(database) || restored.secretKey.toString() !== secretKey.toString().trim()) {
        throw new Error('Não foi possível confirmar o conteúdo da cópia.');
      }
      fs.mkdirSync(path.dirname(output), { recursive: true });
      atomicWrite(output, archive);
      const next = { ...config, lastValidAt: createdAt, sequence: config.sequence + 1 };
      atomicWrite(settings, JSON.stringify(next));
      plan = next;
      issue = null;
      return state();
    } finally {
      fs.rmSync(snapshot, { force: true });
      fs.rmdirSync(dir);
    }
  }

  function enable(folder, passphrase) {
    checkPassphrase(passphrase);
    const target = fs.realpathSync(folder);
    if (!fs.statSync(target).isDirectory()) throw new Error('Escolha uma pasta de destino.');
    const password = protect(passphrase);
    return writeCopy({ id: crypto.randomUUID(), folder: target, sequence: 0, lastValidAt: 0, password }, passphrase);
  }

  function disable() {
    fs.rmSync(settings, { force: true });
    plan = null;
    issue = null;
    return state();
  }

  function tick() {
    if (!plan || now() - lastAttempt < HOUR ||
      (now() - plan.lastValidAt < DAY && state().lastFile)) return;
    lastAttempt = now();
    try {
      writeCopy(plan, unprotect(plan.password));
    } catch {
      issue = 'A cópia automática falhou. Confira se a pasta e o armazenamento seguro estão disponíveis.';
    }
  }
  return { enable, disable, tick, state };
}

module.exports = { createAutomaticBackups };
