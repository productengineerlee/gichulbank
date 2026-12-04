/**
 * 자격증 분야 분류. 목록 화면의 칩 필터가 이 순서대로 나온다.
 * 새 자격증을 추가하면 아래 codes 에 자격증 code 를 넣는다. 어디에도 없으면 "기타"로 묶인다.
 */
export const CERT_CATEGORIES = [
  { key: "history", label: "한국사", codes: ["korean-history", "korean-history-basic"] },
  { key: "welfare", label: "사회복지·상담", codes: ["sabok1", "jiksang1", "jiksang2"] },
  { key: "it", label: "IT·데이터", codes: ["jeongbo", "mgmt-viz", "sazor2"] },
  { key: "realty", label: "부동산", codes: ["gongin"] },
] as const;

export const OTHER_CATEGORY = { key: "etc", label: "기타" } as const;

export function categoryOf(code: string): { key: string; label: string } {
  const found = CERT_CATEGORIES.find((category) => (category.codes as readonly string[]).includes(code));
  return found ? { key: found.key, label: found.label } : OTHER_CATEGORY;
}

/** 이 자격증 목록에 실제로 있는 분류만, 정해진 순서대로 개수와 함께 돌려준다. */
export function categoriesIn(codes: string[]): { key: string; label: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const code of codes) counts.set(categoryOf(code).key, (counts.get(categoryOf(code).key) ?? 0) + 1);
  return [...CERT_CATEGORIES, OTHER_CATEGORY]
    .filter((category) => counts.has(category.key))
    .map((category) => ({ key: category.key, label: category.label, count: counts.get(category.key) ?? 0 }));
}
