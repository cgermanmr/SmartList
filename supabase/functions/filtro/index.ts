// ── Edge Function `filtro` (spec 45) ─────────────────────────
// Filtro automático de fotos y textos de los comercios: capa 1 OpenAI omni-moderation, capa 2 Claude Haiku 5.5.
//   POST /filtro/texto    { kind, text, mode }          → { verdict, result? }
//   POST /filtro/foto     multipart: file, name, …, mode → { id?, status, reason?, result? }
//   POST /filtro/decidir  { photoId, action, reason? }  → { status }
// Identifica al usuario con su JWT y usa la clave de servicio para las tablas y Storage. Sin OPENAI_API_KEY o
// ANTHROPIC_API_KEY, esa capa cuenta como falla (fotos pendientes, textos sin_revisar). La lógica pura está en
// ../_shared/filtro-reglas.ts, con tests.

import { createClient, type User } from 'npm:@supabase/supabase-js@^2.119.0';
import Anthropic from 'npm:@anthropic-ai/sdk@^1.20.0';
import { encodeBase64 } from 'jsr:@std/encoding@^1.0.0/base64';
import {
  argentinaDayStart, CLAUDE_MODEL, combinePhotoVerdict, combineTextVerdict, FILTER_ERRORS, isJpeg, LAYER_TIMEOUT_MS,
  type Layer1Result, MAX_PHOTO_BYTES, MAX_PHOTOS_PER_DAY, MAX_TEXT_CHECKS_PER_HOUR, MODERATION_MODEL,
  parseClaudeVerdict, parseModeration, PHOTO_SYSTEM_PROMPT, PHOTO_VERDICT_SCHEMA, type PhotoContext,
  photoContextText, type PhotoLayer2Result, photoUserText, REJECT_REASON_VALUES, type RejectReason,
  TEXT_SYSTEM_PROMPT, TEXT_VERDICT_SCHEMA, type TextLayer2Result, textUserText, validatePhotoContext,
  validateTextInput,
} from '../_shared/filtro-reglas.ts';

const PENDING_BUCKET = 'fotos-comercios-pendientes';
const PUBLIC_BUCKET = 'fotos-comercios';
const PUBLIC_CACHE_SECONDS = '3600';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// ── HTTP ─────────────────────────────────────────────────────

const ALLOWED_ORIGINS = [
  /^https:\/\/elchanguito\.vercel\.app$/,
  /^https:\/\/elchanguito-[a-z0-9-]+-cgermanmrs-projects\.vercel\.app$/,  // previews de Vercel
  /^http:\/\/localhost:4200$/,
];

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
  if (ALLOWED_ORIGINS.some(re => re.test(origin))) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function json(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
  });
}

async function currentUser(req: Request): Promise<User> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'Sin sesión');
  return data.user;
}

function isAdmin(user: User): boolean {
  return user.app_metadata?.role === 'admin';
}

function requireAdmin(user: User): void {
  if (!isAdmin(user)) throw new HttpError(403, 'No tenés acceso');
}

// ── Capas ────────────────────────────────────────────────────

/** Corre una capa con un límite de tiempo; mide cuánto tardó */
async function timed<T extends { ok: boolean }>(
  run: (signal: AbortSignal) => Promise<T>,
  fail: (error: string) => T,
): Promise<{ result: T; ms: number }> {
  const start = performance.now();
  let result: T;
  try {
    result = await run(AbortSignal.timeout(LAYER_TIMEOUT_MS));
  } catch (e) {
    const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError'
      || e instanceof Anthropic.APIConnectionTimeoutError);
    result = fail(timeout ? `Tardó más de ${LAYER_TIMEOUT_MS / 1000} s` : e instanceof Error ? e.message : String(e));
  }
  return { result, ms: Math.round(performance.now() - start) };
}

type ModerationInput = string | ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[];

function layer1(input: ModerationInput) {
  return timed<Layer1Result>(async signal => {
    const key = Deno.env.get('OPENAI_API_KEY');
    if (!key) return { ok: false, error: 'Sin OPENAI_API_KEY' };
    const res = await fetch('https://api.openai.com/v1/moderations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODERATION_MODEL, input }),
      signal,
    });
    if (!res.ok) return { ok: false, error: `OpenAI respondió ${res.status}` };
    return parseModeration(await res.json());
  }, error => ({ ok: false, error }));
}

function anthropicClient(): Anthropic | null {
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  return key ? new Anthropic({ apiKey: key, maxRetries: 0, timeout: LAYER_TIMEOUT_MS }) : null;
}

