// 주택관리사보 기출을 회차별 시험으로 등록한다. 원본: data/housing-manager/{회차}-1.json(1차), {회차}-2.json(2차)
// 사용: node scripts/seed_housing_manager.mjs             → 등록. 새 시험은 숨김(exams.status=draft), 자격증도 공개 전이면 숨김
//       node scripts/seed_housing_manager.mjs --dry-run   → DB에 쓰지 않고 데이터만 검사
//       node scripts/seed_housing_manager.mjs --activate  → 해설까지 채운 뒤 공개(숨김 시험 status=published, 자격증 is_active=true)
// 1차: 회계원리·공동주택시설개론(1교시 80문항 100분) + 민법(2교시 40문항 50분)을 한 시험(120문항 150분)으로 묶는다. 민법은 81~120번.
// 2차: 주택관리관계법규·공동주택관리실무 80문항 100분. 객관식 1~48번, 주관식(빈칸) 49~80번. 번호는 문제지 그대로 두고 과목은 섹션으로 나눈다.
//   주관식은 빈칸이 여럿이면 칸별 부분 점수(@partial), 하나면 대표 정답 + 인정 답안.
// 모든 문항 2.5점, 과목당 40문항 100점. 과목 40점 미만 과락, 전 과목 평균 60점 이상 합격.
// published_at: 시행연도 12월 1일. 2차는 같은 회차 1차보다 1초 이르게 두어 목록에서 1차 바로 아래에 온다.
// 그림 문항("image": true)은 data/housing-manager/images/{회차}-{차수}-q{번호}.png 를 question-images 버킷에 올린다.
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
  회계원리: "accounting",
  공동주택시설개론: "housing-facilities",
  민법: "civil-law",
  주택관리관계법규: "housing-laws",
  공동주택관리실무: "housing-management-practice",
};
const CERT = { code: "housing-manager", name: "주택관리사보", description: "주택관리사보 자격시험 1·2차 기출문제 기반 문제풀이", sort_order: 18 };
const ROUNDS = { 27: 2024, 28: 2025, 29: 2026 };
const PARTS = {
  1: { label: "1차", minutes: 150, note: "1교시 회계원리·공동주택시설개론, 2교시 민법(81~120번)" },
  2: { label: "2차", minutes: 100, note: "객관식 1~48번, 주관식 49~80번" },
};
const QUESTION_SCORE = 2.5;
const QUESTIONS_PER_SUBJECT = 40;
const SUBJECT_SCORE = QUESTION_SCORE * QUESTIONS_PER_SUBJECT;

function loadPart(round, part) {
  const file = path.join(root, "data", "housing-manager", `${round}-${part}.json`);
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const list = Object.keys(data).map(Number).sort((a, b) => a - b).map((n) => data[String(n)]);
  const counts = {};
  list.forEach((q, i) => {
    const where = `${round}회 ${part}차 ${i + 1}번`;
    if (q.number !== i + 1) throw new Error(`${where}: 문항 번호가 이어지지 않습니다`);
    if (!SUBJECT_CODES[q.subject]) throw new Error(`${where}: 모르는 과목 ${q.subject}`);
    if (!q.stem.trim()) throw new Error(`${where}: 지문이 비었습니다`);
    if (q.type === "text") {
      if (q.choices.length) throw new Error(`${where}: 주관식인데 보기가 있습니다`);
      if (!q.correct) throw new Error(`${where}: 주관식 대표 정답이 없습니다`);
      if (q.blanks && !q.blanks.every((label) => q.accepted.some((a) => a.startsWith(`${label}=`)))) throw new Error(`${where}: 빈칸별 정답이 빠졌습니다`);
      if (q.blanks && !q.blanks.every((label) => q.stem.includes(`( ${label} )`))) throw new Error(`${where}: 지문에 빈칸 기호가 없습니다`);
    } else {
      if (q.choices.length !== 5) throw new Error(`${where}: 보기 ${q.choices.length}개`);
      if (!q.choices.every((c) => c.content.trim())) throw new Error(`${where}: 빈 보기가 있습니다`);
      if (!q.choices.some((c) => c.label === q.answer)) throw new Error(`${where}: 정답 ${q.answer}에 맞는 보기가 없습니다`);
    }
    if (q.image) {
      q.imagePath = path.join(root, "data", "housing-manager", "images", `${round}-${part}-q${q.number}.png`);
      if (!fs.existsSync(q.imagePath)) throw new Error(`${where}: 이미지 파일이 없습니다 ${q.imagePath}`);
    }
    counts[q.subject] = (counts[q.subject] ?? 0) + 1;
  });
  const subjects = Object.keys(counts);
  for (const s of subjects) if (counts[s] !== QUESTIONS_PER_SUBJECT) throw new Error(`${round}회 ${part}차 ${s}: ${counts[s]}문항`);
  // 정답표를 손으로 옮겼으므로 정답 분포를 함께 확인한다
  const choiceQs = list.filter((q) => q.type !== "text");
  const spread = [1, 2, 3, 4, 5].map((a) => choiceQs.filter((q) => q.answer === a).length);
  if (Math.max(...spread) > choiceQs.length * 0.35) throw new Error(`${round}회 ${part}차: 정답이 한 번호에 몰렸습니다 ${spread}`);
  return { list, subjects, spread };
}

