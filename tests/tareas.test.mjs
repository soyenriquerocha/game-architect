// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// tareas.mjs: lista base válida, orden, ciclos, una en curso, pruebas de verdad, compuertas y tareas cortadas.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { crearLista, DESTINOS, TAMANOS, TIPOS } from "../skills/plan-del-juego/scripts/lista-base.mjs";
import { partirComando, revisar, revisarDiseno, siguiente } from "../skills/plan-del-juego/scripts/tareas.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "skills", "plan-del-juego", "scripts", "tareas.mjs");
const PLANTILLA = path.join(RAIZ, "skills", "plan-del-juego", "references", "plantilla-diseno.md");
const temporal = () => fs.mkdtempSync(path.join(os.tmpdir(), "tareas del juego "));
const T = (id, mas = {}) => ({ id, fase: +id.slice(1, id.indexOf("-")), titulo: `Tarea ${id}`, depende: [], criterio: ["El marcador cambia de 0 a 1 al tocar la luz"], prueba: ["node pasa.mjs"], persona: false, evidencia: "", estado: "pendiente", ...mas });
const L = (tareas) => ({ version: 1, juego: "Faro", destino: "artefacto", tamano: "XS", tareas });
function mesa(tareas) {
  const t = temporal(), archivo = path.join(t, "tareas.json");
  fs.writeFileSync(path.join(t, "pasa.mjs"), "import fs from 'node:fs'; fs.appendFileSync('corridas.txt', 'x');");
  fs.writeFileSync(path.join(t, "falla.mjs"), "console.log('la puerta no abre'); process.exit(1);");
  fs.writeFileSync(archivo, JSON.stringify(L(tareas)));
  return { t, leer: () => JSON.parse(fs.readFileSync(archivo, "utf8")), corridas: () => { try { return fs.readFileSync(path.join(t, "corridas.txt"), "utf8").length; } catch { return 0; } },
    n: (...a) => { const r = spawnSync(process.execPath, [SCRIPT, ...a], { cwd: t, encoding: "utf8" }); return { codigo: r.status, texto: r.stdout + r.stderr }; } };
}
const EV = ["--evidencia", "foto pruebas/fotos/luz.png con el marcador en 1"];

test("tareas: toda lista base es válida, con las diez fases y sus compuertas", () => {
  for (const destino of DESTINOS) for (const tamano of TAMANOS) for (const tipo of TIPOS) {
    const d = crearLista({ juego: "Faro", destino, tamano, tipo }), n = `${destino} ${tamano} ${tipo}`;
    assert.deepEqual(revisar(d), { errores: [], avisos: [] }, n);
    const escena = tipo === "escena";
    assert.equal(d.tipo, tipo);
    assert.deepEqual([...new Set(d.tareas.map((t) => t.fase))], escena ? [1, 2, 3, 4, 5, 8, 9, 10] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], n);
    assert.deepEqual(d.tareas.filter((t) => t.persona).map((t) => t.fase), escena ? [4, 8] : [6, 7, 10], n);
    if (escena) for (const f of [4, 8]) assert.equal(d.tareas.filter((t) => t.fase === f).at(-1).persona, true, n);
    // Se puede recorrer de principio a fin sin atorarse.
    for (let i = 0; i < d.tareas.length; i++) { const s = siguiente(d); assert.equal(s.tarea?.id, d.tareas[i].id, n); s.tarea.estado = "hecha"; s.tarea.evidencia = "vista"; }
    assert.equal(siguiente(d).fin, true, n);
  }
  assert.doesNotMatch(JSON.stringify(crearLista({ juego: "x", destino: "web", tamano: "S", tipo: "escena" })), /gana una partida|'pierde'/);
});

test("tareas: --nuevo crea una vez y no pisa el avance", () => {
  const t = temporal(), n = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { cwd: t, encoding: "utf8" });
  const args = ["--nuevo", "--destino", "artefacto", "--tamano", "XS", "--tipo", "juego", "--juego", "Faro"];
  assert.equal(n(...args).status, 0);
  const antes = fs.readFileSync(path.join(t, "tareas.json"), "utf8");
  assert.equal(n(...args).status, 1);
  assert.equal(fs.readFileSync(path.join(t, "tareas.json"), "utf8"), antes);
  assert.equal(n("--revisar").status, 0);
  assert.equal(n("--nuevo", "--destino", "consola", "--tamano", "XS", "--juego", "x").status, 2);
  assert.equal(n("--nuevo", "--destino", "web", "--tamano", "XL", "--juego", "x").status, 2);
  assert.equal(n("--nuevo", "--destino", "web", "--tamano", "S").status, 2);
});

