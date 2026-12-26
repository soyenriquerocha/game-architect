#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// revisar-canon.mjs: revisa mundo/CANON.md. Lo creativo lo aprueba la persona; esto cuida lo comprobable: que estén las
// secciones, que el arranque sea chico, que cada cosa fija se vea o se juegue, que la ley tenga costo y límite, y que
// ningún nombre aparezca dos veces ni salga de la nada.
import fs from "node:fs";
import { fileURLToPath } from "node:url";

// Arranque de un juego de 5 a 10 minutos. Es un punto de partida: con el «sí» de la persona se cambia con --topes.
export const TOPES = { lugar: [1, 1], ley: [1, 1], recurso: [1, 1], grupo: [2, 2], regla: [3, 3], atmosfera: [0, 1] };
// Una escena para ver, sin reglas: solo se exige dónde estás y qué se siente. Lo demás es opcional.
export const TOPES_ESCENA = { lugar: [1, 1], atmosfera: [1, 1], ley: [0, 1], recurso: [0, 1], grupo: [0, 2], regla: [0, 3] };
export const CAMPOS = {
  lugar: ["Es", "Por qué es así", "Quién vivió ahí"],
  ley: ["Hace", "Cuesta", "No puede", "Se nota en"],
  recurso: ["Sirve para", "Escasea porque", "Lo cuida"],
  grupo: ["Quiere", "Choca con", "Se reconoce por"],
  regla: ["Dice", "Si la rompes"],
  atmosfera: ["Se siente", "Luz y aire", "Se mueve solo"],
};
// En una escena nadie usa la ley ni rompe la regla: no se pide costo, límite ni castigo.
const SOLO_JUEGO = new Set(["Cuesta", "No puede", "Escasea porque", "Lo cuida", "Choca con", "Si la rompes"]);
const SECCIONES = ["Fijo", "Nombres", "Rumor", "Abierto", "Lo que se ve o se juega"];
const SEMILLAS = "Semillas de la entrevista";
// Respuestas que llenan el campo sin decir nada.
const HUECO = /^(?:[-—–.\s]*|ningun[oa]?|nada|no tiene|no hay|sin (?:costo|limite|precio)|gratis|por definir|pendiente|n\/?a|no se sabe|ya veremos)$/;
// Adjetivos de ambiente: por sí solos no le dicen a nadie qué construir.
const VAGO = /^(?:(?:se (?:ve|siente)|un|una|el|la|lo|muy|todo|ambiente|atmosfera|sensacion|aire|algo|y|de|con|epic[oa]|magic[oa]|misterios[oa]|oscur[oa]|bonit[oa]|increible|inmersiv[oa]|realista|especial|unic[oa])[\s,.]*)+$/;
// Lugares comunes que casi siempre salen primero. Avisan, no bloquean: con una vuelta propia pueden servir.
const TRILLADO = [
  [/\b(?:el|la|un|una) elegid[oa]\b/, "alguien elegido por el destino"], [/\bprofecias?\b/, "una profecía"],
  [/\b(?:mal|oscuridad|sombra|maldad) (?:antigu|ancestral|milenari|etern)\w*/, "un mal antiguo que despierta"],
  [/\bcristal(?:es)? (?:magic|de poder|ancestral|sagrad)\w*/, "cristales con poder"], [/\bamnesia\b|\bdespiertas? sin (?:memoria|recuerdos)\b/, "despertar sin memoria"],
  [/\bcivilizacion (?:perdida|antigua|avanzada)\b/, "una civilización perdida"], [/\bsalvar (?:el|al) (?:mundo|reino|universo)\b/, "salvar el mundo entero"],
  [/\bfuerzas? del mal\b|\bseñor oscuro\b/, "un villano malo porque sí"], [/\bequilibrio (?:del mundo|natural|entre)\b/, "restaurar el equilibrio"],
];

