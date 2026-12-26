// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// rivales.js: conducta con un solo estado activo (quieto, alerta, persigue, ataca, regresa), caminos A* y oleadas como
// datos. Todo corre en el paso fijo y con azar con semilla, para que una prueba pueda repetir la misma partida.
import { angle, clamp, random } from './mate.js';

// Metros, segundos y radianes. Son un arranque propio: ajústalos jugando.
export const RIVAL = { velocidad: 3.2, ve: 14, angulo: 1.2, oye: 3.5, ataca: 1.6, suelta: 24, aviso: .45, pega: .15, descanso: .7, dano: 1, vida: 3, duda: .6, ronda: 6 };

/** crearRival({ x, z, ajustes, semilla, camino }): camino(desde, hasta) devuelve puntos [[x, z], …] o null. */
export function crearRival({ x, z, ajustes = {}, semilla = 1, camino = null }) {
  const A = { ...RIVAL, ...ajustes }, azar = random(semilla), r = { x, z, casa: [x, z], rumbo: azar() * 6.28, estado: 'quieto', t: 0, vida: A.vida, A, vx: 0, vz: 0, evento: null, vivo: true }; let meta = null, ruta = null, rutaT = 0, atorado = 0, px = x, pz = z;
  const cambiar = e => { r.estado = e; r.t = 0; r.evento = e; if (e === 'quieto' || e === 'regresa') ruta = null; };
  const ir = (h, tx, tz, k = 1) => { rutaT -= h; if (camino && rutaT <= 0) { ruta = camino([r.x, r.z], [tx, tz]); rutaT = .6; } let [a, b] = [tx, tz]; if (ruta?.length) { while (ruta.length > 1 && Math.hypot(ruta[0][0] - r.x, ruta[0][1] - r.z) < .6) ruta.shift(); [a, b] = ruta[0]; } const dx = a - r.x, dz = b - r.z, d = Math.hypot(dx, dz) || 1; r.rumbo += clamp(angle(Math.atan2(dx, dz) - r.rumbo), -5 * h, 5 * h); r.vx = Math.sin(r.rumbo) * A.velocidad * k; r.vz = Math.cos(r.rumbo) * A.velocidad * k; return d;  };
  r.herir = (n = 1) => { if (!r.vivo) return false; r.vida -= n; r.evento = 'herido'; if (r.vida <= 0) { r.vivo = false; r.evento = 'muere'; } else if (r.estado === 'quieto' || r.estado === 'regresa') cambiar('persigue'); return r.vida <= 0; };
  /** objetivo: { x, z, escondido? }. Devuelve el daño hecho en este paso (0 casi siempre). mover(x, z) puede sacarlo de muros. */
  r.paso = (h, objetivo, { mover = null, tapado = null } = {}) => {
    r.evento = null; if (!r.vivo) return 0; r.t += h; r.vx = r.vz = 0; const dx = objetivo.x - r.x, dz = objetivo.z - r.z, d = Math.hypot(dx, dz), ve = !objetivo.escondido && (d < A.oye || (d < A.ve && Math.abs(angle(Math.atan2(dx, dz) - r.rumbo)) < A.angulo)) && !tapado?.(r.x, r.z, objetivo.x, objetivo.z); let dano = 0;
    if (r.estado === 'quieto') { if (ve) cambiar('alerta'); else if (meta) { if (ir(h, ...meta, .4) < .5 || r.t > 6) { meta = null; r.t = 0; } } else if (r.t > 1.5 + azar() * 2) { const a = azar() * 6.28, q = azar() * A.ronda; meta = [r.casa[0] + Math.sin(a) * q, r.casa[1] + Math.cos(a) * q]; r.t = 0; } }
    else if (r.estado === 'alerta') { r.rumbo += clamp(angle(Math.atan2(dx, dz) - r.rumbo), -4 * h, 4 * h); if (!ve && r.t > A.duda * 2) cambiar('quieto'); else if (ve && r.t > A.duda) cambiar('persigue'); }
    else if (r.estado === 'persigue') { ir(h, objetivo.x, objetivo.z); if (d < A.ataca) cambiar('ataca'); else if (d > A.suelta || objetivo.escondido) cambiar('regresa'); }
    else if (r.estado === 'ataca') { if (r.t < A.aviso) r.rumbo += clamp(angle(Math.atan2(dx, dz) - r.rumbo), -2 * h, 2 * h); else if (r.t < A.aviso + A.pega) { if (r.t - h < A.aviso) { r.evento = 'golpe'; if (d < A.ataca * 1.25 && Math.abs(angle(Math.atan2(dx, dz) - r.rumbo)) < .9) dano = A.dano; } } else if (r.t > A.aviso + A.pega + A.descanso) cambiar(d < A.ataca ? 'ataca' : 'persigue'); }
    else if (r.estado === 'regresa') { if (ve && d < A.ve * .7) cambiar('persigue'); else if (ir(h, ...r.casa, .7) < .6) cambiar('quieto'); }
    let nx = r.x + r.vx * h, nz = r.z + r.vz * h; if (mover) [nx, nz] = mover(nx, nz); r.x = nx; r.z = nz;
    // Salida de atascos: si quiere moverse y no avanza, busca otra ruta; si sigue igual, rodea.
    if (r.vx || r.vz) { atorado += h; if (atorado > .8) { if (Math.hypot(r.x - px, r.z - pz) < A.velocidad * .12) { rutaT = 0; r.rumbo += (azar() < .5 ? -1 : 1) * 1.6; meta = null; } px = r.x; pz = r.z; atorado = 0; } } else atorado = 0; return dano;
  };
  return r;
}

