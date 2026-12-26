#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// revisar-pila.mjs — revisa una lista de palabras antes de construirla: cuánto cuesta junta, qué choca, qué no existe
// en el destino y qué versión barata usar para bajar.
import { cargar, DESTINOS, ErrorDeUso, ejecutadoDirecto, esTecnica, leerArgs, listaDeIds, porQueNo } from "./buscar-palabras.mjs";

const AYUDA = `revisar-pila.mjs: suma el costo de una lista de palabras y avisa qué choca.

Uso:
  node revisar-pila.mjs --ids a,b,c --destino <d> [--json]

  --ids a,b,c     Los ids de la escena, separados por coma
  --destino <d>   ${DESTINOS.join(" | ")}
  --json          Salida para otro programa
  --help          Esta ayuda

Los puntos (nulo 0, bajo 1, medio 2, alto 4, muy alto 8) y los topes son criterio propio, un punto de partida sin medir
en cada equipo: lo que manda es probar el juego en el equipo más lento que te importe.

Salida: 0 = pasa · 1 = hay algo que corregir · 2 = error de uso.`;

// Por qué chocan los pares que más se piden juntos. El resto usa la frase general.
const MOTIVOS = {
  "film-grain+temporal-antialiasing": "el suavizado mezcla cuadros y borra el grano: pon el grano al final o quita uno",
  "kuwahara-filter+temporal-antialiasing": "el filtro de pintura cambia en cada cuadro y el suavizado lo embarra",
  "fxaa-smaa+pixelation": "uno hace cuadros duros y el otro los difumina",
  "volumetric-clouds+volumetric-fog": "los dos recorren el aire paso a paso y juntos se comen el cuadro",
  "frustum-culling+geometry-merging": "si unes todo el escenario en una pieza, ya no se puede dejar de dibujar lo que no se ve: une por zonas",
  "hit-stop+slow-motion": "mide la pausa del golpe con el reloj real; con el reloj lento dura de más",
  "inverted-hull-outline+screen-space-outline": "son dos sistemas de contorno: saldrían líneas dobles",
  "inverted-hull-outline+selection-outline": "son dos sistemas de contorno: saldrían líneas dobles",
  "screen-space-outline+selection-outline": "son dos sistemas de contorno: saldrían líneas dobles",
  "fft-ocean+gerstner-waves": "son dos formas de hacer las mismas olas",
};
// En celular, dos de estos juntos repiten trabajo sobre toda la pantalla, que es justo lo más caro ahí.
const PANTALLA_COMPLETA = ["bloom", "screen-space-reflections", "depth-of-field", "screen-space-ambient-occlusion", "god-rays", "motion-blur"];
// Movimiento o destello que puede marear: pide la opción de «menos movimiento».
const MUEVEN = ["screen-shake", "fov-kick", "radial-blur", "motion-blur", "dolly-zoom", "handheld-camera", "dutch-angle", "chromatic-aberration"];
const DESTELLAN = ["hit-flash", "lightning-bolt", "glitch-effect", "invincibility-frames"];
// Con menos de 8 la escena suele quedar vacía; con más de 12 ya nadie sabe qué cambió qué.
const PALABRAS = { min: 8, max: 12 };

