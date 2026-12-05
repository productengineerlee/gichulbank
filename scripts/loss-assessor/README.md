# 손해평가사 기출 추가 작업 안내

새 대화에서 다음 회차(10회 등)를 이어서 작업할 때 이 문서부터 읽는다.

## 지금 상태 (2026-12-06)

| 시험 | slug | 상태 | 커밋 |
|---|---|---|---|
| 12회(2026) 1차 75문항 | `loss-assessor-12` | 공개·푸시 | 683273b |
| 12회(2026) 2차 39문항 | `loss-assessor-12-2` | 공개·푸시 | 3a33b5c |
| 12회 2차 공지 | — | 게시·푸시 | dae1c14 |
| 11회(2025) 1차 75문항 | `loss-assessor-11` | 공개·푸시 | e1ba4bb |
| 11회(2025) 2차 42문항 | `loss-assessor-11-2` | 공개·푸시 | e1ba4bb |
| 10회(2024) 1·2차 | — | **다음 작업** | — |

원본 PDF는 `license_all/손해평가사/`에 있다.
- 11회: `2025년 제11회 손해평가사 1차 시험 문제지.pdf`, `… 1차 시험 최종정답.pdf`, `2025년 제11회 손해평가사 2차 국가자격시험.pdf`
- 10회: `2024년 제10회 손해평가사 1차 시험 문제지.pdf`, `… 1차 시험 최종정답.pdf`, `2024년 제10회 손해평가사 2차시험 문제지.pdf`

## 1차 (객관식 3과목 75문항)

1. `python -I scripts/loss-assessor/extract_la.py <문제지.pdf> <rows.txt> [본문 시작 y]`: 행 단위 텍스트를 뽑는다. 쪽 맨 위부터 문항이 시작하는 회차는 본문 시작 y를 준다(12회 기본 75, 11회 38). 보기 x 위치는 회차마다 1~4pt 달라서 parse_la.py가 ±5pt로 맞춘다. 문제 PDF에 띄어쓰기가 빠져 있어서 글자 간격으로 띄어쓰기를 복원하고, 박스도 표시한다.
2. 최종정답 PDF에서 정답을 읽어 answers.json을 만든다. 공단이 복수정답·전원정답으로 처리한 문항은 배열로 넣는다(12회 35번은 [1,2,3,4]).
3. `python -I scripts/loss-assessor/parse_la.py <rows> <answers> <nospace> <out.json> <wraps.txt>`: 문항 JSON을 만든다. wraps.txt를 보고 줄바꿈을 붙일지 띄울지 판단한다. 붙여야 하는 곳은 nospace.txt에 적는다.
4. 표가 있는 문항은 `data/loss-assessor/images/{회}-q{n}.png`로 자른다.
5. 해설을 쓰고 법령 원문과 대조한다. 대조할 법령은 상법 보험편, 농어업재해보험법·시행령, 농업재해보험 손해평가요령이다. **출제 당시 시행 법령 기준**인지도 확인한다.
6. 문항별 손질(줄바꿈 붙이기, 표 지문, 2단 보기)은 `fixes_{회}.py`에 모은다(11회 예: `fixes_11.py <q.json> data/loss-assessor/11.json`). `data/loss-assessor/{회}.json`을 저장하고, `scripts/seed_loss_assessor.mjs`의 ROUNDS에 회차와 연도를 추가한다.
7. 점검: `node scripts/test_loss_assessor_attempt_flow.mjs [slug]` (개발 서버 127.0.0.1:3000 필요). 새 회차는 숨김(draft)으로 들어가고, 테스트는 잠깐 공개했다가 다시 숨긴다. 공개는 `node scripts/seed_loss_assessor.mjs --activate`.

## 2차 (서술·계산형 2과목, 공식 정답 없음)

