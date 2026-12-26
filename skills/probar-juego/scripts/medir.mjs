#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// medir.mjs — qué tan fluido corre el juego en ESTA computadora y cuánto dibuja. Sin tarjeta gráfica no opina, y de un
// celular solo cuenta el costo: la fluidez se mide en el aparato.
import path from "node:path";
import { azar, crearSesion, JuegoTrabado, nombreDelDibujante, sinTarjeta } from "./lib/navegador.mjs";
import { ErrorDeUso, NO_MEDIDO, NO_PASA, PASA, codigoDe, crearInforme, ejecutar, esPrincipal, leerOpciones, num, numero, textoInforme } from "./lib/informe.mjs";

const AYUDA = `Uso: node medir.mjs --juego juego [opciones]
  --destino compu|celular   metas que se usan (compu)
  --meta <cuadros>          cuadros por segundo que buscas (60 en compu, 30 en celular)
  --segundos <n>            cuánto mide, en tiempo real (8)
  --capas                   además, cuánto cuesta cada capa apagándola una por una
  --espera <segundos>       cuánto esperar a que abra o responda (45)
  --con-ventana             mide con el navegador a la vista (algunas pantallas llegan a 120)
  --exigir-todo             lo que no se pudo medir también detiene
  --playwright <ruta>       carpeta node_modules donde está Playwright
  --json                    resultado para otro programa
Salida: 0 = llega a la meta o no se pudo opinar, 1 = no llega, 2 = no se pudo correr.
`;
// Metas propias, puntos de partida que se ajustan midiendo en aparatos reales (references/metas.md). Fluidez detiene;
// llamadas y triángulos solo avisan, porque el mismo número pesa distinto en cada máquina.
export const METAS = { compu: { fps: 60, llamadas: 400, triangulos: 2e6 }, celular: { fps: 30, llamadas: 200, triangulos: 6e5 } };
const MARGEN = .9; // Chrome sin ventana ronda 55 cuadros aunque sobre tarjeta: exigir 60 exactos reprobaría juegos sanos

/** De los tiempos entre cuadros (ms) saca promedio, el cuadro lento típico (percentil 95) y tirones. */
export function resumirCuadros(ms) {
  const v = ms.filter((x) => Number.isFinite(x) && x > 0); if (v.length < 10) return null;
  const o = [...v].sort((a, b) => a - b), suma = v.reduce((a, b) => a + b, 0), p = (q) => o[Math.min(o.length - 1, Math.floor(o.length * q))];
  return { cuadros: v.length, fps: 1000 * v.length / suma, mediana: p(.5), p95: p(.95), peor: o.at(-1), tirones: v.filter((x) => x > 100).length };
}

/** ¿Llega a la meta? Promedio con margen, y que el cuadro lento típico no dure el doble de lo que toca. */
export function juzgarFluidez(r, meta) {
  if (!r) return { resultado: NO_MEDIDO, detalle: "hubo muy pocos cuadros para opinar" };
  const datos = `${num(r.fps)} cuadros por segundo de ${meta} (95 de cada 100 cuadros tardan ${num(r.p95)} ms o menos; ${r.tirones} tirones de más de 100 ms)`;
  return { resultado: r.fps >= meta * MARGEN && r.p95 <= 2000 / meta ? PASA : NO_PASA, detalle: datos };
}

