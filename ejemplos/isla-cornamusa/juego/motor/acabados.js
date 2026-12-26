// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// acabados.js: lo que hace que una superficie parezca de verdad. Las texturas se calculan al abrir, sin descargar nada.
// Cada acabado tiene nombre en `palabras-exactas`: triplanar-mapping, slope-based-blending, surface-wetness,
// peeling-paint, rust y ship-wake.
import * as THREE from 'three';
import { clamp, fbm, random, smooth } from './mate.js';
import { suavizar, pintar } from './modelar.js';

const hoja = (px, llenar) => { const h = new Float32Array(px * px), extra = new Float32Array(px * px); llenar(h, extra); let lo = 1e9, hi = -1e9; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < h.length; i++) h[i] = (h[i] - lo) / (hi - lo);
  const d = new Uint8Array(px * px * 4), en = (i, j) => h[((j + px) % px) * px + (i + px) % px], g = px / 40; for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) d.set([h[j * px + i] * 255, clamp(.5 + (en(i + 1, j) - en(i - 1, j)) * g / 2) * 255, clamp(.5 + (en(i, j + 1) - en(i, j - 1)) * g / 2) * 255, clamp(extra[j * px + i]) * 255], (j * px + i) * 4);
  const t = new THREE.DataTexture(d, px, px); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
// Ruido que se repite sin costura cada `p` celdas.
const tapiz = semilla => { const z = random(semilla), T = Float32Array.from({ length: 4096 }, z); return (x, y, p) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), en = (a, b) => T[(((a % p + p) % p) + ((b % p + p) % p) * 61 + p * 7) & 4095], A = en(i, j), B = en(i + 1, j), C = en(i, j + 1), D = en(i + 1, j + 1); return A + (B - A) * u + (C - A) * v + (A - B - C + D) * u * v; }; };
let roca_ = null, mar_ = null;
// Un interruptor por acabado, compartido por todos los materiales que lo usan. 1 = prendido.
const llaves = new WeakMap();
const llave = (mundo, id, datos) => { let m = llaves.get(mundo); if (!m) llaves.set(mundo, m = {}); if (!m[id]) { const u = m[id] = { value: 1 }; mundo.capas.agregar(id, { ...datos, alCambiar: si => { u.value = si ? 1 : 0; } }); } return m[id]; };
const llavePiedra = mundo => llave(mundo, 'piedra', { nombre: 'Piedra', donde: 'acantilados y peñascos', debeVerse: 'estratos, grietas y una franja mojada donde llega la marea', costo: 'medio' });

/** Roca partida: caras inclinadas, grietas entre ellas y grano fino. Alfa = hueco (dónde se junta la mugre). */
export const texturaRoca = () => roca_ ??= hoja(512, (h, e) => { const px = 512, n = tapiz(5), celdas = (N, s) => { const z = random(s); return Array.from({ length: N * N }, () => [z(), z(), z() - .5, z() - .5, z()]); }, G = [[5, celdas(5, 3), .5], [13, celdas(13, 8), .2]];
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) { const u = i / px, v = j / px, wx = (n(u * 6, v * 6, 6) - .5) * .17 + (n(u * 24, v * 24, 24) - .5) * .035, wy = (n(u * 6 + 3, v * 6 + 5, 6) - .5) * .17 + (n(u * 24 + 9, v * 24, 24) - .5) * .035; let s = 0, grieta = 0;
    for (const [N, C, peso] of G) { const x = (u + wx) * N, y = (v + wy) * N, ci = Math.floor(x), cj = Math.floor(y); let a = 9, b = 9, k = null, dx = 0, dy = 0; for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) { const c = C[((cj + r) % N + N) % N * N + ((ci + q) % N + N) % N], X = x - ci - q - c[0], Y = y - cj - r - c[1], d = Math.hypot(X, Y); if (d < a) { b = a; a = d; k = c; dx = X; dy = Y; } else if (d < b) b = d; } s += peso * (k[4] * .7 + (k[2] * dx + k[3] * dy) * 1.5); const g = smooth(.09, 0, b - a); s -= peso * .34 * g; grieta = Math.max(grieta, g * (N === 5 ? 1 : .7)); }
    let a = .22, p = 8; for (let o = 0; o < 6; o++) { const q = n(u * p, v * p, p); s += a * (o < 3 ? 1 - Math.abs(q * 2 - 1) : q); a *= .55; p *= 2; } h[j * px + i] = s; e[j * px + i] = grieta; } });
