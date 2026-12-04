import Link from "next/link";
import { ArrowRight, BookOpenCheck, Flame, PlayCircle, Target } from "lucide-react";
import type { CertificationSummary } from "@/lib/certifications";
import type { AccuracyStat } from "@/lib/insights";
import { CertGrid, SectionTitle } from "./home-parts";
import type { CertificationProof } from "@/lib/reviews";

export type MemberSummary = {
  name: string;
  streak: { current: number; best: number; studiedToday: boolean; recent: { date: string; count: number }[] } | null;
  review: { active: number; due: number };
  mainCert: { code: string; name: string; accuracy: number; answered: number; weakest: AccuracyStat | null } | null;
  inProgress: { slug: string; title: string } | null;
};

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const MIN_SECTION_ANSWERS = 5;

const todayLabel = () => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "long" }).format(new Date());
const weekdayOf = (date: string) => WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];

function streakNote(streak: MemberSummary["streak"]) {
  if (!streak || streak.current === 0) return "오늘 한 문제만 풀어도 연속 학습이 시작돼요";
  if (streak.studiedToday) return "오늘 학습 완료! 내일도 이어 가요";
  return "오늘 풀면 연속 기록이 이어져요";
}

/** 최근 7일을 요일 라벨과 함께 동그라미로 보여 준다. 오늘은 테두리로 표시. */
function WeekStrip({ streak }: { streak: MemberSummary["streak"] }) {
  const recent = streak?.recent.slice(-7) ?? [];
  if (recent.length === 0) return null;
  return (
    <ol className="flex gap-1.5" aria-label="최근 7일 학습 기록">
      {recent.map((day, index) => {
        const isToday = index === recent.length - 1;
        return (
          <li key={day.date} className="flex flex-col items-center gap-1" title={`${day.date} · ${day.count}문항`}>
            <span className={`text-[11px] ${isToday ? "font-semibold text-ink" : "text-mute"}`}>{isToday ? "오늘" : weekdayOf(day.date)}</span>
            <span
              className={`grid size-7 place-items-center rounded-full text-[11px] font-semibold ${
                day.count ? "bg-accent text-white" : isToday ? "border-2 border-dashed border-accent/50 text-accent" : "bg-paper text-mute/60"
              }`}
            >
              {day.count ? (day.count > 99 ? "99+" : day.count) : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** 정답률 원형 게이지 */
function Ring({ value }: { value: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="relative size-[68px] shrink-0">
      <svg viewBox="0 0 64 64" className="size-full -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-paper" />
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" strokeLinecap="round" className={pct < 60 ? "stroke-clay" : "stroke-accent"} strokeDasharray={`${(pct / 100) * c} ${c}`} />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-sm font-bold text-ink">{pct}%</span>
    </div>
  );
}

function StatCard({ icon, label, children, href, linkLabel }: { icon: React.ReactNode; label: string; children: React.ReactNode; href: string; linkLabel: string }) {
  return (
    <Link href={href} className="group flex flex-col rounded-2xl border border-rule bg-white p-5 transition hover:border-ink/20 hover:shadow-[0_4px_20px_-8px_rgba(31,35,40,0.15)]">
      <p className="flex items-center gap-1.5 text-sm font-medium text-ink-soft">{icon}{label}</p>
      <div className="mt-3 flex-1">{children}</div>
      <span className="mt-4 flex items-center gap-1 text-sm font-medium text-accent">
        {linkLabel}<ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

export function MemberHome({ summary, certifications, proofs }: { summary: MemberSummary; certifications: CertificationSummary[]; proofs?: Record<string, CertificationProof> }) {
  const { streak, review, mainCert, inProgress } = summary;
  const dailyHref = mainCert ? `/practice?mode=daily&cert=${mainCert.code}` : "/practice?mode=daily";
  const current = streak?.current ?? 0;
  const weakest = mainCert?.weakest ?? null;

  return (
    <>
      <section className="border-b border-rule bg-paper">
        <div className="mx-auto max-w-6xl px-5 pt-10 pb-12">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-sm text-mute">{todayLabel()}</p>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink [word-break:keep-all] sm:text-3xl">{summary.name}님, 오늘도 한 회차씩 쌓아 가요</h1>
            </div>
            <div className="flex w-full items-center gap-4 rounded-2xl border border-rule bg-white px-4 py-3 sm:w-auto">
              <div className="flex items-center gap-2.5 sm:border-r sm:border-rule sm:pr-4">
                <span className={`grid size-9 place-items-center rounded-full ${current > 0 ? "bg-clay/10 text-clay" : "bg-paper text-mute"}`}><Flame className="size-5" /></span>
                <div>
                  <p className="text-lg leading-none font-bold text-ink">{current}<span className="ml-0.5 text-sm font-medium text-ink-soft">일 연속</span></p>
                  <p className="mt-1 max-w-[11rem] text-xs text-mute [word-break:keep-all]">{streakNote(streak)}</p>
                </div>
              </div>
              <div className="max-sm:hidden"><WeekStrip streak={streak} /></div>
            </div>
          </div>

          {inProgress && (
            <Link href={`/exams/${inProgress.slug}/take`} className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-accent/20 bg-accent-soft px-5 py-3.5 text-sm hover:border-accent/40">
              <span className="flex items-center gap-2 text-ink-soft"><PlayCircle className="size-4 text-accent" /><span className="font-semibold text-ink">풀던 회차가 있어요</span> · {inProgress.title}</span>
              <span className="flex shrink-0 items-center gap-1 font-medium text-accent">이어 풀기<ArrowRight className="size-3.5" /></span>
            </Link>
          )}

          <div className="mt-6 grid gap-4 md:grid-cols-[1.35fr_1fr_1fr]">
            {/* 오늘의 메인 할 일 */}
            <div className="relative flex flex-col overflow-hidden rounded-2xl bg-ink p-6 text-white sm:p-7">
              <div aria-hidden className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-accent/40 blur-3xl" />
              <div className="relative">
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white/80">{mainCert ? mainCert.name : "자격증을 고르면 시작돼요"}</span>
              </div>
              <p className="relative mt-4 text-2xl font-bold tracking-tight sm:text-[1.7rem]">오늘의 추천 10문제</p>
              <ul className="relative mt-3 flex flex-wrap gap-1.5 text-xs text-white/75">
                {["복습할 오답", "약한 과목", "아직 안 푼 문제"].map((tag) => <li key={tag} className="rounded-md border border-white/15 px-2 py-0.5">{tag}</li>)}
              </ul>
              <p className="relative mt-2 text-sm text-white/60 [word-break:keep-all]">세 가지를 섞어 오늘 풀기 좋은 문제만 골랐어요.</p>
              <div className="relative mt-auto pt-6">
                <Link href={dailyHref} className="flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-ink transition hover:bg-paper sm:inline-flex sm:px-6">
                  지금 시작하기<ArrowRight className="size-4" />
                </Link>
              </div>
            </div>

            <StatCard
              icon={<BookOpenCheck className="size-4 text-clay" />}
              label="오답노트"
              href={review.due > 0 ? "/practice" : "/review"}
              linkLabel={review.due > 0 ? "복습하기" : "오답노트 보기"}
            >
              {review.due > 0 ? (
                <>
                  <p className="text-sm text-mute">오늘 복습할 문제</p>
                  <p className="mt-0.5 text-3xl font-bold tracking-tight text-ink">{review.due.toLocaleString("ko-KR")}<span className="ml-1 text-base font-medium text-ink-soft">문제</span></p>
                </>
              ) : (
                <p className="text-xl font-bold tracking-tight text-ink">{review.active > 0 ? "오늘 복습 완료" : "아직 오답이 없어요"}</p>
              )}
              <p className="mt-2 text-xs text-mute [word-break:keep-all]">
                {review.active > 0 ? <>남은 오답 {review.active.toLocaleString("ko-KR")}개 · <b className="font-medium text-ink-soft">3번 연속 맞히면 졸업</b></> : "기출을 풀면 틀린 문제가 자동으로 모여요"}
              </p>
            </StatCard>

            <StatCard
              icon={<Target className="size-4 text-accent" />}
              label={weakest ? "가장 약한 영역" : "내 정답률"}
              href={mainCert ? `/mypage?cert=${mainCert.code}#insights` : "/mypage"}
              linkLabel="학습 분석 보기"
            >
              {mainCert ? (
                <div className="flex items-center gap-4">
                  <Ring value={weakest ? weakest.accuracy : mainCert.accuracy} />
                  <div className="min-w-0">
                    <p className="truncate text-base font-bold text-ink">{weakest ? weakest.title : "전체 정답률"}</p>
                    <p className="mt-1 text-xs text-mute [word-break:keep-all]">
                      {weakest
                        ? `전체 정답률 ${mainCert.accuracy}% · ${mainCert.answered.toLocaleString("ko-KR")}문항 풂`
                        : `${mainCert.answered.toLocaleString("ko-KR")}문항 풂 · 과목당 ${MIN_SECTION_ANSWERS}문항 이상 풀면 약한 영역을 알려 드려요`}
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xl font-bold tracking-tight text-ink">분석 준비 중</p>
                  <p className="mt-2 text-xs text-mute [word-break:keep-all]">회차를 풀면 과목별 정답률을 분석해 드려요</p>
                </>
              )}
            </StatCard>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-14">
        <SectionTitle eyebrow="기출문제" title="회차별 기출 풀기" action={{ href: "/license", label: "전체 자격증 보기" }} />
        <CertGrid certifications={certifications} loggedIn proofs={proofs} />
      </section>
    </>
  );
}
