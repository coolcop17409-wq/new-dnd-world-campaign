# Character catalogue schema 1

The catalogue describes 2014-era character **selection and numerical facts**. It does not include sourcebook entry text or assert that every feature is automated by the game engine. IDs are stable and source-qualified except the thirteen canonical class IDs.

```ts
type Choice = {count:number; from:string[]; label?:string};
type Reference = {source:string; page?:number; name:string};
type Feature = Reference & {id:string; level:number; description:string; referenceOnly:boolean};
type Option = Reference & {id:string; edition:'2014'; description:string};
type Catalogue = {
 schemaVersion:1; edition:'2014'; version:string;
 policy:{excludeFlightSpecies:true;excludeChangelings:true; excluded:Option[]};
 sources:Array<{id:string;name:string;edition:'2014';license:string}>;
 abilities:string[]; skills:Array<{id:string;name:string;ability:string}>;
 languages:string[]; tools:string[];
 classes:ClassOption[]; subclasses:SubclassOption[]; species:SpeciesOption[];
 backgrounds:BackgroundOption[]; feats:FeatOption[]; spells:SpellOption[];
 equipment:EquipmentOption[]; optionalFeatures:OptionalFeature[];
 classChoices:Array<{id:string;classId:string;subclassId?:string;name:string;progression:number[];optionIds:string[]}>;
 coverage:{scope:string;sources:string[];excludedSources:string[];limits:string[]};
};
```

## Class and subclass

Class IDs: `artificer`, `barbarian`, `bard`, `cleric`, `druid`, `fighter`, `monk`, `paladin`, `ranger`, `rogue`, `sorcerer`, `warlock`, `wizard`.

`ClassOption` adds `hitDie:number`, `saves:string[]`, `skillChoices:Choice`, `armorProficiencies:string[]`, `weaponProficiencies:string[]`, `toolProficiencies:string[]`, `toolChoices:Choice[]`, `subclassLevel:number`, `spellcasting:{ability?:string;progression:'none'|'full'|'half'|'artificer'|'pact';mode:'none'|'known'|'prepared'|'book';cantrips:number[20];known?:number[20]}`, `features:Feature[]`, `asiLevels:number[]`, and `multiclassPrerequisites` (structured ability requirements).

`SubclassOption` adds `classId:string`, `features:Feature[]`, and optional `spellcasting` override. Some subclass choices have their own `choices:Choice[]`; source references remain available when the complete effect requires the original rules.

Class/subclass `features` preserve `optional:true` and `isClassFeatureVariant:true` for optional additional/replacement features. These flags do not grant both the original and replacement feature. `optionProgression` retains source level counts for class choice groups; `classChoices` defines original structured groups for decisions absent from the source's numerical progression metadata. `OptionalFeature` has `featureTypes`, structured `prerequisites`, optional `additionalSpells`, and `referenceOnly:true`. Infusion formulas retain item references and application requirements without creating owned magic items.

`startingEquipmentRules` holds structured selection groups and factual item references, not source display paragraphs. `startingWealth` holds `{dice,sides,multiplierGp}`; it does not roll or grant wealth. Subclass spellcasting may use `progression:'third'`. Starting class and multiclass grants remain distinct.

## Species

Each selectable species option is already a complete leaf, including its selected subrace/variant. It adds `baseName:string`, `size:string[]`, `speed:number`, optional `speeds:{climb?:number;swim?:number;burrow?:number}`, `abilityBonuses:Array<Record<string,number>|{choose:{from:string[];count:number;amount:number}}|{choose:{weighted:{from:string[];weights:number[]}}}>`, `skills:string[]`, `skillChoices:Choice[]`, `languages:string[]`, `languageChoices:number`, `toolProficiencies:string[]`, `toolChoices:Choice[]`, `darkvision:number`, `resistances:string[]`, `traits:Feature[]`, `flightGranted:boolean`, `changeling:boolean`, `eligible:boolean`. Flight eligibility is checked against inherited/temporary/later-granted species features as well as speed fields. Class/spell flight is not a species ban.

Species flat leaf IDs are source-qualified, for example `elf-high-phb`. Ability bonuses use 2014 printed source choices; the compiler may expose a separately labeled optional flexible allocation rule, never silently replace them with 2024 background bonuses.

