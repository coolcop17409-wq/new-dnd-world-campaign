// Pure, storage-independent functions extracted verbatim from engine/mechanics.js
// Git blob a21abb76e8ab71fdfe6f109e8cc895a2ead195bf. Verified against the shared contract by parity tests.
  const fail=m=>{throw Error(m)},req=(x,m)=>{if(!x)fail(m)};
  const int=x=>Number.isSafeInteger(x),nn=x=>int(x)&&x>=0,positive=x=>int(x)&&x>0;
  const die=(x,s)=>int(x)&&x>=1&&x<=s;
  function movementCost({feet,difficult=false,crawl=false,extra_per_foot=0}){req(nn(feet)&&typeof difficult==="boolean"&&typeof crawl==="boolean"&&nn(extra_per_foot),"Explicit movement conditions required");return feet*(1+(difficult?1:0)+(crawl?1:0)+extra_per_foot)}
  function d20(faces,mode="normal"){
    req(["normal","advantage","disadvantage"].includes(mode),"Roll mode");
    req(Array.isArray(faces)&&faces.length===(mode==="normal"?1:2)&&faces.every(f=>die(f,20)),"Invalid d20 faces");
    return mode==="advantage"?Math.max(...faces):mode==="disadvantage"?Math.min(...faces):faces[0];
  }
  function check({faces,mode="normal",modifier,dc}){
    req(int(modifier)&&int(dc),"Invalid check modifiers/DC");const face=d20(faces,mode);
    return {face,total:face+modifier,success:face+modifier>=dc};
  }
  function attack({faces,mode="normal",modifier,ac,cover=0,crit=20}){
    req(int(modifier)&&positive(ac)&&[0,2,5].includes(cover)&&[19,20].includes(crit),"Invalid attack inputs");
    const face=d20(faces,mode),critical=face>=crit,hit=face!==1&&(critical||face+modifier>=ac+cover);
    return {face,total:face+modifier,ac:ac+cover,hit,critical:hit&&critical};
  }
export {movementCost,check,attack,d20};
