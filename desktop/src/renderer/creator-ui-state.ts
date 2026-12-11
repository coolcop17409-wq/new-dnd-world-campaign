type Row = Record<string, any>;
export const abilityOrder = ["str", "dex", "con", "int", "wis", "cha"] as const;
export function pointBuyCost(scores: Row): number {
  const costs: Record<number, number> = {
    8: 0,
    9: 1,
    10: 2,
    11: 3,
    12: 4,
    13: 5,
    14: 7,
    15: 9,
  };
  return abilityOrder.reduce((sum, id) => sum + (costs[scores[id]] ?? 100), 0);
}
export function visibleSpecies(options: Row[]): Row[] {
  return options.filter(
    (s) =>
      s.eligible !== false &&
      s.flightGranted !== true &&
      s.changeling !== true &&
      !(typeof s.speed === "object" && s.speed?.fly) &&
      !s.speeds?.fly &&
      !s.flySpeed &&
      !(
        Array.isArray(s.traits) &&
        s.traits.some(
          (trait: Row) =>
            trait.grantsFlight || trait.flightGranted || trait.flySpeed,
        )
      ) &&
      !/(?:^|[-\s])changeling(?:$|[-\s])/i.test(
        `${s.id || ""} ${s.name || ""} ${s.baseName || ""}`,
      ),
  );
}
export function filterOptions(
  options: Row[],
  query: string,
  source: string,
): Row[] {
  const q = query.toLowerCase().trim();
  return options.filter(
    (o) =>
      (!source || o.source === source) &&
      (!q ||
        `${o.name || ""} ${o.source || ""} ${o.description || ""}`
          .toLowerCase()
          .includes(q)),
  );
}
export function selectedIds(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((x) => typeof x === "string")
    : typeof value === "string"
      ? [value]
      : [];
}
export function sourceLabel(source: any, catalog: Row): string {
  return (
    catalog.sources?.find((s: Row) => s.id === source)?.name ||
    String(source || "2014 rules")
  );
}
export function issueStep(path: any): number {
  const key = String(path || "").toLowerCase();
  if (/name|details/.test(key)) return 0;
  if (/species|ancestry|lineage|customorigin|^size$/.test(key)) return 2;
  if (/background/.test(key)) return 3;
  if (/abilitymethod|abilities|ability|hpmethod|hprolls|hitpoints/.test(key))
    return 4;
  if (/asi|feat/.test(key)) return 6;
  if (/spell/.test(key)) return 7;
  if (/equipment|wealth|gold|inventory/.test(key)) return 8;
  if (/skills|expertise|language|tools|choices/.test(key)) return 5;
  if (/class|level|subclass/.test(key)) return 1;
  return 9;
}
