(function createPreflight(R){
  function recovery(tree){return Object.fromEntries(Object.entries(tree).filter(([p])=>/^automation\/recovery\/chunks\/.*\.json$/.test(p)))}
  function verify(packet,index,queue,tree,baselineTree){
    R.validateHead(packet);
    if(packet.mode!=="shadow"||packet.revision!==0||packet.applied_ids.length)throw Error("Only a non-playing baseline may be used");
    const pins=R.checkPins(packet.source_pins,tree);
    const historicalPins=R.checkPins(packet.source_pins,baselineTree);
    const originalsMatch=R.equal(recovery(tree),recovery(baselineTree));
    const indexPins=R.checkPins(index.source_pins,tree);
    const indexChanged=Object.entries(index.entities).filter(([_,x])=>tree[x.path]!==x.blob).map(([k])=>k);
    const queuePins=R.checkPins(queue.source_pins,tree);
    const fresh=pins.ok&&historicalPins.ok&&originalsMatch&&indexPins.ok&&indexChanged.length===0&&queuePins.ok;
    return {status:fresh?"fresh_read_only":"stale_use_legacy",checkpoint:packet.checkpoint,source_commit:packet.source_commit,source_pins_changed:pins.changed,historical_pins_changed:historicalPins.changed,recovery_inventory_unchanged:originalsMatch,originals:Object.keys(recovery(tree)).length,index_registry_pins_changed:indexPins.changed,index_entity_pins_changed:indexChanged,queue_pins_changed:queuePins.changed,live_authority:false};
  }
  return {verify};
})
