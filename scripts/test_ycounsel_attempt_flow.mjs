// 청소년상담사 1·2·3급 응시→선택과목 고르기→제출→채점 흐름 점검. 개발 서버(127.0.0.1:3000)가 떠 있어야 한다.
// 사용: node scripts/test_ycounsel_attempt_flow.mjs [--round 23]   (기본 24회)
// 임시 사용자는 끝나면 지운다. 숨김(status=draft) 회차는 검사하는 동안만 published 로 바꿨다가 되돌린다.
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
  const email = `codex-ycounsel-${stamp}@example.invalid`;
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
  async function raw(routePath, options = {}) {
    const response = await fetch(`${base}${routePath}`, { ...options, headers: { Cookie: cookieHeader(), ...(options.headers ?? {}) } });
    return { status: response.status, data: await response.json() };
  }
  async function api(routePath, options = {}) {
    const { status, data } = await raw(routePath, options);
    if (status >= 400) throw new Error(`${routePath}:${status}:${JSON.stringify(data)}`);
    return data;
  }
  return { userId, api, raw };
}

const json = (body) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const assert = (ok, message) => { if (!ok) throw new Error(message); };

async function loadExam(slug) {
  const { data: exam } = await admin.from("exams").select("id,total_score,passing_score").eq("slug", slug).single();
  const { data: sections } = await admin.from("exam_sections").select("id,code,title,elective_group,elective_pick").eq("exam_id", exam.id).order("sort_order");
  const { data: questions } = await admin.from("questions").select("id,number,section_id").eq("exam_id", exam.id).order("number");
  const ids = questions.map((q) => q.id);
  const { data: keys } = await admin.from("answer_keys").select("question_id,correct_choice_id,accepted_values").in("question_id", ids);
  const { data: choices } = await admin.from("question_choices").select("id,label").in("question_id", ids);
  const keyByQuestion = new Map(keys.map((k) => [k.question_id, k]));
  const labelById = new Map(choices.map((c) => [c.id, c.label]));
  const codeById = new Map(sections.map((s) => [s.id, s.code]));
  for (const q of questions) {
    q.section = codeById.get(q.section_id);
    q.correct = labelById.get(keyByQuestion.get(q.id).correct_choice_id);
    q.accepted = keyByQuestion.get(q.id).accepted_values;
    q.wrong = ["1", "2", "3", "4", "5"].find((label) => label !== q.correct && !q.accepted.includes(label));
  }
  const electives = sections.filter((s) => s.elective_group);
  return { exam, sections, questions, electives, pick: electives[0].elective_pick };
}

