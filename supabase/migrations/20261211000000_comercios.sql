-- Cuenta de comercio, local y equipo (spec 44): un comercio a la vez por usuario (dueño o empleado), solicitud con
-- aprobación manual de un admin, equipo de hasta 10 con link de invitación, baja lógica y registro de los cambios de
-- datos de un comercio activo. Los errores son mensajes en español que la app muestra tal cual

create table public.merchant_stores (
  id                uuid             primary key default gen_random_uuid(),
  name              text             not null check (char_length(name) between 1 and 60),
  rubro             text             not null check (rubro in ('almacen', 'autoservicio', 'verduleria', 'carniceria',
                                                              'fiambreria', 'panaderia', 'dietetica', 'otro')),
  address           text             not null check (char_length(address) between 1 and 120),
  barrio            text             check (char_length(barrio) <= 60),
  lat               double precision not null check (lat between -56 and -21),
  lng               double precision not null check (lng between -74 and -53),
  phone             text             not null check (phone ~ '^[0-9]{8,15}$'),  -- solo dígitos
  cuit              text             check (cuit ~ '^[0-9]{11}$'),              -- dígito verificador en las funciones
  status            text             not null default 'solicitado'
                    check (status in ('solicitado', 'rechazado', 'activo', 'suspendido', 'baja')),
  status_reason     text             check (char_length(status_reason) <= 200),
  invite_code       text             not null unique,
  requested_at      timestamptz      not null default now(),
  approved_at       timestamptz,
  status_changed_at timestamptz      not null default now()
);

create table public.merchant_members (
  store_id  uuid        not null references public.merchant_stores (id) on delete cascade,
  user_id   uuid        not null unique references auth.users (id) on delete cascade,  -- un comercio a la vez
  nickname  text        not null check (char_length(nickname) between 1 and 30),
  role      text        not null check (role in ('owner', 'employee')),
  joined_at timestamptz not null default now(),
  primary key (store_id, user_id)
);
create unique index merchant_members_one_owner on public.merchant_members (store_id) where role = 'owner';

create table public.merchant_store_changes (
  id          uuid        primary key default gen_random_uuid(),
  store_id    uuid        not null references public.merchant_stores (id) on delete cascade,
  changed_by  uuid        references auth.users (id) on delete set null,
  changed_at  timestamptz not null default now(),
  before      jsonb       not null,   -- name, rubro, address, barrio, lat, lng, phone, cuit
  after       jsonb       not null,
  reviewed_at timestamptz
);
create index merchant_store_changes_store on public.merchant_store_changes (store_id);
create index merchant_store_changes_pending on public.merchant_store_changes (changed_at) where reviewed_at is null;

-- Sin permisos directos: todo pasa por las funciones de abajo (security definer), como los grupos (spec 22)
revoke all on public.merchant_stores, public.merchant_members, public.merchant_store_changes from anon, authenticated;
alter table public.merchant_stores enable row level security;
alter table public.merchant_members enable row level security;
alter table public.merchant_store_changes enable row level security;

-- ── Ayudas internas ──────────────────────────────────────────

-- Admin: role 'admin' en app_metadata (lo pone el dueño de la base por SQL; el usuario no lo puede cambiar)
create function public.is_admin() returns boolean
  language sql
  stable
  set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
$$;

create function public.merchant_require_admin() returns void
  language plpgsql
  stable
  set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'No tenés acceso';
  end if;
end;
$$;

-- CUIT: 11 dígitos y dígito verificador (pesos 5, 4, 3, 2, 7, 6, 5, 4, 3, 2; módulo 11)
create function public.merchant_valid_cuit(p_cuit text) returns boolean
  language plpgsql
  immutable
  set search_path = ''
