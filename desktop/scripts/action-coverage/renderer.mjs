// Exercise the built desktop composer and response display against one
// disposable campaign. No live app startup, background jobs or file dialogs.
import {BrowserWindow,ipcMain,app} from 'electron';
import {fileURLToPath} from 'node:url';
import {refreshPlayerView} from '../../src/local-maintenance.mjs';
import {projectAtlasImages} from '../../src/visual-projection.mjs';
import {refreshWork} from '../../src/world-jobs.mjs';
import {gazetteer} from '../../src/world-planning.mjs';
import assert from 'node:assert/strict';

const channel='solo-dnd:command';
let win;
const local=name=>fileURLToPath(new URL('../../'+name,import.meta.url));
async function until(query,reason){
 const deadline=Date.now()+15000;
 while(Date.now()<deadline){
   if(await win.webContents.executeJavaScript(query))return;
   await new Promise(resolve=>setTimeout(resolve,20));
 }
 throw Error('Renderer failed to '+reason);
}

export async function exercise(service,id,prompt,revision,config,out,delta){
 const store=service.store;
 assert.match(store.directory,/[\\/]sdnd-online-[\w-]+[\\/]trial-[\w-]+$/);
 assert.match(store.load(id).name,/^Trial sample\./);
 assert.equal(app.getPath('userData'),process.env.SDND_TEST_USER_DATA);
 if(!win){
   win=new BrowserWindow({show:false,width:1440,height:960,webPreferences:{
     preload:local('src/preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,
     partition:'qa-coverage',backgroundThrottling:false
   }});
   win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
   win.webContents.on('will-navigate',e=>e.preventDefault());
 }
 const project=completedView=>{
   const {view,maintenance}=refreshPlayerView({store,service,campaignId:id,completedView});
   if(!view.pending?.length)refreshWork(store,id);
   return {...projectAtlasImages(store,id,view,null),maintenance,knownPlaces:gazetteer(view.known)};
 };
 let submit=null,requestId,confirmRefresh;
 const refreshed=new Promise(resolve=>{confirmRefresh=resolve});
 ipcMain.handle(channel,async(event,method,args)=>{
   if(event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame)return {ok:false};
   if(method==='bootstrap'&&submit)confirmRefresh();
   if(method==='bootstrap')return {ok:true,data:{view:project(),campaigns:store.list(),model:config.model,
     connection:{connected:true,planEnabled:true},models:[{slug:config.model,display_name:config.model}],modelSettings:{available:true}}};
   if(method!=='submit'||submit||args.campaignId!==id||args.input!==prompt||args.expectedRevision!==revision||!/^[-0-9a-f]{36}$/.test(args.requestId))return {ok:false};
   requestId=args.requestId;
   const tick=Date.now();
   submit=service.submit({campaignId:id,input:prompt,expectedRevision:revision,requestId},(text,meta={})=>{
     delta(text);
     win.webContents.send('solo-dnd:event',{type:'delta',text,reset:meta.reset===true,phase:meta.phase||'responding',requestId:meta.requestId||requestId,campaignId:id});
   }).then(view=>{
     out.serviceMs=Date.now()-tick;
     return {ok:true,data:project(view)};
   },error=>({ok:false,failure:error})).catch(failure=>({ok:false,failure}));
   const answer=await submit;
   return answer.ok?answer:{ok:false,error:{message:'Isolated test interrupted'}};
 });
 try{
   await win.loadFile(local('dist/index.html'));
   await until('!!document.querySelector("#chat-input:not(:disabled)")','load composer');
   await win.webContents.executeJavaScript('('+function(value){
     const field=document.querySelector('#chat-input');
     Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field),'value').set.call(field,value);
     field.dispatchEvent(new Event('input',{bubbles:true}));
   }.toString()+')('+JSON.stringify(prompt)+')');
   await until('!!document.querySelector(".send-button:not(:disabled)")','enable Send');
   out.clicked=Date.now();
   await win.webContents.executeJavaScript('document.querySelector(".send-button").click()');
   for(let i=0;i<300&&!submit;i++)await new Promise(r=>setTimeout(r,10));
   assert.ok(submit,'Renderer never submitted');
   const answer=await submit;
   if(!answer.ok){
     // The real renderer asks for the pending request after a failed
     // submission. Keep its IPC handler and database alive through that read.
     await Promise.race([refreshed,new Promise(r=>setTimeout(r,2000))]);
     throw answer.failure;
   }
   await until('!!document.querySelector(\'.dm[data-request="'+requestId+'"] .message-body\')?.innerText.trim() && document.querySelector("#chat-input:not(:disabled)")?.value===""','display answer and clear composer');
   await win.webContents.executeJavaScript('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
   out.uiMs=Date.now()-out.clicked;
   return requestId;
 }finally{
   ipcMain.removeHandler(channel);
 }
}
