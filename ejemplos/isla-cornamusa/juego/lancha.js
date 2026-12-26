// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-04c90385
// lancha.js: la Terca. Flota con la misma ola que se dibuja, tarda en frenar, choca con piedra y carga un farol.
import * as THREE from 'three';
import { clamp, damp } from './motor/mate.js';
import { desmontar } from './motor/mundo.js';
import { crearFlotador } from './motor/agua.js';
import { materialGastado } from './motor/acabados.js';
import { figura } from './gente.js';
import { caja, cilindro, fundir, materialPintado, mover, pintar, torno, tubo } from './motor/modelar.js';

export function casco(largo = 6.4, ancho = 2.4, alto = 1.25, color = '#a33f2f') { const g = new THREE.BoxGeometry(ancho, alto, largo, 6, 4, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = clamp(p.getZ(i) / (largo / 2), -1, 1), h = clamp((p.getY(i) + alto / 2) / alto), punta = k > 0 ? 1 - .95 * k ** 2.4 : 1 - .12 * k * k; p.setX(i, p.getX(i) * punta * (.42 + .58 * Math.sqrt(h))); p.setY(i, p.getY(i) + (k > 0 ? k ** 3 * .7 : k * k * .12) * h); } g.computeVertexNormals(); return pintar(g, color, { sombra: .55 }); }

