// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// mundo.js: cielo, luz, sombra, imagen final y reloj del juego.
// Una sola función de cielo ilumina todo: la bóveda, la niebla, la luz ambiente y las partículas leen la misma paleta,
// así que cualquier objeto que agregues ya pertenece a la escena. Regla: todo material pasa por mundo.material().
import * as THREE from 'three';
import { clamp, lerp, smooth } from './mate.js';

// Paletas en luz lineal, no en colores de pantalla (por eso hay valores mayores que 1).
export const PALETAS = {
  atardecer: { sun: [-.42, .17, -.89], sunColor: [1, .53, .27], power: 7.2, zenith: [.05, .13, .34], horizon: [.64, .32, .25], glow: [1.25, .47, .15], ground: [.30, .17, .13], haze: .00036, hazeHeight: 130, exposure: .72, shade: [.93, .97, 1.1], stars: .0 },
  mediodia: { sun: [.45, .74, -.5],   sunColor: [1, .95, .86], power: 9.4, zenith: [.10, .30, .78], horizon: [.62, .78, .95], glow: [.55, .5, .4],   ground: [.30, .29, .26], haze: .00016, hazeHeight: 300, exposure: .62, shade: [.96, 1, 1.08], stars: 0 },
  amanecer: { sun: [.5, .13, -.85],   sunColor: [1, .62, .46], power: 8,  zenith: [.17, .24, .47], horizon: [.92, .62, .62], glow: [1.2, .55, .42], ground: [.28, .24, .28], haze: .0007,  hazeHeight: 110, exposure: .9,  shade: [.92, .95, 1.1], stars: .12 },
  noche: { sun: [-.4, .42, -.8],   sunColor: [.58, .74, 1], power: 2.6, zenith: [.010, .019, .046], horizon: [.055, .095, .15], glow: [.11, .15, .21], ground: [.03, .045, .07], haze: .00045, hazeHeight: 180, exposure: 1.3, shade: [.97, 1, 1.04], stars: 1 },
  nublado: { sun: [.35, .5, -.79], sunColor: [.9, .95, 1], power: 3.2, zenith: [.24, .32, .42], horizon: [.55, .62, .68], glow: [.16, .16, .15], ground: [.2, .22, .22], haze: .0006, hazeHeight: 260, exposure: .84, shade: [.95, 1, 1.05], stars: 0, clouds: 1.6 },
  tormenta: { sun: [.35, .5, -.79], sunColor: [.7, .82, .95], power: 1.2, zenith: [.045, .068, .092], horizon: [.17, .22, .25], glow: [.05, .055, .06], ground: [.06, .075, .08], haze: .0016, hazeHeight: 240, exposure: 1.12, shade: [.92, 1, 1.06], stars: 0, clouds: 1.7 },
};
const SKY = /* glsl */`
uniform vec3 uSun,uSunCol,uZenith,uHorizon,uGlow,uGround; uniform float uTime,uHaze,uHazeH,uNiebla,uMojado,uDestello;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
// La luz del cielo hacia d. Todos le preguntan a esta función.
vec3 skyLight(vec3 d){ float y=max(d.y,0.), s=max(dot(d,uSun),0.), low=exp(-y*3.2);
  vec3 c=mix(uZenith,uHorizon,exp(-y*5.2)); return c+uHorizon*uDestello*(.6+1.6*exp(-y*2.))+uGlow*(.30*pow(s,5.)+.55*pow(s,28.)+1.1*pow(s,260.))*mix(.45,1.,low); }
// La niebla vive abajo: densa en los valles, delgada en lo alto. Toma el color del cielo que tiene detrás.
vec3 haze(vec3 c, vec3 p, vec3 eye){ vec3 v=p-eye; float d=length(v); vec3 r=v/max(d,1e-3);
  float k=r.y*d/uHazeH, t=abs(k)>1e-3?(1.-exp(-clamp(k,-30.,30.)))/k:1., a=1.-exp(-d*uHaze*exp(-clamp(eye.y/uHazeH,-1.,8.))*t);
  a=max(a,smoothstep(5200.,7800.,d)); return mix(c,skyLight(normalize(vec3(r.x,max(r.y,.015),r.z))),clamp(a*uNiebla,0.,1.)); }`;

