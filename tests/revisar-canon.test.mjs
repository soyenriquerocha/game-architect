// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { propios, revisar } from "../skills/mundo/scripts/revisar-canon.mjs";

const SKILL = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", "mundo");
const SCRIPT = path.join(SKILL, "scripts", "revisar-canon.mjs"), EJEMPLO = path.join(SKILL, "assets", "canon-ejemplo.md");
const bueno = fs.readFileSync(EJEMPLO, "utf8");
const correr = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: "utf8" });
const cambiar = (de, a) => { assert.ok(bueno.includes(de), `el ejemplo ya no trae «${de}»`); return revisar(bueno.replace(de, a)); };
const falla = (r, re) => { assert.equal(r.ok, false); assert.match(r.fallas.join("\n"), re); };

test("canon: el ejemplo pasa sin fallas ni avisos", () => {
  const r = revisar(bueno);
  assert.deepEqual([r.fallas, r.avisos], [[], []]);
  assert.deepEqual(r.cuenta, { lugar: 1, ley: 1, recurso: 1, grupo: 2, regla: 3, atmosfera: 0 }); assert.equal(r.tipo, "juego");
});

test("canon: una ley sin costo o sin límite no pasa", () => {
  for (const nada of ["ninguno", "", "Nada.", "por definir", "—"]) {
    falla(revisar(bueno.replace(/- Cuesta: .*/, `- Cuesta: ${nada}`)), /sin costo no pasa/);
    falla(revisar(bueno.replace(/- No puede: .*/, `- No puede: ${nada}`)), /sin límite no pasa/);
  }
  falla(revisar(bueno.replace(/- Cuesta: .*\n/, "")), /sin costo no pasa/);
});

test("canon: secciones que faltan o se repiten", () => {
  falla(cambiar("## Rumor", "## Chismes"), /Falta la sección «## Rumor»/);
  falla(revisar(`${bueno}\n## Abierto\n- ¿Y luego?\n`), /«Abierto» está 2 veces/);
});

test("canon: topes de arranque, y se amplían a propósito", () => {
  const extra = "### Regla 4 · Cuarta cosa\n- Dice: algo claro.\n- Si la rompes: algo pasa.\n\n## Nombres";
  const fila = "| La sal baja |", md = bueno.replace("## Nombres", extra).replace(fila, `| Cuarta cosa | una puerta roja | la empujas | door |\n${fila}`);
  falla(revisar(md), /Hay 4 de «regla»/);
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "canon-")), "CANON.md"); fs.writeFileSync(f, md);
  assert.equal(correr("--canon", f).status, 1);
  assert.equal(correr("--canon", f, "--topes", "regla=4").status, 0);
});

test("canon: nada es fijo si no se ve o se juega", () => {
  falla(revisar(bueno.replace(/\| Brasa \|.*\n/, "")), /«Brasa» no tiene fila/);
  falla(revisar(bueno.replace(/\| Brasa \|.*/, "| Brasa | — | ninguno | x |")), /no se ve ni se juega/);
  falla(revisar(bueno.replace(/\| Brasa \|.*/, "| Brasa | un ambiente mágico y misterioso | | x |")), /no se ve ni se juega/);
  falla(revisar(bueno.replace(/\| Lo que leuda sube \|.*/, "| Lo que leuda sube | costales que crecen | | x |")), /tiene que verse y también jugarse/);
  falla(revisar(bueno.replace(/\| La sal baja \|.*/, "| La sal baja | huellas blancas | | x |")), /no se juega/);
  falla(revisar(`${bueno}| Dragones | un dragón enorme | lo montas | x |\n`), /que no está en «Fijo»/);
  falla(cambiar("### Grupo · Horneros", "Una idea suelta.\n\n### Grupo · Horneros"), /está en «Fijo» sin ficha/);
});

test("canon: nombres repetidos y nombres que salen de la nada", () => {
  falla(cambiar("| Pilo |", "| Dorna |"), /definido dos veces/);
  falla(cambiar("| Pilo |", "| Horneros |"), /definido dos veces/);
  falla(cambiar("contesta cuando suena", "contesta como Zulema cuando suena"), /«Zulema» parece un nombre propio/);
  assert.match(cambiar("| Pilo |", "| Dorno |").avisos.join("\n"), /se van a confundir/);
});

test("canon: los grupos chocan entre sí", () => {
  falla(revisar(bueno.replace(/- Choca con: los Lastreros.*/, "- Choca con: el destino.")), /debe nombrar a otro grupo/);
});

