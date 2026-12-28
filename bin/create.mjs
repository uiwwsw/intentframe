#!/usr/bin/env node
import { workflow } from '../src/ci.mjs'
import {
  mkdirSync,
  writeFileSync,
  existsSync,
  copyFileSync,
  chmodSync,
} from 'node:fs'
import { resolve, dirname } from 'node:path'
import { parseArgs } from 'node:util'
import { starter } from '../src/starter.mjs'
import { reactFiles } from '../src/react.mjs'
import { nextFiles } from '../src/next.mjs'
import { analyze } from '../src/analyze.mjs'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    template: { type: 'string', default: 'vanilla' },
    help: { type: 'boolean', short: 'h' },
  },
})
const template = values.template
if (
  values.help ||
  positionals.length !== 1 ||
  !['vanilla', 'react', 'next'].includes(template)
) {
  console.log(
    'create-intentframe <new-directory> [--template vanilla|react|next]',
  )
  process.exit(values.help ? 0 : 1)
}
const root = resolve(positionals[0])
if (existsSync(root)) {
  console.error('Destination already exists')
  process.exit(1)
}
const json = (obj) => JSON.stringify(obj, null, 2) + '\n'
const write = (file, data) => {
  const path = resolve(root, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, data, { flag: 'wx' })
}
const scripts = Object.fromEntries(
  ['dev', 'plan', 'sync', 'verify', 'build'].map((k) => [
    k,
    'node .intentframe/bin/intent.mjs ' + k,
  ]),
)
const pkg = {
  private: true,
  type: 'module',
  scripts,
  devDependencies: { 'create-intentframe': 'file:.intentframe' },
}
const config = { adapter: template }
const content =
  template === 'vanilla'
    ? starter
    : template === 'next'
      ? nextFiles
      : reactFiles
if (template !== 'vanilla') {
  const next = template === 'next'
  pkg.dependencies = {
    react: '^19.2.0',
    'react-dom': '^19.2.0',
    ...(next ? { next: '^16.0.0' } : {}),
  }
  Object.assign(pkg.devDependencies, {
    typescript: '^5.9.0',
    '@types/react': '^19',
    '@types/react-dom': '^19',
    '@types/node': '^22',
    ...(!next ? { vite: '^7.0.0' } : {}),
  })
  config.dev = next
    ? ['next', 'dev', '--hostname', '127.0.0.1']
    : ['vite', '--host', '127.0.0.1']
  config.verify = ['tsc', '--noEmit']
  config.build = next ? ['next', 'build', '--webpack'] : ['vite', 'build']
  write(
    'tsconfig.json',
    json({
      compilerOptions: {
        target: 'ES2022',
        lib: ['dom', 'dom.iterable', 'esnext'],
        allowJs: true,
        incremental: next,
        resolveJsonModule: true,
        module: 'esnext',
        moduleResolution: 'bundler',
        jsx: 'react-jsx',
        strict: true,
        skipLibCheck: true,
        allowImportingTsExtensions: true,
        esModuleInterop: true,
        noEmit: true,
        isolatedModules: true,
        ...(next ? { plugins: [{ name: 'next' }] } : {}),
      },
      include: [
        'src/**/*',
        'next-env.d.ts',
        '.next/types/**/*.ts',
        '.next/dev/types/**/*.ts',
      ],
      exclude: ['node_modules'],
    }),
  )
  write(
    'project.md',
    '# IntentFrame\n\nOutput: ' + template + ' with TypeScript.\n',
  )
  write(
    'routes/home/page.md',
    `# Home
## Basic
- Path: /
- Title: IntentFrame
- Description: Build from a page brief.
- Visibility: public
- Robots: index

## Requirements
- Show the project starting point and editing instructions.

## Design
- Responsive layout with keyboard-accessible controls.

## Owns
${Object.keys(content)
  .map((f) => '- ' + f)
  .join('\n')}

## Acceptance
- Expanding Next steps reveals the page brief and implementation paths.
`,
  )
}
for (const [file, data] of Object.entries(content)) write(file, data)
for (const dir of [
  'components',
  'services',
  'policies',
  'assets',
  'changes',
  'routes/home/resources',
])
  mkdirSync(resolve(root, dir), { recursive: true })
write('.github/workflows/intent.yml', workflow)
write('package.json', json(pkg))
write('intent.config.ts', 'export default ' + json(config))
write(
  '.gitignore',
  'node_modules/\ndist/\n.next/\nnext-env.d.ts\n*.tsbuildinfo\n',
)
write(
  'AGENTS.md',
  `# IntentFrame
Read project.md, intent.config.ts and the relevant routes/**/page.md first.
Turn the request into a brief in the author's language. Link evidence under Design,
Requirements, API or References. Interpret attachments with permission. Mark inferred
facts under Inferred and unresolved contradictions under Conflict. Never guess missing facts.
Run npm run plan -- <id> --json. Inspect dependencies and reverse impact.
Only edit the agreed spec, its resources and exact Owns paths. Request shared work in
changes/<topic>.md with problem, affected ids, proposed edit and acceptance criteria.
Record fixes, evidence and remaining issues there for the next agent.
Run npm run sync. Check every acceptance criterion, including behavior, manually or with tests.
After review run npm run sync -- --accept then npm run verify -- --base HEAD --scope <id>.
Never expand ownership or update the baseline to hide a failure. Run npm run build.
`,
)
write(
  'changes/README.md',
  '# Change requests\n\nOne file per topic. Record status, affected IDs, issue, proposal, acceptance checks and evidence.\n',
)
write(
  '.intentframe/package.json',
  json({
    name: 'create-intentframe',
    version: '0.1.0',
    private: true,
    type: 'module',
    bin: { intent: 'bin/intent.mjs' },
  }),
)
for (const file of [
  'bin/intent.mjs',
  'src/analyze.mjs',
  'src/guard.mjs',
  'src/server.mjs',
  'src/spec.mjs',
]) {
  const dest = resolve(root, '.intentframe', file)
  mkdirSync(dirname(dest), { recursive: true })
  copyFileSync(new URL('../' + file, import.meta.url), dest)
}
chmodSync(resolve(root, '.intentframe/bin/intent.mjs'), 0o755)
const report = analyze(root, config)
if (report.errors.length) throw Error(report.errors.join('\n'))
write('intent.lock.json', json(report.lock))
console.log(
  'Created ' +
    root +
    ' (' +
    template +
    '). Enter the directory, then run npm install and npm run dev.',
)
