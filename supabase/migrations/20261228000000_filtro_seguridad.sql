-- Filtro de fotos y textos (spec 45): correcciones de la revisión de seguridad
--  1. Salir del comercio y volver con el link no borra la suspensión ni los rechazos seguidos
--  2. Un nombre rechazado sigue rechazado durante la ventana de 15 minutos, aunque otra revisión diga otra cosa
--  3. Los límites de 30 revisiones de texto por hora y 50 fotos por día se cuentan y se reservan en un solo paso:
--     pedidos simultáneos ya no los pasan. La Edge Function reserva antes de llamar al filtro

-- ── 1. Rechazos de quien sale del comercio ───────────────────
-- Al salir (o al sacarlo el dueño), un empleado con rechazos seguidos o sin permiso de subir fotos deja acá su
-- estado; si vuelve al mismo comercio, lo recupera. Se borra con el comercio o con la cuenta

create table public.merchant_photo_strikes (
  store_id               uuid        not null references public.merchant_stores (id) on delete cascade,
  user_id                uuid        not null references auth.users (id) on delete cascade,
  can_upload_photos      boolean     not null,
  photo_rejections_in_row integer    not null,
  photo_suspended_at     timestamptz,
  primary key (store_id, user_id)
);

revoke all on public.merchant_photo_strikes from anon, authenticated;
alter table public.merchant_photo_strikes enable row level security;

-- Guarda el estado de un empleado antes de que deje el comercio (solo si hay algo que recordar)
create function public.merchant_save_photo_strikes(p_store_id uuid, p_user_id uuid) returns void
  language sql
  security definer
  set search_path = ''
as $$
  insert into public.merchant_photo_strikes
    (store_id, user_id, can_upload_photos, photo_rejections_in_row, photo_suspended_at)
  select m.store_id, m.user_id, m.can_upload_photos, m.photo_rejections_in_row, m.photo_suspended_at
    from public.merchant_members m
    where m.store_id = p_store_id and m.user_id = p_user_id and m.role = 'employee'
      and (m.photo_rejections_in_row > 0 or not m.can_upload_photos)
  on conflict (store_id, user_id) do update
    set can_upload_photos = excluded.can_upload_photos,
        photo_rejections_in_row = excluded.photo_rejections_in_row,
        photo_suspended_at = excluded.photo_suspended_at
$$;

revoke execute on function public.merchant_save_photo_strikes(uuid, uuid) from public, anon, authenticated;

-- Al entrar un empleado, recupera lo guardado de ese comercio
create function public.merchant_members_restore_strikes() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_strike public.merchant_photo_strikes;
begin
  if new.role <> 'employee' then
    return new;
  end if;
  delete from public.merchant_photo_strikes
    where store_id = new.store_id and user_id = new.user_id
    returning * into v_strike;
  if v_strike.store_id is not null then
    new.can_upload_photos := v_strike.can_upload_photos;
    new.photo_rejections_in_row := v_strike.photo_rejections_in_row;
    new.photo_suspended_at := v_strike.photo_suspended_at;
  end if;
  return new;
end;
$$;

revoke execute on function public.merchant_members_restore_strikes() from public, anon, authenticated;

create trigger merchant_members_restore_strikes
  before insert on public.merchant_members
  for each row execute function public.merchant_members_restore_strikes();

-- Como en la spec 44, más guardar el estado de fotos del empleado que sale
create or replace function public.remove_merchant_member(p_user_id uuid) returns void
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
  perform public.merchant_save_photo_strikes(v_current.store_id, p_user_id);
  delete from public.merchant_members
    where store_id = v_current.store_id and user_id = p_user_id and role = 'employee';
  if found then
    update public.merchant_stores set invite_code = public.group_new_invite_code() where id = v_current.store_id;
  end if;
end;
$$;

create or replace function public.leave_merchant_store() returns void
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
  perform public.merchant_save_photo_strikes(v_current.store_id, auth.uid());
  delete from public.merchant_members where user_id = auth.uid();
end;
$$;

