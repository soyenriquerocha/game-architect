// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// mate.js: cuentas cortas. Nada aquí usa Math.random ni la hora: con la misma semilla sale siempre lo mismo.

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt)); // da lo mismo a cualquier velocidad de cuadros
export const angle = a => Math.atan2(Math.sin(a), Math.cos(a)); // el camino más corto entre dos ángulos
export const hash = (x, y = 0) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export function noise(x, y) { // ruido de valores, de 0 a 1
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
export const fbm = (x, y, n = 4) => { let s = 0, a = .5; for (; n--; a *= .5) { s += a * noise(x, y); const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6; x = t; } return s; };
// Un resorte que llega sin rebotar. w: qué tan rápido (2 = cámara perezosa, 12 = firme).
export class Resorte { constructor(x = 0, w = 6) { this.x = x; this.v = 0; this.w = w; } to(t, dt, w = this.w) { const d = this.x - t, k = Math.exp(-w * dt), c = this.v + w * d; this.x = t + (d + c * dt) * k; this.v = (this.v - w * c * dt) * k; return this.x; } set(x) { this.x = x; this.v = 0; } }

