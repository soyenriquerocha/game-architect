// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-04c90385
// juego.js: une pantallas, reloj, cámara y sonido. Las reglas viven en nivel.js y los números en parametros.js.
import { crearMundo } from './motor/mundo.js';
import { crearCamara } from './motor/camara.js';
import { crearEntrada } from './motor/entrada.js';
import { crearSonido } from './motor/sonido.js';
import { crearAviso, crearPantallas } from './motor/pantallas.js';
import { crearGuardado } from './motor/guardado.js';
import { crearLugar, crearNivel, altura } from './nivel.js';
import { PALETA_INICIAL } from './lugar.js';
import { PARAMETROS as P } from './parametros.js';

const $ = id => document.getElementById(id), lienzo = $('vista'), guardado = crearGuardado('cornamusa');
const pide = q => matchMedia(q).matches, ajustes = { musica: .5, ambiente: .7, efectos: .9, menosMovimiento: pide('(prefers-reduced-motion: reduce)'), menosDestellos: pide('(prefers-reduced-motion: reduce)'), sinPrisa: false, ...guardado.cargar('ajustes', {}) };
const mundo = crearMundo(lienzo, { palette: PALETA_INICIAL }), lugar = crearLugar(mundo), entrada = crearEntrada(lienzo, { teclas: { saltar: ['Space', 'KeyF'] }, botones: [{ accion: 'saltar', texto: 'Farol' }] }), sonido = crearSonido(ajustes), avisar = crearAviso($('aviso'));
sonido.capa('mar', { tipo: 'lowpass', q: .3 }); sonido.capa('viento', { tipo: 'bandpass', q: .7 }); sonido.capa('lluvia', { tipo: 'highpass', q: .2, ritmo: 1.6 }); sonido.zumbido('motor', { voces: [[1, .5], [1.02, .3], [.5, .6]], brillo: 4 });
let quita = 0; const decir = (nombre, texto) => { const d = $('dialogo'); d.children[0].textContent = nombre; d.children[1].textContent = texto; d.hidden = false; clearTimeout(quita); quita = setTimeout(() => { d.hidden = true; }, 3200 + texto.length * 45); };
let camara = crearCamara(mundo, altura, ajustes), nivel = null, semilla = 1, giro = 0;

function empezar(s = semilla, desde = null) { semilla = s; nivel?.desmontar(); $('dialogo').hidden = true; nivel = crearNivel(mundo, lugar, { semilla, avisar, decir, sonido, desde, sinPrisa: ajustes.sinPrisa, menosDestellos: ajustes.menosDestellos, alGuardar: d => guardado.guardar('viaje', d) }); camara.cortar(nivel.quien, giro = nivel.quien.rumbo); }
empezar();

const viaje = () => guardado.cargar('viaje', null);
const pantallas = crearPantallas({ alCambiar(a) {
  entrada.activa = a === 'jugando'; entrada.soltarTodo(); sonido.silencio(a === 'pausa'); $('continuar').hidden = !viaje();
  if (a === 'jugando') { sonido.iniciar(); if (!nivel.H.tiene('farol-suelto')) sonido.musica(P.musica); lienzo.focus({ preventScroll: true }); }
  if (a === 'fin') { const f = nivel.final, gana = nivel.resultado === 'gana', m = Math.floor(nivel.tiempo / 60), s = Math.floor(nivel.tiempo % 60); $('t-fin').textContent = f.titulo; $('resumen').textContent = `${f.texto}${gana ? ` Tardaste ${m} min ${s} s y encontraste ${nivel.H.pistas.length} de 3 pistas. ${nivel.cosas.cuantas === 5 ? 'Las cinco cosas perdidas volvieron a su casa.' : nivel.cosas.cuantas ? `Volvieron a su casa ${nivel.cosas.cuantas} de 5 cosas perdidas.` : 'Las cinco cosas perdidas siguen en el mar.'} La próxima vez estarán en otro lado.` : ''}`; if (gana) semilla++; $('reintentar').hidden = gana || !viaje(); if (gana) guardado.borrar('viaje'); sonido.peligro(0); if (!gana) sonido.pararMusica(); }
} });
const zarpar = desde => { empezar(Number.isFinite(desde?.semilla) ? desde.semilla : semilla, desde); pantallas.ir('jugando'); if (!desde) avisar('Pasa entre las boyas rojas', 4); };
$('empezar').onclick = $('otra').onclick = $('reiniciar').onclick = () => zarpar(null); $('continuar').onclick = $('reintentar').onclick = () => zarpar(viaje()); $('pausar').onclick = () => pantallas.ir('pausa'); $('volver').onclick = () => pantallas.volver();
$('accion').onclick = () => { nivel.accion?.hacer?.(); lienzo.focus({ preventScroll: true }); };
for (const n of document.querySelectorAll('[data-ajuste]')) { const k = n.dataset.ajuste, si = n.type === 'checkbox'; if (si) n.checked = ajustes[k]; else n.value = ajustes[k]; n.addEventListener('input', () => { ajustes[k] = si ? n.checked : +n.value; if (!si) sonido.volumen(k, ajustes[k]); if (k === 'menosMovimiento') { camara = crearCamara(mundo, altura, ajustes); camara.cortar(nivel.quien, giro); } if (k === 'sinPrisa') nivel.sinPrisa = ajustes[k]; if (k === 'menosDestellos') { lugar.clima.menosDestellos = ajustes[k]; nivel.rayo.menosDestellos = ajustes[k]; } guardado.guardar('ajustes', ajustes); }); }
lugar.clima.menosDestellos = ajustes.menosDestellos;
document.addEventListener('visibilitychange', () => { if (document.hidden && pantallas.jugando) pantallas.ir('pausa'); });
// Teclas de quien construye: 0 apaga todas las capas, 1 a 9 cambian una. Se quitan con ?final en la dirección.
if (!location.search.includes('final')) addEventListener('keydown', e => { const n = /^Digit(\d)$/.exec(e.code)?.[1]; if (n === undefined || e.target.closest?.('input')) return; if (n === '0') return avisar(mundo.capas.plana() ? 'Versión plana' : 'Capas prendidas'); const c = [...mundo.capas.lista.values()][n - 1]; if (c) avisar(`${c.nombre}: ${mundo.capas.poner(c.id) ? 'sí' : 'no'}`); });

