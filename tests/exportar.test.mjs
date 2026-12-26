// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// exportar.mjs: plan sin --si, copia las skills de dominio (menos empezar y exportar), respalda lo que pisa, avisa de
// ${CLAUDE_PLUGIN_ROOT} y se niega en el plugin y en $HOME.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ajustarMd, exportar, skillsDisponibles } from "../skills/exportar/scripts/exportar.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "skills", "exportar", "scripts", "exportar.mjs");
const temporal = (p = "exp-") => fs.mkdtempSync(path.join(os.tmpdir(), p));
const escribir = (base, rel, texto) => {
  const r = path.join(base, rel);
  fs.mkdirSync(path.dirname(r), { recursive: true });
  fs.writeFileSync(r, texto);
};
const correr = (args, env = {}) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env: { ...process.env, ...env } });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
};

function pluginFalso() {
  const p = temporal("plugin-");
  escribir(p, "skills/empezar/SKILL.md", "---\nname: empezar\n---\n");
  escribir(p, "skills/exportar/SKILL.md", "---\nname: exportar\n---\n");
  escribir(p, "skills/redactar/SKILL.md", "---\nname: redactar\n---\nUsa node \"${CLAUDE_SKILL_DIR}/scripts/x.mjs\"\n");
  escribir(p, "skills/redactar/scripts/x.mjs", "console.log(1)\n");
  escribir(p, "skills/medir/SKILL.md", "---\nname: medir\n---\nLee ${CLAUDE_PLUGIN_ROOT}/datos.json\n");
  escribir(p, "skills/suelta/notas.md", "sin SKILL.md, no es skill\n");
  return p;
}

test("--help sale con 0; argumentos raros con 2; skill que no existe con 2", () => {
  assert.equal(correr(["--help"]).codigo, 0);
  assert.equal(correr(["--nada"]).codigo, 2);
  assert.equal(correr([]).codigo, 2);
  const r = correr(["--plugin", pluginFalso(), "--destino", temporal(), "--skills", "inventada"]);
  assert.equal(r.codigo, 2);
  assert.match(r.stderr, /Disponibles: medir, redactar/);
});

test("lista solo skills de dominio con SKILL.md (sin empezar ni exportar)", () => {
  assert.deepEqual(skillsDisponibles(pluginFalso()), ["medir", "redactar"]);
  assert.ok(!skillsDisponibles(RAIZ).includes("empezar"));
});

