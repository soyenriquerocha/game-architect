#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// registro.mjs — cada imagen, sonido, modelo o letra dentro de juego/ debe tener su fila en recursos/REGISTRO.md, con
// una licencia que permita usarlo. Imprime los créditos y un borrador de declaración de IA. Solo lee; no es asesoría legal.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AYUDA = `Uso: node registro.mjs --juego juego [--registro recursos/REGISTRO.md] [--destino artefacto|web|escritorio|celular] [--json]

Compara los archivos de imagen, sonido, modelo y letra de juego/ contra la tabla
| Archivo | De dónde salió | Licencia | Crédito | IA | Fecha |
La ruta va desde juego/ (texturas/arena.webp) o con comodín para un paquete (modelos/barco/*).
Las filas entre paréntesis, como (código) o (textos), no son archivos: sirven para la declaración de IA.

Sale con 0 si todo está registrado, 1 si falta algo, 2 si el uso es incorrecto.`;

class Falla extends Error { constructor(m, codigo = 1) { super(m); this.codigo = codigo; } }
export const EXTENSIONES = { imagen: ["png", "jpg", "jpeg", "webp", "gif", "avif", "svg", "ktx2", "hdr", "exr", "basis", "ico", "bmp", "tga"], sonido: ["mp3", "ogg", "wav", "m4a", "flac", "aac", "opus"], modelo: ["glb", "gltf", "fbx", "obj", "stl", "ply", "usdz", "dae", "blend"], letra: ["woff2", "woff", "ttf", "otf"], video: ["mp4", "webm", "mov"] };
const ICONO_BASE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "godot", "assets", "proyecto-base", "icono.svg");
const TIPO = new Map(Object.entries(EXTENSIONES).flatMap(([t, l]) => l.map((e) => [e, t])));
const DESTINOS = ["artefacto", "web", "escritorio", "celular"];
const plano = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** { nivel: 'pasa' | 'credito' | 'revisar' | 'no', nota }. Lo que no se reconoce no pasa: una licencia se comprueba, no se supone. */
export function clasificar(licencia, destino = null) {
  const l = plano(licencia).replace(/[_\s-]+/g, " ");
  if (!l || /^(\?+|n\/?a|ninguna|no se|desconocid|pendiente|falta|\[falta)/.test(l)) return { nivel: "no", nota: "sin licencia comprobada" };
  if (/\bnc\b|no comercial|non ?commercial/.test(l)) return { nivel: "no", nota: "«no comercial»: no sirve si vendes, pones anuncios o recibes pagos. Cámbialo" };
  if (/\bnd\b|sin derivad|no ?deriv/.test(l)) return { nivel: "no", nota: "no permite cambios, y meterlo en un juego suele serlo" };
  if (/\bsa\b|share ?alike|compartir igual/.test(l)) return { nivel: "no", nota: "obliga a compartir igual lo que derives; queda fuera salvo que alguien que sepa lo revise" };
  if (/\b(a|l)?gpl\b/.test(l)) return { nivel: "no", nota: "GPL no está pensada para arte; cámbialo" };
  if (/\bcc ?0\b|dominio publico|public domain/.test(l)) return { nivel: "pasa", nota: "" };
  if (/^(propi[oa]|mi[oa]|hech[oa] por (mi|la persona|nosotros)|original propio)\b/.test(l)) return { nivel: "pasa", nota: "" };
  if (/\boga by\b/.test(l)) return { nivel: "credito", nota: "" };
  if (/\bcc ?by\b|atribucion|attribution/.test(l)) return destino === "celular" || destino === "escritorio" ? { nivel: "credito", nota: "si la tienda pone candado al archivo (DRM), CC BY puede chocar: revísalo o usa CC0" } : { nivel: "credito", nota: "" };
  if (/\bofl\b|open font/.test(l)) return { nivel: "pasa", nota: "guarda el archivo de la licencia junto a la letra", conArchivo: true };
  if (/\bmit\b|apache|\bbsd\b|\bisc\b/.test(l)) return { nivel: "pasa", nota: "conserva el aviso de licencia" };
  if (/\bqal\b/.test(l)) return { nivel: "revisar", nota: "se usa dentro del juego, pero no se reparte suelto: no subas la carpeta a un repo público" };
  if (/comercial|commercial|de pago|plan |compra/.test(l)) return { nivel: "revisar", nota: "guarda el recibo o la captura del plan: tu derecho depende de él" };
  return { nivel: "no", nota: "no reconozco esa licencia. «Gratis» no es una licencia: abre la página del paquete y escribe cuál es" };
}

export function listarRecursos(juego) {
  const out = []; const ver = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { if (e.name.startsWith(".") || e.name === "node_modules") continue; const p = path.join(d, e.name); if (e.isDirectory()) ver(p); else { const t = TIPO.get(path.extname(e.name).slice(1).toLowerCase()); if (t && (e.isFile() || e.isSymbolicLink())) out.push({ archivo: path.relative(juego, p).split(path.sep).join("/"), tipo: t }); } } };
  ver(juego);
  // El ícono de muestra del proyecto base de Godot es del plugin, igual que el código: solo pide fila cuando lo cambian.
  let muestra = null; try { muestra = fs.readFileSync(ICONO_BASE); } catch {}
  return out.filter((r) => !(muestra && path.basename(r.archivo) === "icono.svg" && muestra.equals(fs.readFileSync(path.join(juego, r.archivo)))));
}

/** Lee la tabla. Acepta | dentro de una celda si va como \\|. */
export function leerRegistro(texto) {
  const filas = [], problemas = []; let col = null;
  for (const [n, cruda] of String(texto).replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, "")).split(/\r?\n/).entries()) {
    const l = cruda.trim(); if (!l.startsWith("|")) { col = null; continue; }
    const c = l.replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((x) => x.trim().replace(/\\\|/g, "|"));
    if (!col) { const t = c.map(plano); if (t[0] === "archivo" && t.some((x) => x.startsWith("licencia"))) col = { archivo: 0, origen: t.findIndex((x) => x.startsWith("de donde")), licencia: t.findIndex((x) => x.startsWith("licencia")), credito: t.findIndex((x) => x.startsWith("credito")), ia: t.indexOf("ia"), fecha: t.indexOf("fecha") }; continue; }
    if (c.every((x) => /^:?-*:?$/.test(x))) continue;
    const f = { linea: n + 1 }; for (const k in col) f[k] = (col[k] < 0 ? "" : c[col[k]] ?? "").replace(/^`|`$/g, ""); f.archivo = f.archivo.replace(/^\.?\/?(juego\/)?/, ""); if (f.archivo) filas.push(f); else problemas.push(`línea ${n + 1}: falta el nombre del archivo`);
  }
  return { filas, problemas };
}
const patron = (g) => new RegExp("^" + g.split("*").map((x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
const esSi = (x) => /^si\b/.test(plano(x)), esNo = (x) => /^no\b/.test(plano(x));

export function revisar({ recursos, filas, problemas = [], destino = null, existe = () => true }) {
  const fallas = [...problemas], avisos = [], usadas = new Set(), creditos = new Set(), ia = [];
  const archivos = filas.filter((f) => !f.archivo.startsWith("("));
  for (const r of recursos) {
    // Manda la fila más exacta: un archivo suelto le gana al comodín de su carpeta.
    const f = archivos.filter((x) => patron(x.archivo).test(r.archivo)).sort((a, b) => b.archivo.replace(/\*/g, "").length - a.archivo.replace(/\*/g, "").length)[0];
    if (!f) { fallas.push(`${r.archivo}: no está en el registro`); continue; } usadas.add(f);
  }
  for (const f of archivos) {
    if (!usadas.has(f)) { avisos.push(`${f.archivo}: está en el registro, pero no en juego/`); continue; }
    const c = clasificar(f.licencia, destino), de = f.archivo; if (f.archivo === "*" || f.archivo === "**") fallas.push(`${de}: un comodín para todo no registra nada; escribe una fila por paquete`);
    if (c.nivel === "no") fallas.push(`${de}: ${c.nota}`); else if (c.nota) avisos.push(`${de}: ${c.nota}`);
    if (!f.origen || /^\?|^\[falta/i.test(f.origen)) fallas.push(`${de}: falta de dónde salió`); else if (c.nivel !== "no" && !/^propi|^mi[oa]\b|^hech/.test(plano(f.licencia)) && !/https?:\/\/\S+\.\S+/.test(f.origen)) fallas.push(`${de}: falta el enlace de donde salió`);
    if (c.nivel === "credito" && (!f.credito || /^(no|-|—|\?)/.test(plano(f.credito)))) fallas.push(`${de}: esa licencia pide crédito y la columna está vacía`);
    if (!esSi(f.ia) && !esNo(f.ia)) fallas.push(`${de}: la columna IA debe decir «sí» o «no»`);
    if (c.conArchivo && !existe(path.posix.dirname(de))) avisos.push(`${de}: no veo un archivo de licencia en su carpeta`);
    if (f.credito && !/^(no|-|—)\s*$/.test(plano(f.credito))) creditos.add(`${f.credito} (${f.licencia})`);
  }
  for (const f of filas) if (esSi(f.ia)) ia.push(f);
  return { ok: !fallas.length, recursos: recursos.length, fallas, avisos, creditos: [...creditos], declaracion: declarar(ia, recursos) };
}

export function declarar(ia, recursos = []) {
  const tipoDe = (f) => { const p = plano(f.archivo); if (p.startsWith("(")) return /codigo/.test(p) ? "código" : /texto|historia|mundo|dialogo/.test(p) ? "textos" : /music|sonido|voz/.test(p) ? "sonido" : /imagen|arte|grafic/.test(p) ? "imágenes" : "otros"; const r = recursos.find((x) => patron(f.archivo).test(x.archivo)); return { imagen: "imágenes", sonido: "sonido", modelo: "modelos 3D", letra: "letras", video: "video" }[r?.tipo] ?? "otros"; };
  const grupos = {}; for (const f of ia) (grupos[tipoDe(f)] ??= []).push(f.origen || f.archivo);
  const l = Object.entries(grupos).map(([t, d]) => `- ${t[0].toUpperCase() + t.slice(1)}: ${[...new Set(d)].join("; ")}.`);
  if (!grupos["código"]) l.unshift("- Código: escrito con Claude Code a partir de las decisiones de quien hizo el juego.");
  if (!grupos.textos) l.push("- Textos: [FALTA: di si Claude escribió o ayudó con la historia, los diálogos o los avisos].");
  return ["Partes de este juego se hicieron con ayuda de IA generativa:", ...l, "Nada se genera mientras juegas. [Confirma que es cierto en tu juego]"].join("\n");
}

const filaVacia = (r) => `| ${r} | [FALTA: enlace] | [FALTA: licencia] |  | [FALTA: sí o no] | [FALTA: fecha] |`;
export function principal(argv = process.argv.slice(2)) {
  const op = {}; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === "--help" || a === "-h") { process.stdout.write(AYUDA + "\n"); return 0; } if (a === "--json") { op.json = true; continue; } if (!["--juego", "--registro", "--destino"].includes(a)) throw new Falla(`No conozco la opción ${a}. Mira --help`, 2); const v = argv[++i]; if (!v || v.startsWith("--")) throw new Falla(`${a} necesita un valor`, 2); op[a.slice(2)] = v; }
  if (!op.juego) throw new Falla("Falta --juego juego. Mira --help", 2); if (op.destino && !DESTINOS.includes(op.destino)) throw new Falla(`--destino es uno de: ${DESTINOS.join(", ")}`, 2);
  const juego = path.resolve(op.juego); let ok = false; try { ok = fs.statSync(juego).isDirectory(); } catch {} if (!ok) throw new Falla(`No existe la carpeta ${op.juego}`, 2);
  const donde = op.registro ?? path.join(path.dirname(juego), "recursos", "REGISTRO.md"), recursos = listarRecursos(juego); let texto = null; try { texto = fs.readFileSync(donde, "utf8"); } catch { if (op.registro && !recursos.length) throw new Falla(`No encuentro el registro ${op.registro}`, 2); }
  const { filas, problemas } = leerRegistro(texto ?? ""); if (texto === null && recursos.length) problemas.push(`no encuentro ${donde}`);
  const r = revisar({ recursos, filas, problemas, destino: op.destino ?? null, existe: (d) => { try { return fs.readdirSync(path.join(juego, d)).some((n) => /licen[cs]e|licencia|ofl/i.test(n)); } catch { return false; } } });
  if (op.json) process.stdout.write(JSON.stringify(r, null, 2) + "\n");
  else { const t = [`${r.ok ? "PASA" : "NO PASA"}: ${r.recursos} ${r.recursos === 1 ? "archivo" : "archivos"} de imagen, sonido, modelo o letra en juego/.`]; for (const f of r.fallas) t.push(`  falla: ${f}`); for (const a of r.avisos) t.push(`  aviso: ${a}`); const sin = r.fallas.filter((f) => f.endsWith("no está en el registro")).map((f) => f.split(": ")[0]); if (sin.length) t.push("", "Filas para completar en el registro:", ...sin.map(filaVacia)); t.push("", "Créditos para la pantalla del juego:", ...(r.creditos.length ? r.creditos.map((c) => `- ${c}`) : ["- Nadie de fuera pide crédito."]), "", "Borrador de declaración de IA (revísalo; tú lo envías):", r.declaracion); process.stdout.write(t.join("\n") + "\n"); }
  return r.ok ? 0 : 1;
}

const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  try { process.exitCode = principal(); } catch (e) { const m = String(e?.message ?? e).split("\n")[0]; if (process.argv.includes("--json")) process.stdout.write(JSON.stringify({ ok: false, error: m }, null, 2) + "\n"); else process.stderr.write(`${m}\n`); process.exitCode = e?.codigo ?? 1; }
}
