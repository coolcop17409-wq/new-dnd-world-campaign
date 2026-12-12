import test from "node:test";
import assert from "node:assert/strict";
import { narrateTurn, makeTurnStatus } from "../src/narration.mjs";
const completed = (text) => ({
  id: "fixture-narration",
  text,
  toolCalls: [],
  output: [
    {
      type: "message",
      role: "assistant",
      content: [{ type: "output_text", text }],
    },
  ],
});
const packet = {
  name: "Fixture",
  revision: 1,
  clock: { day: 1, minute: 480 },
  pendingDecision: "What do you do?",
  character: { name: "Hero", hp: { current: 12, max: 12 } },
  known: { actors: [], locations: [], facts: [], quests: [] },
  scene: {
    name: "River landing",
    description: "Lanterns hang above the water.",
  },
  outcomes: [],
};

test("narrator gets only public projection and transcript, no tools, and buffers stream", async () => {
  let request;
  const shown = [];
  const provider = {
    async respond(value) {
      request = value;
      value.onDelta("This incomplete fragment must stay hidden");
      assert.deepEqual(shown, []);
      return completed("Lanterns tremble in the river breeze. What do you do?");
    },
  };
  const result = await narrateTurn({
    provider,
    model: "fixture",
    publicPacket: packet,
    input: "I look around.",
    history: [{ role: "user", content: "Hello", ignored: "never forward" }],
    onDelta: (text) => shown.push(text),
  });
  assert.equal(result.id, "fixture-narration");
  assert.deepEqual(request.tools, []);
  assert.equal(request.input[0].ignored, undefined);
  assert.deepEqual(shown, [result.text]);
  assert.equal(request.instructions.includes("Lanterns hang above"), true);
});

test("private preparation, credentials and hidden records are rejected before inference", async () => {
  let called = false;
  const provider = {
    respond() {
      called = true;
      return completed("No");
    },
  };
  for (const privatePacket of [
    { ...packet, world: { actors: [] } },
    { ...packet, outcomes: [{ privateToDM: true, text: "secret" }] },
    { ...packet, known: { actors: [{ id: "hidden", visible: false }] } },
    { ...packet, character: { credentials: { accessToken: "fixture" } } },
    { ...packet, scene: { private: true, description: "hidden" } },
  ])
    await assert.rejects(
      narrateTurn({
        provider,
        model: "fixture",
        publicPacket: privatePacket,
        input: "look",
      }),
      { code: "NARRATION_BOUNDARY" },
    );
  assert.equal(called, false);
});

test("tool/developer messages cannot smuggle private history into narrator", async () => {
  for (const role of ["system", "developer", "tool"])
    await assert.rejects(
      narrateTurn({
        provider: { respond() {} },
        model: "fixture",
        publicPacket: packet,
        input: "look",
        history: [{ role, content: "private" }],
      }),
      { code: "NARRATION_BOUNDARY" },
    );
});

test("failed or incomplete narrator exposes no draft and returns no success", async () => {
  const shown = [];
  const provider = {
    async respond({ onDelta }) {
      onDelta("Provisional words");
      throw Object.assign(new Error("Interrupted fixture"), {
        code: "response_incomplete",
      });
    },
  };
  await assert.rejects(
    narrateTurn({
      provider,
      model: "fixture",
      publicPacket: packet,
      input: "look",
      onDelta: (text) => shown.push(text),
    }),
    { code: "response_incomplete" },
  );
  assert.deepEqual(shown, []);
});

test("unrequested tool operations from narrator are rejected without execution or display", async () => {
  const shown = [];
  const call = {
    id: "call_fixture",
    name: "reveal",
    namespace: "game",
    arguments: {},
  };
  const provider = {
    async respond() {
      return {
        ...completed("A secret"),
        toolCalls: [call],
        output: [{ type: "function_call" }],
      };
    },
  };
  await assert.rejects(
    narrateTurn({
      provider,
      model: "fixture",
      publicPacket: packet,
      input: "look",
      onDelta: (text) => shown.push(text),
    }),
    { code: "NARRATION_BOUNDARY" },
  );
  assert.deepEqual(shown, []);
});

test("long transcript is bounded while preserving current authoritative projection", async () => {
  let request;
  const provider = {
    async respond(value) {
      request = value;
      return completed("What do you do?");
    },
  };
  await narrateTurn({
    provider,
    model: "fixture",
    publicPacket: packet,
    input: "Continue",
    history: Array.from({ length: 300 }, (_, i) => ({
      role: i % 2 ? "assistant" : "user",
      content: "x".repeat(20000),
    })),
  });
  assert.equal(request.input.length, 25);
  assert.equal(request.input[0].content.length, 12000);
  assert.equal(request.instructions.includes('"current":12'), true);
});

