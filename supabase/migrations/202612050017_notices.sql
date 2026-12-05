-- 공지사항. 자격증·회차가 추가될 때 관리자가 글을 올려 알린다.
-- 로그인하지 않은 방문자도 읽을 수 있다. 게시일(published_at)이 지나야 보이므로 예약 게시도 된다.
create table if not exists public.notices(
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  certification_id uuid references public.certifications on delete set null,
  is_published boolean not null default true,
  is_pinned boolean not null default false,
  published_at timestamptz not null default now(),
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists notices_published_idx on public.notices (published_at desc) where is_published;

drop trigger if exists notices_updated on public.notices;
create trigger notices_updated before update on public.notices for each row execute function public.set_updated_at();

alter table public.notices enable row level security;

drop policy if exists "read published notices" on public.notices;
create policy "read published notices" on public.notices for select to anon, authenticated
  using ((is_published and published_at <= now()) or (select private.is_admin()));
drop policy if exists "admin notices" on public.notices;
create policy "admin notices" on public.notices for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
