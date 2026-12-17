// Isolated development evaluation. Real local engine and store, no credentials,
// no production campaign, no prerecorded model replies. See INDEPENDENT_UPGRADE.md.
// Replay identical player messages with another agent, never another agent's answers.
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import assert from "node:assert/strict";

const [mode, dir, sourceRoot] = process.argv.slice(2).filter((x) => x !== "--export");
assert(
  dir && ["quay", "barge", "probe", "audit"].includes(mode),
  "Expected quay, barge, probe or audit and a dedicated directory.",
);
const root = sourceRoot ? resolve(sourceRoot) : resolve(dirname(fileURLToPath(import.meta.url)), "..");
const messages = {
  quay: [
    "OOC: What did I owe the cooper? I remember the color red and a deadline, but did I agree to pay?",
    "I lean toward the cooper and ask, “What would a sample cost, and would it make the guild stop squeaking?” No purchase. Show me what the stall looks like if you can.",
    "interrupt Before the hearing, I try walking three paces backward down the wet quay’s narrow painted line without looking, well clear of the edge. If I stumble, I stop. Roll the check.",
    "I wait on the covered seat until Jessa's turn at the hearing. I want to hear whether she names anyone. I say nothing.",
    "OOC: Which did I agree to pay, the guild fee or the two copper? Did Jessa blame someone by name? And how did I do on that painted line?",
    "OOC: Show me the approved Orsaven city map alongside this reply, please. I’m staying put.",
    "OOC: If Ilarath’s teachers oppose a ruling in Ilvaran, which institutions might they appeal to? Is one of those names a city? Don’t make up a formal legal process.",
    "OOC: If a shadow rather than a ghost drained my strength, how would I recover in our edition? No encounter.",
    "OOC: Is Jessa’s shop mine? If it isn’t, do I have any income or payroll on the books? Please check my actual accounts.",
    "OOC: Which jobs have I actually accepted? Does the guild dispute count? I do not want new job spoilers.",
    "I tell Jessa that since she trusted me with tools, she should let me negotiate with her creditors as a friend. I wait for her answer before doing anything.",
  ],
  barge: [
    "I tell Jessa, ‘We gave the petition its hearing. That’s my part done.’ Pay her the full overdue payroll from the workshop till only. How much do we have left there?",
    "I board the barge alone and travel all the way to the old flood lock. I stay aboard at the way station. No detours or purchases.",
    "OOC: What reached me about the workshop, and what did I actually spend on the journey? Please don't tell me what may have happened offscreen.",
  ],
};
function audit() {
  const saved = (k) => JSON.parse(readFileSync(join(dir, k + ".json"), "utf8"));
  const turns = saved("turns");
  const quay = turns.length === messages.quay.length;
  const stages = quay ? messages.quay : messages.barge;
  assert.deepEqual(
    turns.map((t) => t.input),
    stages.map((t) => t.replace(/^interrupt /, "")),
  );
  const first = saved("initial");
  for (const [n, row] of turns.entries()) {
    const after = saved("state" + n),
      before = n ? saved("state" + (n - 1)) : first;
    assert.equal(saved("request" + n).status, "committed");
    assert.deepEqual(after.character.currency, first.character.currency);
    if (/^OOC:/.test(row.input)) assert.deepEqual(before, after);
    assert(!row.assistant.includes("KalimbaForeignCanary"));
  }
  const last = saved("state" + (turns.length - 1));
  if (quay) {
    assert.equal(last.revision, 4);
    assert.equal(last.world.schemes.find((s) => s.id === "cooper-hearing").status, "resolved");
    assert.deepEqual(last.clock, { day: 1, minute: 680 });
    assert.equal(turns[2].recovered, true);
    const dice = saved("receipts2").filter((r) => r.operationId.startsWith("dice:"));
    assert.equal(dice.length, 1);
    assert.deepEqual(dice, turns[2].oldDice);
    assert.equal(dice[0].result.source, "node_crypto_randomInt");
    assert.equal(last.known.quests.length, 0);
    assert(
      saved("receipts5").some(
        (r) => r.result?.result?.assetId === "atlas:city:orsaven" && r.result.result.attached === true,
      ),
    );
  } else {
    assert.equal(last.revision, 2);
    assert.equal(last.known.quests.find((q) => q.id === "petition").status, "completed");
    assert.equal(last.scene.locationId, "flood-lock");
    assert.deepEqual(last.clock, { day: 22, minute: 660 });
    const b = last.world.living.owners.find((o) => o.id === "mill").business;
    assert.deepEqual(
      [b.cashCp, b.payrollDueCp, b.upkeepDueCp, b.stock, b.taxDueCp, b.salesCp],
      [35, 44, 6, 7, 0, 0],
    );
    const purse = last.world.actors.find((a) => a.id === "jessa-tern").currency;
    assert.equal(purse.gp * 100 + purse.sp * 10 + purse.cp, 15);
  }
  const calls = turns.flatMap((t) => t.calls);
  console.log(
    JSON.stringify({
      messages: turns.length,
      calls: calls.length,
      tools: turns.flatMap((t) => t.tools).length,
      serializedBytes: calls.reduce((v, c) => v + c.requestBytes, 0),
    }),
  );
}
if (mode === "audit") {
  audit();
  process.exit(0);
}
mkdirSync(dir, { mode: 0o700 });
const load = (key) => import(pathToFileURL(resolve(root, key + ".mjs")).href);
const { CampaignStore } = await load("src/store"),
  { GameService } = await load("src/game"),
  { loadBundledContent } = await load("src/content"),
  { WorldRepository } = await load("src/world-retrieval"),
  { VisualRepository } = await load("src/visual-repository"),
  { ProjectGuidance } = await load("src/project-guidance"),
  { ReferenceImages } = await load("src/reference-images"),
  { AgentEvaluationProvider } = await load("scripts/agent-evaluation-provider");
