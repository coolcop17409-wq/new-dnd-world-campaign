# Desktop alpha architecture

Baseline: repository main `3935fb4e31c8550e1b51ce298a759783cd250770`, read December 11, 2026. The existing application is a read-only export viewer. The active Valenthia writer pins Git blobs, commits and owner paths. It is not safe to call it with fabricated Git identifiers for a disk save.

The new desktop package therefore selects an independent **local** campaign service and SQLite store. It does not activate, migrate, import or write Valenthia. Its campaign IDs are generated locally. Legacy mechanics are reviewed as reusable arithmetic; new bounded mechanics and local effect validation are tested separately. This is an explicit persistence/runtime boundary, not a promise of full legacy worker parity.

Electron 45 bundles Node 24 and SQLite, avoiding an end-user Node/Python installation or native database addon. A React renderer receives only a player projection through a constrained preload. The main process owns disk, OAuth, model requests and the local game service. Renderers are sandboxed, isolated, denied permissions/navigation/new windows, and served by a local allowlisted protocol with a restrictive CSP. No model or downloaded content receives a shell, arbitrary file access or GitHub token.

State, accepted original evidence and pending projection metadata commit together. Pending requests and actual dice receipts persist before model continuation. Expected revision, predecessor and stable request identities prevent duplicate spending; retry never silently regenerates accepted play. Notes and display preferences have separate storage. Immutable content versions are copied/pinned into campaigns so an application/content update cannot reinterpret their history.

The account adapter follows official Sign in with ChatGPT, with protected credentials outside saves. Its public HTTP Responses stream must finish with `response.completed`; partial text is visibly provisional. There is no API-key or alternative billing fallback. Account changes do not choose a different campaign. The full transcript stays local; bounded relevant state/history goes to inference. Local storage does not mean offline AI or that no context leaves the computer.

The first alpha deliberately bounds automated mechanics and supported content. Unsupported actions remain explicit rather than being silently guessed. The battle-map panel displays accepted positions; visual interactions never move actors. Shared package definition is preparation, not accepted quest history or NPC contact. Background maintenance only processes accepted fictional time, never wall-clock time.

Builds are private review artifacts. Windows/macOS signing, actual OS installation, account consent and independent several-session playtests require their respective environments or owner credentials. A successful unit test or package build does not certify these gates. Exact status is maintained in RELEASE_STATUS.md.
