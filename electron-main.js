'use strict';

const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const { app, BrowserWindow, dialog, ipcMain, shell, Tray, Menu, nativeImage, safeStorage } = require('electron');
const { createServer } = require('./server');
const { createDashboard } = require('./dashboard');
const { createBackup, openBackup, MAX_ARCHIVE_BYTES } = require('./backup');
const { createAutomaticBackups } = require('./backup-schedule');
const { checkForUpdate, prepareUpdate, verifyDownloadedUpdate, cleanupTemporaryInstallers } = require('./update');
const { validateTlsPair, readConfiguredTlsPair, saveTlsPair, removeTlsPair } = require('./tls-config');
const { lastFmCredentials, readLastFmCredentials, saveLastFmCredentials } = require('./last-fm-settings');

const apiPort = Number(process.env.PORT || 8080);
const dashboardPort = Number(process.env.DASHBOARD_PORT || 8788);
const apiHost = process.env.HOST || '0.0.0.0';
const dataDirectory = process.env.DATA_DIR || path.join(app.getPath('userData'), 'data');
let apiServer;
let dashboardServer;
let mainWindow;
let tray;
let quitting = false;
let preparedUpdate = null;
let automaticBackups;
let backupTimer;
let lastFmLocal = null;
const lastFmEnvironment = lastFmCredentials(process.env.COBRE_LASTFM_API_KEY, process.env.COBRE_LASTFM_API_SECRET);

function secureBackupStorage() {
  if (!safeStorage.isEncryptionAvailable() || safeStorage.getSelectedStorageBackend?.() === 'basic_text') {
    throw new Error('O armazenamento seguro do sistema está indisponível.');
  }
}

app.setName('Cobre Server');
app.setAppUserModelId('app.cobre.server');

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) app.quit();

function listen(server, port, host) {
  return new Promise((resolve, reject) => {
    const onError = (error) => { server.removeListener('listening', onListening); reject(error); };
    const onListening = () => { server.removeListener('error', onError); resolve(); };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

const panelReleaseDelay = 120_000;
function createWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) { if (!mainWindow.isVisible()) mainWindow.show(); mainWindow.focus(); return; }
  const panelUrl = `http://127.0.0.1:${dashboardPort}/`;
  mainWindow = new BrowserWindow({
    width: 1260, height: 860, minWidth: 980, minHeight: 680,
    title: 'Cobre Server', backgroundColor: '#111110', show: false, autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true,
    },
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, target) => {
    if (new URL(target).origin !== new URL(panelUrl).origin) event.preventDefault();
  });
  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.on('close', (event) => {
    if (!quitting && tray) { event.preventDefault(); mainWindow?.hide(); }
  });
  // Na bandeja, o servidor segue ligado sem o painel: depois de dois minutos a janela é liberada e reabre sob demanda.
  const panel = mainWindow;
  let release;
  panel.on('hide', () => {
    clearTimeout(release);
    release = setTimeout(() => { if (!quitting && tray && !panel.isDestroyed() && !panel.isVisible()) panel.destroy(); }, panelReleaseDelay);
  });
  panel.on('show', () => clearTimeout(release));
  panel.on('closed', () => { clearTimeout(release); if (mainWindow === panel) mainWindow = null; });
  mainWindow.loadURL(panelUrl);
}

function createTray() {
  if (tray) return tray;
  const icon = nativeImage.createFromPath(path.join(__dirname, 'icon.png'));
  if (icon.isEmpty()) throw new Error('O ícone da área de notificação não foi encontrado.');
  tray = new Tray(icon.resize({ width: 16, height: 16 }));
  tray.setToolTip('Cobre Server · conexão com os aplicativos Cobre');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir Cobre Server', click: createWindow },
    { label: 'Cobre ID disponível na rede local', enabled: false },
    { type: 'separator' },
    { label: 'Encerrar servidor…', click: () => app.quit() },
  ]));
  tray.on('double-click', createWindow);
  return tray;
}

function startupSettings() {
  const supported = process.platform === 'win32' && app.isPackaged;
  return { supported, enabled: supported && app.getLoginItemSettings().openAtLogin };
}

