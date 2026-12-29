# IntentFrame Studio

[한국어](README.ko.md) · [Try the interactive demo](https://intentframe-studio.vercel.app/) · [Quick start](#start-in-a-repository)

**Which parts of your AI-built app have you verified?**

IntentFrame is a local workspace for recording each requirement, its implementation status, browser evidence and sign-off. Keep the brief and checks in your repository. Review local evidence even after the agent session ends.

[Try the ticket demo](https://intentframe-studio.vercel.app/). Only one of five requirements passes initially. Check the booking button, apply the preset fix, compare versions and approve the result. The demo measures the rendered page directly.

![IntentFrame Studio showing a working app above the change request box](docs/studio.webp)

## From a page request to QA

Type a request or paste a link. Drop images and files directly into the text box, paste them or use the attachment button. Files alone are also accepted.

The checkbox next to Implement controls automatic planning. Turn it on to organize the request into pages and editable conditions before implementation. Turn it off to work directly from the supplied brief without adding pages or requirements. Both modes keep the source and run verification.

Switch between the requirement tree and the source request in the sidebar. Each branch counts its own check and all descendants once. Select a row to inspect evidence or request a change. Advanced mode also shows saved browser test steps. In the editor, drop on the middle of a row to nest it or near an edge to reorder it. Arrow buttons provide keyboard access. Moving a branch preserves matching checks when the code, materials and test conditions are unchanged.

Split any requirement again, edit its expected result or remove its subtree. The planner supports ten pages, a hundred requirements and five levels per plan. Imported projects and custom frameworks keep planning within the selected page. Saving the tree writes a nested list in `page.md` alongside the original request. Edit the quoted expected result below each item and preserve its ID comment. Legacy `intentframe-outline` blocks remain readable and convert on the next tree save. Local history records proposals, accepted versions and removals. Run `intent report --markdown` to export grouped checkboxes reflecting actual automated results.

Open **변경 이력** in the sidebar to compare any two saved versions. Review additions, edits, deletions, moves, the entire earlier tree, its original brief and verification runs. The most recently implemented version can lag behind the brief. Run `npx intent versions routes` to inspect the root page from the CLI.

Studio stores numbered snapshots such as `history/v001.md` beside each page. Repeated checks and identical saves keep the same number. Studio and the versions command record external edits when observed. Legacy history uses available archived briefs and their recorded times. Unobserved intermediate edits cannot be recovered. Treat snapshots as read-only. Check for sensitive material before sharing via Git, including deleted text and extracted plan content. Execution and capture records stay local.

Advanced mode lets you change which attached images are used for screen comparison. Codex receives supported images. Text plans can be MD, TXT, CSV or JSON. Other files are archived. Links are saved as addresses without automatically fetching their contents.

Use the running app and request changes directly below it. Follow-up planning defaults to on in automatic mode when the page has an outline. Turn it on to turn just the new material into additional conditions on this page. Studio keeps existing branches and the source text in the page Markdown. Request history connects the original, attached files, generated conditions, both versions and verification evidence. Advanced mode also supports saving a note or updating the brief without running an agent.

Each implementation or verification cycle checks the same assertions in two fresh Chrome sessions. If the outcomes disagree, Studio flags the item and retains the more severe result. Automatic repair targets repairable failures within the configured budget, then repeats the checks. Blocked environments and gaps in test coverage require review. Model review runs at most once per cycle.

Run local verification per item. With Codex, automatic review, visual checks and capture enabled, opt into AI review for one item without changing code. Automatic reviews after implementation also prioritize per-test screenshots when recording is on. Up to eight verification images accompany the brief, code and supported attachments. Inspect the evidence for sensitive data before sending. Failed or blocked checks cannot be overridden by a model.

## Review requirements on the service map

Run `npm run dev` and choose a page. The map shows project policy and each screen’s passed and total checks. Arrows connect observed local page links. Dashed lines show declared dependencies. Drag the background to pan or drag a title to move a screen. Double-click to focus. The focused map also supports arrow keys and +/−.

Select a control to inspect its requirements, run a check, open evidence or draft feedback. Capture the page in QA to measure up to 100 visible elements per design. Switch between the wireframe, actual screenshot and design. Before capture, the layout is inferred from source labels or requirement text.

Review automatic matches and bind ambiguous controls manually. Studio stores positions and bindings by design and requirement version in local `.intentframe/qa/map.json`. Rearranging resets positions only. Layout changes preserve checks and approvals. The list below the map includes nonvisual requirements.

## Turn a brief into reviewable requirements

Save the original request and any attached plan from the page editor or the QA form. Review each line as written, adopt an edited statement with an observable outcome, or keep a description as reference only. Local rules flag some ambiguous statements. An optional proposal sends up to 20 selected lines with project context and attachments to the configured CLI and may incur charges.

Review decisions live in an `intentframe-review` block in the page Markdown. A changed source line needs fresh review. Use `npx intent refine` for draft suggestions and `npx intent report --markdown` for a review document.

## Review individual requirements

Select one or more items on a page. Verification runs saved checks and explicit scenarios without calling a coding agent. Implementation and repair ask the project's local CLI to work on the selected scope. Review other behavior in shared files after a change.

```sh
npx intent requirements
npx intent status --unverified
npx intent status --failed
npx intent status --remaining
npx intent report > report.json
npx intent verify REQ-id
npx intent implement REQ-id --execute
npx intent fix REQ-id --execute
npx intent history REQ-id
```

Replace `REQ-id` with a listed ID. Separate IDs on one page with commas. Without `--execute`, item implementation and repair only preview the selection. Verification returns 0 for pass, 1 for failure or blocked execution, and 2 for missing evidence or review. Bare `intent verify` still checks the project structure. The read-only MCP tool `get_requirements` takes a page and optional `item` and `remaining` filters.

Automatic coverage counts every registered item. Manual confirmation needs a note and preserves the automatic result. Approval requires a pass or confirmation and is blocked by failures and execution errors. Changed inputs invalidate prior evidence. Repeated failures following a pass are flagged. Static labels missing from the brief are candidates until registered.

IDs are stored in `.intentframe/requirements/`. Exact text within a source survives reordering. Remaining lines of equal count are paired by position, so review mixed edits. Local history and captures stay in `.intentframe/qa/`.

## Start in a repository

```sh
npm install -D github:uiwwsw/intentframe
npx intent dev
```

For existing projects, review editable Markdown drafts from static HTML pages, Vite React src/App or static Next.js App Router pages. Import keeps the original code and scripts intact. Run the import again from a connected page to append newly detected checks. Static analysis finds literal labels, headings, links and controls. Document dynamic content, backend behavior and business rules separately. Existing routes or setup files block the initial import to avoid overwrites.

Basic mode edits prose and attachments. Advanced mode exposes Markdown, settings and a QA loading simulation. Set `loading = auto`, skeleton, spinner or previous globally or per page. Generated templates handle slow initial renders. Use window.intentFrame.load with a stable user identity and request key for scoped reuse and call window.intentFrame.reset() on account changes. Migrated apps receive loading instructions during implementation without runtime injection.

Committed briefs and attachments are visible to repository readers. Use private repositories for team material. Back up ignored local QA history separately.

## Develop from the terminal

Run `npx intent init --agent codex --brief "List upcoming shows"` after installation. Existing projects show a draft first. Review it and run `npx intent migrate --accept --agent codex` to import. Generated apps are already initialized.

```sh
npx intent doctor
npx intent agent codex
npx intent run
npx intent run --execute
npx intent status --json
```

Preview the queue with `run`. Add `--execute` to plan, implement and verify with the same workflow as Studio. Use `npx intent pause` in another terminal to stop after the current page. To switch providers and continue, run the following commands.

```sh
npx intent agent claude
npx intent resume --execute
npx intent fix "Enable booking after selecting a date" --page routes
npx intent add --plan ./booking.md --page routes
npx intent history routes
npx intent qa routes
```

- `fix` and `add` save notes locally. Append `--execute` to apply a request, or use `npx intent fix --from <key> --page routes --execute` later. Only executed requests enter agent context. `qa` replays existing tests.
- Select one `agent` in `intent.md`. Remove legacy agent overrides from page briefs. Changing the agent with `intent agent` resets the project model to its default. Page model overrides still apply. Each CLI receives the current brief, implementation context and up to five recent executed requests for that page. Private chat sessions stay with their provider.
- Sign in through your CLI. Use `doctor` to check Codex and Claude login status. Experimental adapters for Gemini CLI (requires admin policy support) and OpenCode 1.x detect installation only. Only Codex receives images. API key environment variables are excluded from the runner environment. A local CLI runs with your account permissions and can read its own configuration. Usage and cost are reported locally when available.
- To use `custom`, set `INTENTFRAME_CUSTOM_CLI` to an absolute executable path outside the project. Use a trusted program. It receives one JSON task over stdin and returns `{"files":{"allowed path":"full source"}}` for implementation or `{"items":[...]}` for planning and review on stdout.
- Use `--json --non-interactive` for automation. A full execution exits with 0 after all approvals and synchronization, 1 on failure or interruption, and 2 for outstanding QA. Use `npx intent dev` to inspect the same project in Studio.

## Scaffold a new app
 Node 22.18+ and npm are required. QA uses installed Google Chrome.

```sh
npx --yes github:uiwwsw/intentframe my-app --template vanilla
cd my-app
npm install
npm run dev
```

Open the local URL printed by Studio. Choose vanilla JavaScript, React (Vite + TypeScript) or Next.js (TypeScript) with `--template vanilla|react|next`. Older projects bundle their own CLI. Create a fresh project and migrate briefs and sources deliberately.

- `npm run dev` and `npm run studio` open the project workspace. Resolve any brief errors, then start implementation.
- `npm run generate` opens the page editor and preserves existing files. Use + to add a route. Attach multiple design, planning or reference files up to 20 MB each. Files are copied immediately into the document's adjacent `resources/` directory. Save and start to review the queue before confirming provider calls.
- Pause takes effect after the current page. Resume skips completed pages whose inputs and output still match. A page interrupted mid-call may incur another charge.
- Implementation opens the result in the same workspace. Use the embedded interactive preview or open the app in a new browser tab. Only use trusted projects, since real network requests can occur. The preview expires after 30 minutes or when capturing or implementing again.
- Write a follow-up or attach up to five UTF-8 MD, TXT, CSV or JSON plans (64,000 characters each). Recording a note only saves local history. Executing a request adds the brief to the page before the agent runs. History links each request to its baseline and resulting content hashes. The stored baseline is the captured page, not a recording of your live browsing session.
- Expand the QA tools inline to compare designs and choose extra checks.

## Set a project goal

Choose a deliverable during setup or in project settings. The optional purpose is a single line of up to 240 characters. Both fields live in `intent.md` and guide planning, implementation and review. The CLI accepts `--output pwa --purpose "Book appointments on a phone"`.

```ini
purpose = Book appointments on a phone
output = pwa
```

- `web` defaults to a responsive site. `mobile-web` checks viewport metadata and horizontal overflow.
- `pwa` supplies a manifest and icons for new templates and checks Chrome installability. Existing apps supply their own manifest. Offline support requires separate implementation.
- `ios`, `android` and `desktop` provide browser prototypes only. Native packaging is unavailable and device verification stays open.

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

- The workspace tracks implementation separately from manually verified acceptance criteria.
- `npx intent plan --json` shows resolved settings, sources, affected routes and pending implementations.
- `npx intent run routes/login` previews the command and blockers. Studio's AI button or `--execute` invokes the selected local CLI. This can incur charges and sends the project and page text, linked text evidence and owned source to that provider. Codex also receives attached PNG, JPEG and WebP designs. Claude receives text only. PDFs and remote URLs require separate interpretation. Do not include secrets. Use trusted projects and CLI installations only.
- The host accepts JSON file edits within a route's allowed paths. Review the diff before executing generated code. A model can ask a question instead. The strategy is prompt guidance. Retry applies to temporary process startup failures only. Unsupported hard token limits block all adapters. Dollar caps require Claude's budget option. Provider charges are not guaranteed by local accounting. `npx intent usage` shows receipts and distinguishes requested settings from reported usage.
- `npx intent sync` reports drift. After reviewing the whole change, `npx intent sync --accept` updates .intentframe/intent.lock.json. `npx intent verify --base HEAD --scope routes/login` checks local changes against existing base ownership. Use a base SHA for committed work. Set INTENT_SCOPE in GitHub for CI (default routes). New routes and ownership changes require project-level review.
- `npm run build` requires clean checks. Sources live in .intentframe/app, with dist or .next beneath it. Keep the implementation and .intentframe/manifest.json in Git. Manifest owners use paths relative to the app. Switching frameworks requires migrating those files. For trusted custom projects set framework = custom and supply dev, verify and build as JSON argument arrays in intent.md. Custom capture is unsupported.

## QA

Capture all designs or select one. Local PNG, JPEG and WebP images set the capture size automatically. Filename suffixes @2x, @3x and @4x set export density. Large images are scaled to fit 12,000 pixels per side and 12 megapixels total. Without an image, Studio uses 1280×800 for web, 1440×900 for desktop and 390×844 for the other targets. Export Figma designs as images first. Compare side by side or overlay and check acceptance separately for each design. Captures use a fresh browser with external requests blocked.

Progress is the fraction of passed checks: brief validity, implementation files, reviewed hashes, browser render and each manually confirmed acceptance item (requirements when no acceptance list exists). The overall percentage uses all page checks. It does not measure pixel similarity or prove behavior. Changes to tracked inputs invalidate prior evidence. Screenshots, manual evidence and usage stay local.

### Rendering and feedback

Studio runs the local app in Chrome after implementation. Only run trusted projects. Each capture checks visible content, keyboard focus, overflow, broken images, JavaScript errors and navigation away and back. The report includes first paint when available and observed readiness timings. Requests are limited to same-origin GET and HEAD. Test authenticated and server-dependent behavior separately.

Optionally add up to ten lines like `scenario = Show Next Steps → Next Steps → Show Next Steps` to a page brief. Each line specifies an exact button name, newly visible text after the click and optional text expected on return. Other acceptance criteria require human review.

Write a QA request or attach a plan. Studio labels the request automatically. Saving a note in advanced mode leaves the brief untouched. Filter history to pending requests and resume one with its text and attachments. Select a new location if the capture has changed. Confirm a paid revision to update the page brief and link the request to its source and verification outcome. Studio captures the baseline if needed and sends it to Codex when available. If the baseline capture fails, Studio saves the request for later without starting the agent. Set `capture = false` to skip automatic screenshots. Expand the evidence history for the original brief, plan attachments up to 20 MB each, request, coordinates, outcome, before and after images and downloadable side-by-side PNG. Remote references retain only the link. Exact pixel agreement requires identical RGBA values at the comparison size. This is separate from behavior checks.

Local evidence in `.intentframe/qa/` stays outside Git until manually removed. Avoid sensitive material.

## Development

Run npm ci, npm run lint, npm test and npm run build. Run npm run test:studio for the Chrome end-to-end test with npm registry access.

## QA capture and checks

The feature capture switch defaults to on and is saved locally for all pages and designs. It applies to the next manual or automatic capture. Review the result of each configured interaction, re-entry and, when available, failures in QA history. Turning it off keeps the checks, result logs, main screenshot, comparison and existing history. Manual acceptance items and random actions do not produce individual screenshots.

Select required checks per design and run to persist them locally. Recapture clears manual sign-off. Strict pixel comparison checks every original RGBA pixel including antialiasing and rejects downscaled designs. An opt-in correction loop makes up to three paid attempts, stopping on an exact match or execution error. The 50-action monkey test uses offline keyboard, scrolling and button actions after rendering and logs the seed and sequence. Use test data. Required plan checks extract up to ten button scenarios from local Markdown or text plans up to 1 MB each. Write one per line, such as `Open → Settings → Open`. The optional third label is checked on re-entry. Missing or unsupported scenarios cannot satisfy the requirement.

## Verification and handoff

Studio stores versioned criteria and browser checks as JSON under .intentframe/requirements and .intentframe/tests. Planning, implementation and review can each send code, briefs and screenshots to the selected provider and incur charges. Generated browser programs only allow same-origin GET and HEAD requests. Missing evidence stays unverified. Manual sign-off applies to one version.

Set `mode = manual` in intent.md or page.md to skip automated planning, review and repairs. Use `reviewer = off` to skip the review call alone. Automatic repair defaults to three attempts and stops on regression or stalled progress. Set `maxRepairAttempts` from 0 to 5.

Run `npx intent test routes` to replay saved checks without AI. Passing checks can still leave uncovered requirements. Export revision history and open items with `npx intent handoff routes > handoff.json` and import with `npx intent restore routes --accept < handoff.json`. Optional `--evidence` includes potentially sensitive screenshots. Verify imported work again. For scaffolded projects, preview runtime updates with the newly installed CLI's `intent upgrade`, then run `intent upgrade --accept`.

## Connect an MCP client

Copy the JSON from Studio project settings or run `npx intent mcp-config`. Add the intentframe entry to your client's mcpServers. Keep machine-specific paths out of version control. The local stdio server exposes read-only `list_pages`, `get_requirements` and `get_changes` tools. Connected clients can see requirement text, verification reasons and the latest 20 change requests for a selected page.
