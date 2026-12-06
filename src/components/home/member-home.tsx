import Link from "next/link";
import { ArrowRight } from "lucide-react";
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

/** 오늘 할 일 한 줄. 박스 없이 가는 선으로만 나눈다. 줄 전체가 링크. */
function TaskRow({ label, title, note, href, action, primary = false }: {
  label: string; title: React.ReactNode; note: React.ReactNode; href: string; action: string; primary?: boolean;
}) {
  return (
    <li>
      <Link href={href} className="group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-5 sm:grid-cols-[8.5rem_1fr_auto] sm:gap-x-8 sm:py-6">
        <p className={`text-[13px] font-medium sm:text-sm ${primary ? "text-accent" : "text-mute"}`}>{label}</p>
        <div className="min-w-0 max-sm:col-start-1">
          <p className={`font-bold tracking-tight text-ink [word-break:keep-all] ${primary ? "text-xl sm:text-2xl" : "text-lg sm:text-xl"}`}>{title}</p>
          <p className="mt-1 text-sm text-ink-soft [word-break:keep-all]">{note}</p>
        </div>
        <span className={`flex items-center gap-1 text-sm font-semibold max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1 ${primary ? "text-accent" : "text-ink-soft group-hover:text-ink"}`}>
          <span className="max-sm:sr-only">{action}</span>
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </Link>
    </li>
  );
}

export function MemberHome({ summary, certifications, proofs }: { summary: MemberSummary; certifications: CertificationSummary[]; proofs?: Record<string, CertificationProof> }) {
  const { streak, review, mainCert, inProgress } = summary;
  const dailyHref = mainCert ? `/practice?mode=daily&cert=${mainCert.code}` : "/practice?mode=daily";
  const weakest = mainCert?.weakest ?? null;
  const todayCount = streak?.recent.at(-1)?.count ?? 0;
  const won = (n: number) => n.toLocaleString("ko-KR");

  return (
    <>
      <section className="border-b border-rule bg-paper">
        <div className="mx-auto max-w-6xl px-5 pt-10 pb-6 sm:pt-14 sm:pb-8">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
            <div>
              <p className="text-sm text-mute">{todayLabel()}</p>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink text-balance [word-break:keep-all] sm:text-3xl">{summary.name}님, 오늘도 한 회차씩 쌓아 가요</h1>
            </div>
            <StreakSummary streak={streak} />
          </div>

          <ol className="mt-8 divide-y divide-rule border-y border-ink/80 sm:mt-10">
            {inProgress && (
              <TaskRow
                label="풀던 회차"
                title={inProgress.title}
                note="멈춘 문항부터 바로 이어서 풀 수 있어요"
                href={`/exams/${inProgress.slug}/take`}
                action="이어 풀기"
                primary
              />
            )}
            <TaskRow
              label="오늘의 추천"
              title={<>추천 {DAILY_GOAL}문제 <span className="text-mute font-semibold">· {Math.min(todayCount, DAILY_GOAL)}/{DAILY_GOAL}</span></>}
              note={<>{mainCert ? `${mainCert.name} · ` : ""}복습할 오답, 약한 과목, 아직 안 푼 문제를 섞어 골랐어요</>}
              href={dailyHref}
              action={todayCount >= DAILY_GOAL ? "더 풀기" : todayCount > 0 ? "이어 풀기" : "시작하기"}
              primary={!inProgress}
            />
            <TaskRow
              label="오답노트"
              title={review.due > 0 ? <>오늘 복습 <span className="text-clay">{won(review.due)}</span>문제</> : review.active > 0 ? "오늘 복습 완료" : "아직 오답이 없어요"}
              note={review.active > 0 ? `남은 오답 ${won(review.active)}문제 · 3번 연속 맞히면 졸업` : "기출을 풀면 틀린 문제가 자동으로 모여요"}
              href={review.due > 0 ? "/practice" : "/review"}
              action={review.due > 0 ? "복습하기" : "오답노트"}
            />
            <TaskRow
              label={weakest ? "가장 약한 영역" : "내 정답률"}
              title={weakest
                ? <>{weakest.title} <span className="text-clay">{weakest.accuracy}%</span></>
                : mainCert ? <>정답률 <span className={mainCert.accuracy < 60 ? "text-clay" : ""}>{mainCert.accuracy}%</span></> : "분석 준비 중"}
              note={mainCert
                ? weakest
                  ? `${mainCert.name} · 전체 정답률 ${mainCert.accuracy}%`
                  : `지금까지 ${won(mainCert.answered)}문항 · 과목별 ${MIN_SECTION_ANSWERS}문항부터 약점 분석`
                : "회차를 풀면 과목별 정답률을 분석해 드려요"}
              href={mainCert ? `/mypage?cert=${mainCert.code}#insights` : "/mypage"}
              action="학습 분석"
            />
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-14">
        <SectionTitle eyebrow="기출문제" title="회차별 기출 풀기" action={{ href: "/license", label: "전체 자격증 보기" }} />
        <CertGrid certifications={certifications} loggedIn proofs={proofs} />
      </section>
    </>
  );
}
