// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// partida.mjs: cómo se gana y cómo se pierde este juego, contado paso a paso para que jugar.mjs lo repita.
// Punto de partida para el esqueleto «Tres luces». Cámbialo cuando cambien tus reglas.

/**
 * Camina hasta (mx, mz). La palanca es relativa a la cámara y estado() no dice hacia dónde mira, así que se deduce:
 * empuja un poco, ve hacia dónde se movió y corrige. Si algo estorba, rodea y salta.
 */
export async function irHacia(j, mx, mz, { cerca = 1.4, maximo = 40 } = {}) {
  const TRAMO = .1; let e = await j.estado(), camara = null, ultima = { x: 0, y: 1 }, lento = 0, rodeo = 0, lado = 1;
  for (let t = 0; t < maximo && !e.resultado; t += TRAMO) {
    const dx = mx - e.x, dz = mz - e.z; if (Math.hypot(dx, dz) < cerca) break;
    let rumbo = Math.atan2(dx, dz); if (rodeo > 0) { rumbo += lado * 1.3; rodeo -= TRAMO; }
    const a = camara === null ? 0 : camara - rumbo; ultima = { x: Math.sin(a), y: Math.cos(a) };
    await j.entrada({ ...ultima, saltar: rodeo > 0 && lento > 0 }); const antes = e; e = await j.avanzar(TRAMO);
    const vx = e.x - antes.x, vz = e.z - antes.z, paso = Math.hypot(vx, vz);
    if (paso > .25) { camara = Math.atan2(vx, vz) + Math.atan2(ultima.x, ultima.y); lento = 0; } else if (++lento > 4) { rodeo = .7; lado = -lado; lento = 0; }
  }
  await j.entrada(null); return e;
}

export default {
  // Gana: ve a la meta más cercana que quede, hasta que no quede ninguna.
  async gana(j) {
    let e = await j.estado();
    for (let i = 0; i < 12 && !e.resultado && e.metas.length; i++) {
      const [mx, mz] = [...e.metas].sort((a, b) => Math.hypot(a[0] - e.x, a[1] - e.z) - Math.hypot(b[0] - e.x, b[1] - e.z))[0];
      e = await irHacia(j, mx, mz);
    }
  },
  // Pierde: no hagas nada hasta que se acabe el tiempo.
  async pierde(j) { await j.entrada(null); for (let i = 0; i < 90 && !(await j.estado()).resultado; i++) await j.avanzar(1); },
  // Momentos que quieres ver en foto además de título, jugando, pausa, ajustes y fin.
  fotos: [
    { nombre: "primera meta", hacer: async (j) => { const e = await j.estado(); await irHacia(j, ...e.metas[0], { cerca: 5 }); } },
  ],
};
