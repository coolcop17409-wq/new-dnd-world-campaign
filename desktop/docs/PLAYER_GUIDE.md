# Playing Solo DnD World

## 0.6 development build

Close the app, extract the Windows ZIP and run the installer over the existing installation. The portable folder must be extracted in full. Use only one copy at a time. Keep the same save folder. When resuming an interrupted response choose **Retry response** once without sending the action again. Existing requests retain their original tools and model. New behavior starts with the next request. Back up privately with **Settings and backups → Export campaign** before changing versions. Opening a save does not create a turn.

Speak naturally in chat. Use “OOC” at the start for explicit reference questions. Ask about an old promise using a name or a description. Distinguish a rumor from a witnessed fact. Ask the DM to check the original exchange if needed. All other gameplay panels are informational. The DM can use exact SRD 5.1 references after local rules. The source credit is in **2014-CREDITS.md**.

Under **Settings and backups**, choose an introduced person and **Add portrait** to select an existing approved local PNG or JPEG up to 12 MB. Ask in chat to show that character by name. Portrait bytes stay in the save and its exports. No image is generated. **Export DM diagnostics** saves a local JSON report for the most recent twelve chat requests including interrupted replies. Inspect it before sharing. Save backups contain private campaign information and must never be sent as diagnostic reports.

This is a private alpha for separate local campaigns. You can create a new character or import a verified source campaign as an independent local copy. Importing never changes Valenthia’s GitHub game or its writer. Read the release status alongside your download: a package being built is different from it being signed or tested on your operating system.

## First launch

Install the package for your operating system, then open **Solo DnD World**. Windows uses a normal installer; Linux uses the Debian package or extracted application. Required application runtimes are included. Do not disable your operating system's security checks to launch an unsigned build; signing remains a release task.

Choose **Begin campaign** to build your own character. The creator covers identity, species, background, class and subclass, ability scores, skills and class choices, feats, equipment, spells and final review. Search or filter choices by source. The two original starter characters remain available through **Use a preset**.

The catalogue uses 2014-era rules and source-specific versions. Species options that grant a flying speed, including flight gained at a later level, and changelings are excluded. A nonflying variant remains available when it has its own supported definition. A class feature or spell granting flight does not ban the class or spell. The species rule applies to newly created characters; it does not rewrite an existing character or Valenthia's campaign.

Choose standard array, 27-point buy, or your own reported ability scores. For hit points, use fixed gains or enter your actual Hit Die rolls after first level. The app does not pretend to roll dice you enter yourself. Select class levels and any multiclass order explicitly; required subclass, proficiency, feat and spell decisions appear as you build. Optional origin customization is an explicit choice. The review calculates the sheet and lists missing or ineligible choices. Character creation remains separate from accepted play: it does not spend a campaign's resources or manufacture past adventures.

Source references and selected options are saved with your character. The DM can read rules and resolve actions through general local adjudication, including spells and creative approaches outside the older calculators. Selecting a reference does not manufacture an effect: actual eligibility, costs, targets, dice and results must be established. Missing rule evidence or a genuinely unspecified consequential choice is explained in chat. The prepared starter was built around level three; choosing another level does not silently rewrite or rebalance its encounters. Ongoing level-up is separate from initial character creation.

You may create separate campaigns with the same account. Existing saves retain their original selected definitions and accepted state when the application or catalogue changes.

Your saves live outside the application installation. **Open save folder** shows the folder. **Choose save folder** switches to a different local folder; it does not move or delete existing saves. Use export/import to copy a campaign deliberately.

## Homebrew choices

Campaign creation and Settings offer three switches: **Martial Points**, **Homebrew rest & recovery**, and **Revival**. The full homebrew preset selects all three. Martial enrollment is explicit; the creator asks whether to enroll your eligible character.

**Homebrew rest & recovery** links all of these rules as one choice:

- Short Rest: eight hours in the wilderness or four hours at an actually secure location. The source-backed Reborn exception halves these times while motionless.
- Long Rest: six qualifying overnight units. A wilderness night earns one; a secure night earns two. Mixed nights count toward six. Wilderness damage or significant adventuring resource use can interrupt progress.
- Dawn-recharging items instead recharge on a completed qualifying Long Rest, preserving their actual recharge dice, limits and custody/attunement requirements.
- Species features that normally recover on a Long Rest recover on a completed Short Rest. Class features keep their own rules.

Changing these rules requires a review and creates a local backup and administrative receipt. It does not refill existing pools, finish a rest, erase revival history or advance time. The three rest/recharge effects cannot be selected separately. Standard recovery applies when that group is off; unimplemented calendar recharge is disclosed rather than simulated from your computer’s clock.

Martial Points recover after qualifying rests and use the enrolled character’s eligible class levels. Exploits list their supported scope; unfinished or unsupported effects cannot spend points. Revival needs a genuinely eligible method and established timing, cost and returned-HP rules before an actual personal d20 against DC 10 (or that recipient’s current DC). Ties succeed, a success raises the future DC by two, and failure requires Wish. Selecting the toggle does not revive anyone.

## Import an existing source campaign

Choose **Import source campaign**, select a verified `.sdndsource` file and review its checkpoint, party, coverage and limitations. Confirmation creates an independent local campaign with a new identity. The source file includes exact owner bytes, accepted originals and provenance; private preparation is available to adjudication but excluded from ordinary player panels. Unknown sheet values remain unknown unless another exact owning source supplies them.

The original raw pause remains preserved. The player-facing scene uses a separately reviewed projection so private instructions and distant plans do not leak. External asset references remain references unless approved image bytes were included. Importing the supplied Valenthia archive includes the attached official world map; it does not acquire new artwork or change the live campaign.

