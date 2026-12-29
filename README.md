# IntentFrame Studio

**Harness engineering for AI coding agents, from requirements to browser verification.**

[Try the pizza demo](https://intentframe-studio.vercel.app/) · [Quick start](#quick-start) · [Read the results](#read-the-results) · [한국어](README.ko.md)

> 요구사항부터 검증까지, 하네스 엔지니어링을 구조화하세요

You asked your coding agent to cap each pizza at ten. The **+** button now stops at ten. Can a customer still add an eleventh pizza from the menu?

IntentFrame Studio is a local workspace for tracking what you requested, which version was implemented and what actually passed. It keeps the original request, a Markdown tree of testable conditions and browser checks in your project. A new session can pick up the remaining work without reconstructing the conversation.

[![Local Studio with a requirement tree beside the running pizza shop](docs/studio.webp)](https://intentframe-studio.vercel.app/)

## Try one change in the browser

[Open the interactive demo](https://intentframe-studio.vercel.app/). The interface is in Korean. Follow the blue button below the storefront.

| Action | Requirements | Implementation | Checks |
| --- | --- | --- | --- |
| Open the cart | v2 | v2 | **5/5** pass. Browse, add, total, change quantity and remove. |
| Add the limit with **요구사항에 추가** | v3 | v2 | **5/6** pass. Pressing + at ten still adds an eleventh pizza. |
| Apply the fix with **수정 후 검증** | v3 | v3 | **6/6** pass. Both ways to add stop at ten. Decreasing the quantity and adding a different pizza still work. |

Choose **변경 이력 보기** to compare v1 with v3. Expand **구현 및 검증 기록** to see the failed and successful runs against the same requirement version.

The demo uses a prepared request and two implementations. Checks exercise an isolated copy of the same cart controls, leaving your order alone. It calls no AI, places no orders and resets on refresh. The screenshots here show a larger project in the local Studio.

## Quick start

Install Node.js 22.18 or later and npm. Browser checks require Google Chrome. For AI tasks install a supported coding CLI and sign in through that CLI. The [@uiwwsw/intentframe](https://www.npmjs.com/package/@uiwwsw/intentframe) package provides the intent CLI for existing apps and the create command for new ones.

Until the scoped package is public, run `npm install -D create-intentframe@0.10.0` and then `npx intent dev` in existing projects. For a new app, run `npx create-intentframe@0.10.0 my-app`. Install only one of the two packages.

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

The CLI handles authentication. Studio does not ask for your API key. Running an agent may send source files, requests, attachments and screenshots to its provider and incur charges. Use trusted repositories and keep secrets out of your requests.

## From a brief to the next release

1. **Keep the original.** Enter text or a link under **요청 원본**. Drop or paste files, even without text. Links are stored as addresses. Studio does not automatically read remote pages or PDF contents. Attach PNG, JPEG or WebP files for design comparison.
2. **Choose the scope.** Enable **AI가 요구사항 구체화하기** to break a request into pages and observable conditions. Connected existing screens stay within the current page. Leave it off to implement the request as written while keeping the original and verification records.
3. **Edit the tree.** Move requirements, split a broad item or edit, add and remove individual conditions. Parent counts include the parent's own check and each descendant exactly once. **구성 저장** saves the brief. **저장 후 구현** also requests implementation.
4. **Use the result.** Start with **구현하기**. Interact with the app inside Studio or open it separately with **브라우저에서 열기**. Resume interrupted work with **이어서 구현** to skip pages whose completed records still match.
5. **Request a change in context.** Under **무엇을 변경할까요?**, type a correction or attach a revised brief. Mark a location on a capture when useful. Request history links the starting version, original request, resulting changes and available evidence. Advanced mode can record a request without executing it.

## Read the results

A page can have an implementation while checks are still outstanding. Open **트리** to see passed checks in blue, review items in yellow, failures in red and unverified conditions with an empty box. Select an item for its expected outcome, reasoning and available captures. Advanced mode exposes saved test steps.

- **Behavior.** After implementation, Studio repeats checks in fresh Chrome sessions and flags inconsistent results. Automatic repair defaults to at most three attempts and can stop on a regression or lack of progress.
- **Rendering.** Inspect entry, return navigation, blank screens, overflow and broken images. Overlay a design or compare side by side. Turning off interaction captures keeps the checks running. Exact pixel comparison, randomized input and mandatory plan scenarios are optional.
- **Coverage.** Isolated checks allow same-origin GET and HEAD requests. Test authentication, payment, server writes and unspecified behavior separately. An AI review cannot promote a blocked or failed check to a pass.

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
