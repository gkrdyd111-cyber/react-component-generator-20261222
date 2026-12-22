---
name: create-pr
description: 현재 브랜치의 커밋과 diff를 분석해 GitHub Pull Request를 만든다. 프로젝트가 한국어권이면 한국어 템플릿, 해외 오픈소스면 영문 템플릿을 자동 선택한다. "PR 만들어줘", "풀리퀘스트 올려줘", "pull request 생성", "create a PR", "open a pull request", "이 브랜치 PR로 올려줘"처럼 PR 생성을 암시하는 요청이면 명시적으로 스킬 이름을 말하지 않아도 반드시 이 스킬을 사용한다.
context: fork
allowed-tools: Read, Glob, Grep, Bash
---

# Create PR

현재 브랜치의 변경사항을 분석해 Pull Request를 만든다. 이 스킬은 `context: fork`로 서브에이전트에서 실행되므로 메인 대화 내용을 볼 수 없다. 필요한 정보는 모두 git과 저장소에서 직접 수집하고, 끝나면 결과만 간단히 보고한다.

호출 시 받은 인자(예: base 브랜치, draft 여부, 연결할 이슈 번호)가 있으면 그대로 따른다.

## 절차

### 1. 사전 점검

아래를 확인하고, 하나라도 막히면 PR을 만들지 않고 원인을 보고한 뒤 끝낸다.

- `gh auth status`: 로그인되어 있는가. 아니면 "gh auth login이 필요합니다"라고 알린다.
- `git remote -v`: `origin`이 GitHub인가.
- base 브랜치: 인자로 받은 값, 없으면 `gh repo view --json defaultBranchRef --jq .defaultBranchRef.name`.
- 현재 브랜치: `git branch --show-current`. **base 브랜치와 같으면 중단**한다. 기본 브랜치에서 자기 자신으로 PR을 만들 수 없고, 직접 푸시도 하지 않는다. 새 브랜치를 먼저 만들라고 안내한다.
- 이미 열린 PR이 있는가: `gh pr list --head <현재 브랜치> --state open`. 있으면 새로 만들지 않고 URL을 보고한다. 본문 갱신을 요청받았을 때만 `gh pr edit`로 수정한다.
- 커밋되지 않은 변경: `git status --short`. 있으면 PR 본문에 포함되지 않는다는 사실을 최종 보고에 적는다. 이 스킬은 커밋하지 않는다. 커밋은 commit 스킬의 역할이다.
- base 대비 커밋이 있는가: `git log <base>..HEAD --oneline`이 비어 있으면 "PR로 올릴 커밋이 없습니다"라고 보고하고 끝낸다.

### 2. 변경사항 분석

- `git log <base>..HEAD --format='%h %s%n%b'`로 커밋 목록과 본문을 읽는다.
- `git diff <base>...HEAD --stat`으로 범위를 보고, 핵심 파일은 `git diff <base>...HEAD -- <파일>`로 실제 내용을 읽는다.
- 파일 목록을 그대로 옮기지 않는다. 리뷰어가 알고 싶은 것은 **무엇이 왜 바뀌었는지**이므로 동작 단위로 묶어 요약한다.
- `.env`, 키, 토큰 같은 비밀 정보가 diff에 있으면 PR을 만들지 않고 경고한다. 퍼블릭 저장소에서는 한 번 올리면 회수하기 어렵다.

### 3. 템플릿 언어 선택

저장소가 어느 언어권인지 아래 순서로 판단한다. 앞의 단서가 있으면 뒤는 보지 않는다.

1. 인자로 언어를 지정했으면 그것을 쓴다.
2. 저장소에 자체 PR 템플릿(`.github/PULL_REQUEST_TEMPLATE.md` 등)이 있으면 **그 템플릿을 우선** 쓴다. 이 경우 아래 두 템플릿은 쓰지 않고 해당 템플릿의 섹션을 채운다.
3. `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`에 PR이나 커밋 언어 규칙이 있으면 따른다.
4. 최근 커밋 제목 10개(`git log -10 --format=%s`)와 기존 PR 제목(`gh pr list --state all --limit 10`)에 한글이 있으면 한국어, 없으면 영어.
5. 그래도 애매하면 `README.md` 첫 부분에 한글이 있는지 본다.

