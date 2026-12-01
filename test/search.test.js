/** Mapping Tapline search responses to the seam, and its failures. */
import assert from 'node:assert/strict'
import { afterEach, describe, it, mock } from 'node:test'
import { mapSearchResponse } from '../src/index.js'
import { buildHarness, buildSearchResult, invokeTool, readText, stubFetch } from './helpers.js'

afterEach(() => mock.restoreAll())

describe('mapSearchResponse', () => {
  it('maps title, description and date, and skips results without a web URL', () => {
    const mapped = mapSearchResponse({
      results: [
        buildSearchResult(),
        buildSearchResult({ url: 'javascript:alert(1)' }),
        buildSearchResult({ url: 'https://example.com/', title: '', description: null, published_at: null }),
      ],
    })
    assert.deepEqual(mapped, {
      sources: [
        { url: 'https://www.deepseek.com/en/harness/', title: 'DeepSeek Harness', snippet: 'DeepSeek Harness is now in public preview.', publishedAt: '2026-08-12T00:00:00Z' },
        { url: 'https://example.com/' },
      ],
      truncated: false,
    })
  })

  it('rejects a body without a results array', () => {
    assert.throws(() => mapSearchResponse({ error: 'x' }), /results is not an array/)
  })
})

describe('search through the seam', () => {
  it('lets the seam own the final source count', async () => {
    stubFetch({ results: ['a', 'b', 'c'].map(name => buildSearchResult({ url: `https://${name}.test/` })) })
    const { ctx } = await buildHarness({ env: { TAPLINE_API_KEY: 'tap_env' } })
    const result = await ctx.web.search({ query: 'q', maxResults: 2 })
    assert.equal(result.sources.length, 2)
    assert.equal(result.truncated, true)
  })

  it('reports a Tapline error with its code and message', async () => {
    stubFetch({ code: 'insufficient_credits', message: 'No credits left.' }, { status: 402 })
    const { ctx } = await buildHarness({ env: { TAPLINE_API_KEY: 'tap_env' } })
    await assert.rejects(ctx.web.search({ query: 'q' }), { code: 'WEB_PROVIDER_ERROR', message: /HTTP 402: insufficient_credits: No credits left\./ })
  })

  it('renders web_search sources for the model', async () => {
    stubFetch({ results: [buildSearchResult()] })
    const { ctx } = await buildHarness({ env: { TAPLINE_API_KEY: 'tap_env' } })
    const result = await invokeTool(ctx, 'web_search', { queries: ['deepseek harness'] })
    assert.equal(result.isError, false)
    assert.match(readText(result), /\[DeepSeek Harness\]\(https:\/\/www\.deepseek\.com\/en\/harness\/\)/)
  })
})
