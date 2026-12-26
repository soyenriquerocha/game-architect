// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-04c90385
// partida.mjs: cómo se gana y cómo se pierde Cornamusa, paso a paso, para que jugar.mjs lo repita.
const vuelta = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lejos = (e, x, z) => Math.hypot(x - e.x, z - e.z);

/** Navega hasta (x, z). `guia` ajusta la rapidez en cada tramo (para no perder a la tormenta). */
export async function navegar(j, x, z, { cerca = 6, maximo = 150, gas = 1, frena = false, guia = null } = {}) {
  let e = await j.estado(), quieto = 0;
  for (let t = 0; t < maximo && !e.resultado; t += 0.1) {
    const d = lejos(e, x, z); if (d < cerca) break;
    const giro = vuelta(Math.atan2(x - e.x, z - e.z) - e.rumbo), g = guia ? guia(e) : gas;
    let y = Math.abs(giro) > 1.1 ? Math.min(g, 0.35) : g; if (frena && d < cerca + 14) y = Math.min(y, 0.28);
    if (quieto > 0) { quieto -= 0.1; y = -1; } else if (Math.abs(e.v) < 0.35 && y > 0.3 && t > 3) quieto = 1.6; // encalló: reversa
    await j.entrada({ x: Math.max(-1, Math.min(1, -giro * 2.2)) * (y < 0 ? -1 : 1), y }); e = await j.avanzar(0.1);
  }
  await j.entrada(null); return j.estado();
}
export async function tocar(j, accion) { await j.entrada({ [accion]: true }); await j.avanzar(0.05); await j.entrada(null); return j.avanzar(0.1); }
export async function detener(j) { for (let i = 0; i < 60; i++) { const e = await j.estado(); if (Math.abs(e.v) < 1) break; await j.entrada({ y: e.v > 0 ? -0.6 : 0.4 }); await j.avanzar(0.1); } await j.entrada(null); return j.estado(); }
const usar = async (j) => { await detener(j); return tocar(j, "usar"); };
const paso = async (j, texto) => { const e = await j.estado(); if (e.accion !== texto) throw new Error(`Esperaba «${texto}» y el botón dice «${e.accion}» en (${e.x}, ${e.z})`); return tocar(j, "usar"); };

export async function llegar(j) { await navegar(j, 14, -182, { cerca: 5 }); await navegar(j, -4, -160, { cerca: 6 }); await navegar(j, -15, -140, { cerca: 5 }); await navegar(j, -8, -112, { cerca: 6 }); await navegar(j, 0, -86, { cerca: 5 }); return navegar(j, 0, -60, { cerca: 6 }); }
export async function descargar(j) { await navegar(j, 3, 0); await navegar(j, 4, 44, { cerca: 6, frena: true }); await detener(j); return paso(j, "Descargar el aceite"); }
export async function pistas(j) {
  await navegar(j, -34, -16, { cerca: 6, frena: true }); await detener(j); for (let i = 0; i < 20 && !(await j.estado()).resultado; i++) await j.avanzar(0.7); // mira parpadear el faro
  await navegar(j, 10, -20); await navegar(j, 37, -22, { cerca: 5, frena: true }); await detener(j); await paso(j, "Limpiar la losa");
  await navegar(j, 22, -44, { cerca: 5, frena: true }); await detener(j); return paso(j, "Hablar con Ulme");
}
export async function tapar(j) { await navegar(j, 6, 0); await navegar(j, 4, 44, { cerca: 6, frena: true }); await detener(j); await paso(j, "Hablar con Tobán"); return paso(j, "Jalar la palanca"); }
const correa = (e) => (e.tormenta.lejos > 62 ? 0.12 : e.tormenta.lejos > 48 ? 0.4 : e.tormenta.lejos < 32 ? 0.95 : 0.62);
export async function llevarla(j, guia = correa) {
  await navegar(j, 0, -8, { cerca: 6 }); await tocar(j, "saltar"); for (let i = 0; i < 90; i++) { const e = await j.estado(); if (e.tormenta.lejos < 46 || e.resultado) break; await j.avanzar(0.5); }
  await navegar(j, 0, -60, { guia }); await navegar(j, 0, -98, { cerca: 5, guia }); await navegar(j, -12, -140, { guia }); await navegar(j, 14, -182, { guia }); await navegar(j, -8, -284, { cerca: 8, maximo: 240, guia }); await detener(j);
  for (let i = 0; i < 60 && (await j.estado()).accion !== "Soltar el farol"; i++) await j.avanzar(0.5);
  return paso(j, "Soltar el farol");
}

export default {
  async gana(j) { await llegar(j); await descargar(j); await pistas(j); await tapar(j); await llevarla(j); for (let i = 0; i < 20 && !(await j.estado()).resultado; i++) await j.avanzar(1); },
  // Pierde: tres embestidas contra la primera piedra.
  async pierde(j) { for (let i = 0; i < 10 && !(await j.estado()).resultado; i++) { let e = await j.estado(); for (let t = 0; t < 40 && !e.resultado && e.casco === (await j.estado()).casco; t += 0.1) { const g = vuelta(Math.atan2(38 - e.x, -178 - e.z) - e.rumbo); await j.entrada({ x: Math.max(-1, Math.min(1, -g * 2.2)), y: 1 }); const n = await j.avanzar(0.1); if (n.casco < e.casco) { e = n; break; } e = n; } await j.entrada({ y: -1 }); await j.avanzar(3.5); } await j.entrada(null); await j.avanzar(3); },
  fotos: [
    { nombre: "boyas", hacer: async (j) => { await navegar(j, 14, -196, { cerca: 4 }); } },
    { nombre: "boca", hacer: async (j) => { await llegar(j); } },
    { nombre: "muelle", hacer: async (j) => { await llegar(j); await descargar(j); await j.avanzar(5); } },
    { nombre: "losa", hacer: async (j) => { await llegar(j); await descargar(j); await pistas(j); } },
    { nombre: "mar adentro", hacer: async (j) => { await llegar(j); await descargar(j); await pistas(j); await tapar(j); await navegar(j, 0, -8); await tocar(j, "saltar"); await j.avanzar(14); await navegar(j, 0, -98, { guia: correa }); await navegar(j, -12, -140, { guia: correa }); } },
    { nombre: "final", hacer: async (j) => { await llegar(j); await descargar(j); await pistas(j); await tapar(j); await llevarla(j); await j.avanzar(9.5); } },
  ],
};
