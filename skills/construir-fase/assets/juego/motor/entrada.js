// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// entrada.js: el juego lee ACCIONES (mover, saltar, usar), no teclas. Teclado, mando y dedo llenan las mismas
// acciones, y un script de prueba también puede llenarlas con simular().
import { clamp } from './mate.js';

// `code` es la posición física de la tecla: WASD queda en su lugar en cualquier teclado.
export const TECLAS = { izquierda: ['KeyA', 'ArrowLeft'], derecha: ['KeyD', 'ArrowRight'], adelante: ['KeyW', 'ArrowUp'], atras: ['KeyS', 'ArrowDown'], saltar: ['Space'], usar: ['KeyE', 'Enter'], correr: ['ShiftLeft', 'ShiftRight'], pausa: ['Escape', 'KeyP'] };
const MANDO = { saltar: 0, usar: 2, correr: 5, pausa: 9 };
const ZONA_MUERTA = .16; // las palancas gastadas no regresan justo a cero

/**
 * crearEntrada(lienzo, { teclas, botones: [{ accion, texto }], palanca: true, mirar: false })
 * En pantallas táctiles crea una palanca a la izquierda y un botón por cada elemento de `botones`.
 */
export function crearEntrada(lienzo, { teclas = {}, botones = [], palanca = true, mirar = false } = {}) {
  const mapa = structuredClone({ ...TECLAS, ...teclas }), abajo = new Set(), toque = new Set(), nuevas = new Set(), antesMando = new Set(); let pal = null, simulada = null, activa = true, dx = 0, dy = 0;
  const e = { x: 0, y: 0, miraX: 0, miraY: 0, con: matchMedia('(hover: none) and (pointer: coarse)').matches ? 'dedo' : 'teclado', mapa, usando: a => !!simulada?.[a] || toque.has(a) || antesMando.has(a) || (mapa[a] ?? []).some(c => abajo.has(c)),
    /** Verdadero una sola vez por pulsación. Se consume en el primer paso que lo pregunta. */
    pulso(a) { return nuevas.delete(a); },
    leer() { const k = a => (e.usando(a) ? 1 : 0); let x = k('derecha') - k('izquierda'), y = k('adelante') - k('atras'); if (pal) { x += pal.x; y += pal.y; } if (simulada) { x += simulada.x ?? 0; y += simulada.y ?? 0; }
      for (const p of navigator.getGamepads?.() ?? []) if (p?.connected) { const [px, py] = [p.axes[0] ?? 0, p.axes[1] ?? 0]; if (Math.hypot(px, py) > ZONA_MUERTA) { x += px; y -= py; e.con = 'mando'; } if (Math.hypot(p.axes[2] ?? 0, p.axes[3] ?? 0) > ZONA_MUERTA) { dx += p.axes[2] * 9; dy += p.axes[3] * 7; } for (const a in MANDO) { const si = !!p.buttons[MANDO[a]]?.pressed; if (si && !antesMando.has(a)) { nuevas.add(a); antesMando.add(a); e.con = 'mando'; } else if (!si) antesMando.delete(a); } }
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } e.x = activa ? clamp(x, -1, 1) : 0; e.y = activa ? clamp(y, -1, 1) : 0; e.miraX = dx; e.miraY = dy; dx = dy = 0; return e; },
    /** Para pruebas: simular({ x: 1, saltar: true }) deja la acción puesta; simular(null) la suelta. */
    simular(a) { for (const k in a ?? {}) if (a[k] === true && !simulada?.[k]) nuevas.add(k); simulada = a; },
    cambiarTecla(accion, code) { for (const k in mapa) mapa[k] = mapa[k].filter(c => c !== code); mapa[accion] = [code, ...(mapa[accion] ?? []).slice(0, 1)]; },
    set activa(si) { activa = si; tactil.hidden = !si || e.con !== 'dedo'; if (!si) { pal = null; toque.clear(); perilla.style.transform = ''; } }, get activa() { return activa; }, soltarTodo() { abajo.clear(); toque.clear(); nuevas.clear(); pal = null; } };
  addEventListener('keydown', v => { if (v.metaKey || v.ctrlKey || v.altKey) return; if (activa && /^(Arrow|Space)/.test(v.code) && !v.target.closest?.('button,input,select')) v.preventDefault(); if (!v.repeat) for (const a in mapa) if (mapa[a].includes(v.code)) nuevas.add(a); abajo.add(v.code); e.con = 'teclado'; if (!tactil.hidden) tactil.hidden = true; });
  addEventListener('keyup', v => abajo.delete(v.code)); addEventListener('blur', () => e.soltarTodo());
  if (mirar) lienzo.addEventListener('pointermove', v => { if (document.pointerLockElement === lienzo || v.buttons || v.pointerType === 'touch') { dx += v.movementX; dy += v.movementY; } });

  // ---- controles en pantalla: 56 px como mínimo, lejos de las orillas ----
  const tactil = document.createElement('div'); tactil.className = 'tactil'; tactil.hidden = true; const zona = document.createElement('div'); zona.className = 'palanca'; const perilla = document.createElement('i'); zona.append(perilla); if (palanca) tactil.append(zona);
  const mueve = v => { const c = zona.getBoundingClientRect(), R = c.width / 2; let x = (v.clientX - c.left - R) / (R * .8), y = -(v.clientY - c.top - R) / (R * .8); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } pal = l < .12 ? { x: 0, y: 0 } : { x, y }; perilla.style.transform = `translate(${x * R * .5}px,${-y * R * .5}px)`; };
  zona.addEventListener('pointerdown', v => { zona.setPointerCapture(v.pointerId); mueve(v); }); zona.addEventListener('pointermove', v => { if (pal) mueve(v); }); for (const k of ['pointerup', 'pointercancel']) zona.addEventListener(k, () => { pal = null; perilla.style.transform = ''; });
  const grupo = document.createElement('div'); grupo.className = 'botones-tactil'; for (const { accion, texto } of botones) { const b = document.createElement('button'); b.type = 'button'; b.textContent = texto; b.addEventListener('pointerdown', v => { v.preventDefault(); toque.add(accion); nuevas.add(accion); }); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(k, () => toque.delete(accion)); grupo.append(b); } tactil.append(grupo); document.body.append(tactil);
  addEventListener('pointerdown', v => { if (v.pointerType === 'touch') { e.con = 'dedo'; tactil.hidden = !activa; } }, true); lienzo.style.touchAction = 'none'; return e;
}
