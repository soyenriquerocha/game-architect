// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// La plantilla real con los tres ejemplos de la entrevista (isla, plataformas, escena): instala completa, sin campos
// sueltos, con lo que cada caso necesita. Y lo más importante: volver a instalar no daña un juego avanzado.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { FORMATOS, INTOCABLES, SOLO_SI, SUPUESTOS, completar, instalar, juntarAjustes, planear, revisarFormatos } from "../skills/empezar/scripts/instalar.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLANTILLA = path.join(RAIZ, "plantilla-agente");
const EMPEZAR = path.join(RAIZ, "skills", "empezar");
const EJEMPLOS = path.join(EMPEZAR, "assets", "ejemplos");
const temporal = () => fs.mkdtempSync(path.join(os.tmpdir(), "juego inst-")); // con espacio, como las rutas reales
const leer = (d, rel) => fs.readFileSync(path.join(d, rel), "utf8");
const existe = (d, rel) => fs.existsSync(path.join(d, rel));
const escribir = (d, rel, t) => { fs.mkdirSync(path.dirname(path.join(d, rel)), { recursive: true }); fs.writeFileSync(path.join(d, rel), t); };
const ejemplo = (n) => JSON.parse(fs.readFileSync(path.join(EJEMPLOS, `${n}.json`), "utf8"));
const NOMBRES = ["isla-con-barco", "plataformas", "escena"];
const SKILLS = ["mundo", "palabras-exactas", "plan-del-juego", "construir-fase", "escena", "sensacion", "reglas-y-niveles", "historia-y-misiones", "modelos-y-texturas", "sonido", "probar-juego", "corregir", "empacar", "godot", "evolucionar"];
const AGENTES = ["probador", "director-de-arte", "revisor"];
const recorrer = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? recorrer(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const poner = (d, n, hoy = "2026-12-25") => instalar({ plantilla: PLANTILLA, destino: d, datos: typeof n === "string" ? ejemplo(n) : n, hoy });

for (const n of NOMBRES) {
  test(`ejemplo «${n}»: instala completo, sin campos sueltos, y CLAUDE.md cumple`, () => {
    const d = temporal();
    assert.deepEqual(poner(d, n).faltan, []);
    for (const f of recorrer(d)) {
      if (f.includes(`${path.sep}hooks${path.sep}`)) continue; // la guardia es copia del plugin
      // En revisor.md hay una expresión regular entre comillas; un campo real solo lleva letras, números y guion bajo.
      assert.doesNotMatch(fs.readFileSync(f, "utf8"), /«[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ0-9_]+»|«…»|undefined/, f);
    }
    const claude = leer(d, "CLAUDE.md");
    assert.ok(claude.split("\n").length < 200);
    const imports = [...claude.matchAll(/^@(\S+)$/gm)].map((m) => m[1]);
    assert.equal(imports.length, 4);
    for (const i of imports) assert.ok(existe(d, i), i);
    assert.ok(!imports.includes("memoria/bitacora.md"));
    for (const s of SKILLS) assert.ok(claude.includes(`\`${s}\``), `CLAUDE.md manda a ${s}`);
    for (const a of AGENTES) assert.ok(claude.includes(`\`${a}\``), a);
    const motor = claude.split("## Reglas del motor")[1].split("\n## ")[0];
    assert.equal(motor.match(/^\d\. /gm).length, 8, "las reglas del motor caben en ocho puntos");
    assert.match(motor, /Math\.random\(\)/);
    for (const f of ["voz", "marca", "metas", "bitacora", "aprendizajes"]) assert.ok(leer(d, `memoria/${f}.md`).trim(), f);
    for (const f of ["DISENO.md", "ESTADO.md", "arte/FICHA.md", "recursos/REGISTRO.md", "pruebas/partida.mjs", "trabajo/.gitkeep"]) assert.ok(existe(d, f), f);
    for (const s of ["Fijo", "Rumor", "Abierto", "Lo que se ve o se juega"]) assert.match(leer(d, "mundo/CANON.md"), new RegExp(`^## ${s}$`, "m"));
    assert.match(leer(d, "recursos/REGISTRO.md"), /^\| Archivo \| De dónde salió \| Licencia \| Crédito \| IA \| Fecha \|$/m);
    for (const x of ["node_modules/", "salida/", ".env"]) assert.ok(leer(d, ".gitignore").split("\n").includes(x), x);
    assert.match(leer(d, "ESTADO.md"), /## Qué se hizo\n- 2026-12-25 · Instalé la carpeta/);
  });
}

test("el diseño instalado pasa la revisión de la fase 1 de plan-del-juego", async (t) => {
  const tareas = path.join(RAIZ, "skills", "plan-del-juego", "scripts", "tareas.mjs");
  if (!fs.existsSync(tareas)) return t.skip("plan-del-juego todavía no está");
  const { revisarDiseno } = await import(pathToFileURL(tareas).href);
  for (const n of NOMBRES) {
    const d = temporal();
    poner(d, n);
    assert.deepEqual(revisarDiseno(leer(d, "DISENO.md"), { parte: "idea", tipo: ejemplo(n).TIPO }), [], n);
  }
});

test("cada campo de la plantilla y cada formato están en la tabla de la entrevista, y al revés", () => {
  const tabla = fs.readFileSync(path.join(EMPEZAR, "references", "entrevista.md"), "utf8").split("## De respuesta a campo")[1];
  const enTabla = new Set([...tabla.matchAll(/^\| `([A-Za-z_]+)` \|/gm)].map((m) => m[1]));
  const usados = new Set(recorrer(PLANTILLA).filter((f) => !f.includes(`${path.sep}hooks${path.sep}`)).flatMap((f) => [...fs.readFileSync(f, "utf8").matchAll(/«([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ0-9_]*)»/g)].map((m) => m[1])));
  for (const c of [...usados, ...Object.keys(FORMATOS), ...Object.keys(SUPUESTOS)]) assert.ok(enTabla.has(c), `«${c}» falta en la tabla`);
  for (const c of enTabla) assert.ok(c === "mcpServers" || usados.has(c), `«${c}» está en la tabla y nadie lo usa`);
});

test("reglas según el caso: escena.md solo en escenas, publico.md solo con contenido delicado", () => {
  const reglas = (n) => { const d = temporal(); poner(d, n); return fs.readdirSync(path.join(d, ".claude/rules")).sort(); };
  assert.deepEqual(reglas("isla-con-barco"), ["juego.md", "mundo.md", "trabajo.md"]);
  assert.deepEqual(reglas("plataformas"), ["juego.md", "mundo.md", "publico.md", "trabajo.md"]);
  assert.deepEqual(reglas("escena"), ["escena.md", "juego.md", "mundo.md", "trabajo.md"]);
  for (const rel of Object.keys(SOLO_SI)) assert.ok(existe(PLANTILLA, rel), rel);
  for (const f of fs.readdirSync(path.join(PLANTILLA, ".claude/rules"))) assert.match(leer(PLANTILLA, `.claude/rules/${f}`), /^---\npaths:\n( {2}- "[^"]+"\n)+---\n/, f);
  assert.match(leer(PLANTILLA, ".claude/rules/juego.md"), /"juego\/\*\*"/);
  assert.match(leer(PLANTILLA, ".claude/rules/mundo.md"), /"mundo\/\*\*"/);
});

test("una escena no promete ganar ni perder y dice qué fases pesan", () => {
  const d = temporal();
  poner(d, "escena");
  assert.match(leer(d, "DISENO.md"), /^## Qué cambia y qué responde$/m);
  assert.doesNotMatch(leer(d, "DISENO.md"), /^## Cómo se gana/m);
  assert.match(leer(d, "CLAUDE.md"), /la 4 y la 8 llevan casi todo el trabajo/);
  assert.match(leer(d, "CLAUDE.md"), /\*\*Se gana:\*\* No aplica/);
});

test("cada destino trae sus límites", () => {
  for (const x of ["artefacto", "web", "escritorio", "celular", "godot"]) assert.ok(completar({ DESTINO: x }).todo.LIMITE_DESTINO, x);
  assert.notEqual(completar({ DESTINO: "web" }).todo.LIMITE_DESTINO, completar({ DESTINO: "artefacto" }).todo.LIMITE_DESTINO);
});

test("lo supuesto se dice en el plan y lo dado no aparece ahí", () => {
  const { supuse } = planear({ plantilla: PLANTILLA, destino: temporal(), datos: ejemplo("isla-con-barco") });
  assert.equal(supuse.EDAD, "todo público");
  assert.ok(!("NOMBRE" in supuse) && !("BUCLE" in supuse));
});

test("falta lo que solo la persona o Claude pueden decidir: no se inventa", () => {
  const datos = ejemplo("isla-con-barco");
  for (const k of ["DESTINO", "META", "EMOCION"]) delete datos[k];
  const { faltan } = planear({ plantilla: PLANTILLA, destino: temporal(), datos });
  for (const k of ["DESTINO", "META", "EMOCION"]) assert.ok(faltan.includes(k), k);
  assert.throws(() => poner(temporal(), datos), /Faltan campos/);
});

test("formatos: cada campo rechaza lo que rompería el plan", () => {
  const base = ejemplo("isla-con-barco");
  const mal = {
    TIPO: "película", NOMBRE_JUEGO: 'Isla" $(touch x)', VERBO: "a".repeat(41), BUCLE: "Un juego de barcos muy épico.",
    META: "", DERROTA: "x".repeat(201), EMOCION: "asombro, miedo, risa, nostalgia, tensión y paz", LUGAR: "una isla | dos islas",
    ESTILO: "", DESTINO: "consola", TAMANO: "XL", EDAD: "niños", SENSIBLE: "sangre",
    SITUACIONES: ["una", "dos"], PANORAMA: [], REGLAS_MUNDO: ["1", "2", "3", "4"], GRUPOS: ["a", "b", "c"],
  };
  assert.deepEqual(Object.keys(mal).sort(), Object.keys(FORMATOS).sort(), "hay un caso malo por formato");
  for (const [k, v] of Object.entries(mal)) {
    const p = revisarFormatos({ ...base, [k]: v });
    assert.ok(p.some((x) => x.includes(`«${k}»`)), `${k} debió fallar`);
  }
  for (const n of ["Isla `id`", "a/b", "$HOME", "x\\y"]) assert.equal(revisarFormatos({ NOMBRE_JUEGO: n }).length, 1, n);
  for (const n of ["¿Dónde está el faro?", "Azotea 9", "Ñandú: la fuga"]) assert.deepEqual(revisarFormatos({ NOMBRE_JUEGO: n }), [], n);
  assert.equal(revisarFormatos({ DESTINO: "[FALTA: no sé]" }).length, 1, "el destino se decide antes de instalar");
  assert.equal(revisarFormatos({ SITUACIONES: "una sola cadena" }).length, 1);
});

test("violencia, miedo, azar o chat sin edad: se niega; con edad, pasa", () => {
  const datos = ejemplo("plataformas");
  assert.deepEqual(revisarFormatos(datos), []);
  delete datos.EDAD;
  for (const s of ["violencia", "miedo", "azar", "chat", "violencia, azar"]) assert.match(revisarFormatos({ ...datos, SENSIBLE: s }).join(), /pregunta la edad/, s);
  assert.throws(() => poner(temporal(), datos), /pregunta la edad/);
});

test("los tres ejemplos son originales entre sí y siguen la forma del bucle", () => {
  const e = NOMBRES.map(ejemplo);
  assert.equal(new Set(e.map((x) => x.NOMBRE_JUEGO)).size, 3);
  assert.equal(new Set(e.map((x) => x.LUGAR)).size, 3);
  assert.deepEqual(fs.readdirSync(EJEMPLOS).sort(), NOMBRES.map((n) => `${n}.json`).sort());
  const guia = fs.readFileSync(path.join(EMPEZAR, "references", "plantilla-agente.md"), "utf8");
  for (const n of NOMBRES) assert.ok(guia.includes(`assets/ejemplos/${n}.json`), n);
});

test("volver a instalar no daña un juego avanzado", () => {
  const d = temporal();
  poner(d, "isla-con-barco");
  // Meses después: todo lo de la persona cambió.
  const suyo = {
    "juego/juego.js": "// mi juego\n", "juego/motor/mundo.js": "// motor afinado\n", "mundo/CANON.md": "# Mi canon\n", "arte/FICHA.md": "mi ficha\n",
    "recursos/REGISTRO.md": "mi registro\n", "pruebas/partida.mjs": "export default {};\n", "pruebas/fotos/inicio.png": "foto", "DISENO.md": "# Mi diseño\n",
    "tareas.json": '{"version":1}\n', "memoria/voz.md": "mi voz\n", "memoria/aprendizajes.md": "aprendí\n", "trabajo/2026-12-30-x/recibo.md": "recibo\n", "salida/juego.html": "<html>",
  };
  for (const [rel, t] of Object.entries(suyo)) escribir(d, rel, t);
  fs.appendFileSync(path.join(d, "CLAUDE.md"), "\nMi regla propia.\n");
  fs.appendFileSync(path.join(d, ".claude/rules/juego.md"), "\n- Mi regla del juego.\n");
  fs.appendFileSync(path.join(d, "ESTADO.md"), "\nFase 7 de 10.\n");
  // El plugin se actualizó: la plantilla nueva trae cambios en todos lados.
  const nueva = temporal();
  fs.cpSync(PLANTILLA, nueva, { recursive: true });
  for (const f of recorrer(nueva)) if (/\.(md|mjs)$/.test(f)) fs.appendFileSync(f, "\n<!-- versión nueva -->\n");
  const correr = (hoy) => instalar({ plantilla: nueva, destino: d, datos: ejemplo("isla-con-barco"), hoy });
  const plan = correr("2027-03-01");
  const accion = (rel) => plan.archivos.find((a) => a.rel === rel)?.accion;
  for (const [rel, t] of Object.entries(suyo)) assert.equal(leer(d, rel), t, `${rel} sigue igual`);
  assert.equal(accion("CLAUDE.md"), "proponer");
  assert.match(leer(d, "CLAUDE.md"), /Mi regla propia\.\n$/);
  assert.match(leer(d, ".arquitecto/nuevo/CLAUDE.md"), /versión nueva/);
  assert.equal(accion(".claude/rules/juego.md"), "proponer");
  assert.equal(accion(".claude/rules/mundo.md"), "pisar", "la regla que nadie editó se actualiza");
  assert.equal(accion(".claude/hooks/guardia.mjs"), "pisar", "la guardia siempre queda al día");
  assert.match(leer(d, "ESTADO.md"), /Fase 7 de 10/);
  // Otra vez, otro día, sin novedades: nada que pisar.
  const otra = correr("2027-03-02");
  assert.deepEqual(otra.archivos.filter((a) => ["pisar", "crear", "proponer"].includes(a.accion)).map((a) => a.rel), []);
  for (const [rel, t] of Object.entries(suyo)) assert.equal(leer(d, rel), t, rel);
});

test("INTOCABLES cubre lo que promete el contrato", () => {
  for (const x of ["memoria", "trabajo", "juego", "mundo", "arte", "recursos", "pruebas", "DISENO.md", "tareas.json"]) assert.ok(INTOCABLES.includes(x), x);
});

test("un registro de instalación dañado no rompe ni pisa lo de la persona", () => {
  for (const basura of ["null", "[]", "{", '"x"', '{"archivos":null}']) {
    const d = temporal();
    poner(d, "escena");
    escribir(d, ".arquitecto/instalado.json", basura);
    escribir(d, "DISENO.md", "mío\n");
    poner(d, "escena");
    assert.equal(leer(d, "DISENO.md"), "mío\n", basura);
  }
});

test("ajustes que ya existían: se juntan, sin permisos amplios y con la guardia puesta", () => {
  const nuevo = JSON.parse(leer(PLANTILLA, ".claude/settings.json"));
  const previo = { model: "opus", disableAllHooks: true, permissions: { defaultMode: "bypassPermissions", allow: ["Bash(*)", "Bash(npm test)", "mcp__*"], deny: ["Read(./privado/**)"] }, hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "mi-hook" }] }], Stop: [{ hooks: [{ type: "command", command: "otro" }] }] } };
  const { ajustes, quitados } = juntarAjustes(previo, nuevo);
  assert.equal(ajustes.model, "opus");
  assert.deepEqual(ajustes.permissions.allow, ["Bash(npm test)"]);
  assert.equal(ajustes.permissions.defaultMode, "default");
  assert.ok(ajustes.permissions.deny.includes("Read(./privado/**)") && ajustes.permissions.deny.includes("Read(./.env)"));
  assert.equal(ajustes.hooks.PreToolUse.length, 2);
  assert.equal(ajustes.hooks.Stop.length, 1);
  assert.ok(!("disableAllHooks" in ajustes));
  assert.equal(quitados.length, 4);
  assert.deepEqual(juntarAjustes(ajustes, nuevo).ajustes, ajustes, "juntar dos veces da lo mismo");
  const d = temporal();
  escribir(d, ".claude/settings.json", "{ roto");
  assert.throws(() => poner(d, "escena"), /settings\.json ya existe y no es un objeto JSON válido/);
  assert.ok(!existe(d, "CLAUDE.md"), "si se niega, no escribe nada");
});

