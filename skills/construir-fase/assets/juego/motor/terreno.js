// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
import * as THREE from 'three';
import { clamp } from './mate.js';

// terreno.js: tierra vista hasta el horizonte. altura(x,z) en metros es la única verdad: la usan la malla, los choques,
// la cámara y todo lo que se coloca encima. techo: el punto más alto; si lo das, la sombra larga se calcula más rápido.
export function crearTerreno(world, { altura, height = altura, mat, size = 8192, leaf = 64, cells = 40, detail = 1.5, techo = Infinity }) {
  const group = new THREE.Group(), live = new Map(), s = world.sunDir, flatSun = Math.hypot(s.x, s.z) || 1e-3, climb = s.y / flatSun, sx = s.x / flatSun, sz = s.z / flatSun; world.scene.add(group);
  let want = new Map(), job = null, key = '';
  const lit = (x, z, y) => { let open = 1; for (let d = 5; d < 900 && y + climb * d < techo; d *= 1.38) { const over = height(x + sx * d, z + sz * d) - (y + climb * d); open = Math.min(open, .5 - over / (d * .05 + .5)); if (open <= 0) return 0; } return clamp(open); }; // sombras largas ya calculadas: cuánto tapan el sol los cerros
  const index = (() => { const n = cells + 3, a = []; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const p = j * n + i; a.push(p, p + n, p + 1, p + 1, p + n, p + n + 1); } return new THREE.BufferAttribute(new Uint16Array(a), 1); })();
  function* build(x0, z0, w) { // una fila a la vez, para repartir el trabajo entre cuadros
    const n = cells + 3, q = w / cells, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), sunlit = new Float32Array(n * n);
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) {
      const k = j * n + i, x = x0 + clamp(i - 1, 0, cells) * q, z = z0 + clamp(j - 1, 0, cells) * q, y = height(x, z), e = Math.max(.6, q * .7), nx = height(x - e, z) - height(x + e, z), nz = height(x, z - e) - height(x, z + e), l = Math.hypot(nx, 2 * e, nz);
      const edge = i === 0 || j === 0 || i === n - 1 || j === n - 1; pos.set([x - x0, y - (edge ? q * 1.2 : 0), z - z0], k * 3); nor.set([nx / l, 2 * e / l, nz / l], k * 3); sunlit[k] = lit(x, z, y + .3); } yield; } // la orilla hundida tapa grietas entre tamaños
    const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('lit', new THREE.BufferAttribute(sunlit, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.position.set(x0, 0, z0); m.receiveShadow = w <= leaf * 2; m.updateMatrixWorld(); m.matrixAutoUpdate = false; return m;
  }
  function plan(px, pz) { // cuadros chicos cerca, grandes lejos
    const out = new Map(), c = Math.floor(px / size), d = Math.floor(pz / size);
    const split = (x, z, w) => { const dx = Math.max(x - px, 0, px - x - w), dz = Math.max(z - pz, 0, pz - z - w); if (Math.hypot(dx, dz) > size * 1.05) return; if (w > leaf && Math.hypot(dx, dz) < w * detail) { const h = w / 2; split(x, z, h); split(x + h, z, h); split(x, z + h, h); split(x + h, z + h, h); } else out.set(`${x},${z},${w}`, [x, z, w]); };
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) split((c + i) * size, (d + j) * size, size); return out;
  }
  function* work() { for (const [k, a] of want) if (!live.has(k)) { const g = build(...a); let r; while (!(r = g.next()).done) yield; r.value.visible = false; group.add(r.value); live.set(k, r.value); yield; }
    for (const [k, m] of live) if (want.has(k)) m.visible = true; else { group.remove(m); m.geometry.dispose(); live.delete(k); } } // lo nuevo aparece junto: nunca un hueco
  return { group, height, lit: (x, z) => lit(x, z, height(x, z) + .3), normal(x, z, out = new THREE.Vector3(), e = .8) { return out.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); },
    update(x, z, ms = 3) { const k = Math.round(x / leaf) + ',' + Math.round(z / leaf); if (k !== key && !job) { key = k; want = plan(Math.round(x / leaf) * leaf, Math.round(z / leaf) * leaf); job = work(); } const end = performance.now() + ms; while (job && performance.now() < end) if (job.next().done) job = null; },
    get busy() { return !!job; } };
}