/** 한 번 응시: 선택과목 selection 으로 시작해 answerOf(q) 답을 내고 결과를 검사한다. */
async function run(slug, label, selection, answerOf, expect) {
  const info = await loadExam(slug);
  let userId, attemptId;
  try {
    const session = await makeSession();
    userId = session.userId;
    // 과목을 고르기 전에는 응시가 시작되지 않는다
    const first = await session.api(`/api/exams/${slug}/attempt`, { method: "POST" });
    assert(first.needsSelection === true && !first.attemptId, `${slug}: 선택 전 needsSelection 이 아님 ${JSON.stringify(first)}`);
    const started = await session.api(`/api/exams/${slug}/attempt`, json({ selectedSections: selection }));
    attemptId = started.attemptId;
    assert(JSON.stringify([...started.selectedSections].sort()) === JSON.stringify([...selection].sort()), `${slug}: selectedSections 저장 안 됨`);
    // 이어 풀기(본문 없이)도 같은 응시·같은 선택과목
    const resumed = await session.api(`/api/exams/${slug}/attempt`, { method: "POST" });
    assert(resumed.attemptId === attemptId && resumed.selectedSections.length === selection.length, `${slug}: 이어 풀기 실패`);

    const answers = Object.fromEntries(info.questions.flatMap((q) => {
      const value = answerOf(q, info);
      return value ? [[String(q.number), `${q.number}:${value}`]] : [];
    }));
    // 자동 저장: 고르지 않은 과목 답까지 보내도 저장은 고른 범위만
    await session.api(`/api/exams/${slug}/attempt/${attemptId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers, flagged: [] }) });
    const submitted = await session.api(`/api/exams/${slug}/submit`, json({ attemptId, answers, flagged: [] }));

    console.log(`--- ${slug} ${label} [${selection.join(",")}] ---`);
    console.log(`  total=${submitted.totalScore}/${submitted.maxScore} pass>=${submitted.passingScore} passed=${submitted.passed} questions=${submitted.questionCount} sections=${submitted.sections.map((s) => `${s.code}:${s.earnedScore}`).join(" ")}`);
    const requiredCount = info.sections.length - info.electives.length;
    assert(submitted.sections.length === requiredCount + info.pick, `${slug}: 채점 과목 수 ${submitted.sections.length}`);
    assert(submitted.sections.every((s) => !info.electives.some((e) => e.code === s.code) || selection.includes(s.code)), `${slug}: 고르지 않은 과목이 채점됨`);
    assert(submitted.questionCount === (requiredCount + info.pick) * 25, `${slug}: 채점 문항 수 ${submitted.questionCount}`);
    assert(submitted.maxScore === Number(info.exam.total_score), `${slug}: 만점 ${submitted.maxScore}`);
    assert(submitted.totalScore === expect.score, `${slug} ${label}: totalScore=${submitted.totalScore}, expected ${expect.score}`);
    assert(submitted.passed === expect.passed, `${slug} ${label}: passed=${submitted.passed}, expected ${expect.passed}`);

    const { data: rows } = await admin.from("attempt_answers").select("question_id").eq("attempt_id", attemptId);
    const allowed = new Set(info.questions.filter((q) => !info.electives.some((e) => e.code === q.section) || selection.includes(q.section)).map((q) => q.id));
    assert(rows.every((r) => allowed.has(r.question_id)), `${slug}: 고르지 않은 과목 답이 저장됨`);

    // 결과 다시 보기도 같은 범위
    const result = await session.api(`/api/exams/${slug}/result?attemptId=${attemptId}`);
    assert(result.totalScore === submitted.totalScore && result.sections.length === submitted.sections.length && result.questionCount === submitted.questionCount, `${slug}: 결과 다시 보기 불일치`);
  } finally {
    if (attemptId) await admin.from("attempts").delete().eq("id", attemptId);
    if (userId) await admin.auth.admin.deleteUser(userId);
  }
}

async function badSelection(slug, selection, label) {
  let userId;
  try {
    const session = await makeSession();
    userId = session.userId;
    const { status, data } = await session.raw(`/api/exams/${slug}/attempt`, json({ selectedSections: selection }));
    assert(status === 400, `${slug} ${label}: status ${status} ${JSON.stringify(data)}`);
    const { count } = await admin.from("attempts").select("id", { count: "exact", head: true }).eq("user_id", userId);
    assert(count === 0, `${slug} ${label}: 잘못된 선택인데 응시가 생김`);
    console.log(`--- ${slug} 잘못된 선택 거절(${label}) OK`);
  } finally {
    if (userId) await admin.auth.admin.deleteUser(userId);
  }
}

const correct = (q) => q.correct;
const wrong = (q) => q.wrong;
const isElective = (q, info) => info.electives.some((e) => e.code === q.section);

const round = process.argv.includes("--round") ? Number(process.argv[process.argv.indexOf("--round") + 1]) : 24;
const slugs = [1, 2, 3].map((level) => `ycounsel${level}-${round}`);
const { data: drafts } = await admin.from("exams").select("id,slug").in("slug", slugs).eq("status", "draft");
if (drafts?.length) {
  await admin.from("exams").update({ status: "published" }).in("id", drafts.map((d) => d.id));
  console.log("검사 동안 임시 공개:", drafts.map((d) => d.slug).join(", "));
}
try {
for (const slug of slugs) {
  const info = await loadExam(slug);
  const codes = info.electives.map((e) => e.code);
  const chosen = codes.slice(0, info.pick);
  const other = codes.slice(info.pick);
  const total = Number(info.exam.total_score);

  await badSelection(slug, codes.slice(0, info.pick + 1), "과목 수 초과");
  await badSelection(slug, ["supervision"], "선택과목 아님");

  // 전부 정답: 만점·합격
  await run(slug, "ALL CORRECT", chosen, correct, { score: total, passed: true });
  // 고른 과목은 정답, 고르지 않은 선택과목은 전부 오답 → 채점에서 빠지므로 만점
  await run(slug, "UNCHOSEN WRONG", chosen, (q, i) => (isElective(q, i) && !chosen.includes(q.section) ? wrong(q) : correct(q)), { score: total, passed: true });
  // 뒤쪽 선택과목을 골라도 동작
  await run(slug, "OTHER ELECTIVES", other.slice(0, info.pick), correct, { score: total, passed: true });
  // 전부 오답: 0점·불합격
  await run(slug, "ALL WRONG", chosen, wrong, { score: 0, passed: false });
  // 고른 선택과목 하나만 0점: 평균은 60점을 넘지만 과락이라 불합격
  await run(slug, "ELECTIVE ZERO (과락)", chosen, (q) => (q.section === chosen[0] ? wrong(q) : correct(q)), { score: total - 100, passed: false });
}

// 24회 3급 21번은 최종정답 ③·④ 복수정답: ④를 골라도 정답
if (round === 24) await run("ycounsel3-24", "Q21 복수정답 ④", ["youth-understanding"], (q) => (q.number === 21 ? "4" : q.correct), { score: 600, passed: true });
} finally {
  if (drafts?.length) {
    await admin.from("exams").update({ status: "draft" }).in("id", drafts.map((d) => d.id));
    console.log("다시 숨김:", drafts.map((d) => d.slug).join(", "));
  }
}

console.log("DONE");
