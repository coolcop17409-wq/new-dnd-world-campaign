(function contextTests(R,C){
  const t=[],ok=x=>{if(!x)throw Error("Assertion")},test=(name,f)=>{try{f();t.push({name,status:"PASS"})}catch(e){t.push({name,status:"FAIL",error:String(e)})}},reject=f=>{let yes=false;try{f()}catch(e){yes=true}ok(yes)};
  const idx={entities:{secret:{path:"x",blob:"1",visibility:"dm"}}},atlas={entries:{loc:{name:"Place",visibility:"player_known"}},master:{sha256:"a"}},pol={entries:[{id:"pol",owner_path:"p",blob:"2",visibility:"mixed"}]},tree={x:"1",p:"2"};
  test("DM locates exact pinned source",()=>ok(C.resolve(idx,atlas,pol,"secret","dm",tree,"a").path==="x"));
  test("private source blocked from player lookup",()=>reject(()=>C.resolve(idx,atlas,pol,"secret","player",tree,"a")));
  test("stale owner rejected",()=>reject(()=>C.resolve(idx,atlas,pol,"secret","dm",{}, "a")));
  test("atlas master hash required",()=>{reject(()=>C.resolve(idx,atlas,pol,"loc","player",tree,"b"));ok(C.resolve(idx,atlas,pol,"loc","player",tree,"a").name==="Place")});
  test("mixed polity cannot leak unobserved knowledge",()=>reject(()=>C.resolve(idx,atlas,pol,"pol","player",tree,"a")));
  const d={state:{quest_catalog:{q:{owner:"x"}},quest_hooks:{h:{id:"h",arc:"q",regions:"region",actor:"npc",triggers:"npc arrival",readiness:"ready",opening:"fixture",condition:"actual"}}}};
  const ctx={region:"region",present:["npc"],trigger:"npc",verified_conditions:["h"],arc_status:{q:"active"}};
  test("eligible hook remains candidate only",()=>ok(C.hooks(d,ctx)[0].status==="candidate_not_introduced"));
  test("unverified conditions excluded",()=>ok(C.hooks(d,{...ctx,verified_conditions:[]}).length===0));
  test("absent speaker excluded",()=>ok(C.hooks(d,{...ctx,present:[]}).length===0));
  test("declined and deferred remain held",()=>ok(C.hooks(d,{...ctx,arc_status:{q:"declined"}}).length===0&&C.hooks(d,{...ctx,arc_status:{q:"deferred"}}).length===0));
  test("actual player reengagement required",()=>ok(C.hooks(d,{...ctx,arc_status:{q:"deferred"},reengaged:["q"]}).length===1));
  test("unknown status cannot be treated as available",()=>ok(C.hooks(d,{...ctx,arc_status:{}}).length===0));
  return {results:t,passed:t.filter(x=>x.status==="PASS").length,failed:t.filter(x=>x.status==="FAIL").length};
})
