/**
 * The plugin in a real Harness composition: off without a key, opt-in for
 * web_search, the key sources, and disposal.
 */
import assert from 'node:assert/strict'
import { afterEach, describe, it, mock } from 'node:test'
import { PLATFORMS } from '../src/index.js'
import { buildHarness, buildSearchResult, buildStandInProvider, listOfferedTools, readCall, stubFetch } from './helpers.js'

afterEach(() => mock.restoreAll())

const TOOL_NAMES = PLATFORMS.map(platform => platform.tool).sort()

describe('without TAPLINE_API_KEY', () => {
  it('offers no tapline_* tool and no Tapline web_search, and sends nothing', async () => {
    const api = stubFetch({ results: [] })
    const { ctx } = await buildHarness()
    assert.deepEqual(await listOfferedTools(ctx), [])
    assert.equal(await ctx.web.searchReady(), false)
    assert.equal(api.mock.callCount(), 0)
  })

  it('leaves an unpinned web_search on the provider Harness picks today', async () => {
    const api = stubFetch({ results: [] })
    const { ctx } = await buildHarness({ web: {}, extraProviders: [buildStandInProvider()] })
    const result = await ctx.web.search({ query: 'q' })
    assert.equal(result.sources[0].url, 'https://deepseek-search-api.test/')
    assert.deepEqual(await listOfferedTools(ctx), ['web_search'])
    assert.equal(api.mock.callCount(), 0)
  })
})

describe('with TAPLINE_API_KEY', () => {
  it('offers the six platform tools and web_search', async () => {
    const { ctx } = await buildHarness({ env: { TAPLINE_API_KEY: 'tap_env' } })
    assert.deepEqual(await listOfferedTools(ctx), [...TOOL_NAMES, 'web_search'].sort())
    assert.deepEqual(TOOL_NAMES, ['tapline_google_maps', 'tapline_instagram', 'tapline_linkedin', 'tapline_tiktok', 'tapline_x', 'tapline_youtube'])
  })

  it('keeps an unpinned web_search on the current provider', async () => {
    const api = stubFetch({ results: [] })
    const { ctx } = await buildHarness({ env: { TAPLINE_API_KEY: 'tap_env' }, web: {}, extraProviders: [buildStandInProvider()] })
    const result = await ctx.web.search({ query: 'q' })
    assert.equal(result.sources[0].url, 'https://deepseek-search-api.test/')
    assert.equal(api.mock.callCount(), 0)
  })

  it('answers a pinned search through Tapline with the key and user agent', async () => {
    const api = stubFetch({ results: [buildSearchResult()] })
    const { ctx } = await buildHarness({ env: { TAPLINE_API_KEY: 'tap_env' } })
    const result = await ctx.web.search({ query: 'deepseek harness', maxResults: 5 })
    assert.equal(result.sources[0].url, 'https://www.deepseek.com/en/harness/')
    const { url, headers } = readCall(api)
    assert.equal(url.origin + url.pathname, 'https://api.tapline.sh/v1/brave-search/search')
    assert.equal(url.searchParams.get('query'), 'deepseek harness')
    assert.equal(headers.get('x-api-key'), 'tap_env')
    assert.equal(headers.get('user-agent'), 'dsh-tapline/0.1.0')
  })

  it('reads the key through the credentials service on every call', async () => {
    const stored = new Map()
    const credentials = { resolve: async ref => stored.has(ref) ? { value: stored.get(ref), source: 'file' } : undefined }
    const api = stubFetch({ results: [] })
    const { ctx } = await buildHarness({ env: { TAPLINE_API_KEY: 'tap_env' }, credentials })
    assert.deepEqual(await listOfferedTools(ctx), [])
    stored.set('TAPLINE_API_KEY', 'tap_saved')
    await ctx.web.search({ query: 'q' })
    assert.equal(readCall(api).headers.get('x-api-key'), 'tap_saved')
  })

  it('treats a blank key as no key', async () => {
    const { ctx } = await buildHarness({ env: { TAPLINE_API_KEY: '   ' } })
    assert.deepEqual(await listOfferedTools(ctx), [])
  })
})

describe('disposal', () => {
  it('unregisters the provider and the tools', async () => {
    const { ctx, fiber } = await buildHarness({ env: { TAPLINE_API_KEY: 'tap_env' } })
    await fiber.dispose()
    await assert.rejects(ctx.web.search({ query: 'q' }), { code: 'WEB_PROVIDER_CONFIGURED_MISSING' })
    for (const name of TOOL_NAMES) assert.equal(ctx.tools.get(name), undefined, name)
  })
})
