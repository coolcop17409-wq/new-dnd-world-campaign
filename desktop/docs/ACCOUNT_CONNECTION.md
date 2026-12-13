# ChatGPT connection: implementation and verification

Rechecked official documentation on **December 12, 2026**. Eligible accounts can authorize local plan use. Account discovery, selected model and advertised effort still control each request. Namespaced local functions, HTTP streaming, explicit input and store false remain required. The product does not import native conversation history, connectors or project memory. No public or commercial distribution permission has been established.

The active 0.6 path uses one open DM. A separate bounded authority finding checks consequential player choices. Descriptions below of the old adjudicator and narrator refer only to the legacy path. The owner can export a redacted per-save report from Settings without enabling telemetry. This is a local desktop integration using the player's authorized ChatGPT plan. It contains no API-key billing fallback and does not borrow this Work session's credentials.

## Evidence and outstanding gate

The adapter is implemented, and the automated protocol fixtures exercise an actual HTTP loopback callback, generated RSA-signed ID tokens, PKCE validation, encrypted test storage, model discovery, completed streaming output, reconnect, refresh, and failures. They use an explicitly fabricated identity, local signing key, and injected service responses. **They do not prove a real account can use this application.**

Real-account sign-in, account-specific model availability, a completed live response, a harmless live local-tool exchange, live restart/reconnect, and revoked/declined-account behavior remain unverified. Those checks need a person to authorize this app through the official sign-in flow on a computer with a working protected credential store. A model list or sign-in screen alone is not the inference gate.

Official documentation describes eligible Plus/Pro usage in open-source tools and personal projects running locally. Paid or remotely hosted distribution requires additional access. This repository's public visibility is not a software license; the project license has not been changed. Review distribution eligibility and permissions before offering a public release. The OpenAI DevKit was consulted as a documentation reference but its code and noncommercial license were not incorporated.

## Main-process interface

```js
const auth = new ChatGPTAuth({
  storageDir: connectionDirectory, // outside campaign saves and exports
  safeStorage,                   // Electron's OS-backed encryption
  openExternal: url => shell.openExternal(url)
});
const provider = new ChatGPTProvider({ auth });
```

`provider.status()`, `connect(options)`, `disconnect()`, and `models({refresh:true})` provide the main-process connection API. `auth.listAccounts()`, `selectAccount(id)`, and `signIn({accountId,newAccount,enablePlan})` support separate registrations and explicit reconsent. `auth.cancelSignIn()` closes an outstanding attempt. The renderer receives only connection labels, account display information, model names, and safe error messages. `accessToken()` is exclusively for the privileged provider; never expose it over IPC.

`respond({model,input,instructions,tools,signal,onDelta})` returns `{id,text,toolCalls,output,usage}` only after `response.completed`. `toolCalls` contain `{id,name,namespace,arguments}`, with parsed object arguments and the original call ID. The runtime validates tool names, namespace, arguments, authority, and state before execution. It appends returned output plus matching `function_call_output` items to the next bounded input. The provider executes no functions and saves no campaign turns.

The runtime's separate `narrateTurn` boundary sends only the player projection, public outcomes/errors, and visible transcript to a narrator with no tools. Private adjudicator text and private tool results are not streamed to the player. Narration is buffered until completion, then remains pending until the local save succeeds. This protects structured knowledge boundaries; model-written prose still needs real playtesting for fidelity and unsupported claims.

## Authorization and storage

The application keeps a stable opaque host identity and one registration per issued client/account identity. New authorization uses dynamic registration; subsequent attempts use the issued client ID. Authorization runs in the system browser with a listener bound only to `127.0.0.1`, a fixed `/auth/callback` path, fresh state/nonce, and S256 PKCE. The callback's client ID is retained before exchanging the one-time code. Returning identities cannot replace another registration.

The maintained `jose` library verifies RS256 ID-token signatures against the issuer's published JWKS. Issuer, audience, authorized party, expiry, issue time, subject, and requested nonce are checked. Token-response scopes determine plan permission; identity-only sign-in cannot invoke inference. Discovery and credentials never follow redirects to arbitrary hosts.

