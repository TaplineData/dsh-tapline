import { mock } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { createLaunchEnvironmentSnapshot } from '@deepseek-ai/dsh-launch-environment'
import SystemPromptRuntime from '@deepseek-ai/dsh-system-prompt'
import * as nativeExecutor from '@deepseek-ai/dsh-tool-executor-native'
import * as toolWeb from '@deepseek-ai/dsh-tool-web'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import WebRuntime from '@deepseek-ai/dsh-web'
import * as plugin from '../src/index.js'

/**
 * Load the plugin into a real Cordis context with Harness's own tool runtime,
 * `dsh-web` seam and `web_search` tool, as the bundle patch composes it.
 */
export async function buildHarness({ env = {}, credentials, web = { searchProvider: 'tapline' }, extraProviders = [] } = {}) {
  const ctx = new Context()
  ctx.provide('launchEnvironment', createLaunchEnvironmentSnapshot([{ source: 'process', values: env }]))
  if (credentials) ctx.provide('credentials', credentials)
  await ctx.plugin(ToolRuntime, {})
  await ctx.plugin(nativeExecutor, {})
  await ctx.plugin(SystemPromptRuntime, { persona: '' })
  await ctx.plugin(WebRuntime, web)
  for (const provider of extraProviders) ctx.web.registerSearchProvider(provider)
  const fiber = await ctx.plugin(plugin, {})
  await ctx.plugin(toolWeb, { search: true, fetch: false })
  return { ctx, fiber }
}

/** The tool names the model is offered for one step. */
export async function listOfferedTools(ctx) {
  const toolSet = await resolveToolSet(ctx)
  return [...toolSet.view(undefined).keys()].sort()
}

let calls = 0

/** Run one tool call the way the agent loop does, and return its result. */
export async function invokeTool(ctx, name, args) {
  const toolSet = await resolveToolSet(ctx)
  const callId = `test-${calls += 1}`
  const batch = await ctx.tools.execute({
    calls: [{ type: 'tool-call', id: callId, name, arguments: JSON.stringify(args) }],
    signal: new AbortController().signal,
    toolSet,
  })
  return batch.results[0].result
}

function resolveToolSet(ctx) {
  return ctx.tools.resolve({ agent: undefined, modelSelection: { provider: 'test', model: 'test' }, signal: new AbortController().signal })
}

export const readText = result => result.content.filter(block => block.type === 'text').map(block => block.text).join('\n')

/**
 * Replace global fetch with a stub answering `status` and `body` (a value is
 * sent as JSON), and return the mock so tests can read calls.
 */
export function stubFetch(body, { status = 200 } = {}) {
  return mock.method(globalThis, 'fetch', async () => new Response(
    typeof body === 'string' ? body : JSON.stringify(body),
    { status, headers: { 'content-type': 'application/json' } },
  ))
}

/** The URL and headers of the stub's n-th call. */
export function readCall(fetchMock, index = 0) {
  const [url, init] = fetchMock.mock.calls[index].arguments
  return { url: new URL(String(url)), headers: new Headers(init.headers) }
}

/** A web result the way Tapline's search endpoint sends it. */
export function buildSearchResult(overrides = {}) {
  return {
    title: 'DeepSeek Harness',
    description: 'DeepSeek Harness is now in public preview.',
    url: 'https://www.deepseek.com/en/harness/',
    published_at: '2026-08-12T00:00:00Z',
    type: 'search_result',
    ...overrides,
  }
}

/** A search provider standing in for the one Harness ships, always usable. */
export function buildStandInProvider(id = 'deepseek-search-api') {
  return {
    id,
    available: () => true,
    search: async () => ({ sources: [{ url: `https://${id}.test/` }], truncated: false }),
  }
}