/** Claude con salida estructurada: devuelve el texto JSON de la respuesta, o un error */
async function askClaude(
  client: Anthropic,
  system: string,
  content: Anthropic.ContentBlockParam[],
  schema: Record<string, unknown>,
  signal: AbortSignal,
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const response = await client.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: 2048,
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    system,
    messages: [{ role: 'user', content }],
  }, { signal });
  if (response.stop_reason === 'refusal') return { ok: false, error: 'Claude no quiso revisarlo' };
  if (response.stop_reason === 'max_tokens') return { ok: false, error: 'Claude no terminó la respuesta' };
  const block = response.content.find(b => b.type === 'text');
  return block && block.type === 'text' ? { ok: true, text: block.text } : { ok: false, error: 'Claude no respondió' };
}

function photoLayer2(base64: string, context: PhotoContext) {
  return timed<PhotoLayer2Result>(async signal => {
    const client = anthropicClient();
    if (!client) return { ok: false, error: 'Sin ANTHROPIC_API_KEY' };
    const answer = await askClaude(client, PHOTO_SYSTEM_PROMPT, [
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64 } },
      { type: 'text', text: photoUserText(context) },
    ], PHOTO_VERDICT_SCHEMA, signal);
    return answer.ok ? parseClaudeVerdict(answer.text, 'foto') : answer;
  }, error => ({ ok: false, error }));
}

function textLayer2(text: string) {
  return timed<TextLayer2Result>(async signal => {
    const client = anthropicClient();
    if (!client) return { ok: false, error: 'Sin ANTHROPIC_API_KEY' };
    const answer = await askClaude(client, TEXT_SYSTEM_PROMPT, [{ type: 'text', text: textUserText(text) }],
      TEXT_VERDICT_SCHEMA, signal);
    return answer.ok ? parseClaudeVerdict(answer.text, 'texto') : answer;
  }, error => ({ ok: false, error }));
}