function setStartupEnabled(enabled) {
  if (process.platform !== 'win32' || !app.isPackaged) throw new Error('Esta opção fica disponível na versão instalada do Cobre Server no Windows.');
  app.setLoginItemSettings({ openAtLogin: Boolean(enabled), path: process.execPath, args: ['--background'], name: 'Cobre Server' });
  return startupSettings();
}

ipcMain.handle('cobre:close-app', async () => {
  if (quitting) return true;
  const answer = await dialog.showMessageBox(mainWindow, {
    type: 'question', title: 'Fechar Cobre Server', message: 'Fechar o Cobre Server?',
    detail: 'Os aparelhos deixarão de acessar o Cobre ID por esta instância.',
    buttons: ['Continuar aberto', 'Fechar servidor'], defaultId: 0, cancelId: 0,
  });
  if (answer.response === 1) app.quit();
  return answer.response === 1;
});

ipcMain.handle('cobre:open-data-folder', async () => {
  await shell.openPath(dataDirectory);
  return true;
});

function assertDashboardSender(event) {
  let origin = '';
  try { origin = new URL(event.senderFrame?.url || '').origin; } catch {}
  if (origin !== `http://127.0.0.1:${dashboardPort}`) throw new Error('A atualização só pode ser controlada pelo painel local do Cobre Server.');
}

ipcMain.handle('cobre:startup-settings', (event) => { assertDashboardSender(event); return startupSettings(); });
ipcMain.handle('cobre:set-startup', (event, enabled) => { assertDashboardSender(event); return setStartupEnabled(enabled); });
ipcMain.handle('cobre:lastfm-status', (event) => {
  assertDashboardSender(event);
  return { configured: !!(lastFmLocal ?? lastFmEnvironment) };
});
ipcMain.handle('cobre:lastfm-save', (event, apiKey, apiSecret) => {
  assertDashboardSender(event);
  const credentials = lastFmCredentials(apiKey, apiSecret);
  if (!credentials) throw new Error('Confira a chave e o segredo do aplicativo no Last.fm.');
  secureBackupStorage();
  saveLastFmCredentials(dataDirectory, credentials, (value) => safeStorage.encryptString(value));
  lastFmLocal = credentials;
  return { configured: true };
});

ipcMain.handle('cobre:update-check', async (event) => {
  assertDashboardSender(event);
  if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('O atualizador integrado está disponível para Windows 64 bits.');
  return checkForUpdate(app.getVersion());
});

ipcMain.handle('cobre:update-download', async (event, version) => {
  assertDashboardSender(event);
  if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('O atualizador integrado está disponível para Windows 64 bits.');
  if (typeof version !== 'string' || version.length > 40) throw new Error('A versão solicitada é inválida.');
  const next = await prepareUpdate(version, app.getVersion(), app.getPath('temp'));
  if (preparedUpdate?.path) await fs.promises.rm(preparedUpdate.path, { force: true }).catch(() => {});
  preparedUpdate = next;
  return { version: next.version, size: next.size };
});

ipcMain.handle('cobre:update-install', async (event, version) => {
  assertDashboardSender(event);
  if (!preparedUpdate || preparedUpdate.version !== version || !await verifyDownloadedUpdate(preparedUpdate)) {
    throw new Error('O instalador preparado não existe ou foi alterado. Baixe novamente antes de instalar.');
  }
  const error = await shell.openPath(preparedUpdate.path);
  if (error) throw new Error(`Não foi possível abrir o instalador: ${error}`);
  setTimeout(() => app.quit(), 500);
  return true;
});

