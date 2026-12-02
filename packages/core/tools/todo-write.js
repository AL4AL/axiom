/**
 * todo_write tool — explicit task list stored in session state, rendered in webview.
 * todos: [{content, status}] status in pending|in_progress|completed.
 */

/**
 * @typedef {{content: string, status: string}} Todo
 */

/**
 * @param {{todos: Todo[]}} input
 * @returns {{ok: boolean, error?: string, result?: {count: number, inProgress: number}}}
 */
function execute(input) {
  const todos = input?.todos;
  if (!Array.isArray(todos)) return { ok: false, error: 'todos is required' };
  const invalid = todos.find((todo) => !isTodo(todo));
  if (invalid) return { ok: false, error: `invalid-todo:${String(invalid)}` };
  const inProgress = todos.filter((todo) => todo.status === 'in_progress').length;
  return { ok: true, result: { count: todos.length, inProgress } };
}

/**
 * @param {unknown} value
 * @returns {value is Todo}
 */
function isTodo(value) {
  if (!value || typeof value !== 'object') return false;
  const record = /** @type {Record<string, unknown>} */ (value);
  if (typeof record.content !== 'string') return false;
  return ['pending', 'in_progress', 'completed'].includes(String(record.status));
}

/**
 * @param {Todo[]} todos
 * @returns {{pending: number, inProgress: number, completed: number}}
 */
function summarize(todos) {
  const pending = todos.filter((todo) => todo.status === 'pending').length;
  const inProgress = todos.filter((todo) => todo.status === 'in_progress').length;
  const completed = todos.filter((todo) => todo.status === 'completed').length;
  return { pending, inProgress, completed };
}

module.exports = { execute, isTodo, summarize };
