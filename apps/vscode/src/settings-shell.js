const core = require('../../../packages/core');
const { renderProvidersPane } = require('./providers-pane');

/**
 * Settings panel shell: collapsible sidebar, responsive layout, strict
 * minimum-width guard, and the served panes (Providers, Models,
 * Notifications). Pure HTML builders, no vscode dep, unit-testable.
 */

/** Below this viewport width the panel forces the sidebar hidden. */
const MIN_WIDTH = 560;

/** Shared form styles (cards, fields, buttons) used by every settings form. */
const FORM_CSS = [
  'body{margin:0;padding:20px;font-family:var(--vscode-font-family);font-size:var(--vscode-font-size);color:var(--vscode-foreground);background:var(--vscode-editor-background)}',
  '.wrap{max-width:640px;margin:0 auto;display:flex;flex-direction:column;gap:16px}',
  '.card{border:1px solid var(--vscode-widget-border);border-radius:8px;padding:16px;background:var(--vscode-sideBar-background,var(--vscode-editor-background))}',
  '.card h1{margin:0 0 4px;font-size:16px}',
  '.card h2{margin:0 0 10px;font-size:14px}',
  '.hint{color:var(--vscode-descriptionForeground);font-size:12px;margin:0 0 8px}',
  '.row{display:flex;align-items:center;gap:8px;padding:6px 0;cursor:pointer}',
  '.row input{accent-color:var(--vscode-focusBorder);width:16px;height:16px;flex-shrink:0}',
  '.field{display:block;padding:6px 0;font-size:12px;color:var(--vscode-descriptionForeground)}',
  '.field input,.field select{display:block;width:100%;margin-top:4px;padding:6px 8px;background:var(--vscode-input-background);border:1px solid var(--vscode-input-border,var(--vscode-widget-border));border-radius:4px;color:var(--vscode-input-foreground);font:inherit;font-size:13px;box-sizing:border-box}',
  '.field input:focus,.field select:focus{outline:1px solid var(--vscode-focusBorder);outline-offset:0}',
  '.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}',
  'button{padding:6px 14px;border-radius:4px;border:1px solid transparent;background:var(--vscode-button-background);color:var(--vscode-button-foreground);cursor:pointer;font:inherit;font-size:13px}',
  'button:hover{background:var(--vscode-button-hoverBackground)}',
  'button:disabled{opacity:0.6;cursor:default}',
  'button.secondary{background:var(--vscode-button-secondaryBackground);color:var(--vscode-button-secondaryForeground)}',
  'button.secondary:hover{background:var(--vscode-button-secondaryHoverBackground,var(--vscode-button-secondaryBackground))}',
  'button:focus-visible{outline:1px solid var(--vscode-focusBorder);outline-offset:1px}',
  '.status{min-height:16px;margin:8px 0 0;font-size:12px;color:var(--vscode-descriptionForeground)}',
  '.status.error{color:var(--vscode-errorForeground,var(--vscode-testing-icon-failed))}',
  '.status.ok{color:var(--vscode-foreground)}',
  '.card.disabled{opacity:0.6}',
  '.field input:disabled{opacity:0.55}',
  '.models{max-height:160px;overflow:auto;margin:10px 0 0;padding-left:22px;color:var(--vscode-descriptionForeground);font-size:12px}',
].join('\n');

/** Shell layout styles: topbar, sidebar, panes, responsive breakpoints. */
const SHELL_CSS = [
  'body{padding:0;display:flex;flex-direction:column;height:100vh}',
  '#topbar{display:flex;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid var(--vscode-widget-border);background:var(--vscode-editor-background)}',
  '#topbar h1{margin:0;font-size:15px}',
  '#toggleBtn{padding:2px 10px;font-size:16px;line-height:1}',
  '#toggleBtn:disabled{opacity:0.45;cursor:default}',
  '#layout{display:flex;flex:1;min-height:0;overflow-x:auto}',
  '#sidebar{width:216px;flex:0 0 auto;border-right:1px solid var(--vscode-widget-border);padding:12px 8px;overflow-y:auto;background:var(--vscode-sideBar-background,var(--vscode-editor-background))}',
  '#sidebar.hidden{display:none}',
  '.nav-section{margin-bottom:14px}',
  '.nav-section h3{margin:8px 8px 6px;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:var(--vscode-descriptionForeground)}',
  '.nav-item{display:block;width:100%;text-align:left;background:transparent;border:0;color:var(--vscode-foreground);padding:7px 10px;border-radius:6px;cursor:pointer;font:inherit;font-size:13px}',
  '.nav-item:hover:not(:disabled){background:var(--vscode-list-hoverBackground,var(--vscode-toolbar-hoverBackground,transparent))}',
  '.nav-item.active{background:var(--vscode-list-activeSelectionBackground,var(--vscode-button-background));color:var(--vscode-list-activeSelectionForeground,var(--vscode-button-foreground))}',
  '.nav-item.disabled{opacity:0.45;cursor:default}',
  '.nav-item.disabled:hover{background:transparent}',
  '#content{flex:1;min-width:320px;min-height:0;padding:20px;overflow-y:auto}',
  '.pane[hidden]{display:none}',
  '.wrap{max-width:720px}',
  '@media (max-width:760px){#sidebar{width:192px}#content{padding:16px}}',
  '@media (max-width:560px){#sidebar{display:none}#content{padding:12px}}',
].join('\n');

