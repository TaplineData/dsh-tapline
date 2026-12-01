/**
 * Bounded model-facing text for the `tapline_*` tools, as Harness's own
 * `web_fetch` does: the tool caps its output and says when it cut.
 * @module dsh-tapline/output
 */

import { truncateWithoutSplittingSurrogatePair } from '@deepseek-ai/dsh-output-retention'

/** Cap on the text one tool call returns to the model, note included. */
export const MAX_OUTPUT_CHARS = 20_000

const NOTE_ROOM = 300

/**
 * Remove null, empty-string, empty-array and empty-object fields, which carry
 * nothing for the model. Returns undefined when nothing is left.
 */
export function removeEmptyFields(value) {
  if (Array.isArray(value)) {
    const items = value.map(removeEmptyFields).filter(item => item !== undefined)
    return items.length > 0 ? items : undefined
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value)
      .map(([key, field]) => [key, removeEmptyFields(field)])
      .filter(([, field]) => field !== undefined)
    return entries.length > 0 ? Object.fromEntries(entries) : undefined
  }
  return value === null || value === '' ? undefined : value
}

/**
 * Render a response body as JSON of at most {@link MAX_OUTPUT_CHARS}. A body
 * with a top-level list keeps whole items from the start of its largest list;
 * any other body is cut as text. Both say what was cut and how to ask for less.
 */
export function renderBoundedJson(body) {
  const text = JSON.stringify(body) ?? 'null'
  if (text.length <= MAX_OUTPUT_CHARS) return text
  return renderKeptItems(body, text.length) ?? renderCutText(text)
}

function renderKeptItems(body, fullLength) {
  const listKey = findLargestListKey(body)
  if (listKey === undefined) return undefined
  const items = body[listKey]
  let length = JSON.stringify({ ...body, [listKey]: [] }).length
  let kept = 0
  for (const item of items) {
    const itemLength = JSON.stringify(item).length + (kept > 0 ? 1 : 0)
    if (length + itemLength > MAX_OUTPUT_CHARS - NOTE_ROOM) break
    length += itemLength
    kept += 1
  }
  if (kept === 0) return undefined
  const json = JSON.stringify({ ...body, [listKey]: items.slice(0, kept) })
  return `${json}\n\n(Result cut to ${MAX_OUTPUT_CHARS.toLocaleString('en-US')} characters: kept the first ${kept} of ${items.length} items in "${listKey}", ${json.length.toLocaleString('en-US')} of ${fullLength.toLocaleString('en-US')} characters. Ask for fewer items, a narrower query or the next page.)`
}

function renderCutText(text) {
  const cut = truncateWithoutSplittingSurrogatePair(text, MAX_OUTPUT_CHARS - NOTE_ROOM)
  return `${cut}\n\n(Result cut to the first ${cut.length.toLocaleString('en-US')} of ${text.length.toLocaleString('en-US')} characters; the JSON above is incomplete. Ask for a narrower request.)`
}

function findLargestListKey(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return undefined
  let largestKey
  let largestLength = 0
  for (const [key, field] of Object.entries(body)) {
    if (!Array.isArray(field) || field.length === 0) continue
    const fieldLength = JSON.stringify(field).length
    if (fieldLength > largestLength) [largestKey, largestLength] = [key, fieldLength]
  }
  return largestKey
}
