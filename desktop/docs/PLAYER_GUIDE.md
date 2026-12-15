# Playing Solo DnD World

## Updating to 0.7.0-alpha.6

Export your campaigns and close all copies of the app before updating. Keep the original exports. Install the x64 update using the same Windows account, then reopen the same campaign. If a response was interrupted, select **Retry response** once on the original message. Do not submit the action again. You can try a separate imported copy of a completed save for experiments.

### Asking a question without playing a turn

Click **OOC** beside the message box. It adds a visible `OOC: ` prefix to your draft. Click **Read only** to remove the prefix before sending. You can also type `(OOC)` or `/ooc`. A reference question can read information and display approved references. It cannot roll, spend, change the scene or advance time. If the DM is waiting for your dice, finish that pending action first.

During a reply you see brief activity updates. Only the verified reply appears in chat. Expand the record beside the message to inspect public dice and sheet changes. The app distinguishes your reported faces from rolls it generated. Private DM rolls stay private. A refusal with no effects leaves the next message available. If a connection breaks, use **Retry response** on that request to keep its existing rolls.

Open **Settings and backups** to see the bundled starting package, the shared references selected for the current campaign and the atlas collection separately. The starter arrives with this build. No separate starter release is published. The atlas and chat apply the same map discovery rules. To check for missing art again without moving, ask in chat, for example *OOC: Please look again for a picture of this scene.*

### Milestone leveling

Tell the DM your choices in chat. For example, when a milestone is earned, you can say “I’ll take Sorcerer 2 and learn Magic Missile.” Once the choices are complete, the saved reply updates the open sheet and spell list. You can keep playing without reopening the save or downloading a new version at each level.

The app uses the character’s fixed HP setting unless you report an actual Hit Die result. If you use rolled HP, include the unmodified face in your reply, such as “I rolled a 5 for HP.” Existing damage and spent resources carry forward. A level gain never brings a character back from zero HP.

If an older copy said your advancement was confirmed but the sheet could not apply it, open the same save. The app can reconcile the exact old message at the end of a conversation when the player’s spell, class, next level and fixed HP are clear. If the sheet still shows the old level, state your already confirmed choice in chat. For example, with fixed HP you can use this exact wording offline.

> Apply my confirmed milestone: Sorcerer 2, Magic Missile, fixed HP

The correction changes only the character and progression record. Time, the pending scene and earlier messages stay intact. Repeating the same target cannot award an extra level.

This works with the desktop character creator's verified 2014 builds, one level at a time in an existing class. Imported live-source characters, old presets without a saved build, switching into a brand new class and incompatible catalogues are outside this feature.

### Shared references

Shared reference updates remain optional. Review the changes under Settings before applying them to a campaign. These update shared descriptions without rewriting your discoveries, previous transactions or recorded rolls. External reference searches can contact Wikimedia Commons and the Cleveland Museum of Art. A compatible model can also review a few small image previews. Existing portraits stay local. Unavailable pictures do not block play.

## Reading and navigating in 0.6.3

Dark mode is the default. In Settings and backups → Appearance choose Light mode to switch back. The app remembers the choice on this device. New answers start at your most recent input. Turn on Auto-scroll replies to follow the end, or use Jump to latest once. Neither control sends a message.

**Notes & quests → My notes** lets you write, edit, tag and remove notes in the sidebar. Changes save automatically. Confirm deletion to remove a note from the list. Immutable earlier revisions stay in the local database and backups. A note can inform the DM as a player hypothesis. Including one in a draft lets you review it before sending. Notes never spend resources or change in-game events.

**Past play** in the chat toolbar opens a searchable archive of played exchanges. Search there to see both sides of a conversation together. The ordinary chat search also includes OOC messages. Local saves and backups keep the full history.

**Notes & quests** groups learned information by person and quest. The atlas location card also shows related discoveries. Matching a name in a report helps locate it and does not confirm the report. Speaker, uncertainty and source are retained where recorded. Unmatched disclosures remain available under People → Other discoveries.

