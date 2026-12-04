/**
 * Chat webview visual system (Kilo-inspired, VS Code-themed).
 * Uses only `--vscode-*` variables so light/dark/high-contrast follow the
 * host theme automatically. No remote resources; style is injected with
 * the per-load CSP nonce by the provider.
 */

/**
 * @returns {string} Base chat CSS (messages, composer, input).
 */
function chatBaseCss() {
  const lines = [
    '*{box-sizing:border-box}',
    'html,body{height:100%;overflow-x:hidden}',
    'body{margin:0;font-family:var(--vscode-font-family);font-size:var(--vscode-font-size);color:var(--vscode-foreground);background:var(--vscode-sideBar-background,var(--vscode-editor-background))}',
    '.app{display:flex;flex-direction:column;height:100vh;overflow:hidden}',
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
    '.model-row{display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap}',
    '.model-fetch-status{display:flex;align-items:center;gap:8px;margin:0 2px 8px;color:var(--vscode-descriptionForeground);font-size:11px}',
    '.model-fetch-message{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.model-fetch-progress{width:64px;height:4px;flex-shrink:0;overflow:hidden;border-radius:4px;background:var(--vscode-widget-border)}',
    '.model-fetch-progress span{display:block;width:38%;height:100%;background:var(--vscode-progressBar-background,var(--vscode-focusBorder));animation:model-fetch-slide 1.25s ease-in-out infinite}',
    '.model-fetch-elapsed{flex-shrink:0;font-variant-numeric:tabular-nums}',
    '.model-fetch-status.complete .model-fetch-progress span{width:100%;animation:none}',
    '.model-fetch-status.error .model-fetch-progress span{width:0;animation:none}',
    '.model-fetch-status.idle .model-fetch-progress span{width:0;animation:none}',
    '@keyframes model-fetch-slide{from{transform:translateX(-110%)}to{transform:translateX(270%)}}',
    '.model-label{font-size:11px;color:var(--vscode-descriptionForeground);text-transform:uppercase;letter-spacing:.05em}',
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
    '@media (prefers-reduced-motion:reduce){.messages{scroll-behavior:auto}.model-fetch-progress span{animation:none;width:38%}}',
  ];
  return lines.join('\n');
}

/**
 * @returns {string} Model picker CSS (button, popover, list rows).
 */
