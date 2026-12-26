#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// capas.mjs — quita y pone cada capa del juego, una por una, con todo lo demás igual. Toma la foto con y sin ella, dice
// cuánto cambió la imagen y cuánto costó dibujarla. La que no se nota, sale. Solo escribe fotos en --fotos.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const AYUDA = `Uso: node capas.mjs --juego juego [opciones]

  --juego CARPETA     carpeta con index.html
  --fotos CARPETA     dónde dejar las fotos (por defecto pruebas/fotos/capas)
  --segundo N         en qué segundo de la partida se compara (por defecto 2)
  --guion ARCHIVO     usa las \`fotos\` de pruebas/partida.mjs como momentos: sirve si una capa solo sale con lluvia o de noche
  --capa a,b          revisa solo esas capas
  --tamano 1280x720   tamaño de la foto
  --playwright RUTA   carpeta node_modules donde está Playwright
  --json              salida para programas
  --help              esta ayuda

Sale con 0 si toda capa se nota, 1 si alguna no se nota o no se puede quitar, 2 si el uso es incorrecto.`;

// Criterio propio, punto de partida: con menos que esto, poca gente distingue las dos fotos.
export const SE_NOTA = { area: 1, cambio: 1 }; // % de la imagen que cambió a la vista, o cambio medio de 0 a 255
const A_LA_VISTA = 8; // diferencia por canal, de 0 a 255, para contar un píxel como cambiado
const RONDAS = 7, CUADROS = 12; // para el costo: se alterna con y sin, y se usa la mediana

/** Compara dos fotos ya leídas: { cambio: medio 0-255, area: % de píxeles distintos a la vista }. */
export function comparar(a, b) {
  if (a.ancho !== b.ancho || a.alto !== b.alto) throw new Error("Las dos fotos no miden lo mismo.");
  let suma = 0, vistos = 0; const n = a.ancho * a.alto;
  for (let i = 0; i < n; i++) { const p = i * a.canales, q = i * b.canales, x = Math.abs(a.datos[p] - b.datos[q]), y = Math.abs(a.datos[p + 1] - b.datos[q + 1]), z = Math.abs(a.datos[p + 2] - b.datos[q + 2]); suma += (x + y + z) / 3; if (Math.max(x, y, z) >= A_LA_VISTA) vistos++; }
  return { cambio: +(suma / n).toFixed(2), area: +((vistos / n) * 100).toFixed(1) };
}
/** ruido: lo que cambian dos fotos del mismo estado; se descuenta para no premiar a una capa por el azar. */
export function seNota(m, ruido = { cambio: 0, area: 0 }) { return m.area - ruido.area >= SE_NOTA.area || m.cambio - ruido.cambio >= SE_NOTA.cambio; }
const mediana = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
const limpio = (s) => String(s).replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 60) || "momento";

async function bibliotecas() {
  const donde = new URL("../../probar-juego/scripts/lib/", import.meta.url);
  try { return Object.assign({}, ...(await Promise.all(["navegador.mjs", "informe.mjs", "imagen.mjs"].map((f) => import(new URL(f, donde).href))))); }
  catch { throw Object.assign(new Error("Necesito la skill probar-juego al lado de escena (ahí vive el navegador de pruebas). Si exportaste las skills, exporta también probar-juego."), { codigo: 2 }); }
}

async function leerMomentos(guion, segundo) {
  if (!guion) return [{ nombre: "partida", hacer: async (j) => j.avanzar(segundo) }];
  let m; try { m = (await import(pathToFileURL(path.resolve(guion)).href)).default; } catch (e) { throw Object.assign(new Error(`No pude leer el guion ${guion}: ${String(e.message).split("\n")[0]}`), { codigo: 2 }); }
  const l = Array.isArray(m?.fotos) ? m.fotos.filter((f) => typeof f?.hacer === "function") : [];
  if (!l.length) throw Object.assign(new Error(`${guion} no trae \`fotos\` con { nombre, hacer }.`), { codigo: 2 });
  return l;
}