// Color del suelo por altura y pendiente: arena abajo, pasto en lo plano, roca en lo empinado. `mar` moja la orilla.
// sand y grains son hojas de textura opcionales; sin ellas usa ruido calculado. marks es lo que devuelve crearHuellas().
export function materialSuelo(world, { base = [.78, .47, .27], shade = [.60, .30, .19], ripples = .5, grain = .5, glint = 1, wind = [.35, .94], soft = .35, roughness = .92, sand = null, grains = null, tile = 4.6, marks = null, pasto = null, pastoDesde = 3, roca = null, rocaPendiente = .8, mar = -1e4 } = {}) {
  const f = x => Number(x).toFixed(4), v = a => `vec3(${a.map(f)})`, wl = Math.hypot(...wind), w = `vec2(${f(wind[0] / wl)},${f(wind[1] / wl)})`, none = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); none.needsUpdate = true;
  return world.material(new THREE.MeshStandardMaterial({ roughness, metalness: 0 }), { baked: true, uniforms: { uSand: { value: sand ?? none }, uGrain: { value: grains ?? none }, uMarks: { value: marks?.texture ?? none }, uMarkAt: marks?.at ?? { value: new THREE.Vector4(0, 0, 1e-3, 0) } },
    pars: `uniform sampler2D uSand,uGrain,uMarks; uniform vec4 uMarkAt; vec3 gN; vec2 gB; float gPx,gHigh=.5,gCalm=0.,gShut=1.,gWall=0.,gMoja=0.;
      const vec2 W=${w}; vec2 toWind(vec2 p){ return vec2(dot(p,W),dot(p,vec2(-W.y,W.x))); } vec2 fromWind(vec2 g){ return W*g.x+vec2(-W.y,W.x)*g.y; }
      // Dos lecturas de la hoja a distinto tamaño, mezcladas con ruido, para que nadie vea dónde se repite.
      vec3 rippled(vec2 p){ vec2 q=toWind(p)+vec2(vnoise(p*.13),vnoise(p*.13+9.))*1.6; float m=smoothstep(.35,.65,vnoise(p*.09+4.)); vec3 a=texture2D(uSand,q/${f(tile)}).xyz, b=texture2D(uSand,vec2(q.x+q.y*.12,q.y-q.x*.12)/${f(tile * 1.47)}+.37).xyz; return mix(a,b,m); }
      vec2 mark(vec2 p){ vec2 u=(p-uMarkAt.xy)/uMarkAt.z+.5; vec2 e=smoothstep(.5,.46,abs(u-.5)); vec4 t=texture2D(uMarks,u); return vec2((t.r-.5)*.4,t.g)*e.x*e.y; } // altura en metros y cuánto se borraron las ondas
      float glints(vec2 p, vec3 h, vec3 n, float px){ float l=log2(max(px*2.6,.012)), i=floor(l), s=0.; vec2 want=h.xz/max(h.y,.05)-n.xz/max(n.y,.05); for(int k=0;k<2;k++){ float z=exp2(i+float(k)); vec2 q=p/z, c=floor(q); float a=h21(c+i*7.),b=h21(c+11.3),e=h21(c+27.1); vec2 tilt=(vec2(a,b)-.5)*1.5; float on=smoothstep(.17,.02,length(want-tilt))*smoothstep(.34,.08,length(q-c-.5-(vec2(b,e)-.5)*.5))*step(.45,e); s+=on*(k==0?1.-(l-i):l-i); } return s; }`,
    color: `{ vec3 dx=dFdx(vWP),dy=dFdy(vWP); gN=inverseTransformDirection(normalize(vNormal),viewMatrix); gPx=length(fwidth(vWP.xz)); vec2 p=vWP.xz; float away=length(vWP-cameraPosition);
      gWall=smoothstep(.93,.86,gN.y); float patchy=smoothstep(.22,.62,fbm(p*.045)); // en una cara muy inclinada la arena ya resbaló: ahí no hay ondas
      vec3 t=rippled(p); float k=${f(ripples)}*(1.-gWall)*(.30+.70*patchy); vec2 M=mark(p); k*=1.-M.y; gHigh=mix(.5,t.z,k); gB=fromWind((t.xy-.5)*2.)*k*1.15;
      vec2 gq=p*1.9; vec3 g=texture2D(uGrain,gq).xyz, g2=texture2D(uGrain,p*.31+.2).xyz; float near=smoothstep(14.,3.,away); gB+=((g.xy-.5)*near*(1.+.8*M.y)+(g2.xy-.5)*.55)*${f(grain * .9)};
      if(gWall>0.){ vec2 dn=normalize(gN.xz+1e-4); vec2 q=vec2(dot(p,vec2(-dn.y,dn.x))*1.3,dot(p,dn)*.12); vec3 s=texture2D(uGrain,q*.5).xyz; gB+=vec2(-dn.y,dn.x)*(s.x-.5)*.9*gWall; }
      if(M.y>.004||abs(M.x)>.0005){ float e=max(uMarkAt.z/uMarkAt.w,gPx*.7); gB+=vec2(mark(p+vec2(e,0.)).x-mark(p-vec2(e,0.)).x,mark(p+vec2(0.,e)).x-mark(p-vec2(0.,e)).x)/(2.*e); }
      float climb=uSun.y/length(uSun.xz); vec2 S=normalize(uSun.xz); // con sol bajo, las formas chicas se dan sombra
      if(away<26.){ float o=0., fade=smoothstep(26.,10.,away); for(int i=1;i<=3;i++){ float d=float(i)*.022; o=max(o,(rippled(p+S*d).z-t.z)*k*.030-climb*d*.8); } gShut=1.-smoothstep(0.,.006,o)*.75*fade; float m=0.; if(M.y>.004||abs(M.x)>.0005) for(int i=1;i<=6;i++){ float d=float(i)*.05; m=max(m,mark(p+S*d).x-M.x-climb*d*.8); } gShut*=1.-smoothstep(0.,.02,m)*.8; }
      float big=fbm(p*.013), tone=smoothstep(.3,.75,big+.25*vnoise(p*.21)); diffuseColor.rgb=mix(${v(shade)},${v(base)},.35+.65*tone); diffuseColor.rgb*=mix(.80,1.14,gHigh)*(.95+.10*g2.z)*(1.-.16*(1.-g.z)*near); diffuseColor.rgb*=1.-.22*smoothstep(0.,-.03,M.x)*M.y;
      ${pasto ? `{ float borde=vWP.y+(vnoise(p*.11)-.5)*3.+(vnoise(p*.9)-.5)*.8, v=smoothstep(${f(pastoDesde - .6)},${f(pastoDesde + 1.4)},borde)*smoothstep(.72,.86,gN.y); float mata=vnoise(p*3.1)*.6+vnoise(p*9.)*.4; diffuseColor.rgb=mix(diffuseColor.rgb,${v(pasto)}*(.62+.7*mata)*(.8+.4*big),v); gB=mix(gB,(vec2(vnoise(p*7.),vnoise(p*7.+31.))-.5)*.9*smoothstep(60.,8.,away),v); }` : ''}
      ${roca ? `{ float r=smoothstep(${f(rocaPendiente + .06)},${f(rocaPendiente - .1)},gN.y+(vnoise(p*.35)-.5)*.14); float veta=vnoise(vec2(vWP.y*1.7+vnoise(p*.3)*2.,dot(p,vec2(.05)))); diffuseColor.rgb=mix(diffuseColor.rgb,${v(roca)}*(.55+.75*veta)*(.8+.4*vnoise(p*2.3)),r); gB=mix(gB,(vec2(vnoise(p*2.1+vWP.y*2.),vnoise(p*2.1+17.-vWP.y*2.))-.5)*.8*smoothstep(160.,10.,away),r); }` : ''}
      gMoja=max(smoothstep(${f(mar + 1.5)},${f(mar + .3)},vWP.y+(vnoise(p*.4)-.5)*.5),uMojado*.75); diffuseColor.rgb*=1.-.42*gMoja; }`,
    rough: `roughnessFactor=mix(roughnessFactor,.34,gMoja*.8);`,
    normal: `normal=normalize(normal-(viewMatrix*vec4(gB.x,0.,gB.y,0.)).xyz);`,
    light: `{ vec3 n=inverseTransformDirection(normal,viewMatrix), r=normalize(vWP-cameraPosition), h=normalize(uSun-r); float L=vLit*gShut, through=pow(max(dot(r,uSun),0.),4.);
      outgoingLight-=reflectedLight.directDiffuse*(1.-gShut); outgoingLight+=diffuseColor.rgb*uSunCol*L*(${f(soft * .35)}*smoothstep(-.45,.4,dot(n,uSun))*(1.-max(dot(n,uSun),0.))+${f(soft * .5)}*through*pow(clamp(1.-dot(n,-r),0.,1.),3.));
      outgoingLight+=uSunCol*L*glints(vWP.xz,h,n,gPx)*${f(glint * 1.5)}*smoothstep(45.,6.,length(vWP-cameraPosition))*smoothstep(-.05,.2,dot(n,uSun)); }` });
}


