# AGENTS.md

## Operational Commands

패키지 매니저와 런타임은 bun 고정이다. npm, yarn, pnpm을 쓰지 않는다.

- 설치: `bun install`
- 개발(API 3002 + Vite 5173 동시 실행): `bun run dev`
- 테스트(1회): `bun run test` — vitest를 실행한다. `bun test`는 bun 자체 러너라서 jsdom 설정(`vite.config.ts:84-89`)이 적용되지 않으므로 쓰지 않는다.
- 린트: `bun run lint`
- 빌드(타입체크 포함): `bun run build` — `tsc -b && vite build`
- 변경 후 완료 보고 전에 `bun run test`, `bun run lint`, `bun run build`를 모두 통과시킨다.

## Project Context

프롬프트를 받아 AI가 React 컴포넌트 코드를 생성하고, react-live로 미리보기와 코드를 보여주는 도구.

Tech Stack: React 19, TypeScript, Vite, Bun(API 서버), react-live, Vitest, galmuri(픽셀 폰트).

## Golden Rules

### Immutable

- API 키를 응답, 로그, 에러 메시지로 클라이언트에 내보내지 않는다. `/api/config`는 키 존재 여부(boolean)만 반환한다(`server/index.ts:148-153`).
- Google API 키는 URL 쿼리에 들어간다(`server/index.ts:99`). 이 `url`이나 `fetch` 에러 객체를 로그하거나 에러 메시지에 넣지 않는다. 현재 에러는 상태 코드만 담는다(`server/index.ts:86`, `server/index.ts:112`).
- `.env`는 커밋하지 않는다(`.gitignore`). 워크트리 복사 대상은 `.worktreeinclude`가 관리한다.
- 민감 파일(`.env`, `.env.*`, `*credential*`, `*secret*`, `*.pem`, `*.key`, `.npmrc`, `.netrc`, `.ssh/`, `.aws/` 등)은 읽지도, 수정하지도, 복사하지도 않는다. Read/Edit뿐 아니라 `cat`, `Get-Content`, `grep`, `printenv`, `env` 같은 셸 우회도 금지다. 이 규칙은 `.claude/settings.json`의 `permissions.deny`가 강제하며, 규칙을 추가·삭제할 때는 둘을 함께 수정한다. 막힌 작업을 다른 도구나 스크립트로 우회하지 말고 사용자에게 보고한다. 키 설정이 필요하면 `.env.example`에 변수 이름만 적고 값은 사용자가 직접 넣게 안내한다.
- `server/index.ts`를 테스트에서 import하지 않는다. import 즉시 `Bun.serve`가 3002 포트를 연다(`server/index.ts:138`).

### Do and Don't

- 상태 코드 기반 에러 매핑은 에러 메시지 문자열에 의존한다(`server/index.ts:194`, `server/index.ts:201`가 `includes('503')`, `includes('429')` 검사). 새 provider 호출을 추가하면 메시지에 HTTP 상태 코드를 포함시킨다(`server/index.ts:85`, `server/index.ts:112` 형식).
- 포트 3002는 두 곳에 중복되어 있다(`server/index.ts:139`, `vite.config.ts:79`). 바꾸면 둘 다 바꾼다.
- UI 문구는 한국어다. 문구를 바꾸면 테스트가 버튼 이름으로 요소를 찾으므로(`src/components/PromptInput.test.tsx:9`, `:27`의 '컴포넌트 생성', '생성 중...') 테스트를 함께 수정한다.
- 순수 로직은 `server/generator.ts`, `server/fallback.ts`처럼 부수효과 없는 파일에 두고 테스트를 붙인다. 이 분리가 이 저장소의 테스트 경계다(`server/generator.ts:1-2` 주석).
- 코드를 생성·수정하는 작업을 마치면 완료 보고 전에 `evaluator` 서브 에이전트(`.claude/agents/evaluator.md`)를 호출한다. 프롬프트에 요구사항과 변경한 파일 경로 목록을 넘기고, 지적을 반영하거나 반박 근거를 적은 뒤 `bun run test`, `bun run lint`, `bun run build`를 돌린다. evaluator는 읽기 전용이라 실행 결과는 검증하지 못한다.

## Standards and References

- 커밋: `type: 요약` 한국어. type은 feat, fix, refactor, chore. 상세 절차는 `.claude/skills/commit/SKILL.md`.
- 실행 방법과 기능 설명은 `README.md`를 따른다. 여기서 반복하지 않는다.
- Maintenance Policy: 이 문서의 규칙과 코드가 어긋난 것을 발견하면 작업을 멈추지 말고 마무리 때 AGENTS.md 수정안을 제안한다.

## Context Map

- **[API 서버, 모델 호출, 프롬프트 수정](./server/AGENTS.md)** — `server/` 아래 코드를 수정하거나 provider를 추가할 때.
- **[UI, 스타일, 테마 수정](./src/AGENTS.md)** — `src/` 아래 컴포넌트, 훅, CSS를 수정할 때.
