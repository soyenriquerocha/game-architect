// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// desde-datos.js: levanta y juega un nivel escrito como datos (esquema NIVELES). Cópialo a juego/desde-datos.js.
// Devuelve lo mismo que crearNivel: paso, cuadro, estado, resultado y desmontar. Es un arranque en cajas grises:
// cambia las formas por las de tu ficha de arte y deja las reglas aquí.
import * as THREE from 'three';
import { desmontar } from './motor/mundo.js';
import { crearCaminante, empujar, pisoEn } from './motor/choques.js';
import { compactar, crearPersonaje } from './motor/personaje.js';
import { caja, cilindro, fundir, materialPintado, mover } from './motor/modelar.js';
import { crearCaminos, crearOleadas, crearRival, separar } from './motor/rivales.js';
import { angle } from './motor/mate.js';

const VACIO = -30, CAIDA = -7; // sin suelo, el fondo queda lejos y a los 7 m de caída regresas al último reposo
const JUGADOR = { vida: 3, alcance: 1.7, abre: 1.1, cada: .42, inmune: .9 }; // pegar llega un poco más lejos que el rival; tras un golpe hay 0.9 s de respiro

/** Altura del suelo base de un nivel, sin cajas. */
export const sueloDe = n => typeof n.suelo === 'function' ? n.suelo : n.suelo === null ? () => VACIO : () => n.suelo ?? 0;

