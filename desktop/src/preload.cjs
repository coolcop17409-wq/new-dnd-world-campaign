const { contextBridge, ipcRenderer } = require('electron');
const methods = new Set(['startDictation','finishDictation','cancelDictation','bootstrap','previewCharacter','previewHomebrew','applyHomebrew','previewSourceImport','confirmSourceImport','createCampaign','openCampaign','submit','retry','saveNote','removeNote','journalPage','savePreferences','searchTranscript','addPortrait','exportDiagnostics','exportCampaign','importCampaign','chooseSaveFolder','openSaveFolder','connect','disconnect','cancel','models','setModel','setReasoning','refreshWorld','adoptWorld','refreshVisuals','loadAtlasImage','atlasLayers','openVisualSource','manageUsage','checkContent','adoptContent']);
// Renderer script alone cannot turn the microphone on. A physical click or
// keyboard activation of the microphone must be in progress in the trusted UI.
let microphoneClick=false;
window.addEventListener('click', event=>{
  microphoneClick=event.isTrusted && !!event.target?.closest?.('button#dictate-draft');
  if(microphoneClick)setTimeout(()=>{microphoneClick=false},0);
},true);
contextBridge.exposeInMainWorld('game', Object.freeze({
  invoke(method,args={}) {
    if (!methods.has(method)) return Promise.reject(new Error('Unknown command'));
    if(method==='startDictation'){
      if(!microphoneClick)return Promise.reject(new Error('Click the microphone to start dictation.'));
      microphoneClick=false;
    }
    return ipcRenderer.invoke('solo-dnd:command',method,args);
  },
  onEvent(callback) {
    const listener=(_event,payload)=>callback(payload);
    ipcRenderer.on('solo-dnd:event',listener);
    return ()=>ipcRenderer.removeListener('solo-dnd:event',listener);
  }
}));