// Algunos equipos (el simulador de iPhone, por ejemplo) comparan mal la sombra suave y dejan todo a oscuras. En vez de
// adivinar por el nombre del aparato, se dibuja una loseta a pleno sol: si sale negra, se usan sombras simples.
function sombraQueSirve(renderer) {
  const s = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 10), sol = new THREE.DirectionalLight('#fff', 3), t = new THREE.WebGLRenderTarget(4, 4), px = new Uint8Array(64), g = new THREE.PlaneGeometry(2, 2), caja = new THREE.BoxGeometry(.2, .2, .2), m = new THREE.MeshLambertMaterial(); c.position.z = 5; sol.position.set(0, 0, 5); sol.castShadow = true; sol.shadow.mapSize.set(64, 64); Object.assign(sol.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: .5, far: 9 }); sol.shadow.bias = -.01;
  const loseta = new THREE.Mesh(g, m), estorbo = new THREE.Mesh(caja, m); loseta.receiveShadow = true; estorbo.castShadow = true; estorbo.position.set(1.7, 1.7, 1); s.add(loseta, estorbo, sol); // la caja da sombra fuera de la loseta
  const luz = tipo => { renderer.shadowMap.type = tipo; sol.shadow.map?.dispose(); sol.shadow.map = null; m.needsUpdate = true; renderer.setRenderTarget(t); renderer.render(s, c); renderer.readRenderTargetPixels(t, 0, 0, 4, 4, px); renderer.setRenderTarget(null); return px[20]; };
  const sirve = luz(THREE.PCFShadowMap) > 60 ? THREE.PCFShadowMap : luz(THREE.BasicShadowMap) > 60 ? THREE.BasicShadowMap : null;
  sol.dispose(); t.dispose(); g.dispose(); caja.dispose(); m.dispose(); return sirve;
}

