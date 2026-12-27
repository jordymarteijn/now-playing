-- Now Playing: synchronisatie in het bestaande Supabase-project van Ons Kookboek.
-- Plak dit in Supabase > SQL Editor > New query en klik op Run. Opnieuw uitvoeren kan geen kwaad.
-- Raakt niets aan van het kookboek. Gebruikt wel de functie is_member() daarvan (op de ledenlijst + tweestapsverificatie).

create sequence if not exists public.np_seq;

create table if not exists public.np_docs (
  uid  uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  id   text    not null check (length(id) between 3 and 200),   -- bv. recs/abc, folders/xyz
  data jsonb   check (pg_column_size(data) < 200000),
  upd  bigint  not null,                                        -- tijdstip van de wijziging op het apparaat
  del  boolean not null default false,
  seq  bigint  not null default nextval('public.np_seq'),       -- volgorde op de server
  primary key (uid, id)
);
create index if not exists np_docs_seq on public.np_docs (uid, seq);

-- Iedereen ziet alleen de eigen collectie, en alleen na tweestapsverificatie.
alter table public.np_docs enable row level security;
drop policy if exists np_docs_eigen on public.np_docs;
create policy np_docs_eigen on public.np_docs for all to authenticated
  using      (uid = (select auth.uid()) and (select auth.jwt() ->> 'aal') = 'aal2' and (select public.is_member()))
  with check (uid = (select auth.uid()) and (select auth.jwt() ->> 'aal') = 'aal2' and (select public.is_member()));

revoke all on public.np_docs from anon, authenticated;
grant select, insert, update on public.np_docs to authenticated;
revoke all on sequence public.np_seq from anon, authenticated;
grant usage on sequence public.np_seq to authenticated;

-- Bewaart een stapel wijzigingen; een oudere wijziging overschrijft nooit een nieuwere.
create or replace function public.np_push(rows jsonb) returns void
language sql security invoker set search_path = '' as $$
  insert into public.np_docs as d (uid, id, data, upd, del)
  select auth.uid(), r ->> 'id', nullif(r -> 'data', 'null'::jsonb), (r ->> 'upd')::bigint, coalesce((r ->> 'del')::boolean, false)
  from jsonb_array_elements(rows) r
  on conflict (uid, id) do update
    set data = excluded.data, upd = excluded.upd, del = excluded.del, seq = nextval('public.np_seq')
    where excluded.upd >= d.upd;
$$;
revoke all on function public.np_push(jsonb) from public, anon;
grant execute on function public.np_push(jsonb) to authenticated;

-- Eigen hoesfoto's, niet openbaar.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('np-covers', 'np-covers', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists np_covers_eigen on storage.objects;
create policy np_covers_eigen on storage.objects for all to authenticated
  using      (bucket_id = 'np-covers' and (storage.foldername(name))[1] = (select auth.uid())::text and (select auth.jwt() ->> 'aal') = 'aal2' and (select public.is_member()))
  with check (bucket_id = 'np-covers' and (storage.foldername(name))[1] = (select auth.uid())::text and (select auth.jwt() ->> 'aal') = 'aal2' and (select public.is_member()));