export function crearLancha(mundo, { agua, altura, ajustes: A, pintado }) {
  const pintura = materialGastado(mundo, { desgaste: .45, escala: 2.1, tablas: .21, linea: -.33 }), flota = crearFlotador(agua, { largo: 5.8, ancho: 2.2, hundido: .02, pesado: 1.35 }), raiz = new THREE.Group(); raiz.rotation.order = 'YXZ';
  // Cubierta de duelas, borda, cabina con marco y techo, motor, defensas de llanta y cabos: lo chico le da la escala.
  const duelas = Array.from({ length: 9 }, (_, i) => mover(caja(.185, .06, 4.7 - Math.abs(i - 4) * .12, i % 2 ? '#75593b' : '#6a5136', { variar: .25 }), (i - 4) * .195, .665, -.75)), poste = (x, z) => mover(caja(.09, 1.25, .09, '#b9b19c'), x, 1.24, z), candelero = (x, z) => mover(cilindro(.02, .02, .55, '#4a4f50', { lados: 6 }), x, .98, z);
  const cabina = [mover(caja(1.5, .62, .07, '#b9b19c'), 0, .92, 1.68), mover(caja(.07, .62, 1.45, '#b9b19c'), .74, .92, .98), mover(caja(.07, .62, 1.45, '#b9b19c'), -.74, .92, .98), poste(.72, 1.66), poste(-.72, 1.66), poste(.72, .28), poste(-.72, .28), poste(0, 1.68), mover(caja(1.38, .56, .03, '#0d1418'), 0, 1.52, 1.66), mover(caja(.03, .56, 1.3, '#0d1418'), .73, 1.52, .98), mover(caja(.03, .56, 1.3, '#0d1418'), -.73, 1.52, .98), mover(caja(1.78, .07, 1.9, '#31474f'), 0, 1.89, .95), mover(caja(1.6, .07, 1.7, '#2a3d44'), 0, 1.95, .95), mover(caja(1.1, .5, .3, '#8c8370'), 0, .86, .42)];
  const llanta = (x, z) => { const g = new THREE.TorusGeometry(.24, .085, 10, 22); return mover(pintar(g, '#191a19', { variar: .2 }), x, .18, z, 0, Math.PI / 2); }, rollo = Array.from({ length: 4 }, (_, i) => mover(pintar(new THREE.TorusGeometry(.24 - i * .015, .032, 6, 24), '#8f7f5c', { variar: .25 }), -.55, .63 + i * .055, -1.9, Math.PI / 2));
  const piezas = [casco(6.4, 2.4, 1.25, '#7d2b1f'), mover(casco(6.55, 2.52, .16, '#b7ad95'), 0, .60, 0), mover(casco(6.46, 2.44, .07, '#c8bfa6'), 0, .12, 0), ...duelas, ...cabina, ...rollo, ...[-1, 1].flatMap(l => [llanta(l * 1.17, -1.5), llanta(l * 1.2, .1), ...[-2.5, -1.7, -.9].map(z => candelero(l * 1.0, z)), tubo([[l * 1.0, 1.24, -2.6], [l * 1.0, 1.2, -1.7], [l * 1.0, 1.24, -.8]], .014, .014, '#8f7f5c', { lados: 5 })]),
    tubo([[0, 1.9, .3], [0, 3, .32], [0, 3.9, .75]], .055, .038, '#3b3026'), tubo([[0, 3.85, .72], [0, 3.95, 1.2], [0, 3.85, 1.55]], .028, .022, '#3b3026'), tubo([[0, 3.6, .6], [.02, 2.2, -1.2], [0, .95, -3]], .011, .011, '#3a3a36', { lados: 5 }), tubo([[0, 3.6, .6], [0, 2.4, 1.9], [0, 1.15, 2.95]], .011, .011, '#3a3a36', { lados: 5 }),
    mover(caja(.46, .5, .42, '#23282a'), 0, 1.02, -3.32), mover(caja(.4, .16, .36, '#3a4144'), 0, 1.34, -3.32), mover(caja(.16, .9, .2, '#1b1f20'), 0, .4, -3.36), tubo([[0, 1.15, -3.1], [.1, 1.2, -2.7], [.12, 1.18, -2.45]], .03, .025, '#1b1f20', { lados: 7 }), mover(torno([[.3, .06], [.40, .1], [.40, .22], [.3, .26]], '#a8402a'), -.80, 1.25, .75, 0, 0, Math.PI / 2)];
  const madera = new THREE.Mesh(fundir(piezas), pintura); madera.castShadow = madera.receiveShadow = true; raiz.add(madera);
  const barril = new THREE.Mesh(cilindro(.38, .38, .85, '#b57a3c', { variar: .25 }), pintado); barril.position.set(.42, 1.12, -1.15); barril.castShadow = true; raiz.add(barril);
  const quien = new THREE.Mesh(figura({ abrigo: '#26465a', gorro: '#1f3a4c', semilla: 4, capucha: true, manos: [[-.17, 1.04, .42], [.2, 1.04, .42]] }), pintado); quien.position.set(-.05, .69, -.35); quien.castShadow = quien.receiveShadow = true; raiz.add(quien);
  // El farol: vidrio, luz real y un halo chico
  const vidrio = new THREE.MeshStandardMaterial({ color: '#6b6352', emissive: '#ffe3a3', emissiveIntensity: 0, roughness: .3 }), farol = new THREE.Group(); farol.position.set(0, 3.5, 1.52); const bola = new THREE.Mesh(new THREE.SphereGeometry(.17, 14, 10), mundo.material(vidrio)), jaula = new THREE.Mesh(fundir([mover(cilindro(.13, .2, .12, '#2c3236', { lados: 10 }), 0, .22, 0), mover(cilindro(.17, .17, .08, '#2c3236', { lados: 10 }), 0, -.2, 0)]), pintado); farol.add(bola, jaula); raiz.add(farol);
  const luz = new THREE.PointLight('#ffdf9e', 0, 60, 1.7); luz.position.set(0, 5.2, 4.6); raiz.add(luz);
  const cinta = document.createElement('canvas'); cinta.width = cinta.height = 64; const c = cinta.getContext('2d'), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(.25, 'rgba(255,225,160,.45)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); const mapa = new THREE.CanvasTexture(cinta), halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: mapa, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); halo.scale.setScalar(2.6); halo.renderOrder = 212; farol.add(halo);
  mundo.scene.add(raiz);
  const b = { x: 0, y: 0, z: 0, rumbo: 0, v: 0, vx: 0, vz: 0, encallado: false, evento: null, golpe: 0, raiz, luz, farol, barril, brillo: 0, timon: 0 }; let f = { y: 0, cabeceo: 0, balanceo: 0 }, a = null, sacude = 0; const foto = () => ({ x: b.x, y: b.y, z: b.z, r: b.rumbo, c: f.cabeceo, l: f.balanceo });
  b.poner = (x, z, rumbo = 0) => { Object.assign(b, { x, z, rumbo, v: 0, vx: 0, vz: 0, encallado: false, timon: 0 }); flota.poner(x, z); b.y = f.y = agua.altura(x, z); a = foto(); };
  /** Deja en b.evento 'choca' (con b.golpe = rapidez), 'cae' (de una ola) o null. */
  b.paso = (h, e, viento) => { a = foto(); b.evento = null; b.timon = damp(b.timon, e.x, 3.2, h); b.v = damp(b.v, e.y > 0 ? e.y * A.rapidez : e.y * A.atras, A.empuje, h); b.rumbo -= b.timon * A.giro * clamp(Math.abs(b.v) / 3.2, .2, 1) * (b.v < -.3 ? -1 : 1) * h;
    const s = Math.sin(b.rumbo), k = Math.cos(b.rumbo); b.vx = s * b.v + viento[0] * A.deriva; b.vz = k * b.v + viento[1] * A.deriva; const nx = b.x + b.vx * h, nz = b.z + b.vz * h, seco = -A.calado, lado = b.v < -.1 ? -1 : 1; let toca = false; for (const [q, w] of [[2.9 * lado, 0], [1, 1.1], [1, -1.1], [-2, 0]]) if (altura(nx + s * q + k * w, nz + k * q - s * w) > seco) { toca = true; break; }
    if (toca) { const fuerza = Math.abs(b.v); if (!b.encallado) { b.evento = 'choca'; b.golpe = fuerza; } b.v *= -.35; const e0 = altura(b.x, b.z), gx = altura(b.x + 1, b.z) - e0, gz = altura(b.x, b.z + 1) - e0, l = Math.hypot(gx, gz) || 1; const rx = b.x - gx / l * 1.4 * h, rz = b.z - gz / l * 1.4 * h; b.x = rx; b.z = rz; } else { b.x = nx; b.z = nz; } b.encallado = toca;
    f = flota.paso(b.x, b.z, b.rumbo, h); b.y = f.y; if (f.golpe > .12) b.evento ??= 'cae'; };
  b.sacudida = () => { sacude = 1; };
  b.cuadro = (dt, alfa, prendido) => { const q = z => a[z] + ({ x: b.x, y: b.y, z: b.z, r: b.rumbo, c: f.cabeceo, l: f.balanceo }[z] - a[z]) * alfa; sacude = Math.max(0, sacude - dt * 2); raiz.position.set(q('x'), q('y'), q('z')); raiz.rotation.set(q('c') - clamp(b.v / A.rapidez) * .05, q('r'), q('l') - b.timon * .13 * clamp(b.v / A.rapidez) + Math.sin(sacude * 22) * .12 * sacude);
    b.brillo += ((prendido ? 1 : 0) - b.brillo) * (1 - Math.exp(-dt * 9)); const t = mundo.uniforms.uTime.value, pulso = b.brillo * (1 + Math.sin(t * 9) * .03 + Math.sin(t * 23) * .02); vidrio.emissiveIntensity = pulso * 9; luz.intensity = pulso * 95; halo.material.opacity = pulso * .85; halo.visible = b.brillo > .02; farol.rotation.z = -raiz.rotation.z * .8 + Math.sin(t * 2.1) * .06; farol.rotation.x = -raiz.rotation.x * .8; quien.rotation.set(-raiz.rotation.x * .75, -b.timon * .25, -raiz.rotation.z * .75); };
  b.desmontar = () => { pintura.dispose(); vidrio.dispose(); mapa.dispose(); halo.material.dispose(); luz.dispose(); desmontar(raiz); };
  return b;
}