test("canon: lo trillado avisa pero no bloquea", () => {
  const r = cambiar("una casa se soltó una noche", "una profecía habla de esa noche");
  assert.equal(r.ok, true); assert.match(r.avisos.join("\n"), /profecía/);
});

test("canon: las mayúsculas de inicio de frase no son nombres", () => {
  assert.deepEqual(propios("Hola. Llegó Dorna: «Ven, Pilo». ¿Quién? Nadie en la Cuesta."), ["Dorna", "Pilo", "Cuesta"]);
});

const ESCENA = `# Canon · Lluvia en el claro

Tipo: escena

En una frase: un claro de bosque donde llueve y alguien acaba de irse.

## Fijo
### Lugar · Claro del estanque
- Es: un claro con un estanque y una banca.
- Por qué es así: el agua se junta en lo más bajo y ahí no crecen árboles.
- Quién vivió ahí: alguien que dejó seca media banca.
### Atmósfera · Lluvia mansa
- Se siente: calma.
- Luz y aire: luz gris de mañana y niebla baja.
- Se mueve solo: las gotas, el pasto y la niebla.

## Lo que se ve o se juega
| Fijo | Se ve | Se juega | Palabra técnica |
|---|---|---|---|
| Claro del estanque | banca mojada de un solo lado | | focal point |
| Lluvia mansa | círculos en el agua y troncos que se borran | | rain, fog |
`;

test("canon: una escena solo pide lugar, atmósfera y lo que se ve", () => {
  const r = revisar(ESCENA); assert.deepEqual([r.tipo, r.fallas, r.avisos], ["escena", [], []]);
  const sinLinea = ESCENA.replace("Tipo: escena\n", "");
  assert.equal(revisar(sinLinea, { tipo: "escena" }).ok, true);
  falla(revisar(sinLinea), /Falta «ley»/); falla(revisar(ESCENA, { tipo: "juego" }), /Falta «recurso»/);
  falla(revisar(ESCENA.replace(/### Atmósfera[\s\S]*?(?=\n## )/, "")), /Falta «atmosfera»/);
  falla(revisar(ESCENA.replace(/### Lugar[\s\S]*?(?=### )/, "")), /Falta «lugar»/);
  falla(revisar(ESCENA.replace("| círculos en el agua y troncos que se borran |", "| |")), /no dice qué se ve/);
  falla(revisar(ESCENA.replace("Tipo: escena", "Tipo: novela")), /se escribe «juego» o «escena»/);
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "escena-")), "CANON.md");
  fs.writeFileSync(f, ESCENA); assert.equal(correr("--canon", f).status, 0);
  fs.writeFileSync(f, sinLinea); assert.equal(correr("--canon", f).status, 1); assert.equal(correr("--canon", f, "--tipo", "escena").status, 0);
});

test("canon: la plantilla del proyecto coincide y las semillas se borran al terminar", () => {
  const p = fs.readFileSync(path.join(SKILL, "..", "..", "plantilla-agente", "mundo", "CANON.md"), "utf8").replace("«TIPO»", "juego");
  const r = revisar(p); falla(r, /Semillas de la entrevista/); falla(r, /En una frase/); falla(r, /Sonidos/);
  assert.doesNotMatch(r.fallas.join("\n"), /Falta la sección|«Tipo:»/);
  falla(revisar(`${bueno}\n## Semillas de la entrevista\n- Primer lugar: x\n`), /pasa cada semilla a su sección y bórrala/);
});

test("canon: basura y mal uso no dan traza", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "canon con espacio ")), f = path.join(dir, "x.md");
  for (const t of ["", "null", "[]", "{\"a\":", "\u0000\u0001", "| | |\n##\n###", "<!-- sin cerrar", "## Fijo\n### Ley\n- : :\n|"]) {
    fs.writeFileSync(f, t); const r = correr("--canon", f);
    assert.equal(r.status, 1); assert.equal(r.stderr, "");
    assert.equal(JSON.parse(correr("--canon", f, "--json").stdout).ok, false);
  }
  for (const a of [[], ["--canon"], ["--canon", path.join(dir, "no.md")], ["--canon", dir], ["--otra"], ["--canon", EJEMPLO, "--topes", "magia=9"], ["--canon", EJEMPLO, "--topes", "regla=0"], ["--canon", EJEMPLO, "--tipo", "novela"]]) {
    const r = correr(...a); assert.equal(r.status, 2, a.join(" ")); assert.doesNotMatch(r.stderr, /\n\s+at /);
  }
  assert.equal(correr("--help").status, 0); assert.equal(correr("--canon", EJEMPLO).status, 0);
});
