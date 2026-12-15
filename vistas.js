'use strict';
/* =================== Gráficos reutilizables (pantalla y PDF) =================== */
const G = {
  gananciaMes: (P, R) => { const d = R.meses.map(m => (isNum(m.J) ? m.J : null)); return { type: 'bar', data: { labels: R.meses.map(m => fMesC(m.B)), datasets: [barra('Ganancia', d, porSigno(d, P))] }, options: opc(P, { leyenda: false }) }; },
  facturadoMes: (P, R) => ({ type: 'bar', data: { labels: R.meses.map(m => fMesC(m.B)), datasets: [barra('Facturado', R.meses.map(m => m.C), P.s[0]), barra('Se dejó de vender', R.meses.map(m => m.D), P.s[1])] }, options: opc(P) }),
  semanas: (P, R) => ({ type: 'line', data: { labels: R.semanas.map(w => fDia(w.B)), datasets: [linea('Facturado', R.semanas.map(w => w.C), P.s[0]), linea('Dejaste de vender', R.semanas.map(w => w.D), P.s[1])] }, options: opc(P) }),
  utilPedidos: (P, r) => {
    const ps = r.pedidos, d = ps.map(x => (isNum(x.N) ? x.N : null));
    const o = opc(P, { leyenda: false });
    o.plugins.tooltip.callbacks.title = it => { const x = ps[it[0].dataIndex]; return `Pedido ${x.src.pedido} · ${fFecha(x.src.fecha)}`; };
    o.plugins.tooltip.callbacks.label = c => ` ${money(c.parsed.y)}  ·  ${c.parsed.y < 0 ? 'Pérdida' : 'Utilidad'}`;
    return { type: 'bar', data: { labels: ps.map(x => String(x.src.pedido)), datasets: [barra('Utilidad del pedido', d, porSigno(d, P), { maxBarThickness: 14, categoryPercentage: 0.9 })] }, options: o };
  },
  rentProd: (P, R) => { const ps = R.productos.filter(p => isNum(p.I)), d = ps.map(p => p.I); return { type: 'bar', data: { labels: ps.map(p => p.B), datasets: [barra('Ganancia antes de transporte', d, porSigno(d, P))] }, options: opc(P, { horizontal: true, leyenda: false }) }; },
  ncProd: (P, R) => ({ type: 'bar', data: { labels: R.productos.map(p => p.B), datasets: [barra('Dejaste de vender', R.productos.map(p => p.E), P.s[1])] }, options: opc(P, { horizontal: true, leyenda: false }) }),
  cascada: (P, p) => {
    const pasos = [['Te paga TÍA', p.B4, 'i'], ['Producto', -p.B5], ['Empaque', -p.B6], ['Transporte', -p.B7], ['Inversión', -p.B8], [p.B10 < 0 ? 'Pérdida' : 'Ganancia', p.B10, 'f']];
    let acc = 0; const data = [], col = [];
    pasos.forEach(([, v, t]) => { v = isNum(v) ? v : 0; if (t === 'i') { data.push([0, v]); acc = v; col.push(P.s[0]); } else if (t === 'f') { data.push([0, v]); col.push(v < 0 ? P.bad : P.good); } else { data.push([acc + v, acc]); acc += v; col.push(P.s[1]); } });
    const o = opc(P, { leyenda: false });
    o.plugins.tooltip.callbacks.label = c => ` ${money(pasos[c.dataIndex][1])}`;
    return { type: 'bar', data: { labels: pasos.map(x => x[0]), datasets: [barra('Pedido', data, col, { borderSkipped: false })] }, options: o };
  },
  curva: (P, eq) => {
    const et = eq.curva.map(x => fmtN(x.k * 100, 0) + '%'), i1 = eq.curva.findIndex(x => Math.abs(x.k - 1) < 1e-9);
    const o = opc(P); o.scales.y.beginAtZero = false;
    return { type: 'line', data: { labels: et, datasets: [linea('Ganancia del pedido', eq.curva.map(x => x.g), P.s[0]), linea('Este pedido', eq.curva.map((x, i) => (i === i1 ? x.g : null)), P.ink, { showLine: false, pointRadius: 5, pointHoverRadius: 6 }), refLinea('Sin ganancia ni pérdida ($0)', 0, et.length, P)] }, options: o };
  },
  tornado: (P, s, paso) => {
    const o = opc(P, { horizontal: true }); o.scales.x.beginAtZero = true;
    return { type: 'bar', data: { labels: s.filas.map(f => f.n), datasets: [barra(`Baja ${paso}%`, s.filas.map(f => f.bajo), P.s[0]), barra(`Sube ${paso}%`, s.filas.map(f => f.alto), P.s[1])] }, options: o };
  },
  recuperacion: (P, rec) => {
    const et = rec.filas.map(f => fMesC(f.mes));
    return { type: 'line', data: { labels: et, datasets: [linea('Ganancia acumulada', rec.filas.map(f => f.acum), P.s[0], { pointRadius: 3 }), refLinea(`Inversión (${money(rec.inversion, 0)})`, rec.inversion, et.length, P)] }, options: opc(P) };
  },
  cobros: (P, cob) => ({ type: 'bar', data: { labels: cob.semanas.map(w => fDia(w.desde)), datasets: [barra('Neto a cobrar por semana de vencimiento', cob.semanas.map(w => w.monto), cob.semanas.map(w => (w.futura ? P.s[0] : P.neutro)))] }, options: opc(P, { leyenda: false }) })
};

/* =================== Piezas comunes =================== */
const tile = (label, valor, sub = '') => `<div class="kpi"><span>${esc(label)}</span><b>${esc(valor)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
const tabs = (base, items, act) => `<nav class="tabs" aria-label="Secciones">${items.map(([k, t]) => `<a href="#${base}-${k}" class="${k === act ? 'on' : ''}">${esc(t)}</a>`).join('')}</nav>`;
function tablaM(cols, filas, opt = {}) {
  const th = cols.map(c => `<th class="${c.n ? 'n' : ''}${c.in ? ' in' : ''}">${esc(c.t)}</th>`).join('');
  const fila = r => `<tr class="${r._c || ''}">${cols.map(c => { const v = typeof c.k === 'function' ? c.k(r) : r[c.k]; return `<td class="${c.n ? 'n' : ''}${c.in ? ' in' : ''}">${c.h ? c.h(v, r) : esc(fmt(c.f, v))}</td>`; }).join('')}</tr>`;
  return `<div class="scroll${opt.alta ? ' alta' : ''}"><table class="tm"><thead><tr>${th}</tr></thead><tbody>${filas.map(fila).join('') || `<tr><td colspan="${cols.length}" class="muted">Sin datos</td></tr>`}</tbody>${opt.total ? `<tfoot>${fila(opt.total)}</tfoot>` : ''}</table></div>`;
}
const leyendaTipos = '';
const nombreProd = id => { const p = App.base.productos.find(x => x.id === id); return p ? p.nombre : String(id || ''); };
function setRuta(o, ruta, v) { const ks = ruta.split('.'); let x = o; ks.slice(0, -1).forEach(k => { if (!x[k] || typeof x[k] !== 'object') x[k] = {}; x = x[k]; }); const u = ks[ks.length - 1]; if (v === undefined) delete x[u]; else x[u] = v; }
const getRuta = (o, ruta) => ruta.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
const valorInput = t => { const v = t.value; if (t.type === 'month') return v ? v + '-01' : null; if (t.type === 'date') return v || null; if (t.type === 'number') return v === '' ? null : (t.dataset.pct ? Number(v) / 100 : Number(v)); return v; };
const mostrarPct = v => (isNum(v) ? String(+(v * 100).toFixed(6)) : '');

/* =================== Panel ejecutivo =================== */
vista('panel', {
  titulo: 'Panel ejecutivo', sub: 'Tu negocio con TÍA',
  montar(el) {
    el.innerHTML = `
<section class="hero">
  <div class="fld"><p class="eye" id="pn-eye"></p><p class="big" id="pn-big"></p><p class="lead" id="pn-lead"></p><div class="mini" id="pn-mini"></div></div>
  <div class="hchart"><h3>Ganancia de cada mes</h3><div class="ch"><canvas id="pn-gmes" role="img" aria-label="Ganancia por mes"></canvas></div><div id="pn-gmes-t"></div></div>
</section>
<h2 class="sec">Indicadores principales</h2><div class="kpis" id="pn-kpis"></div>
<div class="g2 mt">
  <div class="card"><h3>¿A dónde se va cada dólar que te deposita TÍA?</h3><p class="sub" id="pn-seg-s"></p><div id="pn-seg"></div></div>
  <div class="card"><h3>Pedido actual</h3><div id="pn-ped"></div></div>
</div>
<h2 class="sec">Evolución</h2>
<div class="g2">
  <div class="card"><h3>Facturado y lo que se dejó de vender, por mes</h3><div class="ch"><canvas id="pn-mes" role="img" aria-label="Facturado y no vendido por mes"></canvas></div><div id="pn-mes-t"></div></div>
  <div class="card"><h3>Utilidad de cada pedido</h3><p class="sub" id="pn-pd-s"></p><div class="ch"><canvas id="pn-pd" role="img" aria-label="Utilidad por pedido"></canvas></div><div id="pn-pd-t"></div></div>
</div>
<div class="card mt"><h3>Facturado y lo que se dejó de vender, por semana</h3><p class="sub">Semanas completas, de lunes a domingo.</p><div class="ch"><canvas id="pn-sem" role="img" aria-label="Facturado por semana"></canvas></div><div id="pn-sem-t"></div></div>
<h2 class="sec">Productos</h2>
<div class="g2">
  <div class="card"><h3>Ganancia por producto, antes de transporte</h3><p class="sub" id="pn-rp-s"></p><div class="ch"><canvas id="pn-rp" role="img" aria-label="Ganancia por producto"></canvas></div><div id="pn-rp-t"></div></div>
  <div class="card"><h3>Lo que se dejó de vender, por producto</h3><p class="sub">Faltantes, rechazos y productos no enviados.</p><div class="ch"><canvas id="pn-nc" role="img" aria-label="No vendido por producto"></canvas></div><div id="pn-nc-t"></div></div>
</div>
<div class="g2 mt">
  <div class="card"><h3>Por qué se dejó de vender</h3><div id="pn-mot"></div></div>
  <div class="card"><h3>Ganancia por unidad con los precios de hoy</h3><p class="sub">Calculadora: incluye viaje e inversión repartidos en el pedido actual.</p><div id="pn-uni"></div></div>
</div>
<h2 class="sec">Flujo de caja e inversión</h2>
<div class="card"><div id="pn-flu"></div><div class="ch s mt"><canvas id="pn-rec" role="img" aria-label="Recuperación de la inversión"></canvas></div><div id="pn-rec-t"></div></div>
`;
  },
  actualizar() {
    const r = App.res, R = r.resumen, c = r.costos, d = App.base, P = PAL[tema()];
    const meses = R.meses;
    $('#pn-eye').textContent = `Utilidad total desde ${fMes(meses[0] && meses[0].B)}`;
    $('#pn-big').textContent = money(R.E6);
    $('#pn-lead').textContent = isNum(R.E6) ? `${fmtN(R.G6 * 100, 1)} centavos por cada $1 depositado · ${num(R.F3)} pedidos · ${money(R.G3)} por pedido` : 'Falta el costo del producto.';
    const mesHoy = App.hoy.slice(0, 7), comp = meses.filter(m => m.B.slice(0, 7) < mesHoy);
    if (comp.length) {
      const u = comp[comp.length - 1], a = comp[comp.length - 2];
      const cam = (x, y) => (isNum(x) && isNum(y) && y !== 0 ? (x - y) / Math.abs(y) : null);
      const fila = (n, x, y, f) => { const k = a ? cam(x, y) : null; return `<div><span>${esc(n)} · ${esc(fMes(u.B))}</span><b>${esc(f(x))}</b><small>${k === null ? '' : esc(`${k >= 0 ? '▲' : '▼'} ${pct(Math.abs(k), 0)} vs ${fMes(a.B).split(' ')[0]}`)}</small></div>`; };
      $('#pn-mini').innerHTML = fila('Ganancia', u.J, a && a.J, money) + fila('Facturado', u.C, a && a.C, money) + fila('Pedidos', u.E, a && a.E, v => num(v));
    } else $('#pn-mini').innerHTML = '';
    grafico('pn-gmes', P2 => G.gananciaMes(P2, R));
    $('#pn-gmes-t').innerHTML = tablaDatos(meses.map(m => fMes(m.B)), [{ n: 'Te depositan', d: meses.map(m => m.F) }, { n: 'Gastos', d: meses.map(m => (isNum(m.H) ? m.G + m.H + m.I : null)) }, { n: 'Ganancia', d: meses.map(m => m.J) }]);

    const B3 = R.B3;
    $('#pn-kpis').innerHTML = [
      tile('Facturado a TÍA', money(B3), `${num(R.F3)} pedidos · ${money(R.F3 ? B3 / R.F3 : null)} por pedido`, 'Resumen!B3'),
      tile('Te depositan (menos 1%)', money(R.C3), `Retención: ${money(B3 - R.C3)}`, 'Resumen!C3'),
      tile('Costo del producto', money(R.B6), `${pct(isNum(R.B6) ? R.B6 / R.C3 : null)} de lo depositado`, 'Resumen!B6'),
      tile('Transporte y mano de obra', money(R.C6), `${pct(R.C6 / R.C3)} de lo depositado`, 'Resumen!C6'),
      tile('Mallas y etiquetas', money(R.D6), `${pct(R.D6 / R.C3)} de lo depositado`, 'Resumen!D6'),
      tile('Se dejó de vender', money(R.D3), `${pct(R.E3)} de lo que pidió TÍA`, 'Resumen!D3'),
      tile('Utilidad promedio por pedido', money(R.G3)),
      tile('Margen bruto', pct(isNum(R.B6) ? (R.C3 - R.B6) / R.C3 : null)),
      tile('Inversión por recuperar', money(R.F6), R.F6 === 0 ? `Los ${money(c.B26, 0)} ya se recuperaron` : `De ${money(c.B26, 0)} invertidos`, 'Resumen!F6'),
      tile('Costo del producto / facturado', pct(c.B32))
    ].join('');

    // segmentos del dólar depositado
    const positivo = isNum(R.E6) && R.E6 >= 0, tot = positivo ? R.C3 : (N0(R.B6) + R.C6 + R.D6);
    const partes = [['Costo del producto', R.B6, P.s[0]], ['Transporte y mano de obra', R.C6, P.s[1]], ['Mallas y etiquetas', R.D6, P.s[2]]];
    if (positivo) partes.push(['Te queda (utilidad)', R.E6, P.good]);
    const vis = partes.filter(x => isNum(x[1]) && x[1] > 0 && tot > 0);
    $('#pn-seg-s').textContent = positivo ? '' : `Pérdida de ${money(-R.E6)}`;
    $('#pn-seg').innerHTML = `<div class="seg" role="img" aria-label="${esc(vis.map(x => `${x[0]} ${pct(x[1] / tot)}`).join(', '))}">${vis.map(([n, v, col]) => { const w = v / tot * 100; return `<div style="flex:${w.toFixed(3)} 1 0;background:${col}" title="${esc(n)}: ${esc(money(v))}">${w >= 7 ? esc(pct(v / tot, 0)) : ''}</div>`; }).join('')}</div>` +
      `<div class="leg col">${vis.map(([n, v, col]) => `<span><i style="background:${col}"></i>${esc(n)} <b>${esc(money(v))}</b> <em>${esc(pct(v / tot))}</em></span>`).join('')}</div>`;

    const p = r.pedido;
    $('#pn-ped').innerHTML = `<p class="big2${isNum(p.B10) && p.B10 < 0 ? ' neg' : ''}">${esc(money(p.B10))}</p><p>${badge(p.B11)}</p>
      <dl class="dl"><dt>Te paga TÍA (ya menos la retención)</dt><dd>${esc(money(p.B4))}</dd><dt>Total gastos</dt><dd>${esc(money(p.B9))}</dd><dt>Margen del pedido</dt><dd>${esc(pct(isNum(p.B10) && p.B4 ? p.B10 / p.B4 : null))}</dd><dt>Gavetas</dt><dd>${esc(num(p.B2))}</dd><dt>Costales que necesitas</dt><dd>${esc(p.B3 || '—')}</dd></dl>
      <a class="btn" href="#pedido">Abrir el pedido</a>`;

    grafico('pn-mes', P2 => G.facturadoMes(P2, R));
    $('#pn-mes-t').innerHTML = tablaDatos(meses.map(m => fMes(m.B)), [{ n: 'Facturado', d: meses.map(m => m.C) }, { n: 'Se dejó de vender', d: meses.map(m => m.D) }, { n: 'Pedidos', d: meses.map(m => m.E), f: v => num(v) }]);
    const ps = r.pedidos, perd = ps.filter(x => isNum(x.N) && x.N < 0);
    $('#pn-pd-s').textContent = `${perd.length} de ${ps.length} con pérdida`;
    grafico('pn-pd', P2 => G.utilPedidos(P2, r));
    $('#pn-pd-t').innerHTML = tablaDatos(ps.map(x => `Pedido ${x.src.pedido} · ${fFecha(x.src.fecha)}`), [{ n: 'Depositan', d: ps.map(x => x.J) }, { n: 'Costo del producto', d: ps.map(x => x.L) }, { n: 'Transporte y mallas', d: ps.map(x => x.M) }, { n: 'Utilidad', d: ps.map(x => x.N) }]);
    grafico('pn-sem', P2 => G.semanas(P2, R));
    $('#pn-sem-t').innerHTML = tablaDatos(R.semanas.map(w => fFecha(w.B)), [{ n: 'Facturado', d: R.semanas.map(w => w.C) }, { n: 'Dejaste de vender', d: R.semanas.map(w => w.D) }, { n: 'Pedidos', d: R.semanas.map(w => w.E), f: v => num(v) }]);

    const sinC = R.productos.filter(x => !isNum(x.I) && x.D !== 0 && x.I !== '');
    $('#pn-rp-s').textContent = sinC.length ? `Sin precio del saco: ${sinC.map(x => x.B).join(', ')}` : '';
    grafico('pn-rp', P2 => G.rentProd(P2, R));
    $('#pn-rp-t').innerHTML = tablaDatos(R.productos.map(x => x.B), [{ n: 'Facturado', d: R.productos.map(x => x.D) }, { n: 'Ganancia', d: R.productos.map(x => x.I) }, { n: '% que te queda', d: R.productos.map(x => x.J), f: v => pct(v, 1, '') }]);
    grafico('pn-nc', P2 => G.ncProd(P2, R));
    $('#pn-nc-t').innerHTML = tablaDatos(R.productos.map(x => x.B), [{ n: 'Pedido por TÍA', d: R.productos.map(x => x.C) }, { n: 'Dejaste de vender', d: R.productos.map(x => x.E) }, { n: '% no entregado', d: R.productos.map(x => x.F), f: v => pct(v, 1, '') }]);

    const mx = Math.max(1, ...R.motivos.map(m => m.C));
    $('#pn-mot').innerHTML = `<div class="hbars">${R.motivos.map(m => `<div class="hb"><span>${esc(m.B)}</span><div class="hbt"><i style="width:${(m.C / mx * 100).toFixed(1)}%;background:${P.s[1]}"></i></div><b>${esc(money(m.C))}</b><small>${esc(num(m.D))} veces</small></div>`).join('')}</div><p class="nota">Total: ${esc(money(R.D3))}, el ${esc(pct(R.E3))} de lo que pidió TÍA.</p>`;
    const ret = isNum(d.params.retencion) ? d.params.retencion : 0;
    $('#pn-uni').innerHTML = `<div class="scroll"><table class="tm"><thead><tr><th>Producto</th><th class="n">TÍA paga neto</th><th class="n">Costo por unidad</th><th class="n">Ganancia</th><th>Resultado</th></tr></thead><tbody>${r.calc.map((k, i) => { const pr = d.productos[i]; return `<tr><td>${esc(k.A)}</td><td class="n">${esc(isNum(pr.precioTIA) ? money(pr.precioTIA * (1 - ret), 3) : '')}</td><td class="n">${esc(money(k.G, 3, ''))}</td><td class="n">${esc(money(k.H, 3, ''))}</td><td>${badge(k.I) || '<span class="muted">Falta el precio del saco</span>'}</td></tr>`; }).join('')}</tbody></table></div>`;

    const cob = Analisis.cobros(d, App.hoy), rec = Analisis.recuperacion(r);
    const lq = Analisis.liquidez(d, r, cob);
    $('#pn-flu').innerHTML = `<div class="kpis two">${tile('Por cobrar (vence hoy o después)', money(cob.total), `${cob.porCobrar.length} facturas, neto de retención`)}${tile('Inversión', money(rec.inversion), rec.mes ? `Recuperada en ${fMes(rec.mes)} con la ganancia acumulada` : 'Aún no se recupera con la ganancia acumulada')}
      ${lq.faltan ? '' : tile('Liquidez corriente', lq.corriente === null ? 'Sin deudas' : fmtN(lq.corriente, 2) + ' veces', `Caja + por cobrar ÷ deudas de corto plazo`) + tile('Capital de trabajo', money(lq.capitalTrabajo), 'Caja + por cobrar − deudas') + tile('Solvencia', lq.solvencia === null ? 'Sin deudas' : fmtN(lq.solvencia, 2) + ' veces', 'Activos ÷ deudas') + tile('Endeudamiento', pct(lq.endeudamiento), 'Deudas ÷ activos')}</div>
      `;
    grafico('pn-rec', P2 => G.recuperacion(P2, rec));
    $('#pn-rec-t').innerHTML = tablaDatos(rec.filas.map(f => fMes(f.mes)), [{ n: 'Ganancia del mes', d: rec.filas.map(f => f.ganancia) }, { n: 'Acumulada', d: rec.filas.map(f => f.acum) }]);
  }
});
const N0 = v => (isNum(v) ? v : 0);
const menos = v => (isNum(v) && v > 0 ? '−' + money(v) : money(v));

/* =================== Pedido =================== */
vista('pedido', {
  titulo: 'Pedido: ¿gano o pierdo?', sub: 'Escribe cuánto te pide TÍA de cada producto',
  montar(el) {
    el.innerHTML = `
