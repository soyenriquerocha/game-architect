// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-04c90385
// lugar.js: la isla Cornamusa. Lo que no cambia entre partidas: piedra, mar, faro, pueblo hundido, muelle y vegetación.
import * as THREE from 'three';
import { clamp, fbm, lerp, random, smooth } from './motor/mate.js';
import { crearTerreno } from './motor/terreno.js';
import { crearEstelaMar, materialCosta, materialGastado, materialRoca, penasco } from './motor/acabados.js';
import { crearAgua } from './motor/agua.js';
import { CLIMAS, crearClima } from './motor/clima.js';
import { caja, cilindro, crearPasto, fundir, materialPintado, mover, palmera, pintar, repartir, sembrar, torno, tubo } from './motor/modelar.js';

// La cornamusa: una herradura de piedra abierta al sur. [x, z, altura de la cresta]
const HERRADURA = [[-48, -80, 8], [-72, -34, 17], [-64, 26, 15], [-34, 72, 20], [0, 92, 25], [34, 72, 20], [64, 26, 15], [72, -34, 17], [48, -80, 8]];
const PIEDRAS = [[38, -178, 9], [-10, -186, 9], [-44, -152, 12], [14, -128, 9], [-58, -212, 10], [70, -222, 12], [52, -124, 10], [-24, -108, 7], [96, -160, 11], [-100, -170, 13]];
// Pares de boyas rojas: [x, z, rumbo del paso, medio ancho]
export const PASOS = [[14, -182, 0, 10], [-15, -140, 0, 10], [0, -86, 0, 12]];
export const SITIOS = { faro: [0, 92], muelle: [5, 47], losa: [44, -22], ulme: [30, -46], parpadeo: [-44, -20], bajamar: [-14, 14], boca: [0, -92], ultima: [-8, -292], inicio: [26, -268] };

export function altura(x, z) {
  // Mar abierto: fondo parejo, sin gastar ruido. Se junta con el resto entre 110 y 140 m.
  const afuera = Math.hypot(x, z - 6), suave = smooth(140, 110, afuera); if (!suave && !PIEDRAS.some(([a, b, r]) => Math.hypot(x - a, z - b) < r * 2)) return -17;
  const n = (fbm(x * .035 + 5, z * .035 + 8, 4) - .47) * 2; let mejor = 1e9, cresta = 0;
  for (let i = 0; i < HERRADURA.length - 1; i++) { const a = HERRADURA[i], b = HERRADURA[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], k = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k); if (d < mejor) { mejor = d; cresta = lerp(a[2], b[2], k); } }
  const fondo = lerp(-17, -5.6, smooth(74, 48, afuera)) + n * 1.4 * suave;
  let y = lerp(fondo, cresta + n * 9, Math.pow(smooth(31, 5, mejor + n * 9), 1.25));
  // el umbral de la boca: piedra a flor de agua con un solo canal hondo al centro
  const umbral = smooth(11, 4, Math.abs(z + 86)) * smooth(52, 44, Math.abs(x)) * smooth(14, 19, Math.abs(x)); y = Math.max(y, lerp(-17, -.1 + n * 3.6, umbral));
  for (const [px, pz, r] of PIEDRAS) { const d = Math.hypot(x - px, z - pz); if (d < r * 2) y = Math.max(y, lerp(-17, 4.2 + n * 4, Math.pow(smooth(r * 1.7, r * .1, d + n * 2.5), 1.3))); }
  // Repisas y cortes de la roca. Solo arriba del agua: abajo cambiaría dónde pega la lancha.
  if (y > 1) { const k = smooth(1, 3.5, y), e = 2.7, t = (y + (fbm(x * .06, z * .06 + 40, 2) - .5) * 5) / e, f = t - Math.floor(t); y += k * ((smooth(.12, .62, f) - f) * e * .8 + (.5 - Math.abs(fbm(x * .11 + 20, z * .11, 3) - .5) * 5) * 1.1 + (fbm(x * .42, z * .42 + 9, 3) - .5) * 1.5); }
  return y;
}

