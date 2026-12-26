#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// instalar.mjs — escribe en el proyecto de la persona la carpeta de su juego, a partir de plantilla-agente/ y de las
// respuestas de la entrevista. Sin --si solo muestra el plan. Nunca pisa el juego ni lo que cuenta su historia (ver
// INTOCABLES), nunca escribe dentro del plugin ni en tu carpeta personal, ni a través de un enlace simbólico.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
// skills/empezar/scripts → raíz del plugin (tres carpetas arriba).
export const PLUGIN = path.resolve(AQUI, "..", "..", "..");

// Lo de la persona: lo que ya existe ahí es suyo y no se pisa jamás. Solo se crean los archivos que faltan.
export const INTOCABLES = ["memoria", "trabajo", "juego", "mundo", "arte", "recursos", "pruebas", "salida", "DISENO.md", "tareas.json"];
// Huella de cada archivo tal como se instaló. Sirve para saber si la persona (o evolucionar) lo cambió después: un
// CLAUDE.md o una regla editados no se pisan; la versión nueva queda aparte, en NUEVO, para compararla.
const REGISTRO = ".arquitecto/instalado.json";
const NUEVO = ".arquitecto/nuevo";
// La guardia sí se actualiza siempre (con copia): una versión vieja dejaría pasar lo que la nueva ya frena.
const SIEMPRE_AL_DIA = ".claude/hooks/";
const AJUSTES = ".claude/settings.json";
// Se combinan línea a línea (se agregan las que faltan) en vez de pisarse: son listas que la persona suele ampliar.
const COMBINAR = new Set([".gitignore", "env.example"]);
// ESTADO.md es la libreta del proyecto: se crea si falta; si existe, solo se le agrega una línea en «Qué se hizo».
const ESTADO = "ESTADO.md";
const IGNORAR = new Set([".DS_Store", "Thumbs.db"]);
// Un campo es «MAYÚSCULAS_CON_GUION_BAJO». Las comillas «así» en minúsculas son texto normal y no se tocan.
const CAMPO = /«([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ0-9_]*)»/g;
// Valor seguro para usar como nombre de archivo o carpeta (un campo dentro de una ruta de la plantilla).
const NOMBRE_SEGURO = /^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u;
// Patrones de llaves reales. Son los prefijos públicos y documentados de cada proveedor; el largo mínimo evita
// confundir un texto corto como «sk-1» con una llave. Si alguno aparece en las respuestas, el instalador se niega:
// las llaves van en .env, nunca en respuestas.json ni en .mcp.json.
const SECRETOS = [
  /sk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}/, // Anthropic / OpenAI
  /(?:sk|rk)_live_[A-Za-z0-9]{16,}/, // Stripe
  /gh[pousr]_[A-Za-z0-9]{30,}/, // GitHub
  /xox[abprs]-[A-Za-z0-9-]{10,}/, // Slack
  /AKIA[0-9A-Z]{16}/, // AWS
  /AIza[0-9A-Za-z_-]{30,}/, // Google
  /EAA[A-Za-z0-9]{60,}/, // Meta (tokens de acceso de Graph)
  /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\./, // JWT
];
// Un valor de env/headers en .mcp.json debe traer al menos una referencia ${VARIABLE}.
const REFERENCIA = /\$\{[A-Z_][A-Z0-9_]*(?::-[^}]*)?\}/;
const TIPOS_MCP = new Set(["stdio", "http", "sse"]);