The encrypted `chatgpt-connection.enc` lives outside campaign storage. Atomic writes use owner-only file permissions and fsync. If OS encryption is unavailable—or Linux reports Electron's `basic_text` fallback—connection creation is disabled. No plaintext fallback is provided. Unreadable credentials are not overwritten, and offline campaign reading remains possible. Do not put this file in portable backups or diagnostics.

Refreshes are serialized per registration and replace rotating credentials atomically. Temporary network failures retain credentials. Terminal refresh failure removes unusable tokens while retaining registration/host identity. Sign-out cancels pending inference, attempts refresh-session revocation, clears local tokens, and reports if remote revocation could not be confirmed. Account selection never selects or migrates a campaign.

## HTTP transport and recoverable errors

Models come from `GET https://api.openai.com/v1/models` for the active account; hidden entries are excluded. Requests use `POST https://api.openai.com/v1/responses`, OAuth bearer authorization, `store:false`, `stream:true`, a full bounded input array, and namespaced local functions. No native ChatGPT history, hosted connectors, shell, file-search service, or account memory is assumed. Streaming text is provisional until the runtime validates and commits the completed result.

Calls have bounded timeouts and support cancellation. An interrupted or incomplete stream cannot produce success. The adapter distinguishes authentication, missing plan permission, account eligibility, usage limits, unsupported capabilities, connectivity, and secure-storage failures. Safe diagnostics retain HTTP status, request ID, provider error code, parameter, and error-body shape. Provider error prose and credentials are excluded from UI errors. The campaign runtime remains responsible for preserving pending input and durable tool receipts.

Show “Using ChatGPT plan” only when the granted connection enables it, and keep [Manage usage](https://chatgpt.com/settings/usage) accessible. Explain that relevant campaign context goes to the inference service; local saves and `store:false` do not mean offline inference or eliminate provider retention rules. No automatic retries switch billing methods.

## Reproducible fixture check

From `desktop/`, run `node --test tests/account-provider.test.mjs`. This suite includes sign-in/state/PKCE/JWT rejection, Unicode callback input, reconnect, same-email separate registrations, single refresh rotation, lost/declined permission, callback cancellation/timeout, encrypted storage, split UTF-8 SSE, partial-response rejection, unsupported tools/models, and safe errors. Test output is the authority for its current count. These are protocol fixtures, never accepted gameplay or live account evidence.

`node --test tests/narration.test.mjs` checks the separate public narrator's field boundary, private-record rejection, transcript roles, interrupted stream handling, unrequested tool rejection, and context bounds.

For the later live gate, use a fresh local campaign, connect an eligible account, choose a discovered model, and complete a harmless `read_state` request through the ordinary game loop. Confirm `response.completed`, the original tool-call identity/result, and the saved transcript, then close/reopen the app. Exercise cancellation and declined permission without altering an accepted campaign outcome. Record platform, app build, observed result, and any exact service error code; do not record tokens, authorization URLs, or personal campaign text in diagnostic reports.

## Official sources

- [Quickstart and eligibility](https://developers.openai.com/siwc/quickstart)
- [Local integration overview](https://developers.openai.com/siwc/token-sharing-open-source)
- [Registration, PKCE, and identity checks](https://developers.openai.com/siwc/token-sharing-open-source/sign-in)
- [Account storage, refresh, and revocation](https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions)
- [Model discovery and completed inference](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference)
- [Current request and tool restrictions](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations)
- [Service errors and recovery](https://developers.openai.com/siwc/token-sharing-open-source/errors-and-recovery)
- [OIDC signature validation](https://developers.openai.com/siwc/website)
- [Local desktop walkthrough and distribution conditions](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt)

## Opt-in online dictation

The selected online engine checks the account catalogue for gpt-6.3-astra. It sends an isolated recorded-audio request using the existing streamed Responses adapter. No DM tools, history, hidden notes or external transcription key are used. The request includes the user's spelling hints and names from the player-facing projection. The app never switches a local recording to online processing. A failed request leaves the draft unchanged.

The [recorded audio documentation](https://developers.openai.com/api/docs/guides/audio-understanding) and [account inference guide](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference) describe the two capabilities separately. A successful sign-in or text reply alone does not establish account-specific audio eligibility. The [ChatGPT dictation workflow](https://help.openai.com/en/articles/12168547-voice-dictation-faq) also uses an editable draft. No claim is made that its internal recognizer or quality is identical.
