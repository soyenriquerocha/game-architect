#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// revisar-niveles.mjs — recorre cada nivel de juego/niveles.js con los números reales del movimiento y dice si se puede
// terminar: meta y llaves alcanzables, saltos posibles con margen, una idea nueva por nivel, rivales lejos de la entrada
// y rincones sin salida. No abre navegador ni cambia archivos. No sustituye a una persona jugando.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const AYUDA = `Uso: node revisar-niveles.mjs --niveles juego/niveles.js [opciones]

  --niveles ARCHIVO     módulo que exporta NIVELES (y TIPOS, si hay rivales)
  --parametros ARCHIVO  módulo que exporta PARAMETROS.movimiento (por defecto, parametros.js junto a niveles.js)
  --nivel ID            revisa uno solo (el orden de ideas se sigue contando desde el primero)
  --json                salida para programas
  --help                esta ayuda

Sale con 0 si todo pasa, 1 si algún nivel falla, 2 si el uso es incorrecto.
Ojo: ejecuta los datos del nivel (son código tuyo) en una copia temporal.`;

// Los mismos valores de motor/choques.js y motor/rivales.js; si el juego trae su motor, mandan los del juego.
const MOVIMIENTO = { velocidad: 6, alturaSalto: 2, tiempoCima: 0.38, caida: 1.7, radio: 0.35, pendiente: 0.62 };
const VE = 14;
// Criterio propio, punto de partida:
const MARGENES = [0.55, 0.7, 0.85, 1]; // qué parte del salto completo hace falta
const MARGEN_JUSTO = 0.85; // quien juega no salta perfecto: pedir más de 85 % se siente injusto
const LEJOS = 8; // metros entre la entrada y el primer rival: unos dos segundos para ubicarse
const PEGADO = 0.35; // escalón que el motor sube sin saltar (motor/choques.js)
const HOLGURA_TIEMPO = 1.4; // el tiempo límite debe dar para el camino perfecto y 40 % más
const RINCON = 2; // metros cuadrados: un hueco menor suele ser ruido de la cuadrícula
const VACIO = -30;
const TOPE_CUADROS = 90000;

class Falla extends Error { constructor(m, codigo = 1) { super(m); this.codigo = codigo; } }
const num = (x) => typeof x === "number" && Number.isFinite(x);
const par = (p) => Array.isArray(p) && p.length >= 2 && num(p[0]) && num(p[1]);
const lista = (x) => (Array.isArray(x) ? x : []);

// ───────────────────────── leer los datos ─────────────────────────
/** Copia el módulo y lo que importa con ruta relativa a una carpeta temporal marcada como módulo, y lo carga. */
export async function cargar(archivo) {
  let real;
  try { real = fs.realpathSync(archivo); if (!fs.statSync(real).isFile()) throw 0; } catch { throw new Falla(`No encuentro el archivo ${archivo}`, 2); }
  const base = path.dirname(real), tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "niveles-"))), vistos = new Set();
  const traer = (f) => {
    const rel = path.relative(base, f);
    if (vistos.has(f)) return;
    if (rel.startsWith("..") || path.isAbsolute(rel)) throw new Falla(`${path.basename(real)} importa algo fuera de su carpeta (${rel}). Los niveles solo usan archivos del juego.`);
    let texto;
    try { texto = fs.readFileSync(f, "utf8"); } catch { throw new Falla(`${path.basename(real)} importa ${rel}, que no existe.`); }
    vistos.add(f);
    const limpio = texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const [, de] of limpio.matchAll(/(?:^|[\s;}])(?:import|export)\b[^;'"]*?from\s*['"]([^'"]+)['"]/g)) {
      if (!de.startsWith(".")) throw new Falla(`${rel} importa «${de}». Los datos del nivel no dibujan: quita ese import y deja solo números y funciones de altura.`);
      traer(path.resolve(path.dirname(f), de));
    }
    fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
    fs.writeFileSync(path.join(tmp, rel), texto);
  };
  try {
    fs.writeFileSync(path.join(tmp, "package.json"), '{"type":"module"}');
    traer(real);
    return await import(pathToFileURL(path.join(tmp, path.basename(real))).href);
  } catch (e) {
    if (e instanceof Falla) throw e;
    throw new Falla(`No pude leer ${path.basename(real)}: ${String(e?.message ?? e).split("\n")[0]}`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// ───────────────────────── forma de los datos ─────────────────────────
export function revisarForma(n, tipos = {}) {
  const f = [];
  if (!n || typeof n !== "object" || Array.isArray(n)) return ["no es un objeto"];
  if (typeof n.id !== "string" || !/^[a-z0-9-]+$/.test(n.id)) f.push("falta `id` en minúsculas, números y guiones");
  if (!("ensena" in n) || !(n.ensena === null || (typeof n.ensena === "string" && n.ensena.trim()))) f.push("falta `ensena`: la idea nueva del nivel, o null si solo combina lo ya visto");
  if (!(n.suelo === null || n.suelo === undefined || num(n.suelo) || typeof n.suelo === "function")) f.push("`suelo` debe ser un número, null (vacío) o una función (x, z) => altura");
  if (!par(n.entrada)) f.push("`entrada` debe ser [x, z] o [x, z, rumbo]");
  if (!n.meta || !num(n.meta.x) || !num(n.meta.z)) f.push("`meta` necesita x y z");
  else if (![undefined, null, "premios", "rivales", "oleadas"].includes(n.meta.pide)) f.push("`meta.pide` solo puede ser premios, rivales, oleadas o null");
  else if (n.meta.pide && !lista(n[n.meta.pide]).length) f.push(`la meta pide «${n.meta.pide}» y el nivel no tiene ninguno`);
  for (const k of ["cajas", "puertas", "llaves", "rivales", "oleadas", "premios", "reposos", "nacen"]) if (n[k] !== undefined && !Array.isArray(n[k])) f.push(`\`${k}\` debe ser una lista`);
  lista(n.cajas).forEach((c, i) => { if (![c?.x, c?.z, c?.ax, c?.az, c?.alto].every(num) || c.ax <= 0 || c.az <= 0) f.push(`caja ${i + 1}: necesita x, z, ax, az y alto (ax y az mayores que 0)`); });
  lista(n.puertas).forEach((p, i) => { if (typeof p?.id !== "string" || typeof p?.llave !== "string" || ![p.x, p.z, p.ax, p.az].every(num) || p.ax <= 0 || p.az <= 0) f.push(`puerta ${i + 1}: necesita id, llave, x, z, ax y az`); });
  lista(n.llaves).forEach((l, i) => { if (typeof l?.id !== "string" || !num(l.x) || !num(l.z)) f.push(`llave ${i + 1}: necesita id, x y z`); });
  lista(n.rivales).forEach((r, i) => { if (!num(r?.x) || !num(r?.z)) f.push(`rival ${i + 1}: necesita x y z`); else if (!Object.hasOwn(tipos, r.tipo)) f.push(`rival ${i + 1}: el tipo «${r.tipo}» no está en TIPOS`); });
  lista(n.oleadas).forEach((o, i) => { if (!Array.isArray(o) || !o.length || !o.every((g) => Object.hasOwn(tipos, g?.tipo) && Number.isInteger(g.cuantos) && g.cuantos > 0)) f.push(`oleada ${i + 1}: es una lista de { tipo, cuantos } con tipos de TIPOS`); });
  for (const k of ["premios", "reposos", "nacen"]) lista(n[k]).forEach((p, i) => { if (!par(p)) f.push(`${k} ${i + 1}: debe ser [x, z]`); });
  if (n.practica !== undefined && !par(n.practica)) f.push("`practica` debe ser [x, z]");
  if (n.tiempo !== undefined && n.tiempo !== null && !(num(n.tiempo) && n.tiempo > 0)) f.push("`tiempo` son segundos mayores que 0, o null");
  return f;
}

