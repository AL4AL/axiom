/**
 * Extract memory candidates from a conversation with regex/heuristic
 * markers (remember / always / prefer / fact-style lines), plus a
 * prompt builder for LLM-based extraction.
 */

/**
 * @typedef {{type: string, content: string, confidence: number, tags: string[]}} Candidate
 */

const MARKERS = [
  { pattern: /\bremember\b/i, type: 'fact' },
  { pattern: /\balways\b/i, type: 'preference' },
  { pattern: /\bprefer\b/i, type: 'preference' },
  { pattern: /\bnever\b/i, type: 'correction' },
];

/**
 * @param {string[]} conversation - Chat lines (role/content flattened).
 * @returns {Candidate[]}
 */
function extractMemories(conversation) {
  /** @type {Candidate[]} */
  const candidates = [];
  for (const line of conversation) {
    const marker = MARKERS.find((m) => m.pattern.test(line));
    if (marker)
      candidates.push({ type: marker.type, content: line.trim(), confidence: 0.8, tags: [] });
  }
  return candidates;
}

/**
 * @param {string[]} conversation
 * @param {string[]} [existing]
 * @returns {string}
 */
function buildExtractionPrompt(conversation, existing) {
  const known = (existing ?? []).map((entry) => `- ${entry}`).join('\n');
  return [
    'Extract durable memories (facts, preferences, corrections) from this conversation.',
    'Return JSON array of {type, content, confidence, tags}.',
    known ? `Already known:\n${known}` : 'No memories yet.',
    'Conversation:',
    conversation.join('\n'),
  ].join('\n');
}

module.exports = { extractMemories, buildExtractionPrompt };
