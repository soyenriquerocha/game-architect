// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// guardado.js: guarda partida y ajustes en el navegador. Si el navegador no deja (ventana privada, artefacto sin
// permiso), sigue en memoria: el juego arranca siempre, aunque no pueda guardar.
export function crearGuardado(nombre, version = 1) {
  const memoria = new Map(), clave = k => `${nombre}:${k}`; let firme = false; try { localStorage.setItem(clave('_'), '1'); localStorage.removeItem(clave('_')); firme = true; } catch {}
  return { firme, guardar(k, dato) { const t = JSON.stringify({ v: version, dato }); memoria.set(k, t); if (firme) try { localStorage.setItem(clave(k), t); return true; } catch {} return false; },
    cargar(k, si_no = null) { let t = memoria.get(k); if (firme) try { t = localStorage.getItem(clave(k)) ?? t; } catch {} try { const o = JSON.parse(t); return o && o.v === version ? o.dato : si_no; } catch { return si_no; } },
    borrar(k) { memoria.delete(k); if (firme) try { localStorage.removeItem(clave(k)); } catch {} } };
}
