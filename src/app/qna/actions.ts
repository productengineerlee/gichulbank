"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { resolveReportTarget } from "@/lib/qna";
import { createClient } from "@/lib/supabase/server";

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

async function resolveCertificationId(supabase: Awaited<ReturnType<typeof createClient>>, categoryCode: string) {
  // "general"(일반)은 특정 자격증에 속하지 않는 글.
  if (!categoryCode || categoryCode === "general") return null;
  const { data: cert } = await supabase.from("certifications").select("id").eq("code", categoryCode).maybeSingle();
  return cert?.id ?? null;
}

const REQUEST_TYPE_VALUES = new Set(["answer", "explanation", "content", "other"]);
const DUPLICATE_WINDOW_MS = 2 * 60 * 1000;

/** 내부 경로(/qna/new…)만 돌아갈 곳으로 받는다. */
function safeReturnTo(value: string) {
  return value.startsWith("/qna/new") ? value : "/qna/new";
}

export async function createQnaPostAction(formData: FormData) {
  const returnTo = safeReturnTo(text(formData, "returnTo"));
  const back = (message: string): never => redirect(`${returnTo}${returnTo.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/auth/login?next=${encodeURIComponent(returnTo)}`);

  const title = text(formData, "title");
  const content = text(formData, "content");
  const categoryCode = text(formData, "categoryCode");
  if (!title || !content) back("제목과 내용을 입력해 주세요.");

  // 문항에서 바로 보낸 요청이면 문항과 요청 유형을 함께 저장한다(공개 회차의 문항만).
  const questionIdRaw = text(formData, "questionId");
  const target = questionIdRaw ? await resolveReportTarget({ questionId: questionIdRaw }) : null;
  if (questionIdRaw && !target) back("요청할 문항을 찾을 수 없습니다.");
  const requestTypeRaw = text(formData, "requestType");
  const requestType = target ? (REQUEST_TYPE_VALUES.has(requestTypeRaw) ? requestTypeRaw : "other") : null;

  // 같은 사람이 같은 글을 짧은 시간에 여러 번 올리면(두 번 클릭 등) 새로 만들지 않고 먼저 올린 글로 보낸다.
  const since = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString();
  const { data: duplicate } = await supabase.from("qna_posts").select("id")
    .eq("user_id", user.id).eq("title", title).eq("content", content).gte("created_at", since)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (duplicate) redirect(`/qna/${duplicate.id}`);

  const certificationId = await resolveCertificationId(supabase, categoryCode);
  const { data: inserted, error } = await supabase
    .from("qna_posts")
    .insert({ user_id: user.id, certification_id: certificationId, title, content, question_id: target?.questionId ?? null, request_type: requestType })
    .select("id")
    .single();
  if (error || !inserted) back("게시글 등록에 실패했습니다.");

  revalidatePath("/qna");
  redirect(`/qna/${inserted!.id}`);
}

export async function updateQnaPostAction(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const id = text(formData, "id");
  const title = text(formData, "title");
  const content = text(formData, "content");
  const categoryCode = text(formData, "categoryCode");
  if (!title || !content) redirect(`/qna/${id}/edit?error=${encodeURIComponent("제목과 내용을 입력해 주세요.")}`);

  const certificationId = await resolveCertificationId(supabase, categoryCode);
  const { error } = await supabase.from("qna_posts").update({ title, content, certification_id: certificationId }).eq("id", id);
  if (error) redirect(`/qna/${id}/edit?error=${encodeURIComponent("수정에 실패했습니다.")}`);

  revalidatePath("/qna");
  revalidatePath(`/qna/${id}`);
  redirect(`/qna/${id}`);
}

export async function deleteQnaPostAction(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const id = text(formData, "id");
  await supabase.from("qna_posts").delete().eq("id", id);

  revalidatePath("/qna");
  redirect("/qna");
}

export async function createQnaCommentAction(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const postId = text(formData, "postId");
  if (!user) redirect(`/auth/login?next=/qna/${postId}`);

  const content = text(formData, "content");
  if (content) {
    const { error } = await supabase.from("qna_comments").insert({ post_id: postId, user_id: user.id, content });
    if (error) redirect(`/qna/${postId}?error=${encodeURIComponent("답변 등록에 실패했습니다.")}`);
  }

  revalidatePath(`/qna/${postId}`);
  redirect(`/qna/${postId}`);
}

export async function deleteQnaCommentAction(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const id = text(formData, "id");
  const postId = text(formData, "postId");
  await supabase.from("qna_comments").delete().eq("id", id);

  revalidatePath(`/qna/${postId}`);
  redirect(`/qna/${postId}`);
}
