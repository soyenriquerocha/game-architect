// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-04c90385
// nivel.js: el lugar y sus reglas. crearNivel devuelve paso, cuadro, estado y desmontar; juego.js no sabe qué hay dentro.
import * as THREE from 'three';
import { clamp, fbm, smooth } from './motor/mate.js';
import { crearTerreno, materialSuelo } from './motor/terreno.js';
import { crearAgua } from './motor/agua.js';
import { crearPersonaje } from './motor/personaje.js';
import { crearCaminante } from './motor/choques.js';
import { desmontar } from './motor/mundo.js';
import { arbol, cilindro, crearPasto, fundir, materialPintado, mover, repartir, roca, sembrar } from './motor/modelar.js';
import { PARAMETROS as P } from './parametros.js';

const RADIO = 46;
// La altura del suelo es la única verdad: la usan la malla, los choques, la cámara y los objetos.
export const altura = (x, z) => { const d = Math.hypot(x, z) + (fbm(x * .03 + 9, z * .03 + 4, 3) - .45) * 34; return -9 + 12.5 * smooth(RADIO * 1.45, RADIO * .5, d) + (fbm(x * .035, z * .035, 4) - .45) * 7 * smooth(RADIO * 1.1, RADIO * .3, d); };

/** Lo que no cambia entre partidas: tierra, mar, árboles y rocas. Se crea una vez. */
export function crearLugar(mundo) {
  const suelo = crearTerreno(mundo, { altura, mat: materialSuelo(mundo, { base: [.72, .58, .38], shade: [.56, .43, .28], ripples: .3, glint: .25, pasto: [.13, .23, .07], pastoDesde: 1.9, roca: [.36, .34, .31], mar: 0 }), size: 2048 });
  const agua = crearAgua(mundo, { fuerza: .35, suelo: { altura, ancho: 260 } });
  const pintado = materialPintado(mundo), hojas = materialPintado(mundo, { viento: .012 }), enTierra = (a, b) => (x, z) => { const y = altura(x, z); return y > a && y < b; };
  const arboles = repartir({ cuantos: 34, radio: RADIO, separa: 4, semilla: 3, altura, acepta: (x, z) => enTierra(2.2, 9)(x, z) && Math.hypot(x, z) > 9 }), rocas = repartir({ cuantos: 22, radio: RADIO * 1.05, separa: 3, semilla: 8, altura, acepta: (x, z) => enTierra(-.5, 6)(x, z) && Math.hypot(x, z) > 7 });
  sembrar(mundo, arbol({ semilla: 4 }), hojas, arboles); sembrar(mundo, roca({ semilla: 2 }), pintado, rocas);
  const pasto = crearPasto(mundo, { altura, acepta: enTierra(2.6, 20) });
  const estorbos = arboles.map(a => ({ x: a.x, y: a.y + 3.7 * a.tam, z: a.z, r: 2.1 * a.tam })); // copas que la cámara esquiva
  return { suelo, agua, pasto, pintado, estorbos, muros: [...arboles.map(a => ({ x: a.x, z: a.z, r: .35 })), ...rocas.map(r => ({ x: r.x, z: r.z, r: r.tam * .85 }))] };
}