// ───────────────────────── campos con formato fijo ─────────────────────────
// Los campos de references/entrevista.md que las skills y los scripts leen después. Si no cuadran, el instalador se
// niega aquí, antes de escribir. `ok` revisa un texto; `lista` pide entre min y max renglones cortos.
const FALTA = /^\[FALTA[^\]]*\]$/;
const txt = (v) => String(v).trim();
const una = (...opciones) => (v) => opciones.includes(txt(v));
const corto = (tope) => (v) => txt(v).length > 0 && txt(v).length <= tope;
const esEscena = (d) => txt(d.TIPO ?? "") === "escena";
const DELICADO = ["violencia", "azar", "chat", "miedo"];
const EDADES = ["todo público", "10+", "13+", "16+", "18+"];
// 200 caracteres por renglón de lista: más largo ya es un párrafo y nadie lo relee durante la construcción.
const RENGLON = 200;
export const FORMATOS = {
  TIPO: { ok: una("juego", "escena"), espera: "«juego» o «escena»" },
  // El nombre viaja a un comando (nuevo-juego.mjs --nombre "…"): sin comillas dobles, $, acento grave ni diagonales,
  // que la terminal interpretaría. 50 caracteres es lo que cabe en el título de una pestaña sin cortarse mucho.
  NOMBRE_JUEGO: { ok: (v) => /^[\p{L}\p{N}¡¿][\p{L}\p{N} .,:;'¡!¿?&()-]{0,49}$/u.test(txt(v)), espera: "un nombre de 1 a 50 caracteres, con letras, números y puntuación simple (sin comillas dobles, $ ni diagonales)" },
  VERBO: { ok: corto(40), espera: "la acción principal en 40 caracteres o menos («navegar», «saltar y planear»)" },
  // Las tres piezas del bucle: qué haces, qué pasa y para qué. 240 caracteres es lo que se lee de una respiración.
  BUCLE: { ok: (v, d) => corto(240)(v) && (esEscena(d) || /^tú\s.+\bluego\b.+\bpara\b.+/iu.test(txt(v))), espera: "una frase de 240 caracteres o menos con la forma «Tú …, luego …, para …»" },
  META: { ok: corto(RENGLON), espera: "cómo se gana, en una frase corta" },
  DERROTA: { ok: corto(RENGLON), espera: "cómo se pierde, en una frase corta" },
  // 40 caracteres: una emoción, dos como mucho. Una lista de cinco no ayuda a decidir nada.
  EMOCION: { ok: corto(40), espera: "una emoción en 40 caracteres o menos («asombro», «tensión tranquila»)" },
  LUGAR: { ok: (v) => corto(RENGLON)(v) && !txt(v).includes("|"), espera: "un solo lugar, en una frase de 200 caracteres o menos y sin «|» (va en una tabla)" },
  ESTILO: { ok: corto(RENGLON), espera: "el aspecto, en una frase de 200 caracteres o menos" },
  DESTINO: { ok: una("artefacto", "web", "escritorio", "celular", "godot"), espera: "«artefacto», «web», «escritorio», «celular» o «godot»" },
  TAMANO: { ok: una("XS", "S"), espera: "«XS» o «S» (el primer juego nace chico; lo demás va en PARA_DESPUES)" },
  EDAD: { ok: una(...EDADES), espera: EDADES.map((e) => `«${e}»`).join(", ") },
  SENSIBLE: { ok: (v) => txt(v) === "ninguno" || txt(v).split(/\s*,\s*/).every((x) => DELICADO.includes(x)), espera: "«ninguno» o, separados por comas, «violencia», «azar», «chat», «miedo»" },
  // Cinco situaciones para el mismo verbo: criterio nuestro. Si no salen cinco, el verbo es flojo y conviene cambiarlo
  // antes de construir. Más de cinco ya es el plan de niveles, que se hace en la fase 3.
  SITUACIONES: { lista: [5, 5], espera: "exactamente 5 situaciones distintas para el mismo verbo (en una escena, 5 momentos que se ven)" },
  // Topes de arranque del mundo (criterio nuestro): lo que cabe ver y jugar en un juego XS o S.
  PANORAMA: { lista: [1, 5], espera: "de 1 a 5 renglones" },
  REGLAS_MUNDO: { lista: [1, 3], espera: "de 1 a 3 reglas del mundo" },
  GRUPOS: { lista: [0, 2], espera: "2 grupos como mucho" },
};

/** Problemas que salen de cruzar dos respuestas. */
function cruces(d) {
  const p = [];
  const delicado = d.SENSIBLE !== undefined && txt(d.SENSIBLE) !== "ninguno";
  if (delicado && d.EDAD === undefined) p.push(`el juego trae ${txt(d.SENSIBLE)}: pregunta la edad de quien lo va a jugar y escríbela en «EDAD»`);
  return p;
}

// Lo que se puede suponer sin cambiar el juego. El plan los enseña como «Supuse» para que la persona los corrija.
export const SUPUESTOS = {
  TIPO: "juego",
  NOMBRE: "[FALTA: nombre para los créditos]",
  PROPOSITO: "Terminar un juego corto que otra persona pueda jugar sin ayuda.",
  PUBLICO: "Gente que juega ratos cortos, sin experiencia previa.",
  EDAD: "todo público",
  SENSIBLE: "ninguno",
  IDIOMA: "español",
  VOZ_TONO: "Frases cortas y claras, con un toque de misterio cuando el juego lo pida.",
  VOZ_NO: ["Nombres, frases o personajes de juegos, películas o series que ya existen."],
  GRUPOS: ["Nadie más por ahora: el lugar cuenta la historia."],
  RUMOR: ["Todavía ninguno."],
  PARA_DESPUES: ["Nada por ahora."],
  CONECTORES: "Ninguno por ahora. El juego se construye con código y no necesita llaves.",
};
// Una escena para ver no se gana ni se pierde: estos campos se llenan solos.
const DE_ESCENA = {
  PROPOSITO: "Terminar una escena que dé gusto mirar más de una vez.",
  PUBLICO: "Quien quiera mirarla un rato, en compu o en celular.",
  VERBO: "mirar y recorrer",
  BUCLE: "Tú recorres la escena con la mirada y descubres un detalle nuevo cada vez.",
  META: "No aplica: es una escena para ver.",
  DERROTA: "No aplica: es una escena para ver.",
};
const LIMITE_DESTINO = {
  artefacto: "Se abre con un enlace y nace privado. Modelos, texturas y sonidos se hacen con código, porque la página no puede cargar imágenes ni audio de otros sitios. La página pesa 16 MiB o menos (tope nuestro). Guardar la partida puede fallar y el juego arranca igual.",
  web: "Es una carpeta que se sube a tu página o a un sitio de juegos. Corre en el navegador, así que cada efecto necesita versión barata. Se prueba en compu y en tamaño de celular, no en un teléfono real.",
  escritorio: "Es una app para computadora. Aguanta más efectos que el navegador del celular. Aquí se comprueba en la computadora donde se construye; otros sistemas, firma y tiendas se prueban aparte.",
  celular: "Botones táctiles desde el primer día y pocos efectos a la vez. Se prueba en tamaño de celular y en simulador; el aparato real y las tiendas quedan aparte.",
  godot: "Primero se comprueba que divierte aquí, en el navegador, y luego pasa a Godot con la skill `godot`. La luz y la niebla más ricas son para la versión de escritorio: Godot en web las pierde.",
};
const RUTA_FASES = {
  juego: "Las diez fases van completas y en orden.",
  escena: "Es una escena para ver: la 4 y la 8 llevan casi todo el trabajo y la 5 es mover la cámara. No tiene fases 6 ni 7: de la 5 se pasa a la 8.",
};

/** Respuestas completas: lo que dijo la persona, encima de lo que se puede suponer o calcular. */
export function completar(datos) {
  const base = esEscena(datos) ? { ...SUPUESTOS, ...DE_ESCENA } : SUPUESTOS;
  const dadas = Object.fromEntries(Object.entries(datos).filter(([, v]) => v !== undefined && v !== null));
  const todo = { ...base, ...dadas };
  const destino = LIMITE_DESTINO[txt(todo.DESTINO ?? "")];
  if (destino) todo.LIMITE_DESTINO = destino;
  // Los títulos son los que revisa plan-del-juego (tareas.mjs --diseno): cambian según sea juego o escena.
  const escena = esEscena(todo);
  todo.TITULO_REGLAS = escena ? "Qué cambia y qué responde" : "Cómo se gana y cómo se pierde";
  todo.REGLAS_DEL_JUEGO = escena
    ? [`Cambia solo: ${todo.RITMO ?? "[FALTA]"}`, `Responde a quien mira: ${todo.CAMARA ?? "[FALTA]"}`]
    : [`Se gana: ${todo.META ?? "[FALTA]"}`, `Se pierde: ${todo.DERROTA ?? "[FALTA]"}`];
  todo.COMPUERTAS = escena
    ? ["Dirección visual elegida (fin de la fase 4): pendiente.", "Escena terminada (fin de la fase 8): pendiente."]
    : ["Reglas en cajas grises (fin de la fase 6): pendiente.", "Primer nivel terminado (fase 7): pendiente."];
  todo.RUTA_FASES = RUTA_FASES[escena ? "escena" : "juego"];
  return { todo, supuestos: Object.keys(base).filter((k) => !(k in dadas)) };
}

// Archivos de la plantilla que solo se instalan si se cumple una condición de las respuestas. Si no se cumple, el
// plan no los menciona y no se escriben (uno que ya exista de antes no se borra).
export const SOLO_SI = {
  ".claude/rules/escena.md": esEscena,
  ".claude/rules/publico.md": (d) => txt(d.SENSIBLE ?? "ninguno") !== "ninguno",
};

/**
 * Revisa los campos de las respuestas. Ningún texto puede traer saltos de línea ni «---»: varios caen en el
 * encabezado YAML de los subagentes o de las reglas, y ahí un «---» cerraría el encabezado y dejaría meter claves
 * nuevas (por ejemplo permissionMode). Una lista se escribe como lista JSON, un elemento por renglón.
 * Devuelve la lista de problemas en español (vacía si todo cuadra).
 */
export function revisarFormatos(datos) {
  const problemas = [];
  const roto = (s) => /[\r\n\u2028\u2029]/.test(s) || s.includes("---");
  for (const [campo, v] of Object.entries(datos)) {
    if (campo === "mcpServers" || v === undefined || v === null) continue;
    if (Array.isArray(v)) {
      if (v.some((x) => (typeof x === "object" && x !== null) || roto(String(x)))) {
        problemas.push(`«${campo}»: cada elemento de la lista va en un solo renglón, sin saltos de línea ni «---»`);
      }
    } else if (typeof v === "string" && roto(v)) {
      problemas.push(`«${campo}» tiene que ir en un solo renglón, sin saltos de línea ni «---»`);
    }
  }
  for (const [campo, regla] of Object.entries(FORMATOS)) {
    const v = datos[campo];
    if (v === undefined || v === null) continue; // si falta, lo avisa la revisión de campos
    if (regla.lista) {
      const [min, max] = regla.lista;
      const bien = Array.isArray(v) && v.length >= min && v.length <= max && v.every((x) => corto(RENGLON)(x));
      if (!bien) problemas.push(`«${campo}» trae ${Array.isArray(v) ? `${v.length} renglones` : "un texto suelto"}; se espera una lista con ${regla.espera}, de ${RENGLON} caracteres o menos cada uno`);
      continue;
    }
    if (typeof v === "object" || FALTA.test(txt(v)) || !regla.ok(v, datos)) {
      problemas.push(`«${campo}» vale «${String(v).slice(0, 40)}»; se espera ${regla.espera}`);
    }
  }
  return [...problemas, ...cruces(datos)];
}

const AYUDA = `instalar.mjs — escribe la carpeta de tu juego en tu proyecto

Uso:
  node instalar.mjs --plantilla <dir> --destino <proyecto> --datos <respuestas.json>        muestra el plan (no escribe)
  node instalar.mjs --plantilla <dir> --destino <proyecto> --datos <respuestas.json> --si   escribe
  Opciones: --json (salida en JSON) · --help

Qué hace:
  - Copia cada archivo de --plantilla a --destino y rellena los campos «CAMPO» con los valores de --datos.
    Texto, número o sí/no se pegan tal cual; una lista se escribe como renglones «- …». «FECHA» se llena sola con hoy.
  - Lo que ya existe en memoria/, trabajo/, juego/, mundo/, arte/, recursos/, pruebas/, salida/, DISENO.md y
    tareas.json no se toca nunca: ahí vive tu juego.
  - Si cambiaste un archivo que instalé antes (CLAUDE.md, una regla, un subagente), tampoco se pisa: la versión nueva
    queda en .arquitecto/nuevo/ para compararla. La guardia (.claude/hooks/) sí se actualiza siempre.
  - Otros archivos distintos se pisan, pero antes se guarda una copia en .respaldo/<fecha-hora>/.
  - .claude/settings.json se junta con el que ya tengas, sin permisos amplios.
  - Lo que falta y se puede suponer se llena solo y sale en el plan como «Supuse».
  - .gitignore y env.example se combinan: solo se agregan los renglones que faltan.
  - ESTADO.md se crea si falta; si ya existe, solo se le agrega una línea en «## Qué se hizo».
  - Si --datos trae «mcpServers», escribe .mcp.json (cada servidor con "type" explícito y llaves como \${VAR}) y
    agrega esas variables vacías a env.example.

Se niega (salida 1) si: --destino es la carpeta del plugin o está dentro, es tu carpeta personal ($HOME), está en
~/.claude, hay un enlace simbólico en el camino, las respuestas traen algo que parece una llave, un campo
con formato fijo no cuadra (ver FORMATOS) o un texto trae saltos de línea o «---», o con --si falta algún campo.
Salida: 0 bien · 1 no pasa (se negó o faltan campos) · 2 error de uso.
`;

// ───────────────────────── utilidades de rutas ─────────────────────────

const real = (p) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return p;
  }
};

