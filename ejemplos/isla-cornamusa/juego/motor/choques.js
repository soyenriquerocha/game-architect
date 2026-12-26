// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// choques.js: suelo, paredes redondas y cajas sin biblioteca de física. Alcanza para correr, saltar, nadar, navegar y
// disparar. Torres que se caen, vehículos con suspensión o muñecos de trapo ya piden una biblioteca.
import { clamp } from './mate.js';

// Punto de partida para un personaje de 1.7 m, en metros y segundos. Cámbialos en vivo con la persona jugando.
export const MOVIMIENTO = { velocidad: 6, arranque: .1, frenado: .08, alturaSalto: 2, tiempoCima: .38, caida: 1.7, topeCaida: 22, controlAire: .6, gracia: .12, memoria: .12, radio: .35, pendiente: .62 };

/** crearCaminante({ altura, muros, ajustes }): muros = [{ x, z, r, alto? }] o [{ x, z, ax, az, giro?, alto?, y? }] */
export function crearCaminante({ altura, muros = [], ajustes = {} }) {
  const A = { ...MOVIMIENTO, ...ajustes }, c = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rumbo: 0, enSuelo: true, A, muros, evento: null }; let gracia = 0, memoria = 0;
  c.poner = (x, z, rumbo = 0) => { Object.assign(c, { x, z, y: altura(x, z), vx: 0, vy: 0, vz: 0, rumbo, enSuelo: true, evento: null }); gracia = memoria = 0; };
  /** dx, dz: hacia dónde quiere ir (largo 0 a 1). Deja en c.evento 'salto', 'cae' o null. */
  c.paso = (h, dx, dz, { saltar = false, sostiene = false, factor = 1 } = {}) => {
    c.evento = null; const l = Math.hypot(dx, dz), control = c.enSuelo ? 1 : A.controlAire, k = 1 - Math.exp(-h * 3 * control / (l > .05 ? A.arranque : A.frenado)); c.vx += (dx * A.velocidad * factor - c.vx) * k; c.vz += (dz * A.velocidad * factor - c.vz) * k; if (l > .05) c.rumbo = Math.atan2(dx, dz);
    memoria = saltar ? A.memoria : memoria - h; gracia = c.enSuelo ? A.gracia : gracia - h; const g = 2 * A.alturaSalto / A.tiempoCima ** 2;
    if (memoria > 0 && gracia > 0) { c.vy = g * A.tiempoCima; c.enSuelo = false; memoria = gracia = 0; c.evento = 'salto'; }
    if (!c.enSuelo) c.vy = Math.max(-A.topeCaida, c.vy - g * (c.vy < 0 || !sostiene ? A.caida : 1) * h);
    let nx = c.x + c.vx * h, nz = c.z + c.vz * h; const y0 = altura(c.x, c.z), subida = (altura(nx, nz) - y0) / Math.max(1e-4, Math.hypot(nx - c.x, nz - c.z));
    if (c.enSuelo && subida > 1 / A.pendiente) { // cuesta imposible: se desliza por la ladera en vez de trepar
      const e = .4, gx = altura(c.x + e, c.z) - altura(c.x - e, c.z), gz = altura(c.x, c.z + e) - altura(c.x, c.z - e), q = Math.hypot(gx, gz) || 1, d = Math.max(0, (c.vx * gx + c.vz * gz) / q); c.vx -= gx / q * d; c.vz -= gz / q * d; nx = c.x + c.vx * h; nz = c.z + c.vz * h; }
    [nx, nz] = empujar(nx, nz, c.y, A.radio, c.muros); c.x = nx; c.z = nz; const s = pisoEn(nx, nz, c.y, altura, c.muros); c.y += c.vy * h;
    if (c.enSuelo) { if (s < c.y - .5) { c.enSuelo = false; c.vy = 0; } else c.y = s; } else if (c.y <= s) { c.evento = 'cae'; c.golpe = -c.vy; c.y = s; c.vy = 0; c.enSuelo = true; }
    return c;
  };
  return c;
}

/** Saca un círculo de radio r de los muros. Devuelve [x, z]. Dos vueltas, por si un muro lo mete en otro. */
export function empujar(x, z, y, r, muros) {
  for (let v = 0; v < 2; v++) for (const m of muros) { if ((m.y ?? 0) + (m.alto ?? 1e9) <= y + .35) continue;
    if (m.r !== undefined) { const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz), R = r + m.r; if (d < R) { if (d < 1e-5) x += R; else { x = m.x + dx / d * R; z = m.z + dz / d * R; } } continue; }
    const s = Math.sin(m.giro ?? 0), c = Math.cos(m.giro ?? 0), dx = x - m.x, dz = z - m.z; let a = dx * c - dz * s, b = dx * s + dz * c; const qa = clamp(a, -m.ax, m.ax), qb = clamp(b, -m.az, m.az), ea = a - qa, eb = b - qb, d = Math.hypot(ea, eb); if (d >= r) continue;
    if (d > 1e-5) { a = qa + ea / d * r; b = qb + eb / d * r; } else if (m.ax - Math.abs(a) < m.az - Math.abs(b)) a = Math.sign(a || 1) * (m.ax + r); else b = Math.sign(b || 1) * (m.az + r); x = m.x + a * c + b * s; z = m.z - a * s + b * c; }
  return [x, z];
}

/** El piso más alto que se puede pisar en (x, z): el terreno o el techo de un muro con `alto`. */
export function pisoEn(x, z, y, altura, muros) { let s = altura(x, z); for (const m of muros) { if (m.alto === undefined) continue; const t = (m.y ?? 0) + m.alto; if (t > y + .35 || t < s) continue; if (m.r !== undefined ? Math.hypot(x - m.x, z - m.z) < m.r : (() => { const n = Math.sin(m.giro ?? 0), c = Math.cos(m.giro ?? 0), dx = x - m.x, dz = z - m.z; return Math.abs(dx * c - dz * n) < m.ax && Math.abs(dx * n + dz * c) < m.az; })()) s = t; } return s; }
