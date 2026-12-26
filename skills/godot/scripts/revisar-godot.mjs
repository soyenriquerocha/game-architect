#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// revisar-godot.mjs: revisa un proyecto de Godot 4 leyendo sus archivos y, si hay Godot, lo importa, abre todo lo que
// tiene y lo corre con tope de tiempo. Lo primero encuentra lo que Godot calla; lo segundo, lo que solo se ve corriendo.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SIN_GODOT, abrirProyecto, buscarGodot, correr, hacer, leerArgumentos, leerInforme, numero } from "./correr-godot.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const AYUDA = `revisar-godot.mjs: busca errores en un proyecto de Godot 4 antes de darlo por bueno.

Uso:
  node revisar-godot.mjs --proyecto <carpeta> [--destino escritorio|web] [--godot <ruta>] [--sin-correr] [--tope <s>] [--json]

Sin Godot (siempre): nombres de Godot 3, uid que no corresponden, rutas res:// que no existen, choques mal colgados,
  nodos sin dueño al empaquetar una escena, física sin fijar, acciones de control sin definir y, con --destino web,
  efectos que Compatibility no dibuja.
Con Godot (--godot, GODOT_BIN o los lugares comunes): importa, abre cada guion, sombreador y escena, y corre el juego.
  Si Godot no está, lo dice y juzga solo la parte leída.

