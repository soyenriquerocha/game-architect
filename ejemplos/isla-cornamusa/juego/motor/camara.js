// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// camara.js: cámara de seguimiento con resortes.
import * as THREE from 'three';
import { Resorte, angle, clamp, lerp } from './mate.js';

// estorbos: bolas { x, y, z, r } que tapan la vista (copas, techos). Si una queda entre la cámara y quien juega, la
// cámara se acerca rápido y vuelve a alejarse despacio.
export function crearCamara(world, height, { estorbos = [], menosMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches } = {}) {
  const c = world.camera, yaw = new Resorte(0, 3.2), dist = new Resorte(7, 2.6), rise = new Resorte(2.6, 3), fov = new Resorte(60, 2.2), roll = new Resorte(0, 4), hop = new Resorte(0, 9), y = new Resorte(0, 14), pan = new Resorte(0, 3), libre = new Resorte(1, 3); const dir = new THREE.Vector3(); let shake = 0, t = 0, corte = true; const calm = menosMovimiento;
  // Qué parte del camino entre la cabeza (de) y la cámara (a) está despejada: 1 = todo.
  const despejado = (dx, dy, dz, ax, ay, az) => { const X = ax - dx, Y = ay - dy, Z = az - dz, L = X * X + Y * Y + Z * Z; let f = 1; for (const o of estorbos) { const x = dx - o.x, y0 = dy - o.y, z = dz - o.z, R = o.r + .35, C = x * x + y0 * y0 + z * z - R * R; if (C <= 0) continue; const B = x * X + y0 * Y + z * Z; if (B >= 0) continue; const D = B * B - L * C; if (D <= 0) continue; const q = (-B - Math.sqrt(D)) / L; if (q < f) f = q; } return f; };
  return { sacudir(k) { if (!calm) shake = Math.min(1, shake + k); }, cortar(p, a, side = 0) { pan.set(side); yaw.set(a); y.set(p.y); hop.set(0); libre.set(1); corte = true; },
    // Mira hacia donde vas, no hacia donde apuntas; con velocidad se aleja y se abre; nunca entra al suelo.
    seguir(p, heading, { distance = 6.5, up = 2.4, ahead = 5, view = 62, lean = 0, look = .9, aside = 0, raise = 0 } = {}, dt) {
      if (corte) { corte = false; dist.set(distance); rise.set(up); fov.set(view * (c.aspect < 1 ? 1.22 : 1)); } // al aparecer ya está en su lugar
      t += dt; yaw.to(yaw.x + angle(heading - yaw.x), dt); dist.to(distance, dt); rise.to(up, dt); fov.to(view * (c.aspect < 1 ? 1.22 : 1), dt); roll.to(calm ? 0 : lean, dt); y.to(p.y, dt); shake = Math.max(0, shake - dt * 1.8);
      const s = Math.sin(yaw.x), k = Math.cos(yaw.x), cabeza = y.x + .9, f0 = estorbos.length ? despejado(p.x, cabeza, p.z, p.x - s * dist.x, y.x + rise.x, p.z - k * dist.x) : 1; libre.to(f0, dt, f0 < libre.x ? 16 : 1.6);
      const cerca = clamp(libre.x, .3, 1), X = p.x - s * dist.x * cerca, Z = p.z - k * dist.x * cerca; let Y = lerp(cabeza, y.x + rise.x, cerca), need = 0; for (let i = 0; i <= 4; i++) { const f = i / 5; need = Math.max(need, (height(lerp(X, p.x, f), lerp(Z, p.z, f)) + 1.1 * (1 - f) - lerp(Y, p.y, f)) / (1 - f)); }
      hop.to(Math.max(0, need), dt, need > hop.x ? 14 : 3); Y = Math.max(Y + hop.x, height(X, Z) + .7); const q = shake * shake * .16;
      c.position.set(X + Math.sin(t * 47) * q, Y + Math.sin(t * 59) * q, Z); c.up.set(0, 1, 0); c.lookAt(p.x + s * ahead, y.x + look, p.z + k * ahead); const low = Math.asin(clamp((c.position.y - p.y - .6) / Math.max(1, c.position.distanceTo(p)), -1, 1)), gaze = -Math.asin(c.getWorldDirection(dir).y), room = c.fov * Math.PI / 180 * .27; if (low - gaze > room) c.rotateX(-(low - gaze - room)); /* pase lo que pase, quien juega sale en la imagen */ c.rotateZ(roll.x); const W = 1000 * c.aspect; if (aside || raise || Math.abs(pan.x) > 1e-3 || c.view?.enabled) { pan.to(aside, dt, 3); if (Math.abs(pan.x) < 1e-3 && !raise) c.clearViewOffset(); else c.setViewOffset(W, 1000, -pan.x * W, raise * 1000, W, 1000); } if (Math.abs(c.fov - fov.x) > .01) { c.fov = fov.x; c.updateProjectionMatrix(); } } };
}

