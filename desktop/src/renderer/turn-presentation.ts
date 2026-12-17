/** Presentation only: an unresolved exchange does not replace accepted play. */
type Row = Record<string, any>;
const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
export function turnPresentation(view: Row | null | undefined) {
  const status = view?.turnStatus;
  const kind =
    text(status?.kind) ||
    (Array.isArray(view?.proposals) && view.proposals.length
      ? "awaiting-choice"
      : "unchanged");
  const waiting = kind === "unresolved" || kind === "awaiting-choice";
  const decision = status?.conversationVersion === 1 && Object.hasOwn(status, "decision")
    ? text(status.decision)
    : waiting
    ? text(status?.decision) || "What would you like to do next?"
    : text(status?.decision) || text(view?.pendingDecision);
  return {
    kind,
    decision,
    label:
      kind === "unresolved"
        ? "Continue your turn"
        : kind === "awaiting-choice"
          ? "Your choice"
          : "Your next decision",
    status:
      kind === "unresolved"
        ? status?.changed
          ? "Part of your request remains unresolved."
          : "The requested action has not happened."
        : kind === "awaiting-choice"
          ? "A choice is needed before the proposed action can happen."
          : null,
  };
}
export function messageStatusLabel(message: Row, current: Row | undefined) {
  if (message.kind === "ooc") return "Out of character";
  if (
    message.role !== "assistant" ||
    !current?.requestId ||
    message.requestId !== current.requestId
  )
    return null;
  if (current.kind === "reference") return "Out of character";
  if (current.kind === "unresolved") return "Action unresolved";
  if (current.kind === "awaiting-choice") return "Awaiting your choice";
  return null;
}
export function proposalPresentation(proposal: Row): Row {
  const unknownCost =
    !text(proposal.cost) || proposal.cost === "No automatic resource spend";
  const cost = unknownCost
    ? proposal.command?.actionId === "travel"
      ? "Travel time and requirements checked when you act"
      : "Costs and requirements checked when you act"
    : proposal.cost;
  const description =
    typeof proposal.description === "string"
      ? proposal.description.replaceAll("No automatic resource spend", cost)
      : proposal.description;
  return {
    ...proposal,
    cost,
    description,
    ...(proposal.review
      ? {
          review: {
            ...proposal.review,
            fields: Array.isArray(proposal.review.fields)
              ? proposal.review.fields.map((field: Row) =>
                  field.label === "Cost" &&
                  field.value === "No automatic resource spend"
                    ? { ...field, value: cost }
                    : field,
                )
              : proposal.review.fields,
          },
        }
      : {}),
  };
}

export function pendingRollText(request: Row): string {
  const roll = request.requiredRoll || {};
  const count = Number.isInteger(roll.count) && roll.count > 0 ? roll.count : 1;
  const sides =
    Number.isInteger(roll.sides) && roll.sides > 0 ? roll.sides : "?";
  // Older pending requests carry the display label and mode only in the
  // original prompt. Keep the stored operation identity intact on replay.
  const legacy = text(request.error?.message);
  const prompt = legacy?.match(/^Player roll required: (.+), \d+d\d+[+-]\d+(?:, DC \d+)?(?: with (advantage|disadvantage))?\./i);
  const identity = text(roll.purpose);
  const raw = text(roll.originalPurpose) || prompt?.[1] || identity;
  const purpose = !raw || /^(?:purpose|roll)-[\da-f]{32}$/i.test(raw)
    ? "This action" : raw.replace(/[-_]/g, " ");
  const method = roll.mode ?? prompt?.[2]?.toLowerCase();
  const modifier = Number.isFinite(roll.modifier)
    ? ` Modifier: ${roll.modifier >= 0 ? "+" : ""}${roll.modifier}.`
    : "";
  const dc = Number.isFinite(roll.dc) ? ` DC ${roll.dc}.` : "";
  const mode =
    method === "disadvantage"
      ? " With disadvantage; use the lower d20."
      : method === "advantage"
        ? " With advantage; use the higher d20."
        : "";
  return `${purpose}: roll ${count}d${sides}.${modifier}${dc}${mode} Tell me the actual ${count === 1 ? "die face" : "die faces"} in your next message, before modifiers${count > 1 ? ", separated by commas" : ""}.`;
}
