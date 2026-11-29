import Link from "next/link";
import { redirect } from "next/navigation";
import { ExamHeader } from "@/components/exams/exam-header";
import { createClient } from "@/lib/supabase/server";
import { listQnaCategories, resolveReportTarget } from "@/lib/qna";
import { REQUEST_TYPES } from "@/lib/report-link";
import { createQnaPostAction } from "../actions";
import { SubmitButton } from "../submit-button";
import "../../exams/exams.css";
import "../qna.css";

export const dynamic = "force-dynamic";

type Search = { error?: string; questionId?: string; exam?: string; q?: string };

export default async function NewQnaPostPage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams;
  // 로그인 뒤 같은 문항으로 돌아오도록 문항 정보를 next 에 그대로 싣는다.
  const keep = new URLSearchParams(Object.entries({ questionId: query.questionId, exam: query.exam, q: query.q }).filter((entry): entry is [string, string] => Boolean(entry[1])));
  const self = `/qna/new${keep.size ? `?${keep.toString()}` : ""}`;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/auth/login?next=${encodeURIComponent(self)}`);

  const [categories, target] = await Promise.all([
    listQnaCategories(),
    query.questionId || (query.exam && query.q)
      ? resolveReportTarget({ questionId: query.questionId, slug: query.exam, number: Number(query.q) })
      : Promise.resolve(null),
  ]);
  const defaultCategory = target?.certCode && categories.some((category) => category.code === target.certCode) ? target.certCode : "general";

  return (
    <main className="exam-app">
      <ExamHeader />
      <section className="exam-container qna-form-container">
        <div className="exam-titlebar"><div><h1>{target ? "이 문제 개선요청" : "개선요청 작성"}</h1></div></div>
        {query.error && <p className="qna-error">{query.error}</p>}
        <form action={createQnaPostAction} className="qna-form">
          <input type="hidden" name="returnTo" value={self} />
          {target && <>
            <input type="hidden" name="questionId" value={target.questionId} />
            <div className="qna-target">
              <span>요청할 문항</span>
              <b>{target.examTitle} {target.number}번</b>
              <p>{target.promptPreview}</p>
              <Link href={`/exams/${target.examSlug}/explanation#q${target.number}`} target="_blank">문제·해설 다시 보기</Link>
            </div>
            <fieldset className="qna-types">
              <legend>요청 유형</legend>
              {REQUEST_TYPES.map((type, index) => (
                <label key={type.value}><input type="radio" name="requestType" value={type.value} defaultChecked={index === 0} required />{type.label}</label>
              ))}
            </fieldset>
          </>}
          <label>
            자격증 선택
            <select name="categoryCode" required defaultValue={defaultCategory}>
              {categories.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </label>
          <label>
            제목
            <input type="text" name="title" required maxLength={200}
              defaultValue={target ? `[${target.examTitle} ${target.number}번] ` : ""}
              placeholder="제목을 입력하세요 (예: 한국사 79회 17번 정답 확인 요청)" />
          </label>
          <label>
            내용
            <textarea name="content" required rows={target ? 6 : 10} autoFocus={Boolean(target)}
              placeholder={target ? "어떤 점이 잘못됐는지 적어 주세요. 예: ③이 아니라 ②가 정답인 것 같아요. 근거: …" : "문제·정답·해설 오류, 불편한 점, 바라는 기능을 자세히 적어 주세요."} />
          </label>
          <div className="qna-form-actions">
            <Link href="/qna" className="qna-cancel">취소</Link>
            <SubmitButton>등록</SubmitButton>
          </div>
        </form>
      </section>
    </main>
  );
}
