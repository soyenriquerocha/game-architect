// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// servir.mjs: entrega el juego con el tipo correcto y nunca sale de su carpeta.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { abrir, resolver } from "../skills/construir-fase/scripts/servir.mjs";

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", "construir-fase", "scripts", "servir.mjs");
function proyecto() {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), "servir juego ")), j = path.join(t, "juego");
  fs.mkdirSync(path.join(j, "motor"), { recursive: true });
  fs.writeFileSync(path.join(j, "index.html"), "<h1>hola</h1>");
  fs.writeFileSync(path.join(j, "motor", "año nuevo.js"), "export const a = 1;");
  fs.writeFileSync(path.join(j, ".env"), "secreto");
  fs.writeFileSync(path.join(t, "afuera.txt"), "secreto");
  fs.symlinkSync(path.join(t, "afuera.txt"), path.join(j, "enlace.txt"));
  return j;
}
// http.request y no fetch: fetch arregla los «..» antes de mandarlos y la prueba no probaría nada.
const pedir = (puerto, ruta, method = "GET") => new Promise((ok, mal) => http.request({ host: "127.0.0.1", port: puerto, path: ruta, method, agent: false }, (r) => { let t = ""; r.on("data", (x) => { t += x; }).on("end", () => ok({ codigo: r.statusCode, tipo: r.headers["content-type"], texto: t })); }).on("error", mal).end());

test("servir: archivos, tipos y solo lectura", async () => {
  const { servidor, puerto, url } = await abrir(proyecto());
  try {
    assert.match(url, /^http:\/\/127\.0\.0\.1:/);
    assert.equal(servidor.address().address, "127.0.0.1");
    const raiz = await pedir(puerto, "/?final");
    assert.equal(raiz.codigo, 200); assert.match(raiz.tipo, /text\/html/); assert.equal(raiz.texto, "<h1>hola</h1>");
    assert.match((await pedir(puerto, "/motor/a%C3%B1o%20nuevo.js")).tipo, /text\/javascript/);
    const cabeza = await pedir(puerto, "/", "HEAD");
    assert.equal(cabeza.codigo, 200); assert.equal(cabeza.texto, "");
    assert.equal((await pedir(puerto, "/", "POST")).codigo, 405);
    assert.equal((await pedir(puerto, "/favicon.ico")).codigo, 204, "un ícono ausente no ensucia la consola");
    assert.equal((await pedir(puerto, "/no-esta.js")).codigo, 404);
  } finally { servidor.close(); }
});

test("servir: no sale de la carpeta", async () => {
  const j = proyecto(), { servidor, puerto } = await abrir(j);
  try {
    for (const [ruta, codigo] of [["/../afuera.txt", 403], ["/motor/../index.html", 403], ["/%2e%2e/afuera.txt", 403], ["/..%2fafuera.txt", 403], ["/..%5cafuera.txt", 403], ["/enlace.txt", 403], ["/.env", 404], ["/%E0%A4%A", 400], ["/a%00b", 400]]) {
      const r = await pedir(puerto, ruta);
      assert.equal(r.codigo, codigo, ruta); assert.doesNotMatch(r.texto, /secreto/);
    }
    assert.equal(resolver(j, "http://otro/").codigo, 400);
  } finally { servidor.close(); }
});

test("servir: puerto ocupado", async () => {
  const j = proyecto(), uno = await abrir(j);
  try {
    const dos = await abrir(j); dos.servidor.close();
    assert.notEqual(dos.puerto, uno.puerto);
    await assert.rejects(abrir(j, uno.puerto), /ocupado/);
  } finally { uno.servidor.close(); }
});

test("servir: línea de comandos", async () => {
  const j = proyecto(), n = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: "utf8", timeout: 10000 });
  for (const a of [[], ["--juego", "no-existe"], ["--juego", j, "--puerto", "80"], ["--juego", j, "--puerto", "abc"], ["--raro"]]) { const r = n(...a); assert.equal(r.status, 2, a.join(" ")); assert.doesNotMatch(r.stderr, /\n\s+at /); }
  assert.equal(n("--help").status, 0);
  const h = spawn(process.execPath, [SCRIPT, "--juego", j, "--json"]);
  const linea = await new Promise((ok) => h.stdout.once("data", (x) => ok(String(x))));
  const { puerto } = JSON.parse(linea);
  assert.equal((await pedir(puerto, "/")).codigo, 200);
  const fin = new Promise((ok) => h.once("exit", (codigo, senal) => ok({ codigo, senal })));
  h.kill("SIGTERM");
  const f = await fin;
  if (process.platform !== "win32") assert.equal(f.codigo, 0);
});
