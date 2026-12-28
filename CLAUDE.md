# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 명령어

```bash
npm run dev                          # 개발 서버
npm run build                        # 타입 검사 후 dist/에 빌드
npm run typecheck
npm test                             # 추첨 로직, 저장, 원판 계산, 컨트롤러 (Vitest, node 환경)
npm test -- src/draw/draw.test.ts    # 파일 하나
npm test -- -t "3장 예시"             # 이름으로 고르기
npm run e2e                          # 브라우저 테스트 (Playwright, 3개 브라우저)
npm run e2e -- --project=chromium layout
```

- Vitest를 `npx vitest`로 직접 실행하지 않는다. VS Code가 폴더를 `d:`로 열면 모든 테스트가 `reading 'config'` 오류로 실패한다. `npm test`는 `scripts/test.mjs`에서 드라이브 문자를 맞춘다.
- `npm run e2e`는 빌드 결과물(`dist/`)을 검사한다. 4183 포트에 미리보기 서버가 이미 떠 있으면 그 서버를 쓰고 빌드를 건너뛰므로, 코드를 고쳤으면 먼저 빌드한다. 처음 한 번은 `npx playwright install`이 필요하다.
- 화면 크기 테스트(`e2e/layout.spec.ts`)는 상태별 캡처를 `test-results/`에 남긴다. 화면을 고쳤으면 캡처를 직접 본다.

## 요구사항 문서

`Requirement.md`가 기준 문서다. 작업 전에 관련 장을 읽는다.

- 항목끼리 충돌하면 3장(핵심 규칙)이 우선한다.
- **필수** 항목을 모두 마친 뒤 **권장** 항목을 넣는다.
- `[가정]` 항목과 11.2의 질문은 답이 정해지기 전까지 적힌 가정대로 개발한다.
- 규칙을 바꾸면 10장의 완료 기준에 해당하는 테스트도 함께 고친다.

## 구조

럭키드로우 웹사이트. 진행자 1명이 노트북으로 조작하는 정적 사이트이며 서버가 없다. 프레임워크 없이 TypeScript와 DOM API로 만들었고, 런타임 의존성은 없다.

- `src/draw/`: 추첨 규칙. `DrawState`를 받아 새 `DrawState`를 돌려주는 순수 함수이며, 바뀐 것이 없으면 **같은 객체**를 돌려준다. 난수 함수는 인자로 받는다.
- `src/controller.ts`: 상태를 바꾸는 유일한 통로. 저장에 성공해야 상태가 바뀐다. 단계(`ready` → `spinning` → `revealed`)를 관리한다.
- `src/storage/`: 저장과 불러오기, CSV. `validate.ts`는 형식뿐 아니라 규칙(칸 수, 당첨 기록과 남은 수량 등)까지 검사한다. `DrawState`나 규칙을 바꾸면 함께 고친다.
- `src/wheel/`: `geometry.ts`는 각도와 글자 크기 계산, `wheel.ts`는 SVG와 애니메이션.
- `src/screens/`: 준비, 추첨, 결과 화면. `update(view)`로 다시 그린다. 요소는 `dom.ts`의 `el()`로만 만들며, 문자열은 항상 텍스트 노드가 된다.

한 회차는 다음 순서로 흐르며, 여러 모듈에 걸쳐 지켜야 한다.

1. `draw()`가 결과 칸을 먼저 뽑아 `pending`에 넣는다.
2. 컨트롤러가 회전 **전에** 저장한다. 저장하지 못하면 돌리지 않는다. 회전 중 새로고침하면 다시 뽑지 않고 `pending`의 결과를 보여준다.
3. 원판은 `pending.slotIndex`에 멈추도록 각도를 계산해 돌린다. 애니메이션이 결과를 정하지 않으며, 멈추기 전에는 화면이나 스크린 리더에 결과를 드러내지 않는다.
4. 진행자가 확인하면 `confirm()`이 기록 추가, 명단 처리, 경품 차감, 재배치를 한 번에 끝낸다.

다른 탭에서 상태가 바뀌면 `storage` 이벤트로 받아들인다. 두 탭이 같은 차례를 따로 뽑지 않게 하기 위해서다.

## 놓치기 쉬운 제약

- 칸 수는 항상 `남은 경품 개수 + 1(꽝)`이고 각도와 확률은 모든 칸이 같다. 경품 1개가 1칸이므로 수량 3은 3칸이다.
- 꽝이 나온 참가자는 대기열 맨 뒤로 가고, 당첨자는 다시 뽑힐 수 없다. 당첨자 제외는 UI가 아니라 추첨 로직에서 검사한다.
- 난수는 `crypto.getRandomValues`와 거부 샘플링만 쓴다. `Math.random`이나 단순 나머지 연산은 쓰지 않는다. 차례와 칸 섞기도 마찬가지다.
- 외부 요청이 없어야 한다. CDN, 웹 글꼴 링크, 분석 도구를 넣지 않는다. CSP는 `vite.config.ts`가 빌드할 때만 넣으므로, 인라인 스타일이나 `data:` 주소는 개발 서버에서 되고 배포본에서 막힌다.
- 글꼴은 `unicode-range`로 쪼갠 파일이 아니라 한글 전체가 든 파일을 쓰고, 시작할 때 모두 불러온다. 쪼갠 글꼴은 오프라인에서 새 글자를 못 불러온다.
- 입력값은 텍스트로만 출력한다. 주민등록번호·전화번호 형식은 등록을 거부하고, CSV는 수식 실행을 막는다(9장).
- 화면 작업 전에 `DESIGN.md`를 읽는다. 색, 글꼴, 간격, 모서리는 `src/styles/tokens.css`의 변수로만 쓰고, 값을 바꾸면 `DESIGN.md`의 이유도 고친다. 7.2의 금지 목록(그라데이션, 이모지 아이콘, 둥근 카드 남용, 홍보 문구 등)을 지킨다.
