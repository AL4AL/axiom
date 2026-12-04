/**
 * Chat webview client script (runs inside the webview, nonce-CSP).
 * Pure DOM wiring: send, Enter handling, chips, welcome visibility,
 * message rendering, and Kilo-style model pickers (search, price,
 * context) per Thinker/Doer/Reviewer role. No modules.
 */

/**
 * @returns {string[]} Core chat script lines (messages, input, chips).
 */
function coreLines() {
  const lines = [
    'const vscode=acquireVsCodeApi();',
    'const $=id=>document.getElementById(id);',
    'const input=$("input"),send=$("send"),list=$("messages"),empty=$("empty"),status=$("status");',
    'const roles=["thinker","doer","reviewer"];const ROLE_LABELS={thinker:"Thinker",doer:"Doer",reviewer:"Reviewer"};',
    'function fileLink(file,line){return `<a href="#" data-file="${esc(file)}" data-line="${line}" title="${esc(file)}:${line}">${esc(file)}:${line}</a>`}',
    'function linkify(text){return esc(text).replace(/([\\w./-]+):(\\d+)/g,(m,f,l)=>fileLink(f,l))}',
    'function doRevert(){vscode.postMessage({type:"revert"})}',
    'function doRetry(){vscode.postMessage({type:"retry"})}',
    'function doStop(){vscode.postMessage({type:"stop"})}',
    'function filterHistory(q){q=(q||"").toLowerCase();const l=$("history-list");if(!l)return;for(const el of l.children){el.hidden=!el.textContent.toLowerCase().includes(q)}}',
    'function bindUx(){const n=$("newTask");if(n)n.addEventListener("click",()=>vscode.postMessage({type:"newTask"}));const s=$("stop");if(s)s.addEventListener("click",doStop);const r=$("retry");if(r)r.addEventListener("click",doRetry);const v=$("revert");if(v)v.addEventListener("click",doRevert);const q=$("history-search");if(q)q.addEventListener("input",()=>filterHistory(q.value));const f=$("log-filter");if(f)f.addEventListener("change",()=>vscode.postMessage({type:"logFilter",value:f.value}))}',
    'function esc(s){return String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")}',
    'function md(s){',
    'const code=[];s=esc(s).replace(/```([\\s\\S]*?)```/g,(m,c)=>{code.push(c);return "\\u0001"+(code.length-1)+"\\u0001"});',
    's=s.replace(/`([^`]+)`/g,"<code>$1</code>").replace(/\\*\\*([^*]+)\\*\\*/g,"<strong>$1</strong>").replace(/(https?:\\/\\/[^\\s<]+)/g,`<a href="$1" target="_blank" rel="noopener">$1</a>`);',
    's=s.replace(/\\u0001(\\d+)\\u0001/g,(m,i)=>"<pre><code>"+code[Number(i)]+"</code></pre>");',
    'return s;}',
    'function showWelcome(){$("empty").hidden=list.children.length>0;syncSend()}',
    'function autosize(){input.style.height="auto";input.style.height=Math.min(input.scrollHeight,120)+"px"}',
    'function syncSend(){send.disabled=!input.value.trim()}',
    'function scroll(){list.scrollTop=list.scrollHeight}',
    'function addMsg(role,text){',
    'const div=document.createElement("div");div.className="msg "+role;',
    'const head=document.createElement("span");head.className="role";head.textContent=role==="user"?"You":role==="system"?"System":"Axiom";',
    'const body=document.createElement("span");body.innerHTML=role==="user"?esc(text):md(text);',
    'div.append(head,body);list.append(div);showWelcome();scroll();}',
    'function sendMsg(){',
    'const text=input.value.trim();if(!text)return;',
    'addMsg("user",text);input.value="";autosize();syncSend();',
    'status.textContent="Sending…";vscode.postMessage({type:"chat",text});}',
    'send.addEventListener("click",sendMsg);',
    'input.addEventListener("input",()=>{autosize();syncSend()});',
    'input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMsg()}});',
    'document.querySelectorAll(".empty .chip").forEach(b=>b.addEventListener("click",()=>{input.value=b.textContent.trim();autosize();syncSend();input.focus()}));',
  ];
  return lines;
}

/**
 * @returns {string[]} Picker head lines (state, formatting, labels).
 */
