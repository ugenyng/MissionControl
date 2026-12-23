const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('missionControl', {
  platform: 'mac',
  loadState: () => ipcRenderer.invoke('state:load'),
  saveState: (state) => ipcRenderer.invoke('state:save', state),
  saveStateSync: (state) => ipcRenderer.sendSync('state:save-sync', state),
  snapshot: (state, reason) => ipcRenderer.invoke('state:snapshot', state, reason),
  exportState: (state) => ipcRenderer.invoke('state:export', state),
  importState: () => ipcRenderer.invoke('state:import'),
  loadSync: () => ipcRenderer.invoke('sync:load'),
  saveSync: (config) => ipcRenderer.invoke('sync:save', config),
  confirm: (options) => ipcRenderer.invoke('dialog:confirm', options),
  onMenu: (handler) => ipcRenderer.on('menu', (_event, action) => handler(action)),
});
