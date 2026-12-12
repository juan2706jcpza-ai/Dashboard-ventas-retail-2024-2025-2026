// Mapa del Perú: ventas por departamento y peso sobre el total (usa los filtros de año/mes/marca/tienda)
const DEPS = [['01','Amazonas'],['02','Áncash'],['03','Apurímac'],['04','Arequipa'],['05','Ayacucho'],['06','Cajamarca'],['07','Callao'],
  ['08','Cusco'],['09','Huancavelica'],['10','Huánuco'],['11','Ica'],['12','Junín'],['13','La Libertad'],['14','Lambayeque'],['15','Lima'],
  ['16','Loreto'],['17','Madre de Dios'],['18','Moquegua'],['19','Pasco'],['20','Piura'],['21','Puno'],['22','San Martín'],['23','Tacna'],
  ['24','Tumbes'],['25','Ucayali']];
const normD = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
const DEP_COD = Object.fromEntries(DEPS.map(([c, n]) => [normD(n), c]));
const DEP_NOM = Object.fromEntries(DEPS);
let GEO = null;
async function loadGeo() { if (!GEO) GEO = await (await fetch('/data/peru_departamentos.geojson')).json(); return GEO; }

function MapaTab(C) {
  const { ys, M } = C;
  if (!ys.length || !M.length) return { h: noSel() };
  const y = ys.includes(S.mapy) ? S.mapy : ys[ys.length - 1]; S.mapy = y;
  const metric = S.mapm === 'peso' ? 'peso' : 'venta';
  const agg = yy => {
    const o = {}, n = {};
    ST.forEach((s, si) => {
      if (!C.pred(si)) return;
      const k = DEP_COD[normD(s.dep)] || '00';
      const v = sum(M.map(m => sumBy(yy, m, x => x === si) || 0));
      o[k] = (o[k] || 0) + v; if (v > 0) n[k] = (n[k] || 0) + 1;
    });
    return { o, n };
  };
  const cur = agg(y), prev = YEARS.includes(y - 1) ? agg(y - 1) : null;
  const total = sum(Object.values(cur.o));
  const keys = Object.keys(cur.o).filter(k => cur.o[k] > 0).sort((a, b) => cur.o[b] - cur.o[a]);
  const rows = keys.map(k => [k === '00' ? '<i>Sin departamento</i>' : DEP_NOM[k], String(cur.n[k] || 0), fmt(cur.o[k]), pc(total > 0 ? cur.o[k] / total : null),
    prev ? vc(vr(cur.o[k], prev.o[k])) : 'n.d.']);
  rows.push(['<b>Total</b>', '<b>' + sum(Object.values(cur.n)) + '</b>', '<b>' + fmt(total) + '</b>', '<b>100%</b>', prev ? '<b>' + vc(vr(total, sum(Object.values(prev.o)))) + '</b>' : 'n.d.']);
  const sin = cur.o['00'] > 0;
  const chipsY = ys.map(v => '<button class="chip' + (v === y ? ' on' : '') + '" data-my="' + v + '">' + v + '</button>').join('');
  const chipsM = [['venta', 'Venta (S/)'], ['peso', '% del total']].map(([k, l]) => '<button class="chip' + (metric === k ? ' on' : '') + '" data-mm="' + k + '">' + l + '</button>').join('');
  const h = '<div class="card"><div class="frm"><div><label>Año del mapa</label><div class="chips">' + chipsY + '</div></div><div><label>Indicador</label><div class="chips">' + chipsM + '</div></div></div>' +
    '<p class="sub">Periodo: ' + ml(M) + ' · respeta los filtros de mes, marca y tienda. Cada tienda pertenece a un solo departamento.</p>' +
    (sin ? '<p class="neg" style="font-size:.82rem">Hay tiendas sin departamento asignado (' + fmt(cur.o['00']) + ' en ventas): asígnelas en Administración › Tiendas.</p>' : '') + '</div>' +
    '<div class="mapw"><div class="card"><h3>Ventas por departamento · ' + y + '</h3><svg id="mapsvg" role="img" aria-label="Mapa del Perú por departamento"></svg>' +
    '<div class="leg"><span>menor</span><i></i><span>mayor</span></div></div>' +
    '<div class="card"><h3>Detalle por departamento</h3><div class="scr tall">' + tbl(['Departamento', 'Tiendas c/venta', 'Venta ' + y, '% del total', prev ? 'Var. vs ' + (y - 1) : 'Var.'], rows) + '</div></div></div>';
  return { h, a: () => drawMap(cur, total, metric) };
}

async function drawMap(cur, total, metric) {
  const svg = document.getElementById('mapsvg'); if (!svg) return;
  let g; try { g = await loadGeo(); } catch (e) { svg.outerHTML = '<p class="neg">No se pudo cargar el mapa.</p>'; return; }
  if (document.getElementById('mapsvg') !== svg) return;
  const K = 40, c = Math.cos(9 * Math.PI / 180);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const P = ([lo, la]) => { const x = lo * c * K, y = -la * K; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; return [x, y]; };
  const feats = g.features.map(f => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    let d = '', best = null, area = -1;
    polys.forEach(poly => poly.forEach((ring, ri) => {
      const pts = ring.map(P); d += 'M' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
      if (ri === 0) { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); const a = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)); if (a > area) { area = a; best = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2]; } }
    }));
    return { c: f.properties.c, d, ctr: best };
  });
  const val = k => metric === 'peso' ? (total > 0 ? (cur.o[k] || 0) / total : 0) : (cur.o[k] || 0);
  const mx = Math.max(...feats.map(f => val(f.c)), 1e-9);
  const dk = document.documentElement.dataset.theme === 'dark';
  const col = v => { const t = Math.sqrt(Math.max(v, 0) / mx), a = dk ? [38, 56, 94] : [232, 240, 251], b = dk ? [143, 186, 255] : [11, 42, 91]; return 'rgb(' + a.map((z, i) => Math.round(z + (b[i] - z) * t)).join(',') + ')'; };
  svg.setAttribute('viewBox', [x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8].join(' '));
  svg.innerHTML = feats.map(f => {
    const v = cur.o[f.c] || 0, tip = DEP_NOM[f.c] + ': ' + fmt(v) + ' (' + pc(total > 0 ? v / total : null) + ')';
    return '<path d="' + f.d + '" fill-rule="evenodd" style="fill:' + (v > 0 ? col(val(f.c)) : 'var(--mapnone)') + '"><title>' + tip + '</title></path>';
  }).join('') + feats.filter(f => total > 0 && (cur.o[f.c] || 0) / total >= 0.03).map(f =>
    '<text x="' + f.ctr[0].toFixed(1) + '" y="' + f.ctr[1].toFixed(1) + '" text-anchor="middle">' + DEP_NOM[f.c] + ' ' + (cur.o[f.c] / total * 100).toFixed(0) + '%</text>').join('');
}
