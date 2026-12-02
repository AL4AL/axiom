/**
 * Event types and envelope helpers (Feature 2).
 * Full envelope, dual sequences, TEXT_DELTA persisted, strict history set.
 * Pure core, no `vscode`. History derives by filtering this log.
 */

/**
 * @typedef {'model_request'|'model_response'|'text_delta'|'tool_call'|'tool_result'|'message_received'|'agent_spawned'|'agent_completed'|'error'|'approval_request'|'approval_response'|'user_message_enqueued'|'context_compacted'|'session_started'|'session_ended'} EventType
 * @typedef {{identifier: string, type: EventType, agentIdentifier: string, turnIdentifier: string, timestamp: string, sessionSequence: number, agentSequence: number, sessionIdentifier: string, data: object}} AxiomEvent
 */

const EventTypes = {
  MODEL_REQUEST: 'model_request',
  MODEL_RESPONSE: 'model_response',
  TEXT_DELTA: 'text_delta',
  TOOL_CALL: 'tool_call',
  TOOL_RESULT: 'tool_result',
  MESSAGE_RECEIVED: 'message_received',
  AGENT_SPAWNED: 'agent_spawned',
  AGENT_COMPLETED: 'agent_completed',
  ERROR: 'error',
  APPROVAL_REQUEST: 'approval_request',
  APPROVAL_RESPONSE: 'approval_response',
  USER_MESSAGE_ENQUEUED: 'user_message_enqueued',
  CONTEXT_COMPACTED: 'context_compacted',
  SESSION_STARTED: 'session_started',
  SESSION_ENDED: 'session_ended',
};

const HistoryTypes = [
  'user_message_enqueued',
  'model_response',
  'tool_call',
  'tool_result',
  'message_received',
];

/**
 * @param {EventType} type
 * @returns {boolean} true when the type enters LLM history
 */
function isHistoryType(type) {
  return HistoryTypes.includes(type);
}

/**
 * Totally orders events: sessionSequence primary, agentSequence breaks ties.
 * @param {AxiomEvent} left
 * @param {AxiomEvent} right
 * @returns {number}
 */
function compareEvents(left, right) {
  if (left.sessionSequence !== right.sessionSequence) {
    return left.sessionSequence - right.sessionSequence;
  }
  return left.agentSequence - right.agentSequence;
}

/**
 * Derives LLM history from an event log. Unknown types are skipped so a
 * future reader debugs an old session. TEXT_DELTA never enters history.
 * @param {AxiomEvent[]} events
 * @returns {Array<{role: string, content: unknown, eventIdentifier: string}>}
 */
function deriveHistory(events) {
  const sorted = [...events].sort(compareEvents);
  const history = [];
  for (const event of sorted) {
    if (!isHistoryType(event.type)) continue;
    history.push(mapToMessage(event));
  }
  return history;
}

/**
 * @param {AxiomEvent} event
 * @returns {{role: string, content: unknown, eventIdentifier: string}}
 */
function mapToMessage(event) {
  const data = /** @type {Record<string, unknown>} */ (event.data ?? {});
  if (event.type === EventTypes.USER_MESSAGE_ENQUEUED) {
    return { role: 'user', content: data.text ?? '', eventIdentifier: event.identifier };
  }
  if (event.type === EventTypes.MESSAGE_RECEIVED) {
    return { role: 'user', content: data.message ?? '', eventIdentifier: event.identifier };
  }
  if (event.type === EventTypes.MODEL_RESPONSE) {
    return { role: 'assistant', content: data.text ?? '', eventIdentifier: event.identifier };
  }
  if (event.type === EventTypes.TOOL_CALL) {
    return { role: 'assistant', content: data.toolCall ?? data, eventIdentifier: event.identifier };
  }
  return { role: 'tool', content: data.result ?? data, eventIdentifier: event.identifier };
}

/**
 * Truncates a torn trailing JSONL line; keeps all valid prefix lines.
 * @param {string} text
 * @returns {{lines: string[], truncated: boolean}}
 */
function splitJsonl(text) {
  if (!text.trim()) return { lines: [], truncated: false };
  const rawLines = text.split('\n');
  const lines = [];
  let truncated = false;
  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      JSON.parse(trimmed);
      lines.push(trimmed);
    } catch {
      truncated = true;
      break;
    }
  }
  return { lines, truncated };
}

module.exports = {
  EventTypes,
  HistoryTypes,
  compareEvents,
  deriveHistory,
  isHistoryType,
  splitJsonl,
};