/** Mar chico: suma de 70 olas que caben enteras en la hoja, más fuertes a favor del viento. Alfa = encaje de espuma. */
export const texturaMar = () => mar_ ??= hoja(256, (h, e) => { const px = 256, z = random(9), n = tapiz(12), S = new Float32Array(px), T = Math.PI * 2 / px; for (let i = 0; i < px; i++) S[i] = Math.sin(i * T);
  for (let o = 0; o < 70; o++) { const a = (z() + z() + z() - 1.5) * 1.25, k = 2 + 34 * z() ** 1.7, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), f = Math.floor(z() * px), A = Math.hypot(kx, ky) ** -1.45; for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) h[j * px + i] += A * S[(kx * i + ky * j + f + px * 64) % px]; }
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) { const u = i / px, v = j / px, w = (n(u * 6, v * 6, 6) - .5) * .12; let s = 0, a = .5; for (const p of [7, 15, 31]) { s += a * (1 - Math.abs(n((u + w) * p, (v - w) * p, p) * 2 - 1)) ** 2.2; a *= .55; } e[j * px + i] = s * 1.15; } });

const TRI = /* glsl */`uniform sampler2D uRoca;
  // La misma hoja desde tres ejes: en una pared vertical no se estira. g sale como pendiente en el espacio de p.
  vec4 tri(vec3 p, vec3 w, float s, out vec3 g){ vec4 a=texture2D(uRoca,p.zy*s), b=texture2D(uRoca,p.xz*s+.31), c=texture2D(uRoca,p.xy*s+.67); g=vec3(0.,a.z-.5,a.y-.5)*w.x+vec3(b.y-.5,0.,b.z-.5)*w.y+vec3(c.y-.5,c.z-.5,0.)*w.z; return a*w.x+b*w.y+c*w.z; }
  vec3 pesos(vec3 n){ vec3 w=pow(abs(n),vec3(5.)); return w/(w.x+w.y+w.z); }`;
const PIEDRA = /* glsl */`${TRI}
  float gMar=0., gVerde=0.;
  vec3 piedra(vec3 p, vec3 n, float lejos, out vec3 g){ vec3 w=pesos(n), g1,g2,g3; vec4 a=tri(p,w,.062,g1), b=tri(p+5.3,w,.23,g2), c=tri(p,w,.93,g3); float cerca=smoothstep(60.,6.,lejos), h=a.x*.45+b.x*.35+mix(.5,c.x,cerca)*.2;
    float y=p.y+(vnoise(p.xz*.045)-.5)*5.+a.x*1.4, capa=vnoise(vec2(y*.85,1.))*.6+vnoise(vec2(y*3.1,7.))*.4, sube=vnoise(vec2((y+.12)*3.1,7.))-vnoise(vec2((y-.12)*3.1,7.)); // estratos: capas que se ven en la pared
    g=g1*1.5+g2*1.25+g3*.8*cerca; g.y+=sube*.5*(1.-w.y);
    vec3 col=mix(vec3(.052,.054,.055),vec3(.27,.255,.225),smoothstep(.18,.85,h*.62+capa*.38)); col*=mix(vec3(1.08,.98,.86),vec3(.9,.98,1.08),vnoise(p.xz*.03+p.y*.05)); col*=1.-.55*max(a.w*smoothstep(.35,.7,b.x+a.y-.3),b.w*.45);
    float cima=smoothstep(.45,.85,n.y), liquen=cima*smoothstep(.45,.7,vnoise(p.xz*.8)+(b.x-.5)*.7); col=mix(col,vec3(.21,.2,.11)*(.6+.8*b.x),liquen*.55*smoothstep(2.5,5.,p.y));
    // La marea: abajo negro y verde, arriba una franja clara de sal y percebes.
    float borde=p.y+(vnoise(p.xz*.5)-.5)*1.1+(b.x-.5)*.9; gMar=smoothstep(2.3,.9,borde); gVerde=smoothstep(1.2,.2,borde); col*=1.-.6*gMar; col=mix(col,vec3(.028,.04,.018)*(.5+b.x),gVerde*.75); col+=vec3(.16,.155,.14)*smoothstep(.62,.72,c.x)*cerca*smoothstep(.9,1.3,borde)*smoothstep(2.3,1.6,borde); return col; }`;
