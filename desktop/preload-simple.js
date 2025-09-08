const { contextBridge, ipcRenderer } = require('electron');

// Expose simple API to renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  checkBrunoCLI: () => ipcRenderer.invoke('check-bruno-cli'),
  listCollections: (customPath) => ipcRenderer.invoke('list-collections', customPath),
  selectCollectionsFolder: () => ipcRenderer.invoke('select-collections-folder'),
  selectDataFile: () => ipcRenderer.invoke('select-data-file'),
  runCollection: (options) => ipcRenderer.invoke('run-collection', options)
});

console.log('🔗 Preload script loaded');