ipcMain.handle('cobre:tls-configure', async (event) => {
  assertDashboardSender(event);
  const certificate = await dialog.showOpenDialog(mainWindow, {
    title: 'Escolher certificado HTTPS em PEM', properties: ['openFile'],
    filters: [{ name: 'Certificados PEM ou CRT', extensions: ['pem', 'crt', 'cer'] }],
  });
  if (certificate.canceled || !certificate.filePaths[0]) return false;
  const privateKey = await dialog.showOpenDialog(mainWindow, {
    title: 'Escolher chave privada HTTPS em PEM', properties: ['openFile'],
    filters: [{ name: 'Chaves privadas PEM', extensions: ['pem', 'key'] }],
  });
  if (privateKey.canceled || !privateKey.filePaths[0]) return false;
  const certStat = fs.statSync(certificate.filePaths[0]), keyStat = fs.statSync(privateKey.filePaths[0]);
  if (certStat.size > 2 * 1024 * 1024 || keyStat.size > 2 * 1024 * 1024) throw new Error('Certificado e chave devem ter até 2 MB cada.');
  const valid = validateTlsPair(fs.readFileSync(certificate.filePaths[0]), fs.readFileSync(privateKey.filePaths[0]));
  const answer = await dialog.showMessageBox(mainWindow, {
    type: 'warning', title: 'Ativar HTTPS para o Cobre Server',
    message: 'Trocar a API de HTTP para HTTPS e reiniciar o Server?',
    detail: `Certificado: ${valid.subject}\nVálido para: ${valid.hosts.join(', ') || 'o certificado não declara nomes/IP (SAN)'}\nVálido até: ${valid.validTo}\n\nDepois do reinício, atualize o endereço do Server nos aplicativos para HTTPS e use um endereço incluído no certificado. Certificados autoassinados ou não confiáveis ainda serão recusados pelos aparelhos. O Cobre Server guardará a chave no perfil deste Windows.`,
    buttons: ['Cancelar', 'Ativar HTTPS e reiniciar'], defaultId: 0, cancelId: 0,
  });
  if (answer.response !== 1) return false;
  saveTlsPair(dataDirectory, valid.cert, valid.key);
  app.relaunch(); app.quit();
  return true;
});

ipcMain.handle('cobre:tls-disable', async (event) => {
  assertDashboardSender(event);
  const answer = await dialog.showMessageBox(mainWindow, {
    type: 'warning', title: 'Desativar HTTPS',
    message: 'Voltar a API do Cobre Server para HTTP?',
    detail: 'Os aplicativos precisarão voltar a usar o endereço HTTP. O tráfego na rede local deixará de ser criptografado.',
    buttons: ['Manter HTTPS', 'Desativar e reiniciar'], defaultId: 0, cancelId: 0,
  });
  if (answer.response !== 1) return false;
  removeTlsPair(dataDirectory);
  app.relaunch(); app.quit();
  return true;
});

ipcMain.handle('cobre:backup-schedule-status', () => automaticBackups?.state());
ipcMain.handle('cobre:backup-schedule-enable', async (_event, passphrase) => {
  secureBackupStorage();
  const selected = await dialog.showOpenDialog(mainWindow, {
    title: 'Escolher onde guardar as cópias diárias do Cobre Server',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (selected.canceled || !selected.filePaths[0]) return null;
  return automaticBackups.enable(selected.filePaths[0], passphrase);
});
ipcMain.handle('cobre:backup-schedule-disable', () => automaticBackups.disable());

ipcMain.handle('cobre:backup-export', async (_event, passphrase) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Salvar cópia de segurança do Cobre Server',
    defaultPath: `Cobre-Server-backup-${new Date().toISOString().slice(0, 10)}.cobre-backup`,
    filters: [{ name: 'Backup criptografado do Cobre Server', extensions: ['cobre-backup'] }],
  });
  if (result.canceled || !result.filePath) return false;
  const snapshotPath = path.join(os.tmpdir(), `cobre-server-${crypto.randomUUID()}.db`);
  const tempOutput = `${result.filePath}.${crypto.randomUUID()}.tmp`;
  try {
    apiServer.createDatabaseSnapshot(snapshotPath);
    const secretKey = fs.readFileSync(path.join(dataDirectory, 'secret.key'));
    const archive = createBackup({ database: fs.readFileSync(snapshotPath), secretKey, passphrase, version: app.getVersion() });
    fs.writeFileSync(tempOutput, archive, { flag: 'wx' });
    fs.renameSync(tempOutput, result.filePath);
    return true;
  } finally {
    for (const file of [snapshotPath, tempOutput]) { try { fs.rmSync(file, { force: true }); } catch {} }
  }
});

