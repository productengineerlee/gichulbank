-- 관리자 회원가입 현황(/admin/members)의 "첫 응시 과정"·"응시 수"를 DB 안에서 집계한다.
-- 예전에는 페이지를 열 때마다 응시 기록(attempts) 전체를 1,000행씩 나눠 내려받아 셌기 때문에,
-- 응시 기록이 늘수록 요청 수가 비례해 늘었다. 이제 요청 한 번이면 된다.
-- 첫 응시 = started_at(같으면 id) 순으로 가장 먼저 시작한 응시. 관리자 응시도 포함한다(예전 화면과 같은 기준).
-- 응시한 회원이 1,000명을 넘을 수 있어서(PostgREST 요청당 1,000행 제한) 행 대신 JSON 배열 하나로 돌려준다:
-- 회원마다 [user_id, 첫 응시 시험의 certification_id, 응시 수].
create or replace function public.admin_member_attempt_summary()
returns jsonb
language sql stable security definer set search_path='' as $$
  with counts as (
    select a.user_id, count(*)::int as attempt_count
    from public.attempts a
    group by a.user_id
  ), firsts as (
    select distinct on (a.user_id) a.user_id, e.certification_id
    from public.attempts a
    left join public.exams e on e.id = a.exam_id
    order by a.user_id, a.started_at, a.id
  )
  select coalesce(jsonb_agg(jsonb_build_array(c.user_id, f.certification_id, c.attempt_count)), '[]'::jsonb)
  from counts c
  join firsts f on f.user_id = c.user_id
$$;

revoke all on function public.admin_member_attempt_summary() from public, anon, authenticated;
grant execute on function public.admin_member_attempt_summary() to service_role;
