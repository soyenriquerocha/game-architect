// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// impacto.js: qué tan fuerte se siente un golpe, en tres niveles. Cópialo a juego/impacto.js. Junta pausa y sacudida con
// tope, para que diez golpes seguidos no congelen el juego ni mareen. El sonido va aparte (efectos.golpe(nivel)).
import { clamp } from './motor/mate.js';

// pausa en segundos; sacude de 0 a 1. Acciones comunes (caminar, saltar, juntar) no llevan nada de esto.
export const IMPACTO = { leve: { pausa: 0, sacude: .12 }, fuerte: { pausa: .05, sacude: .32 }, final: { pausa: .11, sacude: .55 } };
const ENTRE_PAUSAS = .3; // tiempo mínimo jugando entre dos pausas: sin esto, un grupo de rivales te deja en cámara lenta
const TOPE_SACUDIDA = .6; // por segundo; lo que pase de aquí se pierde

/** crearImpacto({ camara: () => camara, ajustes }): camara es una función porque al cambiar ajustes se crea otra. */
export function crearImpacto({ camara = () => null, ajustes = {}, tabla = IMPACTO } = {}) {
  let quieto = 0, desde = 1, gastada = 0; const i = {
    golpe(nivel = 'fuerte') { const t = tabla[nivel] ?? tabla.fuerte, calma = ajustes.menosMovimiento; if (desde >= ENTRE_PAUSAS && t.pausa) { quieto = t.pausa * (calma ? .5 : 1); desde = 0; } const k = clamp(t.sacude, 0, TOPE_SACUDIDA - gastada); gastada += k; if (!calma && k > 0) camara()?.sacudir(k); },
    /** Al inicio de nivel.paso: `if (impacto.paso(h)) return;`. Devuelve verdadero mientras dura la pausa. */
    paso(h) { gastada = Math.max(0, gastada - TOPE_SACUDIDA * h); if (quieto > 0) { quieto -= h; return true; } desde += h; return false; },
    reiniciar() { quieto = 0; desde = 1; gastada = 0; }, get enPausa() { return quieto > 0; } };
  return i;
}
