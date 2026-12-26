// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// sonido.js: sonido sin archivos. Tres canales (música, ambiente, efectos) con su volumen, capas de ruido que siguen al
// juego, golpes, soplos, notas, motores y un bucle musical que se escribe con acordes, con su capa de peligro. Nada suena antes del primer clic.
import { clamp, random } from './mate.js';

const NOTAS = { do: 0, 'do#': 1, re: 2, 're#': 3, mi: 4, fa: 5, 'fa#': 6, sol: 7, 'sol#': 8, la: 9, 'la#': 10, si: 11 };
const MODOS = { mayor: [0, 2, 4, 5, 7, 9, 11], menor: [0, 2, 3, 5, 7, 8, 10], dorico: [0, 2, 3, 5, 7, 9, 10], frigio: [0, 1, 3, 5, 7, 8, 10], lidio: [0, 2, 4, 6, 7, 9, 11] };
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

export function crearSonido({ musica = .5, ambiente = .8, efectos = .9 } = {}) {
  let ac = null, salida, cuarto, ruido, callado = false, cancion = null, ultimaPedida = null, tension = 0; const canal = {}, vol = { musica, ambiente, efectos }, capas = {};
  function iniciar() {
    if (ac) { ac.resume(); return true; } const A = globalThis.AudioContext || globalThis.webkitAudioContext; if (!A) return false; ac = new A();
    salida = ac.createGain(); salida.gain.value = callado ? 0 : .8; const tope = ac.createDynamicsCompressor(); tope.threshold.value = -10; tope.ratio.value = 8; salida.connect(tope).connect(ac.destination);
    for (const k in vol) { canal[k] = ac.createGain(); canal[k].gain.value = vol[k]; canal[k].connect(salida); }
    const n = ac.sampleRate * 6; ruido = ac.createBuffer(1, n, ac.sampleRate); const d = ruido.getChannelData(0), z = random(5); let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const w = z() * 2 - 1; a = .997 * a + w * .03; b = .96 * b + w * .1; c = .6 * c + w * .35; d[i] = (a + b + c) * .6; }
    const eco = ac.createBuffer(2, ac.sampleRate * 2.4, ac.sampleRate); for (let k = 0; k < 2; k++) { const q = eco.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (z() * 2 - 1) * (1 - i / q.length) ** 3; } cuarto = ac.createConvolver(); cuarto.buffer = eco; const humedo = ac.createGain(); humedo.gain.value = .3; cuarto.connect(humedo).connect(canal.efectos);
    for (const k in capas) armar(capas[k]); document.addEventListener('visibilitychange', () => { if (document.hidden) ac.suspend(); else ac.resume(); }); if (ultimaPedida) s.musica(ultimaPedida); return true;
  }
  const armar = l => { if (l.voces) return armarZumbido(l); const f = ac.createBufferSource(); f.buffer = ruido; f.loop = true; f.playbackRate.value = l.ritmo; l.f = ac.createBiquadFilter(); l.f.type = l.tipo; l.f.Q.value = l.q; l.g = ac.createGain(); l.g.gain.value = 0; f.connect(l.f).connect(l.g).connect(canal.ambiente); f.start(0, 1.7); };
  const armarZumbido = l => { l.g = ac.createGain(); l.g.gain.value = 0; l.f = ac.createBiquadFilter(); l.f.type = 'lowpass'; l.f.Q.value = .8; l.f.frequency.value = 200; l.f.connect(l.g).connect(canal.ambiente); l.o = l.voces.map(([m, k]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = l.onda; o.frequency.value = 60 * m; g.gain.value = k; o.connect(g).connect(l.f); o.start(); return [o, m]; }); };
  const s = { iniciar, get listo() { return !!ac; },
    silencio(si = !callado) { callado = si; if (ac) salida.gain.setTargetAtTime(si ? 0 : .8, ac.currentTime, .05); return si; },
    volumen(cual, v) { vol[cual] = clamp(v); if (ac) canal[cual].gain.setTargetAtTime(vol[cual], ac.currentTime, .05); return vol[cual]; }, volumenes: vol,
    /** Capa continua (viento, mar, motor, lluvia). Luego se mueve con ajustar(nombre, nivel, frecuencia). */
    capa(nombre, { tipo = 'bandpass', q = .5, ritmo = 1 } = {}) { capas[nombre] = { tipo, q, ritmo }; if (ac) armar(capas[nombre]); },
    /** Capa continua con tono (motor, turbina, zumbido eléctrico). voces: [[múltiplo, volumen], …]. Se mueve con ajustar(). */
    zumbido(nombre, { onda = 'sawtooth', voces = [[1, .5], [1.01, .35], [.5, .5]], brillo = 5 } = {}) { capas[nombre] = { onda, voces, brillo }; if (ac) armar(capas[nombre]); },
    ajustar(nombre, nivel, frecuencia) { const l = capas[nombre]; if (!ac || !l?.g) return; if (l.o) { for (const [o, m] of l.o) o.frequency.setTargetAtTime(frecuencia * m, ac.currentTime, .06); l.g.gain.setTargetAtTime(nivel, ac.currentTime, .08); l.f.frequency.setTargetAtTime(frecuencia * l.brillo, ac.currentTime, .08); return; } l.g.gain.setTargetAtTime(nivel, ac.currentTime, .08); l.f.frequency.setTargetAtTime(frecuencia, ac.currentTime, .08); },
    nota(frec, { nivel = .2, dura = 1.4, tipo = 'sine', retraso = 0, brillo = .25, hasta = 0 } = {}) { if (!ac) return; const t = ac.currentTime + retraso + .005; for (const [m, k] of [[1, 1], [2.01, brillo], [3.98, brillo * .35]]) { if (!k) continue; const o = ac.createOscillator(), g = ac.createGain(); o.type = tipo; o.frequency.setValueAtTime(frec * m, t); if (hasta > 0) o.frequency.exponentialRampToValueAtTime(hasta * m, t + dura * .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(nivel * k, t + .006); g.gain.exponentialRampToValueAtTime(1e-4, t + dura / m ** .5); o.connect(g); g.connect(canal.efectos); g.connect(cuarto); o.start(t); o.stop(t + dura + .05); } },
    golpe(fuerza = 1, { tono = 420, dura = .5, retraso = 0 } = {}) { if (!ac) return; const t = ac.currentTime + retraso + .005, b = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); b.buffer = ruido; b.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(tono * 3, t); f.frequency.exponentialRampToValueAtTime(tono * .3, t + dura * .7); g.gain.setValueAtTime(fuerza * 1.2, t); g.gain.exponentialRampToValueAtTime(1e-4, t + dura); b.connect(f).connect(g).connect(canal.efectos); b.start(t, (tono * 7) % 5); b.stop(t + dura + .05); const o = ac.createOscillator(), h = ac.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(38, t + .22); h.gain.setValueAtTime(fuerza * .5, t); h.gain.exponentialRampToValueAtTime(1e-4, t + .3); o.connect(h).connect(canal.efectos); o.start(t); o.stop(t + .32); },
    /** Soplo: ruido que barre de un tono a otro sin golpe grave (ráfaga, espada, salto, puerta corrediza). */
    soplo(fuerza = .3, { de = 400, a = 1400, dura = .35, q = 1.2, retraso = 0 } = {}) { if (!ac) return; const t = ac.currentTime + retraso + .005, b = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); b.buffer = ruido; b.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(de, t); f.frequency.exponentialRampToValueAtTime(a, t + dura); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(fuerza * 2, t + dura * .3); g.gain.exponentialRampToValueAtTime(1e-4, t + dura); b.connect(f).connect(g).connect(canal.efectos); b.start(t, (de * .013) % 5); b.stop(t + dura + .05); },
    /** Trueno: retumba tarde y largo si cayó lejos; cercania va de 0 a 1. */
    trueno(retraso = 2, cercania = .5) { if (!ac) return; for (const [d, k] of [[0, 1], [.35, .6], [.9, .5], [1.7, .3]]) s.golpe((.25 + .5 * cercania) * k, { tono: 70 + 150 * cercania, dura: 2.2, retraso: retraso + d }); },

    /**
     * Bucle musical escrito con acordes. Se calcula entero una vez y se repite, así que no gasta mientras juegas.
     * { tono: 'la', modo: 'menor', pulso: 84, acordes: [1, 6, 3, 7], melodia: true, bajo: true, ritmo: .5, semilla: 3 }
     * Con `peligro: true` calcula además una capa de percusión del mismo largo, muda hasta que llames a peligro(nivel).
     */
    async musica(p) { ultimaPedida = p; if (!ac) return; const mia = p; s.pararMusica(.8, true); if (!p) return;
      const [buf, extra] = await Promise.all([componer(p, ac.sampleRate), p.peligro ? componer({ ...p, melodia: false, colchon: false, ritmo: 1.5, brillo: .1 }, ac.sampleRate) : null]); if (ultimaPedida !== mia) return;
      const t = ac.currentTime + .05, suena = (b, nivel) => { const f = ac.createBufferSource(), g = ac.createGain(); f.buffer = b; f.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(nivel, t, .7); f.connect(g).connect(canal.musica); f.start(t); return { f, g }; };
      cancion = { ...suena(buf, 1), extra: extra && suena(extra, tension) }; },
    /** Sube o baja la capa de peligro, de 0 a 1. Suena a compás porque nació junto con la música. */
    peligro(nivel) { nivel = clamp(nivel); if (nivel === tension) return; tension = nivel; if (ac && cancion?.extra) cancion.extra.g.gain.setTargetAtTime(nivel, ac.currentTime, .5); },
    pararMusica(segundos = 1.5, interna = false) { if (!interna) ultimaPedida = null; if (!cancion) return; const c = cancion; cancion = null; for (const q of [c, c.extra]) if (q) { q.g.gain.setTargetAtTime(0, ac.currentTime, segundos / 4); q.f.stop(ac.currentTime + segundos); } } };
  return s;
}