/** Ruta real aunque todavía no exista (resuelve el padre más cercano que sí existe). */
export function realDeDestino(p) {
  const abs = path.resolve(p);
  if (fs.existsSync(abs)) return real(abs);
  const padre = path.dirname(abs);
  return padre === abs ? abs : path.join(realDeDestino(padre), path.basename(abs));
}

export function dentroDe(hijo, padre) {
  const rel = path.relative(padre, hijo);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

const esEnlace = (p) => {
  try {
    return fs.lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
};

// Fecha local, no UTC: en LATAM, de noche la fecha UTC ya es la de mañana y quedaría mal en ESTADO.md y la bitácora.
const dos = (n) => String(n).padStart(2, "0");
const hoyISO = (f = new Date()) => `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`;
// Carpetas del sistema: escribir ahí rompe la computadora o pide permisos de administrador. Se comparan con la ruta
// real (en macOS /etc es /private/etc). No incluye /var ni /private enteros: ahí vive la carpeta temporal.
const SISTEMA = ["/etc", "/private/etc", "/usr", "/bin", "/sbin", "/System", "/Library", "/Applications", "/opt", "/dev", "/proc", "/sys", "/boot", "C:\\Windows", "C:\\Program Files"];
const sello = () => {
  const f = new Date();
  return `${hoyISO(f).replace(/-/g, "")}-${dos(f.getHours())}${dos(f.getMinutes())}${dos(f.getSeconds())}`;
};

/** ¿Por qué no se puede instalar aquí? Devuelve el motivo en español, o null si se puede. */
export function motivoParaNegarse(destino, { plugin = PLUGIN, plantilla, home = os.homedir() } = {}) {
  const d = realDeDestino(destino);
  const casa = real(home);
  if (dentroDe(d, real(plugin))) {
    return `No instalo dentro de la carpeta del plugin (${plugin}): ahí se borraría en cada actualización. Abre la carpeta de tu proyecto y repite.`;
  }
  if (plantilla && dentroDe(d, real(plantilla))) return "No instalo dentro de la plantilla misma.";
  if (d === casa) return `No instalo en tu carpeta personal (${home}): crea una carpeta para tu proyecto y repite ahí.`;
  if (d === path.parse(d).root) return "No instalo en la raíz del disco: crea una carpeta para tu proyecto.";
  if (d !== casa && dentroDe(casa, d)) return `No instalo en ${d}: contiene tu carpeta personal. Usa la carpeta de tu proyecto.`;
  if (SISTEMA.some((x) => dentroDe(d, x))) return `No instalo en una carpeta del sistema (${d}). Usa la carpeta de tu proyecto.`;
  if (dentroDe(d, path.join(casa, ".claude"))) return "No instalo en ~/.claude: lo tuyo vive en la carpeta de tu proyecto.";
  if (fs.existsSync(d) && !fs.statSync(d).isDirectory()) return `${destino} es un archivo, no una carpeta.`;
  return null;
}

// ───────────────────────── rellenar campos ─────────────────────────

/** Convierte un valor de respuestas.json en texto. Devuelve undefined si falta. */
export function formatear(valor) {
  if (valor === null || valor === undefined) return undefined;
  if (Array.isArray(valor)) return valor.map((x) => `- ${String(x)}`).join("\n");
  if (typeof valor === "object") throw usoMal("un campo debe ser texto, número, sí/no o lista; no un objeto");
  return String(valor);
}

/** Campos «X» que aparecen en un texto. */
export function camposEn(texto) {
  return [...new Set([...texto.matchAll(CAMPO)].map((m) => m[1]))];
}

/** Rellena los «CAMPO» de un texto. Los que no tienen valor se dejan como están y se devuelven en `faltan`. */
export function rellenar(texto, datos) {
  const faltan = new Set();
  const salida = texto.replace(CAMPO, (todo, nombre) => {
    const v = formatear(datos[nombre]);
    if (v === undefined) {
      faltan.add(nombre);
      return todo;
    }
    return v;
  });
  return { texto: salida, faltan: [...faltan] };
}

function usoMal(msg) {
  return Object.assign(new Error(msg), { codigo: 2 });
}
function noPasa(msg) {
  return Object.assign(new Error(msg), { codigo: 1 });
}

/** Rutas del objeto (a.b.c) cuyos textos parecen llaves reales. */
export function buscarSecretos(obj, ruta = "") {
  const hallazgos = [];
  if (typeof obj === "string") {
    if (SECRETOS.some((re) => re.test(obj))) hallazgos.push(ruta || "(raíz)");
  } else if (Array.isArray(obj)) {
    obj.forEach((x, i) => hallazgos.push(...buscarSecretos(x, `${ruta}[${i}]`)));
  } else if (obj && typeof obj === "object") {
    for (const [k, v] of Object.entries(obj)) hallazgos.push(...buscarSecretos(v, ruta ? `${ruta}.${k}` : k));
  }
  return hallazgos;
}

/** Revisa los servidores MCP: tipo explícito y llaves solo como ${VAR}. Devuelve { problemas, variables }. */
export function revisarMcp(servidores) {
  const problemas = [];
  const variables = new Map(); // VAR → servidor
  if (!servidores || typeof servidores !== "object" || Array.isArray(servidores)) {
    return { problemas: ["mcpServers debe ser un objeto { nombre: { type, … } }"], variables };
  }
  for (const [nombre, s] of Object.entries(servidores)) {
    if (!s || typeof s !== "object") {
      problemas.push(`${nombre}: debe ser un objeto`);
      continue;
    }
    if (!TIPOS_MCP.has(s.type)) problemas.push(`${nombre}: falta "type" explícito (stdio, http o sse)`);
    if (s.type === "stdio" && !s.command) problemas.push(`${nombre}: un servidor stdio necesita "command"`);
    if ((s.type === "http" || s.type === "sse") && !/^https:\/\//.test(s.url || "")) {
      problemas.push(`${nombre}: un servidor ${s.type} necesita "url" con https://`);
    }
    for (const grupo of ["env", "headers"]) {
      for (const [k, v] of Object.entries(s[grupo] || {})) {
        if (typeof v !== "string" || !REFERENCIA.test(v)) {
          problemas.push(`${nombre}.${grupo}.${k}: escribe la llave como \${VARIABLE}, nunca el valor`);
        }
      }
    }
    for (const m of JSON.stringify(s).matchAll(/\$\{([A-Z_][A-Z0-9_]*)/g)) if (!variables.has(m[1])) variables.set(m[1], nombre);
  }
  return { problemas, variables };
}

// ───────────────────────── plantilla → plan ─────────────────────────

function archivosDe(dir, base = "") {
  const salida = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORAR.has(e.name) || e.isSymbolicLink()) continue;
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) salida.push(...archivosDe(path.join(dir, e.name), rel));
    else if (e.isFile()) salida.push(rel);
  }
  return salida.sort();
}

