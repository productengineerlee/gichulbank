# 검수한 문항 텍스트(text_{회}_1.txt, text_{회}_2.txt) + 정답 → data/housing-manager/{회}-1.json, {회}-2.json
# 사용: python -I build_from_text.py <회차>
#   텍스트 형식: "## 번호" 줄 → 지문(여러 줄, :::box / 마크다운 표 가능) → "① …" ~ "⑤ …" 보기 줄(주관식은 보기 없음).
#   28회부터 이 방식: 1차는 parse_hm.py 초안을, 2차는 OCR 초안(ocr_rows_hm.py)을 텍스트로 옮겨 쪽 이미지와 대조해 고쳤다.
#   정답·주관식 답·그림 문항은 아래 ROUNDS에 회차별로 적는다.
import sys, json, re, os

ROUNDS = {
    27: {
        "ans_1": "52413 23211 53145 34512 24551 41435 32123 55412 51433 43255 35121 23142 13431 24235 41145 25523",
        "ans_min": "23113 55323 21213 33423 41125 24252 44254 45154",
        "ans_2": "34135 23154 25113 24455 2113 45234 55123 11233 13425 5144",
        "subj": {
            49: {"ㄱ": "50"}, 50: {"ㄱ": "14", "ㄴ": "7"}, 51: {"ㄱ": "4", "ㄴ": "3", "ㄷ": "5"},
            52: {"ㄱ": "1", "ㄴ": "금고", "ㄷ": "자격정지"}, 53: {"ㄱ": "총공급면적", "ㄴ": "12"}, 54: {"ㄱ": "25"},
            55: {"ㄱ": "위반면적", "ㄴ": "100"}, 56: {"ㄱ": "부속"}, 57: {"ㄱ": "6"}, 58: {"ㄱ": "50"},
            59: {"ㄱ": "관리주체", "ㄴ": "15"}, 60: {"ㄱ": "11", "ㄴ": "9"}, 61: {"ㄱ": "특정소방대상물"},
            62: {"ㄱ": "안전", "ㄴ": "정기"}, 63: {"ㄱ": "개폐소", "ㄴ": "5"}, 64: {"ㄱ": "30", "ㄴ": "정비사업조합"},
            65: {"ㄱ": "500", "ㄴ": "3", "ㄷ": "30"}, 66: {"ㄱ": "임대사업자"}, 67: {"ㄱ": "3", "ㄴ": "1"},
            68: {"ㄱ": "14", "ㄴ": "관리규약"}, 69: {"ㄱ": "5"}, 70: {"ㄱ": "근로기준법", "ㄴ": "최저임금위원회"},
            71: {"ㄱ": "7", "ㄴ": "30"}, 72: {"ㄱ": "현행범"}, 73: {"ㄱ": "1.5", "ㄴ": "90"}, 74: {"ㄱ": "15"},
            75: {"ㄱ": "50", "ㄴ": "30"}, 76: {"ㄱ": "수소에너지"}, 77: {"ㄱ": "2.6", "ㄴ": "0.6", "ㄷ": "90"},
            78: {"ㄱ": "회생제동장치"}, 79: {"ㄱ": "50", "ㄴ": "2"}, 80: {"ㄱ": "2", "ㄴ": "1.6"},
        },
        "also": {
            # 53번은 공단이 ㄱ·ㄴ을 바꿔 쓴 답(ㄱ 12, ㄴ 총공급면적)도 정답으로 인정했다
            (53, "ㄱ"): ["12"], (53, "ㄴ"): ["총공급면적"],
            (49, "ㄱ"): ["50퍼센트", "50%"], (54, "ㄱ"): ["25"], (56, "ㄱ"): ["부속구조물"], (57, "ㄱ"): ["6개월"],
            (58, "ㄱ"): ["50퍼센트", "50%"], (69, "ㄱ"): ["5년"], (72, "ㄱ"): ["현행범인"], (74, "ㄱ"): ["15센티미터", "15cm"],
            (61, "ㄱ"): [], (66, "ㄱ"): [], (76, "ㄱ"): [], (78, "ㄱ"): ["회생 제동장치"],
            (70, "ㄴ"): ["최저임금 위원회"], (64, "ㄴ"): ["정비사업 조합"],
        },
        "images_1": [],
    },
    28: {
        # 공단 최종정답(1차 1교시 1~80, 2교시 민법 1~40, 2차 객관식 1~48)
        "ans_1": "52112 55542 33454 14113 22232 31451 53135 43242 21435 32142 21513 24445 34324 13112 24545 55341",
        "ans_min": "35242 45543 51342 54123 13435 24512 14421 13253",
        "ans_2": "32541 13551 25441 42343 1352 23514 43534 21154 35324 1352",
        # 2차 주관식 최종정답
        "subj": {
            49: {"ㄱ": "주택단지", "ㄴ": "사용검사"}, 50: {"ㄱ": "3"}, 51: {"ㄱ": "리모델링주택조합", "ㄴ": "시공자", "ㄷ": "권리변동계획"},
            52: {"ㄱ": "주택관리업자", "ㄴ": "경쟁", "ㄷ": "수의"}, 53: {"ㄱ": "4"}, 54: {"ㄱ": "1", "ㄴ": "입주자대표회의"},
            55: {"ㄱ": "내화", "ㄴ": "3"}, 56: {"ㄱ": "2", "ㄴ": "5"}, 57: {"ㄱ": "처마"}, 58: {"ㄱ": "50"}, 59: {"ㄱ": "주거용"},
            60: {"ㄱ": "관리주체", "ㄴ": "시공자"}, 61: {"ㄱ": "화재예방안전진단"}, 62: {"ㄱ": "1", "ㄴ": "승강기안전종합정보망"},
            63: {"ㄱ": "전기신사업", "ㄴ": "보편적"}, 64: {"ㄱ": "3", "ㄴ": "100"},
            65: {"ㄱ": "혼합주택단지"}, 66: {"ㄱ": "소유자", "ㄴ": "5", "ㄷ": "3"}, 67: {"ㄱ": "10"},
            68: {"ㄱ": "주택관리사단체", "ㄴ": "국토교통부장관"}, 69: {"ㄱ": "지원기구"}, 70: {"ㄱ": "1", "ㄴ": "15"},
            71: {"ㄱ": "특별수선충당금", "ㄴ": "관리사무소"}, 72: {"ㄱ": "6", "ㄴ": "2"}, 73: {"ㄱ": "감압", "ㄴ": "5"},
            74: {"ㄱ": "50", "ㄴ": "25"}, 75: {"ㄱ": "20"}, 76: {"ㄱ": "태양", "ㄴ": "풍력", "ㄷ": "바이오"}, 77: {"ㄱ": "0.01"},
            78: {"ㄱ": "저압", "ㄴ": "1"}, 79: {"ㄱ": "50", "ㄴ": "200"}, 80: {"ㄱ": "2"},
        },
        # 같은 뜻으로 인정할 답. 빈칸 하나짜리는 채점에서 단위를 떼지 않으므로 단위를 붙인 답도 넣는다
        "also": {
            (50, "ㄱ"): ["3년"], (53, "ㄱ"): ["4시간"], (58, "ㄱ"): ["50퍼센트", "50%"], (67, "ㄱ"): ["10분의 1"],
            (75, "ㄱ"): ["20미터", "20m"], (77, "ㄱ"): ["0.01mg/L"], (80, "ㄱ"): ["2m²", "2제곱미터", "2㎡"],
            (57, "ㄱ"): ["처마높이"], (59, "ㄱ"): ["주거용도"], (61, "ㄱ"): [], (65, "ㄱ"): [], (69, "ㄱ"): ["지원 기구"],
            (62, "ㄴ"): ["승강기 안전종합정보망", "승강기안전종합 정보망"], (63, "ㄴ"): ["보편"], (76, "ㄴ"): ["풍력에너지"],
            (68, "ㄱ"): ["주택관리사 단체"], (68, "ㄴ"): ["국토교통부 장관"], (71, "ㄴ"): ["관리 사무소"],
            (51, "ㄱ"): ["리모델링 주택조합"], (51, "ㄷ"): ["권리 변동계획"], (73, "ㄱ"): ["감압밸브"],
        },
        "images_1": [46, 48, 64, 69, 77],
    },
}
SUBJECTS_1 = [(1, 40, "회계원리"), (41, 80, "공동주택시설개론"), (81, 120, "민법")]
SUBJECTS_2 = [(1, 24, "주택관리관계법규"), (25, 48, "공동주택관리실무"), (49, 64, "주택관리관계법규"), (65, 80, "공동주택관리실무")]
MARKS = "①②③④⑤"


