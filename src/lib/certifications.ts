import "server-only";

import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchByIds } from "@/lib/supabase/paging";
import { shortExamTitle } from "@/lib/exam-label";

export type CertificationSummary = {
  id: string; code: string; name: string; description: string | null; examCount: number; mockCount: number; questionCount: number;
  /** 가장 최근 기출 회차를 짧게 줄인 이름(예: "80회 심화"). 기출이 없으면 null */
  latestExamLabel: string | null;
};

/** 기출이 아닌 예상문제(모의고사) 세트는 slug 에 "-mock-" 을 넣어 구분한다. 예: sazor2-mock-01 */
export const isMockExamSlug = (slug: string) => slug.includes("-mock-");

export type CertificationSchedule = {
  id: string;
  roundName: string;
  examDate: string | null;
  applyStart: string | null;
  applyEnd: string | null;
  notes: string | null;
  memo: string | null;
};

export type CertificationExam = { slug: string; title: string; durationMinutes: number; questionCount: number; totalScore: number };

export type CertificationDetail = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  schedules: CertificationSchedule[];
  exams: CertificationExam[];
};

/** 제목의 회차 번호(제80회)가 가장 큰 회차. 번호가 없으면 가장 늦게 공개된 회차. */
function latestExam<T extends { title: string; published_at: string | null }>(exams: T[]): T | null {
  const roundOf = (title: string) => Number(title.match(/제\s*(\d+)\s*회/)?.[1] ?? -1);
  return [...exams].sort((a, b) => roundOf(b.title) - roundOf(a.title) || (b.published_at ?? "").localeCompare(a.published_at ?? ""))[0] ?? null;
}

async function loadCertifications(): Promise<CertificationSummary[]> {
  const admin = createAdminClient();
  const { data: certifications, error } = await admin
    .from("certifications")
    .select("id,code,name,description")
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw new Error("자격증 목록을 불러오지 못했습니다.");
  if (!certifications?.length) return [];

  const { data: exams, error: examError } = await admin
    .from("exams")
    .select("certification_id,slug,title,published_at,questions(count)")
    .in("certification_id", certifications.map((cert) => cert.id))
    .eq("status", "published");
  if (examError) throw new Error("자격증 시험 수를 불러오지 못했습니다.");

  // 자격증 이름 가나다순으로 보여 준다.
  const byName = [...certifications].sort((a, b) => a.name.localeCompare(b.name, "ko"));
  return byName.map((cert) => {
    const certExams = (exams ?? []).filter((exam) => exam.certification_id === cert.id);
    // questions(count) 는 PostgREST 집계 임베드라 [{ count }] 형태로 온다.
    const questionCount = certExams.reduce((sum, exam) => sum + ((exam.questions as unknown as { count: number }[])[0]?.count ?? 0), 0);
    const mockCount = certExams.filter((exam) => isMockExamSlug(exam.slug)).length;
    const latest = latestExam(certExams.filter((exam) => !isMockExamSlug(exam.slug)));
    return { ...cert, examCount: certExams.length - mockCount, mockCount, questionCount, latestExamLabel: latest ? shortExamTitle(latest.title, cert.name) : null };
  });
}

async function loadCertification(code: string): Promise<CertificationDetail | null> {
  const admin = createAdminClient();
  const { data: cert, error } = await admin
    .from("certifications")
    .select("id,code,name,description")
    .eq("code", code)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw new Error("자격증을 불러오지 못했습니다.");
  if (!cert) return null;

  const [{ data: schedules, error: scheduleError }, { data: exams, error: examError }] = await Promise.all([
    admin.from("certification_schedules").select("id,round_name,exam_date,apply_start,apply_end,notes,memo").eq("certification_id", cert.id).order("sort_order"),
    admin.from("exams").select("id,slug,title,duration_minutes,total_score").eq("certification_id", cert.id).eq("status", "published").order("published_at", { ascending: false }),
  ]);
  if (scheduleError || examError || !exams) throw new Error("자격증 상세 정보를 불러오지 못했습니다.");

  const examIds = exams.map((exam) => exam.id);
  // 사회복지사 1급처럼 문항이 1,000개를 넘는 자격증도 있어 끝까지 나눠 읽는다(PostgREST 1,000행 제한).
  const questions = await fetchByIds(examIds, (ids, from, to) =>
    admin.from("questions").select("id,exam_id").in("exam_id", ids).eq("is_active", true).order("id").range(from, to), "자격증 문항 수를 불러오지 못했습니다.");

  return {
    id: cert.id,
    code: cert.code,
    name: cert.name,
    description: cert.description,
    schedules: (schedules ?? []).map((schedule) => ({
      id: schedule.id, roundName: schedule.round_name, examDate: schedule.exam_date,
      applyStart: schedule.apply_start, applyEnd: schedule.apply_end, notes: schedule.notes, memo: schedule.memo,
    })),
    exams: exams.map((exam) => ({
      slug: exam.slug, title: exam.title, durationMinutes: exam.duration_minutes, totalScore: Number(exam.total_score),
      questionCount: questions.filter((question) => question.exam_id === exam.id).length,
    })),
  };
}

// 자격증 목록·상세(회차·문항 수·일정)는 자주 바뀌지 않으므로 10분 동안 재사용한다.
// 관리자가 시험·문항·일정을 고치면 updateTag("certifications") 로 바로 비운다.
export const listCertifications = unstable_cache(loadCertifications, ["certifications-list-v2"], { revalidate: 600, tags: ["certifications"] });
export const getCertification = unstable_cache(loadCertification, ["certification-detail"], { revalidate: 600, tags: ["certifications"] });