as $$
declare
  v_weights int[] := array[5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  v_sum int := 0;
  v_check int;
begin
  if p_cuit is null or p_cuit !~ '^[0-9]{11}$' then
    return false;
  end if;
  for i in 1..10 loop
    v_sum := v_sum + substr(p_cuit, i, 1)::int * v_weights[i];
  end loop;
  v_check := 11 - (v_sum % 11);
  if v_check = 11 then
    v_check := 0;
  end if;
  return v_check < 10 and v_check = substr(p_cuit, 11, 1)::int;
end;
$$;

-- Solo dígitos; vacío → null
create function public.merchant_digits(p_text text) returns text
  language sql
  immutable
  set search_path = ''
as $$
  select nullif(regexp_replace(coalesce(p_text, ''), '[^0-9]', '', 'g'), '')
$$;

-- Valida los datos del local (ya normalizados)
create function public.merchant_check_data(p_name text, p_rubro text, p_address text, p_barrio text,
                                           p_lat double precision, p_lng double precision, p_phone text,
                                           p_cuit text) returns void
  language plpgsql
  immutable
  set search_path = ''
as $$
begin
  if not public.group_valid_text(p_name, 60)
     or p_rubro is null
     or p_rubro not in ('almacen', 'autoservicio', 'verduleria', 'carniceria', 'fiambreria', 'panaderia',
                        'dietetica', 'otro')
     or not public.group_valid_text(p_address, 120)
     or coalesce(char_length(p_barrio), 0) > 60
     or p_lat is null or p_lat not between -56 and -21
     or p_lng is null or p_lng not between -74 and -53
     or p_phone is null or p_phone !~ '^[0-9]{8,15}$'
     or (p_cuit is not null and not public.merchant_valid_cuit(p_cuit)) then
    raise exception 'Revisá los datos del comercio';
  end if;
end;
$$;

-- Comercio del que llama, bloqueado (ordena las acciones simultáneas), con su estado y su rol
create function public.merchant_current(p_owner boolean, out store_id uuid, out status text, out role text)
  language plpgsql
  set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sin sesión';
  end if;
  select m.store_id, m.role into store_id, role from public.merchant_members m where m.user_id = auth.uid();
  if store_id is null then
    raise exception 'No sos parte de un comercio';
  end if;
  if p_owner and role <> 'owner' then
    raise exception 'Solo el dueño puede hacerlo';
  end if;
  select s.status into status from public.merchant_stores s where s.id = merchant_current.store_id for update;
end;
$$;

revoke execute on function public.merchant_require_admin(), public.merchant_valid_cuit(text),
  public.merchant_digits(text),
  public.merchant_check_data(text, text, text, text, double precision, double precision, text, text),
  public.merchant_current(boolean) from public, anon, authenticated;

-- ── Triggers ─────────────────────────────────────────────────

-- Al borrarse la membresía del dueño (borró su cuenta): sin aprobar, el comercio se borra; si no, queda en baja sin
-- dueño, con datos y equipo. En el borrado en cascada de un comercio, el comercio ya no existe y no hace nada
create function public.merchant_members_after_delete() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_status text;
begin
  if old.role <> 'owner' then
    return null;
  end if;
  select status into v_status from public.merchant_stores where id = old.store_id for update;
  if v_status is null then
    return null;
  end if;
  if v_status in ('solicitado', 'rechazado') then
    delete from public.merchant_stores where id = old.store_id;
  else
    update public.merchant_stores
      set status = 'baja', status_reason = 'Cuenta del dueño borrada', status_changed_at = now()
      where id = old.store_id;
  end if;
  return null;
end;
$$;

create trigger merchant_members_after_delete
  after delete on public.merchant_members
  for each row execute function public.merchant_members_after_delete();

-- Con el comercio activo o suspendido, cada cambio de datos queda para que el admin lo revise
create function public.merchant_stores_log_change() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_before jsonb := jsonb_build_object('name', old.name, 'rubro', old.rubro, 'address', old.address,
                                       'barrio', old.barrio, 'lat', old.lat, 'lng', old.lng, 'phone', old.phone,
                                       'cuit', old.cuit);
  v_after jsonb := jsonb_build_object('name', new.name, 'rubro', new.rubro, 'address', new.address,
                                      'barrio', new.barrio, 'lat', new.lat, 'lng', new.lng, 'phone', new.phone,
                                      'cuit', new.cuit);
begin
  if old.status in ('activo', 'suspendido') and v_before is distinct from v_after then
    insert into public.merchant_store_changes (store_id, changed_by, before, after)
      values (new.id, auth.uid(), v_before, v_after);
  end if;
  return new;
end;
$$;

create trigger merchant_stores_log_change
  before update on public.merchant_stores
  for each row execute function public.merchant_stores_log_change();

revoke execute on function public.merchant_members_after_delete(), public.merchant_stores_log_change()
  from public, anon, authenticated;

-- ── Funciones del comerciante ────────────────────────────────

create function public.request_merchant_store(p_name text, p_rubro text, p_address text, p_barrio text,
                                              p_lat double precision, p_lng double precision, p_phone text,
                                              p_cuit text, p_nickname text) returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_store uuid;
  v_phone text := public.merchant_digits(p_phone);
  v_cuit text := public.merchant_digits(p_cuit);
  v_barrio text := nullif(btrim(coalesce(p_barrio, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Sin sesión';
  end if;
  perform public.merchant_check_data(p_name, p_rubro, p_address, v_barrio, p_lat, p_lng, v_phone, v_cuit);
  if not public.group_valid_text(p_nickname, 30) then
    raise exception 'Tu nombre en el comercio tiene que tener entre 1 y 30 caracteres';
  end if;
  if exists (select 1 from public.merchant_members where user_id = auth.uid()) then
    raise exception 'Ya sos parte de un comercio';
  end if;
  insert into public.merchant_stores (name, rubro, address, barrio, lat, lng, phone, cuit, invite_code)
    values (btrim(p_name), p_rubro, btrim(p_address), v_barrio, p_lat, p_lng, v_phone, v_cuit,
            public.group_new_invite_code())
    returning id into v_store;
  insert into public.merchant_members (store_id, user_id, nickname, role)
    values (v_store, auth.uid(), btrim(p_nickname), 'owner');
  return v_store;
exception
  when unique_violation then
    raise exception 'Ya sos parte de un comercio';
end;
$$;

-- El comercio del que llama con su equipo (sin mails), o null. Teléfono y CUIT solo para el dueño; el link, solo
-- para el dueño y con el comercio activo
create function public.my_merchant_store() returns jsonb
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
    'members', (
      select jsonb_agg(jsonb_build_object('userId', m.user_id, 'nickname', m.nickname, 'role', m.role,
                                          'joinedAt', m.joined_at, 'isMe', m.user_id = me.user_id)
                       order by m.role desc, m.joined_at, m.user_id)  -- el dueño primero ('owner' > 'employee')
      from public.merchant_members m
      where m.store_id = s.id
    )
  )
  from public.merchant_members me
  join public.merchant_stores s on s.id = me.store_id
  where me.user_id = auth.uid()
$$;

create function public.update_merchant_store(p_name text, p_rubro text, p_address text, p_barrio text,
                                             p_lat double precision, p_lng double precision, p_phone text,
                                             p_cuit text) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_current record := public.merchant_current(true);
  v_phone text := public.merchant_digits(p_phone);
  v_cuit text := public.merchant_digits(p_cuit);
  v_barrio text := nullif(btrim(coalesce(p_barrio, '')), '');
begin
  if v_current.status = 'baja' then
    raise exception 'El comercio está dado de baja';
  end if;
  perform public.merchant_check_data(p_name, p_rubro, p_address, v_barrio, p_lat, p_lng, v_phone, v_cuit);
  update public.merchant_stores
    set name = btrim(p_name), rubro = p_rubro, address = btrim(p_address), barrio = v_barrio, lat = p_lat,
        lng = p_lng, phone = v_phone, cuit = v_cuit
    where id = v_current.store_id;
end;
$$;

create function public.resend_merchant_request() returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_current record := public.merchant_current(true);
begin
  if v_current.status <> 'rechazado' then
    raise exception 'La solicitud no está rechazada';
  end if;
  update public.merchant_stores
    set status = 'solicitado', status_reason = null, status_changed_at = now(), requested_at = now()
    where id = v_current.store_id;
end;
$$;

create function public.cancel_merchant_request() returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_current record := public.merchant_current(true);
begin
  if v_current.status not in ('solicitado', 'rechazado') then
    raise exception 'El comercio ya fue aprobado: para dejarlo, dalo de baja';
  end if;
  delete from public.merchant_stores where id = v_current.store_id;
end;
$$;

create function public.deactivate_merchant_store() returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_current record := public.merchant_current(true);
begin
  if v_current.status not in ('activo', 'suspendido') then
    raise exception 'El comercio no está activo';
  end if;
  update public.merchant_stores
    set status = 'baja', status_reason = 'Dado de baja por el dueño', status_changed_at = now()
    where id = v_current.store_id;
end;
$$;

-- Nombre, rubro, barrio y cantidad de integrantes de una invitación a un comercio activo; también sin sesión
create function public.merchant_invite_preview(p_code text) returns table (name text, rubro text, barrio text,
                                                                           members int)
  language sql
  stable
  security definer
  set search_path = ''
as $$
  select s.name, s.rubro, s.barrio, (select count(*)::int from public.merchant_members m where m.store_id = s.id)
  from public.merchant_stores s
  where s.invite_code = p_code and s.status = 'activo'
$$;

create function public.join_merchant_store(p_code text, p_nickname text) returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_store uuid;
  v_current uuid;
begin
  if auth.uid() is null then
    raise exception 'Sin sesión';
  end if;
  if not public.group_valid_text(p_nickname, 30) then
    raise exception 'Tu nombre en el comercio tiene que tener entre 1 y 30 caracteres';
  end if;
  -- El bloqueo ordena las uniones simultáneas (límite de 10); con él, el código pudo haber cambiado
  select id into v_store from public.merchant_stores
    where invite_code = p_code and status = 'activo'
    for update;
  if v_store is null then
    raise exception 'El link de invitación no es válido o cambió. Pedile uno nuevo al dueño del comercio.';
  end if;
  select store_id into v_current from public.merchant_members where user_id = auth.uid();
  if v_current = v_store then
    return v_store;
  end if;
  if v_current is not null then
    raise exception 'Ya sos parte de un comercio';
  end if;
  if (select count(*) from public.merchant_members where store_id = v_store) >= 10 then
    raise exception 'El equipo está completo (10 integrantes).';
  end if;
  insert into public.merchant_members (store_id, user_id, nickname, role)
    values (v_store, auth.uid(), btrim(p_nickname), 'employee');
  return v_store;
exception
  when unique_violation then
    raise exception 'Ya sos parte de un comercio';
end;
$$;

create function public.regenerate_merchant_invite() returns text
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_current record := public.merchant_current(true);
  v_code text;
begin
  if v_current.status <> 'activo' then
    raise exception 'El comercio no está activo';
  end if;
  update public.merchant_stores set invite_code = public.group_new_invite_code()
    where id = v_current.store_id
    returning invite_code into v_code;
  return v_code;
end;
$$;

-- Sacar a un empleado también cambia el link: con el anterior podía volver a entrar (como en los grupos)
create function public.remove_merchant_member(p_user_id uuid) returns void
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
  if p_user_id = auth.uid() then
    raise exception 'No te podés sacar a vos';
  end if;
  delete from public.merchant_members
    where store_id = v_current.store_id and user_id = p_user_id and role = 'employee';
  if found then
    update public.merchant_stores set invite_code = public.group_new_invite_code() where id = v_current.store_id;
  end if;
end;
$$;

create function public.leave_merchant_store() returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_current record := public.merchant_current(false);
begin
  if v_current.role = 'owner' then
    raise exception 'El dueño no puede salir: tiene que dar de baja el comercio';
  end if;
  delete from public.merchant_members where user_id = auth.uid();
end;
$$;

create function public.set_merchant_nickname(p_nickname text) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  perform public.merchant_current(false);
  if not public.group_valid_text(p_nickname, 30) then
    raise exception 'Tu nombre en el comercio tiene que tener entre 1 y 30 caracteres';
  end if;
  update public.merchant_members set nickname = btrim(p_nickname) where user_id = auth.uid();
end;
$$;

revoke execute on function
  public.request_merchant_store(text, text, text, text, double precision, double precision, text, text, text),
  public.my_merchant_store(),
  public.update_merchant_store(text, text, text, text, double precision, double precision, text, text),
  public.resend_merchant_request(), public.cancel_merchant_request(), public.deactivate_merchant_store(),
  public.merchant_invite_preview(text), public.join_merchant_store(text, text), public.regenerate_merchant_invite(),
  public.remove_merchant_member(uuid), public.leave_merchant_store(), public.set_merchant_nickname(text),
  public.is_admin()
  from public, anon;
grant execute on function
  public.request_merchant_store(text, text, text, text, double precision, double precision, text, text, text),
  public.my_merchant_store(),
  public.update_merchant_store(text, text, text, text, double precision, double precision, text, text),
  public.resend_merchant_request(), public.cancel_merchant_request(), public.deactivate_merchant_store(),
  public.join_merchant_store(text, text), public.regenerate_merchant_invite(), public.remove_merchant_member(uuid),
  public.leave_merchant_store(), public.set_merchant_nickname(text), public.is_admin()
  to authenticated;
grant execute on function public.merchant_invite_preview(text) to anon, authenticated;

-- ── Funciones del admin ──────────────────────────────────────
-- Todas empiezan con merchant_require_admin(): la app muestra /admin según la sesión, pero la seguridad está acá

-- Todos los comercios con sus datos, el mail del dueño (o null), el equipo (sin mails) y los cambios sin revisar
create function public.admin_merchant_stores() returns jsonb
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
      'status', s.status,
      'statusReason', s.status_reason,
      'requestedAt', s.requested_at,
      'approvedAt', s.approved_at,
      'statusChangedAt', s.status_changed_at,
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

-- Cambios sin revisar, el más viejo primero, con el nombre del comercio y el mail de quien lo cambió
create function public.admin_merchant_changes() returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
as $$
begin
  perform public.merchant_require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id,
      'storeId', c.store_id,
      'storeName', s.name,
      'changedByEmail', u.email,
      'changedAt', c.changed_at,
      'before', c.before,
      'after', c.after
    ) order by c.changed_at, c.id)
    from public.merchant_store_changes c
    join public.merchant_stores s on s.id = c.store_id
    left join auth.users u on u.id = c.changed_by
    where c.reviewed_at is null
  ), '[]'::jsonb);
