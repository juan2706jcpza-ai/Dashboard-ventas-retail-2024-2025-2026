'use strict';
require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { createClient } = require('@supabase/supabase-js');

const { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY } = process.env;
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const MAX_LECTORES = parseInt(process.env.MAX_LECTORES || '5', 10);
const PORT = process.env.PORT || 3000;
if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Faltan variables: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}
const opts = { auth: { autoRefreshToken: false, persistSession: false } };
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, opts); // solo servidor
const anon = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, opts);

const app = express();
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: { directives: {
    defaultSrc: ["'self'"], scriptSrc: ["'self'", "'unsafe-inline'"], styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'none'"], upgradeInsecureRequests: null } },
}));
app.use(express.json({ limit: '10mb' }));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false }));
const loginLimit = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Demasiados intentos. Espere 15 minutos.' } });

// ---------- utilidades ----------
class HttpError extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; } }
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const must = ({ data, error }) => { if (error) throw dbError(error); return data; };
function dbError(e) {
  const m = e.message || 'Error de base de datos';
  if (m.includes('PERIODO_CERRADO:')) return new HttpError(409, 'Hay meses cerrados que serán reemplazados.', { codigo: 'PERIODO_CERRADO', periodos: m.split('PERIODO_CERRADO:')[1].trim().split(',') });
  if (m.includes('DATOS_INVALIDOS')) return new HttpError(400, m.split('DATOS_INVALIDOS:')[1].trim());
  if (e.code === '23505') return new HttpError(409, 'Ya existe un registro con ese valor único.');
  if (e.code === '23503') return new HttpError(409, 'El registro está relacionado con otros datos.');
  if (e.code === '23514') return new HttpError(400, 'El valor no cumple una restricción de la base de datos.');
  console.error('DB:', e);
  return new HttpError(500, 'Error de base de datos.');
}
const str = (v, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const int = v => (Number.isInteger(+v) ? +v : NaN);
const normCod = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
async function audit(req, accion, tabla, id, antes, despues, detalle) {
  const { error } = await db.from('auditoria').insert({ usuario_id: req.user.id, email: req.user.email, accion, tabla,
    registro_id: id == null ? null : String(id), antes: antes ?? null, despues: despues ?? null, detalle: detalle ?? null });
  if (error) console.error('auditoria:', error.message);
}

// ---------- autenticación ----------
async function perfilDe(id) {
  const { data } = await db.from('perfiles').select('id,email,nombre,rol,activo').eq('id', id).maybeSingle();
  return data;
}
const auth = wrap(async (req, _res, next) => {
  const t = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!t) throw new HttpError(401, 'Sesión requerida.');
  const { data, error } = await db.auth.getUser(t);
  if (error || !data?.user) throw new HttpError(401, 'Sesión vencida.');
  const p = await perfilDe(data.user.id);
  if (!p || !p.activo) throw new HttpError(403, 'Usuario sin acceso.');
  req.user = p; next();
});
const soloAdmin = (req, _res, next) => (req.user.rol === 'admin' ? next() : next(new HttpError(403, 'Solo el administrador puede hacer esto.')));

app.get('/api/health', (_q, r) => r.json({ ok: true }));

app.post('/api/auth/login', loginLimit, wrap(async (req, res) => {
  const email = str(req.body.email, 200).toLowerCase(), password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!EMAIL_RE.test(email) || !password) throw new HttpError(400, 'Ingrese correo y contraseña.');
  const { data, error } = await anon().auth.signInWithPassword({ email, password });
  if (error || !data?.session) {
    console.warn('Login fallido:', email, error ? `${error.status} ${error.code || ''} ${error.message}` : 'sin sesión');
    if (!error || error.code === 'invalid_credentials' || error.status === 400) throw new HttpError(401, 'Correo o contraseña incorrectos.');
    throw new HttpError(502, 'No se pudo validar el acceso con la base de datos. Intente de nuevo en un minuto.');
  }
  const p = await perfilDe(data.user.id);
  if (!p || !p.activo) throw new HttpError(403, 'Usuario sin acceso. Contacte al administrador.');
  res.json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token, perfil: p });
}));
app.post('/api/auth/refresh', loginLimit, wrap(async (req, res) => {
  const rt = typeof req.body.refresh_token === 'string' ? req.body.refresh_token : '';
  const { data, error } = await anon().auth.refreshSession({ refresh_token: rt });
  if (error || !data?.session) throw new HttpError(401, 'Sesión vencida.');
  const p = await perfilDe(data.user.id);
  if (!p || !p.activo) throw new HttpError(403, 'Usuario sin acceso.');
  res.json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token, perfil: p });
}));
app.get('/api/me', auth, (req, res) => res.json({ perfil: req.user }));

