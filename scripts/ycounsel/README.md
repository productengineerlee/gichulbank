# 청소년상담사 회차 추가 순서

원본: `license_all/청소년상담사/<연도> 제<회>회 청소년상담사/` (급별 1·2교시 시험지 PDF + 최종정답 PDF)
24회(2025)가 이 순서로 등록되어 있다. 작업 파일은 임시 폴더(<작업폴더>)에 두고, 프로젝트에는 결과만 남긴다.
모든 명령은 프로젝트 폴더(`E:/Projects/gichulbank`)에서 실행한다. 파이썬은 `-I`, PDF 처리는 PyMuPDF(fitz).

## 1. 문항 추출
1. 교시별 파싱: `python -I scripts/ycounsel/parse_exam.py <pdf> <교시> <작업폴더>/out/g<급>-<교시>.json`
   (2·3급처럼 표로 잡힌 영역이 모두 이중 테두리 박스면 `TAB=box` 를 붙인다.) 경고로 나온 표(TABLE)는 손으로 마크다운 표로 옮긴다.
2. 줄바꿈 이음 정리: `python -I scripts/ycounsel/spaced.py <pdf> <작업폴더>/raw/<급>-<교시>.txt` 로 낱말 목록을 만들고
   `python -I scripts/ycounsel/resolve_wraps.py <작업폴더>/overrides.txt <작업폴더>/res <작업폴더>/raw/*.txt -- <작업폴더>/out/*.json`
   → `<작업폴더>/res/wrap_report.txt` 에서 애매한 이음을 확인하고 overrides.txt 에 `가족경|계, join` 식으로 적어 다시 실행.
3. 정답: 최종정답 PDF를 보고 `<작업폴더>/keys.txt` 에 `1-1 3 2 5 ...` 처럼 "급-교시" 뒤 문항 순서대로 적는다.
   정답표를 이미지로 뽑아 `python -I scripts/ycounsel/verify_keys.py <작업폴더>/keys.txt 1-1=<이미지.png> ...` 로 옮겨 적은 답을 대조한다.
   복수정답·전항정답은 최종정답 표의 비고를 반드시 확인한다.
4. 보정표 `scripts/ycounsel/fixes_<회>.py` (형식은 `fixes_24.py`): 수식·표 문항 지문(FIX), 보기(CHOICE_FIX), 깨진 글자 치환(REPL),
   복수정답(MULTI), 그래프·그림이라 이미지가 필요한 문항(IMAGES → `data/ycounsel/images/` 에 크롭).
5. 합치기: `python -I scripts/ycounsel/build_round.py <회> <작업폴더>` → `data/ycounsel/{급}-{회}-{교시}.json`
   과목명·선택 여부는 시험지 머리줄 "제N과목(필수|선택) : 과목명"에서 읽는다. 과목명이 24회와 다르면
   `seed_ycounsel.mjs` 의 SUBJECT_CODES 에 추가한다.

## 2. 숨김 등록과 채점 검사
- `node scripts/seed_ycounsel.mjs --round <회> --dry-run` → 이상 없으면 `--dry-run` 빼고 실행. 새 회차는 `status=draft`(숨김)로 들어간다.
- 개발 서버(127.0.0.1:3000)를 띄운 뒤 `node scripts/test_ycounsel_attempt_flow.mjs --round <회>` (숨김 회차는 검사 동안만 임시 공개).

## 3. 해설
- 문항 보기: `python -I scripts/ycounsel/dump.py <급> <회> <from> <to>` (1·2교시 합친 번호, 정답 표시)
- 원고: `<작업폴더>/expl/ycounsel<급>-<회>/001.txt` 등에 `@번호` 블록. 첫 줄 "정답 ⓧ"는 쓰지 않는다(자동).
  규칙: 첫 줄은 정답 근거, 이어서 ①~⑤ 각각 한 줄(ㄱㄴㄷ형은 ㄱ.~ 줄 뒤 "따라서 ... ⓧ가 정답이다"), 마크다운 금지, 40자 이상.
  법령 문항은 law.go.kr 현행 조문과 대조하고, 시험 당시 "여성가족부"는 "출제 당시 여성가족부, 현 성평등가족부"로 쓴다.
  확인이 필요한 문항은 블록 안에 `??메모` 줄을 넣으면 flags 로 빠진다.
- `node scripts/ycounsel/build_expl.mjs ycounsel<급>-<회> <원고폴더>` → `node scripts/apply_explanations.mjs ycounsel<급>-<회>`
  오류·경고 0이 될 때까지 고친 뒤 `--apply`.

## 4. 공개
사용자 승인 후 `node scripts/seed_ycounsel.mjs --round <회> --activate`, 공지 초안(seed_notices.mjs) 승인 후 게시, 커밋·푸시.
