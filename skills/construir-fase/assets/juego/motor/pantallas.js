// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// pantallas.js: una sola pantalla activa a la vez (título, jugando, pausa, fin, ajustes). Solo «jugando» mueve el juego.
// El HTML de cada pantalla vive en index.html como <section data-pantalla="…">.
export function crearPantallas({ inicial = 'titulo', alCambiar = null } = {}) {
  const todas = new Map([...document.querySelectorAll('[data-pantalla]')].map(n => [n.dataset.pantalla, n])); let actual = null, antes = null;
  const p = { get actual() { return actual; }, get jugando() { return actual === 'jugando'; }, es: k => actual === k,
    ir(k) { if (!todas.has(k)) throw new Error(`No existe la pantalla «${k}»`); if (k === actual) return; antes = actual; actual = k; for (const [n, el] of todas) { el.hidden = n !== k; el.inert = n !== k; } document.body.dataset.en = k; alCambiar?.(k, antes); if (k !== 'jugando') todas.get(k).querySelector('[autofocus],button')?.focus({ preventScroll: true }); },
    volver() { p.ir(antes && antes !== actual ? antes : inicial); } };
  // <button data-ir="jugando"> cambia de pantalla sin escribir código.
  document.addEventListener('click', e => { const b = e.target.closest('[data-ir]'); if (b) p.ir(b.dataset.ir); }); p.ir(inicial); return p;
}

/** Aviso corto que un lector de pantalla también anuncia. */
export function crearAviso(el) { let t = 0; return (texto, segundos = 2.6) => { el.textContent = texto; el.classList.add('visible'); clearTimeout(t); t = setTimeout(() => el.classList.remove('visible'), segundos * 1000); }; }
