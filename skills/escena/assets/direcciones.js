// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// direcciones.js: tres miniescenas del MISMO lugar con distinta luz, color y forma, para que la persona elija mirando.
// Cópialo con direcciones.html a juego/, reescribe DIRECCIONES con la idea de la persona y bórralos al elegir.
import * as THREE from 'three';
import { crearMundo } from './motor/mundo.js';
import { crearTerreno, materialSuelo } from './motor/terreno.js';
import { crearPersonaje } from './motor/personaje.js';
import { arbol, caja, cilindro, fundir, materialPintado, mover, pino, repartir, roca, sembrar, torno, tubo } from './motor/modelar.js';
import { clamp, fbm, noise, smooth } from './motor/mate.js';

// Una dirección es una decisión completa: hora, colores, forma que manda y qué NO lleva. Que las tres se distingan
// hasta en una foto chiquita y en grises; si dos se parecen, cambia la hora o la forma, no solo el color.
export const DIRECCIONES = [
  { id: 'cobre', nombre: 'Valle de cobre', frase: 'Tarde seca, sombras largas y piedra alta. Se siente a viaje.', forma: 'agujas', ropa: '#46b9bd', acento: '#ffc14d',
    paleta: { sun: [-.62, .2, .76], sunColor: [1, .60, .32], power: 7.4, zenith: [.07, .17, .33], horizon: [.70, .40, .24], glow: [1.1, .45, .14], ground: [.32, .18, .11], haze: .0011, hazeHeight: 90, exposure: .74, shade: [.88, .97, 1.12], stars: 0, clouds: .8 },
    suelo: { base: [.62, .34, .19], shade: [.42, .20, .12], ripples: .3, glint: .2, roca: [.40, .22, .15] } },
  { id: 'helada', nombre: 'Mañana helada', frase: 'Luz pálida, bosque oscuro y nieve. Se siente a silencio.', forma: 'pinos', ropa: '#c8412f', acento: '#ff9a4a',
    paleta: { sun: [.72, .24, .65], sunColor: [1, .84, .70], power: 5.2, zenith: [.20, .33, .52], horizon: [.70, .78, .86], glow: [.75, .55, .42], ground: [.42, .47, .54], haze: .0034, hazeHeight: 70, exposure: .70, shade: [.90, .97, 1.10], stars: 0, clouds: 1.15 },
    suelo: { base: [.80, .84, .90], shade: [.62, .70, .82], ripples: .2, glint: 1.2, roca: [.20, .22, .26] } },
  { id: 'cuento', nombre: 'Colinas de cuento', frase: 'Todo redondo, sol alto y colores claros. Se siente a juego.', forma: 'redonda', ropa: '#e2543d', acento: '#ffe27a',
    paleta: { sun: [-.45, .62, .64], sunColor: [1, .93, .78], power: 8.2, zenith: [.13, .42, .72], horizon: [.66, .84, .86], glow: [.5, .45, .3], ground: [.30, .38, .22], haze: .0009, hazeHeight: 160, exposure: .60, shade: [.95, 1, 1.05], stars: 0, clouds: 1 },
    suelo: { base: [.24, .42, .13], shade: [.17, .33, .11], ripples: 0, grain: .2, glint: 0 } },
];

