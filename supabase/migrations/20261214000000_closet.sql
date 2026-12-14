-- Closet Familiar Inteligente: esquema, permisos (RLS) y almacenamiento de fotos.
-- Principio: todo es privado por defecto. Pertenecer a una familia no da acceso a datos privados.

-- ---------- tablas ----------
create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  code text not null unique,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);

-- una persona pertenece a una sola familia
create table public.members (
  user_id uuid primary key references auth.users on delete cascade,
  family_id uuid not null references public.families on delete cascade,
  joined_at timestamptz not null default now()
);
create index on public.members (family_id);

-- datos privados de cada integrante (prendas, looks, compras, viajes, memoria de IA, etc.)
create table public.docs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('items','looks','buys','wish','trips','care','memo','prefs','chat')),
  id text not null check (char_length(id) <= 64),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);

-- lo que cada integrante decide compartir con su familia (una fila por persona)
create table public.fam (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  family_id uuid not null references public.families on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index on public.fam (family_id);

create table public.loans (
  id text primary key,
  family_id uuid not null references public.families on delete cascade,
  owner uuid not null references auth.users on delete cascade,
  borrower uuid not null references auth.users on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index on public.loans (family_id);

-- reservas de regalos: quien recibe el regalo NO puede leerlas (lo garantiza la base de datos)
create table public.gifts (
  id text primary key,
  family_id uuid not null references public.families on delete cascade,
  wish_owner uuid not null references auth.users on delete cascade,
  by_user uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create index on public.gifts (family_id);

-- contador diario de consultas de IA (solo lo usa la función del servidor)
create table public.ai_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  n int not null default 0,
  primary key (user_id, day)
);

-- ---------- funciones auxiliares ----------
create or replace function public.my_family() returns uuid
language sql stable security definer set search_path = public as $$
  select family_id from public.members where user_id = auth.uid()
$$;

create or replace function public.touch() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger docs_touch before update on public.docs for each row execute function public.touch();
create trigger fam_touch before update on public.fam for each row execute function public.touch();
create trigger loans_touch before update on public.loans for each row execute function public.touch();

create or replace function public.new_code() returns text language sql volatile set search_path = public, extensions as $$
  select upper(substr(translate(encode(gen_random_bytes(9), 'base64'), '+/0O1Il', 'XYZWKMN'), 1, 8))
$$;

create or replace function public.create_family(fname text) returns public.families
language plpgsql security definer set search_path = public, extensions as $$
declare f public.families;
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión'; end if;
  if exists (select 1 from members where user_id = auth.uid()) then raise exception 'Ya pertenecés a una familia'; end if;
  insert into families (name, code, created_by) values (trim(fname), new_code(), auth.uid()) returning * into f;
  insert into members (user_id, family_id) values (auth.uid(), f.id);
  return f;
end $$;

create or replace function public.join_family(fcode text) returns public.families
language plpgsql security definer set search_path = public as $$
declare f public.families;
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión'; end if;
  if exists (select 1 from members where user_id = auth.uid()) then raise exception 'Ya pertenecés a una familia'; end if;
  select * into f from families where code = upper(trim(fcode));
  if not found then raise exception 'Código de invitación inválido'; end if;
  insert into members (user_id, family_id) values (auth.uid(), f.id);
  return f;
end $$;

-- cualquier integrante puede renovar el código (invalida el anterior)
create or replace function public.renew_family_code() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare c text := new_code();
begin
  update families set code = c where id = my_family();
  if not found then raise exception 'No pertenecés a una familia'; end if;
  return c;
end $$;

-- salir de la familia: borra lo compartido y las reservas propias; los datos privados quedan intactos
create or replace function public.leave_family() returns void
language plpgsql security definer set search_path = public as $$
declare fid uuid := my_family();
begin
  delete from fam where user_id = auth.uid();
  delete from gifts where by_user = auth.uid() or wish_owner = auth.uid();
  delete from members where user_id = auth.uid();
  if fid is not null and not exists (select 1 from members where family_id = fid) then
    delete from families where id = fid;
  end if;
end $$;

-- borrar la cuenta entera (las fotos las borra antes la app)
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión'; end if;
  perform leave_family();
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.create_family(text), public.join_family(text), public.renew_family_code(),
  public.leave_family(), public.delete_my_account(), public.my_family(), public.new_code() from public, anon;
grant execute on function public.create_family(text), public.join_family(text), public.renew_family_code(),
  public.leave_family(), public.delete_my_account(), public.my_family() to authenticated;

-- ---------- seguridad por fila ----------
alter table public.families enable row level security;
alter table public.members enable row level security;
alter table public.docs enable row level security;
alter table public.fam enable row level security;
alter table public.loans enable row level security;
alter table public.gifts enable row level security;
alter table public.ai_usage enable row level security; -- sin políticas: solo el servidor

create policy families_read on public.families for select to authenticated using (id = public.my_family());
create policy members_read on public.members for select to authenticated using (family_id = public.my_family());

create policy docs_own on public.docs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy fam_read on public.fam for select to authenticated using (family_id = public.my_family());
create policy fam_insert on public.fam for insert to authenticated
  with check (user_id = auth.uid() and family_id = public.my_family());
create policy fam_update on public.fam for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and family_id = public.my_family());
create policy fam_delete on public.fam for delete to authenticated using (user_id = auth.uid());

create policy loans_read on public.loans for select to authenticated using (family_id = public.my_family());
create policy loans_insert on public.loans for insert to authenticated
  with check (family_id = public.my_family() and auth.uid() in (owner, borrower) and owner <> borrower
    and exists (select 1 from public.members m where m.user_id = owner and m.family_id = loans.family_id)
    and exists (select 1 from public.members m where m.user_id = borrower and m.family_id = loans.family_id));
create policy loans_update on public.loans for update to authenticated
  using (auth.uid() in (owner, borrower))
  with check (auth.uid() in (owner, borrower) and family_id = public.my_family());

create policy gifts_read on public.gifts for select to authenticated
  using (family_id = public.my_family() and wish_owner <> auth.uid());
create policy gifts_insert on public.gifts for insert to authenticated
  with check (by_user = auth.uid() and family_id = public.my_family() and wish_owner <> auth.uid()
    and exists (select 1 from public.members m where m.user_id = wish_owner and m.family_id = gifts.family_id));
create policy gifts_delete on public.gifts for delete to authenticated using (by_user = auth.uid());

-- ---------- tiempo real (sincronización entre dispositivos) ----------
alter publication supabase_realtime add table public.docs, public.fam, public.loans, public.gifts, public.members;

-- ---------- fotos ----------
-- <usuario>/p/...  privadas: solo su dueño
-- <usuario>/f/...  copias de lo compartido: dueño + su familia (solo lectura)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do nothing;

create policy photos_own on storage.objects for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy photos_family on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[2] = 'f'
    and exists (select 1 from public.members m
                where m.user_id::text = (storage.foldername(name))[1] and m.family_id = public.my_family()));