function pickerCss() {
  const lines = [
    '.model-pick{position:relative;flex:1;min-width:150px;max-width:220px}',
    '.model-btn{display:flex;align-items:center;gap:6px;width:100%;background:var(--vscode-dropdown-background,var(--vscode-input-background));color:var(--vscode-dropdown-foreground,var(--vscode-input-foreground));border:1px solid var(--vscode-dropdown-border,var(--vscode-input-border,var(--vscode-widget-border)));border-radius:6px;padding:5px 8px;font:inherit;font-size:12px;cursor:pointer;text-align:left}',
    '.model-btn:hover{background:var(--vscode-list-hoverBackground,var(--vscode-button-secondaryBackground))}',
    '.model-btn:focus-visible{outline:1px solid var(--vscode-focusBorder);outline-offset:0}',
    '.model-btn[aria-expanded="true"]{border-color:var(--vscode-focusBorder)}',
    '.model-cur{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.model-chev{flex-shrink:0;opacity:.7}',
    '.model-pop{position:absolute;left:0;bottom:calc(100% + 6px);width:min(340px,calc(100vw - 24px));max-height:min(420px,60vh);display:flex;flex-direction:column;background:var(--vscode-menu-background,var(--vscode-sideBar-background));border:1px solid var(--vscode-widget-border);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.28);z-index:10;overflow:hidden}',
    '.model-pick[data-role="reviewer"] .model-pop{left:auto;right:0}',
    '.model-pop[hidden]{display:none}',
    '.model-search-wrap{padding:8px;border-bottom:1px solid var(--vscode-widget-border)}',
    '.model-search{width:100%;background:var(--vscode-input-background);color:var(--vscode-input-foreground);border:1px solid var(--vscode-input-border,var(--vscode-widget-border));border-radius:6px;padding:6px 8px;font:inherit;font-size:12px;outline:none}',
    '.model-search:focus{outline:1px solid var(--vscode-focusBorder);outline-offset:0}',
    '.model-search::placeholder{color:var(--vscode-input-placeholderForeground,var(--vscode-descriptionForeground))}',
    '.model-list{overflow-y:auto;padding:4px}',
    '.model-group{padding:6px 8px 2px;font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--vscode-descriptionForeground)}',
    '.model-item{display:flex;flex-direction:column;align-items:stretch;gap:1px;width:100%;text-align:left;background:transparent;border:0;color:var(--vscode-foreground);padding:6px 8px;border-radius:6px;cursor:pointer;font:inherit}',
    '.model-item:hover,.model-item.highlight{background:var(--vscode-list-hoverBackground,var(--vscode-toolbar-hoverBackground,transparent))}',
    '.model-item:focus-visible{outline:1px solid var(--vscode-focusBorder);outline-offset:-1px}',
    '.model-item.active{background:var(--vscode-list-activeSelectionBackground,var(--vscode-button-background));color:var(--vscode-list-activeSelectionForeground,var(--vscode-button-foreground))}',
    '.model-item-top{display:flex;align-items:center;gap:6px;min-width:0}',
    '.model-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}',
    '.model-item.disabled .model-name{font-style:italic;opacity:.7}',
    '.model-check{flex-shrink:0;font-size:12px;font-weight:700}',
    '.model-meta{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;color:var(--vscode-descriptionForeground)}',
    '.model-item.active .model-meta{color:inherit;opacity:.8}',
    '.model-empty{padding:14px 12px;text-align:center;font-size:12px;color:var(--vscode-descriptionForeground)}',
    '.stepper{display:flex;gap:6px;align-items:center;padding:8px 10px;border:1px solid var(--vscode-widget-border);border-radius:6px;margin-bottom:8px;flex-wrap:wrap}',
    '.stepper .step{padding:2px 8px;border-radius:999px;background:var(--vscode-button-secondaryBackground)}',
    '.approval-terminal{color:#d18616;border-color:#d18616}',
    '.try-dots{display:flex;gap:4px;align-items:center}',
    '.try-dots::after{content:"Try 1/3";font-size:11px;color:var(--vscode-descriptionForeground)}',
    '.plan-card{border:1px solid var(--vscode-widget-border);border-radius:6px;padding:8px 10px;margin-bottom:8px}',
    '.approval-card{border:1px solid var(--vscode-widget-border);border-radius:6px;padding:8px 10px;margin-bottom:8px}',
    '.done-card{border:1px solid var(--vscode-widget-border);border-radius:6px;padding:8px 10px;margin-bottom:8px}',
    '.segmented{display:flex;gap:4px}.segmented button{padding:4px 10px}',
    '.mode-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}',
    '.mode-btn.active{background:var(--vscode-button-background);color:var(--vscode-button-foreground);border-color:var(--vscode-button-background)}',
    '.think-pick{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--vscode-descriptionForeground)}',
    '.think-pick select{background:var(--vscode-dropdown-background,var(--vscode-input-background));color:var(--vscode-dropdown-foreground,var(--vscode-input-foreground));border:1px solid var(--vscode-dropdown-border,var(--vscode-input-border,var(--vscode-widget-border)));border-radius:6px;padding:4px 6px;font:inherit;font-size:12px}',
    '.think-hint{font-size:11px;color:var(--vscode-descriptionForeground)}',
    '.history-panel{border:1px solid var(--vscode-widget-border);border-radius:6px;padding:8px;margin-bottom:8px}',
    '#history-search,#log-filter{width:100%;padding:6px;border-radius:4px;background:var(--vscode-input-background);border:1px solid var(--vscode-widget-border)}',
  ];
  return lines.join('\n');
}

/**
 * @returns {string} Chat CSS.
 */
function chatCss() {
  return [chatBaseCss(), pickerCss()].join('\n');
}

module.exports = { chatCss, chatBaseCss, pickerCss };
