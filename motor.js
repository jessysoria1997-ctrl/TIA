/* Motor de cálculo: réplica fiel de las fórmulas de Modelo_Financiero_Productos_TIA_13.xlsx
   Cada bloque indica la hoja y celdas de Excel que reproduce. "" = celda vacía en Excel. */
const Motor = (() => {
  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  const N = v => (isNum(v) ? v : 0);                 // función N() de Excel
  const V = v => (v === '' || v === null || v === undefined ? 0 : v); // celda en blanco usada en aritmética
  const vac = v => v === null || v === undefined || v === '';      // =""
  const eqCI = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();
  const sum = arr => arr.reduce((s, x) => s + (isNum(x) ? x : 0), 0);
  const nums = arr => arr.filter(isNum);
  const avgExcel = arr => { const n = nums(arr); return n.length ? sum(n) / n.length : NaN; };
  const maxExcel = arr => { const n = nums(arr); return n.length ? Math.max(...n) : 0; };
  const roundup0 = x => {
    if (!isNum(x)) return NaN;
    const r = Math.round(x);
    if (Math.abs(x - r) < 1e-9 * Math.max(1, Math.abs(x))) return r;
    return x > 0 ? Math.ceil(x) : Math.floor(x);
  };
  // Fechas como número de día (UTC) para comparar igual que Excel
  const dnum = iso => { if (!iso) return NaN; const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const diso = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const edate = (n, k) => {
    const t = new Date(n * 864e5), y = t.getUTCFullYear(), m = t.getUTCMonth(), d = t.getUTCDate();
    const last = new Date(Date.UTC(y, m + k + 1, 0)).getUTCDate();
    return Date.UTC(y, m + k, Math.min(d, last)) / 864e5;
  };
  const inicioMes = n => { const t = new Date(n * 864e5); return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1) / 864e5; };
  const hoyLocal = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
  const general = n => (Number.isInteger(n) ? String(n) : String(+n.toPrecision(11)));
  const RECHAZO = 'Rechazo total';
  const T = { gana: '✅ Ganas', ni: '➖ Ni ganas ni pierdes', pierde: '❌ Pierdes', faltaPedido: '⚠ Pon el pedido en la pestaña Pedido', faltaCostos: '⚠ Faltan datos en Costos', faltaCalc: '⚠ Faltan datos en Calculadora', faltaSaco: '⚠ Falta precio del saco' };

  // Historial de precios (mejora): valor vigente de un campo en una fecha. Sin cambios = valor del Excel.
  const CAMPOS_PRECIO = ['precioSaco', 'kgSaco', 'precioTIA', 'pesoUnidad'];
  function valorEn(p, campo, fn) {
    let v = p[campo];
    const cs = Array.isArray(p.cambios) ? [...p.cambios].sort((a, b) => String(a.desde).localeCompare(String(b.desde))) : [];
    for (const c of cs) if (dnum(c.desde) <= fn && isNum(c[campo])) v = c[campo];
    return v;
  }
  const vigentes = (p, fn) => { const o = { ...p }; CAMPOS_PRECIO.forEach(k => { o[k] = valorEn(p, k, fn); }); return o; };

  // calcular(): opts.mejorado = aplica las mejoras autorizadas; sin él, réplica exacta del Excel.
  function calcular(d, opts = {}) {
    if (!opts.mejorado) return nucleo(d, opts, false);
    let rec = opts.invRecuperada;
    if (rec === undefined) {
      const r0 = nucleo(d, { ...opts, soloPedido: false }, false);
      rec = r0.resumen.F6 === 0;
      if (!rec && !opts.soloPedido) return r0;
    }
    return nucleo(d, opts, rec);
  }

  function nucleo(d, opts, recuperada) {
    const mej = !!opts.mejorado;
    const hoy = dnum(opts.hoy || hoyLocal());
    const P = d.params, Co = d.costos, prods = d.productos.map(p => vigentes(p, hoy));
    const ret = V(P.retencion);
    const avgM = avgExcel([P.mermaMin, P.mermaMax]);   // AVERAGE($B$2,$C$2)
    const maxM = maxExcel([P.mermaMin, P.mermaMax]);   // MAX($B$2,$C$2)
    const viajeFijo = V(Co.transporteViaje) + N(Co.manoObra); // Costos!B2+N(Costos!B3)

    // ---------- Costos (independientes del pedido)
    const c = {};
    c.B15 = (V(Co.rolloMalla) + V(Co.envioRollos) / V(Co.rollosPorEnvio)) / V(Co.mallasPorRollo) + V(Co.rolloEtiquetas) / V(Co.etiquetasPorRollo);
    c.B19 = (V(Co.rolloMalla) * V(Co.rollosPorEnvio) + V(Co.envioRollos)) / V(Co.mesesRollosMalla) + (N(Co.mesesEtiquetas) > 0 ? V(Co.rolloEtiquetas) * V(Co.rollosEtiquetasCompra) / Co.mesesEtiquetas : 0);
    c.B26 = sum((Co.inversion || []).map(i => i.valor));
    c.B28 = V(Co.mesesRecuperar) > 0 ? c.B26 / Co.mesesRecuperar : 0;

    // ---------- Pedido: gavetas (C) primero, porque Costos!B4 sale de Pedido!B2
    const qty = p => { const q = d.pedido.cantidades ? d.pedido.cantidades[p.id] : null; return vac(q) ? '' : q; };
    const pedRows = prods.map(p => {
      const q = qty(p);
      return { id: p.id, A: p.nombre, B: q, C: (vac(q) || vac(p.unidadesGaveta)) ? '' : roundup0(q / p.unidadesGaveta) };
    });
    const pedB2 = sum(pedRows.map(r => r.C));
    c.B4 = N(pedB2) > 0 ? pedB2 : '';
    const viajesPed = isNum(d.pedido.viajes) && d.pedido.viajes > 0 ? d.pedido.viajes : 1;
    c.B6 = N(c.B4) > 0 ? viajeFijo * (mej ? viajesPed : 1) / c.B4 : 0;
    c.B29 = (V(Co.mesesRecuperar) > 0 && N(c.B4) > 0 && V(Co.viajesMes) > 0) ? c.B28 / (c.B4 * Co.viajesMes) : 0;
    if (mej && recuperada) c.B29 = 0;
    c.invRecuperada = !!(mej && recuperada);

    // ---------- Calculadora (filas 6..)
    const calc = prods.map(p => {
      const r = { id: p.id, A: p.nombre };
      r.K = vac(p.kgSaco) ? '' : p.kgSaco * (1 - avgM) / V(p.pesoUnidad);
      r.L = (vac(p.precioSaco) || vac(p.kgSaco)) ? '' : p.precioSaco / p.kgSaco * V(p.pesoUnidad) / (1 - avgM) * (1 - avgM * N(P.recuperacion));
      r.M = p.empaque === 'auto' ? c.B15 : (isNum(p.empaque) ? p.empaque : '');
      r.N = vac(p.unidadesGaveta) ? '' : c.B6 / p.unidadesGaveta;
      r.O = vac(p.unidadesGaveta) ? '' : c.B29 / p.unidadesGaveta;
      r.G = (r.L === '' || vac(p.unidadesGaveta)) ? '' : r.L + V(r.M) + r.N + r.O;
      r.H = (r.G === '' || vac(p.precioTIA)) ? '' : p.precioTIA * (1 - ret) - r.G;
      r.I = r.H === '' ? '' : (c.B4 === '' ? T.faltaPedido : ((vac(Co.manoObra) || vac(Co.mesesRecuperar)) ? T.faltaCostos : (r.H > 0 ? T.gana : (r.H === 0 ? T.ni : T.pierde))));
      r.J = (r.H === '' || r.K === '') ? '' : r.H * r.K;
      return r;
    });
    const calcById = Object.fromEntries(calc.map(r => [r.id, r]));

    // ---------- Pedido (filas 15..) y totales B2:B11
    const prodById = Object.fromEntries(prods.map(p => [p.id, p]));
    const origById = Object.fromEntries(d.productos.map(p => [p.id, p]));
    // Costo por unidad con los precios vigentes en una fecha (misma fórmula que Calculadora!L)
    const costoEn = (pid, fn) => {
      const p0 = origById[pid]; if (!p0) return undefined;
      const ps = vigentes(p0, fn);
      return (vac(ps.precioSaco) || vac(ps.kgSaco)) ? '' : ps.precioSaco / ps.kgSaco * V(ps.pesoUnidad) / (1 - avgM) * (1 - avgM * N(P.recuperacion));
    };
    pedRows.forEach(r => {
      const p = prodById[r.id], k = calcById[r.id], q = r.B;
      r.D = (vac(q) || N(p.kgSaco) === 0) ? '' : roundup0(q * V(p.pesoUnidad) / (p.kgSaco * (1 - V(P.mermaMin))));
      r.I = (vac(q) || N(p.kgSaco) === 0) ? '' : roundup0(q * V(p.pesoUnidad) / (p.kgSaco * (1 - maxM)));
      r.E = (vac(q) || vac(p.precioTIA)) ? '' : q * p.precioTIA * (1 - ret);
      r.F = (vac(q) || N(p.precioSaco) === 0 || r.I === '') ? '' : p.precioSaco * (r.I - N(P.recuperacion) * (r.I - q * V(p.pesoUnidad) / p.kgSaco));
      r.G = vac(q) ? '' : q * N(k.M);
      r.H = vac(q) ? '' : ((r.E === '' || r.F === '') ? T.faltaCalc : r.E - r.F - r.G);
    });
    const ped = { rows: pedRows, B1: d.pedido.viajes, B2: pedB2 };
    const sD = f => sum(pedRows.filter(r => f(prodById[r.id].kgSaco)).map(r => r.D));
    const sI = f => sum(pedRows.filter(r => f(prodById[r.id].kgSaco)).map(r => r.I));
    const gt1 = x => isNum(x) && x > 1, eq1 = x => isNum(x) && x === 1;
    ped.B3 = sum(pedRows.map(r => r.D)) === 0 ? '' :
      (sD(gt1) > 0 ? `${general(sD(gt1))} a ${general(sI(gt1))} costales` : '') +
      ((sD(gt1) > 0 && sD(eq1) > 0) ? ' + ' : '') +
      (sD(eq1) > 0 ? `${general(sD(eq1))} a ${general(sI(eq1))} kilos` : '');
    ped.B4 = sum(pedRows.map(r => r.E));
    ped.B5 = sum(pedRows.map(r => r.F));
    ped.B6 = sum(pedRows.map(r => r.G));
    ped.B7 = V(d.pedido.viajes) * viajeFijo;
    ped.B8 = V(Co.viajesMes) > 0 ? c.B28 / Co.viajesMes * V(d.pedido.viajes) : 0;
    if (mej && recuperada) ped.B8 = 0;
    ped.B9 = ped.B5 + ped.B6 + ped.B7 + ped.B8;
    const nq = pedRows.filter(r => isNum(r.B)).length;
    ped.B10 = nq === 0 ? '' : ped.B4 - ped.B9;
    ped.B11 = nq === 0 ? '' : (pedRows.some(r => typeof r.H === 'string' && r.H.startsWith('⚠')) ? T.faltaCalc :
      ((vac(Co.manoObra) || vac(Co.mesesRecuperar)) ? T.faltaCostos : (ped.B10 > 0 ? T.gana : (ped.B10 === 0 ? T.ni : T.pierde))));
    if (opts.soloPedido) return { hoy: diso(hoy), mejorado: mej, costos: c, calc, pedido: ped, avgM, maxM, prodsHoy: prods };

    // ---------- Notas de crédito (detalle por factura y producto)
    const facs = [...d.facturas].sort((a, b) => a.orden - b.orden);
    const facPorNum = new Map();
    facs.forEach(f => { const k = String(f.factura ?? '').toLowerCase(); if (k && !facPorNum.has(k)) facPorNum.set(k, f); });
    const lines = [...d.detalle].sort((a, b) => a.orden - b.orden).map(l => {
      const r = { id: l.id, src: l };
      const f = vac(l.factura) ? null : facPorNum.get(String(l.factura).toLowerCase());
      r.B = vac(l.factura) ? '' : (f ? (f.fecha || 0) : '');
      r.K = vac(l.factura) ? '' : (f ? (vac(f.pedido) ? 0 : f.pedido) : '');
      r.H = vac(l.cantidad) ? '' : l.cantidad * V(l.precio);
      r.I = vac(l.cantidad) ? '' : N(l.faltante) * V(l.precio);
      r.J = vac(l.cantidad) ? '' : r.H - r.I;
      const k = calcById[l.producto];
      const fl = typeof r.B === 'string' ? dnum(r.B) : NaN;
      const Lp = !k ? undefined : (mej && isNum(fl) ? costoEn(l.producto, fl) : k.L);
      r.L = vac(l.cantidad) ? '' : (isNum(Lp) ? (l.cantidad - N(l.faltante)) * Lp + (eqCI(l.motivo, RECHAZO) ? N(l.faltante) * Lp * (1 - N(P.recuperacion)) : 0) : '');
      r.rechazo = eqCI(l.motivo, RECHAZO);
      r.fn = typeof r.B === 'string' ? dnum(r.B) : NaN;
      return r;
    });
    // Costos!B32 (fórmula matricial): costo del producto / lo facturado, en líneas con costo conocido
    const spJ = sum(lines.filter(r => isNum(r.L)).map(r => r.J));
    c.B32 = spJ === 0 ? '' : (sum(lines.map(r => r.L)) - sum(lines.filter(r => r.rechazo).map(r => r.L))) / spJ;

    // ---------- Facturas (cálculos por pedido en la primera fila de cada pedido)
    const vistos = new Set();
    const filas = facs.map(f => ({ id: f.id, src: f, fn: dnum(f.fecha) }));
    filas.forEach(r => {
      const a = r.src.pedido;
      if (vac(a) || vistos.has(a)) { r.primera = false; return; }
      vistos.add(a); r.primera = true;
      r.E = sum(facs.filter(f => f.pedido === a).map(f => f.valor));
    });
    const primeras = filas.filter(r => r.primera);
    primeras.forEach(r => {
      const a = r.src.pedido, ls = lines.filter(l => l.K === a);
      r.F = ls.length === 0 ? '' : sum(ls.map(l => l.I));
      const sH = sum(ls.map(l => l.H));
      r.G = r.F === '' ? '' : (sH === 0 ? '' : r.F / sH);
      r.I = r.E * ret;
      r.J = r.E - r.I;
      r.L = sum(ls.map(l => l.L)) + (r.E - sum(ls.filter(l => isNum(l.L) && l.L >= 0).map(l => l.J))) * N(c.B32);
    });
    primeras.forEach(r => {
      const m0 = inicioMes(r.fn), m1 = edate(m0, 1);
      const cnt = primeras.filter(x => x.fn >= m0 && x.fn < m1 && x.E > 0).length;
      r.M = viajeFijo + c.B19 / cnt;
      r.N = r.J - r.L - r.M;
    });

    // ---------- Resumen
    const R = {};
    R.B3 = sum(facs.map(f => f.valor));
    R.C3 = sum(primeras.map(r => r.J));
    R.D3 = sum(lines.map(l => l.I));
    const sumH = sum(lines.map(l => l.H));
    R.E3 = sumH === 0 ? '' : R.D3 / sumH;
    R.F3 = primeras.filter(r => isNum(r.E)).length;
    const nN = nums(primeras.map(r => r.N));
    R.G3 = nN.length === 0 ? '' : sum(nN) / nN.length;
    const costoRechazo = sum(lines.filter(l => l.rechazo).map(l => l.L));
    R.B6 = c.B32 === '' ? '' : R.B3 * c.B32 + costoRechazo;
    R.C6 = R.F3 * viajeFijo;

    const enRango = (fn, a, b) => isNum(fn) && fn >= a && fn < b;
    const sumFac = (a, b) => sum(facs.filter(f => enRango(dnum(f.fecha), a, b)).map(f => f.valor));
    const sumNC = (a, b, campo, filtro = () => true) => sum(lines.filter(l => filtro(l) && enRango(l.fn, a, b)).map(l => l[campo]));
    const pedidosEn = (a, b) => primeras.filter(r => enRango(r.fn, a, b) && r.E > 0).length;

    // Mes a mes (fila 45 en adelante)
    const meses = [];
    let m = dnum(d.resumen.mesInicial);
    for (let k = 0; isNum(m); k++) {
      const m1 = edate(m, 1);
      const row = { k, B: diso(m), fn: m };
      row.C = sumFac(m, m1);
      row.D = sumNC(m, m1, 'I');
      row.E = pedidosEn(m, m1);
      row.F = sum(primeras.filter(r => enRango(r.fn, m, m1)).map(r => r.J));
      row.G = row.E * viajeFijo;
      row.H = c.B32 === '' ? '' : row.C * c.B32 + sumNC(m, m1, 'L', l => l.rechazo);
      row.I = row.E === 0 ? 0 : c.B19;
      row.J = row.H === '' ? (k < 5 && !mej ? '' : T.faltaSaco) : row.F - row.G - row.H - row.I;
      meses.push(row);
      m = m1 > hoy ? NaN : m1;
    }
    R.meses = meses;
    R.D6 = sum(meses.map(x => x.I));
    R.E6 = isNum(R.B6) ? R.C3 - R.B6 - R.C6 - R.D6 : '';
    R.F6 = isNum(R.E6) ? Math.max(0, c.B26 - Math.max(0, R.E6)) : c.B26;
    R.G6 = isNum(R.E6) ? R.E6 / R.C3 : '';

    // Por producto (filas 73-80)
    const prodTab = prods.map(p => {
      const ls = lines.filter(l => l.src.producto === p.id), k = calcById[p.id];
      const r = { id: p.id, B: p.nombre };
      r.C = sum(ls.map(l => l.H)); r.D = sum(ls.map(l => l.J)); r.E = sum(ls.map(l => l.I));
      r.F = r.C === 0 ? '' : r.E / r.C;
      r.G = (k.L === '' && !(mej && ls.some(l => isNum(l.L)))) ? '' : sum(ls.map(l => l.L));
      r.H = r.G === '' ? '' : (sum(ls.map(l => l.src.cantidad)) - sum(ls.filter(l => !l.rechazo).map(l => l.src.faltante))) * N(k.M);
      r.I = r.D === 0 ? '' : (r.G === '' ? T.faltaSaco : r.D * (1 - ret) - r.G - r.H);
      r.J = isNum(r.I) ? r.I / (r.D * (1 - ret)) : '';
      return r;
    });
    const tot = { B: 'TOTAL' };
    ['C', 'D', 'E', 'G', 'H', 'I'].forEach(x => { tot[x] = sum(prodTab.map(r => r[x])); });
    tot.F = tot.C === 0 ? '' : tot.E / tot.C;
    tot.J = tot.D === 0 ? '' : tot.I / (tot.D * (1 - ret));
    if (mej) { const dC = sum(prodTab.filter(x => isNum(x.I)).map(x => x.D)); tot.J = dC === 0 ? '' : tot.I / (dC * (1 - ret)); tot.Dbase = dC; }
    R.productos = prodTab; R.productosTotal = tot;

    // Por motivo (filas 84-86)
    R.motivos = (d.motivos || []).filter(x => !eqCI(x, 'Completo')).map(mo => ({
      B: mo, C: sum(lines.filter(l => eqCI(l.src.motivo, mo)).map(l => l.I)), D: lines.filter(l => eqCI(l.src.motivo, mo)).length
    }));

    // Semana a semana (fila 91 en adelante)
    const semanas = [];
    let w = dnum(d.resumen.semanaInicial);
    while (isNum(w)) {
      semanas.push({ B: diso(w), fn: w, C: sumFac(w, w + 7), D: sumNC(w, w + 7, 'I'), E: pedidosEn(w, w + 7) });
      w = (w + 13 < hoy) ? w + 7 : NaN;
    }
    R.semanas = semanas;

    return { hoy: diso(hoy), mejorado: mej, costos: c, calc, pedido: ped, lineas: lines, facturas: filas, pedidos: primeras, resumen: R, avgM, maxM, prodsHoy: prods };
  }

  return { calcular, valorEn, vigentes, CAMPOS_PRECIO, isNum, N, dnum, diso, edate, inicioMes, hoyLocal, roundup0, eqCI, T, RECHAZO };
})();
if (typeof module !== 'undefined') module.exports = Motor;
/* Análisis adicionales (no existen en el Excel): escenarios, sensibilidad, punto de equilibrio, proyección y cobros.
   Todos usan el mismo motor; ninguno cambia las fórmulas originales. */
