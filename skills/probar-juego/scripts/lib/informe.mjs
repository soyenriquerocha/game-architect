// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// informe.mjs — lo que comparten jugar, medir y accesible: leer opciones, anotar revisiones y decidir la salida.
// Una revisión solo tiene tres resultados. «NO MEDIDO» nunca se disfraza de «PASA».
import fs from "node:fs";
import { fileURLToPath } from "node:url";

export const PASA = "PASA", NO_PASA = "NO PASA", NO_MEDIDO = "NO MEDIDO";

export class ErrorDeUso extends Error { constructor(m) { super(m); this.codigo = 2; } }

/** Lee «--opcion valor» y «--bandera». Lo desconocido o incompleto es error de uso, no se ignora. */
export function leerOpciones(argv, { valores = [], banderas = [] }) {
  const op = {};
  for (let i = 0; i < argv.length; i++) {
    const [k, pegado] = argv[i].startsWith("--") && argv[i].includes("=") ? [argv[i].slice(2, argv[i].indexOf("=")), argv[i].slice(argv[i].indexOf("=") + 1)] : [argv[i].replace(/^--/, ""), undefined];
    if (argv[i] === "-h") { op.help = true; continue; }
    if (!argv[i].startsWith("--")) throw new ErrorDeUso(`No entiendo «${argv[i]}». Mira --help.`);
    if (["help", "json", ...banderas].includes(k) && pegado === undefined) { op[k] = true; continue; }
    if (!valores.includes(k)) throw new ErrorDeUso(`Opción desconocida: --${k}. Mira --help.`);
    const v = pegado ?? argv[++i];
    if (v === undefined || v === "" || (pegado === undefined && v.startsWith("--"))) throw new ErrorDeUso(`A --${k} le falta su valor.`);
    op[k] = v;
  }
  return op;
}

/** Número de una opción, con mínimo y máximo. */
export function numero(op, k, si_no, min, max) {
  if (op[k] === undefined) return si_no;
  const n = Number(op[k]);
  if (!Number.isFinite(n) || n < min || n > max) throw new ErrorDeUso(`--${k} debe ser un número entre ${min} y ${max}.`);
  return n;
}

/** «1280x720,390x844» → [{ ancho, alto, nombre }]. */
export function leerTamanos(texto) {
  return String(texto).split(",").map((t) => {
    const m = /^(\d{3,4})x(\d{3,4})$/.exec(t.trim());
    if (!m) throw new ErrorDeUso(`Tamaño inválido: «${t}». Escríbelo como 1280x720.`);
    const [ancho, alto] = [+m[1], +m[2]];
    if (ancho < 240 || alto < 240 || ancho > 3840 || alto > 3840) throw new ErrorDeUso(`Tamaño fuera de rango: «${t}» (de 240 a 3840 por lado).`);
    return { ancho, alto, nombre: `${ancho}x${alto}` };
  });
}

/** Junta las revisiones. `bloquea: false` = si falla, avisa pero no detiene la entrega. */
export function crearInforme() {
  const lista = [];
  return {
    lista,
    anotar(id, nombre, resultado, detalle, { bloquea = true, datos } = {}) {
      const r = { id, nombre, resultado, bloquea, detalle, ...(datos === undefined ? {} : { datos }) };
      lista.push(r); return r;
    },
  };
}

/** 0 = pasa, 1 = algo que bloquea no pasa. Con `todo`, lo que bloquea y no se midió también detiene. */
export function codigoDe(lista, { todo = false } = {}) {
  return lista.some((r) => r.bloquea && (r.resultado === NO_PASA || (todo && r.resultado === NO_MEDIDO))) ? 1 : 0;
}

export function textoInforme(titulo, lista, { todo = false, notas = [] } = {}) {
  const l = [titulo];
  for (const r of lista) l.push(`  ${(r.resultado + (r.resultado === NO_PASA && !r.bloquea ? " (aviso)" : "")).padEnd(17)} ${r.nombre}: ${String(r.detalle).replace(/\n/g, "\n" + " ".repeat(20))}`);
  const cuenta = (x) => lista.filter((r) => r.resultado === x).length, malas = lista.filter((r) => r.bloquea && r.resultado === NO_PASA).length;
  l.push(`Total: ${cuenta(PASA)} pasan, ${cuenta(NO_PASA)} no pasan (${malas} detienen la entrega), ${cuenta(NO_MEDIDO)} sin medir.`);
  if (todo && !malas && cuenta(NO_MEDIDO) && codigoDe(lista, { todo })) l.push("Con --exigir-todo, lo que no se midió también detiene.");
  for (const n of notas) l.push(n);
  return l.join("\n") + "\n";
}

const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
/** ¿Es este el archivo que se ejecutó? Compara rutas reales: la carpeta puede tener espacios o enlaces. */
export const esPrincipal = (url) => !!process.argv[1] && real(process.argv[1]) === real(fileURLToPath(url));

/** Corre `principal()` y convierte cualquier error en un mensaje corto, nunca en una traza. */
export async function ejecutar(principal) {
  const json = process.argv.includes("--json");
  try { process.exitCode = await principal(process.argv.slice(2)); } catch (e) {
    const texto = String(e?.message ?? e).split("\n")[0];
    if (json) process.stdout.write(JSON.stringify({ ok: false, error: texto }, null, 2) + "\n"); else process.stderr.write(`${texto}\n`);
    process.exitCode = e?.codigo ?? 1;
  }
}

export const num = (n, d = 1) => (Number.isFinite(n) ? n.toLocaleString("es-MX", { minimumFractionDigits: 0, maximumFractionDigits: d }) : String(n));