<div class="pedgrid">
  <div class="card"><h3>Lo que pide TÍA</h3><div class="form1" id="pd-in"></div>
    <div class="acc"><button class="sm" id="pd-vac">Vaciar cantidades</button></div></div>
  <div class="fld res" id="pd-res"></div>
</div>
<div class="card mt"><h3>Detalle por producto</h3>${leyendaTipos}<div id="pd-tab"></div></div>
<div class="g2 mt">
  <div class="card"><h3>De lo que paga TÍA a tu ganancia</h3><div class="ch"><canvas id="pd-cas" role="img" aria-label="Cascada del pedido"></canvas></div><div id="pd-cas-t"></div></div>
  <div class="card"><h3>Punto de equilibrio del pedido</h3><div id="pd-eq"></div><div class="ch s"><canvas id="pd-cur" role="img" aria-label="Ganancia según el volumen"></canvas></div><div id="pd-cur-t"></div></div>
</div>`;
    this.inputs();
    el.addEventListener('input', e => {
      const t = e.target; if (!t.matches('[data-pq],[data-pv]')) return;
      if (!puedeEditar()) { this.sync(true); return; }
      const ped = clon(App.base.pedido);
      if (t.dataset.pv !== undefined) ped.viajes = t.value === '' ? null : Number(t.value);
      else ped.cantidades[t.dataset.pq] = t.value === '' ? null : Number(t.value);
      guardarConfig({ pedido: ped }, 600);
    });
    $('#pd-vac').onclick = async () => { if (!puedeEditar()) return; if (await confirmar('Vaciar cantidades', 'Se borran las cantidades del pedido actual (los viajes se mantienen).')) { const ped = clon(App.base.pedido); Object.keys(ped.cantidades).forEach(k => { ped.cantidades[k] = null; }); guardarConfig({ pedido: ped }, 0); this.sync(true); } };
  },
  inputs() {
    const ps = App.base.productos; this.firma = ps.map(p => p.id + p.nombre).join('|');
    $('#pd-in').innerHTML = `<label class="f">Viajes para entregar este pedido<input type="number" min="0" step="1" inputmode="numeric" data-pv></label>` + ps.map(p => `<label class="f">${esc(p.nombre)}<input type="number" min="0" step="any" inputmode="decimal" data-pq="${esc(p.id)}" placeholder="Sin pedido"></label>`).join('');
    this.sync(true);
  },
  sync(forzar) {
    if (App.base.productos.map(p => p.id + p.nombre).join('|') !== this.firma) return this.inputs();
    $$('#pd-in input').forEach(i => { if (!forzar && i === document.activeElement) return; const v = i.dataset.pv !== undefined ? App.base.pedido.viajes : App.base.pedido.cantidades[i.dataset.pq]; i.value = isNum(v) ? v : ''; });
  },
  actualizar() {
    this.sync();
    const p = App.res.pedido;
    const fx = () => '';
    $('#pd-res').innerHTML = `<p class="eye">Ganancia del pedido ${fx('B10')}</p><p class="big">${esc(money(p.B10))}</p><p>${badge(p.B11)}</p>
      <p class="lead">${isNum(p.B10) && p.B4 ? `Margen de ${esc(pct(p.B10 / p.B4))} sobre lo que paga TÍA · ` : ''}${esc(num(p.B2))} gavetas · ${esc(p.B3 || 'sin costales')}</p>
      <table class="res-t"><tbody>
      <tr><td>Te paga TÍA (ya menos la retención) ${fx('B4')}</td><td class="n">${esc(money(p.B4))}</td></tr>
      <tr><td>Costo del producto (sacos) ${fx('B5')}</td><td class="n">${esc(menos(p.B5))}</td></tr>
      <tr><td>Mallas, fundas y etiquetas ${fx('B6')}</td><td class="n">${esc(menos(p.B6))}</td></tr>
      <tr><td>Transporte y mano de obra ${fx('B7')}</td><td class="n">${esc(menos(p.B7))}</td></tr>
      <tr><td>Parte de la inversión ${fx('B8')}</td><td class="n">${esc(menos(p.B8))}</td></tr>
      <tr class="tot"><td>Total gastos ${fx('B9')}</td><td class="n">${esc(money(p.B9))}</td></tr></tbody></table>
`;
    const filas = p.rows.map(x => ({ ...x }));
    const tot = { A: 'Total', B: '', C: p.B2, D: filas.reduce((t, x) => t + N0(x.D), 0), I: filas.reduce((t, x) => t + N0(x.I), 0), E: p.B4, F: p.B5, G: p.B6, H: filas.reduce((t, x) => t + N0(x.H), 0) };
    $('#pd-tab').innerHTML = tablaM([
      { t: 'Producto', k: 'A', fx: 'Pedido!A' }, { t: 'Cantidad que pide TÍA', k: 'B', f: 'int', n: 1, in: 1 }, { t: 'Gavetas', k: 'C', f: 'int', n: 1, fx: 'Pedido!C' },
      { t: 'Costales (merma baja)', k: 'D', f: 'int', n: 1, fx: 'Pedido!D' }, { t: 'Costales (merma alta)', k: 'I', f: 'int', n: 1, fx: 'Pedido!I' },
      { t: 'Te paga TÍA', k: 'E', f: 'money', n: 1, fx: 'Pedido!E' }, { t: 'Costo del producto', k: 'F', f: 'money', n: 1, fx: 'Pedido!F' },
      { t: 'Empaque', k: 'G', f: 'money', n: 1, fx: 'Pedido!G' }, { t: 'Ganancia antes del viaje', k: 'H', n: 1, fx: 'Pedido!H', h: v => (typeof v === 'string' && v.startsWith('⚠') ? badge(v) : esc(fmt('money', v))) }
    ], filas, { total: tot });
    grafico('pd-cas', P => G.cascada(P, p));
    $('#pd-cas-t').innerHTML = tablaDatos(['Te paga TÍA', 'Costo del producto', 'Empaque', 'Transporte y mano de obra', 'Parte de la inversión', 'Ganancia del pedido'], [{ n: 'Monto', d: [p.B4, -p.B5, -p.B6, -p.B7, -p.B8, p.B10] }]);
    clearTimeout(this.tEq);
    this.tEq = setTimeout(() => {
      const eq = Analisis.equilibrio(App.base, optsCalc());
      if (!eq) { $('#pd-eq').innerHTML = '<p class="muted">Escribe al menos una cantidad para calcular el punto de equilibrio.</p>'; grafico('pd-cur', P => ({ type: 'line', data: { labels: [], datasets: [] }, options: opc(P) })); return; }
      $('#pd-eq').innerHTML = `<ul class="eq">
        <li><b>${eq.kMin === null ? 'Ni con 4 veces este volumen' : esc(pct(eq.kMin, 0)) + ' del pedido'}</b><span>${eq.kMin === null ? 'dejarías de perder: revisa precios o costos.' : `es el volumen mínimo para no perder (≈ ${esc(num(eq.gavMin))} de ${esc(num(eq.gavetas))} gavetas).`}</span></li>
        <li><b>${esc(pct(Math.abs(eq.precio)))}</b><span>${eq.ganancia >= 0 ? 'menos en el precio de TÍA y ya no ganarías.' : 'más tendría que pagar TÍA para no perder.'}</span></li>
        <li><b>${eq.saco === null ? '—' : esc(pct(Math.abs(eq.saco)))}</b><span>${eq.ganancia >= 0 ? 'puede subir el precio del saco antes de perder.' : 'tendría que bajar el precio del saco para no perder.'}</span></li></ul>
        <p class="nota">Calculado con las mismas fórmulas del Pedido (respeta el redondeo de gavetas y costales).</p>`;
      grafico('pd-cur', P => G.curva(P, eq));
      $('#pd-cur-t').innerHTML = tablaDatos(eq.curva.map(x => pct(x.k, 0) + ' del pedido'), [{ n: 'Gavetas', d: eq.curva.map(x => x.gav), f: v => num(v) }, { n: 'Ganancia', d: eq.curva.map(x => x.g) }]);
    }, 120);
  }
});

/* =================== Ingreso de datos =================== */
const TABS_DATOS = [['facturas', 'Facturas'], ['detalle', 'Detalle y notas de crédito'], ['productos', 'Productos'], ['costos', 'Costos y parámetros']];
vista('datos', {
  titulo: 'Ingreso de datos', sub: 'Facturas, detalle, productos y costos',
  montar(el, sub) {
    this.tab = TABS_DATOS.some(t => t[0] === sub) ? sub : 'facturas';
    el.innerHTML = tabs('datos', TABS_DATOS, this.tab) + '<div id="dt"></div>';
    this['m_' + this.tab]($('#dt'));
  },
  actualizar() { const f = this['a_' + this.tab]; if (f) f.call(this); },

  // ---------- Facturas
  m_facturas(el) {
    el.innerHTML = `
<div class="card"><h3 id="ff-t">Registrar factura</h3><p class="sub" id="ff-ayuda"></p>
<form id="ff" class="form" autocomplete="off" novalidate>
  <label class="f">N° de pedido<input name="pedido" type="number" min="1" step="1" inputmode="numeric" required></label>
  <label class="f">Fecha de emisión<input name="fecha" type="date" required></label>
  <label class="f">N° de factura<input name="factura" type="text" inputmode="numeric" maxlength="40" required></label>
  <label class="f">Valor de la factura ($)<input name="valor" type="number" min="0" step="0.01" inputmode="decimal" required></label>
  <label class="f">Fecha de vencimiento<input name="vence" type="date"></label>
  <label class="f">Observación<input name="obs" type="text" maxlength="120" list="ff-obs"></label>
  <datalist id="ff-obs"><option value="Extra"><option value="Observación"><option value="No"></datalist>
  <div class="acc full"><button class="pri" type="submit">Guardar factura</button><button type="button" id="ff-nuevo" class="sm">Pedido nuevo</button><button type="button" id="ff-limpiar" class="sm">Limpiar</button></div>
