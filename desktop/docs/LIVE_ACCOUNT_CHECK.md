# Live account diagnostic

Connect ChatGPT in the installed app and explicitly select an available model first. Close the app before running this opt-in source diagnostic from `desktop`:

```text
npx electron scripts/live-account-check.mjs --profile "<absolute app profile folder>" --report "<absolute report.json path>"
```

Use the profile folder that contains the installed app’s `preferences.json` and `connection` folder. The script uses only that explicitly supplied app connection. It does not search for credentials, sign in, use API keys or open existing campaign saves. An optional `--model <model-id>` selects an exact model from the connected account’s discovered catalogue; there is no automatic substitute.

This consumes the connected account’s model allowance. It creates a separate temporary diagnostic campaign and runs three genuine model exchanges through the production open DM runtime: shared-world lookup, ordinary social play, and recall of the exchange. Shared reference reads are pinned and campaign changes stay in that temporary local save. No GitHub writes occur. The JSON report contains latency, streamed-delta counts, tool names, revisions and response hashes; it does not contain credentials or campaign conversation text. The temporary save path is included for the owner to inspect actual prose and evidence.

Passing this check verifies one account and selected model at the time it runs. It does not establish identical behavior to the ChatGPT product, all-model availability, or complete tabletop adjudication coverage. Automated provider fixtures are separate and do not count as this live check.