function headLines() {
  const lines = [
    'const picks={};for(const r of roles)picks[r]={btn:$(r+"Btn"),cur:$(r+"Cur"),pop:$(r+"Pop"),search:$(r+"Search"),listEl:$(r+"List")};',
    'let catalog=null,openRole=null,hi=0,visible=[];',
    'let modelFetchStartedAt=0,modelFetchTimer=0;',
    'function fetchElapsed(){const secs=Math.max(0,Math.floor((Date.now()-modelFetchStartedAt)/1000));$("model-fetch-elapsed").textContent="Elapsed: "+secs+"s"}',
    'function setModelFetch(d){const panel=$("model-fetch-status"),message=$("model-fetch-message"),bar=panel.querySelector(".model-fetch-progress"),providers=d.providers||[];panel.hidden=false;panel.classList.remove("complete","error","idle");if(d.active){if(!modelFetchTimer){modelFetchStartedAt=d.startedAt||Date.now();modelFetchTimer=window.setInterval(fetchElapsed,1000)}const names=providers.map(p=>({openrouter:"OpenRouter",llamaCpp:"llama.cpp",ollama:"Ollama"}[p]||p));message.textContent=names.length?"Fetching "+names.join(", ")+" models…":"Checking enabled providers and preparing model lists…";bar.setAttribute("aria-valuetext",message.textContent);fetchElapsed();return}if(modelFetchTimer){window.clearInterval(modelFetchTimer);modelFetchTimer=0}const seconds=Math.max(0,Math.round((d.elapsedMs||Date.now()-modelFetchStartedAt)/1000));$("model-fetch-elapsed").textContent="Elapsed: "+seconds+"s";const count=d.modelCount||0,refreshCount=d.refreshCount||0;panel.classList.add(refreshCount?"complete":providers.length?"error":"idle");message.textContent=refreshCount?"Loaded "+refreshCount+" models in "+seconds+"s.":(providers.length?(count?"Refresh failed in "+seconds+"s. Showing "+count+" cached models; check connection or API key.":"No models loaded in "+seconds+"s. Check provider settings, API key, or connection."):(count?"No provider requests started; showing "+count+" cached models.":"No provider requests started. Check provider enablement and API keys."));bar.setAttribute("aria-valuetext",message.textContent)}',
    'function mid(m){return typeof m==="string"?m:(m&&m.id)||""}',
    'function mname(m){if(typeof m==="string")return m;return m&&m.name&&m.name!==m.id?m.name:mid(m)}',
    'function trimNum(v){return v%1===0?String(v):v.toFixed(1)}',
    'function fmtCtx(n){if(n>=1000000)return trimNum(n/1000000)+"M";if(n>=1000)return trimNum(n/1000)+"K";return String(n)}',
    'function fmtPrice(per1M){if(per1M<0)return "—";if(per1M===0)return "Free";if(per1M<0.01)return "$"+per1M.toFixed(4)+"/1M";return "$"+per1M.toFixed(2)+"/1M"}',
    'function priceText(m){if(!m||typeof m!=="object")return "";const p=m.promptPrice,c=m.completionPrice;if(p==null&&c==null)return "";if((p||0)===0&&(c||0)===0)return "Free";const parts=[];if(p!=null)parts.push(fmtPrice(p*1000000)+" in");if(c!=null)parts.push(fmtPrice(c*1000000)+" out");return parts.join(" · ")}',
    'function metaText(m){const id=mid(m),name=mname(m),parts=[];if(name!==id)parts.push(id);if(m&&m.contextLength)parts.push(fmtCtx(m.contextLength)+" context");const pr=priceText(m);if(pr)parts.push(pr);return parts.join(" · ")}',
    'function activeFor(role){if(!catalog||!catalog.active)return null;return catalog.active[role]||null}',
    'function findModel(provider,modelId){if(!catalog)return null;const g=(catalog.groups||[]).find(x=>x.provider===provider);if(!g)return null;return (g.models||[]).find(m=>mid(m)===modelId)||null}',
    'function buttonLabel(role){if(!catalog)return "Loading models…";const a=activeFor(role);if(role==="reviewer"&&!a)return "Disabled";if(!a||!a.modelId)return "No models — connect a provider";const found=findModel(a.provider,a.modelId);return mname(found||a.modelId)+(found?"":" (saved)")}',
    'function renderButtons(){for(const r of roles)picks[r].cur.textContent=buttonLabel(r)}',
  ];
  return lines;
}

/**
 * @returns {string[]} Picker render lines (groups, rows, list, catalog).
 */
