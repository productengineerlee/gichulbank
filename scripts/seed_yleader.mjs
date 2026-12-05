// 청소년지도사 2급·3급 1차 기출(객관식)을 등록한다. 원본: data/yleader/{급}-{회차}-{교시}.json
// 사용: node scripts/seed_yleader.mjs             → 회차 하나로 합쳐 등록(yleader2-34: 1·2교시 160문항)
//       node scripts/seed_yleader.mjs --split     → 교시별로 나눠 등록(yleader2-34-1, yleader2-34-2)
//       node scripts/seed_yleader.mjs --dry-run   → DB에 쓰지 않고 데이터만 검사
//       node scripts/seed_yleader.mjs --activate  → 해설까지 채운 뒤 자격증 공개(그 전에는 숨김 is_active=false)
// 1급은 객관식 70 + 주관식 30(71~100번). 주관식은 type "text", 빈칸이 여러 개면 빈칸별로 채점한다(src/lib/text-answer.ts).
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { createClient } from "@supabase/supabase-js";

function loadEnv(filePath) {
  for (const raw of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const idx = line.indexOf("=");
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
}

const root = process.cwd();
const dryRun = process.argv.includes("--dry-run");
const split = process.argv.includes("--split");
const activate = process.argv.includes("--activate");

// 과목 코드(교시·급이 달라도 같은 과목은 같은 코드)
const SUBJECT_CODES = {
  "청소년육성제도론": "policy-system",
  "청소년지도방법론": "guidance-methods",
  "청소년심리 및 상담": "psychology-counseling",
  "청소년문화": "culture",
  "청소년활동": "activities",
  "청소년복지": "welfare",
  "청소년프로그램 개발과 평가": "program-development",
  "청소년문제와 보호": "problems-protection",
  "청소년연구방법론": "research-methods",
  "청소년 인권과 참여": "rights-participation",
  "청소년정책론": "youth-policy",
  "청소년기관 운영": "agency-management",
  "청소년지도자론": "leader-theory",
};

// 교시별 시험시간(분)은 시행 공고 기준
const LEVELS = [
  { level: 1, cert: { code: "yleader1", name: "청소년지도사 1급", description: "청소년지도사 1급 국가자격시험 1차 기출문제 기반 문제풀이", sort_order: 10 }, gyosi: { 1: 100 } },
  { level: 2, cert: { code: "yleader2", name: "청소년지도사 2급", description: "청소년지도사 2급 국가자격시험 1차 기출문제 기반 문제풀이", sort_order: 11 }, gyosi: { 1: 80, 2: 80 } },
  { level: 3, cert: { code: "yleader3", name: "청소년지도사 3급", description: "청소년지도사 3급 국가자격시험 1차 기출문제 기반 문제풀이", sort_order: 12 }, gyosi: { 1: 80, 2: 60 } },
];
const ROUNDS = { 34: 2026 };
// 과목당 20문항·100점(문항당 5점). 과목 40점 미만 과락, 전 과목 평균 60점 이상 합격
const QUESTION_SCORE = 5;

function loadGyosi(level, round, gyosi) {
  const file = path.join(root, "data", "yleader", `${level}-${round}-${gyosi}.json`);
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const list = Object.keys(data).map(Number).sort((a, b) => a - b).map((n) => data[String(n)]);
  list.forEach((q, i) => {
    const where = `${level}급 ${round}회 ${gyosi}교시 ${i + 1}번`;
    if (q.gyosiNumber !== i + 1) throw new Error(`${where}: 문항 번호가 이어지지 않습니다`);
    if (!SUBJECT_CODES[q.subject]) throw new Error(`${where}: 모르는 과목 ${q.subject}`);
    if (q.type === "text") {
      if (q.choices.length) throw new Error(`${where}: 주관식인데 보기가 있습니다`);
      if (!q.correct) throw new Error(`${where}: 주관식 대표 정답이 없습니다`);
      if (q.blanks && !q.blanks.every((label) => q.accepted.some((a) => a.startsWith(`${label}=`)))) throw new Error(`${where}: 빈칸별 정답이 빠졌습니다`);
    } else {
      if (q.choices.length !== 5) throw new Error(`${where}: 보기 ${q.choices.length}개`);
      if (!q.choices.some((c) => c.label === q.answer)) throw new Error(`${where}: 정답 ${q.answer}에 맞는 보기가 없습니다`);
    }
    if (!q.stem.trim()) throw new Error(`${where}: 지문이 비었습니다`);
  });
  return list;
}

/** 등록할 시험 목록: 합치면 회차당 1개(번호 1..N 이어 붙임), 나누면 교시마다 1개 */
function plannedExams({ level, cert, gyosi }, round) {
  const year = ROUNDS[round];
  const parts = Object.keys(gyosi).map(Number).map((g) => ({ gyosi: g, minutes: gyosi[g], questions: loadGyosi(level, round, g) }));
  const make = (slug, title, label, picked) => {
    const questions = picked.flatMap((p) => p.questions);
    const subjects = [...new Set(questions.map((q) => q.subject))];
    return {
      slug, title,
      description: `${year}년 제${round}회 청소년지도사 ${level}급 1차 ${label} 기출문제(${subjects.length}과목 ${questions.length}문항)입니다.`,
      duration: picked.reduce((sum, p) => sum + p.minutes, 0),
      subjects, questions,
      total: subjects.length * 20 * QUESTION_SCORE,
    };
  };
  if (split) return parts.map((p) => make(`${cert.code}-${round}-${p.gyosi}`, `${year}년 제${round}회 ${cert.name} ${p.gyosi}교시 기출문제`, `${p.gyosi}교시`, [p]));
  const label = parts.length > 1 ? `1~${parts.length}교시` : "1교시";
  return [make(`${cert.code}-${round}`, `${year}년 제${round}회 ${cert.name} 기출문제`, label, parts)];
}

async function seedExam(admin, certId, plan) {
  const existing = await admin.from("exams").select("id").eq("slug", plan.slug).maybeSingle();
  if (existing.data) {
    console.log(`skip ${plan.slug}: already exists`);
    return;
  }
  const { data: exam, error: examErr } = await admin.from("exams").insert({
    slug: plan.slug, title: plan.title, description: plan.description,
    kind: "quiz", status: "published", duration_minutes: plan.duration,
    passing_score: plan.total * 0.6, total_score: plan.total, fixed_order: true,
    certification_id: certId, published_at: new Date().toISOString(),
  }).select("id").single();
  if (examErr) throw new Error(`${plan.slug} exam insert failed: ` + examErr.message);

  const { data: sections, error: sectionErr } = await admin.from("exam_sections").insert(
    plan.subjects.map((title, i) => ({ exam_id: exam.id, code: SUBJECT_CODES[title], title, max_score: 20 * QUESTION_SCORE, min_score: 20 * QUESTION_SCORE * 0.4, sort_order: i + 1 })),
  ).select("id,title");
  if (sectionErr) throw new Error(`${plan.slug} sections insert failed: ` + sectionErr.message);
  const sectionId = Object.fromEntries(sections.map((s) => [s.title, s.id]));

  for (const [i, q] of plan.questions.entries()) {
    const number = i + 1;
    const isText = q.type === "text";
    const { data: inserted, error: qErr } = await admin.from("questions").insert({
      exam_id: exam.id, section_id: sectionId[q.subject], number, type: isText ? "text" : "single_choice",
      prompt: q.stem, score: QUESTION_SCORE, difficulty: 2, competency_tags: [q.tag], is_active: true,
      answer_format_hint: q.blanks ? `blanks:${q.blanks.join("|")}` : null,
    }).select("id").single();
    if (qErr) throw new Error(`${plan.slug} q${number} insert failed: ` + qErr.message);

    if (isText) {
      // 주관식: 대표 정답(correct_value)과 인정 답안(빈칸형은 "기호=답|답" 줄)
      const { error: keyErr } = await admin.from("answer_keys").insert({
        question_id: inserted.id, grading_type: "multiple_answers", correct_value: q.correct, accepted_values: q.accepted,
      });
      if (keyErr) throw new Error(`${plan.slug} q${number} answer_key insert failed: ` + keyErr.message);
      continue;
    }

    const { data: choices, error: choiceErr } = await admin.from("question_choices").insert(
      q.choices.map((c) => ({ question_id: inserted.id, label: String(c.label), content: c.content, sort_order: c.label })),
    ).select("id,label");
    if (choiceErr) throw new Error(`${plan.slug} q${number} choices insert failed: ` + choiceErr.message);
    const correct = choices.find((c) => c.label === String(q.answer));

    // 복수 정답(확정정답에서 여러 보기를 정답 처리한 문항)은 accepted_values 에 보기 번호를 함께 둔다
    const { error: keyErr } = await admin.from("answer_keys").insert({
      question_id: inserted.id, grading_type: "exact", correct_choice_id: correct.id,
      accepted_values: (q.acceptedAnswers ?? []).map(String),
    });
    if (keyErr) throw new Error(`${plan.slug} q${number} answer_key insert failed: ` + keyErr.message);
  }
  console.log(`${plan.slug}: seeded ${plan.questions.length} questions`);
}

async function main() {
  const plans = LEVELS.map((lv) => ({ lv, exams: Object.keys(ROUNDS).flatMap((round) => plannedExams(lv, Number(round))) }));
  for (const { lv, exams } of plans) {
    for (const e of exams) console.log(`${lv.cert.code} → ${e.slug} | ${e.questions.length}문항 ${e.duration}분 | 총점 ${e.total} 합격 ${e.total * 0.6} | ${e.subjects.join(", ")}`);
  }
  if (dryRun) return;

  loadEnv(path.join(root, ".env.local"));
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  for (const { lv, exams } of plans) {
    const current = await admin.from("certifications").select("id,is_active").eq("code", lv.cert.code).maybeSingle();
    const { data: cert, error: certErr } = await admin.from("certifications")
      .upsert({ ...lv.cert, is_active: activate || Boolean(current.data?.is_active) }, { onConflict: "code" })
      .select("id,is_active").single();
    if (certErr) throw new Error(`${lv.cert.code} certification upsert failed: ` + certErr.message);
    console.log(lv.cert.code, cert.id, "active:", cert.is_active);
    for (const plan of exams) await seedExam(admin, cert.id, plan);
  }
}

main().then(() => console.log(dryRun ? "DRY RUN OK" : "SEED DONE")).catch((err) => {
  console.error("SEED FAILED:", err.message);
  process.exit(1);
});
