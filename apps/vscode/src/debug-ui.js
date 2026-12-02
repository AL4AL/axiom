/**
 * Debug UI: log box config, log source list, guide HTML.
 * Pure helpers + injected-vscode factory; no top-level require.
 */

/**
 * @typedef {{logBoxHeight?: number, logSources?: string[]}} DebugPanelOptions
 */

const DefaultLogBoxHeight = 180;

/** @type {string[]} */
const DefaultLogSources = ['extension-host', 'agent-events', 'terminal', 'workspace'];

/**
 * Builds the guide HTML shown in the debug panel.
 * @param {{guide?: string, nonce?: string}} options - Guide markdown and nonce.
 * @returns {string} HTML fragment.
 */
function buildGuideHtml(options) {
  const guide = options?.guide ?? '';
  const nonce = options?.nonce ?? 'debug-nonce';
  const lines = [
    '<pre class="guide"></pre>',
    `<script nonce="${nonce}">document.querySelector(".guide").textContent = ${JSON.stringify(guide)};</script>`,
  ];
  return lines.join('');
}

/**
 * Creates the debug panel controller.
 * @param {{vscode?: any, logBoxHeight?: number, logSources?: string[]}} [deps] - Panel deps.
 * @returns {{logBoxHeight: number, logSources: string[], buildGuideHtml: Function, setLogHeight: Function, render: Function}} Panel.
 */
function createDebugPanel(deps) {
  let logBoxHeight = deps?.logBoxHeight ?? DefaultLogBoxHeight;
  /** @type {string[]} */
  const logSources = [...(deps?.logSources ?? DefaultLogSources)];

  const panel = {
    logBoxHeight,
    logSources,
    buildGuideHtml,
    /**
     * Updates the log box height in pixels.
     * @param {number} height - New height.
     * @returns {number} Applied height.
     */
    setLogHeight(height) {
      logBoxHeight = height;
      panel.logBoxHeight = height;
      return logBoxHeight;
    },
    /**
     * Renders the panel HTML with a log box and guide.
     * @param {{guide?: string, nonce?: string}} [options] - Render options.
     * @returns {string} HTML document.
     */
    render(options) {
      const nonce = options?.nonce ?? 'debug-nonce';
      const sources = logSources.map((s) => `<li><span class="chip">${s}</span></li>`).join('');
      const css = [
        'body{margin:0;padding:14px;font-family:var(--vscode-font-family);font-size:var(--vscode-font-size);color:var(--vscode-foreground)}',
        '.panel{max-width:760px;margin:0 auto;display:flex;flex-direction:column;gap:12px}',
        'ul.sources{display:flex;gap:6px;flex-wrap:wrap;list-style:none;padding:0;margin:0}',
        '.chip{border:1px solid var(--vscode-widget-border);border-radius:999px;padding:2px 10px;font-size:11px;color:var(--vscode-descriptionForeground)}',
        `#logbox{height:${logBoxHeight}px;overflow:auto;border:1px solid var(--vscode-widget-border);border-radius:6px;background:var(--vscode-textCodeBlock-background);padding:10px;font-family:var(--vscode-editor-font-family);font-size:12px}`,
        '.guide{white-space:pre-wrap;background:transparent;border:1px dashed var(--vscode-widget-border);border-radius:6px;padding:10px;font-size:12px;color:var(--vscode-descriptionForeground)}',
      ].join('\n');
      const lines = [
        '<html><head>',
        `<style nonce="${nonce}">${css}</style>`,
        '</head><body><div class="panel">',
        `<ul class="sources">${sources}</ul>`,
        '<div id="logbox" role="log" aria-label="Debug log"></div>',
        buildGuideHtml({ guide: options?.guide, nonce }),
        '</div></body></html>',
      ];
      return lines.join('');
    },
  };
  return panel;
}

/**
 * Alias for the panel factory.
 * @param {{vscode?: any, logBoxHeight?: number, logSources?: string[]}} [deps] - Panel deps.
 * @returns {{logBoxHeight: number, logSources: string[], buildGuideHtml: Function, setLogHeight: Function, render: Function}} Panel.
 */
function createDebugPanelWithVscode(deps) {
  return createDebugPanel(deps);
}

module.exports = {
  createDebugPanel,
  createDebugPanelWithVscode,
  buildGuideHtml,
  DefaultLogBoxHeight,
  DefaultLogSources,
};