ipcMain.handle('cobre:backup-restore', async (_event, passphrase) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Escolher cópia de segurança do Cobre Server', properties: ['openFile'],
    filters: [{ name: 'Backup criptografado do Cobre Server', extensions: ['cobre-backup'] }],
  });
  if (result.canceled || !result.filePaths[0]) return false;
  const backupPath = result.filePaths[0];
  const stat = fs.statSync(backupPath);
  if (stat.size > MAX_ARCHIVE_BYTES) throw new Error('O arquivo de backup excede o limite permitido.');
  const restored = openBackup(fs.readFileSync(backupPath), passphrase);
  const staging = fs.mkdtempSync(path.join(dataDirectory, '.restore-'));
  const candidateDb = path.join(staging, 'cobre-id.db');
  const candidateKey = path.join(staging, 'secret.key');
  let check, validationError;
  try {
    fs.writeFileSync(candidateDb, restored.database, { flag: 'wx' });
    fs.writeFileSync(candidateKey, restored.secretKey, { flag: 'wx' });
    check = new DatabaseSync(candidateDb, { readOnly: true });
    const integrity = check.prepare('PRAGMA integrity_check').get();
    if (integrity?.integrity_check !== 'ok') throw new Error('A verificação de integridade do banco não passou.');
    const names = new Set(check.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name));
    for (const table of ['users', 'devices', 'refresh', 'device_codes']) if (!names.has(table)) throw new Error('O banco não pertence a uma instância compatível do Cobre Server.');
  } catch (error) { validationError = error; }
  finally { check?.close(); }
  if (validationError) {
    fs.rmSync(staging, { recursive: true, force: true });
    throw validationError;
  }

  let answer;
  try {
    answer = await dialog.showMessageBox(mainWindow, {
      type: 'warning', title: 'Restaurar cópia de segurança',
      message: 'Substituir os dados desta instância?',
      detail: `Contas e dispositivos atuais serão substituídos. Antes disso, será criada ao lado do arquivo escolhido uma cópia criptografada dos dados atuais com a mesma senha. O Server reiniciará ao concluir${restored.createdAt ? ` (backup de ${restored.createdAt})` : ''}.`,
      buttons: ['Cancelar', 'Criar cópia e restaurar'], defaultId: 0, cancelId: 0,
    });
  } catch (error) {
    fs.rmSync(staging, { recursive: true, force: true });
    throw error;
  }
  if (answer.response !== 1) { fs.rmSync(staging, { recursive: true, force: true }); return false; }

  const currentSnapshot = path.join(staging, 'current.db');
  let currentBackupPath = '';
  try {
    apiServer.createDatabaseSnapshot(currentSnapshot);
    const currentArchive = createBackup({
      database: fs.readFileSync(currentSnapshot),
      secretKey: fs.readFileSync(path.join(dataDirectory, 'secret.key')),
      passphrase, version: app.getVersion(),
    });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    currentBackupPath = path.join(path.dirname(backupPath), `Cobre-Server-antes-da-restauracao-${stamp}.cobre-backup`);
    fs.writeFileSync(currentBackupPath, currentArchive, { flag: 'wx' });
  } catch (error) {
    fs.rmSync(staging, { recursive: true, force: true });
    throw new Error(`Não consegui criar a cópia de segurança atual; os dados não foram alterados. ${error.message}`);
  }

  const dbPath = path.join(dataDirectory, 'cobre-id.db');
  const keyPath = path.join(dataDirectory, 'secret.key');
  const priorDb = path.join(staging, 'prior.db');
  const priorKey = path.join(staging, 'prior.key');
  let closed = false;
  try {
    await Promise.all([
      new Promise((resolve) => dashboardServer?.listening ? dashboardServer.close(resolve) : resolve()),
      new Promise((resolve) => apiServer?.listening ? apiServer.close(resolve) : resolve()),
    ]);
    apiServer.close_db();
    closed = true;
    fs.renameSync(dbPath, priorDb);
    fs.renameSync(keyPath, priorKey);
    fs.renameSync(candidateDb, dbPath);
    fs.renameSync(candidateKey, keyPath);
  } catch (error) {
    try {
      if (fs.existsSync(priorDb)) { fs.rmSync(dbPath, { force: true }); fs.renameSync(priorDb, dbPath); }
      if (fs.existsSync(priorKey)) { fs.rmSync(keyPath, { force: true }); fs.renameSync(priorKey, keyPath); }
    } catch (rollbackError) {
      fs.rmSync(staging, { recursive: true, force: true });
      app.relaunch(); app.exit(1);
      throw new Error(`A restauração falhou e a recuperação automática também falhou. A cópia atual permanece em ${currentBackupPath}. ${rollbackError.message}`);
    }
    if (closed) {
      fs.rmSync(staging, { recursive: true, force: true });
      app.relaunch(); app.exit(1);
      return false;
    }
    throw new Error(`Não foi possível restaurar. A cópia atual permanece em ${currentBackupPath}. ${error.message}`);
  }
  fs.rmSync(staging, { recursive: true, force: true });
  app.relaunch();
  app.exit(0);
  return true;
});