`abilityBonusesMode:'alternatives'` is mandatory. The array contains **alternative sets**, never additive sets. A single set may contain fixed bonuses and a choice together. Base and subrace fixed increases have already been combined. Optional facts include `grantedFeatCount`, `armorProficiencies`, `weaponProficiencies`, `weaponChoices`, `naturalArmor`, `hpPerLevel`, `acBonus`, `sizeByLevel`, `additionalSpells`, and `restTraining`. Explicit `null` subrace grants remove the corresponding inherited grant. Replaced legacy traits/spells replace the original rather than stack with it.

Lineages preserve `retainedFlightForbidden:true`; any permitted earlier ancestry is a choice, never an implicit import from Valenthia. NPC-only DMG templates are kept in `policy.excluded` with `npcOnly:true`, distinct from player-species flight/changeling exclusions. Source versions, subraces and required variant leaves have separate IDs; catalogue counts are not counts of unique species names.

## Backgrounds and feats

Background adds `skills:string[]`, `skillChoices:Choice[]`, `toolProficiencies:string[]`, `toolChoices:Choice[]`, `languages:string[]`, `languageChoices:number`, `features:Feature[]`, optional `grantedFeats:string[]`, and `startingGold:number` (gp). Equipment selection is handled separately; names do not authorize purchasing or invent a past transaction.

Feat adds `prerequisites:Array<Record<string,unknown>>` (OR alternatives, each alternative's fields AND), `abilityBonuses` in the species format, `skills:string[]`, `skillChoices:Choice[]`, `toolProficiencies:string[]`, `toolChoices:Choice[]`, `features:Feature[]`, `repeatable:boolean`, and optional `choices:Choice[]`. Unresolved prerequisite clauses are explicitly marked and cannot silently pass.

`featRules` retains structured background feat grants with `featRulesMode:'alternatives'`: one permitted package, not every alternative. Custom Background has `customProficiencyCount:2` and `toolAndLanguageChoices:{count:2,tools,languages}` in addition to its two skill choices. Its feature and equipment must come from an explicit source-background choice or the applicable wealth rule. House Agent has thirteen separate house leaves so incompatible tool packages never accumulate.

## Spells and equipment

Spell adds `runtimeId:string`, `level:number`, `school:string`, `classes:string[]`, `castingTime:string`, `range:string`, `duration:string`, `concentration:boolean`, `ritual:boolean`, `components:string[]`, `sourceReferenceOnly:boolean`, and `mechanics` containing bounded numerical facts when available. Spell descriptions are original short references, not copied book paragraphs. Existing world spell bans are applied separately by the selected campaign rules.

Equipment adds `category:string`, `costCp:number|null`, `weight:number`, `properties:string[]`; weapons add `damageDice:string`, `damageType:string`, `weaponCategory:'simple'|'martial'`, `rangeNormal?:number`, `rangeLong?:number`, `versatileDice?:string`; armor adds `armorCategory:'light'|'medium'|'heavy'|'shield'`, `baseAC:number`, `dexCap?:number`, `strengthRequirement?:number`, `stealthDisadvantage?:boolean`. `costCp:null` means no published price, never a free purchase. Optional firearms/technology carry `campaignRestricted:true`. Pack contents and selectable focus groups preserve their source item references.

Spell IDs are source-qualified; `runtimeId` is the canonical normalized spell name. `eligible:false` plus `exclusionReason` implements current world spell bans across reprints. Species flight restrictions do not prohibit the Fly spell or class flight. `additionalSpells` preserves structured level, list expansion, preparation and innate-casting relations; absence of a structured resource rule is not authorization for unlimited casting.

## Limits

All option records identify their source and edition. A selected option's reference-only feature is not a promise of automated combat/spell resolution. Raw downloaded datasets remain temporary research inputs outside the repository. Only selection names, references, numerical facts, original interface summaries and licensed SRD material may ship. The data pipeline rejects 2024 records, Unearthed Arcana and unselected third-party/homebrew sources.

The catalogue and its SHA-256 manifest are an independent installed package. They are not embedded wholesale into world snapshots or campaign saves. A created character stores the selected option facts and catalogue identity/hash so its local save remains portable without copying the entire catalogue into each accepted turn.
