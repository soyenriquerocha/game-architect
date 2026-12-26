#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// accesible.mjs — lo medible de accesibilidad: destellos, contraste real sobre la imagen, letra, botones, foco, teclado,
// pantalla de celular y menos movimiento. Detienen: destellos, contraste, letra y botones. Lo demás avisa.
import path from "node:path";
import { crearSesion, irAPantalla, JuegoTrabado } from "./lib/navegador.mjs";
import { NO_MEDIDO, NO_PASA, PASA, codigoDe, crearInforme, ejecutar, esPrincipal, leerOpciones, num, numero, textoInforme } from "./lib/informe.mjs";
import { AREA, TOPE, contarDestellos, contrasteDeTexto, leerPng } from "./lib/imagen.mjs";
import { cargarGuion, jugarAlAzar } from "./jugar.mjs";

const AYUDA = `Uso: node accesible.mjs --juego juego [opciones]
  --guion <archivo>     busca destellos también en la partida que gana y la que pierde
  --segundos <n>        segundos del juego que mira el jugador al azar (20)
  --espera <segundos>   cuánto esperar a que abra o responda (45)
  --exigir-todo         lo que no se pudo medir también detiene
  --playwright <ruta>   carpeta node_modules donde está Playwright
  --json                resultado para otro programa
Detienen: destellos, contraste, letra y botones. Avisan: foco, teclado, pantalla y movimiento.
Salida: 0 = pasa, 1 = algo que detiene no pasa, 2 = no se pudo correr.
Límite: no es un certificado médico ni legal. Un juego que pasa puede afectar a alguien con epilepsia fotosensible.
Mira 30 cuadros por segundo de juego: un parpadeo de más de 15 por segundo se le puede escapar.
`;
export const LETRA_MINIMA = 16;  // px de la página. Piso propio; de 18 para arriba se lee mejor a distancia de escritorio
export const BOTON_MINIMO = 44;  // px por lado, la medida que cubre la yema de un dedo
const CUADROS = 30;              // cuadros por segundo del juego que se comparan
const PANTALLAS = ["titulo", "jugando", "pausa", "ajustes", "fin"];

/** Contraste que se pide: 4.5, o 3 si la letra es grande (24 px, o 18.66 px en negrita). Es la regla AA de WCAG 2.2. */
export const contrasteMinimo = ({ px, peso }) => (px >= 24 || (px >= 18.66 && peso >= 700) ? 3 : 4.5);
/** El segundo con más cambios de luz: ahí se repite la prueba con fotos de la página entera. */
export function masActivo(cuadros, porSegundo) {
  const c = cuadros.map((q, i) => { if (!i) return 0; let s = 0; const a = cuadros[i - 1]; for (let k = 0; k < q.length; k++) s += Math.abs(q[k] - a[k]); return s / q.length; });
  let s = 0, peor = -1, en = 0; for (let i = 0; i < c.length; i++) { s += c[i]; if (i >= porSegundo) s -= c[i - porSegundo]; if (s > peor + 1e-6) { peor = s; en = Math.max(0, i - porSegundo + 1); } }
  return en;
}
const unicos = (l) => [...new Set(l)];
const corto = (l, n = 5) => l.slice(0, n).join("\n") + (l.length > n ? `\ny ${l.length - n} más` : "");

