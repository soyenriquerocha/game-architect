// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// historia.js: lleva la cuenta de lo que ya pasó. Recibe HISTORIA (datos) y contesta qué misión toca, qué dice cada
// quien y si ya hay final. No dibuja, no suena, no usa azar ni la hora: con los mismos eventos da siempre lo mismo.
//
// Todo lo que ocurre deja una bandera con su propio id (evento, diálogo, pista, conclusión, misión). Las banderas
// nunca se quitan: así ninguna llave se pierde.

const propia = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined);

/** ¿Se cumple? «requiere»: todas puestas. «sin»: ninguna puesta. */
export const cumple = (x, hay) => (x?.requiere ?? []).every(b => hay.has(b)) && !(x?.sin ?? []).some(b => hay.has(b));

/** crearHistoria(HISTORIA, { alCambiar(resultado) }) → la partida de historia */
export function crearHistoria(HISTORIA, { alCambiar = null } = {}) {
  const H = { lugares: {}, personajes: {}, eventos: {}, pistas: [], conclusiones: [], misiones: [], dialogos: [], finales: [], mundo: {}, ...HISTORIA };
  const conocidas = new Set([...Object.keys(H.eventos), ...[H.pistas, H.conclusiones, H.misiones, H.dialogos].flat().map(x => x.id),
    ...[Object.values(H.eventos), H.dialogos, H.misiones].flat().flatMap(x => x.da ?? [])]);
  let hay = new Set(), vistos = {}, mundo = { ...H.mundo }, final = null;

  const nada = (id, motivo, falta = [], texto = '') => ({ paso: false, id, motivo, falta, texto, nuevas: [], pistas: [], conclusiones: [], misiones: [], cambia: {}, final: null });
  const buscarFinal = () => H.finales.find(f => cumple(f, hay)) ?? null;

  function ocurrir(id, x, texto) {
    const r = { paso: true, id, motivo: '', falta: [], texto, nuevas: [], pistas: [], conclusiones: [], misiones: [], cambia: {}, final: null };
    const poner = b => { if (!hay.has(b)) { hay.add(b); r.nuevas.push(b); } };
    const dejar = y => { (y.da ?? []).forEach(poner); Object.assign(r.cambia, y.cambia); };
    poner(id); dejar(x);
    for (const p of H.pistas) if (p.en === id && !hay.has(p.id)) { poner(p.id); r.pistas.push(p); }
    for (let sigue = true; sigue;) { // una conclusión puede cerrar una misión, y esa misión abrir y cerrar otra
      sigue = false;
      for (const c of H.conclusiones) if (!hay.has(c.id) && c.pistas.filter(p => hay.has(p)).length >= (c.bastan ?? 2)) { poner(c.id); r.conclusiones.push(c); sigue = true; }
      for (const m of H.misiones) if (!hay.has(m.id) && cumple(m, hay) && m.termina.every(b => hay.has(b))) { poner(m.id); dejar(m); r.misiones.push(m); sigue = true; }
    }
    Object.assign(mundo, r.cambia); r.final = final = buscarFinal();
    if (r.nuevas.length) alCambiar?.(r);
    return r;
  }

  /** Lo que quien puede decir ahora: solo lo más específico (más condiciones) de lo que se cumple. */
  function candidatos(quien) {
    const si = H.dialogos.filter(d => d.quien === quien && cumple(d, hay) && !(d.una && hay.has(d.id)));
    const peso = d => (d.requiere?.length ?? 0) + (d.sin?.length ?? 0), tope = Math.max(...si.map(peso));
    return si.filter(d => peso(d) === tope);
  }

  return {
    get banderas() { return [...hay]; },
    get mundo() { return { ...mundo }; },
    get final() { return final; },
    get misionActual() { return final ? null : H.misiones.find(m => !hay.has(m.id) && cumple(m, hay)) ?? null; },
    get pistas() { return H.pistas.filter(p => hay.has(p.id)); },
    tiene: b => hay.has(b),
    /** Lo que falta para que un evento pueda pasar: [] si ya se puede. Sirve para prender o apagar un botón. */
    falta(id) { const e = propia(H.eventos, id); return e ? [...(propia(H.lugares, e.lugar)?.requiere ?? []), ...(e.requiere ?? [])].filter(b => !hay.has(b)) : []; },

    /** El juego avisa que algo pasó. Devuelve qué cambió; si no se podía, paso es false y motivo dice por qué. */
    evento(id) {
      const e = propia(H.eventos, id);
      if (!e) return nada(id, 'desconocido');
      if (final) return nada(id, 'terminada');
      if (hay.has(id)) return nada(id, 'repetido');
      const falta = this.falta(id);
      if (falta.length || !cumple(e, hay) || !cumple(propia(H.lugares, e.lugar), hay)) return nada(id, 'cerrado', falta, e.siNo ?? '');
      return ocurrir(id, e, e.texto ?? '');
    },

    /** Una frase de ese personaje, o null si no tiene nada que decir. Alterna lo menos oído. */
    dialogo(quien, id = null) {
      if (final) return null;
      const d = candidatos(quien).filter(x => !id || x.id === id).sort((a, b) => (vistos[a.id] ?? 0) - (vistos[b.id] ?? 0))[0];
      if (!d) return null;
      const n = vistos[d.id] ?? 0; vistos[d.id] = n + 1;
      return { ...ocurrir(d.id, d, d.variantes[n % d.variantes.length]), quien, nombre: propia(H.personajes, quien)?.nombre ?? quien };
    },
    hablables: quien => candidatos(quien).map(d => d.id),

    /** Datos simples para el guardado: guardado.guardar('historia', h.serializar()). */
    serializar: () => ({ v: 1, banderas: [...hay], vistos: { ...vistos }, mundo: { ...mundo } }),
    /** true si se pudo. Con datos rotos no toca nada y devuelve false; lo que ya no existe en HISTORIA se ignora. */
    cargar(d) {
      if (!d || typeof d !== 'object' || d.v !== 1 || !Array.isArray(d.banderas)) return false;
      hay = new Set(d.banderas.filter(b => conocidas.has(b))); mundo = { ...H.mundo, ...d.mundo }; vistos = {};
      for (const x of H.dialogos) { const n = propia(d.vistos, x.id); if (Number.isInteger(n) && n > 0) vistos[x.id] = n; }
      final = buscarFinal();
      return true;
    },
    reiniciar() { hay = new Set(); vistos = {}; mundo = { ...H.mundo }; final = null; },
  };
}
