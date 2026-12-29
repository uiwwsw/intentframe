import {
  accessSync,
  mkdirSync,
  lstatSync,
  renameSync,
  mkdtempSync,
  rmSync,
  constants,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { runCli } from './cli-process.mjs'
import { spawnSync, execFile } from 'node:child_process'
import { dirname, delimiter, isAbsolute, join, sep } from 'node:path'
import { homedir, tmpdir } from 'node:os'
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
const codexVersion = '0.180.0'
const managed = () =>
  join(homedir(), '.intentframe', 'tools', 'codex-' + codexVersion)
const npmEntry = (prefix) =>
  join(prefix, 'node_modules', '@openai', 'codex', 'bin', 'codex.js')
function* candidates(root, agent) {
  if (agent === 'custom') {
    yield process.env.INTENTFRAME_CUSTOM_CLI
    return
  }
  if (agent === 'codex' && process.env.INTENTFRAME_CODEX_CLI) {
    yield process.env.INTENTFRAME_CODEX_CLI
    return
  }
  const dirs = cliEnv(root, agent).PATH.split(delimiter).filter(Boolean)
  for (const dir of dirs) {
    yield join(dir, agent + (process.platform === 'win32' ? '.exe' : ''))
    if (agent === 'codex' && process.platform === 'win32') yield npmEntry(dir)
  }
  if (agent !== 'codex') return
  yield npmEntry(managed())
  if (process.platform === 'darwin') {
    for (const base of ['/Applications', join(homedir(), 'Applications')]) {
      yield join(
        base,
        'ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex',
      )
      yield join(base, 'Codex.app/Contents/Resources/codex')
    }
    yield '/opt/homebrew/bin/codex'
  }
  if (process.platform === 'win32') {
    if (process.env.APPDATA) yield npmEntry(join(process.env.APPDATA, 'npm'))
  } else {
    yield '/usr/local/bin/codex'
    yield join(homedir(), '.local', 'bin', 'codex')
    yield join(homedir(), '.npm-global', 'bin', 'codex')
  }
}
function invocation(file, args) {
  return file.endsWith('.js') &&
    file.endsWith(join('@openai', 'codex', 'bin', 'codex.js'))
    ? [process.execPath, [file, ...args]]
    : [file, args]
}
export function executable(root, agent) {
  checkAgent(agent)
  for (const path of candidates(root, agent)) {
    if (!external(root, path)) continue
    try {
      if (process.platform === 'win32' && /\.(bat|cmd|ps1)$/i.test(path))
        continue
      accessSync(
        path,
        invocation(path, [])[0] === path ? constants.X_OK : constants.R_OK,
      )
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
function probeOptions(root, id) {
  return {
    cwd: homedir(),
    env: cliEnv(root, id),
    timeout: 10000,
    maxBuffer: 131072,
    killSignal: 'SIGKILL',
    windowsHide: true,
  }
}
// Installation is user-initiated. Neither the project nor the model can
// choose an executable, npm package, destination or registry.
let installing
export async function installCodex(root) {
  if (process.env.INTENTFRAME_CODEX_CLI && !executable(root, 'codex'))
    throw Error('INTENTFRAME_CODEX_CLI 설정 경로를 확인하세요.')
  if (executable(root, 'codex')) return doctor(root, 'codex')
  if (installing) throw Error('Codex를 설치하는 중입니다.')
  const home = realpathSync(homedir())
  const dest = managed()
  if (!external(root, home))
    throw Error('프로젝트 외부의 사용자 폴더가 필요합니다.')
  for (const folder of [dirname(dirname(dest)), dirname(dest), dest]) {
    try {
      mkdirSync(folder, { mode: 0o700 })
    } catch (e) {
      if (e.code !== 'EEXIST') throw e
    }
    if (!lstatSync(folder).isDirectory() || !external(root, folder))
      throw Error('설치 폴더를 확인하세요.')
  }
  const bin = dirname(process.execPath)
  const npm = [
    join(bin, 'node_modules/npm/bin/npm-cli.js'),
    join(bin, 'npm'),
    join(bin, '../lib/node_modules/npm/bin/npm-cli.js'),
  ].find(
    (p) =>
      external(root, p) &&
      realpathSync(p).endsWith(join('npm', 'bin', 'npm-cli.js')),
  )
  if (!npm)
    throw Error(
      'Node.js에 포함된 npm을 찾지 못했습니다. npm install -g @openai/codex 후 연결을 확인하세요.',
    )
  const dir = mkdtempSync(join(dest, 'install-'))
  try {
    installing = exec(
      process.execPath,
      [
        realpathSync(npm),
        'install',
        '--prefix',
        dir,
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
        '--no-save',
        '--include=optional',
        '--registry=https://registry.npmjs.org/',
        '@openai/codex@' + codexVersion,
      ],
      {
        cwd: dir,
        env: {
          ...cliEnv(root, 'codex'),
          npm_config_userconfig: join(dir, 'empty.npmrc'),
          npm_config_globalconfig: join(dir, 'global.npmrc'),
        },
        timeout: 120000,
        windowsHide: true,
      },
    )
    await installing
    if (!external(root, npmEntry(dir))) throw Error()
    await exec(
      ...invocation(npmEntry(dir), ['exec', '--help']),
      probeOptions(root, 'codex'),
    )
    renameSync(join(dir, 'node_modules'), join(dest, 'node_modules'))
  } catch {
    throw Error(
      'Codex 설치를 완료하지 못했습니다. 인터넷 연결과 사용자 폴더 권한을 확인한 뒤 다시 시도하세요.',
    )
  } finally {
    installing = undefined
    rmSync(dir, { recursive: true, force: true })
  }
  return doctor(root, 'codex')
}
export async function doctor(root, only) {
  if (only) checkAgent(only)
  return Promise.all(
    installed(root)
      .filter((row) => !only || row.id === only)
      .map(async (row) => {
        const { id } = row
        const file = executable(root, id)
        const probe = agents[id].probe
        let auth = 'unknown',
          usable = !!file
        if (file && probe) {
          const check = (args) =>
            exec(...invocation(file, args), probeOptions(root, id))
          try {
            if (id === 'codex') {
              usable = false
              // Probe the same launcher, isolated working directory and flags used by implementation.
              const cwd = mkdtempSync(join(tmpdir(), 'intentframe-doctor-'))
              try {
                const args = cliArgs({ agent: 'codex' }).slice(0, -1)
                const result = await runCli(
                  ...invocation(file, [...args, '--help']),
                  { ...probeOptions(root, id), cwd, input: '' },
                )
                if (result.error || result.status !== 0)
                  throw Error('Codex exec probe failed')
              } finally {
                rmSync(cwd, { recursive: true, force: true })
              }
              usable = true
            }
            const { stdout, stderr } = await check(probe)
            if (id === 'claude') {
              const info = JSON.parse(stdout)
              if (typeof info.loggedIn === 'boolean')
                auth = info.loggedIn ? 'ready' : 'login'
            } else if (/not logged in/i.test(stdout + stderr)) auth = 'login'
            else if (/logged in/i.test(stdout + stderr)) auth = 'ready'
          } catch (e) {
            if (['ENOENT', 'EACCES', 'ENOEXEC'].includes(e.code)) usable = false
            if (
              usable &&
              /not logged in|not authenticated|login required|"loggedIn"\s*:\s*false/i.test(
                String(e.stdout) + String(e.stderr),
              )
            )
              auth = 'login'
          }
        }
        const label = !file
          ? id === 'custom'
            ? 'INTENTFRAME_CUSTOM_CLI 경로 미설정 또는 실행 불가'
            : id === 'codex' && process.env.INTENTFRAME_CODEX_CLI
              ? 'INTENTFRAME_CODEX_CLI 경로 확인 필요'
              : '미설치'
          : !usable
            ? '실행 실패 · 실행 권한과 CLI 버전을 확인하세요.'
            : auth === 'ready'
              ? id === 'codex'
                ? '실행 및 로그인 확인'
                : '로그인 확인'
              : auth === 'login'
                ? '로그인 필요'
                : '설치됨 · 인증 미확인'
        return {
          ...row,
          auth,
          usable,
          label,
          canInstall:
            id === 'codex' && !file && !process.env.INTENTFRAME_CODEX_CLI,
          ...(id === 'codex' && file
            ? { login: 'npx intent login codex' }
            : {}),
        }
      }),
  )
}
export function loginCodex(root) {
  const file = executable(root, 'codex')
  if (!file)
    throw Error('먼저 npx intent doctor codex --install 을 실행하세요.')
  const result = spawnSync(...invocation(file, ['login']), {
    cwd: homedir(),
    env: cliEnv(root, 'codex'),
    stdio: 'inherit',
    shell: false,
  })
  if (result.status !== 0) throw Error('Codex 로그인에 실패했습니다.')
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
  return runCli(...invocation(file, args), opts).then((result) =>
    result.error?.code === 'ENOENT'
      ? { ...result, error: { code: 'CLI_START' } }
      : result,
  )
}
