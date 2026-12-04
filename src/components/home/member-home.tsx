import Link from "next/link";
import { ArrowRight, BookOpenCheck, Flame, PlayCircle, Sparkles, Target } from "lucide-react";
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
const DAILY_GOAL = 10;

const todayLabel = () => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "long" }).format(new Date());
const weekdayOf = (date: string) => WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];

function streakNote(streak: MemberSummary["streak"]) {
  const current = streak?.current ?? 0;
  if (current === 0) return "오늘 풀면 1일째가 시작돼요";
  if (streak?.studiedToday) return "오늘 학습 완료, 내일도 이어 가요";
  return `오늘 풀면 ${current + 1}일째로 이어져요`;
}

/** 정답률 원형 게이지 */
function Ring({ value }: { value: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="relative size-14 shrink-0">
      <svg viewBox="0 0 64 64" className="size-full -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" className="stroke-paper" />
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" strokeLinecap="round" className={pct < 60 ? "stroke-clay" : "stroke-accent"} strokeDasharray={`${(pct / 100) * c} ${c}`} />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-xs font-bold text-ink">{pct}%</span>
    </div>
  );
}

/** 아래 한 줄 카드 3개의 공통 틀: 머리(아이콘·라벨·링크) · 큰 한 줄 · 설명 · 선택적 하단 */
function InfoCard({ icon, tone, label, value, note, aside, footer, href, linkLabel }: {
  icon: React.ReactNode; tone: "clay" | "accent" | "mute"; label: string; value: React.ReactNode; note: string;
  aside?: React.ReactNode; footer?: React.ReactNode; href?: string; linkLabel?: string;
}) {
  const toneClass = tone === "clay" ? "bg-clay/10 text-clay" : tone === "accent" ? "bg-accent-soft text-accent" : "bg-paper text-mute";
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-medium text-ink-soft">
          <span className={`grid size-8 place-items-center rounded-lg ${toneClass}`}>{icon}</span>{label}
        </p>
        {linkLabel && <span className="flex items-center gap-0.5 text-xs font-medium text-accent">{linkLabel}<ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" /></span>}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xl font-bold tracking-tight text-ink">{value}</p>
          <p className="mt-1 text-xs text-mute [word-break:keep-all]">{note}</p>
        </div>
        {aside}
      </div>
      {footer && <div className="mt-auto pt-4">{footer}</div>}
    </>
  );
  const cls = "flex flex-col rounded-2xl border border-rule bg-white p-5";
  return href
    ? <Link href={href} className={`group ${cls} transition hover:border-ink/20 hover:shadow-[0_4px_20px_-8px_rgba(31,35,40,0.15)]`}>{body}</Link>
    : <div className={cls}>{body}</div>;
}