/** Las dos capas sobre una foto; la capa 2 no se llama si la capa 1 la marca */
async function filterPhoto(bytes: Uint8Array, context: PhotoContext) {
  const base64 = encodeBase64(bytes);
  const c1 = await layer1([
    { type: 'text', text: photoContextText(context) },
    { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64}` } },
  ]);
  const c2 = c1.result.ok && c1.result.flagged ? null : await photoLayer2(base64, context);
  const verdict = combinePhotoVerdict(c1.result, c2?.result ?? null);
  const result = {
    capa1: c1.result,
    capa2: c2?.result ?? null,
    ms: { capa1: c1.ms, capa2: c2?.ms ?? null },
  };
  return { ...verdict, result };
}

async function filterText(text: string) {
  const c1 = await layer1(text);
  const c2 = c1.result.ok && c1.result.flagged ? null : await textLayer2(text);
  return {
    verdict: combineTextVerdict(c1.result, c2?.result ?? null),
    result: { capa1: c1.result, capa2: c2?.result ?? null, ms: { capa1: c1.ms, capa2: c2?.ms ?? null } },
  };
}

// ── /texto ───────────────────────────────────────────────────

async function handleText(req: Request, user: User): Promise<Response> {
  const body = await req.json().catch(() => null) as { kind?: unknown; text?: unknown; mode?: unknown } | null;
  const input = validateTextInput(body?.kind, body?.text);
  if (!input.ok) throw new HttpError(400, input.error);

  if (body?.mode === 'prueba') {
    requireAdmin(user);
    return json(req, 200, await filterText(input.text));
  }

  // La reserva cuenta y crea la fila ('revisando') en un solo paso: pedidos simultáneos no pasan el límite
  const { data: id, error: reserveError } = await admin.rpc('filtro_reserve_text', {
    p_user_id: user.id, p_kind: input.kind, p_text: input.text, p_max: MAX_TEXT_CHECKS_PER_HOUR,
  });
  if (reserveError) throw reserveFailure(reserveError);

  const { verdict, result } = await filterText(input.text);
  const { error } = await admin.from('moderation_texts').update({ verdict, result }).eq('id', id as string);
  if (error) throw error;
  return json(req, 200, { verdict });
}

// ── /foto ────────────────────────────────────────────────────

async function readPhoto(form: FormData) {
  const file = form.get('file');
  if (!(file instanceof File)) throw new HttpError(400, 'Falta la foto');
  if (file.size > MAX_PHOTO_BYTES) throw new HttpError(413, FILTER_ERRORS.tooBig);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isJpeg(bytes)) throw new HttpError(400, FILTER_ERRORS.notJpeg);
  const context = validatePhotoContext({
    name: form.get('name'), brand: form.get('brand'), presentation: form.get('presentation'), ean: form.get('ean'),
  });
  if (!context.ok) throw new HttpError(400, context.error);
  return { bytes, context: context.context };
}

interface Membership {
  store_id: string;
  role: 'owner' | 'employee';
  can_upload_photos: boolean;
  photo_suspended_at: string | null;
  merchant_stores: { status: string };
}

async function membership(userId: string): Promise<Membership | null> {
  const { data, error } = await admin.from('merchant_members')
    .select('store_id, role, can_upload_photos, photo_suspended_at, merchant_stores!inner(status)')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data as unknown as Membership | null;
}

// Errores de las reservas (filtro_reserve_text / filtro_reserve_photo): una clave por caso → código y texto
const RESERVE_ERRORS: Record<string, [number, string]> = {
  no_member: [403, 'No sos parte de un comercio'],
  store_not_active: [403, FILTER_ERRORS.storeNotActive],
  suspended: [403, FILTER_ERRORS.suspended],
  no_permission: [403, FILTER_ERRORS.noPermission],
  daily_limit: [429, FILTER_ERRORS.dailyLimit],
  text_limit: [429, FILTER_ERRORS.textLimit],
};

function reserveFailure(error: { message: string }): Error {
  const known = RESERVE_ERRORS[error.message];
  return known ? new HttpError(known[0], known[1]) : new Error(error.message);
}

async function photoStatus(id: string): Promise<{ status: string; reason: string | null } | null> {
  const { data, error } = await admin.from('merchant_photos').select('status, reason').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

/** Borra un archivo de un bucket; false si Storage devolvió un error (queda registrado) */
async function removeFile(bucket: string, path: string): Promise<boolean> {
  const { error } = await admin.storage.from(bucket).remove([path]);
  if (error) console.error(`No se pudo borrar ${bucket}/${path}`, error);
  return !error;
}

async function handlePhoto(req: Request, user: User): Promise<Response> {
  const form = await req.formData().catch(() => null);
  if (!form) throw new HttpError(400, 'Falta la foto');

  if (form.get('mode') === 'prueba') {
    requireAdmin(user);
    const { bytes, context } = await readPhoto(form);
    return json(req, 200, await filterPhoto(bytes, context));
  }

  // Modo comercio: un integrante de un comercio activo con permiso (el dueño no se suspende solo). La reserva revisa
  // todo y crea la fila pendiente con la fila del integrante bloqueada: cuenta para el límite del día aunque el
  // filtro no responda, y pedidos simultáneos no pasan el límite
  const { bytes, context } = await readPhoto(form);
  const { data: reserved, error: reserveError } = await admin.rpc('filtro_reserve_photo', {
    p_user_id: user.id, p_name: context.name, p_brand: context.brand ?? null,
    p_presentation: context.presentation ?? null, p_ean: context.ean ?? null,
    p_day_start: argentinaDayStart(new Date()).toISOString(), p_max: MAX_PHOTOS_PER_DAY,
  });
  if (reserveError) throw reserveFailure(reserveError);
  const { id, storeId } = reserved as { id: string; storeId: string };
  const path = `${storeId}/${id}.jpg`;

  const { status, reason, result } = await filterPhoto(bytes, context);

  // Aprobada → bucket público; dudosa o pendiente → pendientes; rechazada → no se guarda el archivo
  const bucket = status === 'rechazada' ? null : status === 'aprobada' ? PUBLIC_BUCKET : PENDING_BUCKET;
  if (bucket) {
    const { error: uploadError } = await admin.storage.from(bucket).upload(path, bytes, {
      contentType: 'image/jpeg',
      cacheControl: status === 'aprobada' ? PUBLIC_CACHE_SECONDS : undefined,
    });
    if (uploadError) {
      await admin.from('merchant_photos').delete().eq('id', id).eq('status', 'pendiente');
      throw new HttpError(500, 'No se pudo guardar la foto. Probá de nuevo.');
    }
  }

  // Mientras el filtro revisaba, la foto ya estaba en Por revisar: si el dueño decidió antes, manda su decisión
  const decided = status === 'aprobada' || status === 'rechazada';
  const { data: updated, error: updateError } = await admin.from('merchant_photos').update({
    status, reason: reason ?? null, filter_result: result,
    decided_at: decided ? new Date().toISOString() : null, decided_as: decided ? 'filtro' : null,
  }).eq('id', id).eq('status', 'pendiente').is('decided_at', null).select('id');
  if (updateError) throw updateError;
  if (updated?.length) return json(req, 200, { id, status, reason: reason ?? null });

  const current = await photoStatus(id);
  if (bucket && !(bucket === PUBLIC_BUCKET && current?.status === 'aprobada')) {
    await removeFile(bucket, path);
  }
  return json(req, 200, { id, status: current?.status ?? status, reason: current?.reason ?? null });
}

// ── /decidir ─────────────────────────────────────────────────

async function handleDecide(req: Request, user: User): Promise<Response> {
  const body = await req.json().catch(() => null) as { photoId?: unknown; action?: unknown; reason?: unknown } | null;
  const action = body?.action;
  if (action !== 'aprobar' && action !== 'rechazar' && action !== 'retirar') throw new HttpError(400, 'Acción desconocida');
  const reason = REJECT_REASON_VALUES.find(r => r === body?.reason) as RejectReason | undefined;
  if (action !== 'aprobar' && !reason) throw new HttpError(400, 'Elegí el motivo');
  if (typeof body?.photoId !== 'string') throw new HttpError(400, 'Falta la foto');

  const { data: photo, error } = await admin.from('merchant_photos')
    .select('id, store_id, status').eq('id', body.photoId).maybeSingle();
  if (error && error.code !== '22P02') throw error;  // 22P02: id que no es uuid
  if (!photo) throw new HttpError(404, 'La foto no existe');

  const member = await membership(user.id);
  const owner = member?.role === 'owner' && member.store_id === photo.store_id;
  const asAdmin = !owner && isAdmin(user);
  if (!owner && !(asAdmin && action === 'retirar')) {
    throw new HttpError(403, asAdmin ? 'El admin de El Changuito no aprueba ni rechaza fotos'
      : 'Solo el dueño del comercio puede hacerlo');
  }
  if (owner && member.merchant_stores.status !== 'activo') throw new HttpError(403, FILTER_ERRORS.storeNotActive);

  const path = `${photo.store_id}/${photo.id}.jpg`;
  const decision = {
    decided_at: new Date().toISOString(), decided_by: user.id, decided_as: owner ? 'owner' : 'admin',
  };

  // Retirar borra el archivo antes de cambiar el estado: si el borrado falla, la foto sigue publicada y se puede
  // retirar de nuevo (nunca queda "retirada" con el archivo a la vista)
  if (action === 'retirar') {
    if (photo.status !== 'aprobada') throw new HttpError(409, 'La foto no está publicada');
    if (!await removeFile(PUBLIC_BUCKET, path)) {
      throw new HttpError(500, 'No se pudo retirar la foto. Probá de nuevo.');
    }
    const { data: updated, error: updateError } = await admin.from('merchant_photos')
      .update({ status: 'retirada', reason, ...decision })
      .eq('id', photo.id).eq('status', 'aprobada').select('id');
    if (updateError) throw updateError;
    if (!updated?.length) throw new HttpError(409, 'La foto no está publicada');
    return json(req, 200, { status: 'retirada' });
  }

  if (photo.status !== 'dudosa' && photo.status !== 'pendiente') {
    throw new HttpError(409, 'La foto ya no está por revisar');
  }

  if (action === 'aprobar') {
    const { data: file, error: downloadError } = await admin.storage.from(PENDING_BUCKET).download(path);
    if (downloadError || !file) throw new HttpError(500, 'No se encontró el archivo de la foto');
    const { error: uploadError } = await admin.storage.from(PUBLIC_BUCKET).upload(path, file, {
      contentType: 'image/jpeg', cacheControl: PUBLIC_CACHE_SECONDS, upsert: true,
    });
    if (uploadError) throw new HttpError(500, 'No se pudo publicar la foto. Probá de nuevo.');
  }

  const status = action === 'aprobar' ? 'aprobada' : 'rechazada';
  const { data: updated, error: updateError } = await admin.from('merchant_photos')
    .update({ status, reason: action === 'aprobar' ? null : reason, ...decision })
    .eq('id', photo.id).in('status', ['dudosa', 'pendiente']).select('id');
  if (updateError) throw updateError;
  if (!updated?.length) {
    // Otro decidió antes: si no quedó aprobada, el archivo recién publicado no puede quedar a la vista
    if (action === 'aprobar' && (await photoStatus(photo.id))?.status !== 'aprobada') {
      await removeFile(PUBLIC_BUCKET, path);
    }
    throw new HttpError(409, 'La foto ya no está por revisar');
  }
  await removeFile(PENDING_BUCKET, path);
  return json(req, 200, { status });
}

// ── Entrada ──────────────────────────────────────────────────

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, 405, { error: 'Método no permitido' });
  try {
    const user = await currentUser(req);
    const route = new URL(req.url).pathname.split('/').pop();
    if (route === 'texto') return await handleText(req, user);
    if (route === 'foto') return await handlePhoto(req, user);
    if (route === 'decidir') return await handleDecide(req, user);
    return json(req, 404, { error: 'Ruta desconocida' });
  } catch (e) {
    if (e instanceof HttpError) return json(req, e.status, { error: e.message });
    console.error(e);
    return json(req, 500, { error: 'Algo falló. Probá de nuevo.' });
  }
});
