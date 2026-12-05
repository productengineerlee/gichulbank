"use client";

import { useState } from "react";

type Item = { key: string; category: string; node: React.ReactNode };

/** 자격증 카드 위의 과정 칩 필터. 카드는 서버에서 그려 넘기고, 여기서는 고른 과정만 보여 준다. 개수는 급수가 여럿인 과정에만 붙인다. */
export function CertCategoryFilter({ categories, items }: { categories: { key: string; label: string; count: number }[]; items: Item[] }) {
  const [selected, setSelected] = useState("all");
  const visible = selected === "all" ? items : items.filter((item) => item.category === selected);
  const chips = [{ key: "all", label: "전체", count: items.length }, ...categories];

  return (
    <>
      {categories.length > 1 && (
        // 옆으로 스크롤하면 끝 칩이 잘려 보이므로, 좁은 화면에서는 줄을 바꿔 모두 보여 준다.
        <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="자격증 과정">
          {chips.map((chip) => {
            const active = chip.key === selected;
            return (
              <button
                key={chip.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelected(chip.key)}
                className={`flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors ${
                  active ? "border-ink bg-ink text-white" : "border-rule bg-white text-ink-soft hover:border-ink/30 hover:text-ink"
                }`}
              >
                {chip.label}
                {chip.count > 1 && <span className={`text-xs ${active ? "text-white/60" : "text-mute"}`}>{chip.count}</span>}
              </button>
            );
          })}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((item) => <div key={item.key} className="flex">{item.node}</div>)}
      </div>
    </>
  );
}
