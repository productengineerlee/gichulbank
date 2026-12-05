// 손해평가사 1차 기출(객관식 3과목 75문항)을 회차별 시험으로 등록한다. 원본: data/loss-assessor/{회차}.json
// 사용: node scripts/seed_loss_assessor.mjs             → 등록(loss-assessor-{회}: 75문항 90분). 새 회차는 숨김(exams.status=draft)
//       node scripts/seed_loss_assessor.mjs --dry-run   → DB에 쓰지 않고 데이터만 검사
//       node scripts/seed_loss_assessor.mjs --activate  → 해설까지 채운 뒤 공개(숨김 회차 status=published, 자격증 is_active=true)
// published_at: 12회는 처음 등록한 시각(2026-12-05) 그대로 두고, 옛 회차는 시행연도 12월 1일로 넣어 목록이 회차순으로 선다.
// 표 문항("image": true)은 data/loss-assessor/images/{회차}-q{번호}.png 를 question-images 버킷에 올린다.
// 복수정답(공단 전원정답 처리 등)은 "acceptedAnswers": [1,2,3,4] 로 두면 answer_keys.accepted_values 에 들어간다.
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
  "상법 보험편": "commercial-insurance-law",
  "농어업재해보험법령": "agri-disaster-insurance-law",
  "재배학 및 원예작물학": "crop-horticulture",
};
const CERT = { code: "loss-assessor", name: "손해평가사", description: "손해평가사 국가자격시험 1차 기출문제 기반 문제풀이", sort_order: 17 };
const ROUNDS = { 11: 2025, 12: 2026 };
// 1차: 3과목 75문항 90분, 과목당 25문항·100점(문항당 4점). 과목 40점 미만 과락, 전 과목 평균 60점 이상 합격
const DURATION = 90;
const QUESTIONS_PER_SUBJECT = 25;
const QUESTION_SCORE = 4;
const SUBJECT_SCORE = QUESTIONS_PER_SUBJECT * QUESTION_SCORE;

function loadRound(round) {
  const file = path.join(root, "data", "loss-assessor", `${round}.json`);
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const list = Object.keys(data).map(Number).sort((a, b) => a - b).map((n) => data[String(n)]);
  const counts = {};
  list.forEach((q, i) => {
    const where = `${round}회 ${i + 1}번`;
    if (q.gyosiNumber !== i + 1) throw new Error(`${where}: 문항 번호가 이어지지 않습니다`);
    if (!SUBJECT_CODES[q.subject]) throw new Error(`${where}: 모르는 과목 ${q.subject}`);
    if (q.choices.length !== 4) throw new Error(`${where}: 보기 ${q.choices.length}개`);
    if (!q.choices.every((c) => c.content.trim())) throw new Error(`${where}: 빈 보기가 있습니다`);
    if (!q.choices.some((c) => c.label === q.answer)) throw new Error(`${where}: 정답 ${q.answer}에 맞는 보기가 없습니다`);
    if (q.acceptedAnswers && !q.acceptedAnswers.every((a) => q.choices.some((c) => c.label === a))) throw new Error(`${where}: 복수정답 보기가 없습니다`);
    if (!q.stem.trim()) throw new Error(`${where}: 지문이 비었습니다`);
    if (q.image) {
      q.imagePath = path.join(root, "data", "loss-assessor", "images", `${round}-q${q.gyosiNumber}.png`);
      if (!fs.existsSync(q.imagePath)) throw new Error(`${where}: 이미지 파일이 없습니다 ${q.imagePath}`);
    }
    counts[q.subject] = (counts[q.subject] ?? 0) + 1;
  });
  const subjects = Object.keys(counts);
  if (subjects.length !== 3) throw new Error(`${round}회: 과목 수 ${subjects.length}`);
  for (const s of subjects) if (counts[s] !== QUESTIONS_PER_SUBJECT) throw new Error(`${round}회 ${s}: ${counts[s]}문항`);
  // 정답표를 손으로 옮겼으므로 정답 분포를 함께 확인한다
  const spread = [1, 2, 3, 4].map((a) => list.filter((q) => q.answer === a).length);
  if (Math.max(...spread) > list.length * 0.4) throw new Error(`${round}회: 정답이 한 번호에 몰렸습니다 ${spread}`);
  return { list, subjects, spread };
}

function plannedExams(round) {
  const year = ROUNDS[round];
  const { list, subjects, spread } = loadRound(round);
  const total = subjects.length * SUBJECT_SCORE;
  return {
    round, slug: `${CERT.code}-${round}`,
    title: `${year}년 제${round}회 ${CERT.name} 1차 기출문제`,
    description: `${year}년 제${round}회 ${CERT.name} 1차 기출문제(${subjects.join("·")} ${list.length}문항)입니다.`,
    duration: DURATION, subjects, questions: list, total, spread,
  };
}

async function seedExam(admin, certId, plan) {
  const existing = await admin.from("exams").select("id,status").eq("slug", plan.slug).maybeSingle();
  if (existing.data) {
    if (activate && existing.data.status !== "published") {
      const { error } = await admin.from("exams").update({ status: "published" }).eq("id", existing.data.id);
      if (error) throw new Error(`${plan.slug} publish failed: ` + error.message);
      console.log(`${plan.slug}: published`);
    } else console.log(`skip ${plan.slug}: already exists (${existing.data.status})`);
    return;
  }
  const { data: exam, error: examErr } = await admin.from("exams").insert({
    slug: plan.slug, title: plan.title, description: plan.description,
    kind: "quiz", status: activate ? "published" : "draft", duration_minutes: plan.duration,
    passing_score: plan.total * 0.6, total_score: plan.total, fixed_order: true,
    certification_id: certId, published_at: `${ROUNDS[plan.round]}-12-01T00:00:00+09:00`,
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
  const exams = Object.keys(ROUNDS).map((round) => plannedExams(Number(round)));
  for (const e of exams) {
    const images = e.questions.filter((q) => q.imagePath).map((q) => q.gyosiNumber);
    const multi = e.questions.filter((q) => q.acceptedAnswers).map((q) => q.gyosiNumber);
    console.log(`${e.slug} | ${e.questions.length}문항 ${e.duration}분 | 총점 ${e.total} 합격 ${e.total * 0.6} | ${e.subjects.join(", ")} | 정답분포 ${e.spread} | 그림 ${images.join(",") || "-"} | 복수정답 ${multi.join(",") || "-"}`);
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