end;
$$;

-- Aprobar o reactivar (activo), rechazar y suspender (con motivo). Reactivar desde la baja exige dueño
create function public.admin_set_merchant_status(p_store_id uuid, p_status text, p_reason text) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_status text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.merchant_require_admin();
  select status into v_status from public.merchant_stores where id = p_store_id for update;
  if v_status is null then
    raise exception 'El comercio no existe';
  end if;
  if p_status = 'activo' and v_status in ('solicitado', 'suspendido', 'baja') then
    if v_status = 'baja' and not exists (select 1 from public.merchant_members
                                         where store_id = p_store_id and role = 'owner') then
      raise exception 'El comercio no tiene dueño: asignale uno antes de reactivarlo';
    end if;
    update public.merchant_stores
      set status = 'activo', status_reason = null, status_changed_at = now(),
          approved_at = case when v_status = 'solicitado' then now() else approved_at end
      where id = p_store_id;
  elsif (p_status = 'rechazado' and v_status = 'solicitado') or (p_status = 'suspendido' and v_status = 'activo') then
    if v_reason is null or char_length(v_reason) > 200 then
      raise exception 'Escribí el motivo (hasta 200 caracteres)';
    end if;
    update public.merchant_stores
      set status = p_status, status_reason = v_reason, status_changed_at = now()
      where id = p_store_id;
  else
    raise exception 'No se puede pasar de % a %', v_status, coalesce(p_status, '(nada)');
  end if;
