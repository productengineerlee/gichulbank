import "server-only";

import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll, fetchByIds, withRetry } from "@/lib/supabase/paging";

// PostgREST는 요청당 최대 1,000행만 돌려주고, .in() 목록은 URL 길이 제한이 있다. 대량 조회는
// fetchAll/fetchByIds로 id 정렬을 걸고 끝까지 나눠 읽는다. 다만 자격증 통계는 답안을 내려받아
// 세면 요청이 수백 건씩 나가므로 DB 함수(certification_question_stats)로 집계해서 받는다.

export type QuestionStat = {
  questionId: string;
  examSlug: string;
  examTitle: string;
  number: number;
  prompt: string;
  sectionCode: string;
  attemptCount: number;
  correctCount: number;
  accuracy: number;
};

export type SectionStat = { code: string; title: string; attemptCount: number; correctCount: number; accuracy: number; questionCount: number };
export type RoundQuestionStat = { number: number; attemptCount: number; correctCount: number; accuracy: number };
export type RoundStat = { examSlug: string; examTitle: string; questions: RoundQuestionStat[] };

export type CertificationStats = {
  questionCount: number;
  attemptCount: number;
  respondentCount: number;
  sectionStats: SectionStat[];
  roundStats: RoundStat[];
  hardestQuestions: QuestionStat[];
};

function accuracyOf(attemptCount: number, correctCount: number) {
  return attemptCount ? Number((correctCount / attemptCount * 100).toFixed(1)) : 0;
}

const HARDEST_MIN_ATTEMPTS = 5;
const HARDEST_LIMIT = 10;

/** certification_question_stats가 돌려주는 문항 한 줄: [question_id, exam_id, section_id, number, attempt_count, correct_count] */
type QuestionCountRow = [string, string, string, number, number, number];

