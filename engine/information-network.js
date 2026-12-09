(function createInformationNetwork(A){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},txt=x=>typeof x==="string"&&x.trim().length>0;
  const categories=["political","military","supernatural","economic","religious","cultural","environmental","personal"];
  const modes=["firsthand","road","ship","official-courier","guild","temple","pigeon","magical"];
  function validate(report){
    const hops=report.hops;
    req(Array.isArray(hops)&&hops.length>0&&hops.length<=24,"An actual information route requires bounded recorded hops");
    let from=report.origin,previous=report.occurred_at?A.moment(report.occurred_at):null;
    for(const h of hops){
      req(h&&h.from===from&&txt(h.to)&&txt(h.sender)&&txt(h.recipient)&&txt(h.basis)&&modes.includes(h.mode),"Unknown or disconnected information hop");
      const departure=A.moment(h.departed_at),arrival=A.moment(h.arrived_at);
      req((previous===null||departure>=previous)&&arrival>=departure,"Information cannot precede its source or previous delivery");
      if(h.from!==h.to&&h.mode!=="magical")req(arrival>departure,"Nonmagical travel cannot be instantaneous");
      if(h.mode==="firsthand")req(h.from===h.to,"Firsthand observation is local, not remote transport");
      if(h.mode==="pigeon")req(txt(h.home_loft)&&h.home_loft===h.to&&txt(h.loft_basis),"Homing bird must return to an established trained home loft");
      if(h.mode==="magical")req(txt(h.channel_basis)&&txt(h.availability_basis),"Magical contact requires an established channel and actual availability");
      req(["confirmed","reported","rumor"].includes(h.certainty),"Preserve the epistemic status of each message");
      previous=arrival;from=h.to;
    }
    const first=hops[0],last=hops.at(-1);
    req(from===report.destination&&first.departed_at===report.departed_at&&last.arrived_at===report.arrived_at&&previous<=A.moment(report.heard_at),"Route endpoints/timestamps do not match actual delivery");
    req(last.recipient===report.speaker||txt(report.speaker_basis),"Show how the actual speaker learned the final report");
    const rank={rumor:0,reported:1,confirmed:2};
    if(report.certainty!=="rumor")req(hops.every(h=>rank[h.certainty]>=rank[report.certainty]||txt(h.corroboration_basis)),"An uncorroborated rumor/report cannot become confirmed by repetition");
    return {hops:hops.length,arrival:previous,category:report.category||null};
  }
  function select(rows,{regions=[],modes:allowed=[]}={}){
    req(Array.isArray(regions)&&Array.isArray(allowed),"Explicit local scope required");
    return rows.filter(r=>r.regions.split(/\s+/).some(x=>regions.includes(x))&&(!allowed.length||allowed.includes(r.mode)));
  }
  return {categories,modes,validate,select};
})
