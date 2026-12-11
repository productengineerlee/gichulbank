// 번호별 해설 JSON(explain_29_*.py 출력)에 question_id 를 붙여 data/explanations/<slug>.json 으로 저장한다. DB는 시험당 한 번만 읽는다.
// 사용: node scripts/housing-manager/attach_ids.mjs <slug> <번호별 해설.json> [문항 데이터.json]
// 문항 데이터(data/housing-manager/29-2.json 등)를 주면 주관식 해설 첫 줄에 "정답: …"을 넣는다(해설 페이지가 주관식 정답을 따로 보여 주지 않음).
// 그다음: node scripts/apply_explanations.mjs <slug> (검사) → --apply (반영)
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { createClient } from "@supabase/supabase-js";

for (const raw of fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf8").split(/\r?\n/)) {
  const line = raw.trim();
  if (!line || line.startsWith("#") || !line.includes("=")) continue;
  const idx = line.indexOf("=");
  const key = line.slice(0, idx).trim();
  let value = line.slice(idx + 1).trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
  if (!process.env[key]) process.env[key] = value;
}

const [slug, file, dataFile] = process.argv.slice(2);
const textAnswer = new Map(dataFile ? Object.values(JSON.parse(fs.readFileSync(dataFile, "utf8"))).filter((q) => q.type === "text").map((q) => [q.number, q.correct]) : []);
if (!slug || !file) throw new Error("사용: attach_ids.mjs <slug> <해설.json>");
const doc = JSON.parse(fs.readFileSync(file, "utf8"));
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: exam, error: examErr } = await admin.from("exams").select("id").eq("slug", slug).single();
if (examErr) throw new Error(`${slug}: ${examErr.message}`);
const { data: questions, error } = await admin.from("questions").select("id,number").eq("exam_id", exam.id);
if (error) throw new Error(error.message);
const idByNumber = new Map(questions.map((q) => [q.number, q.id]));

// 화면(src/lib/explanation.ts)은 줄 머리의 보기 번호만 읽는다. 그 형식에 맞게 다듬는다.
const MARKS = "①②③④⑤";
const expandRange = (s) => s.replace(/([①-⑤])\s*~\s*([①-⑤])/g, (_, a, b) => MARKS.slice(MARKS.indexOf(a), MARKS.indexOf(b) + 1).split("").join("·"));
function normalizeLine(raw) {
  let line = expandRange(raw.trim());
  if (!/^[①-⑤]/.test(line)) return [line];
  // "① A. ② B." → 문장마다 한 줄
  const parts = line.split(/(?<=[.다])\s+(?=[①-⑤])/);
  if (parts.length > 1) return parts.flatMap(normalizeLine);
  // "①·③는 X" → "①·③ X"
  line = line.replace(/^([①-⑤](?:\s*[·,]\s*[①-⑤])*)(?:은|는|도)\s+/, "$1 ");
  const head = line.match(/^[①-⑤](?:\s*[·,]\s*[①-⑤])*/)[0];
  const inner = [...line.slice(head.length).matchAll(/[①-⑤]/g)].map((m) => m[0]);
  if (!inner.length) return [line];
  // "① A, ② B는 …"처럼 한 문장에 여러 보기가 섞이면 보기 줄로 나눌 수 없으니 총평으로 옮긴다
  return [`보기 ${expandRange(raw.trim())}`];
}
function normalize(text) {
  const [answer, ...rest] = text.split("\n");
  const lines = rest.flatMap(normalizeLine);
  const first = lines.findIndex((l) => /^[①-⑤]/.test(l));
  if (first < 0) return [answer, ...lines].join("\n");
  const moved = lines.slice(first).filter((l) => l.startsWith("보기 "));
  const kept = lines.slice(first).filter((l) => !l.startsWith("보기 "));
  return [answer, ...lines.slice(0, first), ...moved, ...kept].join("\n");
}

const explanations = Object.entries(doc.explanations).map(([n, text]) => {
  const number = Number(n);
  if (!idByNumber.has(number)) throw new Error(`${slug} ${number}번 문항이 DB에 없습니다`);
  const explanation = textAnswer.has(number) ? `정답: ${textAnswer.get(number)}\n${normalize(text)}` : normalize(text);
  // 보기 줄 뒤에 번호 없는 줄이 오면 화면에서 마지막 보기 설명에 붙는다
  const lines = explanation.split("\n").slice(1);
  const first = lines.findIndex((l) => /^[①-⑤]/.test(l));
  if (first >= 0) for (const l of lines.slice(first)) if (!/^[①-⑤]/.test(l)) console.warn(`${number}번: 보기 줄 뒤 번호 없는 줄 → ${l.slice(0, 50)}`);
  return { number, question_id: idByNumber.get(number), explanation };
}).sort((a, b) => a.number - b.number);
const flags = Object.entries(doc.flags ?? {}).map(([n, note]) => ({ number: Number(n), note }));
const out = path.join(process.cwd(), "data", "explanations", `${slug}.json`);
fs.writeFileSync(out, JSON.stringify({ slug, explanations, flags }, null, 1) + "\n");
console.log(`${out}: ${explanations.length}문항, 플래그 ${flags.length}`);
