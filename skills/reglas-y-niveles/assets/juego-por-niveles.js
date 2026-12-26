// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// juego-por-niveles.js: variante de juego.js para un juego de varios niveles escritos como datos. Reemplaza a
// juego/juego.js y usa el mismo index.html. Necesita al lado niveles.js, desde-datos.js, impacto.js y efectos.js.
import { crearMundo } from './motor/mundo.js';
import { crearCamara } from './motor/camara.js';
import { crearEntrada } from './motor/entrada.js';
import { crearSonido } from './motor/sonido.js';
import { crearAviso, crearPantallas } from './motor/pantallas.js';
import { crearGuardado } from './motor/guardado.js';
import { angle } from './motor/mate.js';
import { crearNivelDeDatos, DIFICULTADES } from './desde-datos.js';
import { crearImpacto } from './impacto.js';
import { crearEfectos } from './efectos.js';
import { NIVELES, TIPOS } from './niveles.js';
import { PARAMETROS as P } from './parametros.js';

const $ = id => document.getElementById(id), pide = q => matchMedia(q).matches, lienzo = $('vista');
const guardado = crearGuardado('mi-juego'); // cambia el nombre: separa lo guardado de cada juego
const calma = pide('(prefers-reduced-motion: reduce)'), ajustes = { musica: .5, ambiente: .8, efectos: .9, menosMovimiento: calma, menosDestellos: calma, sinPrisa: false, dificultad: 'normal', ...guardado.cargar('ajustes', {}) };
const mundo = crearMundo(lienzo, { palette: P.paleta ?? 'mediodia' }), entrada = crearEntrada(lienzo, { botones: [{ accion: 'saltar', texto: 'Saltar' }, { accion: 'usar', texto: 'Golpe' }] }), sonido = crearSonido(ajustes), efectos = crearEfectos(sonido), avisar = crearAviso($('aviso'));
let camara = null, nivel = null, semilla = 1, giro = 0, cual = Math.min(guardado.cargar('llegue', 0), NIVELES.length - 1); // guarda hasta qué nivel llegaste
const impacto = crearImpacto({ camara: () => camara, ajustes });

const techo = (x, z) => nivel.alturaCamara(x, z), nuevaCamara = () => { camara = crearCamara(mundo, techo, ajustes); camara.cortar(nivel.quien, giro); };
function empezar(s = semilla) { semilla = s; nivel?.desmontar(); impacto.reiniciar(); nivel = crearNivelDeDatos(mundo, NIVELES[cual], { tipos: TIPOS, movimiento: P.movimiento, semilla, dificultad: DIFICULTADES[ajustes.dificultad], avisar, efectos, impacto, sinPrisa: ajustes.sinPrisa }); giro = nivel.camara; nuevaCamara(); }
empezar();

const pantallas = crearPantallas({ alCambiar(a, antes) {
  entrada.activa = a === 'jugando'; entrada.soltarTodo(); sonido.silencio(a === 'pausa');
  if (a === 'jugando') { sonido.iniciar(); sonido.musica(P.musica); if (antes === 'titulo' || antes === 'fin') { empezar(); avisar(NIVELES[cual].nombre); } lienzo.focus({ preventScroll: true }); }
  if (a === 'fin') { const gana = nivel.resultado === 'gana', ultimo = cual === NIVELES.length - 1; if (gana) { cual = ultimo ? 0 : cual + 1; guardado.guardar('llegue', cual); }
    $('t-fin').textContent = !gana ? 'Esta vez no' : ultimo ? 'Terminaste el juego' : 'Nivel terminado'; $('resumen').textContent = !gana ? 'Empiezas otra vez en este nivel.' : ultimo ? 'Puedes empezar de nuevo desde el primero.' : `Sigue: ${NIVELES[cual].nombre}.`; $('otra').textContent = gana && !ultimo ? 'Siguiente' : 'Jugar otra vez'; sonido.pararMusica(); }
} });
$('pausar').onclick = () => pantallas.ir('pausa'); $('otra').onclick = () => pantallas.ir('jugando'); $('reiniciar').onclick = () => { empezar(); pantallas.ir('jugando'); }; $('volver').onclick = () => pantallas.volver();
for (const n of document.querySelectorAll('[data-ajuste]')) { const k = n.dataset.ajuste, si = n.type === 'checkbox', num = n.type === 'range'; if (si) n.checked = ajustes[k]; else n.value = ajustes[k]; n.addEventListener('input', () => { ajustes[k] = si ? n.checked : num ? +n.value : n.value; if (num) sonido.volumen(k, ajustes[k]); if (k === 'menosMovimiento') nuevaCamara(); guardado.guardar('ajustes', ajustes); }); }
document.querySelector('[data-ajuste="menosDestellos"]')?.closest('label')?.remove(); // estos niveles no traen relámpagos; si agregas clima, quita esta línea y conéctalo
document.addEventListener('visibilitychange', () => { if (document.hidden && pantallas.jugando) pantallas.ir('pausa'); });

mundo.correr({ semilla, entrada, hz: 120,
  paso(h) { const e = entrada.leer(); if (e.pulso('pausa')) pantallas.ir(pantallas.jugando ? 'pausa' : pantallas.es('pausa') ? 'jugando' : pantallas.actual); if (!pantallas.jugando) return; nivel.paso(h, e); if (nivel.resultado) pantallas.ir('fin'); },
  cuadro(dt, alfa) { const q = nivel.quien, va = Math.hypot(q.vx, q.vz); nivel.cuadro(dt, alfa); if (pantallas.jugando) giro += angle(q.rumbo - giro) * (1 - Math.exp(-dt * .9)) * Math.min(1, va / 4) * (Math.cos(q.rumbo - giro) > -.4 ? 1 : 0); nivel.camara = giro; camara.seguir({ x: q.x, y: q.y, z: q.z }, giro, P.camara, dt); mundo.sombraEn(q);
    const persiguen = nivel.rivales.some(r => r.vivo && (r.estado === 'persigue' || r.estado === 'ataca')); sonido.peligro(persiguen ? 1 : 0); efectos.ambiente(dt, { viento: .4 });
    $('tiempo').textContent = nivel.tiempo === null || ajustes.sinPrisa ? 'libre' : Math.ceil(nivel.tiempo); $('cuenta').textContent = `${nivel.vida}`; },
  estado: () => ({ pantalla: pantallas.actual, ...nivel.estado() }), reiniciar(s) { empezar(s); if (!pantallas.jugando) pantallas.ir('jugando'); empezar(s); } });
globalThis.__juego.nivel = i => { cual = i; return globalThis.__juego.reiniciar(); }; // para probar cualquier nivel
$('cuenta').nextElementSibling.textContent = 'vidas'; await mundo.lista(); $('carga').remove(); $('controles').textContent = entrada.con === 'dedo' ? 'Mueve la palanca. Toca Saltar o Golpe.' : 'Muévete con WASD o las flechas. Salta con espacio, golpea con E.';