const esBinario = (buf) => buf.subarray(0, 8000).includes(0);

/** Ruta de destino de un archivo de la plantilla: rellena los campos del nombre y comprueba que sea seguro. */
function rutaDestino(rel, datos, faltan) {
  const partes = rel.split("/").map((parte) => {
    const r = rellenar(parte, datos);
    r.faltan.forEach((f) => faltan.add(f));
    for (const nombre of camposEn(parte)) {
      const v = formatear(datos[nombre]);
      if (v !== undefined && (!NOMBRE_SEGURO.test(v) || v === "." || v === "..")) {
        throw noPasa(`El campo «${nombre}» se usa en un nombre de archivo y «${v}» no sirve: solo letras, números, punto, guion y guion bajo.`);
      }
    }
    return r.texto;
  });
  return partes.join("/");
}

const esIntocable = (rel) => INTOCABLES.some((c) => rel === c || rel.startsWith(`${c}/`));

/** Bloques «comentarios + renglón» de un archivo de lista; clave para comparar (env: lo de antes del =). */
function bloques(texto, archivo) {
  const clave = (l) => (archivo === "env.example" ? l.split("=")[0].trim() : l.trim());
  const res = [];
  let comentarios = [];
  for (const linea of texto.split(/\r?\n/)) {
    const t = linea.trim();
    if (!t) {
      comentarios = [];
      continue;
    }
    if (t.startsWith("#")) {
      comentarios.push(linea);
      continue;
    }
    res.push({ clave: clave(linea), lineas: [...comentarios, linea] });
    comentarios = [];
  }
  return res;
}

