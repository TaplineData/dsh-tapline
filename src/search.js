/**
 * `TaplineSearchProvider`: a `WebSearchProvider` for the DeepSeek Harness web
 * seam (`ctx.web`), backed by Tapline's `GET /v1/brave-search/search`.
 * @module dsh-tapline/search
 */

import { WebError } from '@deepseek-ai/dsh-web'
import { buildRequestUrl, callTapline } from './http.js'

/** The id the provider registers under; `searchProvider: tapline` selects it. */
export const PROVIDER_ID = 'tapline'

const SEARCH_PATH = '/v1/brave-search/search'

export class TaplineSearchProvider {
  /**
   * @param {() => Promise<string | undefined>} resolveApiKey - reads the key per call.
   */
  constructor(resolveApiKey) {
    this.id = PROVIDER_ID
    this.title = 'Tapline'
    this.description = {
      en: 'Brave Search results through the Tapline API. Needs TAPLINE_API_KEY; each search spends Tapline credits.',
      zh: '通过 Tapline API 返回 Brave Search 结果。需要 TAPLINE_API_KEY；每次搜索消耗 Tapline 积分。',
    }
    this.resolveApiKey = resolveApiKey
  }

  /** The seam forbids network calls here; the key check is in {@link ready}. */
  available() {
    return true
  }

  /** True when a key is set, so `web_search` is offered only then. */
  async ready() {
    return (await this.resolveApiKey()) !== undefined
  }

  /**
   * @param {{ query: string, maxResults?: number }} request
   * @param {AbortSignal} [signal]
   */
  async search(request, signal) {
    const apiKey = await this.resolveApiKey()
    if (apiKey === undefined) {
      throw new WebError('Tapline search needs TAPLINE_API_KEY. Get a key at https://tapline.sh.', 'WEB_PROVIDER_UNAVAILABLE')
    }
    try {
      const payload = await callTapline({ url: buildRequestUrl(SEARCH_PATH, { query: request.query }), apiKey, signal })
      return mapSearchResponse(payload)
    } catch (error) {
      if (signal?.aborted) throw new WebError('Tapline search aborted', 'WEB_ABORTED', { cause: error })
      throw new WebError(`Tapline search failed: ${error.message}`, 'WEB_PROVIDER_ERROR', { cause: error })
    }
  }
}

/**
 * Map the web results of a search response to the seam's sources. The seam
 * enforces `maxResults` on the way back.
 */
export function mapSearchResponse(payload) {
  if (!Array.isArray(payload?.results)) throw new TypeError('response.results is not an array')
  const sources = []
  for (const result of payload.results) {
    if (typeof result?.url !== 'string' || !/^https?:\/\//u.test(result.url)) continue
    sources.push({
      url: result.url,
      ...typeof result.title === 'string' && result.title ? { title: result.title } : {},
      ...typeof result.description === 'string' && result.description ? { snippet: result.description } : {},
      ...typeof result.published_at === 'string' && result.published_at ? { publishedAt: result.published_at } : {},
    })
  }
  return { sources, truncated: false }
}