const RUGOSO = 'roughnessFactor=mix(roughnessFactor,.27,max(gMar*.85,uMojado*.7));';
const EMPUJA = 'normal=normalize(normal-(viewMatrix*vec4(gG-gN*dot(gG,gN),0.)).xyz);';

/** Para rocas sueltas y peñascos. La textura va por posición en el mundo, así que dos copias nunca son iguales. */
export const materialRoca = mundo => mundo.material(new THREE.MeshStandardMaterial({ roughness: .9 }), { shaded: true, uniforms: { uRoca: { value: texturaRoca() }, uPiedra: llavePiedra(mundo) }, pars: `${PIEDRA} uniform float uPiedra; vec3 gG,gN;`, color: 'gN=inverseTransformDirection(normalize(vNormal),viewMatrix); gG=vec3(0.); if(uPiedra>.5) diffuseColor.rgb=piedra(vWP,gN,length(vWP-cameraPosition),gG)*(1.-.35*uMojado); else diffuseColor.rgb=vec3(.17,.165,.155);', rough: RUGOSO, normal: EMPUJA });

/** Suelo de costa para crearTerreno: roca donde hay pendiente, arena solo donde `playa` lo permite y matorral en lo alto. */
export const materialCosta = (mundo, { playa = [0, 0, 60], arena = [.33, .28, .2], matorral = [.075, .095, .035], seco = [.2, .17, .08], desde = 5 } = {}) => { const f = a => `vec3(${a.map(x => x.toFixed(4))})`; return mundo.material(new THREE.MeshStandardMaterial({ roughness: .93 }), { baked: true, uniforms: { uRoca: { value: texturaRoca() }, uPiedra: llavePiedra(mundo) }, pars: `${PIEDRA} uniform float uPiedra; vec3 gG,gN;`,
  color: `gN=inverseTransformDirection(normalize(vNormal),viewMatrix); gG=vec3(0.); if(uPiedra<.5) diffuseColor.rgb=mix(vec3(.17,.165,.155),${f(matorral)},smoothstep(.7,.85,gN.y)*step(${desde.toFixed(1)},vWP.y)); else { vec3 p=vWP; float lejos=length(p-cameraPosition), cerca=smoothstep(70.,8.,lejos); vec3 r=piedra(p,gN,lejos,gG); float n1=vnoise(p.xz*.09), n2=vnoise(p.xz*.7), n3=vnoise(p.xz*3.7); vec4 t=texture2D(uRoca,p.xz*.17), u=texture2D(uRoca,p.xz*.71);
    float s=smoothstep(.80,.93,gN.y+(t.x-.5)*.12)*smoothstep(3.6,2.,p.y+(n2-.5))*smoothstep(${playa[2].toFixed(1)},${(playa[2] - 12).toFixed(1)},distance(p.xz,vec2(${playa[0].toFixed(1)},${playa[1].toFixed(1)}))); vec3 ar=${f(arena)}*(.72+.35*n1+.2*(u.x-.5)*cerca); float moja=smoothstep(1.3,.3,p.y+(n1-.5)*.8); ar*=1.-.5*moja;
    float v=smoothstep(.66,.84,gN.y+(t.x-.5)*.25+(n2-.5)*.12)*smoothstep(${(desde - 1).toFixed(1)},${(desde + 1.5).toFixed(1)},p.y+(n1-.5)*5.); vec3 ve=mix(${f(matorral)},${f(seco)},smoothstep(.35,.75,n1*.6+n2*.4))*(.45+.55*n2+.55*n3*cerca)*(.7+.6*u.x);
    diffuseColor.rgb=mix(mix(r,ar,s),ve,v)*(1.-.3*uMojado); gG=mix(gG,vec3(t.y-.5,0.,t.z-.5)*.25+vec3(u.y-.5,0.,u.z-.5)*.35*cerca,s); gG=mix(gG,vec3(vnoise(p.xz*2.3)-.5,0.,vnoise(p.xz*2.3+19.)-.5)*1.6+vec3(u.y-.5,0.,u.z-.5),v); gMar=mix(mix(gMar,moja,s),0.,v); }`, rough: RUGOSO, normal: EMPUJA }); };

