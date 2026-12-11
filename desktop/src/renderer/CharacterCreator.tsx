import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  abilityOrder,
  pointBuyCost,
  visibleSpecies,
  filterOptions,
  issueStep,
  sourceLabel,
  selectedIds,
} from "./creator-ui-state";

type Row = Record<string, any>;
type Props = {
  catalog: Row;
  content: Row;
  onCreate: (data: Row) => Promise<any>;
  onPreview: (choices: Row) => Promise<any>;
  onCancel: () => void;
  onChooseFolder: () => Promise<any>;
  saveFolder?: string;
};
const list = (x: any): Row[] => (Array.isArray(x) ? x : []);
const names = (x: any): string[] =>
  Array.isArray(x)
    ? x.map((v) =>
        typeof v === "string" || typeof v === "number"
          ? String(v)
          : v.id || v.name,
      )
    : [];
const human = (x: any) =>
  String(x ?? "")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
const signed = (n: number) => `${n >= 0 ? "+" : ""}${n}`;
const money = (cp: number) =>
  `${(cp / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })} gp`;
const steps = [
  "Your story",
  "Class",
  "Species",
  "Background",
  "Abilities",
  "Training",
  "Feats & choices",
  "Spells",
  "Equipment",
  "Review",
];

function OptionSelect({
  label,
  options,
  value,
  onChange,
  catalog,
  placeholder = "Choose an option",
  filter = true,
}: {
  label: string;
  options: Row[];
  value: string;
  onChange: (value: string) => void;
  catalog: Row;
  placeholder?: string;
  filter?: boolean;
}) {
  const [query, setQuery] = useState(""),
    [source, setSource] = useState("");
  const visible = filterOptions(options, query, source);
  const selected = options.find((o) => o.id === value);
  const sources = [
    ...new Set(options.map((o) => o.source).filter(Boolean)),
  ].sort();
  const choices =
    selected && !visible.some((o) => o.id === value)
      ? [selected, ...visible]
      : visible;
  return (
    <div className="creator-option-select">
      {filter && options.length > 12 && (
        <div className="creator-search-row">
          <label>
            Search {label.toLowerCase()}
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name or source"
            />
          </label>
          {sources.length > 1 && (
            <label>
              Source for {label.toLowerCase()}
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
              >
                <option value="">All 2014 sources</option>
                {sources.map((s) => (
                  <option key={s} value={s}>
                    {sourceLabel(s, catalog)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      <label>
        {label}
        <select
          aria-label={label}
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">{placeholder}</option>
          {choices.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
              {o.source ? ` · ${o.source}` : ""}
            </option>
          ))}
        </select>
      </label>
      {selected && (
        <div className="creator-selection-detail">
          <strong>{selected.name}</strong>
          <small>
            {sourceLabel(selected.source, catalog)}
            {selected.page != null ? ` · p. ${selected.page}` : ""}
          </small>
          {selected.description && <p>{selected.description}</p>}
        </div>
      )}
      {!visible.length && (
        <p className="fine">
          No matching options. Your current choice is retained.
        </p>
      )}
    </div>
  );
}

function MultiChoice({
  title,
  options,
  selected,
  onChange,
  count,
  exact = true,
  catalog,
  help,
}: {
  title: string;
  options: Row[];
  selected: string[];
  onChange: (values: string[]) => void;
  count?: number;
  exact?: boolean;
  catalog: Row;
  help?: string;
}) {
  const [query, setQuery] = useState(""),
    [source, setSource] = useState("");
  const opts = options.map((o) =>
    typeof o === "string" ? { id: o, name: human(o) } : o,
  );
  const shown = filterOptions(opts, query, source);
  const sources = [
    ...new Set(opts.map((o) => o.source).filter(Boolean)),
  ].sort();
  const selectedOptions = selected.map(
    (id) => opts.find((o) => o.id === id) || { id, name: human(id) },
  );
  return (
    <fieldset className="creator-choices" data-choice-title={title}>
      <legend>
        {title}
        <span>
          {selected.length}
          {Number.isFinite(count) ? ` / ${count}` : ""}
        </span>
      </legend>
      {help && <p className="fine">{help}</p>}
      {Number.isFinite(count) && (
        <p className="creator-choice-count">
          {exact ? "Choose exactly" : "Choose up to"} {count}.
        </p>
      )}
      {selectedOptions.length > 0 && (
        <div className="creator-selection-chips">
          {selectedOptions.map((o) => (
            <button
              type="button"
              key={o.id}
              onClick={() => onChange(selected.filter((id) => id !== o.id))}
              aria-label={`Remove ${o.name} from ${title}`}
            >
              {o.name}
              <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}
      {opts.length > 10 && (
        <label className="creator-compact-label">
          Search {title.toLowerCase()}
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find an option"
          />
        </label>
      )}
      {sources.length > 1 && (
        <label className="creator-compact-label">
          Source for {title.toLowerCase()}
          <select
            aria-label={`Source for ${title.toLowerCase()}`}
            value={source}
            onChange={(e) => setSource(e.target.value)}
          >
            <option value="">All 2014 sources</option>
            {sources.map((id) => (
              <option key={id} value={id}>
                {sourceLabel(id, catalog)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className={`creator-check-grid ${opts.length > 30 ? "long" : ""}`}>
        {shown.map((o) => (
          <label
            key={o.id}
            className={`creator-check ${selected.includes(o.id) ? "selected" : ""}`}
          >
            <input
              type="checkbox"
              data-option-id={o.id}
              checked={selected.includes(o.id)}
              disabled={
                !selected.includes(o.id) &&
                count != null &&
                selected.length >= count
              }
              onChange={(e) =>
                onChange(
                  e.target.checked
                    ? [...selected, o.id]
                    : selected.filter((id) => id !== o.id),
                )
              }
            />
            <span>
              <strong>{o.name || human(o.id)}</strong>
              {o.source && (
                <small>
                  {sourceLabel(o.source, catalog)}
                  {o.level != null ? ` · Level ${o.level}` : ""}
                </small>
              )}
              {o.description && <small>{o.description}</small>}
            </span>
          </label>
        ))}
      </div>
      {!shown.length && <p className="fine">No matching options.</p>}
    </fieldset>
  );
}

export function CharacterCreator({
  catalog,
  content,
  onCreate,
  onPreview,
  onCancel,
  onChooseFolder,
  saveFolder,
}: Props) {
  const [step, setStep] = useState(0),
    [campaignName, setCampaignName] = useState(""),
    [characterName, setCharacterName] = useState(""),
    [delegateDice, setDelegateDice] = useState(false);
  const [choices, setChoices] = useState<Row>({
    speciesId: "",
    backgroundId: "",
    classes: [{ classId: "", level: 1 }],
    abilityMethod: "standard-array",
    abilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
    choices: {},
    asi: [],
    skills: [],
    expertise: [],
    languages: [],
    tools: [],
    equipmentMethod: "package",
    startingGoldRolls: [],
    equipment: [],
    spells: {},
    details: {},
  });
  const [preview, setPreview] = useState<Row | null>(null),
    [previewing, setPreviewing] = useState(false),
    [previewError, setPreviewError] = useState(""),
    [creating, setCreating] = useState(false),
    [error, setError] = useState("");
  const [equipmentQuery, setEquipmentQuery] = useState(""),
    [equipmentCategory, setEquipmentCategory] = useState(""),
    [goldFacesText, setGoldFacesText] = useState("");
  const version = useRef(0),
    panelRef = useRef<HTMLDivElement>(null);
  const completeChoices = useMemo(
    () =>
      JSON.parse(JSON.stringify({ ...choices, name: characterName.trim() })),
    [choices, characterName],
  );
  const signature = JSON.stringify(completeChoices);
  const [previewSignature, setPreviewSignature] = useState("");
  useEffect(() => {
    const serial = ++version.current;
    setPreviewing(true);
    setPreviewError("");
    const timer = setTimeout(async () => {
      try {
        const result = await onPreview(completeChoices);
        if (version.current === serial) {
          setPreview(result);
          setPreviewSignature(signature);
        }
      } catch (e: any) {
        if (version.current === serial) {
          setPreview(null);
          setPreviewError(
            e.message || "Character review could not be completed.",
          );
        }
      } finally {
        if (version.current === serial) setPreviewing(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [signature]);
  const update = (patch: Row) => setChoices((old) => ({ ...old, ...patch }));
  const go = (n: number) => {
    setStep(Math.max(0, Math.min(steps.length - 1, n)));
    requestAnimationFrame(() => {
      panelRef.current?.focus();
      panelRef.current?.querySelector(".creator-step-scroll")?.scrollTo(0, 0);
    });
  };
  const classes = list(catalog.classes),
    species = visibleSpecies(list(catalog.species)),
    backgrounds = list(catalog.backgrounds),
    feats = list(catalog.feats),
    spells = list(catalog.spells),
    equipment = list(catalog.equipment);
  const requirements = preview?.requirements || {},
    groups = list(requirements.groups),
    issues = [
      ...list(preview?.issues),
      ...(!campaignName.trim()
        ? [
            {
              path: "campaignName",
              code: "CAMPAIGN_NAME_REQUIRED",
              message: "Enter a campaign name in Your story.",
            },
          ]
        : []),
    ],
    warnings = list(preview?.warnings);
  const current = preview?.character || {},
    totalLevel = list(choices.classes).reduce(
      (sum, c) => sum + Number(c.level || 0),
      0,
    );
  const setClass = (index: number, patch: Row) => {
    const previous = choices.classes[index];
    const changedClass =
      patch.classId !== undefined && patch.classId !== previous.classId;
    const next = { ...previous, ...patch };
    if (
      next.level <
      (classes.find((c) => c.id === next.classId)?.subclassLevel ?? 99)
    )
      next.subclassId = undefined;
    update({
      classes: list(choices.classes).map((c, i) => (i === index ? next : c)),
      hpRolls: changedClass || patch.level !== undefined ? [] : choices.hpRolls,
      classOrder:
        patch.level !== undefined || changedClass
          ? undefined
          : choices.classOrder,
      ...(changedClass
        ? {
            spells: Object.fromEntries(
              Object.entries(choices.spells || {}).filter(
                ([id]) => id !== previous.classId,
              ),
            ),
            asi: list(choices.asi).filter(
              (a) => a.classId !== previous.classId,
            ),
            equipment: index === 0 ? [] : choices.equipment,
          }
        : {
            asi: list(choices.asi).filter(
              (a) => a.classId !== previous.classId || a.level <= next.level,
            ),
          }),
    });
  };
  const setGroup = (id: string, values: string[]) =>
    update({ choices: { ...choices.choices, [id]: values } });
  const groupKind = (g: Row) => String(g.type || g.kind || "").toLowerCase();
  const groupStep = (g: Row) => {
    const kind = groupKind(g);
    if (/ability/.test(kind)) return 4;
    if (kind === "background") return 3;
    if (String(g.id).startsWith("origin.")) return 5;
    if (/equipment|item|weapon|armor/.test(kind)) return 8;
    if (/spell/.test(kind) || /\.spells?[.-]/.test(g.id)) return 7;
    if (
      /skill|expertise|language|tool/.test(kind) ||
      /\.(?:skill|expertise|language|tool)[.-]/.test(g.id)
    )
      return 5;
    return /feat|feature|option/.test(kind) ? 6 : 5;
  };
  const allOptions = [
    ...backgrounds,
    ...feats,
    ...spells,
    ...equipment,
    ...list(catalog.optionalFeatures),
  ];
  const stepForIssue = (path: string) => {
    const group = groups.find(
      (g) => path === `choices.${g.id}` || path.startsWith(`choices.${g.id}.`),
    );
    return group ? groupStep(group) : path === "size" ? 2 : issueStep(path);
  };
  const groupUI = (g: Row) => {
    const options = (
      list(g.options).length
        ? list(g.options)
        : names(g.from).map((id) => ({ id, name: human(id) }))
    ).map((option) => {
      const definition = allOptions.find((row) => row.id === option.id);
      return {
        ...definition,
        ...option,
        ...(groupKind(g) === "background" && definition
          ? { name: definition.name }
          : {}),
      };
    });
    return (
      <div key={g.id} data-choice-group={g.id}>
        <MultiChoice
          title={g.label || human(g.id)}
          options={options}
          selected={selectedIds(choices.choices?.[g.id])}
          onChange={(v) => setGroup(g.id, v)}
          count={Number.isFinite(g.count) ? g.count : undefined}
          exact={g.optional ? false : g.exact !== false}
          catalog={catalog}
          help={[
            g.description || g.help,
            g.weights
              ? `Select in order: ${g.weights.map((n: number, i: number) => `choice ${i + 1} gets +${n}`).join("; ")}. Remove a choice and select again to change the order.`
              : "",
          ]
            .filter(Boolean)
            .join(" ")}
        />
      </div>
    );
  };
  const clearObsoleteChoices = () => {
    const obsolete = issues
      .filter((issue) => issue.code === "UNKNOWN_CHOICE_GROUP")
      .map((issue) => issue.path.replace(/^choices\./, ""));
    update({
      choices: Object.fromEntries(
        Object.entries(choices.choices || {}).filter(
          ([key]) => !obsolete.includes(key),
        ),
      ),
    });
  };

  const updateASI = (slot: Row, patch: Row) => {
    const old = list(choices.asi),
      existing = old.find(
        (x) => x.classId === slot.classId && x.level === slot.level,
      ) || {
        classId: slot.classId,
        level: slot.level,
        kind: "ability",
        increases: {},
      };
    update({
      asi: [
        ...old.filter(
          (x) => x.classId !== slot.classId || x.level !== slot.level,
        ),
        { ...existing, ...patch },
      ],
    });
  };
  const selectSpell = (classId: string, kind: string, ids: string[]) =>
    update({
      spells: {
        ...choices.spells,
        [classId]: { ...choices.spells?.[classId], [kind]: ids },
      },
    });
  const updateEquipment = (id: string, patch: Row) => {
    const old = list(choices.equipment);
    const exists = old.some((x) => x.itemId === id);
    update({
      equipment: exists
        ? old.map((x) => (x.itemId === id ? { ...x, ...patch } : x))
        : [...old, { itemId: id, quantity: 1, equipped: false, ...patch }],
    });
  };
  const canCreate =
    !creating &&
    !previewing &&
    previewSignature === signature &&
    !!preview?.character &&
    issues.length === 0 &&
    !!campaignName.trim() &&
    !!characterName.trim();
  const sourceCounts = `${species.length} species and source variants · ${classes.length} classes · ${list(catalog.subclasses).length} subclass options`;
  if (!classes.length)
    return (
      <div className="creator-unavailable">
        <h3>Character options are not available</h3>
        <p>
          The character catalogue could not be loaded. Your existing saves have
          not changed. Preset characters remain available as a separate
          shortcut.
        </p>
      </div>
    );
  return (
    <div className="character-creator">
      <div className="creator-intro">
        <span className="eyebrow">BUILD YOUR ADVENTURER</span>
        <p>
          Choose your character using 2014 rules. Flying species and changelings
          are excluded.
        </p>
        <small>{sourceCounts}</small>
      </div>
      <div className="creator-layout">
        <nav className="creator-nav" aria-label="Character creation steps">
          {steps.map((name, i) => (
            <button
              key={name}
              type="button"
              className={step === i ? "active" : ""}
              aria-current={step === i ? "step" : undefined}
              onClick={() => go(i)}
            >
              <span>{String(i + 1).padStart(2, "0")}</span>
              {name}
              {issues.some((e) => stepForIssue(e.path) === i) && (
                <i aria-label="Choices needed">•</i>
              )}
            </button>
          ))}
        </nav>
        <div className="creator-main" ref={panelRef} tabIndex={-1}>
          <div className="creator-step-scroll">
            <div className="creator-step-heading">
              <span className="eyebrow">
                STEP {step + 1} OF {steps.length}
              </span>
              <h3>{steps[step]}</h3>
            </div>
            {step === 0 && (
              <div className="form creator-form">
                <div className="form-columns">
                  <label>
                    Campaign name
                    <input
                      autoComplete="off"
                      value={campaignName}
                      onChange={(e) => setCampaignName(e.target.value)}
                      maxLength={100}
                      placeholder="A name for your journey"
                    />
                  </label>
                  <label>
                    Character name
                    <input
                      autoComplete="off"
                      value={characterName}
                      onChange={(e) => setCharacterName(e.target.value)}
                      maxLength={80}
                      placeholder="Who will you be?"
                    />
                  </label>
                </div>
                <label>
                  Pronouns
                  <input
                    value={choices.details?.pronouns || ""}
                    onChange={(e) =>
                      update({
                        details: {
                          ...choices.details,
                          pronouns: e.target.value,
                        },
                      })
                    }
                    maxLength={80}
                    placeholder="Optional"
                  />
                </label>
                <label>
                  Appearance & personal history
                  <textarea
                    value={choices.details?.backstory || ""}
                    onChange={(e) =>
                      update({
                        details: {
                          ...choices.details,
                          backstory: e.target.value,
                        },
                      })
                    }
                    maxLength={5000}
                    rows={5}
                    placeholder="Describe who you are. This does not create completed adventures or relationships."
                  />
                </label>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={delegateDice}
                    onChange={(e) => setDelegateDice(e.target.checked)}
                  />
                  <span>
                    <strong>Let the game roll my character’s dice</strong>
                    <small>
                      Otherwise, you provide your rolls during play. This never
                      delegates your choices or spending.
                    </small>
                  </span>
                </label>
                <div className="save-location">
                  <div>
                    <strong>Save location</strong>
                    <small>
                      {saveFolder || "Your local application data folder"}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() =>
                      onChooseFolder().catch((e) => setError(e.message))
                    }
                  >
                    Change folder
                  </button>
                </div>
              </div>
            )}
            {step === 1 && (
              <div className="form creator-form">
                <p className="fine">
                  Total starting level: <strong>{totalLevel} / 20</strong>. The
                  first class determines your first-level proficiencies and
                  starting equipment. Multiclass prerequisites are checked.
                </p>
                {list(choices.classes).map((selection, index) => {
                  const classOption = classes.find(
                      (c) => c.id === selection.classId,
                    ),
                    subclasses = list(catalog.subclasses).filter(
                      (s) => s.classId === selection.classId,
                    ),
                    atSubclass =
                      selection.level >= (classOption?.subclassLevel ?? 99);
                  return (
                    <section className="creator-class-card" key={index}>
                      <div className="heading-inline">
                        <h4>
                          {index === 0
                            ? "Starting class"
                            : `Additional class ${index + 1}`}
                        </h4>
                        {index > 0 && (
                          <button
                            type="button"
                            className="text-button"
                            onClick={() =>
                              update({
                                classes: list(choices.classes).filter(
                                  (_, i) => i !== index,
                                ),
                                classOrder: undefined,
                                hpRolls: [],
                                spells: Object.fromEntries(
                                  Object.entries(choices.spells || {}).filter(
                                    ([id]) => id !== selection.classId,
                                  ),
                                ),
                                asi: list(choices.asi).filter(
                                  (a) => a.classId !== selection.classId,
                                ),
                              })
                            }
                          >
                            Remove class
                          </button>
                        )}
                      </div>
                      <div className="creator-class-grid">
                        <OptionSelect
                          label={`Class ${index + 1}`}
                          options={classes.filter(
                            (c) =>
                              c.id === selection.classId ||
                              !choices.classes.some(
                                (x: Row) => x.classId === c.id,
                              ),
                          )}
                          value={selection.classId}
                          onChange={(classId) =>
                            setClass(index, { classId, subclassId: undefined })
                          }
                          catalog={catalog}
                          filter={false}
                        />
                        <label>
                          Levels in {classOption?.name || `class ${index + 1}`}
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={selection.level}
                            onChange={(e) =>
                              setClass(index, { level: Number(e.target.value) })
                            }
                          />
                        </label>
                      </div>
                      {classOption && (
                        <p className="fine">
                          Hit Die d{classOption.hitDie} · Saving throws{" "}
                          {names(classOption.saves)
                            .map((x) => x.toUpperCase())
                            .join(", ")}{" "}
                          · Subclass at class level {classOption.subclassLevel}
                        </p>
                      )}
                      {atSubclass && (
                        <OptionSelect
                          label={`Subclass for ${classOption?.name || "class"}`}
                          options={subclasses}
                          value={selection.subclassId || ""}
                          onChange={(subclassId) =>
                            setClass(index, { subclassId })
                          }
                          catalog={catalog}
                        />
                      )}
                      {!atSubclass && classOption && (
                        <p className="fine">
                          Your subclass choice becomes available at{" "}
                          {classOption.name} level {classOption.subclassLevel}.
                        </p>
                      )}
                    </section>
                  );
                })}
                <button
                  type="button"
                  className="secondary compact"
                  disabled={
                    totalLevel >= 20 || choices.classes.length >= classes.length
                  }
                  onClick={() =>
                    update({
                      classes: [...choices.classes, { classId: "", level: 1 }],
                      classOrder: undefined,
                    })
                  }
                >
                  Add another class
                </button>
                {choices.classes.length > 1 &&
                  totalLevel > 0 &&
                  totalLevel <= 20 && (
                    <details className="creator-feature-review">
                      <summary>Class advancement order</summary>
                      <p className="fine">
                        Record which class you took at each level. This
                        determines when ability improvements and feat
                        prerequisites apply.
                      </p>
                      <div className="creator-ability-grid">
                        {(
                          choices.classOrder ||
                          choices.classes.flatMap((c: Row) =>
                            Array(Math.max(0, Math.min(20, c.level || 0))).fill(
                              c.classId,
                            ),
                          )
                        ).map((id: string, index: number, order: string[]) => (
                          <label key={index}>
                            Level {index + 1}
                            <select
                              aria-label={`Class at character level ${index + 1}`}
                              disabled={index === 0}
                              value={id}
                              onChange={(e) =>
                                update({
                                  hpRolls: [],
                                  classOrder: order.map((current, i) =>
                                    i === index ? e.target.value : current,
                                  ),
                                })
                              }
                            >
                              {choices.classes
                                .filter((c: Row) => c.classId)
                                .map((c: Row) => (
                                  <option key={c.classId} value={c.classId}>
                                    {human(c.classId)}
                                  </option>
                                ))}
                            </select>
                          </label>
                        ))}
                      </div>
                    </details>
                  )}
                <p className="fine">
                  The prepared Orsaven adventure was authored around level 3. A
                  different starting level is a character choice; it does not
                  silently change an encounter’s statistics.
                </p>
              </div>
            )}
            {step === 2 && (
              <div className="form creator-form">
                <OptionSelect
                  label="Species or lineage"
                  options={species}
                  value={choices.speciesId}
                  onChange={(speciesId) =>
                    update({ speciesId, size: undefined })
                  }
                  catalog={catalog}
                />
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={choices.customOrigin === true}
                    onChange={(e) =>
                      update({
                        customOrigin: e.target.checked,
                        choices: e.target.checked
                          ? choices.choices
                          : Object.fromEntries(
                              Object.entries(choices.choices).filter(
                                ([id]) => !id.startsWith("origin."),
                              ),
                            ),
                      })
                    }
                  />
                  <span>
                    <strong>
                      Customize my origin using Tasha’s optional rules
                    </strong>
                    <small>
                      Choose new ability increases, languages and allowed
                      proficiency swaps. The printed species traits and flight
                      restriction still apply.
                    </small>
                  </span>
                </label>
                <p className="fine">
                  Subspecies and variants have separate entries. The restriction
                  includes species-granted flight unlocked later or temporarily;
                  flight from a class or spell is a separate rule.
                </p>
                {(() => {
                  const s = species.find((x) => x.id === choices.speciesId);
                  return (
                    s && (
                      <>
                        {names(s.size).length > 1 && (
                          <label>
                            Character size
                            <select
                              value={choices.size || ""}
                              onChange={(e) => update({ size: e.target.value })}
                            >
                              <option value="">Choose size</option>
                              {names(s.size).map((size) => (
                                <option key={size} value={size}>
                                  {size}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <dl className="creator-facts">
                          <div>
                            <dt>Size</dt>
                            <dd>{names(s.size).join(" / ") || s.size}</dd>
                          </div>
                          <div>
                            <dt>Walking speed</dt>
                            <dd>{s.speed} feet</dd>
                          </div>
                          <div>
                            <dt>Darkvision</dt>
                            <dd>
                              {s.darkvision
                                ? `${s.darkvision} feet`
                                : "None recorded"}
                            </dd>
                          </div>
                          <div>
                            <dt>Traits</dt>
                            <dd>
                              {list(s.traits)
                                .map((t) => t.name)
                                .join(", ") || "See source reference"}
                            </dd>
                          </div>
                        </dl>
                      </>
                    )
                  );
                })()}
              </div>
            )}
            {step === 3 && (
              <div className="form creator-form">
                <OptionSelect
                  label="Background"
                  options={backgrounds}
                  value={choices.backgroundId}
                  onChange={(backgroundId) => update({ backgroundId })}
                  catalog={catalog}
                />
                {groups.filter((g) => groupStep(g) === 3).map(groupUI)}
                {(() => {
                  const b = backgrounds.find(
                    (x) => x.id === choices.backgroundId,
                  );
                  return (
                    b && (
                      <dl className="creator-facts">
                        <div>
                          <dt>Skills</dt>
                          <dd>
                            {names(b.skills).map(human).join(", ") ||
                              "Select below in Training"}
                          </dd>
                        </div>
                        <div>
                          <dt>Tools</dt>
                          <dd>
                            {names(b.toolProficiencies).map(human).join(", ") ||
                              "None fixed"}
                          </dd>
                        </div>
                        <div>
                          <dt>Languages</dt>
                          <dd>
                            {b.languageChoices
                              ? `${b.languageChoices} choices`
                              : names(b.languages).join(", ") || "None fixed"}
                          </dd>
                        </div>
                        <div>
                          <dt>Features</dt>
                          <dd>
                            {list(b.features)
                              .map((f) => f.name)
                              .join(", ") || "See source reference"}
                          </dd>
                        </div>
                      </dl>
                    )
                  );
                })()}
                <p className="fine">
                  A background supplies starting choices, not a history of
                  completed quests.
                </p>
              </div>
            )}
            {step === 4 && (
              <div className="form creator-form">
                <label>
                  Ability score method
                  <select
                    aria-label="Ability score method"
                    value={choices.abilityMethod}
                    onChange={(e) => update({ abilityMethod: e.target.value })}
                  >
                    <option value="standard-array">
                      Standard array: 15, 14, 13, 12, 10, 8
                    </option>
                    <option value="point-buy">27-point buy</option>
                    <option value="manual">
                      Enter my actually rolled scores
                    </option>
                  </select>
                </label>
                <p className="fine">
                  Enter scores before species, feat and ability-score increases.{" "}
                  {choices.abilityMethod === "manual"
                    ? "Use your actual rolled results. The app does not invent or reroll them."
                    : choices.abilityMethod === "point-buy"
                      ? `Points used: ${pointBuyCost(choices.abilities)} / 27.`
                      : "Assign each value once."}
                </p>
                <div className="creator-ability-grid">
                  {abilityOrder.map((a) => (
                    <label key={a}>
                      {a.toUpperCase()}
                      {choices.abilityMethod === "standard-array" ? (
                        <select
                          aria-label={`${a.toUpperCase()} base score`}
                          value={choices.abilities[a]}
                          onChange={(e) =>
                            update({
                              abilities: {
                                ...choices.abilities,
                                [a]: Number(e.target.value),
                              },
                            })
                          }
                        >
                          {[15, 14, 13, 12, 10, 8].map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="number"
                          min={choices.abilityMethod === "point-buy" ? 8 : 3}
                          max={choices.abilityMethod === "point-buy" ? 15 : 18}
                          aria-label={`${a.toUpperCase()} base score`}
                          value={choices.abilities[a]}
                          onChange={(e) =>
                            update({
                              abilities: {
                                ...choices.abilities,
                                [a]: Number(e.target.value),
                              },
                            })
                          }
                        />
                      )}
                      <small>Final {current.abilities?.[a] ?? "—"}</small>
                    </label>
                  ))}
                </div>
                {groups.filter((g) => groupStep(g) === 4).map(groupUI)}
                <section className="creator-summary-card">
                  <h4>Hit points</h4>
                  <p className="fine">
                    Your first level uses the maximum Hit Die. Constitution and
                    other bonuses apply at each level.
                  </p>
                  <label>
                    Hit points after first level
                    <select
                      aria-label="Hit points after first level"
                      value={choices.hpMethod || "fixed"}
                      onChange={(e) =>
                        update({ hpMethod: e.target.value, hpRolls: [] })
                      }
                    >
                      <option value="fixed">
                        Use the fixed value for each class
                      </option>
                      <option value="manual">
                        Enter my actual Hit Die rolls
                      </option>
                    </select>
                  </label>
                  {choices.hpMethod === "manual" && (
                    <>
                      <p className="fine">
                        Enter each actual roll below. These are your reported
                        dice, not rolls made by the game.
                      </p>
                      <div className="creator-ability-grid">
                        {list(requirements.hitPoints?.rolls).map(
                          (roll, index) => (
                            <label key={roll.characterLevel}>
                              Level {roll.characterLevel} ·{" "}
                              {human(roll.classId)} d{roll.sides}
                              <input
                                aria-label={`Hit points roll at level ${roll.characterLevel}`}
                                type="number"
                                min={1}
                                max={roll.sides}
                                value={choices.hpRolls?.[index] ?? ""}
                                onChange={(e) =>
                                  update({
                                    hpRolls: list(
                                      requirements.hitPoints?.rolls,
                                    ).map((_, i) =>
                                      i === index
                                        ? Number(e.target.value)
                                        : (choices.hpRolls?.[i] ?? null),
                                    ),
                                  })
                                }
                              />
                            </label>
                          ),
                        )}
                      </div>
                    </>
                  )}
                  <p>
                    Total starting hit points:{" "}
                    <strong>{current.hp?.max ?? "—"}</strong>
                  </p>
                </section>
              </div>
            )}
            {step === 5 && (
              <div>
                {groups.filter((g) => groupStep(g) === 5).map(groupUI)}
                {!groups.some((g) => groupStep(g) === 5) && (
                  <p className="fine">
                    Choose your class, species and background first. Their
                    required skills, tools, languages, expertise and feature
                    choices appear here.
                  </p>
                )}
                <div className="creator-summary-card">
                  <h4>Current proficiencies</h4>
                  <p>
                    {list(current.skills)
                      .filter((s) => s.proficient || s.expertise)
                      .map(
                        (s) => `${s.name}${s.expertise ? " (expertise)" : ""}`,
                      )
                      .join(", ") || "No selections yet"}
                  </p>
                  <p>{names(current.languages).map(human).join(" · ")}</p>
                </div>
              </div>
            )}
            {step === 6 && (
              <div className="form creator-form">
                {list(requirements.asi).map((slot) => {
                  const chosen = list(choices.asi).find(
                    (a) => a.classId === slot.classId && a.level === slot.level,
                  ) || { kind: "ability", increases: {} };
                  return (
                    <section
                      className="creator-asi"
                      key={`${slot.classId}:${slot.level}`}
                    >
                      <h4>
                        {human(slot.classId)} level {slot.level}
                      </h4>
                      <label>
                        Improvement at {human(slot.classId)} {slot.level}
                        <select
                          aria-label={`Improvement at ${human(slot.classId)} ${slot.level}`}
                          value={chosen.kind}
                          onChange={(e) =>
                            updateASI(slot, {
                              kind: e.target.value,
                              increases: {},
                              featId: undefined,
                            })
                          }
                        >
                          <option value="ability">
                            Ability score increase
                          </option>
                          <option value="feat">Choose a feat</option>
                        </select>
                      </label>
                      {chosen.kind === "feat" ? (
                        <OptionSelect
                          label={`Feat at ${human(slot.classId)} ${slot.level}`}
                          options={feats}
                          value={chosen.featId || ""}
                          onChange={(featId) => updateASI(slot, { featId })}
                          catalog={catalog}
                        />
                      ) : (
                        <>
                          <p className="fine">
                            Allocate two points, respecting the normal ability
                            maximum.
                          </p>
                          <div className="creator-ability-grid">
                            {abilityOrder.map((a) => (
                              <label key={a}>
                                {a.toUpperCase()}
                                <select
                                  aria-label={`${a.toUpperCase()} increase at ${human(slot.classId)} ${slot.level}`}
                                  value={chosen.increases?.[a] || 0}
                                  onChange={(e) =>
                                    updateASI(slot, {
                                      increases: {
                                        ...chosen.increases,
                                        [a]: Number(e.target.value),
                                      },
                                    })
                                  }
                                >
                                  {[0, 1, 2].map((n) => (
                                    <option key={n} value={n}>
                                      +{n}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            ))}
                          </div>
                        </>
                      )}
                    </section>
                  );
                })}
                {groups.filter((g) => groupStep(g) === 6).map(groupUI)}
                {!list(requirements.asi).length &&
                  !groups.some((g) => groupStep(g) === 6) && (
                    <p className="fine">
                      No feat or ability-score improvement is granted by the
                      current choices at this level. Additional choices appear
                      here when eligible.
                    </p>
                  )}
                <p className="fine">
                  Prerequisites, repeatability and class-level timing are
                  checked before creation.
                </p>
              </div>
            )}
            {step === 7 && (
              <div>
                {list(requirements.classes)
                  .filter((c) => c.mode && c.mode !== "none")
                  .map((req) => {
                    const available = spells.filter((s) =>
                      names(req.spellOptions).length
                        ? names(req.spellOptions).includes(s.id)
                        : names(s.classes).includes(req.classId),
                    );
                    const choicesForClass = choices.spells?.[req.classId] || {};
                    return (
                      <section
                        className="creator-spell-class"
                        key={req.classId}
                      >
                        <h4>{req.className || human(req.classId)}</h4>
                        <p className="fine">
                          {human(req.castingAbility)} spellcasting · spell
                          levels up to {req.maxSpellLevel ?? "—"}. Choose spells
                          for each class separately.
                        </p>
                        {[
                          ["cantrips", "Cantrips", req.cantrips, true],
                          ["spellbook", "Spellbook", req.spellbook, true],
                          ["known", "Known spells", req.known, true],
                          ["prepared", "Prepared spells", req.prepared, false],
                        ]
                          .filter(([, , count]) => Number(count) > 0)
                          .map(([key, title, count, exact]) => {
                            const k = String(key);
                            const opts = available.filter((s) =>
                              k === "cantrips"
                                ? s.level === 0
                                : s.level > 0 &&
                                  s.level <= req.maxSpellLevel &&
                                  (k !== "prepared" ||
                                    req.mode !== "book" ||
                                    names(choicesForClass.spellbook).includes(
                                      s.id,
                                    )),
                            );
                            return (
                              <MultiChoice
                                key={k}
                                title={`${req.className || human(req.classId)} ${String(title).toLowerCase()}`}
                                options={opts}
                                selected={names(choicesForClass[k])}
                                onChange={(ids) =>
                                  selectSpell(req.classId, k, ids)
                                }
                                count={Number(count)}
                                exact={Boolean(exact)}
                                catalog={catalog}
                              />
                            );
                          })}
                      </section>
                    );
                  })}
                {groups.filter((g) => groupStep(g) === 7).map(groupUI)}
                {!list(requirements.classes).some(
                  (c) => c.mode && c.mode !== "none",
                ) && (
                  <p className="fine">
                    This character has no class spell selections at the selected
                    level. Species or feat spell choices appear when granted.
                  </p>
                )}
                <p className="fine">
                  Spell availability follows the selected class and 2014 source.
                  A spell’s inclusion is not a promise that its effect is
                  automated in play.
                </p>
              </div>
            )}
            {step === 8 && (
              <div className="form creator-form">
                <label>
                  Starting equipment method
                  <select
                    value={choices.equipmentMethod}
                    onChange={(e) =>
                      update({
                        equipmentMethod: e.target.value,
                        equipment: [],
                        choices: Object.fromEntries(
                          Object.entries(choices.choices).filter(
                            ([key]) => !key.startsWith("equipment."),
                          ),
                        ),
                      })
                    }
                  >
                    <option value="package">Class starting equipment</option>
                    <option value="wealth">
                      Roll starting wealth and choose purchases
                    </option>
                  </select>
                </label>
                {choices.equipmentMethod === "package" ? (
                  <>
                    {groups.filter((g) => groupStep(g) === 8).map(groupUI)}
                    <p className="fine">
                      Your class and background provide this starting equipment.
                      Choose the items you want to have equipped.
                    </p>
                    <div className="creator-check-grid">
                      {list(current.inventory)
                        .filter(
                          (item) =>
                            item.kind === "weapon" || item.kind === "armor",
                        )
                        .map((item) => (
                          <label className="creator-check" key={item.id}>
                            <input
                              type="checkbox"
                              checked={
                                !!list(choices.equipment).find(
                                  (selection) => selection.itemId === item.id,
                                )?.equipped
                              }
                              onChange={(e) =>
                                updateEquipment(item.id, {
                                  quantity: item.quantity,
                                  equipped: e.target.checked,
                                })
                              }
                            />
                            <span>Equip {item.name}</span>
                          </label>
                        ))}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="creator-wealth">
                      <h4>Actual starting wealth roll</h4>
                      <p className="fine">
                        Roll {requirements.startingWealth?.dice ?? "—"}d
                        {requirements.startingWealth?.sides ?? 4}
                        {requirements.startingWealth?.multiplierGp
                          ? ` × ${requirements.startingWealth.multiplierGp} gp`
                          : ""}
                        . Enter the actual die faces. No roll is generated
                        automatically.
                      </p>
                      <label>
                        Starting gold die faces
                        <input
                          value={goldFacesText}
                          onChange={(e) => {
                            setGoldFacesText(e.target.value);
                            update({
                              startingGoldRolls: e.target.value
                                .split(/[ ,]+/)
                                .filter(Boolean)
                                .map(Number),
                            });
                          }}
                          placeholder="For example: 2, 3, 1, 4"
                          inputMode="numeric"
                        />
                      </label>
                      <p>
                        Budget including background coin:{" "}
                        <strong>
                          {Number.isFinite(requirements.equipmentBudgetCP)
                            ? money(requirements.equipmentBudgetCP)
                            : "Enter your actual roll"}
                        </strong>
                      </p>
                    </div>
                    <div className="creator-search-row">
                      <label>
                        Search equipment
                        <input
                          type="search"
                          value={equipmentQuery}
                          onChange={(e) => setEquipmentQuery(e.target.value)}
                          placeholder="Weapon, armor or adventuring gear"
                        />
                      </label>
                      <label>
                        Equipment category
                        <select
                          value={equipmentCategory}
                          onChange={(e) => setEquipmentCategory(e.target.value)}
                        >
                          <option value="">All equipment</option>
                          {[...new Set(equipment.map((i) => i.category))]
                            .filter(Boolean)
                            .sort()
                            .map((c) => (
                              <option key={c} value={c}>
                                {human(c)}
                              </option>
                            ))}
                        </select>
                      </label>
                    </div>
                    <div className="creator-equipment-list">
                      {filterOptions(equipment, equipmentQuery, "")
                        .filter(
                          (i) =>
                            !equipmentCategory ||
                            i.category === equipmentCategory,
                        )
                        .map((item) => (
                          <div
                            className="creator-equipment-option"
                            key={item.id}
                          >
                            <span>
                              <strong>{item.name}</strong>
                              <small>
                                {money(item.costCp || 0)} · {item.weight || 0}{" "}
                                lb
                                {item.damageDice
                                  ? ` · ${item.damageDice} ${item.damageType}`
                                  : ""}
                              </small>
                            </span>
                            <button
                              type="button"
                              className="text-button"
                              onClick={() =>
                                updateEquipment(item.id, {
                                  quantity:
                                    (list(choices.equipment).find(
                                      (i) => i.itemId === item.id,
                                    )?.quantity || 0) + 1,
                                })
                              }
                            >
                              Add {item.name}
                            </button>
                          </div>
                        ))}
                    </div>
                    <div className="creator-selected-equipment">
                      {list(choices.equipment).map((selection) => {
                        const item = equipment.find(
                          (i) => i.id === selection.itemId,
                        );
                        return (
                          <div
                            key={selection.itemId}
                            className="creator-equipment-selection"
                          >
                            <strong>{item?.name || selection.itemId}</strong>
                            <label>
                              Quantity of {item?.name || "item"}
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={selection.quantity}
                                onChange={(e) =>
                                  updateEquipment(selection.itemId, {
                                    quantity: Number(e.target.value),
                                  })
                                }
                              />
                            </label>
                            <label className="checkbox-label">
                              <input
                                type="checkbox"
                                checked={!!selection.equipped}
                                onChange={(e) =>
                                  updateEquipment(selection.itemId, {
                                    equipped: e.target.checked,
                                  })
                                }
                              />
                              Equip
                            </label>
                            <button
                              type="button"
                              className="text-button"
                              onClick={() =>
                                update({
                                  equipment: list(choices.equipment).filter(
                                    (i) => i.itemId !== selection.itemId,
                                  ),
                                })
                              }
                            >
                              Remove {item?.name || "item"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
                <div className="creator-summary-card">
                  <h4>Your equipment</h4>
                  <p>
                    {list(current.inventory)
                      .map(
                        (i) =>
                          `${i.quantity} × ${i.name}${i.equipped ? " (equipped)" : ""}`,
                      )
                      .join(", ") ||
                      "Complete equipment choices to see your inventory."}
                  </p>
                  <p>
                    Armor class: <strong>{current.ac ?? "—"}</strong> ·
                    Remaining coin:{" "}
                    {current.currency
                      ? Object.entries(current.currency)
                          .filter(([, v]) => Number(v))
                          .map(([k, v]) => `${v} ${k}`)
                          .join(", ") || "0"
                      : "—"}
                  </p>
                </div>
              </div>
            )}
            {step === 9 && (
              <div className="creator-review">
                <p className="fine">
                  Review your character, then begin your story.
                </p>
                <div className="creator-review-identity">
                  <h4>{characterName || "Your adventurer"}</h4>
                  <p>
                    {current.ancestry ||
                      species.find((s) => s.id === choices.speciesId)?.name ||
                      "Choose species"}{" "}
                    ·{" "}
                    {list(choices.classes)
                      .map((c) => `${human(c.classId || "class")} ${c.level}`)
                      .join(" / ")}{" "}
                    · {current.background || "Choose background"}
                  </p>
                </div>
                <div className="creator-review-stats">
                  {[
                    ["Hit points", current.hp?.max],
                    ["Armor class", current.ac],
                    [
                      "Proficiency",
                      current.proficiencyBonus != null
                        ? signed(current.proficiencyBonus)
                        : "—",
                    ],
                    [
                      "Speed",
                      current.speed != null ? `${current.speed} ft` : "—",
                    ],
                  ].map(([title, value]) => (
                    <div key={String(title)}>
                      <span>{title}</span>
                      <strong>{value ?? "—"}</strong>
                    </div>
                  ))}
                </div>
                <div className="creator-ability-grid">
                  {abilityOrder.map((a) => (
                    <div key={a}>
                      <span>{a.toUpperCase()}</span>
                      <strong>{current.abilities?.[a] ?? "—"}</strong>
                      <small>
                        {current.abilities?.[a] != null
                          ? signed(Math.floor((current.abilities[a] - 10) / 2))
                          : "—"}
                      </small>
                    </div>
                  ))}
                </div>
                <dl className="creator-facts">
                  <div>
                    <dt>Skills</dt>
                    <dd>
                      {list(current.skills)
                        .filter((s) => s.proficient || s.expertise)
                        .map(
                          (s) =>
                            `${s.name} ${signed(s.modifier)}${s.expertise ? " (expertise)" : ""}`,
                        )
                        .join(", ") || "None selected"}
                    </dd>
                  </div>
                  <div>
                    <dt>Saving throws</dt>
                    <dd>
                      {list(current.saves)
                        .filter((s) => s.proficient)
                        .map((s) => `${s.name} ${signed(s.modifier)}`)
                        .join(", ") || "Choose a class"}
                    </dd>
                  </div>
                  <div>
                    <dt>Languages</dt>
                    <dd>
                      {names(current.languages).map(human).join(", ") ||
                        "None recorded"}
                    </dd>
                  </div>
                  <div>
                    <dt>Equipment</dt>
                    <dd>
                      {list(current.inventory)
                        .map((i) => `${i.quantity} × ${i.name}`)
                        .join(", ") || "None selected"}
                    </dd>
                  </div>
                  <div>
                    <dt>Spells</dt>
                    <dd>
                      {list(current.spells)
                        .map(
                          (s) =>
                            `${s.name}${s.prepared === false ? " (not prepared)" : ""}`,
                        )
                        .join(", ") || "No spells selected"}
                    </dd>
                  </div>
                </dl>
                <details className="creator-feature-review">
                  <summary>
                    Features & resources ({list(current.features).length})
                  </summary>
                  {list(current.features).map((f) => (
                    <article key={f.id}>
                      <strong>{f.name}</strong>
                      <small>
                        {f.source}
                        {f.automation === "reference" || f.supported === false
                          ? " · Reference only"
                          : ""}
                      </small>
                      {f.description && <p>{f.description}</p>}
                    </article>
                  ))}
                  <p>
                    {list(current.resources)
                      .map((r) => `${r.name}: ${r.current}/${r.max}`)
                      .join(" · ")}
                  </p>
                </details>
              </div>
            )}
            {previewError && (
              <p className="inline-error" role="alert">
                {previewError}
              </p>
            )}
            {error && (
              <p className="inline-error" role="alert">
                {error}
              </p>
            )}
            {step === 9 && issues.length > 0 && (
              <div className="creator-issues" role="status">
                <h4>
                  {issues.length}{" "}
                  {issues.length === 1 ? "choice needs" : "choices need"}{" "}
                  attention
                </h4>
                <ul>
                  {issues.map((issue, i) => (
                    <li key={`${issue.path}:${i}`}>
                      <button
                        type="button"
                        onClick={() => go(stepForIssue(issue.path))}
                      >
                        {issue.message}
                      </button>
                    </li>
                  ))}
                </ul>
                {issues.some(
                  (issue) => issue.code === "UNKNOWN_CHOICE_GROUP",
                ) && (
                  <button
                    type="button"
                    className="secondary compact"
                    onClick={clearObsoleteChoices}
                  >
                    Clear choices no longer available
                  </button>
                )}
              </div>
            )}
            {step === 9 && warnings.length > 0 && (
              <details className="creator-warnings" open>
                <summary>
                  Review {warnings.length}{" "}
                  {warnings.length === 1 ? "limitation" : "limitations"} before
                  beginning
                </summary>
                <ul>
                  {warnings.map((w, i) => (
                    <li key={i}>
                      {w.code === "REFERENCE_MECHANICS"
                        ? "Some selected features and spells need DM adjudication. Their source references are recorded, but the game cannot yet resolve those effects automatically."
                        : w.message || String(w)}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
          <div className="creator-bottom">
            <span role="status">
              {previewing
                ? "Checking choices…"
                : previewError
                  ? "Review unavailable"
                  : issues.length
                    ? `${issues.length} choices to complete`
                    : preview
                      ? "Ready to begin"
                      : "Choose your character"}
            </span>
            <div className="button-row">
              <button
                type="button"
                className="secondary"
                disabled={creating}
                onClick={step === 0 ? onCancel : () => go(step - 1)}
              >
                {step === 0 ? "Cancel" : "Back"}
              </button>
              {step < steps.length - 1 ? (
                <button
                  type="button"
                  className="primary"
                  onClick={() => go(step + 1)}
                >
                  Continue
                </button>
              ) : (
                <button
                  type="button"
                  className="primary"
                  disabled={!canCreate}
                  onClick={async () => {
                    setCreating(true);
                    setError("");
                    try {
                      await onCreate({
                        name: campaignName.trim(),
                        characterName: characterName.trim(),
                        characterChoices: completeChoices,
                        delegateDice,
                      });
                    } catch (e: any) {
                      setError(
                        e.message || "The campaign could not be created.",
                      );
                    } finally {
                      setCreating(false);
                    }
                  }}
                >
                  {creating ? "Creating…" : "Create campaign"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