Sale 0 si pasa, 1 si hay errores, 2 si el uso es incorrecto. Los avisos no bloquean.`;

// Nombre de Godot 3 → qué usar hoy. Solo lo que un juego chico en 3D suele tocar; las referencias dan el porqué.
const NODOS_3 = { Spatial: "Node3D", KinematicBody: "CharacterBody3D", RigidBody: "RigidBody3D", StaticBody: "StaticBody3D", Area: "Area3D", CollisionShape: "CollisionShape3D", MeshInstance: "MeshInstance3D", MultiMeshInstance: "MultiMeshInstance3D", Camera: "Camera3D", DirectionalLight: "DirectionalLight3D", OmniLight: "OmniLight3D", SpotLight: "SpotLight3D", RayCast: "RayCast3D", SpringArm: "SpringArm3D", Particles: "GPUParticles3D", CPUParticles: "CPUParticles3D", SpatialMaterial: "StandardMaterial3D", ParticlesMaterial: "ParticleProcessMaterial", ProceduralSky: "Sky con ProceduralSkyMaterial", CubeMesh: "BoxMesh", BoxShape: "BoxShape3D", SphereShape: "SphereShape3D", CapsuleShape: "CapsuleShape3D", Sprite: "Sprite2D o Sprite3D", AnimatedSprite: "AnimatedSprite2D", KinematicBody2D: "CharacterBody2D", Position3D: "Marker3D", VisibilityNotifier: "VisibleOnScreenNotifier3D", Navigation: "NavigationRegion3D", AudioStreamSample: "AudioStreamWAV", PoolStringArray: "PackedStringArray", PoolIntArray: "PackedInt32Array", PoolRealArray: "PackedFloat32Array", PoolVector3Array: "PackedVector3Array", PoolVector2Array: "PackedVector2Array", PoolColorArray: "PackedColorArray", PoolByteArray: "PackedByteArray", Quat: "Quaternion", Transform: "Transform3D", VisualServer: "RenderingServer", OpenSimplexNoise: "FastNoiseLite", ImmediateGeometry: "ImmediateMesh" };
const CODIGO_3 = [
  [/\byield\s*\(/, "yield( ya no existe: usa await"], [/^\s*export\s*(\(|var\b)/, "export va con arroba: @export var"], [/^\s*onready\s+var\b/, "onready va con arroba: @onready var"],
  [/^\s*tool\s*$/, "tool va con arroba: @tool"], [/\.instance\s*\(\s*\)/, ".instance() ahora es .instantiate()"], [/\bchange_scene\s*\(/, "change_scene() ahora es change_scene_to_file()"],
  [/\bTween\.new\s*\(/, "Tween ya no es un nodo: usa create_tween()"], [/\bmove_and_slide\s*\(\s*[^)\s]/, "move_and_slide() ya no recibe nada: asigna antes velocity"], [/\bmove_and_slide_with_snap\b/, "move_and_slide_with_snap() ya no existe: usa floor_snap_length y move_and_slide()"],
  [/\.translation\b/, ".translation ahora es .position"], [/\bglobal_translation\b/, "global_translation ahora es global_position"], [/\brand_range\s*\(/, "rand_range() ahora es randf_range()"], [/\bdeg2rad\s*\(/, "deg2rad() ahora es deg_to_rad()"], [/\brad2deg\s*\(/, "rad2deg() ahora es rad_to_deg()"],
  [/\bstepify\s*\(/, "stepify() ahora es snapped()"], [/\.xform(_inv)?\s*\(/, ".xform() ahora es el operador *"], [/\bOS\.get_ticks_msec\b/, "OS.get_ticks_msec() ahora es Time.get_ticks_msec()"], [/\bOS\.window_/, "OS.window_… ahora está en DisplayServer o en get_window()"],
  [/\bFile\.new\s*\(/, "File.new() ahora es FileAccess.open()"], [/\bDirectory\.new\s*\(/, "Directory.new() ahora es DirAccess.open()"], [/\bemit_signal\s*\(/, null], [/\bsetget\b/, "setget ya no existe: usa set: y get: en la variable"], [/\bGIProbe\b/, "GIProbe ahora es VoxelGI"], [/\bBakedLightmap\b/, "BakedLightmap ahora es LightmapGI"],
].filter(([, m]) => m);
const CONECTA_3 = /\bconnect\s*\(\s*"[^"]*"\s*,\s*(self|[A-Za-z_$%][\w$%./]*)\s*,\s*"/;
const SOMBRA_3 = [[/\bhint_color\b/, "hint_color ahora es source_color"], [/\bhint_albedo\b/, "hint_albedo ahora es source_color, hint_default_white"], [/\bWORLD_MATRIX\b/, "WORLD_MATRIX ahora es MODEL_MATRIX"], [/\bCAMERA_MATRIX\b/, "CAMERA_MATRIX ahora es INV_VIEW_MATRIX"], [/\bINV_CAMERA_MATRIX\b/, "INV_CAMERA_MATRIX ahora es VIEW_MATRIX"], [/\bTRANSMISSION\b/, "TRANSMISSION ahora es BACKLIGHT"], [/\bNORMALMAP\b/, "NORMALMAP ahora es NORMAL_MAP"], [/\b(SCREEN_TEXTURE|DEPTH_TEXTURE|NORMAL_ROUGHNESS_TEXTURE)\b/, "la textura de pantalla ahora se declara: uniform sampler2D x : hint_screen_texture (o hint_depth_texture)"], [/\bdepth_draw_alpha_prepass\b/, "depth_draw_alpha_prepass ahora es depth_prepass_alpha"], [/^\s*shader_type\s+particles[\s\S]*void\s+vertex\s*\(/, "las partículas usan start() y process(), no vertex()"]];
// Lo que Compatibility no dibuja (tabla de dibujantes de la documentación de 4.8).
const SIN_WEB = [[/\bvolumetric_fog_enabled\s*=\s*true/, "niebla con volumen"], [/\bsdfgi_enabled\s*=\s*true/, "luz rebotada SDFGI"], [/\bssil_enabled\s*=\s*true/, "luz indirecta de pantalla (SSIL)"], [/\bssr_enabled\s*=\s*true/, "reflejos de pantalla (SSR)"], [/\btrail_enabled\s*=\s*true/, "estelas de partículas"], [/\bdof_blur_(far|near)_enabled\s*=\s*true/, "desenfoque de profundidad"], [/\b(subsurf_scatter_enabled|subsurface_scattering_enabled)\s*=\s*true/, "luz que atraviesa la piel"], [/type="(VoxelGI|FogVolume)"|\b(VoxelGI|FogVolume)\.new\s*\(/, "VoxelGI o FogVolume"], [/\bcreate_local_rendering_device\s*\(/, "cálculo en la tarjeta gráfica (compute)"], [/type="AudioStreamGenerator"|\bAudioStreamGenerator\.new\s*\(/, "sonido generado en vivo (en web no suena con el modo normal: hornéalo a AudioStreamWAV)"]];
const CUERPOS = /^(StaticBody|CharacterBody|RigidBody|AnimatableBody|Area|VehicleBody|PhysicalBone)(2D|3D)$|^PhysicalBone[23]D$|^VehicleBody3D$/;

/** Quita comentarios; con textos = true vacía también lo que va entre comillas. Conserva las líneas. */
export function limpiarCodigo(texto, { textos = true, marca = "#" } = {}) {
  let s = "", i = 0; const n = texto.length;
  while (i < n) {
    const c = texto[i];
    if (texto.startsWith(marca, i)) { while (i < n && texto[i] !== "\n") i++; continue; }
    if (marca === "//" && texto.startsWith("/*", i)) { const f = texto.indexOf("*/", i + 2), h = f < 0 ? n : f + 2; s += texto.slice(i, h).replace(/[^\n]/g, " "); i = h; continue; }
    if (c === '"' || c === "'") {
      const triple = texto.startsWith(c.repeat(3), i), q = triple ? c.repeat(3) : c; let j = i + q.length;
      while (j < n && !texto.startsWith(q, j) && (triple || texto[j] !== "\n")) j += texto[j] === "\\" ? 2 : 1;
      const d = texto.slice(i + q.length, Math.min(j, n)); s += q + (textos ? d.replace(/[^\n]/g, " ") : d) + (texto.startsWith(q, j) ? q : ""); i = Math.min(n, j + (texto.startsWith(q, j) ? q.length : 0)); continue;
    }
    s += c; i++;
  }
  return s;
}

/** Bloques «[tipo atributos]» de un .tscn o .tres, con las propiedades de abajo. */
export function leerEscena(texto) {
  const bloques = []; let b = null;
  texto.split(/\r?\n/).forEach((l, k) => {
    const m = /^\[(\w+)(.*)\]\s*$/.exec(l);
    if (m) { const a = {}; for (const x of m[2].matchAll(/(\w+)=("(?:[^"\\]|\\.)*"|[^\s"]+(?:\([^)]*\))?)/g)) a[x[1]] = x[2].startsWith('"') ? x[2].slice(1, -1) : x[2]; b = { tipo: m[1], a, p: {}, linea: k + 1 }; bloques.push(b); }
    else if (b) { const p = /^([\w/]+) = (.*)$/.exec(l); if (p) b.p[p[1]] = p[2]; }
  });
  return bloques;
}

function archivosDe(raiz) {
  const s = [], ver = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith(".")) continue; const p = path.join(d, e.name); if (e.isDirectory()) { if (!fs.existsSync(path.join(p, ".gdignore")) && !(d === raiz && e.name === "salida")) ver(p); } else if (e.isFile()) s.push(p); } };
  ver(raiz); return s.sort();
}

/** Revisión que no necesita Godot. Devuelve { errores, avisos } con { regla, archivo, linea, mensaje }. */
export function revisarArchivos(raiz, { destino = "escritorio" } = {}) {
  const errores = [], avisos = [], todos = archivosDe(raiz), rel = (p) => path.relative(raiz, p).split(path.sep).join("/");
  const err = (regla, archivo, linea, mensaje) => errores.push({ regla, archivo, linea, mensaje }), avi = (regla, archivo, linea, mensaje) => avisos.push({ regla, archivo, linea, mensaje });
  const leer = (p) => { try { return fs.readFileSync(p, "utf8"); } catch { return ""; } }, existe = (r) => fs.existsSync(path.join(raiz, r.replace(/^res:\/\//, "").replace(/::.*$/, "")));
  const lineaDe = (t, i) => t.slice(0, i).split("\n").length;
  const proy = leer(path.join(raiz, "project.godot")), acciones = new Set();
  let en3d = false, usaWebEnGuion = false;

  // ---- project.godot ----
  let seccion = ""; proy.split(/\r?\n/).forEach((l, k) => {
    const s = /^\[([\w/]+)\]/.exec(l); if (s) { seccion = s[1]; return; }
    if (seccion === "input") { const a = /^"?([^"=]+?)"?=\{/.exec(l); if (a) acciones.add(a[1]); }
    if (seccion === "autoload") { const a = /^(\w+)="\*?(res:\/\/[^"]+)"/.exec(l); if (a && !existe(a[2])) err("ruta", "project.godot", k + 1, `el autoload «${a[1]}» apunta a ${a[2]}, que no existe`); }
    const e = /^run\/main_scene="(res:\/\/[^"]+)"/.exec(l); if (e && !existe(e[1])) err("ruta", "project.godot", k + 1, `la escena principal ${e[1]} no existe`);
  });
  if (!/^run\/main_scene=/m.test(proy)) err("proyecto", "project.godot", 0, "falta run/main_scene: el juego no sabe qué abrir");
  const cv = /^config_version=(\d+)/m.exec(proy)?.[1]; if (cv !== "5") err("godot3", "project.godot", 0, `config_version debe ser 5 y dice ${cv ?? "nada"}`);

  // ---- identificadores uid ----
  const uids = new Map(); // uid → archivo que lo declara
  const declara = (uid, archivo) => { const otro = uids.get(uid); if (otro && otro !== archivo) err("uid", archivo, 0, `el identificador ${uid} también lo usa ${otro}: borra uno y deja que Godot cree el suyo`); else uids.set(uid, archivo); };
  const suyo = (r) => { const p = path.join(raiz, r.replace("res://", "")); return /uid:\/\/\w+/.exec(leer(`${p}.uid`))?.[0] ?? /^uid="(uid:\/\/\w+)"/m.exec(leer(`${p}.import`))?.[1] ?? (/\.(tscn|tres)$/.test(p) ? /^\[gd_\w+[^\]]*\buid="(uid:\/\/\w+)"/.exec(leer(p))?.[1] : undefined); };
  for (const p of todos) { const r = rel(p); if (r.endsWith(".uid")) { const u = /uid:\/\/\w+/.exec(leer(p))?.[0]; if (u) declara(u, r.slice(0, -4)); if (!fs.existsSync(p.slice(0, -4))) avi("uid", r, 0, "quedó un .uid sin su archivo: muévelo junto con su guion o bórralo"); } }

  for (const p of todos) {
    const r = rel(p), ext = path.extname(p), t = /\.(gd|gdshader|gdshaderinc|tscn|tres|shader|cs)$/.test(p) ? leer(p) : "";
    if (ext === ".shader") err("godot3", r, 0, "la extensión .shader ahora es .gdshader");
    if (ext === ".cs" && destino === "web") err("web", r, 0, "Godot 4 no exporta C# a la web");
    if (ext === ".glsl" && destino === "web") err("web", r, 0, "los sombreadores de cálculo (.glsl) no corren en Compatibility");

    if (ext === ".gd") {
      const solo = limpiarCodigo(t), con = limpiarCodigo(t, { textos: false }), guardado = /get_current_rendering_method|has_feature\s*\(\s*"web/.test(con);
      if (guardado) usaWebEnGuion = true;
      if (/\b(Node3D|\w+3D)\b/.test(solo)) en3d = true;
      solo.split("\n").forEach((l, k) => {
        for (const [re, m] of CODIGO_3) if (re.test(l)) err("godot3", r, k + 1, m);
        for (const m of l.matchAll(/(?:\bextends\s+|:\s*|\bas\s+|\bis\s+|->\s*|\[)([A-Z]\w+)\b|\b([A-Z]\w+)\.new\s*\(/g)) { const n = m[1] ?? m[2]; if (Object.hasOwn(NODOS_3, n)) err("godot3", r, k + 1, `${n} ahora es ${NODOS_3[n]}`); }
      });
      con.split("\n").forEach((l, k) => {
        if (CONECTA_3.test(l)) err("godot3", r, k + 1, "las señales se conectan como objetos: nodo.senal.connect(funcion)");
        for (const m of l.matchAll(/"(res:\/\/[^"%{]+\.\w+)"/g)) if (!existe(m[1])) err("ruta", r, k + 1, `${m[1]} no existe`);
        for (const m of l.matchAll(/\b(?:is_action_(?:just_)?(?:pressed|released)|get_action_(?:raw_)?strength|get_axis|get_vector|is_action|action_press|action_release)\s*\(([^)]*)\)/g)) for (const a of m[1].matchAll(/"([^"]+)"/g)) if (!a[1].startsWith("ui_") && !acciones.has(a[1]) && !new RegExp(`add_action\\s*\\(\\s*"${a[1].replace(/[^\w-]/g, ".")}"`).test(con)) err("control", r, k + 1, `la acción «${a[1]}» no está en [input] de project.godot`);
        if (destino === "web" && !guardado) for (const [re, m] of SIN_WEB) if (re.test(l)) err("web", r, k + 1, `en la web no se ve: ${m}. Enciéndelo solo si RenderingServer.get_current_rendering_method() es "forward_plus"`);
      });
      if (/\bPackedScene\.new\s*\(/.test(solo) && /\.pack\s*\(/.test(solo) && !/\.owner\s*=|\bset_owner\s*\(/.test(solo)) err("dueno", r, lineaDe(solo, solo.search(/\.pack\s*\(/)), "empaqueta una escena sin poner owner a los nodos: se guardaría vacía. Haz nodo.owner = raiz antes de pack()");
    }

    if (/\.gdshader(inc)?$/.test(p) || ext === ".shader") {
      const s = limpiarCodigo(t, { marca: "//", textos: false });
      for (const [re, m] of SOMBRA_3) { const i = s.search(re); if (i >= 0) err("godot3", r, lineaDe(s, i), m); }
      for (const m of s.matchAll(/#include\s+"([^"]+)"/g)) if (m[1].startsWith("res://") ? !existe(m[1]) : !fs.existsSync(path.join(path.dirname(p), m[1]))) err("ruta", r, lineaDe(s, m.index), `el #include «${m[1]}» no existe`);
      if (destino === "web" && /shader_type\s+sky/.test(s) && !/srgb/i.test(s)) avi("web", r, 0, "en Compatibility el COLOR de un cielo propio se toma como color de pantalla: sin convertirlo sale mucho más oscuro que en escritorio");
    }

    if (ext === ".tscn" || ext === ".tres") {
      const bl = leerEscena(t), cab = bl[0], nodos = new Map(), formas = new Map(), sub = new Map(); let raizNodo = null;
      if (!cab || !/^gd_/.test(cab.tipo)) { err("escena", r, 1, "no empieza con [gd_scene …] ni [gd_resource …]"); continue; }
      if (Number(cab.a.format) < 3) err("godot3", r, 1, `format=${cab.a.format} es de Godot 3; hoy es format=3`);
      if (cab.a.uid) declara(cab.a.uid, r);
      const externos = new Set();
      for (const b of bl) {
        if (b.tipo === "ext_resource") {
          externos.add(b.a.id); if (b.a.path && !existe(b.a.path)) err("ruta", r, b.linea, `${b.a.path} no existe`);
          else if (b.a.uid && b.a.path) { const real = suyo(b.a.path); if (!real) avi("uid", r, b.linea, `no puedo comprobar ${b.a.uid}: ${b.a.path} aún no tiene identificador. Si lo escribiste a mano, bórralo`); else if (real !== b.a.uid) err("uid", r, b.linea, `${b.a.uid} no es el de ${b.a.path} (${real}). Quita uid=… y deja solo path`); }
        }
        if (b.tipo === "sub_resource") sub.set(b.a.id, b.a.type);
        for (const v of Object.values(b.p)) for (const m of v.matchAll(/(Ext|Sub)Resource\("([^"]+)"\)/g)) if (!(m[1] === "Ext" ? externos : sub).has(m[2])) err("escena", r, b.linea, `usa ${m[1]}Resource("${m[2]}") antes de declararlo o sin declararlo`);
        if (b.a.type && Object.hasOwn(NODOS_3, b.a.type)) err("godot3", r, b.linea, `${b.a.type} ahora es ${NODOS_3[b.a.type]}`);
        if (/3D$/.test(b.a.type ?? "")) en3d = true;
        if (b.tipo === "node") {
          if (b.a.parent === undefined) { if (raizNodo) err("escena", r, b.linea, `hay dos nodos sin parent («${raizNodo.a.name}» y «${b.a.name}»): solo la raíz va así`); raizNodo ??= b; nodos.set(".", b); }
          else { if (!nodos.has(b.a.parent) && ![...nodos.values()].some((x) => x.a.instance || !x.a.type)) err("escena", r, b.linea, `«${b.a.name}» cuelga de «${b.a.parent}», que no existe o va después`); nodos.set(b.a.parent === "." ? b.a.name : `${b.a.parent}/${b.a.name}`, b); }
          if (/^Collision(Shape|Polygon)[23]D$/.test(b.a.type ?? "")) {
            const padre = nodos.get(b.a.parent); formas.set(b.a.parent, true);
            if (b.a.parent === undefined || (padre?.a.type && !CUERPOS.test(padre.a.type))) err("choque", r, b.linea, `«${b.a.name}» debe ser hijo directo de un cuerpo (StaticBody3D, CharacterBody3D, RigidBody3D o Area3D); aquí no choca con nada`);
            if (b.a.type.startsWith("CollisionShape")) {
              const s = /SubResource\("([^"]+)"\)/.exec(b.p.shape ?? "")?.[1]; if (!b.p.shape && !b.p.script) err("choque", r, b.linea, `«${b.a.name}» no tiene forma (shape)`);
              if (s && /^ConcavePolygonShape3D$/.test(sub.get(s) ?? "") && /^(RigidBody3D|CharacterBody3D)$/.test(padre?.a.type ?? "")) err("choque", r, b.linea, `«${b.a.name}» usa una forma hueca en un cuerpo que se mueve: solo sirve en StaticBody3D`);
            }
          }
        }
      }
      for (const [ruta, b] of nodos) if (CUERPOS.test(b.a.type ?? "") && !formas.has(ruta) && !b.p.script) avi("choque", r, b.linea, `«${b.a.name}» es un cuerpo sin forma de choque en la escena`);
      if (destino === "web") t.split("\n").forEach((l, k) => { for (const [re, m] of SIN_WEB) if (re.test(l)) err("web", r, k + 1, `en la web no se ve: ${m}. Quítalo de la escena y enciéndelo desde un guion solo en escritorio`); });
    }
  }
  if (en3d && !/^3d\/physics_engine="Jolt Physics"/m.test(proy)) err("fisica", "project.godot", 0, 'falta 3d/physics_engine="Jolt Physics" en [physics]: sin esa línea un proyecto escrito a mano usa el motor anterior');
  if (!/^renderer\/rendering_method=/m.test(proy)) avi("dibujante", "project.godot", 0, "no dice con qué dibujante corre (renderer/rendering_method): escríbelo según el destino");
  if (destino === "web" && /^renderer\/rendering_method="(forward_plus|mobile)"/m.test(proy) && !/^renderer\/rendering_method\.web="gl_compatibility"/m.test(proy)) avi("dibujante", "project.godot", 0, 'agrega renderer/rendering_method.web="gl_compatibility" para que se vea que la web usa otro dibujante');
  const ign = leer(path.join(raiz, ".gitignore")); if (!/^\/?\.godot\/?\s*$/m.test(ign)) avi("git", ".gitignore", 0, "agrega .godot/: es caché y no se guarda");
  if (todos.some((p) => path.basename(p) === "export_credentials.cfg")) err("git", "export_credentials.cfg", 0, "hay contraseñas de firma fuera de .godot/: no lo compartas");
  return { errores, avisos, archivos: todos.length, usaWebEnGuion };
}

