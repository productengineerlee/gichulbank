"use client";

import { useState } from "react";

export type LicenseTab = { key: string; label: string; badge?: number; content: React.ReactNode };

/** 상단에 붙어 있는 탭. 내용은 서버에서 그려 넘기고, 여기서는 고른 탭만 보여 준다. */
export function LicenseTabs({ tabs }: { tabs: LicenseTab[] }) {
  const [active, setActive] = useState(tabs[0]?.key ?? "");

  const select = (key: string) => {
    setActive(key);
    const bar = document.getElementById("license-tabs");
    if (bar && bar.getBoundingClientRect().top < 64) bar.scrollIntoView({ block: "start" });
  };

  return (
    <>
      <div id="license-tabs" className="sticky top-16 z-30 -mx-5 scroll-mt-16 border-b border-rule bg-white px-5 sm:mx-0 sm:px-0">
        <div role="tablist" aria-label="자격증 정보" className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
          {tabs.map((tab) => {
            const on = tab.key === active;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => select(tab.key)}
                className={`flex shrink-0 items-center gap-1 border-b-2 px-3 py-3.5 text-[15px] transition-colors ${on ? "border-ink font-semibold text-ink" : "border-transparent text-mute hover:text-ink-soft"}`}
              >
                {tab.label}
                {tab.badge ? <span className={`rounded-full px-1.5 text-[11px] leading-[18px] font-semibold ${on ? "bg-clay text-white" : "bg-clay/10 text-clay"}`}>{tab.badge}</span> : null}
              </button>
            );
          })}
        </div>
      </div>
      {tabs.map((tab) => (
        <div key={tab.key} role="tabpanel" hidden={tab.key !== active}>{tab.content}</div>
      ))}
    </>
  );
}
