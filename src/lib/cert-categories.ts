/**
 * 자격증 분야 분류. 목록 화면의 칩 필터가 이 순서대로 나온다.
 * 새 자격증을 추가하면 아래 codes 에 자격증 code 를 넣는다. 어디에도 없으면 "기타"로 묶인다.
 */
export const CERT_CATEGORIES = [
  { key: "history", label: "한국사", codes: ["korean-history", "korean-history-basic"] },
  { key: "welfare", label: "사회복지·상담", codes: ["sabok1", "jiksang1", "jiksang2"] },
  { key: "yleader", label: "청소년지도사", codes: ["yleader1", "yleader2", "yleader3"] },
  { key: "ycounsel", label: "청소년상담사", codes: ["ycounsel1", "ycounsel2", "ycounsel3"] },
  { key: "it", label: "IT·데이터", codes: ["jeongbo", "mgmt-viz", "sazor2"] },
  { key: "realty", label: "부동산", codes: ["gongin"] },
  { key: "logistics", label: "물류", codes: ["logistics"] },
  { key: "insurance", label: "보험·농업", codes: ["loss-assessor"] },
] as const;

/**
 * 자격증 목록 메뉴(왼쪽 목록·선택 시트)에서 한 과정으로 묶는 급수·종류.
 * 여기 있는 과정만 펼침 목록이 되고, 나머지 자격증은 한 줄짜리 항목이 된다.
 * 새 급수가 생기면 codes 와 names(메뉴에 보일 짧은 이름)에 넣는다.
 */
export const CERT_FAMILIES = [
  { key: "korean-history", label: "한국사능력검정시험", codes: ["korean-history", "korean-history-basic"], names: { "korean-history": "심화", "korean-history-basic": "기본" } },
  { key: "jiksang", label: "직업상담사", codes: ["jiksang1", "jiksang2"], names: { jiksang1: "1급", jiksang2: "2급" } },
  { key: "yleader", label: "청소년지도사", codes: ["yleader1", "yleader2", "yleader3"], names: { yleader1: "1급", yleader2: "2급", yleader3: "3급" } },
  { key: "ycounsel", label: "청소년상담사", codes: ["ycounsel1", "ycounsel2", "ycounsel3"], names: { ycounsel1: "1급", ycounsel2: "2급", ycounsel3: "3급" } },
] as const satisfies readonly { key: string; label: string; codes: readonly string[]; names: Record<string, string> }[];

export type CertMenuGroup = { key: string; label: string; certs: { code: string; name: string }[] };

/**
 * 자격증 목록 메뉴. 분야 순서(CERT_CATEGORIES)대로 늘어놓되, 급수가 나뉜 과정은 한 묶음으로 모은다.
 * 묶음이 아닌 자격증은 certs 가 하나이고 label 이 자격증 이름이다.
 */
export function certMenuGroups(certs: { code: string; name: string }[]): CertMenuGroup[] {
  const order = new Map<string, number>(CERT_CATEGORIES.flatMap((category) => category.codes as readonly string[]).map((code, index) => [code, index]));
  const sorted = [...certs].sort((a, b) => (order.get(a.code) ?? 999) - (order.get(b.code) ?? 999));
  const groups: CertMenuGroup[] = [];
  for (const cert of sorted) {
    const family = CERT_FAMILIES.find((item) => (item.codes as readonly string[]).includes(cert.code));
    if (!family) { groups.push({ key: cert.code, label: cert.name, certs: [{ code: cert.code, name: cert.name }] }); continue; }
    if (groups.some((group) => group.key === family.key)) continue;
    const names = family.names as Record<string, string>;
    const members = (family.codes as readonly string[]).filter((code) => certs.some((item) => item.code === code));
    groups.push({ key: family.key, label: family.label, certs: members.map((code) => ({ code, name: names[code] ?? certs.find((item) => item.code === code)!.name })) });
  }
  return groups;
}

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
