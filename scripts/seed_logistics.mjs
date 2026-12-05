// 물류관리사 기출(객관식 5과목 200문항)을 교시별 시험으로 등록한다. 원본: data/logistics/{회차}-{교시}.json
// 사용: node scripts/seed_logistics.mjs             → 교시별 등록(logistics-30-1: 120문항, logistics-30-2: 80문항)
//       node scripts/seed_logistics.mjs --dry-run   → DB에 쓰지 않고 데이터만 검사
//       node scripts/seed_logistics.mjs --activate  → 해설까지 채운 뒤 자격증 공개(그 전에는 숨김 is_active=false)
// 그림 문항("image": true)은 data/logistics/images/{회차}-{교시}-q{번호}.png 를 question-images 버킷에 올린다.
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

const SUBJECT_CODES = {
  "물류관리론": "logistics-management",
  "화물운송론": "freight-transport",
  "국제물류론": "international-logistics",
  "보관하역론": "storage-handling",
  "물류관련법규": "logistics-law",
};
const CERT = { code: "logistics", name: "물류관리사", description: "물류관리사 국가자격시험 기출문제 기반 문제풀이", sort_order: 16 };
// 1교시 3과목 120분, 2교시 2과목 80분 (시행 공고 기준)
const GYOSI = { 1: { minutes: 120, subjects: 3 }, 2: { minutes: 80, subjects: 2 } };
const ROUNDS = { 24: 2020, 25: 2021, 26: 2022, 27: 2023, 28: 2024, 29: 2025, 30: 2026 };
// 과목당 40문항·100점(문항당 2.5점). 과목 40점 미만 과락, 전 과목 평균 60점 이상 합격
const QUESTIONS_PER_SUBJECT = 40;
const QUESTION_SCORE = 2.5;
const SUBJECT_SCORE = QUESTIONS_PER_SUBJECT * QUESTION_SCORE;

function loadGyosi(round, gyosi) {
  const file = path.join(root, "data", "logistics", `${round}-${gyosi}.json`);
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const list = Object.keys(data).map(Number).sort((a, b) => a - b).map((n) => data[String(n)]);
  const counts = {};
  list.forEach((q, i) => {
    const where = `${round}회 ${gyosi}교시 ${i + 1}번`;
    if (q.gyosiNumber !== i + 1) throw new Error(`${where}: 문항 번호가 이어지지 않습니다`);
    if (!SUBJECT_CODES[q.subject]) throw new Error(`${where}: 모르는 과목 ${q.subject}`);
    if (q.choices.length !== 5) throw new Error(`${where}: 보기 ${q.choices.length}개`);
    if (!q.choices.every((c) => c.content.trim())) throw new Error(`${where}: 빈 보기가 있습니다`);
    if (!q.choices.some((c) => c.label === q.answer)) throw new Error(`${where}: 정답 ${q.answer}에 맞는 보기가 없습니다`);
    if (!q.stem.trim()) throw new Error(`${where}: 지문이 비었습니다`);
    if (q.image) {
      q.imagePath = path.join(root, "data", "logistics", "images", `${round}-${gyosi}-q${q.gyosiNumber}.png`);
      if (!fs.existsSync(q.imagePath)) throw new Error(`${where}: 이미지 파일이 없습니다 ${q.imagePath}`);
    }
    counts[q.subject] = (counts[q.subject] ?? 0) + 1;
  });
  // 정답표를 손으로 옮겼으므로 과목별 문항 수와 정답 분포를 함께 확인한다
  const subjects = Object.keys(counts);
  if (subjects.length !== GYOSI[gyosi].subjects) throw new Error(`${round}회 ${gyosi}교시: 과목 수 ${subjects.length}`);
  for (const s of subjects) if (counts[s] !== QUESTIONS_PER_SUBJECT) throw new Error(`${round}회 ${gyosi}교시 ${s}: ${counts[s]}문항`);
  const spread = [1, 2, 3, 4, 5].map((a) => list.filter((q) => q.answer === a).length);
  if (Math.max(...spread) > list.length * 0.35) throw new Error(`${round}회 ${gyosi}교시: 정답이 한 번호에 몰렸습니다 ${spread}`);
  return { list, subjects, spread };
}

function plannedExams(round) {
  const year = ROUNDS[round];
  return Object.keys(GYOSI).map(Number).map((g) => {
    const { list, subjects, spread } = loadGyosi(round, g);
    const total = subjects.length * SUBJECT_SCORE;
    return {
      slug: `${CERT.code}-${round}-${g}`,
      title: `${year}년 제${round}회 ${CERT.name} ${g}교시 기출문제`,
      description: `${year}년 제${round}회 ${CERT.name} ${g}교시 기출문제(${subjects.join("·")} ${list.length}문항)입니다.`,
      duration: GYOSI[g].minutes, subjects, questions: list, total, spread,
    };
  });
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
    plan.subjects.map((title, i) => ({ exam_id: exam.id, code: SUBJECT_CODES[title], title, max_score: SUBJECT_SCORE, min_score: SUBJECT_SCORE * 0.4, sort_order: i + 1 })),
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
    const { error: keyErr } = await admin.from("answer_keys").insert({
      question_id: inserted.id, grading_type: "exact", correct_choice_id: correct.id,
      accepted_values: (q.acceptedAnswers ?? []).map(String),
    });
    if (keyErr) throw new Error(`${plan.slug} q${number} answer_key insert failed: ` + keyErr.message);
  }
  console.log(`${plan.slug}: seeded ${plan.questions.length} questions`);
}

async function main() {
  const exams = Object.keys(ROUNDS).flatMap((round) => plannedExams(Number(round)));
  for (const e of exams) {
    const images = e.questions.filter((q) => q.imagePath).map((q) => q.gyosiNumber);
    console.log(`${e.slug} | ${e.questions.length}문항 ${e.duration}분 | 총점 ${e.total} 합격 ${e.total * 0.6} | ${e.subjects.join(", ")} | 정답분포 ${e.spread} | 그림 ${images.join(",") || "-"}`);
  }
  if (dryRun) return;

  loadEnv(path.join(root, ".env.local"));
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const current = await admin.from("certifications").select("id,is_active").eq("code", CERT.code).maybeSingle();
  const { data: cert, error: certErr } = await admin.from("certifications")
    .upsert({ ...CERT, is_active: activate || Boolean(current.data?.is_active) }, { onConflict: "code" })
    .select("id,is_active").single();
  if (certErr) throw new Error(`${CERT.code} certification upsert failed: ` + certErr.message);
  console.log(CERT.code, cert.id, "active:", cert.is_active);
  for (const plan of exams) await seedExam(admin, cert.id, plan);
}

main().then(() => console.log(dryRun ? "DRY RUN OK" : "SEED DONE")).catch((err) => {
  console.error("SEED FAILED:", err.message);
  process.exit(1);
});