/** Lo que hay que agregar a un archivo de lista existente para que tenga todos los renglones de la plantilla. */
export function lineasQueFaltan(existente, nuevo, archivo) {
  const ya = new Set(bloques(existente, archivo).map((b) => b.clave));
  return bloques(nuevo, archivo)
    .filter((b) => !ya.has(b.clave))
    .flatMap((b) => b.lineas);
}

// ───────────────────────── registro de lo instalado y ajustes ─────────────────────────

const huella = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

/** { fecha, archivos: { ruta: huella } } de la instalación anterior. Si no hay o está roto, uno vacío. */
export function leerRegistro(destino) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(destino, ...REGISTRO.split("/")), "utf8"));
    if (j && typeof j === "object" && j.archivos && typeof j.archivos === "object") {
      return { fecha: /^\d{4}-\d{2}-\d{2}$/.test(j.fecha) ? j.fecha : null, archivos: j.archivos };
    }
  } catch {
    // primera vez, o registro dañado: se trata como si no hubiera instalación previa
  }
  return { fecha: null, archivos: {} };
}

// Un permiso amplio deja pasar todo sin preguntar: «Bash», «Bash(*)», «Write(*)», «mcp__*».
const AMPLIO = /^(?:\*|(?:Bash|Write|Edit|MultiEdit|Read|WebFetch)(?:\(\s*(?:\*|:\*|\*\*)\s*\))?|mcp__\*.*)$/;

/** Junta los ajustes de la persona con los de la plantilla. Devuelve { ajustes, quitados }. */
export function juntarAjustes(previo, nuevo) {
  const lista = (x) => (Array.isArray(x) ? x : []);
  const objeto = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
  const pp = objeto(previo.permissions), pn = objeto(nuevo.permissions), quitados = [];
  const allow = lista(pp.allow).filter((x) => !AMPLIO.test(String(x)) || !quitados.push(`allow ${x}`));
  if (["bypassPermissions", "dontAsk"].includes(pp.defaultMode)) quitados.push(`defaultMode ${pp.defaultMode}`);
  const permissions = { ...pp, ...pn, deny: [...new Set([...lista(pp.deny), ...lista(pn.deny)])], ask: [...new Set([...lista(pp.ask), ...lista(pn.ask)])] };
  if (["plan", "acceptEdits"].includes(pp.defaultMode)) permissions.defaultMode = pp.defaultMode;
  if (allow.length) permissions.allow = allow;
  else delete permissions.allow;
  const hooks = { ...objeto(previo.hooks) };
  for (const [evento, grupos] of Object.entries(objeto(nuevo.hooks))) {
    const nuestros = new Set(grupos.flatMap((g) => g.hooks.map((h) => h.command)));
    hooks[evento] = [...lista(hooks[evento]).filter((g) => !lista(g?.hooks).some((h) => nuestros.has(h?.command))), ...grupos];
  }
  const ajustes = { ...previo, ...nuevo, permissions, hooks };
  if (ajustes.disableAllHooks) {
    delete ajustes.disableAllHooks;
    quitados.push("disableAllHooks");
  }
  return { ajustes, quitados };
}

/**
 * Calcula qué haría la instalación. No escribe nada.
 * Devuelve: archivos (rel, accion, contenido), faltan (campos sin valor), enlaces (simbólicos en el camino), mcp.
 */