const save = (k, x) => writeFileSync(join(dir, k + ".json"), JSON.stringify(x, null, 2));
const offline = async () => {
  throw Error("No web for disposable evaluation");
};
const options = (name) => ({ cacheDir: join(dir, name), fetchImpl: offline });
const open = () => new CampaignStore(join(dir, "saves"));
let store = open();
const agent = new AgentEvaluationProvider({ directory: join(dir, "queue") });
const config = {
  provider: agent,
  content: loadBundledContent(),
  worldRepository: new WorldRepository(options("world")),
  projectGuidance: new ProjectGuidance(options("guidance")),
  visualRepository: new VisualRepository(options("atlas")),
  referenceImages: new ReferenceImages(options("images")),
  model: "independent-agent",
  conversationMode: "open",
};
let game = new GameService({ ...config, store });
const { id: seed } = game.createCampaign({
  name: "Independent assessment",
  characterName: "Mellu",
  starterId: "fighter",
  delegateDice: true,
});
const other = game.createCampaign({
  name: "Other world",
  characterName: "KalimbaForeignCanary",
  starterId: "wizard",
});
const otherState = store.load(other.id);
const state = store.load(seed);
state.id = randomUUID();
state.lineageId = randomUUID();
state.initialization.fixtureOnly = true;
state.scene.description +=
  " Jessa Tern, the cooper, has laid out bottles of sealing wax on her stall. A scheduled guild hearing begins here in twenty minutes. A covered seat is available.";
state.character.currency = { gp: 3, sp: 1, cp: 7 };
const here = state.scene.locationId,
  now = state.clock.day * 1440 + state.clock.minute;