test("tareas: la revisión encuentra ciclos, orden roto, criterios vagos y compuertas ausentes", () => {
  const dice = (tareas, re) => assert.match(revisar(L(tareas)).errores.join("\n"), re);
  dice([T("F4-01", { depende: ["F4-02"] }), T("F4-02", { depende: ["F4-01"] })], /círculo: F4-01 → F4-02 → F4-01/);
  dice([T("F4-01", { depende: ["F4-02"] }), T("F4-02")], /va después/);
  dice([T("F4-01", { depende: ["F4-09"] })], /no existe/);
  dice([T("F4-01"), T("F4-01")], /repetido/);
  dice([T("F4-01", { criterio: ["El barco se ve muy bien en el agua"] })], /no se puede comprobar/);
  dice([T("F4-01", { criterio: [] })], /criterio/);
  dice([T("F4-01", { prueba: [] })], /desde la fase 4/);
  dice([T("F4-01", { estado: "en_curso" }), T("F4-02", { estado: "en_curso" })], /2 tareas en curso/);
  dice([T("F4-01", { estado: "hecha" })], /evidencia/);
  dice([T("F6-01")], /última tarea de la fase 6/);
  dice([T("F7-01")], /compuerta de la fase 7/);
  dice([null, "x", T("F5-01", { fase: 4 })], /no es un objeto[\s\S]*el id dice fase 5/);
});

test("tareas: las compuertas dependen del tipo", () => {
  const e = (tareas) => revisar({ ...L(tareas), tipo: "escena" }).errores.join("\n");
  assert.match(e([T("F6-01", { persona: true })]), /una escena no tiene fase 6/);
  assert.match(e([T("F7-01", { persona: true })]), /una escena no tiene fase 7/);
  assert.match(e([T("F4-01")]), /última tarea de la fase 4/);
  assert.match(e([T("F4-01", { persona: true }), T("F8-01")]), /última tarea de la fase 8/);
  assert.equal(e([T("F4-01", { persona: true }), T("F8-01"), T("F8-02", { persona: true })]), "");
  assert.deepEqual(revisar(L([T("F4-01"), T("F8-01")])).errores, [], "en un juego la 4 y la 8 no llevan compuerta");
});

test("tareas: solo se corre node con un archivo", () => {
  assert.deepEqual(partirComando('node "${CLAUDE_PLUGIN_ROOT}/a b.mjs" --x \'y z\'', "/ruta con $&"), ["/ruta con $&/a b.mjs", "--x", "y z"]);
  for (const malo of ["rm -rf x", "node a.mjs && rm x", "node a.mjs; ls", "node -e 1", "node a.mjs > b", "node a.mjs $HOME", "node a.mjs $(ls)", "node", 'node "a', "", null]) assert.throws(() => partirComando(malo), undefined, String(malo));
});

test("tareas: hecha solo si la prueba pasa", () => {
  const m = mesa([T("F4-01"), T("F4-02", { depende: ["F4-01"], prueba: ["node pasa.mjs", "node falla.mjs"] })]);
  assert.equal(m.n("--hecha", "F4-01", ...EV).codigo, 1, "primero se empieza");
  assert.equal(m.n("--empezar", "F4-02").codigo, 1, "espera a la anterior");
  assert.equal(m.n("--empezar", "F4-01").codigo, 0);
  assert.equal(m.n("--hecha", "F4-01").codigo, 2, "sin evidencia no");
  assert.equal(m.n("--hecha", "F4-01", ...EV, "--sin-correr").codigo, 1);
  assert.equal(m.corridas(), 0);
  assert.equal(m.n("--hecha", "F4-01", ...EV).codigo, 0);
  assert.equal(m.corridas(), 1);
  assert.match(m.leer().tareas[0].evidencia, /^\d{4}-\d\d-\d\d · foto/);
  m.n("--empezar", "F4-02");
  const r = m.n("--hecha", "F4-02", ...EV, "--a-mano", "yo la vi abrir");
  assert.equal(r.codigo, 1); assert.match(r.texto, /la puerta no abre/);
  assert.equal(m.leer().tareas[1].estado, "en_curso");
  assert.equal(m.n("--repasar").codigo, 0);
  fs.writeFileSync(path.join(m.t, "pasa.mjs"), "process.exit(1)");
  assert.equal(m.n("--repasar").codigo, 1);
});

