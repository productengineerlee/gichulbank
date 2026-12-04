/**
 * 회차 제목에서 자격증 이름과 군더더기를 빼 짧게 만든다.
 * "제79회 한국사능력검정시험 심화 기출문제" → "79회 심화"
 * "2025년 제36회 공인중개사 1차 기출문제" → "2025년 36회 1차"
 * "정보처리기사 필기 예상문제 제1회" → "예상문제 1회"
 */
export function shortExamTitle(title: string, certName: string) {
  const short = title.replace(certName, "").replace(/기출문제|필기/g, "").replace(/제\s*(\d+)\s*회/g, "$1회").replace(/\s+/g, " ").trim();
  return short || title;
}