export function planear({ plantilla, destino, datos, hoy = hoyISO() }) {
  const registro = leerRegistro(destino);
  // La fecha de los textos es la de la primera instalación: si cambiara cada día, ponerse al día pisaría todo.
  const { todo, supuestos } = completar(datos);
  const valores = { FECHA: registro.fecha ?? hoy, ...todo };
  const secretos = buscarSecretos(datos);
  if (secretos.length) {
    throw noPasa(`Las respuestas traen algo que parece una llave (${secretos.join(", ")}). Las llaves van en .env, nunca en respuestas.json. Bórrala de ahí y cámbiala en su servicio.`);
  }
  const formatos = revisarFormatos(datos);
  if (formatos.length) {
    throw noPasa(`Hay respuestas con un formato que no sirve:\n  - ${formatos.join("\n  - ")}\nCorrígelas en respuestas.json y repite. No escribí nada.`);
  }
  const faltan = new Set();
  const usados = new Set();
  const archivos = [];
  const avisos = [];
  let mcpVars = [];
  let mcp = null;

  if (datos.mcpServers !== undefined) {
    const { problemas, variables } = revisarMcp(datos.mcpServers);
    if (problemas.length) throw noPasa(`.mcp.json no pasa:\n  - ${problemas.join("\n  - ")}`);
    mcp = { servidores: Object.keys(datos.mcpServers), variables: [...variables.keys()] };
    mcpVars = [...variables];
  }

  for (const rel of archivosDe(plantilla)) {
    if (SOLO_SI[rel] && !SOLO_SI[rel](todo)) continue;
    const bruto = fs.readFileSync(path.join(plantilla, rel));
    const relDestino = rutaDestino(rel, valores, faltan);
    let contenido = bruto;
    if (!esBinario(bruto)) {
      camposEn(bruto.toString("utf8")).forEach((c) => usados.add(c));
      const r = rellenar(bruto.toString("utf8"), valores);
      r.faltan.forEach((f) => faltan.add(f));
      let texto = r.texto;
      if (relDestino === "env.example" && mcpVars.length) {
        // Solo las variables que la plantilla no trae ya: una variable repetida en .env deja mandando a la segunda,
        // vacía, y el conector falla aunque llenes la primera.
        const yaEstan = new Set([...texto.matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*=/gm)].map((m) => m[1]));
        const extra = mcpVars.filter(([v]) => !yaEstan.has(v)).map(([v, sv]) => `# Para el conector ${sv}. Ver la guía de conectores.\n${v}=`).join("\n");
        if (extra) texto = `${texto.replace(/\s*$/, "")}\n\n${extra}\n`;
      }
      contenido = Buffer.from(texto, "utf8");
    }
    if (relDestino === AJUSTES && fs.existsSync(path.join(destino, ...AJUSTES.split("/")))) {
      let previo;
      try {
        previo = JSON.parse(fs.readFileSync(path.join(destino, ...AJUSTES.split("/")), "utf8"));
      } catch {
        previo = undefined;
      }
      if (!previo || typeof previo !== "object" || Array.isArray(previo)) throw noPasa(`${AJUSTES} ya existe y no es un objeto JSON válido: arréglalo o muévelo y repite.`);
      const { ajustes, quitados } = juntarAjustes(previo, JSON.parse(contenido.toString("utf8")));
      if (quitados.length) avisos.push(`${AJUSTES}: quito ${quitados.join(", ")}, porque apaga las preguntas o la guardia`);
      // Si lo único distinto es el formato, no se toca.
      contenido = JSON.stringify(ajustes) === JSON.stringify(previo) ? fs.readFileSync(path.join(destino, ...AJUSTES.split("/"))) : Buffer.from(JSON.stringify(ajustes, null, 2) + "\n");
    }
    archivos.push(decidir(destino, relDestino, contenido, registro));
  }

  if (mcp) {
    const ruta = path.join(destino, ".mcp.json");
    let previo = {};
    if (fs.existsSync(ruta)) {
      try {
        previo = JSON.parse(fs.readFileSync(ruta, "utf8"));
      } catch {
        throw noPasa(".mcp.json ya existe y no es JSON válido: arréglalo o muévelo y repite.");
      }
    }
    const junto = { ...previo, mcpServers: { ...(previo.mcpServers || {}), ...datos.mcpServers } };
    archivos.push(decidir(destino, ".mcp.json", Buffer.from(JSON.stringify(junto, null, 2) + "\n"), registro));
  }

  if (!archivos.some((a) => a.rel === ESTADO)) {
    const texto = `# Estado\nEstado: carpeta instalada el ${hoy}.\n\n## Qué se hizo\n\n## Qué sigue\n\n## Decisiones\n`;
    archivos.push(decidir(destino, ESTADO, Buffer.from(texto), registro));
  }

  const enlaces = enlacesEnElCamino(destino, [...archivos.map((a) => a.rel), REGISTRO, NUEVO]);
  const supuse = Object.fromEntries(supuestos.filter((c) => usados.has(c)).map((c) => [c, todo[c]]));
  return { archivos, faltan: [...faltan].sort(), enlaces, mcp, hoy, supuse, avisos, fecha: registro.fecha ?? hoy };
}

function decidir(destino, rel, contenido, registro) {
  const ruta = path.join(destino, ...rel.split("/"));
  const existe = fs.existsSync(ruta);
  const base = path.posix.basename(rel);
  if (rel === ESTADO) return { rel, accion: existe ? "anotar" : "crear", contenido };
  if (!existe) return { rel, accion: "crear", contenido };
  const actual = fs.readFileSync(ruta);
  if (actual.equals(contenido)) return { rel, accion: "igual", contenido };
  if (esIntocable(rel)) return { rel, accion: "conservar" };
  if (COMBINAR.has(base) && rel === base) {
    const faltan = lineasQueFaltan(actual.toString("utf8"), contenido.toString("utf8"), base);
    return faltan.length ? { rel, accion: "combinar", lineas: faltan } : { rel, accion: "igual" };
  }
  const antes = registro.archivos[rel];
  const cambiado = antes && huella(actual) !== antes;
  if (cambiado && rel !== AJUSTES && rel !== ".mcp.json" && !rel.startsWith(SIEMPRE_AL_DIA)) {
    // La persona lo editó. Si la plantilla tampoco cambió, no hay nada que proponerle.
    return huella(contenido) === antes ? { rel, accion: "conservar" } : { rel, accion: "proponer", contenido };
  }
  return { rel, accion: "pisar", contenido };
}