/** Importa, abre cada pieza y corre el juego. */
export function revisarCorriendo(raiz, godot, tope = null) {
  const errores = [], avisos = [], pasos = []; const err = (regla, m) => errores.push({ regla, archivo: "", linea: 0, mensaje: m });
  const version = correr(godot, ["--version"], { tope: 30, casaAparte: true }).texto.trim().split("\n")[0] ?? "";
  if (!/^4\./.test(version)) { err("version", `se necesita Godot 4 y este dice «${version || "nada"}»`); return { errores, avisos, pasos, version }; }
  if (!version.startsWith("4.8")) avisos.push({ regla: "version", archivo: "", linea: 0, mensaje: `el proyecto base se probó con 4.8 y este es ${version}` });
  const sumar = (n, r) => { pasos.push(n); for (const a of r.avisos) avisos.push({ regla: n, archivo: "", linea: 0, mensaje: a }); };
  const s = hacer("importar", { proyecto: raiz, godot, tope }); sumar("importar", s); s.fallas.forEach((f) => err("importar", f)); if (!s.pasa) return { errores, avisos, pasos, version };
  const x = correr(godot, ["--headless", "--path", raiz, "--script", path.join(AQUI, "sintaxis.gd")], { tope: tope ?? 120, casaAparte: true }), inf = leerInforme(x.texto, "SINTAXIS"); sumar("sintaxis", x);
  if (x.cortado) err("sintaxis", "abrir las piezas tardó demasiado y se cortó"); x.errores.forEach((e) => err("sintaxis", e)); if (!inf && !x.cortado) err("sintaxis", "Godot no terminó de abrir las piezas"); for (const m of inf?.malos ?? []) err("sintaxis", `${m} no carga`);
  if (errores.length) return { errores, avisos, pasos, version };
  const puente = archivosDe(raiz).some((p) => p.endsWith(".gd") && /"PRUEBA /.test(fs.readFileSync(p, "utf8")));
  if (puente) { const r = hacer("probar", { proyecto: raiz, godot, tope }); sumar("probar", r); r.fallas.forEach((f) => err("probar", f)); }
  else { const r = correr(godot, ["--headless", "--path", raiz, "--fixed-fps", "60", "--quit-after", "300"], { tope: tope ?? 90, casaAparte: true }); sumar("correr", r); if (r.cortado) err("correr", "el juego no cerró a tiempo"); else if (r.salida !== 0) err("correr", `el juego salió con ${r.salida ?? "una señal"}`); r.errores.forEach((e) => err("correr", e)); avisos.push({ regla: "correr", archivo: "", linea: 0, mensaje: "el proyecto no trae puente de prueba: solo se comprobó que abre y corre 300 cuadros, no que se pueda ganar o perder" }); }
  return { errores, avisos, pasos, version };
}

function principal(argv) {
  let o, raiz, tope, godot = null;
  try {
    o = leerArgumentos(argv, ["proyecto", "destino", "godot", "tope"], ["sin-correr", "json", "help"]);
    if (o.help) { console.log(AYUDA); return 0; }
    if (o._.length) throw new Error(`No esperaba «${o._[0]}»`);
    if (o.destino && !["escritorio", "web"].includes(o.destino)) throw new Error("«--destino» es escritorio o web");
    raiz = abrirProyecto(o.proyecto); tope = numero(o.tope, "tope");
    if (!o["sin-correr"]) { godot = buscarGodot(o.godot); if (!godot && o.godot) throw new Error(`No hay un ejecutable en «${o.godot}»`); }
  } catch (e) { console.error(e.message); console.error("Usa --help para ver las opciones."); return 2; }
  const a = revisarArchivos(raiz, { destino: o.destino ?? "escritorio" }), c = godot ? revisarCorriendo(raiz, godot, tope) : null;
  const errores = [...a.errores, ...(c?.errores ?? [])], avisos = [...a.avisos, ...(c?.avisos ?? [])], pasa = !errores.length;
  const corrio = c ? { version: c.version, pasos: c.pasos } : null, porque = c ? null : o["sin-correr"] ? "pediste --sin-correr" : SIN_GODOT;
  if (o.json) console.log(JSON.stringify({ pasa, destino: o.destino ?? "escritorio", errores, avisos, corrio, sin_correr: porque }, null, 2));
  else {
    const di = (t, x) => console.log(`  ${t} [${x.regla}] ${x.archivo ? `${x.archivo}${x.linea ? `:${x.linea}` : ""}: ` : ""}${x.mensaje}`);
    console.log(`${pasa ? "Pasa" : "No pasa"}: ${errores.length} errores, ${avisos.length} avisos, ${a.archivos} archivos leídos`);
    errores.forEach((x) => di("error", x)); avisos.forEach((x) => di("aviso", x));
    console.log(c ? `  Corrido con Godot ${c.version}: ${c.pasos.join(", ")}` : `  Solo se leyó, no se corrió: ${porque}`);
  }
  return pasa ? 0 : 1;
}

const esEste = () => { try { return fs.realpathSync(process.argv[1] ?? "") === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (esEste()) process.exitCode = principal(process.argv.slice(2));
