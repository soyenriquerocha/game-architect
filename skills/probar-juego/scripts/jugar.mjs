#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// jugar.mjs — juega el juego solo y dice qué pasa y qué no: consola, semilla, controles, partida que gana y que pierde,
// jugador al azar, pausa, ajustes, reinicio sin fugas y fotos. No juzga si es divertido: eso lo dice quien lo juega.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { azar, crearSesion, irAPantalla, JuegoTrabado } from "./lib/navegador.mjs";
import { ErrorDeUso, NO_MEDIDO, NO_PASA, PASA, codigoDe, crearInforme, ejecutar, esPrincipal, leerOpciones, leerTamanos, num, numero, textoInforme } from "./lib/informe.mjs";
import { leerPng, variacion } from "./lib/imagen.mjs";

const AYUDA = `Uso: node jugar.mjs --juego juego [opciones]
  --guion <archivo>       partida que gana y que pierde (pruebas/partida.mjs)
  --fotos <carpeta>       guarda fotos de cada pantalla y de las que pida el guion
  --tamano 1280x720       tamaño de las fotos; varios con coma: 1280x720,390x844
  --azar <segundos>       cuánto juega el jugador al azar, en segundos del juego (30; 0 lo apaga)
  --semilla <n>           semilla de las pruebas (7)
  --reinicios <n>         veces que reinicia para buscar fugas de memoria (10)
  --solo consola,gana,…   corre solo esas revisiones
  --exigir-todo           lo que no se pudo medir también detiene (para el cierre)
  --playwright <ruta>     carpeta node_modules donde está Playwright
  --espera <segundos>     cuánto esperar a que abra o responda (45)
  --con-ventana           deja ver el navegador
  --json                  resultado para otro programa
Revisiones: abre, consola, semilla, controles, gana, pierde, otra, azar, pausa, reinicio, ajustes, fotos.
Salida: 0 = pasa, 1 = algo no pasa, 2 = no se pudo correr. El guion es código tuyo y se ejecuta en esta computadora.
`;
const TODAS = ["abre", "consola", "semilla", "controles", "gana", "pierde", "otra", "azar", "pausa", "reinicio", "ajustes", "fotos"];

// ---------- cuentas puras: se prueban sin navegador ----------
/** Estado como texto comparable. NaN e infinito se conservan con su nombre. */
export const huella = (e, sin = []) => JSON.stringify(e, (k, v) => (sin.includes(k) ? undefined : typeof v === "number" && !Number.isFinite(v) ? String(v) : v));

/** Rutas del estado con números rotos: ['x', 'rivales.2.vida']. */
export function numerosRotos(e, ruta = "") {
  if (typeof e === "number") return Number.isFinite(e) ? [] : [ruta || "(estado)"];
  return e && typeof e === "object" ? Object.entries(e).flatMap(([k, v]) => numerosRotos(v, ruta ? `${ruta}.${k}` : k)) : [];
}

/** Primera diferencia entre dos estados, para que el informe diga qué cambió. */
export function primeraDiferencia(a, b, ruta = "") {
  if (Object.is(a, b)) return null;
  if (a && b && typeof a === "object" && typeof b === "object") { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = primeraDiferencia(a[k], b[k], ruta ? `${ruta}.${k}` : k); if (d) return d; } return null; }
  return `${ruta}: ${JSON.stringify(a)} contra ${JSON.stringify(b)}`;
}

const lugar = (e) => { const p = [e, e?.jugador, e?.pos, e?.posicion].find((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z ?? p.y)); return p ? [p.x, p.y ?? 0, p.z ?? 0] : null; };
/**
 * Atasco: el jugador empujó en tres direcciones o más durante `segundos` y no salió de un círculo chico.
 * `muestras` = [{ t, e, dir }], dir = null cuando no empuja. Devuelve { desde, x, z } o null; undefined si no hay posición.
 */
export function buscarAtasco(muestras, { segundos = 6, radio = .25 } = {}) {
  if (!muestras.some((m) => lugar(m.e))) return undefined;
  let ini = 0, dirs = new Set();
  for (let i = 0; i < muestras.length; i++) {
    const p = lugar(muestras[i].e), q = lugar(muestras[ini].e);
    if (!p || !q || muestras[i].corte || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > radio) { ini = i; dirs = new Set(); }
    if (muestras[i].dir != null) dirs.add(muestras[i].dir);
    if (muestras[i].t - muestras[ini].t >= segundos && dirs.size >= 3) return { desde: muestras[ini].t, x: q[0], z: q[2] };
  }
  return null;
}