// ───────────────────────── mapa del nivel ─────────────────────────
const dentro = (m, x, z, extra = 0) => {
  const s = Math.sin(m.giro ?? 0), c = Math.cos(m.giro ?? 0), dx = x - m.x, dz = z - m.z;
  const a = Math.max(Math.abs(dx * c - dz * s) - m.ax, 0), b = Math.max(Math.abs(dx * s + dz * c) - m.az, 0);
  return extra ? Math.hypot(a, b) < extra : a === 0 && b === 0;
};
export function crearMapa(n, mov, cerradas) {
  const suelo = typeof n.suelo === "function" ? n.suelo : () => (n.suelo === null ? VACIO : n.suelo ?? 0);
  const muros = [...lista(n.cajas), ...lista(n.puertas).filter((p) => cerradas.has(p.id)).map((p) => ({ ...p, alto: p.alto ?? 3 }))];
  // El borde se calcula con todo el contenido para que el mapa mida igual con puertas abiertas o cerradas.
  const pts = [n.entrada, [n.meta.x, n.meta.z], ...["premios", "reposos", "nacen"].flatMap((k) => lista(n[k])), ...["llaves", "rivales"].flatMap((k) => lista(n[k]).map((o) => [o.x, o.z]))];
  for (const m of [...lista(n.cajas), ...lista(n.puertas)]) { const r = Math.hypot(m.ax, m.az); pts.push([m.x - r, m.z - r], [m.x + r, m.z + r]); }
  const orilla = typeof n.suelo === "function" ? 12 : 3, x0 = Math.min(...pts.map((p) => p[0])) - orilla, z0 = Math.min(...pts.map((p) => p[1])) - orilla, x1 = Math.max(...pts.map((p) => p[0])) + orilla, z1 = Math.max(...pts.map((p) => p[1])) + orilla;
  let q = 0.5; while (((x1 - x0) / q) * ((z1 - z0) / q) > TOPE_CUADROS) q *= 1.25;
  const A = Math.ceil((x1 - x0) / q), B = Math.ceil((z1 - z0) / q), piso = new Float64Array(A * B), tope = new Float64Array(A * B).fill(VACIO), esCaja = new Uint8Array(A * B), pisable = new Uint8Array(A * B);
  const marA = num(n.mar) ? n.mar - 1 : -Infinity;
  for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) {
    const k = j * A + i, x = x0 + (i + 0.5) * q, z = z0 + (j + 0.5) * q; let y = suelo(x, z);
    if (!num(y)) throw new Falla(`la función de suelo no devuelve un número en (${x.toFixed(1)}, ${z.toFixed(1)})`);
    if (y < marA) y = VACIO;
    for (const m of muros) { const c = (m.y ?? 0) + m.alto; if (c > y && dentro(m, x, z)) { y = c; esCaja[k] = 1; } if (c > tope[k] && dentro(m, x, z, mov.radio)) tope[k] = c; }
    piso[k] = y; pisable[k] = y > VACIO + 1 && tope[k] <= y + PEGADO ? 1 : 0;
  }
  const en = (x, z) => { const i = Math.floor((x - x0) / q), j = Math.floor((z - z0) / q); return i < 0 || j < 0 || i >= A || j >= B ? -1 : j * A + i; };
  return { q, A, B, piso, tope, esCaja, pisable, en, x: (k) => x0 + ((k % A) + 0.5) * q, z: (k) => z0 + (Math.floor(k / A) + 0.5) * q };
}

