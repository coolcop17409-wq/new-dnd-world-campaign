# Voice input and playback

## Set up your devices

Use the sliders beside the microphone or open Settings and backups → Audio & dictation. Refresh devices briefly requests the default microphone to reveal device names. Choose Audio input and Audio output independently. Each selection saves on this computer and applies to subsequent recordings or playback. Selecting System default follows the operating system. Reconnect or select another device if a specific device disappears.

Test speakers plays a short tone. Test microphone records for up to four seconds, plays the sound through the chosen output, then discards it. Confirm that you can hear your voice clearly before assessing recognition. Output selection affects the app’s playback, including Play recording. DM replies remain text.

## Choose a transcription engine

- **Whisper Turbo** is the suggested local option for Windows x64. Download the multilingual model once, then choose Save dictation settings. It uses a CPU and works offline after the download.
- **Whisper Small** uses a smaller English model. Try it when Turbo is slow. See [local model setup](LOCAL_WHISPER.md) for sizes and troubleshooting.
- **ChatGPT online** uses your connected ChatGPT plan for a separate recorded-audio request. Confirm the disclosure before saving. Clicking Done sends the recording, spelling hints and visible character, party and scene names to OpenAI. This can consume plan usage. It requires an eligible account and model. No audio is sent to a different engine after an error. See [account verification](ACCOUNT_CONNECTION.md).
- **Windows Speech** uses the legacy recognizer and the selected input. It requires a compatible installed speech language and ignores spelling hints.

Use Spelling hints for frequently misheard names. Separate them with commas. Hints apply across campaigns on this computer. Keep sensitive details out of hints. Device selection is immediate. Changes to the engine and hints take effect after Save.

## Dictate a turn

Place the cursor in chat or select text to replace. Click the microphone and wait for Listening and a moving input meter. Speak, then click Done. At two minutes recording stops and waits for your confirmation. Cancel or Escape discards the recording. Switching away from the app during capture or processing cancels the session. Cancellation cannot recall an online request that has already left the computer.

Check the transcript, particularly names, numbers, spending and negation. Play recording replays the clip until you change or send the draft. The app keeps this clip in memory and does not include it in save files, backups, diagnostics or the DM conversation. Only sending the resulting text submits a turn. No speech engine can edit campaign records.

## Verification limits

The Electron test uses a simulated microphone and a fixture recognizer with real permission checks, capture, WAV transport and editor interaction. Protocol tests use a simulated account. The Windows runner separately checks the native recognizer with synthetic speech. See the build report for actual outcomes. Physical device performance, live account eligibility and a comparison with native ChatGPT using the same recordings require separate evidence.