test("tareas: una en curso, retomar y soltar", () => {
  const m = mesa([T("F4-01"), T("F4-02")]);
  m.n("--empezar", "F4-01");
  assert.match(m.n("--empezar", "F4-02").texto, /Ya hay una en curso: F4-01/);
  const s = JSON.parse(m.n("--siguiente", "--json").texto);
  assert.equal(s.retomada, true); assert.equal(s.tarea.id, "F4-01");
  assert.equal(m.n("--empezar", "F4-01").codigo, 0, "retomar la misma se puede");
  const d = m.leer(); d.tareas[1].estado = "en_curso"; fs.writeFileSync(path.join(m.t, "tareas.json"), JSON.stringify(d));
  assert.equal(m.n("--siguiente").codigo, 1);
  assert.equal(m.n("--soltar", "F4-02").codigo, 0, "soltar arregla dos en curso");
  assert.equal(m.n("--siguiente").codigo, 0);
});

test("tareas: la compuerta frena todo hasta que la persona contesta", () => {
  const m = mesa([T("F6-01", { persona: true }), T("F7-01", { persona: true })]);
  assert.match(m.n("--empezar", "F7-01").texto, /compuerta F6-01/);
  m.n("--empezar", "F6-01");
  assert.match(m.n("--hecha", "F6-01", ...EV).texto, /No las inventes/);
  assert.equal(m.corridas(), 0);
  assert.equal(m.n("--hecha", "F6-01", ...EV, "--si-persona", "sí, me piqué\ncon el salto").codigo, 0);
  assert.match(m.leer().tareas[0].evidencia, /La persona dijo: «sí, me piqué con el salto»/);
  assert.equal(m.n("--empezar", "F7-01").codigo, 0);
});

test("tareas: --a-mano solo vale cuando a probar-juego le falta el navegador", () => {
  const m = mesa([T("F4-01", { prueba: ["node probar-juego/scripts/jugar.mjs"] })]), g = path.join(m.t, "probar-juego", "scripts", "jugar.mjs");
  m.n("--empezar", "F4-01");
  assert.equal(m.n("--hecha", "F4-01", ...EV, "--a-mano", "llegué al faro").codigo, 1, "el archivo no existe");
  fs.mkdirSync(path.dirname(g), { recursive: true }); fs.writeFileSync(g, "process.exit(2)");
  assert.match(m.n("--hecha", "F4-01", ...EV).texto, /--a-mano/);
  assert.equal(m.n("--hecha", "F4-01", ...EV, "--a-mano", "llegué al faro").codigo, 0);
  assert.match(m.leer().tareas[0].evidencia, /Probado a mano/);
});

test("tareas: basura no da traza", () => {
  const t = temporal(), n = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { cwd: t, encoding: "utf8" });
  for (const x of ["null", "[]", '"x"', "{", "", "{}", '{"tareas":[]}', '{"tareas":[null]}', '{"tareas":[{"id":1,"depende":[2],"criterio":[3],"prueba":[4]}]}']) {
    fs.writeFileSync(path.join(t, "tareas.json"), x);
    for (const a of ["--revisar", "--siguiente", "--estado", "--repasar"]) { const r = n(a); assert.equal(r.status, 1, `${x} ${a}`); assert.doesNotMatch(r.stderr, /\n\s+at |Cannot/); }
  }
  assert.equal(n("--revisar", "--archivo", "no.json").status, 2);
  assert.equal(n().status, 2); assert.equal(n("--raro").status, 2); assert.equal(n("--revisar", "--estado").status, 2); assert.equal(n("--empezar").status, 2);
  assert.equal(n("--help").status, 0);
});

test("tareas: el diseño vacío no pasa y el ejemplo de la plantilla sí", () => {
  const md = fs.readFileSync(PLANTILLA, "utf8"), bloques = [...md.matchAll(/````markdown\n([\s\S]*?)\n````/g)].map((x) => x[1]);
  assert.equal(bloques.length, 3, "plantilla, ejemplo de juego y ejemplo de escena");
  assert.ok(revisarDiseno(bloques[0]).length > 0);
  assert.deepEqual(revisarDiseno(bloques[1]), []);
  assert.deepEqual(revisarDiseno(bloques[2], { tipo: "escena" }), []);
  assert.match(revisarDiseno(bloques[1].replace(/^5\..*$/m, "")).join(), /menos de cinco/);
});

test("tareas: en Godot, la lista y la skill hablan de la misma carpeta", () => {
  const skill = fs.readFileSync(path.join(RAIZ, "skills", "godot", "SKILL.md"), "utf8"), carpeta = /assets\/proyecto-base" (\S+)/.exec(skill)[1];
  for (const tipo of TIPOS) {
    const usadas = crearLista({ juego: "Faro", destino: "godot", tamano: "S", tipo }).tareas.flatMap((t) => t.prueba).flatMap((p) => [...p.matchAll(/--(?:proyecto|juego) (\S+)/g)].map((m) => m[1])).filter((c) => c !== "juego");
    assert.ok(usadas.length); assert.deepEqual([...new Set(usadas)], [carpeta]);
  }
});