export const normal = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const limpio = (t) => String(t ?? "").replace(/\*\*|__|`/g, "").trim();
const LIGAS = new Set(["el", "la", "los", "las", "de", "del", "y", "un", "una", "al", "en", "san", "santa"]);
const palabras = (nombre) => normal(nombre).split(/[^\p{L}\p{N}]+/u).filter((p) => p && !LIGAS.has(p));

/** Markdown → datos. No juzga; eso lo hace revisar(). */
export function leerCanon(md) {
  // Los comentarios se borran sin perder renglones, para que los avisos digan el número correcto.
  const lineas = String(md).replace(/^\uFEFF/, "").replace(/<!--[\s\S]*?(?:-->|$)/g, (c) => c.replace(/[^\n]/g, "")).split(/\r?\n/);
  const c = { titulo: "", frase: "", tipo: "", sonidos: "", secciones: [], fijos: [], sueltos: [], nombres: [], rumor: [], abierto: [], tabla: [], textos: [] };
  let sec = "", ficha = null;
  const celdas = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map(limpio);
  lineas.forEach((l, k) => {
    const n = k + 1, h = /^(#{1,3})\s+(.+?)\s*$/.exec(l);
    if (h?.[1] === "#") { c.titulo = limpio(h[2]); return; }
    if (h?.[1] === "##") { sec = SECCIONES.find((s) => normal(s) === normal(h[2])) ?? limpio(h[2]); c.secciones.push(sec); ficha = null; return; }
    if (h) {
      if (sec !== "Fijo") return;
      const m = /^(lugar|ley|recurso|grupo|regla|atmosfera)(?:\s+\d+)?\s*[·:]\s*(.+)$/.exec(limpio(h[2]).replace(/^\p{L}+/u, normal));
      if (m) c.fijos.push(ficha = { tipo: m[1], nombre: m[2].trim(), linea: n, campos: {} });
      else { ficha = null; c.sueltos.push({ texto: limpio(h[2]), linea: n }); }
      return;
    }
    if (!l.trim()) return;
    const campo = /^\s*[-*]\s*(?:\*\*)?([^:*|]{2,40}?)(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.*)$/.exec(l);
    if (sec === "") {
      const f = /^(?:[-*]\s*)?(?:\*\*)?En una frase(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.*)$/i.exec(l.trim());
      const t = /^(?:[-*]\s*)?(?:\*\*)?Tipo(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.*)$/i.exec(l.trim());
      if (t) c.tipo = normal(limpio(t[1])).replace(/\.$/, "");
      if (f) { c.frase = limpio(f[1]); c.textos.push({ texto: c.frase, linea: n }); }
    } else if (sec === "Fijo") {
      if (ficha && campo) { const k2 = CAMPOS[ficha.tipo].find((x) => normal(x) === normal(campo[1])); ficha.campos[k2 ?? limpio(campo[1])] = limpio(campo[2]); c.textos.push({ texto: limpio(campo[2]), linea: n }); }
      else c.sueltos.push({ texto: limpio(l), linea: n });
    } else if (l.trim().startsWith("|")) {
      const f = celdas(l);
      if (f.every((x) => /^:?-*:?$/.test(x))) return;
      if (sec === "Nombres" && normal(f[0]) !== "nombre") { c.nombres.push({ nombre: f[0], es: f[1] ?? "", linea: n }); c.textos.push({ texto: f[1] ?? "", linea: n }); }
      if (sec === SECCIONES[4] && normal(f[0]) !== "fijo") { c.tabla.push({ fijo: f[0], ve: f[1] ?? "", juega: f[2] ?? "", pedir: f[3] ?? "", linea: n }); for (const x of f.slice(1, 3)) c.textos.push({ texto: x, linea: n }); }
    } else {
      const t = limpio(l.replace(/^\s*(?:[-*]|\d+[.)])\s*/, ""));
      if (sec === "Nombres" && /^sonidos?\s*:/i.test(t)) { c.sonidos = t.replace(/^sonidos?\s*:\s*/i, ""); return; }
      if (sec === "Rumor" || sec === "Abierto") { (sec === "Rumor" ? c.rumor : c.abierto).push({ texto: t, linea: n }); c.textos.push({ texto: t, linea: n }); }
    }
  });
  return c;
}

/** Palabras con mayúscula a media frase: en español casi siempre son nombres propios. */
export function propios(texto) {
  const out = [], re = /[\p{L}\p{N}]+/gu;
  for (let m; (m = re.exec(texto));) {
    if (!/^\p{Lu}\p{Ll}/u.test(m[0])) continue;
    // Al empezar una frase la mayúscula no dice nada; las comillas de apertura cuentan como principio.
    if (/(?:^|[.:;¿?¡!…(«"“—–])\s*$/.test(texto.slice(0, m.index))) continue;
    out.push(m[0]);
  }
  return out;
}

/** tipo: «juego» o «escena». Sin él manda la línea «Tipo:» del canon, y si tampoco está, es juego. */
export function revisar(md, { topes: cambios = {}, tipo = null } = {}) {
  const c = leerCanon(md), escena = (tipo ?? c.tipo) === "escena", fallas = [], avisos = [];
  const falla = (m, linea) => fallas.push(linea ? `Línea ${linea}: ${m}` : m), aviso = (m, linea) => avisos.push(linea ? `Línea ${linea}: ${m}` : m);

  const topes = { ...(escena ? TOPES_ESCENA : TOPES) };
  for (const [k, n] of Object.entries(cambios)) topes[k] = [Math.min(topes[k][0], n), n];
  if (c.tipo && !["juego", "escena"].includes(c.tipo)) falla(`«Tipo:» dice «${c.tipo}»; se escribe «juego» o «escena».`);
  if (c.secciones.some((s) => normal(s) === normal(SEMILLAS))) falla(`Todavía está «## ${SEMILLAS}»: pasa cada semilla a su sección y bórrala.`);

  const opcional = (s) => escena && ["Nombres", "Rumor", "Abierto"].includes(s);
  for (const s of SECCIONES) { const n = c.secciones.filter((x) => x === s).length; if (n > 1 || (!n && !opcional(s))) falla(n ? `La sección «${s}» está ${n} veces.` : `Falta la sección «## ${s}».`); }
  if (HUECO.test(normal(c.frase))) falla("Falta «En una frase:» debajo del título.");
  else if (c.frase.length > 220) aviso("«En una frase» pasa de 220 caracteres; si no cabe, el mundo todavía son dos ideas.");
  if ((!escena || c.nombres.length) && HUECO.test(normal(c.sonidos))) falla("En «Nombres» falta la línea «Sonidos:» con la regla para inventar nombres.");
  if (/\[FALTA|\bTODO\b|\bTBD\b/.test(md)) falla("Quedan pendientes marcados; decídelos o pásalos a «Abierto».");
  for (const s of c.sueltos) falla(`«${s.texto.slice(0, 60)}» está en «Fijo» sin ficha. Usa «### Lugar · …», Atmósfera, Ley, Recurso, Grupo o Regla, o pásalo a «Rumor».`, s.linea);

  for (const [tipo, [min, max]] of Object.entries(topes)) {
    const n = c.fijos.filter((f) => f.tipo === tipo).length;
    if (n < min) falla(`Falta «${tipo}»: hay ${n} y el arranque pide ${min}.`);
    if (n > max) falla(`Hay ${n} de «${tipo}» y el tope de arranque es ${max}. Junta dos o manda uno a «Rumor».`);
  }
  for (const f of c.fijos) for (const k of CAMPOS[f.tipo]) if (!(escena && SOLO_JUEGO.has(k)) && HUECO.test(normal(f.campos[k]).replace(/\.$/, ""))) {
    const porque = f.tipo !== "ley" ? "" : k === "Cuesta" ? " Un poder sin costo no pasa." : k === "No puede" ? " Un poder sin límite no pasa." : "";
    falla(`${f.tipo} «${f.nombre}»: «${k}» está vacío o no dice nada.${porque}`, f.linea);
  }
  const grupos = c.fijos.filter((f) => f.tipo === "grupo");
  for (const g of grupos) {
    const otros = grupos.filter((o) => o !== g);
    if (!escena && otros.length && !otros.some((o) => normal(g.campos["Choca con"]).includes(normal(o.nombre)))) falla(`grupo «${g.nombre}»: «Choca con» debe nombrar a otro grupo.`, g.linea);
    if (otros.some((o) => normal(o.campos.Quiere) === normal(g.campos.Quiere) && normal(g.campos.Quiere))) falla(`grupo «${g.nombre}»: quiere exactamente lo mismo que el otro; así no chocan.`, g.linea);
  }

  // Un nombre se define una sola vez: en su ficha de «Fijo» o en la tabla de «Nombres».
  const definidos = [...c.fijos.map((f) => ({ nombre: f.nombre, linea: f.linea, donde: "Fijo" })), ...c.nombres.map((x) => ({ nombre: x.nombre, linea: x.linea, donde: "Nombres" }))];
  const vistos = new Map();
  for (const d of definidos) {
    const k = palabras(d.nombre).join(" ");
    if (!k) { falla("hay un nombre vacío.", d.linea); continue; }
    if (vistos.has(k)) falla(`«${d.nombre}» está definido dos veces (también en la línea ${vistos.get(k).linea}).`, d.linea); else vistos.set(k, d);
  }
  for (const x of c.nombres) if (HUECO.test(normal(x.es))) falla(`«${x.nombre}» no dice qué es.`, x.linea);
  const gente = c.nombres.filter((x) => /^\p{L}+$/u.test(x.nombre));
  gente.forEach((a, i) => gente.slice(i + 1).forEach((b) => { if (normal(a.nombre).slice(0, 3) === normal(b.nombre).slice(0, 3)) aviso(`«${a.nombre}» y «${b.nombre}» empiezan igual; se van a confundir.`, b.linea); }));

  // Las reglas y el recurso se titulan con palabras comunes: cuentan como definidos, y no pasa nada por ello.
  const conocidas = new Set([...definidos.map((d) => d.nombre), c.titulo].flatMap(palabras));
  const raros = new Map();
  for (const t of c.textos) for (const p of propios(t.texto)) if (!conocidas.has(normal(p)) && !raros.has(p)) raros.set(p, t.linea);
  for (const [p, linea] of raros) falla(`«${p}» parece un nombre propio y nadie lo define. Ponlo en «Nombres» o escríbelo con minúscula.`, linea);

  // Lo que se ve o se juega.
  const clave = (t) => palabras(String(t).replace(/^\s*(?:lugar|ley|recurso|grupo|regla|atm[oó]sfera)(?:\s+\d+)?\s*[·:]\s*/i, "")).join(" ");
  const filas = new Map();
  for (const r of c.tabla) {
    const k = clave(r.fijo);
    if (filas.has(k)) falla(`«${r.fijo}» tiene dos filas en la tabla.`, r.linea); else filas.set(k, r);
    if (!c.fijos.some((f) => clave(f.nombre) === k)) falla(`la tabla habla de «${r.fijo}», que no está en «Fijo».`, r.linea);
  }
  const dice = (t) => !HUECO.test(normal(t).replace(/\.$/, "")) && !VAGO.test(normal(t));
  for (const f of c.fijos) {
    const r = filas.get(clave(f.nombre));
    if (!r) { falla(`${f.tipo} «${f.nombre}» no tiene fila en «Lo que se ve o se juega». Si no se ve ni se juega, va a «Rumor».`, f.linea); continue; }
    const ve = dice(r.ve), juega = dice(r.juega);
    if (escena && !ve) falla(`«${f.nombre}» no dice qué se ve; en una escena todo lo fijo se ve.`, r.linea);
    else if (!ve && !juega) falla(`«${f.nombre}» no se ve ni se juega; pásalo a «Rumor» o dale algo concreto.`, r.linea);
    else if (!escena && f.tipo === "ley" && !(ve && juega)) falla(`la ley «${f.nombre}» tiene que verse y también jugarse.`, r.linea);
    else if (!escena && f.tipo === "regla" && !juega) falla(`la regla «${f.nombre}» no se juega; así es ambiente, no regla.`, r.linea);
    if ((ve || juega) && !dice(r.pedir)) aviso(`«${f.nombre}» no dice qué palabra técnica pedir.`, r.linea);
  }

  if (!escena && !c.rumor.length) aviso("«Rumor» está vacío: dos o tres cosas que se dicen y nadie confirma le dan fondo al lugar.");
  if (!escena && !c.abierto.length) aviso("«Abierto» está vacío: anota al menos una pregunta que todavía no decides.");
  for (const a of c.abierto) if (!a.texto.includes("?")) aviso("lo abierto se escribe como pregunta.", a.linea);
  const fijosTexto = new Set(c.fijos.flatMap((f) => Object.values(f.campos)).map(normal).filter(Boolean));
  for (const r of [...c.rumor, ...c.abierto]) if (fijosTexto.has(normal(r.texto))) falla("esto ya es «Fijo»; no puede ser también rumor ni pregunta.", r.linea);
  for (const t of c.textos) for (const [re, que] of TRILLADO) if (re.test(normal(t.texto))) aviso(`suena a ${que}. Dale una vuelta propia o quítalo.`, t.linea);

  const cuenta = Object.fromEntries(Object.keys(topes).map((t) => [t, c.fijos.filter((f) => f.tipo === t).length]));
  return { ok: !fallas.length, tipo: escena ? "escena" : "juego", fallas, avisos, cuenta, nombres: definidos.length };
}

const AYUDA = `revisar-canon.mjs: revisa el canon (lo que es verdad en tu mundo) antes de construirlo.

Uso:
  node revisar-canon.mjs --canon mundo/CANON.md [--tipo juego|escena] [--topes regla=4,grupo=3] [--json]

Revisa las secciones, el tamaño del arranque (un lugar, una ley, un recurso, dos grupos, tres reglas), que cada cosa
fija se vea o se juegue, que la ley tenga costo y límite, y que ningún nombre se repita ni salga sin definir.

Opciones:
  --canon <archivo>   el canon, en Markdown
  --tipo <tipo>       «juego» o «escena» (para ver, sin reglas: pide lugar, atmósfera y lo que se ve). Sin esta opción
                      manda la línea «Tipo:» del canon; si no está, es juego
  --topes <lista>     sube el máximo de lugar, ley, recurso, grupo, regla o atmosfera cuando el juego crece (de 1 a 12)
  --json              resultado para otros programas
  --help              esta ayuda

Salida: 0 = pasa, 1 = no pasa, 2 = error de uso.
`;

function principal(argv = process.argv.slice(2)) {
  if (argv.includes("--help") || argv.includes("-h")) { process.stdout.write(AYUDA); return 0; }
  const json = argv.includes("--json"), op = {};
  const mal = (m) => { if (json) process.stdout.write(JSON.stringify({ ok: false, error: m }) + "\n"); else process.stderr.write(`${m}\n\n${AYUDA}`); return 2; };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--json") continue;
    if (!["--canon", "--topes", "--tipo"].includes(argv[i])) return mal(`Opción desconocida: ${argv[i]}`);
    if (!argv[i + 1]) return mal(`A ${argv[i]} le falta su valor.`);
    op[argv[i].slice(2)] = argv[++i];
  }
  if (!op.canon) return mal("Dime qué archivo reviso con --canon <archivo>.");
  if (op.tipo && !["juego", "escena"].includes(op.tipo)) return mal(`«--tipo» es juego o escena, no «${op.tipo}».`);
  const topes = {};
  for (const par of op.topes?.split(",") ?? []) {
    const m = /^(\w+)=(\d{1,2})$/.exec(par.trim());
    if (!m || !Object.hasOwn(TOPES, m[1]) || +m[2] < 1 || +m[2] > 12) return mal(`No entiendo «${par}» en --topes; se escribe regla=4.`);
    topes[m[1]] = +m[2];
  }
  let md;
  try { md = fs.readFileSync(op.canon, "utf8"); } catch (e) { return mal(`No pude leer ${op.canon}: ${e.code === "ENOENT" ? "no existe" : "no es un archivo que pueda abrir"}.`); }
  const r = revisar(md, { topes, tipo: op.tipo });
  if (json) process.stdout.write(JSON.stringify(r, null, 2) + "\n");
  else {
    process.stdout.write(`${r.ok ? "PASA" : "NO PASA"} · ${r.tipo} · ${r.fallas.length} fallas · ${r.avisos.length} avisos · ${Object.entries(r.cuenta).map(([t, n]) => `${t} ${n}`).join(", ")}\n`);
    for (const f of r.fallas) process.stdout.write(`  falla: ${f}\n`);
    for (const a of r.avisos) process.stdout.write(`  aviso: ${a}\n`);
  }
  return r.ok ? 0 : 1;
}

const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) process.exitCode = principal();
