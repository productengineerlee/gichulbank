"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import type { CertMenuGroup } from "@/lib/cert-categories";

/** 자격증 이름을 누르면 아래에서 과정별 자격증 목록 시트가 올라온다(모바일·태블릿). 급수가 나뉜 과정은 제목 아래 급수를 보여 준다. */
export function CertSwitcher({ current, groups }: { current: { code: string; name: string }; groups: CertMenuGroup[] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="-ml-1 flex max-w-full items-center gap-1 rounded-lg px-1 py-0.5 text-left text-[22px] leading-tight font-bold tracking-tight text-ink active:bg-black/[0.04] sm:text-[26px]"
      >
        <span className="[word-break:keep-all]">{current.name}</span>
        <ChevronDown className="size-5 shrink-0 text-mute" aria-hidden />
        <span className="sr-only">다른 자격증 고르기</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[60] flex flex-col justify-end bg-black/40 sm:items-center sm:justify-center" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="자격증 선택"
            onClick={(event) => event.stopPropagation()}
            className="max-h-[80vh] w-full overflow-y-auto rounded-t-2xl bg-white pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-md sm:rounded-2xl"
          >
            <div className="sticky top-0 bg-white px-5 pt-2.5 pb-2">
              <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-rule sm:hidden" />
              <div className="flex items-center justify-between">
                <p className="text-base font-bold text-ink">자격증 선택</p>
                <button type="button" onClick={() => setOpen(false)} className="-mr-2 rounded-md p-2 text-mute hover:text-ink" aria-label="닫기"><X className="size-5" /></button>
              </div>
            </div>
            {groups.map((group) => {
              const single = group.certs.length === 1 && group.key === group.certs[0].code;
              return (
                <div key={group.key} className={single ? "" : "pb-1"}>
                  {!single && <p className="px-5 pt-3 pb-1 text-[15px] font-semibold text-ink">{group.label}</p>}
                  {group.certs.map((item) => {
                    const active = item.code === current.code;
                    return (
                      <Link
                        key={item.code}
                        href={`/license/${item.code}`}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-12 items-center justify-between text-[15px] ${single ? "px-5 font-semibold" : "pr-5 pl-9"} ${active ? "font-semibold text-accent" : single ? "text-ink active:bg-paper" : "text-ink-soft active:bg-paper"}`}
                      >
                        {single ? group.label : item.name}
                        {active && <Check className="size-4" aria-hidden />}
                      </Link>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
