// 내부 에러 메시지를 클라이언트용 응답 정보로 바꾸는 순수 함수.
// 상태 코드(503/429)는 메시지 문자열에서 찾는다(server/AGENTS.md 참고).
// 허용 목록에 없는 원문은 클라이언트에 보내지 않는다. fetch 실패 메시지에 API 키가 들어간 URL이 섞일 수 있기 때문이다.

export const TRUNCATED_MESSAGE =
  '생성된 코드가 너무 길어 잘렸습니다. 더 간단한 컴포넌트를 요청해주세요.';
export const EMPTY_OUTPUT_MESSAGE = '생성된 코드가 비어 있습니다.';
export const PARSE_ERROR_MESSAGE = 'Upstream stream parse error';
export const GENERIC_SERVER_ERROR = '생성 중 서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';

const PASSTHROUGH_MESSAGES = new Set([
  TRUNCATED_MESSAGE,
  EMPTY_OUTPUT_MESSAGE,
  PARSE_ERROR_MESSAGE,
  'Claude API stream error',
]);

// 우리가 직접 만든 업스트림 상태 메시지 형식만 통과시킨다.
const UPSTREAM_STATUS_MESSAGE = /^(Claude|Gemini) API error: \d{3}( overloaded| rate limited)?$/;

// 업스트림이 우리 형식으로 보고한 상태 코드만 읽는다. 메시지 중간의 우연한 숫자는 무시한다.
const UPSTREAM_STATUS_CODE = /^(?:Claude|Gemini) API error: (\d{3})\b/;

export function toClientError(message: string): { status: number; error: string } {
  const code = UPSTREAM_STATUS_CODE.exec(message)?.[1];
  if (code === '503') {
    return {
      status: 503,
      error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.',
    };
  }
  if (code === '429') {
    return { status: 429, error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.' };
  }
  if (PASSTHROUGH_MESSAGES.has(message) || UPSTREAM_STATUS_MESSAGE.test(message)) {
    return { status: 500, error: message };
  }
  return { status: 500, error: GENERIC_SERVER_ERROR };
}
