// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-04c90385
// gente.js: Tobán, Ulme y quien maneja la lancha. Figuras con abrigo de hule, sin brazos de juguete: de lejos se lee la silueta.
import * as THREE from 'three';
import { fbm, random } from './motor/mate.js';
import { fundir, mover, pintar, suavizar, torno, tubo } from './motor/modelar.js';

const bola = (r, color, x, y, z, sx = 1, sy = 1, sz = 1, o = {}) => { const g = new THREE.SphereGeometry(r, 20, 16); g.scale(sx, sy, sz); g.translate(x, y, z); return pintar(g, color, { variar: .06, sombra: .15, ...o }); };
/** Mide 1.72 m y mira hacia +z. manos: [[x, y, z], [x, y, z]] a dónde llegan los brazos. */
export function figura({ abrigo = '#8f6f22', botas = '#1d2322', piel = '#a8785a', gorro = abrigo, semilla = 1, manos = [[-.2, 1.0, .34], [.2, 1.0, .34]], capucha = false } = {}) {
  const z = random(semilla), s = z() * 30, g = new THREE.LatheGeometry([[.27, .42], [.275, .5], [.235, .8], [.215, 1.02], [.235, 1.2], [.232, 1.34], [.17, 1.435], [.085, 1.48], [.07, 1.52]].map(q => new THREE.Vector2(...q)), 40), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), w = p.getZ(i), a = Math.atan2(x, w), baja = Math.max(0, 1.05 - y), k = 1 + Math.sin(a * 7 + fbm(y * 2 + s, a, 2) * 5) * .10 * baja + (fbm(a * 1.6 + s, y * 5, 3) - .5) * .16; p.setXYZ(i, x * k * 1.06, y, w * k * .74 + (y > 1.2 ? .02 : 0)); }
  const cuerpo = suavizar(g.toNonIndexed()), t = [pintar(cuerpo, abrigo, { variar: .16, sombra: .5, semilla })];
  for (const l of [-1, 1]) { t.push(tubo([[l * .1, .5, 0], [l * .105, .28, .01], [l * .11, .06, 0]], .088, .082, botas, { sombra: .3, lados: 12 }), bola(.075, botas, l * .115, .05, .055, .85, .7, 1.75)); const m = manos[l < 0 ? 0 : 1], h = [l * .215, 1.355, 0], c = [(h[0] + m[0]) / 2 + l * .10, (h[1] + m[1]) / 2 - .10, (h[2] + m[2]) / 2 - .05]; t.push(tubo([h, [(h[0] + c[0]) / 2 + l * .03, (h[1] + c[1]) / 2, c[2] * .4], c, m], .088, .058, abrigo, { variar: .16, lados: 12, tramos: 14, sombra: .2 }), bola(.048, piel, m[0], m[1], m[2], 1, 1, 1.2), bola(.105, abrigo, h[0] * .93, h[1] - .015, 0, 1, .85, .9)); }
  t.push(bola(.10, piel, 0, 1.60, .015, .84, 1.12, .95, { semilla: 3 }), bola(.02, piel, 0, 1.595, .115, .8, 1.2, 1), bola(.085, '#5b4a3c', 0, 1.555, .045, .86, .7, .8, { variar: .3 }));
  if (capucha) { const c = new THREE.SphereGeometry(.145, 26, 18, .95, Math.PI * 2 - 1.05, 0, 2.35); c.rotateY(Math.PI); c.scale(.92, 1.13, 1); c.translate(0, 1.60, -.015); t.push(pintar(c, gorro, { variar: .15, sombra: .3 })); }
  else t.push(mover(torno([[.205, -.045], [.2, -.03], [.13, .02], [.118, .075], [.085, .125], [0, .142]], gorro, { variar: .14, sombra: .3, lados: 28 }), 0, 1.655, -.025, -.13));
  return fundir(t);
}
