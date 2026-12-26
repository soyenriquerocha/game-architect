#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// buscar-palabras.mjs — de «que se vea épico» a la palabra técnica que se construye. Busca en assets/palabras.json y
// assets/intenciones.json sin fijarse en acentos ni plurales, y quita lo que no funciona en tu destino diciendo por qué.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const ASSETS = path.resolve(AQUI, "..", "assets");
export const DESTINOS = ["artefacto", "web", "escritorio", "celular", "godot-web", "godot"];

const AYUDA = `buscar-palabras.mjs: encuentra la palabra técnica para lo que quieres ver, sentir u oír.

Uso:
  node buscar-palabras.mjs "<texto>" [--familia <f>] [--destino <d>] [--id a,b] [--max 6] [--json]

  "<texto>"       Como lo dirías: "que dé miedo", "agua que se vea profunda", "se siente pesado"
  --familia <f>   Solo una familia (agua, luz, camara, sonido…)
  --destino <d>   ${DESTINOS.join(" | ")} (por defecto, artefacto)
  --id a,b        Muestra esas fichas por su id, sin buscar
  --max <n>       Cuántas mostrar, de 1 a 50 (por defecto, 6)
  --json          Salida para otro programa
  --help          Esta ayuda

Salida: 0 = encontró algo · 1 = nada que sirva · 2 = error de uso.`;

export const normalizar = (s) =>
  String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Raíz aproximada: quita plurales y la vocal final, para que «olas», «ola», «mojada» y «mojado» se encuentren.
// Las palabras de 3 letras o menos se quedan igual: recortarlas las confunde con otras.
export function raiz(p) {
  let r = p;
  if (r.length > 4 && r.endsWith("es") && !/[aeiou]es$/.test(r)) r = r.slice(0, -2);
  else if (r.length > 3 && r.endsWith("s") && !r.endsWith("ss")) r = r.slice(0, -1);
  if (r.length > 3 && /[aeo]$/.test(r)) r = r.slice(0, -1);
  return r;
}

// Palabras que aparecen en casi cualquier petición y no dicen qué se busca.
const VACIAS = new Set(
  ("a al algo asi como con cual da de del dar den el ella en es esta este esto haga haya hay juego jugar la las le lo los mas me mi mis muy " +
    "mucho no o para pero por que quiero quisiera se sea sean si siente sienta sientan su sus te tenga tiene tu un una unas uno unos " +
    "va vea vean ve ver y ya hacer hazlo pon ponle the of and to i").split(" "),
);
const palabrasDe = (s) => normalizar(s).split(" ").filter(Boolean);
export const utiles = (s) => palabrasDe(s).filter((p) => !VACIAS.has(p));

export function leerJson(archivo) {
  let texto;
  try {
    texto = fs.readFileSync(archivo, "utf8");
  } catch {
    throw new Error(`No pude leer ${archivo}. ¿Está completa la instalación del plugin?`);
  }
  try {
    return JSON.parse(texto);
  } catch {
    throw new Error(`${archivo} no es JSON válido.`);
  }
}

export function cargar(carpeta = ASSETS) {
  const vocabulario = leerJson(path.join(carpeta, "palabras.json"));
  if (!Array.isArray(vocabulario?.palabras) || !vocabulario.palabras.length) throw new Error("palabras.json no trae la lista «palabras».");
  const intenciones = leerJson(path.join(carpeta, "intenciones.json"))?.intenciones;
  if (!Array.isArray(intenciones)) throw new Error("intenciones.json no trae la lista «intenciones».");
  return { ...vocabulario, intenciones };
}

