import type { Metadata } from "next";
import Link from "next/link";
import { ExamHeader } from "@/components/exams/exam-header";
import { HomeFooter } from "@/components/home/home-parts";
import { listNotices } from "@/lib/notices";
import "../exams/exams.css";
import "../qna/qna.css";
import "./notices.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "공지사항 | 기출뱅크", description: "새로 추가된 기출문제·해설과 기출뱅크 소식을 알려 드립니다." };

export default async function NoticesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? "1") || 1);
  const { notices, total, pageSize } = await listNotices(page);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <main className="exam-app">
      <ExamHeader />
      <section className="exam-container">
        <div className="exam-titlebar">
          <div><h1>공지사항</h1></div>
          <p>새로 추가된 기출문제·해설과 기출뱅크 소식을 알려 드려요.</p>
        </div>
        {notices.length === 0 ? (
          <p className="license-empty">아직 등록된 공지가 없습니다.</p>
        ) : (
          <ul className="qna-list">
            {notices.map((notice) => (
              <li key={notice.id}>
                <Link href={`/notices/${notice.id}`}>
                  {notice.isPinned && <span className="notice-pin">고정</span>}
                  {notice.cert && <span className="qna-cat">{notice.cert.name}</span>}
                  <span className="qna-title">{notice.title}</span>
                  <span className="notice-date">{new Date(notice.publishedAt).toLocaleDateString("ko-KR")}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {totalPages > 1 && (
          <nav className="qna-pagination">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
              <Link key={n} href={`/notices?page=${n}`} className={n === page ? "active" : ""}>{n}</Link>
            ))}
          </nav>
        )}
      </section>
      <HomeFooter />
    </main>
  );
}
