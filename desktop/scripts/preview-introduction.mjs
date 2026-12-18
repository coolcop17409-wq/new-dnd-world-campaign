// Offline, player-facing sample of the same prologue and decisions as the desktop.
// Compile only the public component. The preparation modules stay outside the bundle.
import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {publicIntroduction,firstAdventure} from '../src/first-adventures.mjs';
const dir=fileURLToPath(new URL('../',import.meta.url));
const output=process.argv[2]||join(dir,'release','Solo-DnD-World-First-Steps.html');
const readerOnly=process.argv.includes('--reader');
const guide=publicIntroduction();
const plate=readFileSync(join(dir,'dist','world.png'));
if(createHash('sha256').update(plate).digest('hex')!=='5e69f78a7a403d94ad54784609ad45cc126956c5d8fe4e0dee833f8dead03767')throw Error('Check approved map.');
const css=readFileSync(join(dir,'src/renderer/styles.css'),'utf8');
const shared=css.slice(css.indexOf('/* The prologue'),css.indexOf('.discoveries {',css.indexOf('/* The prologue')));
if(!shared.includes('.world-plate img'))throw Error('Missing shared styles');
const source=`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {rankStarts,propose} from './src/opening-choice-v3.mjs';
import {PlannerView,newDraft} from './src/renderer/OpeningPlanner.tsx';
import {SavedReader} from './src/renderer/OpeningReader.tsx';
const guide=JSON.parse(document.getElementById('public-guide').textContent);
function Reader(){
  const [draft,change]=React.useState(newDraft);
  const [shelf,setShelf]=React.useState(${readerOnly?"'history'":"null"});
  const [bookmarks,save]=React.useState({});
  const plan={draft,change};
  const {start}=rankStarts(guide.starts,draft);
  const dialog=React.useRef(null);
  return <>
    <nav className="world-pages preview-links">
      {!${readerOnly}&&<button type="button" aria-pressed={!shelf} onClick={()=>setShelf(null)}>Beginnings</button>}
      <button type="button" aria-pressed={shelf==='history'} onClick={()=>setShelf('history')}>World history</button>
      <button type="button" aria-pressed={shelf==='peoples'} onClick={()=>setShelf('peoples')}>Races &amp; politics</button>
      <button type="button" aria-pressed={shelf==='stories'} onClick={()=>setShelf('stories')}>Stories</button>
    </nav>
    {shelf?<SavedReader guide={guide} shelf={shelf} switchShelf={setShelf} prefs={bookmarks} save={save}/>:<>
    <PlannerView guide={guide} plan={plan} preview/>
    <footer><button className="reset" onClick={()=>plan.change(newDraft())}>Clear choices</button>
      {start&&<button className="read" onClick={()=>{dialog.current.showModal();dialog.current.querySelector("h1").focus({preventScroll:true});dialog.current.scrollTop=0}}>Step into {start.city} →</button>}
    </footer>
    {start&&<dialog ref={dialog} aria-labelledby="scene" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
      <div className="scene"><span className="eyebrow">{start.place} · {start.city}</span>
        <h1 tabIndex={-1} id="scene">{start.title}</h1>
        <p>{propose(start,plan.draft.hook)}</p>
        <h2>{start.decision}</h2>
        <small>Play continues in the desktop app. This preview saves no campaign.</small>
        <button className="read" onClick={()=>dialog.current.close()}>Return to beginnings</button>
      </div>
    </dialog>}</>}
  </>;
}
createRoot(document.getElementById('root')).render(<Reader/>);`;
const bundle=await build({stdin:{contents:source,resolveDir:dir,loader:'tsx'},bundle:true,write:false,
  target:'es2022',jsx:'automatic',minify:true,define:{'process.env.NODE_ENV':'"production"'},metafile:true});
