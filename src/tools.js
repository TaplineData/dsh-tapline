/**
 * The `tapline_*` tools: one per platform, each calling one of that platform's
 * Tapline GET endpoints and returning its JSON body.
 * @module dsh-tapline/tools
 */

import { defineTool } from '@deepseek-ai/dsh-tools'
import { PLATFORMS } from './endpoints.js'
import { buildRequestUrl, callTapline } from './http.js'
import { removeEmptyFields, renderBoundedJson } from './output.js'

/**
 * Build the tool definition for one platform.
 *
 * @param {typeof PLATFORMS[number]} platform - the platform's tool name, label, prefix and endpoints.
 * @param {() => Promise<string | undefined>} resolveApiKey - reads the key per call.
 */
export function buildPlatformTool(platform, resolveApiKey) {
  return defineTool({
    name: platform.tool,
    description: describePlatformTool(platform),
    parameters: {
      endpoint: {
        type: 'string',
        required: true,
        enum: platform.endpoints.map(endpoint => endpoint.path),
        description: 'The endpoint path. Fill `{name}` segments through `params`.',
      },
      params: {
        type: 'object',
        additionalProperties: true,
        description: 'Path and query parameters by name, for example {"video_id": "dQw4w9WgXcQ"}.',
      },
    },
    output: {
      schema: { type: 'json' },
      render: (_args, body) => [{ type: 'text', text: renderBoundedJson(body) }],
    },
    async execute(args, exec) {
      const apiKey = await resolveApiKey()
      if (apiKey === undefined) throw new Error('Tapline needs TAPLINE_API_KEY. Get a key at https://tapline.sh.')
      const url = buildRequestUrl(`${platform.prefix}${args.endpoint}`, args.params ?? {})
      return removeEmptyFields(await callTapline({ url, apiKey, signal: exec.signal })) ?? null
    },
  })
}

function describePlatformTool({ label, endpoints }) {
  const lines = endpoints.map(({ path, summary, required, optional }) => {
    const optionalNames = optional.length > 0 ? `; optional: ${optional.join(', ')}` : ''
    return `- ${path}: ${summary} (required: ${required.join(', ') || 'none'}${optionalNames})`
  })
  return [
    `Read public ${label} data through the Tapline API. Pick one endpoint and pass its parameters in \`params\`. Returns the JSON body without empty fields, cut to about 20,000 characters. Each call spends Tapline credits.`,
    ...lines,
  ].join('\n')
}