test("ajustes de la plantilla: guardia registrada, sin bypass ni allow amplios", () => {
  const s = JSON.parse(leer(PLANTILLA, ".claude/settings.json"));
  assert.equal(s.permissions.disableBypassPermissionsMode, "disable");
  assert.ok(!s.permissions.allow);
  assert.ok(s.permissions.deny.includes("Read(./.env)"));
  const [g] = s.hooks.PreToolUse;
  // El mismo matcher que el plugin, con cada herramienta que la guardia revisa y ninguna que no (Artifact no llega a sus reglas).
  assert.equal(g.matcher, JSON.parse(leer(RAIZ, "hooks/hooks.json")).hooks.PreToolUse[0].matcher);
  assert.deepEqual(g.matcher.split("|").sort(), ["Bash", "Read", "Grep", "Glob", "Write", "Edit", "MultiEdit", "NotebookEdit", "WebFetch", "mcp__.*"].sort());
  assert.match(g.hooks[0].command, /\$CLAUDE_PROJECT_DIR\/\.claude\/hooks\/guardia\.mjs/);
});

test("subagentes del plugin y de la plantilla: mismas herramientas, model y effort, y nadie edita", () => {
  const cabeza = (f) => fs.readFileSync(f, "utf8").split(/^---$/m)[1];
  const campo = (t, k) => new RegExp(`^${k}: (.+)$`, "m").exec(t)?.[1];
  for (const a of AGENTES) {
    const p = cabeza(path.join(RAIZ, "agents", `${a}.md`)), q = cabeza(path.join(PLANTILLA, ".claude/agents", `${a}.md`));
    for (const k of ["name", "tools", "model", "effort"]) { assert.ok(campo(p, k), `${a} trae ${k}`); assert.equal(campo(p, k), campo(q, k), `${a}: ${k}`); }
    assert.equal(campo(q, "memory"), "project");
    assert.doesNotMatch(campo(p, "tools"), /Write|Edit/);
    assert.equal(/Bash/.test(campo(p, "tools")), a === "probador", a);
  }
  assert.deepEqual(fs.readdirSync(path.join(PLANTILLA, ".claude/agents")).sort(), AGENTES.map((a) => `${a}.md`).sort());
  assert.match(fs.readFileSync(path.join(RAIZ, "agents/director-de-arte.md"), "utf8"), /como máximo cinco arreglos/);
});

