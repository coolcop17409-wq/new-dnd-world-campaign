(function testAdapter(A){
  const rs=[];
  function check(name,f){try{if(!f())throw Error("assertion");rs.push({name,status:"PASS"})}catch(e){rs.push({name,status:"FAIL",error:String(e)})}}
  check("CSV quoted comma newline and quote",()=>A.csv('id,note\r\nx,"one, two\nthree ""quoted"""\r\n')[0].note==='one, two\nthree "quoted"');
  check("malformed CSV rejects",()=>{try{A.csv("a,b\n1,2,3")}catch(e){return String(e).includes("width")}return false});
  check("timed and signaled checks",()=>{const s={a:{scheme_id:"a",next_check:"D2T00:01",wake_on:"news",actor_id:"a",owner_path:"x",last_review:"opening"},b:{scheme_id:"b",next_check:"D5T00:00",wake_on:"news",actor_id:"b",owner_path:"x",last_review:"opening"},c:{scheme_id:"c",next_check:"closed",wake_on:"news",actor_id:"c",owner_path:"x",last_review:"opening"}};return A.due(s,"D3T00:00",["news"]).map(x=>x.id).join(",")==="a,b"});
  check("invalid scheme time rejects",()=>{try{A.moment("D2T25:00")}catch(e){return true}return false});
  return {results:rs,passed:rs.filter(x=>x.status==="PASS").length,failed:rs.filter(x=>x.status==="FAIL").length};
})
