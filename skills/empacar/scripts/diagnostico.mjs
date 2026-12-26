#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// diagnostico.mjs: dice si esta computadora puede preparar el juego para un destino y qué falta. Solo mira: no instala,
// no descarga y no cambia ninguna configuración.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DESTINOS = ["artefacto", "una-pieza", "web", "escritorio", "celular"], PLATAFORMAS = ["ios", "android", "ambas"];
const AYUDA = `Uso: node diagnostico.mjs --destino artefacto|una-pieza|web|escritorio|celular [--plataforma ios|android|ambas] [--json]

Revisa Node, npm, espacio y, para celular, Xcode, simuladores, Java y el SDK de Android.
Respeta DEVELOPER_DIR, JAVA_HOME y ANDROID_HOME si ya los tienes. No instala ni cambia nada.
Salida: 0 puedes empezar · 1 falta algo · 2 error de uso.`;
const GB = 1024 ** 3;
// Versiones mínimas: Electron 45 y Capacitor 9 las declaran en sus paquetes de npm; Xcode 27 y Java 21 salen de
// capacitorjs.com/docs/updating/9-0 (consulta: 2026-12-25). Los guiones de esta skill piden Node 20.
const NODE = { escritorio: [22, 12], celular: [24, 0] };
// Espacio libre que pedimos, en GB. Es lo que ocupó la prueba real del 2026-12-25, redondeado hacia arriba con margen.
const ESPACIO = { artefacto: .1, "una-pieza": .1, web: .2, escritorio: 2, ios: 3, android: 18 };

/** Mira la computadora por medio de `ver`, que las pruebas cambian por una de mentira. */
export const COMPUTADORA = {
  sistema: process.platform, node: process.versions.node, casa: os.homedir(), entorno: (n) => process.env[n] || "",
  correr(cmd, args, extra = {}) { const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 60000, shell: process.platform === "win32" && cmd === "npm", env: { ...process.env, ...extra } }); return { bien: r.status === 0, texto: `${r.stdout ?? ""}\n${r.stderr ?? ""}` }; },
  existe: (f) => fs.existsSync(f), lista: (f) => { try { return fs.readdirSync(f); } catch { return []; } },
  libre() { try { const s = fs.statfsSync(process.cwd()); return s.bavail * s.bsize; } catch { return null; } },
};

const alcanza = (v, min) => { const [a, b = 0] = String(v).split(".").map(Number); return a > min[0] || (a === min[0] && b >= min[1]); };