/** Qué tan lejos llega un salto que termina `sube` metros más arriba (o abajo, si es negativo). */
export function alcanceDelSalto(mov, sube = 0, margen = 1) {
  const H = mov.alturaSalto * margen; if (sube > H) return 0;
  const g = (2 * mov.alturaSalto) / mov.tiempoCima ** 2;
  return mov.velocidad * margen * (Math.sqrt((2 * H) / g) + Math.sqrt((2 * (H - sube)) / (g * mov.caida)));
}

/** Costo en metros de ir del cuadro a al b, o 0 si no se puede. margen 0 = sin saltar. */
function crearPaso(M, mov, margen) {
  const { q, A, piso, tope, esCaja, pisable } = M, g = (2 * mov.alturaSalto) / mov.tiempoCima ** 2, H = mov.alturaSalto * margen, sube = Math.sqrt((2 * H) / g), trepa = margen >= 1 ? PEGADO : 0; // con el salto completo cuenta también el escalón que el motor perdona: así se descubren muros que sí se pueden brincar
  return (a, b, di, dj) => {
    if (!pisable[b] || !pisable[a]) return 0;
    const d = Math.hypot(di, dj) * q, dy = piso[b] - piso[a];
    if (Math.abs(di) <= 1 && Math.abs(dj) <= 1) { if (dy <= PEGADO || (!esCaja[a] && !esCaja[b] && dy / d <= 1 / mov.pendiente)) return d; }
    else if (d <= 1.6 && dy < 0) { const m = a + Math.round(dj / 2) * A + Math.round(di / 2); if (tope[m] <= piso[a] + PEGADO && piso[m] <= piso[a] + PEGADO) return d; }
    if (!margen || dy > H + trepa) return 0;
    const t = sube + Math.sqrt((2 * Math.max(0, H - dy)) / (g * mov.caida)); if (d > mov.velocidad * margen * t) return 0;
    const pasos = Math.max(Math.abs(di), Math.abs(dj)) * 2;
    for (let s = 1; s < pasos; s++) { const f = s / pasos, u = f * t, y = piso[a] + (u < sube ? H - (g / 2) * (sube - u) ** 2 : H - ((g * mov.caida) / 2) * (u - sube) ** 2), m = a + Math.round(dj * f) * A + Math.round(di * f); if (Math.max(tope[m], piso[m]) > y + PEGADO) return 0; }
    return d + 0.5; // saltar cuesta un poco más: así el camino medido prefiere caminar
  };
}

