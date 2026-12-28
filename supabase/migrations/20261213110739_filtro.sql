-- Filtro automático de fotos y textos (spec 45): fotos de los comercios con su autor y el resultado del filtro,
-- veredictos de los nombres, buckets de fotos pendientes y publicadas, y la responsabilidad de cada integrante
-- (permiso de subir fotos y rechazos seguidos). La Edge Function `filtro` escribe con la clave de servicio; la app
-- lee con las funciones de abajo (security definer), como en la spec 44

-- ── Columnas nuevas ──────────────────────────────────────────

alter table public.merchant_members
  add column can_upload_photos       boolean     not null default true,
  add column photo_rejections_in_row integer     not null default 0,
  add column photo_suspended_at      timestamptz;

-- Veredicto del filtro sobre el nombre: null en los comercios creados antes de esta spec
alter table public.merchant_stores
  add column name_check text check (name_check in ('aprobado', 'sin_revisar'));

-- ── Tablas ───────────────────────────────────────────────────

create table public.merchant_photos (
  id            uuid        primary key default gen_random_uuid(),
  store_id      uuid        not null references public.merchant_stores (id) on delete cascade,
  uploaded_by   uuid        references auth.users (id) on delete set null,
  product_name  text        not null check (char_length(product_name) between 1 and 80),
  brand         text        check (char_length(brand) <= 40),
  presentation  text        check (char_length(presentation) <= 30),
  ean           text        check (ean ~ '^[0-9]{13}$'),
  status        text        not null default 'pendiente'
                check (status in ('pendiente', 'aprobada', 'dudosa', 'rechazada', 'retirada')),
  reason        text        check (reason in ('no_es_el_producto', 'contenido_no_permitido', 'mala_calidad')),
  filter_result jsonb,       -- { capa1: {...}, capa2: {...}, error?: string, ms: {...} }
  created_at    timestamptz not null default now(),
  decided_at    timestamptz,
  decided_by    uuid        references auth.users (id) on delete set null,  -- null: el filtro
  decided_as    text        check (decided_as in ('filtro', 'owner', 'admin'))
);
create index merchant_photos_author_day on public.merchant_photos (uploaded_by, created_at);
create index merchant_photos_store on public.merchant_photos (store_id, status, created_at);

-- Veredictos del filtro de textos: solo la Edge Function escribe; las funciones del comercio los exigen
create table public.moderation_texts (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('nombre_comercio')),
  text       text        not null check (char_length(text) between 1 and 60),
  verdict    text        not null check (verdict in ('aprobado', 'rechazado', 'sin_revisar')),
  result     jsonb,
  created_at timestamptz not null default now()
);
create index moderation_texts_lookup on public.moderation_texts (user_id, kind, created_at desc);

-- Sin permisos directos: la Edge Function usa la clave de servicio y la app, las funciones de abajo
revoke all on public.merchant_photos, public.moderation_texts from anon, authenticated;
alter table public.merchant_photos enable row level security;
alter table public.moderation_texts enable row level security;

-- ── Storage ──────────────────────────────────────────────────
-- Ruta <store_id>/<photo_id>.jpg. Solo la Edge Function sube y borra (clave de servicio)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-comercios-pendientes', 'fotos-comercios-pendientes', false, 307200, array['image/jpeg']),
       ('fotos-comercios', 'fotos-comercios', true, 307200, array['image/jpeg']);

-- true si el que llama es el dueño de ese comercio
create function public.is_merchant_owner(p_store_id uuid) returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $$
  select exists (select 1 from public.merchant_members
                 where store_id = p_store_id and user_id = auth.uid() and role = 'owner')
$$;

revoke execute on function public.is_merchant_owner(uuid) from public, anon;
grant execute on function public.is_merchant_owner(uuid) to authenticated;

-- El dueño lee las pendientes de la carpeta de su comercio (para pedir URLs firmadas). El case evalúa la carpeta
-- como uuid solo en este bucket: las carpetas de los otros buckets no se convierten
create policy "fotos comercios pendientes: leer el dueño" on storage.objects for select to authenticated
  using (case when bucket_id = 'fotos-comercios-pendientes'
              then public.is_merchant_owner(((storage.foldername(name))[1])::uuid)
              else false end);

-- ── Rechazos seguidos ────────────────────────────────────────
-- Cuentan como rechazo una rechazada (por el filtro o por el dueño) y una retirada; una aprobada vuelve la cuenta a
-- cero. Pendiente y dudosa no cambian nada. Un empleado con 3 seguidos pierde el permiso; el dueño no se suspende
-- solo (lo ve el admin). Si el autor ya no está en el comercio, no se toca nada

create function public.merchant_photos_after_decision() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_role text;
  v_count int;
