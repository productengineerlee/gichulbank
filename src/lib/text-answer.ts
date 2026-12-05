// 주관식(단답형·빈칸형) 답안 형식과 채점. 서버(채점)와 브라우저(입력칸) 양쪽에서 쓴다.
//
// 빈칸이 여러 개인 문항
//   questions.answer_format_hint = "blanks:ㄱ|ㄴ|ㄷ"           입력칸 이름(빈칸 기호) 목록
//   answer_keys.accepted_values  = ["ㄱ=내적|internal|내부", "ㄴ=외적|external|외부"]
//                                  빈칸마다 "기호=인정답안|인정답안…" 한 줄
//                                  "@unordered" 가 있으면 빈칸 순서와 상관없이 짝이 맞으면 정답
//   answer_keys.correct_value    = "ㄱ: 내적, ㄴ: 외적"        화면에 보여 줄 대표 정답
//   attempt_answers.answer_text  = '{"ㄱ":"내적","ㄴ":"외적"}'  수험자 답안(JSON)
// 서술형 문항은 answer_format_hint = "essay" 로 여러 줄 입력칸을 보여 준다(보통 "@selfcheck" 과 함께 쓴다).
// 빈칸이 하나인 문항은 hint 없이 기존 방식대로 correct_value + accepted_values(동의어) 로 채점한다.
//
// accepted_values 에 넣는 표시 기호
//   "@partial"   빈칸형을 칸별 부분 점수로 채점(맞은 칸 수 ÷ 전체 칸 수 × 배점). 없으면 모든 칸이 맞아야 점수
//   "@selfcheck" 서술형처럼 자동 채점하지 않는 문항: 모범답안만 보여 주고 점수·오답노트에서 뺀다

const BLANKS_PREFIX = "blanks:";
const ESSAY_HINT = "essay";
const UNORDERED = "@unordered";
const PARTIAL = "@partial";
const SELF_CHECK = "@selfcheck";

/** 자동 채점하지 않고 모범답안만 보여 주는 문항인지 */
export function isSelfCheck(acceptedValues: string[] | null | undefined) {
  return Boolean(acceptedValues?.includes(SELF_CHECK));
}

/** 칸별 부분 점수 문항인지 */
export function isPartialBlank(acceptedValues: string[] | null | undefined) {
  return Boolean(acceptedValues?.includes(PARTIAL));
}

/** 빈칸형 문항이면 빈칸 기호 목록, 아니면 null */
export function parseBlankLabels(hint: string | null | undefined): string[] | null {
  if (!hint?.startsWith(BLANKS_PREFIX)) return null;
  const labels = hint.slice(BLANKS_PREFIX.length).split("|").map((label) => label.trim()).filter(Boolean);
  return labels.length > 1 ? labels : null;
}

/** 여러 줄로 답을 쓰는 서술형 문항인지 */
export function isEssayHint(hint: string | null | undefined) {
  return hint?.trim() === ESSAY_HINT;
}

/** answer_format_hint 를 사람에게 보여 줄 안내문으로 바꾼다(빈칸·서술형 정의는 안내문이 아니다). */
export function visibleFormatHint(hint: string | null | undefined) {
  return hint && !hint.startsWith(BLANKS_PREFIX) && !isEssayHint(hint) ? hint : null;
}

/** 입력칸 이름: 기호(ㄱ·ㄴ)는 그대로, 숫자는 "빈칸 1" */
export function blankDisplayName(label: string) {
  return /^\d+$/.test(label) ? `빈칸 ${label}` : label;
}

export function encodeBlankAnswer(values: Record<string, string>) {
  return Object.values(values).some((value) => value.trim()) ? JSON.stringify(values) : "";
}

export function decodeBlankAnswer(text: string | null | undefined): Record<string, string> | null {
  if (!text?.startsWith("{")) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return Object.fromEntries(Object.entries(parsed).map(([key, value]) => [key, typeof value === "string" ? value : ""]));
  } catch {
    return null;
  }
}

