# IntentFrame Studio

**요구사항부터 검증까지, 하네스 엔지니어링을 구조화하세요**

[피자 주문 데모](https://intentframe-studio.vercel.app/) · [설치하기](#설치하기) · [검증 결과 읽기](#검증-결과-읽기) · [English](README.md)

“한 메뉴는 10판까지만 담게 해줘.” AI가 장바구니의 **+** 버튼을 막았습니다. 메뉴의 **담기**를 다시 눌러도 11판이 들어가지 않을까요?

IntentFrame Studio는 AI 코딩 에이전트에게 맡긴 일을 **요청 원문, 완료 조건, 구현 버전, 검증 근거**로 연결하는 로컬 개발 도구입니다. 다음 작업을 시작할 때 저장소에서 이전 요구사항을 읽고, 아직 확인하지 못한 동작부터 이어갈 수 있습니다.

[![실제 로컬 스튜디오에서 요구사항 트리와 피자 주문 화면을 함께 검토하는 모습](docs/studio.webp)](https://intentframe-studio.vercel.app/)

## 설치 없이 한 번 검증해 보기

[데모 열기](https://intentframe-studio.vercel.app/) → **요구사항에 추가** → **수정 후 검증** → **변경 이력 보기**

| 시점 | 요구사항 | 구현 | 브라우저에서 확인한 결과 |
| --- | --- | --- | --- |
| 처음 | v2 | v2 | 5/5 통과. 메뉴, 담기, 합계, 수량 변경, 삭제가 동작합니다. |
| 10판 제한을 추가한 뒤 | v3 | v2 | 5/6 통과. 10판에서 +를 누르면 11판이 됩니다. |
| 수정한 뒤 | v3 | v3 | 6/6 통과. 10판에서는 +와 담기가 잠깁니다. 다른 메뉴를 담거나 한 판을 뺄 수 있습니다. |

**변경 이력**에서 v1과 v3를 비교하고 **구현 및 검증 기록**을 열어 보세요. 같은 요구사항 v3에 처음 실패한 이유와 수정 후 결과가 함께 남습니다.

웹 데모는 준비된 요청과 두 구현을 사용합니다. 브라우저에서 같은 장바구니 코드를 별도로 실행해 검사하므로 화면에서 담은 피자는 검사에 쓰이지 않습니다. AI 호출과 실제 주문은 없고 새로고침하면 초기화됩니다. 이 문서의 사진은 더 많은 조건을 넣은 로컬 프로젝트입니다.

## 설치하기

Node.js 22.18 이상과 npm을 준비하세요. 화면 검사에는 Google Chrome이 필요합니다. AI 작업은 이 컴퓨터에 설치하고 로그인한 코딩 CLI를 사용합니다. [@uiwwsw/intentframe](https://www.npmjs.com/package/@uiwwsw/intentframe) 패키지가 기존 프로젝트용 intent CLI와 새 프로젝트 생성용 create 명령을 제공합니다.

새 이름이 npm에 공개되기 전에는 기존 프로젝트에서 `npm install -D create-intentframe@0.10.0` 후 `npx intent dev`를 실행하세요. 새 앱은 `npx create-intentframe@0.10.0 my-app`으로 생성하세요. 두 패키지는 함께 설치하지 마세요.

### 기존 저장소에서 시작하기

프로젝트 루트에서 실행하고 터미널에 표시된 로컬 주소를 여세요.

```sh
npm install -D @uiwwsw/intentframe
npx intent dev
```

지원하는 HTML, React, Next.js 화면을 찾으면 **기존 코드에서 요구사항 가져오기**가 열립니다. 추출한 Markdown 초안을 읽고 **마이그레이션 시작**을 누르세요. 기존 소스와 실행 명령은 유지됩니다. 코드에서 추측할 수 없는 정책은 직접 추가하세요. 이미 설정한 프로젝트라면 스튜디오가 열립니다.

### 새 앱 만들기

```sh
npx @uiwwsw/intentframe@latest create my-app --template vanilla
cd my-app
npm install
npm run dev
```

`vanilla`, `react`, `next` 중 하나를 고릅니다. 생성한 프로젝트에서 `npm run dev`는 스튜디오를 열고 `npm run generate`는 요구사항 작성부터 시작합니다. 피자 예제는 웹 데모에서만 제공합니다.

### 코딩 에이전트 연결하기

**프로젝트 설정**에서 CLI를 고르거나 아래처럼 설정하세요. Codex와 Claude Code를 지원하며 Gemini와 OpenCode는 실험적으로 지원합니다.

```sh
npx intent agent codex
npx intent doctor
npx intent plan --json
```

인증은 선택한 CLI에서 합니다. Studio에 API 키를 입력할 필요가 없습니다. AI 실행 시 소스, 요청, 첨부 자료나 캡처가 제공자에게 전달될 수 있고 계정에 요금이 발생할 수 있습니다. 신뢰하는 프로젝트에서만 실행하고 비밀값을 제외하세요.

## 한 줄에서 다음 버전까지

1. **원문을 남깁니다.** 페이지의 **요청 원본**에 글이나 링크를 적고 파일을 끌어 놓거나 붙여 넣으세요. 파일만으로도 시작할 수 있습니다. 링크는 주소를 보관합니다. PDF 본문이나 외부 페이지를 자동으로 읽지는 않습니다. 비교할 디자인은 PNG, JPEG, WebP로 첨부하세요.
2. **맡길 범위를 정합니다.** **AI가 요구사항 구체화하기**를 켜면 필요한 페이지와 확인 가능한 하위 조건을 제안해 구현합니다. 기존 앱에 연결한 화면은 현재 페이지에서 정리합니다. 끄면 입력한 범위를 유지하고 원문과 검증 기록은 계속 남깁니다.
3. **트리를 다듬습니다.** **요구사항 → 편집**에서 순서와 소속을 바꿉니다. 항목을 세분화하거나 직접 추가·수정·삭제할 수 있습니다. **구성 저장**은 명세를 갱신하고 **저장 후 구현**은 코드에도 반영합니다. 상위 통과 수에는 자신과 하위 조건이 한 번씩 들어갑니다.
4. **실제 화면을 확인합니다.** **구현하기**로 실행한 뒤 앱에서 직접 조작하세요. **브라우저에서 열기**로 화면만 따로 볼 수 있습니다. 중간에 멈췄다면 **이어서 구현**으로 완료 기록이 일치하는 페이지를 건너뜁니다.
5. **같은 화면에서 다시 요청합니다.** **무엇을 변경할까요?**에 후속 요청이나 새 기획서를 넣으세요. **캡처에서 위치 지정**으로 문제가 있는 곳을 표시할 수 있습니다. **요청 기록**에 기준 버전, 원문, 반영 결과와 수집한 화면이 연결됩니다. 고급 모드의 **기록만 남기기**로 실행을 미룰 수도 있습니다.

## 검증 결과 읽기

**결과 있음**은 구현물이 있다는 뜻입니다. 검증 통과 수는 별도로 확인하세요. **트리**에서 파란 체크는 통과, 노란 표시는 확인 필요, 빨간 표시는 실패, 빈칸은 미검증입니다. 항목을 누르면 완료 조건과 판정 근거, 사용 가능한 캡처가 보입니다. 고급 모드에서는 저장된 검사 단계도 볼 수 있습니다.

- **동작 검사**는 브라우저에서 재현할 수 있는 조건을 대상으로 합니다. 구현 후 새 Chrome 세션에서 두 번 검사하며 결과가 다르면 불일치로 남깁니다. 자동 수정은 기본 최대 3회이며 개선이 없거나 이전에 통과한 조건이 깨지면 중단할 수 있습니다.
- **화면 검사**는 진입과 재진입, 빈 화면, 가로 넘침, 이미지 오류 등을 확인합니다. **검수 도구**에서 디자인과 결과를 겹치거나 나란히 볼 수 있습니다. 기능별 캡처를 꺼도 동작 검사는 계속됩니다. 픽셀 차이 0개, 몽키 테스트, 기획서 시나리오 필수는 선택 사항입니다.
- **직접 확인**이 필요한 조건도 남습니다. 격리된 검사는 같은 출처의 GET과 HEAD만 허용합니다. 로그인, 결제, 서버 저장과 명세에 없는 동작은 별도로 시험하세요. AI 검수 의견으로 실패하거나 차단된 검사를 통과 처리할 수 없습니다.

## 변경 이력과 파일

**요구사항 → 변경 이력**에서 비교 기준과 볼 버전을 고르세요. 추가·수정·삭제·이동, 당시 전체 트리, 원문, 첨부 목록과 실행 기록을 읽을 수 있습니다. 이전 버전을 열어도 현재 파일은 그대로입니다.

![로컬 피자 프로젝트의 디자인 변경 요청으로 추가된 조건 5개를 v2와 v3 사이에서 비교한 화면](docs/history.webp)

| 경로 | 저장하는 내용 |
| --- | --- |
| `intent.md` | 프로젝트 목적, 결과물, 프레임워크, CLI와 검사 기본값 |
| `routes/page.md` · `routes/cart/page.md` | 각 페이지의 원문, 요구사항 트리, 완료 조건과 개별 설정 |
| 페이지 옆 `resources/` · `history/v001.md` | 첨부 자료와 버전별 명세 스냅샷 |
| `.intentframe/requirements/` · `.intentframe/tests/` | 요구사항 ID와 재실행할 검사 절차 |
| `.intentframe/app/` · `.intentframe/manifest.json` | 생성한 앱과 관리 대상 파일 정보 |
| `.intentframe/qa/` | Git에서 제외되는 로컬 검증 기록과 캡처 |

같은 명세를 다시 저장하거나 검사만 반복하면 버전 번호가 유지됩니다. 외부 편집은 Studio나 `npx intent versions routes`가 읽은 시점에 기록합니다. 읽기 전 중간 편집은 복원할 수 없습니다. 직접 편집할 때는 트리의 항목 ID 주석을 유지하세요. 과거 파일에는 삭제한 문구도 남으므로 Git에 올리기 전에 민감한 자료를 확인하세요. 다른 컴퓨터에서 캡처까지 보려면 로컬 기록도 필요합니다.

<details>
<summary>공통 설정과 페이지별 조건 예시</summary>

`intent.md`에 공통값을 둡니다.

```ini
purpose = 고객이 피자를 골라 포장 주문한다
output = web
framework = vanilla
agent = codex
autoRepair = true
maxRepairAttempts = 3
```

`routes/page.md`는 한 줄로 시작해도 됩니다. 연결할 자료는 실제 파일을 준비하세요.

```md
피자를 메뉴별로 10판까지만 담을 수 있다.

design = ./resources/menu.png
plan = ./resources/brief.md
acceptance = 10판에서 같은 메뉴의 담기와 + 버튼이 비활성화된다
acceptance = 한 판을 빼면 두 버튼이 다시 활성화된다
scenario = 주문 내역 → 주문 내역이 없습니다
```

결과물은 `web`, `mobile-web`, `pwa`로 지정할 수 있습니다. `ios`, `android`, `desktop`은 웹 시제품으로 확인하며 네이티브 설치 파일은 생성하지 않습니다. `loading`은 `auto`, `skeleton`, `spinner`, `previous` 중 선택합니다. 기존 앱에는 로딩 지시를 전달하며 런타임을 주입하지 않습니다.

</details>

<details>
<summary>터미널에서 검증하고 다음 작업자에게 전달하기</summary>

```sh
npx intent requirements
npx intent status --remaining
npx intent versions routes
npx intent test routes
npx intent report --markdown
npx intent history routes
npx intent handoff routes > handoff.json
```

`test`는 저장된 검사를 AI 호출 없이 다시 실행합니다. `REQ-id` 자리에 실제 ID를 넣어 `npx intent verify REQ-id`로 한 건을 확인하세요. `npx intent run`은 실행 계획을 보여줍니다. `npx intent run --execute`와 `npx intent fix REQ-id --execute`는 CLI를 실행해 파일을 변경할 수 있습니다.

`npx intent restore routes --accept < handoff.json`으로 전달받은 자료를 가져옵니다. 검증 통과 상태는 승계하지 않습니다. `npx intent mcp-config`는 페이지, 요구사항, 변경 요청을 읽는 MCP 연결 설정을 출력합니다. 로컬 경로가 포함되므로 커밋하지 마세요.

</details>

개발용 저장소에서는 `npm ci` 후 `npm run lint`, `npm test`, `npm run build`로 확인합니다. Chrome을 설치했다면 `npm run test:demo`와 `npm run test:studio`로 브라우저 동작도 검사할 수 있습니다.
