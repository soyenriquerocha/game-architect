#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// revisar-diversion.mjs — DIVERSION.md contesta por qué alguien jugaría y qué decide. Con --gris exige además la prueba en
// cajas grises y su veredicto. Revisa que esté contestado, no que divierta: eso lo dice quien juega. Sin red.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AYUDA = `revisar-diversion.mjs: revisa DIVERSION.md antes de construir (fase 3) y tras las cajas grises (fase 6).

  node revisar-diversion.mjs --nueva                 escribe DIVERSION.md vacío; no pisa uno que ya exista
  node revisar-diversion.mjs                         las respuestas del plan (fase 3)
  node revisar-diversion.mjs --gris                  además, la prueba en cajas grises (fase 6)

  --archivo RUTA    por defecto DIVERSION.md
  --tipo T          juego (por defecto) o escena
  --json            salida para programas
  --help            esta ayuda

Sale con 0 si pasa, 1 si falta algo o el veredicto es «cambia», 2 si el uso es incorrecto.
`;
const DECISIONES = 3, HUECO = /\[FALTA/; // tres decisiones es criterio nuestro para un juego de cinco a diez minutos

const GRIS = `## Prueba en cajas grises
Se llena en la fase 6, después de jugar.
- Quién jugó: [FALTA: cuántas personas y si ya conocían el juego]
- ¿Otra vez?: [FALTA: sí o no, sin que se lo pidieras]
- Qué decidió: [FALTA: una decisión que tomó y por qué, con sus palabras]
- Dónde se aburrió: [FALTA: el momento exacto, o «en ninguno»]
- Jugar sin decidir: [FALTA: qué salió en estrategias.mjs]
- Veredicto: [FALTA: sigue o cambia]
`;
export const PLANTILLA = {
  juego: `# Diversión

Por qué alguien jugaría esto y qué decide mientras juega. Los títulos no se cambian: un script los revisa.

## La emoción y su regla
- Emoción: [FALTA: una]
- Regla que la provoca: [FALTA: qué regla hace sentir eso, aunque todo sea una caja gris]

## Decisiones
Un renglón por opción; la decisión se repite en cada una de sus opciones.

| Decisión | Opción | Qué gana | Qué cuesta | Cuándo conviene |
|---|---|---|---|---|
| [FALTA] | [FALTA] | [FALTA] | [FALTA] | [FALTA] |

## Por qué otra partida
- [FALTA: qué se puede hacer distinto o mejor la segunda vez]

## Qué se aprende
- [FALTA: qué hace bien en el minuto cinco que no sabía hacer en el uno]

## Dónde se puede aburrir
| Momento | Por qué | Qué hacemos |
|---|---|---|
| [FALTA] | [FALTA] | [FALTA] |

## Sin trucos
- [FALTA: confirma que no castiga por no volver, no obliga a repetir por repetir y no cobra por saltar esperas]

${GRIS}`,
  escena: `# Diversión

Por qué alguien se quedaría mirando esto. Los títulos no se cambian: un script los revisa.

## La emoción y su regla
- Emoción: [FALTA: una]
- Regla que la provoca: [FALTA: qué cambia o qué responde para que se sienta eso]

## Qué se descubre
- [FALTA: algo que no se ve al entrar]
- [FALTA: otra cosa]

## Por qué otra partida
- [FALTA: qué sería distinto al volver]

