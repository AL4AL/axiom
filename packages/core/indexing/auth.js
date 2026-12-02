/**
 * Build the embedding endpoint {url, headers} from config. Secrets are
 * never persisted here — the caller supplies the key, we only shape it.
 */

/**
 * @param {{baseUrl?: string, apiKey?: string, model?: string}} config
 * @returns {{url: string, headers: Record<string, string>, model: string}}
 */
function getEmbeddingEndpoint(config) {
  const baseUrl = config.baseUrl ?? 'https://api.openai.com/v1/embeddings';
  /** @type {Record<string, string>} */
  const headers = { 'Content-Type': 'application/json' };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
  return { url: baseUrl, headers, model: config.model ?? 'text-embedding-3-small' };
}

module.exports = { getEmbeddingEndpoint };
