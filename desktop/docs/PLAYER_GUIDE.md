# Playing Solo DnD World

This is a private alpha for new campaigns. It does not connect to, copy, or change Valenthia's existing game. Read the release status alongside your download: a package being built is different from it being signed or tested on your operating system.

## First launch

Install the package for your operating system, then open **Solo DnD World**. Windows uses a normal installer; Linux uses the Debian package or extracted application. Required application runtimes are included. Do not disable your operating system's security checks to launch an unsigned build; signing remains a release task.

Choose a campaign name, character name and one of the supported starter characters. The review shows that character's starting equipment, abilities and selected 2014 rules. Creating a campaign establishes a starting position, not a history of completed adventures. You may create separate campaigns with the same account.

Your saves live outside the application installation. **Open save folder** shows the folder. **Choose save folder** switches to a different local folder; it does not move or delete existing saves. Use export/import to copy a campaign deliberately.

## Connect your ChatGPT account

Choose **Continue with ChatGPT**. Your system browser opens OpenAI's official sign-in and permission flow. Authorize the application to use your eligible ChatGPT plan. Return to the app and choose a model from the account's available list. **Manage usage** opens the application's ChatGPT plan controls. This alpha has no API-key or alternative billing option.

The app does not receive your native ChatGPT conversations, memory, uploads or connectors. It stores its own conversation and campaign. Relevant game context is sent to OpenAI for a response; local saves do not make AI gameplay offline. Account and application eligibility or usage limits may prevent inference. The app requires protected OS credential storage. On Linux, a functioning system keyring is needed; credentials are never saved in plaintext as a fallback.

Disconnecting removes local credentials and attempts remote revocation. If remote revocation cannot be confirmed, the app says so. It does not delete your campaigns. Connecting another account keeps the selected campaign separate.

## During play

Keep the conversation open beside the companion panels. Type what your character attempts or says. You can also submit a clearly labeled action from a card. Reading a spell, item, location or skill does not use it. Action availability may depend on targets, distance, timing or information the DM still needs.

The app keeps the last accepted state visible while a response is pending. A streamed draft is not saved play. On successful completion and verified saving, all panels update to the same accepted revision. Errors preserve the pending request. Use **Retry** for that same request; already recorded dice and accepted effects are reused, never rerolled or charged again.

Unless you delegate character dice, the app must ask for your actual rolls when needed. Delegating dice does not let the DM choose your speech, spending or actions. Unsupported mechanics are disclosed and held rather than guessed.

The atlas contains the geography packaged with this version. Some original atlas artwork is not included; exact schematic maps are identified as diagrams. The battle map is a display: pan, zoom, grid and annotations do not move your character or make attacks. Undisclosed NPCs and private plans do not appear in ordinary panels.

Notes are your own writing. A suspicion saved in a note does not become a world fact. The journal records accepted events. The full conversation remains on your computer, so a new session recovers the saved state rather than requiring a pasted recap. Closing the app never advances fictional time.

## Backups and recovery

Choose **Export campaign** to create a complete portable `.sdndsave` backup. Exports include conversation, accepted evidence, pending work, notes, view preferences and pinned campaign content. They exclude ChatGPT credentials. Keep a separate copy on a drive you control.

Choose **Import / restore** to open a backup as a separate campaign. Existing saves and original evidence are preserved. If a backup fails integrity checks, it is rejected without changing your campaigns. Unknown future schemas are also rejected rather than guessed. Future migrations must create a verified backup first.

If storage is full, read-only or damaged, the app must not report Saved. Keep the original save folder and recover from a verified export. An uncertain post-commit response should be retried with the existing request identity; do not create a replacement action to force a new result.

Application upgrades do not change a campaign's content/rules version. Shared updates are checked and cached separately; adopting a different version is an explicit choice and never rewrites old accepted history.
