/**
 * `dsh-tapline`: registers Tapline as a search provider on the DeepSeek Harness
 * web seam (`ctx.web`) and adds one `tapline_*` tool per platform. Without
 * `TAPLINE_API_KEY`, `web_search` keeps its current provider and the tools are
 * not offered to the model.
 * @module dsh-tapline
 */

import { PLATFORMS } from './endpoints.js'
import { resolveApiKey } from './http.js'
import { TaplineSearchProvider } from './search.js'
import { buildPlatformTool } from './tools.js'

export { API_KEY_REF, VERSION, buildRequestUrl } from './http.js'
export { PROVIDER_ID, TaplineSearchProvider, mapSearchResponse } from './search.js'
export { PLATFORMS } from './endpoints.js'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'tapline'

export const inject = ['web', 'tools']

/** Register the search provider and the platform tools; Cordis disposes them with the plugin. */
export function apply(ctx) {
  const readApiKey = () => resolveApiKey(ctx)
  ctx.web.registerSearchProvider(new TaplineSearchProvider(readApiKey))
  for (const platform of PLATFORMS) {
    ctx.tools.register(buildPlatformTool(platform, readApiKey), {
      when: async () => (await readApiKey()) !== undefined,
    })
  }
}
