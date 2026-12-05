# 11회(2025) 1차: parse_la.py 결과(q.json)를 손보아 data/loss-assessor/11.json을 만든다.
# 사용: python -I scripts/loss-assessor/fixes_11.py <q.json> data/loss-assessor/11.json
# 11회 문제지는 쪽 맨 위부터 문항이 시작하므로 extract_la.py에 본문 시작 y 38을 준다.
import json, sys

src, out = sys.argv[1], sys.argv[2]
qs = json.load(open(src, encoding="utf-8"))

# 줄바꿈 자리에서 낱말이 갈라져 띄어진 곳(문항번호: [(틀린 글, 바른 글), …])
JOIN = {
    3: [("증권 내용의", "증권내용의")],
    4: [("아니 하는", "아니하는")],
    5: [("중개 하는", "중개하는"), ("보험계약자로 부터", "보험계약자로부터")],
    6: [("과실 이 없는", "과실이 없는"), ("보험 계약자는", "보험계약자는")],
    12: [("지급 하여야", "지급하여야")],
    13: [("보험 료청구권", "보험료청구권")],
    15: [("안 때 까지", "안 때까지")],
    16: [("보험가액 으로", "보험가액으로")],
    17: [("화재보 험계약", "화재보험계약"), ("보험 기간은", "보험기간은")],
    19: [("통지하여 야", "통지하여야")],
    22: [("것으 로", "것으로")],
    23: [("보험 목적에", "보험목적에"), ("포 함된", "포함된")],
    24: [("체결 할", "체결할"), ("기재 하면", "기재하면")],
    26: [("수립ㆍ 시행", "수립ㆍ시행"), ("지방자치 단체", "지방자치단체")],
    27: [("호선(互選) 한다", "호선(互選)한다")],
    28: [("교육 한", "교육한"), ("관련학 을", "관련학을")],
    29: [("전용계좌 로", "전용계좌로"), ("보험 금수급전용계좌에", "보험금수급전용계좌에"), ("재해 보험계약", "재해보험계약")],
    30: [("재해 보험사업의", "재해보험사업의")],
    32: [("조수해 (鳥獸害)", "조수해(鳥獸害)")],
    33: [("보험 목적물", "보험목적물")],
    34: [("농업정책보험 금융원", "농업정책보험금융원")],
    35: [("｢보험업법｣\n제95조", "｢보험업법｣ 제95조")],
    36: [("설명 으로", "설명으로")],
    38: [("손해평가 인증", "손해평가인증"), ("적정 규 모", "적정 규모")],
    43: [("교차 손해평가", "교차손해평가"), ("손해평 가가", "손해평가가")],
    45: [("보 험가입금액", "보험가입금액")],
    46: [("조건 으로", "조건으로")],
    49: [("( ) 년이", "( )년이"), ("검 토하여", "검토하여")],
    50: [("보험목적 물의", "보험목적물의"), ("재해 보험사업자가", "재해보험사업자가")],
    75: [("때문 에", "때문에")],
}

# 표 문항: 표는 그림으로 붙이고 지문에서는 깨진 표 글자를 뺀다
STEM = {
    47: "농업재해보험 손해평가요령 “[별표 1] 농작물의 보험금 산정”의 일부이다. ( )에 들어갈 내용으로 옳은 것은?",
    48: "농업재해보험 손해평가요령 “[별표 2] 농작물의 품목별ㆍ재해별ㆍ시기별 손해수량 조사방법”의 일부이다. ( )에 들어갈 내용으로 옳은 것은?\n\n2. 적과전종합위험방식 상품(사과, 배, 단감, 떫은감)",
    63: "인경으로 번식하는 작물을 모두 고른 것은?\n\n:::box\nㄱ. 백합\nㄴ. 마늘\nㄷ. 칸나\nㄹ. 감자\n:::",
    73: "다음 두 가지 온실 냉방법의 냉각 원리는?\n\n:::box\nㄱ. 팬앤드패드(fan & pad) 방법\nㄴ. 팬앤드포그(fan & fog) 방법\n:::",
}
IMAGE = {47, 48}

# 2단 보기에서 칸 안 줄바꿈으로 갈라진 보기
CHOICES = {
    43: ["ㄱ: 손해평가사, ㄴ: 1", "ㄱ: 손해평가사, ㄴ: 2", "ㄱ: 지역손해평가인, ㄴ: 1", "ㄱ: 지역손해평가인, ㄴ: 2"],
    73: ["ㄱ: 응축냉각, ㄴ: 기화냉각", "ㄱ: 기화냉각, ㄴ: 응축냉각", "ㄱ: 응축냉각, ㄴ: 응축냉각", "ㄱ: 기화냉각, ㄴ: 기화냉각"],
    74: ["ㄱ: 골조율, ㄴ: 산란율", "ㄱ: 골조율, ㄴ: 투광률", "ㄱ: 투광률, ㄴ: 골조율", "ㄱ: 투광률, ㄴ: 산란율"],
    75: ["ㄱ: 청색광, ㄴ: 왜화", "ㄱ: 원적색광, ㄴ: 도장", "ㄱ: 청색광, ㄴ: 도장", "ㄱ: 원적색광, ㄴ: 왜화"],
}
# 보기 줄에서 떨어져 나와 지문에 붙은 조각(43·74·75번 "ㄴ: …" 줄)
STRAY_STEMS = {43, 74, 75}

result = {}
for key in sorted(qs, key=int):
    q = qs[key]
    n = q["number"]
    stem = q["stem"]
    if n in STRAY_STEMS:
        head, _, rest = stem.partition("\n\n")
        box = rest[rest.index(":::box"):]
        stem = head + "\n\n" + box
    stem = STEM.get(n, stem)
    choices = q["choices"]
    if n in CHOICES:
        choices = [{"label": i + 1, "content": c} for i, c in enumerate(CHOICES[n])]
    for wrong, right in JOIN.get(n, []):
        hits = stem.count(wrong) + sum(c["content"].count(wrong) for c in choices)
        if hits != 1:
            raise SystemExit(f"{n}번: '{wrong}' {hits}곳")
        stem = stem.replace(wrong, right)
        for c in choices:
            c["content"] = c["content"].replace(wrong, right)
    item = {
        "gyosi": 1, "gyosiNumber": n, "subject": q["subject"], "page": q["page"], "stem": stem,
        "choices": choices, "answer": q["answer"],
        **({"acceptedAnswers": q["acceptedAnswers"]} if "acceptedAnswers" in q else {}),
        "tag": q["tag"],
    }
    if n in IMAGE:
        item["image"] = True
    if len(choices) != 4:
        raise SystemExit(f"{n}번: 보기 {len(choices)}개")
    result[str(n)] = item

json.dump(result, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("written", len(result))
