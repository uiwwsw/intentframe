# IntentFrame Studio

IntentFrame is a local development tool that saves web app requirements as Markdown and tracks **which checks passed in each version**. Ask a coding agent to change a feature, rerun the same checks in Chrome, and review the results and screenshots for each requirement.

[**Try the demo →**](https://intentframe-studio.vercel.app/) · [Quick start](#quick-start) · [Read the results](#read-the-results) · [한국어](README.ko.md)

[![Local Studio showing the requirements tree beside a running app and its change request field](docs/studio.webp)](docs/studio.webp)
*Local Studio with a pizza ordering project. The web demo focuses on a single change to the quantity limit.*

## Can a customer add an eleventh pizza?

Open the [interactive demo](https://intentframe-studio.vercel.app/). **All five checks pass** because none of them tests a quantity limit yet. The demo controls are in Korean.

1. **요구사항에 추가** · Add requirement

   **5/6 pass.** Each pizza now has a limit of ten. In the current build, pressing `+` at ten still adds an eleventh.
2. **수정 후 검증** · Check the fix

   **6/6 pass.** Both `+` and **담기** (Add) stop at ten for that pizza. Remove one and both controls work again.
3. **변경 이력 보기** · View history

   Expand **구현 및 검증 기록** to compare builds v2 and v3 against the same set of requirements, v3.

The demo switches between two prepared builds. Checks run in a separate cart, so your selections do not affect the results. No AI calls or real orders are made. Refresh to start over.

## Quick start

Use Node.js 22.18 or later and npm. Browser checks require Google Chrome. To run an agent, install a supported coding CLI and sign in through that CLI.

### Open an existing repository

Run these commands in the project root and open the local URL printed in the terminal.

```sh
npm install -D @uiwwsw/intentframe
npx intent dev
```

Studio can draft Markdown requirements from supported HTML, React and Next.js screens. Review the draft under **기존 코드에서 요구사항 가져오기** and select **마이그레이션 시작**. Your source files and existing development command stay in place. Add any business rules the code cannot reveal. An initialized repository opens directly in Studio.

### Create a new app

```sh
npx @uiwwsw/intentframe@latest create my-app --template vanilla
cd my-app
npm install
npm run dev
```

Choose `vanilla`, `react` or `next`. In generated projects, `npm run dev` opens Studio and `npm run generate` opens the requirements editor. The pizza shop is a separate web demo.

### Connect a coding agent

Choose a CLI in project settings or use the terminal. Studio supports Codex and Claude Code, with experimental Gemini and OpenCode adapters.

```sh
npx intent agent codex
npx intent doctor
npx intent plan --json
```

Use **CLI 연결 확인** or `npx intent doctor codex` to check the Codex launcher and login without spending tokens. If missing, **Codex 설치** or `npx intent doctor codex --install` installs the official npm package under the user home. Sign in directly using `npx intent login codex`. For a nonstandard installation, set `INTENTFRAME_CODEX_CLI` to an absolute executable outside the project before starting Studio. The official npm `bin/codex.js` entrypoint also works on Windows.

CLI calls have no time limit by default. Studio shows elapsed time and warns after a minute without new output. A quiet CLI can still be working. Stop the current call with **실행 중단**. The incomplete reply is discarded. Set **CLI 시간 제한(분)** in advanced mode or add `cliTimeoutMinutes = 30` to `intent.md` for a 30-minute limit per call. A page can override this in `page.md`. Set it to `0` to wait without a deadline.

**Database and hosting.** Configure **DB와 실행 환경** during setup or in project settings. The defaults `database = auto` and `infrastructure = auto` in `intent.md` give new vanilla apps a local Node.js server and SQLite at `.intentframe/data/app.sqlite`. Automated checks use a separate in-memory database. React, Next.js and static exports use browser IndexedDB, separate per origin. Existing apps keep their own data layer. Select `sqlite`, `indexeddb` or `none` for storage and `local` or `static` for hosting. Static export does not copy SQLite data. Generated apps use async `window.intentFrame.store.get(key)`, `.set(key, value)` and `.remove(key)`. Use only non-sensitive single-user prototype data. No cloud resources are provisioned.

The CLI handles authentication. Studio does not ask for your API key. Running an agent may send source files, requests, attachments and screenshots to its provider and incur charges. Use trusted repositories and keep secrets out of your requests.

## From a brief to the next release

1. **Keep the original.** Enter text or a link under **요청 원본**. Drop or paste files, even without text. Links are stored as addresses. Studio does not automatically read remote pages or PDF contents. Attach PNG, JPEG or WebP files for design comparison.
2. **Choose the scope.** Enable **AI가 요구사항 구체화하기** to break a request into pages and observable conditions. Connected existing screens stay within the current page. Leave it off to implement the request as written while keeping the original and verification records.
3. **Edit the tree.** Select a row, choose **요구사항 수정**, and edit the requirement or its expected result in the composer. **변경 저장** updates just that item and preserves the original. Move requirements, split a broad item or edit, add and remove individual conditions. Parent counts include the parent's own check and each descendant exactly once. **구성 저장** saves the brief. **저장 후 구현** also requests implementation.
4. **Use the result.** Start with **구현하기**. Interact with the app inside Studio or open it separately with **브라우저에서 열기**. Resume interrupted work with **이어서 구현** to skip pages whose completed records still match.
5. **Request a change in context.** Under **다음 요구사항**, type a correction or attach a revised brief. Use **크게 쓰기** to expand the composer. Automatic planning can add new pages when a follow-up needs them. Mark a location on a capture when useful. Request history links the starting version, original request, resulting changes and available evidence. Advanced mode can record a request without executing it.

## Read the results

A page can have an implementation while checks are still outstanding. Open **트리** to see passed checks in blue, review items in yellow, failures in red and unverified conditions with an empty box. Select an item for its expected outcome, reasoning and available captures. Advanced mode exposes saved test steps.

- **Behavior.** After implementation, Studio repeats checks in fresh Chrome sessions and flags inconsistent results. Automatic repair defaults to at most three attempts and can stop on a regression or lack of progress.
- **Rendering.** Inspect entry, return navigation, blank screens, overflow and broken images. Overlay a design or compare side by side. Turning off interaction captures keeps the checks running. Exact pixel comparison, randomized input and mandatory plan scenarios are optional.
- **Automatic repairs.** With retries enabled, Studio requests missing test steps once more. Explicit functional failures can trigger repairs against the same checks. Defaults stop after three repairs, a regression or no improvement. **미통과 항목 다시 검사·수정** starts with a fresh inspection.
- **Coverage.** Isolated checks allow same-origin GET and HEAD requests and writes to a test-only in-memory database. Test authentication, payment, server writes and unspecified behavior separately. An AI review cannot promote a blocked or failed check to a pass.

## Compare revisions

Open **요구사항 → 변경 이력** and pick two versions. Inspect additions, edits, deletions and moves alongside the full tree, original text, attachment list and available runs. Opening an older version leaves the current files untouched.

![Comparing v2 and v3 after a design brief added five conditions in the local pizza project](docs/history.webp)

| Location | Contents |
| --- | --- |
| `intent.md` | Project goal, output, framework, CLI and check defaults |
| `routes/page.md`, `routes/cart/page.md` | Original requests, nested requirements, expected results and page overrides |
| Sibling `resources/` and `history/v001.md` | Attached files and versioned brief snapshots |
| `.intentframe/requirements/` and `.intentframe/tests/` | Stable requirement IDs and replayable checks |
| `.intentframe/app/` and `.intentframe/manifest.json` | Generated application and file ownership |
| `.intentframe/qa/` | Local evidence and run history excluded from Git |

Saving identical content or repeating checks keeps the version number. External edits become visible when Studio or `npx intent versions routes` reads them. Intermediate edits between reads cannot be reconstructed. Preserve ID comments when editing the tree by hand. Review snapshots for sensitive or deleted text before committing. Another machine needs the local evidence to display past captures.

<details>
<summary>Project defaults and page settings</summary>

Set defaults in `intent.md`.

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

</details>

To work on Studio itself, run `npm ci`, `npm run lint`, `npm test` and `npm run build` in this repository. With Chrome installed, run `npm run test:demo` and `npm run test:studio` for browser coverage.