</form><p class="msg" id="ff-msg" role="alert"></p></div>
<div class="card mt"><div class="th-bar"><h3>Facturas registradas</h3><input type="search" id="ff-q" placeholder="Buscar pedido, factura u observación" aria-label="Buscar facturas"></div>
${leyendaTipos}<div id="ff-tab"></div></div>`;
    const f = $('#ff');
    this.editF = null; this.nuevaF();
    f.fecha.addEventListener('change', () => { if (!this.editF && f.fecha.value && !f.vence.dataset.tocado) f.vence.value = Motor.diso(Motor.dnum(f.fecha.value) + 8); });
    f.vence.addEventListener('input', () => { f.vence.dataset.tocado = '1'; });
    $('#ff-limpiar').onclick = () => this.nuevaF();
    $('#ff-nuevo').onclick = () => { this.nuevaF(); f.pedido.value = this.maxPedido() + 1; };
    f.addEventListener('submit', e => { e.preventDefault(); this.guardarF(); });
    $('#ff-q').addEventListener('input', () => this.a_facturas());
    el.addEventListener('click', e => { const b = e.target.closest('[data-ef],[data-bf]'); if (!b) return; if (b.dataset.ef) this.editarF(b.dataset.ef); else this.borrarF(b.dataset.bf); });
  },
  maxPedido() { return App.base.facturas.reduce((m, x) => Math.max(m, N0(x.pedido)), 0); },
  sigFactura() {
    const nums = App.base.facturas.map(x => String(x.factura || '')).filter(s => /^\d+$/.test(s));
    if (!nums.length) return '';
    const mx = nums.reduce((a, b) => (BigInt(b) > BigInt(a) ? b : a));
    return (BigInt(mx) + 1n).toString().padStart(mx.length, '0');
  },
  nuevaF() {
    const f = $('#ff'); if (!f) return;
    this.editF = null; f.reset(); delete f.vence.dataset.tocado;
    $('#ff-t').textContent = 'Registrar factura';
    const mp = this.maxPedido();
    f.pedido.value = mp || 1; f.fecha.value = App.hoy; f.vence.value = Motor.diso(Motor.dnum(App.hoy) + 8); f.factura.value = this.sigFactura();
    $('#ff-ayuda').textContent = `El último pedido es el N° ${mp}. Usa “Pedido nuevo” para el ${mp + 1}. Total, retención, depósito, costo y utilidad se calculan solos. El vencimiento sugerido es a 8 días (puedes cambiarlo).`;
    $('#ff-msg').textContent = '';
  },
  editarF(id) {
    const x = App.base.facturas.find(v => v.id === id); if (!x) return;
    const f = $('#ff'); this.editF = id;
    f.pedido.value = x.pedido ?? ''; f.fecha.value = x.fecha || ''; f.factura.value = x.factura || ''; f.valor.value = x.valor ?? ''; f.vence.value = x.vence || ''; f.obs.value = x.obs || ''; f.vence.dataset.tocado = '1';
    $('#ff-t').textContent = `Editar factura ${x.factura}`; $('#ff-msg').textContent = '';
    f.scrollIntoView({ behavior: 'smooth', block: 'start' }); f.valor.focus();
  },
  guardarF() {
    if (!puedeEditar()) return;
    const f = $('#ff'), m = $('#ff-msg');
    const o = { pedido: Number(f.pedido.value), fecha: f.fecha.value, factura: f.factura.value.trim(), valor: Number(f.valor.value), vence: f.vence.value || null, obs: f.obs.value.trim() };
    const err = [];
    if (!Number.isInteger(o.pedido) || o.pedido < 1) err.push('el N° de pedido (entero desde 1)');
    if (!o.fecha) err.push('la fecha de emisión');
    if (!o.factura) err.push('el N° de factura');
    if (f.valor.value === '' || !(o.valor >= 0)) err.push('el valor de la factura');
    if (err.length) { m.textContent = 'Revisa ' + err.join(', ') + '.'; return; }
    if (App.base.facturas.some(x => x.factura === o.factura && x.id !== this.editF)) { m.textContent = `Ya existe la factura ${o.factura}. Cada número debe ser único para enlazar el detalle.`; return; }
    if (o.vence && o.vence < o.fecha) { m.textContent = 'El vencimiento no puede ser antes de la emisión.'; return; }
    if (this.editF) {
      const prev = App.base.facturas.find(x => x.id === this.editF);
      guardarDoc('facturas/' + this.editF, { ...sinId(prev), ...o }, 0);
      let n = 0;
      if (prev.factura !== o.factura) App.base.detalle.filter(l => l.factura === prev.factura).forEach(l => { guardarDoc('detalle/' + l.id, { ...sinId(l), factura: o.factura }, 0); n++; });
      toast(n ? `Factura actualizada y ${n} líneas del detalle enlazadas al nuevo número.` : 'Factura actualizada.');
    } else {
      const orden = App.base.facturas.reduce((mx, x) => Math.max(mx, N0(x.orden)), 1) + 1;
      guardarDoc('facturas/' + nuevoId('f'), { orden, ...o }, 0);
      toast(`Factura ${o.factura} guardada en el pedido ${o.pedido}.`);
    }
    const ped = o.pedido; this.nuevaF(); $('#ff').pedido.value = ped;
  },
  async borrarF(id) {
    if (!puedeEditar()) return;
    const x = App.base.facturas.find(v => v.id === id); if (!x) return;
    const lineas = App.base.detalle.filter(l => l.factura === x.factura);
    const op = await modal({ titulo: `Eliminar la factura ${x.factura}`, html: `<p>Pedido ${esc(x.pedido)} · ${esc(fFecha(x.fecha))} · ${esc(money(x.valor))}.</p>${lineas.length ? `<p>Tiene ${lineas.length} líneas en el detalle. Si las dejas, quedarán sin factura y no se sumarán a ningún pedido.</p>` : ''}`,
      botones: [{ txt: 'Cancelar', valor: null }].concat(lineas.length ? [{ txt: 'Solo la factura', valor: 'f', clase: 'dan' }, { txt: 'Factura y su detalle', valor: 'todo', clase: 'dan pri' }] : [{ txt: 'Eliminar', valor: 'f', clase: 'dan pri' }]) });
    if (!op) return;
    const borrados = [['facturas/' + id, sinId(x)]];
    if (op === 'todo') lineas.forEach(l => borrados.push(['detalle/' + l.id, sinId(l)]));
    borrados.forEach(([r]) => guardarDoc(r, null, 0));
    if (this.editF === id) this.nuevaF();
    toast(op === 'todo' ? `Factura y ${lineas.length} líneas eliminadas.` : 'Factura eliminada.', { txt: 'Deshacer', fn: () => borrados.forEach(([r, b]) => guardarDoc(r, b, 0)) });
  },
  a_facturas() {
    const q = ($('#ff-q') || {}).value ? $('#ff-q').value.trim().toLowerCase() : '';
    const filas = App.res.facturas.slice().reverse().filter(r => !q || [r.src.pedido, r.src.factura, r.src.obs, fFecha(r.src.fecha)].some(v => String(v ?? '').toLowerCase().includes(q)));
    let prev = null;
    filas.forEach(r => { r._c = r.src.pedido !== prev ? 'grp' : ''; prev = r.src.pedido; });
    const acc = (v, r) => `<span class="acc-row"><button class="sm" data-ef="${esc(r.id)}" aria-label="Editar factura ${esc(r.src.factura)}">Editar</button><button class="sm dan" data-bf="${esc(r.id)}" aria-label="Eliminar factura ${esc(r.src.factura)}">Eliminar</button></span>`;
    const c = (k, f) => r => (r.primera ? r[k] : '');
    $('#ff-tab').innerHTML = `<p class="nota">${filas.length} facturas · ${App.res.pedidos.length} pedidos · más recientes primero</p>` + tablaM([
      { t: 'Pedido', k: r => r.src.pedido, f: 'int', in: 1 }, { t: 'Fecha', k: r => r.src.fecha, f: 'fecha', in: 1 }, { t: 'Factura', k: r => r.src.factura, in: 1 },
      { t: 'Valor', k: r => r.src.valor, f: 'money', n: 1, in: 1 }, { t: 'Vence', k: r => r.src.vence, f: 'fecha', in: 1 }, { t: 'Observación', k: r => r.src.obs, in: 1 },
      { t: 'Total del pedido', k: c('E'), f: 'money', n: 1, fx: 'Facturas!E' }, { t: 'Se dejó de vender', k: c('F'), f: 'money', n: 1, fx: 'Facturas!F' }, { t: '% no entregado', k: c('G'), f: 'pct', n: 1, fx: 'Facturas!G' },
      { t: 'Retención', k: c('I'), f: 'money', n: 1, fx: 'Facturas!I' }, { t: 'Depositan', k: c('J'), f: 'money', n: 1, fx: 'Facturas!J' }, { t: 'Costo del producto', k: c('L'), f: 'money', n: 1, fx: 'Facturas!L' },
      { t: 'Transporte, m. de obra y mallas', k: c('M'), f: 'money', n: 1, fx: 'Facturas!M' }, { t: 'Utilidad del pedido', k: c('N'), n: 1, fx: 'Facturas!N', h: v => (isNum(v) ? `<span class="${v < 0 ? 'down' : ''}">${esc(money(v))}</span>` : '') },
      { t: '', k: () => '', h: acc }
    ], filas, { alta: true });
  },

  // ---------- Detalle (notas de crédito)
  m_detalle(el) {
    el.innerHTML = `
<div class="card"><h3 id="fd-t">Registrar línea de detalle</h3><p class="sub">Una línea por producto de cada factura: lo que pidió TÍA, lo que faltó y el precio. Valor pedido, lo que dejaste de vender, lo facturado y el costo se calculan solos.</p>
<form id="fd" class="form" autocomplete="off" novalidate>
  <label class="f">Factura<select name="factura" required></select></label>
  <label class="f">Producto<select name="producto" required></select></label>
  <label class="f">Motivo<select name="motivo" required></select></label>
  <label class="f">Cantidad pedida<input name="cantidad" type="number" min="0" step="any" inputmode="decimal" required></label>
  <label class="f">Faltante (cantidad)<input name="faltante" type="number" min="0" step="any" inputmode="decimal"></label>
  <label class="f">Precio ($)<input name="precio" type="number" min="0" step="any" inputmode="decimal" required></label>
  <div class="acc full"><button class="pri" type="submit">Guardar línea</button><button type="button" class="sm" id="fd-limpiar">Limpiar</button></div>
</form><p class="msg" id="fd-msg" role="alert"></p></div>
<div class="card mt"><h3>Conciliación con las facturas</h3><div id="fd-con"></div></div>
<div class="card mt"><div class="th-bar"><h3>Líneas registradas</h3><input type="search" id="fd-q" placeholder="Buscar factura o pedido" aria-label="Buscar en el detalle"><select id="fd-fp" aria-label="Filtrar producto"></select><select id="fd-fm" aria-label="Filtrar motivo"></select></div>${leyendaTipos}<div id="fd-tab"></div></div>`;
    const f = $('#fd');
    this.editD = null; this.opcionesD(); this.nuevaD();
    f.motivo.addEventListener('change', () => this.ajustarFaltante());
    f.cantidad.addEventListener('input', () => this.ajustarFaltante(true));
    f.producto.addEventListener('change', () => { if (!this.editD) f.precio.value = this.precioSugerido(f.producto.value) ?? ''; });
    $('#fd-limpiar').onclick = () => this.nuevaD();
    f.addEventListener('submit', e => { e.preventDefault(); this.guardarD(); });
    ['fd-q', 'fd-fp', 'fd-fm'].forEach(i => $('#' + i).addEventListener('input', () => this.a_detalle()));
    el.addEventListener('click', e => { const b = e.target.closest('[data-ed],[data-bd]'); if (!b) return; if (b.dataset.ed) this.editarD(b.dataset.ed); else this.borrarD(b.dataset.bd); });
  },
  opcionesD() {
    const f = $('#fd'); if (!f) return;
    const sel = (s, ops, v) => { const cur = v !== undefined ? v : s.value; s.innerHTML = ops.map(([val, t]) => `<option value="${esc(val)}">${esc(t)}</option>`).join(''); if (ops.some(o => String(o[0]) === String(cur))) s.value = cur; };
    const facs = App.base.facturas.slice().sort((a, b) => b.orden - a.orden);
    sel(f.factura, facs.map(x => [x.factura, `${x.factura} · Pedido ${x.pedido} · ${fFecha(x.fecha)}`]));
    sel(f.producto, App.base.productos.map(p => [p.id, p.nombre]));
    sel(f.motivo, App.base.motivos.map(m => [m, m]));
    sel($('#fd-fp'), [['', 'Todos los productos']].concat(App.base.productos.map(p => [p.id, p.nombre])));
    sel($('#fd-fm'), [['', 'Todos los motivos']].concat(App.base.motivos.map(m => [m, m])));
    this.firmaD = facs.map(x => x.id + x.factura).join('|') + '#' + App.base.productos.map(p => p.id + p.nombre).join('|');
  },
  precioSugerido(pid) {
    const ls = App.res.lineas.filter(l => l.src.producto === pid && isNum(l.src.precio));
    if (ls.length) return ls.reduce((a, b) => (String(b.B) >= String(a.B) ? b : a)).src.precio;
    const p = App.base.productos.find(x => x.id === pid); return p ? p.precioTIA : null;
  },
  ajustarFaltante(soloSiTotal) {
    const f = $('#fd'), m = f.motivo.value;
    if (m === 'Completo' && !soloSiTotal) f.faltante.value = '';
    if (m === 'Rechazo total' || m === 'No enviado') f.faltante.value = f.cantidad.value;
  },
  nuevaD() {
    const f = $('#fd'); if (!f) return;
    const keep = { factura: f.factura.value };
    this.editD = null; f.reset(); $('#fd-t').textContent = 'Registrar línea de detalle'; $('#fd-msg').textContent = '';
    if (keep.factura) f.factura.value = keep.factura;
    f.motivo.value = 'Completo';
    f.precio.value = this.precioSugerido(f.producto.value) ?? '';
  },
  editarD(id) {
    const l = App.base.detalle.find(v => v.id === id); if (!l) return;
    const f = $('#fd'); this.opcionesD(); this.editD = id;
    if (![...f.factura.options].some(o => o.value === l.factura)) f.factura.insertAdjacentHTML('afterbegin', `<option value="${esc(l.factura)}">${esc(l.factura)} · (no está en Facturas)</option>`);
    f.factura.value = l.factura; f.producto.value = l.producto; f.motivo.value = l.motivo; f.cantidad.value = l.cantidad ?? ''; f.faltante.value = l.faltante ?? ''; f.precio.value = l.precio ?? '';
    $('#fd-t').textContent = 'Editar línea de detalle'; $('#fd-msg').textContent = '';
    f.scrollIntoView({ behavior: 'smooth', block: 'start' }); f.cantidad.focus();
  },
  guardarD() {
    if (!puedeEditar()) return;
    const f = $('#fd'), m = $('#fd-msg');
    const o = { factura: f.factura.value, producto: f.producto.value, motivo: f.motivo.value, cantidad: f.cantidad.value === '' ? null : Number(f.cantidad.value), faltante: f.faltante.value === '' ? null : Number(f.faltante.value), precio: f.precio.value === '' ? null : Number(f.precio.value) };
    const err = [];
    if (!o.factura) err.push('la factura'); if (!o.producto) err.push('el producto');
    if (!(o.cantidad > 0)) err.push('la cantidad pedida'); if (!(o.precio >= 0) || o.precio === null) err.push('el precio');
    if (err.length) { m.textContent = 'Revisa ' + err.join(', ') + '.'; return; }
    if (N0(o.faltante) > o.cantidad) { m.textContent = 'El faltante no puede ser mayor que la cantidad pedida.'; return; }
    const avisos = [];
    if (o.motivo === 'Completo' && N0(o.faltante) > 0) avisos.push('marcaste “Completo” pero hay faltante');
    if (o.motivo === 'Faltante' && !N0(o.faltante)) avisos.push('marcaste “Faltante” sin cantidad faltante');
    if ((o.motivo === 'Rechazo total' || o.motivo === 'No enviado') && N0(o.faltante) !== o.cantidad) avisos.push(`en “${o.motivo}” el faltante suele ser toda la cantidad`);
    if (this.editD) { const prev = App.base.detalle.find(x => x.id === this.editD); guardarDoc('detalle/' + this.editD, { ...sinId(prev), ...o }, 0); }
    else { const orden = App.base.detalle.reduce((mx, x) => Math.max(mx, N0(x.orden)), 1) + 1; guardarDoc('detalle/' + nuevoId('d'), { orden, ...o }, 0); }
    toast('Línea guardada' + (avisos.length ? ' (revisa: ' + avisos.join('; ') + ').' : '.'));
    this.nuevaD();
  },
  async borrarD(id) {
    if (!puedeEditar()) return;
    const l = App.base.detalle.find(v => v.id === id); if (!l) return;
    if (!await confirmar('Eliminar línea', `${nombreProd(l.producto)} · factura ${l.factura} · ${num(l.cantidad, 2)} unidades.`, 'Eliminar', true)) return;
    guardarDoc('detalle/' + id, null, 0);
    if (this.editD === id) this.nuevaD();
    toast('Línea eliminada.', { txt: 'Deshacer', fn: () => guardarDoc('detalle/' + id, sinId(l), 0) });
  },
  a_detalle() {
    const firma = App.base.facturas.slice().sort((a, b) => b.orden - a.orden).map(x => x.id + x.factura).join('|') + '#' + App.base.productos.map(p => p.id + p.nombre).join('|');
    if (firma !== this.firmaD && !$('#fd').contains(document.activeElement)) this.opcionesD();
    const q = $('#fd-q').value.trim().toLowerCase(), fp = $('#fd-fp').value, fm = $('#fd-fm').value;
    const filas = App.res.lineas.slice().reverse().filter(l => (!fp || l.src.producto === fp) && (!fm || l.src.motivo === fm) && (!q || [l.src.factura, l.K, fFecha(l.B)].some(v => String(v ?? '').toLowerCase().includes(q))));
    const s = k => filas.reduce((t, l) => t + N0(l[k]), 0);
    const acc = (v, r) => `<span class="acc-row"><button class="sm" data-ed="${esc(r.id)}">Editar</button><button class="sm dan" data-bd="${esc(r.id)}">Eliminar</button></span>`;
    $('#fd-tab').innerHTML = `<p class="nota">${filas.length} líneas · valor pedido ${esc(money(s('H')))} · dejaste de vender ${esc(money(s('I')))} · facturado ${esc(money(s('J')))}</p>` + tablaM([
      { t: 'Factura', k: r => r.src.factura, in: 1 }, { t: 'Fecha', k: 'B', f: 'fecha', fx: 'Notas de crédito!B' }, { t: 'N° entrega', k: 'K', f: 'int', n: 1, fx: 'Notas de crédito!K' },
      { t: 'Producto', k: r => nombreProd(r.src.producto), in: 1 }, { t: 'Motivo', k: r => r.src.motivo, in: 1 },
      { t: 'Cantidad', k: r => r.src.cantidad, f: 'dec2', n: 1, in: 1 }, { t: 'Faltante', k: r => r.src.faltante, f: 'dec2', n: 1, in: 1 }, { t: 'Precio', k: r => r.src.precio, f: 'money', n: 1, in: 1 },
      { t: 'Valor pedido', k: 'H', f: 'money', n: 1, fx: 'Notas de crédito!H' }, { t: 'Dejaste de vender', k: 'I', f: 'money', n: 1, fx: 'Notas de crédito!I' }, { t: 'Facturado', k: 'J', f: 'money', n: 1, fx: 'Notas de crédito!J' },
      { t: 'Costo del producto', k: 'L', n: 1, fx: 'Notas de crédito!L', h: v => (isNum(v) ? esc(money(v)) : '<span class="muted">sin costo</span>') }, { t: '', k: () => '', h: acc }
    ], filas, { alta: true });
    // conciliación
    const porF = new Map(); App.res.lineas.forEach(l => { const k = String(l.src.factura); porF.set(k, (porF.get(k) || 0) + N0(l.J)); });
    const con = App.base.facturas.filter(x => porF.has(String(x.factura)));
    const mal = con.filter(x => Math.abs(N0(x.valor) - porF.get(String(x.factura))) > 0.005);
    const sin = App.base.facturas.filter(x => !porF.has(String(x.factura)));
    const huerf = [...porF.keys()].filter(k => !App.base.facturas.some(x => String(x.factura) === k));
    $('#fd-con').innerHTML = `<div class="kpis three">${tile('Facturas con detalle', `${con.length} de ${App.base.facturas.length}`, mal.length ? `${mal.length} no cuadran con su valor` : 'Todas cuadran al centavo con su valor')}${tile('Facturado sin detalle', money(sin.reduce((t, x) => t + N0(x.valor), 0)), `${sin.length} facturas: su costo se estima con la razón de costo`)}${tile('Líneas sin factura', String(huerf.length), huerf.length ? 'No se suman a ningún pedido' : 'Todas enlazadas')}</div>` +
      (mal.length ? tablaM([{ t: 'Factura', k: 'factura' }, { t: 'Pedido', k: 'pedido', f: 'int' }, { t: 'Valor factura', k: 'valor', f: 'money', n: 1 }, { t: 'Facturado según detalle', k: x => porF.get(String(x.factura)), f: 'money', n: 1 }, { t: 'Diferencia', k: x => N0(x.valor) - porF.get(String(x.factura)), f: 'money', n: 1 }], mal) : '');
  },

  // ---------- Productos
  m_productos(el) {
    el.innerHTML = `<div class="card"><div class="th-bar"><h3>Productos y precios</h3><button class="sm mint" id="pr-add">Agregar producto</button></div>