test("failed action gets a fresh conversation decision without changing the accepted gameplay pause", () => {
  const input = {
    changed: false,
    performed: false,
    pendingDecision: "Approach the woman beside the stair?",
    replyDecision: "Which person do you mean?",
    actionErrors: [
      { code: "INVALID_ACTION", message: "The target is ambiguous." },
    ],
    proposals: [],
  };
  const before = structuredClone(input),
    status = makeTurnStatus(input);
  assert.deepEqual(status, {
    kind: "unresolved",
    decision: "Which person do you mean?",
    changed: false,
  });
  assert.deepEqual(input, before);
  const withoutClarification = makeTurnStatus({
    ...input,
    replyDecision: input.pendingDecision,
  });
  assert.equal(withoutClarification.kind, "unresolved");
  assert.notEqual(withoutClarification.decision, input.pendingDecision);
});

test("conversation status distinguishes proposed choice, successful action, partial resolution and reference", () => {
  assert.equal(
    makeTurnStatus({
      proposals: [{ title: "Travel" }],
      pendingDecision: "Old approach",
    }).kind,
    "awaiting-choice",
  );
  assert.deepEqual(
    makeTurnStatus({
      changed: true,
      performed: true,
      actionErrors: [],
      pendingDecision: "What do you ask her?",
    }),
    { kind: "resolved", decision: "What do you ask her?", changed: true },
  );
  assert.deepEqual(
    makeTurnStatus({
      changed: true,
      performed: true,
      actionErrors: [{ code: "INVALID_ACTION" }],
      pendingDecision: "Old approach",
    }),
    {
      kind: "unresolved",
      decision: "What would you like to do next?",
      changed: true,
    },
  );
  assert.deepEqual(
    makeTurnStatus({
      ooc: true,
      pendingDecision: "Your original pause",
      replyDecision: "A rules-only answer",
    }),
    { kind: "reference", decision: "Your original pause", changed: false },
  );
});

test("unresolved narrator receives only current guidance and public errors, not obsolete pause or correlation identities", async () => {
  let request;
  const provider = {
    async respond(value) {
      request = value;
      return completed("Which person do you mean?");
    },
  };
  const publicPacket = {
    ...packet,
    pendingDecision: "OBSOLETE_APPROACH_PROMPT",
    turnStatus: {
      kind: "unresolved",
      decision: "Which person do you mean?",
      changed: false,
      requestId: "private-correlation-request",
    },
    errors: [
      {
        code: "INVALID_ACTION",
        message: "The target is ambiguous.",
        tool: "perform_action",
        operationKey: "private-correlation-key",
      },
    ],
  };
  const before = structuredClone(publicPacket);
  await narrateTurn({
    provider,
    model: "fixture",
    publicPacket,
    input: "I approach her.",
  });
  const data = JSON.parse(
    request.instructions.split(
      "Verified player-visible packet (JSON data):\n",
    )[1],
  );
  assert.deepEqual(data.errors, [
    { code: "INVALID_ACTION", message: "The target is ambiguous." },
  ]);
  assert.deepEqual(data.turnStatus, {
    kind: "unresolved",
    decision: "Which person do you mean?",
    changed: false,
  });
  assert.equal(data.pendingDecision, undefined);
  assert.ok(!request.instructions.includes("OBSOLETE_APPROACH_PROMPT"));
  assert.ok(!request.instructions.includes("private-correlation"));
  assert.match(
    request.instructions,
    /validation error does not prove a fictional obstacle/i,
  );
  assert.match(request.instructions, /ordinary chat; side panels are information only/);
  assert.deepEqual(publicPacket, before);
});

test("invalid conversation status is rejected before narrator inference", async () => {
  let called = false;
  const provider = {
    respond() {
      called = true;
      return completed("No");
    },
  };
  for (const turnStatus of [
    { kind: "anything", decision: "Go", changed: false },
    { kind: "unresolved", decision: { secret: "hidden" }, changed: false },
    { kind: "resolved", decision: "Go", changed: "yes" },
  ])
    await assert.rejects(
      narrateTurn({
        provider,
        model: "fixture",
        publicPacket: { ...packet, turnStatus },
        input: "I move.",
      }),
      { code: "NARRATION_BOUNDARY" },
    );
  assert.equal(called, false);
});
