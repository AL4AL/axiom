/**
 * Budget evaluation. A budget of null means unlimited (feature off).
 * Warns at warningThreshold of the session budget; hard-stops at 100%.
 */

/**
 * @param {{cost: number, sessionBudget?: number | null, monthlyBudget?: number | null, warningThreshold?: number}} options
 * @returns {{session: 'ok' | 'warn' | 'over', monthly: 'ok' | 'warn' | 'over', warning: boolean, over: boolean}}
 */
function evaluateBudget(options) {
  const threshold = options.warningThreshold ?? 0.8;
  return {
    session: levelFor(options.cost, options.sessionBudget ?? null, threshold),
    monthly: levelFor(options.cost, options.monthlyBudget ?? null, threshold),
    warning: levelFor(options.cost, options.sessionBudget ?? null, threshold) !== 'ok',
    over: shouldHardStop(options.cost, options.sessionBudget ?? null),
  };
}

/**
 * @param {number} cost
 * @param {number | null} budget
 * @param {number} threshold
 * @returns {'ok' | 'warn' | 'over'}
 */
function levelFor(cost, budget, threshold) {
  if (budget === null || budget <= 0) return 'ok';
  if (cost >= budget) return 'over';
  if (cost >= budget * threshold) return 'warn';
  return 'ok';
}

/**
 * @param {number} cost
 * @param {number | null} [sessionBudget]
 * @returns {boolean}
 */
function shouldHardStop(cost, sessionBudget) {
  if (sessionBudget === null || sessionBudget === undefined) return false;
  return cost >= sessionBudget;
}

module.exports = { evaluateBudget, shouldHardStop };
