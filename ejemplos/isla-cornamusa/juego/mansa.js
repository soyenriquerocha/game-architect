// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-04c90385
// mansa.js: la tormenta como personaje. Camina hacia la luz blanca más fuerte que ve y arrastra su techo de nubes y su
// cortina de lluvia. Las reglas viven en paso(); lo demás es dibujo.
import * as THREE from 'three';
import { clamp, damp } from './motor/mate.js';
import { desmontar } from './motor/mundo.js';
import { PARAMETROS as P } from './parametros.js';

export function crearMansa(mundo) {
  const raiz = new THREE.Group(); mundo.scene.add(raiz); const uCarga = { value: 1 }, uGiro = { value: 0 };
  const nube = new THREE.Mesh(new THREE.CircleGeometry(300, 72), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...mundo.uniforms, uCarga, uGiro }, vertexShader: 'varying vec2 vQ; varying vec3 vW; void main(){ vQ=position.xy; vec4 w=modelMatrix*vec4(position.xy,-pow(length(position.xy)/300.,2.)*26.+7.*sin(position.x*.03)*cos(position.y*.04),1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec2 vQ; varying vec3 vW; uniform float uCarga,uGiro; ${mundo.SKY}
      void main(){ float r=length(vQ)/300., a=atan(vQ.y,vQ.x)+uGiro*(1.25-r)+r*2.4; vec2 q=vec2(cos(a),sin(a))*r*6.; vec2 w=vec2(fbm(q+uTime*.02),fbm(q+4.7)); float n=fbm(q*1.15+w*2.3)*1.25-.08;
        float al=smoothstep(1.,.45,r+(.5-n)*.55)*uCarga; vec3 c=mix(uZenith*.30+uHorizon*.05,uHorizon*.62,pow(n,2.2)); c*=.75+.5*smoothstep(.0,.9,r); c+=uDestello*uHorizon*(1.4*n); gl_FragColor=vec4(mix(c,skyLight(normalize(vW-cameraPosition)),smoothstep(260.,900.,distance(vW,cameraPosition))*.55),al*.96); }` })); nube.rotation.x = Math.PI / 2; nube.position.y = 92; nube.renderOrder = 106; nube.frustumCulled = false; raiz.add(nube);
  const cortina = new THREE.Mesh(new THREE.CylinderGeometry(P.mansa.radio * 1.35, P.mansa.radio * 1.15, 92, 64, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...mundo.uniforms, uCarga }, vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec2 vU; varying vec3 vW; uniform float uCarga; ${mundo.SKY}
      void main(){ float x=vU.x*64.+vU.y*1.6; float s=vnoise(vec2(x,vU.y*1.1+uTime*.9))*.65+vnoise(vec2(x*3.1,vU.y*2.+uTime*1.8))*.35, g=vnoise(vec2(vU.x*11.+vU.y*.5,uTime*.08)); float al=smoothstep(.05,1.,s)*smoothstep(.15,.85,g)*smoothstep(0.,.1,vU.y)*smoothstep(1.,.8,vU.y)*smoothstep(14.,70.,distance(vW,cameraPosition)); { vec2 f=normalize(vec2(sin(vU.x*6.2832),cos(vU.x*6.2832))), v=normalize(vW.xz-cameraPosition.xz); al*=smoothstep(.04,.6,abs(dot(f,v))); } /* la orilla del cilindro se desvanece */ gl_FragColor=vec4(uHorizon*.55+uZenith*.4,al*.62*uCarga); }` })); cortina.position.y = 46; cortina.renderOrder = 205; cortina.frustumCulled = false; raiz.add(cortina);
  mundo.capas.agregar('mansa', { nombre: 'Techo de nubes', donde: 'sobre la tormenta', debeVerse: 'las nubes giran sobre la luz que la amarra', costo: 'medio', alCambiar: si => { nube.visible = cortina.visible = si; } });

  const m = { x: 0, z: 70, viva: 1, sigue: 'faro', distancia: 0, vx: 0, vz: 0 }, antes = { x: 0, z: 70 };
  /** luces: [{ id, x, z, fuerza, alcance }]. Va hacia la más fuerte que alcanza a ver; si no ve ninguna, se queda. */
  m.paso = (h, luces, paso = P.mansa.paso) => { antes.x = m.x; antes.z = m.z; let mejor = null; for (const l of luces) { const d = Math.hypot(l.x - m.x, l.z - m.z); if (l.fuerza > 0 && d < l.alcance && (!mejor || l.fuerza > mejor.fuerza)) mejor = l; }
    m.sigue = mejor?.id ?? null; let vx = 0, vz = 0; if (mejor) { const dx = mejor.x - m.x, dz = mejor.z - m.z, d = Math.hypot(dx, dz), v = paso * clamp(d / 14); if (d > .5) { vx = dx / d * v; vz = dz / d * v; } } m.vx = damp(m.vx, vx, .9, h); m.vz = damp(m.vz, vz, .9, h); m.x += m.vx * h; m.z += m.vz * h; };
  m.lejos = q => Math.hypot(q.x - m.x, q.z - m.z);
  m.cuadro = (dt, alfa = 1) => { raiz.position.set(antes.x + (m.x - antes.x) * alfa, 0, antes.z + (m.z - antes.z) * alfa); uGiro.value += dt * .09; uCarga.value += (m.viva - uCarga.value) * (1 - Math.exp(-dt * .5)); };
  m.desmontar = () => { mundo.capas.quitar?.('mansa'); desmontar(raiz); };
  return m;
}

/** Rayo cercano: una cinta quebrada que cae donde le digas y se borra en un instante. */
export function crearRayo(mundo, menosDestellos = false) {
  const N = 14, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); const ix = []; for (let i = 0; i < N - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix);
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 6.2, 8), side: THREE.DoubleSide, transparent: true, fog: false }), malla = new THREE.Mesh(g, mat); malla.frustumCulled = false; malla.visible = false; malla.renderOrder = 215; mundo.scene.add(malla); let vida = 0;
  return { caer(x, y, z, azar) { const p = g.attributes.position.array, c = mundo.camera.position, a = Math.atan2(c.x - x, c.z - z), sx = Math.cos(a), sz = -Math.sin(a); let d = 0; for (let i = 0; i < N; i++) { const k = i / (N - 1); if (i) d += (azar() - .5) * 9 * (1 - k * .4); const q = i === N - 1 ? 0 : d * (1 - k), w = .32 * (1.3 - k); for (const [o, l] of [[0, -1], [3, 1]]) { p[i * 6 + o] = x + sx * (q + w * l); p[i * 6 + o + 1] = y + 92 * (1 - k); p[i * 6 + o + 2] = z + sz * (q + w * l); } } g.attributes.position.needsUpdate = true; vida = 1; },
    cuadro(dt) { vida = Math.max(0, vida - dt * 2.6); malla.visible = vida > 0; mat.opacity = vida * vida * (menosDestellos ? .3 : 1); }, set menosDestellos(x) { menosDestellos = x; }, desmontar() { desmontar(malla); mat.dispose(); } };
}