const esGodot = (destino) => destino.startsWith("godot");
// Una palabra de diseño (historia, reglas, niveles) no trae receta técnica: sirve en cualquier destino y no gasta gráfica.
export const esTecnica = (e) => Boolean(e.three || e.godot);
const compara = (a, b) => {
  const [x, y] = [a, b].map((v) => String(v).split(".").map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

// null si sirve en ese destino; si no, la razón en una frase.
export function porQueNo(e, destino, three = "0.187.0") {
  if (!esTecnica(e)) return null;
  if (esGodot(destino)) {
    if (!e.godot || e.godot.nivel === "no") return `Godot no lo trae: ${e.godot?.como ?? "sin camino conocido"}`;
    if (destino === "godot-web" && e.godot.web === false) return `no funciona en Godot exportado a web: ${e.godot.como}`;
    return null;
  }
  if (!e.three || e.three.nivel === "no") return `three.js no lo trae: ${e.three?.como ?? "es propio de otro motor"}`;
  if (e.ruta === "webgpu") return "pide WebGPU (la ruta gráfica nueva del navegador) y este juego usa WebGL, que abre en más equipos";
  if (e.desde && compara(e.desde, three) > 0) return `llegó en three ${e.desde} y aquí se usa ${three}`;
  if (e.hasta && compara(e.hasta, three) < 0) return `three lo retiró después de ${e.hasta}`;
  if (destino === "celular" && e.costo === "muy alto") return "cuesta demasiado para un celular";
  return null;
}

export function comoSeHace(e, destino) {
  if (!esTecnica(e)) return "Es una decisión de diseño: va en el plan, no en el código gráfico.";
  if (esGodot(destino)) return e.godot?.como ?? "sin receta para Godot";
  const partes = [];
  if (e.motor) partes.push(`ya está en el motor: ${e.motor}`);
  if (e.three) partes.push(`three.js: ${e.three.como}`);
  // El motor del plugin tiene su propia cadena de acabado: las pasadas de EffectComposer no se enchufan solas.
  if (!e.motor && /[a-z]Pass\b|EffectComposer/.test(e.three?.como ?? "")) partes.push("el motor del plugin trae su propio acabado: esta pasada se integra a mano");
  if (e.hasta) partes.push(`existe hasta three ${e.hasta}: no subas la versión`);
  return partes.join(" · ") || "sin receta para three.js";
}

// Una clave como «agua profund» casa si cada pedazo es el inicio de alguna palabra. Con «=» delante pide la palabra
// exacta. Los pedazos de 3 o 4 letras solo aceptan 3 letras más, para que «viv» no atrape «vivienda».
function casaClave(clave, palabras) {
  if (clave.startsWith("=")) return palabras.includes(clave.slice(1));
  return clave.split(" ").every((c) => palabras.some((p) => p.startsWith(c) && (c.length > 4 || p.length <= c.length + 3)));
}

export function intencionesDe(texto, intenciones) {
  const palabras = palabrasDe(texto);
  const halladas = [];
  for (const it of intenciones) {
    const claves = it.claves.filter((c) => casaClave(c, palabras));
    if (!claves.length) continue;
    // Pesa más la clave con más pedazos («agua profund» le gana a «profund») y la frase dicha tal cual.
    const pedazos = Math.max(...claves.map((c) => c.split(" ").length));
    // «Bonito» o «música» solos dicen poco: si hay otra pista en la frase, manda la otra.
    const igual = normalizar(texto).includes(normalizar(it.frase).replace(/^que /, "")) ? 5 : 0;
    halladas.push({ ...it, fuerza: pedazos * 2 + claves.length + igual - (it.generica ? 1.5 : 0) });
  }
  return halladas.sort((a, b) => b.fuerza - a.fuerza);
}

// Pesos: una palabra en el nombre dice mucho más que una en la descripción.
const PESOS = { nombre: 8, donde: 3, descripcion: 1.5 };

export function buscar(texto, datos, { familia = null, destino = "artefacto", max = 6 } = {}) {
  const frase = normalizar(texto);
  const raices = [...new Set(utiles(texto).map(raiz))];
  const fichas = datos.palabras.filter((e) => !familia || e.familia === familia);
  const indice = fichas.map((e) => ({
    e,
    nombres: [e.id, e.termino, e.nombre, ...e.alias].map(normalizar),
    nombre: new Set([e.id, e.termino, e.nombre, ...e.alias].flatMap(utiles).map(raiz)),
    donde: new Set(e.donde.flatMap(utiles).map(raiz)),
    descripcion: new Set([e.que_es, e.se_ve].flatMap(utiles).map(raiz)),
  }));
  // Una raíz que sale en muchas fichas distingue poco: pesa menos.
  const rareza = new Map(
    raices.map((r) => {
      const n = indice.filter((x) => x.nombre.has(r) || x.donde.has(r) || x.descripcion.has(r)).length;
      return [r, Math.log(1 + indice.length / (1 + n))];
    }),
  );
  const intenciones = intencionesDe(texto, datos.intenciones);
  const porIntencion = new Map();
  intenciones.slice(0, 3).forEach((it, k) =>
    it.ids.forEach((id, pos) => porIntencion.set(id, (porIntencion.get(id) ?? 0) + (60 - 5 * pos) / (k + 1))),
  );
  // En «que la tormenta dé miedo» la intención es «miedo» y el sujeto es «tormenta»: el sujeto también debe salir.
  const claves = intenciones.slice(0, 3).flatMap((it) => it.claves.flatMap((c) => c.replace("=", "").split(" ")));
  const delSujeto = new Set(intenciones.length ? raices.filter((r) => !claves.some((c) => r.startsWith(c) || c.startsWith(r))) : []);
  const puntuadas = [];
  for (const { e, nombres, nombre, donde, descripcion } of indice) {
    let puntos = porIntencion.get(e.id) ?? 0;
    if (nombres.includes(frase)) puntos += 200;
    else if (frase && nombres.some((n) => n.length > 3 && ` ${frase} `.includes(` ${n} `))) puntos += 50;
    for (const r of raices) {
      const peso = rareza.get(r);
      if (nombre.has(r)) puntos += PESOS.nombre * peso * (delSujeto.has(r) ? 2 : 1);
      if (donde.has(r)) puntos += PESOS.donde * peso * (delSujeto.has(r) ? 3 : 1);
      if (descripcion.has(r)) puntos += PESOS.descripcion * peso;
    }
    if (puntos > 0) puntuadas.push({ e, puntos });
  }
  puntuadas.sort((a, b) => b.puntos - a.puntos || a.e.id.localeCompare(b.e.id));
  const sirven = [];
  const fuera = [];
  for (const { e } of puntuadas) {
    if (sirven.length >= max) break;
    const razon = porQueNo(e, destino, datos.three);
    if (razon) fuera.push({ id: e.id, termino: e.termino, razon, barata: e.barata });
    else sirven.push(e);
  }
  return { intencion: intenciones[0] ? { frase: intenciones[0].frase, ver: intenciones[0].ver } : null, sirven, fuera: fuera.slice(0, max) };
}

export function porId(ids, datos, destino) {
  const mapa = new Map(datos.palabras.map((e) => [e.id, e]));
  const sirven = [];
  const fuera = [];
  const faltan = [];
  for (const id of ids) {
    const e = mapa.get(id);
    if (!e) faltan.push(id);
    else {
      const razon = porQueNo(e, destino, datos.three);
      if (razon) fuera.push({ id, termino: e.termino, razon, barata: e.barata });
      else sirven.push(e);
    }
  }
  return { intencion: null, sirven, fuera, faltan };
}

const resumen = (e, destino) => ({
  id: e.id, termino: e.termino, nombre: e.nombre, familia: e.familia, donde: e.donde, debes_ver: e.se_ve,
  costo: esTecnica(e) ? e.costo : "diseño", como: comoSeHace(e, destino), barata: e.barata, error: e.error,
  conflictos: e.conflictos, prompt: e.prompt, fuente: e.fuente, ...(e.pregunta ? { pregunta: e.pregunta } : {}),
});

export function pintar(r, destino) {
  const l = [];
  if (r.intencion) l.push(`Entendí: «${r.intencion.frase}». Debes notar: ${r.intencion.ver}.`, "");
  for (const e of r.sirven) {
    l.push(`${e.termino} — ${e.nombre} [${e.id}]`);
    l.push(`  Dónde: ${e.donde.join(", ")}`);
    l.push(`  Debes ver: ${e.se_ve}`);
    l.push(`  Costo: ${esTecnica(e) ? e.costo : "de diseño, no gasta gráfica"}`);
    l.push(`  Cómo: ${comoSeHace(e, destino)}`);
    if (e.barata) l.push(`  Barata: ${e.barata}`);
    l.push("");
  }
  if (r.fuera.length) {
    l.push(`No sirve en «${destino}»:`);
    for (const f of r.fuera) l.push(`  - ${f.termino} [${f.id}]: ${f.razon}${f.barata ? `. En su lugar: ${f.barata}` : ""}`);
  }
  if (r.faltan?.length) l.push(`No existe: ${r.faltan.join(", ")}`);
  return l.join("\n").trimEnd();
}

export class ErrorDeUso extends Error {}

// Lee «--nombre valor» sin tragarse la siguiente opción como si fuera el valor.
export function leerArgs(argv, { valores, banderas }) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { o._.push(a); continue; }
    const n = a.slice(2);
    if (banderas.includes(n)) o[n] = true;
    else if (valores.includes(n)) {
      const v = argv[++i];
      if (v === undefined || v.startsWith("--")) throw new ErrorDeUso(`Falta el valor de ${a}.`);
      o[n] = v;
    } else throw new ErrorDeUso(`No conozco la opción ${a}.`);
  }
  return o;
}