export function crearMundo(canvas, { palette = 'mediodia', far = 9000 } = {}) {
  const P = structuredClone(typeof palette === 'string' ? PALETAS[palette] : palette); P.clouds ??= 1;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.NoToneMapping; const tipoSombra = sombraQueSirve(renderer); renderer.shadowMap.type = tipoSombra ?? THREE.PCFShadowMap; renderer.shadowMap.enabled = tipoSombra !== null; // sin ninguna que sirva, mejor sin sombras que a oscuras
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .2, far);
  const v3 = a => new THREE.Vector3(...a), sunDir = v3(P.sun).normalize();
  const uniforms = { uSun: { value: sunDir }, uSunCol: { value: v3(P.sunColor).multiplyScalar(P.power / Math.PI) }, uZenith: { value: v3(P.zenith) }, uHorizon: { value: v3(P.horizon) }, uGlow: { value: v3(P.glow) }, uGround: { value: v3(P.ground) }, uTime: { value: 0 }, uHaze: { value: P.haze }, uHazeH: { value: P.hazeHeight }, uNiebla: { value: 1 }, uMojado: { value: 0 }, uDestello: { value: 0 } };

  // Cualquier material de three.js entra al mundo por aquí. Acepta GLSL en los lugares de siempre:
  // vars (las dos etapas), vertex (cambia `transformed`), color (`diffuseColor.rgb`), normal (en espacio de cámara),
  // rough y light (`outgoingLight`). vWP es la posición en el mundo.
  // baked: multiplica el sol por el atributo `lit`. shaded: usa el atributo `tone` (color y sombra de contacto).
  let made = 0;
  function material(m, x = {}) {
    const id = 'w' + made++; m.customProgramCacheKey = () => id;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, uniforms, x.uniforms);
      const vars = `varying vec3 vWP; ${x.baked ? 'varying float vLit;' : ''} ${x.shaded ? 'varying vec4 vTone; varying vec3 vOwn,vOwnN;' : ''}\n${x.vars ?? ''}\n`;
      s.vertexShader = `${vars}${x.baked ? 'attribute float lit;' : ''}${x.shaded ? 'attribute vec4 tone;' : ''}\nuniform float uTime;\n${x.attributes ?? ''}\n` + s.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${x.baked ? 'vLit=lit;' : ''}${x.shaded ? 'vTone=vec4(tone.rgb*tone.rgb,tone.a); vOwn=position; vOwnN=normal;' : ''}\n${x.vertex ?? ''}`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wp_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp_=instanceMatrix*wp_;\n#endif\nvWP=(modelMatrix*wp_).xyz;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${vars}${SKY}\n${x.pars ?? ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${x.shaded ? 'diffuseColor.rgb*=vTone.rgb;' : ''}${x.color ?? ''}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${x.rough ?? ''}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${x.normal ?? ''}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${x.baked ? 'reflectedLight.directDiffuse*=vLit; reflectedLight.directSpecular*=vLit;' : ''}${x.shaded ? 'reflectedLight.indirectDiffuse*=vTone.a; reflectedLight.indirectSpecular*=vTone.a*vTone.a; reflectedLight.directDiffuse*=mix(.55,1.,smoothstep(.0,.5,vTone.a));' : ''}`)
        .replace('#include <opaque_fragment>', `${x.light ?? ''}\noutgoingLight=haze(outgoingLight,vWP,cameraPosition);\n#include <opaque_fragment>`);
    };
    return m;
  }

  const loading = [], loader = new THREE.TextureLoader();
  function texture(url, { repeat = true, sharp = 8 } = {}) { const t = new THREE.Texture(); t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = Math.min(sharp, renderer.capabilities.getMaxAnisotropy()); t.minFilter = THREE.LinearMipmapLinearFilter; loading.push(loader.loadAsync(url).then(i => { t.image = i.image; t.needsUpdate = true; renderer.initTexture(t); })); return t; }

  // El cielo se dibuja al final, solo donde no hay nada más.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...uniforms, uStars: { value: P.stars }, uClouds: { value: P.clouds } },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform float uStars,uClouds; ${SKY}
    void main(){ vec3 d=normalize(vD), c=skyLight(d); float s=dot(d,uSun), up=smoothstep(.015,.16,d.y);
      vec2 q=d.xz/(d.y+.16); // nube alta y delgada, peinada por el viento, más clara hacia el sol
      vec2 cq=vec2(q.x*.55+q.y*.2,q.y*1.9)+uTime*.004+fbm(q*1.1)*.9; float n=fbm(cq)+.10*(fbm(cq*vec2(5.,3.)+3.)-.5), edge=fbm(cq+normalize(uSun.xz-d.xz+1e-3)*.11), k=clamp(smoothstep(.46,.82,n+max(uClouds-1.,0.)*.45)*up*min(uClouds,1.)*mix(smoothstep(1.,.35,d.y),1.,clamp(uClouds-1.,0.,1.)),0.,1.);
      c=mix(c,uHorizon*.8+uGlow*(.12+.75*pow(max(s,0.),6.))+uSunCol*(.03+.5*clamp((n-edge)*2.2,0.,.4)*(.25+pow(max(s,0.),3.))),k*.66);
      if(uClouds>1.){ float g=uClouds-1.; vec2 w=q*.42+uTime*.0025; vec2 e=vec2(fbm(w*1.7),fbm(w*1.7+7.3)); float a=fbm(w+e*1.25), b=fbm(w*2.9+e*2.1+3.), z=smoothstep(.30,.72,a*.72+b*.28), claro=clamp((fbm(w+e*1.25+normalize(uSun.xz+1e-3)*.14)-a)*3.2,-.6,1.); vec3 panza=mix(uHorizon*1.12+uSunCol*.05,uZenith*.42+uHorizon*.10,z)*(1.-claro*.30); c=mix(c,panza,smoothstep(.0,.22,d.y)*min(g*1.5,1.)*.9); } // nubes bajas: panza oscura, orilla clara hacia el sol
      if(uStars>0.){ vec2 g=vec2(atan(d.z,d.x)*160.,asin(clamp(d.y,-1.,1.))*160.), i=floor(g); float h=h21(i); vec2 o=vec2(h21(i+7.),h21(i+13.))*.6+.2; c+=step(.985,h)*smoothstep(.16,.0,length((g-i-o)*vec2(cos(asin(d.y)),1.)))*uStars*(.4+3.*h21(i+3.))*smoothstep(.0,.25,d.y)*(1.-k); }
      c+=uSunCol*9.*smoothstep(.99985,.99993,s)*(1.-k*.6);
      gl_FragColor=vec4(d.y<0.?mix(c,uGround,smoothstep(0.,-.25,d.y)):c,1.); }` }));
  sky.frustumCulled = false; sky.renderOrder = 100; scene.add(sky);
  // El mismo cielo, desenfocado, como luz que llega de todos lados.
  const pmrem = new THREE.PMREMGenerator(renderer); let ambiente = null; const domo = sky.clone(); domo.material = sky.material.clone(); for (const k in uniforms) domo.material.uniforms[k] = uniforms[k]; domo.material.uniforms.uClouds = sky.material.uniforms.uClouds; domo.material.uniforms.uSunCol = { value: new THREE.Vector3() }; domo.material.uniforms.uDestello = { value: 0 }; domo.material.vertexShader = 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }'; domo.scale.setScalar(10); const cuarto = new THREE.Scene(); cuarto.add(domo);
  function hornearAmbiente() { const antes = ambiente; ambiente = pmrem.fromScene(cuarto, 0, .1, 50); scene.environment = ambiente.texture; scene.environmentIntensity = 1; antes?.dispose(); }
  hornearAmbiente();
  const sun = new THREE.DirectionalLight(new THREE.Color(...P.sunColor), P.power); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .06;
  const reach = 40; Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 420 }); scene.add(sun, sun.target);
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sunDir).normalize(), upward = new THREE.Vector3().crossVectors(sunDir, right);
  function shadowAt(p) { // se mueve de texel en texel; si no, los bordes hormiguean
    const t = 2 * reach / sun.shadow.mapSize.x, en = v => p.x * v.x + p.y * v.y + p.z * v.z, a = Math.round(en(right) / t) * t, b = Math.round(en(upward) / t) * t, c = en(sunDir);
    sun.target.position.set(0, 0, 0).addScaledVector(right, a).addScaledVector(upward, b).addScaledVector(sunDir, c); sun.position.copy(sun.target.position).addScaledVector(sunDir, 200); sun.target.updateMatrixWorld();
  }

  // ---------- la imagen final: luz alta, resplandor, rayos, desenfoque de velocidad, tono y grano ----------
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false; const flat = new THREE.Scene(); flat.add(quad); const eye = new THREE.Camera();
  const pass = (fragmentShader, u) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 vUv;' + fragmentShader });
  const target = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; void main(){ vec3 c=vec3(0.); float w=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec3 s=texture2D(t,vUv+vec2(x,y)*px).rgb; if(!(dot(s,s)<1e8)) s=vec3(0.); /* un píxel roto se regaría por toda la imagen */ s=clamp(s,0.,40.); float k=(2.-abs(float(x)))*(2.-abs(float(y))); if(first>0.) k/=1.+max(s.r,max(s.g,s.b)); c+=s*k; w+=k; } c/=w; if(first>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.75,2.2,l); } gl_FragColor=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
  const up = pass(`uniform sampler2D t,b; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) c+=texture2D(b,vUv+vec2(x,y)*px).rgb*(2.-abs(float(x)))*(2.-abs(float(y)))/16.; gl_FragColor=vec4(texture2D(t,vUv).rgb+c*.85,1.); }`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() } });
  const look = { exposure: P.exposure, bloom: .085, shafts: .075, vignette: .34, grain: .022, saturation: 1.06, sharp: .16, contrast: .22, speed: 0, fade: 0 };
  const finish = pass(`uniform sampler2D t,b; uniform vec3 sunAt,shade; uniform float exposure,bloom,shafts,vignette,grain,saturation,speed,fade,sharp,contrast,time,wide;
    float dice(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
    vec3 tone(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    void main(){ vec2 m=vUv-.5; vec3 c; float r=length(m*vec2(1.,1./wide)), k=speed*smoothstep(.3,.7,r)*.026, o=dice(gl_FragCoord.xy+time*61.);
      if(k>.0008){ c=vec3(0.); for(int i=0;i<8;i++) c+=texture2D(t,vUv-m*k*(float(i)+o)/8.).rgb; c/=8.; } else c=texture2D(t,vUv).rgb;
      if(!(dot(c,c)<1e8)) c=vec3(.5);
      { vec2 p=1./vec2(textureSize(t,0)); vec3 a=texture2D(t,vUv+vec2(p.x,0.)).rgb,b2=texture2D(t,vUv-vec2(p.x,0.)).rgb,d=texture2D(t,vUv+vec2(0.,p.y)).rgb,e=texture2D(t,vUv-vec2(0.,p.y)).rgb, lo=min(min(a,b2),min(d,e)), hi=max(max(a,b2),max(d,e)); c=clamp(c+(c*4.-a-b2-d-e)*sharp,min(lo,c),max(hi,c)); }
      c+=texture2D(b,vUv).rgb*bloom;
      if(sunAt.z>0.){ vec2 s=(sunAt.xy-vUv)*.72; vec3 a=vec3(0.); float w=1.; for(int i=0;i<14;i++){ a+=min(texture2D(b,vUv+s*(float(i)+o)/14.).rgb,vec3(3.))*w; w*=.93; } c+=a/14.*shafts*sunAt.z; }
      c*=exposure*(1.-vignette*smoothstep(.25,.85,r)); float l=dot(c,vec3(.25,.65,.1)); c=mix(vec3(l),c,saturation); c*=mix(shade,vec3(1.),smoothstep(.0,.55,l));
      c=tone(c); c=mix(c,c*c*(3.-2.*c),contrast); c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
      c+=(o-.5)*grain*(1.-.6*min(l,1.)); gl_FragColor=vec4(mix(c,vec3(0.),fade),1.); }`,
    { t: { value: null }, b: { value: null }, sunAt: { value: new THREE.Vector3() }, shade: { value: v3(P.shade) }, time: { value: 0 }, wide: { value: 1 }, ...Object.fromEntries(Object.keys(look).map(k => [k, { value: 0 }])) });
  let hdr, mips = [], ups = [], W = 0, H = 0;
  const show = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(flat, eye); };

  // ---------- calidad: se mide, no se adivina por el nombre del aparato ----------
  const RUNGS = [[.55, 0, 1024], [.7, 0, 1024], [.85, 2, 2048], [1, 4, 2048], [1.35, 4, 4096], [1.75, 4, 4096], [2, 4, 4096]]; // píxeles por píxel CSS, muestras, sombra
  const small = matchMedia('(hover: none) and (pointer: coarse)').matches; let began = false, rung = small ? 1 : 4, wait = 4, good = 0, bad = 0; const late = [];
  try { const k = localStorage.getItem('quality'); if (k !== null) rung = clamp(+k || 0, 0, RUNGS.length - 1); } catch {}
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, [s, samples, shadow] = RUNGS[rung], k = Math.min(s * (small ? 1.7 : 1), Math.max(1, devicePixelRatio), Math.sqrt(5.2e6 / (w * h)));
    W = Math.max(8, Math.round(w * k)); H = Math.max(8, Math.round(h * k)); renderer.setPixelRatio(1); renderer.setSize(W, H, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    [hdr, ...mips, ...ups].forEach(t => t?.dispose()); hdr = target(W, H, { samples, depthBuffer: true }); mips = []; ups = [];
    for (let i = 1; i <= 6; i++) { mips.push(target(Math.max(2, W >> i), Math.max(2, H >> i))); if (i < 6) ups.push(target(Math.max(2, W >> i), Math.max(2, H >> i))); }
    if (sun.shadow.mapSize.x !== shadow) { sun.shadow.mapSize.set(shadow, shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  }
  function judge(dt) { // sube despacio y baja rápido; tras cada subida fallida espera más, para no brincar entre dos niveles
    if (dt > .25) return; late.push(dt); if (late.length < (began ? 60 : 24)) return; const slow = late.filter(x => x > .0215).length / late.length; began = true; late.length = 0; const was = rung;
    if (slow > .25) { good = 0; if (++bad > 1 && rung) { rung--; bad = 0; wait = Math.min(wait * 2, 600); } } else { bad = 0; if (slow < .04 && ++good > wait && rung < RUNGS.length - 1) { rung++; good = 0; } }
    if (rung !== was) { resize(); try { localStorage.setItem('quality', rung); } catch {} }
  }
  const at = new THREE.Vector3();
  renderer.info.autoReset = false;
  function render() { renderer.info.reset();
    renderer.setRenderTarget(hdr); renderer.render(scene, camera); let src = hdr.texture, w = W, h = H;
    mips.forEach((m, i) => { down.uniforms.t.value = src; down.uniforms.px.value.set(1 / w, 1 / h); down.uniforms.first.value = i ? 0 : 1; show(down, m); src = m.texture; w = m.width; h = m.height; });
    for (let i = ups.length - 1; i >= 0; i--) { const b = i === ups.length - 1 ? mips[i + 1] : ups[i + 1]; up.uniforms.t.value = mips[i].texture; up.uniforms.b.value = b.texture; up.uniforms.px.value.set(1 / b.width, 1 / b.height); show(up, ups[i]); }
    at.copy(sunDir).multiplyScalar(5000).add(camera.position).project(camera); const u = finish.uniforms, f = camera.getWorldDirection(new THREE.Vector3()).dot(sunDir);
    u.t.value = hdr.texture; u.b.value = ups[0].texture; u.sunAt.value.set(at.x * .5 + .5, at.y * .5 + .5, smooth(.35, .8, f)); u.wide.value = camera.aspect; u.time.value = uniforms.uTime.value % 7; for (const k in look) u[k].value = look[k] * (POR_CAPA[k] && !capas.activa(POR_CAPA[k]) ? 0 : 1); u.shade.value.set(...(capas.activa('color') ? P.shade : [1, 1, 1])); if (!capas.activa('color')) u.saturation.value = 1; u.exposure.value *= 1 + .25 * uniforms.uDestello.value; show(finish, null);
  }
  addEventListener('resize', resize); resize();

  // ---------- capas: cada efecto nace con interruptor y se juzga contra la versión plana ----------
  // agregar('lluvia', { nombre, donde, debeVerse, costo, alCambiar }) suma una capa del juego. La tecla 0 apaga todas.
  const POR_CAPA = { bloom: 'resplandor', shafts: 'rayos', vignette: 'vineta', grain: 'grano', contrast: 'color', sharp: 'nitidez' };
  const capas = { lista: new Map(), esPlana: false,
    agregar(id, { nombre = id, donde = '', debeVerse = '', costo = 'bajo', activa = true, alCambiar = null } = {}) { capas.lista.set(id, { id, nombre, donde, debeVerse, costo, puesta: capas.lista.get(id)?.puesta ?? activa, alCambiar }); alCambiar?.(capas.activa(id)); return id; },
    activa: id => !capas.esPlana && !!capas.lista.get(id)?.puesta,
    poner(id, si = !capas.lista.get(id)?.puesta) { const c = capas.lista.get(id); if (!c) return false; c.puesta = !!si; c.alCambiar?.(capas.activa(id)); return capas.activa(id); },
    plana(si = !capas.esPlana) { capas.esPlana = !!si; for (const c of capas.lista.values()) c.alCambiar?.(capas.activa(c.id)); return capas.esPlana; },
    estado: () => Object.fromEntries([...capas.lista.keys()].map(id => [id, capas.activa(id)])) };
  capas.agregar('niebla', { nombre: 'Niebla con altura', donde: 'todo lo lejano', debeVerse: 'lo lejano se funde con el cielo', alCambiar: si => { uniforms.uNiebla.value = si ? 1 : 0; } });
  capas.agregar('sombras', { nombre: 'Sombras del sol', donde: 'objetos y suelo cercanos', debeVerse: 'cada objeto pisa el suelo', costo: 'medio', alCambiar: si => { sun.castShadow = si; } });
  capas.agregar('nubes', { nombre: 'Nubes', donde: 'cielo', debeVerse: 'vetas claras que se mueven despacio', alCambiar: si => { sky.material.uniforms.uClouds.value = si ? P.clouds : 0; } });
  capas.agregar('resplandor', { nombre: 'Resplandor', donde: 'luces y brillos', debeVerse: 'halo suave solo en lo muy claro', costo: 'medio' });
  capas.agregar('rayos', { nombre: 'Rayos de sol', donde: 'alrededor del sol', debeVerse: 'haces al mirar hacia el sol' });
  capas.agregar('color', { nombre: 'Color final', donde: 'toda la imagen', debeVerse: 'sombras teñidas y más contraste' });
  capas.agregar('nitidez', { nombre: 'Nitidez', donde: 'toda la imagen', debeVerse: 'bordes finos más claros' });
  capas.agregar('vineta', { nombre: 'Viñeta', donde: 'orillas', debeVerse: 'orillas apenas más oscuras' });
  capas.agregar('grano', { nombre: 'Grano', donde: 'toda la imagen', debeVerse: 'textura fina, sin bandas en el cielo' });

  // ---------- cambiar de paleta sin cortar: 'mediodia' → 'tormenta' en los segundos que quieras ----------
  // La dirección del sol no cambia: la sombra larga del terreno ya viene calculada con ella.
  const LISTAS = ['sunColor', 'zenith', 'horizon', 'glow', 'ground', 'shade'], NUMEROS = ['power', 'haze', 'hazeHeight', 'exposure', 'stars', 'clouds']; let hornoT = 0, sucio = false;
  function mezclarPaletas(a, b, t) {
    const A = typeof a === 'string' ? PALETAS[a] : a, B = typeof b === 'string' ? PALETAS[b] : b;
    for (const k of LISTAS) P[k] = A[k].map((x, i) => lerp(x, B[k][i], t)); for (const k of NUMEROS) P[k] = lerp(A[k] ?? 1, B[k] ?? 1, t);
    uniforms.uSunCol.value.set(...P.sunColor).multiplyScalar(P.power / Math.PI); uniforms.uZenith.value.set(...P.zenith); uniforms.uHorizon.value.set(...P.horizon); uniforms.uGlow.value.set(...P.glow); uniforms.uGround.value.set(...P.ground); uniforms.uHaze.value = P.haze; uniforms.uHazeH.value = P.hazeHeight;
    sun.color.setRGB(...P.sunColor); sun.intensity = P.power; look.exposure = P.exposure; sky.material.uniforms.uStars.value = P.stars; sky.material.uniforms.uClouds.value = capas.activa('nubes') ? P.clouds : 0; sucio = true;
  }

  // ---------- el reloj: el juego avanza en pasos iguales y el dibujo cae entre dos de ellos ----------
  // paso(h) mueve el juego. cuadro(dt, alfa) mueve cámara, animación y pantalla; alfa dice cuánto falta para el siguiente paso.
  function correr({ paso, cuadro, hz = 120, estado = () => ({}), entrada = null, reiniciar = null, semilla = 1 }) {
    let ultimo = 0, debe = 0, detenido = false, pasos = 0; const h = 1 / hz;
    const dibujo = (dt, alfa) => { uniforms.uTime.value += dt; cuadro?.(dt, alfa); hornoT += dt; if (sucio && hornoT > .4) { hornearAmbiente(); hornoT = 0; sucio = false; } };
    const ciclo = ahora => { if (detenido) return; requestAnimationFrame(ciclo); const dt = ultimo ? (ahora - ultimo) / 1000 : 0; ultimo = ahora; if (document.hidden || !dt) return; judge(dt);
      const d = Math.min(dt, .1); debe += d; while (debe >= h) { paso?.(h); pasos++; debe -= h; } dibujo(d, debe / h); render(); };
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); detenido = true; mundo.alPerder?.(); });
    // Puente de prueba: así un script juega de verdad, sin depender de fotos ni del reloj de la computadora.
    globalThis.__juego = { version: 1, semilla, mundo, capas,
      detener() { detenido = true; }, seguir() { if (!detenido) return; detenido = false; ultimo = 0; requestAnimationFrame(ciclo); },
      avanzar(segundos, dibujar = true) { const n = Math.round(segundos * hz); for (let i = 1, van = 0; i <= n; i++) { paso?.(h); pasos++; van++; if (van === 4 || i === n) { dibujo(van / hz, 0); van = 0; } } if (dibujar) render(); return this.estado(); },
      dibujar: render, estado: () => ({ pasos, ...estado() }), entrada: a => entrada?.simular(a), reiniciar(s = semilla) { this.semilla = s; reiniciar?.(s); pasos = 0; debe = 0; return this.estado(); },
      info: () => ({ llamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles, geometrias: renderer.info.memory.geometries, texturas: renderer.info.memory.textures, nivel: rung, ancho: W, alto: H }) };
    requestAnimationFrame(ciclo);
  }
  const mundo = { scene, camera, renderer, uniforms, imagen: look, paleta: P, sunDir, sun, capas, material, textura: texture, lista: () => Promise.all(loading), sombraEn: shadowAt, mezclarPaletas, correr, dibujar: render, ajustar: resize, SKY };
  return mundo;
}

// Quita algo de la escena y libera su memoria: three.js no lo hace solo, y cada reinicio sumaría basura.
export function desmontar(cosa) { cosa.removeFromParent(); cosa.traverse(o => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); for (const m of [].concat(o.material ?? [])) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.dispose(); } }); }
