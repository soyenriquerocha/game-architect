// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// vestuario.js: lo que hace reconocible a un personaje desde lejos. Copia a juego/vestuario.js lo que uses. El muñeco de
// motor/personaje.js pone cuerpo y movimiento; aquí se le cuelgan piezas en sus pivotes (cuello, torso, brazo, pierna).
// Medidas para un muñeco de 1.7 m; vestir() las escala con `alto`. El frente es +z.
import * as THREE from 'three';
import { caja, cilindro, fundir, mover, pintar, torno, tubo } from './motor/modelar.js';

const bola = (r, color, x = 0, y = 0, z = 0) => mover(pintar(new THREE.SphereGeometry(r, 14, 10), color, { sombra: .1, variar: .02 }), x, y, z);
// Cada pieza: dónde se cuelga y su forma. `c` es el tamaño de la cabeza (el mismo `cabeza` de crearPersonaje).
export const PIEZAS = {
  sombrero: (color = '#6b4a2f', c = 1.25) => ['cuello', torno([[0, .2], [.3, .185], [.31, .2], [.15, .225], [.13, .36], [.06, .385], [0, .37]].map(([r, y]) => [r * c, y * c]), color, { lados: 20, sombra: .1 })],
  capucha: (color = '#8c2f39', c = 1.25) => ['cuello', fundir([torno([[.17, .02], [.185, .12], [.15, .25], [.05, .36], [0, .4]].map(([r, y]) => [r * c, y * c]), color, { lados: 16 }).rotateX(-.3).translate(0, .015 * c, -.05 * c)])],
  orejas: (color = '#e8d3b0', c = 1.25) => ['cuello', fundir([-1, 1].map(l => mover(cilindro(.055 * c, .008, .24 * c, color, { lados: 8, sombra: .2 }), l * .09 * c, .32 * c, 0, 0, 0, -l * .3)))],
  casco: (color = '#c9ced1', c = 1.25) => ['cuello', fundir([torno([[.168, .1], [.172, .16], [.13, .27], [0, .31]].map(([r, y]) => [r * c, y * c]), color, { lados: 18 }), mover(caja(.03 * c, .1 * c, .3 * c, '#b5533c'), 0, .32 * c, -.01)])],
  mochila: (color = '#4f6b4a') => ['torso', fundir([mover(caja(.34, .4, .18, color, { sombra: .25 }), 0, .32, -.27), mover(cilindro(.075, .075, .4, '#c9b48a', { lados: 10 }), 0, .57, -.27, 0, 0, Math.PI / 2)])],
  bufanda: (color = '#e0a030') => ['torso', fundir([pintar(new THREE.TorusGeometry(.14, .06, 8, 18).rotateX(Math.PI / 2).translate(0, .6, 0), color), tubo([[.05, .6, -.12], [.1, .5, -.28], [.14, .42, -.5]], .055, .03, color)])],
  capa: (color = '#7a2f4a') => ['torso', pintar(new THREE.LatheGeometry([[.34, -.55], [.3, -.2], [.22, .3], [.15, .58], [.13, .58], [.2, .3], [.28, -.2], [.32, -.55], [.34, -.55]].map(p => new THREE.Vector2(...p)), 16, Math.PI - 1.5, 3), color).translate(0, 0, -.1)],
  cola: (color = '#d98a45') => ['torso', fundir([tubo([[0, .02, -.15], [0, -.06, -.4], [0, .12, -.62], [0, .4, -.66]], .055, .11, color), bola(.115, '#f3e6cf', 0, .44, -.65)])],
  hombreras: (color = '#c9ced1') => ['torso', fundir([-1, 1].map(l => mover(pintar(new THREE.SphereGeometry(.13, 12, 8, 0, 6.283, 0, 1.7), color), l * .28, .5, 0, 0, 0, -l * .35)))],
};

/**
 * vestir(personaje, mat, [['sombrero', '#6b4a2f'], …], { alto, cabeza }): `mat` es un materialPintado() compartido.
 * Hazlo antes de compactar(). `enMano` recibe una geometría con el mango en el origen y la punta hacia +y.
 */
export function vestir(personaje, mat, piezas = [], { alto = 1.7, cabeza = 1.25, enMano = null } = {}) {
  const u = alto / 1.7, cuelga = (padre, g) => { const m = new THREE.Mesh(g.scale(u, u, u), mat); m.castShadow = m.receiveShadow = true; padre.add(m); return m; };
  for (const [cual, color] of piezas) { if (!PIEZAS[cual]) throw new Error(`No hay pieza «${cual}». Hay: ${Object.keys(PIEZAS).join(', ')}`); const [donde, g] = PIEZAS[cual](color, cabeza); cuelga(personaje[donde], g); }
  if (enMano) cuelga(personaje.brazo[1].c, enMano.rotateX(Math.PI / 2 + .35).translate(0, -.25, .04));
  return personaje;
}
