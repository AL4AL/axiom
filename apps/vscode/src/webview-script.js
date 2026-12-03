/**
 * Chat webview client script (runs inside the webview, nonce-CSP).
 * Pure DOM wiring: send, Enter handling, chips, welcome visibility,
 * and message rendering with minimal escaped markdown. No modules.
 */

/**
 * @returns {string} Client script body (without <script> tags).
 */
function chatScript() {
  const lines = [
    'const vscode=acquireVsCodeApi();',
    'const $=id=>document.getElementById(id);',
    'const input=$("input"),send=$("send"),list=$("messages"),empty=$("empty"),status=$("status");',
    'const sels={thinker:$("thinkerSel"),doer:$("doerSel"),reviewer:$("reviewerSel")};',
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
    'document.querySelectorAll(".chip").forEach(b=>b.addEventListener("click",()=>{input.value=b.textContent.trim();autosize();syncSend();input.focus()}));',
    'function fillOptions(sel,groups){',
    'sel.replaceChildren();',
    'if(!groups.length){const o=document.createElement("option");o.value="";o.textContent="No models — connect a provider in Settings";sel.append(o);return}',
    'groups.forEach(g=>{const og=document.createElement("optgroup");og.label=g.label;',
    '(g.models||[]).forEach(m=>{const o=document.createElement("option");o.value=g.provider+"|"+m;o.textContent=m;og.append(o)});sel.append(og)});}',
    'function fillSelect(sel,groups,want,allowDisabled){',
    'fillOptions(sel,groups);',
    'if(allowDisabled){const o=document.createElement("option");o.value="disabled";o.textContent="Disabled";sel.prepend(o)}',
    'const val=want||"";',
    'if([...sel.options].some(o=>o.value===val)){sel.value=val;return}',
    'if(val&&val!=="disabled"){const modelId=val.split("|")[1];',
    'if(modelId){const o=document.createElement("option");o.value=val;o.textContent=modelId+" (saved)";sel.append(o);sel.value=val;return}}',
    'sel.selectedIndex=allowDisabled?1:0;}',
    'function renderModels(d){',
    'const groups=d.groups||[];',
    'vscode.setState({groups,active:d.active||null});',
    'fillSelect(sels.thinker,groups,d.active?.thinker?d.active.thinker.provider+"|"+d.active.thinker.modelId:"",false);',
    'fillSelect(sels.doer,groups,d.active?.doer?d.active.doer.provider+"|"+d.active.doer.modelId:"",false);',
    'const rev=d.active?.reviewer;',
    'fillSelect(sels.reviewer,groups,rev?rev.provider+"|"+rev.modelId:"disabled",true);}',
    'for(const[role,sel]of Object.entries(sels)){',
    'sel.addEventListener("change",()=>{',
    'if(sel.value==="disabled"){vscode.postMessage({type:"selectModel",role,disabled:true});return}',
    'const[provider,modelId]=sel.value.split("|");if(modelId)vscode.postMessage({type:"selectModel",role,provider,modelId});});}',
    'window.addEventListener("message",e=>{',
    'const d=e.data||{};if(d.type==="models"){renderModels(d);return}',
    'if(d.type==="clear"){list.replaceChildren();showWelcome();return}',
    'if(d.type==="status"){$("status").textContent=d.text||"";return}',
    'if(d.text!=null)addMsg(d.role||"assistant",d.text);});',
    'const saved=vscode.getState()||{};if(saved.groups)renderModels(saved);',
    'vscode.postMessage({type:"modelsRequest"});',
    'input.focus();autosize();syncSend();showWelcome();scroll();',
  ];
  return lines.join('\n');
}

/**
 * @param {string} nonce - CSP nonce.
 * @returns {string} Script tag.
 */
function chatScriptTag(nonce) {
  return `<script nonce="${nonce}">${chatScript()}</script>`;
}

module.exports = { chatScript, chatScriptTag };
