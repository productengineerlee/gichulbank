// 손해평가사 2차 기출(서술·계산형 2과목)을 물음별 문항으로 등록한다. 원본: data/loss-assessor/{회차}-2.json
// 사용: node scripts/seed_loss_assessor_2.mjs             → 숨김 미리보기 자격증(loss-assessor-preview) 아래에 등록(관리자만 화면 확인 가능)
//       node scripts/seed_loss_assessor_2.mjs --dry-run   → DB에 쓰지 않고 데이터만 검사
//       node scripts/seed_loss_assessor_2.mjs --activate  → 손해평가사(loss-assessor) 자격증으로 옮겨 공개하고 미리보기 자격증을 지운다
// 문항 종류(kind)
//   blanks  빈칸형: 칸별 부분 점수(@partial)
//   essay   서술형: 자동 채점하지 않고 모범답안만 보여 준다(@selfcheck) → 과목 만점·합격 점수에서 뺀다
//   integer/decimal 계산형: 최종 값만 채점(쉼표·단위는 무시)
// 조건 표 이미지는 data/loss-assessor/images/{회차}-2-p{문제번호}.png 를 question-images 버킷에 올리고, 같은 문제의 물음마다 붙인다.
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

const CERT_CODE = "loss-assessor";
const PREVIEW = { code: "loss-assessor-preview", name: "손해평가사 2차(미리보기)", description: "공개 전 화면 확인용", sort_order: 99, is_active: false };
const SUBJECT_CODES = {
  "농작물재해보험 및 가축재해보험의 이론과 실무": "crop-livestock-insurance-practice",
  "농작물재해보험 및 가축재해보험 손해평가의 이론과 실무": "loss-assessment-practice",
};
const ROUNDS = { 11: 2025, 12: 2026 };
// 2차: 2과목 각 100점, 120분. 과목 40점 미만 과락, 평균 60점 이상 합격(서술형 점수는 자동 채점하지 않으므로 만점에서 뺀다)
const DURATION = 120;

function loadRound(round) {
  const file = path.join(root, "data", "loss-assessor", `${round}-2.json`);
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  const sum = {};
  list.forEach((q, i) => {
    const where = `${round}회 2차 ${i + 1}번`;
    if (q.number !== i + 1) throw new Error(`${where}: 번호가 이어지지 않습니다`);
    if (!SUBJECT_CODES[q.subject]) throw new Error(`${where}: 모르는 과목 ${q.subject}`);
    if (!(q.score > 0)) throw new Error(`${where}: 배점이 없습니다`);
    if (!q.stem.trim() || !q.correct || !q.explanation?.trim()) throw new Error(`${where}: 지문·정답·해설이 비었습니다`);
    if (q.kind === "blanks") {
      if (!q.blanks?.length || q.blanks.some((label) => !q.accepted.some((a) => a.startsWith(`${label}=`)))) throw new Error(`${where}: 빈칸 정답이 모자랍니다`);
    } else if (q.kind === "integer" || q.kind === "decimal") {
      if (!Number.isFinite(Number(q.value))) throw new Error(`${where}: 계산 정답이 숫자가 아닙니다 ${q.value}`);
    } else if (q.kind !== "essay") throw new Error(`${where}: 모르는 종류 ${q.kind}`);
    if (q.image) {
      q.imagePath = path.join(root, "data", "loss-assessor", "images", `${round}-2-p${q.image}.png`);
      if (!fs.existsSync(q.imagePath)) throw new Error(`${where}: 이미지 파일이 없습니다 ${q.imagePath}`);
    }
    const s = (sum[q.subject] ??= { total: 0, scored: 0 });
    s.total += q.score;
    if (q.kind !== "essay") s.scored += q.score;
  });
  for (const [subject, s] of Object.entries(sum)) if (s.total !== 100) throw new Error(`${round}회 2차 ${subject}: 배점 합계 ${s.total}`);
  return { list, sum };
}

function plannedExam(round) {
  const year = ROUNDS[round];
  const { list, sum } = loadRound(round);
  const subjects = Object.keys(sum);
  const total = subjects.reduce((acc, s) => acc + sum[s].scored, 0);
  return {
    slug: `${CERT_CODE}-${round}-2`,
    title: `${year}년 제${round}회 손해평가사 2차 기출문제`,
    description: `${year}년 제${round}회 손해평가사 2차 기출문제(${subjects.join("·")}, 20문제를 물음별 ${list.length}문항으로 나눔)입니다. 서술형은 모범답안만 보여 주고 점수에서 뺍니다.`,
    round, subjects, sum, questions: list, total,
  };
}

function keyFor(q) {
  if (q.kind === "blanks") return { grading_type: "multiple_answers", correct_value: q.correct, accepted_values: q.accepted };
  if (q.kind === "essay") return { grading_type: "multiple_answers", correct_value: q.correct, accepted_values: ["@selfcheck"] };
  // 원 단위 아래 소수가 남는 답(예: 604,843.2원)은 반올림·절사한 값도 맞게 tolerance로 받는다
  if (q.tolerance) return { grading_type: "absolute_tolerance", correct_value: q.value, tolerance: q.tolerance, accepted_values: [] };
  return { grading_type: "exact", correct_value: q.value, accepted_values: [] };
}