end;
$$;

-- Comercio en baja sin dueño: promueve a un integrante (p_user_id) o suma como dueño a la cuenta de p_email
create function public.admin_assign_merchant_owner(p_store_id uuid, p_user_id uuid, p_email text) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_status text;
  v_user uuid;
  v_email text;
  v_store uuid;
begin
  perform public.merchant_require_admin();
  select status into v_status from public.merchant_stores where id = p_store_id for update;
  if v_status is null then
    raise exception 'El comercio no existe';
  end if;
  if v_status <> 'baja' then
    raise exception 'Solo se asigna dueño a un comercio dado de baja';
  end if;
  if exists (select 1 from public.merchant_members where store_id = p_store_id and role = 'owner') then
    raise exception 'El comercio ya tiene dueño';
  end if;
  if p_user_id is not null then
    v_user := p_user_id;
  else
    select id, email into v_user, v_email from auth.users
      where lower(email) = lower(btrim(coalesce(p_email, '')));
    if v_user is null then
      raise exception 'No hay una cuenta con ese mail';
    end if;
  end if;
  select store_id into v_store from public.merchant_members where user_id = v_user;
  if v_store = p_store_id then
    update public.merchant_members set role = 'owner' where user_id = v_user;
  elsif v_store is not null then
    raise exception 'Esa cuenta ya es parte de un comercio';
  elsif p_user_id is not null then
    raise exception 'No es parte del equipo de este comercio';
  elsif (select count(*) from public.merchant_members where store_id = p_store_id) >= 10 then
    raise exception 'El equipo está completo (10 integrantes).';
  else
    insert into public.merchant_members (store_id, user_id, nickname, role)
      values (p_store_id, v_user, left(split_part(v_email, '@', 1), 30), 'owner');
  end if;
