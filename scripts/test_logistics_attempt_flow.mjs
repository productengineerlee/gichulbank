// 물류관리사 응시→제출→채점 흐름 점검. 개발 서버(127.0.0.1:3000)가 떠 있어야 한다. 임시 사용자는 끝나면 지운다.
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
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const admin = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
const base = "http://127.0.0.1:3000";

async function makeSession() {
  const stamp = Date.now() + Math.random();
  const email = `codex-logistics-${stamp}@example.invalid`;
  const password = `Cdx!${crypto.randomBytes(18).toString("base64url")}`;
  const created = await admin.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { birth_date: "1990-01-02", terms_version: "2026-08-01", privacy_version: "2026-08-01" },
  });
  if (created.error) throw created.error;
  const userId = created.data.user.id;
  const cookies = [];
  const ssr = createServerClient(url, publishableKey, {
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
  if (signed.error || !signed.data.session) throw signed.error ?? new Error("SSR cookie missing");
  const cookieHeader = () => cookies.map(({ name, value }) => `${name}=${value}`).join("; ");
  async function api(routePath, options = {}) {
    const response = await fetch(`${base}${routePath}`, { ...options, headers: { Cookie: cookieHeader(), ...(options.headers ?? {}) } });
    const data = await response.json();
    if (!response.ok) throw new Error(`${routePath}:${response.status}:${JSON.stringify(data)}`);
    return data;
  }
  return { userId, api };
}

async function cleanup(userId, attemptId) {
  if (userId) await admin.auth.admin.deleteUser(userId);
  if (attemptId) await admin.from("attempts").delete().eq("id", attemptId);
}

// 복수정답(전항 정답 포함) 문항은 틀리게 고를 수 없으므로, 기대 점수·합격은 실제로 고른 답으로 다시 계산한다
async function run(SLUG, label, buildAnswers) {
  let userId, attemptId;
  try {
    const { data: exam } = await admin.from("exams").select("id").eq("slug", SLUG).single();
    const { data: questions } = await admin.from("questions").select("id,number,section_id,type").eq("exam_id", exam.id).order("number");
    const questionIds = questions.map((q) => q.id);
    const { data: keys } = await admin.from("answer_keys").select("question_id,correct_choice_id,accepted_values").in("question_id", questionIds);
    const { data: choices } = await admin.from("question_choices").select("id,question_id,label").in("question_id", questionIds);
    const keyByQuestion = new Map(keys.map((k) => [k.question_id, k]));
    const choiceById = new Map(choices.map((c) => [c.id, c]));

    const answers = buildAnswers(questions, keyByQuestion, choiceById);
    const earned = new Map();
    for (const q of questions) {
      const picked = answers[String(q.number)].split(":")[1];
      const key = keyByQuestion.get(q.id);
      const ok = picked === choiceById.get(key.correct_choice_id).label || (key.accepted_values ?? []).includes(picked);
      earned.set(q.section_id, (earned.get(q.section_id) ?? 0) + (ok ? 2.5 : 0));
    }
    const expectScore = [...earned.values()].reduce((a, b) => a + b, 0);
    const expectPassed = [...earned.values()].every((v) => v >= 40) && expectScore / earned.size >= 60;

    const session = await makeSession();
    userId = session.userId;
    const started = await session.api(`/api/exams/${SLUG}/attempt`, { method: "POST" });
    attemptId = started.attemptId;
    const submitted = await session.api(`/api/exams/${SLUG}/submit`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attemptId, answers, flagged: [] }),
    });

    console.log(`--- ${label} ---`);
    console.log(`totalScore=${submitted.totalScore} maxScore=${submitted.maxScore} passingScore=${submitted.passingScore} passed=${submitted.passed}`);
    for (const section of submitted.sections) console.log(`  section ${section.code}: earned=${section.earnedScore}/${section.maxScore} correct=${section.correctCount}/${section.questionCount}`);
    if (expectScore !== undefined && submitted.totalScore !== expectScore) throw new Error(`${SLUG} ${label}: totalScore=${submitted.totalScore}, expected ${expectScore}`);
    if (submitted.passed !== expectPassed) throw new Error(`${SLUG} ${label}: passed=${submitted.passed}, expected ${expectPassed}`);
    console.log(`diagnostics.sections=${submitted.diagnostics?.sections?.length} diagnostics.competencies=${submitted.diagnostics?.competencies?.length}`);
  } finally {
    await cleanup(userId, attemptId);
  }
}

const correctLabel = (q, keyByQuestion, choiceById) => choiceById.get(keyByQuestion.get(q.id).correct_choice_id).label;
const wrongLabel = (q, keyByQuestion, choiceById) => {
  const key = keyByQuestion.get(q.id);
  return ["1", "2", "3", "4", "5"].find((label) => label !== correctLabel(q, keyByQuestion, choiceById) && !(key.accepted_values ?? []).includes(label)) ?? correctLabel(q, keyByQuestion, choiceById);
};

// 1교시 3과목(300점), 2교시 2과목(200점). 과목 40점 미만 과락, 평균 60점 이상 합격.
const slugs = process.argv.slice(2).length ? process.argv.slice(2) : [24, 25, 26, 27, 28, 29, 30].flatMap((r) => [`logistics-${r}-1`, `logistics-${r}-2`]);
for (const slug of slugs) {
  await run(slug, "ALL CORRECT (만점, 합격)", (questions, k, c) =>
    Object.fromEntries(questions.map((q) => [String(q.number), `${q.number}:${correctLabel(q, k, c)}`])));
  await run(slug, "ALL WRONG (0점, 불합격)", (questions, k, c) =>
    Object.fromEntries(questions.map((q) => [String(q.number), `${q.number}:${wrongLabel(q, k, c)}`])));
  // 첫 과목만 전부 틀리면: 1교시는 평균 66.7점이지만 과락이라 불합격
  await run(slug, "ONE SUBJECT ZERO (과락 불합격)", (questions, k, c) => {
    const firstSection = questions[0].section_id;
    return Object.fromEntries(questions.map((q) => [String(q.number), `${q.number}:${q.section_id === firstSection ? wrongLabel(q, k, c) : correctLabel(q, k, c)}`]));
  });
  // 과목마다 앞 16문항만 맞히면 과목 40점(과락 경계 통과)이지만 평균 40점이라 불합격, 24문항씩이면 60점 합격
  for (const [count, pass] of [[16, false], [24, true]]) {
    await run(slug, `EACH SUBJECT ${count}/40 (${pass ? "합격" : "불합격"})`, (questions, k, c) => {
      const seen = new Map();
      return Object.fromEntries(questions.map((q) => {
        const n = (seen.get(q.section_id) ?? 0) + 1; seen.set(q.section_id, n);
        return [String(q.number), `${q.number}:${n <= count ? correctLabel(q, k, c) : wrongLabel(q, k, c)}`];
      }));
    });
  }
}
console.log("LOGISTICS ATTEMPT FLOW OK");