/**
 * @param {string} id - Input id.
 * @param {boolean} checkedValue - Initial check state.
 * @param {string} label - Visible label.
 * @returns {string} Checkbox row HTML.
 */
function checkboxRow(id, checkedValue, label) {
  const checked = checkedValue ? ' checked' : '';
  return `<label class="row"><input type="checkbox" id="${id}"${checked}> ${label}</label>`;
}

/**
 * @param {string} id - Input id.
 * @param {number|null} value - Initial value (null renders blank).
 * @param {string} label - Visible label.
 * @returns {string} Number field HTML.
 */
function numberRow(id, value, label) {
  const text = value === null || value === undefined ? '' : String(value);
  return `<label class="field">${label} <input type="number" id="${id}" value="${text}"></label>`;
}

/**
 * Notifications pane content (sounds). Fragment only — the shell script
 * wires the controls, so this stays script-free.
 * @param {{enabled?: boolean, onComplete?: boolean, onNeedsYou?: boolean, onError?: boolean, onBatchComplete?: boolean, cooldownMs?: number|null, volume?: number|null}} raw - Saved sounds config.
 * @returns {string} Fragment HTML.
 */
function renderSoundsSection(raw) {
  const cfg = core.parseSoundsConfig(raw);
  const lines = [
    '<section class="card"><h1>Axiom Sound Notifications</h1>',
    '<p class="hint">Play a sound when tasks finish, need you, or error.</p>',
    checkboxRow('enabled', cfg.enabled, 'Master switch'),
    checkboxRow('onComplete', cfg.onComplete, 'On complete'),
    checkboxRow('onNeedsYou', cfg.onNeedsYou, 'On needs you'),
    checkboxRow('onError', cfg.onError, 'On error'),
    checkboxRow('onBatchComplete', cfg.onBatchComplete, 'On batch complete'),
    numberRow('cooldownMs', cfg.cooldownMs, 'Cooldown ms (blank = off)'),
    numberRow('volume', cfg.volume, 'Volume 0-100 (blank = system)'),
    '<div class="actions"><button id="listen" class="secondary">Listen</button> <button id="test">Test sound</button> <button id="save" class="secondary">Save</button></div>',
    '</section>',
  ];
  return lines.join('');
}

/**
 * Providers pane content: one setup card per supported provider
 * (OpenRouter cloud, llama.cpp local, Ollama local). Moved to
 * `providers-pane.js`; re-exported here for existing callers.
 */

/**
 * @param {string[]} values - Option values.
 * @param {string} selected - Value to mark selected.
 * @returns {string} Options HTML.
 */
function selectOptions(values, selected) {
  return values.map((v) => `<option${v === selected ? ' selected' : ''}>${v}</option>`).join('');
}

/**
 * Models pane content: role model mapping, mode, thinking level, web search, cache TTL.
 * @param {{thinkerModel?: string, doerModel?: string, searchMode?: string, cacheTtl?: string, mode?: string, thinkingLevel?: string}} [providers] - Saved mapping.
 * @returns {string} Fragment HTML.
 */
