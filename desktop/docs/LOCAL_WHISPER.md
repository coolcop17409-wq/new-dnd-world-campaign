# Offline dictation on Windows x64

Whisper Small English comes with the Windows x64 app. In Audio settings choose a microphone. For other languages, download Whisper Turbo and save that choice. Use the microphone in chat, finish recording and check the draft before sending. Add spellings of unusual names to the vocabulary. Dictation can miss words or insert unwanted text, especially on noisy recordings.

| Model | Download | Recommended use |
| --- | ---: | --- |
| Whisper Small English | Included (190 MB) | English, especially on slower CPUs |
| Whisper Large v3 Turbo | 574 MB | Multilingual dictation with automatic language detection |

Both run on the CPU with no paid account or separate API key. Processing time varies with hardware, recording length and CPU load. Try shorter recordings or Small English if Turbo is slow. The two-minute recording limit is separate from the five-minute processing timeout.

## Privacy and repair

Only the model download contacts Hugging Face and its file hosts. The local engine passes audio to the packaged process via a pipe and receives the text via a second pipe. It writes neither the audio nor the transcript to disk. Spelling hints are passed as a bounded process argument and may be visible to other processes with access to the local command line. Keep private information out of the vocabulary. Sending the edited draft to the DM is a separate action.

The included English model resides under resources/speech-models in the application. Optional downloads live in the app's local user data directory under `speech-models`, outside campaign saves. A cancelled download removes the temporary file. The app checks each model's size and SHA-256 before activating it and before each use. Download again after a failed check. To reclaim space, close the app and remove only the desired model file from that folder.

If the engine cannot start, install or repair the Microsoft Visual C++ v14 x64 Redistributable from [Microsoft](https://aka.ms/vs/17/release/vc_redist.x64.exe). If a runtime check fails, reinstall the Windows build. Do not place extra DLLs in its `resources/whisper` directory.

## Reproducing a build

On Windows x64, `npm test` and `npm run build` invoke `scripts/prepare-whisper.mjs`. The script obtains the CPU archive from [whisper.cpp b5907](https://github.com/ggml-org/whisper.cpp/releases/tag/b5907), verifies its exact size and SHA-256, and uses the Windows system tar utility to extract only the CLI and required libraries. The verified runtime, digest manifest and license notices are staged in `node_modules/.cache/sdnd-whisper`. Windows packaging copies them outside the application archive. No end-user download of executable code is required.

The runtime and [model revision](https://huggingface.co/ggerganov/whisper.cpp/tree/5359861c739e955e79d9a303bcbc70fb988958b1) pins are in `src/local-whisper.mjs`. When updating a pin, verify the upstream release digest, extracted CPU dependencies, model SHA-256 values, CLI flags and licensing. Check the actual installed directory as well as the build cache.

The ordinary tests cover PCM validation, model integrity, cancellation, command arguments and rejection of untrusted runtimes. On Windows x64 they also start the packaged CLI from the staging area. The first Windows build or test fetches the pinned English model and stages it in the sdnd-voice build cache. Later builds verify the cached copy. For a real offline decode on a Windows PC with an English system voice, run the following from the desktop directory after preparing the runtime. Point the environment variable at the exact Small English model bundled with the app.

```powershell
$env:SDND_TEST_WHISPER_MODEL = 'C:\path\to\speech-models\ggml-small.en-q5_1.bin'
node --test tests/local-whisper.test.mjs
Remove-Item Env:SDND_TEST_WHISPER_MODEL
```

This optional check synthesizes speech locally in memory, runs the same native recognizer and asserts that the expected words are present. It does not test an actual microphone or determine recognition accuracy in a particular room.

On the Windows x64 GitHub Actions runner the speech test loads the staged English model without using a user download and transcribes one synthetic sentence from the Windows speech synthesizer. Ordinary local tests only run that step when SDND_TEST_WHISPER_MODEL identifies a local copy.