-- ── 2. El rechazo de un nombre manda ─────────────────────────
-- 'revisando': la Edge Function reservó la revisión y todavía no hay veredicto (no sirve para guardar el nombre)

alter table public.moderation_texts drop constraint moderation_texts_verdict_check;
alter table public.moderation_texts
  add constraint moderation_texts_verdict_check check (verdict in ('aprobado', 'rechazado', 'sin_revisar', 'revisando'));

create or replace function public.merchant_name_verdict(p_name text) returns text
  language plpgsql
  stable
  security definer
  set search_path = ''
as $$
declare
  v_verdict text;
begin
  if exists (select 1 from public.moderation_texts t
             where t.user_id = auth.uid() and t.kind = 'nombre_comercio' and t.text = p_name
               and t.created_at > now() - interval '15 minutes' and t.verdict = 'rechazado') then
    raise exception 'Ese nombre no está permitido. Elegí otro.';
  end if;
  select t.verdict into v_verdict
    from public.moderation_texts t
    where t.user_id = auth.uid() and t.kind = 'nombre_comercio' and t.text = p_name
      and t.created_at > now() - interval '15 minutes' and t.verdict in ('aprobado', 'sin_revisar')
    order by t.created_at desc
    limit 1;
  if v_verdict is null then
    raise exception 'Falta revisar el nombre. Probá de nuevo.';
  end if;
  return v_verdict;
end;
$$;

revoke execute on function public.merchant_name_verdict(text) from public, anon, authenticated;

-- ── 3. Reservas de la Edge Function ──────────────────────────
-- Las llama solo la Edge Function (clave de servicio). Los errores son claves que ella traduce al texto y al código
-- HTTP de cada caso

-- Una revisión de texto: cuenta las de la última hora y reserva una fila 'revisando', bajo un bloqueo por usuario
create function public.filtro_reserve_text(p_user_id uuid, p_kind text, p_text text, p_max integer) returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('filtro_texto:' || p_user_id::text, 0));
  if (select count(*) from public.moderation_texts
      where user_id = p_user_id and created_at > now() - interval '1 hour') >= p_max then
    raise exception 'text_limit';
  end if;
  insert into public.moderation_texts (user_id, kind, text, verdict)
    values (p_user_id, p_kind, p_text, 'revisando')
    returning id into v_id;
  return v_id;
end;
$$;

-- Una foto: con la fila del integrante bloqueada, revisa comercio activo, permiso y límite del día, y crea la foto
-- pendiente. Devuelve { id, storeId }
create function public.filtro_reserve_photo(p_user_id uuid, p_name text, p_brand text, p_presentation text,
                                            p_ean text, p_day_start timestamptz, p_max integer) returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_member public.merchant_members;
  v_status text;
  v_id uuid;
begin
  select * into v_member from public.merchant_members where user_id = p_user_id for update;
  if v_member.user_id is null then
    raise exception 'no_member';
  end if;
  select status into v_status from public.merchant_stores where id = v_member.store_id;
  if v_status <> 'activo' then
    raise exception 'store_not_active';
  end if;
  if v_member.role <> 'owner' and not v_member.can_upload_photos then
    raise exception '%', case when v_member.photo_suspended_at is not null then 'suspended' else 'no_permission' end;
  end if;
  if (select count(*) from public.merchant_photos
      where uploaded_by = p_user_id and created_at >= p_day_start) >= p_max then
    raise exception 'daily_limit';
  end if;
  insert into public.merchant_photos (store_id, uploaded_by, product_name, brand, presentation, ean)
    values (v_member.store_id, p_user_id, p_name, p_brand, p_presentation, p_ean)
    returning id into v_id;
  return jsonb_build_object('id', v_id, 'storeId', v_member.store_id);
end;
$$;

revoke execute on function public.filtro_reserve_text(uuid, text, text, integer),
  public.filtro_reserve_photo(uuid, text, text, text, text, timestamptz, integer)
  from public, anon, authenticated;
grant execute on function public.filtro_reserve_text(uuid, text, text, integer),
  public.filtro_reserve_photo(uuid, text, text, text, text, timestamptz, integer)
  to service_role;
