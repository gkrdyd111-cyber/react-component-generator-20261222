// PreToolUse(Bash|PowerShell) 훅: git commit 직전에 `bun run test`를 실행한다.
// 테스트가 하나라도 실패하면 exit 2로 도구 호출을 차단한다.
// stdin: Claude Code가 넘기는 훅 입력 JSON.

type HookInput = {
  cwd?: string;
  tool_input?: { command?: string };
};

const GIT_COMMIT = /\bgit\s+(?:-\S+\s+(?:\S+\s+)?)*commit\b/;

const raw = await Bun.stdin.text();
let input: HookInput = {};
try {
  input = JSON.parse(raw);
} catch {
  process.exit(0); // 입력을 해석할 수 없으면 개입하지 않는다.
}

const command = input.tool_input?.command ?? '';
if (!GIT_COMMIT.test(command)) process.exit(0);

console.error('[protection-hook] 커밋 전 테스트 실행: bun run test');

let result: ReturnType<typeof Bun.spawnSync>;
try {
  result = Bun.spawnSync(['bun', 'run', 'test'], {
    cwd: input.cwd ?? process.cwd(),
    stdout: 'pipe',
    stderr: 'pipe',
  });
} catch (error) {
  // 테스트를 실행하지 못한 경우도 통과로 보지 않는다(exit 1은 차단이 아니므로 2를 쓴다).
  console.error(`[protection-hook] 테스트를 실행하지 못해 커밋을 차단했습니다: ${String(error)}`);
  process.exit(2);
}

if (result.exitCode === 0) process.exit(0);

const tail = (buf: Uint8Array) => new TextDecoder().decode(buf).split('\n').slice(-40).join('\n');
console.error(
  [
    '[protection-hook] 테스트가 실패해 커밋을 차단했습니다.',
    '실패한 테스트를 고친 뒤 다시 커밋하세요. 훅을 우회하지 마세요.',
    '',
    tail(result.stdout),
    tail(result.stderr),
  ].join('\n'),
);
process.exit(2);