/** Escribe el bucle en memoria. Se calculan dos vueltas y se guarda la segunda, que ya trae la cola de la primera. */
export async function componer({ tono = 'la', modo = 'menor', pulso = 84, acordes = [1, 6, 3, 7], melodia = true, bajo = true, colchon = true, ritmo = .5, semilla = 3, brillo = .4 } = {}, muestras = 44100) {
  const escala = MODOS[modo] ?? MODOS.menor, raiz = 45 + ((NOTAS[tono] ?? 9) - 9 + 12) % 12, paso = 60 / pulso / 4, compas = paso * 16, vuelta = compas * acordes.length, total = Math.round(vuelta * muestras), oc = new OfflineAudioContext(2, total * 2, muestras), z = random(semilla), sal = oc.createGain(); sal.gain.value = .34; sal.connect(oc.destination);
  const grado = (g, oct = 0) => raiz + escala[((g - 1) % 7 + 7) % 7] + 12 * (Math.floor((g - 1) / 7) + oct);
  const voz = (m, t, dura, nivel, tipo, corte, ataque = .01, lado = 0) => { const o = oc.createOscillator(), f = oc.createBiquadFilter(), g = oc.createGain(), p = oc.createStereoPanner(); o.type = tipo; o.frequency.value = hz(m); f.type = 'lowpass'; f.frequency.value = corte; p.pan.value = lado; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(nivel, t + ataque); g.gain.setTargetAtTime(0, t + dura * .6, dura * .25); o.connect(f).connect(g).connect(p).connect(sal); o.start(t); o.stop(t + dura * 2); };
  const golpe = (t, nivel, alto) => { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.setValueAtTime(alto ? 900 : 120, t); o.frequency.exponentialRampToValueAtTime(alto ? 300 : 42, t + .12); g.gain.setValueAtTime(nivel, t); g.gain.exponentialRampToValueAtTime(1e-4, t + (alto ? .05 : .28)); o.connect(g).connect(sal); o.start(t); o.stop(t + .3); };
  const partitura = []; let ultima = 8; // la melodía camina por grados vecinos; un salto grande de vez en cuando
  acordes.forEach((g, c) => { const t = c * compas; if (colchon) [0, 2, 4].forEach((k, i) => partitura.push(['voz', grado(g + k, 1), t, compas * .95, .13, 'triangle', 600 + 1400 * brillo, .5, (i - 1) * .4])); if (bajo) for (const q of [0, 6, 8, 11, 14]) partitura.push(['voz', grado(g, -1) , t + q * paso, paso * 2.4, q ? .2 : .3, 'sine', 500, .01, 0]);
    if (ritmo > 0) for (let q = 0; q < 16; q++) { if (q % 8 === 0) partitura.push(['golpe', t + q * paso, .75 * ritmo, false]); if (q % 4 === 2) partitura.push(['golpe', t + q * paso, .13 * ritmo, true]); }
    if (melodia) for (let q = 0; q < 16; q += 2) { if (z() < .45 && q) continue; const fuerte = q % 8 === 0; ultima = fuerte ? g + [0, 2, 4, 7][Math.floor(z() * 4)] : ultima + (z() < .5 ? -1 : 1) * (z() < .15 ? 3 : 1); ultima = clamp(ultima, 3, 13); partitura.push(['voz', grado(ultima, 2), t + q * paso, paso * 3, .15, 'sine', 3200, .015, (z() - .5) * .5]); } });
  for (const v of [0, vuelta]) for (const [que, ...a] of partitura) if (que === 'voz') { const [m, t, ...r] = a; voz(m, t + v, ...r); } else golpe(a[0] + v, a[1], a[2]);
  const dos = await oc.startRendering(), uno = new AudioBuffer({ length: total, numberOfChannels: 2, sampleRate: muestras }); for (let k = 0; k < 2; k++) uno.copyToChannel(dos.getChannelData(k).subarray(total, total * 2), k); return uno;
}
