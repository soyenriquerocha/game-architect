// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// La guardia que viaja en la carpeta del juego es la misma del plugin, byte a byte, y las dos quedan registradas.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const COPIA = path.join(RAIZ, "plantilla-agente", ".claude", "hooks");

for (const f of ["guardia.mjs", "guardia-reglas.json"]) {
  test(`${f}: scripts/ y plantilla-agente/.claude/hooks/ son idénticos`, () => {
    assert.ok(fs.readFileSync(path.join(RAIZ, "scripts", f)).equals(fs.readFileSync(path.join(COPIA, f))), `vuelve a copiar scripts/${f}`);
  });
}

test("guardia.mjs es la del molde, sin bifurcar", (t) => {
  const molde = path.join(RAIZ, "..", "_molde", "scripts", "guardia.mjs");
  if (!fs.existsSync(molde)) { t.skip("no hay _molde junto al repo"); return; }
  assert.ok(fs.readFileSync(path.join(RAIZ, "scripts", "guardia.mjs")).equals(fs.readFileSync(molde)));
});

test("el plugin y la plantilla registran la guardia con el mismo matcher, sin herramientas que no revisa", () => {
  const matchers = new Set();
  for (const [archivo, comando] of [
    ["hooks/hooks.json", 'node "${CLAUDE_PLUGIN_ROOT}/scripts/guardia.mjs"'],
    ["plantilla-agente/.claude/settings.json", 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/guardia.mjs"'],
  ]) {
    const grupos = JSON.parse(fs.readFileSync(path.join(RAIZ, archivo), "utf8")).hooks.PreToolUse;
    const g = grupos.find((x) => x.hooks.some((h) => h.command === comando));
    assert.ok(g, `${archivo} no llama a la guardia`);
    const re = new RegExp(`^(?:${g.matcher})$`);
    for (const h of ["Bash", "Read", "Grep", "Glob", "Write", "Edit", "MultiEdit", "NotebookEdit", "WebFetch", "mcp__meshy__text_to_3d"]) assert.ok(re.test(h), `${archivo}: falta ${h}`);
    assert.ok(!re.test("Artifact"), `${archivo}: la guardia no revisa Artifact`);
    matchers.add(g.matcher);
  }
  assert.equal(matchers.size, 1);
});

test("la plantilla no trae permisos amplios", () => {
  const p = JSON.parse(fs.readFileSync(path.join(RAIZ, "plantilla-agente", ".claude", "settings.json"), "utf8")).permissions;
  assert.equal(p.disableBypassPermissionsMode, "disable");
  assert.ok(!["bypassPermissions", "dontAsk"].includes(p.defaultMode));
  assert.ok(!(p.allow ?? []).some((x) => /^Bash(\(\*\))?$/.test(x)));
});