${leyendaTipos}<div id="pr-tab"></div></div>`;
    this.renderProd();
    $('#pr-add').onclick = () => { if (!puedeEditar()) return; const orden = App.base.productos.reduce((m, p) => Math.max(m, N0(p.orden)), 0) + 1; guardarDoc('productos/' + nuevoId('p'), { orden, nombre: 'Producto nuevo', precioSaco: null, kgSaco: null, precioTIA: null, unidadesGaveta: null, pesoUnidad: null, empaque: 'auto', cambios: [] }, 0); toast('Producto agregado al final de la tabla.'); };
    el.addEventListener('input', e => {
      const t = e.target, id = t.dataset.prod; if (!id) return;
      if (!puedeEditar()) return;
      const p = App.base.productos.find(x => x.id === id); if (!p) return;
      const o = sinId(p), k = t.dataset.k;
      if (k === 'emp') { o.empaque = t.value === 'auto' ? 'auto' : (isNum(p.empaque) ? p.empaque : null); }
      else if (k === 'empv') o.empaque = t.value === '' ? null : Number(t.value);
      else if (k === 'nombre') { if (!t.value.trim()) return; o.nombre = t.value.trim(); }
      else o[k] = t.value === '' ? null : Number(t.value);
      guardarDoc('productos/' + id, o, k === 'emp' ? 0 : 600);
      if (k === 'emp') setTimeout(() => this.renderProd(), 0);
    });
    el.addEventListener('click', async e => {
      const pz = e.target.closest('[data-precios]'); if (pz) { abrirPrecios(pz.dataset.precios); return; }
      const b = e.target.closest('[data-delp]'); if (!b || !puedeEditar()) return;
      const p = App.base.productos.find(x => x.id === b.dataset.delp); if (!p) return;
      const usos = App.base.detalle.filter(l => l.producto === p.id).length, enPed = isNum(App.base.pedido.cantidades[p.id]);
      if (usos || enPed) { modal({ titulo: 'No se puede eliminar', html: `<p>${esc(p.nombre)} se usa en ${usos} líneas del detalle${enPed ? ' y en el pedido actual' : ''}. Elimina o cambia esas líneas primero.</p>` }); return; }
      if (await confirmar('Eliminar producto', `Se elimina ${p.nombre}.`, 'Eliminar', true)) { guardarDoc('productos/' + p.id, null, 0); toast('Producto eliminado.', { txt: 'Deshacer', fn: () => guardarDoc('productos/' + p.id, sinId(p), 0) }); }
    });
  },
  renderProd() {
    const el = $('#pr-tab'); if (!el) return;
    const ps = App.base.productos; this.firmaP = ps.map(p => p.id + (p.empaque === 'auto' ? 'a' : 'm')).join('|');
    const inp = (p, k) => `<input type="number" min="0" step="any" inputmode="decimal" data-prod="${esc(p.id)}" data-k="${k}" value="${isNum(p[k]) ? p[k] : ''}" aria-label="${esc(k)} de ${esc(p.nombre)}">`;
    el.innerHTML = `<div class="scroll"><table class="tm edit"><thead><tr><th class="in">Producto</th><th class="in n">Precio del saco hoy</th><th class="in n">Kg por saco</th><th class="in n">Te paga TÍA hoy</th><th class="n">Último precio facturado</th><th></th><th class="in n">Mallas por gaveta (o kg si es granel)</th><th class="in n">Gramaje: kg por malla (1 si es granel)</th><th class="in">Empaque por unidad</th>
<th class="n">Costo total por unidad</th><th class="n">Ganancia por unidad</th><th>Resultado</th><th></th></tr></thead><tbody>
${ps.map(p => `<tr><td class="in"><input type="text" data-prod="${esc(p.id)}" data-k="nombre" value="${esc(p.nombre)}" aria-label="Nombre del producto" maxlength="60"></td>
<td class="in n" data-c="S${esc(p.id)}"></td><td class="in n" data-c="K${esc(p.id)}"></td><td class="in n" data-c="T${esc(p.id)}"></td><td class="n" data-c="U${esc(p.id)}"></td>
<td><button class="sm" data-precios="${esc(p.id)}" aria-label="Precios y gramaje de ${esc(p.nombre)}">Precios y gramaje<span data-c="C${esc(p.id)}"></span></button></td>
<td class="in">${inp(p, 'unidadesGaveta')}</td><td class="in n" data-c="W${esc(p.id)}"></td>
<td class="in"><select data-prod="${esc(p.id)}" data-k="emp" aria-label="Tipo de empaque"><option value="auto" ${p.empaque === 'auto' ? 'selected' : ''}>Malla + etiqueta (de Costos)</option><option value="man" ${p.empaque !== 'auto' ? 'selected' : ''}>Valor propio</option></select>${p.empaque !== 'auto' ? `<input type="number" min="0" step="any" data-prod="${esc(p.id)}" data-k="empv" value="${isNum(p.empaque) ? p.empaque : ''}" placeholder="Vacío" aria-label="Costo de empaque">` : ''}</td>
<td class="n" data-c="G${esc(p.id)}"></td><td class="n" data-c="H${esc(p.id)}"></td><td data-c="I${esc(p.id)}"></td><td><button class="sm dan" data-delp="${esc(p.id)}" aria-label="Eliminar ${esc(p.nombre)}">Eliminar</button></td></tr>`).join('')}</tbody></table></div>
`;
    this.a_productos();
  },
  a_productos() {
    const ps = App.base.productos;
    if (ps.map(p => p.id + (p.empaque === 'auto' ? 'a' : 'm')).join('|') !== this.firmaP && !$('#pr-tab').contains(document.activeElement)) return this.renderProd();
    $$('#pr-tab input[data-prod]').forEach(i => { if (i === document.activeElement) return; const p = ps.find(x => x.id === i.dataset.prod); if (!p) return; const k = i.dataset.k; const v = k === 'nombre' ? p.nombre : k === 'empv' ? p.empaque : p[k]; i.value = k === 'nombre' ? v : (isNum(v) ? v : ''); });
    const put = (k, id, v, html) => { const e = $(`[data-c="${k}${CSS.escape(id)}"]`); if (e) { if (html) e.innerHTML = v; else e.textContent = v; } };
    App.res.prodsHoy.forEach(p => {
      put('S', p.id, isNum(p.precioSaco) ? money(p.precioSaco) : 'Falta'); put('K', p.id, isNum(p.kgSaco) ? num(p.kgSaco, 1) : 'Falta'); put('T', p.id, money(p.precioTIA, 2, 'Falta')); put('W', p.id, num(p.pesoUnidad, 2, 'Falta'));
      const u = ultimoFacturado(p.id); put('U', p.id, u ? `${money(u.precio)} · ${fFecha(u.fecha)}` : '—');
      const orig = ps.find(x => x.id === p.id), nc = orig && orig.cambios ? orig.cambios.length : 0; put('C', p.id, nc ? ` (${nc})` : '');
    });
    App.res.calc.forEach(k => {
      put('G', k.id, money(k.G, 3, '')); put('H', k.id, money(k.H, 3, ''));
      put('I', k.id, badge(k.I) || '<span class="muted">Falta precio o kg del saco</span>', true);
    });
  },

  // ---------- Costos y parámetros
  m_costos(el) {
    const campo = (n, ruta, o = {}) => `<label class="f">${esc(n)}<input type="${o.tipo || 'number'}" ${o.tipo ? '' : 'min="0" step="any" inputmode="decimal"'} data-cfg="${ruta}" ${o.pct ? 'data-pct="1"' : ''}>${o.ayuda ? `<span class="ayuda">${esc(o.ayuda)}</span>` : ''}</label>`;
    const calc = (n, id, fx) => `<div class="calc-v"><span>${esc(n)}</span><b id="${id}"></b></div>`;
    el.innerHTML = `
<div class="g2">
 <div class="card"><h3>Parámetros generales</h3><div class="form2">
  ${campo('Retención en la fuente de TÍA (%)', 'params.retencion', { pct: 1 })}${campo('Lo que recuperas de la merma y lo que sobra (%)', 'params.recuperacion', { pct: 1 })}
  ${campo('Merma mínima de cada saco (%)', 'params.mermaMin', { pct: 1 })}${campo('Merma máxima de cada saco (%)', 'params.mermaMax', { pct: 1 })}</div></div>
 <div class="card"><h3>Viaje</h3><div class="form2">
  ${campo('Transporte por viaje ($)', 'costos.transporteViaje')}${campo('Mano de obra por entrega ($)', 'costos.manoObra')}${campo('Viajes al mes', 'costos.viajesMes')}</div>
  <div class="calcs">${calc('Gavetas del pedido', 'cc-B4', 'Costos!B4')}${calc('Costo de viaje por gaveta', 'cc-B6', 'Costos!B6')}</div></div>
</div>
<div class="card mt"><h3>Mallas y etiquetas</h3><div class="form">
  ${campo('Rollo de malla con IVA ($)', 'costos.rolloMalla')}${campo('Mallas que salen de un rollo', 'costos.mallasPorRollo', { ayuda: 'Mayor que 0' })}${campo('Envío de rollos por transporte ($)', 'costos.envioRollos')}${campo('Rollos de malla en cada envío', 'costos.rollosPorEnvio', { ayuda: 'Mayor que 0' })}
  ${campo('Rollo de etiquetas con IVA ($)', 'costos.rolloEtiquetas')}${campo('Etiquetas por rollo', 'costos.etiquetasPorRollo', { ayuda: 'Mayor que 0' })}${campo('Cada cuántos meses mandan los rollos de malla', 'costos.mesesRollosMalla', { ayuda: 'Mayor que 0' })}
  ${campo('Rollos de etiquetas que compran cada vez', 'costos.rollosEtiquetasCompra')}${campo('Cada cuántos meses compran etiquetas', 'costos.mesesEtiquetas')}</div>
  <div class="calcs">${calc('Costo por malla con etiqueta', 'cc-B15', 'Costos!B15')}${calc('Gasto en mallas y etiquetas al mes', 'cc-B19', 'Costos!B19')}</div></div>
<div class="g2 mt">
 <div class="card"><div class="th-bar"><h3>Inversión</h3><button class="sm" id="inv-add">Agregar rubro</button></div><div id="inv-l"></div>
  <div class="form2">${campo('Meses en los que quieres recuperarla', 'costos.mesesRecuperar')}</div>
  <div class="calcs">${calc('Total inversión', 'cc-B26', 'Costos!B26')}${calc('Inversión a recuperar cada mes', 'cc-B28', 'Costos!B28')}${calc('Inversión por gaveta', 'cc-B29', 'Costos!B29')}</div></div>
 <div class="card"><h3>Resumen y costo del producto</h3><p class="sub">Desde cuándo se cuentan los meses y las semanas en el Resumen</p><div class="form2">
  ${campo('Mes inicial del resumen', 'resumen.mesInicial', { tipo: 'month' })}${campo('Primera semana (lunes)', 'resumen.semanaInicial', { tipo: 'date' })}</div>
  <div class="calcs">${calc('Costo del producto (razón sobre lo facturado)', 'cc-B32', 'Costos!B32')}</div>
  <p class="nota">La razón de costo sale del detalle (notas de crédito) y se usa para estimar el costo de lo facturado sin detalle.</p></div>
</div>
<div class="card mt"><h3>Caja y deudas</h3><p class="sub">Saldos de hoy, para liquidez y solvencia (puedes dejarlos vacíos).</p><div class="form">
  ${campo('Saldo en caja y bancos ($)', 'caja.saldo')}${campo('Cuentas por pagar a proveedores ($)', 'caja.porPagar')}${campo('Otras deudas de corto plazo, como préstamos ($)', 'caja.deudas')}</div>
  <div class="calcs" id="cc-liq"></div></div>`;
    this.renderInv(); this.a_costos(true);
    el.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.cfg) { if (!puedeEditar()) return; const cfg = clon(configActual()); setRuta(cfg, t.dataset.cfg, valorInput(t)); guardarConfig(cfg, 600); return; }
      if (t.dataset.inv !== undefined) {
        if (!puedeEditar()) return;
        const cfg = clon(configActual()), it = cfg.costos.inversion.find(x => x.id === t.dataset.inv); if (!it) return;
        if (t.dataset.k === 'nombre') it.nombre = t.value; else it.valor = t.value === '' ? null : Number(t.value);
        guardarConfig(cfg, 600);
      }
    });
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-invdel]');
      if (b) { if (!puedeEditar()) return; const cfg = clon(configActual()); cfg.costos.inversion = cfg.costos.inversion.filter(x => x.id !== b.dataset.invdel); guardarConfig(cfg, 0); setTimeout(() => this.renderInv(), 0); }
    });
    $('#inv-add').onclick = () => { if (!puedeEditar()) return; const cfg = clon(configActual()); cfg.costos.inversion.push({ id: nuevoId('inv'), nombre: 'Nuevo rubro', valor: 0 }); guardarConfig(cfg, 0); setTimeout(() => this.renderInv(), 0); };
  },
  renderInv() {
    const el = $('#inv-l'); if (!el) return;
    const inv = App.base.costos.inversion || []; this.firmaI = inv.map(x => x.id).join('|');
    el.innerHTML = `<div class="inv">${inv.map(x => `<div class="inv-r"><input type="text" data-inv="${esc(x.id)}" data-k="nombre" value="${esc(x.nombre)}" aria-label="Rubro" maxlength="60"><input type="number" min="0" step="any" data-inv="${esc(x.id)}" data-k="valor" value="${isNum(x.valor) ? x.valor : ''}" aria-label="Valor de ${esc(x.nombre)}"><button class="sm dan" data-invdel="${esc(x.id)}" aria-label="Quitar ${esc(x.nombre)}">Quitar</button></div>`).join('')}</div>`;
  },
  a_costos(forzar) {
    const c = App.res.costos;
    if ((App.base.costos.inversion || []).map(x => x.id).join('|') !== this.firmaI && !$('#inv-l').contains(document.activeElement)) this.renderInv();
    $$('#dt [data-cfg]').forEach(i => {
      if (!forzar && i === document.activeElement) return;
      const v = getRuta(configActual(), i.dataset.cfg);
      i.value = i.type === 'month' ? (v ? String(v).slice(0, 7) : '') : i.type === 'date' ? (v || '') : i.dataset.pct ? mostrarPct(v) : (isNum(v) ? v : '');
      const lab = i.closest('label'); const malo = ['costos.mallasPorRollo', 'costos.rollosPorEnvio', 'costos.etiquetasPorRollo', 'costos.mesesRollosMalla'].includes(i.dataset.cfg) && !(v > 0);
      if (lab) lab.classList.toggle('mal', malo);
    });
    $$('#inv-l input').forEach(i => { if (i === document.activeElement) return; const it = (App.base.costos.inversion || []).find(x => x.id === i.dataset.inv); if (it) i.value = i.dataset.k === 'nombre' ? it.nombre : (isNum(it.valor) ? it.valor : ''); });
    const put = (id, v) => { const e = $('#' + id); if (e) e.textContent = v; };
    put('cc-B4', c.B4 === '' ? 'Sin pedido' : num(c.B4)); put('cc-B6', money(c.B6, 4)); put('cc-B15', money(c.B15, 4)); put('cc-B19', money(c.B19));
    put('cc-B26', money(c.B26)); put('cc-B28', money(c.B28)); put('cc-B29', money(c.B29, 4)); put('cc-B32', pct(c.B32, 2));
    const lq = Analisis.liquidez(App.base, App.res, Analisis.cobros(App.base, App.hoy)), cl = $('#cc-liq');
    if (cl) cl.innerHTML = lq.faltan ? '<p class="nota">Escribe al menos el saldo de caja y una deuda (puede ser 0) para ver los indicadores.</p>' :
      [['Por cobrar a TÍA (facturas por vencer)', money(lq.porCobrar)], ['Liquidez corriente', lq.corriente === null ? 'Sin deudas' : fmtN(lq.corriente, 2) + ' veces'], ['Capital de trabajo', money(lq.capitalTrabajo)], ['Solvencia (activos ÷ deudas)', lq.solvencia === null ? 'Sin deudas' : fmtN(lq.solvencia, 2) + ' veces'], ['Endeudamiento', pct(lq.endeudamiento)]].map(([n, v]) => `<div class="calc-v"><span>${esc(n)}</span><b>${esc(v)}</b></div>`).join('');
  }
});
function ultimoFacturado(pid) {
  let u = null;
  App.res.lineas.forEach(l => { if (l.src.producto === pid && isNum(l.src.precio) && typeof l.B === 'string' && l.B && (!u || l.B >= u.fecha)) u = { precio: l.src.precio, fecha: l.B }; });
  return u;
}
function abrirPrecios(pid) {
  const prod = () => App.base.productos.find(x => x.id === pid);
  const p0 = prod(); if (!p0) return;
  const historial = () => {
    const p = prod(); if (!p) return '';
    const cs = [...(p.cambios || [])].sort((a, b) => String(a.desde).localeCompare(String(b.desde)));
    const h = Motor.vigentes(p, Motor.dnum(App.hoy)), u = ultimoFacturado(pid);
    return `<p class="nota">Vigente hoy: saco ${esc(money(h.precioSaco, 2, 'sin dato'))} · ${esc(num(h.kgSaco, 1, 'sin dato'))} kg · gramaje ${esc(num(h.pesoUnidad, 3, 'sin dato'))} kg · TÍA paga ${esc(money(h.precioTIA, 2, 'sin dato'))}${u ? ` · Último precio facturado a TÍA: ${esc(money(u.precio))} (${esc(fFecha(u.fecha))})` : ''}</p>
