// "이 문제 개선요청" 링크. 문항 id 를 알면 id 로, 모르면 회차 slug + 문항 번호로 가리킨다.
// 서버·클라이언트 어디서나 쓸 수 있도록 순수 함수로 둔다.
export const REQUEST_TYPES = [
  { value: "answer", label: "정답 오류" },
  { value: "explanation", label: "해설 오류" },
  { value: "content", label: "문제·이미지 오류" },
  { value: "other", label: "기타" },
] as const;

export type RequestType = (typeof REQUEST_TYPES)[number]["value"];

export const requestTypeLabel = (value: string | null | undefined) => REQUEST_TYPES.find((type) => type.value === value)?.label ?? null;

export function questionReportHref(target: { questionId: string } | { slug: string; number: number }) {
  const params = new URLSearchParams();
  if ("questionId" in target) params.set("questionId", target.questionId);
  else { params.set("exam", target.slug); params.set("q", String(target.number)); }
  return `/qna/new?${params.toString()}`;
}
