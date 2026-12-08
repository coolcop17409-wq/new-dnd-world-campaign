(function worldTests(R,A,W){
  const rows=[],ok=x=>{if(!x)throw Error("Assertion")},test=(name,f)=>{try{f();rows.push({name,status:"PASS"})}catch(e){rows.push({name,status:"FAIL",error:String(e)})}},reject=f=>{let yes=false;try{f()}catch(e){yes=true}ok(yes)};
  const d=()=>({state:{schemes:{a:{scheme_id:"a",actor_id:"npc",owner_path:"fixture",next_check:"D1T00:02",last_review:"opening",wake_on:"news"}}}}),from={day:1,minute:0},to={day:1,minute:3},e=()=>({event_id:"FIXTURE",accepted_ids:["ACTUAL-FIXTURE"],npc_review:{through:"D1T00:03",signals:[],checks:[{scheme:"a",previous:"opening",at:"D1T00:02",basis:"Synthetic test",outcome:"acted",next_check:"signal",event_id:"ACTUAL-FIXTURE"}]}});
  test("actual timed event updates only scheme cursor",()=>{let r=W.resolve(d(),from,to,e());ok(r.domain.state.schemes.a.last_review==="FIXTURE/1"&&r.domain.state.schemes.a.next_check==="signal")});
  test("elapsed quiet interval needs explicit review",()=>reject(()=>W.resolve({state:{schemes:{}}},from,to,{event_id:"FIXTURE",accepted_ids:[]})));
  test("quiet interval with no due events",()=>ok(W.resolve({state:{schemes:{}}},from,to,{event_id:"FIXTURE",accepted_ids:[],npc_review:{through:"D1T00:03",signals:[],checks:[]}}).checks.length===0));
  test("missing due scheme rejected",()=>{let a=e();a.npc_review.checks=[];reject(()=>W.resolve(d(),from,to,a))});
  test("future review rejected",()=>{let a=e();a.npc_review.checks[0].at="D1T00:04";reject(()=>W.resolve(d(),from,to,a))});
  test("premature review rejected",()=>{let a=e();a.npc_review.checks[0].at="D1T00:01";reject(()=>W.resolve(d(),from,to,a))});
  test("actual scheme action needs linked event",()=>{let a=e();a.accepted_ids=[];reject(()=>W.resolve(d(),from,to,a))});
  test("reachable player choice stops clock",()=>{let a=e();a.npc_review.checks[0].outcome="choice";reject(()=>W.resolve(d(),from,to,a));a.npc_review.checks[0].at="D1T00:03";ok(W.resolve(d(),from,to,a).checks.length===1)});
  test("no duplicate or stale predecessor",()=>{let a=e();a.npc_review.checks.push({...a.npc_review.checks[0],at:"D1T00:03"});reject(()=>W.resolve(d(),from,to,a))});
  test("next review still due cannot be skipped",()=>{let a=e();a.npc_review.checks[0].next_check="D1T00:03";reject(()=>W.resolve(d(),from,to,a))});
  test("changed signal wakes future-dated actor",()=>{let x=d(),a=e();x.state.schemes.a.next_check="D5T00:00";a.npc_review.signals=["news"];a.npc_review.checks[0].at="D1T00:03";ok(W.resolve(x,from,to,a).checks.length===1)});
  test("reused outcome not presumed",()=>{let a=e();a.npc_review.checks[0].outcome="reused";reject(()=>W.resolve(d(),from,to,a))});
  return {results:rows,passed:rows.filter(x=>x.status==="PASS").length,failed:rows.filter(x=>x.status==="FAIL").length};
})
