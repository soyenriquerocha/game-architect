// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// agua.js: mar u océano. Una sola función de ola, `altura(x, z)`, sirve para el dibujo, los barcos y la cámara: si el
// dibujo y la física usaran olas distintas, el barco flotaría en el aire o se hundiría.
import * as THREE from 'three';
import { Resorte, clamp } from './mate.js';
import { texturaMar } from './acabados.js';

// Seis olas de Gerstner (la cresta se afila y el valle se aplana). Largos que no son múltiplos entre sí, para que la
// suma tarde mucho en repetirse. [grados respecto al viento, largo en metros, altura en metros]
const OLAS = [[0, 61, .62], [-24, 37, .38], [31, 23.5, .24], [-52, 13.7, .13], [14, 8.3, .075], [63, 5.1, .04]];
const G = 9.81;

/**
 * crearAgua(mundo, { nivel, viento: [x, z], fuerza, color, hondo, espuma, suelo: { altura, centro: [x, z], ancho } })
 * `suelo` es opcional: con él, el agua se aclara y hace espuma donde toca tierra.
 */
export function crearAgua(mundo, { nivel = 0, viento = [.6, .8], fuerza = 1, color = [.045, .30, .31], hondo = [.008, .055, .085], espuma = 1, suelo = null, claridad = 5, estela = null } = {}) {
  const n = OLAS.length, base = Math.atan2(viento[1], viento[0]);
  const datos = OLAS.map(([g, largo, alto]) => { const a = base + g * Math.PI / 180, k = 2 * Math.PI / largo; return { x: Math.cos(a), z: Math.sin(a), k, alto, w: Math.sqrt(G * k) }; });
  const uOla = { value: datos.map(d => new THREE.Vector4(d.x, d.z, d.k, d.alto * fuerza)) }, uFase = { value: datos.map(() => 0) }, uEspuma = { value: espuma }, uRizo = { value: 1 }, uFuerza = { value: fuerza }, uLluvia = { value: 0 };
  // ---- mapa del fondo: qué tan hondo está en cada punto cerca de tierra ----
  const uFondo = { value: null }, uFondoEn = { value: new THREE.Vector4(0, 0, 1, 0) };
  if (suelo) { const px = 512, d = new Float32Array(px * px), [cx, cz] = suelo.centro ?? [0, 0], an = suelo.ancho ?? 800;
    for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) d[j * px + i] = suelo.altura(cx + ((i + .5) / px - .5) * an, cz + ((j + .5) / px - .5) * an);
    const h = new Uint16Array(d.length); for (let i = 0; i < d.length; i++) h[i] = THREE.DataUtils.toHalfFloat(clamp(d[i], -200, 200));
    const t = new THREE.DataTexture(h, px, px, THREE.RedFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; uFondo.value = t; uFondoEn.value.set(cx, cz, an, 1);
  } else { const t = new THREE.DataTexture(new Uint16Array([THREE.DataUtils.toHalfFloat(-200)]), 1, 1, THREE.RedFormat, THREE.HalfFloatType); t.needsUpdate = true; uFondo.value = t; }

  // ---- malla: fina junto a la cámara y cada vez más abierta hasta el horizonte ----
  const vueltas = 150, gajos = 160, pos = [], idx = []; pos.push(0, 0, 0);
  for (let r = 1; r <= vueltas; r++) { const R = 1.1 * r + 9000 * Math.pow(r / vueltas, 9); for (let a = 0; a < gajos; a++) { const t = (a + (r % 2) * .5) / gajos * Math.PI * 2; pos.push(Math.cos(t) * R, 0, Math.sin(t) * R); } }
  for (let a = 0; a < gajos; a++) idx.push(0, 1 + (a + 1) % gajos, 1 + a);
  for (let r = 1; r < vueltas; r++) for (let a = 0; a < gajos; a++) { const p = 1 + (r - 1) * gajos + a, q = 1 + (r - 1) * gajos + (a + 1) % gajos, s = p + gajos, t = q + gajos; idx.push(p, q, s, q, t, s); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
  const GLSL_OLA = `uniform vec4 uOla[${n}]; uniform float uFase[${n}];
    // Devuelve el desplazamiento; nor sale como normal y pico dice qué tan apretada va la cresta.
    vec3 olas(vec2 p, float lejos, out vec3 nor, out float pico){ vec3 d=vec3(0.); vec2 g=vec2(0.); float ap=0.; for(int i=0;i<${n};i++){ vec4 o=uOla[i]; float a=o.w*exp(-lejos*o.z*.012), f=o.z*dot(o.xy,p)-uFase[i], s=sin(f), c=cos(f); d+=vec3(o.x*a*c*.8,a*s,o.y*a*c*.8); g+=o.xy*o.z*a*c; ap+=o.z*a*s*.8; } nor=normalize(vec3(-g.x,1.-ap,-g.y)); pico=ap; return d; }`;
  const mat = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { ...mundo.uniforms, uOla, uFase, uEspuma, uFuerza, uLluvia, uFondo, uFondoEn, uNivel: { value: nivel }, uClaro: { value: new THREE.Vector3(...color) }, uHondo: { value: new THREE.Vector3(...hondo) }, uClaridad: { value: claridad }, uMar: { value: texturaMar() }, uRizo, uEstela: { value: estela?.textura ?? null }, uEstelaEn: estela?.en ?? { value: new THREE.Vector4(0, 0, 1, 0) } },
    vertexShader: `varying vec3 vP; varying vec2 vQ; varying float vLejos; uniform float uNivel; ${GLSL_OLA}
      void main(){ vec3 w=(modelMatrix*vec4(position,1.)).xyz; vLejos=distance(w.xz,cameraPosition.xz); vQ=w.xz; vec3 nn; float pk; vec3 d=olas(w.xz,vLejos,nn,pk); vP=vec3(w.x+d.x,uNivel+d.y,w.z+d.z); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `varying vec3 vP; varying vec2 vQ; varying float vLejos; uniform sampler2D uFondo; uniform vec4 uFondoEn; uniform vec3 uClaro,uHondo; uniform float uEspuma,uFuerza,uLluvia,uClaridad,uNivel; ${mundo.SKY} ${GLSL_OLA}
      uniform float uRizo; uniform sampler2D uMar,uEstela; uniform vec4 uEstelaEn;
      // Una hoja de olas chicas leída a varios tamaños y rumbos; de lejos se promedia sola y no hormiguea.
      vec2 capa(vec2 p, float L, float a, float v){ mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a)); return (texture2D(uMar,R*p/L-vec2(uTime*v/L,0.)).yz-.5)*R; }
      // Encaje de espuma: hilos que se cruzan a dos tamaños. Con poca espuma quedan hilos; con mucha se cierra.
      float encaje(vec2 p){ return texture2D(uMar,p/11.+uTime*.006).a*.58+texture2D(uMar,p.yx/3.7-uTime*.011).a*.42; }
      void main(){ vec3 n; float pico; olas(vQ,vLejos,n,pico); vec3 v=normalize(cameraPosition-vP);
        float cerca=1./(1.+vLejos*.012), px=fwidth(vP.x)+fwidth(vP.z);
        const float A=${base.toFixed(4)}; vec2 r=capa(vP.xz,29.,A+.25,2.6)*.70+capa(vP.xz,11.3,A-.4,1.7)*.85+capa(vP.xz,4.1,A+.7,1.1)*.95+capa(vP.xz,1.37,A-1.,.6)*.80*smoothstep(.10,.01,px);
        r*=uRizo; vec2 ue=(vQ-uEstelaEn.xy)/uEstelaEn.z+.5; vec4 es=uEstelaEn.w>0.?texture2D(uEstela,ue)*step(0.,ue.x)*step(ue.x,1.)*step(0.,ue.y)*step(ue.y,1.):vec4(0.); if(es.x>.003){ float d=.7/uEstelaEn.z; r+=vec2(texture2D(uEstela,ue-vec2(d,0.)).y-texture2D(uEstela,ue+vec2(d,0.)).y,texture2D(uEstela,ue-vec2(0.,d)).y-texture2D(uEstela,ue+vec2(0.,d)).y)*-.5; r*=1.+es.x*.9; }
        if(uLluvia>0.){ vec2 q=vP.xz*3., c=floor(q); float t=fract(uTime*1.6+h21(c)*7.), l=length(q-c-.5); r+=normalize(q-c-.5+1e-4)*sin((l-t*.5)*38.)*smoothstep(.12,.0,abs(l-t*.5))*(1.-t)*uLluvia*.55*smoothstep(.25,.03,px); }
        r*=(.35+.65*min(uFuerza,2.))*mix(.45,1.,cerca); n=normalize(n+vec3(-r.x,0.,-r.y)); if(dot(n,v)<.02) n=normalize(n+v*(.04-dot(n,v)));
        vec2 u=(vP.xz-uFondoEn.xy)/uFondoEn.z+.5; float dentro=uFondoEn.w*step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.);
        float prof=mix(60.,max(vP.y-texture2D(uFondo,u).r,0.),dentro), camino=prof/max(v.y,.22);
        vec3 abs3=exp(-vec3(.42,.12,.09)*camino/uClaridad*2.2); float tapa=1.-exp(-camino/uClaridad*.62);
        float sol=max(dot(n,uSun),0.); vec3 luz=uSunCol*(.35+.65*sol)+skyLight(vec3(0.,1.,0.))*.9;
        vec3 cuerpo=mix(uHondo,uClaro,clamp(exp(-camino*.05)*.9+max(pico,0.)*.55,0.,1.))*luz;
        cuerpo+=uClaro*uSunCol*pow(max(dot(-v,uSun),0.),3.)*smoothstep(.02,.34,pico)*.55; // luz que cruza la cresta a contraluz
        float f=.02+.98*pow(1.-max(dot(n,v),0.),5.); f=mix(f,min(f,.62),smoothstep(60.,900.,vLejos)); vec3 rf=reflect(-v,n); rf.y=abs(rf.y); vec3 cielo=skyLight(normalize(rf+vec3(0.,.03,0.)));
        vec3 h=normalize(v+uSun); float dureza=mix(420.,90.,smoothstep(20.,500.,vLejos)); float brillo=pow(max(dot(n,h),0.),dureza)*(dureza+8.)/25.;
        vec3 c=mix(cuerpo,cielo,f)+uSunCol*(1.-exp(-brillo*f*.55))*1.9; // el destello se satura: brilla sin borrar el agua
        float orilla=smoothstep(1.5,.0,prof+sin(uTime*.9+vnoise(vP.xz*.08)*9.)*.38)*dentro, cresta=smoothstep(.15,.40,pico+(vnoise(vP.xz*.16+uTime*.12)-.5)*.26)*smoothstep(.4,1.1,uFuerza); float A2=${base.toFixed(4)}; vec2 vi=vec2(dot(vP.xz,vec2(cos(A2),sin(A2))),dot(vP.xz,vec2(-sin(A2),cos(A2)))); cresta=max(cresta,smoothstep(.55,.95,texture2D(uMar,vec2(vi.x/95.,vi.y/13.)).a)*.42*smoothstep(.75,1.25,uFuerza)); // hilos de espuma peinados por el viento
        float e=clamp(max(orilla*1.15,cresta),0.,1.)*uEspuma; e=max(e,es.x*.80); { float en=encaje(vP.xz); e=smoothstep(1.-e*.93,1.32-e*.80,en+.17)*smoothstep(0.,.12,e); } e*=smoothstep(1600.,200.,vLejos);
        c=mix(c,vec3(.80,.85,.86)*(uSunCol*(.22+.55*sol)+skyLight(vec3(0.,1.,0.))*1.1)*.60,e*.92);
        float a=clamp(max(max(tapa,f),e),0.,1.); a=mix(a,1.,smoothstep(300.,900.,vLejos)); gl_FragColor=vec4(haze(c,vP,cameraPosition),a); }` });
  const malla = new THREE.Mesh(geo, mat); malla.frustumCulled = false; malla.renderOrder = 110; mundo.scene.add(malla);

  let t = 0, f = fuerza, capaOlas = true; const amplitud = i => datos[i].alto * (capaOlas ? f : 0);
  const poner = () => { for (let i = 0; i < n; i++) uOla.value[i].w = amplitud(i); uFuerza.value = f; };
  mundo.capas.agregar('rizo', { nombre: 'Olas chicas', donde: 'superficie del mar', debeVerse: 'el reflejo se rompe en rayitas a favor del viento', alCambiar: si => { uRizo.value = si ? 1 : 0; } });
  mundo.capas.agregar('olas', { nombre: 'Olas', donde: 'superficie del mar', debeVerse: 'el agua sube y baja, y el barco con ella', costo: 'medio', alCambiar: si => { capaOlas = si; poner(); } });
  mundo.capas.agregar('espuma', { nombre: 'Espuma', donde: 'crestas y orilla', debeVerse: 'encaje blanco donde rompe la ola', alCambiar: si => { uEspuma.value = si ? espuma : 0; } });

  // Desplazamiento de un punto en reposo (p) en el instante actual. Es la misma cuenta que hace la tarjeta gráfica.
  const desplazar = (x, z, o) => { o.x = o.y = o.z = 0; for (let i = 0; i < n; i++) { const d = datos[i], a = amplitud(i), q = d.k * (d.x * x + d.z * z) - d.w * t, c = Math.cos(q) * a * .8; o.x += d.x * c; o.z += d.z * c; o.y += Math.sin(q) * a; } return o; };
  const o = { x: 0, y: 0, z: 0 };
  /** Altura del agua en (x, z). La ola también mueve el agua de lado, así que se busca qué punto en reposo cayó aquí. */
  function altura(x, z) { let px = x, pz = z; for (let i = 0; i < 4; i++) { desplazar(px, pz, o); px = x - o.x; pz = z - o.z; } desplazar(px, pz, o); return nivel + o.y; }

  return { malla, nivel, altura, uniforms: mat.uniforms,
    get fuerza() { return f; }, set fuerza(x) { f = x; poner(); }, set lluvia(x) { uLluvia.value = x; },
    /** En el paso fijo del juego: hace avanzar la ola. */
    paso(h) { t += h; },
    /** En cada cuadro: manda la fase a la tarjeta gráfica y centra la malla en la cámara. */
    cuadro(camara) { for (let i = 0; i < n; i++) uFase.value[i] = (datos[i].w * t) % (Math.PI * 2); malla.position.set(Math.round(camara.position.x / 2) * 2, 0, Math.round(camara.position.z / 2) * 2); },
    reiniciar() { t = 0; }, normal(x, z, e = 1) { const a = altura(x - e, z) - altura(x + e, z), b = altura(x, z - e) - altura(x, z + e), l = Math.hypot(a, 2 * e, b); return [a / l, 2 * e / l, b / l]; } };
}

/**
 * Cuerpo que flota: mide la ola en proa, popa y costados y sigue esas alturas con resortes.
 * largo y ancho en metros; hundido = cuánto casco queda bajo el agua en reposo; pesado: 1 bote chico, 3 barco grande.
 */
export function crearFlotador(agua, { largo = 6, ancho = 2.2, hundido = .35, pesado = 1 } = {}) {
  const y = new Resorte(0, 5 / pesado), cabeceo = new Resorte(0, 4 / pesado), balanceo = new Resorte(0, 4.6 / pesado), r = { y: 0, cabeceo: 0, balanceo: 0, golpe: 0 }; let antes = 0;
  return { poner(x, z) { y.set(agua.altura(x, z) - hundido); cabeceo.set(0); balanceo.set(0); r.y = y.x; r.cabeceo = r.balanceo = 0; antes = 0; },
    /** rumbo en radianes: 0 mira hacia +z. Devuelve { y, cabeceo, balanceo, golpe }; golpe > 0 cuando la proa cae al agua. */
    paso(x, z, rumbo, h) { const s = Math.sin(rumbo), c = Math.cos(rumbo), L = largo / 2, A = ancho / 2, pr = agua.altura(x + s * L, z + c * L), po = agua.altura(x - s * L, z - c * L), es = agua.altura(x + c * A, z - s * A), ba = agua.altura(x - c * A, z + s * A);
      r.y = y.to((pr + po + es + ba) / 4 - hundido, h); r.cabeceo = cabeceo.to(-Math.atan2(pr - po, largo), h); r.balanceo = balanceo.to(Math.atan2(es - ba, ancho) * .8, h);
      const v = cabeceo.v; r.golpe = antes < -.12 && v > antes + .002 && r.cabeceo > .02 ? Math.min(1, -antes) : 0; antes = v; return r; } };
}