def parse(path):
    qs = {}
    for block in re.split(r"(?m)^(?=## \d+)", open(path, encoding="utf-8").read()):
        m = re.match(r"## (\d+)[^\n]*\n", block)
        if not m:
            continue
        n = int(m.group(1))
        stem, choices, in_box = [], [], False
        for line in block[m.end():].rstrip().split("\n"):
            if line.startswith(":::"):
                in_box = line.strip() == ":::box"
            if not in_box and not line.startswith(":::") and line[:1] in MARKS and line[1:2] == " ":
                choices.append({"label": MARKS.index(line[0]) + 1, "content": line[2:].strip()})
            elif choices:
                raise SystemExit(f"{path} {n}번: 보기 뒤에 지문 줄이 있습니다 → {line[:30]}")
            else:
                stem.append(line)
        text = "\n".join(stem).strip()
        if "[검토]" in block.split("\n")[0]:
            raise SystemExit(f"{path} {n}번: 검토 표시가 남아 있습니다")
        if re.search(r"[㉦㉩]|\b1-|二", text + "".join(c["content"] for c in choices)):
            raise SystemExit(f"{path} {n}번: OCR 잔여 글자가 있습니다")
        qs[n] = {"stem": text, "choices": choices}
    return qs


def digits(s):
    d = "".join(s.split())
    return [int(c) for c in d]


