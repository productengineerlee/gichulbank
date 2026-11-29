-- 개선요청을 문항에 연결한다. 해설 아래 "이 문제 개선요청" 버튼으로 쓴 글은 어떤 문항인지(question_id)와
-- 요청 유형(정답 오류·해설 오류·문제/이미지 오류·기타)을 함께 저장한다.
alter table public.qna_posts add column if not exists question_id uuid references public.questions on delete set null;
alter table public.qna_posts add column if not exists request_type text
  check (request_type is null or request_type in ('answer', 'explanation', 'content', 'other'));
create index if not exists qna_posts_question_idx on public.qna_posts (question_id) where question_id is not null;