export function revisar(ids, datos, destino) {
  const mapa = new Map(datos.palabras.map((e) => [e.id, e]));
  const faltan = ids.filter((id) => !mapa.has(id));
  const fichas = ids.filter((id) => mapa.has(id)).map((id) => mapa.get(id));
  const puntos = (e) => (esTecnica(e) ? datos.costos[e.costo] : 0);
  const total = fichas.reduce((s, e) => s + puntos(e), 0);
  const tope = datos.topes[destino];
  const problemas = faltan.map((id) => `«${id}» no existe en el vocabulario. Búscalo con buscar-palabras.mjs.`);
  const avisos = [];

  for (const e of fichas) {
    const razon = porQueNo(e, destino, datos.three);
    if (razon) problemas.push(`${e.termino} [${e.id}] no va en «${destino}»: ${razon}.${e.barata ? ` En su lugar: ${e.barata}.` : ""}`);
    else if (!destino.startsWith("godot") && e.hasta) avisos.push(`${e.termino} [${e.id}] existe hasta three ${e.hasta}: deja fija la versión ${datos.three}.`);
  }

  const choques = [];
  fichas.forEach((a, i) =>
    fichas.slice(i + 1).forEach((b) => {
      if (!a.conflictos.includes(b.id) && !b.conflictos.includes(a.id)) return;
      const par = [a.id, b.id].sort();
      choques.push({ ids: par, motivo: MOTIVOS[par.join("+")] ?? "hacen el mismo trabajo o se estorban: quédate con una" });
    }),
  );
  if (destino === "celular") {
    const pesadas = ids.filter((id) => PANTALLA_COMPLETA.includes(id));
    if (pesadas.length > 1) choques.push({ ids: pesadas, motivo: "en celular, un solo efecto de pantalla completa a la vez" });
  }
  for (const c of choques) problemas.push(`Chocan ${c.ids.join(" + ")}: ${c.motivo}.`);

  const enormes = fichas.filter((e) => esTecnica(e) && e.costo === "muy alto");
  if (enormes.length > 1) problemas.push(`Solo cabe una palabra de costo «muy alto» y hay ${enormes.length}: ${enormes.map((e) => e.id).join(", ")}.`);
  if (total > tope) problemas.push(`Cuesta ${total} puntos y el tope de «${destino}» es ${tope}.`);

  if (ids.length > PALABRAS.max) avisos.push(`Son ${ids.length} palabras. Con más de ${PALABRAS.max} cuesta saber qué cambió qué: deja unas para la siguiente fase.`);
  if (ids.length < PALABRAS.min) avisos.push(`Son ${ids.length} palabras: hay lugar para completar luz, aire, cámara o sonido (de ${PALABRAS.min} a ${PALABRAS.max}).`);
  const mueven = ids.filter((id) => MUEVEN.includes(id));
  if (mueven.length && !ids.includes("reduced-motion")) avisos.push(`Apaga ${mueven.join(", ")} cuando la persona pida menos movimiento (reduced-motion).`);
  const destellan = ids.filter((id) => DESTELLAN.includes(id));
  if (destellan.length && !ids.includes("photosensitivity-safe")) avisos.push(`Deja una opción para suavizar los destellos de ${destellan.join(", ")} (photosensitivity-safe).`);

  // Para bajar: primero lo más caro que sí tenga versión barata.
  const bajar = fichas
    .filter((e) => puntos(e) >= 2 && e.barata)
    .sort((a, b) => puntos(b) - puntos(a))
    .slice(0, 4)
    .map((e) => ({ id: e.id, termino: e.termino, puntos: puntos(e), barata: e.barata }));

  return { pasa: !problemas.length, destino, total, tope, version_three: datos.three, detalle: fichas.map((e) => ({ id: e.id, puntos: puntos(e), costo: esTecnica(e) ? e.costo : "diseño" })), choques, problemas, avisos, bajar };
}

export function pintar(r) {
  const l = [`${r.pasa ? "Pasa" : "No pasa"}: ${r.total} de ${r.tope} puntos para «${r.destino}».`];
  l.push(r.detalle.map((d) => `${d.id} ${d.costo === "diseño" ? "(diseño)" : d.puntos}`).join(" · "));
  if (r.problemas.length) l.push("", "Corrige:", ...r.problemas.map((p) => `  - ${p}`));
  if (!r.pasa && r.bajar.length) l.push("", "Para bajar el costo:", ...r.bajar.map((b) => `  - ${b.termino} [${b.id}] cuesta ${b.puntos}. Versión barata: ${b.barata}`));
  if (r.avisos.length) l.push("", "Ten en cuenta:", ...r.avisos.map((a) => `  - ${a}`));
  l.push("", "Los puntos son un punto de partida; confírmalo jugando en tu equipo más lento.");
  return l.join("\n");
}

export function principal(argv = process.argv.slice(2), salida = console) {
  try {
    const o = leerArgs(argv, { valores: ["ids", "destino"], banderas: ["json", "help"] });
    if (o.help) { salida.log(AYUDA); return 0; }
    if (o._.length) throw new ErrorDeUso(`Sobra «${o._[0]}»: los ids van juntos y con coma en --ids.`);
    const ids = listaDeIds(o.ids);
    if (!ids.length) throw new ErrorDeUso("Falta --ids con al menos un id.");
    if (!o.destino) throw new ErrorDeUso(`Falta --destino: ${DESTINOS.join(", ")}.`);
    if (!DESTINOS.includes(o.destino)) throw new ErrorDeUso(`El destino «${o.destino}» no existe. Usa: ${DESTINOS.join(", ")}.`);
    const r = revisar(ids, cargar(), o.destino);
    salida.log(o.json ? JSON.stringify(r, null, 2) : pintar(r));
    return r.pasa ? 0 : 1;
  } catch (e) {
    salida.error(e.message + (e instanceof ErrorDeUso ? "\nUsa --help para ver las opciones." : ""));
    return 2;
  }
}
if (ejecutadoDirecto(import.meta.url)) process.exitCode = principal();
