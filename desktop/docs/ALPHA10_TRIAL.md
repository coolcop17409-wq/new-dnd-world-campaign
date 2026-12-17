# Alpha 10 · Windows private playtest

## What changed

On a verified regional turn the DM can use one action for a fixed melee Multiattack against one opponent. The creature must get close enough for the shortest reach. Each strike gets its own hit roll, cover check, damage and concentration checks. A Shield prompt suspends the sequence. A resumed save keeps the rolled attack and any previous strikes. A downed target ends the sequence.

Of 3,809 regional entries, 307 match an unambiguous bundled sheet. Of those 307, 119 now have an automated attack, up from 70. The 119 include 42 with a fixed two- or three-strike sequence. Examples include the brown bear’s bite and claws, a dire wolf’s DC 13 knockdown and a giant poisonous snake’s separate Constitution save for half poison damage. A critical hit increases the bite dice. The saving throw determines the poison damage.

These counts measure attacks. They do not certify complete automation of any creature. Spellcasting, alternative sequences, attacks that depend on a charge or other condition, complex riders, uncertain defenses and other movement modes can still need a separate ruling. A partial or unverified group stays pending. Existing encounters keep their saved statistics.

## Live comparison on December 15, 2026

The opening used a disposable level 3 fighter at North Quay. The desktop used the selected ChatGPT account, gpt-6.3-astra on High. The first three turns used the local diagnostic and the next six used the installed Alpha 9 engine. A temporary ChatGPT conversation received the same public introduction and nine player prompts. It displayed Extra High. Its exact model was unconfirmed and it lacked the desktop’s shared reference tools. Both runs were directed by Codex.

| Test | Desktop | Temporary ChatGPT |
| --- | --- | --- |
| Ask about work, recall, then decline | A joiner needed boards fitted. No job accepted. | The diver needed a rope. No job accepted. |
| Ask for a pane without buying | Nessa Reed offered a small pane for 5 sp until noon on day two. | The cutter offered a pane for 1 gp until 5 pm that day. |
| Ask an out-of-character rules question | Recalled the refusal and the quote without spending time or money. | Recalled its own terms and the refusal. Explained tool proficiency. |
| Walk back and check again | Five minutes each way. Remembered the quote at 11:10. The diver still needed help. | Five minutes each way. Remembered the quote at 11:10. The diver still needed help. |

The prices came from separate stories. No purchase, promise, payment or inventory transfer was authorized. The desktop opened the saved trial in three follow-up sessions and exported and restored the save in a separate profile. Two incomplete responses needed retries. The original request IDs were reused. Each finished request had one user entry and one reply. The first three responses took about 17, 33 and 6 seconds. First visible text came near the end of each response.

## Scope

This comparison exercises a short visit. Long absences, trade settlement, combat interruption and leveling still need full paired play. The automated checks cover new saves and synthetic imports. Independent human ratings remain blank. The local Windows installation used an existing PC. A separate clean Windows environment and a trusted publisher certificate are still needed. Keep personal saves and V out of testing. No distribution or writer migration is included.

The private package uses the usual Windows build. The separate `npm run package:windows:signed` command needs an installed trusted code-signing certificate with its private key available and the public thumbprint in `SDND_SIGN_SHA1`. It requires timestamped Windows signatures from that identity on both the application and installer. It never publishes a build.