// ---------- datos para el dashboard (todos los usuarios) ----------
app.get('/api/dataset', auth, wrap(async (_req, res) => {
  const d = must(await db.rpc('fn_dataset'));
  res.set('Cache-Control', 'no-store').json(d);
}));

// ---------- carga de Excel (admin) ----------
app.post('/api/import', auth, soloAdmin, wrap(async (req, res) => {
  const { archivo, data, forzar } = req.body || {};
  if (!data || !Array.isArray(data.stores) || !Array.isArray(data.months) || !data.months.length) throw new HttpError(400, 'Datos de carga inválidos.');
  if (data.stores.length > 2000 || data.months.length > 240) throw new HttpError(400, 'La carga excede los límites permitidos.');
  const r = must(await db.rpc('fn_importar', { p_usuario: req.user.id, p_email: req.user.email, p_archivo: str(archivo, 200),
    p_data: { stores: data.stores, months: data.months }, p_forzar: forzar === true }));
  res.json(r);
}));

// ---------- catálogos ----------
const admin = express.Router();
admin.use(auth, soloAdmin);

admin.get('/departamentos', wrap(async (_q, res) => res.json(must(await db.from('departamentos').select('id,codigo,nombre').order('nombre')))));

// Marcas
admin.get('/marcas', wrap(async (_q, res) => res.json(must(await db.from('marcas').select('*').order('codigo')))));
admin.post('/marcas', wrap(async (req, res) => {
  const codigo = str(req.body.codigo, 20).toUpperCase(), nombre = str(req.body.nombre, 80);
  if (!/^[A-Z0-9]{1,20}$/.test(codigo)) throw new HttpError(400, 'Código inválido (solo letras y números, sin espacios).');
  if (!nombre) throw new HttpError(400, 'Ingrese el nombre de la marca.');
  const row = must(await db.from('marcas').insert({ codigo, nombre }).select().single());
  await audit(req, 'CREAR', 'marcas', row.id, null, row); res.status(201).json(row);
}));
admin.put('/marcas/:id', wrap(async (req, res) => {
  const id = int(req.params.id), nombre = str(req.body.nombre, 80);
  if (!(id > 0) || !nombre) throw new HttpError(400, 'Datos inválidos.');
  const antes = must(await db.from('marcas').select('*').eq('id', id).single());
  const row = must(await db.from('marcas').update({ nombre }).eq('id', id).select().single());
  await audit(req, 'MODIFICAR', 'marcas', id, antes, row); res.json(row);
}));
const toggle = (tabla, activo, pre) => wrap(async (req, res) => {
  const id = int(req.params.id); if (!(id > 0)) throw new HttpError(400, 'Id inválido.');
  if (pre) await pre(req, id);
  const antes = must(await db.from(tabla).select('*').eq('id', id).single());
  const row = must(await db.from(tabla).update({ activo }).eq('id', id).select().single());
  await audit(req, activo ? 'REACTIVAR' : 'DESACTIVAR', tabla, id, antes, row); res.json(row);
});
admin.post('/marcas/:id/desactivar', toggle('marcas', false));
admin.post('/marcas/:id/reactivar', toggle('marcas', true));

// Tiendas
admin.get('/tiendas', wrap(async (_q, res) => res.json(must(await db.from('tiendas')
  .select('id,codigo,nombre,activo,marca_id,departamento_id,marcas(codigo,nombre),departamentos(nombre)').order('codigo')))));
