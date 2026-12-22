import { stripCodeFences, ensureRenderCall } from './generator';
import { withModelFallback, isNonRetryable } from './fallback';
import { forEachSSEPayload, parseAnthropicEvent, parseGoogleEvent } from './stream';
import { createSSEResponse, streamWithFallback } from './streamResponse';
import { toClientError, TRUNCATED_MESSAGE } from './errors';
import { parseGenerateBody, type ParseResult, type Provider } from './validate';
import { isAllowedOrigin } from './origin';

// 우선순위 순서. 앞 모델이 실패하면 다음 모델로 폴백한다.
const GOOGLE_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash'];

const SYSTEM_PROMPT = `You are a React component generator. Generate a single React component based on the user's description.

Rules:
- Use inline styles only (no CSS imports, no CSS modules)
- Do NOT use import statements — React is already available in scope as a global
- Define the component as a function, then call render(<ComponentName />) at the end
- Make the component visually appealing with proper styling
- Use React hooks if needed (e.g., React.useState, React.useEffect)
- The component must be completely self-contained
- Respond with ONLY the code block — no explanations, no markdown fences
- Use descriptive variable names and clean formatting
- For colors, prefer modern palettes (gradients, shadows, etc.)
- Ensure the component is interactive where appropriate (hover states, click handlers, etc.)
- Do NOT use TypeScript syntax — no type annotations, no interfaces, no generics, no "as" casts. Write plain JavaScript only.

Example output format:
const GradientButton = () => {
  const [hovered, setHovered] = React.useState(false);

  return (
    <button
      style={{
        background: hovered
          ? 'linear-gradient(135deg, #667eea, #764ba2)'
          : 'linear-gradient(135deg, #764ba2, #667eea)',
        color: 'white',
        border: 'none',
        padding: '12px 24px',
        borderRadius: '8px',
        fontSize: '16px',
        cursor: 'pointer',
        transition: 'all 0.3s ease',
        transform: hovered ? 'scale(1.05)' : 'scale(1)',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      Click me
    </button>
  );
};

render(<GradientButton />);`;

// 브라우저 Origin이 허용 목록에 있을 때만 Allow-Origin을 돌려준다(다른 사이트의 읽기를 막는다).
const CORS_METHODS = {
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function corsHeadersFor(origin: string | null): Record<string, string> {
  if (origin && isAllowedOrigin(origin)) {
    return { ...CORS_METHODS, 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
  }
  return { ...CORS_METHODS };
}

const ENV_KEYS: Record<Provider, string | undefined> = {
  anthropic: process.env.ANTHROPIC_API_KEY,
  google: process.env.GOOGLE_API_KEY,
};

async function callAnthropic(prompt: string, apiKey: string): Promise<string> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!response.ok) {
    throw new Error(`Claude API error: ${response.status}`);
  }

  const data = (await response.json()) as {
    content: Array<{ type: string; text?: string }>;
  };

  return data.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('');
}