begin
  if new.status is not distinct from old.status or new.uploaded_by is null then
    return null;
  end if;
  select role into v_role from public.merchant_members
    where user_id = new.uploaded_by and store_id = new.store_id
    for update;
  if v_role is null then
    return null;
  end if;
  if new.status = 'aprobada' then
    update public.merchant_members set photo_rejections_in_row = 0
      where user_id = new.uploaded_by;
  elsif new.status in ('rechazada', 'retirada') then
    update public.merchant_members set photo_rejections_in_row = photo_rejections_in_row + 1
      where user_id = new.uploaded_by
      returning photo_rejections_in_row into v_count;
    if v_role = 'employee' and v_count >= 3 then
      update public.merchant_members
        set can_upload_photos = false, photo_suspended_at = coalesce(photo_suspended_at, now())
        where user_id = new.uploaded_by;
    end if;
  end if;
  return null;
end;
$$;

create trigger merchant_photos_after_decision
  after update of status on public.merchant_photos
  for each row execute function public.merchant_photos_after_decision();

revoke execute on function public.merchant_photos_after_decision() from public, anon, authenticated;

-- ── Funciones del comerciante ────────────────────────────────

-- El dueño da o saca el permiso de subir fotos a un empleado; al darlo, la cuenta vuelve a cero y sin suspensión
create function public.set_member_photo_upload(p_user_id uuid, p_allowed boolean) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_current record := public.merchant_current(true);
begin
  if v_current.status <> 'activo' then
    raise exception 'El comercio no está activo';
  end if;
  if p_allowed is null then
    raise exception 'Elegí si puede subir fotos';
  end if;
  update public.merchant_members
    set can_upload_photos = p_allowed,
        photo_rejections_in_row = case when p_allowed then 0 else photo_rejections_in_row end,
        photo_suspended_at = case when p_allowed then null else photo_suspended_at end
    where store_id = v_current.store_id and user_id = p_user_id and role = 'employee';
  if not found then
    raise exception 'No es un empleado de tu comercio';
  end if;
end;
$$;

-- El comercio del que llama con su equipo, como en la spec 44, más el permiso de subir fotos (el dueño lo ve de
-- todos; el empleado, el suyo) y, para el dueño, cuántas fotos tiene por revisar
create or replace function public.my_merchant_store() returns jsonb
  language sql
  stable
  security definer
  set search_path = ''
as $$
  select jsonb_build_object(
    'id', s.id,
    'name', s.name,
    'rubro', s.rubro,
    'address', s.address,
    'barrio', s.barrio,
    'lat', s.lat,
    'lng', s.lng,
    'status', s.status,
    'statusReason', s.status_reason,
    'requestedAt', s.requested_at,
    'statusChangedAt', s.status_changed_at,
    'myRole', me.role,
    'phone', case when me.role = 'owner' then s.phone end,
    'cuit', case when me.role = 'owner' then s.cuit end,
    'inviteCode', case when me.role = 'owner' and s.status = 'activo' then s.invite_code end,
    'photosToReview', case when me.role = 'owner' then (
      select count(*)::int from public.merchant_photos p
      where p.store_id = s.id and p.status in ('dudosa', 'pendiente')) end,
    'members', (
      select jsonb_agg(jsonb_build_object(
               'userId', m.user_id, 'nickname', m.nickname, 'role', m.role, 'joinedAt', m.joined_at,
               'isMe', m.user_id = me.user_id,
               'canUploadPhotos', case when me.role = 'owner' or m.user_id = me.user_id
                                       then m.can_upload_photos end,
               'photoSuspendedAt', case when me.role = 'owner' or m.user_id = me.user_id
                                        then m.photo_suspended_at end)
             order by m.role desc, m.joined_at, m.user_id)  -- el dueño primero ('owner' > 'employee')
      from public.merchant_members m
      where m.store_id = s.id
    )
  )
  from public.merchant_members me
  join public.merchant_stores s on s.id = me.store_id
  where me.user_id = auth.uid()
$$;

-- Una foto como la ven el dueño y el admin: contexto, autor (apodo si sigue en el comercio) y lo que dijo el filtro
create function public.merchant_photo_json(p public.merchant_photos, p_viewer uuid) returns jsonb
  language sql
  stable
  set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'storeId', p.store_id,
    'name', p.product_name,
    'brand', p.brand,
    'presentation', p.presentation,
    'ean', p.ean,
    'status', p.status,
    'reason', p.reason,
    'detail', p.filter_result -> 'capa2' ->> 'detalle',
    'authorNickname', (select m.nickname from public.merchant_members m
                       where m.user_id = p.uploaded_by and m.store_id = p.store_id),
    'authorIsMe', p.uploaded_by is not null and p.uploaded_by = p_viewer,
    'createdAt', p.created_at,
    'decidedAt', p.decided_at,
    'decidedAs', p.decided_as
  )
