# IntentFrame

[한국어 사용법](README.ko.md)

Edit Markdown briefs, inspect effective agent settings and compare local Chrome captures with a design. Node 22.18+ and npm are required. QA uses installed Google Chrome.

```sh
npx --yes github:uiwwsw/intentframe my-app --template vanilla
cd my-app
npm install
npm run dev
```

Open the local URL printed by Studio. Choose vanilla JavaScript, React (Vite + TypeScript) or Next.js (TypeScript) with `--template vanilla|react|next`. Older projects bundle their own CLI. Create a fresh project and migrate briefs and sources deliberately.

- `npm run dev` and `npm run studio` open the dashboard. Resolve any brief errors, then start implementation.
- `npm run generate` opens the page editor and preserves existing files. Use + to add a route. Attach multiple design, planning or reference files up to 20 MB each. Files are copied immediately into the document's adjacent `resources/` directory. Save and start to review the queue before confirming provider calls.
- Pause takes effect after the current page. Resume skips completed pages whose inputs and output still match. A page interrupted mid-call may incur another charge.
- Open QA after implementation. For interactive testing, run `npm run preview` in another terminal.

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

- The dashboard tracks implementation separately from manually verified acceptance criteria.
- `npx intent plan --json` shows resolved settings, sources, affected routes and pending implementations.
- `npx intent run routes/login` previews the command and blockers. Studio's AI button or `--execute` invokes the installed Codex or Claude CLI. This can incur charges and sends the project and page text, linked text evidence and owned source to that provider. Codex also receives attached PNG, JPEG and WebP designs. Claude receives text only. PDFs and remote URLs require separate interpretation. Do not include secrets. Use trusted projects and CLI installations only.
- The host accepts JSON file edits within a route's allowed paths. Review the diff before executing generated code. A model can ask a question instead. The strategy is prompt guidance. Retry applies to temporary process startup failures only. Unsupported hard token limits block both CLIs. Dollar caps require Claude's budget option. Provider charges are not guaranteed by local accounting. `npx intent usage` shows receipts and distinguishes requested settings from reported usage.
- `npx intent sync` reports drift. After reviewing the whole change, `npx intent sync --accept` updates .intentframe/intent.lock.json. `npx intent verify --base HEAD --scope routes/login` checks local changes against existing base ownership. Use a base SHA for committed work. Set INTENT_SCOPE in GitHub for CI (default routes). New routes and ownership changes require project-level review.
- `npm run build` requires clean checks. Sources live in .intentframe/app, with dist or .next beneath it. Keep the implementation and .intentframe/manifest.json in Git. Manifest owners use paths relative to the app. Switching frameworks requires migrating those files. For trusted custom projects set framework = custom and supply dev, verify and build as JSON argument arrays in intent.md. Custom capture is unsupported.

## QA

Capture all designs or select one. Local PNG, JPEG and WebP images set the capture size automatically. Filename suffixes @2x, @3x and @4x set export density. Large images are scaled to fit 12,000 pixels per side and 12 megapixels total. The fallback is 1280×800. Export Figma designs as images first. Compare side by side or overlay and check acceptance separately for each design. Captures use a fresh browser with external requests blocked.

Progress is the fraction of passed checks: brief validity, implementation files, reviewed hashes, browser render and each manually confirmed acceptance item (requirements when no acceptance list exists). The overall percentage uses all page checks. It does not measure pixel similarity or prove behavior. Changes to tracked inputs invalidate prior evidence. Screenshots, manual evidence and usage stay local.

## Development

Run npm ci, npm run lint, npm test and npm run build. Run npm run test:studio for the Chrome end-to-end test with npm registry access.