const vuelta = a => Math.atan2(Math.sin(a), Math.cos(a)); let visto = {};
const pon = (k, v, f) => { if (visto[k] !== v) { visto[k] = v; f(v); } };
mundo.correr({ semilla, entrada, hz: 120,
  paso(h) { const e = entrada.leer(); if (e.pulso('pausa')) pantallas.ir(pantallas.jugando ? 'pausa' : pantallas.es('pausa') ? 'jugando' : pantallas.actual); if (!pantallas.jugando) { if (pantallas.es('titulo')) nivel.flotar(h); else if (!pantallas.es('pausa')) lugar.agua.paso(h); return; } nivel.paso(h, e); if (nivel.resultado) pantallas.ir('fin'); },
  cuadro(dt, alfa) { const q = nivel.quien; nivel.cuadro(dt, alfa); const p = q.raiz.position; giro += vuelta(q.rumbo - giro) * (1 - Math.exp(-dt * 1.7)); const rap = Math.abs(q.v); camara.seguir({ x: p.x, y: p.y, z: p.z }, giro, { ...P.camara, distance: P.camara.distance + rap * .25, view: P.camara.view + rap * .5 }, dt); if (nivel.temblor) { camara.sacudir(nivel.temblor); nivel.temblor = 0; }
    lugar.suelo.update(p.x, p.z); lugar.agua.cuadro(mundo.camera); lugar.pasto.cuadro(mundo.camera.position.x, mundo.camera.position.z); mundo.sombraEn(p); const c = lugar.clima.ahora, ab = nivel.cubierto ? .5 : 1;
    sonido.ajustar('mar', .10 + c.olas * .06, 300 + c.olas * 140); sonido.ajustar('viento', c.viento * .13 * ab, 320 + c.viento * 420 * ab); sonido.ajustar('lluvia', c.lluvia * .07 * ab, 2600); sonido.ajustar('motor', pantallas.jugando ? .018 + rap * .0045 : 0, 38 + rap * 5.5); sonido.peligro(Math.round(nivel.peligro * 10) / 10);
    pon('obj', nivel.objetivo(), v => { $('objetivo').textContent = v; $('objetivo').parentElement.hidden = !v; }); pon('casco', nivel.casco, v => { [...$('casco').children].forEach((i, n) => i.classList.toggle('roto', n >= v)); $('casco').setAttribute('aria-label', `Casco: ${v} de 3`); });
    pon('ac', Math.round(nivel.aceite * 50) / 50, v => { $('aceite').style.setProperty('--k', v); $('aceite').classList.toggle('baja', v < .25); $('aceite').setAttribute('aria-label', `Aceite: ${Math.round(v * 100)} por ciento`); });
    pon('cosas', nivel.cosas.cuantas, v => { $('cosas').textContent = `${v} de 5`; });
    pon('acc', nivel.accion ? `${nivel.accion.texto}|${!!nivel.accion.hacer}` : '', v => { const b = $('accion'); b.hidden = !v; if (v) { b.textContent = nivel.accion.hacer && entrada.con === 'teclado' ? `${nivel.accion.texto} (E)` : nivel.accion.texto; b.disabled = !nivel.accion.hacer; } });
    const m = nivel.metas().reduce((a, b) => !a || Math.hypot(b[0] - q.x, b[1] - q.z) < Math.hypot(a[0] - q.x, a[1] - q.z) ? b : a, null); if (m) $('aguja').style.transform = `rotate(${-vuelta(Math.atan2(m[0] - q.x, m[1] - q.z) - giro).toFixed(2)}rad)`; },
  estado: () => ({ pantalla: pantallas.actual, ...nivel.estado() }), reiniciar(s) { if (!pantallas.jugando) pantallas.ir('jugando'); empezar(s); } });
do { lugar.suelo.update(26, -268, 50); await new Promise(r => setTimeout(r)); } while (lugar.suelo.busy);
await mundo.lista(); $('carga').remove(); if (entrada.con === 'dedo') $('controles').textContent = 'Navega con la palanca. El botón Farol lo prende y lo apaga.';