async function callGoogleModel(prompt: string, apiKey: string, model: string): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 8192 },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini API error: ${response.status}`);
  }

  const data = (await response.json()) as {
    candidates: Array<{
      content: { parts: Array<{ text?: string }> };
      finishReason?: string;
    }>;
  };

  const candidate = data.candidates?.[0];
  if (candidate?.finishReason === 'MAX_TOKENS') {
    throw new Error(TRUNCATED_MESSAGE);
  }

  return (
    candidate?.content?.parts
      ?.map((part) => part.text)
      ?.join('') ?? ''
  );
}

async function callGoogle(prompt: string, apiKey: string): Promise<string> {
  return withModelFallback(
    GOOGLE_MODELS,
    (model) => callGoogleModel(prompt, apiKey, model),
    (err) => !isNonRetryable(err),
  );
}

async function streamAnthropic(
  prompt: string,
  apiKey: string,
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 4096,
      stream: true,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!response.ok || !response.body) {
    throw new Error(`Claude API error: ${response.status}`);
  }

  await forEachSSEPayload(response.body, (payload) => {
    const text = parseAnthropicEvent(payload);
    if (text) onText(text);
  });
}

async function streamGoogleModel(
  prompt: string,
  apiKey: string,
  model: string,
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 8192 },
    }),
  });

  if (!response.ok || !response.body) {
    throw new Error(`Gemini API error: ${response.status}`);
  }

  await forEachSSEPayload(response.body, (payload) => {
    const { text, finishReason } = parseGoogleEvent(payload);
    if (finishReason === 'MAX_TOKENS') {
      throw new Error(TRUNCATED_MESSAGE);
    }
    if (text) onText(text);
  });
}

/** 요청 본문을 읽고 검증한다. JSON 파싱 실패도 400으로 바꾼다. */
async function readInput(req: Request): Promise<ParseResult> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON body' };
  }
  return parseGenerateBody(body, ENV_KEYS);
}

function jsonError(status: number, error: string, cors: Record<string, string>): Response {
  return Response.json({ error }, { status, headers: cors });
}

async function handleGenerate(req: Request, cors: Record<string, string>): Promise<Response> {
  const parsed = await readInput(req);
  if (!parsed.ok) return jsonError(parsed.status, parsed.error, cors);

  const { prompt, apiKey, provider } = parsed.input;
  try {
    const text =
      provider === 'google'
        ? await callGoogle(prompt, apiKey)
        : await callAnthropic(prompt, apiKey);

    return Response.json({ code: ensureRenderCall(stripCodeFences(text)) }, { headers: cors });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    const { status, error } = toClientError(message);
    return jsonError(status, error, cors);
  }
}

/**
 * SSE로 코드 조각(delta)을 실시간 전달하고, 끝나면 정규화된 done 이벤트를 보낸다.
 * 스트림 흐름과 폴백은 server/streamResponse.ts에서 테스트한다.
 */
async function handleGenerateStream(req: Request, cors: Record<string, string>): Promise<Response> {
  const parsed = await readInput(req);
  if (!parsed.ok) return jsonError(parsed.status, parsed.error, cors);

  const { prompt, apiKey, provider } = parsed.input;
  return createSSEResponse(
    async (hooks, signal) => {
      if (provider === 'google') {
        await streamWithFallback(
          GOOGLE_MODELS,
          (model, onText, sig) => streamGoogleModel(prompt, apiKey, model, onText, sig),
          hooks,
          signal,
        );
      } else {
        await streamAnthropic(prompt, apiKey, hooks.onText, signal);
      }
    },
    (raw) => ensureRenderCall(stripCodeFences(raw)),
    {
      ...cors,
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
    },
  );
}

const server = Bun.serve({
  port: 3002,
  // 로컬 전용. 외부 인터페이스에 노출하지 않는다. vite.config.ts의 프록시 target과 맞춘다.
  hostname: '127.0.0.1',
  async fetch(req) {
    const origin = req.headers.get('Origin');
    if (!isAllowedOrigin(origin)) {
      return Response.json({ error: 'Origin not allowed' }, { status: 403 });
    }
    const cors = corsHeadersFor(origin);

    if (req.method === 'OPTIONS') {
      return new Response(null, { headers: cors });
    }

    const url = new URL(req.url);

    if (req.method === 'GET' && url.pathname === '/api/config') {
      return Response.json(
        {
          envKeys: {
            anthropic: !!ENV_KEYS.anthropic,
            google: !!ENV_KEYS.google,
          },
        },
        { headers: cors }
      );
    }

    if (req.method === 'POST' && url.pathname === '/api/generate/stream') {
      return handleGenerateStream(req, cors);
    }

    if (req.method === 'POST' && url.pathname === '/api/generate') {
      return handleGenerate(req, cors);
    }

    return Response.json({ error: 'Not found' }, { status: 404, headers: cors });
  },
});

console.log(`API server running at http://127.0.0.1:${server.port}`);
