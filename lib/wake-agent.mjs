import fs from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { locate, env } from '../nightshift/lib/runner.mjs'

const execute = promisify(execFile)
function exec(...args) {
  const result = execute(...args)
  // Never leave either CLI waiting for a piped prompt or interactive answer.
  result.child.stdin?.end()
  return result
}
const commands = {
  claude: [
    '-p',
    'hi',
    '--no-session-persistence',
    '--safe-mode',
    '--tools',
    '',
    '--strict-mcp-config',
    '--disallowedTools',
    'mcp__*',
    '--disable-slash-commands',
    '--system-prompt',
    'Reply with hi only.',
  ],
  codex: [
    'exec',
    '--ephemeral',
    '--ignore-user-config',
    '--skip-git-repo-check',
    '--sandbox',
    'read-only',
    '--disable',
    'shell_tool',
    '-c',
    'developer_instructions="Reply with hi only. Do not use tools."',
    'hi',
  ],
}

// Fixed prompt, no project context, no resumed thread and no fallback to API keys.
// Never log provider output, which can contain account or device information.
export async function sendWake(name, current, { resolve = locate, run = exec } = {}) {
  const exe = resolve(name)
  if (!exe) return 'Skipped · CLI missing'
  const cwd = fs.mkdtempSync(join(tmpdir(), 'orbit-wake-'))
  try {
    const environment = env(cwd)
    for (const key of Object.keys(environment))
      if (/^(ANTHROPIC_|CLAUDE_CODE_USE_|OPENAI_|CODEX_BASE_URL|CLAUDE_CODE_OAUTH_TOKEN)/i.test(key))
        delete environment[key]
    const options = { cwd, windowsHide: true, env: environment, timeout: 15000, maxBuffer: 256000 }
    const claude = name === 'claude'
    let signedIn = false
    try {
      const { stdout, stderr } = await run(
        exe,
        claude ? ['auth', 'status', '--json'] : ['login', 'status'],
        options,
      )
      if (claude) {
        const auth = JSON.parse(stdout)
        signedIn = auth.loggedIn === true && auth.authMethod === 'claude.ai'
      } else signedIn = /logged in (?:with|using) chatgpt\b/i.test(stdout + stderr)
    } catch {}
    if (!signedIn) return 'Skipped · check account sign-in'
    if (!current()) return 'Skipped · schedule changed or expired'
    await run(exe, commands[name], { ...options, timeout: 90000 })
    return 'Sent'
  } finally {
    try {
      fs.rmdirSync(cwd)
    } catch {}
  }
}
