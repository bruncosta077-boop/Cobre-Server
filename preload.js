'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cobreApp', {
  closeServer: () => ipcRenderer.invoke('cobre:close-app'),
  openDataFolder: () => ipcRenderer.invoke('cobre:open-data-folder'),
  startupSettings: () => ipcRenderer.invoke('cobre:startup-settings'),
  setStartupEnabled: (enabled) => ipcRenderer.invoke('cobre:set-startup', enabled),
  lastFmStatus: () => ipcRenderer.invoke('cobre:lastfm-status'),
  saveLastFm: (key, secret) => ipcRenderer.invoke('cobre:lastfm-save', key, secret),
  backupSchedule: () => ipcRenderer.invoke('cobre:backup-schedule-status'),
  enableBackupSchedule: (passphrase) => ipcRenderer.invoke('cobre:backup-schedule-enable', passphrase),
  disableBackupSchedule: () => ipcRenderer.invoke('cobre:backup-schedule-disable'),
  exportBackup: (passphrase) => ipcRenderer.invoke('cobre:backup-export', passphrase),
  restoreBackup: (passphrase) => ipcRenderer.invoke('cobre:backup-restore', passphrase),
  checkUpdate: () => ipcRenderer.invoke('cobre:update-check'),
  downloadUpdate: (version) => ipcRenderer.invoke('cobre:update-download', version),
  installUpdate: (version) => ipcRenderer.invoke('cobre:update-install', version),
  configureTls: () => ipcRenderer.invoke('cobre:tls-configure'),
  disableTls: () => ipcRenderer.invoke('cobre:tls-disable'),
});
