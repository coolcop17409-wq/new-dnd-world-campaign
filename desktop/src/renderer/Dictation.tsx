import React,{useLayoutEffect,useRef,useState} from "react";
import {insertDictation} from "./draft-text";
import {playRecording,startCapture,audioError,type Capture} from "./audio-devices";
import {AudioDevices} from "./AudioDevices";
import "./dictation.css";

type Props={
  campaignId:string;
  draft:string;
  disabled:boolean;
  onActive:(active:boolean)=>void;
  setDraft:React.Dispatch<React.SetStateAction<string>>;
  onConfigure:()=>void;
};
type Session={
  key:{campaignId:string;token:string};
  controller:AbortController;
  capture?:Capture;
  wav?:Uint8Array;
  before:string;
  start:number;
  end:number;
  engine?:string;
};
type State="starting"|"listening"|"review"|"finishing";
const input=()=>document.getElementById("chat-input") as HTMLTextAreaElement|null;
const invoke=async (method:string,args:any={})=>{
  const r=await window.game.invoke(method,args);
  if(!r.ok)throw Error(r.error?.message||"Unable to access speech recognition.");
  return r.data;
};
const labels:Record<string,string>={"small.en":"Whisper Small · English",turbo:"Whisper Turbo · multilingual",windows:"Windows Speech · basic"};
type Progress={model:string;received:number;total:number};
type Status={
  available:boolean;
  windows:boolean;
  settings:{engine?:string;vocabulary?:string};
  models:{id:string;installed:boolean;bundled?:boolean;bytes:number}[];
  downloading:Progress|null;
};
export function SpeechSettings(){
  const [status,setStatus]=useState<Status>();
  const [engine,select]=useState("");
  const [vocabulary,write]=useState("");
  const [progress,setProgress]=useState<Progress|null>(null);
  const [message,say]=useState("");
  const [error,fail]=useState("");
  const [working,setWorking]=useState(false);
  useLayoutEffect(()=>{
    let live=true;
    function refresh(initial=false){
      invoke("audioStatus").then((s:Status)=>{
        if(!live)return;
        setStatus(s);
        setProgress(s.downloading);
        if(initial){
          select(s.downloading?.model||(s.available?s.settings.engine||"small.en":s.windows?"windows":""));
          write(s.settings.vocabulary||"");
        }
      }).catch(e=>{if(live)fail(e.message);});
    }
    const dispose=window.game.onEvent(e=>{
      if(e.type==="audioDownload")setProgress(e as Progress);
      if(e.type==="audioDownloadEnd")refresh();
    });
    refresh(true);
    return ()=>{live=false;dispose();};
  },[]);
  async function update(install=false){
    setWorking(true);say("");fail("");
    try{
      const next=install?await invoke("installSpeech",{model:engine}):await invoke("setSpeech",{engine,vocabulary});
      setStatus(next);
      say(install?"Download verified. Choose Save to use this model.":"Saved. Use the microphone in chat to dictate.");
    }catch(e:any){fail(e.message);}
    finally{setWorking(false);}
  }
  const model=status?.models.find(x=>x.id===engine);
  const busy=working||!!progress;
  return <>
    <section className="speech-settings">
      <h3>Dictation</h3>
      {status&&!status.available&&!status.windows&&<p>Use your system’s voice typing in the chat box. Built-in transcription requires Windows x64. You can still test the devices below.</p>}
      {status&&(status.available||status.windows)&&<>
        <p>Audio stays on this computer. ChatGPT receives the edited text only when you send it to the DM.</p>
        <label>Transcription engine
          <select id="speech-engine" disabled={busy} value={engine} onChange={e=>{select(e.target.value);say("");fail("");}}>
            {[...(status.available?status.models.map(m=>m.id):[]),...(status.windows?["windows"]:[])].map(id=>
              <option key={id} value={id}>{labels[id]}{status.settings.engine===id?" · current":""}</option>)}
          </select>
        </label>
        {model&&<p>{engine==="turbo"?"Detects the spoken language. Try Small for faster English transcription.":"Optimized for English dictation."} {model.bundled?"Included with the app.":model.installed?"Installed.":!status.available?"The local speech runtime is unavailable on this device.":"One-time download from Hugging Face."}</p>}
        {engine==="windows"&&<p>Uses the built-in Windows recognizer offline. Accuracy depends on the installed speech language. Spelling hints are unavailable.</p>}
        {engine!=="windows"&&<label>Spelling hints · optional, shared across your local campaigns
          <input id="speech-vocabulary" maxLength={280} disabled={busy} value={vocabulary}
            placeholder="Names or places, separated by commas" onChange={e=>{write(e.target.value);say("");}}/>
        </label>}
        {progress?<div className="speech-progress">
          <progress aria-label="Speech model download" max={Math.max(1,progress.total)} value={progress.received}/>
          <span>{Math.floor(100*progress.received/Math.max(1,progress.total))}%</span>
          <button type="button" onClick={()=>invoke("cancelSpeechInstall").catch(e=>fail(e.message))}>Cancel</button>
        </div>:model&&!model.installed?
          <button type="button" className="secondary" id="install-speech" disabled={busy||!status.available} onClick={()=>update(true)}>Download · {Math.round(model.bytes/1000000)} MB</button>:
          <button type="button" className="secondary" id="save-speech" disabled={busy||(!model&&engine!=="windows")} onClick={()=>update()}>Save dictation settings</button>}
        <p role="status">{message||"Dictation adds editable text to the draft. Only Send submits a turn."}</p>
      </>}
      {error&&<p className="inline-error" role="alert">{error}</p>}
    </section>
    <AudioDevices/>
  </>;
}

