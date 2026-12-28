-- Filtro de fotos y textos (spec 45): la decisión sobre una foto cuenta aunque quien la subió ya no esté en el comercio
--  1. Si un empleado sale (o lo sacan) con fotos por revisar y después el dueño se las rechaza, esos rechazos se
--     guardan en merchant_photo_strikes: al volver con el link, los recupera y queda suspendido al tercero
--  2. Guardar el estado de quien sale bloquea su fila: una decisión que llega al mismo tiempo no se pierde

-- ── 1. Decisiones sobre fotos de quien ya no está ────────────

create or replace function public.merchant_photos_after_decision() returns trigger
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
    -- Ya no está en el comercio: la decisión queda guardada para cuando vuelva
    if new.status = 'aprobada' then
      update public.merchant_photo_strikes set photo_rejections_in_row = 0
        where store_id = new.store_id and user_id = new.uploaded_by;
    elsif new.status in ('rechazada', 'retirada') then
      insert into public.merchant_photo_strikes as s
          (store_id, user_id, can_upload_photos, photo_rejections_in_row, photo_suspended_at)
        values (new.store_id, new.uploaded_by, true, 1, null)
        on conflict (store_id, user_id) do update set photo_rejections_in_row = s.photo_rejections_in_row + 1
        returning s.photo_rejections_in_row into v_count;
      if v_count >= 3 then
        update public.merchant_photo_strikes
          set can_upload_photos = false, photo_suspended_at = coalesce(photo_suspended_at, now())
          where store_id = new.store_id and user_id = new.uploaded_by;
      end if;
    end if;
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

revoke execute on function public.merchant_photos_after_decision() from public, anon, authenticated;

-- ── 2. Guardar el estado de quien sale, con su fila bloqueada ─

create or replace function public.merchant_save_photo_strikes(p_store_id uuid, p_user_id uuid) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_member public.merchant_members;
begin
  -- La misma fila que bloquea merchant_photos_after_decision: una decisión simultánea espera o ya está contada
  select * into v_member from public.merchant_members
    where store_id = p_store_id and user_id = p_user_id and role = 'employee'
    for update;
  if v_member.user_id is null or (v_member.photo_rejections_in_row = 0 and v_member.can_upload_photos) then
    return;
  end if;
  insert into public.merchant_photo_strikes
      (store_id, user_id, can_upload_photos, photo_rejections_in_row, photo_suspended_at)
    values (v_member.store_id, v_member.user_id, v_member.can_upload_photos, v_member.photo_rejections_in_row,
            v_member.photo_suspended_at)
    on conflict (store_id, user_id) do update
      set can_upload_photos = excluded.can_upload_photos,
          photo_rejections_in_row = excluded.photo_rejections_in_row,
          photo_suspended_at = excluded.photo_suspended_at;
end;
$$;

revoke execute on function public.merchant_save_photo_strikes(uuid, uuid) from public, anon, authenticated;