/** Distancias desde `inicio`. alReves: qué cuadros pueden llegar AL inicio. */
export function explorar(M, mov, inicio, { margen = 1, alReves = false } = {}) {
  const dist = new Float64Array(M.A * M.B).fill(Infinity); if (inicio < 0 || !M.pisable[inicio]) return dist;
  const paso = crearPaso(M, mov, margen), R = margen ? Math.ceil((alcanceDelSalto(mov, -6, margen)) / M.q) : Math.ceil(1.6 / M.q), saltos = [];
  for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) { const d = Math.hypot(di, dj); if (d && d <= R) saltos.push([di, dj, d]); } saltos.sort((a, b) => a[2] - b[2]);
  const monton = [[0, inicio]]; dist[inicio] = 0;
  const meter = (v) => { let i = monton.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (monton[p][0] <= monton[i][0]) break; [monton[p], monton[i]] = [monton[i], monton[p]]; i = p; } };
  const sacar = () => { const t = monton[0], u = monton.pop(); if (monton.length) { monton[0] = u; for (let i = 0; ; ) { let c = i * 2 + 1; if (c >= monton.length) break; if (c + 1 < monton.length && monton[c + 1][0] < monton[c][0]) c++; if (monton[i][0] <= monton[c][0]) break; [monton[c], monton[i]] = [monton[i], monton[c]]; i = c; } } return t; };
  while (monton.length) {
    const [d, k] = sacar(); if (d > dist[k]) continue; const i = k % M.A, j = Math.floor(k / M.A);
    for (const [di, dj, l] of saltos) { const I = i + di, J = j + dj; if (I < 0 || J < 0 || I >= M.A || J >= M.B) continue; const b = J * M.A + I; if (dist[b] <= d + l * M.q) continue; const c = alReves ? paso(b, k, -di, -dj) : paso(k, b, di, dj); if (c && d + c < dist[b]) { dist[b] = d + c; meter([d + c, b]); } }
  }
  return dist;
}
const alcanza = (M, dist, x, z, r) => { // el cuadro alcanzado más cercano a la cosa, a su misma altura
  const c = M.en(x, z); if (c < 0) return { d: Infinity, k: -1 }; const y = M.piso[c], n = Math.ceil(r / M.q), i = c % M.A, j = Math.floor(c / M.A); let mejor = { d: Infinity, k: -1 };
  for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) { const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= M.A || J >= M.B || Math.hypot(a, b) * M.q > r) continue; const k = J * M.A + I; if (dist[k] < mejor.d && Math.abs(M.piso[k] - y) < 1.5) mejor = { d: dist[k], k }; }
  return mejor;
};

