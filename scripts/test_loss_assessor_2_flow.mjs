// 손해평가사 2차(빈칸 부분점수·서술형 모범답안·계산형) 응시→제출→채점 흐름 점검.
// 개발 서버(127.0.0.1:3000)가 떠 있어야 한다. 임시 사용자는 끝나면 지운다.
// 사용: node scripts/test_loss_assessor_2_flow.mjs [slug]
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

for (const raw of fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf8").split(/\r?\n/)) {
  const line = raw.trim();
  if (!line || line.startsWith("#") || !line.includes("=")) continue;
  const index = line.indexOf("=");
  const key = line.slice(0, index).trim();
  let value = line.slice(index + 1).trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
  if (!process.env[key]) process.env[key] = value;
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const base = "http://127.0.0.1:3000";
const SLUG = process.argv[2] ?? "loss-assessor-12-2";

async function makeSession() {
  const email = `codex-loss2-${Date.now()}-${crypto.randomBytes(3).toString("hex")}@example.invalid`;
  const password = `Cdx!${crypto.randomBytes(18).toString("base64url")}`;
  const created = await admin.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { birth_date: "1990-01-02", terms_version: "2026-08-01", privacy_version: "2026-08-01" },
  });
  if (created.error) throw created.error;
  const cookies = [];
  const ssr = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => cookies,
      setAll(items) {
        for (const item of items) {
          const idx = cookies.findIndex((c) => c.name === item.name);
          if (!item.value) { if (idx >= 0) cookies.splice(idx, 1); }
          else if (idx >= 0) cookies[idx] = { name: item.name, value: item.value };
          else cookies.push({ name: item.name, value: item.value });
        }
      },
    },
  });
  const signed = await ssr.auth.signInWithPassword({ email, password });
  if (signed.error) throw signed.error;
  async function api(routePath, options = {}) {
    const response = await fetch(`${base}${routePath}`, { ...options, headers: { Cookie: cookies.map(({ name, value }) => `${name}=${value}`).join("; "), ...(options.headers ?? {}) } });
    const data = await response.json();
    if (!response.ok) throw new Error(`${routePath}:${response.status}:${JSON.stringify(data)}`);
    return data;
  }
  return { userId: created.data.user.id, api };
}

const { data: exam } = await admin.from("exams").select("id").eq("slug", SLUG).single();
const { data: questions } = await admin.from("questions").select("id,number,type,score,answer_format_hint,section_id").eq("exam_id", exam.id).order("number");
const { data: keys } = await admin.from("answer_keys").select("question_id,grading_type,correct_value,accepted_values").in("question_id", questions.map((q) => q.id));
const keyOf = new Map(keys.map((k) => [k.question_id, k]));
const blanksOf = (q) => q.answer_format_hint?.startsWith("blanks:") ? q.answer_format_hint.slice(7).split("|") : null;
const isEssay = (q) => q.answer_format_hint === "essay";

// 정답 답안: 계산형은 쉼표와 단위를 붙여서 낸다(단위 무시 채점 확인)
function correctAnswer(q) {
  const key = keyOf.get(q.id);
  const blanks = blanksOf(q);
  if (blanks) return JSON.stringify(Object.fromEntries(blanks.map((label) => [label, key.accepted_values.find((a) => a.startsWith(`${label}=`)).slice(label.length + 1).split("|")[0]])));
  if (isEssay(q)) return "분만 후 칼슘이 떨어져 기립불능";
  const value = Number(key.correct_value);
  // 원 미만 소수가 남는 답(tolerance)은 반올림한 정수로 내서 허용오차 채점을 확인한다
  if (key.grading_type === "absolute_tolerance") return `${Math.round(value).toLocaleString("en-US")}원`;
  return q.type === "decimal" ? `${value}%` : `${value.toLocaleString("en-US")}원`;
}
function wrongAnswer(q) {
  const blanks = blanksOf(q);
  if (blanks) return JSON.stringify(Object.fromEntries(blanks.map((label) => [label, "틀림"])));
  if (isEssay(q)) return "모름";
  return "1";
}

