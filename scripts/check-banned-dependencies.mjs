import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

// Packages that must never appear in this project, on this machine, or on GitHub.
// Ported from C:/repos/Looplet-main/scripts/check-banned-dependencies.mjs (2026-12-05 standing security order).
const bannedPackages = new Set([
  'looplet-autopro',
])

// Reserve first-party namespaces so bare public npm packages cannot shadow our products.
const bannedNamePatterns = [/^looplet-/i, /^xray-by-looplet/i]

// Known-malicious npm integrity hash for looplet-autopro@1.2.7 (INCIDENT-REPORT-2026-08-30).
const bannedIntegrity = new Set([
  'sha512-mHMNWflGYZh9kwTuxSSRwavxAHw46zn/kSV/JINPfNGgzQP6pQTWi1+6QURQ9Hhk97VgRnD1NXA3oeGuUnrGjw==',
])

const ignoredDirectories = new Set([
  '.git',
  '.next',
  'coverage',
  'dist',
  'node_modules',
  'out',
])

const dependencyFields = [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
]

function isIgnoredDirectory(name) {
  return ignoredDirectories.has(name) || name.startsWith('dist-test')
}

function isBanned(name) {
  if (bannedPackages.has(name)) {
    return `"${name}" is on the banned-package list`
  }
  for (const pattern of bannedNamePatterns) {
    if (pattern.test(name)) {
      return `"${name}" matches the reserved-namespace rule ${pattern}`
    }
  }
  return null
}

function packageNameFromLockKey(key) {
  const segments = key.split('node_modules/')
  return segments.length > 1 ? segments.at(-1) : null
}

function inspectManifest(content) {
  const failures = []
  let manifest

  try {
    manifest = JSON.parse(content)
  } catch (error) {
    return [`is not valid JSON (${error.message})`]
  }

  for (const field of dependencyFields) {
    const block = manifest[field]
    if (!block || typeof block !== 'object') continue

    for (const [name, specifier] of Object.entries(block)) {
      const reason = isBanned(name)
      if (reason) {
        failures.push(`${field}: ${reason}`)
        continue
      }
      if (typeof specifier === 'string' && specifier.startsWith('npm:')) {
        const aliased = specifier.slice(4).replace(/@[^@]*$/, '')
        const aliasReason = isBanned(aliased)
        if (aliasReason) {
          failures.push(`${field}: "${name}" is an alias for a banned package -- ${aliasReason}`)
        }
      }
    }
  }

  return failures
}

function inspectLockfile(content) {
  const failures = []
  let lock

  try {
    lock = JSON.parse(content)
  } catch (error) {
    return [`is not valid JSON (${error.message})`]
  }

  for (const [key, entry] of Object.entries(lock.packages ?? {})) {
    if (key === '') continue

    const name = packageNameFromLockKey(key)
    if (name) {
      const reason = isBanned(name)
      if (reason) {
        failures.push(`${key}: ${reason}`)
      }
    }

    if (entry?.integrity && bannedIntegrity.has(entry.integrity)) {
      failures.push(`${key}: integrity hash matches a known-malicious tarball`)
    }

    if (typeof entry?.resolved === 'string') {
      for (const banned of bannedPackages) {
        if (entry.resolved.includes(`/${banned}/`)) {
          failures.push(`${key}: download URL points at banned package "${banned}"`)
        }
      }
    }
  }

  return failures
}

function collectManifests(directory, output = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!isIgnoredDirectory(entry.name)) {
        collectManifests(join(directory, entry.name), output)
      }
      continue
    }

    if (entry.isFile() && entry.name === 'package.json') {
      output.push(join(directory, entry.name))
    }
  }

  return output
}

function runSelfTest() {
  const clean = inspectManifest('{"dependencies":{"react":"^19.0.0"}}')
  const direct = inspectManifest('{"dependencies":{"looplet-autopro":"1.2.7"}}')
  const namespaced = inspectManifest('{"devDependencies":{"looplet-anything":"1.0.0"}}')
  const xrayNamespaced = inspectManifest('{"dependencies":{"xray-by-looplet-helper":"1.0.0"}}')
  const aliased = inspectManifest('{"dependencies":{"harmless":"npm:looplet-autopro@1.2.7"}}')
  const locked = inspectLockfile(
    '{"packages":{"":{},"node_modules/looplet-autopro":{"version":"1.2.7"}}}',
  )
  const hashed = inspectLockfile(
    `{"packages":{"":{},"node_modules/renamed":{"integrity":"${[...bannedIntegrity][0]}"}}}`,
  )

  if (
    clean.length !== 0 ||
    direct.length === 0 ||
    namespaced.length === 0 ||
    xrayNamespaced.length === 0 ||
    aliased.length === 0 ||
    locked.length === 0 ||
    hashed.length === 0
  ) {
    throw new Error('banned dependency self-test failed')
  }

  console.log('Banned dependency self-test passed.')
}

if (process.argv.includes('--self-test')) {
  runSelfTest()
  process.exit(0)
}

const findings = []

for (const manifest of collectManifests(ROOT)) {
  const failures = inspectManifest(readFileSync(manifest, 'utf8'))
  if (failures.length > 0) {
    findings.push({ path: relative(ROOT, manifest), failures })
  }
}

const lockfile = join(ROOT, 'package-lock.json')
if (existsSync(lockfile) && statSync(lockfile).isFile()) {
  const failures = inspectLockfile(readFileSync(lockfile, 'utf8'))
  if (failures.length > 0) {
    findings.push({ path: relative(ROOT, lockfile), failures })
  }
}

if (findings.length > 0) {
  console.error('')
  console.error('BLOCKED: banned dependency detected.')
  console.error('')
  for (const finding of findings) {
    console.error(`- ${finding.path}`)
    for (const failure of finding.failures) {
      console.error(`  - ${failure}`)
    }
  }
  console.error('')
  console.error('  Do not install, commit, or publish banned dependencies.')
  console.error('')
  process.exit(1)
}

console.log('Banned dependency check passed.')
