# create-intentframe

페이지의 요구사항과 참고 자료를 AI에게 전달하세요. AI는 명세와 소스를 작성하고, IntentFrame은 명세와 코드의 변경 내역을 검사합니다.

## 출력 선택

```bash
node bin/create.mjs basic --template vanilla
node bin/create.mjs dashboard --template react
node bin/create.mjs portal --template next
```

기본은 바닐라 JS입니다. React는 Vite와 TypeScript를, Next.js는 App Router와 TypeScript를 사용합니다. 기존 앱은 아래처럼 intent.config.ts에 실제 명령을 연결하세요.

```ts
export default {
  adapter: 'custom',
  dev: ['npm', 'run', 'start'],
  verify: ['npm', 'test'],
  build: ['npm', 'run', 'bundle']
}
```

명령은 프로젝트 권한으로 실행되므로 신뢰하는 설정만 사용하세요.

## 기본 정보

CLI는 완전한 번들을 `./.intentframe/` 하위에 포함하고 있습니다. 즉시 다음 명령어로 개발 모드를 실행할 수 있습니다:

```bash
node .intentframe/bin/intent.mjs dev
# 또는
npm run dev
```

## 설치 및 사용법

### 프로젝트 생성 (로컬 체크아웃 후)

```bash
# 리포지토리 체크아웃 후
node bin/create.mjs my-app
cd my-app
npm install
```

### 프로젝트 생성 (npm 게시 후)

```bash
npx create-intentframe my-app
cd my-app
npm install
```

## 워크플로우

1. **플랜 작성**: `npx intent plan routes/home --json` 명령어로 라우트 계획 작성
2. **동기화**: `npx intent sync`로 프로젝트 동기화 (drift 보고만 함)
3. **수동 검토 후 동기화 수락**: `npx intent sync --accept` 실행 시 `intent.lock.json` 생성됨
4. **검증**: `npx intent verify --base HEAD --scope routes/home`로 Git diff 확인
5. **빌드**: 프로덕션 빌드

## 프로젝트 구조

### 기본 설정 예시

```markdown
## 기본 정보
- 경로: /
- 타이틀: 홈 페이지
- 설명: 프로젝트 소개 페이지
- 페이지 유형: 공개 페이지
- 검색엔진 색인: 허용

## 기능
- 사용자 인증
- 데이터 대시보드

## 디자인
- 라이트 모드: white, #333, #007bff
- 다크 모드: #1a1a1a, #eee, #0066cc

## 소유
- src/index.html
- src/style.css

## 완료 조건
- [ ] 모든 기능 구현 완료
- [ ] 테스트 커버리지 80% 달성
- [ ] 배포 준비 완료
```

### 의존성

- `components/header.md` (프로젝트 루트 상대 경로)
- 기타 리소스는 `./resources/` 또는 URL, 텍스트 형식으로 제공
  - PDF 문서
  - 이미지
  - Figma 링크

### 동기화 후 파일

- `intent.lock.json` 생성 (sync --accept 실행 후)
- 소스와 명세는 AI가 직접 수정합니다. 파일 해시는 변경 여부를 알려주며 기능 충족 여부는 별도로 확인합니다.

## 시작하기 (npm 공개 후)

```bash
# 프로젝트 생성
npx create-intentframe my-app

# 의존성 설치
cd my-app
npm install

# 개발 모드 실행
npx intent dev
```

## 명령어 참조

| 명령어 | 설명 |
|-------|------|
| `npx intent dev` | 개발 서버 실행 |
| `npx intent sync` | drift 보고 (실제 변경사항 반영하지 않음) |
| `npx intent sync --accept` | 수동 검토 후 intent.lock.json에 기록 |
| `npx intent verify` | 프로젝트 검증 |
| `npx intent build` | 프로덕션 빌드 |
| `npx intent plan [routes] --json` | JSON 형식으로 라우트 계획 작성 |

생성한 프로젝트에서 npm install 후 잠금 파일을 함께 커밋하세요. GitHub의 INTENT_SCOPE 저장소 변수에 허용할 기존 기능 ID를 쉼표로 구분해 지정합니다. 기본값은 routes/home입니다. 새 기능 추가와 소유권 변경은 프로젝트 차원에서 별도로 검토합니다.

예를 들어 components/header.md를 의존성으로 명시한 뒤 `npx intent plan components/header --json`을 실행하면 영향을 받는 페이지를 확인할 수 있습니다. 이미지·PDF와 원격 링크의 의미는 AI가 해석합니다. 해결하지 못한 내용은 ‘## 충돌’ 또는 ‘## 누락’에 기록하면 검증과 빌드가 중단됩니다.
