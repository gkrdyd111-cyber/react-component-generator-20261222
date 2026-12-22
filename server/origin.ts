// 브라우저에서 호출을 허용할 Origin 판별. 로컬 개발 클라이언트(Vite)만 허용한다.
// Origin 헤더가 없는 요청(curl 등 non-browser)은 브라우저가 아니므로 막지 않는다.

// 5173은 vite.config.ts의 dev 서버 포트와 맞춰야 한다. Vite가 다른 포트(5174 등)로 뜨면 여기도 바꾼다.
// Vite가 포트를 자동으로 바꾸지 않도록 vite.config.ts에 strictPort를 두는 것을 권장한다.
const ALLOWED_ORIGINS = new Set(['http://localhost:5173', 'http://127.0.0.1:5173']);

export function isAllowedOrigin(origin: string | null): boolean {
  if (origin === null) return true;
  return ALLOWED_ORIGINS.has(origin);
}
