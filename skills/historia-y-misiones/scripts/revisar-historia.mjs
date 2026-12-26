#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// revisar-historia.mjs: lee juego/historia.js como datos (nunca lo ejecuta), revisa que esté completo y juega todas las
// combinaciones posibles con el mismo motor del juego para probar que se puede terminar y que nadie se queda atorado.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const MOTOR = path.join(AQUI, "..", "assets", "historia-motor.js");

// Topes de largo en caracteres. Son criterio nuestro: una frase de 110 se alcanza a leer en unos seis segundos sin
// soltar el control. Ajústalos aquí si tu juego es de conversación.
export const TOPES = { titulo: 48, objetivo: 60, texto: 120, siNo: 120, variante: 110, muestra: 160, verdad: 160, final: 320 };
const PISTAS_MINIMAS = 3;
// Combinaciones distintas que se exploran antes de pasar a recorridos al azar. 12 000 tarda pocos segundos.
const TOPE_ESTADOS = 12000;
const TIPOS = ["ve", "oye", "encuentra"];

// ---------------------------------------------------------------- leer datos sin ejecutar

/** Lee el literal de «export const HISTORIA = {…}». Solo admite datos; cualquier código es un error con su línea. */
export function leerHistoria(fuente) {
  const s = String(fuente).replace(/^\uFEFF/, "");
  let i = 0;
  const falla = (m) => { throw new Error(`línea ${s.slice(0, i).split("\n").length}: ${m}`); };
  const aire = () => {
    for (;;) {
      while (i < s.length && /\s/.test(s[i])) i++;
      if (s.startsWith("//", i)) { while (i < s.length && s[i] !== "\n") i++; }
      else if (s.startsWith("/*", i)) { const f = s.indexOf("*/", i + 2); if (f < 0) falla("comentario sin cerrar"); i = f + 2; }
      else return;
    }
  };
  const patron = (re) => { re.lastIndex = i; const m = re.exec(s); if (m) i = re.lastIndex; return m?.[0]; };
  const texto = () => {
    const q = s[i++]; let t = "";
    for (;;) {
      if (i >= s.length) falla("texto sin cerrar");
      const c = s[i++];
      if (c === q) return t;
      if (c === "\n" && q !== "`") falla("texto sin cerrar");
      if (c === "$" && q === "`" && s[i] === "{") falla("«${…}» es código; escribe el texto completo");
      if (c !== "\\") { t += c; continue; }
      const e = s[i++];
      if (e === "u") {
        const h = patron(/[0-9a-fA-F]{4}|\{[0-9a-fA-F]{1,6}\}/y), n = parseInt((h ?? "").replace(/[{}]/g, ""), 16);
        if (!h || n > 0x10ffff) falla("escape \\u mal escrito");
        t += String.fromCodePoint(n);
      } else t += { n: "\n", t: "\t", r: "\r", "\n": "" }[e] ?? e;
    }
  };
  const valor = (hondo = 0) => {
    if (hondo > 20) falla("demasiados niveles anidados");
    aire();
    const c = s[i];
    if (c === '"' || c === "'" || c === "`") return texto();
    if (c === "{" || c === "[") {
      const lista = c === "[", cierre = lista ? "]" : "}", out = lista ? [] : {};
      i++;
      for (;;) {
        aire();
        if (s[i] === cierre) { i++; return out; }
        if (lista) out.push(valor(hondo + 1));
        else {
          const k = s[i] === '"' || s[i] === "'" ? texto() : patron(/[\p{L}_$][\p{L}\p{N}_$]*/uy);
          if (k === undefined) falla("aquí va el nombre de un campo");
          aire();
          if (s[i] !== ":") falla(`después de «${k}» van dos puntos y un dato (nada de funciones ni atajos)`);
          i++;
          if (Object.hasOwn(out, k)) falla(`«${k}» está dos veces en el mismo bloque`);
          Object.defineProperty(out, k, { value: valor(hondo + 1), enumerable: true, writable: true, configurable: true });
        }
        aire();
        if (s[i] === ",") i++;
        else if (s[i] !== cierre) falla(`falta una coma o «${cierre}»`);
      }
    }
    const n = patron(/-?\d+(\.\d+)?/y);
    if (n !== undefined) return Number(n);
    const p = patron(/[\p{L}_$][\p{L}\p{N}_$]*/uy);
    if (p === "true" || p === "false") return p === "true";
    if (p === "null") return null;
    return falla(`«${p ?? c ?? "fin del archivo"}» no es un dato; HISTORIA solo lleva textos, números, listas y bloques`);
  };
  aire();
  if (!patron(/export\s+const\s+HISTORIA\s*=/y)) falla("el archivo debe empezar con «export const HISTORIA = {»");
  const h = valor();
  aire(); if (s[i] === ";") i++; aire();
  if (i < s.length) falla("después de HISTORIA no va nada más: las reglas viven en nivel.js");
  return h;
}