<div class="scroll"><table class="tm"><thead><tr><th>Vigente desde</th><th class="n">Precio del saco</th><th class="n">Kg por saco</th><th class="n">Gramaje (kg por malla)</th><th class="n">Te paga TÍA</th><th></th></tr></thead><tbody>
<tr><td>Valores iniciales</td><td class="n">${esc(money(p.precioSaco, 2, 'vacío'))}</td><td class="n">${esc(num(p.kgSaco, 1, 'vacío'))}</td><td class="n">${esc(num(p.pesoUnidad, 3, 'vacío'))}</td><td class="n">${esc(money(p.precioTIA, 2, 'vacío'))}</td><td></td></tr>
${cs.map(c => `<tr><td>${esc(fFecha(c.desde))}</td><td class="n">${isNum(c.precioSaco) ? esc(money(c.precioSaco)) : 'igual'}</td><td class="n">${isNum(c.kgSaco) ? esc(num(c.kgSaco, 1)) : 'igual'}</td><td class="n">${isNum(c.pesoUnidad) ? esc(num(c.pesoUnidad, 3)) : 'igual'}</td><td class="n">${isNum(c.precioTIA) ? esc(money(c.precioTIA)) : 'igual'}</td><td><button class="sm dan" data-delc="${esc(c.id)}">Quitar</button></td></tr>`).join('')}</tbody></table></div>`;
  };
  modal({
    titulo: `Precios y gramaje de ${p0.nombre}`, ancho: '820px', botones: [{ txt: 'Cerrar', valor: null }],
    html: `<div id="pz-h">${historial()}</div>
<h3 class="mt">Registrar un cambio</h3><p class="nota">Deja vacío lo que no cambia. Las facturas desde esa fecha usan los nuevos valores.</p>
<div class="form"><label class="f">Vigente desde<input type="date" id="pz-d" value="${esc(App.hoy)}"></label><label class="f">Precio del saco ($)<input type="number" min="0" step="any" id="pz-s" placeholder="Igual"></label><label class="f">Kg por saco<input type="number" min="0" step="any" id="pz-k" placeholder="Igual"></label><label class="f">Gramaje: kg por malla<input type="number" min="0" step="any" id="pz-w" placeholder="Igual (ej. 0,65)"></label><label class="f">Te paga TÍA ($)<input type="number" min="0" step="any" id="pz-t" placeholder="Igual"></label></div>
<div class="acc"><button class="pri sm" id="pz-ok">Guardar cambio</button></div><p class="msg" id="pz-m" role="alert"></p>
<details class="mt"><summary>Corregir los valores iniciales</summary><p class="nota">Para completar datos que faltan (por ejemplo el precio del saco del tomate) o corregir un error. Rigen desde el inicio hasta el primer cambio registrado.</p>
<div class="form"><label class="f">Precio del saco ($)<input type="number" min="0" step="any" id="pi-s" value="${isNum(p0.precioSaco) ? p0.precioSaco : ''}"></label><label class="f">Kg por saco<input type="number" min="0" step="any" id="pi-k" value="${isNum(p0.kgSaco) ? p0.kgSaco : ''}"></label><label class="f">Gramaje: kg por malla<input type="number" min="0" step="any" id="pi-w" value="${isNum(p0.pesoUnidad) ? p0.pesoUnidad : ''}"></label><label class="f">Te paga TÍA ($)<input type="number" min="0" step="any" id="pi-t" value="${isNum(p0.precioTIA) ? p0.precioTIA : ''}"></label></div>
<div class="acc"><button class="sm" id="pi-ok">Guardar corrección</button></div></details>`
  });
  const dlg = $('.dlg'), msg = $('#pz-m', dlg);
  const val = id => { const v = $('#' + id, dlg).value; return v === '' ? null : Number(v); };
  const refrescar = () => { const h = $('#pz-h', dlg); if (h) h.innerHTML = historial(); };
  $('#pz-ok', dlg).onclick = () => {
    if (!puedeEditar()) return;
    const desde = $('#pz-d', dlg).value, c = { precioSaco: val('pz-s'), kgSaco: val('pz-k'), pesoUnidad: val('pz-w'), precioTIA: val('pz-t') };
    if (!desde) { msg.textContent = 'Indica desde qué fecha rige.'; return; }
    if (!Object.values(c).some(isNum)) { msg.textContent = 'Escribe al menos un valor nuevo.'; return; }
    if (Object.values(c).some(v => isNum(v) && v < 0) || (isNum(c.kgSaco) && c.kgSaco <= 0) || (isNum(c.pesoUnidad) && c.pesoUnidad <= 0)) { msg.textContent = 'Los valores deben ser positivos (kg y gramaje, mayores que 0).'; return; }
    const p = prod(), cs = clon(p.cambios || []), ex = cs.find(x => x.desde === desde);
    if (ex) Object.entries(c).forEach(([k, v]) => { if (isNum(v)) ex[k] = v; });
    else { const n = { id: nuevoId('c'), desde }; Object.entries(c).forEach(([k, v]) => { if (isNum(v)) n[k] = v; }); cs.push(n); }
    guardarDoc('productos/' + pid, { ...sinId(p), cambios: cs }, 0);
    ['pz-s', 'pz-k', 'pz-w', 'pz-t'].forEach(i => { $('#' + i, dlg).value = ''; });
    msg.textContent = ''; refrescar(); toast(`Cambio guardado desde ${fFecha(desde)}.`);
  };
  $('#pi-ok', dlg).onclick = () => {
    if (!puedeEditar()) return;
    const k = val('pi-k'), w = val('pi-w');
    if ((isNum(k) && k <= 0) || (isNum(w) && w <= 0)) { msg.textContent = 'Los kg por saco y el gramaje deben ser mayores que 0.'; return; }
    const p = prod(); guardarDoc('productos/' + pid, { ...sinId(p), precioSaco: val('pi-s'), kgSaco: k, pesoUnidad: w, precioTIA: val('pi-t') }, 0);
    refrescar(); toast('Valores iniciales corregidos.');
  };
  $('#pz-h', dlg).addEventListener('click', e => {
    const b = e.target.closest('[data-delc]'); if (!b || !puedeEditar()) return;
    const p = prod(); const cs = (p.cambios || []).filter(x => x.id !== b.dataset.delc);
    guardarDoc('productos/' + pid, { ...sinId(p), cambios: cs }, 0); refrescar();
    toast('Cambio de precio quitado.', { txt: 'Deshacer', fn: () => { guardarDoc('productos/' + pid, { ...sinId(prod()), cambios: p.cambios }, 0); refrescar(); } });
  });
}
/* =================== Modelo financiero =================== */
const TABS_MODELO = [['resumen', 'Resumen'], ['facturas', 'Facturas'], ['notas', 'Notas de crédito'], ['pedido', 'Pedido'], ['calculadora', 'Calculadora'], ['costos', 'Costos']];
vista('modelo', {
  titulo: 'Modelo financiero', sub: 'Todos los cálculos, al instante con tus datos',
  montar(el, sub) {
    this.tab = TABS_MODELO.some(t => t[0] === sub) ? sub : 'resumen';
    el.innerHTML = tabs('modelo', TABS_MODELO, this.tab) + leyendaTipos + '<div id="md"></div>';
  },
  actualizar() {
    const r = App.res, R = r.resumen, c = r.costos, d = App.base, el = $('#md');
    const T = {
      resumen: () => {
        const k = [['Facturado a TÍA', R.B3, 'money', 'Resumen!B3'], ['Te depositan (menos 1%)', R.C3, 'money', 'Resumen!C3'], ['Se dejó de vender (notas de crédito)', R.D3, 'money', 'Resumen!D3'], ['% del pedido que no se entregó', R.E3, 'pct', 'Resumen!E3'], ['Pedidos entregados', R.F3, 'int', 'Resumen!F3'], ['Utilidad promedio por pedido', R.G3, 'money', 'Resumen!G3'],
          ['Costo del producto (incluye lo que rechazaron)', R.B6, 'money', 'Resumen!B6'], ['Transporte y mano de obra', R.C6, 'money', 'Resumen!C6'], ['Mallas y etiquetas', R.D6, 'money', 'Resumen!D6'], [`Utilidad total (desde ${fMes(d.resumen.mesInicial)})`, R.E6, 'money', 'Resumen!E6'], ['Inversión por recuperar', R.F6, 'money', 'Resumen!F6'], ['De cada $1 depositado te queda', R.G6, 'pct', 'Resumen!G6']];
        return `<div class="kpis six">${k.map(([n, v, f, fx]) => tile(n, fmt(f, v) || '—', '', fx)).join('')}</div>
<h2 class="sec">Mes a mes</h2>${tablaM([{ t: 'Mes', k: 'B', f: 'mes', fx: 'Resumen!mes.B' }, { t: 'Facturado', k: 'C', f: 'money', n: 1, fx: 'Resumen!mes.C' }, { t: 'Se dejó de vender', k: 'D', f: 'money', n: 1, fx: 'Resumen!mes.D' }, { t: 'Pedidos', k: 'E', f: 'int', n: 1, fx: 'Resumen!mes.E' }, { t: 'Te depositan', k: 'F', f: 'money', n: 1, fx: 'Resumen!mes.F' }, { t: 'Transporte y mano de obra', k: 'G', f: 'money', n: 1, fx: 'Resumen!mes.G' }, { t: 'Costo del producto', k: 'H', f: 'money', n: 1, fx: 'Resumen!mes.H' }, { t: 'Mallas y etiquetas', k: 'I', f: 'money', n: 1, fx: 'Resumen!mes.I' }, { t: 'Ganancia', k: 'J', n: 1, fx: 'Resumen!mes.J', h: v => (typeof v === 'string' && v ? badge(v) : `<b class="${N0(v) < 0 ? 'down' : ''}">${esc(fmt('money', v))}</b>`) }], R.meses)}
<h2 class="sec">Por producto (facturas con detalle de nota de crédito)</h2>${tablaM([{ t: 'Producto', k: 'B' }, { t: 'Pedido por TÍA', k: 'C', f: 'money', n: 1, fx: 'Resumen!prod.C' }, { t: 'Facturado', k: 'D', f: 'money', n: 1, fx: 'Resumen!prod.D' }, { t: 'Dejaste de vender', k: 'E', f: 'money', n: 1, fx: 'Resumen!prod.E' }, { t: '% no entregado', k: 'F', f: 'pct', n: 1, fx: 'Resumen!prod.F' }, { t: 'Costo del producto', k: 'G', f: 'money', n: 1, fx: 'Resumen!prod.G' }, { t: 'Mallas y etiquetas', k: 'H', f: 'money', n: 1, fx: 'Resumen!prod.H' }, { t: 'Ganancia (antes de transporte)', k: 'I', n: 1, fx: 'Resumen!prod.I', h: v => (typeof v === 'string' && v ? badge(v) : esc(fmt('money', v))) }, { t: '% que te queda', k: 'J', f: 'pct', n: 1, fx: 'Resumen!prod.J' }], R.productos, { total: { ...R.productosTotal, _c: 'tot' } })}
<div class="g2"><div><h2 class="sec">Por motivo</h2>${tablaM([{ t: 'Motivo', k: 'B' }, { t: 'Dejaste de vender', k: 'C', f: 'money', n: 1, fx: 'Resumen!mot.C' }, { t: 'Veces', k: 'D', f: 'int', n: 1, fx: 'Resumen!mot.D' }], R.motivos)}</div>
<div><h2 class="sec">Semana a semana</h2>${tablaM([{ t: 'Semana (lunes)', k: 'B', f: 'fecha', fx: 'Resumen!sem.B' }, { t: 'Facturado', k: 'C', f: 'money', n: 1, fx: 'Resumen!sem.C' }, { t: 'Dejaste de vender', k: 'D', f: 'money', n: 1, fx: 'Resumen!sem.D' }, { t: 'Pedidos', k: 'E', f: 'int', n: 1, fx: 'Resumen!sem.E' }], R.semanas, { alta: true })}</div></div>`;
      },
      facturas: () => tablaM([{ t: 'N° Pedido', k: r2 => r2.src.pedido, f: 'int', in: 1 }, { t: 'Fecha emisión', k: r2 => r2.src.fecha, f: 'fecha', in: 1 }, { t: 'Factura', k: r2 => r2.src.factura, in: 1 }, { t: 'Valor factura', k: r2 => r2.src.valor, f: 'money', n: 1, in: 1 },
        { t: 'Total del pedido', k: r2 => (r2.primera ? r2.E : ''), f: 'money', n: 1, fx: 'Facturas!E' }, { t: 'Se dejó de vender', k: r2 => (r2.primera ? r2.F : ''), f: 'money', n: 1, fx: 'Facturas!F' }, { t: '% no entregado', k: r2 => (r2.primera ? r2.G : ''), f: 'pct', n: 1, fx: 'Facturas!G' },
        { t: 'Observación', k: r2 => r2.src.obs, in: 1 }, { t: 'Retención', k: r2 => (r2.primera ? r2.I : ''), f: 'money', n: 1, fx: 'Facturas!I' }, { t: 'Depositan', k: r2 => (r2.primera ? r2.J : ''), f: 'money', n: 1, fx: 'Facturas!J' }, { t: 'Fecha vencimiento', k: r2 => r2.src.vence, f: 'fecha', in: 1 },
        { t: 'Costo del producto', k: r2 => (r2.primera ? r2.L : ''), f: 'money', n: 1, fx: 'Facturas!L' }, { t: 'Transporte, mano de obra y mallas', k: r2 => (r2.primera ? r2.M : ''), f: 'money', n: 1, fx: 'Facturas!M' }, { t: 'Utilidad del pedido', k: r2 => (r2.primera ? r2.N : ''), f: 'money', n: 1, fx: 'Facturas!N' }],
        r.facturas.map((x, i, a) => ({ ...x, _c: i && a[i - 1].src.pedido !== x.src.pedido ? 'grp' : '' })), { alta: true }),
      notas: () => tablaM([{ t: 'Factura', k: x => x.src.factura, in: 1 }, { t: 'Fecha', k: 'B', f: 'fecha', fx: 'Notas de crédito!B' }, { t: 'Producto', k: x => nombreProd(x.src.producto), in: 1 }, { t: 'Motivo', k: x => x.src.motivo, in: 1 }, { t: 'Pedido (cantidad)', k: x => x.src.cantidad, f: 'dec2', n: 1, in: 1 }, { t: 'Faltante (cantidad)', k: x => x.src.faltante, f: 'dec2', n: 1, in: 1 }, { t: 'Precio', k: x => x.src.precio, f: 'money', n: 1, in: 1 },
        { t: 'Valor pedido', k: 'H', f: 'money', n: 1, fx: 'Notas de crédito!H' }, { t: 'Dejaste de vender ($)', k: 'I', f: 'money', n: 1, fx: 'Notas de crédito!I' }, { t: 'Facturado ($)', k: 'J', f: 'money', n: 1, fx: 'Notas de crédito!J' }, { t: 'N° Entrega', k: 'K', f: 'int', n: 1, fx: 'Notas de crédito!K' }, { t: 'Costo del producto', k: 'L', f: 'money', n: 1, fx: 'Notas de crédito!L' }], r.lineas, { alta: true }),
      pedido: () => {
        const p = r.pedido, it = [['Viajes para entregar este pedido', p.B1, 'int', null, 1], ['Gavetas en total', p.B2, 'int', 'Pedido!B2'], ['Costales que necesitas (de … a …)', p.B3, 'txt', 'Pedido!B3'], ['Te paga TÍA (ya menos la retención)', p.B4, 'money', 'Pedido!B4'], ['Costo del producto (sacos)', p.B5, 'money', 'Pedido!B5'], ['Mallas, fundas y etiquetas', p.B6, 'money', 'Pedido!B6'], ['Transporte y mano de obra', p.B7, 'money', 'Pedido!B7'], ['Parte de la inversión', p.B8, 'money', 'Pedido!B8'], ['Total gastos', p.B9, 'money', 'Pedido!B9'], ['GANANCIA DEL PEDIDO', p.B10, 'money', 'Pedido!B10'], ['Resultado', p.B11, 'res', 'Pedido!B11']];
        return `<div class="scroll"><table class="tm lista"><tbody>${it.map(([n, v, f, fx, entrada]) => `<tr><td>${esc(n)}</td><td class="n${entrada ? ' in' : ''}">${f === 'res' ? badge(v) : esc(fmt(f, v))}</td></tr>`).join('')}</tbody></table></div><p class="nota">Para cambiar cantidades o viajes ve a <a href="#pedido">Pedido</a>.</p>