/**
 * Madera y metal pintados que ya vivieron: pintura descascarada, óxido que escurre y mugre en la línea de agua.
 * Usa el color de pintar(). Un color casi negro se vuelve vidrio. tablas: juntas horizontales cada tantos metros.
 */
export const materialGastado = (mundo, { desgaste = .5, tablas = 0, linea = -1e3, escala = 1 } = {}) => { const d = x => x.toFixed(3); return mundo.material(new THREE.MeshStandardMaterial({ roughness: .62 }), { shaded: true, uniforms: { uRoca: { value: texturaRoca() }, uGastado: llave(mundo, 'gastado', { nombre: 'Uso y óxido', donde: 'madera y metal pintados', debeVerse: 'pintura levantada, tablones y óxido que escurre', costo: 'medio' }) }, pars: `uniform float uGastado; ${TRI} float gPela=0.,gVid=0.,gMug=0.,gAlto=0.;`,
  color: `if(uGastado>.5) { vec3 p=vOwn*${d(escala)}, w=pesos(normalize(vOwnN)), a1,a2; vec4 a=tri(p,w,.21,a1), b=tri(p+2.7,w,.9,a2); gVid=step(dot(vTone.rgb,vec3(.333)),.016);
    float corre=texture2D(uRoca,vec2((p.x+p.z)*.55,p.y*.045)).x, lado=1.-w.y; float m=a.x*.55+b.x*.45; gPela=smoothstep(${d(.98 - desgaste * .55)},${d(1.02 - desgaste * .55)},m+.12*b.w)*(1.-gVid); vec3 base=diffuseColor.rgb;
    base*=.80+.35*b.x; base*=1.-.35*lado*smoothstep(.45,.75,corre); vec3 abajo=mix(vec3(.12,.098,.075),vec3(.21,.19,.165),b.x); base=mix(base,abajo,gPela); float oxido=lado*smoothstep(.62,.82,corre)*smoothstep(.42,.6,a.x)*${d(Math.min(1, desgaste * 1.3))}; base=mix(base,vec3(.17,.062,.02),oxido*.65*(1.-gVid));
    ${tablas ? `float j=abs(fract(vOwn.y/${d(tablas)})-.5)*2.; float junta=smoothstep(.90,.98,j)*lado*(1.-gVid); base*=1.-.6*junta; gAlto-=junta*.02;` : ''}
    gMug=smoothstep(${d(linea + .28)},${d(linea)},vOwn.y+(a.x-.5)*.25); base=mix(base,vec3(.045,.052,.03)*(.6+.8*b.x),gMug*.85); diffuseColor.rgb=mix(base,diffuseColor.rgb,gVid)*(1.-.22*uMojado); gAlto+=(b.x-.5)*.010-gPela*.006; }`,
  rough: 'roughnessFactor=mix(mix(mix(.55,.9,gPela),.3,max(gMug*.6,uMojado*.65)),.05,gVid);',
  normal: '{ vec3 X=dFdx(-vViewPosition),Y=dFdy(-vViewPosition),A=cross(Y,normal),B=cross(normal,X); float D=dot(X,A); if(abs(D)>1e-12) normal=normalize(abs(D)*normal-sign(D)*(dFdx(gAlto)*A+dFdy(gAlto)*B)*(1.-gVid)); }' }); };

/** Peñasco de mar: bloques cortados, repisas y base ancha. Va con materialRoca. */
export function penasco({ semilla = 1, tam = 1, alto = 1.2, detalle = 18 } = {}) { const g = new THREE.IcosahedronGeometry(1, detalle), p = g.attributes.position, z = random(semilla), s = z() * 60, v = new THREE.Vector3(), cortes = Array.from({ length: 13 }, () => [new THREE.Vector3(z() - .5, (z() - .35) * .8, z() - .5).normalize(), .6 + z() * .3]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let k = 1; for (const [n, d] of cortes) { const q = v.dot(n); if (q > d) k = Math.min(k, d / q); } const y = v.y * k, rep = (y + fbm(v.x * 1.5 + s, v.z * 1.5, 2) * .3) * 5, esc = rep - Math.floor(rep); k *= .9 + .10 * smooth(.0, .35, esc) * smooth(1, .75, esc) + (fbm(v.x * 2.6 + s + v.y, v.z * 2.6 - v.y * 1.9 + s, 5) - .5) * .5; const ancho = 1 + .35 * smooth(.1, -.7, v.y); p.setXYZ(i, v.x * k * tam * ancho, v.y * k * tam * alto, v.z * k * tam * ancho); }
  const q = g.index ? g.toNonIndexed() : g; suavizar(q); return pintar(q, '#ffffff', { variar: 0, sombra: .35 }); }

