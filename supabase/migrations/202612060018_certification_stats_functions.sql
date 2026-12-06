-- 자격증 통계(문항별 응시·정답 수, 응시자 수)를 DB 안에서 집계한다.
-- 예전에는 앱이 문항 id를 150개씩 나눠 답안 행을 전부 내려받아 셌기 때문에, 통계를 한 번 새로 계산할 때마다
-- 요청이 수백 건 나가 Supabase 로그 한도를 넘겼다(2026-12). 이제 자격증 하나에 요청 한 번이면 된다.
-- 관리자 계정(profiles.role = 'admin')의 응시는 통계에서 뺀다(src/lib/stats-exclusion.ts와 같은 기준).

-- 문항별 답안 집계용. unique(attempt_id, question_id)는 attempt_id가 앞이라 question_id 조회에 쓰이지 않는다.
create index if not exists attempt_answers_question_id_idx on public.attempt_answers(question_id);

-- 문항별 누적 응시·정답 수 = 시드(question_stat_seed) + 채점된 실제 답안(관리자 응시 제외). 활성 문항만.
create or replace function private.question_counts(p_certification_ids uuid[])
returns table(certification_id uuid, exam_id uuid, section_id uuid, question_id uuid, number smallint, attempt_count int, correct_count int)
language sql stable security definer set search_path='' as $$
  with qs as (
    select e.certification_id, q.exam_id, q.section_id, q.id, q.number
    from public.questions q
    join public.exams e on e.id = q.exam_id
    where e.certification_id = any(p_certification_ids) and q.is_active
  ), live as (
    select aa.question_id, count(*)::int as attempt_count, (count(*) filter (where aa.is_correct))::int as correct_count
    from public.attempt_answers aa
    join qs on qs.id = aa.question_id
    join public.attempts a on a.id = aa.attempt_id
    where aa.is_correct is not null
      and not exists (select 1 from public.profiles p where p.id = a.user_id and p.role = 'admin')
    group by aa.question_id
  )
  select qs.certification_id, qs.exam_id, qs.section_id, qs.id, qs.number,
         coalesce(s.attempt_count, 0) + coalesce(l.attempt_count, 0),
         coalesce(s.correct_count, 0) + coalesce(l.correct_count, 0)
  from qs
  left join public.question_stat_seed s on s.question_id = qs.id
  left join live l on l.question_id = qs.id
$$;

-- 자격증 상세 통계용: 문항마다 [question_id, exam_id, section_id, number, attempt_count, correct_count].
-- 문항이 1,000개를 넘는 자격증도 있어서(PostgREST 요청당 1,000행 제한) 행 대신 JSON 배열 하나로 돌려준다.
create or replace function public.certification_question_stats(p_certification_id uuid)
returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_array(c.question_id, c.exam_id, c.section_id, c.number, c.attempt_count, c.correct_count)), '[]'::jsonb)
  from private.question_counts(array[p_certification_id]) c
$$;

-- 홈·자격증 카드의 "응시자 N명" 배지용. 시험(회차)마다 가장 많이 응답된 문항의 응시 수를 그 회차 응시자 수로 보고 합산한다
-- (src/lib/license-stats.ts가 상세 통계에서 계산하는 respondentCount와 같은 방식).
create or replace function public.certification_respondent_counts(p_certification_ids uuid[])
returns table(certification_id uuid, respondent_count int)
language sql stable security definer set search_path='' as $$
  select per_exam.certification_id, sum(per_exam.max_attempts)::int
  from (
    select c.certification_id, c.exam_id, max(c.attempt_count) as max_attempts
    from private.question_counts(p_certification_ids) c
    group by c.certification_id, c.exam_id
  ) per_exam
  group by per_exam.certification_id
$$;

revoke all on function private.question_counts(uuid[]) from public, anon, authenticated;
revoke all on function public.certification_question_stats(uuid) from public, anon, authenticated;
revoke all on function public.certification_respondent_counts(uuid[]) from public, anon, authenticated;
grant execute on function public.certification_question_stats(uuid) to service_role;
grant execute on function public.certification_respondent_counts(uuid[]) to service_role;
