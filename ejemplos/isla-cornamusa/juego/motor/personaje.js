// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// personaje.js: un muñeco de ocho piezas con pivotes, y cómo camina, salta y golpea. La fase del paso sale de la
// distancia recorrida, no del reloj: así los pies no patinan aunque cambie la velocidad.
import * as THREE from 'three';
import { clamp, damp, lerp } from './mate.js';
import { fundir, pintar } from './modelar.js';

/** crearPersonaje(mundo, { alto, piel, ropa, pantalon, cabeza }): cabeza > 1 lo hace más caricatura. */
export function crearPersonaje(mundo, { alto = 1.7, piel = '#e0a27c', ropa = '#2f7f86', pantalon = '#33414e', cabeza = 1.25, ancho = 1 } = {}) {
  const u = alto / 1.7, m = c => mundo.material(new THREE.MeshStandardMaterial({ color: c, roughness: .8 })), M = { piel: m(piel), ropa: m(ropa), pantalon: m(pantalon) }, raiz = new THREE.Group(), cuerpo = new THREE.Group(); raiz.add(cuerpo);
  const pieza = (padre, geo, mat, x = 0, y = 0, z = 0) => { const k = new THREE.Mesh(geo, mat); k.position.set(x * u, y * u, z * u); k.castShadow = k.receiveShadow = true; padre.add(k); return k; }, capsula = (r, l) => new THREE.CapsuleGeometry(r * u, l * u, 5, 12), pivote = (padre, x, y, z = 0) => { const g = new THREE.Group(); g.position.set(x * u, y * u, z * u); padre.add(g); return g; };
  const MUSLO = .4, PIERNA = .4, CADERA = .84; const torso = pivote(cuerpo, 0, CADERA); pieza(torso, capsula(.19 * ancho, .3), M.ropa, 0, .28); pieza(torso, new THREE.SphereGeometry(.2 * ancho * u, 14, 10), M.pantalon, 0, .02); const cuello = pivote(torso, 0, .62); pieza(cuello, new THREE.SphereGeometry(.15 * cabeza * u, 20, 16), M.piel, 0, .13 * cabeza); pieza(cuello, new THREE.SphereGeometry(.026 * cabeza * u, 8, 6), M.piel, 0, .12 * cabeza, .15 * cabeza); // la nariz dice hacia dónde mira
  const pierna = [-1, 1].map(l => { const c = pivote(cuerpo, .1 * l, CADERA); pieza(c, capsula(.085, MUSLO - .1), M.pantalon, 0, -MUSLO / 2); const r = pivote(c, 0, -MUSLO); pieza(r, capsula(.07, PIERNA - .12), M.pantalon, 0, -PIERNA / 2 + .02); const p = pivote(r, 0, -PIERNA); pieza(p, new THREE.CapsuleGeometry(.062 * u, .13 * u, 4, 8).rotateX(Math.PI / 2), M.ropa, 0, .02, .05); return { c, r, p }; });
  const brazo = [-1, 1].map(l => { const h = pivote(torso, (.2 * ancho + .06) * l, .5); pieza(h, capsula(.06, .2), M.ropa, 0, -.14); const c = pivote(h, 0, -.29); pieza(c, capsula(.05, .18), M.piel, 0, -.12); return { h, c }; });
  mundo.scene.add(raiz); let fase = 0, golpe = 0, aplasta = 0, enAire = false, mezcla = 0;
  // Pierna de dos huesos: con el pie en (z, y) respecto a la cadera, da los ángulos de cadera y rodilla.
  function plantar(q, z, y, punta) { const d = clamp(Math.hypot(z, y), .1, MUSLO + PIERNA - .002), a = Math.acos(clamp((MUSLO ** 2 + d * d - PIERNA ** 2) / (2 * MUSLO * d), -1, 1)), b = Math.acos(clamp((MUSLO ** 2 + PIERNA ** 2 - d * d) / (2 * MUSLO * PIERNA), -1, 1)); q.c.rotation.x = -Math.atan2(z, -y) - a; q.r.rotation.x = Math.PI - b; q.p.rotation.x = -(q.c.rotation.x + q.r.rotation.x) + punta; }
  return { raiz, cuerpo, torso, cuello, brazo, pierna, golpear() { golpe = 1; }, aterrizar(k = 1) { aplasta = Math.min(.28, .12 + k * .16); },
    /** velocidad en m/s sobre el suelo; aire: verdadero si no pisa; subiendo: velocidad vertical. */
    cuadro(dt, { velocidad = 0, aire = false, subiendo = 0 } = {}) {
      const zancada = clamp(.5 + velocidad * .11, .5, 1) * u, camina = clamp(velocidad / 1.2); if (!aire) fase = (fase + velocidad * dt / (zancada * 2)) % 1; mezcla = damp(mezcla, aire ? 1 : 0, 14, dt); if (enAire && !aire) aplasta = Math.max(aplasta, .16); enAire = aire; aplasta = damp(aplasta, 0, 11, dt); golpe = Math.max(0, golpe - dt * 3.4);
      const baja = camina * (.035 + .02 * velocidad / 6), bote = Math.abs(Math.sin(fase * Math.PI * 2)) * .035 * camina; cuerpo.position.y = (-baja + bote - aplasta * .5) * u; cuerpo.scale.set(1 + aplasta * .35, 1 - aplasta * .45, 1 + aplasta * .35); torso.rotation.x = clamp(velocidad * .028, 0, .24) + mezcla * .1; torso.rotation.y = Math.sin(fase * Math.PI * 2) * .1 * camina;
      pierna.forEach((q, i) => { const f = (fase + i * .5) % 1, Z = zancada / u; let z, y; if (f < .5) { z = lerp(Z / 2, -Z / 2, f * 2); y = 0; } else { const k = (f - .5) * 2; z = lerp(-Z / 2, Z / 2, k * k * (3 - 2 * k)); y = Math.sin(k * Math.PI) * (.1 + velocidad * .02); } z *= camina; y *= camina; z = lerp(z, i ? .22 : -.16, mezcla); y = lerp(y, i ? .3 : .14, mezcla); plantar(q, z, -(CADERA - baja + bote - .03) + y, f > .5 && !aire ? .35 * camina : 0); });
      brazo.forEach((q, i) => { const s = Math.sin((fase + i * .5) * Math.PI * 2); q.h.rotation.x = lerp(s * .65 * camina, subiendo > 0 ? -2.5 : -1.1, mezcla * .8); q.h.rotation.z = (i ? 1 : -1) * (.1 + mezcla * .5); q.c.rotation.x = -.18 - .55 * camina * clamp(velocidad / 5); });
      if (golpe > 0) { const k = golpe > .72 ? (1 - golpe) / .28 : golpe / .72; brazo[1].h.rotation.x = golpe > .72 ? lerp(0, 1.1, k) : -1.7 * Math.sin(k * Math.PI * .5 + .3); torso.rotation.y += golpe > .72 ? .4 * k : -.5 * k; } },
    desmontar() { raiz.removeFromParent(); raiz.traverse(o => o.geometry?.dispose()); for (const k in M) M[k].dispose(); } };
}

