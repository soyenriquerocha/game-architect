// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { capaConstruida, leerSuperficies, revisarFicha } from "../skills/escena/scripts/revisar-ficha.mjs";
import { crearLista, DESTINOS, TAMANOS, TIPOS } from "../skills/plan-del-juego/scripts/lista-base.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tabla = (filas) => `# Ficha\n\n## Palabras por superficie\n| Superficie | Palabras | Qué debes ver | Capa |\n|---|---|---|---|\n${filas.join("\n")}\n\n## Prohibido\n- nada\n`;
const BUENA = tabla(["| Roca | `triplanar-mapping` | la pared vertical no se estira | piedra |", "| Mar | gerstner-waves | el barco sube con la ola | olas |", "| Cielo | cloud-layer | panzas oscuras y claros | nubes |"]);
const CODIGO = [{ motor: false, texto: "mundo.capas.agregar('piedra', {}); capas.agregar('olas', {}); capas.agregar('nubes', {});" }];
const MOTOR = path.join(RAIZ, "skills/construir-fase/assets/juego/motor"), motor = fs.readdirSync(MOTOR).map((f) => ({ motor: true, texto: fs.readFileSync(path.join(MOTOR, f), "utf8") }));
const usa = (texto) => [...motor, { motor: false, texto }];
const falla = (t, re, o = { destino: "artefacto" }) => assert.match(revisarFicha(t, o).join("\n"), re);

test("una ficha completa pasa, con y sin el código del juego", () => {
  assert.deepEqual(revisarFicha(BUENA, { destino: "artefacto" }), []);
  assert.deepEqual(revisarFicha(BUENA, { destino: "artefacto", fuente: CODIGO }), []);
  assert.deepEqual(leerSuperficies(BUENA)[0], { superficie: "Roca", palabras: ["triplanar-mapping"], ver: "la pared vertical no se estira", capa: "piedra" });
});
test("la plantilla recién instalada no pasa: hay que llenarla", () => falla(fs.readFileSync(path.join(RAIZ, "plantilla-agente/arte/FICHA.md"), "utf8"), /Quedó un hueco/));
test("frena huecos, falta de sección, pocas superficies y palabras inventadas", () => {
  falla(BUENA + "\n- Luz: [FALTA: elegir]\n", /hueco/);
  falla("# Ficha\n", /Falta la sección/);
  falla(tabla(["| Mar | gerstner-waves | el barco sube con la ola | olas |"]), /por lo menos 3/);
  falla(BUENA.replace("cloud-layer", "nubes-inventadas"), /no pasan revisar-pila/);
  falla(BUENA.replace("el barco sube con la ola", "olas"), /qué debes ver/);
});
test("con el código, frena la palabra que nadie construyó", () => falla(BUENA, /no crea la capa «nubes»/, { destino: "artefacto", fuente: [{ motor: false, texto: CODIGO[0].texto.replace("'nubes'", "'otra'") }] }));
test("una capa que el motor trae y nadie usa no cuenta como construida", () => {
  const nada = usa("import { crearEstelaMar } from './motor/acabados.js';");
  for (const c of ["piedra", "gastado", "estela", "olas", "nubes"]) assert.equal(capaConstruida(c, nada), false, c);
  const estela = usa("const e = crearEstelaMar(mundo);");
  assert.equal(capaConstruida("estela", estela), true); assert.equal(capaConstruida("piedra", estela), false, "usar la estela no construye la piedra");
  assert.equal(capaConstruida("piedra", usa("materialRoca(mundo)")), true); assert.equal(capaConstruida("piedra", usa("materialCosta(mundo, {})")), true);
  assert.equal(capaConstruida("gastado", usa("materialGastado(mundo)")), true); assert.equal(capaConstruida("nubes", usa("crearMundo({})")), true);
});
test("toda lista base exige la ficha en la fase 4 y lo construido en la 8", () => {
  for (const destino of DESTINOS) for (const tamano of TAMANOS) for (const tipo of TIPOS) {
    const d = crearLista({ juego: "X", destino, tamano, tipo }), con = (f) => d.tareas.filter((t) => t.fase === f && t.prueba.some((p) => p.includes("revisar-ficha.mjs")));
    assert.equal(con(4).length, 1); assert.equal(con(8).length, 1);
    const finas = d.tareas.filter((t) => t.titulo.startsWith("Capa fina")).map((t) => t.id);
    assert.deepEqual(con(8)[0].depende, finas, "espera a todas las capas finas");
    if (destino !== "godot") assert.match(con(8)[0].prueba[0], /--juego juego/);
  }
});
