// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-04c90385
// nivel.js: las reglas de Cornamusa. La historia (historia.js) dice qué puede pasar; aquí se decide cuándo pasa.
import * as THREE from 'three';
import { clamp, random } from './motor/mate.js';
import { desmontar } from './motor/mundo.js';
import { crearFlotador } from './motor/agua.js';
import { crearParticulas } from './motor/particulas.js';
import { figura } from './gente.js';
import { crearHistoria } from './motor/historia.js';
import { caja, cilindro, fundir, mover, torno, tubo } from './motor/modelar.js';
import { HISTORIA } from './historia.js';
import { PASOS, SITIOS, altura, crearLugar } from './lugar.js';
import { crearLancha } from './lancha.js';
import { crearMansa, crearRayo } from './mansa.js';
import { TOTAL, crearCosas } from './cosas.js';
import { PARAMETROS as P } from './parametros.js';

export { altura, crearLugar };
const cerca = (q, s, r) => Math.hypot(q.x - s[0], q.z - s[1]) < r;
const VIENTO = [.6, .8];

export function crearNivel(mundo, lugar, { semilla = 1, avisar = () => {}, decir = () => {}, sonido = null, desde = null, menosDestellos = false, sinPrisa = false, alGuardar = null } = {}) {
  const azar = random(semilla), { agua, clima, pintado } = lugar, H = crearHistoria(HISTORIA), grupo = new THREE.Group(); mundo.scene.add(grupo); lugar.sonido = sonido; agua.reiniciar(); lugar.estela.reiniciar(); clima.reiniciar('viento', semilla); lugar.losa.dibujar(false);
  const lancha = crearLancha(mundo, { agua, altura, ajustes: P.lancha, pintado }), mansa = crearMansa(mundo), cosas = crearCosas(mundo, { agua, semilla, pintado, rescatadas: Array.isArray(desde?.cosas) ? desde.cosas : [] }), rayo = crearRayo(mundo, menosDestellos);
  const espuma = crearParticulas(mundo, { max: 1400, color: [.8, .86, .88], gravity: 5.5, drag: 1.3, opacity: .42 });
  const chorro = (n, fuerza, alto, tam) => { for (let i = 0; i < n; i++) { const g = brisa() * 6.283, v = fuerza * (.4 + brisa()); espuma.emit(lancha.x + Math.sin(g) * 1.2, lancha.y + .3, lancha.z + Math.cos(g) * 1.2, Math.sin(g) * v, alto * (.4 + brisa()), Math.cos(g) * v, tam * (.6 + brisa()), .7 + brisa() * .8); } };
  const brisa = random(99); // azar solo del dibujo: no toca las reglas
  lancha.poner(...SITIOS.inicio, -.12);

  // ---- boyas rojas, balsa de Ulme, Tobán y la última boya ----
  const rojo = new THREE.MeshStandardMaterial({ color: '#5a1712', emissive: '#ff2a16', emissiveIntensity: 5, roughness: .4 }); mundo.material(rojo); const cuerpoBoya = fundir([mover(torno([[0, -1], [.75, -.8], [.95, 0], [.8, .5], [.3, .8], [.22, 2.1], [0, 2.15]], '#8f2017'), 0, 0, 0), mover(torno([[.34, 0], [.3, .2], [.12, .42], [0, .44]], '#b9a469'), .0, 1.1, 0)]), foco = new THREE.SphereGeometry(.24, 12, 10);
  const boyas = PASOS.flatMap(([x, z, g, a], i) => [-1, 1].map(l => ({ x: x + Math.cos(g) * a * l, z: z - Math.sin(g) * a * l, par: i }))).concat({ x: SITIOS.ultima[0] + 7, z: SITIOS.ultima[1], par: 3 }); for (const b of boyas) { b.raiz = new THREE.Group(); const c = new THREE.Mesh(cuerpoBoya, pintado), f = new THREE.Mesh(foco, rojo); f.position.y = 2.4; c.castShadow = true; b.raiz.add(c, f); b.flota = crearFlotador(agua, { largo: 2, ancho: 2, hundido: -.15, pesado: .9 }); b.flota.poner(b.x, b.z); grupo.add(b.raiz); }
  const tablas = []; for (let i = 0; i < 6; i++) tablas.push(mover(cilindro(.28, .28, 5, '#80664b', { lados: 9, variar: .3 }), -1.6 + i * .64, 0, 0, Math.PI / 2)); tablas.push(mover(caja(3.9, .12, .3, '#5d4835'), 0, .28, 1.5), mover(caja(3.9, .12, .3, '#5d4835'), 0, .28, -1.5), mover(caja(.9, .8, .7, '#8a6a48', { variar: .3 }), 1, .7, -1.2), tubo([[-1.4, .2, 1.5], [-1.4, 2.4, 1.5], [-1.1, 2.9, 1.5]], .07, .05, '#5d4835'), mover(torno([[.3, 0], [.26, .24], [.1, .42], [0, .44]], '#b9a469'), -1.05, 2.4, 1.5));
  const balsa = new THREE.Group(), base = new THREE.Mesh(fundir(tablas), pintado); base.castShadow = base.receiveShadow = true; balsa.add(base); balsa.rotation.order = 'YXZ'; const flotaBalsa = crearFlotador(agua, { largo: 5, ancho: 3.8, hundido: -.42, pesado: 1.5 }); flotaBalsa.poner(...SITIOS.ulme); grupo.add(balsa);
  const persona = (padre, o, x, y, z) => { const m = new THREE.Mesh(figura(o), pintado); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; padre.add(m); return m; };
  const ulme = persona(balsa, { abrigo: '#7a2a20', gorro: '#5d3a24', semilla: 9, manos: [[-.16, 1.02, .3], [.13, 1.1, .32]] }, -.2, .28, .3); const foquito = new THREE.Mesh(foco, rojo); foquito.position.set(-1.4, 2.7, 1.5); balsa.add(foquito);
  const toban = persona(grupo, { abrigo: '#8c6c1f', semilla: 2, manos: [[-.27, .88, .08], [.24, 1.14, .36]] }, 5.6, 2.38, 53); toban.rotation.y = Math.PI;
  // La balsita que se lleva el farol al final
  const ofrenda = new THREE.Group(), ob = new THREE.Mesh(fundir([mover(caja(1.8, .22, 1.8, '#80664b', { variar: .3 }), 0, 0, 0), mover(cilindro(.07, .07, 1.1, '#4a3a2c', { lados: 7 }), 0, .6, 0)]), pintado), luzO = new THREE.Mesh(new THREE.SphereGeometry(.22, 14, 10), mundo.material(new THREE.MeshStandardMaterial({ color: '#fff2cf', emissive: '#ffe3a3', emissiveIntensity: 0 }))); luzO.position.y = 1.3; ofrenda.add(ob, luzO); const flotaO = crearFlotador(agua, { largo: 1.8, ancho: 1.8, hundido: -.05, pesado: .7 }); flotaO.poner(...SITIOS.ultima); const oz = { x: SITIOS.ultima[0], z: SITIOS.ultima[1], y: 0, c: 0, b: 0 }; grupo.add(ofrenda);

  const r = { quien: lancha, cosas, mansa, rayo, lancha, H, resultado: null, final: null, casco: P.casco, aceite: 1, farol: false, carga: 0, accion: null, parpadeo: 0, cubierto: false, tiempo: 0, golpes: 0, peligro: 0, sinPrisa };
  let inmune = 0, parpadeos = 0, esperaP = 0, cierre = 0, cierreDe = null, campana = 0, avisoRayo = false, perdida = false, faroLuz = .35, dondeClima = 'viento', aviso2 = 0, techos = 0, explicado = false, urge = false;
  const pasa = id => { const x = H.evento(id); if (!x.paso) { if (x.texto) avisar(x.texto, 3); return false; } if (x.texto) avisar(x.texto, 4.2); cuenta(x); return true; };
  const cuenta = x => { if (x.pistas.length) { [392, 494, 587].forEach((f, i) => sonido?.nota(f, { nivel: .13, retraso: i * .14, dura: 2 })); } if (x.conclusiones.length) avisar('El faro no la espanta: la tiene amarrada.', 5.5); if (x.misiones.length) { [294, 440, 587].forEach((f, i) => sonido?.nota(f, { nivel: .12, retraso: .5 + i * .12, dura: 2.4 })); alGuardar?.(r.guardar()); } if (x.final) { cierreDe = x.final; cierre = x.final.resultado === 'gana' ? 11 : 2.2; } };
  const hablar = quien => { const d = H.dialogo(quien); if (!d) return; decir(d.nombre, d.texto); sonido?.nota(quien === 'ulme' ? 330 : 196, { nivel: .07, dura: .5, tipo: 'triangle' }); cuenta(d); };
  const golpear = (de, fuerza = 1) => { if (inmune > 0 || cierre > 0) return; inmune = 2.4; r.casco--; r.golpes++; lancha.sacudida(); r.temblor = 1; sonido?.golpe(1, { tono: 150, dura: .9 }); r.salpica = 26; if (r.casco <= 0) { r.farol = false; pasa('tercer-golpe'); } else avisar(`${de} ${r.casco === 1 ? 'Un golpe más y se hunde.' : `Aguanta ${r.casco} más.`}`, 3); };

  r.guardar = () => ({ semilla, cosas: cosas.rescatadas, historia: H.serializar(), casco: P.casco, x: lancha.x, z: lancha.z, rumbo: lancha.rumbo, mx: mansa.x, mz: mansa.z });
  if (desde && [desde.x, desde.z, desde.rumbo, desde.mx, desde.mz].every(Number.isFinite) && H.cargar(desde.historia)) { lancha.poner(desde.x, desde.z, desde.rumbo); mansa.x = desde.mx; mansa.z = desde.mz; if (H.tiene('losa-limpia')) lugar.losa.dibujar(true); }
  lancha.barril.visible = !H.tiene('aceite-entregado');

  const tapado = () => H.tiene('faro-tapado'), suelto = () => H.tiene('farol-suelto');
  // Al abrigo: hay piedra alta entre la lancha y el viento.
  const abrigado = () => { for (let d = 6; d <= 30; d += 4) if (altura(lancha.x - VIENTO[0] * d, lancha.z - VIENTO[1] * d) > 5) return true; return false; };

  // Ya no ve el farol: esperar no sirve, hay que volver por ella. La brújula y el botón lo dicen.
  const rezagada = () => mansa.lejos(lancha) > P.mansa.alcance + 8;

  /** Qué hace el botón «usar» aquí y ahora. */
  function accionDe() {
    if (cierre > 0) return null; const quieta = Math.abs(lancha.v) < 3.4, q = lancha;
    if (cerca(q, SITIOS.muelle, 13)) { if (!quieta) return { texto: 'Frena para atracar', hacer: null }; if (!H.tiene('aceite-entregado')) return { texto: 'Descargar el aceite', hacer: () => { if (pasa('aceite-entregado')) { lancha.barril.visible = false; decir('Tobán', '¿Traes aceite? Entonces eres bienvenido.'); } } }; if (H.tiene('toban-acepta') && !tapado()) return { texto: 'Jalar la palanca', hacer: () => { if (pasa('faro-tapado')) { sonido?.golpe(.7, { tono: 110, dura: 1.2 }); r.farol = false; } } }; return { texto: 'Hablar con Tobán', hacer: () => hablar('toban') }; }
    if (cerca(q, SITIOS.ulme, 12)) return quieta ? { texto: 'Hablar con Ulme', hacer: () => hablar('ulme') } : { texto: 'Frena para hablar', hacer: null };
    if (cerca(q, SITIOS.losa, 11) && !H.tiene('losa-limpia')) return quieta ? { texto: 'Limpiar la losa', hacer: () => { if (pasa('losa-limpia')) { lugar.losa.dibujar(true); sonido?.golpe(.4, { tono: 900, dura: .7 }); } } } : { texto: 'Frena para mirar', hacer: null };
    if (H.tiene('boca-cruzada') && cerca(q, SITIOS.ultima, 15)) { if (rezagada()) return { texto: 'Se quedó atrás: ve por ella', hacer: null }; return { texto: 'Soltar el farol', hacer: () => { r.farol = false; if (pasa('farol-suelto')) { mansa.sigue = 'ofrenda'; sonido?.musica(P.musicaFinal); } } }; }
    return null;
  }

  r.paso = (h, e) => { // solo reglas y movimiento: nada de dibujo
    if (r.resultado) return; r.tiempo += h; inmune = Math.max(0, inmune - h);
    const quietaFinal = cierre > 0; agua.paso(h); clima.paso(h, lancha); r.cubierto = abrigado(); const av = clima.ahora.viento * (r.cubierto ? .15 : 1);
    lancha.paso(h, quietaFinal ? { x: 0, y: 0 } : e, [VIENTO[0] * av, VIENTO[1] * av]); const lim = 330; if (Math.hypot(lancha.x, lancha.z + 90) > lim) { const d = Math.hypot(lancha.x, lancha.z + 90); lancha.x *= lim / d; lancha.z = -90 + (lancha.z + 90) * lim / d; if (aviso2 <= 0) { avisar('Más allá no hay nada que buscar.'); aviso2 = 6; } } aviso2 -= h;
    if (lancha.evento === 'choca') { if (lancha.golpe > 2.6) golpear('Piedra.'); else sonido?.golpe(.3, { tono: 200, dura: .3 }); } if (lancha.evento === 'cae') { r.salpica = 16; sonido?.golpe(.4, { tono: 240, dura: .6 }); }

    // El farol: gasta aceite, se ve y te ven.
    if (e.pulso('saltar') && !quietaFinal) { if (r.aceite <= 0) avisar('Sin aceite. En el muelle hay más.'); else { r.farol = !r.farol; sonido?.golpe(.12, { tono: r.farol ? 1400 : 500, dura: .12 }); } }
    if (r.farol) { r.aceite = Math.max(0, r.aceite - h / P.aceite * (r.sinPrisa ? 0 : 1)); if (r.aceite < .4 && !urge && H.tiene('farol-encendido')) { urge = true; avisar('Queda poco aceite. Deja que se acerque: así corre más.', 4.5); } if (r.aceite <= 0) { r.farol = false; avisar('Se acabó el aceite. En el muelle hay más.', 3.5); } } if (cerca(lancha, SITIOS.muelle, 13) && Math.abs(lancha.v) < 3.4) r.aceite = Math.min(1, r.aceite + h * .4);

    // El faro: débil, fuerte, con parpadeo cerca del cuerno norte, o tapado.
    if (H.tiene('aceite-entregado') && !H.tiene('parpadeo-visto') && cerca(lancha, SITIOS.parpadeo, 27)) { esperaP += h; if (esperaP > 1.2) { esperaP = -2.6; r.parpadeo = 1.25; parpadeos++; sonido?.golpe(.25, { tono: 90, dura: .5 }); } if (parpadeos >= 3 && r.parpadeo <= 0 && esperaP > -1) pasa('parpadeo-visto'); } r.parpadeo = Math.max(0, r.parpadeo - h);
    const fuerteFaro = tapado() || r.parpadeo > 0 ? 0 : H.tiene('aceite-entregado') ? 3 : 2; faroLuz = fuerteFaro;

    // La Mansa camina hacia la luz.
    if (suelto()) { const d = 5.5 * h; oz.z -= d; oz.x -= d * .15; } const luces = [{ id: 'faro', x: 0, z: 62, fuerza: tapado() ? 0 : 3, alcance: 900 }, { id: 'farol', x: lancha.x, z: lancha.z, fuerza: r.farol && !(r.cubierto && !tapado()) ? 1 : 0, alcance: P.mansa.alcance + 10 }, { id: 'ofrenda', x: oz.x, z: oz.z - 40, fuerza: suelto() ? 2 : 0, alcance: 900 }]; mansa.paso(h, luces, suelto() ? 9 : mansa.sigue === 'farol' ? P.mansa.deprisa + (P.mansa.despacio - P.mansa.deprisa) * clamp((mansa.lejos(lancha) - P.mansa.cerca) / (P.mansa.alcance - 16 - P.mansa.cerca)) : undefined); r.distancia = mansa.lejos(lancha);
    if (tapado() && !suelto()) { if (r.farol && cerca(lancha, SITIOS.bajamar, 75)) { if (!H.tiene('farol-encendido')) pasa('farol-encendido'); } if (H.tiene('farol-encendido')) { const lejos = mansa.sigue !== 'farol'; if (lejos && !perdida && r.farol) { avisar('La perdiste de vista. Regresa por ella.', 3.6); perdida = true; } if (!lejos) perdida = false; if (!H.tiene('boca-cruzada') && cerca(lancha, [0, -98], 17) && !lejos) pasa('boca-cruzada'); } }

    // Lo que flota: con el farol apagado solo se adivina. Rescatarlo es opcional y cuesta aceite, rayo o piedra.
    const algo = quietaFinal ? null : cosas.paso(h, lancha, r.farol);
    if (algo?.rescatada) { avisar(`${algo.que} Van ${cosas.cuantas} de ${TOTAL}.`, 3.6); [523, 659].forEach((f, i) => sonido?.nota(f, { nivel: .13, retraso: i * .12, dura: 1.6 })); } else if (algo?.visto && !explicado && !r.farol) { explicado = true; avisar('Algo flota y brilla. Se rescata con el farol prendido.', 4.5); }

    // El rayo busca una luz expuesta. Si llevas a la tormenta, solo cae cuando la dejas encimarse.
    const enMar = !r.cubierto && !cerca(lancha, SITIOS.muelle, 20), guia = H.tiene('farol-encendido'), expuesto = r.farol && enMar && !quietaFinal && (guia ? r.distancia < P.mansa.cerca : r.distancia < P.mansa.visible || !H.tiene('primer-rayo')); r.carga = clamp(r.carga + (expuesto ? h / P.rayo.carga * (guia ? 1.5 : 1) : -h / P.rayo.descarga));
    if (r.carga > .55 && !avisoRayo) { avisoRayo = true; avisar(guia ? 'La tienes encima. Adelántate.' : 'El rayo te busca. Apaga el farol.', 3); } if (r.carga < .2) avisoRayo = false;
    if (r.carga >= 1) { r.carga = 0; const primero = !H.tiene('primer-rayo'), d = primero ? 13 : 2.5, g = azar() * 6.283; r.cae = [lancha.x + Math.sin(g) * d, 0, lancha.z + Math.cos(g) * d]; sonido?.trueno(.05, 1); if (primero) { pasa('primer-rayo'); r.temblor = .6; } else golpear('Rayo.'); }

    // Techos hundidos y campanas
    if (cerca(lancha, SITIOS.bajamar, 22) && Math.abs(lancha.v) < 6) { techos += h; if (techos > 1 && !H.tiene('techos-vistos')) pasa('techos-vistos'); }
    campana -= h; if (campana <= 0) { campana = 1.9 + azar() * 2.6; const b = boyas.reduce((m, q) => Math.hypot(q.x - lancha.x, q.z - lancha.z) < Math.hypot(m.x - lancha.x, m.z - lancha.z) ? q : m), d = Math.hypot(b.x - lancha.x, b.z - lancha.z); if (d < 75) sonido?.nota(740 + b.par * 40, { nivel: .11 * (1 - d / 75) ** 1.5, dura: 1.8, brillo: .6 }); }
    for (const b of boyas) Object.assign(b, b.flota.paso(b.x, b.z, 0, h)); Object.assign(balsa.userData, flotaBalsa.paso(...SITIOS.ulme, .6, h)); Object.assign(oz, (({ y, cabeceo: c, balanceo: b }) => ({ y, c, b }))(flotaO.paso(oz.x, oz.z, 0, h)));

    r.accion = accionDe(); if (e.pulso('usar') && r.accion?.hacer) { r.accion.hacer(); r.accion = accionDe(); }

    // El clima depende de qué tan cerca está ella.
    const d = r.distancia; let c = suelto() ? (cierre < 9 ? 'calma' : 'lluvia') : r.parpadeo > 0 ? 'viento' : d < P.mansa.radio + 14 ? (r.cubierto ? 'lluvia' : H.tiene('aceite-entregado') ? 'tormenta' : 'lluvia') : d < 125 ? 'lluvia' : 'viento'; if (c !== dondeClima) { dondeClima = c; clima.ir(c, r.parpadeo > 0 ? .25 : suelto() ? 7 : esperaP < 0 && !H.tiene('parpadeo-visto') ? .5 : 4); }
    r.peligro = clamp(guia && !suelto() ? .35 + r.carga : r.carga);
    if (cierre > 0) { cierre -= h; if (cierre <= 0) { r.final = cierreDe; r.resultado = cierreDe.resultado; } }
  };

  /** Mientras no se juega (título), todo sigue flotando pero nada cuenta. */
  r.flotar = h => { agua.paso(h); lancha.paso(h, { x: 0, y: 0 }, [0, 0]); for (const b of boyas) Object.assign(b, b.flota.paso(b.x, b.z, 0, h)); };

  const tinta = { faro: 0, pueblo: 0 }; let acum = 0;
  r.cuadro = (dt, alfa) => {
    clima.cuadro(dt); lancha.cuadro(dt, alfa, r.farol); cosas.cuadro(dt, lancha, r.farol); mansa.cuadro(dt, alfa); if (r.cae) { rayo.caer(...r.cae, random(Math.round(r.tiempo * 120))); r.cae = null; } rayo.cuadro(dt); const t = mundo.uniforms.uTime.value;
    for (const b of boyas) { b.raiz.position.set(b.x, b.y, b.z); b.raiz.rotation.set(b.cabeceo, 0, b.balanceo); } const u = balsa.userData; balsa.position.set(SITIOS.ulme[0], u.y ?? 0, SITIOS.ulme[1]); balsa.rotation.set(u.cabeceo ?? 0, .6, u.balanceo ?? 0); ofrenda.position.set(oz.x, oz.y, oz.z); ofrenda.rotation.set(oz.c, 0, oz.b); luzO.material.emissiveIntensity += ((suelto() ? 9 : 0) - luzO.material.emissiveIntensity) * (1 - Math.exp(-dt * 4));
    ulme.rotation.set(-balsa.rotation.x * .7, Math.atan2(lancha.x - SITIOS.ulme[0], lancha.z - SITIOS.ulme[1]) - .6, Math.sin(t * .9) * .02); toban.rotation.z = Math.sin(t * .7) * .015;
    tinta.faro += ((faroLuz === 0 ? 0 : faroLuz === 3 ? 1 : .4) - tinta.faro) * (1 - Math.exp(-dt * (r.parpadeo > 0 ? 22 : 7))); lugar.lente.emissiveIntensity = tinta.faro * 11; lugar.uHaz.value = tinta.faro * .5; lugar.haz.rotation.y = t * .42; lugar.persiana.visible = tapado(); tinta.pueblo += ((suelto() ? 1 : 0) - tinta.pueblo) * (1 - Math.exp(-dt * .5)); lugar.ventanas.emissiveIntensity = tinta.pueblo * (2.5 + cosas.cuantas * 1.3); rojo.emissiveIntensity = 3.2 + 2.6 * (Math.sin(t * 2.4) > -.2 ? 1 : 0);
    const s = Math.sin(lancha.rumbo), k = Math.cos(lancha.rumbo), rap = Math.abs(lancha.v); lugar.estela.cuadro(lancha.x - s * 2.9, lancha.z - k * 2.9, lancha.rumbo, clamp((rap - .6) / 6), t);
    acum = Math.min(8, acum + dt * Math.max(0, rap - 3) * 9); while (acum > 1) { acum--; const l = brisa() < .5 ? -1 : 1, x = lancha.x + s * 2.3 + k * l * .7, z = lancha.z + k * 2.3 - s * l * .7; espuma.emit(x, agua.altura(x, z) + .1, z, k * l * (1 + brisa() * 1.6) + s * rap * .45, .7 + brisa() * rap * .22, -s * l * (1 + brisa() * 1.6) + k * rap * .45, .10 + brisa() * .16, .45 + brisa() * .4); }
    if (r.salpica) { chorro(r.salpica * 4, 3.4, 6, .22); r.salpica = 0; } espuma.update();
  };
  const metas = () => { const m = H.misionActual?.id; if (m === 'llevar-el-aceite') return [SITIOS.muelle]; if (m === 'saber-por-que') return [!H.tiene('losa-limpia') && SITIOS.losa, !H.tiene('pista-copla') && SITIOS.ulme, !H.tiene('parpadeo-visto') && SITIOS.parpadeo].filter(Boolean); if (m === 'tapar-el-faro') return [SITIOS.muelle]; if (m === 'llevarse-la-mansa') return [r.aceite <= 0 ? SITIOS.muelle : H.tiene('farol-encendido') && rezagada() ? [mansa.x, mansa.z] : H.tiene('boca-cruzada') ? SITIOS.ultima : H.tiene('farol-encendido') ? SITIOS.boca : SITIOS.bajamar]; return []; };
  r.metas = metas; r.objetivo = () => cierre > 0 ? '' : H.misionActual?.objetivo ?? '';
  r.estado = () => ({ x: +lancha.x.toFixed(3), y: +lancha.y.toFixed(3), z: +lancha.z.toFixed(3), rumbo: +lancha.rumbo.toFixed(4), v: +lancha.v.toFixed(3), casco: r.casco, aceite: +r.aceite.toFixed(3), cosas: cosas.cuantas, flotan: cosas.lista.filter(c => !c.rescatada).map(c => [c.x, c.z]), farol: r.farol, carga: +r.carga.toFixed(3), tormenta: { x: +mansa.x.toFixed(2), z: +mansa.z.toFixed(2), lejos: +(r.distancia ?? 0).toFixed(1), sigue: mansa.sigue }, clima: clima.nombre, cubierto: r.cubierto, mision: H.misionActual?.id ?? null, accion: r.accion?.texto ?? null, banderas: H.banderas.length, tiempo: +r.tiempo.toFixed(2), resultado: r.resultado, metas: metas() });
  r.desmontar = () => { cosas.desmontar(); lancha.desmontar(); mansa.desmontar(); rayo.desmontar(); desmontar(espuma.mesh); desmontar(grupo); rojo.dispose(); luzO.material.dispose(); };
  return r;
}
