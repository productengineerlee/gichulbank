import Link from "next/link";
import { ArrowRight, BookOpenCheck, PlayCircle, Sparkles, Target } from "lucide-react";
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
  if (streak?.studiedToday) return "오늘 학습 완료";
  return `오늘 풀면 ${current + 1}일째로 이어져요`;
}

/** 머리 오른쪽 연속 학습: 한 줄 요약 + 요일이 붙은 최근 7일 막대 */
function StreakSummary({ streak }: { streak: MemberSummary["streak"] }) {
  const current = streak?.current ?? 0;
  const recent = streak?.recent.slice(-7) ?? [];
  return (
    <div className="sm:text-right">
      <p className="text-sm text-ink-soft">
        <span className="font-semibold text-ink">연속 <span className={current > 0 ? "text-clay" : ""}>{current}</span>일</span>
        <span className="text-mute"> · {streakNote(streak)}</span>
      </p>
      {recent.length > 0 && (
        <ol className="mt-2.5 flex gap-1 sm:justify-end" aria-label={`최근 7일 중 ${recent.filter((day) => day.count > 0).length}일 학습`}>
          {recent.map((day, index) => {
            const isToday = index === recent.length - 1;
            return (
              <li key={day.date} className="flex w-7 flex-col items-center gap-1" title={`${day.date} · ${day.count}문항`}>
                <span className={`block h-1.5 w-full rounded-full ${day.count ? "bg-clay" : isToday ? "bg-clay/25" : "bg-rule"}`} />
                <span className={`text-[10px] leading-none ${isToday ? "font-semibold text-clay" : "text-mute"}`}>{isToday ? "오늘" : weekdayOf(day.date)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/** 정답률 원형 게이지 */
function Ring({ value }: { value: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <svg viewBox="0 0 64 64" className="size-12 shrink-0 -rotate-90" aria-hidden>
      <circle cx="32" cy="32" r={r} fill="none" strokeWidth="8" className="stroke-paper" />
      <circle cx="32" cy="32" r={r} fill="none" strokeWidth="8" strokeLinecap="round" className={pct < 60 ? "stroke-clay" : "stroke-accent"} strokeDasharray={`${(pct / 100) * c} ${c}`} />
    </svg>
  );
}

/** 오늘 할 일 한 칸. 아이콘 라벨 · 큰 한 줄 · 짧은 설명 · 링크. 칸 전체가 링크. */
function Panel({ icon, label, value, aside, note, href, linkLabel }: {
  icon: React.ReactNode; label: string; value: React.ReactNode; aside?: React.ReactNode; note: string; href: string; linkLabel: string;
}) {
  return (
    <Link href={href} className="group flex flex-col p-6 transition-colors hover:bg-paper/60">
      <p className="flex items-center gap-1.5 text-sm text-mute">{icon}{label}</p>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="text-2xl font-bold tracking-tight text-ink">{value}</p>
        {aside}
      </div>
      <p className="mt-1.5 text-sm text-ink-soft [word-break:keep-all]">{note}</p>
      <span className="mt-auto flex items-center gap-1 pt-5 text-sm font-medium text-accent">
        {linkLabel}<ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

export function MemberHome({ summary, certifications, proofs }: { summary: MemberSummary; certifications: CertificationSummary[]; proofs?: Record<string, CertificationProof> }) {
  const { streak, review, mainCert, inProgress } = summary;
  const dailyHref = mainCert ? `/practice?mode=daily&cert=${mainCert.code}` : "/practice?mode=daily";
  const weakest = mainCert?.weakest ?? null;
  const todayCount = streak?.recent.at(-1)?.count ?? 0;
  const todayPct = Math.min(100, Math.round((todayCount / DAILY_GOAL) * 100));

  return (
    <>
      <section className="border-b border-rule bg-paper">
        <div className="mx-auto max-w-6xl px-5 pt-12 pb-12">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-sm text-mute">{todayLabel()}</p>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink [word-break:keep-all] sm:text-3xl">{summary.name}님, 오늘도 한 회차씩 쌓아 가요</h1>
            </div>
            <StreakSummary streak={streak} />
          </div>

          {inProgress && (
            <Link href={`/exams/${inProgress.slug}/take`} className="mt-8 flex items-center justify-between gap-3 rounded-lg border border-accent/20 bg-accent-soft px-5 py-3.5 text-sm hover:border-accent/40">
              <span className="flex items-center gap-2 text-ink-soft"><PlayCircle className="size-4 shrink-0 text-accent" /><span><span className="font-semibold text-ink">풀던 회차가 있어요</span> · {inProgress.title}</span></span>
              <span className="flex shrink-0 items-center gap-1 font-medium text-accent">이어 풀기<ArrowRight className="size-3.5" /></span>
            </Link>
          )}

          <div className="mt-8 grid overflow-hidden rounded-xl border border-rule bg-white shadow-[0_1px_2px_rgba(31,35,40,0.04)] md:grid-cols-[1.2fr_1fr_1fr] md:divide-x md:divide-rule max-md:divide-y max-md:divide-rule">
            <div className="relative flex flex-col overflow-hidden bg-ink p-6 text-white">
              <div aria-hidden className="pointer-events-none absolute -top-16 -right-12 size-48 rounded-full bg-accent/50 blur-3xl" />
              <p className="relative flex items-center gap-1.5 text-sm text-white/60"><Sparkles className="size-3.5" />{mainCert ? mainCert.name : "자격증을 고르면 시작돼요"}</p>
              <p className="relative mt-2 text-2xl font-bold tracking-tight">오늘의 추천 {DAILY_GOAL}문제</p>
              <p className="relative mt-1.5 text-sm text-white/70 [word-break:keep-all]">복습할 오답, 약한 과목, 아직 안 푼 문제를 섞어 골랐어요.</p>
              <div className="relative mt-auto flex items-center gap-4 pt-5">
                <Link href={dailyHref} className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-white px-4 py-2 text-sm font-semibold text-ink transition hover:bg-paper">
                  {todayCount >= DAILY_GOAL ? "더 풀기" : todayCount > 0 ? "이어 풀기" : "시작하기"}<ArrowRight className="size-3.5" />
                </Link>
                <div className="min-w-0 flex-1" aria-label={`오늘 ${todayCount}문항 풂, 목표 ${DAILY_GOAL}문항`}>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
                    <div className="h-full rounded-full bg-white" style={{ width: `${todayPct}%` }} />
                  </div>
                  <p className="mt-1.5 text-xs text-white/55">오늘 <b className="font-semibold text-white">{Math.min(todayCount, 999)}</b> / {DAILY_GOAL}문항</p>
                </div>
              </div>
            </div>
            <Panel
              icon={<BookOpenCheck className="size-4 text-clay" />}
              label="오답노트"
              value={review.due > 0 ? <>오늘 복습 <span className="text-clay">{review.due.toLocaleString("ko-KR")}</span>문제</> : review.active > 0 ? "오늘 복습 완료" : "오답 없음"}
              note={review.active > 0 ? `남은 오답 ${review.active.toLocaleString("ko-KR")}문제 · 3번 연속 맞히면 졸업` : "기출을 풀면 틀린 문제가 자동으로 모여요"}
              href={review.due > 0 ? "/practice" : "/review"}
              linkLabel={review.due > 0 ? "복습하기" : "오답노트 보기"}
            />
            <Panel
              icon={<Target className="size-4 text-accent" />}
              label={weakest ? "가장 약한 영역" : mainCert ? "내 정답률" : "약점 분석"}
              value={weakest ? <>{weakest.title} <span className="text-clay">{weakest.accuracy}%</span></> : mainCert ? <>정답률 <span className={mainCert.accuracy < 60 ? "text-clay" : ""}>{mainCert.accuracy}%</span></> : "분석 준비 중"}
              aside={mainCert ? <Ring value={weakest ? weakest.accuracy : mainCert.accuracy} /> : undefined}
              note={mainCert
                ? weakest
                  ? `${mainCert.name} · 전체 정답률 ${mainCert.accuracy}%`
                  : `지금까지 ${mainCert.answered.toLocaleString("ko-KR")}문항 · 과목별 ${MIN_SECTION_ANSWERS}문항부터 약점 분석`
                : "회차를 풀면 과목별 정답률을 분석해 드려요"}
              href={mainCert ? `/mypage?cert=${mainCert.code}#insights` : "/mypage"}
              linkLabel="학습 분석 보기"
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