${tablaM([{ t: 'Producto', k: 'A', fx: 'Pedido!A' }, { t: 'Cantidad que pide TÍA', k: 'B', f: 'int', n: 1, in: 1 }, { t: 'Gavetas', k: 'C', f: 'int', n: 1, fx: 'Pedido!C' }, { t: 'Costales con merma baja', k: 'D', f: 'int', n: 1, fx: 'Pedido!D' }, { t: 'Te paga TÍA', k: 'E', f: 'money', n: 1, fx: 'Pedido!E' }, { t: 'Costo producto', k: 'F', f: 'money', n: 1, fx: 'Pedido!F' }, { t: 'Empaque', k: 'G', f: 'money', n: 1, fx: 'Pedido!G' }, { t: 'Ganancia antes del viaje', k: 'H', n: 1, fx: 'Pedido!H', h: v => (typeof v === 'string' && v ? badge(v) : esc(fmt('money', v))) }, { t: 'Costales con merma alta', k: 'I', f: 'int', n: 1, fx: 'Pedido!I' }], p.rows)}`;
      },
      calculadora: () => `<div class="kpis four">${tile('Retención en la fuente de TÍA', pct(d.params.retencion, 1, ''))}${tile('Merma mínima / máxima', `${pct(d.params.mermaMin, 1, '')} / ${pct(d.params.mermaMax, 1, '')}`, `Promedio usado: ${pct(r.avgM)}`)}${tile('Lo que se recupera de la merma', pct(d.params.recuperacion, 1, ''))}${tile('Unidades del pedido para repartir el viaje', c.B4 === '' ? 'Sin pedido' : num(c.B4) + ' gavetas')}</div>
${tablaM([{ t: 'Producto', k: 'A', in: 1 }, { t: 'Precio del saco ($)', k: x => r.prodsHoy.find(p => p.id === x.id).precioSaco, f: 'money', n: 1, in: 1 }, { t: 'Kg por saco', k: x => r.prodsHoy.find(p => p.id === x.id).kgSaco, f: 'dec1', n: 1, in: 1 }, { t: 'Te paga TÍA', k: x => r.prodsHoy.find(p => p.id === x.id).precioTIA, f: 'money', n: 1, in: 1 }, { t: 'Mallas por gaveta', k: x => r.prodsHoy.find(p => p.id === x.id).unidadesGaveta, f: 'int', n: 1, in: 1 }, { t: 'Peso por malla (kg)', k: x => r.prodsHoy.find(p => p.id === x.id).pesoUnidad, f: 'dec2', n: 1, in: 1 },
        { t: 'Costo total por unidad', k: 'G', f: 'money3', n: 1, fx: 'Calculadora!G' }, { t: 'Ganancia por unidad', k: 'H', f: 'money', n: 1, fx: 'Calculadora!H' }, { t: 'Resultado', k: 'I', h: v => badge(v), fx: 'Calculadora!I' }, { t: 'Ganancia por saco', k: 'J', f: 'money', n: 1, fx: 'Calculadora!J' }, { t: 'Unidades por saco', k: 'K', f: 'int', n: 1, fx: 'Calculadora!K' }, { t: 'Costo producto', k: 'L', f: 'money3', n: 1, fx: 'Calculadora!L' }, { t: 'Costo empaque', k: 'M', f: 'money3', n: 1, fx: 'Calculadora!M' }, { t: 'Costo viaje', k: 'N', f: 'money3', n: 1, fx: 'Calculadora!N' }, { t: 'Costo inversión', k: 'O', f: 'money3', n: 1, fx: 'Calculadora!O' }], r.calc)}<p class="nota">Precios vigentes hoy (historial en <a href="#datos-productos">Ingreso de datos → Productos</a>).${r.costos.invRecuperada ? ' La inversión ya se recuperó: su costo por unidad es $0.' : ''}</p>`,
      costos: () => {
        const C = d.costos, f = [['VIAJE'], ['Transporte por viaje (ir a ver el producto y dejarlo en TÍA)', C.transporteViaje, 'money', 1], ['Mano de obra por entrega', C.manoObra, 'money', 1], ['Gavetas del pedido (sale solo de la pestaña Pedido)', c.B4, 'int', 0, 'Costos!B4'], ['Viajes al mes', C.viajesMes, 'int', 1], ['Costo de viaje por gaveta', c.B6, 'money', 0, 'Costos!B6'],
          ['MALLAS Y ETIQUETAS'], ['Rollo de malla (con IVA)', C.rolloMalla, 'money', 1], ['Mallas que salen de un rollo', C.mallasPorRollo, 'int', 1], ['Envío de rollos por transporte', C.envioRollos, 'money', 1], ['Rollos de malla que llegan en cada envío', C.rollosPorEnvio, 'int', 1], ['Rollo de etiquetas (con IVA)', C.rolloEtiquetas, 'money', 1], ['Etiquetas por rollo', C.etiquetasPorRollo, 'int', 1], ['Costo por malla con etiqueta', c.B15, 'money4', 0, 'Costos!B15'], ['Cada cuántos meses mandan los rollos de malla', C.mesesRollosMalla, 'dec1', 1], ['Rollos de etiquetas que compran cada vez', C.rollosEtiquetasCompra, 'int', 1], ['Cada cuántos meses compran etiquetas', C.mesesEtiquetas, 'dec1', 1], ['Gasto en mallas y etiquetas al mes', c.B19, 'money', 0, 'Costos!B19'],
          ['INVERSIÓN'], ...(C.inversion || []).map(x => [x.nombre, x.valor, 'money', 1]), ['Total inversión', c.B26, 'money', 0, 'Costos!B26'], ['Meses en los que quieres recuperarla', C.mesesRecuperar, 'int', 1], ['Inversión a recuperar cada mes', c.B28, 'money', 0, 'Costos!B28'], ['Inversión por gaveta', c.B29, 'money', 0, 'Costos!B29'],
          ['PRODUCTO'], ['Costo del producto (razón sobre lo facturado)', c.B32, 'pct', 0, 'Costos!B32']];
        return `<div class="scroll"><table class="tm lista"><tbody>${f.map(([n, v, t, entrada, fx]) => (v === undefined && !t ? `<tr class="cab"><td colspan="2">${esc(n)}</td></tr>` : `<tr><td>${esc(n)}</td><td class="n${entrada ? ' in' : ''}">${esc(t === 'pct' ? pct(v, 2, '') : fmt(t, v))}</td></tr>`)).join('')}</tbody></table></div><p class="nota">Para editar estos valores ve a <a href="#datos-costos">Ingreso de datos → Costos y parámetros</a>.</p>`;
      }
    };
    el.innerHTML = T[this.tab]();
  }
});
'use strict';
/* =================== Simulador =================== */
const PALANCAS = [
  { g: 'Ingresos', items: [
    { id: 'precioTIA', tipo: 'pct', n: 'Precio que paga TÍA', min: -30, max: 30, ayuda: 'Cambia los precios de los pedidos nuevos y lo facturado en el histórico.' },
    { id: 'volumen', tipo: 'pct', n: 'Volumen del pedido', min: -80, max: 150, ayuda: 'Cambia las cantidades del pedido actual. El histórico no cambia.' }] },
  { g: 'Costo del producto', items: [
    { id: 'precioSaco', tipo: 'pct', n: 'Precio del saco', min: -30, max: 30, ayuda: 'Afecta el pedido y el costo histórico.' },
    { id: 'mermaMin', tipo: 'pp', ruta: 'params.mermaMin', n: 'Merma mínima (%)' },
    { id: 'mermaMax', tipo: 'pp', ruta: 'params.mermaMax', n: 'Merma máxima (%)' },
    { id: 'recuperacion', tipo: 'pp', ruta: 'params.recuperacion', n: 'Lo que recuperas de la merma (%)' }] },
  { g: 'Operación', items: [
    { id: 'transporteViaje', tipo: 'abs', ruta: 'costos.transporteViaje', n: 'Transporte por viaje ($)' },
    { id: 'manoObra', tipo: 'abs', ruta: 'costos.manoObra', n: 'Mano de obra por entrega ($)' },
    { id: 'viajes', tipo: 'abs', ruta: 'pedido.viajes', n: 'Viajes para entregar el pedido' },
    { id: 'viajesMes', tipo: 'abs', ruta: 'costos.viajesMes', n: 'Viajes al mes' },
    { id: 'mallas', tipo: 'pct', n: 'Precio de mallas y etiquetas', min: -50, max: 100, ayuda: 'Rollos de malla, envío y etiquetas.' }] },
  { g: 'Retención e inversión', items: [
    { id: 'retencion', tipo: 'pp', ruta: 'params.retencion', n: 'Retención de TÍA (%)' },
    { id: 'inversion', tipo: 'pct', n: 'Monto de la inversión', min: -50, max: 100 },
    { id: 'mesesRecuperar', tipo: 'abs', ruta: 'costos.mesesRecuperar', n: 'Meses para recuperar la inversión' }] }
];
const PRESETS = [
  { n: 'TÍA paga 5% menos', e: { palancas: { precioTIA: -5 } } },
  { n: 'El saco sube 10%', e: { palancas: { precioSaco: 10 } } },
  { n: 'Merma alta (15% a 20%)', e: { valores: { params: { mermaMin: 0.15, mermaMax: 0.2 } } } },
  { n: 'Pedido 20% más grande', e: { palancas: { volumen: 20 } } }
];
function normalizarEsc(e) { const v = Analisis.vacio(); const o = clon(e || {}); return { palancas: { ...v.palancas, ...(o.palancas || {}) }, valores: { params: {}, costos: {}, pedido: {}, productos: {}, ...(o.valores || {}) } }; }
const Sim = (() => { const g = leerLocal('sim', null) || {}; return { esc: normalizarEsc(g.esc), id: g.id || null, nombre: g.nombre || '', metrica: g.metrica || 'gananciaPedido', paso: g.paso || 10 }; })();
const guardarSim = () => guardarLocal('sim', Sim);
function describirEsc(e) {
  const out = [], pl = (e && e.palancas) || {}, v = (e && e.valores) || {};
  const PN = { precioTIA: 'Precio TÍA', volumen: 'Volumen del pedido', precioSaco: 'Precio del saco', mallas: 'Mallas y etiquetas', inversion: 'Inversión' };
  Object.keys(PN).forEach(k => { if (pl[k]) out.push(`${PN[k]} ${pl[k] > 0 ? '+' : ''}${fmtN(pl[k], 0)}%`); });
  const VN = { 'params.retencion': ['Retención', 'pp'], 'params.mermaMin': ['Merma mínima', 'pp'], 'params.mermaMax': ['Merma máxima', 'pp'], 'params.recuperacion': ['Recuperación de merma', 'pp'], 'costos.transporteViaje': ['Transporte', 'money'], 'costos.manoObra': ['Mano de obra', 'money'], 'costos.viajesMes': ['Viajes al mes', 'num'], 'costos.mesesRecuperar': ['Meses para recuperar', 'num'], 'pedido.viajes': ['Viajes por pedido', 'num'] };
  Object.entries(VN).forEach(([ruta, [n, f]]) => { const x = getRuta(v, ruta); if (isNum(x)) out.push(`${n} ${f === 'pp' ? pct(x) : f === 'money' ? money(x) : num(x, 2)}`); });
  Object.entries(v.productos || {}).forEach(([id, o]) => { if (!o) return; const nm = nombreProd(id); if (isNum(o.precioTIA)) out.push(`${nm}: TÍA paga ${money(o.precioTIA)}`); if (isNum(o.precioSaco)) out.push(`${nm}: saco ${money(o.precioSaco)}`); if (isNum(o.cantidad)) out.push(`${nm}: ${num(o.cantidad)} unidades`); });
  return out;
}
vista('simulador', {
  titulo: 'Simulador', sub: 'Mueve una variable y mira al instante cómo cambian el pedido, el mes y tu histórico',
  montar(el) {
    el.innerHTML = `
<div class="card simbar">
  <div class="presets">${PRESETS.map((p, i) => `<button class="sm chip" data-pre="${i}">${esc(p.n)}</button>`).join('')}<button class="sm" id="sm-reset">Restablecer valores</button></div>
  <p class="nota" id="sm-desc"></p>
</div>
<div class="simgrid mt">
  <aside class="card levs" id="sm-levs" aria-label="Variables de la simulación"></aside>
  <div class="simres">
    <div class="cmpgrid" id="sm-cmp"></div>
    <div class="card mt"><h3>Ganancia por unidad: actual y simulada</h3><p class="sub">Calculadora, con viaje e inversión repartidos en el pedido.</p><div class="ch"><canvas id="sm-uni" role="img" aria-label="Ganancia por unidad"></canvas></div><div id="sm-uni-t"></div></div>
    <div class="card mt"><h3>El pedido simulado</h3><div class="ch"><canvas id="sm-cas" role="img" aria-label="Cascada del pedido simulado"></canvas></div><div id="sm-cas-t"></div></div>
  </div>
</div>
<h2 class="sec">Análisis de sensibilidad</h2>
<div class="card"><div class="th-bar"><h3 id="sm-tor-h">Qué variable pesa más</h3>
  <select id="sm-met" aria-label="Resultado a analizar">${Object.entries(Analisis.METRICAS).map(([k, m]) => `<option value="${k}">${esc(m.n)}</option>`).join('')}</select>
  <select id="sm-paso" aria-label="Tamaño del cambio">${[5, 10, 20].map(x => `<option value="${x}">±${x}%</option>`).join('')}</select></div>
  <p class="sub" id="sm-tor-s"></p><div class="ch t"><canvas id="sm-tor" role="img" aria-label="Análisis de sensibilidad"></canvas></div><div id="sm-tor-t"></div></div>