// ───────────────────────── revisar un nivel ─────────────────────────
/** Abre puertas en el orden en que aparecen las llaves. Devuelve el último mapa y qué llaves se alcanzaron. */
function avanzar(n, mov, margen) {
  const cerradas = new Set(lista(n.puertas).map((p) => p.id)), tengo = new Map(); let M, dist, orden = [];
  for (;;) {
    M = crearMapa(n, mov, cerradas); dist = explorar(M, mov, M.en(n.entrada[0], n.entrada[1]), { margen });
    const nuevas = lista(n.llaves).filter((l) => !tengo.has(l.id) && alcanza(M, dist, l.x, l.z, 1.2).k >= 0);
    if (!nuevas.length) break;
    for (const l of nuevas) { tengo.set(l.id, alcanza(M, dist, l.x, l.z, 1.2)); orden.push(l); }
    for (const p of lista(n.puertas)) if (tengo.has(p.llave)) cerradas.delete(p.id);
  }
  return { M, dist, tengo, orden, cerradas, meta: alcanza(M, dist, n.meta.x, n.meta.z, n.meta.r ?? 1.4) };
}
const completo = (n, a) => a.meta.k >= 0 && lista(n.llaves).every((l) => a.tengo.has(l.id)) && lista(n.premios).every(([x, z]) => alcanza(a.M, a.dist, x, z, 1.1).k >= 0);

