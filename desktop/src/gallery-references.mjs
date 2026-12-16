// Public, previously inspected search leads. Only links and fingerprints
// ship with the game. Changed bytes are discarded. A keyword match is never
// enough to put a new image into a scene.
const river={
  source:'deviantart',url:'https://www.deviantart.com/citizenolek/art/River-View-879457354',
  sha256:'b6bc2dfba1b844efba0103495e2d0425eb59686a58c34d705423ba9315c3ba84',
  terms:/\b(?:riverbank|river bank|river bend|riverside|rural river|country river|meandering river|river village)\b/i
};
const gallery=[
  river,
  {source:'deviantart',kind:'object',url:'https://www.deviantart.com/pajunen/art/Serenity-852026865',
    sha256:'3a514c0bbd7d8095e09415e404b08155abda3d2453c7ce62f111ab7776501425',
    terms:/\b(?:skiff|rowboat|row boat|rowing boat|dinghy|wooden boat)\b/i},
  {source:'artstation',url:'https://cdnb.artstation.com/p/assets/images/images/007/432/089/large/museup-choi-2017071301.jpg?1506088297',
    sha256:'e6e8c81a9c46b0777479dd633ca0e2cbe0edbcc5d1fd6b7d6031e4ed05b696e1',
    terms:/\b(?:mountain|cliff|alpine|mountainside)\b.*\b(?:city|keep|castle|town|fortress|citadel)\b|\b(?:castle|fortress|city|town|citadel)\b.*\b(?:mountains?|cliffs?)\b/i},
  {source:'artstation',url:'https://cdna.artstation.com/p/assets/images/images/000/768/712/large/james-paick-fantasy-island-02c-copy.jpg?1443927174',
    sha256:'44b2ce3b2d85ad8cd0a156da62b4c965e1083a08a8dbe080888bb32a00901468',
    terms:/\b(?:sea arch|sea cave|rock arch|rocky cove|coastal cliffs)\b/i},
  {source:'artstation',url:'https://cdna.artstation.com/p/assets/images/images/002/192/810/4k/vladimir-manyukhin-.jpg?1458504985',
    sha256:'414efe5a52b079c3b2f47efbf4e258cfe23484de343f1d9911de89c129cd71c4',
    terms:/\b(?:dark|spooky|haunted|eerie|misty) (?:swamp|forest|woodland|woods|marsh)\b/i},
  {source:'pinterest',url:'https://i.pinimg.com/originals/49/24/fa/4924face3af0220146da7ae7335d3510.jpg',
    sha256:'beb1a4a7b5348a5bdc926059c6ee6c2f96d2458c22708661faf1db7181b9ee9d',
    terms:/\b(?:longship|longboat|fjord|viking ship)\b/i},
  {source:'pinterest',url:'https://i.pinimg.com/originals/4e/75/36/4e75365380a692bc114abc84538c9245.jpg',
    sha256:'cc820872a8ffa1860343f7efa0addb088a02ffe1afc2f6672426c0d07a738f24',
    terms:/\b(?:galleon|sailing ship|tall ship)\b.*\b(?:storm\w*|rough seas|tempest|waves)\b|\bstorm\w*\b.*\b(?:ship|galleon)\b/i},
  {source:'pinterest',url:'https://i.pinimg.com/originals/ff/68/49/ff68494831eb13bf52eec4bc16529a48.jpg',
    sha256:'e1e115bf0987c3d228abbd6608e252b9930248678235a76f9df801513e530c5c',
    terms:/\blighthouse\b/i}
];

export function galleryLeads(query,kind){
  if(kind&&!['scene','object','reference'].includes(kind))return [];
  const sources=query.toLowerCase().match(/\b(?:deviantart|artstation|pinterest)\b/g);
  return gallery.filter(row=>(!kind||kind==='reference'||kind===(row.kind||'scene'))&&
    (!sources||sources.includes(row.source))&&row.terms.test(query)).slice(0,3);
}

export async function loadGallery(images,leads,query,kind,signal){
  if(!leads.length||!images?.webCandidates)return [];
  const rows=leads.map(row=>({type:'web_source',source_website_url:row.url}));
  const previews=await images.webCandidates(rows,query,kind,signal);
  return previews.filter(({asset})=>leads.some(r=>r.url===asset.sourceUrl&&r.sha256===asset.sha256));
}
