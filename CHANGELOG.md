# Changelog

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