// La luz de Cornamusa: sol bajo y de lado que se cuela bajo un techo de nubes. Fijo en todos los climas, porque el sol no brinca.
const SOL = [-.80, .30, .42];
const LUZ = {
  viento: { sun: SOL, sunColor: [1, .84, .66], power: 5.4, zenith: [.105, .145, .185], horizon: [.42, .46, .48], glow: [.46, .34, .20], ground: [.10, .11, .11], haze: .00125, hazeHeight: 170, exposure: .92, shade: [.93, 1, 1.07], stars: 0, clouds: 1.75 },
  lluvia: { sun: SOL, sunColor: [.86, .86, .82], power: 3.8, zenith: [.095, .122, .146], horizon: [.34, .375, .385], glow: [.17, .15, .11], ground: [.08, .09, .09], haze: .0022, hazeHeight: 190, exposure: 1.18, shade: [.92, 1, 1.06], stars: 0, clouds: 1.9 },
  tormenta: { sun: SOL, sunColor: [.72, .82, .92], power: 2.5, zenith: [.046, .063, .078], horizon: [.150, .182, .195], glow: [.05, .055, .055], ground: [.05, .06, .062], haze: .0032, hazeHeight: 210, exposure: 1.6, shade: [.90, 1, 1.05], stars: 0, clouds: 2 },
  calma: { sun: SOL, sunColor: [1, .64, .42], power: 7.6, zenith: [.12, .19, .36], horizon: [.80, .53, .44], glow: [1.15, .52, .27], ground: [.2, .17, .18], haze: .0008, hazeHeight: 120, exposure: .84, shade: [.92, .96, 1.09], stars: 0, clouds: .75 },
};
export const PALETA_INICIAL = LUZ.viento;

/** Casa de Bajamar: muros, techo de dos aguas y ventanas aparte (se prenden al final). */
function casa(techo) {
  const t = new THREE.CylinderGeometry(2.9, 2.9, 5.6, 3, 1).toNonIndexed(); mover(t, 0, 0, 0, Math.PI / 2, 0, 0); t.scale(1, .62, 1); mover(t, 0, 0, 0, 0, 0, 0); t.computeVertexNormals();
  return fundir([mover(caja(4, 2.6, 5, '#8d8674'), 0, 1.3, 0), mover(pintar(t, techo, { variar: .3 }), 0, 3.1, 0), mover(caja(.6, 1.6, .6, '#8b7f70'), 1.1, 4.2, 1.2), mover(caja(.9, 1.7, .1, '#5b4636'), 0, .85, 2.52)]);
}