/** El mismo encuadre para todas: alguien de espaldas en un tercio, el destino lejos en el otro, algo cerca que da escala. */
export function crearMiniescena(mundo, d) {
  const redonda = d.forma === 'redonda', altura = (x, z) => { const cerca = smooth(10, 34, Math.hypot(x, z)), lejos = smooth(30, 160, Math.hypot(x, z)); return redonda ? cerca * (Math.sin(x * .045 + 1) * Math.cos(z * .038) * 5 + 3) + lejos * noise(x * .012, z * .012) * 26 : cerca * (fbm(x * .03 + 5, z * .03, 4) - .45) * 12 + lejos * Math.max(0, fbm(x * .008 + 2, z * .008 + 7, 4) - .42) * (d.forma === 'agujas' ? 120 : 90); };
  const suelo = crearTerreno(mundo, { altura, mat: materialSuelo(mundo, d.suelo), size: 2048 }), mat = materialPintado(mundo), pon = (geo, x, z, y = 0, giro = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, altura(x, z) + y, z); m.rotation.y = giro; m.castShadow = m.receiveShadow = true; mundo.scene.add(m); return m; };
  const lugares = (n, r0, r1, separa, s) => repartir({ cuantos: n, radio: r1, separa, semilla: s, altura, acepta: (x, z) => Math.hypot(x, z) > r0 && !(z > 0 && Math.abs(x - z * .18) < 5 + z * .06) }); // deja libre el camino al destino
  const luz = mundo.material(new THREE.MeshStandardMaterial({ color: '#30353a', emissive: d.acento, emissiveIntensity: 6, roughness: .4 })), brilla = (geo, x, y, z) => { const m = new THREE.Mesh(geo, luz); m.position.set(x, y, z); mundo.scene.add(m); return m; };
  const HX = 17, HZ = 95, HY = altura(HX, HZ); // el destino: la única forma de su tamaño, con el acento arriba
  if (d.forma === 'agujas') {
    const aguja = (s, h, r) => { const g = new THREE.CylinderGeometry(r * .45, r, h, 14, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / h + .5, a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + (noise(y * 9 + s, a * .8 + s) - .5) * .5 + (Math.floor(y * 6) % 2 ? .1 : -.05); p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); } g.computeVertexNormals(); return mover(pintarRoca(g, s), 0, h / 2 - 1); };
    pon(aguja(3, 31, 7), HX, HZ); pon(aguja(8, 19, 4.4), HX - 15, HZ + 12); pon(aguja(5, 13, 3), -12, 24); pon(aguja(6, 9, 2.4), 15, 22); brilla(new THREE.SphereGeometry(1.3, 20, 14), HX, HY + 31.3, HZ);
    sembrar(mundo, roca({ semilla: 4, color: '#8a5236' }), mat, lugares(34, 6, 60, 3, 4));
  } else if (d.forma === 'pinos') {
    for (const s of [1, 2]) sembrar(mundo, pino({ semilla: s, alto: 9, hoja: '#24453a' }), mat, lugares(120, 11, 120, 3.4, s + 10));
    const torre = fundir([torno([[0, 0], [4, 0], [3.2, 3], [2.6, 20], [3.4, 21], [3.4, 24], [0, 24]], '#4d5158', { lados: 10 }), mover(new THREE.ConeGeometry(4.2, 7, 10).toNonIndexed(), 0, 27.4)].map((g, i) => i ? pintarRoca(g, 2, '#7c2f28') : g)); pon(torre, HX, HZ, -1); brilla(caja(2.4, 1.6, .4, '#ffffff'), HX, HY + 21.6, HZ - 3.2);
    sembrar(mundo, roca({ semilla: 9, color: '#565c66' }), mat, lugares(16, 6, 50, 4, 9));
  } else {
    sembrar(mundo, arbol({ semilla: 7, alto: 6, copa: '#5f9a3c' }), mat, lugares(60, 12, 110, 6, 7)); const casa = fundir([torno([[0, 0], [5.4, 0], [5.8, 4], [5, 9], [0, 9]], '#efe3c6'), torno([[7.4, 8.4], [6.6, 11], [3.6, 15], [0, 17]], '#d8573f')]); pon(casa, HX, HZ, -.6).scale.setScalar(1.5); brilla(new THREE.SphereGeometry(1.5, 18, 12), HX - 1, HY + 8, HZ - 8);
    sembrar(mundo, roca({ semilla: 3, color: '#b9b39c', aplastar: .6 }), mat, lugares(14, 6, 40, 5, 3)); pon(tubo([[-3.2, -.5, 0], [-2, 2.6, 0], [1.6, 3, 0], [3, -.5, 0]], .5, .4, '#9b7a55'), -7, 13, 0, -.5);
  }
  const quien = crearPersonaje(mundo, { ropa: d.ropa, cabeza: redonda ? 1.7 : 1.15, ancho: redonda ? 1.2 : 1 }); quien.raiz.position.set(-1.7, altura(-1.7, 0), 0); quien.raiz.rotation.y = .18; let t = 0;
  return { suelo, cuadro(dt) { t += dt; quien.cuadro(dt, { velocidad: 1.1 }); const c = mundo.camera; c.fov = c.aspect < 1 ? 62 : 46; c.updateProjectionMatrix(); c.position.set(-.2 + Math.sin(t * .12) * .25, altura(0, -7.5) + 1.7, -7.5); c.lookAt(c.aspect < 1 ? -.6 : 2.2, 3.6, 20); suelo.update(0, 0); mundo.sombraEn({ x: 0, y: 0, z: 8 }); } };
}
function pintarRoca(g, s, color = '#9a5a3b') { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); const n = g.attributes.position.count, c = new THREE.Color(color), t = new Float32Array(n * 4), p = g.attributes.position; for (let i = 0; i < n; i++) { const k = .8 + .4 * noise(p.getY(i) * .55 + s, 3); t.set([Math.sqrt(c.r * k), Math.sqrt(c.g * k), Math.sqrt(c.b * k), 1], i * 4); } g.setAttribute('tone', new THREE.BufferAttribute(t, 4)); g.deleteAttribute('uv'); return g; }

// ---------- la página para elegir ----------
const cual = clamp(Number(new URLSearchParams(location.search).get('d')) || 1, 1, DIRECCIONES.length) - 1, d = DIRECCIONES[cual], mundo = crearMundo(document.getElementById('vista'), { palette: d.paleta }), escena = crearMiniescena(mundo, d);
document.getElementById('nombre').textContent = d.nombre; document.getElementById('frase').textContent = d.frase;
document.getElementById('opciones').append(...DIRECCIONES.map((o, i) => { const a = document.createElement('a'); a.href = `?d=${i + 1}`; a.textContent = `${i + 1}. ${o.nombre}`; if (i === cual) a.setAttribute('aria-current', 'true'); return a; }));
mundo.correr({ cuadro: escena.cuadro, estado: () => ({ pantalla: 'titulo', resultado: null, direccion: d.id }) });
do { escena.suelo.update(0, 0, 50); await new Promise(r => setTimeout(r)); } while (escena.suelo.busy);
document.getElementById('carga').remove();
