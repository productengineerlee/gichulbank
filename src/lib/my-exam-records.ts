import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { fetchByIds } from "@/lib/supabase/paging";
import { createClient } from "@/lib/supabase/server";
import { currentRun, getPracticeOrder, ROUND_PRACTICE_MODE, type PracticeAnswerRow } from "@/lib/round-practice";

/** 이번 연습 판의 진행. 연습모드 이어 풀기와 같은 규칙으로 센다. */
export type PracticeProgress = { answered: number; total: number; correct: number; lastAnsweredAt: string };

/** 회차 하나에 대한 내 기록 */
export type MyExamRecord = {
  /** 시험모드에서 채점된 최고 점수 */
  bestScore: number | null;
  /** 시험모드에서 아직 시간이 남은 풀던 응시 */
  inProgress: { answered: number } | null;
  /** 연습모드 진행(한 문항이라도 풀었을 때) */
  practice: PracticeProgress | null;
};

export const practiceDone = (practice: PracticeProgress | null) => Boolean(practice && practice.total > 0 && practice.answered >= practice.total);

/**
 * 로그인한 회원의 회차별 기록(시험모드 + 연습모드). 키는 회차 slug, 기록이 없는 회차는 들어 있지 않다.
 * 시험모드 응시는 회원 본인 권한(RLS)으로, 연습 답안은 확인한 회원 id 로만 걸러 읽는다.
 */
export async function getMyExamRecords(certificationId: string, slugs: string[]): Promise<Record<string, MyExamRecord>> {
  if (!slugs.length) return {};
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return {};

  const order = await getPracticeOrder(certificationId);
  const questionIds = slugs.flatMap((slug) => order[slug] ?? []);
  const admin = createAdminClient();
  const [{ data: attempts }, answers] = await Promise.all([
    supabase
      .from("attempts")
      .select("status,total_score,answered_count,expires_at,started_at,exams!inner(slug)")
      .eq("user_id", user.id)
      .in("exams.slug", slugs)
      .order("started_at", { ascending: false }),
    fetchByIds(questionIds, (chunk, from, to) => admin.from("practice_answers").select("id,question_id,is_correct,answered_at")
      .eq("user_id", user.id).eq("mode", ROUND_PRACTICE_MODE).in("question_id", chunk).order("id").range(from, to)).catch(() => [] as PracticeAnswerRow[]),
  ]);

  const records: Record<string, MyExamRecord> = {};
  const recordOf = (slug: string) => (records[slug] ??= { bestScore: null, inProgress: null, practice: null });

  const now = Date.now();
  for (const attempt of attempts ?? []) {
    const record = recordOf((attempt.exams as unknown as { slug: string }).slug);
    if (attempt.status === "graded" && attempt.total_score !== null) {
      const score = Number(attempt.total_score);
      record.bestScore = record.bestScore === null ? score : Math.max(record.bestScore, score);
    }
    // 최신순이라 처음 만난 진행 중 응시가 가장 최근 것이다.
    if (attempt.status === "in_progress" && !record.inProgress && new Date(attempt.expires_at).getTime() > now) {
      record.inProgress = { answered: attempt.answered_count };
    }
  }

  const answersByQuestion = Map.groupBy(answers, (answer) => answer.question_id);
  for (const slug of slugs) {
    const ids = order[slug] ?? [];
    const run = currentRun(ids, ids.flatMap((id) => answersByQuestion.get(id) ?? []));
    if (run && run.answered > 0) {
      recordOf(slug).practice = { answered: run.answered, total: run.total, correct: run.correct, lastAnsweredAt: run.lastAnsweredAt };
    }
  }
  return records;
}
