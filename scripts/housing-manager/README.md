# 주택관리사보 기출 추가 작업 안내

새 대화에서 다음 회차(28회 등)를 이어서 작업할 때 이 문서부터 읽는다.

## 지금 상태 (2026-12-11)

| 시험 | slug | 상태 |
|---|---|---|
| 29회(2026) 1차 120문항·150분 | `housing-manager-29` | 공개 |
| 29회(2026) 2차 80문항·100분 | `housing-manager-29-2` | 공개 |
| 28회(2025) 1·2차 | — | **다음 작업** |

원본 PDF는 `license_all/주택관리사/`에 회차별 폴더로 있다(28회는 1교시·2교시 시험지, 1차 최종정답, 2차 문제지·객관식·주관식 최종정답). 25·26회는 2차 문제지만 있다.

## 시험 구성

- 자격증 code `housing-manager`, 이름 "주택관리사보", 분류는 부동산(`src/lib/cert-categories.ts`, 공인중개사 다음).
- **1차** 120문항(2.5점, 총점 300, 합격 180): 1교시 1~40 회계원리, 41~80 공동주택시설개론, 2교시 81~120 민법. 과목 만점 100, 과락 40.
- **2차** 80문항(2.5점, 총점 200, 합격 120): 주택관리관계법규 1~24·49~64, 공동주택관리실무 25~48·65~80. 1~48 객관식, 49~80 주관식 빈칸(kind mixed).
  - 주관식은 빈칸별 부분점수 `@partial`(칸 수 비례. 공단 배점과 조금 다를 수 있다). 빈칸이 하나인 문항은 채점에서 단위를 떼지 않으므로 단위 붙인 답도 accepted에 넣는다.
- 정답은 공단 최종정답 PDF가 기준이다. 29회 1차 정답 PDF는 이미지라 쪽을 렌더링해 눈으로 읽었다.

## 작업 순서

1. 행 텍스트 뽑기: `python -I scripts/loss-assessor/extract_la.py <시험지.pdf> <rows.txt> 30` (1교시·2교시·2차 각각).
2. 문항 초안: `python -I scripts/housing-manager/parse_hm.py <rows.txt> <q.json> <wraps.txt> [말뭉치.txt …]`. 줄바꿈을 붙일지 띄울지는 말뭉치에 붙인 낱말이 있는지로 정하고, 틀린 곳은 `wraps_{회}_{n}.txt`(`문항:줄 TAB 붙임|띄움`)를 `--over=`로 준다.
3. 손질·정답: `fixes_29.py`를 복사해 `fixes_{회}.py`를 만든다. ANS 문자열(5개씩 끊어 적기)과 주관식 SUBJ, 표·박스·2열 보기 문항 다시 쓰기(마크다운 표, `:::box`)를 넣고 `python -I fixes_{회}.py q_r1.json q_r2.json q_r3.json data/housing-manager`로 `{회}-1.json`, `{회}-2.json`을 만든다. 정답 문자열은 출력된 표와 PDF를 다시 대조한다.
4. 그림 문항은 `data/housing-manager/images/{회}-1-q{n}.png`로 자른다(29회 60번 벽체 그림).
5. 시드: `scripts/seed_housing_manager.mjs`에 회차를 추가하고 `--dry-run` → 그냥 실행(숨김 등록) → 해설 반영 후 `--activate`. **옛 회차는 published_at을 29회보다 이르게** 넣는다(2차는 1차보다 1초 이르게).
6. 해설: `explain_29_1.py`·`explain_29_2.py`처럼 번호별로 쓰고(첫 줄 `정답 ③`, 총평, `① …` 보기 줄), 확인 못 한 곳은 FLAGS에 남긴다. 그다음
   - `python -I explain_{회}_1.py ex1.json` → `node scripts/housing-manager/attach_ids.mjs housing-manager-{회} ex1.json`
   - `python -I explain_{회}_2.py ex2.json` → `node scripts/housing-manager/attach_ids.mjs housing-manager-{회}-2 ex2.json data/housing-manager/{회}-2.json` (주관식 해설 첫 줄에 `정답: …`을 넣는다. 해설 페이지가 주관식 정답을 따로 보여 주지 않기 때문)
   - `node scripts/apply_explanations.mjs housing-manager-{회} housing-manager-{회}-2`(검사) → `--apply`(다시 반영할 때는 `--overwrite`)
   - attach_ids.mjs는 해설 페이지 형식에 맞춰 줄을 다듬는다: `①·③는 X` → `①·③ X`, `①~④` → `①·②·③·④`, 한 줄에 여러 보기가 섞인 문장(`① A, ② B는 …`)은 "보기 …"로 바꿔 총평으로 옮긴다. 보기 줄 뒤에 번호 없는 줄이 있으면 경고한다(화면에서 마지막 보기 설명에 붙는다).
7. 화면 확인은 공개 후 해설 페이지(`/exams/{slug}/explanation#q{n}`)에서 표 문항·주관식 몇 개만 본다. 끝나면 개발 서버를 끈다.

## 29회 해설에서 원문 확인 못 한 곳 (FLAGS)

- 1차 56번 ④가 틀린 이유(표준시방서), 69번 ② 복층형 설치 제외 대상(NFTC 608)
- 2차 7번(60명/5명), 16번(14일·합산), 39번 급탕탱크 15년(장기수선계획 수립기준 별표)

## 마무리 순서

공개 → 커밋 → 푸시 여부를 버튼으로 묻기 → 공지 초안(`data/notices/2026-12-initial.json`에 추가)을 보여 주고 승인을 받은 뒤 `node --env-file=.env.local scripts/seed_notices.mjs data/notices/2026-12-initial.json --publish`.
