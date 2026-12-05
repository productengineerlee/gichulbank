// 해설 원고 폴더(*.txt, "@번호" 블록) → data/explanations/<slug>.json. 첫 줄 "정답 ⓧ"는 DB 정답으로 자동으로 붙인다.
// 사용(프로젝트 폴더에서): node scripts/ycounsel/build_expl.mjs <slug> <원고폴더>
//   블록 형식: "@12" 다음 줄부터 본문(정답 줄 없이). "??메모" 줄은 확인 필요 플래그로 빠진다.
//   이어서 node scripts/apply_explanations.mjs <slug> (검사) → --apply (반영)
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const root = process.cwd();
for (const l of fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)) {
  const i = l.indexOf("=");
  if (i > 0 && !l.trim().startsWith("#")) process.env[l.slice(0, i).trim()] ??= l.slice(i + 1).trim().replace(/^['"]|['"]$/g, "");
}
const a = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const [slug, dir] = process.argv.slice(2);
if (!slug || !dir) throw new Error("사용: node scripts/ycounsel/build_expl.mjs <slug> <원고폴더>");
const { data: exam, error } = await a.from("exams").select("id").eq("slug", slug).single();
if (error) throw new Error(`${slug}: 시험이 없습니다 (${error.message})`);
const { data: qs } = await a.from("questions").select("id,number").eq("exam_id", exam.id);
const { data: keys } = await a.from("answer_keys").select("question_id,correct_choice_id").in("question_id", qs.map((q) => q.id));
const { data: ch } = await a.from("question_choices").select("id,label").in("question_id", qs.map((q) => q.id));
const label = new Map(ch.map((c) => [c.id, Number(c.label)]));
const key = new Map(keys.map((k) => [k.question_id, k.correct_choice_id]));
const byNum = new Map(qs.map((q) => [q.number, q.id]));
const out = [], flags = [];
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".txt")).sort()) {
  for (const block of fs.readFileSync(path.join(dir, f), "utf8").replace(/\r\n/g, "\n").split(/^@/m).slice(1)) {
    const [head, ...rest] = block.trim().split("\n");
    const number = Number(head.trim().split(/\s+/)[0]);
    let body = rest.join("\n").trim();
    const flag = body.match(/^\?\?(.*)$/m);
    if (flag) { flags.push({ number, note: flag[1].trim() }); body = body.replace(/^\?\?.*\n?/m, "").trim(); }
    const id = byNum.get(number);
    if (!id) throw new Error(`${slug} ${number}: 문항 없음`);
    out.push({ number, question_id: id, explanation: `정답 ${"①②③④⑤"[label.get(key.get(id)) - 1]}\n${body}` });
  }
}
out.sort((x, y) => x.number - y.number);
fs.writeFileSync(path.join(root, "data", "explanations", `${slug}.json`), JSON.stringify({ slug, explanations: out, flags }, null, 1));
console.log(slug, out.length, "flags", flags.length);