function renderModelsPane(providers) {
  const thinker = providers?.thinkerModel ?? '';
  const doer = providers?.doerModel ?? '';
  const searchMode = providers?.searchMode ?? 'provider_executed';
  const cacheTtl = providers?.cacheTtl ?? '5m';
  const mode = providers?.mode ?? 'code';
  const thinkingLevel = providers?.thinkingLevel ?? 'medium';
  const lines = [
    '<section class="card">',
    '<h2>Models</h2>',
    '<p class="hint">Assign a model id to each role, plus mode and thinking (reasoning effort). Changes apply on the next message.</p>',
    `<label class="field">Think role model <input type="text" id="thinkerModel" value="${thinker}" placeholder="e.g. openai/gpt-4o"></label>`,
    `<label class="field">Do role model <input type="text" id="doerModel" value="${doer}" placeholder="e.g. openai/gpt-4o-mini"></label>`,
    `<label class="field">Mode <select id="mode">${selectOptions(['plan', 'code', 'ask', 'debug'], mode)}</select></label>`,
    `<label class="field">Thinking level (reasoning effort) <select id="thinkingLevel">${selectOptions(['low', 'medium', 'high'], thinkingLevel)}</select></label>`,
    `<label class="field">Web search mode <select id="searchMode">${selectOptions(['provider_executed', 'local_fallback'], searchMode)}</select></label>`,
    `<label class="field">Cache TTL <select id="cacheTtl">${selectOptions(['5m', '1h', '30m', '12h'], cacheTtl)}</select></label>`,
    '<div class="actions"><button id="saveModels">Save models</button></div>',
    '<p id="status-models" class="status" role="status" aria-live="polite"></p>',
    '</section>',
  ];
  return lines.join('');
}

/** Shell script: one acquire, nav/collapse/resize guards, all pane wiring. */
const SHELL_SCRIPT = [
  'const vscode=acquireVsCodeApi();',
  'const state=vscode.getState()||{};',
  'let active=state.tab||"providers";',
  'let collapsed=!!state.collapsed;',
  'const sidebar=document.getElementById("sidebar");',
  'const toggleBtn=document.getElementById("toggleBtn");',
  'function narrow(){return window.innerWidth<560;}',
  'function apply(){',
  'document.querySelectorAll(".nav-item[data-tab]").forEach(b=>b.classList.toggle("active",b.dataset.tab===active));',
  'document.querySelectorAll(".pane").forEach(p=>p.hidden=p.dataset.pane!==active);',
  'sidebar.classList.toggle("hidden",collapsed||narrow());',
  'toggleBtn.disabled=narrow();',
  'toggleBtn.textContent=collapsed?"›":"‹";',
  'toggleBtn.setAttribute("aria-expanded",String(!collapsed&&!narrow()));}',
  'toggleBtn.addEventListener("click",()=>{collapsed=!collapsed;vscode.setState({tab:active,collapsed});apply();});',
  'document.querySelectorAll(".nav-item[data-tab]:not(:disabled)").forEach(b=>b.addEventListener("click",()=>{active=b.dataset.tab;vscode.setState({tab:active,collapsed});apply();}));',
  'window.addEventListener("resize",apply);',
  'function num(id){const v=document.getElementById(id).value;return v===""?null:Number(v);}',
  'document.getElementById("test").addEventListener("click",()=>vscode.postMessage({type:"test"}));',
  'document.getElementById("save").addEventListener("click",()=>vscode.postMessage({type:"save",value:{enabled:document.getElementById("enabled").checked,onComplete:document.getElementById("onComplete").checked,onNeedsYou:document.getElementById("onNeedsYou").checked,onError:document.getElementById("onError").checked,onBatchComplete:document.getElementById("onBatchComplete").checked,cooldownMs:num("cooldownMs"),volume:num("volume")}}));',
  'function val(id){const e=document.getElementById(id);return e?e.value:"";}',
  'function isOn(p){const e=document.getElementById("enabled-"+p);return e?e.checked:true;}',
  'function syncEnabled(p){const on=isOn(p);const sec=document.querySelector("section[data-provider=\\""+p+"\\"]");if(sec){sec.classList.toggle("disabled",!on);sec.setAttribute("aria-disabled",String(!on));}["fetch-"+p,"test-"+p,"save-"+p,"baseUrl-"+p,"apiKey-"+p].forEach(id=>{const el=document.getElementById(id);if(el)el.disabled=!on;});}',
  'function setBusy(p,busy,verb){const off=!isOn(p);["fetch-"+p,"test-"+p,"save-"+p].forEach(id=>{const el=document.getElementById(id);if(el)el.disabled=busy||off;});const save=document.getElementById("save-"+p);if(save)save.textContent=busy?(verb||"Working…"):"Save provider";}',
  'function setStatus(p,text,error){const s=document.getElementById("status-"+p);if(!s)return;s.textContent=text||"";s.classList.toggle("error",Boolean(error)&&Boolean(text));s.classList.toggle("ok",!error&&Boolean(text));}',
  '["openrouter","llamaCpp","ollama"].forEach(p=>{syncEnabled(p);',
  'document.getElementById("enabled-"+p).addEventListener("change",e=>{syncEnabled(p);setStatus(p,e.target.checked?"Enabling…":"Disabling…",false);vscode.postMessage({type:"toggleProvider",provider:p,enabled:e.target.checked});});',
  'document.getElementById("fetch-"+p).addEventListener("click",()=>{setBusy(p,true,"Fetching…");setStatus(p,"",false);vscode.postMessage({type:"fetchModels",provider:p,baseUrl:val("baseUrl-"+p),apiKey:val("apiKey-"+p)});});',
  'document.getElementById("test-"+p).addEventListener("click",()=>{setBusy(p,true,"Testing…");setStatus(p,"",false);vscode.postMessage({type:"testConnection",provider:p,baseUrl:val("baseUrl-"+p),apiKey:val("apiKey-"+p)});});',
  'document.getElementById("save-"+p).addEventListener("click",()=>{setBusy(p,true,"Saving…");setStatus(p,"Saving…",false);vscode.postMessage({type:"saveProvider",provider:p,baseUrl:val("baseUrl-"+p),apiKey:val("apiKey-"+p)});});});',
  'document.getElementById("saveModels").addEventListener("click",()=>{const b=document.getElementById("saveModels");if(b){b.disabled=true;b.textContent="Saving…";}setStatus("models","Saving…",false);vscode.postMessage({type:"saveProvider",value:{thinkerModel:document.getElementById("thinkerModel").value,doerModel:document.getElementById("doerModel").value,mode:document.getElementById("mode").value,thinkingLevel:document.getElementById("thinkingLevel").value,searchMode:document.getElementById("searchMode").value,cacheTtl:document.getElementById("cacheTtl").value}});});',
  'document.getElementById("permission")?.addEventListener("change",()=>{const v=document.getElementById("permission").value;vscode.postMessage({type:"saveProvider",value:{defaultAction:v.includes("Auto")?"auto":v.includes("Deny")?"deny":"ask"}});});',
  'window.addEventListener("message",e=>{const d=e.data||{};',
  'if(d.type==="providerResult"){const p=d.provider||"";',
  'if(!p){const b=document.getElementById("saveModels");if(b){b.disabled=false;b.textContent="Save models";}setStatus("models",d.ok?"Saved.":("Error: "+(d.error||"Something went wrong.")),!d.ok);return;}',
  'if(d.op==="toggle"){if(!d.ok){const t=document.getElementById("enabled-"+p);if(t)t.checked=!t.checked;syncEnabled(p);}setStatus(p,d.ok?(isOn(p)?"Enabled.":"Disabled."):("Error: "+(d.error||"Could not switch provider.")),!d.ok);return;}',
  'setBusy(p,false);setStatus(p,d.ok?(d.op==="save"?"Saved.":"Done."):("Error: "+(d.error||"Something went wrong.")),!d.ok);',
  'if(d.ok&&d.op==="save"){const k=document.getElementById("apiKey-"+p);if(k){k.value="";k.placeholder="••••••••••";}}return;}',
  'if(d.type!=="models"||!d.provider)return;const list=document.getElementById("models-"+d.provider);if(!list)return;list.replaceChildren();',
  '(d.models||[]).slice(0,50).forEach(m=>{const li=document.createElement("li");li.textContent=(m&&m.id)||String(m);list.append(li);});});',
  'apply();',
].join('\n');

