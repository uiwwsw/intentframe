# create-intentframe

CLI tool for scaffolding intent-driven web projects. Creates a complete project with agent-optimized workflows. Requires Node >= 22.18.0.

Give your coding agent the page requirements and references. It maintains a brief,
implementation and change notes. IntentFrame checks the result without connecting
to a model or uploading your files. [한국어 사용법](README.ko.md)

## Available Templates

| Template | Description | Dependencies |
|----------|-------------|--------------|
| `vanilla` | HTML, CSS, JavaScript only | none |
| `react` | React + Vite | react, react-dom, vite |
| `next` | Next.js App Router | react, react-dom, next |

## Creating a Project

### Local checkout

```bash
node bin/create.mjs my-app
cd my-app
npm install
```

### After npm publication

```bash
npx create-intentframe my-app
cd my-app
npm install
```

## Generated Scripts

After creation, run from the project directory:

```bash
npm run dev      # Start development server
npm run plan     # Show route dependencies
npm run sync     # Report drift (no changes)
npm run build    # Production build
npm run verify   # Type check and verify
```

## Intent Commands

```bash
npx intent dev                           # Start dev server (use --port to override)
npx intent plan [id] --json              # Show dependencies as JSON
npx intent sync                          # Show drift only
npx intent sync --accept                 # Apply changes to intent.lock.json
npx intent verify --base HEAD --scope routes/home # Git diff verification
npx intent build                         # Production build
```

## Project Structure

```
my-app/
├── routes/
│   └── home/
│       └── page.md             # Page brief with requirements/design
├── .intentframe/
│   └── package.json            # Linked package for CLI tooling
├── src/                          # Template-specific (vanilla/react/next)
├── components/
├── services/
├── policies/
├── assets/
├── changes/                      # Change request tracking
├── intent.config.ts              # Adapter config
└── AGENTS.md                     # Agent instructions
```

## Configuration

Projects are configured via `intent.config.ts`:

```ts
export default {
  adapter: 'custom',
  dev: ['npm', 'run', 'start'],
  verify: ['npm', 'test'],
  build: ['npm', 'run', 'bundle']
}
```

## Template Examples

### Vanilla Template

Creates a minimal project with plain HTML, CSS, and JavaScript:

```bash
npx create-intentframe my-app --template vanilla
```

Vite and Next.js templates use TypeScript for type safety.

### React Template

Creates a React + Vite project with TypeScript:

```bash
npx create-intentframe my-app --template react
```

### Next Template

Creates a Next.js App Router project with TypeScript:

```bash
npx create-intentframe my-app --template next
```

## Verification Process

1. **Checkout** a PR branch
2. **Run** `npm run plan -- <id> --json` to inspect dependencies
3. **Review** the diff manually
4. **Apply** `npm run sync -- --accept` to lock changes
5. **Verify** with `npm run verify -- --base HEAD --scope <id>`

Scope restricts which paths the agent can modify. Use comma-separated IDs: `--scope routes/home,components/header`.

## Metadata vs File Checks

| Check | Scope | Limitation |
|-------|-------|------------|
| `intent.lock.json` | Drift detection | Files changed outside intent |
| `routes/*/page.md` | Requirements spec | Human interpretation required |
| `HTML meta` | SEO verification | Only basic title/description |

AI review cannot replace human judgment for nuanced requirements. Always review acceptance criteria before running `--accept`.

## Markdown Spec Format

Route files (`routes/*/page.md`) use a structured format:

```markdown
## Basic
- Path: /
- Title: Home
- Description: Project landing page
- Visibility: public
- Robots: index

## Requirements
- Feature description

## Design
- Design reference [link](url)

## Owns
- src/index.html
- src/style.css

## Acceptance
- [ ] Requirement 1
- [ ] Requirement 2
```

## Dependencies

| File | Purpose |
|------|---------|
| `bin/create.mjs` | Project scaffolding |
| `bin/intent.mjs` | CLI agent commands |
| `src/analyze.mjs` | Parses page.md, tracks drift, validates structure |
| `src/guard.mjs` | Path sanitization, file hashing, scope enforcement |

## Dependency Graph

The project's dependency system tracks relationships between routes and components:

- **Routes** (`routes/*/page.md`) declare ownership of source files via `Owns` section
- **Components** (`components/*`) are reusable UI pieces
- **Services** (`services/*`) handle business logic and data
- **Policies** (`policies/*`) define access control and validation rules

Use root-relative IDs for dependencies and paths relative to the brief for attachments.
Create the referenced files before verification.

```markdown
## Dependencies
- components/header.md
## Design
- ./resources/mock.png
- https://example.org/design
## Requirements
- ./resources/brief.pdf
- Return to the previous page after sign-in.
```

Use `npx intent plan components/header --json` for transitive impact and the parsed
fields. Provided values, inferred route paths, defaults, missing data and conflicts
are reported separately. Mark unresolved evidence under `## Conflict` or `## Missing`.
An agent must interpret binaries and remote URLs. Only local bytes are hashed.
Vanilla checks HTML title, description and indexing. Other adapters run their own
verification commands. Never load untrusted configuration or commands on your machine.

## Working with a team

Commit the generated files and npm lockfile. The example GitHub workflow checks
changes against the base revision with the repository variable `INTENT_SCOPE`
(default `routes/home`). Use comma-separated existing IDs. Only their original
owned files, briefs, resource directories, change notes and intent lock are allowed.
New routes, ownership and tooling require separate project-level review.
Protect the workflow and require the check in your repository. This checks a diff,
not operating-system permissions. Record issues and acceptance evidence in changes/.
Use an explicit base commit for committed changes. HEAD checks local edits only.

To adopt an existing app, install the CLI as a development dependency, add a
custom config as above and map your actual source paths in routes/home/page.md.
Review the initial `npx intent plan --json` before `npx intent sync --accept`.
Do not call IntentFrame recursively from the configured commands.

## Development

Run `npm ci`, `npm run lint`, `npm test` and `npm run build` (package preview).