사용자가 정한 방식:
- **물음별 문항 분리**: 문제 하나를 물음마다 따로 문항으로 만들고, 실제 배점을 그대로 쓴다. 조건 표 이미지는 같은 문제의 물음마다 반복해서 붙인다.
- **빈칸형**은 칸별 부분점수를 준다(`@partial`). 순서가 상관없는 칸은 각 칸에 후보를 모두 넣는 방식을 쓴다(12회 3번 ④⑤).
- **서술형**은 모범답안만 보여 주고 채점에서 뺀다(`@selfcheck`, hint `essay`). 과목 만점과 합격 점수에서도 뺀다.
- **계산형**은 최종 값만 채점한다(integer/decimal, grading `exact`). 원 미만 소수가 남는 답은 문항에 `tolerance`(예: "0.5")를 주면 absolute_tolerance로 채점해 반올림·절사한 값도 맞게 한다(11회 6번). 쉼표와 단위(원·kg·cm·%·g/㎡ 등)는 붙여도 정답 처리된다.
- **정답 근거**는 apfs.kr(농업정책보험금융원) '이론서 및 기출문제' 게시판의 「농업재해보험·손해평가의 이론과 실무」 이론서다. **옛 회차는 출제 연도 이론서**를 쓰는 게 맞으니 해당 연도 판이 있는지 먼저 찾는다. 학원 가답안은 회원 전용이라 대조하지 못했다. 해석이 갈리는 곳은 해설에 적는다.

작업 순서:
1. `python -I scripts/loss-assessor/pdf2txt.py <2차.pdf> <out.txt>`로 텍스트를 뽑는다. `la2_marks.py`로 문제·물음·조건 줄의 y 좌표를 확인한다.
2. `la2_crop.py`의 CROPS_BY_ROUND에 회차별 CROPS(문제번호: [(쪽, y0, y1), …])를 넣고 `python -I la2_crop.py <pdf> <out> <회>`로 자른다. 쪽 아래 머리말과 꼬리말은 빼고 자른다. 2쪽에 걸친 표는 이어 붙인다. 결과는 `data/loss-assessor/images/{회}-2-p{문제번호}.png`.
3. 이론서로 직접 풀어서 답안 메모(`12-2-answers.md` 형식)를 만든다. 11회는 메모 없이 `build_11_2.py` 해설에 풀이를 바로 적었다(2025년판 이론서 기준).
4. `build_12_2.py`를 복사해 `build_{회}_2.py`로 만들고 문항을 채운다. 헬퍼는 blank / calc / essay. 실행하면 `data/loss-assessor/{회}-2.json`이 나온다. 과목별 배점 합계는 100이어야 한다.
5. `scripts/seed_loss_assessor_2.mjs`의 ROUNDS에 회차와 연도를 추가한다. `--dry-run`으로 검사한 뒤 그냥 실행하면 숨김 미리보기 자격증(`loss-assessor-preview`)에 등록된다.
6. 점검: `node scripts/test_loss_assessor_2_flow.mjs loss-assessor-{회}-2`. 총점·서술형 수·과목1 범위·첫 빈칸 문항은 문항에서 셈하므로 고칠 필요 없다.
7. 화면 확인: 미리보기 자격증은 숨김이라 해설·연습 페이지는 404가 나고, 시험모드(`/exams/{slug}/take`)는 관리자로 열린다. 열면 진행 중 시도가 생기니 확인 뒤 지운다.

## 공통 주의

- **목록 순서**: published_at이 최신일수록 위에 온다. 옛 회차는 12회보다 이른 시각으로 넣는다. 2차 시드는 같은 회차 1차의 published_at에서 1초를 빼서 쓴다.
- **화면 확인**: 숨김 시험은 관리자만 볼 수 있다. **사용자가 브라우저 창에서 직접 로그인**한다(비밀번호는 절대 입력하지 않는다). 확인용으로 제출한 시도와 오답노트는 끝나면 지운다.
- **공개**: `node scripts/seed_loss_assessor_2.mjs --activate`. 자격증 페이지 목록은 10분 동안 캐시된다.
- **마무리 순서**: 공개 → 커밋 → 푸시 여부를 버튼으로 묻기 → 공지 초안(`data/notices/2026-12-initial.json`에 추가)을 보여 주고 승인을 받은 뒤 `node --env-file=.env.local scripts/seed_notices.mjs data/notices/2026-12-initial.json --publish`.
- 이론서 PDF(약 5MB)는 저장소에 넣지 않는다. 필요하면 apfs.kr에서 다시 내려받는다(받기 전에 사용자에게 묻기).
