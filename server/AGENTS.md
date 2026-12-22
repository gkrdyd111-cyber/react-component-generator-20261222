# server/AGENTS.md

## Module Context

Bun 런타임에서 Anthropic과 Google 모델을 프록시하고, 응답을 react-live가 실행 가능한 코드로 정규화한다. Vite dev 서버가 `/api`를 3002로 프록시한다.

## Tech Stack and Constraints

- 런타임은 Bun이다. `Bun.serve`와 `process.env`를 쓴다. 외부 HTTP 클라이언트 라이브러리 없이 전역 `fetch`만 쓴다(`index.ts:69`, `index.ts:101`).
- 응답 코드는 JSX를 포함하는 순수 JavaScript여야 한다. 시스템 프롬프트가 import 금지, TypeScript 문법 금지, 마지막에 `render(<Name />)` 호출을 요구한다(`index.ts:11`, `index.ts:12`, `index.ts:20`).

## Implementation Patterns

- 새 provider 추가: `callXxx(prompt, apiKey)` 함수 작성 후 `/api/generate` 분기(`index.ts:183-186`)와 `ENV_KEYS`(`index.ts:59-62`), `Provider` 타입(`index.ts:57`, 클라이언트는 `src/types/index.ts:1`)을 함께 수정한다.
- 모든 응답은 `CORS_HEADERS`를 붙인다(`index.ts:51-55`). 새 라우트도 동일하게 붙인다.
- 순수 함수는 `generator.ts`, `fallback.ts`에 두고 같은 이름의 `.test.ts`를 옆에 둔다.

## Testing Strategy

- 실행: `bun run test` (서버 테스트는 `vite.config.ts:88`의 `server/**/*.test.ts`로 수집된다).
- 테스트 대상은 `generator.ts`와 `fallback.ts`뿐이다. `index.ts`는 서버를 띄우는 부수효과 때문에 테스트하지 않는다. 로직을 추가하려면 순수 함수로 빼서 테스트한다.

## Local Golden Rules

- 비대칭 주의: Google 경로에만 모델 폴백(`index.ts:134-136`)과 잘림 감지(`finishReason === 'MAX_TOKENS'`, `index.ts:123`)가 있고 Anthropic 경로에는 없다(`index.ts:68-96`). 토큰 한도도 다르다(Anthropic 4096 `index.ts:78`, Google 8192 `index.ts:107`). 한쪽만 고치면 provider 간 동작이 어긋난다. 의도된 차이인지 먼저 확인한다.
- 이중 방어 유지: 코드펜스 금지(`index.ts:16`)와 `stripCodeFences`(`generator.ts:5`), `render()` 요구(`index.ts:12`)와 `ensureRenderCall`(`generator.ts:16`)은 모델이 지시를 어길 때를 위한 짝이다. 시스템 프롬프트만 믿고 후처리를 지우지 않는다.
- `ensureRenderCall`은 이미 `render(`가 있으면 그대로 둔다(`generator.ts:17`). 정규식 `\brender\s*\(`를 바꿀 때는 `generator.test.ts`의 케이스를 먼저 확인한다.
- `withModelFallback`은 모든 에러를 삼키고 다음 모델로 넘어간다(`fallback.ts:14-17`). 잘림 에러(`index.ts:124`)도 다음 모델로 재시도된다. 마지막 에러만 클라이언트에 전달된다.
- 모델 이름(`index.ts:5`, `index.ts:77`)은 코드에 하드코딩되어 있다. 모델 변경은 이 상수만 수정하고 폴백 순서는 앞쪽이 우선임을 유지한다(`index.ts:4`).
