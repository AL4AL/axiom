/**
 * Reviewer capability descriptor (pure data, no `vscode`).
 */

const REVIEWER_CAPABILITIES = {
  requires: ['review_feedback'],
  maxRetries: null,
  unacceptedItemsSchema: {
    type: 'array',
    items: {
      type: 'object',
      required: ['id', 'reason', 'suggestion'],
      properties: {
        id: { type: 'string' },
        reason: { type: 'string' },
        suggestion: { type: 'string' },
        file: { type: 'string' },
        hunk: { type: 'integer' },
      },
    },
  },
};

/**
 * Returns a detached copy of the reviewer capabilities descriptor.
 * @returns {{requires: string[], maxRetries: number|null, unacceptedItemsSchema: object}} Capabilities copy.
 */
function getReviewerCapabilities() {
  return /** @type {{requires: string[], maxRetries: number|null, unacceptedItemsSchema: object}} */ ({
    requires: [...REVIEWER_CAPABILITIES.requires],
    maxRetries: REVIEWER_CAPABILITIES.maxRetries,
    unacceptedItemsSchema: JSON.parse(JSON.stringify(REVIEWER_CAPABILITIES.unacceptedItemsSchema)),
  });
}

module.exports = { REVIEWER_CAPABILITIES, getReviewerCapabilities };