export async function revisarCapas({ juego, fotos, segundo = 2, guion = null, solo = null, tamano = { ancho: 1280, alto: 720 }, playwright = null }) {
  const B = await bibliotecas(), momentos = await leerMomentos(guion, segundo), ses = await B.crearSesion({ juego, playwright });
  try {
    const p = await ses.abrir(tamano); if (!p.listo) throw new Error(`El juego no abrió: ${p.motivo}${p.errores.length ? ` · ${p.errores[0]}` : ""}`);
    const todas = await p.pide(() => { const c = globalThis.__juego.capas; return c?.lista ? [...c.lista.values()].map(({ id, nombre, donde, debeVerse, puesta }) => ({ id, nombre, donde, debeVerse, puesta })) : null; });
    if (!todas?.length) throw new Error("El juego no tiene capas registradas: usa mundo.capas.agregar(id, …).");
    const falta = solo?.find((s) => !todas.some((c) => c.id === s)); if (falta) throw Object.assign(new Error(`No existe la capa «${falta}». Hay: ${todas.map((c) => c.id).join(", ")}`), { codigo: 2 });
    const capas = solo ? todas.filter((c) => solo.includes(c.id)) : todas, dibuja = await B.nombreDelDibujante(p.pide), conTarjeta = !B.sinTarjeta(dibuja);
    await p.pagina.addStyleTag({ content: "body>*:not(canvas){visibility:hidden!important}" }); // letras y botones no cuentan como cambio
    // Cada toma empieza la partida de cero, con el reloj del dibujo en cero: así solo cambia la capa.
    const preparar = async (m, cambio) => {
      await p.pide((c) => { const J = globalThis.__juego; J.capas.plana(false); for (const [id, si] of c.base) J.capas.poner(id, si); if (c.plana) J.capas.plana(true); else if (c.id) J.capas.poner(c.id, c.si); J.mundo.uniforms.uTime.value = 0; }, { base: todas.map((c) => [c.id, c.puesta]), ...cambio });
      await p.j.reiniciar(1); await m.hacer(p.j); await p.j.entrada(null); await p.pide(() => { globalThis.__juego.mundo.uniforms.uTime.value = 40; globalThis.__juego.dibujar(); });
    };
    fs.mkdirSync(fotos, { recursive: true }); const salida = capas.map((c) => ({ ...c, mejor: null, momentos: [] })), ruidos = [];
    for (const m of momentos) {
      const nom = momentos.length > 1 ? `${limpio(m.nombre)}-` : "", toma = async (cambio, archivo) => { await preparar(m, cambio); const f = await p.foto(); if (archivo) fs.writeFileSync(path.join(fotos, `${nom}${archivo}.png`), f); return B.leerPng(f); };
      await preparar(m, {}); // una vuelta de calentamiento: la cámara llega con sus resortes ya asentados
      const juntas = await toma({}, "todas"), ruido = comparar(juntas, await toma({})); ruidos.push({ momento: m.nombre, ...ruido }); await toma({ plana: true }, "plana");
      for (const c of salida) {
        const otra = await toma({ id: c.id, si: !c.puesta }, `${limpio(c.id)}-${c.puesta ? "sin" : "con"}`), d = { momento: m.nombre, ...comparar(juntas, otra) }; d.nota = seNota(d, ruido);
        d.quedo = await p.pide(([id, si]) => globalThis.__juego.capas.activa(id) === si, [c.id, !c.puesta]); c.momentos.push(d); if (!c.mejor || d.cambio > c.mejor.cambio) c.mejor = d;
      }
    }
    // Costo, en el momento donde más se notó cada capa.
    for (const c of salida) {
      const m = momentos.find((x) => x.nombre === c.mejor.momento), t = { con: [], sin: [] }, info = {};
      for (const si of [true, false]) { await preparar(m, { id: c.id, si }); info[si ? "con" : "sin"] = await p.pide(() => globalThis.__juego.info()); }
      if (conTarjeta) for (let r = 0; r < RONDAS; r++) for (const si of r % 2 ? [true, false] : [false, true]) t[si ? "con" : "sin"].push(await p.pide(([id, si, n]) => { const J = globalThis.__juego, gl = J.mundo.renderer.getContext(), px = new Uint8Array(4), espera = () => { J.mundo.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; J.capas.poner(id, si); J.avanzar(1 / 30); espera(); const a = performance.now(); for (let i = 0; i < n; i++) J.dibujar(); espera(); return (performance.now() - a) / n; }, [c.id, si, CUADROS]));
      c.costo = { ms: conTarjeta ? +Math.max(0, mediana(t.con) - mediana(t.sin)).toFixed(2) : null, total: conTarjeta ? +mediana(t.con).toFixed(2) : null, llamadas: info.con.llamadas - info.sin.llamadas, triangulos: info.con.triangulos - info.sin.triangulos };
      c.nota = c.momentos.some((d) => d.nota); c.seQuita = c.momentos.every((d) => d.quedo);
    }
    return { ok: salida.every((c) => c.nota && c.seQuita) && !p.errores.length, fotos: path.resolve(fotos), dibuja, conTarjeta, ruido: ruidos, capas: salida.map(({ mejor, ...c }) => ({ ...c, cambio: mejor.cambio, area: mejor.area, momento: mejor.momento })), errores: p.errores };
  } finally { await ses.cerrar(); }
}

export function texto(r) {
  const t = ["Cada capa contra la misma imagen sin ella:"];
  for (const c of [...r.capas].sort((a, b) => b.cambio - a.cambio)) t.push(`  ${(!c.seQuita ? "NO SE QUITA" : c.nota ? "SE NOTA" : "NO SE NOTA").padEnd(12)}${c.id.padEnd(16)} cambia ${String(c.area).padStart(5)} % de la imagen (medio ${c.cambio}) · ${c.costo.ms === null ? "costo sin medir" : `${c.costo.ms} ms`} · ${c.costo.llamadas >= 0 ? "+" : ""}${c.costo.llamadas} órdenes de dibujo${c.puesta ? "" : " · estaba apagada"}\n              debe verse: ${c.debeVerse || "[FALTA: escribe debeVerse en capas.agregar]"}`);
  if (!r.conTarjeta) t.push("Sin tarjeta gráfica: los milisegundos no se midieron.");
  else t.push("Los milisegundos son de esta computadora: sirven para ordenar capas, no para predecir un celular.");
  for (const e of r.errores) t.push(`  error del juego: ${e}`);
  const no = r.capas.filter((c) => !c.nota).map((c) => c.id); if (no.length) t.push(`No se notan: ${no.join(", ")}. Mira sus fotos; súbelas, cambia el momento (--segundo o --guion) o quítalas.`);
  t.push(`Fotos: ${r.fotos}`, "Que cambie no quiere decir que mejore: eso lo decides tú viendo las dos fotos."); return t.join("\n") + "\n";
}

export async function principal(argv = process.argv.slice(2)) {
  if (argv.includes("--help") || argv.includes("-h")) { process.stdout.write(AYUDA + "\n"); return 0; }
  const B = await bibliotecas(), op = B.leerOpciones(argv, { valores: ["juego", "fotos", "segundo", "guion", "capa", "tamano", "playwright"] }), juego = B.revisarCarpeta(op.juego), [tamano] = B.leerTamanos(op.tamano ?? "1280x720");
  const r = await revisarCapas({ juego, fotos: op.fotos ?? "pruebas/fotos/capas", segundo: B.numero(op, "segundo", 2, 0, 600), guion: op.guion ?? null, solo: op.capa ? op.capa.split(",").map((s) => s.trim()).filter(Boolean) : null, tamano, playwright: op.playwright ?? null });
  process.stdout.write(op.json ? JSON.stringify(r, null, 2) + "\n" : texto(r)); return r.ok ? 0 : 1;
}

const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  try { process.exitCode = await principal(); } catch (e) {
    const m = String(e?.message ?? e).split("\n")[0]; if (process.argv.includes("--json")) process.stdout.write(JSON.stringify({ ok: false, error: m }, null, 2) + "\n"); else process.stderr.write(`${m}\n`); process.exitCode = e?.codigo ?? 1;
  }
}
