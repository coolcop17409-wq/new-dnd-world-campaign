// Presentation is computed from the compiled build. Namespaced options can
// come from mixed grants such as a custom background or the Skilled feat.
const normalized=id=>id.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,'-');
function key(group,id){
  const match=/^(skill|tool|language):(.+)$/.exec(id);
  if(match)return match[1]+':'+normalized(match[2]);
  if(id.startsWith('keep:')){
    const kind={skills:'skill',languages:'language',toolProficiencies:'tool'}[group.id.split('.')[1]];
    return kind&&kind+':'+normalized(id.slice(5));
  }
  if(group.type==='expertise')return (normalized(id)==='thieves-tools'?'tool:':'skill:')+normalized(id);
  if(['skill','tool','language'].includes(group.type))return group.type+':'+normalized(id);
}

export function markTraining(groups,character,prior){
  const trained=new Set(),expert=new Set(),picked=new Map();
  for(const skill of character.skills){
    const k='skill:'+normalized(skill.id);
    if(skill.proficient||skill.expertise)trained.add(k);
    if(skill.expertise)expert.add(k);
  }
  for(const tool of character.toolProficiencies)trained.add('tool:'+normalized(tool));
  for(const language of character.languages)trained.add('language:'+normalized(language));
  for(const id of character.expertise)expert.add(key({type:'expertise'},id));
  for(const group of groups)for(const id of group.selected){
    const k=key(group,id);
    if(!k||!group.options.some(o=>o.id===id))continue;
    if(!picked.has(k))picked.set(k,[]);
    picked.get(k).push(group);
  }
  for(const group of groups){
    const upgrading=group.type==='expertise';
    const locked=prior?.get(group.id)?.selected||[];
    const mark=(option,excluded)=>{
      const k=key(group,option.id);
      if(!k)return;
      const selected=group.selected.includes(option.id);
      const other=(picked.get(k)||[]).some(g=>g.id!==group.id&&(g.type==='expertise')===upgrading);
      const labels=[];
      if(locked.includes(option.id))labels.push('Previously selected');
      else if(selected)labels.push('Selected');
      if(other)labels.push('Selected elsewhere');
      if(expert.has(k)&&(!selected||!upgrading||locked.includes(option.id)))labels.push('Expertise');
      else if(trained.has(k)&&(!selected||upgrading||other))labels.push(k.startsWith('language:')?'Known':'Proficient');
      const blocked=excluded||locked.includes(option.id)||(!selected&&(other||(upgrading?expert:trained).has(k)));
      option.training={labels,blocked};
    };
    for(const o of group.options)mark(o,false);
    for(const o of group.unavailable||[])mark(o,true);
  }
}

// Show the same catalogue labels in a chat preview, including on a retry.
// Keep the selection out of the saved sheet until the award is applied.
export function trainingSummary(result){
  if(result?.ready)return '';
  const lines=[];
  for(const group of result?.requirements?.groups||[]){
    const marked=group.options.filter(o=>o.training?.labels.length);
    if(!marked.length)continue;
    const label=group.label.replace(/:\s*/g,' · ');
    lines.push(label+' — '+marked.map(o=>o.name+' ('+o.training.labels.join(', ')+')').join(', '));
  }
  return lines.length?'\n\n'+lines.join('\n\n'):'';
}
