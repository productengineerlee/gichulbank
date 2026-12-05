// 청소년상담사 1·2·3급 1차 기출(객관식)을 등록한다. 원본: data/ycounsel/{급}-{회차}-{교시}.json
// 사용: node scripts/seed_ycounsel.mjs             → 회차 하나로 합쳐 등록(ycounsel1-24: 1·2교시 175문항)
//       node scripts/seed_ycounsel.mjs --dry-run   → DB에 쓰지 않고 데이터만 검사
//       node scripts/seed_ycounsel.mjs --activate  → 해설까지 채운 뒤 자격증 공개(그 전에는 숨김 is_active=false)
// 선택과목: 1·2급은 2교시 4과목 중 2과목, 3급은 2교시 청소년이해론·청소년수련활동론 중 1과목을 골라 응시한다.
// exam_sections.elective_group/elective_pick 으로 표시하고(마이그레이션 202612050016), 채점은 필수 + 고른 과목만 한다.
// 총점·합격점은 "응시하는 과목 수 × 100점" 기준(고르는 과목 수가 정해져 있으므로 시험마다 고정).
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
const activate = process.argv.includes("--activate");

// 과목 코드(급이 달라도 같은 과목은 같은 코드)
const SUBJECT_CODES = {
  "상담사 교육 및 사례지도": "supervision",
  "청소년 관련 법과 행정": "law-administration",
  "상담연구방법론의 실제": "research-practice",
  "비행상담": "delinquency",
  "성상담": "sexuality",
  "약물상담": "substance",
  "위기상담": "crisis",
  "청소년 상담의 이론과 실제": "counseling-theory-practice",
  "상담연구방법론의 기초": "research-basics",
  "심리측정 평가의 활용": "assessment-use",
  "이상심리": "abnormal-psychology",
  "진로상담": "career",
  "집단상담": "group",
  "가족상담": "family",
  "학업상담": "academic",
  "발달심리": "developmental-psychology",
  "집단상담의 기초": "group-basics",
  "심리측정 및 평가": "assessment",
  "상담이론": "counseling-theory",
  "학습이론": "learning-theory",
  "청소년이해론": "youth-understanding",
  "청소년수련활동론": "youth-activities",
};
const ELECTIVE_GROUP = "선택과목";

// 교시별 시험시간(분): 과목당 25분(1급 1교시 3과목 75분, 2교시 선택 2과목 50분 등)
const LEVELS = [
  { level: 1, cert: { code: "ycounsel1", name: "청소년상담사 1급", description: "청소년상담사 1급 국가자격시험 1차 기출문제 기반 문제풀이", sort_order: 13 }, gyosi: { 1: 75, 2: 50 }, pick: 2 },
  { level: 2, cert: { code: "ycounsel2", name: "청소년상담사 2급", description: "청소년상담사 2급 국가자격시험 1차 기출문제 기반 문제풀이", sort_order: 14 }, gyosi: { 1: 100, 2: 50 }, pick: 2 },
  { level: 3, cert: { code: "ycounsel3", name: "청소년상담사 3급", description: "청소년상담사 3급 국가자격시험 1차 기출문제 기반 문제풀이", sort_order: 15 }, gyosi: { 1: 100, 2: 50 }, pick: 1 },
];
const ROUNDS = { 24: 2025 };
// 과목당 25문항·100점(문항당 4점). 과목 40점 미만 과락, 응시 과목 평균 60점 이상 합격
const QUESTION_SCORE = 4;
const PER_SUBJECT = 25;
const SUBJECT_SCORE = PER_SUBJECT * QUESTION_SCORE;

function loadGyosi(level, round, gyosi) {
  const file = path.join(root, "data", "ycounsel", `${level}-${round}-${gyosi}.json`);
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const list = Object.keys(data).map(Number).sort((a, b) => a - b).map((n) => data[String(n)]);
  list.forEach((q, i) => {
    const where = `${level}급 ${round}회 ${gyosi}교시 ${i + 1}번`;
    if (q.gyosiNumber !== i + 1) throw new Error(`${where}: 문항 번호가 이어지지 않습니다`);
    if (!SUBJECT_CODES[q.subject]) throw new Error(`${where}: 모르는 과목 ${q.subject}`);
    if (typeof q.elective !== "boolean") throw new Error(`${where}: 필수/선택 구분이 없습니다`);
    if (q.choices.length !== 5) throw new Error(`${where}: 보기 ${q.choices.length}개`);
    if (!q.choices.some((c) => c.label === q.answer)) throw new Error(`${where}: 정답 ${q.answer}에 맞는 보기가 없습니다`);
    if (!q.stem.trim()) throw new Error(`${where}: 지문이 비었습니다`);
    if (q.image) {
      q.imagePath = path.join(root, "data", "ycounsel", "images", `${level}-${round}-${gyosi}-q${q.gyosiNumber}.png`);
      if (!fs.existsSync(q.imagePath)) throw new Error(`${where}: 이미지 파일이 없습니다 ${q.imagePath}`);
    }
  });
  return list;
}