/** Una partida. Todo lo que crea aquí se libera en desmontar(). */
export function crearNivel(mundo, lugar, { semilla = 1, avisar = () => {}, sonido = null, sinPrisa = false } = {}) {
  const grupo = new THREE.Group(); mundo.scene.add(grupo);
  const quien = crearCaminante({ altura, muros: lugar.muros, ajustes: P.movimiento }); quien.poner(0, 0);
  const muneco = crearPersonaje(mundo, { ropa: '#d9603b', cabeza: 1.3 });
  const poste = fundir([cilindro(.28, .2, 1.5, '#6d5844'), mover(cilindro(.42, .5, .22, '#8a7358'), 0, .8, 0)]);
  const luces = repartir({ cuantos: P.luces, radio: RADIO * .8, separa: 24, semilla, altura, acepta: (x, z) => altura(x, z) > 1.6 && Math.hypot(x, z) > 16 && lugar.muros.every(m => Math.hypot(m.x - x, m.z - z) > m.r + 1) }).map(l => {
    const base = new THREE.Mesh(poste, lugar.pintado); base.position.set(l.x, l.y + .7, l.z); base.castShadow = true;
    const llama = new THREE.Mesh(new THREE.SphereGeometry(.34, 18, 14), mundo.material(new THREE.MeshStandardMaterial({ color: '#40505a', emissive: '#ffb545', emissiveIntensity: 0, roughness: .4 }))); llama.position.set(l.x, l.y + 1.95, l.z); grupo.add(base, llama); return { x: l.x, z: l.z, llama, prendida: 0, brillo: 0 }; });
  const r = { tiempo: P.tiempo, resultado: null, quien, luces, camara: 0 };
  const antes = { x: 0, y: 0, z: 0 };
  r.paso = (h, e) => { // solo reglas y movimiento: nada de dibujo
    if (r.resultado) return; if (!sinPrisa) r.tiempo = Math.max(0, r.tiempo - h); Object.assign(antes, { x: quien.x, y: quien.y, z: quien.z });
    const s = Math.sin(r.camara), c = Math.cos(r.camara), mojado = altura(quien.x, quien.z) < -.5; quien.paso(h, s * e.y - c * e.x, c * e.y + s * e.x, { saltar: e.pulso('saltar'), sostiene: e.usando('saltar'), factor: mojado ? .45 : 1 }); lugar.agua.paso(h);
    if (altura(quien.x, quien.z) < -1.4) { const d = Math.hypot(quien.x, quien.z); quien.x *= 1 - 1.5 * h / d * 4; quien.z *= 1 - 1.5 * h / d * 4; } // el mar te regresa a la orilla
    if (quien.evento === 'salto') sonido?.golpe(.12, { tono: 700, dura: .12 }); if (quien.evento === 'cae') { muneco.aterrizar(quien.golpe / 12); sonido?.golpe(.25, { tono: 260, dura: .2 }); }
    for (const l of luces) if (!l.prendida && Math.hypot(l.x - quien.x, l.z - quien.z) < 1.7) { l.prendida = 1; const n = r.prendidas(); [440, 554, 659].forEach((f, i) => sonido?.nota(f * (1 + n * .06), { nivel: .16, retraso: i * .07 })); avisar(n < P.luces ? `Luz ${n} de ${P.luces}` : 'Todas prendidas'); }
    if (r.prendidas() === P.luces) r.resultado = 'gana'; else if (r.tiempo <= 0) r.resultado = 'pierde';
  };
  r.prendidas = () => luces.reduce((n, l) => n + l.prendida, 0);
  r.cuadro = (dt, alfa) => { const k = a => antes[a] + (quien[a] - antes[a]) * alfa; muneco.raiz.position.set(k('x'), k('y'), k('z')); muneco.raiz.rotation.y += Math.atan2(Math.sin(quien.rumbo - muneco.raiz.rotation.y), Math.cos(quien.rumbo - muneco.raiz.rotation.y)) * (1 - Math.exp(-14 * dt)); muneco.cuadro(dt, { velocidad: Math.hypot(quien.vx, quien.vz), aire: !quien.enSuelo, subiendo: quien.vy });
    for (const l of luces) { l.brillo += (l.prendida - l.brillo) * (1 - Math.exp(-6 * dt)); l.llama.material.emissiveIntensity = l.brillo * 7; } };
  r.estado = () => ({ x: +quien.x.toFixed(3), y: +quien.y.toFixed(3), z: +quien.z.toFixed(3), enSuelo: quien.enSuelo, tiempo: +r.tiempo.toFixed(2), luces: r.prendidas(), camara: +r.camara.toFixed(3), resultado: r.resultado, metas: luces.filter(l => !l.prendida).map(l => [+l.x.toFixed(1), +l.z.toFixed(1)]) });
  r.desmontar = () => { muneco.desmontar(); for (const l of luces) l.llama.geometry.dispose(), l.llama.material.dispose(); poste.dispose(); grupo.removeFromParent(); };
  return r;
}
