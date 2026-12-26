// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// camaras.js: cámaras que no van detrás. Cópialo a juego/camaras.js. Tiene los mismos tres métodos que motor/camara.js
// (cortar, seguir, sacudir), así que se cambia una por otra en una línea. La primera persona está en construir-fase.
import { clamp, damp } from './motor/mate.js';

// giro: desde dónde mira (0 = desde atrás de +z). alto y lejos en metros. lente en grados: chica = casi sin perspectiva.
export const VISTAS = {
  arriba: { giro: .65, alto: 19, lejos: 15, lente: 32, libreX: 1.6, libreZ: 1.2 },  // se ve el mapa: arena, granja, tablero
  lado: { giro: -Math.PI / 2, alto: 2.6, lejos: 15, lente: 36, libreX: 1.4, libreZ: 1.8 }, // plataformas de avance: el camino corre por z
  fija: { giro: 0, alto: 9, lejos: 13, lente: 48, libreX: Infinity, libreZ: Infinity }, // un cuarto o un tablero que cabe entero
};

/**
 * crearVista(mundo, 'arriba', ajustes): la zona libre deja que el personaje se mueva un poco sin arrastrar la imagen.
 * El control en pantalla va con la cámara: usa `vista.rumbo` donde el juego usa el giro de la cámara (nivel.camara).
 */
export function crearVista(mundo, cual = 'arriba', { menosMovimiento = false } = {}, cambios = {}) {
  const V = { ...VISTAS[cual], ...cambios }, c = mundo.camera, s = Math.sin(V.giro), k = Math.cos(V.giro), foco = { x: 0, y: 0, z: 0 }, meta = { x: 0, y: 0, z: 0 }; let sacude = 0, t = 0;
  // Zona libre en ejes de la pantalla: a = derecha e izquierda, b = cerca y lejos.
  const perseguir = p => { const dx = p.x - meta.x, dz = p.z - meta.z, a = dx * k - dz * s, b = dx * s + dz * k, A = a - clamp(a, -V.libreX, V.libreX), B = b - clamp(b, -V.libreZ, V.libreZ); meta.x += A * k + B * s; meta.z += -A * s + B * k; if (Math.abs(p.y - meta.y) > .6) meta.y = p.y; };
  return { rumbo: V.giro, sacudir(n) { if (!menosMovimiento) sacude = Math.min(1, sacude + n); },
    cortar(p) { if (!Number.isFinite(V.libreX)) p = V.centro ?? { x: 0, y: 0, z: 0 }; Object.assign(meta, { x: p.x, y: p.y, z: p.z }); Object.assign(foco, meta); },
    seguir(p, _giro, _forma, dt) { t += dt; sacude = Math.max(0, sacude - dt * 1.8); perseguir(p); for (const e of ['x', 'y', 'z']) foco[e] = damp(foco[e], meta[e], e === 'y' ? 4 : 7, dt); const q = sacude * sacude * .2, lente = V.lente * (c.aspect < 1 ? 1.5 : 1); if (Math.abs(c.fov - lente) > .01) { c.fov = lente; c.updateProjectionMatrix(); } if (c.view?.enabled) c.clearViewOffset();
      c.up.set(0, 1, 0); c.position.set(foco.x - s * V.lejos + Math.sin(t * 47) * q, foco.y + V.alto + Math.sin(t * 59) * q, foco.z - k * V.lejos); c.lookAt(foco.x, foco.y + .8, foco.z); } };
}
