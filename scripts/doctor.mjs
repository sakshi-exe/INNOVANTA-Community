import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
function runShellCommand(label, command, args, fixHint) {
  const fullCommand = `${command} ${args.join(' ')}`
  console.log(`\n==> Running ${label} (${fullCommand})...`)
  const res = spawnSync(fullCommand, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: true,
  })
  const ok = res.status === 0
  return {
    name: label,
    status: ok ? 'PASS' : 'FAIL',
    detail: ok ? 'Passed with 0 errors' : `Exited with code ${res.status ?? 1}`,
    fixHint: ok ? undefined : fixHint,
  }
}

function checkSqlDirectory(relDir, pattern, label) {
  const fullDir = path.join(ROOT, relDir)
  if (!existsSync(fullDir)) {
    return {
      name: label,
      status: 'WARN',
      detail: `Directory ${relDir} does not exist`,
    }
  }

  const files = readdirSync(fullDir).filter((name) => name.endsWith('.sql'))
  if (files.length === 0) {
    return {
      name: label,
      status: relDir.includes('migrations') ? 'FAIL' : 'PASS',
      detail: `No .sql files found in ${relDir}`,
      fixHint: relDir.includes('migrations') ? `Add initial migration SQL files to ${relDir}.` : undefined,
    }
  }

  const invalid = []
  const empty = []
  for (const file of files) {
    if (!pattern.test(file)) invalid.push(file)
    const content = readFileSync(path.join(fullDir, file), 'utf8').trim()
    if (!content) empty.push(file)
  }

  if (invalid.length > 0 || empty.length > 0) {
    const issues = []
    if (invalid.length > 0) issues.push(`invalid name: ${invalid.join(', ')}`)
    if (empty.length > 0) issues.push(`empty file: ${empty.join(', ')}`)
    return {
      name: label,
      status: 'FAIL',
      detail: issues.join('; '),
      fixHint: 'Rename migrations to YYYYMMDDHHMMSS_name.sql (lowercase snake_case) and ensure files are non-empty.',
    }
  }

  return {
    name: label,
    status: 'PASS',
    detail: `${files.length} SQL file(s) validated`,
  }
}

function checkEnvSetup() {
  const envLocalPath = path.join(ROOT, '.env.local')
  const envExamplePath = path.join(ROOT, '.env.example')
  const hasExample = existsSync(envExamplePath)
  const hasLocal = existsSync(envLocalPath)

  const activeKillSwitches = Object.entries(process.env)
    .filter(([k, v]) => k.startsWith('VITE_DISABLE_') && String(v).toLowerCase() === 'true')
    .map(([k]) => k)

  if (!hasExample) {
    return {
      name: 'Environment Files',
      status: 'WARN',
      detail: '.env.example is missing',
      fixHint: 'Restore .env.example so contributors know required VITE_* variables.',
    }
  }

  const notes = [hasLocal ? '.env.local present' : '.env.local not present (local fallback mode)']
  if (activeKillSwitches.length > 0) {
    notes.push(`active env kill switches: ${activeKillSwitches.join(', ')}`)
  }

  return {
    name: 'Environment Files',
    status: hasLocal ? 'PASS' : 'WARN',
    detail: notes.join(' · '),
    fixHint: hasLocal ? undefined : 'Copy .env.example to .env.local if testing live Supabase locally.',
  }
}

const results = []
results.push(checkEnvSetup())
results.push(checkSqlDirectory('supabase/migrations', /^[0-9]{14}_[a-z0-9_]+\.sql$/, 'Supabase Migrations'))
results.push(checkSqlDirectory('supabase/proposals', /^[a-z0-9_]+\.sql$/, 'Supabase Proposals'))
results.push(
  runShellCommand(
    'Lint (oxlint)',
    'npm',
    ['run', 'lint'],
    'Fix lint errors reported above (e.g. React Hook rules in .oxlintrc.json).',
  ),
)
results.push(
  runShellCommand(
    'Typecheck (tsc)',
    'npx',
    ['tsc', '-b', '--noEmit'],
    'Fix TypeScript errors at the exact file(line,col) shown above.',
  ),
)
results.push(
  runShellCommand(
    'Unit Tests (vitest)',
    'npm',
    ['test'],
    'Inspect the failing test assertion above and fix the function or test.',
  ),
)
results.push(
  runShellCommand(
    'Production Build (vite)',
    'npm',
    ['run', 'build'],
    'Fix bundling or CSS/asset errors reported by Vite above.',
  ),
)

console.log('\n==================== INNOVANTA CODE & FUNCTION DOCTOR ====================')
for (const item of results) {
  console.log(`[${item.status}] ${item.name}: ${item.detail}`)
  if (item.fixHint) {
    console.log(`       Fix: ${item.fixHint}`)
  }
}
console.log('==========================================================================\n')

const failedCount = results.filter((r) => r.status === 'FAIL').length
if (failedCount > 0) {
  console.error(`Doctor finished with ${failedCount} failing check(s).`)
  process.exit(1)
}
console.log('All required code, function, SQL, and build checks passed.')