admin.post('/tiendas', wrap(async (req, res) => {
  const nombre = str(req.body.nombre, 100), marca_id = int(req.body.marca_id);
  const departamento_id = req.body.departamento_id ? int(req.body.departamento_id) : null;
  if (!nombre) throw new HttpError(400, 'Ingrese el nombre de la tienda.');
  if (!(marca_id > 0)) throw new HttpError(400, 'Seleccione la marca.');
  if (Number.isNaN(departamento_id)) throw new HttpError(400, 'Departamento inválido.');
  const codigo = normCod(nombre);
  const row = must(await db.from('tiendas').insert({ codigo, nombre, marca_id, departamento_id }).select().single());
  await audit(req, 'CREAR', 'tiendas', row.id, null, row); res.status(201).json(row);
}));
admin.put('/tiendas/:id', wrap(async (req, res) => {
  const id = int(req.params.id), nombre = str(req.body.nombre, 100), marca_id = int(req.body.marca_id);
  const departamento_id = req.body.departamento_id ? int(req.body.departamento_id) : null;
  if (!(id > 0) || !nombre || !(marca_id > 0) || Number.isNaN(departamento_id)) throw new HttpError(400, 'Datos inválidos.');
  const antes = must(await db.from('tiendas').select('*').eq('id', id).single());
  const row = must(await db.from('tiendas').update({ nombre, marca_id, departamento_id }).eq('id', id).select().single());
  await audit(req, 'MODIFICAR', 'tiendas', id, antes, row); res.json(row);
}));
admin.post('/tiendas/:id/desactivar', toggle('tiendas', false));
admin.post('/tiendas/:id/reactivar', toggle('tiendas', true));

// Periodos
const diasMes = (y, m) => new Date(y, m, 0).getDate();
async function periodoCerrado(id, forzar) {
  const p = must(await db.from('periodos').select('*').eq('id', id).single());
  if (p.cerrado && forzar !== true) throw new HttpError(409, 'El mes está cerrado.', { codigo: 'PERIODO_CERRADO', periodos: [`${p.anio}-${String(p.mes).padStart(2, '0')}`] });
  return p;
}
admin.get('/periodos', wrap(async (_q, res) => res.json(must(await db.from('periodos').select('*').order('anio', { ascending: false }).order('mes', { ascending: false })))));
admin.post('/periodos', wrap(async (req, res) => {
  const anio = int(req.body.anio), mes = int(req.body.mes);
  if (!(anio >= 2000 && anio <= 2100) || !(mes >= 1 && mes <= 12)) throw new HttpError(400, 'Año o mes inválido.');
  const row = must(await db.from('periodos').insert({ anio, mes, dias_mes: diasMes(anio, mes), cerrado: anio < new Date().getFullYear() }).select().single());
  await audit(req, 'CREAR', 'periodos', row.id, null, row); res.status(201).json(row);
}));
admin.put('/periodos/:id', wrap(async (req, res) => {
  const id = int(req.params.id); if (!(id > 0)) throw new HttpError(400, 'Id inválido.');
  const antes = await periodoCerrado(id, req.body.forzar);
  const cambios = {};
  if (req.body.ultimo_dia !== undefined) { const v = int(req.body.ultimo_dia); if (!(v >= 0 && v <= antes.dias_mes)) throw new HttpError(400, 'Último día inválido.'); cambios.ultimo_dia = v; }
  if (req.body.otros_canales !== undefined) { const v = Number(req.body.otros_canales); if (!Number.isFinite(v)) throw new HttpError(400, 'Otros canales inválido.'); cambios.otros_canales = v; }
  if (req.body.cerrado !== undefined) cambios.cerrado = req.body.cerrado === true;
  if (!Object.keys(cambios).length) throw new HttpError(400, 'Nada que modificar.');
  const row = must(await db.from('periodos').update(cambios).eq('id', id).select().single());
  await audit(req, 'MODIFICAR', 'periodos', id, antes, row); res.json(row);
}));
admin.post('/periodos/:id/desactivar', toggle('periodos', false, (req, id) => periodoCerrado(id, req.body.forzar)));
admin.post('/periodos/:id/reactivar', toggle('periodos', true));