round_no = int(sys.argv[1])
cfg = ROUNDS[round_no]
here = os.path.dirname(os.path.abspath(__file__))
out_dir = os.path.join(here, "..", "..", "data", "housing-manager")
t1 = parse(os.path.join(here, f"text_{round_no}_1.txt"))
t2 = parse(os.path.join(here, f"text_{round_no}_2.txt"))
ans1, ans_min, ans2 = digits(cfg["ans_1"]), digits(cfg["ans_min"]), digits(cfg["ans_2"])
assert len(ans1) == 80 and len(ans_min) == 40 and len(ans2) == 48, (len(ans1), len(ans_min), len(ans2))
assert sorted(t1) == list(range(1, 121)) and sorted(t2) == list(range(1, 81))

first = {}
for n in range(1, 121):
    q = t1[n]
    gyosi, gn = (1, n) if n <= 80 else (2, n - 80)
    answer = ans1[n - 1] if n <= 80 else ans_min[n - 81]
    if [c["label"] for c in q["choices"]] != [1, 2, 3, 4, 5]:
        raise SystemExit(f"1차 {n}번 보기 이상: {len(q['choices'])}개")
    subject = next(s for a, b, s in SUBJECTS_1 if a <= n <= b)
    first[n] = {"gyosi": gyosi, "gyosiNumber": gn, "number": n, "stem": q["stem"], "choices": q["choices"], "answer": answer,
                "subject": subject, "tag": subject, **({"image": True} if n in cfg["images_1"] else {})}

second = {}
for n in range(1, 81):
    q = t2[n]
    subject = next(s for a, b, s in SUBJECTS_2 if a <= n <= b)
    item = {"number": n, "subject": subject, "tag": subject, "stem": q["stem"]}
    if n <= 48:
        if [c["label"] for c in q["choices"]] != [1, 2, 3, 4, 5]:
            raise SystemExit(f"2차 {n}번 보기 이상: {len(q['choices'])}개")
        item.update(type="choice", choices=q["choices"], answer=ans2[n - 1])
    else:
        if q["choices"]:
            raise SystemExit(f"2차 {n}번: 주관식인데 보기가 있습니다")
        blanks = cfg["subj"][n]
        labels = list(blanks)
        for label in labels:
            if f"( {label} )" not in q["stem"]:
                raise SystemExit(f"2차 {n}번: 지문에 ( {label} ) 없음")
        item.update(type="text", choices=[], correct=", ".join(f"{k}: {v}" for k, v in blanks.items()) if len(labels) > 1 else blanks["ㄱ"])
        if len(labels) > 1:
            item["blanks"] = labels
            item["accepted"] = [f"{k}=" + "|".join([v, *cfg["also"].get((n, k), [])]) for k, v in blanks.items()] + ["@partial"]
        else:
            item["accepted"] = cfg["also"].get((n, "ㄱ"), [])
    second[n] = item

json.dump({str(k): v for k, v in first.items()}, open(os.path.join(out_dir, f"{round_no}-1.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
json.dump({str(k): v for k, v in second.items()}, open(os.path.join(out_dir, f"{round_no}-2.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
spread = [sum(1 for q in first.values() if q["answer"] == a) for a in range(1, 6)]
spread2 = [sum(1 for q in second.values() if q.get("answer") == a) for a in range(1, 6)]
print(f"{round_no}회 1차 {len(first)}문항 정답분포 {spread} | 2차 {len(second)}문항(주관식 {sum(1 for q in second.values() if q['type'] == 'text')}) 정답분포 {spread2}")
