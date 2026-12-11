// Test-only provider. Never included in the packaged application.
export function installHomebrewUIFixture(Provider) {
  const message = (text) => ({ id: "homebrew-fixture-response", text, toolCalls: [], output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text }] }] });
  Provider.prototype.respond = async function ({ instructions, input }) {
    if (instructions.includes("You are the narrator")) return message("TEST FIXTURE: The declared Martial Points and actual die face were recorded. What do you do next?");
    if (input.some((row) => row.type === "function_call_output")) return message("TEST FIXTURE: The explicit action was adjudicated.");
    const packet = JSON.parse(instructions.split("Verified local packet follows as JSON data:\n")[1]);
    const command = packet.authorizedCommand;
    if (command.actionId !== "martial-exploit") throw new Error("The homebrew UI fixture supports only the explicit Martial Points scenario.");
    const calls = [
      { id: "martial-use", namespace: "game", name: "perform_action", arguments: { operationId: "martial-use", actionId: command.actionId, skillId: command.skillId, dc: 15, basis: "Isolated synthetic UI fixture: a fixed DC15 nonproficient skill task." } },
      { id: "finish", namespace: "game", name: "finish_turn", arguments: { pendingDecision: "What do you do next?", changed: true } },
    ];
    return { id: "homebrew-fixture-tools", text: "", toolCalls: calls, output: calls.map((call) => ({ type: "function_call", call_id: call.id, namespace: call.namespace, name: call.name, arguments: JSON.stringify(call.arguments) })) };
  };
}