export function crearHuellas(world, { size = 52, px = 2048, length = 900, lines = 2 } = {}) {
  const rt = new THREE.WebGLRenderTarget(px, px, { depthBuffer: false, generateMipmaps: false }), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, .1, 10), at = { value: new THREE.Vector4(0, 0, size, px) }; cam.up.set(0, 0, 1); rt.texture.anisotropy = 8;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec3 side; varying vec3 vS; void main(){ vS=side; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vS; void main(){ float e=abs(vS.x), cut=smoothstep(.62,.08,e), berm=smoothstep(.30,.66,e)*smoothstep(1.,.62,e); float h=-cut*vS.z+berm*vS.z*.38; gl_FragColor=vec4(.5+h/.4,smoothstep(1.,.6,e),0.,smoothstep(1.,.82,e)*vS.y); }` });
  const rows = Array.from({ length: lines }, () => { const g = new THREE.BufferGeometry(), pos = new Float32Array(length * 6), side = new Float32Array(length * 6), ix = []; for (let i = 0; i < length - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('side', new THREE.BufferAttribute(side, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; scene.add(m); return { g, pos, side, n: 0 }; });
  return { texture: rt.texture, at, add(k, x, z, dx, dz, on, width = .2, depth = .06) { const r = rows[k]; if (r.n === length) { r.pos.copyWithin(0, 6); r.side.copyWithin(0, 6); r.n--; } const l = Math.hypot(dx, dz) || 1, a = -dz / l * width, b = dx / l * width; r.pos.set([x - a, 0, z - b, x + a, 0, z + b], r.n * 6); r.side.set([-1, on, depth, 1, on, depth], r.n * 6); r.n++; r.g.setDrawRange(0, Math.max(0, r.n - 1) * 6); r.g.attributes.position.needsUpdate = r.g.attributes.side.needsUpdate = true; },
    clear() { for (const r of rows) { r.n = 0; r.g.setDrawRange(0, 0); } }, update(x, z) { const t = size / px * 4; x = Math.round(x / t) * t; z = Math.round(z / t) * t; at.value.x = x; at.value.y = z; cam.position.set(x, 5, z); cam.lookAt(x, 0, z); cam.projectionMatrix.elements[0] = -2 / size; const c = world.renderer.getClearColor(new THREE.Color()), a = world.renderer.getClearAlpha(); world.renderer.setRenderTarget(rt); world.renderer.setClearColor(0x800000, 1); world.renderer.clear(); world.renderer.render(scene, cam); world.renderer.setRenderTarget(null); world.renderer.setClearColor(c, a); } };
}

