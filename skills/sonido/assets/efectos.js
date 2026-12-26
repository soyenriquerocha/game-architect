// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// efectos.js: recetas de sonido para copiar a juego/efectos.js. Cada una combina capas del motor (golpe, soplo, nota) y
// cambia un poco cada vez, para que un paso repetido cien veces no canse. Los niveles son punto de partida: ajústalos
// jugando. La variación usa semilla propia, así que no toca el azar de las reglas.
import { clamp, random } from './motor/mate.js';

/** Suelos para el paso: tono del golpe, cuánto roce lleva y qué tan agudo es ese roce. */
export const SUELOS = { arena: [180, .5, 1400], pasto: [260, .4, 2300], piedra: [900, .16, 3200], madera: [420, .1, 900], metal: [1500, .22, 4200], charco: [320, .7, 1100] };

export function crearEfectos(sonido, { semilla = 11 } = {}) {
  const z = random(semilla), varia = (x, k = .08) => x * (1 + (z() * 2 - 1) * k); let cadena = 0, ultima = -9, reloj = 0;
  sonido.capa('viento', { tipo: 'bandpass', q: .7 }); sonido.capa('mar', { tipo: 'lowpass', q: .3 }); sonido.capa('lluvia', { tipo: 'highpass', q: .2, ritmo: 1.6 }); sonido.zumbido('motor', { onda: 'sawtooth', voces: [[1, .5], [1.013, .35], [.5, .55]], brillo: 5 });
  const e = {
    /** fuerza: 0 a 1 según la velocidad. Llámalo cada media zancada, no cada cuadro. */
    paso(fuerza = .5, suelo = 'pasto') { const [t, roce, alto] = SUELOS[suelo] ?? SUELOS.pasto, f = varia(.14 + .22 * clamp(fuerza), .2); sonido.golpe(f, { tono: varia(t, .15), dura: .09 }); sonido.soplo(f * roce, { de: varia(alto), a: alto * .6, dura: .1, q: .6, retraso: .012 }); },
    salto() { sonido.soplo(.24, { de: varia(350), a: 1300, dura: .16, q: 1 }); sonido.nota(varia(210), { hasta: 420, dura: .16, nivel: .13, tipo: 'triangle', brillo: 0 }); },
    /** velocidad: a cuánto venía cayendo, en m/s (quien.golpe). */
    caida(velocidad = 8) { const k = clamp(velocidad / 18, .15, 1); sonido.golpe(1.1 * k, { tono: varia(150 + 160 * k), dura: .16 + .2 * k }); sonido.soplo(.35 * k, { de: 900, a: 250, dura: .22 }); },
    /** nivel: 'leve', 'fuerte' o 'final', los mismos tres de impacto.js. */
    golpe(nivel = 'fuerte') { const k = { leve: .3, fuerte: .6, final: 1 }[nivel] ?? .6; sonido.golpe(.95 * k + .2, { tono: varia(380 - 160 * k), dura: .14 + .3 * k }); sonido.soplo(.6 * k, { de: varia(2600), a: 700, dura: .07 + .05 * k, q: .8 }); if (nivel === 'final') sonido.nota(varia(92), { hasta: 40, dura: .8, nivel: .3, brillo: .1 }); },
    /** Sube de nota si juntas varias seguidas; tras un segundo y medio sin juntar, empieza de nuevo. */
    moneda() { cadena = reloj - ultima < 1.5 ? Math.min(cadena + 1, 7) : 0; ultima = reloj; const f = 660 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][cadena] / 12); sonido.nota(f, { nivel: .1, dura: .22, tipo: 'triangle' }); sonido.nota(f * 1.5, { nivel: .13, dura: .5, retraso: .07 }); },
    puerta() { for (const [r, d] of [[0, .3], [.26, .22], [.5, .34]]) sonido.nota(varia(95, .12), { hasta: varia(150, .15), dura: d, nivel: .026, tipo: 'sawtooth', brillo: .5, retraso: r }); sonido.soplo(.2, { de: 300, a: 700, dura: .8, q: 2 }); sonido.golpe(.45, { tono: 170, dura: .35, retraso: .85 }); },
    /** Algo que no se puede hacer todavía: dos notas que bajan, sin regañar. */
    niega() { sonido.nota(196, { nivel: .12, dura: .16, tipo: 'triangle' }); sonido.nota(156, { nivel: .12, dura: .24, tipo: 'triangle', retraso: .11 }); },
    gana(raiz = 440) { [0, 4, 7, 12, 16].forEach((s, i) => sonido.nota(raiz * 2 ** (s / 12), { nivel: .15, dura: 1.6, retraso: i * .1 })); },
    pierde(raiz = 220) { [7, 3, 0, -5].forEach((s, i) => sonido.nota(raiz * 2 ** (s / 12), { nivel: .14, dura: 1.3, retraso: i * .19, tipo: 'triangle' })); },
    /**
     * Ambiente que sigue al juego. En cada cuadro: ambiente(dt, { viento, mar, lluvia, motor }). Lo que no mandes queda
     * callado. viento, mar y lluvia de 0 a 1; motor: { giro: 0 a 1, carga: 0 a 1 } o null si está apagado.
     */
    ambiente(dt, { viento = 0, mar = 0, lluvia = 0, motor = null } = {}) { reloj += dt; const t = reloj, racha = .75 + .25 * Math.sin(t * .37) * Math.sin(t * .13 + 1), ola = .6 + .4 * Math.sin(t * .62) ** 3;
      sonido.ajustar('viento', .22 * viento * racha, 240 + 700 * viento * racha); sonido.ajustar('mar', .2 * mar * ola, 260 + 340 * ola); sonido.ajustar('lluvia', .1 * lluvia, 1500 - 500 * lluvia);
      const m = motor ? marcha(motor.giro) : 0; sonido.ajustar('motor', motor ? .045 + .055 * (motor.carga ?? .5) : 0, 38 + 85 * m); },
  };
  return e;
}

/** De la velocidad (0 a 1) al giro del motor: sube dentro de cada marcha y cae al cambiar. Esa caída es lo que se oye como motor. */
export function marcha(v, marchas = 4) { const x = clamp(v, 0, .9999) * marchas, n = Math.floor(x); return (.25 + .75 * (x - n)) * (.72 + .28 * n / Math.max(1, marchas - 1)); }