$$;

revoke execute on function public.merchant_photo_json(public.merchant_photos, uuid) from public, anon, authenticated;

-- Fotos del comercio del dueño: por revisar (la más vieja primero), publicadas (la más nueva primero) y las últimas
-- 20 retiradas. Un empleado recibe un error
create function public.my_merchant_photos() returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $$
declare
  v_store uuid;
  v_role text;
begin
  if auth.uid() is null then
    raise exception 'Sin sesión';
  end if;
  select store_id, role into v_store, v_role from public.merchant_members where user_id = auth.uid();
  if v_store is null then
    raise exception 'No sos parte de un comercio';
  end if;
  if v_role <> 'owner' then
    raise exception 'Las fotos las revisa el dueño del comercio.';
  end if;
  return jsonb_build_object(
    'toReview', coalesce((
      select jsonb_agg(public.merchant_photo_json(p, auth.uid()) order by p.created_at, p.id)
      from public.merchant_photos p
      where p.store_id = v_store and p.status in ('dudosa', 'pendiente')), '[]'::jsonb),
    'published', coalesce((
      select jsonb_agg(public.merchant_photo_json(p, auth.uid()) order by p.created_at desc, p.id)
      from public.merchant_photos p
      where p.store_id = v_store and p.status = 'aprobada'), '[]'::jsonb),
    'withdrawn', coalesce((
      select jsonb_agg(j order by d desc, i)
      from (select public.merchant_photo_json(p, auth.uid()) as j, p.decided_at as d, p.id as i
            from public.merchant_photos p
            where p.store_id = v_store and p.status = 'retirada'
            order by p.decided_at desc, p.id
            limit 20) r), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.set_member_photo_upload(uuid, boolean), public.my_merchant_store(),
  public.my_merchant_photos()
  from public, anon;
grant execute on function public.set_member_photo_upload(uuid, boolean), public.my_merchant_store(),
  public.my_merchant_photos()
  to authenticated;

-- ── Funciones del admin ──────────────────────────────────────

-- Los comercios, como en la spec 44, más los rechazos seguidos del dueño y el veredicto del nombre
create or replace function public.admin_merchant_stores() returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $$
begin
  perform public.merchant_require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id,
      'name', s.name,
      'rubro', s.rubro,
      'address', s.address,
      'barrio', s.barrio,
      'lat', s.lat,
      'lng', s.lng,
      'phone', s.phone,
      'cuit', s.cuit,
      'version', public.merchant_data_version(s),
      'status', s.status,
      'statusReason', s.status_reason,
      'requestedAt', s.requested_at,
      'approvedAt', s.approved_at,
      'statusChangedAt', s.status_changed_at,
      'nameCheck', s.name_check,
      'ownerPhotoRejections', (select m.photo_rejections_in_row from public.merchant_members m
                               where m.store_id = s.id and m.role = 'owner'),
      'ownerEmail', (select u.email from public.merchant_members m join auth.users u on u.id = m.user_id
                     where m.store_id = s.id and m.role = 'owner'),
      'members', coalesce((
        select jsonb_agg(jsonb_build_object('userId', m.user_id, 'nickname', m.nickname, 'role', m.role,
                                            'joinedAt', m.joined_at) order by m.role desc, m.joined_at, m.user_id)
        from public.merchant_members m where m.store_id = s.id), '[]'::jsonb),
      'pendingChanges', (select count(*)::int from public.merchant_store_changes c
                         where c.store_id = s.id and c.reviewed_at is null)
    ) order by s.requested_at)
    from public.merchant_stores s
  ), '[]'::jsonb);
end;
$$;

-- Las últimas 50 fotos publicadas de todos los comercios, con el nombre del comercio
create function public.admin_recent_photos() returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $$
begin
  perform public.merchant_require_admin();
  return coalesce((
    select jsonb_agg(j order by d desc, i)
    from (select public.merchant_photo_json(p, auth.uid()) || jsonb_build_object('storeName', s.name) as j,
                 coalesce(p.decided_at, p.created_at) as d, p.id as i
          from public.merchant_photos p
          join public.merchant_stores s on s.id = p.store_id
          where p.status = 'aprobada'
          order by coalesce(p.decided_at, p.created_at) desc, p.id
          limit 50) r
  ), '[]'::jsonb);
end;
$$;

revoke execute on function public.admin_merchant_stores(), public.admin_recent_photos() from public, anon;
grant execute on function public.admin_merchant_stores(), public.admin_recent_photos() to authenticated;