A source import retains exact original records and makes them available through private campaign retrieval. The DM uses these records with the general adjudication tools; missing values stay unknown. The release status distinguishes tested behavior from remaining implementation limits. Use ordinary **Export campaign** after import to create a `.sdndsave` backup containing the immutable source archive once and all local history.

## Connect your ChatGPT account

Choose **Continue with ChatGPT**. Your system browser opens OpenAI's official sign-in and permission flow. Authorize the application to use your eligible ChatGPT plan. Return to the app and choose a model from the account's available list. Choose a supported reasoning effort in Settings; the app does not silently substitute another model. **Manage usage** opens the application's ChatGPT plan controls. This alpha has no API-key or alternative billing option.

The app does not receive your native ChatGPT conversations, memory, uploads or connectors. It stores its own conversation and campaign. Relevant game context is sent to OpenAI for a response; local saves do not make AI gameplay offline. Account and application eligibility or usage limits may prevent inference. The app requires protected OS credential storage. On Linux, a functioning system keyring is needed; credentials are never saved in plaintext as a fallback.

Disconnecting removes local credentials and attempts remote revocation. If remote revocation cannot be confirmed, the app says so. It does not delete your campaigns. Connecting another account keeps the selected campaign separate.

## During play

Play through ordinary chat. Describe what your character attempts or says: approaching someone, asking about work, moving, attacking, casting, changing equipment or resting. The side panels are read-only references for your sheet, inventory, abilities, available actions, atlas and journal. They cannot cast a spell, spend a resource or perform an action. App setup, account, campaign backups and settings remain separate controls.

Your original message goes directly to the DM. Play does not have to match a programmed command or prepared route. The same DM can retrieve shared world sources and local history, establish ordinary local people or places, resolve your approach, record its consequences and write the reply. When a target, resource choice or other necessary detail is genuinely ambiguous, the DM asks in chat. Actual locations and travel time remain consistent; an offer does not become acceptance without your choice. Dice and resource changes use checked local tools.

The app keeps the last accepted state visible while a response is pending. A streamed draft is not saved play. On successful completion and verified saving, all panels update to the same accepted revision. Errors preserve the pending request. Use **Retry** for that same request; already recorded dice and accepted effects are reused, never rerolled or charged again.

Unless you delegate character dice, the app asks for your actual rolls in chat. Reply with the requested faces, for example “I rolled 14.” For several dice, give each face rather than only the total. That reply continues the same pending action; retrying cannot spend or roll twice. Delegating dice does not let the DM choose your speech, spending or actions.

The atlas loads approved world and city map images from a verified GitHub revision. The world and Orsaven images are included for immediate offline use; other known city maps download when selected and remain cached. Choose a map in the Atlas panel and click an image to enlarge it. Map browsing does not travel, reveal hidden locations or add discoveries. Older tactical diagrams remain separate because their coordinates are not the artwork’s coordinates. The battle map is a display: pan, zoom, grid and annotations do not move your character or make attacks.

The DM can attach existing images directly beside its chat replies. Approved maps come from GitHub; suitable public scene and object references can come from Wikimedia Commons with visible source, artist and license information. The app stores verified image bytes locally, so saved chat images survive restart and campaign export/import. An illustration is a reference, not evidence that equipment, events or secrets exist. A missing approved portrait produces an explicit notice rather than a replacement face. Companion galleries that remain in Drive are not automatically accessible through ChatGPT sign-in. The app does not generate images.

Project instructions apply to your current character. They preserve player control, genuine dice, selected 2014 rules, knowledge boundaries and independent NPC behavior. V’s history, relationships, exceptions and remote writer are never defaults for another character. The local save remains the sole owner of your campaign. Settings can refresh approved images and project guidance without changing accepted play; an interrupted request retains the versions it originally used.

The Notes & journal panel displays private notes and accepted events. Manage your own private notes in Settings; a suspicion saved there does not become a world fact. The full conversation remains on your computer. The DM receives the current state and relevant recent history, with search and exact reads across older messages and imported originals. A new session recovers the saved state rather than requiring a pasted recap. Closing the app never advances fictional time.

## Backups and recovery

If an older version stopped a reply with `listener.knowledge.push is not a function` or `actor.knowledge.push is not a function`, install 0.5.1 or later, reopen that same campaign and select **Retry response** on the interrupted message. The app uses the pending request and its saved dice. Keep the original message in place.

Choose **Export campaign** to create a complete portable `.sdndsave` backup. Exports include conversation, accepted evidence, pending work, notes, view preferences, pinned campaign content and saved image bytes. They exclude ChatGPT credentials. Keep a separate copy on a drive you control.

Choose **Import / restore** to open a backup as a separate campaign. Existing saves and original evidence are preserved. If a backup fails integrity checks, it is rejected without changing your campaigns. Unknown future schemas are also rejected rather than guessed. Future migrations must create a verified backup first.

If storage is full, read-only or damaged, the app must not report Saved. Keep the original save folder and recover from a verified export. An uncertain post-commit response should be retried with the existing request identity; do not create a replacement action to force a new result.

Application upgrades do not rewrite accepted history or selected rules. Shared world retrieval uses a verified GitHub commit, tree and file hashes; that pin is preserved with the campaign. Settings can refresh the shared cache for new campaigns. Existing campaigns keep their pin. The bundled source cache works offline for reference, while DM inference still needs a connection. Your local events, discoveries and save files are never uploaded to GitHub.