export async function medir({ juego, destino = "compu", meta = METAS[destino].fps, segundos = 8, capas = false, playwright = null, conVentana = false, espera = 45 }) {
  const { lista, anotar } = crearInforme(), M = METAS[destino], celular = destino === "celular", sesion = await crearSesion({ juego, playwright, conVentana, espera }); let dibuja = "";
  try {
    const p = await sesion.abrir(celular ? { ancho: 390, alto: 844, celular: true } : {}); const { j } = p;
    if (!p.listo) { anotar("abre", "Abre", NO_PASA, `el juego no quedó listo: ${p.motivo}`); return { lista, dibuja }; }
    dibuja = await nombreDelDibujante(p.pide); const falsa = sinTarjeta(dibuja);
    anotar("tarjeta", "Quién dibuja", falsa ? NO_MEDIDO : PASA, falsa ? `${dibuja || "desconocido"}: es el procesador, sin tarjeta gráfica. Los cuadros por segundo de aquí no valen.` : dibuja);
    anotar("carga", "Tiempo de carga", PASA, `${num(p.tardo)} s desde esta computadora; con internet real tarda más`, { bloquea: false, datos: { segundos: p.tardo } });

    // Reloj real: el juego corre solo y un jugador al azar lo mantiene ocupado.
    await j.reiniciar(7); const r = azar(7); let nivel0 = null, max = { llamadas: 0, triangulos: 0 }, fin = null;
    await p.pide(() => { const m = (globalThis.__medida = { t: [], sigue: true }); const f = (a) => { m.t.push(a); if (m.sigue) requestAnimationFrame(f); }; globalThis.__juego.seguir(); requestAnimationFrame(f); });
    await p.pagina.waitForTimeout(1200); await p.pide(() => { globalThis.__medida.t.length = 0; }); // el primer segundo compila y no cuenta
    for (const hasta = Date.now() + segundos * 1000; Date.now() < hasta;) {
      const a = r() * Math.PI * 2; await j.entrada(null); await j.entrada({ x: Math.sin(a), y: Math.cos(a), saltar: r() < .3 }); await p.pagina.waitForTimeout(400);
      fin = await p.pide(() => ({ i: globalThis.__juego.info(), e: globalThis.__juego.estado() })); nivel0 ??= fin.i.nivel; max = { llamadas: Math.max(max.llamadas, fin.i.llamadas ?? 0), triangulos: Math.max(max.triangulos, fin.i.triangulos ?? 0) };
      if (fin.e.resultado || (fin.e.pantalla && fin.e.pantalla !== "jugando")) await j.reiniciar(8);
    }
    const t = await p.pide(() => { globalThis.__medida.sigue = false; globalThis.__juego.detener(); return globalThis.__medida.t; }), resumen = resumirCuadros(t.slice(1).map((x, i) => x - t[i]));
    if (falsa) anotar("fluidez", "Fluidez", NO_MEDIDO, "sin tarjeta gráfica no opino: ni aprueba ni reprueba", { datos: resumen });
    else if (celular) anotar("fluidez", "Fluidez en celular", NO_MEDIDO, `esta computadora no es un teléfono; ábrelo en uno de gama media y busca ${meta} cuadros por segundo`, { datos: resumen });
    else { const f = juzgarFluidez(resumen, meta); anotar("fluidez", "Fluidez", f.resultado, f.detalle, { datos: resumen }); }
    if (nivel0 != null) anotar("nivel", "Calidad estable", fin.i.nivel < nivel0 ? NO_PASA : PASA, fin.i.nivel < nivel0 ? `el juego bajó su calidad de ${nivel0} a ${fin.i.nivel} para aguantar` : `nivel ${fin.i.nivel}, imagen de ${fin.i.ancho}×${fin.i.alto}`, { bloquea: false });
    for (const [k, n] of [["llamadas", "Llamadas de dibujo"], ["triangulos", "Triángulos"]]) anotar(k, n, !max[k] ? NO_MEDIDO : max[k] <= M[k] ? PASA : NO_PASA, max[k] ? `${num(max[k], 0)} por cuadro; punto de partida: hasta ${num(M[k], 0)}` : "info() no lo dice", { bloquea: false, datos: max[k] });

    // Costo de un cuadro. Leer un píxel obliga a terminar el dibujo: sirve para comparar versiones, no como costo exacto.
    const costo = () => p.pide(() => { const g = globalThis.__juego, gl = g.mundo?.renderer?.getContext?.(); if (!gl) return null; const px = new Uint8Array(4), v = []; for (let i = 0; i < 40; i++) { const a = performance.now(); g.dibujar(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 7) v.push(performance.now() - a); } return v.sort((a, b) => a - b)[v.length >> 1]; });
    const base = await costo(); anotar("costo", "Costo de un cuadro", base === null ? NO_MEDIDO : PASA, base === null ? "el juego no comparte su dibujante" : `${num(base, 2)} ms${falsa ? " con el procesador" : ""}; sirve para comparar antes y después, no como veredicto`, { bloquea: false, datos: base });
    if (capas && base !== null) {
      const ids = await p.pide(() => [...(globalThis.__juego.capas?.lista?.values?.() ?? [])].filter((c) => c.puesta).map((c) => ({ id: c.id, nombre: c.nombre }))), filas = [];
      for (const c of ids) { await p.pide((id) => { globalThis.__juego.capas.poner(id, false); }, c.id); const sin = await costo(); await p.pide((id) => { globalThis.__juego.capas.poner(id, true); }, c.id); filas.push({ ...c, ms: await costo() - sin }); }
      const ruido = Math.abs(await costo() - base); filas.sort((a, b) => b.ms - a.ms);
      anotar("capas", "Lo que cuesta cada capa", ids.length ? PASA : NO_MEDIDO, ids.length ? `${filas.map((f) => `${f.nombre} ${num(f.ms, 2)} ms`).join(", ")}. Diferencias menores a ${num(Math.max(.05, ruido), 2)} ms son ruido.` : "el juego no tiene capas", { bloquea: false, datos: filas });
    }
    if (p.errores.length) anotar("consola", "Sin errores al medir", NO_PASA, p.errores[0]);
  } catch (e) { if (!(e instanceof JuegoTrabado)) throw e; anotar("abre", "El juego responde", NO_PASA, e.message); } finally { await sesion.cerrar(); }
  return { lista, dibuja };
}

async function principal(argv) {
  const op = leerOpciones(argv, { valores: ["juego", "destino", "meta", "segundos", "espera", "playwright"], banderas: ["capas", "con-ventana", "exigir-todo"] });
  if (op.help) { process.stdout.write(AYUDA); return 0; }
  const destino = op.destino ?? "compu"; if (!Object.hasOwn(METAS, destino)) throw new ErrorDeUso(`--destino debe ser compu o celular, no «${destino}».`);
  const { lista, dibuja } = await medir({ juego: op.juego, destino, meta: numero(op, "meta", METAS[destino].fps, 10, 240), segundos: numero(op, "segundos", 8, 2, 120), capas: !!op.capas, playwright: op.playwright ?? null, conVentana: !!op["con-ventana"], espera: numero(op, "espera", 45, 2, 600) }), todo = !!op["exigir-todo"], codigo = codigoDe(lista, { todo });
  if (op.json) process.stdout.write(JSON.stringify({ ok: codigo === 0, destino, dibuja, revisiones: lista }, null, 2) + "\n");
  else process.stdout.write(textoInforme(`Medición de ${path.resolve(op.juego)} (${destino})`, lista, { todo, notas: ["Vale para esta computadora. Una máquina potente no dice nada de un celular."] }));
  return codigo;
}
if (esPrincipal(import.meta.url)) await ejecutar(principal);
