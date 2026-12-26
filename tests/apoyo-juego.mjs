// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// Juego mínimo para probar a los que prueban: sin three.js ni internet, con el mismo puente __juego que el esqueleto.
// `juegoDePrueba({ fuga: true })` lo rompe a propósito de una sola manera: así se ve que cada revisión sí reprueba.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { abrirNavegador, buscarPlaywright } from "../skills/probar-juego/scripts/lib/navegador.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const PROBAR = path.join(RAIZ, "skills", "probar-juego");
export const ESQUELETO = path.join(RAIZ, "skills", "construir-fase", "assets", "juego");

/** Ruta de Playwright (variable GA_PLAYWRIGHT o el del proyecto) si además abre un navegador; si no, null. */
export const PLAYWRIGHT = await (async () => {
  try { const dada = process.env.GA_PLAYWRIGHT || null, f = buscarPlaywright(RAIZ, dada); if (!f) return null; const { navegador } = await abrirNavegador(f); await navegador.close(); return path.dirname(path.dirname(f)); } catch { return null; }
})();
export const SIN_NAVEGADOR = PLAYWRIGHT ? false : "sin Playwright o Chrome (señala uno con GA_PLAYWRIGHT)";

export function correr(script, args) {
  const r = spawnSync(process.execPath, [path.join(PROBAR, "scripts", script), ...args], { encoding: "utf8", timeout: 240000 });
  return { codigo: r.status, salida: r.stdout, error: r.stderr };
}
/** Corre con --json contra una carpeta y devuelve { codigo, r: { id: revision } }. */
export function revisar(script, carpeta, args = []) {
  const x = correr(script, ["--juego", carpeta, "--playwright", PLAYWRIGHT, "--json", ...args]); let j; try { j = JSON.parse(x.salida); } catch { throw new Error(`Sin JSON (${x.codigo}): ${x.salida}${x.error}`); }
  return { codigo: x.codigo, json: j, r: Object.fromEntries((j.revisiones ?? []).map((q) => [q.id, q])) };
}

const PAGINA = (css) => `<!DOCTYPE html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prueba</title>
<style>*{box-sizing:border-box}body{margin:0;overflow:hidden;font:18px sans-serif;color:#fff;background:#123}[hidden]{display:none!important}canvas{position:fixed;inset:0;width:100%;height:100%}
section{position:fixed;left:8px;top:8px;padding:12px;background:#102030}button{font:inherit;color:#fff;background:#203a50;border:0;min-width:48px;min-height:48px}label{display:flex;min-height:48px;align-items:center}
button:focus-visible,input:focus-visible{outline:3px solid #fff}#velo{position:fixed;inset:0;pointer-events:none}${css}</style>
<canvas width="320" height="180"></canvas><div id="velo"></div>
<section data-pantalla="titulo"><h1>Prueba</h1><p>Llega a la meta.</p><button data-ir="jugando">Jugar</button><button data-ir="ajustes">Ajustes</button></section>
<section data-pantalla="jugando" hidden><p id="hud">Tiempo</p><button id="pausar" data-ir="pausa">Pausa</button></section>
<section data-pantalla="pausa" hidden><p>En pausa</p><button data-ir="jugando">Seguir</button><button data-ir="ajustes">Ajustes</button></section>
<section data-pantalla="ajustes" hidden><label>Menos movimiento <input type="checkbox" data-ajuste="menosMovimiento"></label><button id="volver">Listo</button></section>
<section data-pantalla="fin" hidden><p>Se acabó</p><button id="otra">Otra vez</button></section>
<div id="carga">Cargando</div><script type="module" src="./juego.js"></script></html>`;

