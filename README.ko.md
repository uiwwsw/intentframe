# IntentFrame Studio

Node.js 22.18 이상과 npm이 필요합니다. 화면 캡처에는 설치된 Google Chrome을 사용합니다.

```sh
npx --yes github:uiwwsw/intentframe my-app --template vanilla
cd my-app
npm install
npm run dev
```

터미널에 표시된 로컬 주소를 엽니다. 템플릿은 vanilla, react, next 중에서 선택합니다. 기존 프로젝트에는 생성 당시 CLI가 포함되므로 새 프로젝트를 만든 뒤 명세와 구현 파일을 옮기세요.

- `npm run dev`와 `npm run studio`는 진행 상황을 보여줍니다. 명세 오류를 해결하면 **구현하기**가 나타납니다.
- `npm run generate`는 기존 파일을 유지하고 페이지 편집기를 엽니다. ＋로 페이지를 추가하고 요구사항을 적습니다. 디자인·기획·참고 자료를 여러 개 첨부하면 문서 옆 `resources/`에 즉시 복사됩니다. 파일당 최대 20MB입니다. **저장 후 시작**을 누르면 명세를 저장하고 실행 대상을 확인합니다.
- **일시정지**는 현재 페이지가 끝난 뒤 멈춥니다. **이어서 구현**은 저장된 구현 기록과 일치하는 페이지를 건너뜁니다. 중간에 종료된 페이지는 다시 실행하므로 비용이 추가될 수 있습니다.
- 구현 후 **QA 시작**으로 검수합니다. 별도 터미널에서 `npm run preview`를 실행하면 앱을 직접 조작할 수 있습니다.

## 공통 설정과 페이지 명세

프로젝트의 `intent.md`에 공통 설정을 적습니다.

```md
# 동네 서점

가까운 서점에서 책을 찾을 수 있게 한다.

framework = vanilla
agent = codex
model = default
reasoning = medium
strategy = balanced
```

홈은 `routes/page.md`입니다. 로그인은 `routes/login/page.md`에 “로그인 페이지임.” 한 줄로 시작할 수 있습니다. 편집기의 ＋로 페이지를 추가할 수 있습니다.

```md
로그인 후 이전 화면으로 돌아간다.

design = ./mobile.png
design = ./desktop.png
plan = ./brief.pdf
api = https://example.org/docs
dependencies = routes/_shared/auth.md
reasoning = high
acceptance = 비밀번호 오류가 입력란 아래에 표시된다
acceptance = 키보드로 로그인 버튼까지 이동할 수 있다
```

연결한 파일은 실제 경로에 두세요. 페이지 설정은 공통 설정을 상속하며 더 엄격한 예산과 권한을 지정할 수 있습니다. 예산은 `budget = $5`, 일일 한도는 `dailyBudget = $2`, 토큰은 프로젝트에서 tokensPerPage, 페이지에서 tokens를 정수로 적습니다. 한도를 지원하지 않는 실행기는 실행을 차단합니다. 현재 두 CLI 모두 강제 토큰 상한을 지원하지 않고 달러 예산은 Claude에서만 사용합니다.

## 구현과 검토

1. 구현 현황과 직접 확인한 완료 조건은 별도로 집계합니다.
2. `npx intent plan --json`으로 적용 설정, 변경 영향과 구현 대기를 봅니다.
3. `npx intent run routes/login`은 실행 인자와 차단 사유를 보여줍니다. Studio의 AI 실행 또는 `--execute`로 설치된 Codex나 Claude를 호출합니다. 명세, 연결된 텍스트 자료와 해당 소스가 제공자에게 전송되며 요금이 발생할 수 있습니다. 비밀값을 넣지 마세요. Codex에는 로컬 PNG·JPEG·WebP 디자인 이미지도 전송합니다. Claude에는 텍스트만 전달합니다. PDF 내용과 외부 링크는 자동 해석하지 않습니다.
4. `.intentframe/app`의 변경을 검토합니다. 소유 경로는 `.intentframe/manifest.json`에서 관리합니다. 앱과 관리 파일을 함께 Git에 보관하세요.
5. `npx intent sync --accept`로 검토한 변경을 기록한 뒤 `npm run verify`와 `npm run build`를 실행합니다. `npx intent usage`에서 요청 모델과 실제 보고된 사용량을 확인합니다. 사용량은 이 프로젝트 사본 기준이며 일일 한도는 UTC 기준입니다.

## QA 모드

QA에서 **전체 캡처**로 모든 시안을 촬영하거나 디자인을 선택해 하나씩 캡처합니다. 로컬 PNG·JPEG·WebP 원본 크기를 자동 적용합니다. 파일명 끝의 @2x, @3x, @4x 배율을 반영하고 큰 이미지는 한 변 12,000px, 전체 1,200만 픽셀 이내로 줄입니다. 이미지가 없으면 1280×800을 사용합니다. Figma는 이미지를 내보내 첨부하세요. 실제 화면을 시안과 나란히 보거나 겹쳐 보고 각 시안의 완료 조건을 따로 확인합니다. 외부 요청을 차단하므로 로그인이나 외부 API가 필요한 화면은 별도 확인하세요.

진행률은 명세와 연결 자료, 구현 파일, 변경 검토, 브라우저 렌더링, 직접 확인한 완료 조건의 통과 비율입니다. 완료 조건을 생략하면 요구사항을 확인 항목으로 씁니다. 실제 기능을 직접 시험한 뒤 체크하세요. 관련 파일이 변경되면 이전 확인과 캡처가 무효화됩니다. 전체 진행률은 모든 페이지의 통과 항목 합계를 기준으로 계산합니다.
