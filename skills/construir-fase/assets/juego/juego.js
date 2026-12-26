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
import { PARAMETROS as P } from './parametros.js';

const $ = id => document.getElementById(id), lienzo = $('vista'), guardado = crearGuardado('tres-luces');
const pide = q => matchMedia(q).matches, ajustes = { musica: .5, ambiente: .8, efectos: .9, menosMovimiento: pide('(prefers-reduced-motion: reduce)'), menosDestellos: pide('(prefers-reduced-motion: reduce)'), sinPrisa: false, ...guardado.cargar('ajustes', {}) };
const mundo = crearMundo(lienzo, { palette: 'mediodia' }), lugar = crearLugar(mundo), entrada = crearEntrada(lienzo, { botones: [{ accion: 'saltar', texto: 'Saltar' }] }), sonido = crearSonido(ajustes), avisar = crearAviso($('aviso'));
sonido.capa('mar', { tipo: 'lowpass', q: .3 }); const verDesde = () => crearCamara(mundo, altura, { ...ajustes, estorbos: lugar.estorbos }); let camara = verDesde(), nivel = null, semilla = 1, giro = .4;

function empezar(s = semilla) { semilla = s; nivel?.desmontar(); nivel = crearNivel(mundo, lugar, { semilla, avisar, sonido, sinPrisa: ajustes.sinPrisa }); lugar.agua.reiniciar(); camara.cortar(nivel.quien, giro = .4); }
empezar();

const pantallas = crearPantallas({ alCambiar(a, antes) {
  entrada.activa = a === 'jugando'; entrada.soltarTodo(); sonido.silencio(a === 'pausa');
  if (a === 'jugando') { sonido.iniciar(); sonido.musica(P.musica); if (antes === 'titulo' || antes === 'fin') empezar(); lienzo.focus({ preventScroll: true }); }
  if (a === 'fin') { const gana = nivel.resultado === 'gana', t = P.tiempo - nivel.tiempo, mejor = guardado.cargar('mejor'); $('t-fin').textContent = gana ? 'La isla está encendida' : 'Se acabó el tiempo'; const marca = gana && !ajustes.sinPrisa && (mejor === null || t < mejor); if (marca) guardado.guardar('mejor', t); $('resumen').textContent = gana ? (ajustes.sinPrisa ? 'Prendiste las tres luces.' : `Tardaste ${t.toFixed(1)} segundos${marca ? '. Es tu mejor marca.' : `. Tu mejor marca es ${mejor.toFixed(1)}.`}`) : `Prendiste ${nivel.prendidas()} de ${P.luces}.`; sonido.pararMusica(); }
} });
$('pausar').onclick = () => pantallas.ir('pausa'); $('otra').onclick = () => pantallas.ir('jugando'); $('reiniciar').onclick = () => { empezar(); pantallas.ir('jugando'); }; $('volver').onclick = () => pantallas.volver();
for (const n of document.querySelectorAll('[data-ajuste]')) { const k = n.dataset.ajuste, si = n.type === 'checkbox'; if (si) n.checked = ajustes[k]; else n.value = ajustes[k]; n.addEventListener('input', () => { ajustes[k] = si ? n.checked : +n.value; if (!si) sonido.volumen(k, ajustes[k]); if (k === 'menosMovimiento') { camara = verDesde(); camara.cortar(nivel.quien, giro); } if (k === 'menosDestellos' && lugar.clima) lugar.clima.menosDestellos = ajustes[k]; guardado.guardar('ajustes', ajustes); }); }
// Si tu lugar tiene clima (lugar.clima), el ajuste de destellos manda sobre los relámpagos; si no, no se ofrece.
if (lugar.clima) lugar.clima.menosDestellos = ajustes.menosDestellos; else document.querySelector('[data-ajuste="menosDestellos"]')?.closest('label')?.remove();
document.addEventListener('visibilitychange', () => { if (document.hidden && pantallas.jugando) pantallas.ir('pausa'); });
// Teclas de quien construye: 0 apaga todas las capas, 1 a 9 cambian una. Se quitan con ?final en la dirección.
if (!location.search.includes('final')) addEventListener('keydown', e => { const n = /^Digit(\d)$/.exec(e.code)?.[1]; if (n === undefined || e.target.closest?.('input')) return; if (n === '0') return avisar(mundo.capas.plana() ? 'Versión plana' : 'Capas prendidas'); const c = [...mundo.capas.lista.values()][n - 1]; if (c) avisar(`${c.nombre}: ${mundo.capas.poner(c.id) ? 'sí' : 'no'}`); });

mundo.correr({ semilla, entrada, hz: 120,
  paso(h) { const e = entrada.leer(); if (e.pulso('pausa')) pantallas.ir(pantallas.jugando ? 'pausa' : pantallas.es('pausa') ? 'jugando' : pantallas.actual); if (!pantallas.jugando) { if (pantallas.es('titulo')) lugar.agua.paso(h); return; } nivel.paso(h, e); if (nivel.resultado) pantallas.ir('fin'); },
  cuadro(dt, alfa) { const q = nivel.quien; nivel.cuadro(dt, alfa); if (pantallas.jugando) giro += Math.atan2(Math.sin(q.rumbo - giro), Math.cos(q.rumbo - giro)) * (1 - Math.exp(-dt * .9)) * Math.min(1, Math.hypot(q.vx, q.vz) / 4) * (Math.cos(q.rumbo - giro) > -.4 ? 1 : 0); nivel.camara = giro; camara.seguir({ x: q.x, y: q.y, z: q.z }, giro, P.camara, dt); lugar.suelo.update(q.x, q.z); lugar.agua.cuadro(mundo.camera); lugar.pasto.cuadro(q.x, q.z); mundo.sombraEn(q); sonido.ajustar('mar', .16, 420);
    $('tiempo').textContent = ajustes.sinPrisa ? 'libre' : Math.ceil(nivel.tiempo); $('cuenta').textContent = `${nivel.prendidas()} de ${P.luces}`; },
  estado: () => ({ pantalla: pantallas.actual, ...nivel.estado() }), reiniciar(s) { empezar(s); if (!pantallas.jugando) pantallas.ir('jugando'); empezar(s); } });
do { lugar.suelo.update(0, 0, 50); await new Promise(r => setTimeout(r)); } while (lugar.suelo.busy);
await mundo.lista(); $('carga').remove(); $('controles').textContent = entrada.con === 'dedo' ? 'Mueve la palanca y toca Saltar.' : 'Muévete con WASD o las flechas. Salta con espacio.';