if(Object.keys(bundle.metafile.inputs).some(path=>/first-adventures/.test(path)))throw Error('Unexpected source in player bundle.');
const js=bundle.outputFiles[0].text.replaceAll('./world.png','data:image/png;base64,'+plate.toString('base64')).replaceAll('</script','<\\/script');
const html=`<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Solo DnD World · ${readerOnly?'World history, races and stories':'First steps'}</title>
<style>
:root{--ink:#174539;--gold:#9a7734;--line:#d4c7a9;--paper:#fffdf5;--warm:#f1ead6;--muted:#54645c}
*{box-sizing:border-box}html{background:#102d28}body{margin:0 auto;max-width:1320px;min-height:100vh;background:#f8f5e9;color:#243630;font:15px/1.55 'Segoe UI',system-ui,sans-serif}
button{font:inherit;color:inherit;cursor:pointer;border:0;background:none;padding:0}
:focus-visible{outline:3px solid #72967a;outline-offset:4px}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:12px}
header{background:#153c34;border-bottom:3px solid #b59b65;color:#fffaf0;padding:20px 4%}
header h1{font:400 clamp(25px,3vw,40px)/1.2 Georgia,serif;margin:6px 0 0}
.eyebrow,header small{font:650 11px/1.5 'Segoe UI',system-ui;letter-spacing:.14em;text-transform:uppercase;color:var(--ink)}
header .eyebrow, header small{color:#e8d3a9}header small{text-align:right}
main{padding:clamp(16px,3vw,37px) 4%}
.text-button{color:#1c634b;font-weight:600}
${shared}
.world-story{border:0;padding:0 0 14px;background:none;border-radius:0;border-bottom:1px solid var(--line)}
.world-story h4{font-size:clamp(25px,2.4vw,36px);margin:10px 0}
.world-story p:first-of-type{font:19px/1.45 Georgia,serif}
.world-story p{font-size:15px}
.world-head .eyebrow,.world-hook .eyebrow{color:#7f5b22}
.world-fit{font-size:14px}
.world-plate{box-shadow:0 4px 13px #38270929;align-self:start}
.world-choices button{background:var(--paper);border-color:var(--line);gap:5px}
.world-choices button[aria-pressed=true]{background:#e1eadb}
.world-excerpt{display:none}
.world-hook strong{font:19px/1.4 Georgia,serif}
.world-hook p{font-size:15px;margin-bottom:5px}
.world-routing{align-self:start;padding:0}
.world-answers{gap:9px}
.world-hook{align-self:start}
.world-pages button{padding:6px 9px}
footer{border-top:1px solid var(--line);padding-top:16px;margin-top:20px}
.reset{text-decoration:underline;text-underline-offset:4px;font-size:13px}
.read{border:1px solid var(--ink);background:var(--ink);color:#fffaf0;border-radius:5px;padding:11px 22px;font-weight:600}
.read:hover{background:#276151}
dialog{padding:0;background:var(--paper);border:1px solid #b79e66;color:inherit;width:min(620px,94%);max-height:90dvh;border-radius:10px}
dialog::backdrop{background:#071f1cbb}
.scene{padding:clamp(18px,4vw,38px);border-top:4px solid var(--gold)}
.scene h1{font:400 clamp(28px,4vw,39px)/1.2 Georgia,serif;color:var(--ink);margin:7px 0 14px}
.scene p{white-space:pre-line;font:18px/1.5 Georgia,serif}
.scene h2{font:600 19px/1.45 Georgia,serif;color:var(--ink)}
.scene small{display:block;color:var(--muted);margin:20px 0 14px;border-top:1px solid var(--line);padding-top:16px}
@media(min-width:960px){
  .edition-three{max-width:880px;margin:auto}
  .world-plate{grid-column:1}
  .world-choices{align-self:start}
  .world-story{grid-column:1;grid-row:1/3;align-self:start}
  .world-routing{grid-column:1;grid-row:3}
  .world-hook{grid-column:1}
}
@media(max-width:959px){body{max-width:760px}.world-intro{gap:20px}.world-story p:first-of-type{font-size:17px}}
@media(max-width:540px){header small{font-size:9px}.world-choices button{padding:10px 12px}.read{padding:11px 14px}.world-pages{gap:6px}.world-pages button{flex:1 1 42%}.world-region{padding:5px 8px}}
.preview-links{margin:0 0 16px}.world-intro.library{height:clamp(390px,calc(100dvh - 230px),960px);max-width:1100px}
</style></head><body>
<header><div><span class="eyebrow">Solo DnD World</span><h1>${readerOnly?'A history of the known world':'Where will your story begin?'}</h1></div><small>${readerOnly?'Reading edition':'Level 1'}<br>Player preview</small></header>
<main id="root"></main><noscript>Open this file in a browser with JavaScript to explore the world.</noscript>
<script id="public-guide" type="application/json">${JSON.stringify(guide).replaceAll('<','\\u003c')}</script>
<script>${js}</script></body></html>`;
for(const p of guide.starts){
  const story=firstAdventure(p.id);
  const publicText=html.replace(/data:image\/png;base64,[a-zA-Z0-9+/=]+/g,'');
  if(story.situation.some(line=>line.length>30&&publicText.includes(line))||story.chapters.some(c=>publicText.includes(c.goal))||publicText.includes(story.bridges[0][0]))throw Error('Private text in player preview.');
}
if(!html.includes('data:image/png;base64,')||html.includes('./world.png'))throw Error('Missing map.');
writeFileSync(output,html);
console.log(output);