/** Enlaces simbólicos por los que se escribiría (la carpeta destino, una intermedia o el archivo mismo). */
export function enlacesEnElCamino(destino, rels) {
  const vistos = new Set();
  const enlaces = [];
  const revisar = (p) => {
    if (vistos.has(p)) return;
    vistos.add(p);
    if (esEnlace(p)) enlaces.push(p);
  };
  revisar(path.resolve(destino));
  for (const rel of [...rels, ".respaldo"]) {
    const partes = rel.split("/");
    for (let i = 1; i <= partes.length; i++) revisar(path.join(path.resolve(destino), ...partes.slice(0, i)));
  }
  return enlaces;
}

// ───────────────────────── escribir ─────────────────────────

/** Agrega la línea de instalación en «## Qué se hizo» de ESTADO.md (o crea la sección si no está). */
export function anotarEstado(texto, linea) {
  const lineas = texto.replace(/\s*$/, "").split("\n");
  const i = lineas.findIndex((l) => /^##\s+Qu[ée] se hizo/i.test(l));
  if (i < 0) return `${lineas.join("\n")}\n\n## Qué se hizo\n${linea}\n`;
  // Si la sección ya tiene renglones «- …», la línea va al final de ellos; si está vacía, justo debajo del título.
  let j = i + 1;
  while (j < lineas.length && lineas[j].trim() === "") j++;
  if (j < lineas.length && lineas[j].startsWith("- ")) {
    while (j < lineas.length && lineas[j].startsWith("- ")) j++;
    lineas.splice(j, 0, linea);
  } else lineas.splice(i + 1, 0, linea);
  return lineas.join("\n") + "\n";
}

export function resumen(plan) {
  const cuenta = (a) => plan.archivos.filter((x) => x.accion === a).length;
  return {
    crear: cuenta("crear"),
    pisar: cuenta("pisar"),
    combinar: cuenta("combinar"),
    conservar: cuenta("conservar"),
    proponer: cuenta("proponer"),
    igual: cuenta("igual"),
  };
}

export function instalar({ plantilla, destino, datos, hoy }) {
  // La misma negativa que la línea de comandos, por si alguien llama a esta función directo.
  const motivo = motivoParaNegarse(destino, { plantilla });
  if (motivo) throw noPasa(motivo);
  const plan = planear({ plantilla, destino, datos, hoy });
  if (plan.enlaces.length) throw noPasa(`No escribo a través de enlaces simbólicos: ${plan.enlaces.join(", ")}`);
  if (plan.faltan.length) {
    throw noPasa(`Faltan campos en las respuestas: ${plan.faltan.map((f) => `«${f}»`).join(", ")}. No escribí nada.`);
  }
  const dest = path.resolve(destino);
  const respaldo = path.join(dest, ".respaldo", sello());
  fs.mkdirSync(dest, { recursive: true });
  for (const a of plan.archivos) {
    const ruta = path.join(dest, ...a.rel.split("/"));
    if (a.accion === "crear" && a.rel !== ESTADO) {
      fs.mkdirSync(path.dirname(ruta), { recursive: true });
      fs.writeFileSync(ruta, a.contenido);
    } else if (a.accion === "pisar") {
      const copia = path.join(respaldo, ...a.rel.split("/"));
      fs.mkdirSync(path.dirname(copia), { recursive: true });
      fs.copyFileSync(ruta, copia);
      fs.writeFileSync(ruta, a.contenido);
    } else if (a.accion === "proponer") {
      const aparte = path.join(dest, ...NUEVO.split("/"), ...a.rel.split("/"));
      fs.mkdirSync(path.dirname(aparte), { recursive: true });
      fs.writeFileSync(aparte, a.contenido);
    } else if (a.accion === "combinar") {
      const actual = fs.readFileSync(ruta, "utf8");
      const sep = actual.endsWith("\n") ? "" : "\n";
      fs.writeFileSync(ruta, `${actual}${sep}\n# Agregado por el instalador del juego (${plan.hoy})\n${a.lineas.join("\n")}\n`);
    }
  }
  // Se anota la huella de lo que propone la plantilla (no la de lo que hay): así una edición se reconoce siempre.
  const registro = leerRegistro(dest).archivos;
  for (const a of plan.archivos) {
    if (a.contenido && ["crear", "igual", "pisar", "proponer"].includes(a.accion) && a.rel !== ESTADO && !esIntocable(a.rel)) registro[a.rel] = huella(a.contenido);
  }
  fs.mkdirSync(path.join(dest, ".arquitecto"), { recursive: true });
  fs.writeFileSync(path.join(dest, ...REGISTRO.split("/")), JSON.stringify({ version: 1, fecha: plan.fecha, archivos: registro }, null, 2) + "\n");
  const r = resumen(plan);
  // Se cuenta igual que el plan («crear (N)»): ESTADO.md va aparte porque es donde se escribe esta línea.
  const nuevos = plan.archivos.filter((x) => x.accion === "crear" && x.rel !== ESTADO).length;
  const linea = `- ${plan.hoy} · Instalé la carpeta del juego con instalar.mjs: ${nuevos} archivos nuevos, ${r.pisar} actualizados (copia en .respaldo/), ${r.conservar + r.proponer} tuyos sin tocar.`;
  const estado = path.join(dest, ESTADO);
  const a = plan.archivos.find((x) => x.rel === ESTADO);
  const base = a.accion === "anotar" ? fs.readFileSync(estado, "utf8") : a.contenido.toString("utf8");
  fs.writeFileSync(estado, anotarEstado(base, linea));
  return { ...plan, respaldo: r.pisar ? respaldo : null };
}

// ───────────────────────── línea de comandos ─────────────────────────

function leerArgs(argv) {
  const conValor = new Set(["--plantilla", "--destino", "--datos"]);
  const banderas = new Set(["--si", "--json", "--help", "-h"]);
  const op = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (conValor.has(a)) {
      const v = argv[i + 1];
      if (!v || v.startsWith("--")) throw usoMal(`Falta el valor de ${a}.`);
      op[a.slice(2)] = v;
      i++;
    } else if (banderas.has(a)) op[a.replace(/^-+/, "")] = true;
    else throw usoMal(`No conozco «${a}». Mira: node instalar.mjs --help`);
  }
  return op;
}

