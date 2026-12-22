# src/AGENTS.md

## Module Context

React 19 클라이언트. `/api/generate`, `/api/config`를 호출하고, 결과 코드를 react-live로 렌더링한다. 모든 UI 문구는 한국어다.

## Tech Stack and Constraints

- 스타일은 CSS 파일만 쓴다(CSS-in-JS, Tailwind 없음). 전역 토큰은 `index.css`의 `:root`, 레이아웃과 컴포넌트 스타일은 `App.css`에 있다.
- 폰트는 `main.tsx`에서 `galmuri/dist/galmuri.css`로 번들한다. CDN을 쓰지 않는다.
- 현재 테마는 레트로 데스크톱이다. 모서리는 직각, 그림자는 블러 없는 하드 섀도, 창은 `.win` + `.win-title` 구조를 쓴다. 새 패널을 추가할 때 같은 구조를 따른다.

## Implementation Patterns

- 서버 통신은 `hooks/useComponentGenerator.ts` 한 곳에서 한다. 컴포넌트에서 직접 `/api/generate`를 호출하지 않는다.
- 새 결과는 목록 앞에 추가된다(`useComponentGenerator.ts:42`).
- 공용 타입은 `types/index.ts`에 둔다. `Provider`는 서버에도 같은 정의가 있다(`server/index.ts:57`).

## Testing Strategy

- 실행: `bun run test`. 환경은 jsdom이고 `src/test/setup.ts`가 테스트마다 DOM을 정리한다(`setup.ts:6-8`).
- 테스트는 현재 `PromptInput`에만 있다. 훅, `App`, `ComponentCard`, `LivePreview`는 테스트 경계 밖이다. 이 영역을 고칠 때는 화면에서 직접 확인한다.
- 패턴: `@testing-library/user-event`로 입력하고 `getByRole`로 요소를 찾는다.

## Local Golden Rules

- 테스트가 접근 가능한 이름에 의존한다: 생성 버튼은 '컴포넌트 생성', 로딩 중에는 '생성 중...' 이어야 한다(`components/PromptInput.test.tsx:9`, `:18`, `:27`). 문구를 바꾸면 테스트를 같이 바꾼다.
- 로딩 중 중복 제출 방지가 두 겹이다: 버튼 `disabled`(`PromptInput.tsx:54`)와 submit 핸들러의 `isLoading` 검사(`PromptInput.tsx:22`). 한쪽만 지우지 않는다. 재생성 버튼도 `isLoading`으로 막혀 있다(`ComponentCard.tsx`).
- API 키 검증은 `App.tsx:34-36`에서 클라이언트가 먼저 거르고, 서버도 400으로 다시 거른다(`server/index.ts:169`). 서버 키 존재 여부는 `/api/config`의 `envKeys`로만 안다(`App.tsx:31`). 키 값 자체를 클라이언트가 받는 구조로 바꾸지 않는다.
- 미리보기 새로고침은 `LivePreview`의 `key`를 바꿔 리마운트하는 방식이다(`ComponentCard.tsx:75`). 상태를 초기화해야 하는 기능은 같은 패턴을 쓴다.
- 미리보기 작업대(`.preview-render` in `App.css`)는 밝은 배경을 유지한다. 생성된 컴포넌트는 inline style로 자체 색을 갖고 있어서 어두운 배경에서는 대비가 깨진다. 테마를 바꿔도 이 영역은 밝게 둔다.
- 생성된 코드는 `LiveProvider`에서 `noInline`으로 실행된다(`LivePreview.tsx`). `noInline`을 빼면 서버가 주입하는 `render()` 호출이 동작하지 않는다.