async function start() {
  process.env.DATA_DIR = dataDirectory;
  let tls;
  try { tls = readConfiguredTlsPair(dataDirectory); }
  catch (error) {
    const answer = await dialog.showMessageBox({
      type: 'error', title: 'Certificado HTTPS indisponível',
      message: 'O Cobre Server não pode iniciar com o certificado configurado.',
      detail: `${error.message}\n\nVocê pode corrigir o certificado na pasta de configuração ou desativar HTTPS e voltar para HTTP. A mudança para HTTP só ocorre após esta confirmação.`,
      buttons: ['Sair', 'Desativar HTTPS e usar HTTP'], defaultId: 0, cancelId: 0,
    });
    if (answer.response === 1) { removeTlsPair(dataDirectory); app.relaunch(); app.quit(); return; }
    throw error;
  }
  lastFmLocal = readLastFmCredentials(dataDirectory, (value) => {
    secureBackupStorage();
    return safeStorage.decryptString(value);
  });
  apiServer = createServer({ dataDir: dataDirectory, tls, lastFmCredentials: () => lastFmLocal ?? lastFmEnvironment });
  dashboardServer = createDashboard(apiServer);
  dashboardServer.on('error', (error) => dialog.showErrorBox('Painel do Cobre Server', error.message));
  await listen(apiServer, apiPort, apiHost);
  try {
    await listen(dashboardServer, dashboardPort, '127.0.0.1');
  } catch (error) {
    apiServer.close(); apiServer.close_db();
    throw error;
  }
  automaticBackups = createAutomaticBackups({
    dataDirectory, version: app.getVersion(),
    makeSnapshot: (destination) => apiServer.createDatabaseSnapshot(destination),
    protect: (password) => { secureBackupStorage(); return safeStorage.encryptString(password).toString('base64'); },
    unprotect: (encrypted) => { secureBackupStorage(); return safeStorage.decryptString(Buffer.from(encrypted, 'base64')); },
  });
  backupTimer = setInterval(() => automaticBackups.tick(), 60_000);
  backupTimer.unref();
  setImmediate(() => { if (!quitting) automaticBackups.tick(); });
  try { createTray(); } catch (error) { console.warn('Ícone da área de notificação indisponível:', error.message); }
  if (!process.argv.includes('--background')) createWindow();
}

function closeServices() {
  if (quitting) return;
  quitting = true;
  clearInterval(backupTimer);
  if (dashboardServer?.listening) dashboardServer.close();
  if (apiServer?.listening) apiServer.close();
  if (apiServer) { try { apiServer.close_db(); } catch {} }
  if (tray) { try { tray.destroy(); } catch {} tray = null; }
}

app.whenReady().then(() => hasSingleInstanceLock ? start() : undefined).catch((error) => {
  dialog.showErrorBox('Cobre Server não iniciou', `Não foi possível iniciar a API ou o painel local.\n\n${error.message}\n\nVerifique se as portas ${apiPort} e ${dashboardPort} estão livres.`);
  app.quit();
});
app.whenReady().then(() => cleanupTemporaryInstallers(app.getPath('temp'))).catch(() => {});
app.on('second-instance', createWindow);
app.on('activate', createWindow);
app.on('before-quit', closeServices);
app.on('window-all-closed', () => { if (!tray) app.quit(); });
