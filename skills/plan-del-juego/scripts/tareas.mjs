#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// tareas.mjs — cuida la lista de tareas del juego (tareas.json): orden, dependencias, una sola en curso, y que «hecha»
// quiera decir probada. También crea la lista base y revisa que DISENO.md esté completo. Sin red.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { crearLista, DESTINOS, TAMANOS, TIPOS } from "./lista-base.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
// skills/plan-del-juego/scripts → raíz del plugin. Exportada a .claude/skills/, la misma cuenta da .claude/, y las
// demás skills siguen estando en <raíz>/skills/.
export const RAIZ = path.resolve(AQUI, "..", "..", "..");
export const FASES = ["", "Idea", "Mundo", "Plan", "Escena", "Movimiento", "Reglas", "Contenido", "Capas finas", "Cierre", "Entrega"];
const ESTADOS = ["pendiente", "en_curso", "hecha"];
// Diez minutos por prueba: una partida completa con fotos tarda uno o dos; más de diez es que se quedó colgada.
const TOPE_PRUEBA = 10 * 60 * 1000;
// Un criterio más corto que esto casi nunca dice qué se debe ver («funciona», «listo»).
const MIN_CRITERIO = 20;
const MIN_EVIDENCIA = 12;
const VAGO = /(?<!\p{L})(?:se ve|se vea|queda|quede|funciona|funcione|anda|se siente|se sienta|está|esté)\s+(?:muy\s+|más\s+)?(?:bien|bonit[oa]|épic[oa]|genial|correctamente|mejor|list[oa]|increíble)(?!\p{L})/iu;

const AYUDA = `tareas.mjs — la lista de tareas del juego (tareas.json).

Uso:
  node tareas.mjs --nuevo --destino artefacto --tamano XS --tipo juego --juego "Nombre"   crea la lista base
  node tareas.mjs --revisar                        orden, dependencias, criterios y compuertas
  node tareas.mjs --siguiente                      la tarea que toca (o la que quedó a medias)
  node tareas.mjs --empezar F4-01                  la pone en curso (solo una a la vez)
  node tareas.mjs --hecha F4-01 --evidencia "…"    corre sus pruebas y, si todas pasan, la marca
  node tareas.mjs --soltar F4-01                   la regresa a pendiente (se cortó, o dejó de pasar)
  node tareas.mjs --repasar                        vuelve a correr las pruebas de la última hecha
  node tareas.mjs --estado                         avance por fase
  node tareas.mjs --diseno DISENO.md [--parte idea] [--tipo escena]   revisa que el diseño esté completo

Opciones:
  --archivo RUTA       otra lista (por defecto tareas.json)
  --si-persona "…"     lo que dijo la persona al jugar; obligatorio en las compuertas
  --a-mano "…"         lo que la persona vio, solo si a probar-juego le falta el navegador de pruebas (salida 2)
  --sin-correr         no corre pruebas; se niega si la tarea las tiene
  --destino            ${DESTINOS.join(" | ")}
  --tamano             ${TAMANOS.join(" | ")}
  --tipo               ${TIPOS.join(" | ")} (escena: se mira o se recorre; sin fases 6 y 7)
  --json · --help

Las pruebas son comandos «node archivo.mjs …», sin «;», «|», «&&» ni «>». \${CLAUDE_PLUGIN_ROOT} se resuelve solo.
Salida: 0 = pasa · 1 = no pasa · 2 = error de uso.
`;

const conCodigo = (codigo) => (m) => Object.assign(new Error(m), { codigo });
const usoMal = conCodigo(2), noPasa = conCodigo(1);
const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const esTexto = (x) => typeof x === "string" && x.trim() !== "";

// ───────────────────────── comandos de prueba ─────────────────────────
/**
 * Parte un comando en palabras sin usar la terminal. Solo acepta «node archivo …»: la lista vive en el proyecto, y un
 * archivo editable no debe poder lanzar cualquier programa sin que la guardia lo vea.
 */