// ---------------------------------------------------------------- forma

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const esTexto = (x) => typeof x === "string" && x.trim() !== "";
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CAMPOS = {
  historia: ["version", "titulo", "mundo", "lugares", "personajes", "eventos", "pistas", "conclusiones", "misiones", "dialogos", "finales"],
  lugares: ["nombre", "requiere", "sin"], personajes: ["nombre", "desea"],
  eventos: ["que", "lugar", "requiere", "sin", "da", "cambia", "texto", "siNo"],
  pistas: ["id", "tipo", "en", "lugar", "muestra"], conclusiones: ["id", "verdad", "principal", "pistas", "bastan"],
  misiones: ["id", "titulo", "objetivo", "requiere", "sin", "termina", "da", "cambia"],
  dialogos: ["id", "quien", "requiere", "sin", "una", "variantes", "da", "cambia"],
  finales: ["id", "titulo", "resultado", "requiere", "sin", "texto"],
};

/** Errores de forma. Si hay alguno no se simula: el motor da por hecho que los datos están bien. */
export function revisarForma(h) {
  const f = [];
  if (!esObjeto(h)) return ["HISTORIA no es un bloque de datos { … }."];
  const extra = (x, tipo, donde) => { for (const k of Object.keys(x)) if (!CAMPOS[tipo].includes(k)) f.push(`${donde}: no conozco el campo «${k}» (¿está mal escrito?).`); };
  const listas = (x, donde, campos) => { for (const k of campos) if (x[k] !== undefined && !(Array.isArray(x[k]) && x[k].every(esTexto))) f.push(`${donde}: «${k}» debe ser una lista de ids entre corchetes.`); };
  const cambia = (x, donde) => { if (x !== undefined && !(esObjeto(x) && Object.values(x).every((v) => ["string", "number", "boolean"].includes(typeof v)))) f.push(`${donde}: solo lleva datos sueltos, como { clima: 'lluvia' }.`); };
  const pide = (x, donde, campos) => { for (const k of campos) if (!esTexto(x[k])) f.push(`${donde}: falta «${k}».`); };
  extra(h, "historia", "HISTORIA"); cambia(h.mundo, "mundo");
  if (h.version !== 1) f.push("HISTORIA: «version» debe ser 1.");
  pide(h, "HISTORIA", ["titulo"]);
  const usados = new Map(), registrar = (id, donde) => {
    if (!ID.test(id)) f.push(`${donde}: el id va en minúsculas, sin acentos y con guiones.`);
    if (usados.has(id)) f.push(`«${id}» está definido dos veces (${usados.get(id)} y ${donde}); todos los ids comparten una sola lista.`); else usados.set(id, donde);
  };
  for (const tipo of ["lugares", "personajes", "eventos"]) {
    if (h[tipo] === undefined && tipo !== "eventos") continue;
    if (!esObjeto(h[tipo])) { f.push(`«${tipo}» debe ser un bloque { id: { … } }.`); continue; }
    for (const [id, x] of Object.entries(h[tipo])) {
      const donde = `${tipo} «${id}»`;
      if (!esObjeto(x)) { f.push(`${donde}: debe ser un bloque { … }.`); continue; }
      extra(x, tipo, donde); listas(x, donde, ["requiere", "sin", "da"]); cambia(x.cambia, `${donde}, cambia`);
      if (tipo === "eventos") { registrar(id, "eventos"); pide(x, donde, ["que"]); } else { if (!ID.test(id)) f.push(`${donde}: el id va en minúsculas, sin acentos y con guiones.`); pide(x, donde, ["nombre"]); }
      for (const k of ["texto", "siNo", "lugar"]) if (x[k] !== undefined && typeof x[k] !== "string") f.push(`${donde}: «${k}» debe ser texto.`);
    }
  }
  const deben = { pistas: ["tipo", "en", "muestra"], conclusiones: ["verdad"], misiones: ["titulo", "objetivo"], dialogos: ["quien"], finales: ["titulo", "texto"] };
  for (const [tipo, campos] of Object.entries(deben)) {
    if (h[tipo] === undefined && !["misiones", "finales"].includes(tipo)) continue;
    if (!Array.isArray(h[tipo])) { f.push(`«${tipo}» debe ser una lista [ { … } ].`); continue; }
    h[tipo].forEach((x, n) => {
      if (!esObjeto(x) || !esTexto(x.id)) { f.push(`${tipo}, elemento ${n + 1}: debe ser un bloque con «id».`); return; }
      const donde = `${tipo} «${x.id}»`;
      registrar(x.id, tipo); extra(x, tipo, donde); pide(x, donde, campos); listas(x, donde, ["requiere", "sin", "da", "termina", "pistas", "variantes"]); cambia(x.cambia, `${donde}, cambia`);
      const lista = { conclusiones: "pistas", misiones: "termina", dialogos: "variantes" }[tipo];
      if (lista && !(Array.isArray(x[lista]) && x[lista].length)) f.push(`${donde}: «${lista}» no puede faltar ni ir vacía.`);
      if (tipo === "pistas" && !TIPOS.includes(x.tipo)) f.push(`${donde}: «tipo» es «ve», «oye» o «encuentra».`);
      if (tipo === "finales" && !["gana", "pierde"].includes(x.resultado)) f.push(`${donde}: «resultado» es «gana» o «pierde».`);
      if (tipo === "finales" && !x.requiere?.length) f.push(`${donde}: sin «requiere» el juego terminaría al empezar.`);
      if (x.bastan !== undefined && !(Number.isInteger(x.bastan) && x.bastan > 0)) f.push(`${donde}: «bastan» es un entero de 1 en adelante.`);
    });
  }
  if (Array.isArray(h.misiones) && !h.misiones.length) f.push("No hay ninguna misión.");
  if (Array.isArray(h.finales) && !h.finales.some((x) => x?.resultado === "gana")) f.push("No hay ningún final con resultado «gana».");
  return f;
}