async function run(label, build, expect) {
  let userId, attemptId;
  try {
    const answers = Object.fromEntries(questions.map((q) => [String(q.number), build(q)]));
    const session = await makeSession();
    userId = session.userId;
    attemptId = (await session.api(`/api/exams/${SLUG}/attempt`, { method: "POST" })).attemptId;
    const r = await session.api(`/api/exams/${SLUG}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attemptId, answers, flagged: [] }) });
    console.log(`--- ${label} ---`);
    console.log(`total=${r.totalScore}/${r.maxScore} pass=${r.passingScore} passed=${r.passed} correct=${r.correctCount}/${r.questionCount}`);
    for (const s of r.sections) console.log(`  ${s.code}: ${s.earnedScore}/${s.maxScore} (min ${s.minScore}) correct ${s.correctCount}/${s.questionCount}`);
    if (Math.abs(r.totalScore - expect.total) > 0.011) throw new Error(`${label}: total ${r.totalScore}, expected ${expect.total}`);
    if (r.passed !== expect.passed) throw new Error(`${label}: passed ${r.passed}, expected ${expect.passed}`);
    const essays = r.questions.filter((q) => q.selfCheck);
    if (essays.length !== essayCount || essays.some((q) => q.awardedScore !== 0 || q.maxScore !== 0)) throw new Error(`${label}: 서술형 채점 제외가 안 됨`);
    // 저장값: 서술형 is_correct 는 비어 있고, 오답노트에는 서술형이 들어가지 않는다
    const { data: rows } = await admin.from("attempt_answers").select("question_id,is_correct,awarded_score").eq("attempt_id", attemptId);
    const essayIds = new Set(questions.filter(isEssay).map((q) => q.id));
    if (rows.filter((row) => essayIds.has(row.question_id)).some((row) => row.is_correct !== null)) throw new Error(`${label}: 서술형 is_correct 가 저장됨`);
    const { data: review } = await admin.from("review_items").select("question_id").eq("user_id", userId);
    if ((review ?? []).some((row) => essayIds.has(row.question_id))) throw new Error(`${label}: 서술형이 오답노트에 들어감`);
    if (expect.reviewCount !== undefined && (review ?? []).length !== expect.reviewCount) throw new Error(`${label}: 오답노트 ${review?.length}개, expected ${expect.reviewCount}`);
    if (expect.check) expect.check(r, rows);
    console.log(`  오답노트 ${review?.length ?? 0}개, 서술형 is_correct=null 확인`);
  } finally {
    if (userId) await admin.auth.admin.deleteUser(userId);
    if (attemptId) await admin.from("attempts").delete().eq("id", attemptId);
  }
}

// 회차마다 다른 값은 문항에서 셈한다: 채점 총점(서술형 제외), 서술형 수, 과목1 문항, 첫 빈칸 문항
const essayCount = questions.filter(isEssay).length;
const fullScore = questions.filter((q) => !isEssay(q)).reduce((sum, q) => sum + Number(q.score), 0);
const firstSection = questions.filter((q) => q.section_id === questions[0].section_id);
const firstSectionNumbers = new Set(firstSection.map((q) => q.number));
const firstSectionScore = firstSection.filter((q) => !isEssay(q)).reduce((sum, q) => sum + Number(q.score), 0);
const first = questions.find((q) => blanksOf(q)); // 첫 빈칸 문항: 마지막 칸만 틀리게 낸다
const firstBlanks = blanksOf(first).length;
const partial = Math.round(Number(first.score) * (firstBlanks - 1) / firstBlanks * 100) / 100;

await run("ALL CORRECT (단위·쉼표 붙여 입력)", correctAnswer, { total: fullScore, passed: true, reviewCount: 0 });
await run(`${first.number}번 빈칸 ${firstBlanks}칸 중 ${firstBlanks - 1}칸만 정답 (부분점수 ${partial})`, (q) => {
  if (q.id !== first.id) return correctAnswer(q);
  const value = JSON.parse(correctAnswer(q));
  value[blanksOf(q).at(-1)] = "틀림";
  return JSON.stringify(value);
}, {
  total: fullScore - Number(first.score) + partial, passed: true, reviewCount: 1,
  check: (r) => { const q1 = r.questions.find((q) => q.number === first.number); if (Math.abs(q1.awardedScore - partial) > 0.006 || q1.isCorrect) throw new Error("부분점수 이상: " + JSON.stringify(q1)); },
});
await run("과목1 전부 오답 (과락 불합격)", (q) => firstSectionNumbers.has(q.number) ? wrongAnswer(q) : correctAnswer(q), { total: fullScore - firstSectionScore, passed: false });
await run("ALL WRONG", wrongAnswer, { total: 0, passed: false });
console.log("LOSS ASSESSOR 2 FLOW OK");
