// PreToolUse(Write|Edit) 훅: .ts/.tsx 파일을 만들거나 고치기 직전에
// .claude/rules/tdd.md 준수 여부를 스스로 점검하라는 리마인더를 에이전트에게 주입한다.
// 차단하지 않는다(exit 0). 리마인더는 additionalContext로 전달된다.

type HookInput = {
  tool_input?: { file_path?: string };
};

const TS_FILE = /\.(ts|tsx)$/;
const TEST_FILE = /\.test\.(ts|tsx)$/;

const REMINDER_COMMON = [
  '[TDD 리마인더] .claude/rules/tdd.md는 Rigid 규칙이다. 이 파일을 쓰기 전에 아래를 스스로 점검하라.',
  '- 이 변경은 TDD 적용 대상인가? (비즈니스 로직, API, 유틸, 버그 수정은 필수. 타입 정의·설정·순수 UI는 제외. 애매하면 적용한다.)',
  '- 하나의 동작에 하나의 테스트인가? 여러 동작을 한 테스트에 섞지 않았는가?',
];

const REMINDER_TEST = [
  '지금은 테스트 파일이다: RED 단계다.',
  '- 작성 후 반드시 `bun run test`로 실행해 실패를 확인하라. 실패 이유는 "기능 미구현"이어야 한다. 오타, import 오류, 잘못된 셋업은 RED가 아니다.',
  '- 처음부터 통과하면 아무것도 증명하지 못한다. 테스트나 대상을 다시 점검하라.',
  '- 이미 쓴 프로덕션 코드에 맞춰 테스트를 끼워 맞추지 마라. 요구사항에서 출발하라.',
];

const REMINDER_PROD = [
  '지금은 프로덕션 코드다: GREEN 단계다.',
  '- 이 코드를 요구하는, 실행해서 실패를 확인한 테스트가 먼저 있는가? 없다면 멈추고 RED부터 시작하라.',
  '- 테스트보다 먼저 쓴 프로덕션 코드는 삭제하고 RED부터 다시 한다. 주석 처리·이동·복사로 남기는 것도 금지다.',
  '- 테스트를 통과시킬 최소한만 쓴다(YAGNI). 아직 테스트가 요구하지 않는 분기, 옵션, 추상화를 넣지 않는다.',
  '- 작성 후 신규·기존 테스트를 모두 실행해 전부 통과하는지 확인한다.',
];

let input: HookInput = {};
try {
  input = JSON.parse(await Bun.stdin.text());
} catch {
  process.exit(0);
}

const filePath = input.tool_input?.file_path ?? '';
if (!TS_FILE.test(filePath)) process.exit(0);

const reminder = [
  ...REMINDER_COMMON,
  ...(TEST_FILE.test(filePath) ? REMINDER_TEST : REMINDER_PROD),
].join('\n');

console.log(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      additionalContext: reminder,
    },
  }),
);
