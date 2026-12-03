/**
 * Reviewer capability descriptor (pure data, no `vscode`).
 * Aligned with review-feedback tool shape {file,line,issue,suggestion}.
 * Empty unacceptedItems = approve/done. MaxRetries null = reviewer judges.
 */
const REVIEWER_CAPABILITIES = {
  requires: ['review_feedback'],
  supportedFeedback: ['tool_call:review_feedback', 'structured_output:review_feedback'],
  feedbackMechanism: 'tool_call',
  requiredCapabilities: ['read_files', 'search_codebase'],
  minContextTokens: 32000,
  maxRetries: null,
  unacceptedItemsSchema: {
    type: 'array',
    items: {
      type: 'object',
      required: ['file', 'line', 'issue'],
      properties: {
        file: { type: 'string' },
        line: { type: 'number' },
        issue: { type: 'string' },
        suggestion: { type: 'string' },
      },
    },
  },
};

/**
 * Returns a detached copy of the reviewer capabilities descriptor.
 * @returns {object} Capabilities copy.
 */
function getReviewerCapabilities() {
  return JSON.parse(JSON.stringify(REVIEWER_CAPABILITIES));
}

module.exports = { REVIEWER_CAPABILITIES, getReviewerCapabilities };
