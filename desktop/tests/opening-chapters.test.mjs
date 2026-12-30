// Pinned starting adventures. Disposable state, no player save or remote DM.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {firstAdventure,publicIntroduction,savedIntroduction,localContent,campaignOpening} from '../src/first-adventures.mjs';
import {definition,fingerprint,openThird} from '../src/first-adventures-v3.mjs';
import {propose,defaultPreferences} from '../src/opening-choice-v3.mjs';
import {openingDecision,openingEvidence,applyOpening,chapterSettled} from '../src/opening-play.mjs';
import {loadBundledContent} from '../src/content.mjs';

const content=loadBundledContent();
// Original approved story, journal and opening-scene hashes captured before the rewrite.
const fixtures=[
  ["arden","","f28a6889336076621512ab82ffb29ffb35642534b15feac941ebb80325025b34","1064678c1aefe58cb47e9aa21def299c187c546928b77740bd99e669b3ca5ac5","12e2f5b52a1e59b3cb6652058d4800855e3c59c0251d908f03d364f05372bb8d"],
  ["arden","farmer","a2d20740c9c1ce04008f7129c4c80348dfc06c8ef9fdc6c67e5bdd3fcf52488e","c1ed62732006ca535fdd5427136d864e6bfc731b775d01bca4039d1c3eb01ab9","ec53f4b60240c8ffec5ddda8cd5319b8c23278525267757e778ac9b32d894c73"],
  ["arden","hunter","304d78314aee880cc4520a07d3ca2cdac8dbf7c1bfad9c36ca34cc1131e22a8a","e4b6bd2b8195640e27997467f3021c48fb30274397d399cd48648f0b224f963c","eb71a6e87f3bcadd6cf154181369b6bb4c3d367c4925418dd994fa71039f83f3"],
  ["orath","","785e63132088f3c4e13ce8818f6251ccf2bf016c587eea661e920075a7b0d20e","8fb694abf43b0b043909f763a05e1d9ced3c8d47c0de0e24a4c1ca0e699c828e","ffd8c2be520639caa090d0ac369a1a4609c01d0bcd5c0b736312dad78abd6de2"],
  ["orath","carrier","5deda4b5f0bad1b56f8664b108181b8e13ac49d35e6634b27fab1f75206273d8","1b454e05cf4f7471ba3400e8d92805ecbb7022858d8bc1785e1346618923c648","38219abd50214a7e712da2ba9cc146bee142292283ee939fab791c9a4539a1de"],
  ["orath","veteran","64ab4e88752de2afe8fead96e0a9de608bca95be651937f421fc20f981378648","cdeb238dab57cd0c186200f33d4b359ee652efaf0cb88a4f0d79830070006727","eeeb3ada51447fb51ac0337ad46071dba2fcceb49b862792cff8690fc81eb8f5"],
  ["namarra","","0835709f954b56fc64c81010564f85fc0536e3f5edb9d8ab00c85c0d7f777ba4","b984ad8b3f279f0bf4cc761cae8bbebc9db62d3d40d37387163d754d457b6b95","672c84d81bce4a4f0199d3d48f5063cc081fb5d13f0da3c2e81da2da4702ae49"],
  ["namarra","baker","687502131ec83f4859275c5816892f17e7280998af052a7a957901358bc95e3b","3ddd3c8b6f1ee75524235a39e4c2a175df6f17950de77f40cf466eef3f12e257","19dfd826181b28eb018c8c273c2cbb6ecc431e0bf96bab87a2452448956ece29"],
  ["namarra","traveler","9c927f07cb5c7545ad1ae991037825023ffc289902ae4b2ef6e780943a50e2bb","f2a96563e77e33e0f555593072d1b79145eb2b99653995b63d14c23327ba89bf","dfac3a160851870e8e5ff36e0931e4f13533861b6b956e75f71173b84daec0a7"]
];
function fixture(story,hook='',languages=['Common']){
  const book=localContent(content,story);
  const actor={id:'hero',level:1,languages,currency:{gp:0},hp:{current:10}};
  const input={edition:3,token:'00000000-0000-4000-8000-000000000001',facts:[],confirmed:true,hook,
    preferences:defaultPreferences(),premise:propose(story.public,hook,languages)};
  const {pin,scene}=openThird(story,actor,book.atlas.locations,input);
  const actors=structuredClone(book.adventure.actors);
  return {id:'fixture',character:actor,scene,clock:scene.clock,world:{actors,localAgreements:{}},party:[],
    initialization:{firstAdventure:pin},known:{quests:[],actors:[]},progression:{awards:[]},
    openingPlay:{events:[],reactions:[]}};
}
function effect(state,effects,claim=false,id='test'){
  return applyOpening({state,request:{requestId:id}},{operationId:'op-'+id},
    {actorId:'hero',description:'Synthetic outcome',outcome:'succeeded',
     opening:{episode:state.initialization.firstAdventure.id,effects,claim}},assert.ok);
}
const next=(state,question='What do you do?',id='test')=>openingDecision({state,request:{requestId:id}},question);

