#!/usr/bin/env node
import { projectTemplate, setGoal } from '../src/config.mjs'
import { workflow } from '../src/ci.mjs'
import {
  mkdirSync,
  writeFileSync,
  existsSync,
  copyFileSync,
  chmodSync,
} from 'node:fs'
import { resolve, dirname } from 'node:path'
import manifest from '../package.json' with { type: 'json' }
import { parseArgs } from 'node:util'
import { starter } from '../src/starter.mjs'
import { reactFiles } from '../src/react.mjs'
import { nextFiles } from '../src/next.mjs'
import { analyze } from '../src/analyze.mjs'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    agent: { type: 'string', default: 'codex' },
    output: { type: 'string', default: 'web' },
    purpose: { type: 'string' },
    database: { type: 'string' },
    infrastructure: { type: 'string' },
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
    'create-intentframe <new-directory> [--template vanilla|react|next] [--database auto|sqlite|indexeddb|none] [--infrastructure auto|local|static] [--agent codex|claude|gemini|opencode|custom] [--output web|mobile-web|pwa|ios|android|desktop] [--purpose "..."]',
  )
  process.exit(values.help ? 0 : 1)
}
const goal = setGoal(
  projectTemplate(
    'My project',
    'framework = ' + template + '\nagent = codex\nstrategy = balanced\n',
  ),
  values,
)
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
  [
    'dev',
    'generate',
    'preview',
    'plan',
    'sync',
    'verify',
    'build',
    'studio',
    'run:agent',
    'doctor',
    'resume',
    'status',
    'requirements',
    'report',
    'implement',
    'agent',
    'pause',
    'history',
    'qa',
    'fix',
    'add',
  ].map((k) => [
    k,
    'node .intentframe/bin/intent.mjs ' + (k === 'run:agent' ? 'run' : k),
  ]),
)
const pkg = {
  private: true,
  type: 'module',
  scripts,
  devDependencies: {
    ...manifest.dependencies,
    [manifest.name]: 'file:.intentframe',
  },
}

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
  write(
    '.intentframe/app/tsconfig.json',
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
        ...(next
          ? { plugins: [{ name: 'next' }] }
          : { types: ['vite/client'] }),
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
}
write('intent.md', goal)
write(
  'routes/page.md',
  'Show an accessible welcome page with next steps.\n\ntitle = IntentFrame\n',
)
write(
  '.intentframe/manifest.json',
  json({ framework: template, owners: { routes: Object.keys(content) } }),
)
for (const [file, data] of Object.entries(content))
  write('.intentframe/app/' + file, data)
write('.intentframe/app/package.json', json({ private: true, type: 'module' }))
write('.github/workflows/intent.yml', workflow)
write('package.json', json(pkg))
write(
  '.gitignore',
  'node_modules/\ndist/\n.next/\nnext-env.d.ts\n*.tsbuildinfo\n.intentframe/usage.jsonl\n.intentframe/data/\n.intentframe/running/\n.intentframe/running-interrupted-*/\n.intentframe/qa/history/\n.intentframe/qa/*.json*\n.intentframe/qa/*.png*\n.intentframe/qa/*.lock\n.intentframe/qa/*.tmp\n.intentframe/flow.json\n.intentframe/app/public/intentframe-loading.js\n.intentframe/app/public/intentframe-pwa/\n',
)
write(
  '.intentframe/package.json',
  json({
    name: manifest.name,
    version: manifest.version,
    private: true,
    type: 'module',
    bin: { intent: 'bin/intent.mjs' },
  }),
)
for (const file of [
  'bin/intent.mjs',
  'src/analyze.mjs',
  ...[
    'review-ui',
    'feature-review',
    'retention',
    'records',
    'documents',
    'sources',
    'facets',
    'review-types',
  ].map((name) => 'src/' + name + '.mjs'),
  'src/guard.mjs',
  'src/server.mjs',
  'src/storage.mjs',
  'src/store-server.mjs',
  'src/agent.mjs',
  'src/cli-errors.mjs',
  'src/cli-runtime.mjs',
  'src/cli-process.mjs',
  'src/cli-output.mjs',
  'src/local-cli.mjs',
  'src/commands.mjs',
  'src/studio.mjs',
  'src/ui.mjs',
  'src/config.mjs',
  'src/targets.mjs',
  'src/request-status.mjs',
  'src/app-icon.mjs',
  'src/delivery.mjs',
  'src/theme.mjs',
  'src/qa.mjs',
  'src/spec.mjs',
  'src/flow.mjs',
  'src/history.mjs',
  'src/history-storage.mjs',
  'src/projects.mjs',
  'src/reverse.mjs',
  'src/mcp.mjs',
  'src/starter.mjs',
  'src/final-tests.mjs',
  'src/studio-theme.mjs',
  'src/loading.mjs',
  'src/compare.mjs',
  'src/history-theme.mjs',
  'src/intake.mjs',
  'src/refine.mjs',
  'src/identity.mjs',
  'src/skills.mjs',
  'src/qa-tree.mjs',
  'src/pass-reuse.mjs',
  'src/detail-intent.mjs',
  'src/feature-plan.mjs',
  'src/feature-state.mjs',
  'src/feature-focus.mjs',
  'src/review-rail.mjs',
  'src/skill-view.mjs',
  'src/tracking.mjs',
  'src/discover.mjs',
  'src/material.mjs',
  'src/outline.mjs',
  'src/outline-store.mjs',
  'src/outline-view.mjs',
  'src/tree-model.mjs',
  'src/tree-ui.mjs',
  'src/version-diff.mjs',
  'src/version-view.mjs',
  'src/versions.mjs',
  'src/tree.css',
  'src/breakdown.mjs',
  'src/request-image.mjs',
  'src/review-shots.mjs',
  'src/map-ui.mjs',
  'src/geometry.mjs',
  'src/map-input.mjs',
  'src/map.css',
  'src/scene.mjs',
  'src/anchor.mjs',
  'src/register-ui.mjs',
  'src/requirements.mjs',
  'src/contract.mjs',
  'src/test-generator.mjs',
  'src/test-runner.mjs',
  'src/verdict.mjs',
  'src/reviewer.mjs',
  'src/handoff.mjs',
  'src/evidence-ui.mjs',
]) {
  const dest = resolve(root, '.intentframe', file)
  mkdirSync(dirname(dest), { recursive: true })
  copyFileSync(new URL('../' + file, import.meta.url), dest)
}
chmodSync(resolve(root, '.intentframe/bin/intent.mjs'), 0o755)
const report = analyze(root)
if (report.errors.length) throw Error(report.errors.join('\n'))
write('.intentframe/intent.lock.json', json(report.lock))
console.log(
  'Created ' +
    root +
    ' (' +
    template +
    '). Enter the directory, then run npm install and npm run dev.\n' +
    'Describe your stack and shared rules under "## 프로젝트 설명" in intent.md. Request features in Studio.',
)
