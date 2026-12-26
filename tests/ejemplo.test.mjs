// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// El juego de ejemplo usa el mismo motor que se entrega: si uno cambia, el otro también.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { PLAYWRIGHT, SIN_NAVEGADOR } from "./apoyo-juego.mjs";
import { crearSesion } from "../skills/probar-juego/scripts/lib/navegador.mjs";
import { descargar, detener, llegar, navegar, pistas, tapar, tocar } from "../ejemplos/isla-cornamusa/pruebas/partida.mjs";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const lee = (...r) => readFileSync(join(raiz, ...r), "utf8");
const motor = join("skills", "construir-fase", "assets", "juego", "motor");

test("el ejemplo trae el motor vigente", () => {
  for (const f of readdirSync(join(raiz, motor)).filter((n) => n.endsWith(".js"))) assert.equal(lee("ejemplos/isla-cornamusa/juego/motor", f), lee(motor, f), `${f} quedó viejo en el ejemplo`);
  assert.equal(lee("ejemplos/isla-cornamusa/juego/motor/historia.js"), lee("skills/historia-y-misiones/assets/historia-motor.js"));
});

test("cada pista y misión de la historia tiene quien la dispare", async () => {
  const { HISTORIA } = await import(new URL("../ejemplos/isla-cornamusa/juego/historia.js", import.meta.url));
  const nivel = lee("ejemplos/isla-cornamusa/juego/nivel.js");
  const eventos = HISTORIA.eventos; const ids = Array.isArray(eventos) ? eventos.map((e) => e.id) : Object.keys(eventos);
  assert.ok(ids.length >= 8);
  for (const id of ids) assert.ok(nivel.includes(`'${id}'`), `nadie dispara «${id}»`);
});

test("si la tormenta se queda atrás, la brújula lleva a ella y se puede ganar; el ajuste del aceite vale al momento", { skip: SIN_NAVEGADOR }, async () => {
  const s = await crearSesion({ juego: join(raiz, "ejemplos", "isla-cornamusa", "juego"), playwright: PLAYWRIGHT });
  try {
    const p = await s.abrir(), j = p.j; await j.reiniciar(1);
    const guia = (e) => (e.tormenta.lejos > 90 ? 1 : e.tormenta.lejos > 62 ? 0.12 : e.tormenta.lejos > 48 ? 0.4 : e.tormenta.lejos < 32 ? 0.95 : 0.62);
    await llegar(j); await descargar(j); await pistas(j); await tapar(j);
    await navegar(j, 0, -8); await tocar(j, "saltar"); await j.avanzar(12);
    await navegar(j, 0, -60, { guia }); await navegar(j, 0, -98, { cerca: 5, guia });
    // Sale a toda velocidad, la pierde y se queda esperando hasta que se acaba el aceite.
    await navegar(j, -12, -140); await navegar(j, 14, -182); await navegar(j, -8, -284, { cerca: 8 }); await detener(j);
    let e = await j.estado(); assert.equal(e.accion, "Se quedó atrás: ve por ella");
    assert.ok(Math.hypot(e.metas[0][0] - e.tormenta.x, e.metas[0][1] - e.tormenta.z) < 1, "la brújula apunta a la tormenta");
    await j.avanzar(70); e = await j.estado(); assert.equal(e.aceite, 0); assert.deepEqual(e.metas, [[5, 47]], "sin aceite, la brújula lleva al muelle");
    await navegar(j, 14, -182); await navegar(j, -12, -140); await navegar(j, 0, -98); await navegar(j, 0, -20); await navegar(j, 4, 44, { cerca: 6, frena: true }); await detener(j); await j.avanzar(3);
    e = await j.estado(); assert.equal(e.resultado, null); assert.equal(e.aceite, 1);
    await navegar(j, 0, -20); await navegar(j, 0, -86, { cerca: 5 }); await tocar(j, "saltar"); await navegar(j, 0, -98, { cerca: 5, guia }); for (let i = 0; i < 40 && (await j.estado()).tormenta.lejos > 46; i++) await j.avanzar(0.5);
    await navegar(j, -12, -140, { guia }); await navegar(j, 14, -182, { guia }); await navegar(j, -8, -284, { cerca: 8, maximo: 240, guia }); await detener(j);
    for (let i = 0; i < 60 && (await j.estado()).accion !== "Soltar el farol"; i++) await j.avanzar(0.5);
    await tocar(j, "usar"); await j.avanzar(14); assert.equal((await j.estado()).resultado, "gana");

    await j.reiniciar(1); await tocar(j, "saltar"); const antes = (await j.estado()).aceite;
    await p.pagina.evaluate(() => { const n = document.querySelector("[data-ajuste=sinPrisa]"); n.checked = true; n.dispatchEvent(new Event("input")); });
    await j.avanzar(3); assert.equal((await j.estado()).aceite, antes); assert.deepEqual(p.errores, []);
  } finally { await s.cerrar(); }
});
