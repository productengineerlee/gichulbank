import Link from "next/link";
import { ExternalLink, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { createNoticeAction, deleteNoticeAction, updateNoticeAction } from "@/app/admin/actions";
import { createAdminClient } from "@/lib/supabase/admin";

type NoticeRow = { id: string; title: string; content: string; certification_id: string | null; is_published: boolean; is_pinned: boolean; published_at: string };

/** UTC 시각을 datetime-local 입력값(한국 시간)으로. */
function toKstInput(iso: string) {
  return new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().slice(0, 16);
}

function kstLabel(iso: string) {
  return new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function NoticeFields({ notice, certs }: { notice?: NoticeRow; certs: { id: string; name: string }[] }) {
  return <>
    <label><span>제목</span><input type="text" name="title" defaultValue={notice?.title} placeholder="예: 손해평가사 12회 1차 기출 75문항이 추가되었습니다" required /></label>
    <div className="form-grid two">
      <label><span>관련 자격증 (선택하면 본문 아래에 &lsquo;문제 풀러 가기&rsquo; 버튼이 붙습니다)</span>
        <select name="certificationId" defaultValue={notice?.certification_id ?? ""}>
          <option value="">없음 (일반 공지)</option>
          {certs.map((cert) => <option key={cert.id} value={cert.id}>{cert.name}</option>)}
        </select>
      </label>
      <label><span>게시일 (한국 시간, 비우면 지금 · 미래로 두면 예약 게시)</span><input type="datetime-local" name="publishedAt" defaultValue={notice ? toKstInput(notice.published_at) : ""} /></label>
    </div>
    <label><span>본문 (줄바꿈 그대로 표시)</span><textarea name="content" rows={9} defaultValue={notice?.content} required /></label>
    <div style={{ display: "flex", gap: 18 }}>
      <label className="check-row"><input type="checkbox" name="isPublished" defaultChecked={notice ? notice.is_published : true} /><span>공개</span></label>
      <label className="check-row"><input type="checkbox" name="isPinned" defaultChecked={notice?.is_pinned ?? false} /><span>목록 맨 위에 고정</span></label>
    </div>
  </>;
}

/** 게시일이 아직 안 온(예약) 공지인지. 렌더 밖에서 시각을 읽는다. */
function isScheduled(iso: string) {
  return new Date(iso).getTime() > Date.now();
}

export default async function AdminNoticesPage({ searchParams }: { searchParams: Promise<{ edit?: string; saved?: string; error?: string }> }) {
  const query = await searchParams;
  const admin = createAdminClient();
  const [{ data: rows, error: loadError }, { data: certRows }] = await Promise.all([
    admin.from("notices").select("id,title,content,certification_id,is_published,is_pinned,published_at").order("published_at", { ascending: false }),
    admin.from("certifications").select("id,name").order("sort_order"),
  ]);
  const notices = (rows ?? []) as NoticeRow[];
  const certs = certRows ?? [];
  const certName = new Map(certs.map((cert) => [cert.id, cert.name]));
  const editing = query.edit ? notices.find((notice) => notice.id === query.edit) : undefined;

  return <main className="admin-content">
    <header className="admin-page-head"><div><span>NOTICE</span><h1>공지사항 관리</h1><p>자격증·회차 추가 같은 소식을 공지로 올립니다. 가장 최근 공지는 메인 화면 상단 띠에도 나옵니다.</p></div><Link className="admin-secondary" href="/notices" target="_blank"><ExternalLink />공지 페이지 보기</Link></header>
    {query.saved && <div className="admin-message success">{query.saved}</div>}{query.error && <div className="admin-message error">{query.error}</div>}
    {loadError && <div className="admin-message error">공지 표를 읽지 못했습니다. 마이그레이션 202612050017_notices.sql 을 SQL Editor에서 실행했는지 확인해 주세요. ({loadError.message})</div>}

    {editing ? (
      <section className="admin-panel">
        <div className="admin-panel-head"><div><span>EDIT</span><h2>공지 수정</h2></div><Link href="/admin/notices">취소</Link></div>
        <form action={updateNoticeAction} className="admin-form">
          <input type="hidden" name="id" value={editing.id} />
          <NoticeFields notice={editing} certs={certs} />
          <div className="form-footer"><button className="admin-primary"><Save />저장</button></div>
        </form>
        <form action={deleteNoticeAction} style={{ marginTop: 12 }}>
          <input type="hidden" name="id" value={editing.id} />
          <button className="admin-secondary" style={{ color: "#a84242" }}><Trash2 />이 공지 삭제</button>
        </form>
      </section>
    ) : (
      <details className="admin-panel new-rule" open={notices.length === 0}><summary><Plus />새 공지 쓰기</summary>
        <form action={createNoticeAction} className="admin-form">
          <NoticeFields certs={certs} />
          <div className="form-footer"><button className="admin-primary"><Plus />공지 등록</button></div>
        </form>
      </details>
    )}

    <section className="rules-heading"><div><h2>공지 목록</h2><p>게시일 최신순입니다.</p></div><span>{notices.length}건</span></section>
    <div className="admin-panel admin-table-wrap">
      <table className="admin-table">
        <thead><tr><th>상태</th><th>제목</th><th>자격증</th><th>게시일</th><th></th></tr></thead>
        <tbody>{notices.map((notice) => {
          const scheduled = isScheduled(notice.published_at);
          return <tr key={notice.id}>
            <td><span className={`admin-status ${!notice.is_published ? "status-archived" : scheduled ? "status-draft" : "status-published"}`}>{!notice.is_published ? "비공개" : scheduled ? "예약" : "게시"}</span>{notice.is_pinned && <span className="admin-status status-in_progress" style={{ marginLeft: 4 }}>고정</span>}</td>
            <td>{notice.is_published && !scheduled ? <Link href={`/notices/${notice.id}`} target="_blank">{notice.title}</Link> : notice.title}</td>
            <td>{notice.certification_id ? certName.get(notice.certification_id) ?? "-" : "일반"}</td>
            <td>{kstLabel(notice.published_at)}</td>
            <td><Link className="admin-secondary" style={{ padding: "6px 10px" }} href={`/admin/notices?edit=${notice.id}`}><Pencil />수정</Link></td>
          </tr>;
        })}
        {notices.length === 0 && <tr><td colSpan={5}>등록된 공지가 없습니다.</td></tr>}
        </tbody>
      </table>
    </div>
  </main>;
}