판단 결과에 따라 템플릿을 읽는다.

- 한국어: `references/pr-template.ko.md`
- 영어: `references/pr-template.en.md`

두 단서가 충돌하면(예: README는 영어, 커밋은 한국어) **최근 커밋 언어를 따른다.** 리뷰어는 커밋을 쓰는 사람들이기 때문이다. 어떤 근거로 골랐는지 최종 보고에 한 줄로 적는다.

### 4. 제목과 본문 작성

**제목**은 커밋 컨벤션과 맞춘다.

- 한국어 프로젝트: `type: 요약` (예: `feat: 프롬프트 500자 제한 검증 추가`). type은 feat, fix, refactor, chore를 우선 쓰되 저장소가 쓰는 다른 type이 있으면 따른다.
- 영어 프로젝트: `type: summary` 형식의 imperative mood (예: `feat: add 500-character prompt limit validation`).
- 커밋이 하나면 그 제목을 기준으로 하고, 여럿이면 전체를 아우르는 한 줄로 쓴다. 70자 안쪽, 마침표 없음.

**본문**은 템플릿 구조를 그대로 따른다. 섹션 제목은 바꾸지 않는다. 리뷰어와 자동화 도구가 구조를 기대하기 때문이다.

- 해당 없는 선택 섹션(스크린샷, 관련 이슈, Breaking changes)은 내용이 없으면 섹션째 지운다. "N/A"로 채우지 않는다.
- **테스트 섹션은 실제로 실행한 결과만 쓴다.** 프로젝트 문서(`AGENTS.md`, `package.json` scripts)에서 테스트, 린트, 빌드 명령을 찾아 실행하고 통과 여부를 적는다. 실행하지 않은 것은 "실행하지 않음"이라고 적는다. 확인하지 않은 통과를 적으면 리뷰어가 잘못 믿게 된다.
- UI 변경이 있는 PR은 스크린샷 자리를 남기되, 스크린샷을 직접 첨부할 수 없으면 사용자가 채우도록 자리만 둔다.
- 이슈 번호를 인자나 브랜치 이름, 커밋 본문에서 알 수 있으면 `Closes #번호`로 연결한다. 추측하지 않는다.
- 본문 끝에 시스템이나 사용자가 지정한 attribution 줄이 있으면 마지막에 붙인다.

### 5. 푸시와 PR 생성

1. 원격에 브랜치가 없거나 로컬이 앞서 있으면 `git push -u origin HEAD`로 푸시한다. 일반 푸시만 쓴다.
2. 본문은 임시 파일에 쓰고 `--body-file`로 넘긴다. 셸 인용 문제로 줄바꿈이나 백틱이 깨지는 것을 막기 위해서다. 임시 파일은 끝나면 지운다.
3. `gh pr create --base <base> --head <현재 브랜치> --title "<제목>" --body-file <파일>`로 만든다. draft 요청이 있으면 `--draft`를 붙인다.
4. `gh pr view --json url,number,title`로 생성 결과를 확인한다.

### 6. 결과 보고

메인 대화에는 아래만 돌려준다. diff나 중간 출력은 넣지 않는다.

- PR URL과 제목
- 선택한 템플릿 언어와 그 근거 한 줄
- 포함된 커밋 수, base 브랜치
- 테스트, 린트, 빌드 실행 결과(실행하지 않았으면 그렇다고 명시)
- 주의할 점: 커밋되지 않은 변경이 남아 있음, 비어 있는 선택 섹션(스크린샷 등)

## 하지 말 것

- `git push --force`, `--force-with-lease`를 쓰지 않는다.
- base 브랜치(main, master 등)에 직접 푸시하지 않는다.
- `gh pr merge`, `gh pr close`를 실행하지 않는다. 머지는 사람이 결정한다.
- 변경사항을 커밋하지 않는다. PR 생성만 한다.
- 이미 열린 PR을 중복 생성하지 않는다.
- 비밀 정보가 있을 수 있는 내용을 본문에 옮기지 않는다.
