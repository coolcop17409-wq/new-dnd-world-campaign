/** UI selection only. The runtime remains authoritative for mechanics and recovery. */
export const homebrewKeys = [
  "martialPoints", "restRecovery", "revival",
] as const;
export type HomebrewKey = (typeof homebrewKeys)[number];
export type HomebrewSelection = Record<HomebrewKey, boolean> & {
  weightedRests: boolean;
  dawnToLongRest: boolean;
  speciesLongToShortRest: boolean;
  schemaVersion: number;
  preset: "standard-2014" | "campaign-homebrew" | "custom";
};
export function selectionFrom(value: Record<string, unknown> = {}): HomebrewSelection {
  const groupedRest = typeof value.restRecovery === "boolean" ? value.restRecovery : ["weightedRests", "dawnToLongRest", "speciesLongToShortRest"]
    .some((key) => typeof value[key] === "boolean" ? value[key] : value.preset === "campaign-homebrew");
  value = { ...value, restRecovery: groupedRest };
  const selected = Object.fromEntries(homebrewKeys.map((key) => [key,
    typeof value[key] === "boolean" ? value[key] : value.preset === "campaign-homebrew",
  ])) as Record<HomebrewKey, boolean>;
  const count = homebrewKeys.filter((key) => selected[key]).length;
  return { schemaVersion: 1, preset: count === 0 ? "standard-2014" : count === homebrewKeys.length ? "campaign-homebrew" : "custom", ...selected, weightedRests: selected.restRecovery, dawnToLongRest: selected.restRecovery, speciesLongToShortRest: selected.restRecovery };
}
export function changeSelection(value: Record<string, unknown>, key: HomebrewKey, enabled: boolean) {
  return selectionFrom({ ...selectionFrom(value), [key]: enabled });
}
export function sameSelection(a: Record<string, unknown> = {}, b: Record<string, unknown> = {}) {
  const left = selectionFrom(a), right = selectionFrom(b);
  return homebrewKeys.every((key) => left[key] === right[key]);
}
export function restActors(view: Record<string, any>) {
  return [view.character, ...(Array.isArray(view.party) ? view.party : [])]
    .filter((actor, index, all) => actor?.id && actor?.visible !== false && all.findIndex((row) => row?.id === actor.id) === index);
}
/** Carry only explicit player allocations; deselecting an actor removes its spending. */
export function restOptions(actorIds: string[], allocations: Record<string, any>, context: string, motionless: boolean) {
  return { actorIds: [...new Set(actorIds)], context, motionless,
    hitDiceByActor: Object.fromEntries([...new Set(actorIds)].map((id) => [id, allocations[id] || { hitDice: 0 }])) };
}

/** Pick spending or recovery from the visible progression; the runtime validates the actual interval. */
export function restPlanOptions(actors: Record<string, any>[], actorIds: string[], allocations: Record<string, any>, context: string, motionless: boolean, overnight: boolean) {
  const selected = Object.fromEntries(actorIds.map((id) => {
    const actor = actors.find((row) => row.id === id), allocation = allocations[id] || {};
    const long = overnight && Number(actor?.homebrew?.rest?.units || 0) + (context === "secure" ? 2 : 1) >= 6;
    return [id, long ? (allocation.recoverHitDiceByClass ? { recoverHitDiceByClass: allocation.recoverHitDiceByClass } : { hitDice: 0 }) : (allocation.hitDiceByClass ? { hitDiceByClass: allocation.hitDiceByClass } : { hitDice: allocation.hitDice || 0 })];
  }));
  return restOptions(actorIds, selected, context, motionless);
}