/** 저장된 답안을 화면용 문자열로: 빈칸형은 "ㄱ: 내적, ㄴ: 외적" */
export function formatTextAnswer(text: string | null | undefined) {
  const values = decodeBlankAnswer(text);
  if (!values) return text ?? "";
  const parts = Object.entries(values).filter(([, value]) => value.trim()).map(([label, value]) => `${blankDisplayName(label)}: ${value.trim()}`);
  return parts.join(", ");
}

/** 띄어쓰기·쉼표·대소문자·아래첨자·대시 모양 차이는 무시한다. */
export function normalizeAnswer(value: string, caseSensitive = false) {
  const normalized = value
    .normalize("NFC")
    .replace(/[₀-₉]/g, (digit) => String(digit.charCodeAt(0) - 0x2080))
    .replace(/[‐‑‒–—−]/g, "-")
    .trim()
    .replace(/[.。]+$/, "")
    .replace(/,/g, "")
    .replace(/\s+/g, "");
  return caseSensitive ? normalized : normalized.toLowerCase();
}

/** 숫자 뒤에 붙인 단위(원·kg·㎡·마리 등)를 뗀다. 숫자가 아닌 답은 그대로 둔다. "12k"(천 단위)는 건드리지 않는다. */
export function stripNumberUnit(value: string) {
  const match = value.trim().match(/^([-+]?[\d,]+(?:\.\d+)?)\s*(?:[가-힣]+|kg|㎏|㎡|m²|m2|g\/㎡|g\/m²|g|ha|km|㎞|cm|㎝|mm|㎜|m|%|L|ℓ)$/);
  return match ? match[1] : value;
}

type BlankKey = { slots: { label: string; accepted: string[] }[]; unordered: boolean };

export function parseBlankKey(acceptedValues: string[]): BlankKey | null {
  const slots = acceptedValues.filter((value) => value.includes("=") && value !== UNORDERED).map((value) => {
    const index = value.indexOf("=");
    return { label: value.slice(0, index).trim(), accepted: value.slice(index + 1).split("|").map((item) => item.trim()).filter(Boolean) };
  });
  return slots.length ? { slots, unordered: acceptedValues.includes(UNORDERED) } : null;
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, index) => permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest]));
}

/** 빈칸형 답안에서 맞은 칸 수와 전체 칸 수. 순서 무관(@unordered)이면 가장 많이 맞는 짝으로 센다. */
export function countBlankMatches(userText: string, acceptedValues: string[], caseSensitive = false) {
  const key = parseBlankKey(acceptedValues);
  if (!key) return { matched: 0, total: 0 };
  const values = decodeBlankAnswer(userText);
  if (!values) return { matched: 0, total: key.slots.length };
  const same = (a: string, b: string) => normalizeAnswer(a, caseSensitive) === normalizeAnswer(b, caseSensitive)
    || normalizeAnswer(stripNumberUnit(a), caseSensitive) === normalizeAnswer(stripNumberUnit(b), caseSensitive);
  const matches = (user: string, accepted: string[]) => Boolean(user.trim()) && accepted.some((item) => same(item, user));
  if (!key.unordered) return { matched: key.slots.filter((slot) => matches(values[slot.label] ?? "", slot.accepted)).length, total: key.slots.length };
  const answers = key.slots.map((slot) => values[slot.label] ?? "");
  const best = Math.max(...permutations(key.slots).map((order) => order.filter((slot, index) => matches(answers[index], slot.accepted)).length));
  return { matched: best, total: key.slots.length };
}

/** 빈칸형 답안 채점: 모든 빈칸이 맞아야 정답 */
export function gradeBlankAnswer(userText: string, acceptedValues: string[], caseSensitive = false) {
  const { matched, total } = countBlankMatches(userText, acceptedValues, caseSensitive);
  return total > 0 && matched === total;
}

/** 빈칸이 하나인 주관식: 대표 정답 또는 동의어 중 하나와 같으면 정답 */
export function gradeShortAnswer(userText: string, correctValue: string | null, acceptedValues: string[], caseSensitive = false) {
  const user = normalizeAnswer(userText, caseSensitive);
  return Boolean(user) && [correctValue ?? "", ...acceptedValues].filter(Boolean).some((value) => normalizeAnswer(value, caseSensitive) === user);
}
