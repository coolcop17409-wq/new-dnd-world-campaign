const { contextBridge, ipcRenderer } = require('electron');
const methods = new Set(['imageDiagnostics','audioStatus','setSpeech','installSpeech','cancelSpeechInstall','permitAudioInput','startDictation','finishDictation','retryDictation','cancelDictation','bootstrap','previewCharacter','previewHomebrew','applyHomebrew','previewSourceImport','confirmSourceImport','createCampaign','openCampaign','submit','retry','editUnstartedRequest','saveNote','removeNote','journalPage','savePreferences','searchTranscript','addPortrait','exportDiagnostics','exportCampaign','deleteCampaign','importCampaign','chooseSaveFolder','openSaveFolder','connect','disconnect','cancel','models','setModel','setReasoning','refreshWorld','adoptWorld','refreshVisuals','loadAtlasImage','atlasLayers','openVisualSource','manageUsage','worldJobStatus','setWorldJobs','checkWorldJobs']);
// Renderer script alone cannot turn the microphone on. A physical click or
// keyboard activation of the microphone must be in progress in the trusted UI.
let clicked='';
window.addEventListener('click', event=>{
  clicked=event.isTrusted ? event.target?.closest?.('button')?.id || '' : '';
  if(clicked)setTimeout(()=>{clicked=''},0);
},true);
const gestures=new Map([
  ['startDictation',['dictate-draft']],['finishDictation',['finish-dictation']],['retryDictation',['retry-dictation']],
  ['permitAudioInput',['audio-enable-devices','audio-test-input']],
  ['installSpeech',['install-speech']],['setSpeech',['save-speech']]
]);
contextBridge.exposeInMainWorld('game', Object.freeze({
  invoke(method,args={}) {
    if (!methods.has(method)) return Promise.reject(new Error('Unknown command'));
    if(gestures.has(method)){
      if(!gestures.get(method).includes(clicked))return Promise.reject(new Error('Use the microphone or audio settings button directly.'));
      clicked='';
    }
    return ipcRenderer.invoke('solo-dnd:command',method,args);
  },
  onEvent(callback) {
    const listener=(_event,payload)=>callback(payload);
    ipcRenderer.on('solo-dnd:event',listener);
    return ()=>ipcRenderer.removeListener('solo-dnd:event',listener);
  }
}));
