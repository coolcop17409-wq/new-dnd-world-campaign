# Windows playtest retest · December 16, 2026

**Solo DnD World 0.7.0-alpha.12 · Windows x64 · build `521f9cfcc8ab`**

The four reported failures passed targeted retests. The first-write failure that lost the red-barge refusal in Alpha 11 no longer reproduced. A clean-machine install, an independent multi-session playtest and a paired native ChatGPT comparison are still outstanding. The original eight ratings remain historical. This run does not assign a new score to Closure and return.

## Results

| Check | How it was exercised | Observed result |
| --- | --- | --- |
| A20 · first write | Reopened a disposable database read-only and separately enabled SQLite query-only mode. Tried the original refusal, restored access, retried, replayed the same request ID and reopened. | The failed writes left the prior offer intact. No model call or pending request was created. Each recovered run had one decline, one player entry and one reply. A verified backup was taken before each failure. |
| A20 · player window | Real Electron renderer, IPC and SQLite with one rejected first write and a scripted provider. | The header read **Not saved**. The full text was editable. Enter after restoring writes saved exactly one decline and one reply and cleared the draft. A complete Markdown table rendered as a table. |
| A18 · offline | Exercised a missing model, a disconnected provider and a model removed from the catalogue. Reopened and checked private notes, the Actions panel and the original request history. | The offline composer retained the text and disabled sending an AI turn. No new request, setup receipt or model call was recorded. An older failed setup can return to the editor. A recorded operation still prevents withdrawal. |
| A13 · action budget | Used a synthetic fighter turn with a remaining use of Second Wind and a spent bonus action, then reopened and advanced to the next player turn. | The Actions card displayed **Unavailable** and explained the spent bonus action. The same budget check blocked execution. Availability returned on the next turn. |
| A15 · annotations | Used the C3 and D3 board, saved 140% zoom in the engine test, added and removed a private pin, and reopened. In the window, zoomed, placed a pin, reopened and removed it. | The note persisted independently. Positions, targeting, initiative, clock, character resources and the full accepted state matched before and after. |
| A02 · live connection | Sent the exact refusal once in the visible packaged game using the authorized isolated profile, GPT-6.3-Astra and High reasoning. | The app recorded one local quest operation and one answer. The quest was declined at revision 2 with no pending request. The attempt took 11.468 seconds. |
| A21 · Windows single writer | Launched a second process against the same disposable profile during the signed-in test. | The second process exited with code 0. One Alpha 12 test window remained. The database contained only the fixture offer and the single refusal. |

The signed-in test used normal writable storage. The failed-write window test used a scripted provider. These results cover different parts of the recovery path. The 11.468-second measurement describes a single refusal. There was no repeat of the historical gravel-shelf scouting runs or the full timing comparison.

### Signed-in exchange

**Player**  
“No, I decline the red barge escort. Please do not ask me again.”

**DM**  
“The port warden gives you a short nod and turns back to the river. He won’t ask again.

Across the wet stones, a pane of glass snaps cleanly along the cut.”

## User-visible changes

- A failed first write leaves the draft in the open editor. Restore write access and resend before closing the window. When a request already exists, **Retry response** resumes its recorded operations.
- **Return to draft** is limited to older failed setup requests with no operations beyond recognized setup metadata.
- **Scene map → Add map note** places a private numbered reminder on a tactical map. Use **Remove** beside its entry to clear it.
- The explicit offline level correction is labeled **Manual milestone override** in the composer, saved reply and operation evidence. The fresh Sorcerer test verified level 2, 16 maximum HP, Magic Missile and two sorcery points. This command does not establish an earned award.
- Settings shows the first 12 characters of the running application archive’s SHA-256 fingerprint.

## Verification and retention

- All **1,115** automated tests passed on Node 24.22.3, including the three Windows directory-link cases. The six targeted recovery tests also passed against modules extracted from the packaged game. The two renderer helper tests used matching TypeScript source. All **25** scripted departure checks passed against the packaged game modules.
- Compared 183 packaged application, renderer, content and documentation files to the built workspace. The installed payload matched the unpacked build. The installer and ZIP contained the same application archive. Their individual SHA-256 sums are in `release/recovery-alpha12/SHA256SUMS.txt`. Both packages are unsigned playtest builds.
- The installed application was updated in place from the verified unpacked files. A separate clean Windows installation was not exercised. The prior executable and archive are preserved in the installation’s `rollback-44e1b17bf692` folder.
- The regular campaign reopened at revision 60. State and accepted-history fingerprints matched before and after. SQLite reported a healthy database with no pending request. No regular campaign action was submitted. The disposable signed-in campaign was removed after the test evidence was saved.
- Original Alpha 11 report SHA-256 is `ee4b0172aa3307e58413b516c69221efbde1450de1400d199c1f5d1f77020ea0`. Alpha 12 application archive SHA-256 is `521f9cfcc8ab1f963dd538a1505a15ad9fa63e31f9ff602a1b83cf3cc47bd7fe`.
- Local evidence is in `release/Archive/recovery-alpha12/evidence` alongside the packages. The prior scorecard and report were left intact.

## Repeat the offline checks

From the desktop project with Node 24 and the installed build dependencies, run the following commands on Windows. The window exercise opens temporary profiles with scripted responses. It requires an interactive Windows session.

```powershell
node node_modules/typescript/bin/tsc --noEmit
node scripts/build.mjs
node --test --test-concurrency=4 "tests/*.test.mjs"
node scripts/recovery-ui-smoke.mjs
node scripts/dnd-stress-test.mjs
```
