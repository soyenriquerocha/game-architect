// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// imagen.mjs — leer una foto PNG sin instalar nada y medir luz, contraste y destellos. Solo cuentas: aquí no hay navegador.
import zlib from "node:zlib";

/** PNG de 8 bits sin entrelazar (lo que entrega Chrome) → { ancho, alto, canales, datos }. */
export function leerPng(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error("No es una foto PNG.");
  const ancho = buf.readUInt32BE(16), alto = buf.readUInt32BE(20), canales = { 2: 3, 6: 4 }[buf[25]];
  if (buf[24] !== 8 || !canales || buf[28]) throw new Error("Ese PNG no es de 8 bits en color.");
  const partes = []; for (let i = 8; i + 8 <= buf.length;) { const n = buf.readUInt32BE(i); if (buf.toString("latin1", i + 4, i + 8) === "IDAT") partes.push(buf.subarray(i + 8, i + 8 + n)); i += n + 12; }
  const cru = zlib.inflateSync(Buffer.concat(partes)), fila = ancho * canales, datos = new Uint8Array(fila * alto);
  for (let y = 0; y < alto; y++) {
    const f = cru[y * (fila + 1)], o = y * (fila + 1) + 1, d = y * fila;
    for (let x = 0; x < fila; x++) {
      const a = x >= canales ? datos[d + x - canales] : 0, b = y ? datos[d + x - fila] : 0, c = x >= canales && y ? datos[d + x - fila - canales] : 0; let p = 0;
      if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1; else if (f === 4) { const q = a + b - c, A = Math.abs(q - a), B = Math.abs(q - b), C = Math.abs(q - c); p = A <= B && A <= C ? a : B <= C ? b : c; }
      datos[d + x] = cru[o + x] + p;
    }
  }
  return { ancho, alto, canales, datos };
}

const LINEAL = Float64Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const lineal = (v) => LINEAL[Math.max(0, Math.min(255, Math.round(v)))];
/** Luminancia relativa (0 negro, 1 blanco), con la fórmula de WCAG 2.2. */
export const luminancia = (r, g, b) => .2126 * lineal(r) + .7152 * lineal(g) + .0722 * lineal(b);
export const contraste = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);

/** Cuánto varía la luz de la foto (desviación, 0 a 1). Casi 0 = salió de un solo color. */
export function variacion({ ancho, alto, canales, datos }) {
  let n = 0, s = 0, q = 0; for (let i = 0; i < ancho * alto; i += 7) { const k = i * canales, l = (datos[k] + datos[k + 1] + datos[k + 2]) / 765; n++; s += l; q += l * l; }
  return Math.sqrt(Math.max(0, q / n - (s / n) ** 2));
}

/**
 * Contraste de un texto sobre lo que de verdad tiene detrás. `con` y `sin` son dos fotos iguales, con las letras
 * puestas y con las letras transparentes. Se miran los píxeles que las letras tocan. Devuelve el valor que cumplen
 * nueve de cada diez, para que un solo píxel claro no repruebe ni un promedio esconda la mitad ilegible.
 */
export function contrasteDeTexto(con, sin, caja, color) {
  const [r, g, b, a = 1] = color, x0 = Math.max(0, Math.floor(caja.x)), y0 = Math.max(0, Math.floor(caja.y)), x1 = Math.min(con.ancho, Math.ceil(caja.x + caja.ancho)), y1 = Math.min(con.alto, Math.ceil(caja.y + caja.alto)), v = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const k = (y * con.ancho + x) * con.canales, m = (y * sin.ancho + x) * sin.canales, d = Math.abs(con.datos[k] - sin.datos[m]) + Math.abs(con.datos[k + 1] - sin.datos[m + 1]) + Math.abs(con.datos[k + 2] - sin.datos[m + 2]);
    if (d < 6) continue; // aquí no hay letra (o la letra es igual a su fondo: eso lo atrapa `pintados`)
    const R = sin.datos[m], G = sin.datos[m + 1], B = sin.datos[m + 2]; v.push(contraste(luminancia(r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a)), luminancia(R, G, B)));
  }
  if (!v.length) return { contraste: 1, pintados: 0 };
  v.sort((p, q) => p - q); return { contraste: v[Math.floor(v.length * .1)], pintados: v.length };
}