export function crearLugar(mundo) {
  const suelo = crearTerreno(mundo, { altura, mat: materialCosta(mundo, { playa: [0, 4, 66], desde: 6.5 }), size: 2048, leaf: 32, cells: 44, detail: 1.7, techo: 42 }), estela = crearEstelaMar(mundo);
  const agua = crearAgua(mundo, { fuerza: .8, claridad: 6, color: [.028, .135, .125], hondo: [.007, .030, .038], estela, suelo: { altura, centro: [0, -60], ancho: 520 } });
  const lugar = { suelo, agua, estela, sonido: null, altura };
  const climas = { calma: { ...CLIMAS.calma, paleta: LUZ.calma, olas: .35 }, viento: { ...CLIMAS.viento, paleta: LUZ.viento, olas: .85 }, lluvia: { ...CLIMAS.lluvia, paleta: LUZ.lluvia, olas: .95 }, tormenta: { ...CLIMAS.tormenta, paleta: LUZ.tormenta, olas: 1.15 } };
  lugar.clima = crearClima(mundo, { agua, climas, inicial: 'viento', alTrueno: (d, c) => lugar.sonido?.trueno(d, c) });
  const pintado = materialGastado(mundo, { desgaste: .55, linea: -.2 }), piedra = materialRoca(mundo), encalado = materialGastado(mundo, { desgaste: .5, escala: .32 }), hundido = materialGastado(mundo, { desgaste: .85, escala: .6, linea: 3.4 }), hojas = materialPintado(mundo, { viento: .022, aspereza: .6 }); Object.assign(lugar, { pintado, hojas });
  const plano = (x, z) => Math.abs(altura(x + 1.5, z) - altura(x - 1.5, z)) + Math.abs(altura(x, z + 1.5) - altura(x, z - 1.5)) < 2.4, lejosFaro = (x, z) => Math.hypot(x, z - 92) > 13;
  // ---- vegetación y piedras sueltas ----
  const palmas = repartir({ cuantos: 46, centro: [0, 10], radio: 98, separa: 5, semilla: 5, altura, acepta: (x, z) => { const y = altura(x, z); return y > 2 && y < 15 && plano(x, z) && lejosFaro(x, z); } });
  sembrar(mundo, palmera({ semilla: 2, alto: 6.5, hoja: '#2c4427' }), hojas, palmas.filter((_, i) => i % 2)); sembrar(mundo, palmera({ semilla: 9, alto: 5, hoja: '#3a4a26' }), hojas, palmas.filter((_, i) => !(i % 2)));
  const sueltas = repartir({ cuantos: 90, centro: [0, 0], radio: 108, separa: 3, semilla: 21, altura, acepta: (x, z) => { const y = altura(x, z); return y > -1.2 && y < 6; } }); sembrar(mundo, penasco({ semilla: 6, tam: 1.5, alto: .85, detalle: 7 }), piedra, sueltas.map(s => ({ ...s, tam: s.tam * 1.2, inclina: s.giro * .2 })));
  // Tres peñascos distintos en vez de uno copiado; cada uno crece desde su bajo de piedra.
  [21, 34, 55].forEach((k, q) => sembrar(mundo, penasco({ semilla: k, tam: 5.2, alto: 1.15 + q * .28, detalle: 17 }), piedra, PIEDRAS.map(([x, z, r], i) => ({ x, z, y: 1.2, giro: i * 1.7, tam: r / 10 })).filter((_, i) => i % 3 === q)));
  lugar.pasto = crearPasto(mundo, { altura, acepta: (x, z) => { const y = altura(x, z); return y > 5.4 && y < 26 && plano(x, z); }, color: '#343d1c', punta: '#7d7440', alcance: 34, porParcela: 300 });
  // ---- el faro ----
  const [fx, fz] = SITIOS.faro, fy = altura(fx, fz) - .6, faro = new THREE.Group(); faro.position.set(fx, fy, fz);
  const torre = fundir([torno([[4.4, -2], [4.4, .6], [3.5, .9], [3.1, 5], [2.75, 10], [2.5, 14.4], [3.5, 15], [3.5, 15.5], [0, 15.5]], '#c9c5b6', { variar: .16 }), ...[3.4, 8.6].map((y, i) => mover(cilindro(3.32 - i * .42, 3.2 - i * .42, 1.7, '#59646b'), 0, y, 0)), mover(torno([[2.3, 0], [1.9, .8], [.35, 2], [.12, 2.9], [0, 3]], '#3f4a52'), 0, 18.4, 0), ...Array.from({ length: 8 }, (_, i) => mover(cilindro(.07, .07, 3, '#39434a', { lados: 6 }), Math.cos(i * .785) * 1.95, 17, Math.sin(i * .785) * 1.95)), ...Array.from({ length: 14 }, (_, i) => mover(cilindro(.05, .05, 1.1, '#39434a', { lados: 5 }), Math.cos(i * .449) * 3.3, 16, Math.sin(i * .449) * 3.3)), mover(pintar(new THREE.TorusGeometry(3.3, .06, 6, 32), '#39434a'), 0, 16.55, 0, Math.PI / 2), mover(caja(1.3, 2.4, .4, '#6b4c35'), 0, 1.7, -3.55), mover(caja(5, 3, 4, '#c9c4b5'), 6, 1, 0), mover(caja(5.6, .5, 4.6, '#4b5961'), 6, 2.7, 0)]);
  const cuerpo = new THREE.Mesh(torre, encalado); cuerpo.castShadow = cuerpo.receiveShadow = true; faro.add(cuerpo);
  lugar.lente = new THREE.MeshStandardMaterial({ color: '#c9b98a', emissive: '#ffe9b8', emissiveIntensity: 0, roughness: .3 }); const cristal = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 2.3, 20), mundo.material(lugar.lente)); cristal.position.y = 17; faro.add(cristal);
  const persiana = new THREE.Mesh(cilindro(1.62, 1.62, 2.8, '#4a3b30', { lados: 18, variar: .4 }), pintado); persiana.position.y = 17; persiana.visible = false; faro.add(persiana); lugar.persiana = persiana;
  // El haz: dos conos suaves que giran. Se apagan cerca de la cámara para no lavar la imagen.
  lugar.uHaz = { value: 0 }; const cono = new THREE.CylinderGeometry(15, 1, 190, 28, 1, true); cono.rotateX(Math.PI / 2); cono.translate(0, 0, 95);
  const haz = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uHaz: lugar.uHaz }, vertexShader: 'varying vec3 vL,vN,vW; void main(){ vL=position; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform float uHaz; varying vec3 vL,vN,vW; void main(){ vec3 v=normalize(cameraPosition-vW); float b=pow(abs(dot(normalize(vN),v)),2.2), k=clamp(1.-vL.z/190.,0.,1.); gl_FragColor=vec4(vec3(1.,.9,.68)*b*k*k*uHaz*smoothstep(4.,40.,distance(cameraPosition,vW)),1.); }' });
  lugar.haz = new THREE.Group(); lugar.haz.position.y = 17; for (const g of [0, Math.PI]) { const m = new THREE.Mesh(cono, haz); m.rotation.set(.05, g, 0, 'YXZ'); m.renderOrder = 220; lugar.haz.add(m); } faro.add(lugar.haz); mundo.scene.add(faro);
  // ---- el muelle, con barriles contados ----
  const muelle = []; for (let i = 0; i < 9; i++) muelle.push(mover(caja(3.4, .16, 1.45, i % 2 ? '#8a7257' : '#7b664e', { variar: .3 }), 0, 1.5, i * 1.6)); for (const i of [0, 3, 6]) for (const l of [-1, 1]) muelle.push(mover(cilindro(.17, .17, 6.4, '#5d4c3b', { lados: 8 }), l * 1.6, -.6, i * 1.6)); for (const [x, z] of [[-1, 10], [-.2, 11.2], [1, 10.4], [1.1, 11.8]]) muelle.push(mover(cilindro(.5, .5, 1.15, '#a8713a', { variar: .25 }), x, 2.15, z)); muelle.push(mover(tubo([[-1.4, 1.7, .4], [-1, 1.75, 1], [-.6, 1.68, .5], [-1.1, 1.72, .1]], .07, .07, '#ece7d6'), 0, 0, 0));
  const embarcadero = new THREE.Mesh(fundir(muelle), pintado); embarcadero.position.set(5, .8, 52); embarcadero.castShadow = embarcadero.receiveShadow = true; mundo.scene.add(embarcadero);
  // ---- la ruina con la losa, en el cuerno sur ----
  const [lx, lz] = SITIOS.losa, ruina = new THREE.Group(), g = Math.atan2(-lx, -lz); ruina.position.set(lx + 11, Math.max(altura(lx + 11, lz), .2), lz); ruina.rotation.y = -Math.PI / 2;
  const sillares = fundir([mover(caja(1.3, 7, 1.3, '#8b8a82', { variar: .3 }), -3, 2.6, 0, 0, .1, .04), mover(caja(1.3, 5.2, 1.3, '#85847c', { variar: .3 }), 3, 1.7, 0, 0, -.1, -.07), mover(caja(5.4, 1, 1.4, '#8b8a82', { variar: .3 }), -1.3, 6.2, 0, 0, 0, -.12), mover(caja(9, 1.4, 4, '#74746d', { variar: .3 }), 0, -.9, 0)]);
  const arco = new THREE.Mesh(sillares, encalado); arco.castShadow = arco.receiveShadow = true; ruina.add(arco);
  const lienzo = document.createElement('canvas'); lienzo.width = lienzo.height = 512; const c = lienzo.getContext('2d'); lugar.losa = { lienzo, dibujar(limpia) { c.fillStyle = limpia ? '#7d8683' : '#c9cbc4'; c.fillRect(0, 0, 512, 512); const z = random(4); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${limpia ? '40,48,48' : '245,247,240'},${z() * .22})`; c.beginPath(); c.arc(z() * 512, z() * 512, 2 + z() * (limpia ? 5 : 16), 0, 7); c.fill(); }
    c.strokeStyle = c.fillStyle = limpia ? '#1d2828' : 'rgba(90,96,94,.28)'; c.lineWidth = 11; c.lineCap = c.lineJoin = 'round'; const L = f => { c.beginPath(); f(); c.stroke(); };
    L(() => { c.moveTo(50, 300); c.lineTo(190, 300); c.lineTo(160, 345); c.lineTo(80, 345); c.closePath(); c.moveTo(150, 300); c.lineTo(150, 225); }); c.beginPath(); c.arc(150, 205, 18, 0, 7); c.fill(); for (let i = 0; i < 6; i++) L(() => { const a = i * 1.05; c.moveTo(150 + Math.cos(a) * 28, 205 + Math.sin(a) * 28); c.lineTo(150 + Math.cos(a) * 42, 205 + Math.sin(a) * 42); });
    L(() => { c.arc(290, 175, 34, Math.PI * .8, Math.PI * 1.9); c.arc(345, 170, 42, Math.PI * 1.2, Math.PI * .3); c.lineTo(270, 208); c.closePath(); }); for (let i = 0; i < 4; i++) L(() => { c.moveTo(285 + i * 26, 235); c.lineTo(272 + i * 26, 280); });
    L(() => { for (const x of [370, 435]) { c.moveTo(x - 24, 390); c.lineTo(x - 24, 350); c.lineTo(x, 322); c.lineTo(x + 24, 350); c.lineTo(x + 24, 390); c.closePath(); } c.moveTo(40, 420); for (let i = 0; i < 9; i++) c.quadraticCurveTo(65 + i * 50, i % 2 ? 440 : 400, 90 + i * 50, 420); }); this.textura && (this.textura.needsUpdate = true); } };
  lugar.losa.dibujar(false); const tx = new THREE.CanvasTexture(lienzo); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; lugar.losa.textura = tx; const cara = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, .35), mundo.material(new THREE.MeshStandardMaterial({ map: tx, roughness: .85 }))); cara.position.set(0, 1.9, .55); cara.rotation.x = -.12; cara.castShadow = true; ruina.add(cara); mundo.scene.add(ruina);
  // ---- Bajamar: techos a ras de agua y ventanas que esperan ----
  const z = random(8), casas = []; for (let i = 0; i < 60 && casas.length < 13; i++) { const x = -16 + (z() - .5) * 52, w = 12 + (z() - .5) * 44; if (Math.hypot(x - 5, w - 46) < 13 || altura(x, w) > -4 || casas.some(q => Math.hypot(q.x - x, q.z - w) < 8)) continue; casas.push({ x, z: w, y: -6.3 - z() * .5, giro: Math.round(z() * 4) * .39 - .5, tam: 1 }); }
  const colores = ['#3a5148', '#5b3a2e', '#454c52']; colores.forEach((k, i) => sembrar(mundo, casa(k), hundido, casas.filter((_, j) => j % 3 === i)));
  lugar.ventanas = mundo.material(new THREE.MeshStandardMaterial({ color: '#20282a', emissive: '#ffc36b', emissiveIntensity: 0, roughness: .4 })); const v = []; for (const s of [-1, 1]) for (const q of [-1.3, 1.3]) v.push(mover(pintar(new THREE.BoxGeometry(.12, 1, .9), '#ffffff'), s * 2.02, 1.5, q)); v.push(mover(pintar(new THREE.BoxGeometry(.9, .9, .12), '#ffffff'), 0, 3.4, 2.7)); sembrar(mundo, fundir(v), lugar.ventanas, casas, { sombra: false }); lugar.casas = casas;
  return lugar;
}