function renderLines() {
  const lines = [
    'function groupsWithSaved(role){const groups=(catalog&&catalog.groups)||[];const a=activeFor(role);const out=groups.map(g=>({provider:g.provider,label:g.label,models:(g.models||[]).slice()}));if(!a||!a.modelId)return out;const hit=out.some(g=>g.provider===a.provider&&(g.models||[]).some(m=>mid(m)===a.modelId));if(hit)return out;const saved={id:a.modelId,name:a.modelId,contextLength:null,promptPrice:null,completionPrice:null};const g=out.find(x=>x.provider===a.provider);if(g)g.models.push(saved);else out.unshift({provider:a.provider,label:a.provider,models:[saved]});return out}',
    'function matches(m,label,q){if(!q)return true;const k=q.toLowerCase();return mid(m).toLowerCase().includes(k)||mname(m).toLowerCase().includes(k)||String(label||"").toLowerCase().includes(k)}',
    'function buildItem(role,provider,model,isActive){',
    'const b=document.createElement("button");b.type="button";b.className="model-item"+(isActive?" active":"");b.dataset.provider=provider;b.dataset.model=mid(model);b.setAttribute("role","option");b.setAttribute("aria-selected",String(isActive));',
    'const top=document.createElement("span");top.className="model-item-top";',
    'const nm=document.createElement("span");nm.className="model-name";nm.textContent=mname(model)+(findModel(provider,mid(model))?"":" (saved)");top.append(nm);',
    'if(isActive){const ck=document.createElement("span");ck.className="model-check";ck.textContent="✓";top.append(ck)}',
    'b.append(top);const meta=metaText(model);',
    'if(meta){const mt=document.createElement("span");mt.className="model-meta";mt.textContent=meta;b.append(mt)}',
    'b.addEventListener("click",()=>choose(role,provider,mid(model)));return b}',
    'function disabledRow(role){',
    'const b=document.createElement("button");b.type="button";b.className="model-item disabled"+(activeFor(role)?"":" active");b.dataset.provider="";b.dataset.model="disabled";b.setAttribute("role","option");b.setAttribute("aria-selected",String(!activeFor(role)));',
    'const top=document.createElement("span");top.className="model-item-top";const nm=document.createElement("span");nm.className="model-name";nm.textContent="Disabled";top.append(nm);',
    'if(!activeFor(role)){const ck=document.createElement("span");ck.className="model-check";ck.textContent="✓";top.append(ck)}',
    'b.append(top);const mt=document.createElement("span");mt.className="model-meta";mt.textContent="Reviewer is off — chat is unaffected";b.append(mt);',
    'b.addEventListener("click",()=>chooseDisabled(role));return b}',
    'function emptyRow(text){const d=document.createElement("div");d.className="model-empty";d.textContent=text;return d}',
    'function appendItem(role,g,m,listEl){const a=activeFor(role);const isActive=!!(a&&a.provider===g.provider&&a.modelId===mid(m));listEl.append(buildItem(role,g.provider,m,isActive));visible.push({provider:g.provider,modelId:mid(m)})}',
    'function renderGroup(role,g,q,listEl){const models=(g.models||[]).filter(m=>matches(m,g.label,q));if(!models.length)return;const h=document.createElement("div");h.className="model-group";h.textContent=g.label;listEl.append(h);for(const m of models)appendItem(role,g,m,listEl)}',
    'function renderList(role){const p=picks[role],q=p.search.value.trim(),listEl=p.listEl;listEl.replaceChildren();visible=[];if(!catalog){listEl.append(emptyRow("Loading models…"));return}renderListGroups(role,q,listEl)}',
    'function renderListGroups(role,q,listEl){const groups=groupsWithSaved(role);let any=false;if(role==="reviewer"&&(!q||"disabled".includes(q.toLowerCase()))){listEl.append(disabledRow(role));visible.push({disabled:true});any=true}for(const g of groups){const before=visible.length;renderGroup(role,g,q,listEl);if(visible.length>before)any=true}if(!any)listEl.append(emptyRow(q?"No models match: "+q:"No models — connect a provider in Settings"));applyHi()}',
    'function renderModels(d){catalog=d;const s=vscode.getState()||{};vscode.setState({groups:d.groups||[],active:d.active||null,mode:s.mode,thinkingLevel:s.thinkingLevel});renderButtons();if(openRole&&!picks[openRole].pop.hidden)renderList(openRole)}',
  ];
  return lines;
}

/**
 * @returns {string[]} Picker wire lines (open/close, keys, messages).
 */
