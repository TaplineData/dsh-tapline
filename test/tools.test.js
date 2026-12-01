/** The tapline_* tools: request building, results and errors. */
import assert from 'node:assert/strict'
import { afterEach, describe, it, mock } from 'node:test'
import { PLATFORMS, buildRequestUrl } from '../src/index.js'
import { buildHarness, invokeTool, readCall, readText, stubFetch } from './helpers.js'

afterEach(() => mock.restoreAll())

describe('buildRequestUrl', () => {
  it('fills path segments, encodes them, and sends the rest as query', () => {
    const url = buildRequestUrl('/v1/youtube/videos/{video_id}/subtitles', { video_id: 'a/b', language: 'en', fallback_languages: ['de', 'fr'], country: null })
    assert.equal(url.href, 'https://api.tapline.sh/v1/youtube/videos/a%2Fb/subtitles?language=en&fallback_languages=de&fallback_languages=fr')
  })

  it('refuses a missing path parameter', () => {
    assert.throws(() => buildRequestUrl('/v1/google-maps/places/{feature_id}', {}), /missing path parameter "feature_id"/)
  })
})

describe('platform tools', () => {
  it('cover only GET paths under each platform prefix', () => {
    for (const platform of PLATFORMS) {
      assert.match(platform.prefix, /^\/v1\/(youtube|google-maps|tiktok|instagram|twitter|linkedin)$/)
      assert.ok(platform.endpoints.length > 0, platform.tool)
      for (const endpoint of platform.endpoints) assert.match(endpoint.path, /^\//, `${platform.tool} ${endpoint.path}`)
    }
  })

  it('call the chosen endpoint with the key and user agent, and return the JSON body', async () => {
    const api = stubFetch({ video_id: 'dQw4w9WgXcQ', title: 'Never Gonna Give You Up' })
    const { ctx } = await buildHarness({ env: { TAPLINE_API_KEY: 'tap_env' } })
    const result = await invokeTool(ctx, 'tapline_youtube', { endpoint: '/videos/{video_id}/metadata', params: { video_id: 'dQw4w9WgXcQ' } })
    assert.equal(result.isError, false, readText(result))
    assert.match(readText(result), /Never Gonna Give You Up/)
    const { url, headers } = readCall(api)
    assert.equal(url.href, 'https://api.tapline.sh/v1/youtube/videos/dQw4w9WgXcQ/metadata')
    assert.equal(headers.get('x-api-key'), 'tap_env')
    assert.equal(headers.get('user-agent'), 'dsh-tapline/0.1.0')
  })

  it('refuse an endpoint outside the platform, without a request', async () => {
    const api = stubFetch({})
    const { ctx } = await buildHarness({ env: { TAPLINE_API_KEY: 'tap_env' } })
    const result = await invokeTool(ctx, 'tapline_x', { endpoint: '/v1/account/credits' })
    assert.equal(result.isError, true)
    assert.equal(api.mock.callCount(), 0)
  })

  it('turn a missing path parameter into a tool error, without a request', async () => {
    const api = stubFetch({})
    const { ctx } = await buildHarness({ env: { TAPLINE_API_KEY: 'tap_env' } })
    const result = await invokeTool(ctx, 'tapline_google_maps', { endpoint: '/places/{feature_id}/reviews', params: {} })
    assert.equal(result.isError, true)
    assert.match(readText(result), /missing path parameter "feature_id"/)
    assert.equal(api.mock.callCount(), 0)
  })

  it('show the Tapline error code and message to the model', async () => {
    stubFetch({ code: 'not_found', message: 'Profile not found.' }, { status: 404 })
    const { ctx } = await buildHarness({ env: { TAPLINE_API_KEY: 'tap_env' } })
    const result = await invokeTool(ctx, 'tapline_instagram', { endpoint: '/profile', params: { handle: 'nobody' } })
    assert.equal(result.isError, true)
    assert.match(readText(result), /HTTP 404: not_found: Profile not found\./)
  })
})
