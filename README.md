# IntentFrame Studio

**Structure your harness engineering from requirements to verification.**

IntentFrame is a local studio for building and maintaining web apps with your coding CLI. Review requirements, approve reusable skills, and connect each technical decision reported by the agent to code changes and browser evidence.

[**Try the demo →**](https://intentframe-studio.vercel.app/) · [Quick start](#quick-start) · [Read the results](#read-the-results) · [한국어](README.ko.md)

## From prompt to a working feature

Send a prompt or attach a file. Studio drafts a requirement tree in the left panel. Select a requirement to edit its name and acceptance criteria. Start implementation with the checked items.

Select a feature to open its page. Request a rename, edit a condition, or add a parent or child to the requirement tree.

In **Verification mode**, describe an action and its expected result. Your project CLI writes browser test steps. Save them, run the feature’s suite, and review the results on that same requirement version.

Connected items open in their respective states. In the generated vanilla app, you can use isolated demo data and draft input. When no connection exists, the default page opens. Click **AI로 화면 연결** (Connect with AI) and the project CLI finds the entry path. Opening examples does not change verification results.

For new and imported projects, advanced mode lets you approve skills for a specific requirement, keyword, or project. A skill such as `.intentframe/skills/cart-limit/skill.md` is versioned and can be shared. Activation is approved locally.

### Attachments and links

- **PDF, PPTX, DOCX** — Studio extracts text locally and sends it to your selected CLI. Attach embedded graphics separately as images.
- **PNG, JPEG, WebP** — sent to Codex and Claude Code along with the prompt.
- **Links** — URL is stored; the remote page is not fetched automatically. Open the link manually if needed.
- **Corrupt, password-protected, scanned, or unsupported files** — convert to text or image before attaching.

## Can a customer add an eleventh pizza?

Open the [interactive demo](https://intentframe-studio.vercel.app/). **All five checks pass** because none of them tests a quantity limit yet. The demo controls are in Korean.

1. **Add Requirement** · Add requirement

   **5/6 pass.** Each pizza now has a limit of ten. In the current build, pressing `+` at ten still adds an eleventh.
2. **Check the Fix** · Check the fix

   **6/6 pass.** Both `+` and **Add** stop at ten for that pizza. Remove one and both controls work again.
3. **View History** · View history

   Expand **Implementation & Verification History** to compare builds v2 and v3 against the same set of requirements, v3.

The demo switches between two prepared builds. Checks run in a separate cart, so your selections do not affect the results. No AI calls or real orders are made. Refresh to start over.

**Rule reuse in the demo** uses prepared examples — distinct from real AI execution.

## Quick start

Use Node.js 22.18 or later and npm. Browser checks require Google Chrome. To run an agent, install a supported coding CLI and sign in through that CLI.

### Open an existing repository

Run these commands in the project root and open the local URL printed in the terminal.

```sh
npm install -D @uiwwsw/intentframe
npx intent dev
```

Studio can draft Markdown requirements from supported HTML, React and Next.js screens. Review the draft under **Import Requirements from Existing Code** and select **Import as Markdown**. Your source files and existing development command stay in place. Add any business rules the code cannot reveal. An initialized repository opens directly in Studio.

### Create a new app

```sh
npx @uiwwsw/intentframe@latest create my-app --template vanilla
cd my-app
npm install
npm run dev
```

Choose `vanilla`, `react` or `next`. In generated projects, `npm run dev` opens Studio and `npm run generate` opens the requirements editor. The pizza shop is a separate web demo.

### Describe the project once, then request features in Studio

Open `intent.md` at the project root. Write in your own words under `## 프로젝트 설명` (project description). Include your audience, stack and rules that should apply across pages. **Project settings** edits this same file.

```md
# Neighborhood market

## 프로젝트 설명
Neighbors sell used goods locally. Prioritize small screens.
Use our existing Node.js server and SQLite. Show prices in won.
Keep phone numbers private.

## IntentFrame
framework = vanilla
agent = codex
database = auto
```

Now ask Studio to let sellers upload a photo and list an item. The CLI receives the shared description when planning, implementing and writing tests. Only feature requests belong in the page tree. Settings under `## IntentFrame` control the runtime. Mentioning a technology in prose does not install dependencies or switch frameworks. Keep secrets out of the file.

For an empty app, run `npx intent init` after installation to generate the file before opening a browser. Edit it, then run `npx intent dev`. You can also write the file first, starting with the exact heading `## 프로젝트 설명` and just the description. Initialization appends the runtime settings. For existing applications, review migration drafts first. Previously initialized projects keep their settings.

### Connect a coding agent

Choose a CLI under **Project settings → Advanced settings** or use the terminal. Studio supports Codex and Claude Code, with experimental Gemini and OpenCode adapters.

```sh
npx intent agent codex
npx intent doctor
npx intent plan --json
```

Use **Check CLI Connection** or `npx intent doctor codex` to check the Codex launcher and login without spending tokens. If missing, **Install Codex** or `npx intent doctor codex --install` installs the official npm package under the user home. Sign in directly using `npx intent login codex`. For a nonstandard installation, set `INTENTFRAME_CODEX_CLI` to an absolute executable outside the project before starting Studio. The official npm `bin/codex.js` entrypoint also works on Windows.

CLI calls have no time limit by default. Studio shows elapsed time and warns after a minute without new output. A quiet CLI can still be working. Stop the current call with **Stop Execution**. The incomplete reply is discarded. Set **CLI Timeout (minutes)** in advanced mode or add `cliTimeoutMinutes = 30` to `intent.md` for a 30-minute limit per call. A page can override this in `page.md`. Set it to `0` to wait without a deadline.

**Database and hosting.** Open **Advanced settings → Database & Runtime** at startup or in project settings. The defaults `database = auto` and `infrastructure = auto` in `intent.md` give new vanilla apps a local Node.js server and SQLite at `.intentframe/data/app.sqlite`. Automated checks use a separate in-memory database. React, Next.js and static exports use browser IndexedDB, separate per origin. Existing apps keep their own data layer. Select `sqlite`, `indexeddb` or `none` for storage and `local` or `static` for hosting. Static export does not copy SQLite data. Generated apps use async `window.intentFrame.store.get(key)`, `.set(key, value)` and `.remove(key)`. Use only non-sensitive single-user prototype data. No cloud resources are provisioned.

The CLI handles authentication. Studio does not ask for your API key. Running an agent may send source files, requests, attachments and screenshots to its provider and incur charges. Use trusted repositories and keep secrets out of your requests.

## From a brief to the next release

1. **Send a prompt, link, or file.** Links are stored only — the remote page is not fetched. PDF, PPTX, and DOCX text layers are extracted locally. PNG, JPEG, and WebP images are sent to Codex and Claude Code. Corrupt, locked, scanned, or unsupported files must be converted to text or image first.
2. Review the proposed pages and nested requirements. Edit the expected results, check the items you want, then start implementation.
3. Select an item in the left panel to open its page in a frame or an external tab. You may need to sign in or reproduce a particular state.
4. Use the same composer to rename a feature, edit a condition, or add a parent/detail requirement. Follow-up requests use the same attachment pipeline. Resolve clarification requests before implementation.
5. Open **Verification mode** and add a test. If Studio needs a more precise label or expected outcome, refine your draft. **Run tests** runs the checked rows. New and unresolved tests are selected by default. Check a passing test to rerun it. An unchecked failure still blocks completion. Changing the implementation, test steps, or expected behavior requires fresh evidence. Full regression runs and repairs still rerun the relevant checks. After a failure, you can request a scoped fix and rerun. Each required test must pass before the feature is complete.

## Read the results

A page can have an implementation while checks are still outstanding. Open **Tree** to see passed checks in blue, review items in yellow, failures in red and unverified conditions with an empty box. Select an item for its expected outcome, reasoning and available captures. Advanced mode exposes saved test steps.

- **Behavior.** After implementation, Studio repeats checks in fresh Chrome sessions and flags inconsistent results. Automatic repair defaults to at most three attempts and can stop on a regression or lack of progress.
- **Rendering.** Inspect entry, return navigation, blank screens, overflow and broken images. Overlay a design or compare side by side. Turning off interaction captures keeps the checks running. Exact pixel comparison, randomized input and mandatory plan scenarios are optional.
- **Storage reminders** cover Markdown versions and local verification history. Choose 100 MB, 500 MB, 1 GB (default), 5 GB, or turn reminders off during setup or in project settings. All versions are retained.
- **Automatic repairs.** With retries enabled, Studio requests missing test steps once more. Explicit functional failures can trigger repairs against the same checks. Defaults stop after three repairs, a regression or no improvement. **Re-check & Repair Failed** starts with a fresh inspection.
- **Coverage.** Isolated checks allow same-origin GET and HEAD requests and writes to a test-only in-memory database. Test authentication, payment, server writes and unspecified behavior separately. An AI review cannot promote a blocked or failed check to a pass.

### Verification mode

Assign multiple Planning, Design and Development labels to a feature. Combine a search term, a label and a verification status to find failed checks. Studio opens the path to each match and counts only matching requirements. Reset the filters to restore folded branches. Label sorting reorders siblings only. Edit labels in feature details without changing the requirement ID or invalidating its tests.

- **Function** runs selected browser tests. Previously passed cases are optional on the next run.
- **Planning** shows acceptance criteria and exceptions. Features labeled Planning reuse their existing tests. New scenarios added here become required checks on the same feature.
- **Design** captures the selected state at the reference size. Review pixel differences side by side or with an opacity slider. A missing state link requires manual review.
- Record a separate opinion or change request for each view. A human opinion cannot turn a failed browser test into a pass.

Open **Project settings → Records and retention** to inspect Git tracking, generate summaries for older runs or review individual technical decisions and comments before sharing. Commit the files to share them. Imported summaries are historical information only.

Set alerts by storage size and version count per page. Studio keeps all records by default. Preview old captures and download a backup before confirming cleanup. Current scenes, referenced evidence, requirements and tests stay intact. Restore the backup on the same page. Cleanup leaves Git history unchanged.

## Compare revisions

Open **Requirements → History** and pick two versions. Inspect additions, edits, deletions and moves alongside the full tree, original text, attachment list and available runs. Opening an older version leaves the current files untouched.

![Comparing v2 and v3 after a design brief added five conditions in the local pizza project](docs/history.webp)

| Location | Contents |
| --- | --- |
| `intent.md` | Project description, shared rules, stack, CLI and test defaults |
| `routes/page.md`, `routes/cart/page.md` | Original requests, nested requirements, expected results and page overrides |
| Sibling `resources/` and `history/v001.md` | Attached files and versioned brief snapshots |
| `.intentframe/requirements/` and `.intentframe/tests/` | Stable requirement IDs and replayable checks |
| `.intentframe/app/` and `.intentframe/manifest.json` | Generated application and file ownership |
| `.intentframe/records/` | Safe verification summaries shared via Git |
| `.intentframe/qa/` | Original evidence, captures, and local approvals — excluded from Git |
| `.intentframe/skills/` | Skill Markdown (e.g., `cart-limit/skill.md`) managed by Studio |
| `npx intent mcp-config` | Read-only MCP: `list_skills`, `get_skill`, `get_decisions`, `get_skill_evidence` |

Saving identical content or repeating checks keeps the version number. External edits become visible when Studio or `npx intent versions routes` reads them. Intermediate edits between reads cannot be reconstructed. Preserve ID comments when editing the tree by hand. Review snapshots for sensitive or deleted text before committing. Another machine needs the local evidence to display past captures.

### History management

- **Imported history** shows past results only — current tests do not inherit prior passes.
- In **Settings → History**, preview what will be removed and confirm before cleanup. Git object size does not shrink immediately.

<details>
<summary>Project defaults and page settings</summary>

Set defaults under `## IntentFrame` in `intent.md`.

```ini
purpose = Customers order pizza for pickup
output = web
framework = vanilla
agent = codex
autoRepair = true
maxRepairAttempts = 3
```

Start `routes/page.md` with one sentence. Include references only when the files exist.

```md
Limit each menu item to ten pizzas.

design = ./resources/menu.png
plan = ./resources/brief.md
acceptance = At ten, disable both Add and + for that pizza
acceptance = Removing one pizza enables both buttons again
scenario = Order history → No orders yet
```

Choose `web`, `mobile-web` or `pwa`. The `ios`, `android` and `desktop` targets produce web prototypes without native installers. Loading options include `auto`, `skeleton`, `spinner` and `previous`. Migrated apps receive loading instructions without runtime injection.

</details>

<details>
<summary>CLI checks, handoff and MCP</summary>

```sh
npx intent requirements
npx intent status --remaining
npx intent versions routes
npx intent test routes
npx intent report --markdown
npx intent history routes
npx intent handoff routes > handoff.json
```

`test` reruns saved checks without an AI call. Replace `REQ-id` with an actual ID in `npx intent verify REQ-id` to verify one requirement. `npx intent run` previews the plan. `npx intent run --execute` and `npx intent fix REQ-id --execute` invoke the CLI and may change files.

Import with `npx intent restore routes --accept < handoff.json`. Passing verdicts do not transfer. `npx intent mcp-config` prints local configuration for read-only access to pages, requirements and changes. Keep it out of Git because it includes local paths.

Read-only MCP methods added: `list_skills`, `get_skill`, `get_decisions`, `get_skill_evidence`.

</details>

## Example skill

Use this browser rule for a quantity field labeled “Quantity” with a “+” button. Verify the exact field value after filling it and check that the button is disabled.

```json
[{"kind":"browser","title":"Quantity limit","steps":[["fill","Quantity","10"],["value","Quantity","10"],["disabled","+"]]}]
```

The agent may omit its decision. Missing evidence stays unverified. Manual checks require human review. The pizza demo uses prepared examples. Changes to a skill require fresh approval.

To work on Studio itself, run `npm ci`, `npm run lint`, `npm test` and `npm run build` in this repository. With Chrome installed, run `npm run test:demo` and `npm run test:studio` for browser coverage.