async function computeCertificationStats(certificationId: string): Promise<CertificationStats> {
  const admin = createAdminClient();
  const { data: exams, error: examError } = await admin.from("exams").select("id,slug,title").eq("certification_id", certificationId);
  if (examError) throw new Error("자격증 시험 목록을 불러오지 못했습니다.");
  const examIds = (exams ?? []).map((exam) => exam.id);
  if (!examIds.length) return { questionCount: 0, attemptCount: 0, respondentCount: 0, sectionStats: [], roundStats: [], hardestQuestions: [] };
  const examById = new Map((exams ?? []).map((exam) => [exam.id, exam]));

  // 문항별 응시·정답 수는 DB 함수가 한 번에 집계한다(시드 + 채점된 답안, 관리자 응시 제외).
  const [sections, counts] = await Promise.all([
    fetchByIds(examIds, (ids, from, to) => admin.from("exam_sections").select("id,exam_id,code,title,sort_order").in("exam_id", ids).order("sort_order").order("id").range(from, to), "자격증 문항 구성을 불러오지 못했습니다."),
    withRetry("certification_question_stats", () => admin.rpc("certification_question_stats", { p_certification_id: certificationId }), "자격증 통계를 불러오지 못했습니다."),
  ]);
  const sectionById = new Map(sections.map((section) => [section.id, section]));
  const questions = ((counts ?? []) as QuestionCountRow[]).map(([id, examId, sectionId, number, attempt, correct]) => ({ id, examId, sectionId, number, attempt, correct }));

  // 지문(prompt)은 길어서 전부 받지 않고, 아래에서 "가장 어려운 문항"에 들어간 것만 따로 읽는다.
  const questionStats: QuestionStat[] = questions.map((question) => {
    const exam = examById.get(question.examId);
    return {
      questionId: question.id,
      examSlug: exam?.slug ?? "",
      examTitle: exam?.title ?? "",
      number: question.number,
      prompt: "",
      sectionCode: sectionById.get(question.sectionId)?.code ?? "",
      attemptCount: question.attempt,
      correctCount: question.correct,
      accuracy: accuracyOf(question.attempt, question.correct),
    };
  });

  // exam_sections는 sort_order로 정렬해 가져왔으므로, 코드별 첫 등장 순서가 곧 출제 과목 순서다.
  const orderedSectionCodes = [...new Map(sections.map((section) => [section.code, section.title])).entries()];
  const sectionStats: SectionStat[] = orderedSectionCodes.map(([code, title]) => {
    const matching = questionStats.filter((stat) => stat.sectionCode === code);
    const attempt = matching.reduce((sum, stat) => sum + stat.attemptCount, 0);
    const correct = matching.reduce((sum, stat) => sum + stat.correctCount, 0);
    return { code, title, attemptCount: attempt, correctCount: correct, accuracy: accuracyOf(attempt, correct), questionCount: matching.length };
  });

  // 회차 선택 시 그 회차 문항 전체를 번호순 막대그래프로 보여주기 위한 통계.
  const questionsByExam = new Map<string, RoundQuestionStat[]>();
  for (const stat of questionStats) {
    const list = questionsByExam.get(stat.examSlug) ?? [];
    list.push({ number: stat.number, attemptCount: stat.attemptCount, correctCount: stat.correctCount, accuracy: stat.accuracy });
    questionsByExam.set(stat.examSlug, list);
  }
  const roundStats: RoundStat[] = [...questionsByExam.entries()].map(([examSlug, list]) => ({
    examSlug,
    examTitle: questionStats.find((stat) => stat.examSlug === examSlug)?.examTitle ?? "",
    questions: list.sort((a, b) => a.number - b.number),
  }));

  const hardestQuestions = questionStats
    .filter((stat) => stat.attemptCount >= HARDEST_MIN_ATTEMPTS)
    .sort((a, b) => a.accuracy - b.accuracy || b.attemptCount - a.attemptCount || a.examSlug.localeCompare(b.examSlug) || a.number - b.number)
    .slice(0, HARDEST_LIMIT);
  if (hardestQuestions.length) {
    const { data: prompts, error: promptError } = await admin.from("questions").select("id,prompt").in("id", hardestQuestions.map((stat) => stat.questionId));
    if (promptError) throw new Error("자격증 통계를 불러오지 못했습니다.");
    const promptById = new Map((prompts ?? []).map((row) => [row.id, row.prompt]));
    for (const stat of hardestQuestions) stat.prompt = promptById.get(stat.questionId) ?? "";
  }

  const attemptCount = questionStats.reduce((sum, stat) => sum + stat.attemptCount, 0);

  // 응시자 수는 문항별 정오 데이터에 저장되지 않으므로, 시험(A형/B형)별로 가장 많이 응답된
  // 문항의 attemptCount(공백이 가장 적은 문항)를 그 시험의 응시자 수 근사치로 삼아 합산한다.
  const respondentByExam = new Map<string, number>();
  for (const stat of questionStats) {
    const current = respondentByExam.get(stat.examSlug) ?? 0;
    if (stat.attemptCount > current) respondentByExam.set(stat.examSlug, stat.attemptCount);
  }
  const respondentCount = [...respondentByExam.values()].reduce((sum, value) => sum + value, 0);

  return { questionCount: questionStats.length, attemptCount, respondentCount, sectionStats, roundStats, hardestQuestions };
}

export type WrongAnswerItem = {
  attemptId: string;
  examSlug: string;
  examTitle: string;
  submittedAt: string | null;
  number: number;
  prompt: string;
  sectionCode: string;
  choices: { label: string; content: string }[];
  selectedLabel: string | null;
  correctLabel: string | null;
  explanation: string | null;
};

