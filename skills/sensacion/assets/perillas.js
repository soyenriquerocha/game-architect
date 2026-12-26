// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// perillas.js: panel para afinar números con el juego corriendo. Cópialo a juego/perillas.js mientras ajustas y quítalo
// al cerrar. Se abre y se cierra con la tecla T. Mueve una perilla, juega, y al final copia los valores a parametros.js.

/** Lo que mueve cada número, en palabras de quien juega. [mínimo, máximo, salto, texto] */
export const PERILLAS = {
  movimiento: { velocidad: [2, 14, .25, 'Velocidad (m/s)'], arranque: [.02, .6, .01, 'Tarda en arrancar (s)'], frenado: [.02, .8, .01, 'Tarda en frenar (s)'], alturaSalto: [.6, 5, .1, 'Altura del salto (m)'], tiempoCima: [.2, .8, .01, 'Tarda en llegar arriba (s)'], caida: [1, 3, .05, 'Cae más rápido (veces)'], controlAire: [0, 1, .05, 'Control en el aire'], gracia: [0, .25, .01, 'Perdón en la orilla (s)'], memoria: [0, .25, .01, 'Recuerda el botón (s)'] },
  camara: { distance: [2.5, 16, .25, 'Distancia (m)'], up: [.5, 12, .1, 'Altura (m)'], ahead: [0, 10, .25, 'Mira adelante (m)'], view: [40, 80, 1, 'Ángulo de vista (grados)'] },
};

/** crearPerillas({ movimiento: () => nivel.quien.A, camara: P.camara }): cada grupo es un objeto o una función que lo da. */
export function crearPerillas(grupos, { tabla = PERILLAS } = {}) {
  const caja = document.createElement('div'); caja.id = 'perillas'; caja.hidden = true; caja.style.cssText = 'position:fixed;right:12px;top:72px;width:300px;max-height:calc(100dvh - 90px);overflow:auto;padding:12px 14px;border-radius:12px;background:#10222ae6;color:#fff;font:500 14px/1.3 system-ui;z-index:20'; const dar = g => typeof grupos[g] === 'function' ? grupos[g]() : grupos[g], inicio = {}, filas = [];
  for (const g in grupos) { const t = document.createElement('b'); t.textContent = g; t.style.cssText = 'display:block;margin:8px 0 2px'; caja.append(t); inicio[g] = { ...dar(g) };
    for (const k in tabla[g] ?? {}) { const [min, max, step, texto] = tabla[g][k], l = document.createElement('label'), s = document.createElement('span'), r = document.createElement('input'); l.style.cssText = 'display:block;min-height:0;margin:6px 0'; r.type = 'range'; Object.assign(r, { min, max, step }); r.style.cssText = 'width:100%;height:22px'; const ver = () => { const v = dar(g)[k]; s.textContent = `${texto}: ${v}${v !== inicio[g][k] ? ` (antes ${inicio[g][k]})` : ''}`; r.value = v; }; r.oninput = () => { cambios[g] ??= {}; cambios[g][k] = dar(g)[k] = +r.value; ver(); }; l.append(s, r); caja.append(l); filas.push(ver); } }
  const cambios = {}, b = document.createElement('button'), salida = document.createElement('pre'); b.textContent = 'Ver lo que cambié'; b.style.minHeight = '44px'; salida.style.cssText = 'white-space:pre-wrap;user-select:text;-webkit-user-select:text;margin:8px 0 0'; b.onclick = () => { salida.textContent = Object.keys(cambios).length ? Object.entries(cambios).map(([g, o]) => `${g}: { ${Object.entries(o).map(([k, v]) => `${k}: ${v}`).join(', ')} }`).join('\n') : 'Nada todavía.'; }; caja.append(b, salida); document.body.append(caja);
  const p = { cambios, abrir(si = caja.hidden) { caja.hidden = !si; if (si) filas.forEach(f => f()); return si; }, /** Tras reiniciar la partida, vuelve a poner lo que ajustaste. */ aplicar() { for (const g in cambios) Object.assign(dar(g), cambios[g]); }, quitar() { caja.remove(); removeEventListener('keydown', tecla); } };
  const tecla = e => { if (e.code === 'KeyT' && !e.metaKey && !e.ctrlKey) p.abrir(); }; addEventListener('keydown', tecla); return p;
}
