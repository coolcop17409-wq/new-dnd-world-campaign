/** Build spending/commitment confirmations solely from the current player view.
 * Model-written titles and descriptions are not authority for hidden command options.
 */
type Row = Record<string, any>;
export type IntentReview = {
  required: boolean;
  valid: boolean;
  title: string;
  fields: Record<string, string>;
  terms?: string;
  summary?: string;
  error?: string;
};
const list = (value: unknown): Row[] => (Array.isArray(value) ? value : []);
const positive = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) > 0;
const text = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const amount = (cp: number) => {
  const units = [
    [Math.floor(cp / 100), "gp"],
    [Math.floor((cp % 100) / 10), "sp"],
    [cp % 10, "cp"],
  ]
    .filter(([n]) => Number(n) > 0)
    .map(([n, unit]) => `${n} ${unit}`)
    .join(", ");
  return `${units} (${cp} copper pieces in total)`;
};
export function reviewIntent(command: Row, view: Row): IntentReview {
  const kind = command.actionId;
  const required = ["transfer", "quest-choice", "claim-reward"].includes(kind);
  const empty: IntentReview = {
    required,
    valid: true,
    title: "Review your exact choice",
    fields: {},
  };
  if (!required) return empty;
  const invalid = (error: string): IntentReview => ({
    ...empty,
    valid: false,
    error,
  });
  if (
    !command.options ||
    typeof command.options !== "object" ||
    Array.isArray(command.options)
  )
    return invalid(
      "The proposal is incomplete. Ask the DM to clarify the exact choice.",
    );
  const options = command.options;
  const allowed: Record<string, string[]> = {
    transfer: ["fromId", "toId", "itemId", "quantity"],
    "quest-choice": ["questId", "status", "termsId"],
    "claim-reward": ["questId", "rewardId"],
  };
  if (Object.keys(options).some((key) => !allowed[kind].includes(key)))
    return invalid(
      "This proposal contains an unsupported option. Ask for a complete supported action.",
    );
  if (kind === "transfer") {
    const actors = [
      view.character,
      ...list(view.party),
      ...list(view.known?.actors),
    ].filter(Boolean);
    const from = actors.find((actor) => actor.id === options.fromId);
    const to = actors.find((actor) => actor.id === options.toId);
    if (!text(from?.name) || !text(to?.name) || from.id === to.id)
      return invalid(
        "A known sender and recipient must be identified before this transfer can be authorized.",
      );
    if (from.id !== view.character?.id && to.id !== view.character?.id)
      return invalid(
        "This transfer does not identify your character as sender or recipient.",
      );
    if (!positive(options.quantity))
      return invalid("An exact positive quantity is required.");
    const offer = list(view.known?.offers).find(
      (row) =>
        row.status === "offered" &&
        row.fromId === options.fromId &&
        row.toId === options.toId &&
        row.itemId === options.itemId &&
        row.quantity === options.quantity,
    );
    if (from.id !== view.character.id && !offer)
      return invalid(
        "The exact item or payment has not been offered to your character.",
      );
    let itemName: string;
    let quantity: string;
    if (options.itemId === "currency:cp") {
      if (from.id === view.character.id) {
        const purse = view.character.currency;
        if (
          !purse ||
          !["gp", "sp", "cp"].every(
            (k) => Number.isSafeInteger(purse[k]) && purse[k] >= 0,
          )
        )
          return invalid(
            "Your actual purse must be initialized before authorizing coin.",
          );
        if (purse.gp * 100 + purse.sp * 10 + purse.cp < options.quantity)
          return invalid(
            "Your saved purse does not contain the proposed amount.",
          );
      }
      itemName = "Coin";
      quantity = amount(options.quantity);
    } else {
      const item =
        from.id === view.character.id
          ? list(view.character.inventory).find(
              (row) => row.id === options.itemId,
            )
          : offer;
      if (!text(item?.name))
        return invalid(
          "The item must be identified from your belongings or an actual disclosed offer.",
        );
      if (
        from.id === view.character.id &&
        (!Number.isSafeInteger(item?.quantity) ||
          item.quantity < options.quantity)
      )
        return invalid(
          "Your saved inventory does not contain the proposed quantity.",
        );
      if (
        from.id === view.character.id &&
        (item.equipped || item.attunement || item.attuned)
      )
        return invalid(
          "An equipped or attuned item cannot be transferred through this action.",
        );
      if (from.id === view.character.id && (item.transferable === false || item.custodyUncertain === true))
        return invalid("This source record does not establish current transferable custody. Resolve its owning record before authorizing a transfer.");
      itemName = item.name;
      quantity = String(options.quantity);
    }
    return {
      ...empty,
      title: "Exact transfer",
      fields: {
        From: from.name,
        To: to.name,
        Item: itemName,
        Quantity: quantity,
      },
      summary: `I authorize transferring ${options.itemId === "currency:cp" ? quantity : `${quantity} × ${itemName}`} from ${from.name} to ${to.name}.`,
    };
  }
  const quest = list(view.known?.quests).find((q) => q.id === options.questId);
  if (!quest || !text(quest.title || quest.name))
    return invalid(
      "This quest has not been identified in your known campaign record.",
    );
  const questName = quest.title || quest.name;
  if (kind === "quest-choice") {
    const choices: Record<string, string> = {
      accepted: "Accept",
      declined: "Decline",
      deferred: "Defer",
    };
    if (!Object.hasOwn(choices, options.status))
      return invalid("Choose whether to accept, decline, or defer this offer.");
    const terms = quest.offeredTerms || quest.terms;
    if (options.status === "accepted" && !text(terms))
      return invalid(
        "The actual offered terms must be disclosed before you accept.",
      );
    if (
      options.termsId !== undefined &&
      options.termsId !== (quest.offeredTermsId || quest.termsId)
    )
      return invalid(
        "The proposed agreement differs from the disclosed terms.",
      );
    return {
      ...empty,
      title: "Quest decision",
      fields: { Quest: questName, Decision: choices[options.status] },
      ...(text(terms) ? { terms } : {}),
      summary: `I ${choices[options.status].toLowerCase()} the offered quest “${questName}”.${options.status === "accepted" ? ` I accept these exact terms: ${terms}` : ""}`,
    };
  }
  const reward = list(quest.rewards).find((r) => r.id === options.rewardId);
  if (!reward || !text(reward.name))
    return invalid("The proposed reward has not been disclosed by name.");
  if (
    quest.status !== "accepted" ||
    reward.available !== true ||
    reward.status === "paid"
  )
    return invalid(
      "This reward is not recorded as earned and available to claim.",
    );
  if (!positive(reward.amountCp))
    return invalid(
      "The actual reward amount must be disclosed before claiming it.",
    );
  return {
    ...empty,
    title: "Exact reward claim",
    fields: {
      Quest: questName,
      Reward: reward.name,
      Payment: amount(reward.amountCp),
      ...(text(reward.payerName) ? { Payer: reward.payerName } : {}),
    },
    ...(text(quest.terms) ? { terms: quest.terms } : {}),
    summary: `I claim the earned reward “${reward.name}” for “${questName}”: ${amount(reward.amountCp)} under the recorded agreement.`,
  };
}
