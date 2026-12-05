import "server-only";

import { createClient } from "@/lib/supabase/server";

export type NoticeSummary = {
  id: string;
  title: string;
  publishedAt: string;
  isPinned: boolean;
  cert: { code: string; name: string } | null;
};

export type Notice = NoticeSummary & { content: string };

const PAGE_SIZE = 20;
const COLUMNS = "id,title,content,published_at,is_pinned,certification_id";

type Row = { id: string; title: string; content: string; published_at: string; is_pinned: boolean; certification_id: string | null };

async function certsById(ids: string[]) {
  if (!ids.length) return new Map<string, { code: string; name: string }>();
  const supabase = await createClient();
  const { data } = await supabase.from("certifications").select("id,code,name").in("id", ids);
  return new Map((data ?? []).map((cert) => [cert.id, { code: cert.code, name: cert.name }]));
}

function toNotice(row: Row, certs: Map<string, { code: string; name: string }>): Notice {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    publishedAt: row.published_at,
    isPinned: row.is_pinned,
    cert: row.certification_id ? certs.get(row.certification_id) ?? null : null,
  };
}

/** 공개된 공지 목록. 고정 공지가 먼저, 그다음 최신순. 읽기 권한은 RLS가 정한다(게시일이 지난 공개 글만). */
export async function listNotices(page = 1): Promise<{ notices: NoticeSummary[]; total: number; pageSize: number }> {
  const supabase = await createClient();
  const from = (Math.max(1, page) - 1) * PAGE_SIZE;
  const { data, count, error } = await supabase
    .from("notices")
    .select(COLUMNS, { count: "exact" })
    .eq("is_published", true)
    .lte("published_at", new Date().toISOString())
    .order("is_pinned", { ascending: false })
    .order("published_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (error) throw new Error("공지를 불러오지 못했습니다.");
  const rows = (data ?? []) as Row[];
  const certs = await certsById([...new Set(rows.map((row) => row.certification_id).filter((id): id is string => !!id))]);
  return { notices: rows.map((row) => toNotice(row, certs)), total: count ?? 0, pageSize: PAGE_SIZE };
}

export async function getNotice(id: string): Promise<Notice | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("notices").select(COLUMNS).eq("id", id).eq("is_published", true).lte("published_at", new Date().toISOString()).maybeSingle();
  if (!data) return null;
  const row = data as Row;
  return toNotice(row, await certsById(row.certification_id ? [row.certification_id] : []));
}

/** 메인 화면 띠 배너용 최신 공지 하나(최근 30일 안). 실패하거나 없으면 null(메인 화면은 그대로 뜬다). */
export async function getLatestNotice(): Promise<NoticeSummary | null> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("notices")
      .select(COLUMNS)
      .eq("is_published", true)
      .lte("published_at", new Date().toISOString())
      .gte("published_at", new Date(Date.now() - 30 * 86_400_000).toISOString())
      .order("published_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!data) return null;
    const row = data as Row;
    return toNotice(row, await certsById(row.certification_id ? [row.certification_id] : []));
  } catch {
    return null;
  }
}
