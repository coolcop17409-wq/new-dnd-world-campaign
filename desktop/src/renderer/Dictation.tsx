import React,{useLayoutEffect,useRef,useState} from "react";
import {insertDictation} from "./draft-text";
import "./dictation.css";

type Props={
  campaignId:string;
  disabled:boolean;
  onActive:(active:boolean)=>void;
  setDraft:React.Dispatch<React.SetStateAction<string>>;
};
type Session={campaignId:string;token:string};
type State="starting"|"listening"|"finishing";
const input=()=>document.getElementById("chat-input") as HTMLTextAreaElement|null;
const invoke=async (method:string,id:Session)=>{
  const r=await window.game.invoke(method,id);
  if(!r.ok)throw Error(r.error?.message||"Unable to access speech recognition.");
  return r.data;
};

export function Dictation({campaignId,disabled,onActive,setDraft}:Props){
  const current=useRef<Session|null>(null);
  const [stage,setStage]=useState<State|null>(null);
  const [preview,setPreview]=useState("");
  const [error,setError]=useState("");
  const [seconds,setSeconds]=useState(0);
  function clear(){
    current.current=null;
    onActive(false);
    setStage(null);
    setPreview("");
  }
  function cancel(){
    const key=current.current;
    if(!key)return;
    clear();
    void invoke("cancelDictation",key).catch(()=>{});
  }
  useLayoutEffect(()=>{
    const dispose=window.game.onEvent(e=>{
      if(e.type!=="dictation"||e.campaignId!==campaignId||!current.current||e.token!==current.current.token)return;
      if(e.stage==="listening"||e.stage==="finishing"){
        setStage(e.stage);
        if(e.preview)setPreview(e.preview);
        return;
      }
      clear();
      const el=input();
      if(e.stage==="error"){setError(e.message);return;}
      if(e.stage!=="complete"||!el||!e.text)return;
      const before=el.value;
      const next=insertDictation(before,e.text,el.selectionStart,el.selectionEnd);
      // A later draft edit wins the race. Never discard it.
      setDraft(old=>old===before?next.value:insertDictation(old,e.text,old.length,old.length).value);
      requestAnimationFrame(()=>{
        if(input()===el&&el.value===next.value){
          el.focus();
          el.setSelectionRange(next.caret,next.caret);
        }
      });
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
    if(disabled||current.current)return;
    const id={campaignId,token:crypto.randomUUID()};
    current.current=id;
    setError("");setSeconds(0);setStage("starting");onActive(true);
    try {await invoke("startDictation",id);}
    catch(e:any){
      if(current.current===id){clear();setError(e.message);input()?.focus();}
    }
  }
  async function finish(){
    const id=current.current;
    if(!id||stage!=="listening")return;
    setStage("finishing");
    try {
      if(!await invoke("finishDictation",id)&&current.current===id)throw Error("The microphone is no longer active.");
    } catch(e:any){if(current.current===id){cancel();setError(e.message);}}
  }

  if(!stage)return <>
    {error&&<div className="mic-error" role="status">{error}
      <button type="button" aria-label="Dismiss dictation message" onClick={()=>setError("")}>×</button></div>}
    <button type="button" id="dictate-draft" disabled={disabled}
      aria-label="Dictate message" title="Dictate to draft · Local Windows speech recognition" onClick={start}>
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
        <rect x="9" y="2" width="6" height="13" rx="3"/>
        <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6"/>
      </svg>
    </button>
  </>;
  return <div className="mic-active">
    {preview&&<div className="mic-preview" ref={el=>{if(el)el.scrollTop=el.scrollHeight;}}>{preview}</div>}
    <span role="status"><i aria-hidden/>{stage==="starting"?"Starting microphone…":stage==="finishing"?"Finishing…":
      "Listening · "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")}</span>
    <button type="button" aria-label="Cancel dictation" onClick={()=>{cancel();input()?.focus();}}>Cancel</button>
    <button type="button" aria-label="Finish dictation" className="mic-done" disabled={stage!=="listening"} onClick={finish}>Done</button>
  </div>;
}