export function revisarNivel(n, { mov = {}, tipos = {}, ve = VE } = {}) {
  const fallas = revisarForma(n, tipos), avisos = [], r = { id: n?.id ?? "?", fallas, avisos, ideas: [], exigencia: null, camino: null };
  if (fallas.length) return r;
  const m = { ...MOVIMIENTO, ...mov }, llaves = lista(n.llaves), puertas = lista(n.puertas), rivales = lista(n.rivales);
  const repes = (xs) => xs.filter((x, i) => xs.indexOf(x) !== i);
  for (const id of new Set(repes([...llaves, ...puertas].map((x) => x.id)))) if (repes(llaves.map((l) => l.id)).includes(id) || repes(puertas.map((p) => p.id)).includes(id)) fallas.push(`el id «${id}» está repetido`);
  for (const p of puertas) if (!llaves.some((l) => l.id === p.llave)) fallas.push(`la puerta «${p.id}» pide la llave «${p.llave}», que no existe`);
  for (const l of llaves) if (!puertas.some((p) => p.llave === l.id)) avisos.push(`la llave «${l.id}» no abre ninguna puerta`);

  const todo = avanzar(n, m, 1), inicio = todo.M.en(n.entrada[0], n.entrada[1]);
  if (!todo.M.pisable[inicio]) { fallas.push("la entrada está en el vacío, bajo el agua o dentro de una caja"); return r; }
  // Con todas las puertas abiertas se separa «no hay camino» de «el orden está mal».
  const libre = crearMapa(n, m, new Set()), distLibre = explorar(libre, m, inicio);
  for (const l of llaves) if (!todo.tengo.has(l.id)) fallas.push(alcanza(libre, distLibre, l.x, l.z, 1.2).k >= 0 ? `la llave «${l.id}» queda detrás de una puerta que todavía no se puede abrir` : `la llave «${l.id}» no se alcanza`);
  if (todo.meta.k < 0) fallas.push(alcanza(libre, distLibre, n.meta.x, n.meta.z, n.meta.r ?? 1.4).k >= 0 ? "la meta queda detrás de una puerta que no se puede abrir" : "la meta no se alcanza ni con el salto completo");
  lista(n.premios).forEach(([x, z], i) => { if (alcanza(todo.M, todo.dist, x, z, 1.1).k < 0) fallas.push(`el premio ${i + 1} (${x}, ${z}) ${todo.M.piso[todo.M.en(x, z)] < VACIO + 1 ? "flota sobre el vacío: ponlo encima de una caja" : "no se alcanza"}`); });
  lista(n.reposos).forEach(([x, z], i) => { if (alcanza(todo.M, todo.dist, x, z, 1.4).k < 0) avisos.push(`el reposo ${i + 1} (${x}, ${z}) no se alcanza`); });

  if (!fallas.length) {
    r.exigencia = MARGENES.find((k) => completo(n, avanzar(n, m, k)));
    if (r.exigencia > MARGEN_JUSTO) fallas.push(`hay un salto al límite: pide más de ${MARGEN_JUSTO * 100} % del salto. Acerca las plataformas o baja la segunda`);
    // Rincones: se puede entrar y no hay forma de volver al camino de la meta.
    const vuelta = explorar(todo.M, m, todo.meta.k, { alReves: true }); let area = 0, donde = -1; for (let k = 0; k < vuelta.length; k++) if (todo.dist[k] < Infinity && vuelta[k] === Infinity) { area += todo.M.q ** 2; if (donde < 0) donde = k; }
    if (area > RINCON) fallas.push(`hay un rincón sin salida cerca de (${todo.M.x(donde).toFixed(1)}, ${todo.M.z(donde).toFixed(1)}): se entra y ya no se llega a la meta`);
    for (const p of puertas) { const otras = crearMapa(n, m, new Set([p.id])), d = explorar(otras, m, inicio); if (alcanza(otras, d, n.meta.x, n.meta.z, n.meta.r ?? 1.4).k >= 0 && lista(n.premios).every(([x, z]) => alcanza(otras, d, x, z, 1.1).k >= 0) && llaves.every((l) => alcanza(otras, d, l.x, l.z, 1.2).k >= 0)) avisos.push(`la puerta «${p.id}» no cierra nada: se llega a todo sin abrirla`); }
    const cerrado = crearMapa(n, m, new Set(puertas.map((p) => p.id))), dc = explorar(cerrado, m, inicio);
    for (const l of llaves) { const p = puertas.find((q) => q.llave === l.id); if (p) { const dp = alcanza(cerrado, dc, p.x, p.z, Math.max(p.ax, p.az) + 1.5), dl = alcanza(cerrado, dc, l.x, l.z, 1.2); let cerca = dp.d; if (dp.k < 0) { cerca = Infinity; for (let k = 0; k < dc.length; k++) if (dc[k] < cerca && Math.hypot(cerrado.x(k) - p.x, cerrado.z(k) - p.z) < Math.max(p.ax, p.az) + 2) cerca = dc[k]; } if (dl.d < cerca && cerca - dl.d > 8) avisos.push(`la llave «${l.id}» se encuentra antes que su puerta: deja que la puerta se vea primero`); } }
    // Camino perfecto: entrada → llaves en orden → meta.
    let largo = 0, desde = inicio; for (const o of [...todo.orden.map((l) => [l.x, l.z, 1.2]), [n.meta.x, n.meta.z, n.meta.r ?? 1.4]]) { const a = alcanza(todo.M, explorar(todo.M, m, desde), ...o); largo += a.d; desde = a.k; }
    r.camino = Math.round(largo); r.segundos = +(largo / m.velocidad).toFixed(1);
    if (n.tiempo && n.tiempo < r.segundos * HOLGURA_TIEMPO) fallas.push(`el tiempo (${n.tiempo} s) no alcanza: el camino perfecto toma ${r.segundos} s y hace falta al menos ${Math.ceil(r.segundos * HOLGURA_TIEMPO)}`);
  }

  // Rivales
  rivales.forEach((v, i) => {
    const d = Math.hypot(v.x - n.entrada[0], v.z - n.entrada[1]), k = todo.M.en(v.x, v.z), mira = tipos[v.tipo]?.ve ?? ve;
    if (d < LEJOS) fallas.push(`el rival ${i + 1} está a ${d.toFixed(1)} m de la entrada (mínimo ${LEJOS})`); else if (d < mira) avisos.push(`el rival ${i + 1} puede ver la entrada (está a ${d.toFixed(1)} m y ve a ${mira})`);
    if (k < 0 || !todo.M.pisable[k]) fallas.push(`el rival ${i + 1} (${v.x}, ${v.z}) nace dentro de una caja o en el vacío`);
  });
  if (n.oleadas) for (const [x, z] of lista(n.nacen).length ? n.nacen : [[n.meta.x, n.meta.z]]) if (Math.hypot(x - n.entrada[0], z - n.entrada[1]) < LEJOS) fallas.push(`las oleadas nacen a menos de ${LEJOS} m de la entrada`);
  if (n.practica) { const k = alcanza(todo.M, todo.dist, n.practica[0], n.practica[1], 1.5); if (k.k < 0) fallas.push("el lugar de práctica no se alcanza"); if (!String(n.ensena).startsWith("rival") && rivales.some((v) => Math.hypot(v.x - n.practica[0], v.z - n.practica[1]) < LEJOS)) avisos.push("hay un rival junto al lugar de práctica: ahí todavía no se debe perder"); }
  else if (n.ensena) avisos.push("sin `practica`: di dónde se prueba la idea nueva sin riesgo");

  // Ideas que el nivel usa, vistas en los datos.
  const ideas = new Set(lista(n.ideas).map(String)); if (n.ensena) ideas.add(n.ensena);
  const sinSalto = avanzar(n, m, 0); if (!completo(n, sinSalto)) ideas.add("saltar"); if (puertas.length) ideas.add("llaves");
  for (const v of rivales) ideas.add(`rival-${v.tipo}`); for (const o of lista(n.oleadas)) for (const g of o) ideas.add(`rival-${g.tipo}`); if (n.oleadas) ideas.add("oleadas"); if (n.meta.pide === "premios") ideas.add("juntar");
  r.ideas = [...ideas]; return r;
}

