"use client";

import { useState } from "react";

type Item = { key: string; category: string; node: React.ReactNode };

/** 자격증 카드 위의 분야 칩 필터. 카드는 서버에서 그려 넘기고, 여기서는 고른 분야만 보여 준다. */
export function CertCategoryFilter({ categories, items }: { categories: { key: string; label: string; count: number }[]; items: Item[] }) {
  const [selected, setSelected] = useState("all");
  const visible = selected === "all" ? items : items.filter((item) => item.category === selected);
  const chips = [{ key: "all", label: "전체", count: items.length }, ...categories];

  return (
    <>
      {categories.length > 1 && (
        <div className="-mx-5 mb-6 overflow-x-auto px-5 [scrollbar-width:none]">
          <div className="flex w-max gap-2" role="tablist" aria-label="자격증 분야">
            {chips.map((chip) => {
              const active = chip.key === selected;
              return (
                <button
                  key={chip.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelected(chip.key)}
                  className={`flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                    active ? "border-ink bg-ink text-white" : "border-rule bg-white text-ink-soft hover:border-ink/30 hover:text-ink"
                  }`}
                >
                  {chip.label}
                  <span className={`text-xs ${active ? "text-white/60" : "text-mute"}`}>{chip.count}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((item) => <div key={item.key} className="flex">{item.node}</div>)}
      </div>
    </>
  );
}