test("sin --si no escribe; con --si copia, avisa de CLAUDE_PLUGIN_ROOT y de la guardia", () => {
  const plugin = pluginFalso();
  const d = temporal();
  const plan = correr(["--plugin", plugin, "--destino", d]);
  assert.equal(plan.codigo, 0, plan.stderr);
  assert.match(plan.stdout, /no escribí nada/);
  assert.match(plan.stdout, /medir: usa archivos del plugin/);
  assert.match(plan.stdout, /guardia del plugin no viaja/);
  assert.deepEqual(fs.readdirSync(d), []);
  const r = correr(["--plugin", plugin, "--destino", d, "--si", "--json"]);
  assert.equal(r.codigo, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  assert.deepEqual(j.skills, ["medir", "redactar"]);
  assert.equal(j.crear, 3);
  assert.ok(fs.existsSync(path.join(d, ".claude/skills/redactar/scripts/x.mjs")));
  assert.ok(!fs.existsSync(path.join(d, ".claude/skills/empezar")));
});

test("--skills elige; lo distinto se pisa con copia en .respaldo/ y no borra lo extra", () => {
  const plugin = pluginFalso();
  const d = temporal();
  escribir(d, ".claude/skills/redactar/SKILL.md", "mi versión\n");
  escribir(d, ".claude/skills/redactar/mio.md", "extra mío\n");
  const r = correr(["--plugin", plugin, "--destino", d, "--skills", "redactar", "--si", "--json"]);
  assert.equal(r.codigo, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  assert.deepEqual(j.skills, ["redactar"]);
  assert.equal(j.pisar, 1);
  assert.ok(!fs.existsSync(path.join(d, ".claude/skills/medir")));
  assert.equal(fs.readFileSync(path.join(d, ".claude/skills/redactar/mio.md"), "utf8"), "extra mío\n");
  const [sello] = fs.readdirSync(path.join(d, ".respaldo"));
  assert.equal(fs.readFileSync(path.join(d, ".respaldo", sello, ".claude/skills/redactar/SKILL.md"), "utf8"), "mi versión\n");
  const otra = JSON.parse(correr(["--plugin", plugin, "--destino", d, "--skills", "redactar", "--si", "--json"]).stdout);
  assert.equal(otra.pisar, 0);
  assert.equal(otra.igual, 2);
});

test("se niega en el plugin y en $HOME", () => {
  const plugin = pluginFalso();
  const r = correr(["--plugin", plugin, "--destino", path.join(plugin, "skills"), "--si"]);
  assert.equal(r.codigo, 1);
  assert.match(r.stderr, /plugin/);
  const casa = temporal("casa-");
  const h = correr(["--plugin", plugin, "--destino", casa, "--si"], { HOME: casa });
  assert.equal(h.codigo, 1);
  assert.match(h.stderr, /carpeta personal/);
  assert.deepEqual(fs.readdirSync(casa), []);
});

test("viaja todo: assets, scripts y archivos binarios, byte por byte", () => {
  const plugin = pluginFalso();
  const d = temporal();
  escribir(plugin, "skills/construir-fase/SKILL.md", "---\nname: construir-fase\n---\n");
  escribir(plugin, "skills/construir-fase/assets/juego/motor/mundo.js", "export const a = '${CLAUDE_PLUGIN_ROOT}/skills/x';\n");
  fs.writeFileSync(path.join(plugin, "skills/construir-fase/assets/juego/textura.bin"), Buffer.from([0, 255, 10, 0, 7]));
  assert.equal(correr(["--plugin", plugin, "--destino", d, "--si"]).codigo, 0);
  for (const rel of ["assets/juego/motor/mundo.js", "assets/juego/textura.bin"]) {
    assert.ok(fs.readFileSync(path.join(d, ".claude/skills/construir-fase", rel)).equals(fs.readFileSync(path.join(plugin, "skills/construir-fase", rel))), rel);
  }
});

test("las rutas del plugin y los enlaces se arreglan; lo que no viaja queda como texto y se avisa", () => {
  const plugin = pluginFalso();
  const d = temporal();
  escribir(plugin, "skills/empezar/references/glosario.md", "Mira [otra](conectores.md#a) y [la skill](../SKILL.md).\n");
  escribir(plugin, "skills/empezar/references/conectores.md", "Conectores\n");
  escribir(plugin, "skills/redactar/SKILL.md", '---\nname: redactar\n---\nnode "${CLAUDE_PLUGIN_ROOT}/skills/medir/scripts/m.mjs"\n[glosario](../empezar/references/glosario.md#x) [medir](../medir/SKILL.md) [web](https://a.com/b.md) [ancla](#c) [mía](references/r.md)\n');
  escribir(plugin, "skills/redactar/references/r.md", '`node "${CLAUDE_PLUGIN_ROOT}/skills/medir/scripts/m.mjs"` [glosario](../../empezar/references/glosario.md) [export](../../exportar/SKILL.md)\n');
  const r = correr(["--plugin", plugin, "--destino", d, "--si"]);
  assert.equal(r.codigo, 0, r.stderr);
  const leer = (rel) => fs.readFileSync(path.join(d, ".claude/skills", rel), "utf8");
  const s = leer("redactar/SKILL.md");
  assert.ok(s.includes('node "${CLAUDE_SKILL_DIR}/../medir/scripts/m.mjs"'));
  assert.ok(s.includes("[glosario](../_guias/glosario.md#x) [medir](../medir/SKILL.md) [web](https://a.com/b.md) [ancla](#c) [mía](references/r.md)"));
  assert.equal(leer("redactar/references/r.md"), '`node ".claude/skills/medir/scripts/m.mjs"` [glosario](../../_guias/glosario.md) export\n');
  assert.equal(leer("_guias/glosario.md"), "Mira [otra](conectores.md#a) y la skill.\n");
  assert.ok(fs.existsSync(path.join(d, ".claude/skills/_guias/conectores.md")), "una guía lleva a la que enlaza");
  assert.ok(!fs.existsSync(path.join(d, ".claude/skills/_guias/SKILL.md")));
  assert.match(r.stdout, /quedaron como texto.*exportar\/SKILL\.md/);
  assert.doesNotMatch(r.stdout, /redactar: usa archivos del plugin/, "sus rutas ya se arreglaron");
  // Si medir no va, su enlace no puede quedar roto.
  assert.ok(ajustarMd("[medir](../medir/SKILL.md)", { rel: "redactar/SKILL.md", plugin, elegidas: ["redactar"] }).texto === "medir");
});

test("el plugin real, exportado, no deja enlaces rotos ni rutas del plugin, y el juego de arranque funciona desde ahí", async (t) => {
  const d = temporal("exp con espacio-");
  exportar({ destino: d });
  const base = path.join(d, ".claude/skills");
  const todos = fs.readdirSync(base, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath ?? e.path, e.name));
  for (const f of todos.filter((x) => x.endsWith(".md"))) {
    const texto = fs.readFileSync(f, "utf8");
    assert.ok(!texto.includes("${CLAUDE_PLUGIN_ROOT}/skills/"), f);
    for (const m of texto.replace(/```[\s\S]*?```/g, "").matchAll(/\]\((?![a-z][a-z0-9+.-]*:|#|\/)([^)\s#]+)(?:#[^)]*)?\)/gi)) assert.ok(fs.existsSync(path.join(path.dirname(f), m[1])), `${path.relative(base, f)} → ${m[1]}`);
  }
  const nuevo = path.join(base, "construir-fase/scripts/nuevo-juego.mjs");
  if (!fs.existsSync(nuevo)) return t.skip("construir-fase todavía no tiene SKILL.md");
  const r = spawnSync(process.execPath, [nuevo, "--destino", path.join(d, "juego"), "--nombre", "Prueba"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(d, "juego/motor/mundo.js")));
});
