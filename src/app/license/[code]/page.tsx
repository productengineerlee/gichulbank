import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarDays, Check, ChevronDown, ChevronRight, PlayCircle, Star, Users } from "lucide-react";
import { ExamHeader } from "@/components/exams/exam-header";
import { CertSwitcher, type CertGroup } from "@/components/license/cert-switcher";
import { LicenseTabs, type LicenseTab } from "@/components/license/license-tabs";
import { RoundQuestionStats } from "@/components/license/round-question-stats";
import { CERT_CATEGORIES, categoryOf, menuNameOf, OTHER_CATEGORY } from "@/lib/cert-categories";
import { getCertification, listCertifications, type CertificationSchedule } from "@/lib/certifications";
import { shortExamTitle } from "@/lib/exam-label";
import { getCertificationStats, getWrongAnswerNotebook, type RoundStat } from "@/lib/license-stats";
import { getMyExamRecords, practiceDone } from "@/lib/my-exam-records";
import { promptPreview } from "@/lib/format-prompt";
import { getCertificationProofs, getCertificationReviews, RESPONDENT_MIN } from "@/lib/reviews";
import { createClient } from "@/lib/supabase/server";
import "../license.css";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

function formatDate(value: string | null) {
  if (!value) return "미정";
  return new Date(value).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
}

/** 한국 시간 기준 오늘 날짜(YYYY-MM-DD) */
const todayKst = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** 오늘 이후 가장 가까운 시험과 남은 날 수 */
function nextExam(schedules: CertificationSchedule[]) {
  const today = todayKst();
  const upcoming = schedules.filter((schedule) => schedule.examDate && schedule.examDate >= today).sort((a, b) => a.examDate!.localeCompare(b.examDate!))[0];
  if (!upcoming?.examDate) return null;
  const days = Math.round((Date.parse(upcoming.examDate) - Date.parse(today)) / DAY_MS);
  const applying = upcoming.applyStart && upcoming.applyEnd && upcoming.applyStart <= today && today <= upcoming.applyEnd;
  return { schedule: upcoming, days, applying };
}

function roundAccuracy(round: RoundStat | undefined) {
  if (!round) return null;
  const attempts = round.questions.reduce((sum, question) => sum + question.attemptCount, 0);
  if (!attempts) return null;
  const correct = round.questions.reduce((sum, question) => sum + question.correctCount, 0);
  return Math.round((correct / attempts) * 100);
}

const shortDate = (value: string) => new Date(value).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric", weekday: "short" });

