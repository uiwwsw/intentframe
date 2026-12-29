import {
  accessSync,
  constants,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { runCli } from './cli-process.mjs'
import { spawnSync, execFile } from 'node:child_process'
import { delimiter, isAbsolute, join, sep } from 'node:path'
import { homedir } from 'node:os'
import { promisify } from 'node:util'

export const agents = {
  codex: {
    name: 'Codex CLI',
    login: 'codex login',
    probe: ['login', 'status'],
  },
  claude: {
    name: 'Claude Code',
    login: 'claude auth login',
    probe: ['auth', 'status', '--json'],
  },
  gemini: { name: 'Gemini CLI', login: 'gemini' },
  opencode: { name: 'OpenCode 1.x', login: 'opencode auth login' },
  custom: { name: '사용자 지정 CLI' },
}
export function checkAgent(agent) {
  if (typeof agent !== 'string' || !Object.hasOwn(agents, agent))
    throw Error('지원하는 CLI를 선택하세요. ' + Object.keys(agents).join(', '))
  return agent
}
function external(root, path) {
  if (!path || !isAbsolute(path)) return false
  try {
    const base = realpathSync(root)
    const file = realpathSync(path)
    return file !== base && !file.startsWith(base + sep)
  } catch {
    return false
  }
}
// A repository cannot choose an executable path or inject credentials into a CLI.
export function cliEnv(root, agent, source = process.env) {
  const env = {}
  for (const name of [
    'HOME',
    'USERPROFILE',
    'USER',
    'LOGNAME',
    'LANG',
    'LC_ALL',
    'LC_CTYPE',
    'TMPDIR',
    'TMP',
    'TEMP',
    'SystemRoot',
    'XDG_CONFIG_HOME',
    'XDG_DATA_HOME',
    'XDG_CACHE_HOME',
    'XDG_STATE_HOME',
    ...({ codex: ['CODEX_HOME'], claude: ['CLAUDE_CONFIG_DIR'] }[agent] || []),
  ]) {
    if (source[name]) env[name] = source[name]
  }
  env.PATH = (source.PATH || '')
    .split(delimiter)
    .filter(
      (p) => external(root, p) && !/[\\/]node_modules[\\/]\.bin[\\/]?$/.test(p),
    )
    .join(delimiter)
  if (agent === 'opencode') {
    env.OPENCODE_CONFIG_CONTENT = JSON.stringify({
      permission: { '*': 'deny' },
      share: 'disabled',
      autoupdate: false,
    })
    env.OPENCODE_DISABLE_PROJECT_CONFIG = '1'
    env.OPENCODE_DISABLE_AUTOUPDATE = '1'
  }
  return env
}
export function executable(root, agent) {
  checkAgent(agent)
  const paths =
    agent === 'custom'
      ? [process.env.INTENTFRAME_CUSTOM_CLI]
      : cliEnv(root, agent)
          .PATH.split(delimiter)
          .filter(Boolean)
          .map((dir) =>
            join(dir, agent + (process.platform === 'win32' ? '.exe' : '')),
          )
  for (const path of paths) {
    if (!external(root, path)) continue
    try {
      accessSync(path, constants.X_OK)
      if (statSync(path).isFile()) return path
    } catch {}
  }
}
export function installed(root) {
  return Object.entries(agents).map(([id, { name, login }]) => ({
    id,
    name,
    login,
    installed: !!executable(root, id),
  }))
}
const exec = promisify(execFile)
export async function doctor(root, only) {
  const rows = installed(root).filter(
    (row) => !only || row.id === checkAgent(only),
  )
  return Promise.all(
    rows.map(async (row) => {
      const { id } = row
      const probe = agents[id].probe
      let auth = 'unknown'
      if (row.installed && probe) {
        try {
          const { stdout, stderr } = await exec(executable(root, id), probe, {
            cwd: homedir(),
            env: cliEnv(root, id),
            timeout: 5000,
            maxBuffer: 65536,
            killSignal: 'SIGKILL',
          })
          if (id === 'claude') {
            const info = JSON.parse(stdout)
            if (typeof info.loggedIn === 'boolean')
              auth = info.loggedIn ? 'ready' : 'login'
          } else if (/not logged in/i.test(stdout + stderr)) auth = 'login'
          else if (/logged in/i.test(stdout + stderr)) auth = 'ready'
        } catch (e) {
          if (
            /not logged in|not authenticated|login required|"loggedIn"\s*:\s*false/i.test(
              String(e.stdout) + String(e.stderr),
            )
          )
            auth = 'login'
        }
      }
      const label = !row.installed
        ? id === 'custom'
          ? 'INTENTFRAME_CUSTOM_CLI 경로 미설정 또는 실행 불가'
          : '미설치'
        : auth === 'ready'
          ? '로그인 확인'
          : auth === 'login'
            ? '로그인 필요'
            : '설치됨 · 인증 미확인'
      return { ...row, auth, label }
    }),
  )
}
export function cliArgs(s, remaining) {
  const id = checkAgent(s.agent)
  const args = {
    codex: [
      'exec',
      '--ephemeral',
      '--skip-git-repo-check',
      '--sandbox',
      'read-only',
      '--json',
    ],
    claude: [
      '-p',
      '--output-format',
      'json',
      '--tools',
      '',
      '--strict-mcp-config',
      '--disable-slash-commands',
      '--setting-sources',
      'user',
      '--no-session-persistence',
    ],
    gemini: [
      '-p',
      'Read the JSON task from stdin. Output only the requested JSON.',
      '--output-format',
      'json',
      '--admin-policy',
      'intentframe-policy.toml',
    ],
    opencode: ['run', '--format', 'json'],
    custom: [],
  }[id]
  if (id !== 'custom' && s.model && s.model !== 'default')
    args.push('--model', s.model)
  if (id === 'claude' || id === 'codex')
    args.push('--effort', s.reasoning || 'medium')
  if (id === 'claude' && Number.isFinite(remaining))
    args.push('--max-budget-usd', String(Math.floor(remaining * 1e6) / 1e6))
  if (id === 'codex') args.push('-')
  return args
}
export function invokeLocal(root, id, args, opts) {
  const file = executable(root, id)
  if (!file) return { error: { code: 'ENOENT' }, status: null }
  if (id === 'gemini')
    writeFileSync(
      join(opts.cwd, 'intentframe-policy.toml'),
      '[[rule]]\ntoolName = "*"\ndecision = "deny"\npriority = 999\n',
      { flag: 'wx' },
    )
  if (id === 'opencode') {
    const version = spawnSync(file, ['--version'], {
      cwd: opts.cwd,
      env: opts.env,
      encoding: 'utf8',
      input: '',
      timeout: 5000,
    })
    if (!/^v?1\./.test(version.stdout?.trim() || ''))
      return { status: 1, stderr: 'unknown option: OpenCode version' }
  }
  return runCli(file, args, opts)
}
