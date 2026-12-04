import "server-only";

import { createClient } from "@/lib/supabase/server";

/** 회차 하나에 대한 내 기록: 채점된 최고 점수와, 아직 시간이 남은 풀던 응시 */
export type MyExamRecord = { bestScore: number | null; inProgress: { answered: number } | null };

/**
 * 로그인한 회원의 회차별 기록. 회원 본인 권한(RLS)으로 읽는다.
 * 키는 회차 slug. 기록이 없는 회차는 들어 있지 않다.
 */
export async function getMyExamRecords(slugs: string[]): Promise<Record<string, MyExamRecord>> {
  if (!slugs.length) return {};
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return {};

  const { data, error } = await supabase
    .from("attempts")
    .select("status,total_score,answered_count,expires_at,started_at,exams!inner(slug)")
    .eq("user_id", user.id)
    .in("exams.slug", slugs)
    .order("started_at", { ascending: false });
  if (error || !data) return {};

  const now = Date.now();
  const records: Record<string, MyExamRecord> = {};
  for (const attempt of data) {
    const slug = (attempt.exams as unknown as { slug: string }).slug;
    const record = (records[slug] ??= { bestScore: null, inProgress: null });
    if (attempt.status === "graded" && attempt.total_score !== null) {
      const score = Number(attempt.total_score);
      record.bestScore = record.bestScore === null ? score : Math.max(record.bestScore, score);
    }
    // 최신순이라 처음 만난 진행 중 응시가 가장 최근 것이다.
    if (attempt.status === "in_progress" && !record.inProgress && new Date(attempt.expires_at).getTime() > now) {
      record.inProgress = { answered: attempt.answered_count };
    }
  }
  return records;
}