/**
 * Junta las piezas de un personaje en una sola malla con huesos: de unas 28 órdenes de dibujo con sombra a 2. Úsalo si
 * hay más de cinco a la vez. Se anima igual (cuadro, golpear, aterrizar). `mat` es un materialPintado() compartido.
 * Lo que agregues al cuerpo (sombrero, espada) entra también, si lo cuelgas antes de compactar.
 */
export function compactar(personaje, mat) {
  const { raiz } = personaje, piezas = [], huesos = [], pone = raiz.position.clone(), gira = raiz.quaternion.clone(); raiz.position.set(0, 0, 0); raiz.quaternion.identity(); raiz.updateMatrixWorld(true); const mallas = []; raiz.traverse(o => { if (o.isMesh) mallas.push(o); }); const inversa = raiz.matrixWorld.clone().invert();
  for (const m of mallas) { let b = huesos.indexOf(m.parent); if (b < 0) b = huesos.push(m.parent) - 1; const g = m.geometry.attributes.tone ? m.geometry.clone() : pintar(m.geometry.clone(), m.material.color, { sombra: .12, variar: .04 }); g.applyMatrix4(inversa.clone().multiply(m.matrixWorld)); piezas.push([g, b]); m.geometry.dispose(); m.removeFromParent(); }
  const geo = fundir(piezas.map(p => p[0])), n = geo.attributes.position.count, indice = new Uint16Array(n * 4), peso = new Float32Array(n * 4); let i = 0; for (const [g, b] of piezas) { for (let k = 0; k < g.attributes.position.count; k++, i++) { indice[i * 4] = b; peso[i * 4] = 1; } g.dispose(); }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(indice, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(peso, 4)); const malla = new THREE.SkinnedMesh(geo, mat); malla.castShadow = malla.receiveShadow = true; raiz.add(malla); raiz.updateMatrixWorld(true); const esqueleto = new THREE.Skeleton(huesos); malla.bind(esqueleto); geo.computeBoundingSphere(); malla.boundingSphere = geo.boundingSphere.clone(); malla.boundingSphere.radius *= 1.5; // un brazo estirado no debe hacer que desaparezca
  raiz.position.copy(pone); raiz.quaternion.copy(gira); const quitar = personaje.desmontar; personaje.malla = malla; personaje.desmontar = () => { esqueleto.dispose(); quitar(); }; return personaje;
}
