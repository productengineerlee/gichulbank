import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { ExamHeader } from "@/components/exams/exam-header";
import { HomeFooter } from "@/components/home/home-parts";
import { getNotice } from "@/lib/notices";
import "../../exams/exams.css";
import "../../qna/qna.css";
import "../notices.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const notice = await getNotice((await params).id);
  return notice ? { title: `${notice.title} | 기출뱅크`, description: notice.content.slice(0, 120) } : { title: "공지사항 | 기출뱅크" };
}

export default async function NoticePage({ params }: { params: Promise<{ id: string }> }) {
  const notice = await getNotice((await params).id);
  if (!notice) notFound();

  return (
    <main className="exam-app">
      <ExamHeader />
      <section className="exam-container qna-detail-container">
        <Link href="/notices" className="qna-back">← 공지 목록</Link>
        <article className="qna-post">
          {notice.cert && <span className="qna-cat">{notice.cert.name}</span>}
          <h1>{notice.title}</h1>
          <div className="qna-meta"><span>기출뱅크</span><span>{new Date(notice.publishedAt).toLocaleDateString("ko-KR")}</span></div>
          <p className="qna-content">{notice.content}</p>
          {notice.cert && (
            <Link href={`/license/${notice.cert.code}`} className="notice-cert-link">
              {notice.cert.name} 문제 풀러 가기 <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
        </article>
      </section>
      <HomeFooter />
    </main>
  );
}
