# Changelog

## 0.5.3 - Cached model list across panel switches
- Chat webview now retains its DOM when hidden (`retainContextWhenHidden`), so switching VS Code panels no longer resets the Thinker/Doer/Reviewer selects to "Loading models…"
- The extension keeps the last good catalog in memory and posts it immediately on resolve, then refreshes from the providers in the background — the list appears instantly and updates silently when ready. A fresh empty fetch no longer blanks a good cache
- Background updates re-read the saved selection and keep the picked model via a "(saved)" option when its provider is temporarily unreachable, so a user choice is never lost. Last list + selection also persist in webview state and restore before the next refresh

## 0.5.2 - Save feedback and saved-key dots
- Save/Fetch/Test buttons now disable with "Saving…/Fetching…/Testing…" until the extension replies, then re-enable showing "Saved."/"Done." or "Error: …" inline (status line per card, live region). Saving also clears the key field to dots placeholder
- Providers page shows "••••••••••" placeholder when SecretStorage already holds a key (presence check on panel open via `hasSavedKeys`), so a reload distinguishes saved vs empty without ever rendering the key itself

## 0.5.1 - One bundled Axiom sound everywhere
- All four notification kinds (`complete`, `needsYou`, `error`, `batch`) now play the same bundled `media/sounds/complete-axiom.wav` (Mixkit #2870, 0.78 s). OS system sounds (Glass/Ping/Basso/freedesktop) are removed — the Settings Test button plays the bundled file
- Windows playback switched from `SystemSounds` to `SoundPlayer` on the bundled WAV; macOS `afplay` volume and Linux `paplay`/`aplay` selection unchanged

## 0.5.0 - Separate Thinker, Doer, and Reviewer selects
- Chat composer now has three role selects (Thinker, Doer, Reviewer), each grouping every configured provider's models. Doer is the chat model; Thinker and Reviewer route independently, so roles can sit on different providers
- Reviewer select has a Disabled option that turns the role off (`reviewerEnabled: false`); the router omits disabled reviewers so calls fail fast instead of silently falling back
- Role persistence is per role (`thinkerModel`/`doerModel`/`reviewerModel` + `thinkerProvider`/`activeProvider`/`reviewerProvider`)

## 0.4.0 - Three providers, chat model selector
- Providers page now lists all supported providers, each with its own setup: OpenRouter (cloud, API key), llama.cpp (local server, optional key, base URL), Ollama (local, no key, base URL). Fetch models / Test connection / Save run per provider against its own /models endpoint
- Chat composer has a model selector grouped by provider — fetched models from every configured provider appear there; picking one persists it as the chat (doer) model and active provider, and the turn loop routes to that provider/model with its endpoint and key
- Local providers run keyless (only OpenRouter requires a key); saved mappings now actually reach the router (thinkerModel/doerModel naming fixed) and per-provider base URLs override the defaults
- Selector catalog refreshes when providers change (settings save, settings edits, view open) without a window reload

## 0.3.0 - Kilo-style settings panel with sidebar
- Settings panel now has a collapsible sidebar (topbar toggle, show/hide fully) with sectioned menu items mirroring Kilo Code's panel: Providers & Models, Agent, Interface, Tools, System
- What Axiom has is enabled and working: Providers (API key + Fetch models + Test connection), Models (thinker/doer mapping, web search, cache TTL), Notifications (sounds). Everything else renders gray-disabled with a "Not available in Axiom" note
- Responsive shell: sidebar hides below 560px viewport width (strict minimum), content floor is 320px with horizontal scroll below that, compact padding below 760px, tab and collapsed state persist across re-renders
- Provider and model saves no longer clobber each other: only posted keys are written (key alone from Providers, mapping alone from Models)

## 0.2.1 - Settings as a real form (no JSON)
- `Axiom: Open Settings` and `Axiom: Settings` both open the custom Axiom Settings panel (sounds + provider form) instead of dumping the user into raw JSON settings
- Provider form script no longer calls `acquireVsCodeApi()` twice (which threw and killed the buttons); model fields are pre-filled from saved `axiom.providers`
- Fixed sounds save writing to the wrong config section (now `axiom > sounds`)

## 0.2.0 - Engine actually wired (no more stubs)
- Single native header: removed the duplicate in-webview top bar, keeping the `view/title` toolbar (new task / settings / logs) as the only buttons
- Chat now runs the real turn loop: AgentRuntime + role router + streaming fetch (new `packages/llm/stream.js`) with approval gate, in-memory shaped history, and cost/snapshot hooks
- Real feature commands: cost report reads `.axiom/costs` (plus status-bar badge), session export/import via system tar/zip, labeled checkpoints, undo/redo turns via git snapshots, and new task clears the conversation
- Settings: Fetch models hits `openrouter.ai/api/v1/models` and lists results; Test connection verifies the saved key; Save provider persists role models to `axiom.providers` (key stays in SecretStorage)
- LM tools are subscribed with real execute fns; ACP stdio attaches when launched with `--acp`
- Icons regenerated bolder for 16px legibility

## 0.1.0 - Chat UI overhaul (Kilo-inspired)
- Rebuilt Axiom Chat webview: sticky top bar, welcome empty state with starters, message bubbles with minimal markdown, bottom prompt dock with focus ring (Enter to send, Shift+Enter newline)
- Chat, settings, debug, and diff views now follow VS Code theme variables — no hardcoded colors, automatic light/dark support
- Settings panel redesigned as cards (sounds + provider setup); provider key remains SecretStorage-only
- Approval dialog: clearer verb + input preview with Allow/Deny/Ask details
- View/title toolbar buttons (new task, settings, logs) and light/dark activity-bar icons; command icons are now theme-tinted monochrome glyphs
- Wired chat top-bar actions (new task / settings / logs) to extension commands

## 0.0.1 - Initial Setup
- Axiom native JS extension scaffold (ES2022, CommonJS)
- Hello World command via contributes.commands
- F5 debugging support (Extension Development Host)
- Implicit activation (VS Code 1.74+)
- Zero runtime dependencies
- Sound notifications for complete, needs-you, error, batch
- Repository: https://github.com/AL4AL/axiom
