/**
 * Render a markdown setup guide for missing indexing tools.
 * @param {{vectorDb: string | null, treeSitter: boolean, embedding: string | null}} detect
 * @returns {string}
 */
function buildSetupGuide(detect) {
  /** @type {string[]} */
  const lines = ['# Codebase indexing setup', ''];
  if (!detect.vectorDb) lines.push(...vectorDbSteps());
  if (!detect.treeSitter) lines.push(...treeSitterSteps());
  if (!detect.embedding) lines.push(...embeddingSteps());
  if (lines.length <= 2) lines.push('All required tools detected. Nothing to install.');
  return lines.join('\n');
}

/**
 * @returns {string[]}
 */
function vectorDbSteps() {
  return [
    '## Vector database (missing)',
    '',
    '- Ubuntu/Debian: `sudo apt install sqlite3` then load sqlite-vec via `.load ./vec0.so`',
    '- macOS: `brew install sqlite3-vec`',
    '- Or run Qdrant: `docker run -p 6333:6333 qdrant/qdrant`',
    '- Or install Weaviate / Milvus standalone per their docs',
    '',
  ];
}

/**
 * @returns {string[]}
 */
function treeSitterSteps() {
  return [
    '## Tree-sitter (missing)',
    '',
    '- Install: `npm i -g tree-sitter-cli` or `brew install tree-sitter`',
    '',
  ];
}

/**
 * @returns {string[]}
 */
function embeddingSteps() {
  return [
    '## Embeddings (missing)',
    '',
    '- Install Ollama: `curl -fsSL https://ollama.com/install.sh | sh`',
    '- Pull a model: `ollama pull nomic-embed-text`',
    '',
  ];
}

module.exports = { buildSetupGuide };
