/**
 * Shared transport for the Tapline search provider and the `tapline_*` tools:
 * one request helper, so the key header, the user agent and the error shape
 * cannot drift between them.
 * @module dsh-tapline/http
 */

import { launchEnvironmentOf } from '@deepseek-ai/dsh-launch-environment'

/** Package version, sent in the user agent. Bump with package.json. */
export const VERSION = '0.1.0'

export const BASE_URL = 'https://api.tapline.sh'

/** The credential reference the key resolves under. */
export const API_KEY_REF = 'TAPLINE_API_KEY'

const USER_AGENT = `dsh-tapline/${VERSION}`
const TIMEOUT_MS = 60_000

/**
 * Build the absolute URL for one GET request. `{name}` segments of `path` are
 * filled from `params`; every other param goes to the query string, and an
 * array param is sent once per item.
 *
 * @param {string} path - the endpoint path, such as `/v1/youtube/videos/{video_id}/metadata`.
 * @param {Record<string, unknown>} params - path and query values.
 * @returns {URL} the request URL.
 */
export function buildRequestUrl(path, params) {
  const query = { ...params }
  const filled = path.replace(/\{([^}]+)\}/gu, (_, name) => {
    const segment = query[name]
    if (segment === undefined || segment === null || String(segment).trim() === '') {
      throw new TypeError(`missing path parameter "${name}"`)
    }
    delete query[name]
    return encodeURIComponent(String(segment))
  })
  const url = new URL(filled, BASE_URL)
  for (const [name, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue
    for (const item of Array.isArray(value) ? value : [value]) url.searchParams.append(name, String(item))
  }
  return url
}

/**
 * Send one GET request to the Tapline API and return the parsed JSON body.
 * A non-2xx answer throws with Tapline's own `code` and `message`, so the
 * model and the user read why it failed.
 *
 * @param {object} request
 * @param {URL} request.url - the absolute request URL.
 * @param {string} request.apiKey - the API key.
 * @param {AbortSignal} [request.signal] - cancellation signal.
 * @returns {Promise<any>} the parsed response body.
 */
export async function callTapline({ url, apiKey, signal }) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  const response = await fetch(url, {
    headers: { 'accept': 'application/json', 'x-api-key': apiKey, 'user-agent': USER_AGENT },
    redirect: 'error',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`Tapline HTTP ${response.status}: ${describeFailure(text)}`)
  return JSON.parse(text)
}

function describeFailure(text) {
  try {
    const body = JSON.parse(text)
    return [body.code, body.message].filter(Boolean).join(': ') || text.slice(0, 300)
  } catch {
    return text.slice(0, 300)
  }
}

/**
 * Resolve {@link API_KEY_REF}: through Harness's credentials service when the
 * profile runs it (a stored key, then the environment), else from the launch
 * environment. Read on every call, so a newly stored key applies without a restart.
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx - the plugin context.
 * @returns {Promise<string | undefined>} the key, or undefined when none is set.
 */
export async function resolveApiKey(ctx) {
  const credentials = ctx.get('credentials')
  const value = credentials === undefined
    ? launchEnvironmentOf(ctx).get(API_KEY_REF)?.value
    : (await credentials.resolve(API_KEY_REF))?.value
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}
