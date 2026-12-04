import { redirect } from "next/navigation";
import { ExamHeader } from "@/components/exams/exam-header";
import { HomeFooter } from "@/components/home/home-parts";
import { CERT_CATEGORIES, categoryOf, OTHER_CATEGORY } from "@/lib/cert-categories";
import { listCertifications } from "@/lib/certifications";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * 기출문제 메뉴는 목록을 한 번 더 거치지 않고 자격증 화면으로 바로 연다.
 * 로그인했으면 마지막으로 응시한 자격증, 아니면 분야 순서상 첫 자격증.
 */
export default async function LicensePage() {
  const certifications = await listCertifications();
  if (certifications.length === 0) {
    return (
      <div className="min-h-screen bg-white text-ink-soft">
        <ExamHeader />
        <p className="mx-auto max-w-6xl px-5 py-24 text-center text-mute">준비 중인 자격증이 없어요.</p>
        <HomeFooter />
      </div>
    );
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const { data: last } = await supabase
      .from("attempts")
      .select("exams!inner(certifications!inner(code))")
      .eq("user_id", user.id)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const lastCode = (last?.exams as unknown as { certifications: { code: string } } | undefined)?.certifications.code;
    if (lastCode && certifications.some((cert) => cert.code === lastCode)) redirect(`/license/${lastCode}`);
  }

  const order: string[] = [...CERT_CATEGORIES, OTHER_CATEGORY].map((category) => category.key);
  const first = [...certifications].sort((a, b) => order.indexOf(categoryOf(a.code).key) - order.indexOf(categoryOf(b.code).key))[0];
  redirect(`/license/${first.code}`);
}