function wireLines() {
  const lines = [
    'function applyHi(){if(!openRole)return;const items=[...picks[openRole].listEl.querySelectorAll(".model-item")];items.forEach((el,i)=>el.classList.toggle("highlight",i===hi));const cur=items[hi];if(cur)cur.scrollIntoView({block:"nearest"})}',
    'function setHi(i){if(!visible.length)return;hi=(i+visible.length)%visible.length;applyHi()}',
    'function defaultHi(role){const a=activeFor(role);if(role==="reviewer"&&!a)return 0;const idx=visible.findIndex(v=>a&&!v.disabled&&v.provider===a.provider&&v.modelId===a.modelId);return idx>=0?idx:0}',
    'function choose(role,provider,modelId){vscode.postMessage({type:"selectModel",role,provider,modelId});closePop();picks[role].btn.focus()}',
    'function chooseDisabled(role){vscode.postMessage({type:"selectModel",role,disabled:true});closePop();picks[role].btn.focus()}',
    'function pickHi(role){const v=visible[hi];if(!v)return;if(v.disabled)chooseDisabled(role);else choose(role,v.provider,v.modelId)}',
    'function positionPop(role){const p=picks[role];const r=p.btn.getBoundingClientRect();const w=p.pop.offsetWidth;if(r.left+w>window.innerWidth-12){p.pop.style.left="auto";p.pop.style.right="0"}else{p.pop.style.left="0";p.pop.style.right="auto"}}',
    'function openPop(role){closePop();openRole=role;const p=picks[role];p.pop.hidden=false;positionPop(role);p.btn.setAttribute("aria-expanded","true");p.search.value="";renderList(role);hi=defaultHi(role);applyHi();p.search.focus()}',
    'function closePop(){if(!openRole)return;const p=picks[openRole];p.pop.hidden=true;p.btn.setAttribute("aria-expanded","false");openRole=null;visible=[]}',
    'for(const r of roles){const p=picks[r];p.btn.addEventListener("click",()=>{if(openRole===r)closePop();else openPop(r)});p.search.addEventListener("input",()=>{hi=0;renderList(r)});p.search.addEventListener("keydown",e=>onSearchKey(e,r))}',
    'function onSearchKey(e,r){if(e.key==="ArrowDown"){e.preventDefault();setHi(hi+1);return}if(e.key==="ArrowUp"){e.preventDefault();setHi(hi-1);return}if(e.key==="Enter"){e.preventDefault();pickHi(r);return}if(e.key==="Escape"){e.preventDefault();closePop();picks[r].btn.focus()}}',
    'document.addEventListener("click",e=>{if(openRole&&!e.target.closest(".model-pick"))closePop()});',
    'document.addEventListener("keydown",e=>{if(e.key==="Escape"&&openRole){const r=openRole;closePop();picks[r].btn.focus()}});',
    'function syncModeThinking(mode,thinkingLevel){if(mode)document.querySelectorAll(".mode-btn").forEach(b=>{const on=b.dataset.mode===mode;b.setAttribute("aria-pressed",String(on));b.classList.toggle("active",on)});const t=$("thinkingLevel");if(t&&thinkingLevel)t.value=thinkingLevel;const s=vscode.getState()||{};vscode.setState({groups:s.groups,active:s.active,mode:mode||s.mode,thinkingLevel:thinkingLevel||s.thinkingLevel})}',
    'function bindModeThinking(){document.querySelectorAll(".mode-btn").forEach(b=>b.addEventListener("click",()=>{const mode=b.dataset.mode;syncModeThinking(mode,$("thinkingLevel").value);vscode.postMessage({type:"setMode",mode})}));const t=$("thinkingLevel");if(t)t.addEventListener("change",()=>{syncModeThinking(document.querySelector(".mode-btn.active")?.dataset.mode||"code",t.value);vscode.postMessage({type:"setThinkingLevel",thinkingLevel:t.value})})} ',
    'window.addEventListener("message",e=>{',
    'const d=e.data||{};if(d.type==="models"){renderModels(d);return}',
    'if(d.type==="modeSync"){syncModeThinking(d.mode,d.thinkingLevel);return}',
    'if(d.type==="modelsLoading"){setModelFetch(d);return}',
    'if(d.type==="clear"){list.replaceChildren();showWelcome();return}',
    'if(d.type==="status"){$("status").textContent=d.text||"";return}',
    'if(d.text!=null)addMsg(d.role||"assistant",d.text);});',
    'const saved=vscode.getState()||{};if(saved.groups)renderModels(saved);if(saved.mode||saved.thinkingLevel)syncModeThinking(saved.mode,saved.thinkingLevel);',
    'setModelFetch({active:true,providers:[]});',
    'vscode.postMessage({type:"modelsRequest"});',
    'bindModeThinking();bindUx();input.focus();autosize();syncSend();showWelcome();scroll();',
  ];
  return lines;
}

/**
 * @returns {string} Client script body (without <script> tags).
 */
function chatScript() {
  return [coreLines(), headLines(), renderLines(), wireLines()].flat().join('\n');
}

/**
 * @param {string} nonce - CSP nonce.
 * @returns {string} Script tag.
 */
function chatScriptTag(nonce) {
  return `<script nonce="${nonce}">${chatScript()}</script>`;
}

module.exports = { chatScript, chatScriptTag };
