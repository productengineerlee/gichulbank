-- 선택과목: 청소년상담사처럼 여러 과목 중 몇 과목만 골라 응시하는 시험.
-- exam_sections.elective_group 이 있는 과목은 선택과목이고, 같은 그룹에서 elective_pick 개를 고른다.
-- attempts.selected_sections 에 응시자가 고른 선택과목 code 를 저장하고, 채점·결과는 필수과목 + 고른 과목만 쓴다.
alter table public.exam_sections
  add column elective_group text,
  add column elective_pick smallint check (elective_pick is null or elective_pick > 0);
alter table public.exam_sections
  add constraint exam_sections_elective_pick_with_group check ((elective_group is null) = (elective_pick is null));
alter table public.attempts add column selected_sections text[];
