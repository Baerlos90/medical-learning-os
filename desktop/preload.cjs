'use strict';
// Ponte minimo e tipizzato tra l'app e il sistema: solo backup su cartella e apertura cartelle.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mlosDesktop', {
  isDesktop: true,
  info: () => ipcRenderer.invoke('mlos:info'),
  backupGet: () => ipcRenderer.invoke('mlos:backup:get'),
  backupChoose: () => ipcRenderer.invoke('mlos:backup:choose'),
  backupClear: () => ipcRenderer.invoke('mlos:backup:clear'),
  backupList: () => ipcRenderer.invoke('mlos:backup:list'),
  backupWrite: (name, text) => ipcRenderer.invoke('mlos:backup:write', name, text),
  backupRemove: (name) => ipcRenderer.invoke('mlos:backup:remove', name),
  openDataDir: () => ipcRenderer.invoke('mlos:open:data'),
  openBackupDir: () => ipcRenderer.invoke('mlos:open:backup'),
  onBeforeClose: (cb) => {
    ipcRenderer.removeAllListeners('mlos:before-close');
    ipcRenderer.on('mlos:before-close', async () => {
      try {
        await cb();
      } finally {
        ipcRenderer.send('mlos:close-ready');
      }
    });
  },
});