export function partirComando(texto, raiz = RAIZ) {
  if (!esTexto(texto)) throw noPasa("la prueba está vacía");
  const palabras = [];
  let palabra = null, comilla = "";
  for (const c of texto) {
    if (comilla) { if (c === comilla) comilla = ""; else palabra += c; continue; }
    if (c === '"' || c === "'") { comilla = c; palabra ??= ""; continue; }
    if (/\s/.test(c)) { if (palabra !== null) palabras.push(palabra); palabra = null; if (/[\r\n]/.test(c)) throw noPasa("la prueba va en un solo renglón"); continue; }
    if (";|&<>`".includes(c)) throw noPasa(`la prueba usa «${c}»: escribe un comando por elemento de la lista`);
    palabra = (palabra ?? "") + c;
  }
  if (comilla) throw noPasa("la prueba tiene una comilla sin cerrar");
  if (palabra !== null) palabras.push(palabra);
  const args = palabras.map((p) => p.replaceAll("${CLAUDE_PLUGIN_ROOT}", () => raiz));
  if (args.some((p) => /\$[({A-Za-z_]/.test(p.replaceAll(raiz, "")))) throw noPasa("la prueba usa una variable; solo se resuelve ${CLAUDE_PLUGIN_ROOT}");
  if (args[0] !== "node") throw noPasa("la prueba debe empezar con «node»");
  if (!args[1]) throw noPasa("la prueba no dice qué archivo correr");
  if (args[1].startsWith("-") && !["--test", "--check"].includes(args[1])) throw noPasa(`la prueba usa «node ${args[1]}»; corre un archivo, --test o --check`);
  return args.slice(1);
}

/** Corre las pruebas en orden y se detiene en la primera que falla. */
export function correrPruebas(tarea, carpeta) {
  const hechas = [];
  for (const comando of tarea.prueba) {
    const args = partirComando(comando);
    if (!args[0].startsWith("-") && !fs.existsSync(path.resolve(carpeta, args[0]))) {
      hechas.push({ comando, codigo: 2, salida: `No existe ${args[0]}. Si es una skill del plugin, revisa que esté instalada y al día.`, falta: true });
      return { ok: false, hechas };
    }
    const r = spawnSync(process.execPath, args, { cwd: carpeta, encoding: "utf8", timeout: TOPE_PRUEBA, maxBuffer: 64 * 1024 * 1024 });
    const colgada = r.error?.code === "ETIMEDOUT";
    const salida = colgada ? "Pasó de diez minutos y se detuvo." : `${r.stdout ?? ""}${r.stderr ?? ""}${r.error ? `\n${r.error.message}` : ""}`.trim();
    hechas.push({ comando, codigo: r.status ?? 1, salida: salida.split("\n").slice(-30).join("\n") });
    if (r.status !== 0) return { ok: false, hechas };
  }
  return { ok: true, hechas };
}

// ───────────────────────── leer, revisar y guardar ─────────────────────────
export function leer(archivo) {
  let texto;
  try { texto = fs.readFileSync(archivo, "utf8"); } catch (e) {
    throw usoMal(e.code === "ENOENT" ? `No existe ${archivo}. Créalo con --nuevo.` : `No pude leer ${archivo} (${e.code}).`);
  }
  let d;
  try { d = JSON.parse(texto); } catch { throw noPasa(`${archivo} no es JSON válido. No lo rehagas: arregla la coma o comilla que falta, o recupéralo de git.`); }
  if (!esObjeto(d) || !Array.isArray(d.tareas)) throw noPasa(`${archivo} debe ser un objeto JSON con una lista «tareas».`);
  return d;
}

function guardar(archivo, datos) { // primero a un archivo de al lado: si se corta la luz, la lista vieja sigue entera
  const temporal = `${archivo}.${process.pid}.tmp`;
  fs.writeFileSync(temporal, JSON.stringify(datos, null, 2) + "\n");
  fs.renameSync(temporal, archivo);
}

/** Devuelve { errores, avisos }. Con errores no se empieza ni se cierra nada. */
export function revisar(d) {
  const errores = [], avisos = [], lugar = new Map(), tareas = d.tareas;
  if (d.version !== 1) errores.push("«version» debe ser 1");
  if (!esTexto(d.juego)) errores.push("falta el nombre del juego en «juego»");
  if (!DESTINOS.includes(d.destino)) errores.push(`«destino» debe ser ${DESTINOS.join(", ")}`);
  if (!TAMANOS.includes(d.tamano)) errores.push(`«tamano» debe ser ${TAMANOS.join(" o ")}; un juego más grande se parte en varios`);
  if (d.tipo !== undefined && !TIPOS.includes(d.tipo)) errores.push(`«tipo» debe ser ${TIPOS.join(" o ")}`);
  if (!tareas.length) errores.push("la lista de tareas está vacía");
  tareas.forEach((t, i) => {
    if (!esObjeto(t)) { errores.push(`la tarea número ${i + 1} no es un objeto`); return; }
    const n = esTexto(t.id) ? t.id : `tarea ${i + 1}`, mal = (m) => errores.push(`${n}: ${m}`);
    const forma = /^F(\d{1,2})-\d{2}[a-z]?$/.exec(typeof t.id === "string" ? t.id : "");
    if (!forma) mal("el id debe verse como F4-01"); else if (+forma[1] !== t.fase) mal(`el id dice fase ${+forma[1]} y «fase» dice ${JSON.stringify(t.fase)}`);
    if (lugar.has(t.id)) mal("el id está repetido"); else lugar.set(t.id, i);
    if (!Number.isInteger(t.fase) || t.fase < 1 || t.fase > 10) mal("«fase» va de 1 a 10");
    if (!esTexto(t.titulo)) mal("falta el título");
    if (!ESTADOS.includes(t.estado)) mal(`«estado» debe ser ${ESTADOS.join(", ")}`);
    if (typeof t.persona !== "boolean") mal("«persona» debe ser true o false");
    if (!Array.isArray(t.depende) || t.depende.some((x) => typeof x !== "string")) mal("«depende» debe ser una lista de ids");
    if (!Array.isArray(t.criterio) || !t.criterio.length) mal("falta «criterio»: qué se debe ver u oír cuando esté lista");
    else for (const c of t.criterio) {
      if (!esTexto(c) || c.trim().length < MIN_CRITERIO) mal(`el criterio «${String(c)}» es muy corto; di qué debe pasar en la pantalla`);
      else if (VAGO.test(c)) mal(`el criterio «${c}» no se puede comprobar; cámbialo por algo que se vea, se cuente o se mida`);
    }
    if (!Array.isArray(t.prueba)) mal("«prueba» debe ser una lista de comandos (puede ir vacía)");
    else {
      for (const p of t.prueba) try { partirComando(p); } catch (e) { mal(e.message); }
      if (!t.prueba.length && !t.persona && t.fase >= 4) mal("desde la fase 4 toda tarea lleva una prueba o es compuerta de la persona");
    }
    if (t.estado === "hecha" && !esTexto(t.evidencia)) mal("está hecha pero no tiene evidencia");
  });
  if (errores.length) return { errores, avisos };

  // Primero los ciclos, que es la causa; el orden solo diría «va después».
  const color = new Map();
  const visitar = (id, camino) => {
    if (color.get(id) === 2 || !lugar.has(id)) return;
    if (color.get(id) === 1) { errores.push(`dependencia en círculo: ${[...camino.slice(camino.indexOf(id)), id].join(" → ")}`); return; }
    color.set(id, 1);
    for (const x of tareas[lugar.get(id)].depende) visitar(x, [...camino, id]);
    color.set(id, 2);
  };
  for (const t of tareas) visitar(t.id, []);
  const enCiclo = errores.length > 0;
  let fase = 0;
  tareas.forEach((t, i) => {
    for (const x of t.depende) {
      if (!lugar.has(x)) errores.push(`${t.id}: depende de ${x}, que no existe`);
      else if (!enCiclo && lugar.get(x) >= i) errores.push(`${t.id}: depende de ${x}, que va después en la lista`);
      else if (t.estado === "hecha" && tareas[lugar.get(x)].estado !== "hecha") avisos.push(`${t.id} está hecha, pero ${x} (de la que depende) ya no`);
    }
    if (t.fase < fase) avisos.push(`${t.id}: es de la fase ${t.fase} y va después de tareas de la fase ${fase}`);
    fase = Math.max(fase, t.fase);
  });
  const enCurso = tareas.filter((t) => t.estado === "en_curso");
  if (enCurso.length > 1) errores.push(`hay ${enCurso.length} tareas en curso (${enCurso.map((t) => t.id).join(", ")}); deja una y suelta las demás con --soltar`);
  // Compuertas de la persona. Juego: al cerrar la 6 y, en la 7, tras el primer nivel terminado. Escena: al cerrar la 4
  // (elegir aspecto) y al cerrar la 8 (mirarla terminada); no tiene reglas ni niveles, así que la 6 y la 7 no existen.
  const escena = d.tipo === "escena", de = (f) => tareas.filter((t) => t.fase === f), cierra = (f) => { if (de(f).length && !de(f).at(-1).persona) errores.push(`la última tarea de la fase ${f} debe ser compuerta de la persona («persona»: true)`); };
  if (escena) {
    for (const t of [...de(6), ...de(7)]) errores.push(`${t.id}: una escena no tiene fase ${t.fase} (${FASES[t.fase]}); pásala a la 5 o a la 8, o cambia «tipo» a juego`);
    cierra(4); cierra(8);
  } else {
    cierra(6);
    if (de(7).length && !de(7).some((t) => t.persona)) errores.push("falta la compuerta de la fase 7: la persona juega el primer nivel terminado");
  }
  for (let f = 1; f <= 10; f++) if (!(escena && (f === 6 || f === 7)) && !de(f).length) avisos.push(`la fase ${f} (${FASES[f]}) no tiene tareas`);
  if (tareas.length > 60) avisos.push(`son ${tareas.length} tareas; para un tamaño ${d.tamano} suele sobrar algo que recortar`);
  return { errores, avisos };
}

/** Por qué no se puede empezar esta tarea, o null. */
export function motivoDeEspera(d, t) {
  const faltan = t.depende.filter((x) => d.tareas.find((y) => y.id === x)?.estado !== "hecha");
  if (faltan.length) return `espera a ${faltan.join(", ")}`;
  const puerta = d.tareas.slice(0, d.tareas.indexOf(t)).find((x) => x.persona && x.estado !== "hecha");
  return puerta ? `espera la compuerta ${puerta.id}: la persona todavía no la prueba y dice «sí»` : null;
}

/** { tarea, retomada } · { fin: true } · { bloqueada: motivo } */
export function siguiente(d) {
  const media = d.tareas.find((t) => t.estado === "en_curso");
  if (media) return { tarea: media, retomada: true };
  const pendientes = d.tareas.filter((t) => t.estado === "pendiente");
  if (!pendientes.length) return { fin: true };
  const tarea = pendientes.find((t) => !motivoDeEspera(d, t));
  return tarea ? { tarea, retomada: false } : { bloqueada: `${pendientes[0].id} ${motivoDeEspera(d, pendientes[0])}` };
}

// ───────────────────────── DISENO.md ─────────────────────────
const IDEA = { juego: ["La frase", "Cómo se gana y cómo se pierde", "Qué se siente", "Destino y tamaño"], escena: ["La frase", "Qué cambia y qué responde", "Qué se siente", "Destino y tamaño"] };
const RESTO = ["Cinco situaciones", "El primer minuto", "Sin esto no hay juego", "Después", "Medidas", "Para el próximo juego"];
/** Lista de problemas de DISENO.md; vacía si está completo. */
export function revisarDiseno(texto, { parte = "todo", tipo = "juego" } = {}) {
  const partes = new Map();
  let actual = null;
  for (const linea of texto.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/)) {
    const m = /^##\s+(.+?)\s*$/.exec(linea);
    if (m) { actual = m[1].toLowerCase(); partes.set(actual, ""); } else if (actual !== null) partes.set(actual, partes.get(actual) + linea + "\n");
  }
  const problemas = [];
  for (const s of [...IDEA[tipo], ...(parte === "idea" ? [] : RESTO)]) {
    const cuerpo = partes.get(s.toLowerCase());
    if (cuerpo === undefined) { problemas.push(`falta la sección «## ${s}»`); continue; }
    // Las medidas se conocen hasta la fase 5: ahí se permite [FALTA: …].
    if (!cuerpo.trim()) problemas.push(`«${s}» está vacía`);
    else if (s !== "Medidas" && /\[FALTA/.test(cuerpo)) problemas.push(`«${s}» todavía dice [FALTA…]`);
    else if (/<[^<>\n]{3,}>/.test(cuerpo)) problemas.push(`«${s}» conserva una instrucción de la plantilla entre < >`);
    if (s === "Cinco situaciones" && (cuerpo.match(/^\s*(?:\d+[.)]|[-*])\s+\S/gm) ?? []).length < 5) problemas.push("«Cinco situaciones» tiene menos de cinco");
  }
  return problemas;
}

// ───────────────────────── línea de comandos ─────────────────────────
const CON_VALOR = new Set(["archivo", "empezar", "hecha", "soltar", "evidencia", "si-persona", "a-mano", "destino", "tamano", "tipo", "juego", "diseno", "parte"]);
const SOLAS = new Set(["revisar", "siguiente", "estado", "nuevo", "repasar", "sin-correr", "json", "help"]);
const ACCIONES = ["revisar", "siguiente", "empezar", "hecha", "soltar", "repasar", "estado", "nuevo", "diseno"];
function leerOpciones(argv) {
  const op = {};
  for (let i = 0; i < argv.length; i++) {
    const [, k, pegado] = /^--([a-z-]+)(?:=([\s\S]*))?$/.exec(argv[i]) ?? [];
    if (k && SOLAS.has(k) && pegado === undefined) op[k] = true;
    else if (k && CON_VALOR.has(k)) {
      const v = pegado ?? argv[++i];
      if (v === undefined || (pegado === undefined && v.startsWith("--"))) throw usoMal(`--${k} necesita un valor.`);
      op[k] = v;
    } else throw usoMal(`Opción desconocida: ${argv[i]}. Mira --help.`);
  }
  return op;
}
const hoy = () => { const f = new Date(); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`; }; // fecha local, no UTC
const unRenglon = (s) => s.replace(/\s+/g, " ").trim();
const pintar = (t) => [`${t.id} · fase ${t.fase} ${FASES[t.fase]} · ${t.titulo}`, "Lista cuando:", ...t.criterio.map((c) => `  - ${c}`),
  ...(t.prueba.length ? ["Se prueba con:", ...t.prueba.map((p) => `  ${p}`)] : ["Sin prueba automática."]), ...(t.persona ? ["Compuerta: la persona lo prueba con sus manos y contesta."] : [])].join("\n");
const pintarPruebas = (r) => r.hechas.map((h) => `${h.codigo === 0 ? "pasa" : `NO PASA (salida ${h.codigo})`}  ${h.comando}${h.codigo === 0 || !h.salida ? "" : `\n${h.salida.replace(/^/gm, "    ")}`}`).join("\n");

/** Devuelve { codigo, texto, datos }. */
export function ejecutar(argv) {
  const op = leerOpciones(argv);
  if (op.help) return { codigo: 0, texto: AYUDA, datos: { ok: true, ayuda: AYUDA } };
  const pedidas = ACCIONES.filter((a) => op[a] !== undefined);
  if (pedidas.length !== 1) throw usoMal(pedidas.length ? `Pide una sola acción a la vez (${pedidas.map((a) => `--${a}`).join(", ")}).` : `Falta decir qué hacer. Mira --help.`);
  const accion = pedidas[0];
  if (op.tipo !== undefined && !TIPOS.includes(op.tipo)) throw usoMal(`--tipo debe ser ${TIPOS.join(" o ")}.`);

  if (accion === "diseno") {
    if (op.parte !== undefined && !["idea", "todo"].includes(op.parte)) throw usoMal("--parte debe ser idea o todo.");
    let texto;
    try { texto = fs.readFileSync(op.diseno, "utf8"); } catch { throw usoMal(`No pude leer ${op.diseno}.`); }
    const problemas = revisarDiseno(texto, { parte: op.parte, tipo: op.tipo });
    return { codigo: problemas.length ? 1 : 0, texto: problemas.length ? `Al diseño le falta:\n${problemas.map((p) => `- ${p}`).join("\n")}\n` : "El diseño está completo.\n", datos: { ok: !problemas.length, problemas } };
  }

  const archivo = path.resolve(op.archivo ?? "tareas.json"), carpeta = path.dirname(archivo);
  if (accion === "nuevo") {
    if (!DESTINOS.includes(op.destino)) throw usoMal(`--destino debe ser ${DESTINOS.join(", ")}.`);
    if (!TAMANOS.includes(op.tamano)) throw usoMal(`--tamano debe ser ${TAMANOS.join(" o ")}.`);
    if (!esTexto(op.juego) || /[\r\n]/.test(op.juego)) throw usoMal('Falta el nombre: --juego "…", en un solo renglón.');
    if (!fs.existsSync(carpeta)) throw usoMal(`No existe la carpeta ${carpeta}.`);
    const d = crearLista({ juego: op.juego.trim(), destino: op.destino, tamano: op.tamano, tipo: op.tipo ?? "juego" });
    try { fs.writeFileSync(archivo, JSON.stringify(d, null, 2) + "\n", { flag: "wx" }); } catch (e) {
      throw noPasa(e.code === "EEXIST" ? `Ya existe ${archivo} y no lo piso: ahí está el avance. Si de verdad quieres empezar otra lista, usa --archivo con otro nombre.` : `No pude escribir ${archivo} (${e.code}).`);
    }
    return { codigo: 0, texto: `Lista base creada con ${d.tareas.length} tareas: ${archivo}\nCambia títulos y criterios por los de este juego y corre --revisar.\n`, datos: { ok: true, archivo, tareas: d.tareas.length } };
  }

  const d = leer(archivo), { errores, avisos } = revisar(d);
  const buscar = (id) => { const t = d.tareas.find((x) => x?.id === id); if (!t) throw usoMal(`No existe la tarea ${id}.`); return t; };
  if (accion === "revisar") return { codigo: errores.length ? 1 : 0, datos: { ok: !errores.length, errores, avisos, tareas: d.tareas.length },
    texto: [errores.length ? `No pasa: ${errores.length} problema(s).` : `La lista está en orden: ${d.tareas.length} tareas.`, ...errores.map((e) => `- ${e}`), ...avisos.map((a) => `aviso: ${a}`)].join("\n") + "\n" };
  if (accion === "soltar") { // funciona aunque la lista tenga errores: es la salida cuando quedaron dos en curso
    const t = buscar(op.soltar);
    if (t.estado === "pendiente") throw noPasa(`${t.id} ya estaba pendiente.`);
    t.estado = "pendiente"; t.evidencia = ""; guardar(archivo, d);
    return { codigo: 0, texto: `${t.id} vuelve a estar pendiente.\n`, datos: { ok: true, tarea: t } };
  }
  if (errores.length) throw noPasa(`La lista tiene problemas y así no avanzo:\n${errores.map((e) => `- ${e}`).join("\n")}`);

  if (accion === "estado") {
    const fases = [];
    for (let f = 1; f <= 10; f++) { const ts = d.tareas.filter((t) => t.fase === f); if (ts.length) fases.push({ fase: f, nombre: FASES[f], hechas: ts.filter((t) => t.estado === "hecha").length, total: ts.length }); }
    const s = siguiente(d), hechas = d.tareas.filter((t) => t.estado === "hecha").length;
    const sigue = s.fin ? "Todo está hecho." : s.bloqueada ? `Detenido: ${s.bloqueada}.` : `${s.retomada ? "A medias" : "Sigue"}: ${s.tarea.id} · ${s.tarea.titulo}`;
    return { codigo: 0, datos: { ok: true, juego: d.juego, destino: d.destino, tamano: d.tamano, hechas, total: d.tareas.length, fases, sigue: s.tarea?.id ?? null, retomada: !!s.retomada, avisos },
      texto: `${d.juego} · ${d.destino} · ${d.tamano} · ${hechas} de ${d.tareas.length} tareas\n${fases.map((f) => `${f.hechas === f.total ? "[x]" : f.hechas ? "[~]" : "[ ]"} ${String(f.fase).padStart(2)} ${f.nombre.padEnd(12)} ${f.hechas}/${f.total}`).join("\n")}\n${sigue}\n${avisos.map((a) => `aviso: ${a}\n`).join("")}` };
  }
  if (accion === "siguiente") {
    const s = siguiente(d);
    if (s.fin) return { codigo: 0, texto: "Todas las tareas están hechas.\n", datos: { ok: true, fin: true, tarea: null } };
    if (s.bloqueada) throw noPasa(`No hay tarea que se pueda empezar: ${s.bloqueada}.`);
    return { codigo: 0, texto: `${s.retomada ? "Quedó a medias; revisa qué hay escrito y termínala antes de tomar otra.\n" : ""}${pintar(s.tarea)}\n`, datos: { ok: true, fin: false, retomada: s.retomada, tarea: s.tarea } };
  }
  if (accion === "repasar") {
    const t = d.tareas.filter((x) => x.estado === "hecha" && x.prueba.length).at(-1);
    if (!t) return { codigo: 0, texto: "Todavía no hay tareas hechas con prueba.\n", datos: { ok: true, tarea: null, pruebas: [] } };
    const r = correrPruebas(t, carpeta);
    return { codigo: r.ok ? 0 : 1, texto: `${r.ok ? `Lo anterior sigue vivo (${t.id}).` : `${t.id} ya no pasa. Arréglalo antes de seguir.`}\n${pintarPruebas(r)}\n`, datos: { ok: r.ok, tarea: t.id, pruebas: r.hechas } };
  }
  if (accion === "empezar") {
    const t = buscar(op.empezar), otra = d.tareas.find((x) => x.estado === "en_curso" && x !== t);
    if (t.estado === "hecha") throw noPasa(`${t.id} ya está hecha. Si dejó de pasar, regrésala con --soltar.`);
    if (otra) throw noPasa(`Ya hay una en curso: ${otra.id} · ${otra.titulo}. Termínala o suéltala con --soltar.`);
    const espera = motivoDeEspera(d, t);
    if (espera) throw noPasa(`${t.id} ${espera}.`);
    const retomada = t.estado === "en_curso";
    t.estado = "en_curso"; guardar(archivo, d);
    return { codigo: 0, texto: `${retomada ? "Retomas" : "Empiezas"} ${pintar(t)}\n`, datos: { ok: true, retomada, tarea: t } };
  }
  // --hecha
  const t = buscar(op.hecha);
  if (t.estado !== "en_curso") throw noPasa(t.estado === "hecha" ? `${t.id} ya estaba hecha.` : `${t.id} no está en curso. Primero --empezar ${t.id}.`);
  const espera = motivoDeEspera(d, t);
  if (espera) throw noPasa(`${t.id} ${espera}.`);
  if (!esTexto(op.evidencia) || unRenglon(op.evidencia).length < MIN_EVIDENCIA) throw usoMal('Falta la evidencia: --evidencia "qué se vio y dónde está la foto o la salida".');
  if (t.persona && !esTexto(op["si-persona"])) throw noPasa(`${t.id} es compuerta. La persona tiene que jugar y contestar; anota sus palabras con --si-persona "…". No las inventes.`);
  if (op["sin-correr"] && t.prueba.length) throw noPasa(`${t.id} tiene ${t.prueba.length} prueba(s). Sin correrlas no se marca.`);
  const r = correrPruebas(t, carpeta);
  let aMano = "";
  if (!r.ok) {
    const f = r.hechas.at(-1);
    // Salida 2 de probar-juego = no pudo abrir el navegador de pruebas. Solo ahí vale el recorrido hecho por la persona.
    const sinNavegador = f.codigo === 2 && !f.falta && /(?:^|[\\/\s"])probar-juego[\\/]scripts[\\/]/.test(f.comando);
    if (sinNavegador && esTexto(op["a-mano"])) aMano = ` · Probado a mano, sin prueba automática: «${unRenglon(op["a-mano"])}»`;
    else return { codigo: 1, datos: { ok: false, tarea: t.id, pruebas: r.hechas },
      texto: `${t.id} NO se marcó: una prueba no pasó.\n${pintarPruebas(r)}\n${sinNavegador ? 'A la prueba le faltó algo para correr. Instálalo con permiso de la persona o recorran el juego juntos y usa --a-mano "lo que vio".\n' : ""}` };
  }
  // La prueba puede tardar minutos: se vuelve a leer la lista para no borrar un cambio hecho mientras corría.
  const fresco = leer(archivo), tf = fresco.tareas.find((x) => x?.id === t.id);
  if (tf?.estado !== "en_curso" || JSON.stringify([tf.prueba, tf.criterio]) !== JSON.stringify([t.prueba, t.criterio])) throw noPasa(`${t.id} cambió mientras corrían las pruebas. Revísala y vuelve a correr --hecha.`);
  tf.estado = "hecha";
  tf.evidencia = `${hoy()} · ${unRenglon(op.evidencia)}${t.persona ? ` · La persona dijo: «${unRenglon(op["si-persona"])}»` : ""}${aMano}`;
  guardar(archivo, fresco);
  const s = siguiente(fresco);
  return { codigo: 0, datos: { ok: true, tarea: tf, pruebas: r.hechas, a_mano: !!aMano, sigue: s.tarea?.id ?? null },
    texto: `${t.id} hecha.\n${r.hechas.length ? pintarPruebas(r) + "\n" : ""}${s.fin ? "Era la última." : s.tarea ? `Sigue ${s.tarea.id} · ${s.tarea.titulo}` : `Detenido: ${s.bloqueada}`}\n` };
}

function principal(argv = process.argv.slice(2)) {
  const json = argv.includes("--json");
  try {
    const { codigo, texto, datos } = ejecutar(argv);
    process.stdout.write(json ? JSON.stringify(datos, null, 2) + "\n" : texto);
    process.exitCode = codigo;
  } catch (e) {
    const m = e.codigo ? e.message : `No pude terminar: ${e.message}`;
    if (json) process.stdout.write(JSON.stringify({ ok: false, error: m }, null, 2) + "\n"); else process.stderr.write(`${m}\n`);
    process.exitCode = e.codigo ?? 1;
  }
}
const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) principal();