## Dónde se puede aburrir
| Momento | Por qué | Qué hacemos |
|---|---|---|
| [FALTA] | [FALTA] | [FALTA] |
`,
};

const seccion = (texto, titulo) => new RegExp(`^##\\s+${titulo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$([\\s\\S]*?)(?=^##\\s|(?![\\s\\S]))`, "im").exec(texto)?.[1] ?? null;
const puntos = (s) => s.split(/\r?\n/).map((l) => /^\s*[-*]\s+(.+)$/.exec(l)?.[1].trim()).filter(Boolean);
const filas = (s) => s.split(/\r?\n/).filter((l) => /^\s*\|/.test(l)).slice(2).map((l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
const dato = (s, nombre) => puntos(s).map((p) => /^([^:]+):\s*(.*)$/.exec(p)).find((m) => m && m[1].trim().toLowerCase() === nombre.toLowerCase())?.[2].trim() ?? "";
const plano = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, "").trim();
const sinCosto = (s) => /^(nada|ninguno|ninguna|no cuesta( nada)?|gratis|)$/.test(plano(s));

/** Problemas de la tabla de decisiones. */
export function revisarDecisiones(texto) {
  const p = [], grupos = new Map();
  for (const [decision = "", opcion = "", gana = "", cuesta = "", cuando = ""] of filas(texto)) {
    if ([decision, opcion, gana, cuesta, cuando].some((c) => HUECO.test(c))) continue; // el hueco ya se avisa aparte
    if (!decision || !opcion) { p.push("Un renglón de Decisiones no dice qué se decide o qué opción es."); continue; }
    const k = plano(decision); if (!grupos.has(k)) grupos.set(k, { nombre: decision, opciones: [] });
    grupos.get(k).opciones.push({ opcion, gana, cuesta, cuando });
  }
  if (grupos.size < DECISIONES) p.push(`Hay ${grupos.size} decisión(es) completas; van por lo menos ${DECISIONES}. Ir de un punto a otro no es decidir.`);
  for (const { nombre, opciones } of grupos.values()) {
    if (opciones.length < 2) { p.push(`«${nombre}» tiene una sola opción: es una orden, no una decisión.`); continue; }
    const momentos = new Set();
    for (const o of opciones) {
      if (sinCosto(o.gana)) p.push(`«${nombre}»: «${o.opcion}» no gana nada, así que nadie la va a elegir.`);
      if (sinCosto(o.cuesta)) p.push(`«${nombre}»: «${o.opcion}» no cuesta nada. Sin costo no hay decisión.`);
      if (!o.cuando || /^(siempre|nunca)\b/.test(plano(o.cuando))) p.push(`«${nombre}»: «${o.opcion}» dice «${o.cuando || "(vacío)"}» en «Cuándo conviene». Escribe la situación.`);
      if (momentos.has(plano(o.cuando))) p.push(`«${nombre}»: dos opciones convienen en el mismo momento; no se ve qué cambia la respuesta.`);
      momentos.add(plano(o.cuando));
    }
  }
  return p;
}

export function revisarGris(texto) {
  const s = seccion(texto, "Prueba en cajas grises"); if (s === null) return ["Falta la sección «## Prueba en cajas grises»."];
  const p = [];
  for (const k of ["Quién jugó", "¿Otra vez?", "Qué decidió", "Dónde se aburrió", "Jugar sin decidir", "Veredicto"]) { const v = dato(s, k); if (!v || HUECO.test(v)) p.push(`En la prueba en cajas grises falta «${k}».`); }
  const otra = plano(dato(s, "¿Otra vez?")), v = plano(dato(s, "Veredicto"));
  if (!HUECO.test(dato(s, "Veredicto")) && v) {
    if (/^cambia\b/.test(v)) p.push("El veredicto es «cambia»: arregla las reglas y vuelve a probar antes de decorar.");
    else if (!/^sigue\b/.test(v)) p.push("El veredicto debe empezar con «sigue» o «cambia».");
    else if (/^no\b/.test(otra) && !/\bporque\b/.test(v)) p.push("Nadie quiso otra partida y el veredicto es «sigue». Cambia algo, o escribe «sigue porque…» con la razón de la persona.");
  }
  if (otra && !HUECO.test(dato(s, "¿Otra vez?")) && !/^(si|no)\b/.test(otra)) p.push("«¿Otra vez?» se contesta con sí o no.");
  return p;
}

export function revisarDiversion(crudo, { tipo = "juego", gris = false } = {}) {
  const texto = crudo.replace(/<!--[\s\S]*?-->/g, ""), p = [];
  const partes = tipo === "escena" ? ["La emoción y su regla", "Qué se descubre", "Por qué otra partida", "Dónde se puede aburrir"]
    : ["La emoción y su regla", "Decisiones", "Por qué otra partida", "Qué se aprende", "Dónde se puede aburrir", "Sin trucos"];
  for (const t of partes) {
    const s = seccion(texto, t);
    if (s === null) p.push(`Falta la sección «## ${t}».`);
    else if (HUECO.test(s)) p.push(`«${t}» todavía tiene huecos [FALTA].`);
    else if (!puntos(s).length && !filas(s).length) p.push(`«${t}» está vacía.`);
  }
  const emo = seccion(texto, "La emoción y su regla");
  if (emo !== null && !HUECO.test(emo)) for (const k of ["Emoción", "Regla que la provoca"]) if (!dato(emo, k)) p.push(`En «La emoción y su regla» falta «${k}».`);
  if (tipo === "escena") { const d = seccion(texto, "Qué se descubre"); if (d !== null && !HUECO.test(d) && puntos(d).length < 2) p.push("«Qué se descubre» pide al menos dos cosas que no se ven al entrar."); }
  else { const d = seccion(texto, "Decisiones"); if (d !== null) p.push(...revisarDecisiones(d)); if (gris) p.push(...revisarGris(texto)); }
  return p;
}

function principal(argv = process.argv.slice(2)) {
  const op = { archivo: "DIVERSION.md", tipo: "juego" }, mal = (t) => { process.stderr.write(`${t}\n`); process.exitCode = 2; };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, "");
    if (k === "help") return void process.stdout.write(AYUDA);
    if (["json", "gris", "nueva"].includes(k)) op[k] = true;
    else if (["archivo", "tipo"].includes(k) && argv[i + 1] && !argv[i + 1].startsWith("--")) op[k] = argv[++i];
    else return mal(`No entiendo ${argv[i]}. Mira --help.`);
  }
  if (!["juego", "escena"].includes(op.tipo)) return mal("--tipo debe ser juego o escena.");
  if (op.gris && op.tipo === "escena") return mal("Una escena no lleva prueba en cajas grises.");
  if (op.nueva) {
    try { fs.writeFileSync(op.archivo, PLANTILLA[op.tipo], { flag: "wx" }); } catch (e) { return mal(e.code === "EEXIST" ? `${op.archivo} ya existe y no lo toqué.` : `No pude escribir ${op.archivo}.`); }
    return void process.stdout.write(`Escribí ${op.archivo}. Llena cada [FALTA].\n`);
  }
  let texto; try { texto = fs.readFileSync(op.archivo, "utf8"); } catch { return mal(`No pude leer ${op.archivo}. Créalo con --nueva.`); }
  const problemas = revisarDiversion(texto, op);
  process.stdout.write(op.json ? `${JSON.stringify({ ok: !problemas.length, problemas }, null, 2)}\n`
    : problemas.length ? `Antes de seguir:\n${problemas.map((x) => `- ${x}`).join("\n")}\n` : "Está contestado. Si divierte, lo dice quien juega.\n");
  process.exitCode = problemas.length ? 1 : 0;
}
const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) principal();
