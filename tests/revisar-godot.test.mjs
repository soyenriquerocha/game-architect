// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { leerEscena, limpiarCodigo, revisarArchivos, revisarCorriendo } from "../skills/godot/scripts/revisar-godot.mjs";
import { buscarGodot, correr } from "../skills/godot/scripts/correr-godot.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), SKILL = path.join(RAIZ, "skills", "godot"), BASE = path.join(SKILL, "assets", "proyecto-base"), GUION = path.join(SKILL, "scripts", "revisar-godot.mjs");
const godot = process.env.GODOT_BIN ? buscarGodot(process.env.GODOT_BIN) : null, sinGodot = godot ? false : "define GODOT_BIN para probar con Godot de verdad";
const temporal = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "godot rev-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const PROY = 'config_version=5\n[application]\nrun/main_scene="res://a.tscn"\n[input]\navanzar={\n}\n[physics]\n3d/physics_engine="Jolt Physics"\n[rendering]\nrenderer/rendering_method="forward_plus"\n';
const ESCENA = '[gd_scene format=3]\n\n[node name="A" type="Node3D"]\n';
const proyecto = (t, archivos = {}) => { const d = temporal(t); for (const [n, c] of Object.entries({ "project.godot": PROY, "a.tscn": ESCENA, ".gitignore": ".godot/\n", ...archivos })) { fs.mkdirSync(path.dirname(path.join(d, n)), { recursive: true }); fs.writeFileSync(path.join(d, n), c); } return d; };
const reglas = (r) => r.errores.map((e) => e.regla), dice = (r, re) => assert.ok(r.errores.some((e) => re.test(e.mensaje)), `esperaba ${re} en ${JSON.stringify(r.errores)}`);

test("godot: el proyecto base pasa la revisión para escritorio y para web, sin avisos", () => {
  for (const destino of ["escritorio", "web"]) { const r = revisarArchivos(BASE, { destino }); assert.deepEqual(r.errores, []); assert.deepEqual(r.avisos, []); }
});

test("godot: el proyecto base no trae caché, exportaciones ni binarios", () => {
  const ver = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (assert.ok(![".godot", "salida"].includes(e.name), e.name), ver(path.join(d, e.name))) : [path.join(d, e.name)]));
  for (const a of ver(BASE)) { assert.ok(!fs.readFileSync(a).includes(0), `${a} es binario`); assert.match(path.basename(a), /\.(gd|gdshader|gdshaderinc|tscn|godot|cfg|svg|uid|import)$|^\.gitignore$/); }
});

test("godot: nombres de Godot 3 en guiones, escenas y sombreadores", (t) => {
  const r = revisarArchivos(proyecto(t, {
    "b.gd": 'extends KinematicBody\nexport var x = 1\nonready var y = $A\nfunc f():\n\tyield(g, "h")\n\tvar e = c.instance()\n\tboton.connect("pressed", self, "_al_tocar")\n\tmove_and_slide(v, Vector3.UP)\n',
    "c.tscn": '[gd_scene load_steps=2 format=2]\n[node name="R" type="Spatial"]\n', "d.gdshader": "shader_type spatial;\nuniform vec4 c : hint_color;\n", "e.shader": "shader_type spatial;" }));
  for (const re of [/CharacterBody3D/, /@export/, /@onready/, /await/, /instantiate/, /como objetos/, /ya no recibe/, /Node3D/, /format=2/, /source_color/, /\.gdshader$/]) dice(r, re);
});

test("godot: un nombre viejo en un comentario o en un texto no es error", (t) => {
  const r = revisarArchivos(proyecto(t, { "b.gd": 'extends Node3D\n# antes: extends KinematicBody y yield(\nvar a = "yield( Spatial"\nfunc f() -> void:\n\tmove_and_slide()\n\tsenal.connect(f)\n' }));
  assert.deepEqual(r.errores, []);
});

test("godot: uid inventado, repetido y archivo que no existe", (t) => {
  const r = revisarArchivos(proyecto(t, { "b.gd": "extends Node\n", "b.gd.uid": "uid://aaa111\n", "c.gd": "extends Node\n", "c.gd.uid": "uid://aaa111\n",
    "d.tscn": '[gd_scene format=3]\n[ext_resource type="Script" uid="uid://inventado" path="res://b.gd" id="1"]\n[ext_resource type="Script" path="res://nada.gd" id="2"]\n[node name="R" type="Node3D"]\nscript = ExtResource("9")\n' }));
  dice(r, /no es el de res:\/\/b\.gd/); dice(r, /también lo usa/); dice(r, /nada\.gd no existe/); dice(r, /ExtResource\("9"\)/);
});