// Se ejecuta dentro de la página: qué texto y qué controles se ven ahora mismo.
const MIRAR = (vuelta) => {
  const W = innerWidth, H = innerHeight, visible = (n) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && n.getClientRects().length > 0;
  const opacidad = (n) => { let o = 1; for (; n; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; };
  const lienzo = document.createElement("canvas").getContext("2d", { willReadFrequently: true }), rgba = (c) => { lienzo.clearRect(0, 0, 1, 1); lienzo.fillStyle = "#000"; lienzo.fillStyle = c; lienzo.fillRect(0, 0, 1, 1); const d = lienzo.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const quien = (n) => (n.getAttribute("aria-label") || n.innerText || n.id || n.tagName).trim().replace(/\s+/g, " ").slice(0, 40), textos = [], botones = [], cortes = [];
  const rueda = (n) => { for (let p = n.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1) return p; } return null; };
  for (const n of document.querySelectorAll("button,a[href],input,select,textarea,[role=button],[data-ir]")) {
    if (n.type === "hidden" || !visible(n) || n.closest("[inert]")) continue; if (rueda(n)) n.scrollIntoView({ block: "center" });
    const zona = n.matches("input,select") && n.closest("label") ? n.closest("label") : n, r = zona.getBoundingClientRect(), q = n.getBoundingClientRect(), x = q.x + q.width / 2, y = q.y + q.height / 2, tapa = document.elementFromPoint(x, y);
    botones.push({ quien: quien(zona), ancho: r.width, alto: r.height, x: r.x, y: r.y, apagado: !!n.disabled, tapado: x >= 0 && y >= 0 && x < W && y < H && tapa && !n.contains(tapa) && !zona.contains(tapa) ? tapa.id || tapa.className || tapa.tagName : null, fuera: r.x < -1 || r.y < -1 || r.right > W + 1 || r.bottom > H + 1 });
  }
  for (const n of document.querySelectorAll("[data-pantalla]:not([hidden]), [data-pantalla]:not([hidden]) *, #aviso.visible")) { if (!visible(n)) continue; const r = n.getBoundingClientRect(), s = getComputedStyle(n); if (n.innerText?.trim() && (r.x < -1 || r.right > W + 1 || (!rueda(n) && (r.y < -1 || r.bottom > H + 1)))) cortes.push(`«${quien(n)}» se sale de la pantalla`); else if (/hidden|clip/.test(s.overflowX) && n.scrollWidth > n.clientWidth + 1) cortes.push(`«${quien(n)}» sale cortado`); }
  for (const l of document.querySelectorAll("canvas")) { const r = l.getBoundingClientRect(); if (r.width > W + 1 || r.height > H + 1) cortes.push(`el dibujo mide ${Math.round(r.width)}×${Math.round(r.height)} y la pantalla ${W}×${H}`); }
  // Una lista que se desliza se mira por tramos: la letra que quedó escondida no tiene fondo que medir.
  let vueltas = 1; for (const n of document.querySelectorAll("[data-pantalla]:not([hidden]), [data-pantalla]:not([hidden]) *")) { const sobra = n.scrollHeight - n.clientHeight; if (sobra > 1 && n.clientHeight > 60 && /auto|scroll/.test(getComputedStyle(n).overflowY)) { const tramo = n.clientHeight * .6; vueltas = Math.max(vueltas, Math.ceil(sobra / tramo) + 1); n.scrollTop = vuelta * tramo; } }
  const paseo = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (paseo.nextNode()) {
    const t = paseo.currentNode, n = t.parentElement; if (!t.data.trim() || /^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(n.tagName) || !visible(n)) continue;
    const caja = rueda(n)?.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(t); const s = getComputedStyle(n), c = rgba(s.webkitTextFillColor || s.color); c[3] *= opacidad(n);
    for (const r of g.getClientRects()) if (r.width > 1 && r.height > 1) textos.push({ dentro: r.x >= 0 && r.y >= 0 && r.right <= W + 1 && r.bottom <= H + 1 && (!caja || (r.y >= caja.y && r.bottom <= caja.bottom)), texto: t.data.trim().replace(/\s+/g, " ").slice(0, 40), x: r.x, y: r.y, ancho: r.width, alto: r.height, px: parseFloat(s.fontSize), peso: +s.fontWeight || 400, color: c });
  }
  return { textos, botones, cortes, vueltas };
};

/** Mira una pantalla quieta: devuelve controles y textos con su contraste real. */
async function mirarPantalla(p, vuelta = 0) {
  // Sin transiciones: si no, la foto agarra letras a medio aparecer.
  await p.pide(() => { if (document.getElementById("ga-quieto")) return; const s = document.createElement("style"); s.id = "ga-quieto"; s.textContent = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}html.ga-sin-letra *{-webkit-text-fill-color:transparent!important}"; document.head.append(s); });
  const m = await p.pide(MIRAR, vuelta), con = leerPng(await p.foto({ scale: "css" }));
  await p.pide(() => { document.documentElement.classList.add("ga-sin-letra"); }); const sin = leerPng(await p.foto({ scale: "css" })); await p.pide(() => { document.documentElement.classList.remove("ga-sin-letra"); });
  for (const t of m.textos) Object.assign(t, contrasteDeTexto(con, sin, t, t.color));
  for (let v = 1; !vuelta && v < Math.min(m.vueltas, 12); v++) m.textos.push(...(await mirarPantalla(p, v)).textos);
  return m;
}

/** Graba en chico los cuadros de una partida: el dibujo del juego, cuadro por cuadro. */
async function grabar(p, partida) {
  const cuadros = [], j = { ...p.j, async avanzar(s) {
    let e, falta = Math.round(s * CUADROS); if (!falta) return p.j.avanzar(s, true);
    while (falta > 0) { const n = Math.min(60, falta); falta -= n; const r = await p.pide(([n, h]) => { const c = [...document.querySelectorAll("canvas")].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0], f = []; let e;
      // Se achica a la mitad cada vez: de un solo golpe se saltaría píxeles y el pasto en movimiento parecería parpadear.
      const pasos = (globalThis.__chico ??= [1024, 512, 256, 128, 64, 32].map((w) => Object.assign(document.createElement("canvas"), { width: w, height: w * 9 / 16 }).getContext("2d", { willReadFrequently: w === 32 }))), m = pasos.at(-1);
      for (let i = 0; i < n; i++) { e = globalThis.__juego.avanzar(h, true); let de = c; for (const q of pasos) { const { width: w, height: a } = q.canvas; q.fillStyle = "#000"; q.fillRect(0, 0, w, a); if (de) q.drawImage(de, 0, 0, w, a); de = q.canvas; } const d = m.getImageData(0, 0, 32, 18).data; let t = ""; for (let k = 0; k < d.length; k += 4) t += String.fromCharCode(d[k], d[k + 1], d[k + 2]); f.push(btoa(t)); } return { e, f }; }, [n, 1 / CUADROS]);
      e = r.e; p.segundos += n / CUADROS; for (const f of r.f) cuadros.push(Buffer.from(f, "base64")); }
    return e; } };
  await partida(j); return cuadros;
}
/** Repite la misma partida, avanza rápido hasta `desde` y toma fotos de la página entera: así entran letreros y velos. */
async function fotografiar(p, partida, desde, cuantos) {
  const cuadros = [], FIN = Symbol("fin"); let van = 0;
  const j = { ...p.j, async avanzar(s) { let e, falta = Math.round(s * CUADROS); if (!falta) return p.j.avanzar(s, true); const salto = Math.min(falta, desde - van); if (salto > 0) { e = await p.j.avanzar(salto / CUADROS); van += salto; falta -= salto; } for (; falta > 0; falta--, van++) { if (van >= desde + cuantos) throw FIN; e = await p.j.avanzar(1 / CUADROS, true); cuadros.push(reducir(leerPng(await p.foto({ scale: "css" })))); } return e; } };
  try { await partida(j); } catch (e) { if (e !== FIN) throw e; } await p.j.entrada(null); return cuadros;
}
/** Foto grande → 32×18 celdas promediadas. */
export function reducir({ ancho, alto, canales, datos }, w = 32, h = 18) {
  const s = new Float64Array(w * h * 3), n = new Float64Array(w * h);
  for (let y = 0; y < alto; y += 3) for (let x = 0; x < ancho; x += 3) { const c = Math.floor(y * h / alto) * w + Math.floor(x * w / ancho), k = (y * ancho + x) * canales; n[c]++; for (let i = 0; i < 3; i++) s[c * 3 + i] += datos[k + i]; }
  return Uint8Array.from(s, (v, i) => v / Math.max(1, n[i / 3 | 0]));
}

/** Recorre con Tab: a qué controles llega y en cuáles no se nota el foco. */
async function recorrerConTab(p) {
  const total = await p.pide(() => { document.activeElement?.blur?.(); const v = [...document.querySelectorAll("button,a[href],input,select,textarea,[role=button],[data-ir]")].filter((n) => n.type !== "hidden" && !n.disabled && !n.closest("[inert]") && !n.closest(".tactil") && n.checkVisibility({ visibilityProperty: true })); const f = (n) => { const s = getComputedStyle(n); return [s.outlineStyle === "none" ? "" : s.outline, s.boxShadow, s.borderColor, s.backgroundColor, s.textDecorationLine].join("|"); }; globalThis.__tab = { v, f, antes: v.map(f), con: new Map() }; return v.length; });
  for (let i = 0; i < total + 4; i++) { await p.pagina.keyboard.press("Tab"); await p.pide(() => { const t = globalThis.__tab, k = t.v.indexOf(document.activeElement); if (k >= 0) t.con.set(k, t.f(t.v[k]) !== t.antes[k]); }); }
  return p.pide(() => { const t = globalThis.__tab, q = (n) => (n.getAttribute("aria-label") || n.closest("label")?.innerText || n.innerText || n.id || n.tagName).trim().slice(0, 40); return { total: t.v.length, sinLlegar: t.v.filter((_, k) => !t.con.has(k)).map(q), sinFoco: [...t.con].filter(([, si]) => !si).map(([k]) => q(t.v[k])) }; });
}

/** Cuánto tiembla y se ladea la cámara en una partida fija. null si el juego no comparte su cámara. */
async function medirCamara(p) {
  await p.j.reiniciar(7); const v = []; if (!(await p.pide(() => !!globalThis.__juego.mundo?.camera?.matrixWorld))) return null;
  for (let i = 0; i < 8; i++) { await p.j.entrada(null); await p.j.entrada({ x: Math.sin(i * 1.7), y: Math.cos(i * 1.1), saltar: i % 2 === 0, usar: true, correr: true }); v.push(...await p.pide(() => { const l = []; for (let k = 0; k < 30; k++) { globalThis.__juego.avanzar(1 / 30, true); const m = globalThis.__juego.mundo.camera.matrixWorld.elements; l.push([m[12], m[13], m[14], m[1]]); } return l; })); }
  await p.j.entrada(null); let temblor = 0; for (let i = 2; i < v.length; i++) temblor += Math.hypot(...[0, 1, 2].map((k) => v[i][k] - 2 * v[i - 1][k] + v[i - 2][k]));
  return { temblor: temblor / (v.length - 2) * 100, ladeo: Math.max(...v.map((q) => Math.abs(Math.asin(Math.max(-1, Math.min(1, q[3])))))) * 180 / Math.PI };
}

export async function revisar({ juego, guion = null, segundos = 20, playwright = null, espera = 45 }) {
  const { lista, anotar } = crearInforme(), sesion = await crearSesion({ juego, playwright, espera }); let p = null;
  const abrir = async (o) => { if (p) await p.cerrar(); p = await sesion.abrir(o); return p.listo; };
  try {
    if (!(await abrir({}))) { anotar("abre", "Abre", NO_PASA, `el juego no quedó listo: ${p.motivo}`); return lista; }

    // ---------- destellos ----------
    const partidas = [["al azar", async (j) => { await jugarAlAzar({ ...p.j, avanzar: j.avanzar }, { segundos, semilla: 11 }); }]];
    for (const k of ["gana", "pierde"]) if (guion?.[k]) partidas.push([`la que ${k}`, async (j) => { await p.j.reiniciar(7); await guion[k](j); await j.avanzar(2); }]);
    let peor = { porSegundo: -1 }, mirados = 0;
    for (const [nombre, f] of partidas) { const c = await grabar(p, f), d = contarDestellos(c, CUADROS); mirados += c.length; const ini = d.porSegundo ? Math.max(0, Math.round(d.enSegundo * CUADROS) - 6) : masActivo(c, CUADROS); const q = contarDestellos(await fotografiar(p, f, ini, 45), CUADROS); for (const x of [{ ...d, donde: "" }, { ...q, enSegundo: q.enSegundo + ini / CUADROS, donde: " con letreros y velos" }]) if (x.porSegundo > peor.porSegundo) peor = { ...x, nombre }; }
    const mal = peor.porSegundo > TOPE;
    anotar("destellos", "Destellos", !mirados ? NO_MEDIDO : mal ? NO_PASA : PASA, `${mirados ? `máximo ${peor.porSegundo} por segundo${peor.porSegundo ? ` (partida ${peor.nombre}, segundo ${num(peor.enSegundo)}${peor.donde}${peor.rojos > TOPE ? ", en rojo" : ""})` : ""}; tope ${TOPE}, en ${AREA * 100} % de la pantalla o más; ${mirados} cuadros mirados` : "no hubo cuadros"}. No es un certificado médico.`, { datos: peor });

    // ---------- pantallas en compu y celular ----------
    const letra = [], letraChica = [], bajo = [], chicos = [], tapados = [], cortes = [], sinLlegar = [], sinFoco = [], forzadas = [], ausentes = []; let textos = 0, controles = 0, porTab = 0, minimo = { contraste: Infinity };
    for (const t of [{ ancho: 1280, alto: 720 }, { ancho: 390, alto: 844, celular: true }, { ancho: 844, alto: 390, celular: true }]) {
      const talla = `${t.ancho}×${t.alto}`; if (!(await abrir(t))) { cortes.push(`${talla}: ${p.motivo}`); continue; }
      for (const cual of PANTALLAS) {
        const como = await irAPantalla(p, cual); if (!como) { ausentes.push(cual); continue; } if (como === "forzada") forzadas.push(cual);
        // Mientras se juega, lo de atrás cambia: se mira en tres momentos y cuenta el peor.
        for (let vez = 0; vez < (cual === "jugando" ? 3 : 1); vez++) {
          if (cual === "jugando") { await p.j.entrada({ x: vez - 1, y: 1 }); await p.j.avanzar(vez * 2 + .2, true); await p.j.entrada(null); await p.pide(() => { const a = document.getElementById("aviso"); if (a) { a.textContent ||= "Aviso de prueba"; a.classList.add("visible"); } }); }
          await p.j.dibujar(); const m = await mirarPantalla(p), aqui = `${cual} ${talla}`;
          for (const x of m.textos) { textos++; if (x.px < LETRA_MINIMA) letra.push(`«${x.texto}» ${num(x.px)} px (${aqui})`); else if (x.px < 18) letraChica.push(x.texto); if (!x.dentro) continue; const pide = contrasteMinimo(x), r = x.pintados < 4 ? 1 : x.contraste; if (r / pide < minimo.contraste) minimo = { contraste: r / pide, valor: r, texto: x.texto, aqui }; if (r < pide) bajo.push(`«${x.texto}» ${num(r)} de ${pide} (${aqui})`); }
          for (const b of m.botones) { controles++; if (b.ancho < BOTON_MINIMO - .5 || b.alto < BOTON_MINIMO - .5) chicos.push(`«${b.quien}» ${num(b.ancho, 0)}×${num(b.alto, 0)} (${aqui})`); if (b.tapado) tapados.push(`«${b.quien}» tapado por «${b.tapado}» (${aqui})`); if (b.fuera) cortes.push(`«${b.quien}» queda fuera (${aqui})`); }
          cortes.push(...m.cortes.map((c) => `${c} (${aqui})`));
        }
        if (!t.celular) { const r = await recorrerConTab(p); porTab += r.total; sinLlegar.push(...r.sinLlegar.map((x) => `«${x}» (${cual})`)); sinFoco.push(...r.sinFoco.map((x) => `«${x}» (${cual})`)); }
        await p.pide(() => { document.getElementById("aviso")?.classList.remove("visible"); });
      }
    }
    const nota = forzadas.length ? `; a «${unicos(forzadas).join("», «")}» no pude llegar jugando y la mostré a la fuerza` : "", faltan = ausentes.length ? `; sin pantalla ${unicos(ausentes).join(", ")}` : "";
    if (!textos) { anotar("contraste", "Contraste del texto", NO_MEDIDO, "no hay texto de la página: si las letras van dibujadas en el lienzo, revísalas a ojo"); anotar("letra", "Tamaño de letra", NO_MEDIDO, "no hay texto de la página"); } else {
      const b = unicos(bajo), l = unicos(letra);
      anotar("contraste", "Contraste del texto", b.length ? NO_PASA : PASA, b.length ? corto(b) : `${textos} textos medidos sobre la imagen; el más justo es «${minimo.texto}» con ${num(minimo.valor)} (${minimo.aqui})${nota}`);
      anotar("letra", "Tamaño de letra", l.length ? NO_PASA : PASA, l.length ? `menos de ${LETRA_MINIMA} px: ${corto(l)}` : `todo en ${LETRA_MINIMA} px o más${letraChica.length ? `; bajo 18 px: ${unicos(letraChica).slice(0, 4).join(", ")}` : ""}${faltan}`);
    }
    const c = unicos([...chicos, ...tapados]); anotar("botones", "Botones", !controles ? NO_MEDIDO : c.length ? NO_PASA : PASA, !controles ? "no encontré botones" : c.length ? corto(c) : `${controles} medidos en 3 tamaños, todos de ${BOTON_MINIMO} px o más y ninguno tapado`);
    const f = unicos(sinFoco), s = unicos(sinLlegar);
    anotar("foco", "Foco visible", !porTab ? NO_MEDIDO : f.length ? NO_PASA : PASA, !porTab ? "no hay controles" : f.length ? `no se nota al llegar con Tab: ${corto(f)}` : `se nota en los controles de cada pantalla (${porTab})`, { bloquea: false });

    // ---------- solo teclado ----------
    await abrir({}); const enter = async (sel) => { const hay = await p.pide((s) => { const n = [...document.querySelectorAll(s)].find((n) => n.checkVisibility()); n?.focus(); return !!n && document.activeElement === n; }, sel); if (hay) await p.pagina.keyboard.press("Enter"); await p.j.avanzar(.05); return (await p.j.estado()).pantalla; }, ruta = [];
    if (!(await p.pide(() => !!document.querySelector('[data-pantalla="titulo"] :is([data-ir="jugando"], .principal)')))) anotar("teclado", "Todo con teclado", s.length ? NO_PASA : NO_MEDIDO, s.length ? `Tab no llega a: ${corto(s)}` : "no encuentro el botón de jugar del título", { bloquea: false }); else {
      if (await enter('[data-pantalla="titulo"] :is([data-ir="jugando"], .principal)') !== "jugando") ruta.push("Enter en el título no empieza la partida");
      else { const a = await p.j.estado(); await p.pagina.keyboard.down("ArrowUp"); const b = await p.j.avanzar(1); await p.pagina.keyboard.up("ArrowUp"); const sin = (e) => JSON.stringify({ ...e, pasos: 0, tiempo: 0 }); if (sin(a) === sin(b)) ruta.push("la flecha hacia arriba no mueve nada"); await p.pagina.keyboard.press("Escape"); await p.j.avanzar(.05); if ((await p.j.estado()).pantalla !== "pausa") ruta.push("Escape no pausa"); else if (await enter('[data-pantalla="pausa"] [data-ir="jugando"]') !== "jugando") ruta.push("Enter en «seguir» no regresa al juego"); }
      const m = [...(s.length ? [`Tab no llega a: ${corto(s)}`] : []), ...ruta]; anotar("teclado", "Todo con teclado", m.length ? NO_PASA : PASA, m.length ? m.join("\n") : "Tab llega a todo; empezar, moverse, pausar y seguir funcionan sin ratón", { bloquea: false });
    }
    const x = unicos(cortes); anotar("pantalla", "Celular sin cortes", x.length ? NO_PASA : PASA, x.length ? corto(x) : "390×844, 844×390 y 1280×720 completas", { bloquea: false });

    // ---------- menos movimiento ----------
    const normal = await medirCamara(p); await abrir({ menosMovimiento: true });
    if (!p.listo) anotar("movimiento", "Menos movimiento", NO_PASA, `con esa preferencia no abre: ${p.motivo}`, { bloquea: false }); else {
      const calma = await medirCamara(p), caja = await p.pide(() => document.querySelector('[data-ajuste="menosMovimiento"]')?.checked ?? null), css = await p.pide(() => document.getAnimations().filter((a) => a.playState === "running" && (a.effect?.getComputedTiming().iterations === Infinity || a.effect?.getComputedTiming().duration > 200)).length), m = [];
      if (caja === false) m.push("la computadora pide menos movimiento y el ajuste del juego sigue apagado"); if (caja === null) m.push("no hay ajuste «menosMovimiento»"); if (css) m.push(`${css} animaciones de la página siguen corriendo`);
      if (calma && calma.ladeo > 1) m.push(`la cámara se ladea ${num(calma.ladeo)}°`); if (calma && normal && calma.temblor > normal.temblor * 1.1 + .05) m.push("la cámara tiembla más que sin la preferencia"); if (calma && calma.temblor > 6) m.push(`la cámara tiembla ${num(calma.temblor)} cm por cuadro`);
      anotar("movimiento", "Menos movimiento", m.length ? NO_PASA : PASA, m.length ? m.join("\n") : `la preferencia prende el ajuste solo${calma ? `; ladeo de cámara ${num(calma.ladeo)}°, temblor ${num(calma.temblor)} cm por cuadro` : "; cámara sin medir"}`, { bloquea: false, datos: { normal, calma } });
    }
  } catch (e) { if (!(e instanceof JuegoTrabado)) throw e; anotar("abre", "El juego responde", NO_PASA, e.message); } finally { await sesion.cerrar(); }
  return lista;
}

async function principal(argv) {
  const op = leerOpciones(argv, { valores: ["juego", "guion", "segundos", "espera", "playwright"], banderas: ["exigir-todo"] });
  if (op.help) { process.stdout.write(AYUDA); return 0; }
  const lista = await revisar({ juego: op.juego, guion: op.guion ? await cargarGuion(op.guion) : null, segundos: numero(op, "segundos", 20, 2, 300), playwright: op.playwright ?? null, espera: numero(op, "espera", 45, 2, 600) }), todo = !!op["exigir-todo"], codigo = codigoDe(lista, { todo });
  if (op.json) process.stdout.write(JSON.stringify({ ok: codigo === 0, revisiones: lista }, null, 2) + "\n");
  else process.stdout.write(textoInforme(`Accesibilidad de ${path.resolve(op.juego)}`, lista, { todo, notas: ["Esto encuentra fallas medibles; no es un certificado médico ni legal. Pide a otras personas que lo jueguen."] }));
  return codigo;
}
if (esPrincipal(import.meta.url)) await ejecutar(principal);