export function revisar(niveles, op = {}) {
  if (!Array.isArray(niveles) || !niveles.length) return { ok: false, niveles: [], generales: ["NIVELES debe ser una lista con al menos un nivel"] };
  const generales = [], vistas = new Set(["caminar"]), ids = new Set(), salida = [];
  for (const n of niveles) {
    let r; try { r = revisarNivel(n, op); } catch (e) { if (!(e instanceof Falla)) e.message = `error al revisarlo: ${e.message}`; r = { id: n?.id ?? "?", fallas: [e.message], avisos: [], ideas: [], exigencia: null, camino: null }; }
    if (ids.has(r.id)) r.fallas.push(`el id «${r.id}» ya lo usa otro nivel`); ids.add(r.id);
    r.nuevas = r.ideas.filter((i) => !vistas.has(i)); r.nuevas.forEach((i) => vistas.add(i));
    if (r.nuevas.length > 1) r.fallas.push(`trae ${r.nuevas.length} ideas nuevas (${r.nuevas.join(", ")}): deja una y manda las demás a otro nivel`);
    else if (r.nuevas.length === 1 && n.ensena !== r.nuevas[0]) r.fallas.push(`la idea nueva es «${r.nuevas[0]}», pero \`ensena\` dice «${n.ensena}»`);
    salida.push(r);
  }
  return { ok: !generales.length && salida.every((r) => !r.fallas.length), niveles: salida, generales };
}