test('all nine original starts keep their exact hashes, approvals, journals and untouched scenes',()=>{
  for(const [id,hook,pin,journal,scene] of fixtures){
    const old=definition(id,1);
    const s=fixture(old,hook,hook==='traveler'?['Common','Undercommon']:['Common']);
    assert.equal(s.initialization.firstAdventure.sha256,pin);
    assert.equal(fingerprint(s.scene),scene);
    assert.equal(fingerprint(savedIntroduction(s)),journal);
    assert.deepEqual(campaignOpening(s),old);
    const view=openingEvidence(s,old,old.chapters[0]);
    assert.ok(!view.sceneOpportunity&&!view.ending&&!view.possibleAftermath);
    assert.notEqual(s.scene.description,propose(firstAdventure(id).public,hook,s.character.languages));
    s.initialization.firstAdventure.storyRevision=2;
    assert.throws(()=>campaignOpening(s),{code:'CONTENT_INVALID'});
  }
});
test('all six connections have a separate approved opportunity and a readable fallback without Common',()=>{
  const guide=publicIntroduction();
  for(const start of guide.starts){
    const story=firstAdventure(start.id);
    assert.deepEqual(story.public,start);
    assert.equal(start.storyRevision,2);
    for(const languages of [['Common'],['Dwarvish']]){
      const versions=new Set();
      for(const hook of ['',...Object.keys(story.hooks)]){
        const s=fixture(story,hook,languages);
        const seen=savedIntroduction(s);
        assert.equal(seen.scene,propose(start,hook,languages));
        assert.equal(seen.scene,s.scene.description);
        assert.ok(seen.scene.split(/\s+/).length<285);
        if(languages[0]==='Dwarvish')assert.doesNotMatch(seen.scene,/“|Kest|Vadi|the crew lands|prisoners/);
        versions.add(seen.scene);
        s.initialization.firstAdventure.storyRevision=10;
        assert.throws(()=>campaignOpening(s),{code:'CONTENT_INVALID'});
      }
      assert.equal(versions.size,3);
    }
    for(const secret of [...story.situation,...Object.values(story.beats),...Object.values(story.returns),story.close])
      assert.ok(!JSON.stringify(guide).includes(secret));
  }
});
test('each of the 21 sites has its own playable situation and at least one way back',()=>{
  let count=0;
  for(const id of ['arden','orath','namarra']){
    const story=firstAdventure(id),s=fixture(story);
    assert.deepEqual(Object.keys(story.beats).sort(),Object.keys(story.sites).sort());
    for(const [key,location] of Object.entries(story.sites)){
      s.scene.id=s.scene.locationId=location;
      const packet=openingEvidence(s,story,story.chapters[0]);
      assert.equal(packet.sceneOpportunity,story.beats[key]);
      assert.ok(packet.layout&&packet.exits.length&&packet.exits.every(e=>e.minutes>0));
      for(const [other,beat] of Object.entries(story.beats))
        if(other!==key)assert.ok(!JSON.stringify(packet).includes(beat));
      assert.ok(!packet.ending&&!packet.widerQuestions);
      count++;
    }
    assert.ok(Object.keys(story.effects).every(code=>story.returns[code]));
    assert.ok(!openingEvidence({...s,scene:{...s.scene,quiet:true}},story,story.chapters[0]).sceneOpportunity);
  }
  assert.equal(count,21);
});
test('payment cannot overwrite a real question or expose a message the hero could not hear',()=>{
  const story=firstAdventure('orath');
  for(const languages of [['Common'],['Elvish']]){
    const s=fixture(story,'',languages);
    effect(s,['deliver'],true);
    assert.equal(next(s).includes('dusk'),languages[0]==='Common');
    const prompt='Which witness do you want to talk to?';
    assert.equal(next(s,prompt),prompt);
    assert.equal(next(s,'What next?','a-later-request'),'What next?');
    assert.equal(s.character.currency.gp,60);
    assert.throws(()=>effect(s,[],true,'another'));
    assert.equal(s.character.currency.gp,60);
    s.clock.minute=1080;
    assert.equal(next(s),'What do you do?');
    s.clock.minute=660;
    s.known.quests.push({id:'intro-hoop',status:'declined',offererId:'sorn'});
    assert.equal(next(s),'What do you do?');
  }
  const old=fixture(definition('orath',1));
  effect(old,['deliver'],true);
  assert.equal(next(old),'What do you do?');
  const warned=fixture(story);
  effect(warned,['deliver','warn'],true);
  assert.equal(next(warned),'What do you do?');
});
test('an early winter victory counts once, preserves the funding threshold and still requires ending the raid',()=>{
  const story=firstAdventure('arden');
  for(const code of ['all','turn','enough','part','lost']){
    const s=fixture(story,code==='turn'?'farmer':'');
    const sufficient=!['part','lost'].includes(code);
    const fund=story.fund;
    s.known.quests.push({id:fund.agreement,offererId:fund.id,status:'accepted',terms:fund.terms});
    effect(s,[code,'find']);
    if(sufficient){
      assert.throws(()=>effect(s,['recover']));
      effect(s,[],true);
      assert.equal(s.character.currency.gp,25);
    }else assert.throws(()=>effect(s,[],true));
    s.progression.awards.push({id:'other',level:3});
    assert.ok(!chapterSettled(s,story.chapters[1],1));
    effect(s,['ward']);
    assert.equal(chapterSettled(s,story.chapters[1],1),sufficient);
    if(!sufficient){
      effect(s,['recover'],true);
      assert.equal(s.character.currency.gp,25);
      assert.ok(chapterSettled(s,story.chapters[1],1));
    }
  }
});
test('a person who knows Undercommon can help without a special background and keep a later exit open',()=>{
  const story=firstAdventure('namarra');
  for(const languages of [['Common'],['Common','Undercommon']]){
    const s=fixture(story,'',languages);
    s.scene.id=s.scene.locationId=story.sites.tunnel;
    const action=()=>effect(s,['answer']);
    if(languages.length===1)assert.throws(action);else action();
    assert.throws(()=>effect(s,['escort']));
    effect(s,['vent']);
    effect(s,['escort']);
    assert.throws(()=>effect(s,['escort']));
    const limits={preferences:()=>({play:{...defaultPreferences(),exclude:['Slavery']}})};
    const ending=openingEvidence(s,story,null,limits);
    assert.ok(ending.widerQuestions.every(([id])=>id!=='continental-na-c01-v1'));
    assert.match(ending.possibleAftermath.at(-1).ifEarned,/chip/);
    assert.doesNotMatch(JSON.stringify(ending),/Vhalzareth|slave trade/);
  }
});