async function seedExam(admin, certId, plan, publishedAt) {
  const existing = await admin.from("exams").select("id").eq("slug", plan.slug).maybeSingle();
  if (existing.data) {
    console.log(`skip ${plan.slug}: already exists`);
    return existing.data.id;
  }
  const { data: exam, error: examErr } = await admin.from("exams").insert({
    slug: plan.slug, title: plan.title, description: plan.description,
    kind: "mixed", status: "published", duration_minutes: DURATION,
    passing_score: plan.total * 0.6, total_score: plan.total, fixed_order: true,
    certification_id: certId, published_at: publishedAt,
  }).select("id").single();
  if (examErr) throw new Error(`${plan.slug} exam insert failed: ` + examErr.message);

  const { data: sections, error: sectionErr } = await admin.from("exam_sections").insert(
    plan.subjects.map((title, i) => ({ exam_id: exam.id, code: SUBJECT_CODES[title], title, max_score: plan.sum[title].scored, min_score: plan.sum[title].scored * 0.4, sort_order: i + 1 })),
  ).select("id,title");
  if (sectionErr) throw new Error(`${plan.slug} sections insert failed: ` + sectionErr.message);
  const sectionId = Object.fromEntries(sections.map((s) => [s.title, s.id]));

  const imageUrls = {};
  for (const q of plan.questions) {
    let imageUrl = null;
    if (q.imagePath) {
      if (!imageUrls[q.image]) {
        const objectPath = `${plan.slug}/p${q.image}.png`;
        const { error: uploadError } = await admin.storage.from("question-images").upload(objectPath, fs.readFileSync(q.imagePath), { contentType: "image/png", upsert: true });
        if (uploadError) throw new Error(`${plan.slug} p${q.image} image upload failed: ` + uploadError.message);
        imageUrls[q.image] = `${admin.storage.from("question-images").getPublicUrl(objectPath).data.publicUrl}?v=${Date.now()}`;
      }
      imageUrl = imageUrls[q.image];
    }
    const { data: inserted, error: qErr } = await admin.from("questions").insert({
      exam_id: exam.id, section_id: sectionId[q.subject], number: q.number,
      type: q.kind === "blanks" || q.kind === "essay" ? "text" : q.kind,
      prompt: q.stem, score: q.score, difficulty: 3, competency_tags: [q.tag], is_active: true, image_url: imageUrl,
      answer_format_hint: q.kind === "blanks" ? `blanks:${q.blanks.join("|")}` : q.kind === "essay" ? "essay" : null,
    }).select("id").single();
    if (qErr) throw new Error(`${plan.slug} q${q.number} insert failed: ` + qErr.message);
    const { error: keyErr } = await admin.from("answer_keys").insert({ question_id: inserted.id, ...keyFor(q), explanation: q.explanation });
    if (keyErr) throw new Error(`${plan.slug} q${q.number} answer_key insert failed: ` + keyErr.message);
  }
  console.log(`${plan.slug}: seeded ${plan.questions.length} questions`);
  return exam.id;
}

async function main() {
  const plans = Object.keys(ROUNDS).map((round) => plannedExam(Number(round)));
  for (const p of plans) {
    const kinds = p.questions.reduce((acc, q) => ({ ...acc, [q.kind]: (acc[q.kind] ?? 0) + 1 }), {});
    console.log(`${p.slug} | ${p.questions.length}문항 ${DURATION}분 | 채점 총점 ${p.total} 합격 ${p.total * 0.6} | ${p.subjects.map((s) => `${s} ${p.sum[s].scored}/${p.sum[s].total}`).join(", ")} | ${JSON.stringify(kinds)}`);
  }
  if (dryRun) return;

  loadEnv(path.join(root, ".env.local"));
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: cert, error: certErr } = await admin.from("certifications").select("id").eq("code", CERT_CODE).single();
  if (certErr) throw new Error(`${CERT_CODE} certification not found: ` + certErr.message);

  for (const plan of plans) {
    // 목록에서 같은 회차 1차 바로 아래에 오도록 1차보다 1초 이른 시각으로 둔다
    const first = await admin.from("exams").select("published_at").eq("slug", `${CERT_CODE}-${plan.round}`).maybeSingle();
    const publishedAt = new Date(new Date(first.data?.published_at ?? Date.now()).getTime() - 1000).toISOString();
    if (activate) {
      const { data: moved, error } = await admin.from("exams").update({ certification_id: cert.id, published_at: publishedAt }).eq("slug", plan.slug).select("id");
      if (error) throw new Error(`${plan.slug} activate failed: ` + error.message);
      if (!moved?.length) await seedExam(admin, cert.id, plan, publishedAt);
      console.log(`${plan.slug}: published under ${CERT_CODE}`);
    } else {
      const { data: preview, error } = await admin.from("certifications").upsert(PREVIEW, { onConflict: "code" }).select("id").single();
      if (error) throw new Error(`preview certification upsert failed: ` + error.message);
      await seedExam(admin, preview.id, plan, publishedAt);
    }
  }
  if (activate) {
    const { error } = await admin.from("certifications").delete().eq("code", PREVIEW.code);
    if (error) console.error("미리보기 자격증 삭제 실패(남은 시험이 있는지 확인):", error.message);
  }
}

main().then(() => console.log(dryRun ? "DRY RUN OK" : "SEED DONE")).catch((err) => {
  console.error("SEED FAILED:", err.message);
  process.exit(1);
});