export function Dictation({campaignId,draft,disabled,onActive,setDraft,onConfigure}:Props){
  const current=useRef<Session|null>(null);
  const [stage,setStage]=useState<State|null>(null);
  const [level,setLevel]=useState(0);
  const [error,setError]=useState("");
  const [seconds,setSeconds]=useState(0);
  const [preview,savePreview]=useState<{wav:Uint8Array;value:string;retry?:Pick<Session,"start"|"end">}|null>(null);
  const player=useRef<AbortController|null>(null);
  const [playing,setPlaying]=useState(false);
  function stopPlayback(){
    player.current?.abort();player.current=null;setPlaying(false);
  }
  function discard(){
    stopPlayback();
    preview?.wav.fill(0);
    savePreview(null);
  }
  async function replay(){
    if(!preview||disabled)return;
    if(player.current){stopPlayback();return;}
    const job=new AbortController();
    player.current=job;setPlaying(true);setError("");
    try{await playRecording(preview.wav,job.signal);}
    catch(e){if(!job.signal.aborted)setError(audioError(e));}
    finally{if(player.current===job)stopPlayback();}
  }
  useLayoutEffect(()=>{
    if(preview&&draft!==preview.value)discard();
    if(disabled)stopPlayback();
  },[draft,preview,disabled]);
  useLayoutEffect(()=>()=>{player.current?.abort();preview?.wav.fill(0);},[preview]);
  function clear(){
    const session=current.current;
    current.current=null;
    session?.controller.abort();
    session?.capture?.cancel();
    session?.wav?.fill(0);
    onActive(false);
    setStage(null);
  }
  function cancel(){
    const session=current.current;
    if(!session)return;
    clear();
    void invoke("cancelDictation",session.key).catch(()=>{});
  }
  function fail(session:Session,message:string){
    if(current.current!==session)return;
    cancel();setError(message);input()?.focus();
  }
  useLayoutEffect(()=>{
    const dispose=window.game.onEvent(e=>{
      if(e.type==="dictation"&&e.campaignId===campaignId&&current.current&&e.token===current.current.key.token){
        clear();
        setError("Recording cancelled. Your draft is unchanged.");
      }
    });
    function escape(e:KeyboardEvent){
      if(current.current&&e.key==="Escape"){e.preventDefault();cancel();input()?.focus();}
    }
    window.addEventListener("keydown",escape);
    return ()=>{dispose();window.removeEventListener("keydown",escape);cancel();};
  },[campaignId]);
  useLayoutEffect(()=>{if(disabled)cancel();},[disabled]);
  useLayoutEffect(()=>{
    if(stage!=="listening")return;
    const timer=setInterval(()=>setSeconds(n=>n+1),1000);
    return ()=>clearInterval(timer);
  },[stage]);
  async function start(){
    const el=input();
    if(disabled||current.current||!el)return;
    discard();
    const session:Session={key:{campaignId,token:crypto.randomUUID()},controller:new AbortController(),before:el.value,start:el.selectionStart,end:el.selectionEnd};
    current.current=session;
    setError("");setLevel(0);setSeconds(0);setStage("starting");onActive(true);
    try {
      const result=await invoke("startDictation",session.key);
      if(current.current!==session)return;
      if(result.setup){clear();onConfigure();return;}
      session.engine=result.engine;
      const capture=await startCapture({
        signal:session.controller.signal,onLevel:setLevel,
        onError:message=>fail(session,message),
        onLimit:()=>{
          if(current.current!==session||!session.capture)return;
          try{
            session.wav=session.capture.stop();
            session.capture=undefined;
            setStage("review");
          }catch(e){fail(session,audioError(e));}
        }
      });
      if(current.current!==session){capture.cancel();return;}
      session.capture=capture;
      setStage("listening");
    }catch(e){fail(session,audioError(e));}
  }
  function retryRecording(){
    if(!preview?.retry||current.current||disabled||preview.value!==draft)return;
    const session:Session={key:{campaignId,token:crypto.randomUUID()},controller:new AbortController(),
      before:draft,...preview.retry,wav:preview.wav.slice()};
    discard();setError("");onActive(true);current.current=session;
    void transcribe(session,true);
  }
  function finish(){
    if(current.current&&(stage==="listening"||stage==="review"))void transcribe(current.current,false);
  }
  async function transcribe(s:Session,retry:boolean){
    setStage("finishing");
    try{
      const wav=s.wav??s.capture?.stop();
      s.capture=undefined;
      if(!wav)throw Error("The microphone is no longer active.");
      s.wav=wav;
      const result=await invoke(retry?"retryDictation":"finishDictation",{...s.key,wav});
      if(current.current!==s)return;
      const el=input();
      if(!el){clear();return;}
      const before=el.value;
      const next=before===s.before?insertDictation(before,result.text,s.start,s.end):insertDictation(before,result.text,before.length,before.length);
      if(next.value.length>20000)throw Error("The transcript would exceed the chat limit. Shorten your draft first.");
      s.wav=undefined;
      savePreview({wav,value:next.value});
      clear();
      setDraft(old=>old===before?next.value:old);
      requestAnimationFrame(()=>{
        if(input()===el&&el.value===next.value){
          el.focus();
          el.setSelectionRange(next.caret,next.caret);
        }
      });
    }catch(e:any){
      // Preserve a failed clip only for the same unedited draft and campaign.
      if(current.current===s&&s.wav&&input()?.value===s.before){
        savePreview({wav:s.wav,value:s.before,retry:{start:s.start,end:s.end}});
        s.wav=undefined;
      }
      fail(s,e.message);
    }
  }
  if(!stage)return <>
    {error&&<div className="mic-error" role="status">{error}
      <button type="button" aria-label="Dismiss dictation message" onClick={()=>setError("")}>×</button></div>}
    {preview?.retry&&<>
      <button type="button" id="retry-dictation" className="mic-replay" disabled={disabled} onClick={retryRecording}>Retry recording</button>
      <button type="button" className="mic-replay" onClick={()=>{discard();setError("");}}>Discard recording</button>
    </>}
    {preview&&<button type="button" className="mic-replay" disabled={disabled} onClick={replay}>{playing?"Stop playback":"Play recording"}</button>}
    <button type="button" id="audio-settings" disabled={disabled} aria-label="Audio settings" title="Audio & dictation" onClick={onConfigure}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
        <path d="M5 3v10m0 5v3m7-18v3m0 5v10m7-18v10m0 5v3"/>
        <circle cx="5" cy="15.5" r="2.5"/><circle cx="12" cy="8.5" r="2.5"/><circle cx="19" cy="15.5" r="2.5"/>
      </svg>
    </button>
    <button type="button" id="dictate-draft" disabled={disabled}
      aria-label="Dictate message" title="Dictate to draft" onClick={start}>
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
        <rect x="9" y="2" width="6" height="13" rx="3"/>
        <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6"/>
      </svg>
    </button>
  </>;
  const engine=current.current?.engine;
  return <div className="mic-active">
    {engine&&<small>{labels[engine]} · on this device</small>}
    <span role="status">{stage==="listening"&&<i aria-hidden/>}{stage==="starting"?"Starting microphone…":stage==="finishing"?"Transcribing…":stage==="review"?"Two-minute limit · ready to transcribe":
      "Listening · "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")}
      {stage==="listening"&&<meter aria-label="Microphone level" min={0} max={1} value={level}/>}</span>
    <button type="button" aria-label="Cancel dictation" onClick={()=>{cancel();input()?.focus();}}>Cancel</button>
    <button type="button" id="finish-dictation" aria-label="Finish dictation" className="mic-done" disabled={stage!=="listening"&&stage!=="review"} onClick={finish}>Done</button>
  </div>;
}
