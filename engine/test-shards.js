(function shardTests(R,S){
  const tests=[],ok=x=>{if(!x)throw Error("Assertion")},test=(name,f)=>{try{f();tests.push({name,status:"PASS"})}catch(e){tests.push({name,status:"FAIL",error:String(e)})}},reject=f=>{let yes=false;try{f()}catch(e){yes=true}ok(yes)};
  const d=()=>({mode:"shadow_domain_projection",checkpoint:"A",state:{inventory:{a:{owner:"v",item:"a",quantity:1},b:{owner:"npc",item:"b",quantity:1}},market:{},relationships:{},estates:{},schemes:{},knowledge:{}}});
  test("SHA256 empty vector",()=>ok(S.sha256("")==="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"));
  test("SHA256 abc vector",()=>ok(S.sha256("abc")==="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"));
  test("exact round trip including empty groups",()=>{const a=d(),s=S.split(a,"campaigns/_runtime-smoke");ok(R.equal(S.join(s.manifest,s.files),a))});
  test("tampered shard fails",()=>{const s=S.split(d(),"campaigns/_runtime-smoke");s.files[Object.keys(s.files)[0]]+=" ";reject(()=>S.join(s.manifest,s.files))});
  test("one inventory change writes one shard plus manifest",()=>{let a=d(),s=S.split(a,"campaigns/_runtime-smoke");a.state.inventory.a.quantity=0;a.checkpoint="B";const n=S.split(a,"campaigns/_runtime-smoke"),changes=S.changed(s.manifest,n,"campaigns/_runtime-smoke");ok(changes.length===2)});
  test("clock-only checkpoint writes manifest only",()=>{let a=d(),s=S.split(a,"campaigns/_runtime-smoke");a.checkpoint="B";ok(S.changed(s.manifest,S.split(a,"campaigns/_runtime-smoke"),"campaigns/_runtime-smoke").length===1)});
  test("Canonical serialization ignores object insertion order",()=>{const d={mode:"shadow_domain_projection",checkpoint:"fixture",state:{inventory:{a:{owner:"v",quantity:1,z:"z"},b:{owner:"v",quantity:2}},schemes:{z:{a:1,b:2},a:{b:2,a:1}}}};const sh=S.split(d,"campaigns/valenthia"),other=S.split(R.clone(d),"campaigns/valenthia");ok(R.equal(sh.manifest,other.manifest)&&S.changed(sh.manifest,other,"campaigns/valenthia").length===1)});
  return {results:tests,passed:tests.filter(x=>x.status==="PASS").length,failed:tests.filter(x=>x.status==="FAIL").length};
})