function lista(rels, tope = 25) {
  return rels.length > tope ? `${rels.slice(0, tope).join(", ")} … y ${rels.length - tope} más` : rels.join(", ");
}

function textoPlan(plan, destino, escrito) {
  const de = (acc) => plan.archivos.filter((a) => a.accion === acc).map((a) => a.rel);
  const estado = plan.archivos.find((a) => a.rel === ESTADO);
  const l = [escrito ? `Listo. Escribí en ${destino}:` : `Esto haría en ${destino} (no escribí nada; repite con --si):`];
  const crear = de("crear").filter((r) => r !== ESTADO);
  if (crear.length) l.push(`  ${escrito ? "creé" : "crear"} (${crear.length}): ${lista(crear)}`);
  if (de("pisar").length) l.push(`  ${escrito ? "actualicé" : "pisar"} (${de("pisar").length}, con copia en .respaldo/): ${lista(de("pisar"))}`);
  for (const a of plan.archivos.filter((x) => x.accion === "combinar")) {
    l.push(`  ${escrito ? "agregué a" : "agregar a"} ${a.rel}: ${a.lineas.filter((x) => !x.trim().startsWith("#")).join(", ")}`);
  }
  if (de("conservar").length) l.push(`  no toco (son tuyos): ${lista(de("conservar"))}`);
  if (de("proponer").length) l.push(`  los cambiaste tú, así que no los piso; la versión nueva ${escrito ? "quedó" : "quedaría"} en ${NUEVO}/: ${lista(de("proponer"))}`);
  if (de("igual").length) l.push(`  ya iguales: ${de("igual").length}`);
  l.push(`  ESTADO.md: ${estado.accion === "anotar" ? (escrito ? "agregué una línea en «Qué se hizo»" : "agregar una línea en «Qué se hizo»") : (escrito ? "creado" : "crear")}`);
  if (plan.mcp) l.push(`  .mcp.json: conectores ${plan.mcp.servidores.join(", ")} · llaves en .env: ${plan.mcp.variables.join(", ") || "ninguna"}`);
  for (const a of plan.avisos) l.push(`  Ojo: ${a}`);
  const supuse = Object.entries(plan.supuse);
  if (supuse.length) l.push("Supuse (cámbialo en las respuestas si no va):", ...supuse.map(([c, v]) => `  ${c}: ${[].concat(v).join(" · ")}`));
  if (plan.faltan.length) l.push(`Faltan campos: ${plan.faltan.map((f) => `«${f}»`).join(", ")}. Agrégalos a las respuestas y repite.`);
  return l.join("\n") + "\n";
}

function principal() {
  const op = leerArgs(process.argv.slice(2));
  if (op.help || op.h) {
    process.stdout.write(AYUDA);
    return 0;
  }
  for (const k of ["plantilla", "destino", "datos"]) if (!op[k]) throw usoMal(`Falta --${k}. Mira: node instalar.mjs --help`);
  const plantilla = path.resolve(op.plantilla);
  if (!fs.existsSync(plantilla) || !fs.statSync(plantilla).isDirectory()) throw usoMal(`No encuentro la plantilla: ${plantilla}`);
  let datos;
  try {
    datos = JSON.parse(fs.readFileSync(path.resolve(op.datos), "utf8"));
  } catch (e) {
    throw usoMal(`No pude leer las respuestas (${op.datos}): ${e.code === "ENOENT" ? "no existe" : "no es JSON válido"}.`);
  }
  if (!datos || typeof datos !== "object" || Array.isArray(datos)) throw usoMal("Las respuestas deben ser un objeto JSON { \"CAMPO\": \"valor\" }.");
  const destino = path.resolve(op.destino);
  const motivo = motivoParaNegarse(destino, { plantilla });
  if (motivo) throw noPasa(motivo);

  const plan = op.si ? instalar({ plantilla, destino, datos }) : planear({ plantilla, destino, datos });
  if (!op.si && plan.enlaces.length) throw noPasa(`No escribo a través de enlaces simbólicos: ${plan.enlaces.join(", ")}`);
  const ok = plan.faltan.length === 0;
  if (op.json) {
    const archivos = plan.archivos.map(({ rel, accion, lineas }) => (lineas ? { rel, accion, lineas } : { rel, accion }));
    process.stdout.write(JSON.stringify({ ok, escrito: !!op.si, destino, ...resumen(plan), archivos, faltan: plan.faltan, supuse: plan.supuse, avisos: plan.avisos, mcp: plan.mcp, respaldo: plan.respaldo || null }, null, 2) + "\n");
  } else process.stdout.write(textoPlan(plan, destino, !!op.si));
  return ok ? 0 : 1;
}

if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  const json = process.argv.includes("--json");
  try {
    process.exitCode = principal();
  } catch (e) {
    const codigo = e.codigo ?? 1;
    if (json) process.stdout.write(JSON.stringify({ ok: false, error: e.message }, null, 2) + "\n");
    else process.stderr.write(`${e.message}\n`);
    process.exitCode = codigo;
  }
}
