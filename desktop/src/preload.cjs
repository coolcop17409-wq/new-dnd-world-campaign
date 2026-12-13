const { contextBridge, ipcRenderer } = require('electron');
const methods = new Set(['bootstrap','previewCharacter','previewHomebrew','applyHomebrew','previewSourceImport','confirmSourceImport','createCampaign','openCampaign','submit','retry','saveNote','removeNote','journalPage','savePreferences','searchTranscript','addPortrait','exportDiagnostics','exportCampaign','importCampaign','chooseSaveFolder','openSaveFolder','connect','disconnect','cancel','models','setModel','setReasoning','refreshWorld','refreshVisuals','loadAtlasImage','atlasLayers','openVisualSource','manageUsage','checkContent','adoptContent']);
contextBridge.exposeInMainWorld('game', Object.freeze({
  invoke(method,args={}) {
    if (!methods.has(method)) return Promise.reject(new Error('Unknown command'));
    return ipcRenderer.invoke('solo-dnd:command',method,args);
  },
  onEvent(callback) {
    const listener=(_event,payload)=>callback(payload);
    ipcRenderer.on('solo-dnd:event',listener);
    return ()=>ipcRenderer.removeListener('solo-dnd:event',listener);
  }
}));