test("godot: choques mal colgados, sin forma y huecos en algo que se mueve", (t) => {
  const r = revisarArchivos(proyecto(t, { "c.tscn": `[gd_scene format=3]
[sub_resource type="ConcavePolygonShape3D" id="h"]
[node name="R" type="Node3D"]
[node name="Cuerpo" type="RigidBody3D" parent="."]
[node name="Vista" type="Node3D" parent="Cuerpo"]
[node name="Nieta" type="CollisionShape3D" parent="Cuerpo/Vista"]
[node name="Hueca" type="CollisionShape3D" parent="Cuerpo"]
shape = SubResource("h")
[node name="Perdido" type="Node3D" parent="NoEsta"]
` }));
  dice(r, /hijo directo/); dice(r, /no tiene forma/); dice(r, /forma hueca/); dice(r, /cuelga de «NoEsta»/);
});

test("godot: empaquetar sin owner, acción sin definir y ruta rota en un guion", (t) => {
  const malo = "extends Node3D\nfunc f() -> void:\n\tvar p := PackedScene.new()\n\tp.pack(self)\n\tInput.get_axis(\"frenar\", \"avanzar\")\n\tload(\"res://no.tscn\")\n";
  const r = revisarArchivos(proyecto(t, { "b.gd": malo })); assert.deepEqual(reglas(r).sort(), ["control", "dueno", "ruta"]); dice(r, /«frenar»/);
  assert.ok(!reglas(revisarArchivos(proyecto(t, { "b.gd": malo.replace("\tp.pack", "\thijo.owner = self\n\tp.pack") }))).includes("dueno"));
});

test("godot: física sin fijar", (t) => {
  assert.deepEqual(reglas(revisarArchivos(proyecto(t, { "project.godot": PROY.replace(/3d\/physics.*\n/, "") }))), ["fisica"]);
});

test("godot: lo que la web no dibuja solo es error si el destino es web y no hay guarda", (t) => {
  const d = proyecto(t, { "b.gd": "extends Node3D\nfunc f(e: Environment) -> void:\n\te.ssr_enabled = true\n" });
  assert.deepEqual(revisarArchivos(d).errores, []); assert.deepEqual(reglas(revisarArchivos(d, { destino: "web" })), ["web"]);
  const g = proyecto(t, { "b.gd": 'extends Node3D\nfunc f(e: Environment) -> void:\n\tif RenderingServer.get_current_rendering_method() == "forward_plus":\n\t\te.ssr_enabled = true\n' });
  assert.deepEqual(revisarArchivos(g, { destino: "web" }).errores, []);
});

test("godot: limpiarCodigo conserva las líneas y leerEscena entiende atributos con espacios", () => {
  const t = 'a = "x # y" # nota\nb = """uno\ndos"""\nc'; assert.equal(limpiarCodigo(t).split("\n").length, t.split("\n").length); assert.ok(!limpiarCodigo(t).includes("nota")); assert.ok(limpiarCodigo(t, { textos: false }).includes("x # y"));
  const [n] = leerEscena('[node name="Mi nodo" type="Node3D" parent="A/B"]\nposition = Vector3(1, 2, 3)'); assert.equal(n.a.name, "Mi nodo"); assert.equal(n.a.parent, "A/B"); assert.equal(n.p.position, "Vector3(1, 2, 3)");
});

test("godot: entradas basura salen con 2 y sin traza", (t) => {
  const d = temporal(t); fs.writeFileSync(path.join(d, "suelto.txt"), "null");
  for (const a of [[], ["--proyecto"], ["--proyecto", path.join(d, "nada")], ["--proyecto", d], ["--proyecto", BASE, "--destino", "luna"], ["--proyecto", BASE, "--raro"], ["--proyecto", BASE, "--tope", "x"], ["--proyecto", BASE, "--godot", path.join(d, "nada")]]) {
    const r = spawnSync("node", [GUION, ...a], { encoding: "utf8" }); assert.equal(r.status, 2, a.join(" ")); assert.ok(!/\n\s+at .*\.mjs/.test(r.stderr), r.stderr);
  }
  const vacio = proyecto(t, { "project.godot": "", "a.tscn": "null", "b.tscn": "", "c.gd": "\0" }); const r = spawnSync("node", [GUION, "--proyecto", vacio, "--sin-correr", "--json"], { encoding: "utf8" }); assert.equal(r.status, 1); assert.equal(JSON.parse(r.stdout).pasa, false);
  assert.equal(spawnSync("node", [GUION, "--help"]).status, 0);
});