test("la partida de ejemplo trae ganar, perder y fotos, y termina aunque el juego no responda", async () => {
  const g = (await import(pathToFileURL(path.join(PLANTILLA, "pruebas/partida.mjs")).href)).default;
  assert.equal(typeof g.gana, "function");
  assert.equal(typeof g.pierde, "function");
  assert.ok(g.fotos.length >= 2 && g.fotos.every((f) => f.nombre && typeof f.hacer === "function"));
  // Un juego de mentira en un plano: la cámara está girada y la partida tiene que descubrirlo sola.
  const falso = (giro, velocidad = 6) => {
    const e = { x: 0, z: 0, tiempo: 60, resultado: null, metas: [[20, 5], [-15, 12], [4, -22]] }; let palanca = null;
    const estado = async () => structuredClone(e);
    return { estado, entrada: async (a) => { palanca = a; }, reiniciar: estado, avanzar: async (s) => {
      if (e.resultado) return estado();
      const { x = 0, y = 0 } = palanca ?? {}, sn = Math.sin(giro), c = Math.cos(giro);
      e.x += (sn * y - c * x) * velocidad * s; e.z += (c * y + sn * x) * velocidad * s; e.tiempo -= s;
      e.metas = e.metas.filter(([a, b]) => Math.hypot(a - e.x, b - e.z) > 1.7);
      if (!e.metas.length) e.resultado = "gana"; else if (e.tiempo <= 0) e.resultado = "pierde";
      return estado();
    } };
  };
  for (const giro of [0, 0.4, 2, -2.5, 3.1]) assert.equal((await g.gana(falso(giro))).resultado, "gana", `cámara a ${giro}`);
  assert.equal((await g.pierde(falso(0))).resultado, "pierde");
  const quieto = { x: 0, z: 0, resultado: null, metas: [[9, 9]] };
  const mudo = { estado: async () => quieto, avanzar: async () => quieto, entrada: async () => {} };
  assert.equal((await g.gana(mudo)).resultado, null);
});
