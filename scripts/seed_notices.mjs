// 공지 초안(JSON)을 notices 표에 넣는다. 같은 제목이 이미 있으면 건너뛴다.
// 사용: node --env-file=.env.local scripts/seed_notices.mjs data/notices/2026-12-initial.json [--publish]
// --publish 가 없으면 비공개로 넣는다(관리자 > 공지사항 관리에서 확인 후 공개).
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const file = process.argv[2];
const publish = process.argv.includes("--publish");
if (!file) throw new Error("공지 JSON 파일 경로를 주세요.");

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const drafts = JSON.parse(readFileSync(file, "utf8"));
const { data: certs, error: certError } = await admin.from("certifications").select("id,code");
if (certError) throw certError;
const certId = new Map(certs.map((cert) => [cert.code, cert.id]));

for (const draft of drafts) {
  if (draft.cert && !certId.has(draft.cert)) throw new Error(`자격증 코드 없음: ${draft.cert}`);
  const { data: existing } = await admin.from("notices").select("id").eq("title", draft.title).maybeSingle();
  if (existing) { console.log(`건너뜀(이미 있음): ${draft.title}`); continue; }
  const { error } = await admin.from("notices").insert({
    title: draft.title,
    content: draft.content,
    certification_id: draft.cert ? certId.get(draft.cert) : null,
    published_at: draft.publishedAt ?? new Date().toISOString(),
    is_pinned: Boolean(draft.pinned),
    is_published: publish,
  });
  if (error) throw error;
  console.log(`${publish ? "게시" : "비공개 저장"}: ${draft.title}`);
}
