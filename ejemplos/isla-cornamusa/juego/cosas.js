// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-04c90385
// cosas.js: lo que la tormenta se llevó de Bajamar y sigue flotando. De lejos es un brillo; solo con el farol prendido se
// alcanza a rescatar. Cada partida saca cinco lugares con su semilla: uno en mar abierto, dos entre piedras y dos adentro.
import * as THREE from 'three';
import { clamp, random } from './motor/mate.js';
import { desmontar } from './motor/mundo.js';
import { crearFlotador } from './motor/agua.js';
import { caja, fundir, mover } from './motor/modelar.js';
import { PARAMETROS as P } from './parametros.js';

const LUGARES = [
  { cuantas: 1, sitios: [[-34, -236], [52, -240], [4, -150]] },
  { cuantas: 2, sitios: [[-12, -203], [32, -128], [-28, -162], [22, -109]] },
  { cuantas: 2, sitios: [[29, 20], [-21, 20], [-30, -50], [34, -44]] },
];
const QUE_SON = ['Una taza azul, entera.', 'Un reloj parado a las seis.', 'Un zapato muy chico.', 'La llave de una casa.', 'Un acordeón que aún respira.'];
export const TOTAL = 5;

export function crearCosas(mundo, { agua, semilla, pintado, rescatadas = [] }) {
  const z = random(semilla * 31 + 7), grupo = new THREE.Group(), lista = []; mundo.scene.add(grupo);
  for (const { cuantas, sitios } of LUGARES) { const quedan = [...sitios]; for (let i = 0; i < cuantas; i++) lista.push(quedan.splice(Math.floor(z() * quedan.length), 1)[0]); }
  const forma = fundir([mover(caja(1.1, .5, .8, '#8a6a48', { variar: .3 }), 0, 0, 0), mover(caja(1.16, .1, .16, '#4a3a2c'), 0, .1, .2), mover(caja(1.16, .1, .16, '#4a3a2c'), 0, .1, -.2)]), chispa = new THREE.SphereGeometry(.07, 10, 8); forma.scale(1.7, 1.7, 1.7);
  const cinta = document.createElement('canvas'); cinta.width = cinta.height = 64; const k = cinta.getContext('2d'), gr = k.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,246,220,1)'); gr.addColorStop(.18, 'rgba(255,232,180,.5)'); gr.addColorStop(1, 'rgba(255,220,150,0)'); k.fillStyle = gr; k.fillRect(0, 0, 64, 64); const mapa = new THREE.CanvasTexture(cinta);
  const cosas = lista.map(([x, zz], id) => {
    const raiz = new THREE.Group(), madera = new THREE.Mesh(forma, pintado), brillo = mundo.material(new THREE.MeshStandardMaterial({ color: '#e8dcc0', emissive: '#fff0c8', emissiveIntensity: 1 })), luz = new THREE.Mesh(chispa, brillo);
    madera.castShadow = true; luz.position.y = .62; const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: mapa, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); halo.position.y = 1.05; halo.renderOrder = 200; raiz.add(madera, luz, halo); const flota = crearFlotador(agua, { largo: 1.1, ancho: .8, hundido: -.16, pesado: .6 }); flota.poner(x, zz);
    const c = { id, x, z: zz, raiz, brillo, halo, flota, y: 0, cabeceo: 0, balanceo: 0, vista: 0, rescatada: rescatadas.includes(id) }; raiz.visible = !c.rescatada; grupo.add(raiz); return c;
  });
  return {
    lista: cosas, get cuantas() { return cosas.filter(c => c.rescatada).length; }, get rescatadas() { return cosas.filter(c => c.rescatada).map(c => c.id); },
    /** Reglas: devuelve { visto } o { rescatada, que } cuando pasa algo. */
    paso(h, q, farol) {
      let pasa = null;
      for (const c of cosas) { if (c.rescatada) continue; Object.assign(c, c.flota.paso(c.x, c.z, .4, h)); const d = Math.hypot(c.x - q.x, c.z - q.z);
        if (d < P.cosas.brillo && !c.avisada) { c.avisada = true; pasa ??= { visto: c }; }
        if (farol && d < P.cosas.alcance) { c.rescatada = true; pasa = { rescatada: c, que: QUE_SON[(c.id + semilla) % TOTAL] }; } }
      return pasa;
    },
    cuadro(dt, q, farol) { const t = mundo.uniforms.uTime.value; for (const c of cosas) { c.raiz.visible = !c.rescatada; if (c.rescatada) continue; c.raiz.position.set(c.x, c.y + .1, c.z); c.raiz.rotation.set(c.cabeceo, .4 + c.id, c.balanceo); const cerca = clamp(1.4 - Math.hypot(c.x - q.x, c.z - q.z) / P.cosas.brillo); c.vista += ((farol ? 9 : 2.2) * cerca - c.vista) * (1 - Math.exp(-dt * 5)); c.brillo.emissiveIntensity = c.vista * (.75 + .25 * Math.sin(t * 2.2 + c.id)); c.halo.material.opacity = Math.min(.95, .5 + c.vista * .06); c.halo.scale.setScalar((2.6 + c.vista * .3) * (.9 + .1 * Math.sin(t * 2.2 + c.id))); } },
    desmontar() { for (const c of cosas) { c.brillo.dispose(); c.halo.material.dispose(); } mapa.dispose(); desmontar(grupo); },
  };
}
