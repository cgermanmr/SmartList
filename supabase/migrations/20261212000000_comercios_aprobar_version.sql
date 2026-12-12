-- ── Aprobar solo los datos que el admin vio (spec 44) ─────────
-- El dueño puede editar el comercio mientras está en revisión, y esas ediciones no se registran (los cambios se
-- registran desde que está activo). Sin esta comprobación, el admin podía aprobar datos que cambiaron después de
-- abrir /admin. admin_merchant_stores da una versión de los datos de cada comercio y Aprobar la manda: si no coincide
-- con la actual, la base rechaza la aprobación.

-- Versión de los datos que el admin verifica: cambia si cambia cualquiera de ellos
create function public.merchant_data_version(s public.merchant_stores) returns text
  language sql
  immutable
  set search_path = ''
as $$
  select md5(jsonb_build_array(s.name, s.rubro, s.address, s.barrio, s.lat, s.lng, s.phone, s.cuit)::text);
$$;

revoke execute on function public.merchant_data_version(public.merchant_stores) from public, anon, authenticated;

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

-- La firma cambia (p_version): se borra la anterior para que no queden dos versiones en la API
drop function public.admin_set_merchant_status(uuid, text, text);

create function public.admin_set_merchant_status(p_store_id uuid, p_status text, p_reason text,
                                                 p_version text default null) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_store public.merchant_stores;
  v_status text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.merchant_require_admin();
  select * into v_store from public.merchant_stores where id = p_store_id for update;
  v_status := v_store.status;
  if v_status is null then
    raise exception 'El comercio no existe';
  end if;
  if p_status = 'activo' and v_status in ('solicitado', 'suspendido', 'baja') then
    if v_status = 'solicitado' and p_version is distinct from public.merchant_data_version(v_store) then
      raise exception 'Los datos del comercio cambiaron desde que abriste la página. Revisalos de nuevo antes de aprobar.';
    end if;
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

revoke execute on function public.admin_set_merchant_status(uuid, text, text, text) from public, anon;
grant execute on function public.admin_set_merchant_status(uuid, text, text, text) to authenticated;