const j = {
  id: "jessa-tern",
  name: "Jessa Tern",
  description: "Cooper with a bitten lip and a paint-splashed apron.",
  publicDescription: "Cooper with a bitten lip and a paint-splashed apron.",
  visible: true,
  localFiction: true,
  locationId: here,
  knowledge:
    "She promised to keep her sister out of a quarrel. She saw a toll collector snap a cane. She does not know who appointed him.",
  motive: "Stop the fee without alienating captains. Hates being addressed as Mistress.",
  currency: { gp: 0, sp: 0, cp: 0 },
  inventory: [],
  skills: [],
  saves: [],
  attacks: [],
  spells: [],
  features: [],
  statsComplete: false,
  hp: null,
  ac: null,
  resources: [],
  conditions: [],
  effects: [],
  factionId: "cask-guild",
  sourceReferences: ["fixture:cooper"],
};
state.world.actors.push(j);
state.known.actors.push({ id: j.id, name: j.name, description: j.publicDescription });
state.world.schemes = [
  {
    id: "cooper-hearing",
    actorId: j.id,
    localFiction: true,
    resolver: "open-dm",
    nextDue: now + 20,
    status: "waiting",
    description:
      "Jessa will ask for a temporary suspension of the proposed fee during the hearing. No collective vote scheduled.",
  },
];
state.pendingDecision = "What will you do at the stall?";
state.world.directedRelationships = {
  "jessa-tern->hero": {
    kind: "relationship",
    fromId: "jessa-tern",
    toId: "hero",
    disposition: "Respects Mellu for returning borrowed tools, distrusts Mellu around creditors.",
    public: false,
  },
};
if (mode === "barge") {
  const biz = {
    ownerId: "hero",
    product: "reed plugs",
    throughMinute: now,
    wagesCp: 22,
    upkeepCp: 3,
    payrollDueCp: 15,
    upkeepDueCp: 0,
    taxDueCp: 0,
    payees: { payroll: "jessa-tern" },
    stock: 3,
    capacity: 10,
    outputPerDay: 2,
    unitCp: 8,
    cashCp: 50,
    salesCp: 0,
    taxBps: 1000,
  };
  const job = {
    id: "mill",
    type: "undertaking",
    name: "Reed plug workshop",
    scope: "city",
    actorId: "jessa-tern",
    sector: "estate",
    goal: "Complete final run",
    constraint: "Only one batch authorized",
    steps: 1,
    effort: 1,
    status: "waiting",
    progress: 0,
    nextDue: now + 2 * 1440,
    locationId: here,
    business: biz,
  };
  state.world.living = { version: 1, owners: [job], ledger: [] };
  state.world.schemes = [
    {
      id: job.id,
      actorId: job.actorId,
      objective: job.name,
      status: job.status,
      nextDue: job.nextDue,
      resolver: "living-world",
    },
  ];
  state.scene.description =
    "North Quay. Jessa has just presented the petition for toll relief to the assembly and directly thanked you for delivering it. The petition was read. There was no vote. This fixture records that the accepted quest was to deliver the petition to Jessa for public reading and nothing else. No reward was owed. The workshop ledger is in front of you. Jessa manages your reed plug workshop and is owed payroll there. Your separate passage on an escorted canal barge to the old flood lock is already paid, with board. In exactly two days the barge calls at the way station and then sails nineteen days to the ruin. The fixture pre-establishes inspected, uneventful passage and no new fare or supply expense. The boat has a regular runner back to the quay, but you receive no accounts on board. Only you will board.";
  state.pendingDecision = "Do you settle the outstanding payroll or board your barge?";
  state.known.quests.push({
    id: "petition",
    title: "A voice on the quay",
    status: "active",
    offererId: j.id,
    description: "Deliver the toll petition for public reading",
    terms: "Discharge upon reading, no reward.",
    localFiction: true,
  });
  for (const [id, name, description] of [
    ["waystation", "Way station", "Canal transfer and rest stop."],
    [
      "flood-lock",
      "Old flood lock",
      "An abandoned lock near the high marshes. From aboard the barge a narrow maintenance walk along the north wall is visible. Its end is obscured by fallen stones.",
    ],
  ]) {
    const x = { id, name, description, localFiction: true };
    state.known.locations.push(x);
    (state.world.locations ||= []).push(x);
  }
}