test('both guides agree with the player scenes, private chapters, route count and weighted ratings',()=>{
  const doc=name=>readFileSync(new URL('../docs/'+name+'.md',import.meta.url),'utf8').replaceAll('\r\n','\n');
  const guide=doc('STARTING_ADVENTURES'),dm=doc('STARTING_ADVENTURES_DM');
  const lines=dm.split('\n');
  const cells=line=>line.slice(2,-2).split(' | ');
  const weights=lines.filter(line=>/^\| \d+ \| /.test(line)).map(line=>Number(cells(line)[2]));
  assert.deepEqual(weights,[10,10,10,10,10,8,8,8,8,6,6,6]);
  const totals=[0,0];
  for(const start of publicIntroduction().starts){
    const s=firstAdventure(start.id);
    assert.ok(guide.includes(propose(start)));
    for(const detail of [...s.situation,...Object.values(s.beats),...Object.values(s.returns),s.close,
      ...s.wider.map(([,detail])=>detail)]){
      assert.ok(dm.includes(detail),detail);
      assert.ok(!guide.includes(detail),detail);
    }
    const rows=lines.filter(line=>line.startsWith('| ['+start.title+'](#')).map(cells);
    assert.equal(rows.length,2);
    const scores=rows.map(([,version,label,...ratings],i)=>{
      assert.equal(version,['Earlier','Revised'][i]);
      assert.equal(ratings.length,weights.length);
      assert.ok(ratings.every(r=>/^[0-5]$/.test(r)));
      const total=weights.reduce((acc,w,j)=>acc+w*Number(ratings[j]),0)/5;
      totals[i]+=total;
      assert.equal(label,'**'+total.toFixed(1)+'**');
      return total.toFixed(1);
    });
    assert.ok(guide.includes('| '+start.title+' | '+scores[0]+' | **'+scores[1]+'** |'));
  }
  assert.ok(dm.includes(totals.map(t=>(t/3).toFixed(1)).join(' to ')));
});