// Ventas por tienda y mes
admin.get('/ventas', wrap(async (req, res) => {
  const pid = int(req.query.periodo_id); if (!(pid > 0)) throw new HttpError(400, 'Periodo inválido.');
  res.json(must(await db.from('ventas_tienda_mes').select('tienda_id,monto,activo,tiendas(codigo,nombre,activo)').eq('periodo_id', pid).order('tienda_id')));
}));
admin.put('/ventas', wrap(async (req, res) => {
  const periodo_id = int(req.body.periodo_id), tienda_id = int(req.body.tienda_id), monto = Number(req.body.monto);
  if (!(periodo_id > 0) || !(tienda_id > 0)) throw new HttpError(400, 'Datos inválidos.');
  if (!Number.isFinite(monto) || monto < 0 || monto > 1e12) throw new HttpError(400, 'El monto debe ser un número mayor o igual a 0.');
  await periodoCerrado(periodo_id, req.body.forzar);
  const { data: antes } = await db.from('ventas_tienda_mes').select('*').eq('periodo_id', periodo_id).eq('tienda_id', tienda_id).maybeSingle();
  const row = must(await db.from('ventas_tienda_mes').upsert({ periodo_id, tienda_id, monto: Math.round(monto * 100) / 100, activo: true }, { onConflict: 'periodo_id,tienda_id' }).select().single());
  await audit(req, antes ? 'MODIFICAR' : 'CREAR', 'ventas_tienda_mes', `${periodo_id}/${tienda_id}`, antes, row); res.json(row);
}));
const ventaActivo = activo => wrap(async (req, res) => {
  const periodo_id = int(req.body.periodo_id), tienda_id = int(req.body.tienda_id);
  if (!(periodo_id > 0) || !(tienda_id > 0)) throw new HttpError(400, 'Datos inválidos.');
  await periodoCerrado(periodo_id, req.body.forzar);
  const antes = must(await db.from('ventas_tienda_mes').select('*').eq('periodo_id', periodo_id).eq('tienda_id', tienda_id).single());
  const row = must(await db.from('ventas_tienda_mes').update({ activo }).eq('periodo_id', periodo_id).eq('tienda_id', tienda_id).select().single());
  await audit(req, activo ? 'REACTIVAR' : 'DESACTIVAR', 'ventas_tienda_mes', `${periodo_id}/${tienda_id}`, antes, row); res.json(row);
});
admin.post('/ventas/desactivar', ventaActivo(false));
admin.post('/ventas/reactivar', ventaActivo(true));

// Usuarios
admin.get('/usuarios', wrap(async (_q, res) => res.json(must(await db.from('perfiles').select('id,email,nombre,rol,activo,creado_en').order('rol').order('email')))));
admin.post('/usuarios', wrap(async (req, res) => {
  const email = str(req.body.email, 200).toLowerCase(), nombre = str(req.body.nombre, 100), password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Correo inválido.');
  if (password.length < 10) throw new HttpError(400, 'La contraseña debe tener al menos 10 caracteres.');
  const { count } = await db.from('perfiles').select('id', { count: 'exact', head: true }).eq('rol', 'lector').eq('activo', true);
  if ((count || 0) >= MAX_LECTORES) throw new HttpError(409, `Se alcanzó el máximo de ${MAX_LECTORES} usuarios lectores activos.`);
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new HttpError(400, 'No se pudo crear el usuario: ' + error.message);
  const { error: e2 } = await db.from('perfiles').insert({ id: data.user.id, email, nombre: nombre || null, rol: 'lector' });
  if (e2) { await db.auth.admin.deleteUser(data.user.id); throw dbError(e2); }
  await audit(req, 'CREAR', 'perfiles', data.user.id, null, { email, nombre, rol: 'lector' }); res.status(201).json({ id: data.user.id, email });
}));
async function lector(req) {
  const p = must(await db.from('perfiles').select('*').eq('id', req.params.id).single());
  if (p.rol === 'admin') throw new HttpError(403, 'No se puede modificar al administrador desde aquí.');
  return p;
}
admin.post('/usuarios/:id/desactivar', wrap(async (req, res) => {
  const antes = await lector(req);
  const row = must(await db.from('perfiles').update({ activo: false }).eq('id', antes.id).select().single());
  await audit(req, 'DESACTIVAR', 'perfiles', antes.id, { email: antes.email, activo: true }, { activo: false }); res.json(row);
}));
admin.post('/usuarios/:id/reactivar', wrap(async (req, res) => {
  const antes = await lector(req);
  const { count } = await db.from('perfiles').select('id', { count: 'exact', head: true }).eq('rol', 'lector').eq('activo', true);
  if ((count || 0) >= MAX_LECTORES) throw new HttpError(409, `Se alcanzó el máximo de ${MAX_LECTORES} usuarios lectores activos.`);
  const row = must(await db.from('perfiles').update({ activo: true }).eq('id', antes.id).select().single());
  await audit(req, 'REACTIVAR', 'perfiles', antes.id, { email: antes.email, activo: false }, { activo: true }); res.json(row);
}));
admin.post('/usuarios/:id/password', wrap(async (req, res) => {
  const antes = await lector(req), password = typeof req.body.password === 'string' ? req.body.password : '';
  if (password.length < 10) throw new HttpError(400, 'La contraseña debe tener al menos 10 caracteres.');
  const { error } = await db.auth.admin.updateUserById(antes.id, { password });
  if (error) throw new HttpError(400, error.message);
  await audit(req, 'MODIFICAR', 'perfiles', antes.id, null, null, 'Cambio de contraseña de ' + antes.email); res.json({ ok: true });
}));

