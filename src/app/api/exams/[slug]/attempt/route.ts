import { NextResponse } from "next/server";
import { AttemptStoreError, startOrResumeAttempt } from "@/lib/attempts";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    const { slug } = await params;
    // 선택과목 시험은 처음 시작할 때 { selectedSections: [...] } 를 함께 보낸다(본문이 없으면 이어 풀기만 한다).
    let selectedSections: unknown;
    const text = await request.text();
    if (text) {
      try { selectedSections = (JSON.parse(text) as { selectedSections?: unknown }).selectedSections; }
      catch { return NextResponse.json({ error: "요청 데이터를 읽을 수 없습니다." }, { status: 400 }); }
    }
    const attempt = await startOrResumeAttempt(slug, user.id, selectedSections);
    return NextResponse.json(attempt, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AttemptStoreError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "응시를 시작하지 못했습니다." }, { status: 500 });
  }
}