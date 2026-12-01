/**
 * Guarded live run: the real tools over the real seam against the real Tapline
 * API. Run with `TAPLINE_API_KEY=... npm run test:live`. Each call spends credits.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { MAX_OUTPUT_CHARS } from '../src/output.js'
import { buildHarness, invokeTool, listOfferedTools, readText } from './helpers.js'

const isLive = process.env.TAPLINE_LIVE === '1'
const env = { TAPLINE_API_KEY: process.env.TAPLINE_API_KEY ?? '' }

describe('live', { skip: !isLive && 'set TAPLINE_LIVE=1' }, () => {
  it('answers web_search with sources', async () => {
    const { ctx } = await buildHarness({ env })
    const started = Date.now()
    const result = await invokeTool(ctx, 'web_search', { queries: ['DeepSeek Harness plugins'] })
    assert.equal(result.isError, false, readText(result))
    const links = readText(result).match(/^- \[/gm) ?? []
    assert.ok(links.length >= 3, readText(result))
    process.stdout.write(`# web_search: ${links.length} sources, ${Date.now() - started} ms\n`)
  })

  it('answers tapline_youtube with video metadata', async () => {
    const { ctx } = await buildHarness({ env })
    const started = Date.now()
    const result = await invokeTool(ctx, 'tapline_youtube', { endpoint: '/videos/{video_id}/metadata', params: { video_id: 'dQw4w9WgXcQ' } })
    assert.equal(result.isError, false, readText(result))
    process.stdout.write(`# tapline_youtube: ${readText(result).length} chars, ${Date.now() - started} ms, title ${JSON.stringify(result.value.title)}\n`)
  })

  it('answers tapline_google_maps with places', async () => {
    const { ctx } = await buildHarness({ env })
    const started = Date.now()
    const result = await invokeTool(ctx, 'tapline_google_maps', { endpoint: '/search', params: { query: 'coffee in Lisbon' } })
    assert.equal(result.isError, false, readText(result))
    const text = readText(result)
    assert.ok(text.length <= MAX_OUTPUT_CHARS, String(text.length))
    const note = text.split('\n\n').at(-1)
    process.stdout.write(`# tapline_google_maps: ${text.length} chars to the model, ${Date.now() - started} ms, note: ${note}\n`)
  })

  it('offers nothing without the key', async () => {
    const { ctx } = await buildHarness({ env: {} })
    assert.deepEqual(await listOfferedTools(ctx), [])
    assert.equal(await ctx.web.searchReady(), false)
    process.stdout.write('# without the key: no tapline_* tools, web_search not offered on the tapline pin\n')
  })
})