/** Estela que vive dentro del agua: espuma revuelta detrás de la hélice y dos brazos que se abren. Pásala a crearAgua({ estela }). */
export function crearEstelaMar(mundo, { ancho = 130, px = 1024, largo = 240 } = {}) {
  const rt = new THREE.WebGLRenderTarget(px, px, { depthBuffer: false }), en = { value: new THREE.Vector4(0, 0, ancho, 1) }, uAhora = { value: 0 }, pos = new Float32Array(largo * 6), dir = new Float32Array(largo * 8), g = new THREE.BufferGeometry(), ix = []; for (let i = 0; i < largo - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('dir', new THREE.BufferAttribute(dir, 4)); g.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uEn: en, uAhora }, vertexShader: 'attribute vec4 dir; uniform vec4 uEn; uniform float uAhora; varying float vL,vE,vM,vF; void main(){ vE=max(uAhora-dir.w,0.); vF=position.y; vM=1.1+min(vE*1.15,15.); vL=dir.z; vec2 p=position.xz+dir.xy*dir.z*vM; gl_Position=vec4((p-uEn.xy)/uEn.z*2.,0.,1.); }',
    fragmentShader: 'varying float vL,vE,vM,vF; void main(){ float x=abs(vL)*vM, c=smoothstep(1.+vE*.13,.15,x)*exp(-vE*.19)*(1.-.25*smoothstep(0.,1.5,vE)), b=smoothstep(.72,.9,abs(vL))*smoothstep(1.,.93,abs(vL))*exp(-vE*.26)*.75*smoothstep(.2,1.2,vE); gl_FragColor=vec4(clamp((c+b)*vF,0.,1.),b*vF,0.,1.); }' });
  mundo.capas.agregar('estela', { nombre: 'Estela', donde: 'agua detrás del barco', debeVerse: 'espuma revuelta que se abre en dos brazos y se apaga', alCambiar: si => { en.value.w = si ? 1 : 0; } });
  const malla = new THREE.Mesh(g, mat), escena = new THREE.Scene(), ojo = new THREE.Camera(); malla.frustumCulled = false; escena.add(malla); let n = 0, ux = 1e9, uz = 1e9; const fondo = new THREE.Color();
  return { textura: rt.texture, en, reiniciar() { n = 0; ux = 1e9; g.setDrawRange(0, 0); },
    /** Llámalo en cada cuadro con la popa, el rumbo y qué tan rápido va (0 a 1). */
    cuadro(x, z, rumbo, fuerza, t) { uAhora.value = t; if (Math.hypot(x - ux, z - uz) > .55) { if (Math.hypot(x - ux, z - uz) > 12) n = 0; if (n === largo) { pos.copyWithin(0, 6); dir.copyWithin(0, 8); n--; } const c = Math.cos(rumbo), s = -Math.sin(rumbo); pos.set([x, fuerza, z, x, fuerza, z], n * 6); dir.set([c, s, -1, t, c, s, 1, t], n * 8); n++; ux = x; uz = z; g.attributes.position.needsUpdate = g.attributes.dir.needsUpdate = true; g.setDrawRange(0, Math.max(0, n - 1) * 6); }
      const q = ancho / px * 4; en.value.x = Math.round(x / q) * q; en.value.y = Math.round(z / q) * q; const R = mundo.renderer, a = R.getClearAlpha(); R.getClearColor(fondo); R.setRenderTarget(rt); R.setClearColor(0, 1); R.clear(); R.render(escena, ojo); R.setRenderTarget(null); R.setClearColor(fondo, a); },
    desmontar() { rt.dispose(); g.dispose(); mat.dispose(); } };
}
