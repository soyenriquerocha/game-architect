#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// estrategias.mjs — juega el mismo juego de varias formas y compara. Si a quien nunca decide le va igual o mejor que a los
// demás, las decisiones están de adorno. No mide diversión: mide si decidir sirve de algo.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { crearSesion } from "../../probar-juego/scripts/lib/navegador.mjs";
import { ErrorDeUso, ejecutar, esPrincipal, leerOpciones, numero } from "../../probar-juego/scripts/lib/informe.mjs";

const AYUDA = `Uso: node estrategias.mjs --juego juego [opciones]
  --guion <archivo>      formas de jugar (pruebas/estrategias.mjs)
  --semillas <n>         partidas por cada forma, cada una con otra semilla (3)
  --playwright <ruta>    carpeta node_modules donde está Playwright
  --json                 resultado para otro programa
El guion:
  export default {
    valor: (e) => (e.resultado === "gana" ? 10 + e.vida : 0),            // qué tan bien le fue; más es mejor
    formas: [
      { nombre: "Siempre de frente", sinDecidir: true, jugar: async (j) => { … } },
      { nombre: "Con cuidado", jugar: async (j) => { … } },
    ],
  };
Salida: 0 = decidir rinde más, 1 = da igual o rinde menos, 2 = no se pudo correr. El guion es código tuyo y se ejecuta aquí.
`;

const A_LA_VEZ = 3;
export function revisarGuion(g) {
  if (!g || typeof g.valor !== "function" || !Array.isArray(g.formas)) return "debe exportar { valor, formas }";
  if (g.formas.some((f) => !f || typeof f.nombre !== "string" || !f.nombre.trim() || typeof f.jugar !== "function")) return "cada forma lleva nombre y jugar";
  if (new Set(g.formas.map((f) => f.nombre)).size !== g.formas.length) return "hay dos formas con el mismo nombre";
  if (!g.formas.some((f) => f.sinDecidir) || g.formas.every((f) => f.sinDecidir)) return "hace falta al menos una forma con sinDecidir: true y otra que sí decida";
  return null;
}

/** resultados: [{ nombre, sinDecidir, valores: [n], ganadas }] → { problemas, tabla }. */
export function comparar(resultados) {
  const tabla = resultados.map((r) => ({ nombre: r.nombre, sinDecidir: !!r.sinDecidir, media: r.valores.reduce((a, b) => a + b, 0) / r.valores.length, ganadas: r.ganadas, partidas: r.valores.length }));
  const mejor = (si) => tabla.filter((t) => t.sinDecidir === si).reduce((a, b) => (b.media > a.media ? b : a)), tonta = mejor(true), lista = mejor(false), problemas = [];
  if (tonta.media === lista.media) problemas.push(`«${tonta.nombre}» y «${lista.nombre}» sacan lo mismo: decidir no cambia nada.`);
  else if (tonta.media > lista.media) problemas.push(`«${tonta.nombre}» saca más que «${lista.nombre}»: conviene no decidir. Súbele el costo o premia el riesgo.`);
  return { problemas, tabla };
}

export async function correr({ juego, guion, semillas = 3, playwright = null }) {
  const sesion = await crearSesion({ juego, playwright }), resultados = [], cola = guion.formas.entries();
  // Tres páginas a la vez: cada una lleva su propio reloj, así que el resultado es el mismo que de una en una.
  const jugador = async () => {
    for (const [i, f] of cola) {
      const p = await sesion.abrir(), r = { nombre: f.nombre, sinDecidir: f.sinDecidir, valores: [], ganadas: 0 };
      if (!p.listo) throw new ErrorDeUso(`El juego no quedó listo: ${p.motivo}.`);
      for (let s = 1; s <= semillas; s++) {
        await p.j.reiniciar(s); await f.jugar(p.j); await p.j.entrada(null);
        const e = await p.j.estado(), v = guion.valor(e);
        if (!Number.isFinite(v)) throw new ErrorDeUso(`valor() no devolvió un número en «${f.nombre}».`);
        r.valores.push(v); if (e.resultado === "gana") r.ganadas++;
      }
      await p.cerrar(); resultados[i] = r;
    }
  };
  try { await Promise.all(Array.from({ length: A_LA_VEZ }, jugador)); } finally { await sesion.cerrar(); }
  return comparar(resultados);
}

async function principal(argv) {
  const op = leerOpciones(argv, { valores: ["juego", "guion", "semillas", "playwright"], banderas: [] });
  if (op.help) { process.stdout.write(AYUDA); return 0; }
  const ruta = path.resolve(op.guion ?? "pruebas/estrategias.mjs"); if (!fs.existsSync(ruta)) throw new ErrorDeUso(`No existe ${ruta}. Mira --help.`);
  let guion; try { guion = (await import(pathToFileURL(ruta).href)).default; } catch (e) { throw new ErrorDeUso(`El guion no se pudo leer: ${String(e.message).split("\n")[0]}`); }
  const error = revisarGuion(guion); if (error) throw new ErrorDeUso(`${ruta}: ${error}.`);
  const r = await correr({ juego: op.juego, guion, semillas: Math.round(numero(op, "semillas", 3, 1, 50)), playwright: op.playwright });
  if (op.json) process.stdout.write(`${JSON.stringify({ ok: !r.problemas.length, ...r }, null, 2)}\n`);
  else process.stdout.write([...r.tabla.map((t) => `${t.nombre}${t.sinDecidir ? " (sin decidir)" : ""}: ${t.media.toFixed(1)} en promedio, gana ${t.ganadas} de ${t.partidas}`), ...(r.problemas.length ? r.problemas : ["Decidir rinde más que no decidir."]), "Son robots: no dicen si divierte."].join("\n") + "\n");
  return r.problemas.length ? 1 : 0;
}
if (esPrincipal(import.meta.url)) await ejecutar(principal);