// Definición de WCAG 2.2, criterio 2.3.1: un destello es un par de cambios opuestos de luminancia de 0.1 o más, con el
// lado oscuro por debajo de 0.8. El rojo saturado cuenta aparte. Consultado el 2026-12-25.
const CAMBIO = .1, OSCURO = .8, CAMBIO_ROJO = 20;
export const AREA = .2;      // parte de la pantalla que debe cambiar a la vez; más estricto que el 25 % de un campo de 10°
export const TOPE = 3;       // destellos por segundo que se toleran

/**
 * Momentos en que una serie cambia de rumbo con fuerza y rapidez: [{ i, sube }]. `ventana` = cuadros en que debe caber
 * el cambio: un amanecer sube igual de alto que un destello, pero despacio, y no cuenta.
 */
export function saltos(serie, cambio, oscuro = Infinity, ventana = Infinity) {
  const s = []; let rumbo = 0, desde = 0;
  for (let i = 1; i < serie.length; i++) {
    let min = Infinity, max = -Infinity; for (let k = Math.max(desde, i - ventana); k < i; k++) { if (serie[k] < min) min = serie[k]; if (serie[k] > max) max = serie[k]; }
    if (rumbo <= 0 && serie[i] - min >= cambio && min < oscuro) { s.push({ i, sube: true }); rumbo = 1; desde = i; } else if (rumbo >= 0 && max - serie[i] >= cambio && serie[i] < oscuro) { s.push({ i, sube: false }); rumbo = -1; desde = i; }
  }
  return s;
}

/**
 * Cuenta destellos en cuadros seguidos. Cada cuadro es una lista de celdas [r, g, b] de 0 a 255, aplanada.
 * Devuelve el peor segundo: { porSegundo, enSegundo, rojos }.
 */
export function contarDestellos(cuadros, porSegundo) {
  const n = cuadros[0]?.length / 3 | 0, vacio = { porSegundo: 0, enSegundo: 0, rojos: 0 }, ventana = Math.max(2, Math.round(porSegundo * .2)); // 0.2 s: más lento que eso no llega a tres por segundo
  if (cuadros.length < 3 || !n) return vacio;
  const cuenta = (valor, cambio, oscuro) => {
    const sube = new Float64Array(cuadros.length), baja = new Float64Array(cuadros.length), serie = new Float64Array(cuadros.length);
    for (let c = 0; c < n; c++) { for (let i = 0; i < cuadros.length; i++) { const q = cuadros[i]; serie[i] = valor(q[c * 3], q[c * 3 + 1], q[c * 3 + 2]); } for (const s of saltos(serie, cambio, oscuro, ventana)) (s.sube ? sube : baja)[s.i]++; }
    // Un mismo destello no llega a todas las celdas en el mismo cuadro: se juntan los cercanos.
    const junto = Math.max(1, Math.round(porSegundo * .034)), eventos = []; let ultimo = 0, cierre = 0;
    const suma = (l, i) => { let t = 0; for (let k = Math.max(cierre + 1, i - junto); k <= i; k++) t += l[k]; return t / n; }; // lo ya contado no se vuelve a sumar: si no, un parpadeo en cada cuadro se anula solo
    for (let i = 1; i < cuadros.length; i++) { const u = suma(sube, i), d = suma(baja, i), r = u >= AREA && u >= d ? 1 : d >= AREA ? -1 : 0; if (r && r !== ultimo) { eventos.push(i); ultimo = r; cierre = i; } }
    let peor = 0, en = 0; for (let a = 0, b = 0; b < eventos.length; b++) { while (eventos[b] - eventos[a] >= porSegundo) a++; const k = Math.floor((b - a + 1) / 2); if (k > peor) { peor = k; en = eventos[a] / porSegundo; } }
    return { peor, en };
  };
  const luz = cuenta(luminancia, CAMBIO, OSCURO);
  const rojo = cuenta((r, g, b) => { const [R, G, B] = [lineal(r), lineal(g), lineal(b)], t = R + G + B; return t > 0 && R / t >= .8 ? Math.max(0, (R - G - B) * 320) : 0; }, CAMBIO_ROJO);
  return { porSegundo: Math.max(luz.peor, rojo.peor), enSegundo: luz.peor >= rojo.peor ? luz.en : rojo.en, rojos: rojo.peor };
}