export async function getWrongAnswerNotebook(userId: string, certificationId: string): Promise<WrongAnswerItem[]> {
  const admin = createAdminClient();
  const { data: exams, error: examError } = await admin.from("exams").select("id,slug,title").eq("certification_id", certificationId);
  if (examError) throw new Error("자격증 시험 목록을 불러오지 못했습니다.");
  const examIds = (exams ?? []).map((exam) => exam.id);
  if (!examIds.length) return [];
  const examById = new Map((exams ?? []).map((exam) => [exam.id, exam]));

  const attempts = await fetchAll((from, to) => admin
    .from("attempts").select("id,exam_id,submitted_at")
    .eq("user_id", userId).in("exam_id", examIds).in("status", ["submitted", "graded"])
    .order("id").range(from, to), "응시 기록을 불러오지 못했습니다.");
  const attemptIds = attempts.map((attempt) => attempt.id);
  if (!attemptIds.length) return [];
  const attemptById = new Map(attempts.map((attempt) => [attempt.id, attempt]));

  const wrongAnswers = await fetchByIds(attemptIds, (ids, from, to) => admin
    .from("attempt_answers").select("id,attempt_id,question_id,selected_choice_id")
    .eq("is_correct", false).in("attempt_id", ids)
    .order("id").range(from, to), "오답을 불러오지 못했습니다.");
  if (!wrongAnswers.length) return [];
  const questionIds = [...new Set(wrongAnswers.map((answer) => answer.question_id))];

  const errorMessage = "오답노트 문항 정보를 불러오지 못했습니다.";
  const [questions, choices, answerKeys, sections] = await Promise.all([
    fetchByIds(questionIds, (ids, from, to) => admin.from("questions").select("id,exam_id,section_id,number,prompt").in("id", ids).order("id").range(from, to), errorMessage),
    fetchByIds(questionIds, (ids, from, to) => admin.from("question_choices").select("id,question_id,label,content,sort_order").in("question_id", ids).order("question_id").order("sort_order").order("id").range(from, to), errorMessage),
    fetchByIds(questionIds, (ids, from, to) => admin.from("answer_keys").select("question_id,correct_choice_id,explanation").in("question_id", ids).order("question_id").range(from, to), errorMessage),
    fetchByIds(examIds, (ids, from, to) => admin.from("exam_sections").select("id,code").in("exam_id", ids).order("id").range(from, to), errorMessage),
  ]);
  const questionById = new Map(questions.map((question) => [question.id, question]));
  const keyByQuestion = new Map(answerKeys.map((key) => [key.question_id, key]));
  const choiceById = new Map(choices.map((choice) => [choice.id, choice]));
  const sectionCodeById = new Map(sections.map((section) => [section.id, section.code]));

  return wrongAnswers
    .map((answer) => {
      const question = questionById.get(answer.question_id);
      if (!question) return null;
      const exam = examById.get(question.exam_id);
      const attempt = attemptById.get(answer.attempt_id);
      const key = keyByQuestion.get(question.id);
      return {
        attemptId: answer.attempt_id,
        examSlug: exam?.slug ?? "",
        examTitle: exam?.title ?? "",
        submittedAt: attempt?.submitted_at ?? null,
        number: question.number,
        prompt: question.prompt,
        sectionCode: sectionCodeById.get(question.section_id) ?? "",
        choices: choices.filter((choice) => choice.question_id === question.id).map((choice) => ({ label: choice.label, content: choice.content })),
        selectedLabel: answer.selected_choice_id ? choiceById.get(answer.selected_choice_id)?.label ?? null : null,
        correctLabel: key?.correct_choice_id ? choiceById.get(key.correct_choice_id)?.label ?? null : null,
        explanation: key?.explanation ?? null,
      } satisfies WrongAnswerItem;
    })
    .filter((item): item is WrongAnswerItem => item !== null)
    .sort((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? "") || a.number - b.number);
}

/** 자격증 통계(정답률·응시자 수 등). 답안 수천 개를 읽어 계산하므로 10분 동안 재사용한다. */
export const getCertificationStats = unstable_cache(computeCertificationStats, ["certification-stats"], { revalidate: 600, tags: ["certification-stats"] });