exception
  when unique_violation then
    raise exception 'Esa cuenta ya es parte de un comercio';
end;
$$;

create function public.admin_review_merchant_change(p_change_id uuid) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  perform public.merchant_require_admin();
  update public.merchant_store_changes set reviewed_at = now() where id = p_change_id and reviewed_at is null;
end;
$$;

-- Baja definitiva: borra el comercio, su equipo y sus cambios (en cascada). Solo desde la baja lógica
create function public.admin_delete_merchant_store(p_store_id uuid) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_status text;
begin
  perform public.merchant_require_admin();
  select status into v_status from public.merchant_stores where id = p_store_id for update;
  if v_status is null then
    raise exception 'El comercio no existe';
  end if;
  if v_status <> 'baja' then
    raise exception 'Solo se borra un comercio dado de baja';
  end if;
  delete from public.merchant_stores where id = p_store_id;
end;
$$;

revoke execute on function
  public.admin_merchant_stores(), public.admin_merchant_changes(), public.admin_set_merchant_status(uuid, text, text),
  public.admin_assign_merchant_owner(uuid, uuid, text), public.admin_review_merchant_change(uuid),
  public.admin_delete_merchant_store(uuid)
  from public, anon;
grant execute on function
  public.admin_merchant_stores(), public.admin_merchant_changes(), public.admin_set_merchant_status(uuid, text, text),
  public.admin_assign_merchant_owner(uuid, uuid, text), public.admin_review_merchant_change(uuid),
  public.admin_delete_merchant_store(uuid)
  to authenticated;