/** ¿Algo creció con los reinicios? Compara la última medida contra la primera, tras una vuelta de calentamiento. */
export function buscarFuga(medidas, reinicios) {
  const a = medidas[0], b = medidas.at(-1), crece = [];
  // La memoria del navegador guarda cosas sueltas; por eso escuchas y nodos solo cuentan si crecen al menos uno por reinicio.
  for (const [k, minimo] of [["geometrias", 1], ["texturas", 1], ["objetos", 1], ["programas", reinicios], ["escuchas", reinicios], ["nodos", reinicios]]) if (Number.isFinite(a?.[k]) && Number.isFinite(b?.[k]) && b[k] - a[k] >= minimo) crece.push(`${k} ${a[k]} → ${b[k]}`);
  return crece;
}

export const nombreDeFoto = (n) => String(n ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

export async function cargarGuion(archivo) {
  const r = path.resolve(archivo);
  if (!fs.existsSync(r) || !fs.statSync(r).isFile()) throw new ErrorDeUso(`No existe el guion: ${r}. Mira references/guion-de-partida.md.`);
  let g; try { g = (await import(`${pathToFileURL(r).href}?v=${fs.statSync(r).mtimeMs}`)).default; } catch (e) { throw new ErrorDeUso(`El guion no se pudo leer: ${String(e.message).split("\n")[0]}`); }
  if (!g || typeof g !== "object" || Array.isArray(g)) throw new ErrorDeUso("El guion debe tener: export default { gana: async (j) => …, pierde: async (j) => …, fotos: [] }");
  for (const k of ["gana", "pierde"]) if (g[k] != null && typeof g[k] !== "function") throw new ErrorDeUso(`En el guion, «${k}» debe ser una función.`);
  if (g.fotos !== undefined && (!Array.isArray(g.fotos) || g.fotos.some((f) => !f || !nombreDeFoto(f.nombre) || (f.hacer != null && typeof f.hacer !== "function")))) throw new ErrorDeUso("En el guion, «fotos» debe ser una lista de { nombre, hacer }.");
  return g;
}

/** Jugador al azar: cambia de idea cada medio segundo; a veces salta, usa o se queda quieto. */
export async function jugarAlAzar(j, { segundos, semilla, cada = .5 }) {
  const r = azar(semilla), muestras = [], finales = []; let s = semilla, e = await j.reiniciar(s), t = 0, congelado = 0;
  const m = { muestras, finales, rotos: [], congelado: false, ultimo: e };
  while (t < segundos) {
    const quieto = r() < .1, dir = Math.floor(r() * 8), a = dir * Math.PI / 4;
    // Suelta y vuelve a poner: así saltar y usar cuentan como pulsaciones nuevas.
    await j.entrada(null); await j.entrada({ x: quieto ? 0 : Math.sin(a), y: quieto ? 0 : Math.cos(a), saltar: r() < .3, usar: r() < .2, correr: r() < .3 });
    const antes = e.pasos; e = await j.avanzar(cada); t += cada; m.ultimo = e;
    muestras.push({ t, e, dir: quieto ? null : dir });
    m.rotos = numerosRotos(e); if (m.rotos.length) break;
    if (!(e.pasos > antes) && ++congelado > 2) { m.congelado = true; break; }
    if (e.resultado || (e.pantalla && e.pantalla !== "jugando")) { if (e.resultado) finales.push(e.resultado); e = await j.reiniciar(++s); muestras.push({ t, e, dir: null, corte: true }); }
  }
  await j.entrada(null); m.segundos = t; return m;
}

// ---------- las revisiones ----------
async function medirMemoria(p) {
  const info = await p.j.info(), extra = await p.pide(() => { const m = globalThis.__juego.mundo; let objetos; if (m?.scene?.traverse) { objetos = 0; m.scene.traverse(() => objetos++); } return { objetos, programas: m?.renderer?.info?.programs?.length }; });
  let cdp = {}; try { p.cdp ??= await p.contexto.newCDPSession(p.pagina); await p.cdp.send("Performance.enable"); await p.cdp.send("HeapProfiler.collectGarbage"); const { metrics } = await p.cdp.send("Performance.getMetrics"), v = (n) => metrics.find((m) => m.name === n)?.value; cdp = { escuchas: v("JSEventListeners"), nodos: v("Nodes"), megas: v("JSHeapUsedSize") / 1048576 }; } catch { /* sin esa puerta, quedan las cuentas del juego */ }
  return { geometrias: info?.geometrias, texturas: info?.texturas, ...extra, ...cdp };
}

export async function jugar({ juego, guion = null, fotos = null, tamanos = [{ ancho: 1280, alto: 720, nombre: "1280x720" }], segundosAzar = 30, semilla = 7, reinicios = 10, solo = TODAS, playwright = null, conVentana = false, espera = 45 }) {
  const informe = crearInforme(), { anotar } = informe, va = (k) => solo.includes(k), archivos = [], errores = [], avisos = [];
  const sesion = await crearSesion({ juego, playwright, conVentana, espera });
  const guarda = async (id, nombre, f) => { if (!va(id)) return; try { await f(nombre); } catch (e) { anotar(id, nombre, NO_PASA, String(e.message).split("\n")[0]); if (e instanceof JuegoTrabado) throw e; } };
  let p = null; const junta = (q) => { errores.push(...q.errores.splice(0)); avisos.push(...q.avisos.splice(0)); };
  try {
    p = await sesion.abrir({ ancho: 1280, alto: 720 }); const { j, pagina } = p;
    if (!p.listo) { junta(p); anotar("abre", "Abre", NO_PASA, `el juego no quedó listo: ${p.motivo}.${errores.length ? ` Primer error: ${errores[0]}` : ""}`); return { informe, archivos, sesion: { canal: sesion.canal } }; }
    if (va("abre")) anotar("abre", "Abre", PASA, `listo en ${num(p.tardo)} s`);

    // La misma secuencia de teclas, siempre igual: seis segundos con giros y saltos.
    const TECLAS = [{ y: 1 }, { x: 1, y: .5, saltar: true }, { x: -1 }, { y: -1, usar: true }, { x: .7, y: .7, saltar: true, correr: true }, { y: 1 }];
    const secuencia = async (s, con = true) => { await j.reiniciar(s); let e; for (const t of TECLAS) { await j.entrada(con ? t : null); e = await j.avanzar(1); } await j.entrada(null); return e; };
    await guarda("semilla", "Misma semilla, mismo estado", async (n) => {
      const a = await secuencia(semilla), b = await secuencia(semilla); let d = huella(a) === huella(b) ? null : primeraDiferencia(a, b), cuando = "al repetir la partida";
      if (!d) { junta(p); if (!(await p.recargar())) return anotar("semilla", n, NO_PASA, `al recargar no abrió: ${p.motivo}`); const c = await secuencia(semilla); cuando = "al recargar la página"; d = huella(a) === huella(c) ? null : primeraDiferencia(a, c); }
      const otra = d ? null : await secuencia(semilla + 1);
      if (d) anotar("semilla", n, NO_PASA, `${cuando} cambió ${d}. Busca Math.random() o la hora dentro de paso().`);
      else anotar("semilla", n, PASA, `6 s iguales en 3 corridas (${a.pasos} pasos)${huella(otra) === huella(a) ? "; ojo: otra semilla da exactamente lo mismo" : ""}`);
    });
    await guarda("controles", "Los controles mueven algo", async (n) => {
      const con = await secuencia(semilla), sin = await secuencia(semilla, false), d = primeraDiferencia(sin, con);
      if (d) anotar("controles", n, PASA, `con teclas y sin teclas cambia ${d}`); else anotar("controles", n, NO_PASA, "seis segundos de teclas dejaron el mismo estado que no tocar nada");
    });

    let terminada = false;
    for (const cual of ["gana", "pierde"]) await guarda(cual, `Partida que ${cual}`, async (n) => {
      if (!guion) return anotar(cual, n, NO_MEDIDO, "falta --guion pruebas/partida.mjs");
      if (guion[cual] === null) return anotar(cual, n, NO_MEDIDO, `el guion dice «${cual}: null»: este juego no tiene ese final`);
      if (!guion[cual]) return anotar(cual, n, NO_PASA, `el guion no trae «${cual}». Si el juego no tiene ese final, escribe ${cual}: null`);
      const s0 = p.segundos, t0 = Date.now(), e0 = await j.reiniciar(semilla);
      if (e0.resultado) return anotar(cual, n, NO_PASA, `recién reiniciado ya trae resultado «${e0.resultado}»`);
      await guion[cual](j); const e = await j.estado(); await j.entrada(null);
      const dur = p.segundos - s0, real = (Date.now() - t0) / 1000;
      if (e.resultado !== cual) return anotar(cual, n, NO_PASA, `tras ${num(dur)} s de juego el resultado es ${e.resultado ? `«${e.resultado}»` : "ninguno"}; último estado ${huella(e).slice(0, 260)}`);
      if (e.pantalla && e.pantalla !== "fin") return anotar(cual, n, NO_PASA, `el resultado es «${cual}» pero la pantalla sigue en «${e.pantalla}»: quien juega no se entera`);
      terminada = true; anotar(cual, n, PASA, `${num(dur)} s de juego en ${num(real)} s reales`, { datos: { segundos: +dur.toFixed(2), reales: +real.toFixed(2) } });
    });
    await guarda("otra", "Volver a jugar desde el final", async (n) => {
      if (!terminada) { const como = await irAPantalla(p, "fin", { semilla }); if (como !== "jugando") return anotar("otra", n, NO_MEDIDO, como ? "no llegué al final sin un guion" : "no hay pantalla «fin»"); }
      const b = pagina.locator('[data-pantalla="fin"] button').filter({ visible: true }).first();
      if (!(await b.count())) return anotar("otra", n, NO_PASA, "la pantalla final no tiene ningún botón a la vista");
      const rotulo = (await b.innerText()).trim(); await b.click({ timeout: 5000 }); const e = await j.avanzar(.5);
      if (e.pantalla === "jugando" && !e.resultado) anotar("otra", n, PASA, `«${rotulo}» empieza otra partida`); else anotar("otra", n, NO_PASA, `«${rotulo}» dejó pantalla «${e.pantalla}» y resultado ${e.resultado ?? "ninguno"}`);
    });

    if (segundosAzar > 0) await guarda("azar", "Jugador al azar", async (n) => {
      const ya = p.errores.length, m = await jugarAlAzar(j, { segundos: segundosAzar, semilla }), nuevos = p.errores.slice(ya), at = buscarAtasco(m.muestras), alto = m.muestras.map((x) => lugar(x.e)?.[1]).filter(Number.isFinite);
      const mal = [];
      if (nuevos.length) mal.push(`${nuevos.length} errores: ${nuevos[0]}`);
      if (m.rotos.length) mal.push(`números rotos (NaN o infinito) en ${m.rotos.slice(0, 4).join(", ")} a los ${num(m.segundos)} s`);
      if (m.congelado) mal.push("la partida dejó de avanzar");
      if (at) mal.push(`atorado desde el segundo ${num(at.desde)} en x ${num(at.x)}, z ${num(at.z)}`);
      if (alto.some((y) => Math.abs(y) > 1000)) mal.push(`salió del mundo (altura ${num(alto.find((y) => Math.abs(y) > 1000))} m)`);
      anotar("azar", n, mal.length ? NO_PASA : PASA, mal.length ? mal.join("\n") : `${num(m.segundos)} s sin errores${at === undefined ? "; atascos sin medir: estado() no trae x y z" : " ni atascos"}; terminó ${m.finales.length} partidas`);
    });

    await guarda("pausa", "Pausa y sigue", async (n) => {
      if (await irAPantalla(p, "pausa", { semilla }) !== "jugando") return anotar("pausa", n, NO_PASA, "ni Escape ni el botón de pausa llevan a la pantalla «pausa»");
      const a = await j.estado(); await j.entrada({ y: 1, saltar: true }); const b = await j.avanzar(2); await j.entrada(null); const d = primeraDiferencia(JSON.parse(huella(a, ["pasos"])), JSON.parse(huella(b, ["pasos"])));
      if (d) return anotar("pausa", n, NO_PASA, `en pausa el juego siguió: ${d}`);
      const s = pagina.locator('[data-pantalla="pausa"] [data-ir="jugando"]').filter({ visible: true }).first();
      if (await s.count()) await s.click({ timeout: 5000 }); else await pagina.keyboard.press("Escape");
      await j.avanzar(.05); await j.entrada({ y: 1 }); const c = await j.avanzar(1); await j.entrada(null);
      if (c.pantalla !== "jugando") return anotar("pausa", n, NO_PASA, `al seguir quedó en «${c.pantalla}»`);
      anotar("pausa", n, primeraDiferencia(JSON.parse(huella(b, ["pasos", "pantalla"])), JSON.parse(huella(c, ["pasos", "pantalla"]))) ? PASA : NO_PASA, "2 s en pausa sin moverse; al seguir, la partida continúa");
    });

    await guarda("reinicio", `Reiniciar ${reinicios} veces sin juntar basura`, async (n) => {
      const medidas = [];
      for (let i = 0; i <= reinicios + 1; i++) { await j.reiniciar(semilla); await j.entrada({ y: 1, x: .3, saltar: true }); await j.avanzar(2, true); await j.entrada(null); if (i === 1 || i === reinicios + 1) { await j.reiniciar(semilla); medidas.push(await medirMemoria(p)); } }
      const [a, b] = medidas, f = buscarFuga(medidas, reinicios);
      if (!Number.isFinite(a.geometrias) || !Number.isFinite(a.texturas)) return anotar("reinicio", n, NO_MEDIDO, "info() no trae geometrias y texturas");
      anotar("reinicio", n, f.length ? NO_PASA : PASA, f.length ? `creció ${f.join(", ")}. Falta liberar algo en desmontar().` : `geometrías ${a.geometrias} → ${b.geometrias}, texturas ${a.texturas} → ${b.texturas}${Number.isFinite(a.objetos) ? `, objetos ${a.objetos} → ${b.objetos}` : ""}${Number.isFinite(a.megas) ? `, memoria ${num(a.megas)} → ${num(b.megas)} MB` : ""}`, { datos: { antes: a, despues: b } });
    });

    await guarda("ajustes", "Ajustes: se mueven y se recuerdan", async (n) => {
      const como = await irAPantalla(p, "ajustes", { semilla }); if (!como) return anotar("ajustes", n, NO_MEDIDO, "no hay pantalla «ajustes»");
      if (como === "forzada") return anotar("ajustes", n, NO_PASA, "ningún botón visible lleva a la pantalla «ajustes»");
      const leer = () => p.pide(() => [...document.querySelectorAll('[data-pantalla="ajustes"] input, [data-pantalla="ajustes"] select')].map((n) => (n.type === "checkbox" ? n.checked : n.value))), ya = p.errores.length, antes = await leer();
      if (!antes.length) return anotar("ajustes", n, NO_PASA, "la pantalla de ajustes no tiene controles");
      await p.pide(() => { for (const n of document.querySelectorAll('[data-pantalla="ajustes"] input, [data-pantalla="ajustes"] select')) { if (n.type === "checkbox") n.click(); else { if (n.type === "range") n.value = +n.value > (+n.min + +n.max) / 2 ? n.min : n.max; else if (n.options) n.selectedIndex = (n.selectedIndex + 1) % n.options.length; n.dispatchEvent(new Event("input", { bubbles: true })); n.dispatchEvent(new Event("change", { bubbles: true })); } } });
      const puestos = await leer(); await j.avanzar(.5, true); const sale = pagina.locator('[data-pantalla="ajustes"] button').filter({ visible: true }).last();
      if (!(await sale.count())) return anotar("ajustes", n, NO_PASA, "no hay botón para salir de ajustes");
      await sale.click({ timeout: 5000 }); const e = await j.estado(); if (e.pantalla === "ajustes") return anotar("ajustes", n, NO_PASA, "el botón no sale de ajustes");
      await j.reiniciar(semilla); await j.avanzar(2, true); if (p.errores.length > ya) return anotar("ajustes", n, NO_PASA, `con los ajustes cambiados hay un error: ${p.errores[ya]}`);
      junta(p); await p.recargar(); const luego = p.listo ? await leer() : null; await p.pide(() => { try { localStorage.clear(); } catch { /* sin guardado */ } });
      anotar("ajustes", n, huella(luego) === huella(puestos) ? PASA : NO_PASA, huella(luego) === huella(puestos) ? `${antes.length} controles cambian y siguen igual al recargar` : `al recargar no se recordaron: ${huella(puestos)} contra ${huella(luego)}`);
    });
    junta(p); await p.cerrar(); p = null;

    if (fotos && va("fotos")) await guarda("fotos", "Fotos", async (n) => {
      fs.mkdirSync(fotos, { recursive: true }); const vacias = [], fallas = [];
      const lista = [{ nombre: "titulo", ir: "titulo" }, { nombre: "jugando", hacer: async (j) => { await j.reiniciar(semilla); await j.entrada({ y: 1 }); await j.avanzar(1.5); } }, { nombre: "pausa", ir: "pausa" }, { nombre: "ajustes", ir: "ajustes" }, { nombre: "fin", ir: "fin", gana: true }, ...(guion?.fotos ?? [])];
      for (const t of tamanos) {
        p = await sesion.abrir({ ancho: t.ancho, alto: t.alto, celular: t.ancho < 600 || t.alto < 500 }); if (!p.listo) { fallas.push(`${t.nombre}: ${p.motivo}`); await p.cerrar(); continue; }
        for (const f of lista) try {
          await p.recargar(); // página limpia: un letrero de la foto anterior no debe salir en esta
          // El final se retrata ganando de verdad cuando hay guion: es la pantalla que más importa.
          if (f.gana && guion?.gana) { await p.j.reiniciar(semilla); await guion.gana(p.j); } else if (f.ir) { if (!(await irAPantalla(p, f.ir, { semilla }))) continue; } else { await p.j.reiniciar(semilla); await f.hacer?.(p.j); }
          await p.j.avanzar(.05, true); const r = path.join(fotos, `${nombreDeFoto(f.nombre)}-${t.nombre}.png`), png = await p.foto({ scale: "css" }); await p.j.entrada(null); fs.writeFileSync(r, png); archivos.push(r); if (variacion(leerPng(png)) < .01) vacias.push(path.basename(r));
        } catch (e) { fallas.push(`${f.nombre} ${t.nombre}: ${String(e.message).split("\n")[0]}`); if (e instanceof JuegoTrabado) throw e; }
        junta(p); await p.cerrar(); p = null;
      }
      const mal = [...(vacias.length ? [`de un solo color: ${vacias.join(", ")}`] : []), ...fallas];
      anotar("fotos", n, mal.length ? NO_PASA : PASA, mal.length ? mal.join("\n") : `${archivos.length} en ${fotos}. Faltan tus ojos: míralas una por una.`);
    }); else if (va("fotos")) anotar("fotos", "Fotos", NO_MEDIDO, "falta --fotos <carpeta>", { bloquea: false });
  } catch (e) { if (!(e instanceof JuegoTrabado)) throw e; if (!informe.lista.some((r) => r.detalle === e.message)) anotar("abre", "El juego responde", NO_PASA, e.message); } finally { if (p) junta(p); await sesion.cerrar(); }
  if (va("consola")) { const u = [...new Set(errores)], w = [...new Set(avisos)]; anotar("consola", "Consola limpia", errores.length ? NO_PASA : PASA, errores.length ? `${errores.length} errores: ${u.slice(0, 3).join("\n")}` : `0 errores${w.length ? `, ${w.length} avisos distintos: ${w[0].slice(0, 160)}` : ""}`); }
  return { informe, archivos, sesion: { canal: sesion.canal } };
}

async function principal(argv) {
  const op = leerOpciones(argv, { valores: ["juego", "guion", "fotos", "tamano", "azar", "semilla", "reinicios", "solo", "espera", "playwright"], banderas: ["exigir-todo", "con-ventana"] });
  if (op.help) { process.stdout.write(AYUDA); return 0; }
  const solo = op.solo ? op.solo.split(",").map((s) => s.trim()) : TODAS, raro = solo.find((s) => !TODAS.includes(s)); if (raro !== undefined) throw new ErrorDeUso(`No conozco la revisión «${raro}». Hay: ${TODAS.join(", ")}.`);
  if (op.fotos && fs.existsSync(op.fotos) && !fs.statSync(op.fotos).isDirectory()) throw new ErrorDeUso(`--fotos debe ser una carpeta: ${op.fotos}`);
  const opciones = { juego: op.juego, fotos: op.fotos ? path.resolve(op.fotos) : null, tamanos: leerTamanos(op.tamano ?? "1280x720"), segundosAzar: numero(op, "azar", 30, 0, 600), semilla: Math.round(numero(op, "semilla", 7, 0, 1e6)), reinicios: Math.round(numero(op, "reinicios", 10, 1, 100)), solo, playwright: op.playwright ?? null, conVentana: !!op["con-ventana"], espera: numero(op, "espera", 45, 2, 600), guion: op.guion ? await cargarGuion(op.guion) : null };
  const { informe, archivos, sesion } = await jugar(opciones), todo = !!op["exigir-todo"], codigo = codigoDe(informe.lista, { todo });
  if (op.json) process.stdout.write(JSON.stringify({ ok: codigo === 0, navegador: sesion.canal, revisiones: informe.lista, fotos: archivos }, null, 2) + "\n");
  else process.stdout.write(textoInforme(`Partida de prueba de ${path.resolve(op.juego)}`, informe.lista, { todo, notas: [...archivos.map((a) => `Foto: ${a}`), "Esto no dice si es divertido: eso lo decide quien lo juega dos minutos."] }));
  return codigo;
}
if (esPrincipal(import.meta.url)) await ejecutar(principal);