/** Empuja a los rivales para que no se encimen. */
export function separar(rivales, radio = .9) { for (let i = 0; i < rivales.length; i++) for (let j = i + 1; j < rivales.length; j++) { const a = rivales[i], b = rivales[j]; if (!a.vivo || !b.vivo) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d > radio || d < 1e-5) continue; const k = (radio - d) / d / 2; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } }

/** Mapa de cuadros para buscar camino. libre(x, z) dice si se puede pisar. */
export function crearCaminos({ libre, centro = [0, 0], ancho = 60, cuadro = 1 }) {
  const n = Math.ceil(ancho / cuadro), ok = new Uint8Array(n * n), en = (x, z) => [Math.floor((x - centro[0]) / cuadro + n / 2), Math.floor((z - centro[1]) / cuadro + n / 2)], pto = i => [((i % n) + .5 - n / 2) * cuadro + centro[0], (Math.floor(i / n) + .5 - n / 2) * cuadro + centro[1]];
  const rehacer = () => { for (let i = 0; i < n * n; i++) ok[i] = libre(...pto(i)) ? 1 : 0; }; rehacer(); const cerca = (a, b) => { if (a < 0 || b < 0 || a >= n || b >= n) return -1; let i = b * n + a; if (ok[i]) return i; for (let r = 1; r < 4; r++) for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) { const A = a + p, B = b + q; if (A >= 0 && B >= 0 && A < n && B < n && ok[B * n + A]) return B * n + A; } return -1; };
  function camino(de, a) { const s = cerca(...en(...de)), f = cerca(...en(...a)); if (s < 0 || f < 0) return null; if (s === f) return [a]; const g = new Map([[s, 0]]), padre = new Map(), monton = [[0, s]], hecho = new Set(), fx = f % n, fz = Math.floor(f / n);
    const meter = v => { let i = monton.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (monton[p][0] <= monton[i][0]) break; [monton[p], monton[i]] = [monton[i], monton[p]]; i = p; } }, sacar = () => { const t = monton[0], u = monton.pop(); if (monton.length) { monton[0] = u; let i = 0; for (;;) { let q = i * 2 + 1; if (q >= monton.length) break; if (q + 1 < monton.length && monton[q + 1][0] < monton[q][0]) q++; if (monton[i][0] <= monton[q][0]) break; [monton[q], monton[i]] = [monton[i], monton[q]]; i = q; } } return t; };
    while (monton.length) { const i = sacar()[1]; if (i === f) { const p = [a]; let k = padre.get(i); while (k !== undefined && k !== s) { p.unshift(pto(k)); k = padre.get(k); } return p; } if (hecho.has(i)) continue; hecho.add(i); const x = i % n, z = Math.floor(i / n); for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { if (!p && !q) continue; const X = x + p, Z = z + q, j = Z * n + X; if (X < 0 || Z < 0 || X >= n || Z >= n || !ok[j] || (p && q && (!ok[z * n + X] || !ok[Z * n + x]))) continue; const c = g.get(i) + (p && q ? 1.414 : 1); if (c < (g.get(j) ?? 1e9)) { g.set(j, c); padre.set(j, i); meter([c + Math.hypot(fx - X, fz - Z), j]); } } } return null; }
  return { camino, rehacer };
}

/** Oleadas como datos: [[{ tipo: 'comun', cuantos: 3 }], …]. crear(tipo, i) hace el rival y lo devuelve. */
export function crearOleadas(lista, { crear, descanso = 6, cada = .7 }) {
  const o = { numero: 0, vivos: [], estado: 'descanso', falta: descanso, evento: null }; let cola = [], t = 0;
  o.paso = h => { o.evento = null; o.vivos = o.vivos.filter(r => r.vivo); if (o.estado === 'fin') return; if (o.estado === 'descanso') { o.falta -= h; if (o.falta <= 0) { cola = lista[o.numero].flatMap(g => Array(g.cuantos).fill(g.tipo)); o.numero++; o.estado = 'pelea'; o.evento = 'empieza'; t = 0; } return; }
    t -= h; if (cola.length && t <= 0) { o.vivos.push(crear(cola.shift(), o.vivos.length)); t = cada; } if (!cola.length && !o.vivos.length) { if (o.numero >= lista.length) { o.estado = 'fin'; o.evento = 'gana'; } else { o.estado = 'descanso'; o.falta = descanso; o.evento = 'descansa'; } } };
  return o;
}
