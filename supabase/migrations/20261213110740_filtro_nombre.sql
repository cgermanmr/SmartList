-- ── Filtro automático: nombre del comercio (spec 45, paso 9) ─────
-- Se aplica DESPUÉS de desplegar la Edge Function `filtro`: desde acá, pedir un comercio o cambiarle el nombre exige
-- que ese nombre haya pasado por /filtro/texto en los últimos 15 minutos y no haya sido rechazado. `sin_revisar`
-- (el filtro no respondió) deja guardar y queda marcado en merchant_stores.name_check para el admin.
-- El nombre se guarda como lo revisó el filtro: sin espacios en los extremos y con los espacios de adentro juntos.

-- Nombre normalizado como normalizeText de supabase/functions/_shared/filtro-reglas.ts
create function public.merchant_normalize_name(p_name text) returns text
  language sql
  immutable
  set search_path = ''
as $$
  select btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'))
$$;

-- Veredicto del filtro para ese nombre: 'aprobado' o 'sin_revisar'. Sin revisión reciente, o rechazado, un error
create function public.merchant_name_verdict(p_name text) returns text
  language plpgsql
  stable
  security definer
  set search_path = ''
as $$
declare
  v_verdict text;
begin
  select t.verdict into v_verdict
    from public.moderation_texts t
    where t.user_id = auth.uid() and t.kind = 'nombre_comercio' and t.text = p_name
      and t.created_at > now() - interval '15 minutes' and t.verdict <> 'rechazado'
    order by t.created_at desc
    limit 1;
  if v_verdict is not null then
    return v_verdict;
  end if;
  if exists (select 1 from public.moderation_texts t
             where t.user_id = auth.uid() and t.kind = 'nombre_comercio' and t.text = p_name
               and t.created_at > now() - interval '15 minutes') then
    raise exception 'Ese nombre no está permitido. Elegí otro.';
  end if;
  raise exception 'Falta revisar el nombre. Probá de nuevo.';
end;
$$;

revoke execute on function public.merchant_normalize_name(text), public.merchant_name_verdict(text)
  from public, anon, authenticated;

create or replace function public.request_merchant_store(p_name text, p_rubro text, p_address text, p_barrio text,
                                                         p_lat double precision, p_lng double precision,
                                                         p_phone text, p_cuit text, p_nickname text) returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_store uuid;
  v_name text := public.merchant_normalize_name(p_name);
  v_phone text := public.merchant_digits(p_phone);
  v_cuit text := public.merchant_digits(p_cuit);
  v_barrio text := nullif(btrim(coalesce(p_barrio, '')), '');
  v_check text;
begin
  if auth.uid() is null then
    raise exception 'Sin sesión';
  end if;
  perform public.merchant_check_data(v_name, p_rubro, p_address, v_barrio, p_lat, p_lng, v_phone, v_cuit);
  if not public.group_valid_text(p_nickname, 30) then
    raise exception 'Tu nombre en el comercio tiene que tener entre 1 y 30 caracteres';
  end if;
  if exists (select 1 from public.merchant_members where user_id = auth.uid()) then
    raise exception 'Ya sos parte de un comercio';
  end if;
  v_check := public.merchant_name_verdict(v_name);
  insert into public.merchant_stores (name, rubro, address, barrio, lat, lng, phone, cuit, invite_code, name_check)
    values (v_name, p_rubro, btrim(p_address), v_barrio, p_lat, p_lng, v_phone, v_cuit,
            public.group_new_invite_code(), v_check)
    returning id into v_store;
  insert into public.merchant_members (store_id, user_id, nickname, role)
    values (v_store, auth.uid(), btrim(p_nickname), 'owner');
  return v_store;
exception
  when unique_violation then
    raise exception 'Ya sos parte de un comercio';
end;
$$;

-- Solo si cambia el nombre se exige el veredicto (y se actualiza name_check)
create or replace function public.update_merchant_store(p_name text, p_rubro text, p_address text, p_barrio text,
                                                        p_lat double precision, p_lng double precision,
                                                        p_phone text, p_cuit text) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_current record := public.merchant_current(true);
  v_name text := public.merchant_normalize_name(p_name);
  v_phone text := public.merchant_digits(p_phone);
  v_cuit text := public.merchant_digits(p_cuit);
  v_barrio text := nullif(btrim(coalesce(p_barrio, '')), '');
  v_old_name text;
  v_check text;
begin
  if v_current.status = 'baja' then
    raise exception 'El comercio está dado de baja';
  end if;
  perform public.merchant_check_data(v_name, p_rubro, p_address, v_barrio, p_lat, p_lng, v_phone, v_cuit);
  select s.name, s.name_check into v_old_name, v_check from public.merchant_stores s where s.id = v_current.store_id;
  if v_name is distinct from v_old_name then
    v_check := public.merchant_name_verdict(v_name);
  end if;
  update public.merchant_stores
    set name = v_name, rubro = p_rubro, address = btrim(p_address), barrio = v_barrio, lat = p_lat,
        lng = p_lng, phone = v_phone, cuit = v_cuit, name_check = v_check
    where id = v_current.store_id;
end;
$$;