function plannedExam({ level, cert, gyosi, pick }, round) {
  const year = ROUNDS[round];
  const parts = Object.keys(gyosi).map(Number).map((g) => ({ gyosi: g, minutes: gyosi[g], questions: loadGyosi(level, round, g) }));
  const questions = parts.flatMap((p) => p.questions);
  const subjects = [...new Set(questions.map((q) => q.subject))].map((title) => ({ title, elective: questions.find((q) => q.subject === title).elective }));
  for (const s of subjects) {
    const count = questions.filter((q) => q.subject === s.title).length;
    if (count !== PER_SUBJECT) throw new Error(`${cert.code} ${s.title}: ${count}문항`);
  }
  const required = subjects.filter((s) => !s.elective).length;
  const electives = subjects.filter((s) => s.elective).length;
  if (electives <= pick) throw new Error(`${cert.code}: 선택과목 ${electives}개 중 ${pick}개 선택은 맞지 않습니다`);
  const taken = required + pick;
  return {
    slug: `${cert.code}-${round}`,
    title: `${year}년 제${round}회 ${cert.name} 기출문제`,
    description: `${year}년 제${round}회 청소년상담사 ${level}급 1차 기출문제(필수 ${required}과목 + 선택 ${electives}과목 중 ${pick}과목, 응시 ${taken * PER_SUBJECT}문항)입니다.`,
    duration: parts.reduce((sum, p) => sum + p.minutes, 0),
    subjects, questions, pick,
    total: taken * SUBJECT_SCORE,
  };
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
    plan.subjects.map((s, i) => ({
      exam_id: exam.id, code: SUBJECT_CODES[s.title], title: s.title, max_score: SUBJECT_SCORE, min_score: SUBJECT_SCORE * 0.4, sort_order: i + 1,
      elective_group: s.elective ? ELECTIVE_GROUP : null, elective_pick: s.elective ? plan.pick : null,
    })),
  ).select("id,title");
  if (sectionErr) throw new Error(`${plan.slug} sections insert failed: ` + sectionErr.message);
  const sectionId = Object.fromEntries(sections.map((s) => [s.title, s.id]));

  for (const [i, q] of plan.questions.entries()) {
    const number = i + 1;
    let imageUrl = null;
    if (q.imagePath) {
      const objectPath = `${plan.slug}/q${number}.png`;
      const { error: uploadError } = await admin.storage.from("question-images").upload(objectPath, fs.readFileSync(q.imagePath), { contentType: "image/png", upsert: true });
      if (uploadError) throw new Error(`${plan.slug} q${number} image upload failed: ` + uploadError.message);
      imageUrl = `${admin.storage.from("question-images").getPublicUrl(objectPath).data.publicUrl}?v=${Date.now()}`;
    }
    const { data: inserted, error: qErr } = await admin.from("questions").insert({
      exam_id: exam.id, section_id: sectionId[q.subject], number, type: "single_choice",
      prompt: q.stem, score: QUESTION_SCORE, difficulty: 2, competency_tags: [q.tag], is_active: true, image_url: imageUrl,
    }).select("id").single();
    if (qErr) throw new Error(`${plan.slug} q${number} insert failed: ` + qErr.message);

    const { data: choices, error: choiceErr } = await admin.from("question_choices").insert(
      q.choices.map((c) => ({ question_id: inserted.id, label: String(c.label), content: c.content, sort_order: c.label })),
    ).select("id,label");
    if (choiceErr) throw new Error(`${plan.slug} q${number} choices insert failed: ` + choiceErr.message);
    const correct = choices.find((c) => c.label === String(q.answer));

    // 복수 정답(최종정답에서 여러 보기를 정답 처리한 문항)은 accepted_values 에 보기 번호를 함께 둔다
    const { error: keyErr } = await admin.from("answer_keys").insert({
      question_id: inserted.id, grading_type: "exact", correct_choice_id: correct.id,
      accepted_values: (q.acceptedAnswers ?? []).map(String),
    });
    if (keyErr) throw new Error(`${plan.slug} q${number} answer_key insert failed: ` + keyErr.message);
  }
  console.log(`${plan.slug}: seeded ${plan.questions.length} questions`);
}

async function main() {
  const plans = LEVELS.map((lv) => ({ lv, exams: Object.keys(ROUNDS).map((round) => plannedExam(lv, Number(round))) }));
  for (const { lv, exams } of plans) {
    for (const e of exams) {
      const subjects = e.subjects.map((s) => (s.elective ? `${s.title}(선택)` : s.title)).join(", ");
      console.log(`${lv.cert.code} → ${e.slug} | ${e.questions.length}문항 ${e.duration}분 | 총점 ${e.total} 합격 ${e.total * 0.6} | 선택 ${e.pick}과목 | ${subjects}`);
    }
  }
  if (dryRun) return;

  loadEnv(path.join(root, ".env.local"));
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  // 선택과목 컬럼(마이그레이션 202612050016)이 없으면 등록하지 않는다
  const probe = await admin.from("exam_sections").select("elective_group,elective_pick").limit(1);
  if (probe.error) throw new Error("exam_sections.elective_group 컬럼이 없습니다. supabase/migrations/202612050016_elective_sections.sql 을 먼저 실행하세요: " + probe.error.message);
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