**Inventory** lists equipment first, followed by named containers. Equipped gear stays at the top even when an older packing label remains. Loose possessions have their own section. Select a storage name to filter by that location. The displayed stack weights include quantity. In chat, ask to pack or unpack an entire stack outside combat. The DM checks ownership and capacity when recorded.

**Spells & features** lists cantrips first, then spells by level and name. The boxes beside slot counts show remaining uses. The Time column uses A for action, BA for bonus action and R for reaction. Choose Features to browse by source, such as class, subclass, species, background or feat.

**Actions** groups abilities by timing and source. Select a name in Actions in combat to read its rules. Check an item or spell in its own list to include it, or uncheck it to remove it. These choices travel with each campaign in backups. A reference can still require equipment, preparation, a trigger or a resource. Only chat performs actions, including rests.

**Time** follows the activity. A brief exchange can leave the minute unchanged. Travel and sustained work take their actual duration. Combat rounds follow initiative. Diagnostics separate model calls, elapsed fictional minutes and completed combat rounds.

**Atlas** supports scrolling under the pointer to zoom, dragging from the map or a pin to pan, and clicking a place to inspect it. Fit map restores the full view. The Atlas lets you switch artwork and map layers independently. Select a marker or district to read the campaign’s entry. Use Places to search the full known directory, including entries without an exact pin. Choose Expand atlas for a larger view. Names thin out at low zoom. Orsaven has 24 district anchors and 23 supplied boundaries. The Western freight district has no separately surveyed polygon. World outlines are an overview. Unrevealed names, private journeys and campaign-specific histories from other games remain excluded.

**Dice** generated by the app use Node crypto.randomInt with the die’s full face range. Requests retain receipts across retries. A reported player roll uses the faces you supplied. A sentence in narration alone is not proof of a roll.

## Upgrading from earlier builds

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

## Dictate a message

Click the sliders beside the chat microphone or open Audio & dictation under Settings. Choose Refresh devices to reveal device names. Pick Audio input and Audio output, then use Test microphone to play a short sample back through your chosen speakers or headset. Test speakers plays a tone. Device choices save immediately on this computer.

Windows x64 includes Whisper Small for English. If you previously chose online dictation, the app switches to an installed Whisper Turbo model or the included English model. To enable multilingual dictation, choose Whisper Turbo, download it once and save the selection. Windows Speech remains available. Add unusual names in Spelling hints. The same hints apply to all local campaigns. Audio stays on your PC. Your ChatGPT connection handles the text you choose to send.

Place the cursor in chat or select words to replace. Click the microphone and wait for Listening. Click Done, review the text and edit before pressing Send. The recording limit is two minutes. At the limit, click Done to transcribe or Cancel to discard. Escape cancels. If transcription fails, choose Retry recording to process the same audio again. You can change the transcription engine first. Play recording is available until you edit or send the resulting draft. Output selection controls playback and test sounds. The DM still replies in text.

## Shared world references

Open Settings and backups and look for Shared world references. Check for a published release and review changes before accepting. You can review a prior selection for rollback. An outstanding DM turn must finish before a change. If there is no compatible release, keep your installed references. Offline reading works with installed and cached material. A connected supported model is required for AI play.

## During play

Play through ordinary chat. Describe what your character attempts or says: approaching someone, asking about work, moving, attacking, casting, changing equipment or resting. The side panels are read-only references for your sheet, inventory, abilities, available actions, atlas and journal. They cannot cast a spell, spend a resource or perform an action. App setup, account, campaign backups and settings remain separate controls.

Your original message goes directly to the DM. Play does not have to match a programmed command or prepared route. The same DM can retrieve shared world sources and local history, establish ordinary local people or places, resolve your approach, record its consequences and write the reply. When a target, resource choice or other necessary detail is genuinely ambiguous, the DM asks in chat. Actual locations and travel time remain consistent; an offer does not become acceptance without your choice. Dice and resource changes use checked local tools.

The app keeps the last accepted state visible while a response is pending. Draft prose stays private until the final save succeeds. On successful completion and verified saving, all panels update to the same accepted revision. Errors preserve the pending request. Use **Retry** for that same request; already recorded dice and accepted effects are reused, never rerolled or charged again.

