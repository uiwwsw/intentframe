# IntentFrame

[한국어 사용법](README.ko.md)

Edit Markdown briefs, inspect effective agent settings and compare local Chrome captures with a design. Node 22.18+ and npm are required. QA uses installed Google Chrome.

```sh
npx --yes github:uiwwsw/intentframe my-app --template vanilla
cd my-app
npm install
npm run studio
```

Open the loopback URL printed by Studio. Run `npm run dev` in another terminal for interactive testing. Choose vanilla JavaScript, `react` (Vite + TypeScript), or `next` (Next.js + TypeScript) at creation. Existing 0.1 projects keep their bundled CLI. For 0.2, create a separate project and port your briefs and app deliberately.

## Two kinds of document

Write project defaults in **intent.md**. Natural language describes the product. A standalone assignment configures a setting.

```md
# Bookshop

Help readers find nearby stores.

framework = vanilla
agent = codex
model = default
reasoning = medium
strategy = balanced
```

**routes/page.md** describes the home page. A single sentence in **routes/login/page.md** is enough for planning. Add evidence and overrides as needed.

```md
Sign in and return to the previous page.

design = ./mobile.png
design = ./desktop.png
plan = ./brief.pdf
api = https://example.org/docs
dependencies = routes/_shared/auth.md
reasoning = high
acceptance = Invalid credentials show an inline error
acceptance = Keyboard navigation reaches the submit button
```

Create the files you reference. Repeat design, plan, api, reference, policy, dependencies or acceptance. Scalar duplicates and unknown keys are errors. Root settings override defaults, page settings override the root. Pages cannot loosen permissions or raise caps. Set budget and dailyBudget in dollars (e.g. $10), tokensPerPage as an integer and page tokens as a lower integer. Missing usage is unknown. Costs are local to this checkout, daily windows use UTC.

## Review and execution

- `npx intent plan --json` shows resolved settings, sources, affected routes and pending implementations.
- `npx intent run routes/login` previews the command and blockers. Studio's AI button or `--execute` invokes the installed Codex or Claude CLI. This can incur charges and sends the project and page text, linked text evidence and owned source to that provider. Binary references and remote URLs need separate interpretation. Do not include secrets. Use trusted projects and CLI installations only.
- The host accepts JSON file edits within a route's allowed paths. Review the diff before executing generated code. A model can ask a question instead. The strategy is prompt guidance. Retry applies to temporary process startup failures only. Unsupported hard token limits block both CLIs. Dollar caps require Claude's budget option. Provider charges are not guaranteed by local accounting. `npx intent usage` shows receipts and distinguishes requested settings from reported usage.
- `npx intent sync` reports drift. After reviewing the whole change, `npx intent sync --accept` updates .intentframe/intent.lock.json. `npx intent verify --base HEAD --scope routes/login` checks local changes against existing base ownership. Use a base SHA for committed work. Set INTENT_SCOPE in GitHub for CI (default routes). New routes and ownership changes require project-level review.
- `npm run build` requires clean checks. Sources live in .intentframe/app, with dist or .next beneath it. Keep the implementation and .intentframe/manifest.json in Git. Manifest owners use paths relative to the app. Switching frameworks requires migrating those files. For trusted custom projects set framework = custom and supply dev, verify and build as JSON argument arrays in intent.md. Custom capture is unsupported.

## QA

Select a page, choose QA, set a viewport and capture. Use local PNG, JPEG or WebP references, or select a comparison image from disk. For Figma links export an image first. Captures use a fresh browser with external requests blocked. Side-by-side and overlay modes use the same display width. Match the reference viewport for alignment.

Progress is the fraction of passed checks: brief validity, implementation files, reviewed hashes, browser render and each manually confirmed acceptance item (requirements when no acceptance list exists). The overall percentage uses all page checks. It does not measure pixel similarity or prove behavior. Changes to tracked inputs invalidate prior evidence. Screenshots, manual evidence and usage stay local.

## Development

Run npm ci, npm run lint, npm test and npm run build. Run npm run test:studio for the Chrome end-to-end test with npm registry access.
