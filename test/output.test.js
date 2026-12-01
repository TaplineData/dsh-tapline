/** Bounding what a tapline_* tool returns to the model. */
import assert from 'node:assert/strict'
import { afterEach, describe, it, mock } from 'node:test'
import { MAX_OUTPUT_CHARS, removeEmptyFields, renderBoundedJson } from '../src/output.js'
import { buildHarness, invokeTool, readText, stubFetch } from './helpers.js'

afterEach(() => mock.restoreAll())

const buildPlace = index => ({ name: `Café ${index}`, address: 'Rua Augusta, Lisboa', about: 'x'.repeat(2_000), website: null, photos: [] })

describe('removeEmptyFields', () => {
  it('drops null, empty strings, empty lists and empty objects at any depth, and keeps 0 and false', () => {
    assert.deepEqual(
      removeEmptyFields({ name: 'A', phone: null, notes: '', tags: [], owner: { id: null }, rating: 0, open: false, hours: [{ day: null }, { day: 'Mon' }] }),
      { name: 'A', rating: 0, open: false, hours: [{ day: 'Mon' }] },
    )
  })
})

describe('renderBoundedJson', () => {
  it('returns a small body unchanged', () => {
    assert.equal(renderBoundedJson({ title: 'A' }), '{"title":"A"}')
  })

  it('keeps whole items of the largest list within the cap, and says what it kept', () => {
    const body = { query: 'coffee in Lisbon', results: Array.from({ length: 20 }, (_, index) => buildPlace(index)), pagination: { next_cursor: 'c2' } }
    const text = renderBoundedJson(body)
    assert.ok(text.length <= MAX_OUTPUT_CHARS, String(text.length))
    const [json, note] = text.split('\n\n')
    const kept = JSON.parse(json)
    assert.equal(kept.query, 'coffee in Lisbon')
    assert.deepEqual(kept.pagination, { next_cursor: 'c2' })
    assert.ok(kept.results.length > 0 && kept.results.length < 20)
    assert.deepEqual(kept.results[0], body.results[0])
    assert.match(note, new RegExp(`kept the first ${kept.results.length} of 20 items in "results"`))
  })

  it('cuts a body with no list as text, without splitting a surrogate pair, and says so', () => {
    const text = renderBoundedJson({ transcript: '😀'.repeat(MAX_OUTPUT_CHARS) })
    assert.ok(text.length <= MAX_OUTPUT_CHARS, String(text.length))
    assert.match(text, /Result cut to the first [\d,]+ of [\d,]+ characters; the JSON above is incomplete/)
    assert.doesNotMatch(text, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/u)
  })

  it('cuts as text when even one list item is over the cap', () => {
    const text = renderBoundedJson({ results: [{ body: 'y'.repeat(MAX_OUTPUT_CHARS * 2) }] })
    assert.ok(text.length <= MAX_OUTPUT_CHARS)
    assert.match(text, /the JSON above is incomplete/)
  })
})

describe('through the tool', () => {
  it('returns at most the cap to the model for a large Google Maps search', async () => {
    stubFetch({ results: Array.from({ length: 20 }, (_, index) => buildPlace(index)), pagination: { next_cursor: null } })
    const { ctx } = await buildHarness({ env: { TAPLINE_API_KEY: 'tap_env' } })
    const result = await invokeTool(ctx, 'tapline_google_maps', { endpoint: '/search', params: { query: 'coffee in Lisbon' } })
    assert.equal(result.isError, false, readText(result))
    assert.ok(readText(result).length <= MAX_OUTPUT_CHARS, String(readText(result).length))
    assert.match(readText(result), /of 20 items in "results"/)
    assert.equal(result.value.results[0].website, undefined)
    assert.equal(result.value.pagination, undefined)
  })
})
