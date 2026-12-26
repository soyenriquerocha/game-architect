// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// particulas.js: polvo, humo, chispas y espuma. Nacen en el procesador y las mueve la tarjeta gráfica.
import * as THREE from 'three';

export function crearParticulas(world, { max = 6000, color = [.85, .55, .35], drag = 1.6, gravity = 5, wind = [0, 0, 0], opacity = .5, blur = 1, puffs = null } = {}) {
  const { SKY } = world; // el mismo cielo que ilumina todo lo demás
  const g = new THREE.BufferGeometry(), a = new THREE.BufferAttribute(new Float32Array(max * 4), 4), b = new THREE.BufferAttribute(new Float32Array(max * 4).fill(-1), 4); let n = 0, dirty = 0; a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3)); g.setAttribute('a', a); g.setAttribute('b', b); const life = new THREE.BufferAttribute(new Float32Array(max * 2), 2); life.setUsage(THREE.DynamicDrawUsage); g.setAttribute('life', life);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...world.uniforms, uTall: { value: 1 }, uColor: { value: new THREE.Vector3(...color) }, uWind: { value: new THREE.Vector3(...wind) }, uPuffs: { value: puffs } },
    vertexShader: `attribute vec4 a,b; attribute vec2 life; uniform float uTime,uTall; uniform vec3 uWind; varying float vA,vLit; varying vec3 vP; varying float vS;
      void main(){ float t=uTime-a.w, k=t/max(life.x,.01); if(life.x<=0.||k<0.||k>1.){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; vA=0.; vLit=0.; vS=0.; vP=vec3(0.); return; } // aún no nace o ya murió: no se calcula nada, o su tamaño taparía la pantalla
      vec3 v=b.xyz-uWind; float e=(1.-exp(-t*${drag.toFixed(3)}))/${drag.toFixed(3)}; vec3 p=a.xyz+v*e+uWind*t-vec3(0.,${gravity.toFixed(3)},0.)*(t-e)/${drag.toFixed(3)};
      vP=p; vLit=life.y; vS=fract(a.w*37.7+a.x); vA=smoothstep(0.,.08,k)*(1.-k)*(1.-k); vec4 q=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; { float nearer=q.z+min(b.w*(1.+k*2.)*.55,-q.z*.5); vec4 z=projectionMatrix*vec4(q.xy,nearer,1.); gl_Position.z=z.z/z.w*gl_Position.w; } /* se mide desde su lado cercano, para que el suelo no la corte */ gl_PointSize=min(b.w*(1.+k*2.4)*uTall*projectionMatrix[1][1]*.5/max(-q.z,.3),uTall*.35); }`,
    fragmentShader: puffs ? `varying float vA,vS,vLit; varying vec3 vP; uniform vec3 uColor; uniform sampler2D uPuffs; ${SKY} void main(){ vec3 L=(viewMatrix*vec4(uSun,0.)).xyz; vec2 q=gl_PointCoord; if(L.x<0.) q.x=1.-q.x; float i=floor(vS*16.); q.y=1.-q.y; vec4 t=texture2D(uPuffs,(clamp(q,.01,.99)+vec2(mod(i,4.),floor(i/4.)))/4.); // cada mota guarda cómo la atraviesa la luz
      float k=t.a*vA*${opacity.toFixed(3)}; if(k<.004) discard; vec3 r=normalize(vP-cameraPosition); float s=max(dot(r,uSun),0.), rim=1.-t.a; vec3 c=uColor*(uSunCol*vLit*(.10+.62*mix(t.g,t.r,clamp(abs(L.x)*1.3,0.,1.))*(1.-.4*s)+pow(s,5.)*(.35+1.3*rim))+skyLight(vec3(0.,1.,0.))*(.35+.65*t.g)+uHorizon*.28); gl_FragColor=vec4(haze(c,vP,cameraPosition),k); }` : `varying float vA,vS,vLit; varying vec3 vP; uniform vec3 uColor; ${SKY} void main(){ vec2 q=gl_PointCoord-.5; float d=length(q)*2., n=vnoise(gl_PointCoord*4.+vS*50.); float k=smoothstep(1.,${(1 - blur * .85).toFixed(3)},d+(n-.5)*.7)*smoothstep(1.,.7,d)*vA*${opacity.toFixed(3)}; if(k<.004) discard;
      vec3 r=normalize(vP-cameraPosition); float s=max(dot(r,uSun),0.); vec3 c=uColor*(uSunCol*vLit*(.30+1.1*pow(s,6.))+skyLight(vec3(0.,1.,0.))*.55+uHorizon*.25); gl_FragColor=vec4(haze(c,vP,cameraPosition),k); }` });
  const mesh = new THREE.Points(g, m); mesh.frustumCulled = false; mesh.renderOrder = 200; mesh.onBeforeRender = r => { m.uniforms.uTall.value = r.getRenderTarget()?.height ?? r.domElement.height; }; world.scene.add(mesh);
  return { mesh, emit(x, y, z, vx, vy, vz, size, last, lit = 1) { a.array.set([x, y, z, world.uniforms.uTime.value], n * 4); b.array.set([vx, vy, vz, size], n * 4); life.array[n * 2] = last; life.array[n * 2 + 1] = lit; n = (n + 1) % max; dirty = 1; }, update() { if (dirty) { a.needsUpdate = b.needsUpdate = life.needsUpdate = true; dirty = 0; } } };
}


export function crearEstela(world, { width = .5, color = [.42, .22, .14], length = 700, lift = .035 } = {}) {
  const { SKY } = world;
  const pos = new Float32Array(length * 6), side = new Float32Array(length * 4), g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < length - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('side', new THREE.BufferAttribute(side, 2)); g.setIndex(idx); let n = 0;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { ...world.uniforms, uColor: { value: new THREE.Vector3(...color) } },
    vertexShader: 'attribute vec2 side; varying vec2 vS; varying vec3 vP; void main(){ vS=side; vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vS; varying vec3 vP; uniform vec3 uColor; ${SKY} void main(){ float e=abs(vS.x), cut=smoothstep(.75,.45,e), rim=smoothstep(.55,.78,e)*smoothstep(1.,.85,e); vec3 c=mix(uColor*(skyLight(vec3(0.,1.,0.))*1.1+uHorizon*.35),uColor*2.1*uSunCol,rim*.75); gl_FragColor=vec4(haze(c,vP,cameraPosition),(cut*.62+rim*.5)*vS.y); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; world.scene.add(mesh);
  return { mesh, add(x, z, dx, dz, on, height) { // llámalo cada medio metro; on = 0 levanta el trazo
    if (n === length) { pos.copyWithin(0, 6); side.copyWithin(0, 4); n--; } const l = Math.hypot(dx, dz) || 1, rx = -dz / l * width, rz = dx / l * width; for (const [k, s] of [[0, -1], [1, 1]]) { const X = x + rx * s, Z = z + rz * s; pos.set([X, height(X, Z) + lift, Z], n * 6 + k * 3); side.set([s, on], n * 4 + k * 2); } n++; g.setDrawRange(0, Math.max(0, n - 1) * 6); g.attributes.position.needsUpdate = g.attributes.side.needsUpdate = true; } };
}