Unless you delegate character dice, the app asks for your actual rolls in chat. Reply with the requested faces, for example “I rolled 14.” For several dice, give each face rather than only the total. That reply continues the same pending action; retrying cannot spend or roll twice. Delegating dice does not let the DM choose your speech, spending or actions.

The atlas loads approved world and city map images from a verified GitHub revision. The world and Orsaven images are included for immediate offline use; other known city maps download when selected and remain cached. Choose a map in the Atlas panel and use Expand atlas. Map browsing does not travel, reveal hidden locations or add discoveries. Older tactical diagrams remain separate because their coordinates are not the artwork’s coordinates. The battle map is a display: pan, zoom, grid and annotations do not move your character or make attacks.

Open **Atlas** for illustrated world and city maps. **Scene map** centers on your current place when the city has a verified pin. Turn districts or place labels on as needed. A location without calibrated coordinates has no invented marker. Encounter diagrams are reserved for the active scene. **Center on** returns to the current location after browsing.

Under **Settings and backups** choose **Check recent image searches** for an explanation when only a collection photo appears. The game asks for existing fantasy artwork without a license preference. A blocked search, rejected image, or saved picture can change which source appears.

Chat can show approved GitHub maps, your saved pictures and references from Wikimedia Commons, the Cleveland Museum of Art and ChatGPT web image search. Public searches use a visual description. Image hosts see ordinary network requests. Search and thumbnail checks can use your ChatGPT allowance. A web result needs a successful visual check before it can appear. The original page is linked and reuse rights may be unknown. Check those rights before sharing a save containing images.

Selected pictures are saved locally and travel with exported campaigns. Illustrations never change what happened in play. A voice or a story about a creature can wait until you actually see it. Missing portraits stay missing until the correct likeness is available. Drive galleries require separate access. The app does not generate pictures. See [how images are selected](VISUAL_UPGRADE.md).

Project instructions apply to your current character. They preserve player control, genuine dice, selected 2014 rules, knowledge boundaries and independent NPC behavior. V’s history, relationships, exceptions and remote writer are never defaults for another character. The local save remains the sole owner of your campaign. Settings can refresh approved images and project guidance without changing accepted play; an interrupted request retains the versions it originally used.

The Notes & quests panel holds private notes, known quests and people. Edit notes directly in the sidebar. A suspicion saved there remains a hypothesis. The full conversation remains on your computer. The DM receives the current state and relevant recent history, with search and exact reads across older messages and imported originals. A new session recovers the saved state rather than requiring a pasted recap. Closing the app never advances fictional time.

## Backups and recovery

If an older version stopped a reply with `listener.knowledge.push is not a function` or `actor.knowledge.push is not a function`, install 0.5.1 or later, reopen that same campaign and select **Retry response** on the interrupted message. The app uses the pending request and its saved dice. Keep the original message in place.

Choose **Export campaign** to create a complete portable `.sdndsave` backup. Exports include conversation, accepted evidence, pending work, notes, view preferences, pinned campaign content and saved image bytes. They exclude ChatGPT credentials. Keep a separate copy on a drive you control.

Choose **Import / restore** to open a backup as a separate campaign. Existing saves and original evidence are preserved. If a backup fails integrity checks, it is rejected without changing your campaigns. Unknown future schemas are also rejected rather than guessed. Future migrations must create a verified backup first.

If storage is full, read-only or damaged, the app must not report Saved. Keep the original save folder and recover from a verified export. An uncertain post-commit response should be retried with the existing request identity; do not create a replacement action to force a new result.

Application upgrades do not rewrite accepted history or selected rules. Shared world retrieval uses a verified GitHub commit, tree and file hashes; that pin is preserved with the campaign. Settings can refresh the shared cache for new campaigns. Existing campaigns keep their pin. The bundled source cache works offline for reference, while DM inference still needs a connection. Your local events, discoveries and save files are never uploaded to GitHub.
