/**
 * Select memories for prompt injection: recency sort, token estimate
 * (chars / 4), capped at maxTokens.
 */

/**
 * @typedef {{type: string, content: string, confidence?: number, tags?: string[], ts?: number}} Memory
 */

/**
 * @param {string} text
 * @returns {number}
 */
function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

/**
 * @param {Memory[]} memories
 * @param {{maxTokens?: number}} [options]
 * @returns {Memory[]}
 */
function selectMemories(memories, options) {
  const maxTokens = options?.maxTokens ?? 1000;
  const sorted = memories.slice().sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0));
  /** @type {Memory[]} */
  const picked = [];
  let used = 0;
  for (const memory of sorted) {
    const cost = estimateTokens(memory.content);
    if (used + cost > maxTokens) continue;
    used += cost;
    picked.push(memory);
  }
  return picked;
}

/**
 * @param {Memory[]} memories
 * @param {{maxTokens?: number}} [options]
 * @returns {string}
 */
function buildMemoryPrompt(memories, options) {
  const picked = selectMemories(memories, options);
  if (picked.length === 0) return '';
  const lines = picked.map((m) => `- [${m.type}] ${m.content}`);
  return ['Memories:', ...lines].join('\n');
}

module.exports = { selectMemories, buildMemoryPrompt, estimateTokens };
