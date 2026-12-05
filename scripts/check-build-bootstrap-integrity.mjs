import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Ported from C:/repos/Looplet-main/scripts/check-build-bootstrap-integrity.mjs (2026-12-05 standing security order).
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const MAX_CONFIG_BYTES = 64 * 1024
const MAX_POSTCSS_BYTES = 8 * 1024
const MAX_LINE_LENGTH = 4096

const ignoredDirectories = new Set([
  '.git',
  '.next',
  'coverage',
  'dist',
  'node_modules',
  'out',
])

const knownIndicators = [
  'global.i="A10-',
  'ETH_RPC_URL',
  'eth_getTransactionByHash',
  'q4FZkxX',
]

function isIgnoredDirectory(name) {
  return ignoredDirectories.has(name) || name.startsWith('dist-test')
}

function isBuildConfig(name) {
  return /(?:^|[.-])config\.(?:[cm]?[jt]s)$/i.test(name)
}

function inspectConfig(path, content, size) {
  const failures = []
  const name = path.split(/[\\/]/).at(-1) ?? path

  if (size > MAX_CONFIG_BYTES) {
    failures.push(`is ${size} bytes (limit ${MAX_CONFIG_BYTES})`)
  }

  if (/^postcss\.config\./i.test(name) && size > MAX_POSTCSS_BYTES) {
    failures.push(`is ${size} bytes (PostCSS limit ${MAX_POSTCSS_BYTES})`)
  }

  const longestLine = content
    .split(/\r?\n/)
    .reduce((maximum, line) => Math.max(maximum, line.length), 0)
  if (longestLine > MAX_LINE_LENGTH) {
    failures.push(`contains a ${longestLine}-character line (limit ${MAX_LINE_LENGTH})`)
  }

  const matchedIndicators = knownIndicators.filter((indicator) => content.includes(indicator))
  if (matchedIndicators.length > 0) {
    failures.push(`contains blocked indicator(s): ${matchedIndicators.join(', ')}`)
  }

  const hasNetworkCapability = /\b(?:fetch|XMLHttpRequest|https?:\/\/|eth_[a-zA-Z]+)\b/.test(content)
  const hasExecutionCapability = /\b(?:eval|Function|spawn|exec|execFile|fork)\s*\(/.test(content)
  if (hasNetworkCapability && hasExecutionCapability) {
    failures.push('combines network access with dynamic or child-process execution')
  }

  return failures
}

function collectConfigs(directory, output = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!isIgnoredDirectory(entry.name)) {
        collectConfigs(join(directory, entry.name), output)
      }
      continue
    }

    if (entry.isFile() && isBuildConfig(entry.name)) {
      output.push(join(directory, entry.name))
    }
  }

  return output
}

function runSelfTest() {
  const clean = inspectConfig('postcss.config.js', 'export default { plugins: {} }\n', 31)
  const oversized = inspectConfig('postcss.config.js', `export default {}\n${'x'.repeat(5000)}`, 5018)
  const chained = inspectConfig('vite.config.ts', 'fetch("https://example.invalid"); spawn("tool")', 50)
  const indicator = inspectConfig('vite.config.ts', `const value = "${knownIndicators[1]}"`, 28)

  if (clean.length !== 0 || oversized.length === 0 || chained.length === 0 || indicator.length === 0) {
    throw new Error('build bootstrap integrity self-test failed')
  }

  console.log('Build bootstrap integrity self-test passed.')
}

if (process.argv.includes('--self-test')) {
  runSelfTest()
  process.exit(0)
}

const configs = collectConfigs(ROOT)
const findings = []

for (const config of configs) {
  const size = statSync(config).size
  const content = readFileSync(config, 'utf8')
  const failures = inspectConfig(relative(ROOT, config), content, size)
  if (failures.length > 0) {
    findings.push({ path: relative(ROOT, config), failures })
  }
}

if (findings.length > 0) {
  console.error('Build bootstrap integrity check failed:')
  for (const finding of findings) {
    console.error(`- ${finding.path}`)
    for (const failure of finding.failures) {
      console.error(`  - ${failure}`)
    }
  }
  process.exit(1)
}

console.log(`Build bootstrap integrity check passed (${configs.length} config files scanned).`)
