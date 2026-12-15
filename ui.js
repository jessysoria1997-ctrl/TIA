'use strict';
/* =================== Utilidades =================== */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isNum = Motor.isNum;
const clon = o => JSON.parse(JSON.stringify(o));
const vac = v => v === '' || v === null || v === undefined;
function fmtN(x, dec = 2) {
  if (!isNum(x)) return '';
  const r = Math.abs(x).toFixed(dec), neg = x < 0 && Number(r) !== 0, [e, d] = r.split('.');
  return (neg ? '-' : '') + e.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (d ? ',' + d : '');
}
const alt = (x, a) => (vac(x) ? a : String(x));
const money = (x, dec = 2, a = '—') => isNum(x) ? (x < 0 && Number(Math.abs(x).toFixed(dec)) !== 0 ? '-$' : '$') + fmtN(Math.abs(x), dec) : alt(x, a);
const pct = (x, dec = 1, a = '—') => isNum(x) ? fmtN(x * 100, dec) + '%' : alt(x, a);
const num = (x, dec = 0, a = '—') => isNum(x) ? fmtN(x, dec) : alt(x, a);
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fFecha = s => (typeof s === 'string' && s.length >= 10) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '';
const fMes = s => s ? `${MES[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}` : '';
const fMesC = s => s ? `${MES[+s.slice(5, 7) - 1]} ${s.slice(2, 4)}` : '';
const fDia = s => s ? `${+s.slice(8, 10)} ${MES[+s.slice(5, 7) - 1]}` : '';
const compacto = x => { if (!isNum(x)) return ''; const a = Math.abs(x), s = x < 0 ? '-' : ''; return a >= 1000 ? `${s}$${fmtN(a / 1000, a >= 10000 || a % 1000 === 0 ? 0 : 1)}K` : `${s}$${fmtN(a, a < 10 && a % 1 ? 2 : 0)}`; };
const FMT = {
  money: x => money(x, 2, ''), money3: x => money(x, 3, ''), money4: x => money(x, 4, ''), pct: x => pct(x, 1, ''),
  int: x => num(x, 0, ''), dec1: x => num(x, 1, ''), dec2: x => num(x, 2, ''), fecha: x => (isNum(x) ? '' : fFecha(x)), mes: x => fMes(x), txt: x => alt(x, '')
};
const fmt = (t, v) => (FMT[t] || FMT.txt)(v);
function badge(t) {
  if (vac(t)) return '';
  const s = String(t), c = s.startsWith('✅') ? 'ok' : s.startsWith('❌') ? 'no' : s.startsWith('⚠') ? 'av' : 'neu';
  return `<span class="badge ${c}">${esc(s)}</span>`;
}
const signo = (x, f = money) => (isNum(x) ? (x > 0 ? '+' : '') + f(x) : '—');
const nuevoId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const ahora = () => { const t = new Date(); return `${String(t.getDate()).padStart(2, '0')}/${String(t.getMonth() + 1).padStart(2, '0')}/${t.getFullYear()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`; };
const guardarLocal = (k, v) => { try { localStorage.setItem('fintia:' + k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento local */ } };
const leerLocal = (k, d) => { try { const v = localStorage.getItem('fintia:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };

/* =================== Estado y almacenamiento =================== */
const App = { base: clon(ORIGINAL), res: null, db: null, modo: 'cargando', localOk: true, hoy: Motor.hoyLocal(), vista: null, sub: null, overlay: new Map(), fallidos: new Set() };
const MANTENER = Symbol('mantener');
const RUTA = { config: 'modelo/config', productos: 'productos', facturas: 'facturas', detalle: 'detalle' };
const COLS = ['productos', 'facturas', 'detalle'];
const cache = { config: null, productos: [], facturas: [], detalle: [] };
const llego = {}, confirmado = {};
let fuenteLocal = desdeDatos(ORIGINAL);
const CLAVE_LOCAL = 'datos-v1';

function desdeDatos(o) {
  return {
    config: { params: clon(o.params), costos: clon(o.costos), pedido: clon(o.pedido), resumen: clon(o.resumen), motivos: clon(o.motivos), metodo: o.metodo || 'mejorado', caja: clon(o.caja || {}) },
    productos: o.productos.map((p, i) => ({ ...clon(p), orden: p.orden ?? i + 1 })), facturas: clon(o.facturas), detalle: clon(o.detalle)
  };
}
const optsCalc = extra => ({ hoy: App.hoy, mejorado: true, ...(extra || {}) });
function recalcular() { App.res = Motor.calcular(App.base, optsCalc()); }

function ensamblar() {
  const src = App.modo === 'db' ? cache : fuenteLocal, ov = App.overlay;
  const col = k => {
    const m = new Map((src[k] || []).map(x => [x.id, x]));
    for (const [p, b] of ov) if (p.startsWith(k + '/')) { const id = p.slice(k.length + 1); if (b === null) m.delete(id); else m.set(id, { ...clon(b), id }); }
    return [...m.values()];
  };
  const cfg = ov.has(RUTA.config) ? ov.get(RUTA.config) : (src.config || desdeDatos(ORIGINAL).config);
  const o = ORIGINAL;
  App.base = {
    params: clon(cfg.params || o.params), costos: clon(cfg.costos || o.costos), pedido: clon(cfg.pedido || o.pedido),
    resumen: clon(cfg.resumen || o.resumen), motivos: clon(cfg.motivos || o.motivos), metodo: cfg.metodo || 'mejorado', caja: clon(cfg.caja || {}),
    productos: col('productos').sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0)),
    facturas: col('facturas').sort((a, b) => a.orden - b.orden),
    detalle: col('detalle').sort((a, b) => a.orden - b.orden)
  };
  if (!App.base.pedido.cantidades) App.base.pedido.cantidades = {};
  programar();
}
const configActual = () => ({ params: App.base.params, costos: App.base.costos, pedido: App.base.pedido, resumen: App.base.resumen, motivos: App.base.motivos, metodo: App.base.metodo || 'mejorado', caja: App.base.caja || {} });

const usar = n => (window.claude && typeof window.claude.use === 'function') ? Promise.resolve(window.claude.use(n)).catch(() => null) : Promise.resolve(null);
// Sin la base de datos de claude.ai (por ejemplo, publicada en GitHub Pages) los datos se guardan en este navegador.
function cargarLocal() {
  const g = leerLocal(CLAVE_LOCAL, null);
  if (g && g.config && Array.isArray(g.productos) && Array.isArray(g.facturas) && Array.isArray(g.detalle)) fuenteLocal = { config: g.config, productos: g.productos, facturas: g.facturas, detalle: g.detalle };
}
let relojLocal;
function persistirLocal() {
  clearTimeout(relojLocal);
  relojLocal = setTimeout(() => {
    try { localStorage.setItem('fintia:' + CLAVE_LOCAL, JSON.stringify(fuenteLocal)); App.localOk = true; }
    catch (e) { App.localOk = false; }
    estado();
  }, 300);
}
async function iniciarAlmacenamiento() {
  App.timer = setTimeout(() => { if (App.modo === 'cargando') { App.modo = 'lento'; estado(); } }, 10000);
  const db = await usar('db');
  if (!db) { clearTimeout(App.timer); App.modo = 'local'; cargarLocal(); ensamblar(); estado(); return; }
  App.db = db;
  const fallo = e => {
    console.warn('db', e);
    if (App.modo === 'cargando' || App.modo === 'lento') { clearTimeout(App.timer); App.modo = 'local'; App.db = null; cargarLocal(); ensamblar(); }
    else aviso('Se perdió la conexión con el almacenamiento: los cambios nuevos podrían no guardarse.');
    estado();
  };
  const recibir = (k, s, datos) => { cache[k] = datos; llego[k] = true; if (!s.metadata || !s.metadata.fromCache) confirmado[k] = true; revisar(); };
  try {
    db.doc(RUTA.config).onSnapshot(s => recibir('config', s, s.exists ? clon(s.data()) : null), fallo);
    COLS.forEach(k => db.collection(RUTA[k]).onSnapshot(s => recibir(k, s, s.docs.map(d => ({ ...clon(d.data()), id: d.id }))), fallo));
  } catch (e) { fallo(e); }
}
function revisar() {
  const ks = ['config', ...COLS];
  if (!ks.every(k => llego[k])) return;
  const hay = cache.config || cache.productos.length || cache.facturas.length || cache.detalle.length;
  if (!hay && !ks.every(k => confirmado[k])) return;
  clearTimeout(App.timer);
  App.modo = hay ? 'db' : 'vacio';
  ensamblar(); estado();
}
function puedeEditar() {
  if (App.modo === 'cargando' || App.modo === 'lento') { toast('Espera un momento: se están cargando tus datos guardados.'); return false; }
  if (App.modo === 'vacio') { toast('Primero carga los datos iniciales (botón arriba).'); return false; }
  return true;
}

// Escritura: se refleja al instante (overlay) y se guarda una vez por pausa, de a un documento a la vez.
const colas = new Map(), relojes = new Map();
function guardarDoc(ruta, cuerpo, demora = 0) {
  App.overlay.set(ruta, cuerpo);
  if (!App.db) { if (App.modo === 'local') aplicarLocal(ruta, cuerpo); ensamblar(); return; }
  ensamblar();
  clearTimeout(relojes.get(ruta));
  relojes.set(ruta, setTimeout(() => encolar(ruta, cuerpo), demora));
  estado();
}
function aplicarLocal(ruta, cuerpo) {
  App.overlay.delete(ruta);
  if (ruta === RUTA.config) { fuenteLocal.config = clon(cuerpo); persistirLocal(); return; }
  const [k, id] = ruta.split('/'); const arr = fuenteLocal[k]; const i = arr.findIndex(x => x.id === id);
  if (cuerpo === null) { if (i >= 0) arr.splice(i, 1); } else if (i >= 0) arr[i] = { ...clon(cuerpo), id }; else arr.push({ ...clon(cuerpo), id });
  persistirLocal();
}
function encolar(ruta, cuerpo) {
  let q = colas.get(ruta);
  if (!q) { q = { cuerpo: undefined, corriendo: false }; colas.set(ruta, q); }
  q.cuerpo = cuerpo;
  if (!q.corriendo) bombear(ruta, q);
}
async function bombear(ruta, q) {
  q.corriendo = true; estado();
  while (q.cuerpo !== undefined) {
    const b = q.cuerpo; q.cuerpo = undefined;
    let ok = false;
    for (let intento = 0; intento < 3 && !ok; intento++) {
      try { if (b === null) await App.db.doc(ruta).delete(); else await App.db.doc(ruta).set(b); ok = true; }
      catch (e) {
        if (e && (e.code === 'unavailable' || e.code === 'resource_exhausted') && intento < 2) { await new Promise(r => setTimeout(r, 900 + Math.random() * 900)); continue; }
        App.fallidos.add(ruta);
        toast(e && e.code === 'quota_exceeded' ? 'No hay espacio para guardar más datos (límite de la base de datos).' : e && e.code === 'invalid_argument' ? 'No tienes permiso para guardar cambios en esta aplicación.' : 'No se pudo guardar un cambio. Revisa tu conexión.');
        break;
      }
    }
    if (ok) { App.fallidos.delete(ruta); if (q.cuerpo === undefined && App.overlay.get(ruta) === b) App.overlay.delete(ruta); }
  }
  q.corriendo = false; estado();
}
function guardarConfig(parcial, demora = 500) { if (!puedeEditar()) return false; guardarDoc(RUTA.config, { ...clon(configActual()), ...clon(parcial), actualizado: new Date().toISOString() }, demora); return true; }
const sinId = o => { const { id, ...r } = o; return r; };

// Reemplaza todos los datos (carga inicial de una base vacía)
async function reemplazarTodo(datos) {
  const cfg = { params: datos.params, costos: datos.costos, pedido: datos.pedido, resumen: datos.resumen || ORIGINAL.resumen, motivos: datos.motivos || ORIGINAL.motivos, metodo: datos.metodo || App.base.metodo || 'mejorado', caja: datos.caja || App.base.caja || {}, version: 1, actualizado: new Date().toISOString() };
  if (!App.db) { fuenteLocal = desdeDatos({ ...datos, resumen: cfg.resumen, motivos: cfg.motivos, metodo: cfg.metodo, caja: cfg.caja }); App.overlay.clear(); if (App.modo === 'vacio') App.modo = 'local'; persistirLocal(); ensamblar(); return true; }
  const ops = [['set', RUTA.config, cfg]];
  datos.productos.forEach((p, i) => ops.push(['set', 'productos/' + p.id, { ...sinId(p), orden: p.orden ?? i + 1 }]));
  datos.facturas.forEach(f => ops.push(['set', 'facturas/' + f.id, sinId(f)]));
  datos.detalle.forEach(l => ops.push(['set', 'detalle/' + l.id, sinId(l)]));
  ['productos', 'facturas', 'detalle'].forEach(k => { const ids = new Set(datos[k].map(x => x.id)); cache[k].forEach(x => { if (!ids.has(x.id)) ops.push(['del', k + '/' + x.id]); }); });
  let i = 0, hechos = 0, errores = 0;
  const barra = progreso('Guardando los datos…', ops.length);
  const trabajador = async () => {
    while (i < ops.length) {
      const [t, p, b] = ops[i++];
      for (let intento = 0; intento < 4; intento++) {
        try { if (t === 'del') await App.db.doc(p).delete(); else await App.db.doc(p).set(b); break; }
        catch (e) { if (e && (e.code === 'resource_exhausted' || e.code === 'unavailable') && intento < 3) { await new Promise(r => setTimeout(r, 1200 * (intento + 1))); continue; } errores++; break; }
      }
      barra(++hechos);
    }
  };
  await Promise.all([trabajador(), trabajador()]);
  barra(null);
  App.overlay.clear();
  if (errores) toast(`No se pudieron guardar ${errores} registros. Inténtalo de nuevo.`);
  return errores === 0;
}

/* =================== Interfaz común =================== */
function estado() {
  const el = $('#estado'); if (!el) return;
  let t = 'Guardado', c = '';
  if (App.modo === 'cargando') { t = 'Conectando…'; c = 'local'; }
  else if (App.modo === 'lento') { t = 'Cargando datos…'; c = 'pend'; }
  else if (App.modo === 'local' && !App.localOk) { t = 'Sin guardar'; c = 'err'; }
  else if (App.modo === 'vacio') { t = 'Base de datos vacía'; c = 'pend'; }
  else if (App.fallidos.size) { t = 'No se pudo guardar'; c = 'err'; }
  else if ([...colas.values()].some(q => q.corriendo || q.cuerpo !== undefined) || App.overlay.size) { t = 'Guardando…'; c = 'pend'; }
  el.className = 'estado ' + c; el.textContent = t;
  const av = $('#aviso');
  const msj = {
    lento: 'Cargando tus datos…',
    local: App.localOk ? '' : 'Este navegador no deja guardar: los cambios se pierden al cerrar.',
    vacio: 'No hay datos todavía.'
  }[App.modo];
  if (msj) { av.hidden = false; av.innerHTML = `<span>${esc(msj)}</span>` + (App.modo === 'vacio' ? '<button class="mint sm" id="av-cargar">Cargar datos iniciales</button>' : ''); }
  else if (!av.dataset.fijo) av.hidden = true;
  const b = $('#av-cargar'); if (b) b.onclick = async () => { b.disabled = true; const ok = await reemplazarTodo(clon(ORIGINAL)); if (ok) toast('Datos cargados.'); };
  $('#view').classList.toggle('dim', App.modo === 'cargando');
}
function aviso(t) { const av = $('#aviso'); av.hidden = false; av.dataset.fijo = '1'; av.innerHTML = `<span>${esc(t)}</span><button class="sm" id="av-x">Cerrar</button>`; $('#av-x').onclick = () => { av.hidden = true; delete av.dataset.fijo; estado(); }; }

let toastT;
function toast(msg, accion) {
  const el = $('#toast'); clearTimeout(toastT);
  el.innerHTML = `<span>${esc(msg)}</span>` + (accion ? `<button class="sm mint" id="toast-a">${esc(accion.txt)}</button>` : '');
  el.hidden = false;
  if (accion) $('#toast-a').onclick = () => { el.hidden = true; accion.fn(); };
  toastT = setTimeout(() => { el.hidden = true; }, accion ? 9000 : 4200);
}
function modal({ titulo, html = '', botones = [{ txt: 'Cerrar', valor: null }], ancho }) {
  return new Promise(res => {
    const m = $('#modal'), d = $('.dlg', m);
    d.style.maxWidth = ancho || '';
    d.innerHTML = `<h2>${esc(titulo)}</h2><div class="dlg-c">${html}</div><div class="dlg-b">${botones.map((b, i) => `<button class="${b.clase || ''}" data-i="${i}">${esc(b.txt)}</button>`).join('')}</div>`;
    m.hidden = false;
    const cerrar = v => { m.hidden = true; d.innerHTML = ''; document.removeEventListener('keydown', tecla); res(v); };
    const tecla = e => { if (e.key === 'Escape') cerrar(null); };
    document.addEventListener('keydown', tecla);
    $$('.dlg-b button', d).forEach(b => { b.onclick = () => { const bt = botones[+b.dataset.i], v = bt.fn ? bt.fn(d) : bt.valor; if (v !== MANTENER) cerrar(v); }; });
    m.onclick = e => { if (e.target === m) cerrar(null); };
    const f = $('input,select,textarea', d) || $('.dlg-b button:last-child', d); if (f) f.focus();
  });
}
const confirmar = (titulo, texto, si = 'Sí, continuar', peligro) => modal({ titulo, html: `<p>${esc(texto)}</p>`, botones: [{ txt: 'Cancelar', valor: false }, { txt: si, valor: true, clase: peligro ? 'dan pri' : 'pri' }] });
function progreso(titulo, total) {
  const m = $('#modal'), d = $('.dlg', m);
  d.innerHTML = `<h2>${esc(titulo)}</h2><div class="barra"><i style="width:0"></i></div><p class="nota" id="pg-t">0 de ${total}</p>`;
  m.hidden = false; m.onclick = null;
  return n => { if (n === null) { m.hidden = true; d.innerHTML = ''; return; } $('i', d).style.width = (100 * n / total).toFixed(1) + '%'; $('#pg-t').textContent = `${n} de ${total}`; };
}
/* =================== Gráficos =================== */
const PAL = {
  light: { s: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'], good: '#0aac23', bad: '#dc3c3d', neutro: '#9a9a9a', ink: '#191919', ink2: '#666666', grid: '#e7e7e7', axis: '#c2c2c2', surf: '#ffffff' },
  dark: { s: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'], good: '#0aac23', bad: '#dc3c3d', neutro: '#6f6f6f', ink: '#efefef', ink2: '#9c9c9c', grid: '#303030', axis: '#474747', surf: '#141414' }
};
const tema = () => { const t = document.documentElement.dataset.theme; return t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'; };
const Graf = new Map();
function grafico(id, fn) {
  const cv = document.getElementById(id); if (!cv || !window.Chart) return null;
  const cfg = fn(PAL[tema()]), prev = Graf.get(id);
  if (prev && prev.canvas === cv) { prev.data = cfg.data; prev.options = cfg.options; prev.update('none'); return prev; }
  if (prev) prev.destroy();
  const ch = new Chart(cv, cfg); Graf.set(id, ch); return ch;
}
function limpiarGraficos() { Graf.forEach(c => c.destroy()); Graf.clear(); }
function opc(P, o = {}) {
  const { horizontal = false, stacked = false, leyenda = true, eje = 'money', ejeCat } = o;
  const vt = eje === 'pct' ? (v => fmtN(v * 100, 0) + '%') : eje === 'num' ? (v => fmtN(v, 0)) : compacto;
  const fv = eje === 'pct' ? (v => pct(v)) : eje === 'num' ? (v => num(v, 0)) : (v => money(v));
  const ejeV = { grid: { color: P.grid, drawTicks: false }, border: { display: false }, ticks: { color: P.ink2, callback: vt, padding: 6, maxTicksLimit: 6 }, stacked, beginAtZero: true };
  const ejeC = { grid: { display: false }, border: { color: P.axis }, ticks: { color: P.ink2, maxRotation: 0, autoSkip: true, autoSkipPadding: 10, ...(ejeCat ? { callback: ejeCat } : {}) }, stacked };
  return {
    responsive: true, maintainAspectRatio: false, animation: { duration: 220 }, indexAxis: horizontal ? 'y' : 'x',
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: leyenda, position: 'top', align: 'start', labels: { color: P.ink2, boxWidth: 10, boxHeight: 10, padding: 14 } },
      tooltip: { backgroundColor: P.surf, titleColor: P.ink, bodyColor: P.ink, borderColor: P.grid, borderWidth: 1, padding: 10, boxPadding: 4, callbacks: { label: c => ` ${fv(c.parsed[horizontal ? 'x' : 'y'])}${c.dataset.label ? '  ·  ' + c.dataset.label : ''}` } }
    },
    scales: horizontal ? { x: ejeV, y: ejeC } : { x: ejeC, y: ejeV }
  };
}
const barra = (label, data, color, extra = {}) => ({ type: 'bar', label, data, backgroundColor: color, borderRadius: 4, borderSkipped: 'start', maxBarThickness: 24, categoryPercentage: 0.72, barPercentage: 0.9, ...extra });
const linea = (label, data, color, extra = {}) => ({ type: 'line', label, data, borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, pointHitRadius: 12, tension: 0, ...extra });
const refLinea = (label, valor, n, P) => linea(label, Array(n).fill(valor), P.ink2, { borderWidth: 1.5, borderDash: [6, 4], pointHoverRadius: 0 });
const porSigno = (data, P) => data.map(v => (isNum(v) && v < 0 ? P.bad : P.good));
function tablaDatos(etiquetas, series, f = FMT.money) {
  return `<details class="datos"><summary>Ver los datos del gráfico</summary><div class="scroll"><table><thead><tr><th></th>${series.map(s => `<th class="n">${esc(s.n)}</th>`).join('')}</tr></thead><tbody>${etiquetas.map((e, i) => `<tr><td>${esc(e)}</td>${series.map(s => `<td class="n">${esc((s.f || f)(s.d[i]))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}
function leyendaHTML(items) { return `<div class="leg">${items.map(([n, c]) => `<span><i style="background:${c}"></i>${esc(n)}</span>`).join('')}</div>`; }

/* =================== Navegación =================== */
const Vistas = {};
const vista = (n, def) => { Vistas[n] = def; };
const ICON = {
  panel: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6"/>',
  pedido: '<path d="M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z"/><path d="M3 7.5v9L12 21l9-4.5v-9"/><path d="M12 12v9"/>',
  datos: '<ellipse cx="12" cy="5.5" rx="8" ry="2.8"/><path d="M4 5.5v13c0 1.6 3.6 2.8 8 2.8s8-1.2 8-2.8v-13"/><path d="M4 12c0 1.6 3.6 2.8 8 2.8s8-1.2 8-2.8"/>',
  modelo: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.5h18M9 9.5V20M15 9.5V20"/>',
  simulador: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>',
  proyecciones: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  cotizador: '<path d="M3 12.5V4h8.5L21 13.5 13.5 21 3 12.5Z"/><circle cx="7.5" cy="8.5" r="1.6"/>'
};
const MENU = [['panel', 'Panel ejecutivo'], ['pedido', 'Pedido: ¿gano o pierdo?'], ['cotizador', 'Cotizador: precio a ofertar'], ['datos', 'Ingreso de datos'], ['modelo', 'Modelo financiero'], ['simulador', 'Simulador'], ['proyecciones', 'Proyecciones y cobros']];
function armarMenu() {
  $('#menu').innerHTML = MENU.map(([k, t]) => `<a href="#${k}" data-v="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg><span>${esc(t)}</span></a>`).join('');
  $('#menuBtn').onclick = () => { $('#nav').classList.add('open'); $('#scrim').classList.add('on'); };
  $('#scrim').onclick = cerrarMenu;
}
function cerrarMenu() { $('#nav').classList.remove('open'); $('#scrim').classList.remove('on'); }
function ir() {
  const h = (location.hash || '#panel').slice(1);
  const i = h.indexOf('-'); let v = i < 0 ? h : h.slice(0, i), sub = i < 0 ? undefined : h.slice(i + 1);
  if (!Vistas[v]) { v = 'panel'; sub = undefined; }
  montar(v, sub);
}
function montar(v, sub) {
  limpiarGraficos();
  App.vista = v; App.sub = sub;
  const def = Vistas[v];
  $('#vt').textContent = def.titulo; $('#vs').textContent = def.sub || '';
  $$('#menu a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  const el = $('#view'); el.innerHTML = '';
  if (!App.res) recalcular();
  try { def.montar(el, sub); if (def.actualizar) def.actualizar(); }
  catch (e) { console.error(e); el.innerHTML = `<div class="card"><h3>No se pudo mostrar esta sección</h3><p class="nota">${esc(e.message)}</p></div>`; }
  cerrarMenu(); window.scrollTo(0, 0);
  guardarLocal('vista', location.hash);
}
let rafPend = false;
function programar() {
  if (rafPend) return; rafPend = true;
  requestAnimationFrame(() => {
    rafPend = false; recalcular();
    const d = Vistas[App.vista];
    if (d && d.actualizar) { try { d.actualizar(); } catch (e) { console.error(e); } }
    estado();
  });
}
function iniciarApp() {
  armarMenu();
  recalcular();
  addEventListener('hashchange', ir);
  if (!location.hash) { const v = leerLocal('vista', ''); if (v && /^#[a-z-]{2,40}$/.test(v)) { try { history.replaceState(null, '', v); } catch (e) { /* sin historial */ } } }
  ir(); estado();
  const reTema = () => { limpiarGraficos(); programar(); };
  new MutationObserver(reTema).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', reTema); } catch (e) { /* navegador antiguo */ }
  // La librería de gráficos carga en paralelo: la app funciona sin esperarla y dibuja los gráficos cuando llega.
  let intentos = 0;
  const esperarChart = () => {
    if (window.Chart) { Chart.defaults.font.family = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif'; Chart.defaults.font.size = 12.5; limpiarGraficos(); programar(); return; }
    if (++intentos < 120) setTimeout(esperarChart, 250);
  };
  esperarChart();
  setInterval(() => { const h = Motor.hoyLocal(); if (h !== App.hoy) { App.hoy = h; programar(); } }, 60000);
  iniciarAlmacenamiento();
}
