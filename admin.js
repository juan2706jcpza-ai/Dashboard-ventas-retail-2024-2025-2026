// Utilidades de interfaz y panel de administración (solo rol admin; el servidor vuelve a validar todo)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const Ui = {
  close() { const m = document.getElementById('modal'); m.classList.add('hidden'); m.innerHTML = ''; },
  open(html) { const m = document.getElementById('modal'); m.innerHTML = '<div class="mbox">' + html + '</div>'; m.classList.remove('hidden'); return m; },
  confirm(msg) {
    return new Promise(res => {
      const m = Ui.open('<h3>Confirmar</h3><p>' + esc(msg) + '</p><div class="acts"><button class="btn sm gr" id="cn">Cancelar</button><button class="btn sm" id="cy">Confirmar</button></div>');
      m.querySelector('#cn').onclick = () => { Ui.close(); res(false); };
      m.querySelector('#cy').onclick = () => { Ui.close(); res(true); };
    });
  },
  form(title, fields, ok) {
    return new Promise(res => {
      const m = Ui.open('<h3>' + esc(title) + '</h3><form id="mf"><div class="frm">' + fields + '</div><div class="acts"><button type="button" class="btn sm gr" id="cn">Cancelar</button><button class="btn sm" type="submit">' + esc(ok || 'Guardar') + '</button></div></form>');
      m.querySelector('#cn').onclick = () => { Ui.close(); res(null); };
      m.querySelector('#mf').onsubmit = e => { e.preventDefault(); const o = {}; new FormData(e.target).forEach((v, k) => o[k] = v); Ui.close(); res(o); };
      const f = m.querySelector('input,select'); if (f) f.focus();
    });
  },
  view(title, html) { const m = Ui.open('<h3>' + esc(title) + '</h3>' + html + '<div class="acts"><button class="btn sm gr" id="cn">Cerrar</button></div>'); m.querySelector('#cn').onclick = Ui.close; }
};
const fld = (label, name, val, type, extra) => '<div><label>' + esc(label) + '</label><input name="' + name + '" type="' + (type || 'text') + '" value="' + esc(val) + '" ' + (extra || '') + '></div>';
const sel = (label, name, opts, cur, blank) => '<div><label>' + esc(label) + '</label><select name="' + name + '">' + (blank ? '<option value="">' + esc(blank) + '</option>' : '') +
  opts.map(o => '<option value="' + o[0] + '"' + (String(o[0]) === String(cur ?? '') ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></div>';
const AT = (hd, rows, cls) => '<div class="scr tall"><table class="adm"><thead><tr>' + hd.map(x => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
const MESN = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const pname = p => MESN[p.mes - 1] + ' ' + p.anio;
const btn = (act, label, attrs, cls) => '<button class="btn sm ' + (cls || 'gr') + '" data-adm="' + act + '" ' + (attrs || '') + '>' + label + '</button>';

async function forced(fn) {
  try { return await fn(false); } catch (e) {
    if (e.data && e.data.codigo === 'PERIODO_CERRADO') {
      if (await Ui.confirm('El mes ' + e.data.periodos.join(', ') + ' está cerrado. ¿Confirma que desea modificarlo?')) return await fn(true);
      return null;
    }
    throw e;
  }
}

const Admin = {
  A: { sec: 'tiendas', q: '', inact: false, pid: null, tabla: '' },
  SECS: [['tiendas', 'Tiendas'], ['marcas', 'Marcas'], ['periodos', 'Meses'], ['ventas', 'Ventas por tienda'], ['usuarios', 'Usuarios'], ['auditoria', 'Auditoría']],
  tab() {
    const t = this.SECS.map(s => '<button class="chip' + (this.A.sec === s[0] ? ' on' : '') + '" data-adm="sec" data-v="' + s[0] + '">' + s[1] + '</button>').join('');
    return { h: '<div class="sub-tabs">' + t + '</div><div id="admroot" class="card">Cargando…</div>', a: () => Admin.load() };
  },
  async load() {
    const root = document.getElementById('admroot'); if (!root) return;
    try { root.innerHTML = await this['s_' + this.A.sec](); }
    catch (e) { root.innerHTML = '<p class="neg">' + esc(e.message) + '</p>'; }
  },
  async done(dash) { if (dash) await loadData(true); else await Admin.load(); },
  async run(fn, dash, okMsg) {
    try { const r = await fn(); if (r === null) return; await Admin.done(dash); if (okMsg) msg(okMsg, 'ok'); }
    catch (e) { msg(e.message, 'err'); }
  },

  // ----- Tiendas -----
  async s_tiendas() {
    const [ts, ms, ds] = await Promise.all([API.get('/api/admin/tiendas'), API.get('/api/admin/marcas'), API.get('/api/admin/departamentos')]);
    this.C = { ts, ms, ds };
    const q = this.A.q.toLowerCase(), list = ts.filter(t => (this.A.inact || t.activo) && (!q || (t.codigo + ' ' + t.nombre).toLowerCase().includes(q)));
    const mo = ms.filter(m => m.activo).map(m => [m.id, m.codigo + ' · ' + m.nombre]), dop = ds.map(d => [d.id, d.nombre]);
    return '<h3>Tiendas (' + list.length + ')</h3><div class="frm" id="tnew">' + fld('Nueva tienda', 'nombre', '', 'text', 'placeholder="Ej. HP MIRAFLORES" maxlength="100"') + sel('Marca', 'marca_id', mo, '', 'Seleccione') + sel('Departamento', 'departamento_id', dop, '', 'Sin asignar') +
      btn('t-new', 'Agregar tienda', '', '') + '</div><div class="frm"><div><label>Buscar</label><input id="tq" value="' + esc(this.A.q) + '" placeholder="Código o nombre"></div><div><label><input type="checkbox" id="tin"' + (this.A.inact ? ' checked' : '') + '> Mostrar desactivadas</label></div></div>' +
      AT(['Código', 'Nombre', 'Marca', 'Departamento', 'Estado', ''], list.map(t => '<tr class="' + (t.activo ? '' : 'off') + '"><td>' + esc(t.codigo) + '</td><td>' + esc(t.nombre) + '</td><td>' + esc(t.marcas?.codigo) + '</td><td>' + esc(t.departamentos?.nombre || '—') + '</td><td>' +
        (t.activo ? 'Activa' : 'Desactivada') + '</td><td><div class="rowbtn">' + btn('t-edit', 'Editar', 'data-id="' + t.id + '"') + (t.activo ? btn('t-off', 'Desactivar', 'data-id="' + t.id + '"', 'rd') : btn('t-on', 'Reactivar', 'data-id="' + t.id + '"')) + '</div></td></tr>'));
  },
  // ----- Marcas -----
  async s_marcas() {
    const ms = await API.get('/api/admin/marcas'); this.C = { ms };
    return '<h3>Marcas (' + ms.length + ')</h3><div class="frm" id="mnew">' + fld('Código', 'codigo', '', 'text', 'maxlength="20" placeholder="Ej. VANS"') + fld('Nombre', 'nombre', '', 'text', 'maxlength="80"') + btn('m-new', 'Agregar marca', '', '') + '</div>' +
      AT(['Código', 'Nombre', 'Estado', ''], ms.map(m => '<tr class="' + (m.activo ? '' : 'off') + '"><td>' + esc(m.codigo) + '</td><td>' + esc(m.nombre) + '</td><td>' + (m.activo ? 'Activa' : 'Desactivada') + '</td><td><div class="rowbtn">' +
        btn('m-edit', 'Editar', 'data-id="' + m.id + '"') + (m.activo ? btn('m-off', 'Desactivar', 'data-id="' + m.id + '"', 'rd') : btn('m-on', 'Reactivar', 'data-id="' + m.id + '"')) + '</div></td></tr>'));
  },
  // ----- Meses -----
  async s_periodos() {
    const ps = await API.get('/api/admin/periodos'); this.C = { ps };
    return '<h3>Meses (' + ps.length + ')</h3><div class="frm" id="pnew">' + fld('Año', 'anio', new Date().getFullYear(), 'number', 'min="2000" max="2100"') + sel('Mes', 'mes', MESN.map((n, i) => [i + 1, n]), new Date().getMonth() + 1) + btn('p-new', 'Crear mes', '', '') + '</div>' +
      '<p class="sub">Los meses de años anteriores se crean como “cerrados”: modificarlos o reemplazarlos pide confirmación.</p>' +
      AT(['Mes', 'Hoja origen', 'Último día', 'Otros canales', 'Situación', 'Estado', ''], ps.map(p => '<tr class="' + (p.activo ? '' : 'off') + '"><td>' + pname(p) + '</td><td>' + esc(p.hoja || '—') + '</td><td class="r">' + p.ultimo_dia + '/' + p.dias_mes + '</td><td class="r">' + fmt(p.otros_canales) + '</td><td>' +
        (p.cerrado ? 'Cerrado' : 'Abierto') + '</td><td>' + (p.activo ? 'Activo' : 'Desactivado') + '</td><td><div class="rowbtn">' + btn('p-edit', 'Editar', 'data-id="' + p.id + '"') + btn('p-lock', p.cerrado ? 'Abrir' : 'Cerrar', 'data-id="' + p.id + '"') +
        (p.activo ? btn('p-off', 'Desactivar', 'data-id="' + p.id + '"', 'rd') : btn('p-on', 'Reactivar', 'data-id="' + p.id + '"')) + '</div></td></tr>'));
  },
  // ----- Ventas -----
  async s_ventas() {
    const [ps, ts] = await Promise.all([API.get('/api/admin/periodos'), API.get('/api/admin/tiendas')]);
    const act = ps.filter(p => p.activo); this.C = { ps, ts };
    if (!act.length) return '<p>No hay meses activos. Cree un mes o cargue un Excel.</p>';
    if (!act.some(p => p.id === this.A.pid)) this.A.pid = act[0].id;
    const per = act.find(p => p.id === this.A.pid), vs = await API.get('/api/admin/ventas?periodo_id=' + per.id);
    this.C.vs = vs;
    const tot = vs.filter(v => v.activo).reduce((a, v) => a + Number(v.monto), 0), con = new Set(vs.filter(v => v.activo).map(v => v.tienda_id));
    const libres = ts.filter(t => t.activo && !con.has(t.id)).map(t => [t.id, t.codigo]);
    return '<h3>Ventas por tienda</h3><div class="frm"><div><label>Mes</label><select id="vper">' + act.map(p => '<option value="' + p.id + '"' + (p.id === per.id ? ' selected' : '') + '>' + pname(p) + (p.cerrado ? ' (cerrado)' : '') + '</option>').join('') + '</select></div>' +
      '<div><label>Total tiendas activas</label><b>' + fmt(tot) + '</b></div></div><div class="frm" id="vnew">' + sel('Agregar venta de tienda', 'tienda_id', libres, '', 'Seleccione tienda') + fld('Monto (S/)', 'monto', '', 'number', 'min="0" step="0.01"') + btn('v-new', 'Agregar', '', '') + '</div>' +
      AT(['Tienda', 'Monto (S/)', 'Estado', ''], vs.map(v => '<tr class="' + (v.activo ? '' : 'off') + '"><td>' + esc(v.tiendas?.codigo) + (v.tiendas?.activo ? '' : ' <i>(tienda desactivada)</i>') + '</td><td><input class="adm-in" id="vm-' + v.tienda_id + '" type="number" min="0" step="0.01" value="' + Number(v.monto) + '"></td><td>' + (v.activo ? 'Activa' : 'Desactivada') + '</td><td><div class="rowbtn">' +
        btn('v-save', 'Guardar', 'data-tid="' + v.tienda_id + '"') + (v.activo ? btn('v-off', 'Desactivar', 'data-tid="' + v.tienda_id + '"', 'rd') : btn('v-on', 'Reactivar', 'data-tid="' + v.tienda_id + '"')) + '</div></td></tr>'));
  },
  // ----- Usuarios -----
  async s_usuarios() {
    const us = await API.get('/api/admin/usuarios'); this.C = { us };
    return '<h3>Usuarios (' + us.length + ')</h3><p class="sub">Un administrador y hasta 5 lectores activos. Los lectores solo pueden ver el dashboard.</p><div class="frm" id="unew">' + fld('Correo', 'email', '', 'email', 'autocomplete="off"') + fld('Nombre', 'nombre', '', 'text', 'maxlength="100"') + fld('Contraseña temporal (mín. 10)', 'password', '', 'text', 'autocomplete="off"') + btn('u-new', 'Crear lector', '', '') + '</div>' +
      AT(['Correo', 'Nombre', 'Rol', 'Estado', ''], us.map(u => '<tr class="' + (u.activo ? '' : 'off') + '"><td>' + esc(u.email) + '</td><td>' + esc(u.nombre || '') + '</td><td>' + (u.rol === 'admin' ? 'Administrador' : 'Lector') + '</td><td>' + (u.activo ? 'Activo' : 'Desactivado') + '</td><td>' +
        (u.rol === 'admin' ? '' : '<div class="rowbtn">' + (u.activo ? btn('u-off', 'Desactivar', 'data-id="' + u.id + '"', 'rd') : btn('u-on', 'Reactivar', 'data-id="' + u.id + '"')) + btn('u-pass', 'Nueva contraseña', 'data-id="' + u.id + '"') + '</div>') + '</td></tr>'));
  },
  // ----- Auditoría -----
  async s_auditoria() {
    const a = await API.get('/api/admin/auditoria?limit=300' + (this.A.tabla ? '&tabla=' + encodeURIComponent(this.A.tabla) : '')); this.C = { a };
    const tb = ['', 'tiendas', 'marcas', 'periodos', 'ventas_tienda_mes', 'perfiles'];
    return '<h3>Historial de cambios (últimos ' + a.length + ')</h3><div class="frm"><div><label>Tabla</label><select id="atab">' + tb.map(t => '<option value="' + t + '"' + (this.A.tabla === t ? ' selected' : '') + '>' + (t || 'Todas') + '</option>').join('') + '</select></div></div>' +
      AT(['Fecha', 'Usuario', 'Acción', 'Tabla', 'Registro', 'Detalle', ''], a.map((r, i) => '<tr><td>' + new Date(r.creado_en).toLocaleString('es-PE') + '</td><td>' + esc(r.email || '') + '</td><td>' + r.accion + '</td><td>' + esc(r.tabla) + '</td><td>' + esc(r.registro_id || '') + '</td><td>' + esc((r.detalle || '').slice(0, 60)) + '</td><td>' + btn('a-view', 'Ver', 'data-i="' + i + '"') + '</td></tr>'));
  },

  // ----- acciones -----
  act(b) {
    const d = b.dataset, id = +d.id, C = this.C || {};
    const val = (root, n) => document.querySelector(root + ' [name="' + n + '"]').value;
    switch (d.adm) {
      case 'sec': this.A.sec = d.v; return render();
      case 't-new': return this.run(() => API.post('/api/admin/tiendas', { nombre: val('#tnew', 'nombre'), marca_id: val('#tnew', 'marca_id'), departamento_id: val('#tnew', 'departamento_id') }), true, 'Tienda creada.');
      case 't-edit': { const t = C.ts.find(x => x.id === id);
        return Ui.form('Editar tienda ' + t.codigo, fld('Nombre', 'nombre', t.nombre, 'text', 'maxlength="100" required') + sel('Marca', 'marca_id', C.ms.filter(m => m.activo || m.id === t.marca_id).map(m => [m.id, m.codigo + ' · ' + m.nombre]), t.marca_id) + sel('Departamento', 'departamento_id', C.ds.map(x => [x.id, x.nombre]), t.departamento_id, 'Sin asignar'))
          .then(f => f && this.run(() => API.put('/api/admin/tiendas/' + id, f), true, 'Tienda actualizada.')); }
      case 't-off': return Ui.confirm('¿Desactivar la tienda? Dejará de aparecer en el dashboard (se conserva en la base y puede reactivarse).').then(ok => ok && this.run(() => API.post('/api/admin/tiendas/' + id + '/desactivar'), true, 'Tienda desactivada.'));
      case 't-on': return this.run(() => API.post('/api/admin/tiendas/' + id + '/reactivar'), true, 'Tienda reactivada.');
      case 'm-new': return this.run(() => API.post('/api/admin/marcas', { codigo: val('#mnew', 'codigo'), nombre: val('#mnew', 'nombre') }), true, 'Marca creada.');
      case 'm-edit': { const m = C.ms.find(x => x.id === id);
        return Ui.form('Editar marca ' + m.codigo, fld('Nombre', 'nombre', m.nombre, 'text', 'maxlength="80" required')).then(f => f && this.run(() => API.put('/api/admin/marcas/' + id, f), true, 'Marca actualizada.')); }
      case 'm-off': return Ui.confirm('¿Desactivar la marca? Sus tiendas dejarán de aparecer en el dashboard.').then(ok => ok && this.run(() => API.post('/api/admin/marcas/' + id + '/desactivar'), true, 'Marca desactivada.'));
      case 'm-on': return this.run(() => API.post('/api/admin/marcas/' + id + '/reactivar'), true, 'Marca reactivada.');
      case 'p-new': return this.run(() => API.post('/api/admin/periodos', { anio: val('#pnew', 'anio'), mes: val('#pnew', 'mes') }), true, 'Mes creado.');
      case 'p-edit': { const p = C.ps.find(x => x.id === id);
        return Ui.form('Editar ' + pname(p), fld('Último día con ventas (0–' + p.dias_mes + ')', 'ultimo_dia', p.ultimo_dia, 'number', 'min="0" max="' + p.dias_mes + '" required') + fld('Otros canales (S/)', 'otros_canales', Number(p.otros_canales), 'number', 'step="0.01" required'))
          .then(f => f && this.run(() => forced(fz => API.put('/api/admin/periodos/' + id, { ultimo_dia: f.ultimo_dia, otros_canales: f.otros_canales, forzar: fz })), true, 'Mes actualizado.')); }
      case 'p-lock': { const p = C.ps.find(x => x.id === id);
        return Ui.confirm(p.cerrado ? '¿Abrir el mes? Podrá modificarse sin confirmaciones adicionales.' : '¿Cerrar el mes? Modificarlo o reemplazarlo pedirá confirmación.')
          .then(ok => ok && this.run(() => API.put('/api/admin/periodos/' + id, { cerrado: !p.cerrado, forzar: true }), true, p.cerrado ? 'Mes abierto.' : 'Mes cerrado.')); }
      case 'p-off': return Ui.confirm('¿Desactivar el mes? Dejará de aparecer en el dashboard (puede reactivarse).').then(ok => ok && this.run(() => forced(fz => API.post('/api/admin/periodos/' + id + '/desactivar', { forzar: fz })), true, 'Mes desactivado.'));
      case 'p-on': return this.run(() => API.post('/api/admin/periodos/' + id + '/reactivar'), true, 'Mes reactivado.');
      case 'v-new': return this.run(() => forced(fz => API.put('/api/admin/ventas', { periodo_id: this.A.pid, tienda_id: val('#vnew', 'tienda_id'), monto: val('#vnew', 'monto'), forzar: fz })), true, 'Venta registrada.');
      case 'v-save': return this.run(() => forced(fz => API.put('/api/admin/ventas', { periodo_id: this.A.pid, tienda_id: +d.tid, monto: document.getElementById('vm-' + d.tid).value, forzar: fz })), true, 'Venta actualizada.');
      case 'v-off': return Ui.confirm('¿Desactivar la venta de esta tienda en el mes? Dejará de contarse en el dashboard.').then(ok => ok && this.run(() => forced(fz => API.post('/api/admin/ventas/desactivar', { periodo_id: this.A.pid, tienda_id: +d.tid, forzar: fz })), true, 'Venta desactivada.'));
      case 'v-on': return this.run(() => forced(fz => API.post('/api/admin/ventas/reactivar', { periodo_id: this.A.pid, tienda_id: +d.tid, forzar: fz })), true, 'Venta reactivada.');
      case 'u-new': return this.run(() => API.post('/api/admin/usuarios', { email: val('#unew', 'email'), nombre: val('#unew', 'nombre'), password: val('#unew', 'password') }), false, 'Usuario lector creado.');
      case 'u-off': return Ui.confirm('¿Desactivar al usuario? No podrá ingresar.').then(ok => ok && this.run(() => API.post('/api/admin/usuarios/' + d.id + '/desactivar'), false, 'Usuario desactivado.'));
      case 'u-on': return this.run(() => API.post('/api/admin/usuarios/' + d.id + '/reactivar'), false, 'Usuario reactivado.');
      case 'u-pass': return Ui.form('Nueva contraseña', fld('Contraseña (mín. 10 caracteres)', 'password', '', 'text', 'minlength="10" required autocomplete="off"')).then(f => f && this.run(() => API.post('/api/admin/usuarios/' + d.id + '/password', f), false, 'Contraseña actualizada.'));
      case 'a-view': { const r = C.a[+d.i]; return Ui.view('Detalle del cambio', '<p>' + esc(r.detalle || '') + '</p><b>Antes</b><pre>' + esc(JSON.stringify(r.antes, null, 2)) + '</pre><b>Después</b><pre>' + esc(JSON.stringify(r.despues, null, 2)) + '</pre>'); }
    }
  }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-adm]'); if (b) Admin.act(b); });
document.addEventListener('change', e => {
  if (e.target.id === 'vper') { Admin.A.pid = +e.target.value; Admin.load(); }
  else if (e.target.id === 'tin') { Admin.A.inact = e.target.checked; Admin.load(); }
  else if (e.target.id === 'atab') { Admin.A.tabla = e.target.value; Admin.load(); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'tq') { Admin.A.q = e.target.value; clearTimeout(Admin.tm); Admin.tm = setTimeout(async () => { await Admin.load(); const i = document.getElementById('tq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); }
});