export default async function LicenseDetailPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [cert, allCerts] = await Promise.all([getCertification(code), listCertifications()]);
  if (!cert) notFound();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [stats, wrongAnswers, proofs, reviews, records] = await Promise.all([
    getCertificationStats(cert.id),
    user ? getWrongAnswerNotebook(user.id, cert.id) : Promise.resolve([]),
    getCertificationProofs([cert.id]),
    getCertificationReviews(cert.id),
    user ? getMyExamRecords(cert.id, cert.exams.map((exam) => exam.slug)) : Promise.resolve({} as Awaited<ReturnType<typeof getMyExamRecords>>),
  ]);

  const respondents = stats.respondentCount >= RESPONDENT_MIN ? stats.respondentCount : null;
  const rating = proofs[cert.id]?.ratingAverage ?? null;
  const roundStatsBySlug = new Map(stats.roundStats.map((round) => [round.examSlug, round]));
  const roundStats = cert.exams.map((exam) => roundStatsBySlug.get(exam.slug)).filter((round) => round !== undefined);
  const next = nextExam(cert.schedules);
  // 시험모드로 채점받았거나 연습모드로 끝까지 푼 회차를 "푼 회차"로 센다.
  const doneCount = cert.exams.filter((exam) => records[exam.slug]?.bestScore != null || practiceDone(records[exam.slug]?.practice ?? null)).length;
  // 이어 풀기: 시험모드 풀던 회차가 먼저, 없으면 가장 최근에 손댄 미완료 연습.
  const examResume = cert.exams.find((exam) => records[exam.slug]?.inProgress);
  const practiceResume = cert.exams
    .filter((exam) => { const practice = records[exam.slug]?.practice ?? null; return practice !== null && !practiceDone(practice); })
    .sort((a, b) => records[b.slug]!.practice!.lastAnsweredAt.localeCompare(records[a.slug]!.practice!.lastAnsweredAt))[0];
  const resume = examResume
    ? { exam: examResume, href: `/exams/${examResume.slug}/take`, label: "시험모드", answered: records[examResume.slug]!.inProgress!.answered, total: examResume.questionCount }
    : practiceResume
      ? { exam: practiceResume, href: `/exams/${practiceResume.slug}/practice`, label: "연습모드", answered: records[practiceResume.slug]!.practice!.answered, total: records[practiceResume.slug]!.practice!.total }
      : null;
  const dailyHref = user ? `/practice?mode=daily&cert=${cert.code}` : "/auth/signup";

  // 자격증 선택 시트: 분야 순서대로 묶는다.
  const groups: CertGroup[] = [...CERT_CATEGORIES, OTHER_CATEGORY]
    .map((category) => ({ label: "menuLabel" in category ? category.menuLabel : category.label, certs: allCerts.filter((item) => categoryOf(item.code).key === category.key).map(({ code, name }) => ({ code, name: menuNameOf(code, name) })) }))
    .filter((group) => group.certs.length > 0);

  const roundsPanel = (
    <div>
      {resume && (
        <Link href={resume.href} className="mt-4 flex items-center gap-3 rounded-xl border border-accent/20 bg-accent-soft px-4 py-3.5 active:bg-accent-soft/70">
          <PlayCircle className="size-6 shrink-0 text-accent" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-ink">이어 풀기 · {shortExamTitle(resume.exam.title, cert.name)}</span>
            <span className="text-xs text-ink-soft">{resume.label} · {resume.answered} / {resume.total}문항 풀었어요</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-accent" aria-hidden />
        </Link>
      )}
      {cert.exams.length === 0 ? (
        <p className="py-16 text-center text-sm text-mute">준비 중인 회차가 없어요.</p>
      ) : (
        <ul className="mt-2 divide-y divide-rule">
          {cert.exams.map((exam) => {
            const record = records[exam.slug];
            const accuracy = roundAccuracy(roundStatsBySlug.get(exam.slug));
            return (
              <li key={exam.slug} className="relative flex items-center gap-3 py-4 has-[a.row-main:active]:bg-paper/60">
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/exams/${exam.slug}/practice`} className="row-main text-base font-semibold text-ink after:absolute after:inset-0 after:content-['']">
                      {shortExamTitle(exam.title, cert.name)}
                    </Link>
                    {record?.bestScore != null ? (
                      <span className="shrink-0 rounded-full bg-[#eaf3ec] px-2 py-0.5 text-xs font-semibold text-[#3f6b4f]">{Math.round(record.bestScore)}점</span>
                    ) : record?.inProgress ? (
                      <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">시험 푸는 중</span>
                    ) : practiceDone(record?.practice ?? null) ? (
                      <span className="shrink-0 rounded-full bg-[#eaf3ec] px-2 py-0.5 text-xs font-semibold text-[#3f6b4f]">연습 완료</span>
                    ) : record?.practice ? (
                      <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">연습 중</span>
                    ) : (
                      user && <span className="shrink-0 text-xs text-mute">미응시</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[13px] text-mute">
                    {exam.questionCount}문항 · {exam.durationMinutes}분{accuracy !== null && <> · 평균 정답률 {accuracy}%</>}
                  </p>
                  {record?.practice && (
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-paper" aria-hidden>
                        <div className={`h-full rounded-full ${practiceDone(record.practice) ? "bg-[#3f6b4f]" : "bg-accent"}`} style={{ width: `${Math.round((record.practice.answered / Math.max(record.practice.total, 1)) * 100)}%` }} />
                      </div>
                      <span className="text-xs text-ink-soft">
                        연습 {record.practice.answered}/{record.practice.total} · 정답 {record.practice.correct}개
                      </span>
                    </div>
                  )}
                  {/* 회차를 누르면 연습모드로 시작한다는 걸 ✓ 로 보여 주고, 다른 방식도 바로 고를 수 있게 둔다 */}
                  <div className="relative z-10 mt-2.5 flex flex-wrap gap-1.5 text-[13px] font-medium">
                    <Link href={`/exams/${exam.slug}/practice`} aria-label="연습모드(기본)" className="flex h-8 items-center gap-1 rounded-full border border-accent/40 bg-accent-soft px-3 text-accent">
                      <Check className="size-3.5" strokeWidth={3} aria-hidden />연습모드
                    </Link>
                    <Link href={`/exams/${exam.slug}/take`} className="flex h-8 items-center rounded-full border border-rule px-3 text-ink-soft active:bg-paper">시험모드</Link>
                    <Link href={`/exams/${exam.slug}/explanation`} className="flex h-8 items-center rounded-full border border-rule px-3 text-ink-soft active:bg-paper">해설 보기</Link>
                  </div>
                </div>
                <ChevronRight className="size-5 shrink-0 text-mute/70" aria-hidden />
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-1 text-xs text-mute">✓ 연습모드가 기본이에요. 회차 이름을 눌러도 한 문제씩 바로 정답·해설을 보는 연습모드로 시작해요. 시험모드는 제한시간 안에 다 풀고 한꺼번에 채점해요.</p>
    </div>
  );

  const statsPanel = stats.sectionStats.length === 0 ? (
    <p className="py-16 text-center text-sm text-mute">아직 통계를 낼 만큼 응시 기록이 없어요.</p>
  ) : (
    <div className="space-y-8 pt-5">
      <section>
        <h2 className="text-base font-bold text-ink">출제범위별 정답률</h2>
        <p className="mt-0.5 text-xs text-mute">응시자 {stats.respondentCount.toLocaleString("ko-KR")}명의 정답률이에요.</p>
        <ul className="mt-4 space-y-3.5">
          {stats.sectionStats.map((section) => (
            <li key={section.code}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-ink [word-break:keep-all]">{section.title}<span className="ml-1.5 text-xs text-mute">{section.questionCount}문항</span></span>
                <b className={`shrink-0 ${section.accuracy < 60 ? "text-clay" : "text-ink"}`}>{section.accuracy}%</b>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-paper">
                <div className={`h-full rounded-full ${section.accuracy < 60 ? "bg-clay" : "bg-accent"}`} style={{ width: `${Math.max(section.accuracy, 2)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>
      {roundStats.length > 0 && (
        <section>
          <h2 className="text-base font-bold text-ink">회차별 문항 정답률</h2>
          <p className="mt-0.5 mb-4 text-xs text-mute">회차를 고르면 문항 번호 순으로 정답률을 보여 줘요.</p>
          <RoundQuestionStats rounds={roundStats} />
        </section>
      )}
      {stats.hardestQuestions.length > 0 && (
        <section>
          <h2 className="mb-4 text-base font-bold text-ink">가장 많이 틀린 문항</h2>
          <div className="hardest-list">
            {stats.hardestQuestions.map((question) => (
              <div className="hardest-row" key={question.questionId}>
                <p>{promptPreview(question.prompt)}<small>{shortExamTitle(question.examTitle, cert.name)} · {question.number}번 · 응시 {question.attemptCount}회</small></p>
                <b>{question.accuracy}%</b>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );

  const schedulePanel = cert.schedules.length === 0 ? (
    <p className="py-16 text-center text-sm text-mute">등록된 시험 일정이 없어요.</p>
  ) : (
    <ul className="space-y-3 pt-5">
      {cert.schedules.map((schedule) => {
        const isNext = next?.schedule.id === schedule.id;
        const past = schedule.examDate !== null && schedule.examDate < todayKst();
        return (
          <li key={schedule.id} className={`rounded-xl border p-4 ${isNext ? "border-ink/30 bg-white" : "border-rule"} ${past ? "opacity-60" : ""}`}>
            <div className="flex items-center justify-between gap-3">
              <p className="font-semibold text-ink">{schedule.roundName}</p>
              {isNext && <span className="rounded-full bg-clay/10 px-2 py-0.5 text-xs font-semibold text-clay">{next.days === 0 ? "D-day" : `D-${next.days}`}</span>}
              {past && <span className="text-xs text-mute">지난 시험</span>}
            </div>
            <dl className="mt-2 grid grid-cols-[4.5rem_1fr] gap-y-1 text-sm">
              <dt className="text-mute">시험일</dt><dd className="text-ink">{formatDate(schedule.examDate)}</dd>
              {schedule.notes && <><dt className="text-mute">시험시간</dt><dd className="text-ink">{schedule.notes}</dd></>}
              <dt className="text-mute">접수</dt><dd className="text-ink">{schedule.applyStart && schedule.applyEnd ? `${formatDate(schedule.applyStart)} ~ ${formatDate(schedule.applyEnd)}` : "미정"}</dd>
              {schedule.memo && <><dt className="text-mute">비고</dt><dd className="whitespace-pre-line text-ink-soft [word-break:keep-all]">{schedule.memo}</dd></>}
            </dl>
          </li>
        );
      })}
    </ul>
  );

  const reviewsPanel = reviews.length === 0 ? (
    <p className="py-16 text-center text-sm text-mute">아직 후기가 없어요. 회차를 끝까지 풀면 후기를 남길 수 있어요.</p>
  ) : (
    <div className="pt-5">
      {rating !== null && <p className="mb-4 text-sm text-ink-soft">평균 <b className="text-ink">★ {rating.toFixed(1)}</b> · 후기 {proofs[cert.id]!.ratingCount.toLocaleString("ko-KR")}개</p>}
      <div className="review-list">
        {reviews.map((review) => (
          <article className="review-card" key={review.id}>
            <div className="review-card-top">
              <span className="review-card-stars" aria-label={`별 ${review.rating}개`}>{[1, 2, 3, 4, 5].map((value) => <Star key={value} className={value <= review.rating ? "on" : ""} aria-hidden />)}</span>
              <b>{review.rating}.0</b>
              <em>회차 완료 후 작성</em>
            </div>
            <p>{review.comment}</p>
            <small>{shortExamTitle(review.examTitle, cert.name)} · {formatDate(review.createdAt)}</small>
          </article>
        ))}
      </div>
    </div>
  );

  const wrongPanel = (
    <div className="space-y-6 pt-5">
      <p className="text-xs text-mute">최근 응시에서 틀린 문항 {wrongAnswers.length}개를 과목별로 모았어요. <Link href="/review" className="font-medium text-accent">오답노트에서 다시 풀기</Link></p>
      {stats.sectionStats.map((section) => {
        const items = wrongAnswers.filter((item) => item.sectionCode === section.code);
        if (!items.length) return null;
        return (
          <div className="stat-group" key={section.code}>
            <h3>{section.title}</h3>
            <div className="notebook-list">
              {items.map((item, index) => (
                <article className="notebook-card" key={`${item.attemptId}-${item.number}-${index}`}>
                  <p>{item.number}. {promptPreview(item.prompt)}</p>
                  <div className="notebook-meta">
                    <span className="wrong">내 답 {item.selectedLabel ? `${item.selectedLabel}번` : "미응답"}</span>
                    <span className="correct">정답 {item.correctLabel ? `${item.correctLabel}번` : "-"}</span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );

  const tabs: LicenseTab[] = [
    { key: "회차", label: `회차 ${cert.exams.length}`, content: roundsPanel },
    { key: "통계", label: "통계", content: statsPanel },
    { key: "일정", label: "일정", content: schedulePanel },
    { key: "후기", label: "후기", content: reviewsPanel },
    ...(user && wrongAnswers.length > 0 ? [{ key: "내오답", label: "내 오답", badge: wrongAnswers.length, content: wrongPanel }] : []),
  ];

  return (
    <div className="min-h-screen bg-white text-ink-soft">
      <ExamHeader />
      <div className="mx-auto max-w-6xl lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10 lg:px-5">
        {/* 넓은 화면: 왼쪽에 자격증 목록 */}
        <nav aria-label="자격증 목록" className="hidden lg:block">
          <div className="sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto py-8">
            {/* 분야별로 접고 펼친다. 지금 보는 자격증이 든 분야만 처음에 펼쳐 둔다. */}
            {groups.filter((group) => group.certs.length > 0).map((group) => (
              <details key={group.label} open={group.certs.some((item) => item.code === cert.code)} className="group mb-1">
                <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-2 text-[13px] font-semibold text-ink hover:bg-paper/70 [&::-webkit-details-marker]:hidden">
                  <span>{group.label}</span>
                  <span className="flex items-center gap-1 text-xs font-normal text-mute">
                    {group.certs.length}
                    <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
                  </span>
                </summary>
                <div className="pb-2 pl-2">
                  {group.certs.map((item) => (
                    <Link
                      key={item.code}
                      href={`/license/${item.code}`}
                      aria-current={item.code === cert.code ? "page" : undefined}
                      className={`block rounded-lg px-3 py-2 text-sm ${item.code === cert.code ? "bg-paper font-semibold text-ink" : "text-ink-soft hover:bg-paper/70 hover:text-ink"}`}
                    >
                      {item.name}
                    </Link>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </nav>

        <main className="min-w-0 px-5 pt-5 pb-28 lg:px-0 lg:pt-8 lg:pb-16">
          <p className="text-xs font-medium text-mute">{categoryOf(cert.code).label}</p>
          <div className="mt-0.5 lg:hidden"><CertSwitcher current={{ code: cert.code, name: cert.name }} groups={groups} /></div>
          <h1 className="mt-0.5 hidden text-[26px] font-bold tracking-tight text-ink lg:block">{cert.name}</h1>
          {cert.description && <p className="mt-1 line-clamp-2 text-sm text-mute [word-break:keep-all]">{cert.description}</p>}

          <div className="mt-3 flex flex-wrap gap-1.5 text-xs font-medium">
            {next && (
              <span className="flex items-center gap-1 rounded-full bg-clay/10 px-2.5 py-1 text-clay">
                <CalendarDays className="size-3.5" aria-hidden />{next.days === 0 ? "오늘 시험" : `D-${next.days}`} · {shortDate(next.schedule.examDate!)}{next.applying && " · 접수 중"}
              </span>
            )}
            {respondents !== null && <span className="flex items-center gap-1 rounded-full bg-paper px-2.5 py-1 text-ink-soft"><Users className="size-3.5" aria-hidden />응시자 {respondents.toLocaleString("ko-KR")}명</span>}
            {rating !== null && <span className="flex items-center gap-1 rounded-full bg-[#fdf3dc] px-2.5 py-1 text-[#8a5a00]"><Star className="size-3.5 fill-[#f2b83a] text-[#d9a21b]" aria-hidden />{rating.toFixed(1)}</span>}
            {user && cert.exams.length > 0 && <span className="rounded-full bg-paper px-2.5 py-1 text-ink-soft">내 진행 {doneCount}/{cert.exams.length}회차</span>}
          </div>

          <div className="mt-4 hidden lg:block">
            <Link href={dailyHref} className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink-soft">
              {user ? "오늘의 10문제 풀기" : "회원가입하고 오늘의 10문제 풀기"}<ArrowRight className="size-4" />
            </Link>
          </div>

          <div className="mt-4">
            {/* 자격증을 바꾸면 탭도 첫 탭(회차)부터 다시 시작한다 */}
            <LicenseTabs key={cert.code} tabs={tabs} />
          </div>
        </main>
      </div>

      {/* 좁은 화면: 엄지가 닿는 아래쪽에 고정 */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-white/95 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
        <Link href={dailyHref} className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-ink text-[15px] font-semibold text-white active:bg-ink-soft">
          {user ? "오늘의 10문제 풀기" : "회원가입하고 오늘의 10문제 풀기"}<ArrowRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}
