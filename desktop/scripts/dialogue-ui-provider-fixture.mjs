// Synthetic provider used only by the isolated Electron UI harness. It calls
// ordinary production game tools; it never injects or edits campaign state.
import assert from "node:assert/strict";
export const DIALOGUE_FIXTURE = {
  firstInput: "I try to find something to do",
  secondInput: "Approach the woman and ask if there is anything to do",
  firstDecision:
    "Approach the woman at the glazier frontage and ask about work?",
  nextDecision:
    "Nessa has offered a search for Iven. What do you ask or choose?",
  firstNarration:
    "TEST FIXTURE: At the glazier frontage, a woman pins a charcoal likeness beside new panes and asks a boatman whether he has seen the young man. You can approach her or keep looking.",
  secondNarration:
    "TEST FIXTURE: You walk to the glazier frontage in five minutes and ask about work. Nessa tells you her apprentice Iven is missing and offers ten gold to find him, with another fifteen for his safe return. You have not accepted. What do you ask or choose?",
  actorId: "nessa-reed",
  locationId: "atlas.north-quay-glazier.a8e604f7",
  questId: "find-iven",
};
const message = (text) => ({
  id: "dialogue-fixture-message",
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
const tool = (name, args, id) => ({
  id,
  name,
  namespace: "game",
  arguments: args,
});
const response = (calls) => ({
  id: "dialogue-fixture-tools",
  text: "",
  toolCalls: calls,
  output: calls.map((call) => ({
    type: "function_call",
    namespace: call.namespace,
    name: call.name,
    call_id: call.id,
    arguments: JSON.stringify(call.arguments),
  })),
});
export function installDialogueUIFixture(Provider) {
  const emitted = new Set();
  Provider.prototype.respond = async function ({ instructions, input }) {
    const playerInputs = input
      .filter((row) => row.role === "user")
      .map((row) => row.content);
    const second = playerInputs.includes(DIALOGUE_FIXTURE.secondInput);
    const first = playerInputs.includes(DIALOGUE_FIXTURE.firstInput);
    assert.ok(
      first || second,
      "Dialogue fixture only handles the literal UI reproduction inputs.",
    );
    if (instructions.includes("You are the narrator")) {
      const packet = JSON.parse(
        instructions.split("Verified player-visible packet (JSON data):\n")[1],
      );
      assert.equal(
        packet.turnStatus.kind,
        "resolved",
        "Successful dialogue must not be narrated as unresolved.",
      );
      assert.deepEqual(
        packet.errors,
        [],
        "No obsolete tool error may contradict the accepted result.",
      );
      if (second) {
        assert.equal(packet.turnStatus.decision, DIALOGUE_FIXTURE.nextDecision);
        assert.ok(
          packet.outcomes.some(
            (row) => row.action === "approach-talk" && row.minutes === 5,
          ),
        );
        assert.ok(
          packet.outcomes.some((row) => row.speakerName === "Nessa Reed"),
        );
        assert.equal(
          packet.known.quests.find((row) => row.id === DIALOGUE_FIXTURE.questId)
            ?.status,
          "offered",
        );
      }
      return message(
        second
          ? DIALOGUE_FIXTURE.secondNarration
          : DIALOGUE_FIXTURE.firstNarration,
      );
    }
    const stage = second ? "approach" : "look";
    if (emitted.has(stage))
      return message("TEST FIXTURE: Adjudication completed.");
    emitted.add(stage);
    // A bounded synthetic delay makes the working state observable in UI tests.
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (!second)
      return response([
        tool(
          "reveal",
          {
            operationId: "observe-woman",
            kind: "actor",
            id: DIALOGUE_FIXTURE.actorId,
            publicReference: "woman pinning a charcoal likeness",
            basis:
              "At the glazier frontage in the prepared North Quay opening, the woman is visibly posting the likeness.",
          },
          "observe-woman",
        ),
        tool(
          "finish_turn",
          { pendingDecision: DIALOGUE_FIXTURE.firstDecision, changed: true },
          "finish-observation",
        ),
      ]);
    return response([
      tool(
        "perform_action",
        {
          operationId: "approach-and-ask",
          actionId: "approach-talk",
          targetId: DIALOGUE_FIXTURE.actorId,
          itemId: null,
          spellId: null,
          attackId: null,
          locationId: null,
          skillId: null,
          dc: null,
          basis:
            "The player explicitly approaches the observed woman and asks if there is anything to do.",
        },
        "approach-and-ask",
      ),
      tool(
        "testimony",
        {
          operationId: "nessa-offers-search",
          speakerId: DIALOGUE_FIXTURE.actorId,
          statement:
            "I am Nessa. My apprentice Iven went to the abandoned kiln yard and has not returned. I can offer ten gold to find him and another fifteen if you bring him back safely. Will you hear me out?",
          basis:
            "The player has reached Nessa at her glazier frontage and asked about work. She shares her own prepared knowledge and funded offer.",
        },
        "nessa-offers-search",
      ),
      tool(
        "reveal",
        {
          operationId: "offer-find-iven",
          kind: "quest",
          id: DIALOGUE_FIXTURE.questId,
          publicReference: null,
          basis:
            "The present Nessa has actually stated her missing-apprentice request and terms. This is an offer only.",
        },
        "offer-find-iven",
      ),
      tool(
        "finish_turn",
        { pendingDecision: DIALOGUE_FIXTURE.nextDecision, changed: true },
        "finish-conversation",
      ),
    ]);
  };
}
