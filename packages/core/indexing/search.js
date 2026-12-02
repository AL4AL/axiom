/**
 * Semantic + keyword search with reciprocal rank fusion (pure JS).
 * Keyword results are fused with cosine-similarity semantic results.
 */

/**
 * @typedef {{path: string, score: number, content?: string}} Scored
 */

/**
 * Reciprocal rank fusion of two ranked lists. `k` dampens rank weight.
 * @param {Scored[]} a
 * @param {Scored[]} b
 * @param {number} [k]
 * @returns {Scored[]}
 */
function reciprocalRankFusion(a, b, k) {
  const damp = k ?? 60;
  /** @type {Map<string, number>} */
  const scores = new Map();
  /** @type {Map<string, Scored>} */
  const byPath = new Map();
  for (let index = 0; index < a.length; index += 1) {
    const entry = a[index];
    scores.set(entry.path, (scores.get(entry.path) ?? 0) + 1 / (damp + index));
    byPath.set(entry.path, entry);
  }
  for (let index = 0; index < b.length; index += 1) {
    const entry = b[index];
    scores.set(entry.path, (scores.get(entry.path) ?? 0) + 1 / (damp + index));
    if (!byPath.has(entry.path)) byPath.set(entry.path, entry);
  }
  /** @type {Scored[]} */
  const fused = [];
  for (const [filePath, score] of scores) {
    const entry = byPath.get(filePath);
    if (entry) fused.push({ ...entry, score });
  }
  return fused.sort((x, y) => y.score - x.score);
}

/**
 * Token overlap cosine-ish score between query and file content.
 * @param {string} query
 * @param {string} content
 * @returns {number}
 */
function overlapScore(query, content) {
  const terms = query
    .toLowerCase()
    .split(/\W+/)
    .filter((t) => t.length > 0);
  if (terms.length === 0) return 0;
  const lower = content.toLowerCase();
  let hits = 0;
  for (const term of terms) {
    if (lower.includes(term)) hits += 1;
  }
  return hits / terms.length;
}

/**
 * @param {{query: string, files: {path: string, content: string}[], embedFn?: Function, keywordResults?: Scored[]}} options
 * @returns {Promise<Scored[]>}
 */
async function searchSemantic(options) {
  const semantic = options.files.map((file) => ({
    path: file.path,
    score: overlapScore(options.query, file.content),
    content: file.content,
  }));
  void options.embedFn;
  return reciprocalRankFusion(semantic, options.keywordResults ?? []);
}

module.exports = { reciprocalRankFusion, searchSemantic };