const Analisis = (() => {
  const { isNum, N, dnum, diso, edate, inicioMes } = Motor;
  const clon = o => JSON.parse(JSON.stringify(o));
  const vacio = () => ({ palancas: { precioTIA: 0, volumen: 0, precioSaco: 0, mallas: 0, inversion: 0 }, valores: { params: {}, costos: {}, pedido: {}, productos: {} } });
  const mul = (o, k, m) => { if (o && isNum(o[k])) o[k] *= m; };
  // Escala un precio en todas sus vigencias (valor inicial y cambios registrados)
  const escalar = (p, k, m) => { mul(p, k, m); (p.cambios || []).forEach(c => mul(c, k, m)); };
  // Fija un precio para todas las fechas
  const fijar = (p, k, v) => { p[k] = v; (p.cambios || []).forEach(c => { delete c[k]; }); };
  const escalarPedido = (d, m) => { Object.keys(d.pedido.cantidades).forEach(id => { const q = d.pedido.cantidades[id]; if (isNum(q)) d.pedido.cantidades[id] = Math.round(q * m); }); };

  // Aplica un escenario: primero valores absolutos, luego cambios porcentuales.
  function aplicar(base, esc) {
    const d = clon(base);
    if (!esc) return d;
    const v = esc.valores || {}, pl = esc.palancas || {};
    Object.entries(v.params || {}).forEach(([k, x]) => { if (x !== undefined && x !== null && x !== '') d.params[k] = x; });
    Object.entries(v.costos || {}).forEach(([k, x]) => { if (x !== undefined && x !== null && x !== '') d.costos[k] = x; });
    if (v.pedido && isNum(v.pedido.viajes)) d.pedido.viajes = v.pedido.viajes;
    Object.entries(v.productos || {}).forEach(([id, o]) => {
      const p = d.productos.find(x => x.id === id); if (!p || !o) return;
      ['precioTIA', 'precioSaco'].forEach(k => { if (isNum(o[k])) fijar(p, k, o[k]); });
      if (isNum(o.cantidad)) d.pedido.cantidades[id] = o.cantidad;
    });
    const f = x => 1 + (Number(x) || 0) / 100;
    if (pl.precioTIA) { const m = f(pl.precioTIA); d.productos.forEach(p => escalar(p, 'precioTIA', m)); d.facturas.forEach(x => mul(x, 'valor', m)); d.detalle.forEach(x => mul(x, 'precio', m)); }
    if (pl.precioSaco) { const m = f(pl.precioSaco); d.productos.forEach(p => escalar(p, 'precioSaco', m)); }
    if (pl.volumen) escalarPedido(d, f(pl.volumen));
    if (pl.mallas) { const m = f(pl.mallas); ['rolloMalla', 'envioRollos', 'rolloEtiquetas'].forEach(k => mul(d.costos, k, m)); d.productos.forEach(p => mul(p, 'empaque', m)); }
    if (pl.inversion) { const m = f(pl.inversion); (d.costos.inversion || []).forEach(i => mul(i, 'valor', m)); }
    return d;
  }

  function pedidosMes(d) { return N(d.costos.viajesMes) > 0 && N(d.pedido.viajes) > 0 ? d.costos.viajesMes / d.pedido.viajes : 0; }

  function indicadores(res, d) {
    const p = res.pedido, R = res.resumen || {}, c = res.costos, pm = pedidosMes(d);
    const g = isNum(p.B10) ? p.B10 : null;
    return {
      gananciaPedido: g, resultadoPedido: p.B11, ingresoPedido: p.B4, gastosPedido: p.B9, gavetas: p.B2,
      margenPedido: g !== null && p.B4 ? g / p.B4 : null, pedidosMes: pm,
      gananciaMensual: g !== null ? g * pm : null, gananciaMensualAntes: g !== null ? (g + p.B8) * pm : null,
      utilidadHistorica: isNum(R.E6) ? R.E6 : null, margenHistorico: isNum(R.G6) ? R.G6 : null,
      costoProductoHist: isNum(R.B6) ? R.B6 : null, depositado: R.C3, facturado: R.B3,
      utilidadPromedioPedido: isNum(R.G3) ? R.G3 : null, ratioCosto: isNum(c.B32) ? c.B32 : null,
      inversionTotal: c.B26, porRecuperar: R.F6
    };
  }
  const KPIS = [
    { k: 'gananciaPedido', n: 'Ganancia del pedido', f: 'money', up: true },
    { k: 'margenPedido', n: 'Margen del pedido', f: 'pct', up: true },
    { k: 'ingresoPedido', n: 'Te paga TÍA por el pedido', f: 'money', up: true },
    { k: 'gastosPedido', n: 'Gastos del pedido', f: 'money', up: false },
    { k: 'gananciaMensual', n: 'Ganancia mensual proyectada', f: 'money', up: true },
    { k: 'utilidadHistorica', n: 'Utilidad total desde agosto', f: 'money', up: true },
    { k: 'margenHistorico', n: 'De cada $1 depositado te queda', f: 'pct', up: true },
    { k: 'costoProductoHist', n: 'Costo del producto (histórico)', f: 'money', up: false },
    { k: 'utilidadPromedioPedido', n: 'Utilidad promedio por pedido', f: 'money', up: true }
  ];

  // Variables para el análisis de sensibilidad (cambio relativo s sobre el valor del escenario)
  const VARS = [
    { id: 'precioTIA', n: 'Precio que paga TÍA', f: (d, s) => { d.productos.forEach(p => escalar(p, 'precioTIA', 1 + s)); d.facturas.forEach(x => mul(x, 'valor', 1 + s)); d.detalle.forEach(x => mul(x, 'precio', 1 + s)); } },
    { id: 'precioSaco', n: 'Precio del saco', f: (d, s) => d.productos.forEach(p => escalar(p, 'precioSaco', 1 + s)) },
    { id: 'volumen', n: 'Volumen del pedido', f: (d, s) => escalarPedido(d, 1 + s), soloPedido: true },
    { id: 'merma', n: 'Merma (mínima y máxima)', f: (d, s) => { mul(d.params, 'mermaMin', 1 + s); mul(d.params, 'mermaMax', 1 + s); } },
    { id: 'recuperacion', n: 'Lo que recuperas de la merma', f: (d, s) => mul(d.params, 'recuperacion', 1 + s) },
    { id: 'transporte', n: 'Transporte por viaje', f: (d, s) => mul(d.costos, 'transporteViaje', 1 + s) },
    { id: 'manoObra', n: 'Mano de obra por entrega', f: (d, s) => mul(d.costos, 'manoObra', 1 + s) },
    { id: 'mallas', n: 'Mallas y etiquetas', f: (d, s) => { ['rolloMalla', 'envioRollos', 'rolloEtiquetas'].forEach(k => mul(d.costos, k, 1 + s)); d.productos.forEach(p => mul(p, 'empaque', 1 + s)); } },
    { id: 'retencion', n: 'Retención de TÍA', f: (d, s) => mul(d.params, 'retencion', 1 + s) },
    { id: 'inversion', n: 'Monto de la inversión', f: (d, s) => (d.costos.inversion || []).forEach(i => mul(i, 'valor', 1 + s)) }
  ];
  const METRICAS = {
    gananciaPedido: { n: 'Ganancia del pedido', solo: true, v: (r, d) => indicadores(r, d).gananciaPedido },
    gananciaMensual: { n: 'Ganancia mensual proyectada', solo: true, v: (r, d) => indicadores(r, d).gananciaMensual },
    utilidadHistorica: { n: 'Utilidad total desde agosto', solo: false, v: (r, d) => indicadores(r, d).utilidadHistorica }
  };
  function sensibilidad(d, metrica, paso, op) {
    const M = METRICAS[metrica], o = { ...op, soloPedido: M.solo };
    const base = M.v(Motor.calcular(d, o), d);
    const filas = VARS.map(v => {
      const lo = clon(d), hi = clon(d); v.f(lo, -paso); v.f(hi, paso);
      const a = M.v(Motor.calcular(lo, o), lo), b = M.v(Motor.calcular(hi, o), hi);
      return { id: v.id, n: v.n, bajo: isNum(a) && isNum(base) ? a - base : 0, alto: isNum(b) && isNum(base) ? b - base : 0 };
    });
    filas.sort((x, y) => Math.max(Math.abs(y.bajo), Math.abs(y.alto)) - Math.max(Math.abs(x.bajo), Math.abs(x.alto)));
    return { base, filas };
  }

  // Punto de equilibrio del pedido (se busca con el mismo motor, por eso respeta redondeos de gavetas y costales)
  function equilibrio(d, op) {
    const full = Motor.calcular(d, { ...op, soloPedido: false });
    const o = { ...op, soloPedido: true, invRecuperada: full.costos.invRecuperada };
    const r0 = full, p = r0.pedido;
    if (!isNum(p.B10)) return null;
    const conVolumen = k => { const x = clon(d); escalarPedido(x, k); return Motor.calcular(x, o).pedido; };
    let kMin = null, gavMin = null;
    for (let i = 1; i <= 400; i++) { const r = conVolumen(i / 100); if (isNum(r.B10) && r.B10 >= 0) { kMin = i / 100; gavMin = r.B2; break; } }
    const curva = [];
    for (let i = 2; i <= 40; i++) { const k = i / 20, r = conVolumen(k); curva.push({ k, g: isNum(r.B10) ? r.B10 : null, gav: r.B2 }); }
    return { ganancia: p.B10, ingreso: p.B4, costoProducto: p.B5, gavetas: p.B2, kMin, gavMin, precio: p.B4 > 0 ? -p.B10 / p.B4 : null, saco: p.B5 > 0 ? p.B10 / p.B5 : null, curva };
  }
  function equilibrioProductos(res, d) {
    const ret = isNum(d.params.retencion) ? d.params.retencion : 0;
    return d.productos.map((p, i) => {
      const k = res.calc[i], o = { id: p.id, nombre: p.nombre, costo: k.G, ganancia: k.H, precio: p.precioTIA, precioMin: null, saco: p.precioSaco, sacoMax: null };
      if (isNum(k.G)) o.precioMin = k.G / (1 - ret);
      if (isNum(k.L) && isNum(p.precioSaco) && p.precioSaco > 0 && isNum(p.precioTIA)) {
        const porDolar = k.L / p.precioSaco, resto = N(k.M) + N(k.N) + N(k.O);
        o.sacoMax = porDolar > 0 ? (p.precioTIA * (1 - ret) - resto) / porDolar : null;
      }
      return o;
    });
  }

  // Proyección mensual con los supuestos del modelo: ganancia del Pedido × pedidos por mes (Costos!B5 ÷ Pedido!B1)
  function proyectar(d, cfg, op) {
    const hoy = op.hoy, H = cfg.meses || 12, gv = (cfg.crecVol || 0) / 100, gp = (cfg.crecPrecio || 0) / 100, gs = (cfg.crecSaco || 0) / 100;
    const rec = op.mejorado ? Motor.calcular(d, { ...op, soloPedido: false }).costos.invRecuperada : false;
    let m = edate(inicioMes(dnum(hoy)), 1), acum = 0, acumAntes = 0;
    const filas = [];
    for (let t = 0; t < H; t++) {
      const x = clon(d);
      escalarPedido(x, Math.pow(1 + gv, t));
      x.productos.forEach(p => { escalar(p, 'precioTIA', Math.pow(1 + gp, t)); escalar(p, 'precioSaco', Math.pow(1 + gs, t)); });
      const r = Motor.calcular(x, { ...op, soloPedido: true, invRecuperada: rec }).pedido, n = pedidosMes(x), g = isNum(r.B10) ? r.B10 : 0;
      const fila = { mes: diso(m), pedidos: n, ingreso: r.B4 * n, producto: r.B5 * n, empaque: r.B6 * n, transporte: r.B7 * n, inversion: r.B8 * n, ganancia: g * n, antes: (g + r.B8) * n };
      acum += fila.ganancia; acumAntes += fila.antes; fila.acum = acum; fila.acumAntes = acumAntes;
      filas.push(fila); m = edate(m, 1);
    }
    return filas;
  }

  // Cobros esperados según la fecha de vencimiento registrada en Facturas (columna K, que el Excel no usa)
  function cobros(d, hoy) {
    const ret = isNum(d.params.retencion) ? d.params.retencion : 0, h = dnum(hoy);
    const lista = d.facturas.filter(f => isNum(f.valor) && f.vence).map(f => ({ id: f.id, pedido: f.pedido, factura: f.factura, fecha: f.fecha, vence: f.vence, neto: f.valor * (1 - ret), vn: dnum(f.vence) }));
    const porCobrar = lista.filter(f => f.vn >= h).sort((a, b) => a.vn - b.vn);
    const lunes = n => n - ((new Date(n * 864e5).getUTCDay() + 6) % 7);
    const w0 = lunes(h) - 6 * 7, semanas = [];
    for (let i = 0; i < 10; i++) {
      const a = w0 + i * 7, s = lista.filter(f => f.vn >= a && f.vn < a + 7);
      semanas.push({ desde: diso(a), monto: s.reduce((t, f) => t + f.neto, 0), n: s.length, futura: a + 7 > h });
    }
    return { porCobrar, total: porCobrar.reduce((t, f) => t + f.neto, 0), semanas };
  }

  // Liquidez y solvencia (mejora): solo con saldos que escribe el usuario; sin ellos no se calcula nada.
  function liquidez(d, res, cob) {
    const k = d.caja || {}, faltan = !isNum(k.saldo) || !(isNum(k.porPagar) || isNum(k.deudas));
    const caja = N(k.saldo), cxp = N(k.porPagar), deu = N(k.deudas), activoFijo = res.costos.B26;
    const ac = caja + cob.total, pc = cxp + deu, activos = ac + activoFijo;
    return {
      faltan, caja, porCobrar: cob.total, cxp, deu, ac, pc, activoFijo, activos,
      corriente: !faltan && pc > 0 ? ac / pc : null, capitalTrabajo: !faltan ? ac - pc : null,
      solvencia: !faltan && pc > 0 ? activos / pc : null, endeudamiento: !faltan && activos > 0 ? pc / activos : null
    };
  }

  // Recuperación de la inversión con la ganancia mensual real (Resumen, mes a mes)
  function recuperacion(res) {
    let acum = 0, mes = null;
    const inv = res.costos.B26;
    const filas = res.resumen.meses.map(m => { acum += isNum(m.J) ? m.J : 0; if (mes === null && acum >= inv && inv > 0) mes = m.B; return { mes: m.B, ganancia: m.J, acum }; });
    return { filas, inversion: inv, mes };
  }

  // Diferencias entre dos bases de datos (para saber si los datos actuales siguen siendo los del Excel)
  function diferencias(a, b) {
    const s = x => JSON.stringify(x);
    const out = [];
    if (s(a.params) !== s(b.params)) out.push('parámetros generales');
    if (s(a.costos) !== s(b.costos)) out.push('costos');
    if (s(a.pedido) !== s(b.pedido)) out.push('pedido');
    const limpio = o => { const r = {}; Object.keys(o).sort().forEach(k => { const v = o[k]; if (k === 'id' || v === undefined || (Array.isArray(v) && !v.length)) return; r[k] = v; }); return r; };
    const norm = arr => s([...arr].sort((x, y) => x.orden - y.orden).map(limpio));
    if (norm(a.productos.map((p, i) => ({ ...p, orden: p.orden ?? i + 1 }))) !== norm(b.productos.map((p, i) => ({ ...p, orden: p.orden ?? i + 1 })))) out.push('productos');
    if (norm(a.facturas) !== norm(b.facturas)) out.push('facturas');
    if (norm(a.detalle) !== norm(b.detalle)) out.push('detalle');
    return out;
  }

  return { clon, vacio, aplicar, escalar, fijar, indicadores, KPIS, VARS, METRICAS, sensibilidad, equilibrio, equilibrioProductos, proyectar, cobros, liquidez, recuperacion, pedidosMes, diferencias };
})();
if (typeof module !== 'undefined') module.exports = Analisis;
