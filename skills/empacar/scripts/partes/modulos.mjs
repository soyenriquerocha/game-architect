// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// modulos.mjs: lee los import y export del juego y junta los módulos en uno solo, sin esbuild ni otra dependencia.
// Entiende a propósito pocas formas: import { a, b as c } · import * as X · export const|function|class · export { a }.
// Ante cualquier otra se niega y dice cómo escribirla; adivinar aquí daría un juego que abre y falla a media partida.
import path from "node:path";
import vm from "node:vm";

export class NoSePuede extends Error {}

const ID = "[\\p{ID_Start}$_][\\p{ID_Continue}$\\u200c\\u200d]*";
// Después de estas palabras una «/» empieza una expresión regular; después de otro nombre es una división.
const ANTES_DE_REGEX = new Set(["return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "do", "else", "instanceof", "yield", "await"]);

/**
 * Copia del código, del mismo largo, donde comentarios, textos y expresiones regulares quedan en blanco. Así una
 * búsqueda de «import» o «alert(» no se confunde con un comentario. También devuelve los textos entre comillas.
 */
export function mascara(codigo) {
  const m = codigo.split(""), cadenas = [], llaves = [];
  const tapar = (a, b) => { for (let k = a; k < b; k++) if (m[k] !== "\n") m[k] = " "; };
  let i = 0, previo = ""; // previo: último signo o palabra con significado
  const plantilla = (desde) => { // sigue un texto entre acentos graves hasta su cierre o hasta ${
    let k = desde;
    while (k < codigo.length) {
      if (codigo[k] === "\\") { k += 2; continue; }
      if (codigo[k] === "`") { tapar(desde, k); previo = "`"; return k + 1; }
      if (codigo[k] === "$" && codigo[k + 1] === "{") { tapar(desde, k + 1); llaves.push("plantilla"); previo = "{"; return k + 2; }
      k++;
    }
    tapar(desde, k); return k;
  };
  while (i < codigo.length) {
    const c = codigo[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "/" && codigo[i + 1] === "/") { let k = codigo.indexOf("\n", i); if (k < 0) k = codigo.length; tapar(i, k); i = k; continue; }
    if (c === "/" && codigo[i + 1] === "*") { let k = codigo.indexOf("*/", i + 2); k = k < 0 ? codigo.length : k + 2; tapar(i, k); i = k; continue; }
    if (c === '"' || c === "'") {
      let k = i + 1; while (k < codigo.length && codigo[k] !== c && codigo[k] !== "\n") k += codigo[k] === "\\" ? 2 : 1;
      cadenas.push({ desde: i + 1, hasta: k, texto: codigo.slice(i + 1, k) }); tapar(i + 1, Math.min(k, codigo.length)); i = k + 1; previo = c; continue;
    }
    if (c === "`") { i = plantilla(i + 1); continue; }
    if (c === "/" && (previo === "" || ANTES_DE_REGEX.has(previo) || /^[=(,;:?[{!&|+\-*%<>~^}]$/.test(previo))) {
      let k = i + 1, clase = false;
      while (k < codigo.length && codigo[k] !== "\n" && (clase || codigo[k] !== "/")) { if (codigo[k] === "\\") k++; else if (codigo[k] === "[") clase = true; else if (codigo[k] === "]") clase = false; k++; }
      tapar(i + 1, k); i = k + 1; while (/[a-z]/i.test(codigo[i] ?? "")) { m[i] = " "; i++; } previo = "regex"; continue;
    }
    if (c === "{") { llaves.push("codigo"); previo = c; i++; continue; }
    if (c === "}") { if (llaves.pop() === "plantilla") { i = plantilla(i + 1); continue; } previo = c; i++; continue; }
    const palabra = /^[\p{ID_Continue}$]+/u.exec(codigo.slice(i, i + 200))?.[0];
    if (palabra) { previo = palabra; i += palabra.length; continue; }
    previo = c; i++;
  }
  return { texto: m.join(""), cadenas };
}

const linea = (codigo, i) => codigo.slice(0, i).split("\n").length;

// Lista «a, b as c» → [{ de: "a", a: "b" }]. Devuelve null si algo no es un nombre simple.
function nombres(texto) {
  const lista = [];
  for (const parte of texto.split(",").map((s) => s.trim()).filter(Boolean)) {
    const m = new RegExp(`^(${ID})(?:\\s+as\\s+(${ID}))?$`, "u").exec(parte);
    if (!m) return null;
    lista.push({ de: m[1], a: m[2] ?? m[1] });
  }
  return lista;
}

/** Imports y exports de un módulo del juego. Se niega con archivo, línea y la forma que sí se puede usar. */
export function leerModulo(codigo, nombre = "módulo") {
  const { texto, cadenas } = mascara(codigo), importa = [], exporta = [], cortes = [];
  const no = (i, que, haz) => { throw new NoSePuede(`${nombre}, línea ${linea(codigo, i)}: ${que}. ${haz}`); };
  const pega = (re, i) => { const r = new RegExp(re, "uy"); r.lastIndex = i; return r.exec(texto); };
  let nivel = 0, visto = 0;
  for (const m of texto.matchAll(/(?<![\p{ID_Continue}$.#])(import|export)(?![\p{ID_Continue}$])/gu)) {
    const i = m.index;
    for (; visto < i; visto++) { if ("{([".includes(texto[visto])) nivel++; else if ("})]".includes(texto[visto])) nivel--; }
    if (m[1] === "import") {
      if (pega("import\\s*\\(", i)) no(i, "usa import() a media ejecución", "Cámbialo por un «import { … } from './archivo.js'» al principio");
      if (pega("import\\s*\\.", i)) no(i, "usa import.meta", "Escribe la ruta relativa a mano, por ejemplo './recursos/foto.png'");
    }
    if (nivel !== 0) continue; // «{ export: 1 }» es una propiedad, no un export
    if (m[1] === "import") {
      const uno = pega("import\\s*\\{([^}]*)\\}\\s*from\\s*['\"]", i), todo = uno ? null : pega(`import\\s*\\*\\s*as\\s+(${ID})\\s+from\\s*['"]`, i), r = uno ?? todo;
      if (!r) no(i, "esta forma de import no se puede juntar", "Usa «import { a, b } from './x.js'» o «import * as X from 'three'»");
      const fin = i + r[0].length, cadena = cadenas.find((c) => c.desde === fin), lista = uno ? nombres(uno[1]) : null;
      if (uno && (!lista || lista.some((n) => n.de === "default"))) no(i, "importa «default»", "Importa el nombre exacto entre llaves");
      let hasta = cadena.hasta + 1; if (pega("\\s*(?:with|assert)\\s*\\{", hasta)) no(i, "el import lleva atributos (with)", "Guarda esos datos en un .js con «export const»");
      hasta = pega("[ \\t]*;?", hasta)?.[0].length + hasta;
      importa.push({ de: cadena.texto, todo: todo?.[1] ?? null, nombres: lista, linea: linea(codigo, i), desde: cadena.desde, hasta: cadena.hasta }); cortes.push([i, hasta]); continue;
    }
    let r;
    if ((r = pega(`export\\s+const\\s+(${ID})\\s*=(?!=)`, i))) {
      exporta.push(r[1]); cortes.push([i, i + 6]);
      // export const a = 1, b = 2: cada «, nombre =» fuera de paréntesis es otro nombre exportado, hasta el «;».
      let n = 0;
      for (let k = i + r[0].length; k < texto.length; k++) {
        if ("{([".includes(texto[k])) n++; else if ("})]".includes(texto[k])) n--; else if (n === 0 && texto[k] === ";") break;
        else if (n === 0 && /^(?:import|export|const|let|var|function|class)(?![\p{ID_Continue}$])/u.test(texto.slice(k, k + 9)) && /\s/.test(texto[k - 1])) { if (!/=>?\s*(?:async\s+)?$/.test(texto.slice(Math.max(0, k - 20), k))) break; }
        else if (n === 0 && texto[k] === ",") { const otro = pega(`,\\s*(${ID})\\s*=(?![=>])`, k); if (otro) exporta.push(otro[1]); }
      }
    } else if ((r = pega(`export\\s+(?:async\\s+)?function\\s*\\*?\\s*(${ID})`, i) ?? pega(`export\\s+class\\s+(${ID})`, i))) { exporta.push(r[1]); cortes.push([i, i + 6]); }
    else if ((r = pega("export\\s*\\{([^}]*)\\}(?!\\s*from(?![\\p{ID_Continue}$]))[ \\t]*;?", i))) {
      const lista = nombres(r[1]);
      if (!lista || lista.some((n) => n.de !== n.a)) no(i, "exporta con otro nombre («as»)", "Exporta el nombre tal cual: «export { nombre }»");
      exporta.push(...lista.map((n) => n.de)); cortes.push([i, i + r[0].length]);
    } else if (pega("export\\s+default(?![\\p{ID_Continue}$])", i)) no(i, "usa «export default»", "Ponle nombre: «export function crearAlgo() { … }» o «export const ALGO = …»");
    else if (pega("export\\s+(?:let|var)\\s", i)) no(i, "exporta con let o var", "Usa «export const», y si el valor cambia guárdalo dentro de un objeto");
    else no(i, "esta forma de export no se puede juntar", "Usa «export const», «export function», «export class» o «export { nombre }»");
  }
  const repetido = exporta.find((n, k) => exporta.indexOf(n) !== k);
  if (repetido) throw new NoSePuede(`${nombre}: exporta «${repetido}» dos veces.`);
  return { importa, exporta, cortes, texto, cadenas };
}

/** Ruta de un import propio, siempre dentro de la carpeta. Compara mayúsculas exactas: en internet «Mar.js» no es «mar.js». */
export function resolver(desde, pedido, existe, todos = []) {
  if (!/^\.\.?\//.test(pedido)) throw new NoSePuede(`${desde}: importa «${pedido}». Solo se puede importar './archivo.js', 'three' o 'three/addons/…'.`);
  const ruta = path.posix.normalize(path.posix.join(path.posix.dirname(desde), pedido));
  if (ruta.startsWith("../")) throw new NoSePuede(`${desde}: «${pedido}» queda fuera de la carpeta del juego.`);
  if (existe(ruta)) return ruta;
  const parecida = todos.find((t) => t.toLowerCase() === ruta.toLowerCase());
  throw new NoSePuede(parecida ? `${desde}: importa «${pedido}» pero el archivo se llama «${parecida}». En internet las mayúsculas cuentan.` : `${desde}: importa «${pedido}» y ese archivo no existe.`);
}

export const esDeAfuera = (pedido) => pedido === "three" || pedido.startsWith("three/addons/");

/** Módulos que usa la entrada, en el orden en que el navegador los ejecutaría. `archivos`: Map ruta → texto. */
export function ordenar(entrada, archivos) {
  const orden = [], leidos = new Map(), camino = [], todos = [...archivos.keys()], existe = (r) => archivos.has(r);
  const visitar = (ruta) => {
    if (camino.includes(ruta)) throw new NoSePuede(`Hay un círculo de imports: ${[...camino.slice(camino.indexOf(ruta)), ruta].join(" → ")}. Pasa lo que comparten a un tercer archivo.`);
    if (leidos.has(ruta)) return;
    camino.push(ruta); const m = leerModulo(archivos.get(ruta), ruta);
    for (const im of m.importa) { if (esDeAfuera(im.de)) continue; im.ruta = resolver(ruta, im.de, existe, todos); visitar(im.ruta); }
    camino.pop(); leidos.set(ruta, m); orden.push(ruta);
  };
  visitar(resolver("index.html", `./${entrada}`, existe, todos));
  for (const ruta of orden) for (const im of leidos.get(ruta).importa) {
    if (!im.ruta || !im.nombres) continue;
    const falta = im.nombres.find((n) => !leidos.get(im.ruta).exporta.includes(n.de));
    if (falta) throw new NoSePuede(`${ruta}, línea ${im.linea}: importa «${falta.de}» de ${im.ruta}, que no lo exporta.`);
  }
  return { orden, leidos };
}

const compila = (codigo, espera) => { try { new vm.Script(`"use strict";(${espera ? "async " : ""}() => {\n${codigo}\n})`); return null; } catch (e) { return e.message; } };
// El navegador corta un <script> en la primera «</script», aunque esté dentro de un texto; «<!--» también lo confunde.
const paraHtml = (s) => s.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");

/** Todo el juego en una función asíncrona. three se sigue pidiendo por el mapa de importación de index.html. */
export function juntar(entrada, archivos, funcion = "abrirJuego") {
  const { orden, leidos } = ordenar(entrada, archivos), afuera = [];
  for (const r of orden) for (const im of leidos.get(r).importa) if (!im.ruta && !afuera.includes(im.de)) afuera.push(im.de);
  const cajon = new Map(orden.map((r, k) => [r, `modulo${k}_${r.replace(/\.js$/, "").replace(/[^A-Za-z0-9]/g, "_")}`])), partes = [];
  for (const ruta of orden) {
    const m = leidos.get(ruta); let cuerpo = "", k = 0;
    for (const [a, b] of m.cortes) { cuerpo += archivos.get(ruta).slice(k, a); k = b; } cuerpo += archivos.get(ruta).slice(k);
    const trae = m.importa.map((im) => { const de = im.ruta ? cajon.get(im.ruta) : `deAfuera[${afuera.indexOf(im.de)}]`; return im.todo ? `const ${im.todo} = ${de};` : im.nombres.length ? `const { ${im.nombres.map((n) => (n.de === n.a ? n.de : `${n.de}: ${n.a}`)).join(", ")} } = ${de};` : ""; }).filter(Boolean);
    const todo = `${trae.join("\n")}\n${cuerpo.trim()}\nreturn { ${m.exporta.join(", ")} };`, espera = ruta === entrada, falla = compila(todo, espera);
    if (falla) throw new NoSePuede(!espera && !compila(todo, true) ? `${ruta}: usa await fuera de una función. Eso solo se puede en ${entrada}.` : `${ruta}: al juntarlo no se entiende (${falla}). Revisa ese archivo o reparte el juego en varios archivos con --destino artefacto.`);
    partes.push(`// ===== ${ruta} =====\nconst ${cajon.get(ruta)} = ${espera ? "await (async " : "("}() => {\n${todo}\n})();`);
  }
  return { orden, afuera, codigo: paraHtml(`async function ${funcion}() {\nconst deAfuera = await Promise.all([${afuera.map((a) => `import(${JSON.stringify(a)})`).join(", ")}]);\n${partes.join("\n\n")}\n}`) };
}
