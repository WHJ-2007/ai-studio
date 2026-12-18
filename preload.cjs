const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('electron', {
  pickFolder: () => ipcRenderer.invoke('pickFolder'),
  openFolder: (f) => ipcRenderer.invoke('openFolder', f),
  copyImage: (p) => ipcRenderer.invoke('copyImage', p),
  openDefault: (p) => ipcRenderer.invoke('openDefault', p),
  openWith: (p) => ipcRenderer.invoke('openWith', p),
  revealFile: (p) => ipcRenderer.invoke('revealFile', p),
  pickFiles: () => ipcRenderer.invoke('pickFiles'),
  clipboardImage: () => ipcRenderer.invoke('clipboardImage'),
  min: () => ipcRenderer.send('win-min'),
  max: () => ipcRenderer.send('win-max'),
  close: () => ipcRenderer.send('win-close'),
  isMax: () => ipcRenderer.invoke('win-is-max'),
  onMaxChange: (cb) => ipcRenderer.on('win-max-state', (_, v) => cb(v)),
})
