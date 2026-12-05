'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

function lastFmCredentials(apiKey, apiSecret) {
  const parts = [apiKey, apiSecret].map((part) => typeof part === 'string' ? part.trim().toLowerCase() : '');
  if (!parts.every((part) => /^[a-f0-9]{32}$/.test(part))) return null;
  return { apiKey: parts[0], apiSecret: parts[1] };
}

function readLastFmCredentials(directory, unprotect) {
  try {
    const value = JSON.parse(unprotect(fs.readFileSync(path.join(directory, 'last-fm.bin'))));
    return lastFmCredentials(value.apiKey, value.apiSecret);
  } catch {
    return null;
  }
}

function saveLastFmCredentials(directory, value, protect) {
  const file = path.join(directory, 'last-fm.bin');
  const temp = path.join(directory, 'last-fm-' + randomUUID() + '.tmp');
  try {
    fs.writeFileSync(temp, protect(JSON.stringify(value)), { mode: 0o600, flag: 'wx' });
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

module.exports = { lastFmCredentials, readLastFmCredentials, saveLastFmCredentials };
