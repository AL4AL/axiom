/**
 * Cost tracker: records token usage per session/mode/role/model,
 * computes cost from an injected pricing map, persists append-only
 * JSONL under .axiom/costs/{date}.jsonl, and aggregates totals.
 */

const fs = require('node:fs');
const path = require('node:path');

/**
 * @typedef {{inputPerMillion?: number, outputPerMillion?: number}} Price
 * @typedef {{session: string, mode: string, role: string, model: string, inputTokens: number, outputTokens: number}} Usage
 * @typedef {{pricing?: Record<string, Price>, fs?: typeof fs, baseDir?: string}} TrackerOptions
 */

/**
 * @param {Record<string, Price>} pricing
 * @param {Usage} usage
 * @returns {number}
 */
function buildComputeCost(pricing, usage) {
  const price = pricing[usage.model] ?? { inputPerMillion: 0, outputPerMillion: 0 };
  const inputCost = (usage.inputTokens / 1000000) * (price.inputPerMillion ?? 0);
  const outputCost = (usage.outputTokens / 1000000) * (price.outputPerMillion ?? 0);
  return inputCost + outputCost;
}

/**
 * @param {TrackerOptions} options
 * @param {Usage} usage
 * @returns {{cost: number, date: string}}
 */
function buildRecord(options, usage) {
  const pricing = options?.pricing ?? {};
  const fsImpl = /** @type {typeof fs} */ (options?.fs ?? fs);
  const baseDir = options?.baseDir ?? '.axiom/costs';
  const date = new Date().toISOString().slice(0, 10);
  const cost = buildComputeCost(pricing, usage);
  const line = JSON.stringify({ ...usage, cost, ts: new Date().toISOString() });
  fsImpl.mkdirSync(baseDir, { recursive: true });
  fsImpl.appendFileSync(path.join(baseDir, `${date}.jsonl`), `${line}\n`);
  return { cost, date };
}

/**
 * @param {TrackerOptions} options
 * @param {{date?: string, session?: string}} [filter]
 * @returns {{totalCost: number, records: number, byModel: Record<string, number>}}
 */
function buildAggregate(options, filter) {
  const fsImpl = /** @type {typeof fs} */ (options?.fs ?? fs);
  const baseDir = options?.baseDir ?? '.axiom/costs';
  const date = filter?.date ?? new Date().toISOString().slice(0, 10);
  const file = path.join(baseDir, `${date}.jsonl`);
  if (!fsImpl.existsSync(file)) return { totalCost: 0, records: 0, byModel: {} };
  /** @type {Record<string, number>} */
  const byModel = {};
  let totalCost = 0;
  let records = 0;
  const text = fsImpl.readFileSync(file, 'utf8');
  for (const line of text.split('\n')) {
    if (line.trim().length === 0) continue;
    const entry = /** @type {{cost: number, model: string, session: string}} */ (JSON.parse(line));
    if (filter?.session && entry.session !== filter.session) continue;
    totalCost += entry.cost;
    records += 1;
    byModel[entry.model] = (byModel[entry.model] ?? 0) + entry.cost;
  }
  return { totalCost, records, byModel };
}

/**
 * @param {TrackerOptions} [options]
 * @returns {{record: Function, aggregate: Function, computeCost: Function}}
 */
function createCostTracker(options) {
  const opts = options ?? {};
  const pricing = opts?.pricing ?? {};
  /**
   * @param {Usage} usage
   * @returns {number}
   */
  function computeCost(usage) {
    return buildComputeCost(pricing, usage);
  }
  /**
   * @param {Usage} usage
   * @returns {{cost: number, date: string}}
   */
  function record(usage) {
    return buildRecord(opts, usage);
  }
  /**
   * @param {{date?: string, session?: string}} [filter]
   * @returns {{totalCost: number, records: number, byModel: Record<string, number>}}
   */
  function aggregate(filter) {
    return buildAggregate(opts, filter);
  }
  return { record, aggregate, computeCost };
}

module.exports = { createCostTracker };
