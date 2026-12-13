# Dictating a draft in Solo DnD World

On Windows, put the cursor in chat, then select the microphone beside **Send**. Wait for **Listening** before you speak. Phrases appear in a temporary preview as the installed recognizer identifies them. Select **Done** to insert the transcript at the cursor or replace a selection. Review names, numbers and dialogue before sending. **Cancel** or **Escape** discards the preview and preserves the original draft.

- Dictation finishes automatically after two minutes. It never sends a message, confirms a roll or spends a resource.
- The default Windows microphone, a compatible installed speech language, desktop microphone access and Windows PowerShell with System.Speech are required. On computers where this is unavailable, place the cursor in chat and use Windows + H. The operating system controls its own voice typing service and privacy settings.
- The built-in recognizer is Windows only. On macOS or Linux, use the operating system's own dictation shortcut in the chat field if available.

## Implementation and privacy

The application uses a fixed helper to run local Windows recognition. It does not send audio to an AI service, write a recording to disk, or include the preview in a campaign save. ChatGPT receives only the text the player submits through the normal chat flow. An installed language pack determines recognition accuracy. No subscription or additional API key is needed for local dictation.

The preload requires trusted activation of the microphone control. The main process checks the window, frame, campaign and recording token. A single session can run at a time. The renderer gains no process access, file access or general media permission. The helper receives no player text or user-selected commands. Its input pipe accepts only a stop signal. The main process discards stale and cross-campaign responses.

Closing or hiding the window, switching campaigns, leaving the app in the background, opening another modal or closing the renderer discards a pending recording. Launch and shutdown have timeouts. An error or a silent recording leaves the original draft intact.

## Verification boundaries

- `tests/dictation.test.mjs` covers session ownership, completion, late results, errors, no speech, insertion and allowed IPC arguments. Its Windows-only capability probe compiles the helper when System.Speech is installed and uses an in-memory synthesized sentence if the runner has a compatible speech engine and voice. Check the diagnostic line in the Windows log for the actual audio result.
- `scripts/game-ui-smoke.mjs` uses the real Electron editor, bridge and session controller with a simulated microphone process provided solely by the test harness. It tests rejection of programmatic starts, preview, Escape, editing, Done and zero gameplay events before Send.
- A synthetic phrase cannot verify the physical microphone, language availability, user-specific recognition quality or ChatGPT account access. Signed-in play and microphone tests on a player's PC are separate checks.
