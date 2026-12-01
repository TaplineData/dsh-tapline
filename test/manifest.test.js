/**
 * Guards the bundle manifest: the patch row names this package, the patch does
 * not pin a web provider, and the user agent version matches package.json.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import yaml from 'js-yaml'
import { VERSION } from '../src/index.js'

const root = new URL('../', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
const patch = yaml.load(readFileSync(new URL(manifest.dsh.bundle.patch, root), 'utf8'))
const rows = patch.flatMap(entry => Array.isArray(entry?.insert) ? entry.insert : [entry])

describe('bundle manifest', () => {
  it('declares a bundle patch and ships it', () => {
    assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
    assert.ok(manifest.files.includes('cordis.patch.yml'))
  })

  it('inserts the package once, by its own name', () => {
    assert.deepEqual(rows.map(row => row.name), [manifest.name])
  })

  it('leaves the web row alone, so the current search provider stays the default', () => {
    assert.equal(rows.find(row => row.id === 'web'), undefined)
  })

  it('keeps the user agent version in step with package.json', () => {
    assert.equal(VERSION, manifest.version)
  })

  it('declares every DeepSeek package it imports as a peer, and no runtime dependency', () => {
    const imported = new Set()
    for (const file of ['index.js', 'http.js', 'search.js', 'tools.js', 'endpoints.js', 'output.js']) {
      const source = readFileSync(new URL(`src/${file}`, root), 'utf8')
      for (const [, name] of source.matchAll(/from '(@deepseek-ai\/[^']+)'/g)) imported.add(name)
    }
    assert.deepEqual([...imported].sort(), Object.keys(manifest.peerDependencies).sort())
    assert.equal(manifest.dependencies, undefined)
  })
})
