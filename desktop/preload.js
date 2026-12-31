'use strict';
const { contextBridge, ipcRenderer } = require('electron');
// Die Oberfläche hat keinen Zugriff auf Node. Sie kann nur diese Aufträge erteilen.
contextBridge.exposeInMainWorld('plan118', {
  auftrag: (name, ...werte) => ipcRenderer.invoke('auftrag', name, werte),
  beiNachlauf: f => ipcRenderer.on('nachlauf', (_, stand) => f(stand)),
  beiUpdate: f => ipcRenderer.on('update', (_, stand) => f(stand))
});