<h2 class="sec">Punto de equilibrio</h2>
<div class="g2"><div class="card"><h3>Del pedido</h3><div id="sm-eq"></div><div class="ch s"><canvas id="sm-cur" role="img" aria-label="Ganancia según el volumen"></canvas></div><div id="sm-cur-t"></div></div>
<div class="card"><h3>Por producto</h3><p class="sub">Precio mínimo que debe pagar TÍA y precio máximo del saco para no perder por unidad (Calculadora).</p><div id="sm-eqp"></div></div></div>`;
    this.controles();
    $('#sm-met').value = Sim.metrica; $('#sm-paso').value = String(Sim.paso);
    el.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.pal) { Sim.esc.palancas[t.dataset.pal] = Number(t.value); const o = $('#so-' + t.dataset.pal); if (o) o.textContent = signoPct(Number(t.value)); }
      else if (t.dataset.val) setRuta(Sim.esc.valores, t.dataset.val, t.value === '' ? undefined : (t.dataset.pct ? Number(t.value) / 100 : Number(t.value)));
      else if (t.dataset.pp) { const o = Sim.esc.valores.productos[t.dataset.pp] || (Sim.esc.valores.productos[t.dataset.pp] = {}); if (t.value === '') delete o[t.dataset.k]; else o[t.dataset.k] = Number(t.value); }
      else if (t.id === 'sm-met' || t.id === 'sm-paso') { Sim.metrica = $('#sm-met').value; Sim.paso = Number($('#sm-paso').value); guardarSim(); this.pesado(); return; }
      else return;
      guardarSim(); this.actualizar();
    });
    $('#sm-reset').onclick = () => { Sim.esc = normalizarEsc(); Sim.id = null; Sim.nombre = ''; guardarSim(); this.controles(); this.actualizar(); toast('Valores restablecidos.'); };
    $$('[data-pre]').forEach(b => { b.onclick = () => { const p = PRESETS[+b.dataset.pre]; Sim.esc = normalizarEsc(p.e); Sim.id = null; Sim.nombre = p.n; guardarSim(); this.controles(); this.actualizar(); }; });
  },
  controles() {
    const b = App.base, ctrl = it => {
      if (it.tipo === 'pct') return `<div class="lev"><div class="lev-h"><label for="sl-${it.id}">${esc(it.n)}</label><output id="so-${it.id}"></output></div><input type="range" id="sl-${it.id}" min="${it.min}" max="${it.max}" step="1" data-pal="${it.id}">${it.ayuda ? `<p class="ayuda">${esc(it.ayuda)}</p>` : ''}</div>`;
      const bv = getRuta(b, it.ruta), ph = it.tipo === 'pp' ? mostrarPct(bv) : (isNum(bv) ? String(bv) : '');
      return `<label class="f lev">${esc(it.n)}<input type="number" step="any" min="0" inputmode="decimal" id="sv-${it.id}" data-val="${it.ruta}" ${it.tipo === 'pp' ? 'data-pct="1"' : ''} placeholder="${esc(ph)}"><span class="ayuda">Actual: ${esc(it.tipo === 'pp' ? pct(bv) : it.ruta.includes('transporte') || it.ruta.includes('manoObra') ? money(bv) : num(bv, 2))}</span></label>`;
    };
    $('#sm-levs').innerHTML = `<h3>Variables</h3><p class="sub">Vacío = tu valor actual.</p>` + PALANCAS.map(g => `<fieldset><legend>${esc(g.g)}</legend>${g.items.map(ctrl).join('')}</fieldset>`).join('') +
      `<details class="det"><summary>Producto por producto</summary><div class="scroll"><table class="tm mini-in"><thead><tr><th>Producto</th><th class="n">TÍA paga</th><th class="n">Saco</th><th class="n">Cantidad</th></tr></thead><tbody>${App.res.prodsHoy.map(p => `<tr><td>${esc(p.nombre)}</td>${['precioTIA', 'precioSaco', 'cantidad'].map(k => { const bv = k === 'cantidad' ? b.pedido.cantidades[p.id] : p[k]; return `<td><input type="number" step="any" min="0" inputmode="decimal" data-pp="${esc(p.id)}" data-k="${k}" placeholder="${isNum(bv) ? bv : ''}" aria-label="${esc(k)} de ${esc(p.nombre)}"></td>`; }).join('')}</tr>`).join('')}</tbody></table></div><p class="ayuda">Un precio escrito aquí reemplaza el de todas las fechas.</p></details>`;
    PALANCAS.forEach(g => g.items.forEach(it => {
      if (it.tipo === 'pct') { const s = $('#sl-' + it.id); s.value = Sim.esc.palancas[it.id] || 0; $('#so-' + it.id).textContent = signoPct(Sim.esc.palancas[it.id] || 0); }
      else { const v = getRuta(Sim.esc.valores, it.ruta); $('#sv-' + it.id).value = isNum(v) ? (it.tipo === 'pp' ? mostrarPct(v) : v) : ''; }
    }));
    $$('[data-pp]').forEach(i => { const o = Sim.esc.valores.productos[i.dataset.pp]; i.value = o && isNum(o[i.dataset.k]) ? o[i.dataset.k] : ''; });
  },
  actualizar() {
    const base = App.base, dE = Analisis.aplicar(base, Sim.esc);
    const rB = App.res, rE = Motor.calcular(dE, optsCalc());
    this.dE = dE; this.rE = rE;
    const iB = Analisis.indicadores(rB, base), iE = Analisis.indicadores(rE, dE);
    const cambios = describirEsc(Sim.esc);
    $('#sm-desc').textContent = cambios.length ? cambios.join(' · ') : '';
    const KP = ['gananciaPedido', 'margenPedido', 'gananciaMensual', 'utilidadHistorica', 'margenHistorico', 'costoProductoHist'];
    $('#sm-cmp').innerHTML = KP.map(k => {
      const def = Analisis.KPIS.find(x => x.k === k), a = iB[k], b = iE[k], f = def.f === 'pct' ? (x => pct(x)) : (x => money(x));
      const dl = isNum(a) && isNum(b) ? b - a : null, igual = dl === null || Math.abs(dl) < 1e-9, cls = igual ? '' : ((dl > 0) === def.up ? 'up' : 'down');
      const dt = dl === null ? '' : igual ? 'Sin cambio' : (def.f === 'pct' ? `${dl > 0 ? '+' : ''}${fmtN(dl * 100, 1)} puntos` : `${dl > 0 ? '+' : ''}${money(dl)}`);
      return `<div class="cmp"><span>${esc(def.n)}</span><b>${esc(f(b))}</b><small>Actual: ${esc(f(a))}</small><em class="${cls}">${esc(dt)}</em>${k === 'gananciaPedido' ? `<div>${badge(iE.resultadoPedido)}</div>` : ''}</div>`;
    }).join('');
    const ps = rE.calc;
    grafico('sm-uni', P => ({ type: 'bar', data: { labels: ps.map(x => x.A), datasets: [barra('Actual', rB.calc.map(x => (isNum(x.H) ? x.H : null)), P.neutro), barra('Simulado', ps.map(x => (isNum(x.H) ? x.H : null)), P.s[0])] }, options: { ...opc(P, { horizontal: true }), plugins: { ...opc(P, { horizontal: true }).plugins, tooltip: { ...opc(P).plugins.tooltip, callbacks: { label: c => ` ${money(c.parsed.x, 3)}  ·  ${c.dataset.label}` } } } } }));
    $('#sm-uni-t').innerHTML = tablaDatos(ps.map(x => x.A), [{ n: 'Actual', d: rB.calc.map(x => x.H), f: v => money(v, 3, '') }, { n: 'Simulado', d: ps.map(x => x.H), f: v => money(v, 3, '') }]);
    const p = rE.pedido;
    grafico('sm-cas', P => G.cascada(P, p));
    $('#sm-cas-t').innerHTML = tablaDatos(['Te paga TÍA', 'Costo del producto', 'Empaque', 'Transporte y mano de obra', 'Parte de la inversión', 'Ganancia del pedido'], [{ n: 'Simulado', d: [p.B4, -p.B5, -p.B6, -p.B7, -p.B8, p.B10] }, { n: 'Actual', d: [rB.pedido.B4, -rB.pedido.B5, -rB.pedido.B6, -rB.pedido.B7, -rB.pedido.B8, rB.pedido.B10] }]);
    this.pesado();
  },
  pesado() {
    clearTimeout(this.tP);
    this.tP = setTimeout(() => {
      const dE = this.dE || App.base, rE = this.rE || App.res, paso = Sim.paso / 100, met = Analisis.METRICAS[Sim.metrica];
      const s = Analisis.sensibilidad(dE, Sim.metrica, paso, optsCalc());
      $('#sm-tor-h').textContent = `Qué variable pesa más en: ${met.n}`;
      $('#sm-tor-s').textContent = '';
      grafico('sm-tor', P => G.tornado(P, s, Sim.paso));
      $('#sm-tor-t').innerHTML = tablaDatos(s.filas.map(f => f.n), [{ n: `Baja ${Sim.paso}%`, d: s.filas.map(f => f.bajo), f: v => signo(v) }, { n: `Sube ${Sim.paso}%`, d: s.filas.map(f => f.alto), f: v => signo(v) }]);
      const eq = Analisis.equilibrio(dE, optsCalc());
      if (!eq) { $('#sm-eq').innerHTML = '<p class="muted">El pedido simulado no tiene cantidades.</p>'; grafico('sm-cur', P => ({ type: 'line', data: { labels: [], datasets: [] }, options: opc(P) })); $('#sm-cur-t').innerHTML = ''; }
      else {
        $('#sm-eq').innerHTML = `<ul class="eq"><li><b>${esc(money(eq.ganancia))}</b><span>es la ganancia del pedido simulado.</span></li>
<li><b>${eq.kMin === null ? 'Más de 4 veces' : esc(pct(eq.kMin, 0))}</b><span>${eq.kMin === null ? 'el volumen y aún perderías.' : `del volumen es el mínimo para no perder (≈ ${esc(num(eq.gavMin))} gavetas).`}</span></li>
<li><b>${esc(pct(Math.abs(eq.precio)))}</b><span>${eq.ganancia >= 0 ? 'menos en el precio de TÍA y llegarías a $0.' : 'más tendría que pagar TÍA para llegar a $0.'}</span></li>
<li><b>${eq.saco === null ? '—' : esc(pct(Math.abs(eq.saco)))}</b><span>${eq.ganancia >= 0 ? 'puede subir el saco antes de perder.' : 'tendría que bajar el saco para no perder.'}</span></li></ul>`;
        grafico('sm-cur', P => G.curva(P, eq));
        $('#sm-cur-t').innerHTML = tablaDatos(eq.curva.map(x => pct(x.k, 0) + ' del pedido'), [{ n: 'Ganancia', d: eq.curva.map(x => x.g) }]);
      }
      const ep = Analisis.equilibrioProductos(rE, { ...dE, productos: rE.prodsHoy });
      $('#sm-eqp').innerHTML = tablaM([{ t: 'Producto', k: 'nombre' }, { t: 'TÍA paga', k: 'precio', f: 'money', n: 1 }, { t: 'Precio mínimo para no perder', k: 'precioMin', n: 1, h: (v, r2) => (isNum(v) ? `<span class="${isNum(r2.precio) && r2.precio < v ? 'down' : ''}">${esc(money(v, 3))}</span>` : '<span class="muted">falta el saco</span>') }, { t: 'Precio del saco', k: 'saco', f: 'money', n: 1 }, { t: 'Saco máximo para no perder', k: 'sacoMax', n: 1, h: (v, r2) => (isNum(v) ? `<span class="${isNum(r2.saco) && r2.saco > v ? 'down' : ''}">${esc(money(v))}</span>` : '') }, { t: 'Ganancia por unidad', k: 'ganancia', n: 1, h: v => (isNum(v) ? `<span class="${v < 0 ? 'down' : ''}">${esc(money(v, 3))}</span>` : '') }], ep) + '<p class="nota">En rojo: el precio actual ya está por debajo del mínimo (o el saco por encima del máximo).</p>';
    }, 220);
  }
});
const signoPct = v => `${v > 0 ? '+' : ''}${fmtN(v, 0)}%`;

/* =================== Proyecciones y cobros =================== */
const Proy = Object.assign({ meses: 12, crecVol: 0, crecPrecio: 0, crecSaco: 0 }, leerLocal('proy', {}));
vista('proyecciones', {
  titulo: 'Proyecciones y cobros', sub: 'Lo que viene, con los supuestos de tu modelo, y lo que TÍA te debe pagar',
  montar(el) {
    el.innerHTML = `
<div class="card"><h3>Supuestos de la proyección</h3><div class="form">
  <label class="f">Meses a proyectar<select id="pr-m">${[6, 12, 18, 24].map(x => `<option value="${x}">${x} meses</option>`).join('')}</select></label>
  <label class="f">Crecimiento del volumen por mes (%)<input id="pr-v" type="number" step="0.5" inputmode="decimal"></label>
  <label class="f">Cambio del precio de TÍA por mes (%)<input id="pr-p" type="number" step="0.1" inputmode="decimal"></label>
  <label class="f">Cambio del precio del saco por mes (%)<input id="pr-s" type="number" step="0.1" inputmode="decimal"></label></div>
</div>
<div class="kpis mt" id="pr-k"></div>
<div class="card mt"><h3>Ganancia por mes: real y proyectada</h3><div class="ch"><canvas id="pr-g" role="img" aria-label="Ganancia real y proyectada"></canvas></div><div id="pr-g-t"></div></div>
<div class="g2 mt"><div class="card"><h3>Ganancia acumulada proyectada</h3><div class="ch s"><canvas id="pr-a" role="img" aria-label="Ganancia acumulada"></canvas></div></div>
<div class="card"><h3>Proyección mes a mes</h3><div id="pr-t"></div></div></div>
<h2 class="sec">Cobros y flujo de caja</h2>
<div class="g2"><div class="card"><h3>Lo que TÍA debe depositarte, por semana de vencimiento</h3><p class="sub" id="pr-c-s"></p><div class="ch s"><canvas id="pr-c" role="img" aria-label="Cobros por semana"></canvas></div><div id="pr-c-t"></div></div>
<div class="card"><h3>Flujo real mes a mes</h3><p class="sub">Del Resumen: lo depositado menos los gastos de cada mes.</p><div id="pr-f"></div></div></div>`;
    const sync = () => { $('#pr-m').value = String(Proy.meses); $('#pr-v').value = Proy.crecVol || ''; $('#pr-p').value = Proy.crecPrecio || ''; $('#pr-s').value = Proy.crecSaco || ''; };
    sync();
    el.addEventListener('input', e => {
      if (!e.target.closest('.form')) return;
      Proy.meses = Number($('#pr-m').value); Proy.crecVol = Number($('#pr-v').value) || 0; Proy.crecPrecio = Number($('#pr-p').value) || 0; Proy.crecSaco = Number($('#pr-s').value) || 0;
      guardarLocal('proy', Proy); this.actualizar();
    });
  },
  actualizar() {
    const d = App.base;
    const f = Analisis.proyectar(d, Proy, optsCalc()), R = App.res.resumen, u = f[f.length - 1] || {};
    const tot = k => f.reduce((t, x) => t + x[k], 0);
    $('#pr-k').innerHTML = [tile(`Ganancia en ${f.length} meses`, money(u.acum), 'Después de la parte de inversión del Pedido'), tile('Antes de inversión', money(u.acumAntes), 'Misma base que la ganancia del Resumen'),
      tile('Promedio por mes', money(f.length ? u.acum / f.length : null), `${num(f[0] && f[0].pedidos, 1)} pedidos al mes`), tile('Te pagaría TÍA', money(tot('ingreso')), 'Ya menos la retención'), tile('Ganancia real promedio por mes', money(promReal(R)), 'Meses completos del Resumen')].join('');
    const etH = R.meses.map(m => fMesC(m.B)), etP = f.map(x => fMesC(x.mes));
    grafico('pr-g', P => ({ type: 'bar', data: { labels: etH.concat(etP), datasets: [barra('Real', R.meses.map(m => (isNum(m.J) ? m.J : null)).concat(f.map(() => null)), P.s[0], { grouped: false }), barra('Proyectada', R.meses.map(() => null).concat(f.map(x => x.antes)), P.s[2], { grouped: false })] }, options: opc(P) }));
    $('#pr-g-t').innerHTML = tablaDatos(R.meses.map(m => fMes(m.B)).concat(f.map(x => fMes(x.mes))), [{ n: 'Real', d: R.meses.map(m => m.J).concat(f.map(() => '')), f: v => money(v, 2, '') }, { n: 'Proyectada (antes de inversión)', d: R.meses.map(() => '').concat(f.map(x => x.antes)), f: v => money(v, 2, '') }]);
    grafico('pr-a', P => ({ type: 'line', data: { labels: etP, datasets: [linea('Después de inversión', f.map(x => x.acum), P.s[0]), linea('Antes de inversión', f.map(x => x.acumAntes), P.s[2])] }, options: opc(P) }));
    $('#pr-t').innerHTML = tablaM([{ t: 'Mes', k: 'mes', f: 'mes' }, { t: 'Pedidos', k: 'pedidos', f: 'dec1', n: 1 }, { t: 'Te paga TÍA', k: 'ingreso', f: 'money', n: 1 }, { t: 'Producto', k: 'producto', f: 'money', n: 1 }, { t: 'Empaque', k: 'empaque', f: 'money', n: 1 }, { t: 'Transporte', k: 'transporte', f: 'money', n: 1 }, { t: 'Inversión', k: 'inversion', f: 'money', n: 1 }, { t: 'Ganancia', k: 'ganancia', f: 'money', n: 1 }, { t: 'Acumulada', k: 'acum', f: 'money', n: 1 }], f, { alta: true });
    const cob = Analisis.cobros(App.base, App.hoy);
    $('#pr-c-s').textContent = `Por cobrar: ${money(cob.total)}`;
    grafico('pr-c', P => G.cobros(P, cob));
    $('#pr-c-t').innerHTML = cob.porCobrar.length ? tablaM([{ t: 'Vence', k: 'vence', f: 'fecha' }, { t: 'Factura', k: 'factura' }, { t: 'Pedido', k: 'pedido', f: 'int' }, { t: 'Neto a cobrar', k: 'neto', f: 'money', n: 1 }], cob.porCobrar) : tablaDatos(cob.semanas.map(w => 'Semana del ' + fFecha(w.desde)), [{ n: 'Neto', d: cob.semanas.map(w => w.monto) }]);
    let ac = 0;
    const fl = R.meses.map(m => { const eg = isNum(m.H) ? m.G + m.H + m.I : null; ac += isNum(m.J) ? m.J : 0; return { mes: m.B, dep: m.F, eg, gan: m.J, ac, rec: Math.max(0, App.res.costos.B26 - Math.max(0, ac)) }; });
    $('#pr-f').innerHTML = tablaM([{ t: 'Mes', k: 'mes', f: 'mes' }, { t: 'Te depositan', k: 'dep', f: 'money', n: 1 }, { t: 'Gastos', k: 'eg', f: 'money', n: 1 }, { t: 'Ganancia', k: 'gan', f: 'money', n: 1 }, { t: 'Acumulada', k: 'ac', f: 'money', n: 1 }, { t: 'Inversión por recuperar', k: 'rec', f: 'money', n: 1 }], fl);
  }
});
function promReal(R) { const mh = App.hoy.slice(0, 7), c = R.meses.filter(m => m.B.slice(0, 7) < mh && isNum(m.J)); return c.length ? c.reduce((t, m) => t + m.J, 0) / c.length : null; }

/* =================== Cotizador: precio a ofertar =================== */
const Coti = Object.assign({ pid: '', margen: null, ov: {} }, leerLocal('coti', {}));
function cotizar(pid, ov, margen) {
  const d = clon(App.base), p = d.productos.find(x => x.id === pid);
  if (!p) return null;
  [['pesoUnidad', ov.peso], ['precioSaco', ov.saco], ['kgSaco', ov.kg]].forEach(([k, v]) => { if (isNum(v)) Analisis.fijar(p, k, v); });
  if (isNum(ov.mallas) && ov.mallas > 0) p.unidadesGaveta = ov.mallas;
  const r = Motor.calcular(d, optsCalc({ soloPedido: true, invRecuperada: App.res.costos.invRecuperada }));
  const k = r.calc.find(x => x.id === pid), ph = r.prodsHoy.find(x => x.id === pid), ret = isNum(d.params.retencion) ? d.params.retencion : 0;
  const o = { k, ph, ret, G: k.G };
  if (!isNum(k.G)) return o;
  o.minimo = k.G / (1 - ret);
  o.gan = x => x * (1 - ret) - k.G;
  o.margenA = x => (isNum(x) && x > 0 ? o.gan(x) / (x * (1 - ret)) : null);
  o.oferta = isNum(margen) && margen < 1 ? k.G / ((1 - ret) * (1 - margen)) : null;
  return o;
}
vista('cotizador', {
  titulo: 'Cotizador: precio a ofertar', sub: 'Cambia el gramaje o los costos y mira qué precio deberías ofertar a TÍA',
  montar(el) {
    el.innerHTML = `
