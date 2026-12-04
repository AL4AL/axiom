/**
 * Diff review: unified diff parsing + HTML rendering + git apply accept/reject.
 * Pure parsing (no `vscode`); `git apply` runs via injected spawnFn.
 */

/**
 * @typedef {{file: string, hunkIndex: number, marker: string, lines: string[], raw: string}} DiffHunk
 */

const _HunkHeader = /^@@ -(\d+),?(\d*) \+(\d+),?(\d*) @@/;

/**
 * Checks whether a line starts a new file section.
 * @param {string} line - Diff line.
 * @returns {boolean} True when a file header.
 */
function isFileHeader(line) {
  return line.startsWith('diff --git') || line.startsWith('--- ') || line.startsWith('+++ ');
}

/**
 * Parses unified diff text into per-file hunks.
 * @param {string} text - Unified diff text.
 * @returns {DiffHunk[]} Parsed hunks.
 */
function parseUnifiedDiff(text) {
  /** @type {DiffHunk[]} */
  const hunks = [];
  /** @type {string[]} */
  const lines = (text ?? '').split('\n');
  let file = 'unknown';
  let index = 0;
  for (const line of lines) {
    if (line.startsWith('diff --git')) {
      index = 0;
      file = line.replace('diff --git ', '').trim().split(' ').pop() ?? file;
      continue;
    }
    if (line.startsWith('+++ ')) {
      file = line.slice(4).trim().replace(/^b\//, '');
      continue;
    }
    if (line.startsWith('--- ') || isFileHeader(line)) continue;
    if (line.startsWith('@@') && _HunkHeader.test(line)) {
      index += 1;
      hunks.push({ file, hunkIndex: index, marker: line, lines: [], raw: `${line}\n` });
      continue;
    }
    if (hunks.length > 0) {
      const current = hunks[hunks.length - 1];
      if (line.startsWith('+') || line.startsWith('-') || line.startsWith(' ') || line === '') {
        current.lines.push(line);
        current.raw += `${line}\n`;
      }
    }
  }
  return hunks;
}

/**
 * Builds side-by-side-ish HTML for hunks with nonce CSP.
 * @param {DiffHunk[]} hunks - Parsed hunks.
 * @param {string} [nonce] - CSP nonce.
 * @returns {string} HTML document.
 */
function buildDiffHtml(hunks, nonce) {
  const n = nonce ?? 'diff-nonce';
  /** @type {string[]} */
  const blocks = [];
  for (const hunk of hunks ?? []) {
    const m = /\+(\d+)/.exec(hunk.marker ?? '');
    let cur = m ? Number(m[1]) : 1;
    const body = hunk.lines
      .map((l) => {
        const cls = l.startsWith('+') ? 'add' : l.startsWith('-') ? 'del' : '';
        const isDel = l.startsWith('-') && !l.startsWith('+++');
        const lineNo = cur;
        if (!isDel) cur += 1;
        const title = `${hunk.file}:${lineNo}`;
        return `<pre data-line="${lineNo}" title="${escapeHtml(title)}" class="${cls}"><span class="line-no">${lineNo}</span> ${escapeHtml(l)}</pre>`;
      })
      .join('');
    blocks.push(
      `<section data-file="${escapeHtml(hunk.file)}" class="hunk"><h3>${escapeHtml(hunk.marker)} <a href="#" data-file="${escapeHtml(hunk.file)}:1" title="${escapeHtml(hunk.file)}:1">${escapeHtml(hunk.file)}:1</a></h3>${body}</section>`
    );
  }
  const css = [
    'body{margin:0;padding:14px;font-family:var(--vscode-font-family);font-size:var(--vscode-font-size);color:var(--vscode-foreground)}',
    '.hunk{border:1px solid var(--vscode-widget-border);border-radius:6px;margin-bottom:10px;overflow:auto}',
    '.hunk h3{margin:0;padding:8px 10px;font-size:12px;background:var(--vscode-sideBar-background,var(--vscode-editor-background));border-bottom:1px solid var(--vscode-widget-border)}',
    'pre{margin:0;padding:2px 10px;font-family:var(--vscode-editor-font-family);font-size:12px;white-space:pre-wrap}',
    'pre.add{background:var(--vscode-diffEditor-insertedTextBackground,rgba(0,255,0,.08))}',
    'pre.del{background:var(--vscode-diffEditor-removedTextBackground,rgba(255,0,0,.08))}',
  ].join('\n');
  const lines = [
    '<html><head>',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${n}'; style-src 'nonce-${n}';">`,
    `<style nonce="${n}">${css}</style>`,
    '</head><body>',
    `<main>${blocks.join('') || '<p>No hunks</p>'}</main>`,
    '</body></html>',
  ];
  return lines.join('');
}

/**
 * Escapes HTML special characters.
 * @param {string} text - Raw text.
 * @returns {string} Escaped text.
 */
function escapeHtml(text) {
  return (text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Applies one hunk via `git apply` through the injected spawnFn.
 * @param {DiffHunk} hunk - Hunk to accept.
 * @param {Function|{spawnFn?: Function, cwd?: string}} [spawnOrOpts] - spawnFn or opts.
 * @returns {Promise<{ok: boolean, error?: string}>} Apply outcome.
 */
async function acceptHunk(hunk, spawnOrOpts) {
  const spawnFn = /** @type {Function|undefined} */ (
    typeof spawnOrOpts === 'function' ? spawnOrOpts : spawnOrOpts?.spawnFn
  );
  const patch = `diff --git a/${hunk.file} b/${hunk.file}\n--- a/${hunk.file}\n+++ b/${hunk.file}\n${hunk.raw}`;
  if (typeof spawnFn !== 'function') return { ok: false, error: 'no-spawn-fn' };
  try {
    const out = await spawnFn('git', ['apply', '--index'], patch);
    if (out && out.ok === false) return { ok: false, error: out.error ?? 'apply-failed' };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `apply-failed:${err instanceof Error ? err.message : String(err)}` };
  }
}

/**
 * Rejects a hunk (no-op locally; records the rejection).
 * @param {DiffHunk} hunk - Hunk to reject.
 * @param {Function|{spawnFn?: Function, cwd?: string}} [spawnOrOpts] - Unused; kept symmetric.
 * @returns {Promise<{ok: boolean, file: string, hunkIndex: number}>} Rejection outcome.
 */
async function rejectHunk(hunk, spawnOrOpts) {
  void spawnOrOpts;
  return { ok: true, file: hunk.file, hunkIndex: hunk.hunkIndex };
}

module.exports = { parseUnifiedDiff, buildDiffHtml, acceptHunk, rejectHunk, escapeHtml };