function plannedExams(round) {
  const year = ROUNDS[round];
  return Object.keys(PARTS).map(Number).map((part) => {
    const { list, subjects, spread } = loadPart(round, part);
    const info = PARTS[part];
    const total = subjects.length * SUBJECT_SCORE;
    return {
      round, part, slug: part === 1 ? `${CERT.code}-${round}` : `${CERT.code}-${round}-2`,
      title: `${year}년 제${round}회 ${CERT.name} ${info.label} 기출문제`,
      description: `${year}년 제${round}회 ${CERT.name} ${info.label} 기출문제(${subjects.join("·")} ${list.length}문항, ${info.note})입니다.`,
      duration: info.minutes, subjects, questions: list, total, spread,
      // 같은 회차에서 1차가 위, 2차가 바로 아래
      publishedAt: new Date(new Date(`${year}-12-01T00:00:00+09:00`).getTime() - (part - 1) * 1000).toISOString(),
    };
  });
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
    kind: plan.part === 2 ? "mixed" : "quiz", status: activate ? "published" : "draft", duration_minutes: plan.duration,
    passing_score: plan.total * 0.6, total_score: plan.total, fixed_order: true,
    certification_id: certId, published_at: plan.publishedAt,
  }).select("id").single();
  if (examErr) throw new Error(`${plan.slug} exam insert failed: ` + examErr.message);

  const { data: sections, error: sectionErr } = await admin.from("exam_sections").insert(
    plan.subjects.map((title, i) => ({ exam_id: exam.id, code: SUBJECT_CODES[title], title, max_score: SUBJECT_SCORE, min_score: SUBJECT_SCORE * 0.4, sort_order: i + 1 })),
  ).select("id,title");
  if (sectionErr) throw new Error(`${plan.slug} sections insert failed: ` + sectionErr.message);
  const sectionId = Object.fromEntries(sections.map((s) => [s.title, s.id]));

  for (const q of plan.questions) {
    let imageUrl = null;
    if (q.imagePath) {
      const objectPath = `${plan.slug}/q${q.number}.png`;
      const { error: uploadError } = await admin.storage.from("question-images").upload(objectPath, fs.readFileSync(q.imagePath), { contentType: "image/png", upsert: true });
      if (uploadError) throw new Error(`${plan.slug} q${q.number} image upload failed: ` + uploadError.message);
      imageUrl = `${admin.storage.from("question-images").getPublicUrl(objectPath).data.publicUrl}?v=${Date.now()}`;
    }
    const isText = q.type === "text";
    const { data: inserted, error: qErr } = await admin.from("questions").insert({
      exam_id: exam.id, section_id: sectionId[q.subject], number: q.number, type: isText ? "text" : "single_choice",
      prompt: q.stem, score: QUESTION_SCORE, difficulty: 2, competency_tags: [q.tag], is_active: true, image_url: imageUrl,
      answer_format_hint: q.blanks ? `blanks:${q.blanks.join("|")}` : null,
    }).select("id").single();
    if (qErr) throw new Error(`${plan.slug} q${q.number} insert failed: ` + qErr.message);

    if (isText) {
      const { error: keyErr } = await admin.from("answer_keys").insert({
        question_id: inserted.id, grading_type: "multiple_answers", correct_value: q.correct, accepted_values: q.accepted,
      });
      if (keyErr) throw new Error(`${plan.slug} q${q.number} answer_key insert failed: ` + keyErr.message);
      continue;
    }
    const { data: choices, error: choiceErr } = await admin.from("question_choices").insert(
      q.choices.map((c) => ({ question_id: inserted.id, label: String(c.label), content: c.content, sort_order: c.label })),
    ).select("id,label");
    if (choiceErr) throw new Error(`${plan.slug} q${q.number} choices insert failed: ` + choiceErr.message);
    const correct = choices.find((c) => c.label === String(q.answer));
    const { error: keyErr } = await admin.from("answer_keys").insert({
      question_id: inserted.id, grading_type: "exact", correct_choice_id: correct.id, accepted_values: [],
    });
    if (keyErr) throw new Error(`${plan.slug} q${q.number} answer_key insert failed: ` + keyErr.message);
  }
  console.log(`${plan.slug}: seeded ${plan.questions.length} questions`);
}

async function main() {
  const exams = Object.keys(ROUNDS).flatMap((round) => plannedExams(Number(round)));
  for (const e of exams) {
    const images = e.questions.filter((q) => q.imagePath).map((q) => q.number);
    const texts = e.questions.filter((q) => q.type === "text").length;
    console.log(`${e.slug} | ${e.questions.length}문항(주관식 ${texts}) ${e.duration}분 | 총점 ${e.total} 합격 ${e.total * 0.6} | ${e.subjects.join(", ")} | 정답분포 ${e.spread} | 그림 ${images.join(",") || "-"}`);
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