export const listaDeIds = (s) => [...new Set(String(s ?? "").split(",").map((x) => x.trim()).filter(Boolean))];

export function principal(argv = process.argv.slice(2), salida = console) {
  try {
    const o = leerArgs(argv, { valores: ["familia", "destino", "id", "max"], banderas: ["json", "help"] });
    if (o.help) { salida.log(AYUDA); return 0; }
    const destino = o.destino ?? "artefacto";
    if (!DESTINOS.includes(destino)) throw new ErrorDeUso(`El destino «${destino}» no existe. Usa: ${DESTINOS.join(", ")}.`);
    const max = o.max === undefined ? 6 : Number(o.max);
    if (!Number.isInteger(max) || max < 1 || max > 50) throw new ErrorDeUso("--max va de 1 a 50.");
    const datos = cargar();
    const familias = [...new Set(datos.palabras.map((e) => e.familia))];
    const familia = o.familia === undefined ? null : normalizar(o.familia).replace(/ /g, "-");
    if (familia !== null && !familias.includes(familia)) throw new ErrorDeUso(`La familia «${o.familia}» no existe. Hay: ${familias.join(", ")}.`);
    const ids = listaDeIds(o.id);
    const texto = o._.join(" ").trim();
    if (!ids.length && !normalizar(texto)) throw new ErrorDeUso("Dime qué buscas entre comillas, o usa --id.");
    const r = ids.length ? porId(ids, datos, destino) : buscar(texto, datos, { familia, destino, max });
    if (o.json) salida.log(JSON.stringify({ destino, ...r, sirven: r.sirven.map((e) => resumen(e, destino)) }, null, 2));
    else if (!r.sirven.length && !r.fuera.length && !r.faltan?.length)
      salida.log("No encontré nada con eso. Dilo por partes: qué se ve, qué se mueve o qué se oye. Hay más frases en references/traductor.md.");
    else salida.log(pintar(r, destino));
    return r.sirven.length && !r.faltan?.length ? 0 : 1;
  } catch (e) {
    salida.error(e.message + (e instanceof ErrorDeUso ? "\nUsa --help para ver las opciones." : ""));
    return 2;
  }
}

export function ejecutadoDirecto(url) {
  try {
    return Boolean(process.argv[1]) && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(url));
  } catch {
    return false;
  }
}
if (ejecutadoDirecto(import.meta.url)) process.exitCode = principal();
