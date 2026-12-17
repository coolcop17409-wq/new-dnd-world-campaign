import test from "node:test";
import assert from "node:assert/strict";
import {
  turnPresentation,
  messageStatusLabel,
  proposalPresentation,
  pendingRollText,
} from "../src/renderer/turn-presentation.ts";

test("blocked approach shows current clarification rather than repeating the previous playable pause", () => {
  const view = {
    pendingDecision: "Approach the woman at the stairs?",
    turnStatus: {
      kind: "unresolved",
      decision: "Which person do you mean?",
      changed: false,
    },
  };
  const before = structuredClone(view),
    result = turnPresentation(view);
  assert.equal(result.decision, "Which person do you mean?");
  assert.equal(result.label, "Continue your turn");
  assert.equal(result.status, "The requested action has not happened.");
  assert.deepEqual(view, before);
});
test("partial resolution does not claim the entire turn failed or that nothing happened", () => {
  const result = turnPresentation({
    pendingDecision: "Old pause",
    turnStatus: {
      kind: "unresolved",
      changed: true,
      decision: "Which item will you use?",
    },
  });
  assert.equal(result.status, "Part of your request remains unresolved.");
  assert.equal(result.decision, "Which item will you use?");
});
test("open conversation null decision does not resurrect a stale scene question", () => {
  for (const kind of ["unchanged", "reference", "unresolved"]) {
    const result=turnPresentation({pendingDecision:"Approach the woman?",turnStatus:{conversationVersion:1,kind,decision:null,changed:false}});
    assert.equal(result.decision,null);
  }
  assert.equal(turnPresentation({pendingDecision:"Old question",turnStatus:{conversationVersion:1,kind:"resolved",decision:"What do you offer?"}}).decision,"What do you offer?");
});
test("legacy proposal readback does not resurrect stale decision and never implies free travel", () => {
  const proposal = {
    title: "Travel",
    cost: "No automatic resource spend",
    description: "Destination: Market; Cost: No automatic resource spend",
    command: { kind: "action", actionId: "travel", locationId: "market" },
    review: {
      fields: [{ label: "Cost", value: "No automatic resource spend" }],
    },
  };
  const before = structuredClone(proposal),
    result = proposalPresentation(proposal);
  assert.match(result.cost, /Travel time/);
  assert.ok(!JSON.stringify(result).includes("No automatic resource spend"));
  assert.deepEqual(result.command, proposal.command);
  assert.deepEqual(proposal, before);
  const prompt = turnPresentation({
    pendingDecision: "Approach the woman?",
    proposals: [proposal],
  });
  assert.notEqual(prompt.decision, "Approach the woman?");
  assert.equal(prompt.kind, "awaiting-choice");
});
test("known action costs remain exact and resolved turns retain the actual next decision", () => {
  const proposal = {
    cost: "One level 2 spell slot",
    command: { actionId: "cast" },
  };
  assert.equal(proposalPresentation(proposal).cost, proposal.cost);
  assert.deepEqual(
    turnPresentation({
      pendingDecision: "Old pause",
      turnStatus: {
        kind: "resolved",
        changed: true,
        decision: "What do you ask her?",
      },
    }),
    {
      kind: "resolved",
      decision: "What do you ask her?",
      label: "Your next decision",
      status: null,
    },
  );
});
test("ordinary unchanged attempts are not mislabeled out of character and latest status cannot bleed into other messages", () => {
  const status = { requestId: "current", kind: "unresolved" };
  assert.equal(
    messageStatusLabel(
      { role: "assistant", requestId: "current", changed: false },
      status,
    ),
    "Action unresolved",
  );
  assert.equal(
    messageStatusLabel(
      { role: "assistant", requestId: "older", changed: false },
      status,
    ),
    null,
  );
  assert.equal(
    messageStatusLabel({ role: "user", requestId: "current" }, status),
    null,
  );
  assert.equal(
    messageStatusLabel(
      { role: "assistant", requestId: "current" },
      { ...status, kind: "reference" },
    ),
    "Out of character",
  );
  assert.equal(
    messageStatusLabel({ role: "assistant", kind: "ooc" }, undefined),
    "Out of character",
  );
});

test("manual dice guidance uses the exact request and asks for raw faces in conversation", () => {
  const request = {
    requiredRoll: {
      purpose: "Wisdom-saving_throw",
      count: 2,
      sides: 20,
      modifier: -1,
      dc: 15,
    },
  };
  const before = structuredClone(request);
  assert.equal(
    pendingRollText(request),
    "Wisdom saving throw: roll 2d20. Modifier: -1. DC 15. Tell me the actual die faces in your next message, before modifiers, separated by commas.",
  );
  assert.deepEqual(request, before);
  assert.equal(
    pendingRollText({
      requiredRoll: {
        purpose: "Second Wind",
        count: 1,
        sides: 10,
        modifier: 3,
      },
    }),
    "Second Wind: roll 1d10. Modifier: +3. Tell me the actual die face in your next message, before modifiers.",
  );
});

test("manual dice request preserves advantage and disadvantage instructions", () => {
  assert.match(
    pendingRollText({
      requiredRoll: {
        purpose: "check",
        count: 2,
        sides: 20,
        mode: "disadvantage",
      },
    }),
    /With disadvantage; use the lower d20/,
  );
  assert.match(
    pendingRollText({
      requiredRoll: {
        purpose: "check",
        count: 2,
        sides: 20,
        mode: "advantage",
      },
    }),
    /With advantage; use the higher d20/,
  );
});