// ---------------------------------------------------------------- contenido

export function revisarContenido(h) {
  const fallas = [], avisos = [];
  const lista = (k) => h[k] ?? [];
  const eventos = Object.entries(h.eventos ?? {}).map(([id, x]) => ({ id, ...x }));
  const conPropio = [...eventos, ...lista("pistas"), ...lista("conclusiones"), ...lista("misiones"), ...lista("dialogos")];
  const dadas = new Set([...conPropio.map((x) => x.id), ...conPropio.flatMap((x) => x.da ?? [])]);
  const usadas = new Set();
  const lugares = Object.entries(h.lugares ?? {}).map(([id, x]) => ({ id, ...x }));
  for (const x of [...conPropio, ...lista("finales"), ...lugares]) for (const k of ["requiere", "sin", "termina"]) for (const b of x[k] ?? []) {
    usadas.add(b);
    if (!dadas.has(b)) fallas.push(`«${x.id}» usa «${b}» en «${k}», pero nada en la historia la da.`);
  }
  for (const x of [...eventos, ...lista("pistas")]) if (x.lugar && !Object.hasOwn(h.lugares ?? {}, x.lugar)) fallas.push(`«${x.id}» ocurre en «${x.lugar}», que no está en «lugares».`);

  const origenes = new Set([...eventos, ...lista("dialogos")].map((x) => x.id)), pistas = new Map(lista("pistas").map((p) => [p.id, p]));
  for (const p of pistas.values()) {
    if (!origenes.has(p.en)) fallas.push(`La pista «${p.id}» sale de «${p.en}», que no es un evento ni un diálogo.`);
    if (!lista("conclusiones").some((c) => c.pistas.includes(p.id))) avisos.push(`La pista «${p.id}» no lleva a ninguna conclusión.`);
  }
  for (const c of lista("conclusiones")) {
    const suyas = [...new Set(c.pistas)].map((id) => pistas.get(id)), bastan = c.bastan ?? 2;
    c.pistas.forEach((id) => { if (!pistas.has(id)) fallas.push(`La conclusión «${c.id}» pide la pista «${id}», que no existe.`); });
    const buenas = suyas.filter(Boolean), sitios = new Set(buenas.map((p) => p.en)).size;
    const poner = c.principal === false ? avisos : fallas;
    if (buenas.length < PISTAS_MINIMAS) poner.push(`La conclusión «${c.id}» tiene ${buenas.length} pista${buenas.length === 1 ? "" : "s"}; necesita ${PISTAS_MINIMAS} por si alguna se pasa de largo.`);
    else if (sitios < PISTAS_MINIMAS) poner.push(`Las pistas de «${c.id}» salen de solo ${sitios} momento${sitios === 1 ? "" : "s"}; quien se lo salte las pierde juntas.`);
    if (buenas.length >= PISTAS_MINIMAS && new Set(buenas.map((p) => p.tipo)).size < 2) avisos.push(`Las pistas de «${c.id}» son todas del mismo tipo; mezcla algo que se ve, se oye o se encuentra.`);
    if (bastan > buenas.length) fallas.push(`«${c.id}» pide ${bastan} pistas y solo tiene ${buenas.length}.`);
    else if (bastan === buenas.length && buenas.length >= PISTAS_MINIMAS) poner.push(`«${c.id}» exige todas sus pistas; baja «bastan» para que perder una no detenga el juego.`);
    if (!usadas.has(c.id)) avisos.push(`La conclusión «${c.id}» no cambia nada: ninguna misión, diálogo ni final la usa.`);
  }

  const gente = h.personajes ?? {};
  for (const d of lista("dialogos")) if (!Object.hasOwn(gente, d.quien)) fallas.push(`Diálogo huérfano: «${d.id}» es de «${d.quien}», que no está en «personajes».`);
  for (const id of Object.keys(gente)) {
    const suyos = lista("dialogos").filter((d) => d.quien === id);
    const siempre = suyos.filter((d) => !d.requiere?.length && !d.sin?.length && !d.una);
    if (!suyos.length) avisos.push(`«${id}» no dice nada en todo el juego.`);
    else if (!siempre.length) fallas.push(`«${id}» puede quedarse sin nada que decir: falta un diálogo sin condiciones ni «una».`);
    else if (siempre.reduce((n, d) => n + d.variantes.length, 0) < 3) avisos.push(`«${id}» tiene menos de tres frases de respaldo; se va a repetir pronto.`);
  }
  for (const e of eventos) if (!usadas.has(e.id) && !(e.da ?? []).length && !e.cambia && !e.texto && !lista("pistas").some((p) => p.en === e.id)) avisos.push(`El evento «${e.id}» no cambia ni dice nada.`);

  const mide = (t, tope, donde) => {
    if (typeof t !== "string") return;
    if (t.length > TOPES[tope]) fallas.push(`Texto largo en ${donde}: ${t.length} caracteres (tope ${TOPES[tope]}).`);
    if (/\[FALTA|\bTODO\b|\bTBD\b/.test(t)) fallas.push(`Quedó un pendiente en ${donde}.`);
  };
  mide(h.titulo, "titulo", "el título");
  for (const x of [...lista("misiones"), ...lista("finales")]) mide(x.titulo, "titulo", `el título de «${x.id}»`);
  for (const m of lista("misiones")) mide(m.objetivo, "objetivo", `el objetivo de «${m.id}»`);
  for (const e of eventos) { mide(e.texto, "texto", `«${e.id}»`); mide(e.siNo, "siNo", `«${e.id}» (siNo)`); }
  for (const d of lista("dialogos")) d.variantes.forEach((v, n) => mide(v, "variante", `«${d.id}», variante ${n + 1}`));
  for (const p of pistas.values()) mide(p.muestra, "muestra", `la pista «${p.id}»`);
  for (const c of lista("conclusiones")) mide(c.verdad, "verdad", `la conclusión «${c.id}»`);
  for (const x of lista("finales")) mide(x.texto, "final", `el final «${x.id}»`);
  return { fallas, avisos };
}

// ---------------------------------------------------------------- jugar todas las combinaciones

// El motor es un módulo sin importaciones: se carga desde su texto para que funcione igual en cualquier Node ≥ 20,
// aunque la carpeta no tenga package.json con "type": "module".
export async function cargarMotor(ruta = MOTOR) {
  return import(`data:text/javascript,${encodeURIComponent(fs.readFileSync(ruta, "utf8"))}`);
}

export async function simular(h, { tope = TOPE_ESTADOS } = {}) {
  const { crearHistoria } = await cargarMotor();
  const fallas = [], avisos = [], j = crearHistoria(h);
  const lista = (k) => h[k] ?? [], eventos = Object.keys(h.eventos ?? {}), gente = Object.keys(h.personajes ?? {});
  const todo = [...eventos.map((id) => ({ id })), ...lista("pistas"), ...lista("conclusiones"), ...lista("misiones"), ...lista("dialogos")];
  // Solo estas banderas cambian lo que puede pasar después; las demás se ignoran para no multiplicar combinaciones.
  const importan = new Set([...[...Object.values(h.eventos ?? {}), ...Object.values(h.lugares ?? {}), ...lista("misiones"), ...lista("dialogos"), ...lista("finales")]
    .flatMap((x) => [...(x.requiere ?? []), ...(x.sin ?? []), ...(x.termina ?? [])]), ...lista("misiones").map((m) => m.id),
    ...lista("conclusiones").flatMap((c) => [c.id, ...c.pistas]), ...lista("dialogos").filter((d) => d.una).map((d) => d.id)]);
  const foto = () => j.banderas.filter((b) => importan.has(b)).sort();
  const poner = (b) => j.cargar({ v: 1, banderas: b });
  const acciones = () => [...eventos.map((id) => ({ que: `evento ${id}`, hacer: () => j.evento(id) })),
    ...gente.flatMap((q) => j.hablables(q).map((id) => ({ que: `hablar con ${q} (${id})`, hacer: () => j.dialogo(q, id) })))];

  const alcanzadas = new Set(), finales = new Set(), nodos = new Map(), sinMision = [];
  let entero = true, ruta = null;
  const anotar = (llave, padre, que) => {
    const n = { llave, padre, que, desde: [], final: j.final, banderas: foto() };
    nodos.set(llave, n);
    if (n.final) finales.add(n.final.id); else if (!j.misionActual) sinMision.push(n);
    if (n.final?.resultado === "gana" && !ruta) { ruta = []; for (let x = n; x.padre; x = x.padre) ruta.unshift(x.que); }
    return n;
  };
  poner([]);
  const cola = [anotar("", null, "")];
  for (let k = 0; k < cola.length; k++) {
    const n = cola[k];
    if (n.final) continue;
    poner(n.banderas);
    for (const a of acciones()) {
      poner(n.banderas);
      const r = a.hacer();
      if (!r?.paso) continue;
      r.nuevas.forEach((b) => alcanzadas.add(b));
      const llave = foto().join(" ");
      let m = nodos.get(llave);
      if (!m) { if (nodos.size >= tope) { entero = false; continue; } m = anotar(llave, n, a.que); cola.push(m); }
      if (m !== n) m.desde.push(n);
    }
  }
  if (!entero) { // demasiadas combinaciones: 300 partidas con semilla fija, cada una hasta un final o hasta no poder más
    let z = 7, ganadas = 0, trabadas = 0;
    const azar = () => (z = (z * 48271) % 2147483647) / 2147483647;
    for (let p = 0; p < 300; p++) {
      poner([]); const camino = [];
      while (!j.final) {
        const antes = j.serializar(), hechas = acciones().filter((a) => { const r = a.hacer(), sirve = r?.paso && r.nuevas.length && j.final?.resultado !== "pierde"; if (sirve) r.nuevas.forEach((b) => alcanzadas.add(b)); if (r?.final) finales.add(r.final.id); j.cargar(antes); return sirve; });
        if (!hechas.length) break;
        const a = hechas[Math.floor(azar() * hechas.length)]; a.hacer(); camino.push(a.que);
      }
      if (j.final) { ganadas++; ruta ??= camino; } else trabadas++;
    }
    avisos.push(`Son demasiadas combinaciones para probarlas todas: revisé ${nodos.size} y jugué 300 partidas al azar.`);
    if (trabadas) fallas.push(`${trabadas} de 300 partidas al azar se quedaron sin salida.`);
    if (!ganadas) fallas.push("Final imposible: ninguna partida llegó a un final con «gana».");
  } else {
    if (!ruta) fallas.push("Final imposible: ningún orden de juego llega a un final con «gana».");
    else {
      const llegan = new Set([...nodos.values()].filter((n) => n.final?.resultado === "gana")), pila = [...llegan];
      while (pila.length) for (const d of pila.pop().desde) if (!llegan.has(d)) { llegan.add(d); pila.push(d); }
      const presa = [...nodos.values()].find((n) => !n.final && !llegan.has(n));
      if (presa) { const pasos = []; for (let x = presa; x.padre; x = x.padre) pasos.unshift(x.que); fallas.push(`Callejón sin salida: después de ${pasos.join(" → ")} ya no se puede ganar.`); }
    }
  }
  const nombre = { misiones: "Misión inalcanzable", pistas: "Pista inalcanzable", conclusiones: "Conclusión inalcanzable", dialogos: "Diálogo que nunca se oye" };
  for (const [k, t] of Object.entries(nombre)) for (const x of lista(k)) if (!alcanzadas.has(x.id)) fallas.push(`${t}: «${x.id}».`);
  for (const id of eventos) if (!alcanzadas.has(id)) fallas.push(`Evento que nunca puede pasar: «${id}».`);
  for (const f of lista("finales")) if (!finales.has(f.id)) fallas.push(`Final que nunca sale: «${f.id}».`);
  if (sinMision.length) fallas.push(`Hay momentos sin misión activa y sin final (por ejemplo, con: ${sinMision[0].banderas.join(", ") || "la partida recién empezada"}).`);
  return { fallas, avisos, ruta: ruta ?? [], combinaciones: nodos.size, completo: entero, piezas: todo.length };
}

export async function revisar(h) {
  const forma = revisarForma(h);
  if (forma.length) return { ok: false, fallas: forma, avisos: [], ruta: [], combinaciones: 0, completo: false };
  const c = revisarContenido(h), s = await simular(h);
  const fallas = [...c.fallas, ...s.fallas];
  return { ok: !fallas.length, fallas, avisos: [...c.avisos, ...s.avisos], ruta: s.ruta, combinaciones: s.combinaciones, completo: s.completo };
}

// ---------------------------------------------------------------- comando

const AYUDA = `revisar-historia.mjs: prueba que la historia de tu juego se puede terminar.

Uso:
  node revisar-historia.mjs --historia juego/historia.js [--json]

Lee el archivo como datos, sin ejecutarlo. Revisa ids, pistas, diálogos y largos de texto, y juega todas las
combinaciones con el motor de historia para encontrar misiones inalcanzables, callejones y finales imposibles.

Opciones:
  --historia <archivo>  archivo que exporta HISTORIA
  --json                resultado para otros programas, con la ruta más corta para ganar
  --help                esta ayuda

Salida: 0 = pasa, 1 = no pasa, 2 = error de uso.
`;

async function principal(argv = process.argv.slice(2)) {
  if (argv.includes("--help") || argv.includes("-h")) { process.stdout.write(AYUDA); return 0; }
  const json = argv.includes("--json"), resto = argv.filter((a) => a !== "--json");
  const mal = (m) => { if (json) process.stdout.write(JSON.stringify({ ok: false, error: m }) + "\n"); else process.stderr.write(`${m}\n\n${AYUDA}`); return 2; };
  if (resto[0] !== "--historia" || !resto[1] || resto.length !== 2) return mal("Dime qué archivo reviso con --historia <archivo>.");
  let fuente;
  try { fuente = fs.readFileSync(resto[1], "utf8"); } catch (e) { return mal(`No pude leer ${resto[1]}: ${e.code === "ENOENT" ? "no existe" : "no es un archivo que pueda abrir"}.`); }
  let r;
  try { r = await revisar(leerHistoria(fuente)); } catch (e) { r = { ok: false, fallas: [`No pude leer HISTORIA, ${e.message}.`], avisos: [], ruta: [], combinaciones: 0, completo: false }; }
  if (json) process.stdout.write(JSON.stringify(r, null, 2) + "\n");
  else {
    process.stdout.write(`${r.ok ? "PASA" : "NO PASA"} · ${r.fallas.length} fallas · ${r.avisos.length} avisos · ${r.combinaciones} combinaciones jugadas\n`);
    for (const f of r.fallas) process.stdout.write(`  falla: ${f}\n`);
    for (const a of r.avisos) process.stdout.write(`  aviso: ${a}\n`);
    if (r.ruta.length) process.stdout.write(`Ruta más corta para ganar:\n${r.ruta.map((p, n) => `  ${n + 1}. ${p}`).join("\n")}\n`);
  }
  return r.ok ? 0 : 1;
}

const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) process.exitCode = await principal();