// ───────────────────────── línea de comandos ─────────────────────────
function leerArgs(argv) {
  const op = {}; for (let i = 0; i < argv.length; i++) { const a = argv[i];
    if (a === "--help" || a === "-h") op.help = true; else if (a === "--json") op.json = true;
    else if (["--niveles", "--parametros", "--nivel"].includes(a)) { const v = argv[++i]; if (!v || v.startsWith("--")) throw new Falla(`${a} necesita un valor`, 2); op[a.slice(2)] = v; }
    else throw new Falla(`No conozco la opción ${a}. Mira --help`, 2); }
  return op;
}
export async function principal(argv = process.argv.slice(2)) {
  const op = leerArgs(argv); if (op.help) { process.stdout.write(AYUDA + "\n"); return 0; }
  if (!op.niveles) throw new Falla("Falta --niveles juego/niveles.js. Mira --help", 2);
  const datos = await cargar(op.niveles), carpeta = path.dirname(path.resolve(op.niveles)), junto = path.join(carpeta, "parametros.js");
  if (!("NIVELES" in datos)) throw new Falla(`${op.niveles} no exporta NIVELES`);
  const opcional = async (f) => (fs.existsSync(f) ? cargar(f) : {}), P = op.parametros ? await cargar(op.parametros) : await opcional(junto);
  if (op.parametros && !P.PARAMETROS?.movimiento) throw new Falla(`${op.parametros} no exporta PARAMETROS.movimiento`);
  const motor = await opcional(path.join(carpeta, "motor", "choques.js")), riv = await opcional(path.join(carpeta, "motor", "rivales.js"));
  const mov = { ...motor.MOVIMIENTO, ...P.PARAMETROS?.movimiento }, tipos = datos.TIPOS && typeof datos.TIPOS === "object" ? datos.TIPOS : {};
  const r = revisar(datos.NIVELES, { mov, tipos, ve: riv.RIVAL?.ve ?? VE });
  if (op.nivel) { r.niveles = r.niveles.filter((n) => n.id === op.nivel); if (!r.niveles.length) throw new Falla(`No hay un nivel con id «${op.nivel}»`, 2); r.ok = !r.generales.length && r.niveles.every((n) => !n.fallas.length); }
  if (op.json) process.stdout.write(JSON.stringify(r, null, 2) + "\n");
  else {
    const t = []; for (const g of r.generales) t.push(`NO PASA  ${g}`);
    for (const n of r.niveles) { t.push(`${n.fallas.length ? "NO PASA" : "PASA   "}  ${n.id}${n.nuevas?.length ? ` · idea nueva: ${n.nuevas.join(", ")}` : " · combina lo ya visto"}${n.camino !== null ? ` · camino ${n.camino} m, ${n.segundos} s sin parar` : ""}${n.exigencia ? ` · pide hasta ${Math.round(n.exigencia * 100)} % del salto` : ""}`); for (const f of n.fallas) t.push(`  falla: ${f}`); for (const a of n.avisos) t.push(`  aviso: ${a}`); }
    t.push(r.ok ? "Los niveles se pueden terminar. Falta lo que esto no ve: que una persona los juegue." : "Corrige las fallas y vuelve a correrlo."); process.stdout.write(t.join("\n") + "\n");
  }
  return r.ok ? 0 : 1;
}

const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  try { process.exitCode = await principal(); } catch (e) {
    if (process.argv.includes("--json")) process.stdout.write(JSON.stringify({ ok: false, error: e.message }, null, 2) + "\n"); else process.stderr.write(`${e.message}\n`);
    process.exitCode = e.codigo ?? 1;
  }
}
