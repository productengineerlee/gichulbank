# 주택관리사보 기출 추가 작업 안내

새 대화에서 다음 회차(26회 등)를 이어서 작업할 때 이 문서부터 읽는다.

## 지금 상태 (2026-12-11)

| 시험 | slug | 상태 |
|---|---|---|
| 29회(2026) 1차 120문항·150분 | `housing-manager-29` | 공개 |
| 29회(2026) 2차 80문항·100분 | `housing-manager-29-2` | 공개 |
| 28회(2025) 1차 120문항·150분 | `housing-manager-28` | 공개 |
| 28회(2025) 2차 80문항·100분 | `housing-manager-28-2` | 공개 |
| 27회(2024) 1차 120문항·150분 | `housing-manager-27` | 공개 |
| 27회(2024) 2차 80문항·100분 | `housing-manager-27-2` | 공개 |
| 26회·25회 | — | 2차 문제지만 있음(`license_all/주택관리사/` 바로 아래 PDF). 1차 문제지·정답 원본이 없어 보류 |

원본 PDF는 `license_all/주택관리사/`에 회차별 폴더로 있다. 25·26회는 2차 문제지만 있어 정답 PDF를 따로 구해야 한다.

## 시험 구성

- 자격증 code `housing-manager`, 이름 "주택관리사보", 분류는 부동산(`src/lib/cert-categories.ts`, 공인중개사 다음).
- **1차** 120문항(2.5점, 총점 300, 합격 180): 1교시 1~40 회계원리, 41~80 공동주택시설개론, 2교시 81~120 민법. 과목 만점 100, 과락 40.
- **2차** 80문항(2.5점, 총점 200, 합격 120): 주택관리관계법규 1~24·49~64, 공동주택관리실무 25~48·65~80. 1~48 객관식, 49~80 주관식 빈칸(kind mixed).
  - 주관식은 빈칸별 부분점수 `@partial`(칸 수 비례. 공단 배점과 조금 다를 수 있다). 빈칸이 하나인 문항은 채점에서 단위를 떼지 않으므로 단위 붙인 답도 accepted에 넣는다.
- 정답은 공단 최종정답 PDF가 기준이다. 29회 1차 정답 PDF는 이미지라 쪽을 렌더링해 눈으로 읽었다.

## 작업 순서

28회부터는 **문항 텍스트 파일 방식**을 쓴다(아래 '텍스트 파일 방식'). 29회의 `fixes_29.py` 방식(JSON 초안 + 파이썬 손질)보다 검수·수정이 쉽다. 아래 1~4는 29회 때 순서이고, 5~7은 공통이다.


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

## 텍스트 파일 방식 (28회·27회)

1. 1차(텍스트 층 있음): 위 1·2단계로 `q_r1.json`·`q_r2.json` 초안을 만든 뒤 `text_{회}_1.txt`로 옮긴다.
2. 2차 문제지에 텍스트 층이 없으면(28회는 글자가 전부 도형) 쪽을 220dpi PNG(`p2_NN.png`)로 렌더링하고
   - `powershell -File scripts/housing-manager/ocr_hm.ps1 -Dir <쪽 폴더> -Out ocr.txt`
   - `python -I scripts/housing-manager/ocr_rows_hm.py ocr.txt q_r3.json <말뭉치…>` → `text_{회}_2.txt`로 옮긴다.
   - OCR은 ㄱ·ㄴ·ㄷ을 기/L/드로, ①~⑤를 ㉦·2로 읽고, 두 줄 박스와 '회의의'의 '의'를 자주 빠뜨린다. 주관식은 사실상 쪽 이미지를 보고 다시 써야 한다.
3. 텍스트 형식: `## 번호` → 지문(여러 줄, `:::box`·마크다운 표 가능) → `① …`~`⑤ …` 보기 줄. 1차 민법은 81~120번. 박스 안의 `①` 줄은 지문으로 본다.
   - 27회 2차는 텍스트 층이 있어 OCR 없이 1차와 같은 방법으로 뽑았다. 다만 주관식 문두가 줄바꿈에서 잘리므로(`( )에 들어갈` 뒤가 빠짐) PDF 텍스트에서 `쓰시오.`까지 다시 뽑아 채웠다.
4. 정답·주관식 답·인정 답안·그림 문항은 `build_from_text.py`의 `ROUNDS`에 회차별로 적고 `python -I scripts/housing-manager/build_from_text.py {회}` → `data/housing-manager/{회}-1.json`, `{회}-2.json`. 보기 수, 빈칸 기호, OCR 잔여 글자를 검사한다.

## 27회 해설에서 원문 확인 못 한 곳 (FLAGS)

- 1차 44번 방습자재 분류, 45번 ③ 견본 크기, 59번 ④ 거멀접기 방향(표준시방서), 95번 ㄹ 대물변제예약 불균형 판단 시점(판례)
- 2차 15번(시행령 제6조 각 호별 완화 조문), 18번 ②(최초 정밀안전점검 기한), 27번(변경신고 수리 통지 기한), 39번(수선주기 연수), 48번(결과보고서 포함 사항)
- 2차 53번은 공단이 ㄱ·ㄴ을 바꿔 쓴 답(ㄱ 12, ㄴ 총공급면적)도 인정해, 두 칸 모두 두 답을 받도록 했다

## 28회 해설에서 원문 확인 못 한 곳 (FLAGS)

- 1차 54번 ① 수장용 집성재 허용치, 77번 ①·③ 배선 기호(KS C 0301), 80번 승강기 결함 구분
- 2차 1번 ⑤, 2번 ③·④, 16번 ③, 17번 ②(세대수 한정 여부), 18번 ③, 21번 ②·③, 25번 ②(별표 3), 26번 기간

## 29회 해설에서 원문 확인 못 한 곳 (FLAGS)

- 1차 56번 ④가 틀린 이유(표준시방서), 69번 ② 복층형 설치 제외 대상(NFTC 608)
- 2차 7번(60명/5명), 16번(14일·합산), 39번 급탕탱크 15년(장기수선계획 수립기준 별표)

## 마무리 순서

공개 → 커밋 → 푸시 여부를 버튼으로 묻기 → 공지 초안(`data/notices/2026-12-initial.json`에 추가)을 보여 주고 승인을 받은 뒤 `node --env-file=.env.local scripts/seed_notices.mjs data/notices/2026-12-initial.json --publish`.
