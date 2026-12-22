// 에러 메시지에 포함된 HTTP 상태 코드를 클라이언트용 응답 정보로 바꾸는 순수 함수.
// 메시지 문자열에 상태 코드가 들어 있어야 한다(server/AGENTS.md 참고).

export function toClientError(message: string): { status: number; error: string } {
  if (message.includes('503')) {
    return {
      status: 503,
      error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.',
    };
  }
  if (message.includes('429')) {
    return { status: 429, error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.' };
  }
  return { status: 500, error: message };
}