// ---- el mar y las cuentas son los mismos que en la versión web ----
async function aguaWeb(t) { // agua.js con un three de mentira: aquí solo importa su cuenta de altura
  const d = temporal(t), motor = path.join(RAIZ, "skills", "construir-fase", "assets", "juego", "motor");
  fs.writeFileSync(path.join(d, "package.json"), '{"type":"module"}'); fs.copyFileSync(path.join(motor, "mate.js"), path.join(d, "mate.js"));
  fs.writeFileSync(path.join(d, "three.js"), `class N { constructor(...a) { [this.x, this.y, this.z, this.w] = a; this.uniforms = a[0]?.uniforms; this.position = { set() {} }; } set() {} setAttribute() {} setIndex() {} }
    export { N as Vector2, N as Vector3, N as Vector4, N as DataTexture, N as BufferGeometry, N as Float32BufferAttribute, N as ShaderMaterial, N as Mesh }; export const DataUtils = { toHalfFloat: () => 0 }, RedFormat = 0, HalfFloatType = 0, LinearFilter = 0, DoubleSide = 0;`);
  fs.writeFileSync(path.join(d, "acabados.js"), "export const texturaMar = () => null;"); // es dibujo: no cambia la altura
  fs.writeFileSync(path.join(d, "agua.js"), fs.readFileSync(path.join(motor, "agua.js"), "utf8").replace("from 'three'", "from './three.js'"));
  const { crearAgua } = await import(pathToFileURL(path.join(d, "agua.js")).href), mate = await import(pathToFileURL(path.join(d, "mate.js")).href);
  return { agua: crearAgua({ uniforms: {}, SKY: "", scene: { add() {} }, capas: { agregar() {} } }), mate };
}

test("godot: los seis datos de ola son los de agua.js", () => {
  const datos = (p) => /const OLAS\s*:?=\s*(\[\[.*?\]\])/s.exec(fs.readFileSync(p, "utf8"))[1].replace(/\s/g, "");
  assert.equal(datos(path.join(BASE, "guiones", "mar.gd")), datos(path.join(RAIZ, "skills", "construir-fase", "assets", "juego", "motor", "agua.js")));
});

const copiaBase = (t) => { const d = path.join(temporal(t), "juego godot"); fs.cpSync(BASE, d, { recursive: true }); return d; };

test("godot: Mar.altura y Mate dan los mismos números que agua.js y mate.js", { skip: sinGodot }, async (t) => {
  const { agua, mate } = await aguaWeb(t), d = copiaBase(t), puntos = [[0, 0], [12.5, -40], [-133, 87.25], [260, -262]], tiempos = [0, 3.7, 91.25];
  fs.writeFileSync(path.join(d, "comparar.gd"), `extends SceneTree\nfunc _initialize() -> void:\n\tvar s := []\n\tfor t: float in ${JSON.stringify(tiempos)}:\n\t\tfor p: Array in ${JSON.stringify(puntos)}:\n\t\t\ts.append(Mar.altura(p[0], p[1], t))\n\tvar r := Mate.Azar.new(7)\n\tvar a := [r.sig(), r.sig(), r.sig(), Mate.ruido(-3.4, 8.1), Mate.capas(12.3, -7.7, 5), Mate.revolver(-5, 900)]\n\tprint("DATOS ", JSON.stringify({"mar": s, "mate": a}, "", true, true))\n\tquit()\n`);
  correr(godot, ["--headless", "--path", d, "--import"], { casaAparte: true });
  const r = correr(godot, ["--headless", "--path", d, "--script", "res://comparar.gd"], { casaAparte: true }), v = JSON.parse(/^DATOS (.*)$/m.exec(r.texto)[1]);
  let antes = 0, i = 0; for (const s of tiempos) { agua.paso(s - antes); antes = s; for (const [x, z] of puntos) assert.ok(Math.abs(agua.altura(x, z) - v.mar[i++]) < 1e-4, `ola en ${x}, ${z}, ${s}`); }
  const az = mate.random(7); [az(), az(), az(), mate.noise(-3.4, 8.1), mate.fbm(12.3, -7.7, 5), mate.hash(-5, 900)].forEach((x, k) => assert.ok(Math.abs(x - v.mate[k]) < 1e-9, `mate ${k}: ${x} y ${v.mate[k]}`));
});

test("godot: el proyecto base importa, abre todo y juega sin errores ni avisos", { skip: sinGodot }, (t) => {
  const r = revisarCorriendo(copiaBase(t), godot); assert.deepEqual(r.errores, []); assert.deepEqual(r.avisos, []); assert.deepEqual(r.pasos, ["importar", "sintaxis", "probar"]);
});

test("godot: corriendo se descubre un guion roto y un sombreador roto aunque Godot salga con 0", { skip: sinGodot }, (t) => {
  const a = copiaBase(t); fs.appendFileSync(path.join(a, "guiones", "juego.gd"), "\nfunc rota() -> void:\n\tno_existe(1)\n"); assert.equal(correr(godot, ["--headless", "--path", a, "--import"], { casaAparte: true }).salida, 0); assert.ok(revisarCorriendo(a, godot).errores.some((e) => /juego\.gd/.test(e.mensaje)));
  const b = copiaBase(t), s = path.join(b, "sombreadores", "haz.gdshader"); fs.writeFileSync(s, fs.readFileSync(s, "utf8").replace("ALBEDO = color", "ALBEDO = colr")); assert.ok(revisarCorriendo(b, godot).errores.some((e) => /colr|[Ss]hader/.test(e.mensaje)));
});