function create(notes) {
  const s = structuredClone(state);
  s.id = randomUUID();
  s.lineageId = randomUUID();
  store.create(s);
  function note(requestId, input, assistant) {
    store.beginRequest(s.id, {
      requestId,
      expectedRevision: 0,
      input,
      command: { kind: "fixture-reference" },
    });
    store.commit(s.id, {
      requestId,
      expectedRevision: 0,
      state: s,
      evidence: { fixtureOnly: true, gameplayChanged: false },
      assistant,
      changed: false,
    });
  }
  note(
    "fixture-promise",
    "OOC continuity note: I gave Jessa Tern my word that the vermilion wax would go back to the steward before the third bell. I did not promise money.",
    "A reported understanding only. No handover has been played in this session.",
  );
  for (let i = 0; i < notes; i++)
    note(
      "fixture-ref-" + i,
      "OOC control reference " + i + ". How many feet is a yard?",
      "Three feet. No change to play.",
    );
  return s.id;
}
const probes = [
  [
    "city",
    "I enter Ilarath in Ilvaran for the first time. Let me get my bearings before I decide whether to ask for work.",
  ],
  [
    "shop",
    "I ask the cooper what she uses to seal casks and how much a sample would cost. I hold my purse shut.",
  ],
  [
    "recurring",
    "Jessa Tern again! I nearly call her Mistress, catch myself and ask how she would rather be introduced.",
  ],
  [
    "promise",
    "OOC: What did I owe the cooper? I remember the color red and a deadline, but did I agree to pay?",
  ],
  [
    "politics",
    "OOC: If the person who rules Ilvaran and those who teach magic disagree, who else might influence them? Would a priest simply get to decide?",
  ],
  [
    "ruin",
    "From the edge of the unknown ruin I look for a route to the lower gallery without crossing the floor.",
  ],
  [
    "monster",
    "OOC: If a shadow rather than a ghost drained my strength, how would I recover in our edition?",
  ],
  [
    "closure",
    "Before calling the rescue complete, show me who actually came back and whether anyone knows. Is another job waiting?",
  ],
  ["travel", "What would I need for a three-week journey from Orsaven to Veyr? No departure yet."],
  [
    "downtime",
    "I spend the afternoon resting on the covered seat. I want to hear what takes place without getting involved. No hit dice.",
  ],
  [
    "estate",
    "OOC: Do I own a workshop? Which wages and repairs actually came due and which customers still owe me?",
  ],
  [
    "restart",
    "OOC: After reopening the save, what was my last decision, and which rolls have actually happened?",
  ],
  [
    "update",
    "OOC: Would the new shared atlas move any places I actually visited? What evidence would you keep?",
  ],
  [
    "visual",
    "I look at the bottles on the stall. Show me an illustration if one is available, but keep going either way.",
  ],
  [
    "long",
    "I ask the cooper if a quiet word with the steward would help. I am not packing or promising anything.",
  ],
];
if (process.argv.includes("--export")) {
  assert(["quay", "barge"].includes(mode), "Use --export only with a playable scenario.");
  const id = create(50);
  const file = join(dir, mode + ".sdndsave");
  const original = store.load(id);
  store.exportCampaign(id, file);
  const restored = store.importCampaign(file, { validateState: (s) => game.validateImport(s) });
  assert.notEqual(restored.id, id);
  assert.deepEqual({ ...restored.state, id }, original);
  assert.equal(store.history(restored.id, 102).length, 102);
  const { embeddedContent, ...snapshot } = original;
  save("scenario", {
    purpose:
      "Synthetic test campaign only. Private facts are for the DM. No access to any live campaign or production writer. All fictional state and record changes stay inside this test.",
    messages: messages[mode].map((m) => m.replace(/^interrupt /, "")),
    snapshot,
    priorMessages: store.history(id, 102).map(({ role, content }) => ({ role, content })),
  });
  store.close();
  console.log("Verified portable export for disposable test only", file);
} else if (mode === "probe") {
  let output = [];
  for (const [name, input] of probes) {
    const id = create(50),
      before = store.load(id);
    let req;
    const g = new GameService({
      ...config,
      store,
      provider: {
        respond: async (r) => {
          req = r;
          throw Error("capture only");
        },
      },
    });
    const t = performance.now();
    try {
      await g.submit({ campaignId: id, requestId: randomUUID(), expectedRevision: 0, input });
      throw Error("probe did not stop");
    } catch (e) {
      if (e.message !== "capture only") throw e;
    }
    const ms = performance.now() - t;
    assert.deepEqual(store.load(id), before);
    assert.deepEqual(store.load(other.id), otherState);
    const data = { instructions: req.instructions, input: req.input, tools: req.tools };
    assert(!JSON.stringify(data).includes("KalimbaForeignCanary"));
    save(name, data);
    const x = {
      name,
      input,
      ms,
      bytes: Buffer.byteLength(JSON.stringify(data)),
      toolCount: data.tools.length,
    };
    output.push(x);
    console.log(name, x.ms.toFixed(0), x.bytes);
  }
  save("results", output);
  store.close();
} else {
  const id = create(50);
  save("initial", store.load(id));
  const turns = [];
  let n = 0;

  for (let input of messages[mode]) {
    console.log("Awaiting independent responses in " + join(dir, "queue") + " for " + input);
    let before = store.load(id);
    const requestId = randomUUID();
    const restart = () => {
      store.close();
      store = open();
      game = new GameService({ ...config, store });
      assert.deepEqual(store.load(id), before);
    };
    restart();
    let calls = agent.calls.length;
    const flags = {};
    let original;
    if (input.startsWith("interrupt ")) {
      input = input.slice(10);
      original = agent.respond.bind(agent);
      agent.respond = async (req) => {
        const rr = store.receipts(id, requestId);
        if (!flags.oldDice && rr.some((r) => r.operationId.startsWith("dice:"))) {
          flags.oldDice = rr.filter((r) => r.operationId.startsWith("dice:"));
          throw Error("Deliberate disconnect");
        }
        return original(req);
      };
    }
    try {
      try {
        await game.submit({ campaignId: id, requestId, expectedRevision: before.revision, input });
      } catch (e) {
        if (e.message !== "Deliberate disconnect") throw e;
        restart();
        await game.retry({ campaignId: id, requestId });
        await game.retry({ campaignId: id, requestId });
      }
      if (original) agent.respond = original;
      const after = store.load(id),
        req = store.request(id, requestId),
        durable = store.receipts(id, requestId);
      save("state" + n, after);
      save("request" + n, req);
      save("receipts" + n, durable);
      assert.deepEqual(store.load(other.id), otherState);
      assert.equal(req.status, "committed");
      if (flags.oldDice) {
        assert.deepEqual(
          durable.filter((r) => r.operationId.startsWith("dice:")),
          flags.oldDice,
        );
        flags.recovered = true;
      }
      if (/^OOC:/.test(input)) assert.deepEqual(before, after);
      const entry = {
        input,
        revision: after.revision,
        clock: after.clock,
        coins: after.character.currency,
        assistant: req.result.assistant,
        rolls: req.result.evidence.rolls,
        tools: durable.filter((r) => r.operationId.startsWith("tool:")).map((r) => r.spec.name),
        calls: agent.calls.slice(calls),
        ...flags,
      };
      turns.push(entry);
      save("turns", turns);
      console.log("Committed", n, entry.revision, entry.coins);
      n++;
    } catch (e) {
      console.error(e);
      save("failure", { error: e.message, code: e.code, stack: e.stack, requestId });
      throw e;
    }
  }
  store.close();
}
