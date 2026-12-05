// 선택과목(청소년상담사처럼 여러 과목 중 몇 과목만 골라 응시하는 시험) 규칙. 응시 화면과 서버가 함께 쓴다.
// exam_sections.elective_group 이 있는 과목이 선택과목이고, 같은 그룹에서 elective_pick 개를 고른다.

export type ElectiveSectionInfo = { code: string; title: string; electiveGroup: string | null; electivePick: number | null };
export type ElectiveGroup = { group: string; pick: number; sections: { code: string; title: string }[] };

export function electiveGroups(sections: ElectiveSectionInfo[]): ElectiveGroup[] {
  const groups = new Map<string, ElectiveGroup>();
  for (const section of sections) {
    if (!section.electiveGroup) continue;
    const group = groups.get(section.electiveGroup) ?? { group: section.electiveGroup, pick: section.electivePick ?? 1, sections: [] };
    group.sections.push({ code: section.code, title: section.title });
    groups.set(section.electiveGroup, group);
  }
  return [...groups.values()];
}

/** 고른 선택과목이 규칙에 맞으면 정리한 목록, 아니면 null. 선택과목이 없는 시험은 항상 []. */
export function normalizeSelection(sections: ElectiveSectionInfo[], selected: unknown): string[] | null {
  const groups = electiveGroups(sections);
  if (!groups.length) return [];
  if (!Array.isArray(selected) || selected.some((code) => typeof code !== "string")) return null;
  const picked = new Set(selected as string[]);
  const result: string[] = [];
  for (const group of groups) {
    const inGroup = group.sections.filter((section) => picked.has(section.code)).map((section) => section.code);
    if (inGroup.length !== group.pick) return null;
    result.push(...inGroup);
  }
  // 선택과목이 아닌 code 가 섞여 있으면 거절
  if (result.length !== picked.size) return null;
  return result;
}

/** 응시·채점에 들어가는 과목 code: 필수과목 전부 + 고른 선택과목 */
export function includedSectionCodes(sections: ElectiveSectionInfo[], selected: string[] | null | undefined): Set<string> {
  const chosen = new Set(selected ?? []);
  return new Set(sections.filter((section) => !section.electiveGroup || chosen.has(section.code)).map((section) => section.code));
}