// Auditoría
admin.get('/auditoria', wrap(async (req, res) => {
  let q = db.from('auditoria').select('*').order('creado_en', { ascending: false }).limit(Math.min(int(req.query.limit) || 200, 500));
  const t = str(req.query.tabla, 40); if (t) q = q.eq('tabla', t);
  res.json(must(await q));
}));
app.use('/api/admin', admin);

// ---------- estáticos y errores ----------
app.use('/api', (_q, _r, next) => next(new HttpError(404, 'Ruta no encontrada.')));
const fs = require('fs');
const PUB = path.join(__dirname, 'public');
if (fs.existsSync(path.join(PUB, 'index.html'))) {
  app.use(express.static(PUB, { maxAge: '1h', index: 'index.html' }));
} else {
  // Estructura plana (todos los archivos en la raíz del repositorio): se sirven SOLO estos archivos, nunca el resto.
  const MAP = {
    '/': 'index.html', '/index.html': 'index.html', '/styles.css': 'styles.css',
    '/js/parse.js': 'parse.js', '/js/api.js': 'api.js', '/js/mapa.js': 'mapa.js', '/js/admin.js': 'admin.js', '/js/app.js': 'app.js',
    '/vendor/xlsx.full.min.js': 'xlsx.full.min.js', '/vendor/chart.umd.js': 'chart.umd.js',
    '/data/peru_departamentos.geojson': 'peru_departamentos.geojson'
  };
  Object.values(MAP).forEach(f => { if (!fs.existsSync(path.join(__dirname, f))) console.warn('Falta el archivo del sitio:', f); });
  app.get(Object.keys(MAP), (req, res) => res.sendFile(path.join(__dirname, MAP[req.path]), { maxAge: '5m' }));
  console.log('Sirviendo el sitio desde la raíz del repositorio (estructura plana).');
}
app.use((err, _req, res, _next) => {
  const e = err instanceof HttpError ? err : (err.type === 'entity.too.large' ? new HttpError(413, 'Archivo demasiado grande.') : new HttpError(500, 'Error interno.'));
  if (e.status === 500) console.error(err);
  res.status(e.status).json({ error: e.message, ...(e.extra || {}) });
});

// ---------- administrador inicial ----------
async function ensureAdmin() {
  const { data: ex } = await db.from('perfiles').select('id').eq('rol', 'admin').limit(1);
  if (ex && ex.length) {
    // Recuperación: con RESET_ADMIN_PASSWORD=true y un ADMIN_PASSWORD nuevo se restablece la clave del administrador.
    if (process.env.RESET_ADMIN_PASSWORD === 'true' && ADMIN_PASSWORD.length >= 10) {
      const { error } = await db.auth.admin.updateUserById(ex[0].id, { password: ADMIN_PASSWORD, email_confirm: true });
      console.log(error ? 'No se pudo restablecer la contraseña: ' + error.message : 'Contraseña del administrador restablecida. Quite RESET_ADMIN_PASSWORD.');
    }
    return;
  }
  if (!ADMIN_EMAIL || ADMIN_PASSWORD.length < 10) { console.warn('No hay administrador: defina ADMIN_EMAIL y ADMIN_PASSWORD (mín. 10 caracteres).'); return; }
  let uid;
  const created = await db.auth.admin.createUser({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, email_confirm: true });
  if (created.error) {
    const { data } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
    uid = data?.users?.find(u => (u.email || '').toLowerCase() === ADMIN_EMAIL)?.id;
    if (!uid) throw created.error;
    await db.auth.admin.updateUserById(uid, { password: ADMIN_PASSWORD, email_confirm: true });
  } else uid = created.data.user.id;
  const { error } = await db.from('perfiles').insert({ id: uid, email: ADMIN_EMAIL, nombre: 'Administrador', rol: 'admin' });
  if (error) throw error;
  console.log('Administrador creado:', ADMIN_EMAIL);
}
app.listen(PORT, () => console.log('Servidor en puerto', PORT));
ensureAdmin().catch(e => console.error('ensureAdmin:', e.message));
