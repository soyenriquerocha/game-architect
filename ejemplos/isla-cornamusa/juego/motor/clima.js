// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// clima.js: calma, viento, lluvia y tormenta. Un solo número por cosa (viento, lluvia, olas, rayos) mueve a la vez el
// cielo, el mar, el sonido y las reglas, para que el clima se vea y también se juegue.
import * as THREE from 'three';
import { clamp, lerp, random, smooth } from './mate.js';

export const CLIMAS = {
  calma:    { paleta: 'mediodia', viento: .25, lluvia: 0,   olas: .45, rayos: 0 },
  viento:   { paleta: 'nublado',  viento: .6,  lluvia: 0,   olas: 1,   rayos: 0 },
  lluvia:   { paleta: 'nublado',  viento: .5,  lluvia: .6,  olas: .9,  rayos: 0 },
  tormenta: { paleta: 'tormenta', viento: 1,   lluvia: 1,   olas: 2.1, rayos: 1 },
};
// Separación mínima entre destellos. Tres por segundo es el tope que marcan las guías de accesibilidad; aquí se deja
// uno cada 4 segundos porque un rayo raro asusta más que uno constante.
const ENTRE_RAYOS = 4;

/** crearClima(mundo, { agua, inicial, climas, semilla, menosDestellos, alTrueno(segundosDeRetraso, cercania) }) */
export function crearClima(mundo, { agua = null, inicial = 'calma', climas = CLIMAS, semilla = 7, menosDestellos = false, gotas = 5200, alTrueno = null } = {}) {
  let azar = random(semilla), de = climas[inicial], a = de, t = 1, dura = 1, nombre = inicial, espera = 3, destello = 0, calmado = menosDestellos; const hoy = { viento: de.viento, lluvia: de.lluvia, olas: de.olas, rayos: de.rayos };
  let origen = null;

  // ---- lluvia: rayitas que viven en una caja alrededor de la cámara y reaparecen del otro lado ----
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const s = new Float32Array(gotas * 4), r = random(11); for (let i = 0; i < s.length; i++) s[i] = r(); g.setAttribute('caja', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = gotas;
  const uCuanta = { value: 0 }, uAire = { value: new THREE.Vector3() }, uCae = { value: 0 }, uDeriva = { value: new THREE.Vector2() };
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...mundo.uniforms, uCuanta, uAire, uCae, uDeriva },
    vertexShader: `attribute vec4 caja; uniform float uCuanta,uCae; uniform vec3 uAire; uniform vec2 uDeriva; varying float vA,vL; void main(){ vec3 L=vec3(34.,22.,34.); vec3 p=caja.xyz*L; p.y-=uCae*(.8+.4*caja.w); p.xz+=uDeriva; vec3 e=cameraPosition; p=mod(p-e,L)-L*.5; vec3 w=e+p; vec3 cae=normalize(vec3(uAire.x,-15.,uAire.z)); vec3 lado=normalize(cross(cae,normalize(p+1e-3))); float d=length(p); w+=cae*position.y*(.34+.36*caja.w)+lado*position.x*.0036*(1.+d*.07); vA=step(caja.w,uCuanta)*smoothstep(17.,9.,d)*smoothstep(.6,2.,d); vL=position.y; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `varying float vA,vL; ${mundo.SKY} void main(){ if(vA<.01) discard; gl_FragColor=vec4((uHorizon*1.7+uZenith)*(1.+uDestello*2.),vA*.30*smoothstep(0.,.3,vL)*smoothstep(1.,.6,vL)); }` });
  const lluvia = new THREE.Mesh(g, m); lluvia.frustumCulled = false; lluvia.renderOrder = 210; lluvia.visible = false; mundo.scene.add(lluvia); let capaLluvia = true, capaRayos = true;
  mundo.capas.agregar('lluvia', { nombre: 'Lluvia', donde: 'aire cercano y superficie del agua', debeVerse: 'rayitas inclinadas por el viento', costo: 'medio', alCambiar: si => { capaLluvia = si; } });
  mundo.capas.agregar('rayos-tormenta', { nombre: 'Relámpagos', donde: 'cielo', debeVerse: 'el horizonte se enciende y luego llega el trueno', alCambiar: si => { capaRayos = si; } });

  // ---- relámpago: una cinta quebrada lejos, visible un instante ----
  const zig = new THREE.BufferGeometry(), PT = 26; zig.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PT * 6), 3)); { const ix = []; for (let i = 0; i < PT - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); zig.setIndex(ix); }
  const luz = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 8.5, 11), side: THREE.DoubleSide, transparent: true, fog: false }), rayo = new THREE.Mesh(zig, luz); rayo.frustumCulled = false; rayo.visible = false; rayo.renderOrder = 105; mundo.scene.add(rayo);
  function caer(centro) { const an = azar() * Math.PI * 2, d = 900 + azar() * 1700, X = centro.x + Math.sin(an) * d, Z = centro.z + Math.cos(an) * d, p = zig.attributes.position.array, cx = Math.cos(an), cz = -Math.sin(an); let x = 0; for (let i = 0; i < PT; i++) { const k = i / (PT - 1); x += (azar() - .5) * 60; const y = lerp(620, 0, k), w = lerp(3.4, 1.1, k) * d / 1400; for (const [q, lado] of [[0, -1], [3, 1]]) { p[i * 6 + q] = X + cx * (x + w * lado); p[i * 6 + q + 1] = y; p[i * 6 + q + 2] = Z + cz * (x + w * lado); } } zig.attributes.position.needsUpdate = true; destello = 1; alTrueno?.(d / 340, 1 - (d - 900) / 1700); }

  // Los números que mueven el juego (viento, olas…) cambian solo en el paso fijo: así el barco flota igual en una
  // compu lenta que en una rápida. Los colores se mezclan al dibujar, porque no afectan ninguna regla.
  let faltaPintar = true;
  const contar = () => { const k = smooth(0, 1, t); for (const q of ['viento', 'lluvia', 'olas', 'rayos']) hoy[q] = lerp(de[q], a[q], k); if (agua) agua.fuerza = hoy.olas; faltaPintar = true; };
  const pintar = () => { mundo.mezclarPaletas(origen ?? de.paleta, a.paleta, smooth(0, 1, t)); faltaPintar = false; if (t >= 1) { de = a; origen = null; } };
  contar(); pintar();
  return { ahora: hoy, get nombre() { return nombre; }, get cambiando() { return t < 1; }, set menosDestellos(x) { calmado = x; },
    /** Cambia de clima sin cortar: ir('tormenta', 20) tarda 20 segundos. */
    ir(cual, segundos = 15) { if (!climas[cual]) throw new Error(`No existe el clima «${cual}»`); if (cual === nombre && t >= 1) return; origen = structuredClone(mundo.paleta); de = { ...hoy, paleta: origen }; a = climas[cual]; nombre = cual; t = 0; dura = Math.max(.01, segundos); if (segundos <= 0) t = 1; contar(); },
    paso(h, centro = { x: 0, z: 0 }) { if (t < 1) { t = clamp(t + h / dura); contar(); } espera -= h * hoy.rayos; destello = Math.max(0, destello - h * 2.6); if (hoy.rayos > .3 && espera <= 0) { espera = ENTRE_RAYOS + azar() * 7; caer(centro); } },
    cuadro(dt) { if (faltaPintar) pintar(); const d = mundo.uniforms.uDestello; d.value = capaRayos ? destello * destello * (calmado ? .12 : .9) : 0; rayo.visible = capaRayos && destello > .55; luz.opacity = calmado ? .25 : 1;
      const q = capaLluvia ? hoy.lluvia : 0; if (agua) agua.lluvia = q; lluvia.visible = q > .01; uCuanta.value = q; uAire.value.set(hoy.viento * 5.5, 0, hoy.viento * 3); uCae.value += dt * 21; uDeriva.value.x += dt * hoy.viento * 7.7; uDeriva.value.y += dt * hoy.viento * 4.2; mundo.uniforms.uMojado.value += (q - mundo.uniforms.uMojado.value) * (1 - Math.exp(-dt * .4)); },
    reiniciar(cual = inicial, s = semilla) { azar = random(s); espera = 3; destello = 0; origen = null; de = a = climas[cual]; nombre = cual; t = 1; contar(); pintar(); } };
}
