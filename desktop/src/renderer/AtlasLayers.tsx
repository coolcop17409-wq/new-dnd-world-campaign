import React from "react";
type Row=Record<string,any>;
export function AtlasLayers({geometry,visible,zoom,selected,choose}:{
  geometry:Row;visible:Row;zoom:number;selected?:Row|null;choose:(p:Row)=>void;
}){
  const world=!!geometry.states, radius=(world?9:10)/Math.max(.85,zoom*.68);
  const target=(p:Row)=>p?.name?{
    role:"button",tabIndex:0,"aria-label":"Inspect "+p.name,"data-marker":"true",
    onClick:()=>choose(p),onKeyDown:(e:React.KeyboardEvent)=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choose(p);}},
  }:{};
  const labels:React.ReactNode[]=[];
  const rectangles:number[][]=[];
  const addLabel=(p:Row,isDistrict:boolean)=>{
    if(!p.name||!Number.isFinite(p.x))return;
    const active=selected?.id===p.id;
    const size=(active?32:isDistrict?31:26)/Math.max(.9,zoom*.73);
    const w=Math.min(geometry.width-8,p.name.length*size*.56+12);
    const x=Math.min(geometry.width-w/2-4,Math.max(w/2+4,p.x));
    const y=Math.max(size,Math.min(geometry.height-size*.4,p.y-(isDistrict?0:radius+7)));
    const box=[x-w/2,y-size,x+w/2,y+size*.4];
    if(!active&&rectangles.some(r=>box[0]<r[2]&&box[2]>r[0]&&box[1]<r[3]&&box[3]>r[1]))return;
    rectangles.push(box);
    labels.push(<text key={p.id+"-"+isDistrict} {...target(p)} className="atlas-name" x={x} y={y}
      fontSize={size} fontWeight={isDistrict?750:600} textAnchor="middle">{p.name}</text>);
  };
  if(selected?.name&&Number.isFinite(selected.x))addLabel(selected,false);
  if(visible.districtNames)for(const p of geometry.districts)if(p.id!==selected?.id)addLabel(p,true);
  if(visible.names)for(const p of geometry.markers)if(p.id!==selected?.id)addLabel(p,false);
  return <g className="atlas-overlay">
    {visible.coasts&&geometry.coastlines?.map((d:string,i:number)=><path key={"c"+i} d={d} fill="none" stroke="#0c4e5b" strokeWidth={1.8} pointerEvents="none"/>)}
    {visible.states&&geometry.states?.map((d:string,i:number)=><path key={"s"+i} d={d} fill="none" stroke="#933c26" strokeWidth={1.7} strokeLinejoin="round" pointerEvents="none"/>)}
    {visible.zones&&geometry.districts.filter((zone:Row)=>zone.points.length>=3).map((p:Row,i:number)=><polygon key={i} {...target(p)}
      points={p.points.map((xy:number[])=>xy.join(",")).join(" ")}
      fill={p.color} fillOpacity={p.id&&selected?.id===p.id ? 0.56 : 0.26} stroke={p.color} strokeWidth={2.3}>
      {p.name&&<title>{p.name}</title>}</polygon>)}
    {labels}
    {geometry.markers.filter((p:Row)=>visible.pins||p.id===selected?.id).map((p:Row)=>
      <g key={p.id} {...target(p)} transform={`translate(${p.x} ${p.y})`}>
        <title>{p.name}</title><circle r={radius*1.95} fill="transparent"/>
        <circle r={radius} fill={selected?.id===p.id?"#ec9f31":"#702a22"} stroke="#fff6d9" strokeWidth={radius*.28}/>
        <circle r={radius*.24} fill="#fff6d9"/>
      </g>)}
  </g>;
}
