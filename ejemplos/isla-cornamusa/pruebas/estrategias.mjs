// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-04c90385
// estrategias.mjs: varias formas de jugar Cornamusa, para comprobar que decidir sirve. Lo corre la skill diversion.
import { descargar, llegar, llevarla, navegar, pistas, tapar, tocar } from "./partida.mjs";

const poner = async (j, si) => { const e = await j.estado(); if (e.farol !== si && (!si || e.aceite > 0)) await tocar(j, "saltar"); };
/** Va por lo que flota cerca. `cuida`: prende solo al llegar y lo apaga si el rayo ya casi cae. */
const rescatar = async (j, sitios) => {
  for (const [x, z] of sitios) {
    let e = await j.estado(); if (e.resultado || !e.flotan.some(([a, b]) => a === x && b === z)) continue;
    e = await navegar(j, x, z, { cerca: 12, maximo: 60 }); if (e.resultado) return;
    for (let t = 0; t < 20 && e.carga > .1; t += .5) e = await j.avanzar(.5); // deja que el rayo se olvide
    await poner(j, true); await navegar(j, x, z, { cerca: 5, maximo: 20, gas: .5 }); await poner(j, false);
  }
};
const flotan = async (j, f) => (await j.estado()).flotan.filter(f);
const camino = async (j, { siempre = false, busca = false, guia } = {}) => {
  const vivo = async () => !(await j.estado()).resultado;
  if (siempre) await poner(j, true);
  if (busca) await rescatar(j, await flotan(j, ([, z]) => z < -220));
  await llegar(j); if (!(await vivo())) return; await descargar(j); if (!(await vivo())) return;
  if (busca) await rescatar(j, await flotan(j, ([x, z]) => z > -60 && Math.abs(x) < 35));
  if (!(await vivo())) return; await pistas(j); await tapar(j); await poner(j, false); await llevarla(j, guia);
  for (let i = 0; i < 20 && (await vivo()); i++) await j.avanzar(1);
};

// Dos formas de llevarse a la tormenta sin pensar: encima de ella, o tan lejos que apenas te sigue.
const pegado = (e) => (e.tormenta.lejos > 21 ? .1 : .8), lejisimos = (e) => (e.tormenta.lejos > 78 ? .3 : 1);
const sinQuejarse = (f) => async (j) => { try { await f(j); } catch { /* se quedó a medio camino: vale lo que diga el estado */ } };

export default {
  // Lo que el final cuenta de verdad: llegar, lo que volvió a casa y el casco que queda.
  valor: (e) => (e.resultado === "gana" ? 3 + e.cosas * 2 + e.casco : 0),
  formas: [
    { nombre: "Farol siempre apagado hasta el final", sinDecidir: true, jugar: (j) => camino(j) },
    { nombre: "Farol siempre prendido", sinDecidir: true, jugar: sinQuejarse((j) => camino(j, { siempre: true })) },
    { nombre: "Tormenta siempre encima", sinDecidir: true, jugar: sinQuejarse((j) => camino(j, { busca: true, guia: pegado })) },
    { nombre: "Tormenta siempre lejos", sinDecidir: true, jugar: sinQuejarse((j) => camino(j, { busca: true, guia: lejisimos })) },
    { nombre: "Farol solo para rescatar y tormenta a media distancia", jugar: (j) => camino(j, { busca: true }) },
  ],
};