/** 최근 7일 막대. 공부한 날은 채우고 오늘은 테두리로 표시. */
function WeekBars({ recent }: { recent: { date: string; count: number }[] }) {
  return (
    <ol className="flex gap-1" aria-label={`최근 7일 중 ${recent.filter((day) => day.count > 0).length}일 학습`}>
      {recent.map((day, index) => {
        const isToday = index === recent.length - 1;
        return (
          <li key={day.date} className="flex flex-1 flex-col items-center gap-1" title={`${day.date} · ${day.count}문항`}>
            <span className={`block h-2 w-full rounded-full ${day.count ? "bg-clay" : isToday ? "border border-clay/60 bg-clay/5" : "bg-paper"}`} />
            <span className={`text-[10px] leading-none ${isToday ? "font-semibold text-clay" : "text-mute"}`}>{isToday ? "오늘" : weekdayOf(day.date)}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function MemberHome({ summary, certifications, proofs }: { summary: MemberSummary; certifications: CertificationSummary[]; proofs?: Record<string, CertificationProof> }) {
  const { streak, review, mainCert, inProgress } = summary;
  const dailyHref = mainCert ? `/practice?mode=daily&cert=${mainCert.code}` : "/practice?mode=daily";
  const weakest = mainCert?.weakest ?? null;
  const current = streak?.current ?? 0;
  const recent = streak?.recent.slice(-7) ?? [];
  const todayCount = streak?.recent.at(-1)?.count ?? 0;
  const todayPct = Math.min(100, Math.round((todayCount / DAILY_GOAL) * 100));
  const headline = todayCount >= DAILY_GOAL
    ? "오늘 목표 달성! 잘하고 있어요"
    : todayCount > 0
      ? `좋아요, 오늘 목표까지 ${DAILY_GOAL - todayCount}문항 남았어요`
      : review.due > 0
        ? `복습할 오답 ${review.due.toLocaleString("ko-KR")}개가 기다리고 있어요`
        : "오늘도 한 회차씩 쌓아 가요";

  return (
    <>
      <section className="border-b border-rule bg-paper">
        <div className="mx-auto max-w-6xl px-5 pt-10 pb-12">
          <p className="text-sm text-mute">{todayLabel()}</p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink [word-break:keep-all] sm:text-3xl">{summary.name}님,<br className="sm:hidden" /> {headline}</h1>

          {inProgress && (
            <Link href={`/exams/${inProgress.slug}/take`} className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-accent/20 bg-accent-soft px-5 py-3.5 text-sm hover:border-accent/40">
              <span className="flex items-center gap-2 text-ink-soft"><PlayCircle className="size-4 text-accent" /><span className="font-semibold text-ink">풀던 회차가 있어요</span> · {inProgress.title}</span>
              <span className="flex shrink-0 items-center gap-1 font-medium text-accent">이어 풀기<ArrowRight className="size-3.5" /></span>
            </Link>
          )}

          {/* 오늘의 메인 할 일: 가로로 긴 배너 */}
          <div className="relative mt-6 overflow-hidden rounded-2xl bg-ink p-6 text-white sm:px-8 sm:py-7">
            <div aria-hidden className="pointer-events-none absolute -top-24 right-1/4 size-64 rounded-full bg-accent/45 blur-3xl" />
            <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between md:gap-10">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white/80">{mainCert ? mainCert.name : "자격증을 고르면 시작돼요"}</span>
                  <span className="flex items-center gap-1 text-xs text-white/55"><Sparkles className="size-3.5" />맞춤 추천</span>
                </div>
                <p className="mt-3 text-2xl font-bold tracking-tight sm:text-[1.75rem]">오늘의 추천 {DAILY_GOAL}문제</p>
                <p className="mt-1.5 text-sm text-white/65 [word-break:keep-all]">복습할 오답 · 약한 과목 · 아직 안 푼 문제를 섞어 오늘 풀기 좋은 문제만 골랐어요.</p>
              </div>
              <div className="flex shrink-0 flex-col gap-3 md:w-72">
                <div>
                  <div className="flex items-baseline justify-between text-xs text-white/60">
                    <span>오늘 진행</span>
                    <span><b className="text-sm font-semibold text-white">{Math.min(todayCount, 999)}</b> / {DAILY_GOAL}문항</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-white transition-[width]" style={{ width: `${todayPct}%` }} />
                  </div>
                </div>
                <Link href={dailyHref} className="flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-ink transition hover:bg-paper">
                  {todayCount >= DAILY_GOAL ? "더 풀어 보기" : todayCount > 0 ? "이어서 풀기" : "지금 시작하기"}<ArrowRight className="size-4" />
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <InfoCard
              icon={<Flame className="size-4" fill={current > 0 ? "currentColor" : "none"} fillOpacity={0.25} />}
              tone={current > 0 ? "clay" : "mute"}
              label={`연속 학습${streak && streak.best > 0 ? ` · 최고 ${streak.best}일` : ""}`}
              value={current > 0 ? <><span className="text-clay">{current}</span>일째 이어가는 중</> : "오늘부터 시작해요"}
              note={streakNote(streak)}
              footer={recent.length > 0 ? <WeekBars recent={recent} /> : undefined}
            />
            <InfoCard
              icon={<BookOpenCheck className="size-4" />}
              tone="clay"
              label="오답노트"
              href={review.due > 0 ? "/practice" : "/review"}
              linkLabel={review.due > 0 ? "복습하기" : "오답노트"}
              value={review.due > 0
                ? <>오늘 복습 <span className="text-clay">{review.due.toLocaleString("ko-KR")}</span>문제</>
                : review.active > 0 ? "오늘 복습 완료" : "아직 오답이 없어요"}
              note={review.active > 0 ? `남은 오답 ${review.active.toLocaleString("ko-KR")}개 · 3번 연속 맞히면 졸업` : "기출을 풀면 틀린 문제가 자동으로 모여요"}
            />
            <InfoCard
              icon={<Target className="size-4" />}
              tone="accent"
              label={weakest ? "가장 약한 영역" : "내 정답률"}
              href={mainCert ? `/mypage?cert=${mainCert.code}#insights` : "/mypage"}
              linkLabel="학습 분석"
              value={mainCert ? (weakest ? weakest.title : `전체 정답률 ${mainCert.accuracy}%`) : "분석 준비 중"}
              aside={mainCert ? <Ring value={weakest ? weakest.accuracy : mainCert.accuracy} /> : undefined}
              note={mainCert
                ? weakest
                  ? `전체 정답률 ${mainCert.accuracy}% · ${mainCert.answered.toLocaleString("ko-KR")}문항 풂`
                  : `${mainCert.answered.toLocaleString("ko-KR")}문항 풂 · 과목당 ${MIN_SECTION_ANSWERS}문항 이상 풀면 약한 영역을 알려 드려요`
                : "회차를 풀면 과목별 정답률을 분석해 드려요"}
            />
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