/**
 * Full settings panel document: topbar toggle, sidebar, single active pane.
 * @param {{sidebarHtml: string, panes: Record<string, string>, activeId?: string, nonce: string}} options - Shell inputs.
 * @returns {string} HTML document (no remote resources, no inline handlers).
 */
function renderSettingsPanel(options) {
  const { sidebarHtml, panes, nonce } = options;
  const active = options.activeId ?? 'providers';
  const order = ['providers', 'models', 'notifications'];
  const panesHtml = order
    .map(
      (id) =>
        `<div class="pane" data-pane="${id}"${id === active ? '' : ' hidden'}>${panes[id] ?? ''}</div>`
    )
    .join('');
  const lines = [
    '<!DOCTYPE html><html><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src https: data:">`,
    `<style nonce="${nonce}">${FORM_CSS}\n${SHELL_CSS}</style>`,
    '</head><body>',
    '<header id="topbar"><button id="toggleBtn" type="button" aria-expanded="true" title="Show or hide the sidebar">‹</button><h1>Axiom Settings</h1></header>',
    `<div id="layout">${sidebarHtml}<main id="content"><div class="wrap">${panesHtml}</div></main></div>`,
    `<script nonce="${nonce}">${SHELL_SCRIPT}</script>`,
    '</body></html>',
  ];
  return lines.join('');
}

module.exports = {
  MIN_WIDTH,
  FORM_CSS,
  SHELL_CSS,
  renderSoundsSection,
  renderProvidersPane,
  renderModelsPane,
  renderSettingsPanel,
};
