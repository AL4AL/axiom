/**
 * Chat webview visual system (Kilo-inspired, VS Code-themed).
 * Uses only `--vscode-*` variables so light/dark/high-contrast follow the
 * host theme automatically. No remote resources; style is injected with
 * the per-load CSP nonce by the provider.
 */

/**
 * @returns {string} Chat CSS.
 */
function chatCss() {
  const lines = [
    '*{box-sizing:border-box}',
    'html,body{height:100%}',
    'body{margin:0;font-family:var(--vscode-font-family);font-size:var(--vscode-font-size);color:var(--vscode-foreground);background:var(--vscode-sideBar-background,var(--vscode-editor-background))}',
    '.app{display:flex;flex-direction:column;height:100vh;overflow:hidden}',
    '.topbar{display:flex;align-items:center;gap:6px;padding:6px 10px;border-bottom:1px solid var(--vscode-sideBar-border,var(--vscode-widget-border));flex-shrink:0}',
    '.mark{flex-shrink:0;display:grid;place-items:center}',
    '.title{font-weight:600;font-size:13px;letter-spacing:.02em}',
    '.subtitle{color:var(--vscode-descriptionForeground);font-size:11px}',
    '.spacer{flex:1}',
    '.icon-btn{background:transparent;border:none;color:var(--vscode-foreground);width:28px;height:28px;border-radius:6px;display:grid;place-items:center;cursor:pointer;flex-shrink:0}',
    '.icon-btn:hover{background:var(--vscode-toolbar-hoverBackground,var(--vscode-list-hoverBackground))}',
    '.icon-btn:focus-visible{outline:1px solid var(--vscode-focusBorder);outline-offset:1px}',
    '.messages{flex:1;overflow-y:auto;padding:14px 12px;display:flex;flex-direction:column;gap:10px;scroll-behavior:smooth}',
    '.empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px;padding:30px 14px 18px;color:var(--vscode-descriptionForeground);margin:auto}',
    '.empty h1{margin:0;font-size:18px;color:var(--vscode-foreground);font-weight:600}',
    '.empty p{margin:0;max-width:32ch;line-height:1.5;font-size:13px}',
    '.chips{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:8px;max-width:36ch}',
    '.chip{border:1px solid var(--vscode-widget-border);background:var(--vscode-button-secondaryBackground);color:var(--vscode-button-secondaryForeground);border-radius:999px;padding:5px 12px;cursor:pointer;font:inherit;font-size:12px}',
    '.chip:hover{background:var(--vscode-button-secondaryHoverBackground,var(--vscode-button-secondaryBackground))}',
    '.chip:focus-visible{outline:1px solid var(--vscode-focusBorder)}',
    '.msg{max-width:94%;padding:8px 12px;border-radius:10px;line-height:1.55;word-break:break-word;white-space:pre-wrap;font-size:13px}',
    '.msg .role{display:block;font-size:10px;text-transform:uppercase;letter-spacing:.06em;opacity:.65;margin-bottom:3px}',
    '.msg.user{align-self:flex-end;background:var(--vscode-list-activeSelectionBackground);color:var(--vscode-list-activeSelectionForeground);border-bottom-right-radius:4px}',
    '.msg.assistant{align-self:flex-start;background:var(--vscode-editorWidget-background,var(--vscode-input-background));border:1px solid var(--vscode-widget-border);border-bottom-left-radius:4px}',
    '.msg.system{align-self:center;background:transparent;border:1px dashed var(--vscode-widget-border);color:var(--vscode-descriptionForeground);font-size:12px;text-align:center}',
    '.msg.error{border:1px solid var(--vscode-errorForeground);color:var(--vscode-errorForeground)}',
    '.msg a{color:var(--vscode-textLink-foreground)}',
    'code{font-family:var(--vscode-editor-font-family);background:var(--vscode-textCodeBlock-background);padding:1px 5px;border-radius:4px;font-size:12px}',
    'pre{background:var(--vscode-textCodeBlock-background);padding:10px;border-radius:6px;overflow:auto;margin:8px 0;font-size:12px}',
    'pre code{background:transparent;padding:0}',
    '.composer{flex-shrink:0;padding:10px;border-top:1px solid var(--vscode-sideBar-border,var(--vscode-widget-border))}',
    '.input-box{display:flex;gap:8px;align-items:flex-end;border:1px solid var(--vscode-input-border,var(--vscode-widget-border));border-radius:8px;background:var(--vscode-input-background);padding:6px 6px 6px 10px}',
    '.input-box:focus-within{box-shadow:0 0 0 1px var(--vscode-focusBorder)}',
    'textarea{flex:1;background:transparent;border:none;outline:none;color:var(--vscode-input-foreground);font:inherit;font-size:13px;resize:none;min-height:22px;max-height:120px;line-height:1.45}',
    'textarea::placeholder{color:var(--vscode-input-placeholderForeground,var(--vscode-descriptionForeground))}',
    '.send-btn{background:var(--vscode-button-background);color:var(--vscode-button-foreground);border:none;border-radius:6px;width:30px;height:30px;display:grid;place-items:center;cursor:pointer;flex-shrink:0}',
    '.send-btn:hover{background:var(--vscode-button-hoverBackground)}',
    '.send-btn:disabled{opacity:.45;cursor:default}',
    '.send-btn:focus-visible{outline:1px solid var(--vscode-focusBorder);outline-offset:1px}',
    '.hint{display:flex;justify-content:space-between;gap:8px;font-size:11px;color:var(--vscode-descriptionForeground);padding:6px 2px 0}',
    '.status{min-height:1em}',
    '@media (prefers-reduced-motion:reduce){.messages{scroll-behavior:auto}}',
  ];
  return lines.join('\n');
}

module.exports = { chatCss };