export function crearNivelDeDatos(mundo, n, { tipos = {}, movimiento = {}, semilla = 1, dificultad = {}, avisar = () => {}, efectos = null, impacto = null, sinPrisa = false } = {}) {
  const D = { vida: JUGADOR.vida, dano: 1, aviso: 1, velocidadRival: 1, tiempo: 1, ...dificultad }; // dificultad: solo multiplica, no cambia el nivel
  const altura = sueloDe(n), grupo = new THREE.Group(), mat = materialPintado(mundo), sueltos = []; mundo.scene.add(grupo);
  const pon = (geo, m = mat, padre = grupo) => { const k = new THREE.Mesh(geo, m); k.castShadow = k.receiveShadow = true; padre.add(k); return k; }, luz = (color, fuerza) => { const m = mundo.material(new THREE.MeshStandardMaterial({ color: '#20242a', emissive: color, emissiveIntensity: fuerza, roughness: .5 })); sueltos.push(m); return m; };
  // ---- cajas y puertas: la misma lista sirve para dibujar, chocar y pisar ----
  const muros = (n.cajas ?? []).map(c => ({ ...c })), puertas = (n.puertas ?? []).map(p => ({ alto: 3, ...p, abierta: false, baja: 0 })); muros.push(...puertas);
  const piezas = (n.cajas ?? []).map((c, i) => { const cima = (c.y ?? 0) + c.alto, grueso = n.suelo === null ? Math.max(1.4, c.alto) : c.alto + .3; return mover(caja(c.ax * 2, grueso, c.az * 2, c.color ?? '#a9a69c', { sombra: .3, variar: .06, semilla: i + 1 }), c.x, cima - grueso / 2, c.z, 0, c.giro ?? 0); }); if (piezas.length) pon(fundir(piezas));
  if (typeof n.suelo === 'number') { const s = pon(caja(160, 1, 160, '#7f8577', { sombra: 0 })); s.position.y = n.suelo - .5; s.castShadow = false; }
  const piso = (x, z, y = 1e3) => pisoEn(x, z, y, altura, muros), enPiso = (x, z) => ({ x, z, y: piso(x, z) });
  for (const p of puertas) { p.malla = pon(caja(p.ax * 2, p.alto, p.az * 2, '#8c6a3f')); p.malla.position.set(p.x, (p.y ?? 0) + p.alto / 2, p.z); p.malla.rotation.y = p.giro ?? 0; }
  const matLlave = luz('#ffc94a', 3), matPremio = luz('#7fe3ff', 2.2), matMeta = luz('#8dffb0', 3), gLlave = fundir([mover(new THREE.TorusGeometry(.16, .05, 8, 18).toNonIndexed(), 0, .22), caja(.07, .4, .07, '#fff'), mover(caja(.16, .07, .07, '#fff'), .08, -.16)].map(tono)), gPremio = new THREE.OctahedronGeometry(.2);
  const llaves = (n.llaves ?? []).map(l => ({ ...enPiso(l.x, l.z), id: l.id, tomada: false, malla: pon(gLlave, matLlave) })), premios = (n.premios ?? []).map(([x, z]) => ({ ...enPiso(x, z), tomado: false, malla: pon(gPremio, matPremio) }));
  const meta = { r: 1.4, pide: null, ...n.meta, ...enPiso(n.meta.x, n.meta.z) }, aro = pon(new THREE.TorusGeometry(meta.r, .07, 8, 40).rotateX(Math.PI / 2), matMeta); aro.position.set(meta.x, meta.y + .08, meta.z); const faro = pon(cilindro(.05, .05, 7, '#fff', { lados: 8 }), matMeta); faro.position.set(meta.x, meta.y + 3.5, meta.z); faro.castShadow = false;

  // ---- quien juega ----
  const quien = crearCaminante({ altura, muros, ajustes: movimiento }), [ex, ez, er = 0] = n.entrada; let reposo = [ex, ez, er]; const colocar = ([x, z, g = 0]) => { quien.poner(x, z, g); quien.y = piso(x, z); }; colocar(reposo);
  const muneco = crearPersonaje(mundo, { ropa: '#d9603b', cabeza: 1.3 }); muneco.raiz.rotation.y = er;

  // ---- rivales ----
  const [cx, cz] = [meta.x, meta.z].map((v, i) => (v + n.entrada[i]) / 2), caminos = (n.rivales?.length || n.oleadas) ? crearCaminos({ libre: (x, z) => { const y = piso(x, z); if (y < VACIO + 1) return false; const [a, b] = empujar(x, z, y, .4, muros); return Math.hypot(a - x, b - z) < .01; }, centro: [cx, cz], ancho: 60, cuadro: 1 }) : null, rivales = [];
  const nace = (tipo, x, z, s) => { const { color, ...a } = tipos[tipo] ?? {}, r = crearRival({ x, z, semilla: s, camino: caminos.camino, ajustes: { ...a, velocidad: (a.velocidad ?? 3.2) * D.velocidadRival, aviso: (a.aviso ?? .45) * D.aviso } }); r.y = piso(x, z); r.cae = 0; r.ax = r.az = 0; r.cuerpo = compactar(crearPersonaje(mundo, { ropa: color ?? '#7a4a8c', pantalon: '#2b2433', cabeza: 1.1, ancho: 1.25 }), mat); r.senal = pon(new THREE.SphereGeometry(.13, 12, 8), luz('#ff5a3c', 6), r.cuerpo.raiz); r.senal.position.y = 2.05; r.senal.castShadow = false; rivales.push(r); return r; };
  (n.rivales ?? []).forEach((r, i) => nace(r.tipo, r.x, r.z, semilla * 31 + i)); const nacen = n.nacen ?? [[meta.x, meta.z]], oleadas = n.oleadas ? crearOleadas(n.oleadas, { crear: (tipo, i) => nace(tipo, ...nacen[i % nacen.length], semilla * 97 + rivales.length) }) : null;

  const r = { quien, camara: er, resultado: null, tiempo: n.tiempo ? n.tiempo * D.tiempo : null, vida: D.vida, rivales, premios, llaves, evento: null }, antes = { x: quien.x, y: quien.y, z: quien.z }; let inmune = 0, pega = 0, reloj = 0, andado = 0; const yaPegue = new Set();
  const cumple = () => meta.pide === 'premios' ? premios.every(p => p.tomado) : meta.pide === 'rivales' ? rivales.every(q => !q.vivo) : meta.pide === 'oleadas' ? oleadas?.estado === 'fin' : true, cerca = (o, d) => Math.hypot(o.x - quien.x, o.z - quien.z) < d && Math.abs(o.y - quien.y) < 1.6;
  const lastimar = (cuanto, dx, dz) => { if (inmune > 0) return; r.vida = Math.max(0, r.vida - cuanto); inmune = JUGADOR.inmune; const l = Math.hypot(dx, dz) || 1; quien.vx += dx / l * 9; quien.vz += dz / l * 9; efectos?.golpe('fuerte'); impacto?.golpe('fuerte'); if (r.vida <= 0) r.resultado = 'pierde'; };

  r.paso = (h, e) => {
    if (r.resultado || impacto?.paso(h)) return; Object.assign(antes, { x: quien.x, y: quien.y, z: quien.z }); inmune -= h; pega -= h; if (r.tiempo !== null && !sinPrisa) r.tiempo = Math.max(0, r.tiempo - h);
    const s = Math.sin(r.camara), c = Math.cos(r.camara); quien.paso(h, s * e.y - c * e.x, c * e.y + s * e.x, { saltar: e.pulso('saltar'), sostiene: e.usando('saltar') });
    if (quien.evento === 'salto') efectos?.salto(); if (quien.evento === 'cae') { muneco.aterrizar(quien.golpe / 12); efectos?.caida(quien.golpe); if (quien.golpe > 14) impacto?.golpe('leve'); }
    if (quien.enSuelo) { andado += Math.hypot(quien.vx, quien.vz) * h; if (andado > 1.1) { andado = 0; efectos?.paso(Math.hypot(quien.vx, quien.vz) / 7, 'piedra'); } }
    if (quien.y < CAIDA) { colocar(reposo); Object.assign(antes, { x: quien.x, y: quien.y, z: quien.z }); r.evento = 'regresa'; inmune = 0; lastimar(D.dano, 0, 0); quien.vx = quien.vz = 0; }
    for (const [x, z] of n.reposos ?? []) if (Math.hypot(x - quien.x, z - quien.z) < 1.5 && (reposo[0] !== x || reposo[1] !== z)) { reposo = [x, z, quien.rumbo]; avisar('Si caes, regresas aquí'); }
    for (const l of llaves) if (!l.tomada && cerca(l, 1.2)) { l.tomada = true; efectos?.moneda(); avisar('Tienes la llave. La puerta la espera'); }
    for (const p of premios) if (!p.tomado && cerca(p, 1.1)) { p.tomado = true; efectos?.moneda(); }
    for (const p of puertas) { const cercaPuerta = Math.hypot(p.x - quien.x, p.z - quien.z) < Math.max(p.ax, p.az) + 1.4; if (!p.abierta && cercaPuerta) { if (llaves.some(l => l.id === p.llave && l.tomada)) { p.abierta = true; muros.splice(muros.indexOf(p), 1); caminos?.rehacer(); efectos?.puerta(); } else if (!p.aviso) { p.aviso = true; efectos?.niega(); avisar('Esta puerta pide una llave'); } } else if (!cercaPuerta) p.aviso = false; }
    // Golpe de quien juega: cada rival lo recibe una sola vez por movimiento.
    if (e.pulso('usar') && pega <= 0) { pega = JUGADOR.cada; yaPegue.clear(); muneco.golpear(); }
    if (pega > JUGADOR.cada - .2) for (const q of rivales) if (q.vivo && !yaPegue.has(q) && cerca(q, JUGADOR.alcance) && Math.abs(angle(Math.atan2(q.x - quien.x, q.z - quien.z) - quien.rumbo)) < JUGADOR.abre) { yaPegue.add(q); const muere = q.herir(1), l = Math.hypot(q.x - quien.x, q.z - quien.z) || 1; q.ax = (q.x - quien.x) / l * 7; q.az = (q.z - quien.z) / l * 7; efectos?.golpe(muere ? 'final' : 'fuerte'); impacto?.golpe(muere ? 'final' : 'fuerte'); }
    oleadas?.paso(h); if (oleadas?.evento === 'empieza') avisar(`Oleada ${oleadas.numero} de ${n.oleadas.length}`);
    for (const q of rivales) { const mueve = (x, z) => { x += q.ax * h; z += q.az * h; [x, z] = empujar(x, z, q.y, .4, muros); return Math.abs(piso(x, z, q.y) - q.y) > .5 ? [q.x, q.z] : [x, z]; }; q.ax *= 1 - 6 * h; q.az *= 1 - 6 * h; const d = q.paso(h, quien, { mover: mueve }); if (d && Math.abs(quien.y - q.y) < 1.2) lastimar(d * D.dano, quien.x - q.x, quien.z - q.z); q.y = piso(q.x, q.z, q.y); }
    separar(rivales); if (r.resultado) return; if (cerca(meta, meta.r) && quien.enSuelo) { if (cumple()) { r.resultado = 'gana'; efectos?.gana(); } else if (!meta.aviso) { meta.aviso = true; avisar({ premios: 'Te faltan luces por juntar', rivales: 'Queda alguien vigilando', oleadas: 'Todavía vienen más' }[meta.pide]); } } else meta.aviso = false;
    if (r.tiempo === 0 && !r.resultado) r.resultado = 'pierde'; if (r.resultado === 'pierde') efectos?.pierde();
  };
  r.cuadro = (dt, alfa) => { reloj += dt; const k = a => antes[a] + (quien[a] - antes[a]) * alfa; muneco.raiz.position.set(k('x'), k('y'), k('z')); muneco.raiz.rotation.y += angle(quien.rumbo - muneco.raiz.rotation.y) * (1 - Math.exp(-14 * dt)); muneco.cuadro(dt, { velocidad: Math.hypot(quien.vx, quien.vz), aire: !quien.enSuelo, subiendo: quien.vy });
    const flota = (o, i, si) => { o.malla.visible = si; o.malla.position.set(o.x, o.y + .8 + Math.sin(reloj * 2 + i) * .08, o.z); o.malla.rotation.y = reloj * 1.4 + i; }; llaves.forEach((l, i) => flota(l, i, !l.tomada)); premios.forEach((p, i) => flota(p, i, !p.tomado)); matMeta.emissiveIntensity = cumple() ? 3 : .7;
    for (const p of puertas) if (p.abierta && p.baja < 1) { p.baja = Math.min(1, p.baja + dt * 1.2); p.malla.position.y = (p.y ?? 0) + p.alto * (.5 - p.baja * 1.02); p.malla.visible = p.baja < 1; }
    for (const q of rivales) { const R = q.cuerpo.raiz; R.position.set(q.x, q.y, q.z); R.rotation.y = q.rumbo; if (!q.vivo) { q.cae = Math.min(1, q.cae + dt * 2.5); R.rotation.x = -q.cae * 1.5; R.visible = q.cae < 1; continue; } const avisa = q.estado === 'ataca' && q.t < q.A.aviso; if (avisa && !q.levanto && q.t > q.A.aviso - .1) { q.levanto = true; q.cuerpo.golpear(); } if (!avisa) q.levanto = false; q.senal.visible = avisa || q.estado === 'alerta'; q.senal.material.emissiveIntensity = avisa ? 7 : 2; q.cuerpo.cuadro(dt, { velocidad: Math.hypot(q.vx, q.vz) }); } };
  r.estado = () => ({ nivel: n.id, giro: +r.camara.toFixed(3), x: +quien.x.toFixed(3), y: +quien.y.toFixed(3), z: +quien.z.toFixed(3), enSuelo: quien.enSuelo, vida: r.vida, tiempo: r.tiempo === null ? null : +r.tiempo.toFixed(2), llaves: llaves.filter(l => l.tomada).map(l => l.id), premios: premios.filter(p => p.tomado).length, rivales: rivales.filter(q => q.vivo).map(q => [+q.x.toFixed(2), +q.z.toFixed(2), q.estado]), oleada: oleadas?.numero ?? 0, resultado: r.resultado });
  /** Para la cámara: techo de las cajas, así sube en vez de meterse en un muro. */
  r.alturaCamara = (x, z) => { let y = Math.max(altura(x, z), -3); for (const m of muros) { const s = Math.sin(m.giro ?? 0), c = Math.cos(m.giro ?? 0), dx = x - m.x, dz = z - m.z; if (Math.abs(dx * c - dz * s) < m.ax + .3 && Math.abs(dx * s + dz * c) < m.az + .3) y = Math.max(y, (m.y ?? 0) + m.alto); } return y; };
  r.desmontar = () => { muneco.desmontar(); for (const q of rivales) { q.senal.geometry.dispose(); q.cuerpo.desmontar(); } desmontar(grupo); sueltos.forEach(m => m.dispose()); mat.dispose(); };
  return r;
}
/** Deja una geometría de three.js lista para fundir: sin índice y con el atributo de color que usa el motor. */
function tono(g) { if (!g.attributes.tone) g.setAttribute('tone', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(1), 4)); return g; }
/** Escala simple para el menú de dificultad: nombra qué cambia en vez de decir «difícil». */
export const DIFICULTADES = { tranquila: { vida: 5, aviso: 1.5, velocidadRival: .85, tiempo: 1.5 }, normal: {}, intensa: { vida: 2, aviso: .8, velocidadRival: 1.1, tiempo: .85 } };