<div class="pedgrid">
  <div class="card"><h3>Datos para cotizar</h3><p class="sub">Parten de los valores vigentes hoy. Cambiarlos aquí no modifica tu modelo hasta que los registres abajo.</p>
    <div class="form1">
      <label class="f">Producto<select id="ct-p"></select></label>
      <label class="f">Gramaje: kg por malla<input id="ct-w" type="number" min="0" step="0.01" inputmode="decimal"><span class="ayuda" id="ct-w-a"></span></label>
      <label class="f">Precio del saco ($)<input id="ct-s" type="number" min="0" step="0.01" inputmode="decimal"><span class="ayuda" id="ct-s-a"></span></label>
      <label class="f">Kg por saco<input id="ct-k" type="number" min="0" step="0.1" inputmode="decimal"><span class="ayuda" id="ct-k-a"></span></label>
      <label class="f">Mallas por gaveta<input id="ct-e" type="number" min="1" step="1" inputmode="numeric"><span class="ayuda" id="ct-e-a"></span></label>
      <label class="f">Margen que quieres ganar (%)<input id="ct-m" type="number" min="0" max="90" step="0.5" inputmode="decimal"><span class="ayuda" id="ct-m-a"></span></label>
    </div>
    <div class="acc"><button class="sm" id="ct-reset">Volver a los valores de hoy</button></div></div>
  <div class="fld res" id="ct-res"></div>
</div>
<div class="g2 mt">
  <div class="card"><h3>Costo por malla</h3><p class="sub">Mismas fórmulas de la Calculadora (columnas L, M, N y O).</p><div id="ct-cost"></div></div>
  <div class="card"><h3>Qué ofertar según el gramaje</h3><p class="sub" id="ct-tab-s"></p><div id="ct-tab"></div></div>
</div>
<div class="card mt"><h3>Todos los productos con el mismo margen</h3><p class="sub">Con el gramaje y los precios vigentes hoy.</p><div id="ct-all"></div></div>
<div class="card mt"><h3>Registrar en el modelo</h3><p class="sub">Cuando TÍA acepte, guarda el nuevo gramaje y el precio desde una fecha: el pedido, la calculadora y el historial quedan al día.</p>
  <div class="form"><label class="f">Vigente desde<input type="date" id="ct-d"></label><label class="f">Precio que paga TÍA ($)<input type="number" min="0" step="0.001" id="ct-t" inputmode="decimal"><span class="ayuda">Por defecto, el precio a ofertar.</span></label></div>
  <div class="chks"><label class="chk"><input type="checkbox" id="ct-cw" checked> Gramaje</label><label class="chk"><input type="checkbox" id="ct-ct" checked> Precio que paga TÍA</label><label class="chk"><input type="checkbox" id="ct-cs"> Precio del saco</label><label class="chk"><input type="checkbox" id="ct-ck"> Kg por saco</label><label class="chk"><input type="checkbox" id="ct-ce"> Mallas por gaveta</label></div>
  <div class="acc"><button class="pri" id="ct-save">Registrar cambio</button></div><p class="msg" id="ct-msg" role="alert"></p></div>`;
    this.opciones();
    $('#ct-d').value = App.hoy;
    el.addEventListener('input', e => {
      const t = e.target;
      if (t.id === 'ct-p') { Coti.pid = t.value; Coti.ov = {}; Coti.margen = null; this.llenar(); }
      else if (['ct-w', 'ct-s', 'ct-k', 'ct-e'].includes(t.id)) { const k = { 'ct-w': 'peso', 'ct-s': 'saco', 'ct-k': 'kg', 'ct-e': 'mallas' }[t.id]; if (t.value === '') delete Coti.ov[k]; else Coti.ov[k] = Number(t.value); }
      else if (t.id === 'ct-m') Coti.margen = t.value === '' ? null : Number(t.value) / 100;
      else return;
      guardarLocal('coti', Coti); this.actualizar(t.id === 'ct-p');
    });
    $('#ct-reset').onclick = () => { Coti.ov = {}; Coti.margen = null; guardarLocal('coti', Coti); this.llenar(); this.actualizar(true); };
    $('#ct-save').onclick = () => this.registrar();
    this.llenar();
  },
  opciones() {
    const s = $('#ct-p'), ps = App.res.prodsHoy;
    if (!ps.some(p => p.id === Coti.pid)) Coti.pid = (ps.find(p => p.empaque === 'auto') || ps[0] || {}).id || '';
    s.innerHTML = ps.map(p => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join(''); s.value = Coti.pid;
    this.firma = ps.map(p => p.id + p.nombre).join('|');
  },
  margenBase() {
    const c = cotizar(Coti.pid, {}, null); if (!c || !isNum(c.G)) return null;
    const m = c.margenA(c.ph.precioTIA); return isNum(m) && m > 0 ? m : 0;
  },
  llenar() {
    const ph = App.res.prodsHoy.find(p => p.id === Coti.pid); if (!ph) return;
    const set = (id, v, base, f) => { const i = $('#' + id); if (i !== document.activeElement) i.value = isNum(v) ? v : ''; i.placeholder = isNum(base) ? String(base) : ''; const a = $('#' + id + '-a'); if (a) a.textContent = `Hoy: ${f(base)}`; };
    set('ct-w', Coti.ov.peso, ph.pesoUnidad, v => num(v, 3, 'sin dato') + ' kg');
    set('ct-s', Coti.ov.saco, ph.precioSaco, v => money(v, 2, 'sin dato'));
    set('ct-k', Coti.ov.kg, ph.kgSaco, v => num(v, 1, 'sin dato') + ' kg');
    set('ct-e', Coti.ov.mallas, ph.unidadesGaveta, v => num(v, 0, 'sin dato'));
    const mb = this.margenBase(), mi = $('#ct-m');
    if (mi !== document.activeElement) mi.value = isNum(Coti.margen) ? +(Coti.margen * 100).toFixed(4) : (isNum(mb) ? +(mb * 100).toFixed(1) : '');
    $('#ct-m-a').textContent = isNum(mb) ? `Margen de hoy con el precio vigente: ${pct(mb)}` : '';
  },
  actualizar(rellenar) {
    if (App.res.prodsHoy.map(p => p.id + p.nombre).join('|') !== this.firma) this.opciones();
    if (rellenar) this.llenar();
    const mb = this.margenBase(), margen = isNum(Coti.margen) ? Coti.margen : mb;
    const c = cotizar(Coti.pid, Coti.ov, margen), ph = c && c.ph;
    if (!c) return;
    const u = ultimoFacturado(Coti.pid);
    if (!isNum(c.G)) {
      $('#ct-res').innerHTML = `<p class="eye">Precio a ofertar</p><p class="big">—</p><p class="lead">Falta el precio o los kg del saco de ${esc(ph.nombre)}. Escríbelos aquí para cotizar, o complétalos en Productos → Precios y gramaje.</p>`;
      ['ct-cost', 'ct-tab', 'ct-all'].forEach(i => { $('#' + i).innerHTML = ''; }); this.todos(margen); return;
    }
    const k = c.k, ofer = c.oferta;
    $('#ct-res').innerHTML = `<p class="eye">Precio a ofertar por malla</p><p class="big">${esc(money(ofer, 3))}</p>
<p class="lead">Margen ${esc(pct(margen))} · ${esc(money(c.gan(ofer), 3))} por malla · ${esc(fmtN((isNum(Coti.ov.peso) ? Coti.ov.peso : ph.pesoUnidad) * 1000, 0))} g</p>
<table class="res-t"><tbody>
<tr><td>Precio mínimo para no perder</td><td class="n">${esc(money(c.minimo, 3))}</td></tr>
<tr><td>TÍA paga hoy (vigente)</td><td class="n">${esc(money(ph.precioTIA, 3))} · margen ${esc(pct(c.margenA(ph.precioTIA)))}</td></tr>
${u ? `<tr><td>Último precio facturado (${esc(fFecha(u.fecha))})</td><td class="n">${esc(money(u.precio, 3))} · margen ${esc(pct(c.margenA(u.precio)))}</td></tr>` : ''}
<tr class="tot"><td>Diferencia frente a lo que paga hoy</td><td class="n">${esc(signo(ofer - ph.precioTIA, x => money(x, 3)))}</td></tr></tbody></table>
<p class="nota">Precio a ofertar = costo por malla ÷ ((1 − retención) × (1 − margen)). Precio mínimo = costo por malla ÷ (1 − retención).</p>`;
    const fx = () => '';
    $('#ct-cost').innerHTML = `<div class="scroll"><table class="tm"><tbody>
<tr><td>Producto (sacos, con merma y recuperación)${fx('L')}</td><td class="n">${esc(money(k.L, 4))}</td></tr><tr><td>Malla y etiqueta${fx('M')}</td><td class="n">${esc(money(k.M, 4, '$0,0000'))}</td></tr>
<tr><td>Viaje repartido por malla${fx('N')}</td><td class="n">${esc(money(k.N, 4))}</td></tr><tr><td>Inversión repartida por malla${fx('O')}</td><td class="n">${esc(money(k.O, 4))}</td></tr>
<tr class="tot"><td>Costo total por malla${fx('G')}</td><td class="n">${esc(money(k.G, 4))}</td></tr><tr><td>Mallas que salen de un saco${fx('K')}</td><td class="n">${esc(num(k.K, 1))}</td></tr></tbody></table></div>
`;
    const pesoAct = isNum(Coti.ov.peso) ? Coti.ov.peso : ph.pesoUnidad;
    const pesos = [...new Set([0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, ph.pesoUnidad, pesoAct].filter(isNum).map(x => +x.toFixed(3)))].sort((a, b) => a - b);
    const filas = pesos.map(w => { const x = cotizar(Coti.pid, { ...Coti.ov, peso: w }, margen); return { w, g: x.G, min: x.minimo, of: x.oferta, ganHoy: isNum(x.G) ? x.gan(ph.precioTIA) : null, _c: Math.abs(w - pesoAct) < 1e-9 ? 'sel' : '' }; });
    $('#ct-tab-s').textContent = `Con un margen de ${pct(margen)} y los demás datos iguales. La fila marcada es el gramaje que estás cotizando.`;
    $('#ct-tab').innerHTML = tablaM([{ t: 'Gramaje', k: 'w', h: v => esc(fmtN(v * 1000, 0) + ' g') }, { t: 'Costo por malla', k: 'g', f: 'money3', n: 1 }, { t: 'Precio mínimo', k: 'min', f: 'money3', n: 1 }, { t: 'Precio a ofertar', k: 'of', n: 1, h: v => `<b>${esc(money(v, 3))}</b>` }, { t: 'Ganancia por malla al precio de hoy', k: 'ganHoy', n: 1, h: v => (isNum(v) ? `<span class="${v < 0 ? 'down' : ''}">${esc(money(v, 3))}</span>` : '') }], filas);
    this.todos(margen);
    const t = $('#ct-t'); if (t !== document.activeElement && !t.dataset.tocado) t.value = isNum(ofer) ? +ofer.toFixed(3) : '';
    t.oninput = () => { t.dataset.tocado = '1'; };
  },
  todos(margen) {
    const filas = App.res.prodsHoy.map(p => { const x = cotizar(p.id, {}, margen), u = ultimoFacturado(p.id); return { n: p.nombre, w: p.pesoUnidad, g: x && x.G, min: x && x.minimo, of: x && x.oferta, hoy: p.precioTIA, ult: u ? u.precio : null, m: x && isNum(x.G) ? x.margenA(p.precioTIA) : null }; });
    $('#ct-all').innerHTML = tablaM([{ t: 'Producto', k: 'n' }, { t: 'Gramaje (kg)', k: 'w', f: 'dec2', n: 1 }, { t: 'Costo por unidad', k: 'g', f: 'money3', n: 1 }, { t: 'Precio mínimo', k: 'min', f: 'money3', n: 1 }, { t: `Precio a ofertar (${pct(margen)})`, k: 'of', n: 1, h: v => (isNum(v) ? `<b>${esc(money(v, 3))}</b>` : '<span class="muted">falta el saco</span>') }, { t: 'TÍA paga hoy', k: 'hoy', f: 'money3', n: 1 }, { t: 'Margen de hoy', k: 'm', n: 1, h: v => (isNum(v) ? `<span class="${v < 0 ? 'down' : ''}">${esc(pct(v))}</span>` : '') }, { t: 'Último facturado', k: 'ult', f: 'money3', n: 1 }], filas);
  },
  async registrar() {
    if (!puedeEditar()) return;
    const m = $('#ct-msg'), p = App.base.productos.find(x => x.id === Coti.pid); if (!p) return;
    const ph = App.res.prodsHoy.find(x => x.id === Coti.pid), desde = $('#ct-d').value, tia = $('#ct-t').value === '' ? null : Number($('#ct-t').value);
    const c = {};
    if ($('#ct-cw').checked && isNum(Coti.ov.peso)) c.pesoUnidad = Coti.ov.peso;
    if ($('#ct-ct').checked && isNum(tia)) c.precioTIA = tia;
    if ($('#ct-cs').checked && isNum(Coti.ov.saco)) c.precioSaco = Coti.ov.saco;
    if ($('#ct-ck').checked && isNum(Coti.ov.kg)) c.kgSaco = Coti.ov.kg;
    const mallas = $('#ct-ce').checked && isNum(Coti.ov.mallas) ? Coti.ov.mallas : null;
    if (!desde) { m.textContent = 'Indica desde qué fecha rige.'; return; }
    if (!Object.keys(c).length && mallas === null) { m.textContent = 'No hay cambios marcados: cambia el gramaje, el saco o el precio arriba y marca qué registrar.'; return; }
    const det = [isNum(c.pesoUnidad) && `gramaje ${fmtN(c.pesoUnidad * 1000, 0)} g`, isNum(c.precioTIA) && `TÍA paga ${money(c.precioTIA, 3)}`, isNum(c.precioSaco) && `saco ${money(c.precioSaco)}`, isNum(c.kgSaco) && `${num(c.kgSaco, 1)} kg por saco`, mallas !== null && `${num(mallas)} mallas por gaveta`].filter(Boolean).join(', ');
    if (!await confirmar('Registrar cambio', `${ph.nombre}: ${det}, desde el ${fFecha(desde)}.`, 'Registrar')) return;
    const cs = clon(p.cambios || []);
    if (Object.keys(c).length) { const ex = cs.find(x => x.desde === desde); if (ex) Object.assign(ex, c); else cs.push({ id: nuevoId('c'), desde, ...c }); }
    guardarDoc('productos/' + p.id, { ...sinId(p), cambios: cs, ...(mallas !== null ? { unidadesGaveta: mallas } : {}) }, 0);
    Coti.ov = {}; Coti.margen = null; guardarLocal('coti', Coti); delete $('#ct-t').dataset.tocado;
    m.textContent = ''; toast('Cambio registrado en el historial del producto.'); this.llenar(); this.actualizar(true);
  }
});

/* =================== Arranque =================== */
iniciarApp();
