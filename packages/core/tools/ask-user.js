/**
 * ask_user tool — structured multiple-choice question.
 * Surfaces as webview dialog, resolves via TOOL_RESULT. Answer only returned.
 */

/**
 * @typedef {{question: string, options: string[]}} Question
 * @typedef {{questions: Question[], answers?: string[]}} AskInput
 */

/**
 * @param {AskInput} input
 * @returns {{ok: boolean, error?: string, result?: {awaitingUser: boolean, questions: Question[]}}}
 */
function execute(input) {
  const questions = input?.questions;
  if (!isQuestionList(questions)) return { ok: false, error: 'questions is required' };
  return { ok: true, result: { awaitingUser: true, questions } };
}

/**
 * @param {unknown} value
 * @returns {value is Question[]}
 */
function isQuestionList(value) {
  if (!Array.isArray(value) || value.length === 0) return false;
  return value.every((entry) => isQuestion(entry));
}

/**
 * @param {unknown} entry
 * @returns {boolean}
 */
function isQuestion(entry) {
  if (!entry || typeof entry !== 'object') return false;
  const record = /** @type {Record<string, unknown>} */ (entry);
  return typeof record.question === 'string' && Array.isArray(record.options);
}

/**
 * @param {Question[]} questions
 * @param {string[]} answers
 * @returns {{ok: boolean, error?: string, result?: string[]}}
 */
function resolveAnswers(questions, answers) {
  if (questions.length !== answers.length) return { ok: false, error: 'answers length mismatch' };
  return { ok: true, result: answers };
}

module.exports = { execute, resolveAnswers };