const CODIGO = (R) => `const R = ${JSON.stringify(R)}, $ = (s) => document.querySelector(s), c = $('canvas').getContext('2d'), teclas = new Set();
let pantalla = 'titulo', antes = 'titulo', sim = null, n, pasos = 0, t = 0, basura = 0;
const nuevo = () => { n = { x: 0, y: 0, z: 0, tiempo: 20, resultado: null, meta: [R.sinSalida ? 500 : 6, 0] }; if (R.fuga) { basura += 3; addEventListener('resize', () => basura); } };
const ir = (p) => { antes = pantalla; pantalla = p; for (const s of document.querySelectorAll('[data-pantalla]')) s.hidden = s.dataset.pantalla !== p; };
const caja = $('input'); caja.checked = R.ignoraPreferencia ? false : matchMedia('(prefers-reduced-motion: reduce)').matches; try { const g = localStorage.getItem('m'); if (g !== null) caja.checked = g === 'true'; } catch {}
caja.onchange = () => { if (!R.olvida) localStorage.setItem('m', caja.checked); };
document.addEventListener('click', (e) => { const k = e.target.dataset?.ir; if (!k) return; if (R.sinPausa && k === 'pausa') return; if (k === 'jugando' && antes !== 'x' && pantalla === 'titulo') nuevo(); ir(k); });
$('#volver').onclick = () => ir(antes); $('#otra').onclick = () => { if (R.otraRota) return; nuevo(); ir('jugando'); };
addEventListener('keydown', (e) => { teclas.add(e.code); if (e.code === 'Escape' && !R.sinPausa) ir(pantalla === 'jugando' ? 'pausa' : 'jugando'); }); addEventListener('keyup', (e) => teclas.delete(e.code));
function paso(h) { pasos++; if (R.trabado && pasos > 300) for (;;); if (pantalla !== 'jugando' && !(R.pausaRota && pantalla === 'pausa')) return;
  const x = sim?.x ?? 0, y = (sim?.y ?? 0) + (teclas.has('ArrowUp') ? 1 : 0); if (!R.sordo && !(R.atasco && n.tiempo < 17)) { n.x += x * 5 * h; n.z += y * 5 * h; } if (R.azarReal) n.x += Math.random() * .001;
  n.tiempo -= h; if (R.nan && n.tiempo < 15) n.z = 0 / 0; if (R.error && n.tiempo < 18 && !R.dicho) { R.dicho = 1; console.error('se rompió algo'); }
  if (Math.hypot(n.x - n.meta[0], n.z - n.meta[1]) < 1) n.resultado = 'gana'; else if (n.tiempo <= 0) n.resultado = 'pierde'; if (n.resultado && !R.finMudo) ir('fin'); }
function dibujar() { t += 1 / 30; const v = R.destellos && pantalla === 'jugando' && Math.floor(t * R.destellos * 2) % 2; c.fillStyle = v ? '#fff' : '#246'; c.fillRect(0, 0, 320, 180); c.fillStyle = '#fc4'; c.fillRect(150 + n.x * 4, 80 + (n.z || 0) * 4, 20, 20);
  $('#velo').style.background = R.velo && pantalla === 'jugando' && Math.floor(t * R.velo * 2) % 2 ? '#fff' : ''; $('#hud').textContent = 'Tiempo ' + Math.ceil(n.tiempo); }
nuevo(); let quieto = false; const ciclo = () => { if (quieto) return; for (let i = 0; i < 2; i++) paso(1 / 120); dibujar(); requestAnimationFrame(ciclo); };
globalThis.__juego = { version: 1, semilla: 1, detener() { quieto = true; }, seguir() { quieto = false; ciclo(); }, dibujar, entrada(a) { sim = a; }, estado: () => ({ pasos, pantalla, x: n.x, y: n.y, z: n.z, tiempo: n.tiempo, resultado: n.resultado, metas: [n.meta] }),
  avanzar(s, d = true) { const k = Math.round(s * 120); for (let i = 0; i < k; i++) paso(1 / 120); if (d) dibujar(); return this.estado(); }, reiniciar() { nuevo(); pasos = 0; ir('jugando'); return this.estado(); }, info: () => ({ llamadas: 2, triangulos: 4, geometrias: 5 + basura, texturas: 1, nivel: 1, ancho: 320, alto: 180 }) };
${"" /* la pantalla de carga se queda si así se pide */}if (!R.noCarga) $('#carga').remove(); ciclo();`;

/** Carpeta temporal con el juego. `roto` elige la falla y `css` estropea el aspecto. */
export function juegoDePrueba(roto = {}, css = "") {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "juego de prueba ")); // con espacios, como la carpeta de mucha gente
  fs.writeFileSync(path.join(d, "index.html"), PAGINA(css)); fs.writeFileSync(path.join(d, "juego.js"), CODIGO(roto)); return d;
}
export function guionDePrueba(texto = "export default { gana: async (j) => { await j.entrada({ x: 1 }); await j.avanzar(3); }, pierde: async (j) => { await j.avanzar(21); }, fotos: [{ nombre: 'Cerca de la meta', hacer: async (j) => { await j.entrada({ x: 1 }); await j.avanzar(.8); } }] };") {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "guion-")), "partida.mjs"); fs.writeFileSync(f, texto); return f;
}
