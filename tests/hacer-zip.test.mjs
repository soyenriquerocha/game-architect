// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// El ZIP para claude.ai: se arma, se abre con otro programa si lo hay, y todo lo que enlaza o importa viaja adentro.
import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "scripts", "hacer-zip.mjs");
const { comprimir, descomprimir, crc32, revisar, adaptar, PARTES } = await import(pathToFileURL(SCRIPT).href);
const correr = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: "utf8" });
// Dentro de su describe: index.mjs carga todas las pruebas en un proceso y un before global tiraría las ajenas.
describe("ZIP para claude.ai", () => {
  let dir;
  let zip;
  let dentro;
  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "zip juego "));
    const r = correr("--salida", dir, "--json");
    assert.equal(r.status, 0, r.stdout + r.stderr);
    zip = JSON.parse(r.stdout).archivo;
    dentro = descomprimir(fs.readFileSync(zip));
  });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));

  test("todo cuelga de game-architect/ y hay un solo SKILL.md", () => {
    assert.equal(path.basename(zip), "game-architect.zip");
    for (const r of dentro.keys()) assert.match(r, /^game-architect\/[^\\]+$/);
    assert.deepEqual([...dentro.keys()].filter((r) => r.endsWith("SKILL.md")), ["game-architect/SKILL.md"]);
  });

  test("trae las guías, el motor, el vocabulario y el empaquetador", () => {
    for (const s of PARTES) assert.ok(dentro.has(`game-architect/partes/${s}/guia.md`), s);
    for (const r of ["construir-fase/assets/juego/index.html", "construir-fase/assets/juego/motor/mundo.js", "palabras-exactas/assets/palabras.json", "palabras-exactas/assets/recetas.json", "palabras-exactas/assets/intenciones.json", "palabras-exactas/scripts/buscar-palabras.mjs", "empacar/scripts/empacar.mjs"])
      assert.ok(dentro.has(`game-architect/partes/${r}`), r);
    assert.ok(![...dentro.keys()].some((r) => /node_modules|\.env|godot\/|empezar\//.test(r)));
  });

  test("sin enlaces rotos, variables de Claude Code ni imports que no viajan", () => {
    assert.deepEqual(revisar(new Map([...dentro].map(([r, d]) => [r.slice("game-architect/".length), d]))), []);
  });

  test("un programa ajeno lo abre, y los scripts corren desde ahí", (t) => {
    if (spawnSync("unzip", ["-v"]).status !== 0) { t.skip("no hay unzip"); return; }
    const prueba = spawnSync("unzip", ["-tq", zip], { encoding: "utf8" });
    assert.equal(prueba.status, 0, prueba.stdout + prueba.stderr);
    const destino = path.join(dir, "abierto");
    assert.equal(spawnSync("unzip", ["-q", zip, "-d", destino]).status, 0);
    const partes = path.join(destino, "game-architect", "partes");
    for (const s of PARTES) {
      const carpeta = path.join(partes, s, "scripts");
      if (!fs.existsSync(carpeta)) continue;
      for (const f of fs.readdirSync(carpeta).filter((x) => x.endsWith(".mjs"))) {
        const r = spawnSync(process.execPath, [path.join(carpeta, f), "--help"], { encoding: "utf8", timeout: 20000 });
        assert.doesNotMatch(r.stderr, /ERR_MODULE_NOT_FOUND|SyntaxError/, `${s}/${f}: ${r.stderr}`);
      }
    }
    const busca = spawnSync(process.execPath, [path.join(partes, "palabras-exactas/scripts/buscar-palabras.mjs"), "que se vea épico", "--json"], { encoding: "utf8" });
    assert.equal(busca.status, 0, busca.stderr);
    assert.match(busca.stdout, /"id"/, "el buscador respondió sin fichas");
  });

  test("el mismo contenido da el mismo archivo", () => {
    const otra = path.join(dir, "otra");
    assert.equal(correr("--salida", otra).status, 0);
    assert.ok(fs.readFileSync(path.join(otra, "game-architect.zip")).equals(fs.readFileSync(zip)));
  });

  test("ida y vuelta: acentos, archivo vacío y datos que no se comprimen; un ZIP dañado se nota", () => {
    assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926);
    const azar = Buffer.from(Array.from({ length: 300 }, (_, i) => (i * 7919 + (i >> 3) * 31) & 255));
    const z = comprimir([{ ruta: "a/señal.md", datos: Buffer.from("hola ".repeat(50)) }, { ruta: "a/vacio", datos: Buffer.alloc(0) }, { ruta: "a/azar", datos: azar }]);
    const m = descomprimir(z);
    assert.equal(m.get("a/señal.md").toString(), "hola ".repeat(50));
    assert.equal(m.get("a/vacio").length, 0);
    assert.ok(m.get("a/azar").equals(azar));
    assert.throws(() => descomprimir(Buffer.from("no soy un zip")), /no es un ZIP/);
  });

  test("adaptar: quita el encabezado, cambia rutas y deja como texto lo que no viaja", () => {
    const archivos = new Map([["partes/mundo/guia.md", ""], ["partes/mundo/references/a.md", ""], ["partes/escena/guia.md", ""]]);
    const t = adaptar('---\nname: mundo\n---\n# M\n[a](references/a.md#x) [e](../escena/SKILL.md) [g](../godot/SKILL.md)\nnode "${CLAUDE_SKILL_DIR}/scripts/x.mjs" "${CLAUDE_PLUGIN_ROOT}/skills/escena/y.mjs"', "partes/mundo/guia.md", archivos);
    assert.equal(t, '# M\n[a](references/a.md#x) [e](../escena/guia.md) g\nnode "$PAQUETE/partes/mundo/scripts/x.mjs" "$PAQUETE/partes/escena/y.mjs"');
  });

  test("--help sale 0 y una opción rara sale 2", () => {
    assert.equal(correr("--help").status, 0);
    assert.equal(correr("--subir").status, 2);
    assert.equal(correr("--salida").status, 2);
  });
});
