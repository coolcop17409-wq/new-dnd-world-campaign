import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8"),load=p=>new Function("return "+read("engine/"+p))();
const R=load("runtime.js")(),A=load("legacy-adapter.js")(),W=load("world-clock.js")(R,A),F=load("information-network.js")(A),G=load("geography.js")(),X=load("interfaces.js")(A,F,G);
const hashBlob=s=>createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0").update(s).digest("hex"),sourceText="SYNTHETIC geography evidence only",source={path:"world/fixture.md",blob:hashBlob(sourceText),anchor:"Synthetic"};
const node=(id,name,parent_ids=[],aliases=[])=>({id,name,kind:"fixture",parent_ids,aliases,source});
const hierarchy={schema_version:1,nodes:[node("c.orath","Orath"),node("s.ilvaran","Ilvaran",["c.orath"]),node("city.ilarath","Ilarath",["s.ilvaran"],["Ilarath City"]),node("site.market","Ilarath / Market",["city.ilarath"]),node("s.ossent","Ossent",["c.orath"]),node("city.orsaven","Orsaven",["s.ossent"])],holds:[]},resolver=G.compile(hierarchy,{[source.path]:source.blob});
const catalogue="id,regions,source\ncity-plan,ilarath,prep/city.md\ncountry-plan,ilvaran,prep/country.md\ncontinent-plan,orath,prep/continent.md\nother-city-plan,orsaven,prep/other.md\nlocal-tag,connected-settlement,prep/tag.md\n",results=[];
const test=async(name,fn)=>{await fn();results.push(name)};
await test("country retrieves child city and ancestor context without sibling cities",()=>{
  const selection=X.select("faction",catalogue,{regions:["Ilvaran"]},resolver);
  assert.deepEqual(selection.rows.map(r=>r.id),["city-plan","country-plan","continent-plan"]);
  assert.equal(selection.matches[0].matches[0].relation,"within_requested_area");
  assert.equal(selection.matches[2].matches[0].relation,"containing_area");
  assert.deepEqual(X.rows("faction",catalogue,{regions:["city.ilarath"]},resolver).map(r=>r.id),["city-plan","country-plan","continent-plan"]);
});
await test("explicit aliases stable IDs and exact unmapped tags",()=>{
  assert.equal(resolver.resolve("Ilarath City").id,"city.ilarath");
  assert.equal(resolver.resolve("ilarath-city").id,"city.ilarath");
  assert.deepEqual(X.rows("faction",catalogue,{regions:["connected-settlement"]},resolver).map(r=>r.id),["local-tag"]);
  assert.equal(X.rows("faction",catalogue,{regions:["Ilarat"]},resolver).length,0);
  assert.deepEqual(resolver.select([{id:"local",location_ids:["site.market"]}],["s.ilvaran"]).rows.map(x=>x.id),["local"]);
});
await test("ambiguity requires stable identity; unknown source, cycles and stale pins fail closed",()=>{
  const ambiguous=structuredClone(hierarchy);ambiguous.nodes.push(node("other.market","Other / Market",[],["Market"]));ambiguous.nodes[3].aliases=["Market"];
  const resolved=G.compile(ambiguous);assert.throws(()=>resolved.resolve("Market"),/Ambiguous/);assert.equal(resolved.resolve("site.market").id,"site.market");
  for(const mutate of [d=>d.nodes[0].parent_ids=["site.market"],d=>d.nodes[1].parent_ids=["missing"],d=>d.nodes.push(d.nodes[0])]){const invalid=structuredClone(hierarchy);mutate(invalid);assert.throws(()=>G.compile(invalid))}
  assert.throws(()=>G.compile(hierarchy,{[source.path]:"0".repeat(40)}),/source pin changed/);
});
await test("information mode filters preserve geographic selection and empty local scope",()=>{
  const raw="id,regions,mode,source\ncity-courier,ilarath,road,prep/city.md\nstate-temple,ilvaran,temple,prep/country.md\nother-ship,orsaven,ship,prep/other.md\n";
  assert.deepEqual(X.rows("information",raw,{regions:["s.ilvaran"],modes:["road"]},resolver).map(x=>x.id),["city-courier"]);
  assert.equal(X.rows("information",raw,{regions:[]},resolver).length,0);
  assert.equal(X.rows("faction",catalogue,{regions:[]},resolver).length,5);
});
await test("actual Ilvaran lookup retrieves all seven Ilarath plans from exact source evidence",()=>{
  const doc=JSON.parse(read("world/geography/hierarchy-v1.json")),pins={};
  for(const n of doc.nodes)for(const s of [n.source,n.identity_source,n.city_map,...Object.values(n.parent_sources||{})].filter(Boolean))pins[s.path]=hashBlob(read(s.path));
  const actual=G.compile(doc,pins),raw=read("prep/dm-only/world-development/faction-plans.csv"),city=A.csv(raw).filter(r=>r.regions.split(/\s+/).includes("ilarath")),country=X.select("faction",raw,{regions:["Ilvaran"]},actual);
  assert.equal(actual.resolve("Ilarath").id,"atlas.ilarath.41384903");assert.equal(city.length,7);
  assert.deepEqual(country.rows.map(x=>x.id).sort(),city.map(x=>x.id).sort());
  assert.deepEqual(X.rows("faction",raw,{regions:["world.state.ilvaran"]},actual).map(x=>x.id),country.rows.map(x=>x.id));
  assert.ok(country.matches.every(x=>x.matches.some(m=>m.relation==="within_requested_area")));
  const geography=JSON.stringify(doc);assert.equal(X.geography(geography,pins).node_count,doc.nodes.length);
});
// Full read-only writer methods use a minimal isolated transport fixture. It has no write API.
const profile={campaign_id:"geography-fixture",geography_catalog:"world/geography/hierarchy-fixture.json",faction_catalog:"prep/factions.csv",news_channels:"prep/channels.csv",news_catalog:"prep/arcs.csv",scheme_paths:["prep/schemes.csv"]};
const schemes="scheme_id,actor_id,next_check,wake_on,last_review,regions\nunseen-remote,remote-villain,D2T00:00,remote-news,opening,orsaven\nlocal,local-actor,D3T00:00,local-news,opening,ilarath\nclosed,former-villain,closed,remote-news,opening,orsaven\n";
const records={
  [source.path]:sourceText,
  [profile.geography_catalog]:JSON.stringify(hierarchy),
  [profile.faction_catalog]:catalogue,
  [profile.news_channels]:"id,arc,regions,owner\ncity-news,major,ilarath,prep/city.md\nother-news,major,orsaven,prep/other.md\n",
  [profile.news_catalog]:"id,scale\nmajor,major\n",
  [profile.scheme_paths[0]]:schemes,
  "prep/city.md":"synthetic","prep/country.md":"synthetic","prep/continent.md":"synthetic","prep/other.md":"synthetic","prep/tag.md":"synthetic",
  "fixture/history.json":"{}"
};
const head={mode:"fixture",revision:0,checkpoint:"D001-0000-BASE",baseline_checkpoint:"D001-0000-BASE",recovery:{count:0},scheme_pins:{},state:{clock:{day:1,minute:0},schemes:{}},world_news:{pending:[],delivered:[]}};
records["fixture/head.json"]=JSON.stringify(head);
records["fixture/activation.json"]=JSON.stringify({mode:"fixture",entrypoint:"fixture/head.json",baseline_checkpoint:head.baseline_checkpoint,history_blob:hashBlob(records["fixture/history.json"])});
const tree=Object.fromEntries(Object.entries(records).map(([p,s])=>[p,hashBlob(s)])),reads=[];
const transport={readRef:async()=>"a".repeat(40),readTree:async()=>({sha:"b".repeat(40),files:tree}),readFile:async p=>{reads.push(p);assert.ok(Object.hasOwn(records,p),p);return {sha:tree[p],content:records[p]}},hashBlob};
const P={profile,activationPath:"fixture/activation.json",headPath:"fixture/head.json",historyPath:"fixture/history.json",rules:{},validateHead:()=>{},fingerprint:()=>({count:0}),schemeSnapshot:(_h,_t,c)=>({schemes:A.parseSchemes(Object.fromEntries(Object.entries(c.scheme_tables).map(([p,f])=>[p,f.content]))),pins:{[profile.scheme_paths[0]]:tree[profile.scheme_paths[0]]}})};
const K={verifyActivation:()=>{},effectiveReceipt:()=>({})},L=load("live-writer.js")(P,R,A,W,{}, {},{},X,K,{},null,null),branch="runtime-v2/production-fixture-geography";
await test("runtime lookup reads pinned hierarchy and leaves eligibility and gameplay unchanged",async()=>{
  const before=JSON.stringify(records),result=await L.catalogue(transport,branch,"faction",{regions:["Ilvaran"]},0,head.checkpoint);
  assert.deepEqual(result.candidates.map(x=>x.id),["city-plan","country-plan","continent-plan"]);
  assert.equal(result.geography_pin.blob,tree[profile.geography_catalog]);assert.equal(result.eligibility_evaluated,false);assert.equal(result.conditional_only,true);
  assert.ok(reads.includes(profile.geography_catalog));assert.equal(JSON.stringify(records),before);
  const news=await L.newsChannels(transport,branch,0,head.checkpoint,["Ilvaran"]);
  assert.deepEqual(news.candidates.map(x=>x.id),["city-news"]);assert.equal(news.not_actual_news,true);assert.equal(news.eligibility_evaluated,false);assert.equal(JSON.stringify(records),before);
  await assert.rejects(()=>L.catalogue(transport,branch,"faction",{regions:["Ilvaran"]},1,head.checkpoint),/Stale/);
  const old=tree[source.path];tree[source.path]="0".repeat(40);
  await assert.rejects(()=>L.catalogue(transport,branch,"faction",{regions:["Ilvaran"]},0,head.checkpoint),/source pin changed/);tree[source.path]=old;
});
await test("offscreen due checks remain worldwide and independent of local retrieval",async()=>{
  const before=JSON.stringify(records);await L.catalogue(transport,branch,"faction",{regions:["Ilvaran"]},0,head.checkpoint);
  const due=await L.reviewDue(transport,branch,"D2T00:00",[],0,head.checkpoint);
  assert.deepEqual(due.due.map(x=>x.id),["unseen-remote"]);assert.equal(due.read_only,true);assert.equal(JSON.stringify(records),before);
  const signaled=await L.reviewDue(transport,branch,"D1T00:00",["local-news"],0,head.checkpoint);assert.deepEqual(signaled.due.map(x=>x.id),["local"]);
  assert.equal(head.state.clock.day,1);assert.equal(head.world_news.delivered.length,0);
});
await test("candidate geography never relaxes actual information causality",()=>{
  const report={origin:"ilarath",destination:"orsaven",occurred_at:"D1T00:00",departed_at:"D1T00:01",arrived_at:"D1T00:01",heard_at:"D1T00:02",certainty:"confirmed",speaker:"recipient",hops:[{from:"ilarath",to:"orsaven",sender:"witness",recipient:"recipient",mode:"road",basis:"Synthetic",certainty:"confirmed",departed_at:"D1T00:01",arrived_at:"D1T00:01"}]};
  assert.throws(()=>F.validate(report),/instantaneous/);
  report.hops[0].arrived_at=report.arrived_at="D1T00:02";report.hops[0].certainty="rumor";assert.throws(()=>F.validate(report),/uncorroborated/);
});
console.log("GEOGRAPHY_TESTS "+JSON.stringify({passed:results.length,tests:results,actual_gameplay_advanced:false}));
