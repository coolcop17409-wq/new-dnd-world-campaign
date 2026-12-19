type Part = string | { headers:string[]; body:string[][] };

function cells(line:string) {
  if(!line.includes("|"))return [];
  const values:string[]=[];
  let part="",link=false;
  for(let i=0;i<line.length;i++){
    if(line.startsWith("[[",i))link=true;
    if(line.startsWith("]]",i))link=false;
    if(line.startsWith("\\|",i)){part+="|";i++;continue;}
    if(line[i]==="|"&&!link){values.push(part.trim());part="";}
    else part+=line[i];
  }
  values.push(part.trim());
  if(line.trimStart().startsWith("|"))values.shift();
  if(line.trimEnd().endsWith("|"))values.pop();
  return values;
}

// Only recognize a complete table with a matching separator. Preserve
// narrative, game links, incomplete rows and code samples as plain text.
export function replyParts(text:string):Part[]{
  if(!text.includes("|"))return [text];
  const lines=text.split(/\r?\n/),result:Part[]=[];
  let from=0,fenced=false;
  for(let i=0;i+2<lines.length;i++){
    if(/^\s*(?:~~~|\x60\x60\x60)/.test(lines[i]))fenced=!fenced;
    if(fenced||!lines[i+1].includes("-"))continue;
    const divider=cells(lines[i+1]);
    if(divider.length<2||divider.length>16||!divider.every(x=>/^:?-{2,}:?$/.test(x)))continue;
    const headers=cells(lines[i]);
    if(headers.length!==divider.length)continue;
    const body:string[][]=[];
    for(let j=i+2;j<lines.length;j++){
      const row=cells(lines[j]);
      if(row.length!==headers.length)break;
      body.push(row);
    }
    if(!body.length)continue;
    if(from<i)result.push(lines.slice(from,i).join("\n"));
    result.push({headers,body});
    from=i+body.length+2;i=from-1;
  }
  if(from<lines.length)result.push(lines.slice(from).join("\n"));
  return result;
}

// Fold a duplicate numeric roll table only when each row is backed by a
// public roll in this message. Prices, outcomes and decisions stay inline.
export function duplicateRollTable(part:Exclude<Part,string>,rolls:Record<string,any>[]){
  const headers=part.headers.map(x=>x.trim().toLowerCase());
  const face=headers.findIndex(x=>["face","die face","d20","roll"].includes(x));
  const mod=headers.findIndex(x=>["mod","modifier","bonus"].includes(x));
  const total=headers.indexOf("total");
  return headers.length===3&&face>=0&&mod>=0&&total>=0&&part.body.length>0&&
    part.body.every(row=>row.every(v=>/^[+-]?\d+$/.test(v.trim()))&&
      rolls.some(r=>r.faces?.includes(Number(row[face]))&&r.modifier===Number(row[mod])&&r.total===Number(row[total])));
}