export function diagnosticar(destino, plataforma = "ambas", ver = COMPUTADORA) {
  const filas = [], entorno = {}, poner = (que, bien, detalle, arreglo = "") => filas.push({ que, bien, detalle, arreglo });
  const ios = destino === "celular" && plataforma !== "android", android = destino === "celular" && plataforma !== "ios";
  const min = NODE[destino] ?? [20, 0]; poner("Node (lo que corre las herramientas)", alcanza(ver.node, min), `tienes la ${ver.node}; hace falta la ${min.join(".")} o más nueva`, "Bájalo gratis de nodejs.org, la versión LTS.");
  if (destino === "escritorio" || destino === "celular") { const n = ver.correr("npm", ["--version"]); poner("npm (descarga las piezas)", n.bien, n.bien ? `versión ${n.texto.trim().split("\n")[0]}` : "no responde", "Viene incluido con Node: reinstálalo."); }
  const pide = destino === "celular" ? (ios ? ESPACIO.ios : 0) + (android ? ESPACIO.android : 0) : ESPACIO[destino], libre = ver.libre();
  poner("Espacio libre", libre === null ? null : libre >= pide * GB, libre === null ? "no pude medirlo" : `quedan ${(libre / GB).toFixed(0)} GB; conviene tener ${pide < 1 ? "al menos 1" : pide} GB`, "Libera espacio antes de descargar.");
  if (destino === "escritorio") poner("Prueba en este sistema", true, { darwin: "aquí sale y se prueba la app de Mac", win32: "aquí sale y se prueba la app de Windows", linux: "aquí sale y se prueba la app de Linux" }[ver.sistema] ?? "sistema no reconocido");

  if (ios) {
    if (ver.sistema !== "darwin") poner("Xcode (arma apps de iPhone)", false, "solo existe para Mac", "Para iPhone necesitas una Mac. En esta computadora puedes hacer Android o la versión web.");
    else {
      let dir = ver.entorno("DEVELOPER_DIR"), x = ver.correr("xcodebuild", ["-version"]);
      if (!x.bien && !dir) for (const a of ver.lista("/Applications").filter((n) => /^Xcode.*\.app$/.test(n)).sort()) { const d = `/Applications/${a}/Contents/Developer`; x = ver.correr("xcodebuild", ["-version"], { DEVELOPER_DIR: d }); if (x.bien) { dir = d; entorno.DEVELOPER_DIR = d; break; } }
      const v = /Xcode (\d+(?:\.\d+)*)/.exec(x.texto)?.[1];
      poner("Xcode (arma apps de iPhone)", Boolean(x.bien && v && alcanza(v, [27, 0])), v ? `versión ${v}${entorno.DEVELOPER_DIR ? "; está instalado pero la terminal usa otras herramientas: pon DEVELOPER_DIR solo en cada comando" : ""}; hace falta la 27` : "no lo encontré", "Es gratis en la App Store y pesa varios GB. Ábrelo una vez y acepta la licencia.");
      if (v) { const s = ver.correr("xcrun", ["simctl", "list", "devices", "available", "--json"], dir ? { DEVELOPER_DIR: dir } : {}); let n = 0; try { n = Object.values(JSON.parse(s.texto.slice(s.texto.indexOf("{"), s.texto.lastIndexOf("}") + 1)).devices).flat().filter((d) => /iPhone/.test(d.name)).length; } catch { /* sin simuladores */ } poner("Simulador de iPhone", n > 0, n ? `${n} iPhone de prueba listos` : "no hay ninguno", "En Xcode: Settings, Components, y descarga iOS."); }
    }
  }
  if (android) {
    const casa = ver.entorno("JAVA_HOME"), estudio = ver.sistema === "darwin" ? "/Applications/Android Studio.app/Contents/jbr/Contents/Home" : ""; let j = ver.correr(casa ? path.join(casa, "bin", "java") : "java", ["-version"]), v = /version "(\d+)/.exec(j.texto)?.[1];
    if (!(j.bien && +v >= 21) && estudio && ver.existe(estudio)) { j = ver.correr(path.join(estudio, "bin", "java"), ["-version"]); v = /version "(\d+)/.exec(j.texto)?.[1]; if (j.bien && +v >= 21) entorno.JAVA_HOME = estudio; }
    poner("Java 21 (lo pide Android)", Boolean(j.bien && +v >= 21), j.bien && v ? `versión ${v}${entorno.JAVA_HOME ? ", la que trae Android Studio: pon JAVA_HOME en cada comando" : ""}` : "no lo encontré", "Android Studio ya lo trae. Suelto (Temurin 21) pesa unos 200 MB.");
    const sitios = [ver.entorno("ANDROID_HOME"), ver.entorno("ANDROID_SDK_ROOT"), path.join(ver.casa, "Library/Android/sdk"), path.join(ver.casa, "Android/Sdk"), path.join(ver.casa, "AppData/Local/Android/Sdk")].filter(Boolean), sdk = sitios.find((d) => ver.existe(path.join(d, "platforms")) || ver.existe(path.join(d, "platform-tools")));
    poner("SDK de Android (las piezas para armar la app)", Boolean(sdk), sdk ?? "no lo encontré", "Instala Android Studio (gratis) y ábrelo una vez.");
    if (sdk) {
      if (!ver.entorno("ANDROID_HOME")) entorno.ANDROID_HOME = sdk;
      const niveles = ver.lista(path.join(sdk, "platforms")).map((n) => +/^android-(\d+)/.exec(n)?.[1]).filter(Boolean), arma = ver.lista(path.join(sdk, "build-tools"));
      poner("Android 37 para armar", niveles.includes(37) && arma.length > 0, niveles.length ? `tienes ${[...new Set(niveles)].sort().join(", ")}` : "no hay ninguna versión", "En Android Studio: SDK Manager, API 37 y Build-Tools. Son unos 150 MB de descarga en Mac.");
      const img = ver.lista(path.join(sdk, "system-images")).length, emu = ver.existe(path.join(sdk, "emulator"));
      poner("Emulador de Android (teléfono de prueba)", emu && img ? true : null, emu && img ? `${img} imagen(es) de sistema` : "falta; también sirve un teléfono Android con cable", "En Android Studio: Device Manager. La imagen y el emulador bajan unos 2.4 GB y ocupan más de 6 GB.");
    }
  }
  return { destino, ...(destino === "celular" ? { plataforma } : {}), listo: filas.every((f) => f.bien !== false), filas, entorno };
}

function principal() {
  const a = process.argv.slice(2), json = a.includes("--json"), o = {}; if (a.includes("--help")) return console.log(AYUDA);
  const mal = (m) => { if (json) console.log(JSON.stringify({ ok: false, error: m })); else console.error(m); process.exitCode = 2; };
  for (let i = 0; i < a.length; i++) { if (a[i] === "--json") continue; const m = /^--(destino|plataforma)(?:=(.*))?$/.exec(a[i]); if (!m) return mal(`No entiendo «${a[i]}». Mira --help.`); o[m[1]] = m[2] ?? a[++i]; }
  if (!DESTINOS.includes(o.destino)) return mal(`--destino debe ser ${DESTINOS.join(", ")}. Para Godot usa la skill godot.`);
  if ("plataforma" in o && !PLATAFORMAS.includes(o.plataforma)) return mal("--plataforma debe ser ios, android o ambas.");
  const r = diagnosticar(o.destino, o.plataforma); process.exitCode = r.listo ? 0 : 1; if (json) return console.log(JSON.stringify({ ok: r.listo, ...r }, null, 2));
  console.log(r.listo ? `Tu computadora puede con «${r.destino}».` : `Para «${r.destino}» falta algo:`);
  for (const f of r.filas) console.log(`  ${f.bien === true ? "[sí]" : f.bien === null ? "[aviso]" : "[falta]"} ${f.que}: ${f.detalle}.${f.bien === true ? "" : ` ${f.arreglo}`}`);
  for (const [k, v] of Object.entries(r.entorno)) console.log(`  Antepón a cada comando: ${k}="${v}"`);
}

const real = (f) => { try { return fs.realpathSync(f); } catch { return f; } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) principal();
