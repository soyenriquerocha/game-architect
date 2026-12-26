// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// Pruebas de la guardia de Game Architect: qué pasa, qué pide «sí» y qué se niega, con sus rodeos conocidos (rutas
// relativas, npx, bash -c, variables, pasarelas MCP), y los modos donde nadie puede contestar. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const GUARDIA = path.join(RAIZ, "scripts", "guardia.mjs");
const { decidir, cargarReglas } = await import(pathToFileURL(GUARDIA).href);
const REGLAS = cargarReglas(path.join(RAIZ, "scripts", "guardia-reglas.json"));
const d = (entrada, env = {}) => decidir(entrada, { reglas: REGLAS, env });
const bash = (command) => ({ tool_name: "Bash", tool_input: { command } });
const escribe = (file_path, content) => ({ tool_name: "Write", tool_input: { file_path, content } });
/** «mcp__x__y {json}» a una entrada de hook. */
const mcp = (texto) => {
  const i = texto.indexOf(" ");
  return { tool_name: i < 0 ? texto : texto.slice(0, i), tool_input: i < 0 ? {} : JSON.parse(texto.slice(i + 1)) };
};

/** id de la regla → ejemplos que casan y ejemplos parecidos que deben pasar. */
const CASOS = {
  "itch-butler": {
    si: ["echo $(butler push a p/j:html5)", "cat > s.sh <<'E'\nbutler push a p/j:html5\nE", "butler push dist persona/mi-juego:html5 --userversion 0.2.0", "./butler push build persona/mi-juego:windows",
      "cd salida && butler push web persona/mi-juego:html5", 'bash -c "butler push dist persona/mi-juego:html5"',
      "~/bin/butler -v push dist persona/mi-juego:html5", "butler push dist persona/mi-juego:html5 # --dry-run",
      "butler push --dry-run a p/j:html5 && butler push a p/j:html5", "ACCION=push; butler $ACCION dist p/j:html5",
      "butler \\\n  push dist p/j:html5", '"/Users/ana/mi juego/butler" push dist p/j:html5'],
    no: ["butler push-preview dist persona/mi-juego:html5", "butler push --dry-run dist persona/mi-juego:html5", "butler status persona/mi-juego",
      'grep -n "butler push" README.md', 'git commit -m "explica butler push"', "butler --version"],
  },
  "steam-subida": {
    si: ['steamcmd +login "$STEAM_USUARIO" +run_app_build ../scripts/app.vdf +quit', './tools/steamcmd.sh +login "$STEAM_USUARIO" +workshop_build_item item.vdf +quit',
      "steamcmd +runscript subir.txt"],
    no: ["steamcmd +login anonymous +app_update 90 +quit", "ls tools/steamcmd"],
  },
  fastlane: {
    si: ["bundle exec fastlane beta", "fastlane deliver --ipa App.ipa --submit_for_review", "./bin/fastlane ios beta", "fastlane --env prod beta"],
    no: ["fastlane lanes", "fastlane deliver download_metadata", "brew install fastlane cocoapods", "fastlane --version"],
  },
  "apple-subida": {
    si: ["xcrun altool --upload-app -f Juego.ipa -t ios", "xcrun notarytool submit Juego.zip --keychain-profile juego --wait", "/usr/bin/xcrun altool --upload-app -f Juego.ipa",
      "/Applications/Xcode.app/Contents/Developer/usr/bin/altool --upload-package Juego.ipa"],
    no: ["xcrun altool --validate-app -f Juego.ipa -t ios", "xcrun notarytool history --keychain-profile juego", "xcrun simctl list devices"],
  },
  "gh-pages": {
    si: ["npx gh-pages -d dist", "git subtree push --prefix dist origin gh-pages", "./node_modules/.bin/gh-pages -d dist", "npx --yes gh-pages@6 --dist=dist",
      "git -C web push origin main:gh-pages", "node -e \"require('gh-pages').publish('dist')\""],
    no: ["npm install gh-pages --save-dev", "npm i gh-pages -D", "git checkout gh-pages", "npx gh-pages -d dist --no-push"],
  },
  "git-push": {
    si: ["git push", "git push origin main", "git -C juego push", "cd juego && git push -u origin main", 'bash -c "git add . && git push"', "/usr/bin/git push", "git push --tags",
      "git -c user.name=ana push origin v1", "git push --dry-run && git push", "git push # --dry-run", "git subtree push --prefix web origin publico"],
    no: ["git push --dry-run", "git -C juego push origin main --dry-run", "git push -n", "git stash push", "git pull", 'git commit -m "explica git push"', "git log --grep push"],
  },
  "electron-publicar": {
    si: ["npx electron-builder --mac --publish always", "electron-builder -p onTag", "./node_modules/.bin/electron-builder --mac --publish always",
      "cd app && node_modules/.bin/electron-builder --publish=always", "P=always; npx electron-builder --publish $P", "npm run build -- --publish always",
      "electron-builder --publish never --publish always", "npx electron-forge publish"],
    no: ["npx electron-builder --mac --publish never", "npx electron-builder --dir", "electron-builder --publish never", "./node_modules/.bin/electron-builder --mac --publish=never",
      "npm run build -- --publish never", "npm i -D electron-builder"],
  },
  cloudflare: {
    si: ["npx wrangler pages deploy dist --project-name mi-juego", "npx wrangler@4 deploy", "npx wrangler --config w.toml deploy", "node_modules/.bin/wrangler deploy",
      "npx wrangler r2 object put juegos/isla.zip --file isla.zip"],
    no: ["npx wrangler pages deployment list", "npx wrangler deploy --dry-run --outdir salida", "npx wrangler pages dev salida"],
  },
  "otros-hosting": {
    si: ["npx firebase deploy", "npx surge salida/web mi-juego.surge.sh", "surge salida/web"],
    no: ["npx surge list", 'echo "el error surge al cargar"', "npx firebase emulators:start"],
  },
  "github-publico": {
    si: ["gh repo create juego --public --source . --push", "gh repo edit a/b --visibility public", "gh gist create a.html --public", "gh workflow run deploy.yml", "/opt/homebrew/bin/gh pr create --fill",
      "gh api -X POST repos/a/b/pages", "gh api repos/a/b/releases -f tag_name=v1", 'bash -c "gh repo create juego --public"'],
    no: ["gh repo view", "gh auth status", "gh pr list", "gh api repos/a/b/pages", "gh api -X GET search/issues -f q=isla", "gh run list", 'git commit -m "gh repo create"'],
  },
  "hosting-por-paquete": {
    si: ["npx netlify-cli deploy --prod", "npx netlify-cli@17 deploy", "ntl deploy --prod", "npm --prefix paquete publish"],
    no: ["npx netlify-cli dev", "npm i -D netlify-cli", "npm run build", "npm --prefix paquete test"],
  },
  "subir-archivos": {
    si: ["curl -T salida/web.zip https://transfer.sh/web.zip", "curl -F file=@salida/web.zip https://0x0.st", "scp -r salida/web ana@servidor.com:/var/www", "rsync -av salida/web/ servidor:/var/www",
      "aws s3 sync salida/web s3://mi-juego --acl public-read", "cd salida && rsync -a web/ ana@servidor.com:juego && ls"],
    no: ["rsync -a juego/ copia/", "rsync -an salida/ servidor:/var/www", "rsync -a --dry-run salida/ servidor:/var/www", "scp ana@servidor.com:/tmp/a.png .", "curl -F a=@b.png http://localhost:8080/x", "curl -o three.js https://cdn.jsdelivr.net/npm/three",
      "aws s3 cp s3://mi-juego/a.zip ."],
  },
  "publicar-por-ruta": {
    si: ["./node_modules/.bin/vercel --prod", "./node_modules/.bin/vercel", "node_modules/.bin/netlify deploy", "/opt/homebrew/bin/gh release create v1", "/usr/local/bin/npm publish"],
    no: ["./node_modules/.bin/vercel dev", "/opt/homebrew/bin/gh release list", "ls node_modules/vercel/dist", "/usr/local/bin/npm install"],
  },
  "paquete-por-archivo": {
    si: ["node node_modules/electron-builder/cli.js --publish always", "node node_modules/gh-pages/bin/gh-pages.js -d dist"],
    no: ["node node_modules/electron-builder/cli.js --publish never", "rm -rf node_modules/gh-pages"],
  },
  "script-de-publicar": {
    si: ["npm run deploy", "pnpm run release", "yarn deploy", "npm --prefix juego run deploy", "npm run deploy:web", "npm run web:publicar", "node --run deploy", 'bash -c "cd web && npm run deploy"',
      "node scripts/publicar.mjs", "cd web && ./deploy.sh", "bash subir.sh", "node subir-a-itch.mjs"],
    no: ["node pruebas/subir-escalera.mjs", "node tests/publicar.test.mjs", "npm run release-notes", "npm run dev", "npm run build", "cat scripts/publicar.mjs", "ls deploy.sh", "npm test", "yarn install", "pnpm install"],
  },
  "nombre-en-variable": {
    si: ["B=butler; $B push dist p/j:html5", 'H="./node_modules/.bin/gh-pages"; "$H" -d dist'],
    no: ["B=salida; ls $B", "NOMBRE=isla node armar.mjs"],
  },
  "tuberia-a-consola": { si: ['echo "vercel --prod" | sh'], no: ['echo "hola" | sh', "ls | wc -l"] },
  "generador-api": {
    si: ["curl -X POST https://api.meshy.ai/openapi/v2/text-to-3d -d @pedido.json", "curl https://openapi.tripo3d.ai/v3/generation --json @pedido.json",
      "U=https://api.meshy.ai/openapi/v2/text-to-3d; curl -XPOST $U", "curl -d@pedido.json https://api.meshy.ai/x", "curl https://api.meshy.ai/x --data-urlencode a=b",
      "curl -H 'X-HTTP-Method-Override: POST' https://api.meshy.ai/x", "curl 'https://api.meshy.ai/x?method=POST'", "curl -T modelo.glb https://api.meshy.ai/x",
      "python3 pedir.py https://api.meshy.ai/x", "wget --post-data='a=b' https://api.elevenlabs.io/v1/music"],
    no: ["curl https://openapi.tripo3d.ai/v3/account/balance", "curl -I https://api.elevenlabs.io"],
  },
  "generador-cli": { si: ['tripo make "jarrón de barro"', "meshy uv-unwrap create --input-task-id abc"], no: ["tripo view @last", "meshy usage tasks list"] },
};
const CASOS_MCP = {
  "generador-mcp": {
    si: ['mcp__meshy__text_to_3d_preview {"prompt":"faro"}', 'mcp__estudio__generate_3d {"model":"auto"}', "mcp__estudio__models3d_rig {}", "mcp__estudio__audio_music_generate {}"],
    no: ["mcp__meshy__get_balance {}", 'mcp__estudio__list_animations {"q":"generate_3d"}', "mcp__estudio__models3d_models_list {}"],
  },
  "artefacto-compartido": {
    si: ['mcp__claude-artifacts__edit_version {"slug":"a","base_version":"3","shared_live":"public","edits":[]}', 'mcp__claude-artifacts__delete_artifact {"slug":"a"}',
      'mcp__claude-artifacts__publish_files {"slug":"a","shared_live":"org","files":[]}'],
    no: ['mcp__claude-artifacts__publish_files {"title":"Mi juego","files":[]}', 'mcp__claude-artifacts__publish_version {"title":"Mi juego","content":"x"}',
      'mcp__claude-artifacts__get_artifact {"slug":"a"}', 'mcp__claude-artifacts__edit_version {"slug":"a","shared_live":"owner","edits":[]}'],
  },
  "mcp-despliegue": {
    si: ["mcp__estudio__deploy_website {}", "mcp__railway__create-deployment {}", "mcp__railway__redeploy {}"],
    no: ["mcp__railway__list-deployments {}", "mcp__railway__get-deployment-diagnosis {}"],
  },
  "pasarela-publica": {
    si: ['mcp__nube__bash {"command":"git push origin main"}', 'mcp__composio__COMPOSIO_REMOTE_BASH_TOOL {"command":"butler push dist p/j:html5"}', 'mcp__composio__COMPOSIO_REMOTE_WORKBENCH {"code":"requests.post(\'https://api.meshy.ai/x\')"}',
      'mcp__escritorio__start_process {"command":"npx electron-builder --publish always"}', 'mcp__nube__sandbox_exec {"command":"npx gh-pages -d dist"}'],
    no: ['mcp__composio__COMPOSIO_REMOTE_BASH_TOOL {"command":"ls -la"}', 'mcp__nube__sandbox_exec {"command":"npx electron-builder --publish never"}'],
  },
  "pasarela-accion": {
    si: ['mcp__composio__COMPOSIO_MULTI_EXECUTE_TOOL {"tools":[{"tool_slug":"MESHY_TEXT_TO_3D"}]}', 'mcp__apify__call-actor {"actor":"x/y"}', 'mcp__zernio__call_tool {"name":"posts_publish_now"}'],
    no: ['mcp__composio__COMPOSIO_MULTI_EXECUTE_TOOL {"tools":[{"tool_slug":"GITHUB_LIST_ISSUES"}]}', 'mcp__zernio__call_tool {"name":"posts_list"}'],
  },
  "mcp-efecto": { si: ["mcp__correo__send_message {}", "mcp__tienda__publish_theme {}"], no: ["mcp__correo__list_messages {}"] },
};

for (const [grupo, aEntrada] of [[CASOS, bash], [CASOS_MCP, mcp]]) {
  for (const [id, { si, no }] of Object.entries(grupo)) {
    test(`pide «sí»: ${id}`, () => {
      for (const c of si) {
        const r = d(aEntrada(c));
        assert.equal(r.decision, "pide", `debía pedir: ${c} → ${r.decision}`);
        assert.equal(r.regla, id, `${c}: la frenó ${r.regla}`);
      }
      for (const c of no) assert.equal(d(aEntrada(c)).decision, "pasa", `debía pasar: ${c}`);
    });
  }
}

test("pide «sí»: escribir un script que gasta en un generador; las notas pasan", () => {
  const codigo = 'await fetch("https://api.meshy.ai/openapi/v2/text-to-3d", { method: "POST" });';
  assert.equal(d(escribe("/p/pedir.mjs", codigo)).regla, "generador-codigo");
  assert.equal(d(escribe("/p/notas.md", codigo)).decision, "pasa");
  assert.equal(d(escribe("/p/juego/nivel.js", "export function crearNivel() {}")).decision, "pasa");
});

const CLAVES = {
  si: ["steamcmd +login persona clave123 +quit", "xcrun altool --validate-app -f a.ipa -t ios -u yo@ejemplo.com -p abcd-efgh", "xcrun notarytool submit a.zip --password abcd-efgh",
    "BUTLER_API_KEY=abc123 butler push dist p/j:html5", 'GH_TOKEN="abc123" npx electron-builder --publish always', "apksigner sign --ks a.jks --ks-pass pass:secreta a.apk",
    "curl -H 'Authorization: Bearer abcdefghijklmnop1234' https://api.meshy.ai/x", "git push https://ana:clave123@github.com/soyenriquerocha/juego", "git remote set-url origin https://ana:clave123@github.com/soyenriquerocha/juego",
    "npm config set //registry.npmjs.org/:_authToken=abc123", "NPM_TOKEN=abc123 npm publish", "npx vercel --prod --token abc123"],
  no: ["steamcmd +login persona +quit", 'steamcmd +login "$STEAM_USUARIO" "$STEAM_CLAVE" +quit', "steamcmd +login persona && ls", "xcrun altool --validate-app -f a.ipa -p @keychain:JUEGO",
    'xcrun altool --validate-app -f a.ipa -p "@env:APPLE_CLAVE"', "keytool -genkey -storepass android -keypass android", "git clone https://github.com/soyenriquerocha/juego", "curl http://localhost:8080/@vite/client", 'npm config set //registry.npmjs.org/:_authToken="$NPM_TOKEN"', 'curl -H "Authorization: Bearer $MESHY_API_KEY" https://api.meshy.ai/x'],
};
test("niega siempre: contraseñas dentro de un comando", () => {
  for (const c of CLAVES.si) assert.equal(d(bash(c)).regla, "clave-en-comando", c);
  for (const c of CLAVES.no) assert.equal(d(bash(c)).decision, "pasa", c);
});

test("niega siempre: scraping y descargadores; las fotos del propio juego pasan", () => {
  for (const c of ["npx playwright screenshot https://www.instagram.com/alguien foto.png", "yt-dlp -x https://www.youtube.com/watch?v=abc", "python3 -m yt_dlp https://youtu.be/abc", "node -e \"require('playwright').chromium.launch().then(b => b.newPage()).then(p => p.goto('https://youtube.com'))\""])
    assert.equal(d(bash(c)).decision, "niega", c);
  for (const c of ['mcp__composio__COMPOSIO_REMOTE_WORKBENCH {"code":"requests.get(\'https://www.tiktok.com/@x\')"}', 'mcp__playwright__browser_navigate {"url":"https://www.instagram.com/x"}', 'mcp__apify__call-actor {"url":"https://www.linkedin.com/in/x"}'])
    assert.equal(d(mcp(c)).decision, "niega", c);
  assert.equal(d(escribe("/p/bajar.mjs", "import { chromium } from 'playwright'; page.goto('https://www.instagram.com/x')")).decision, "niega");
  for (const c of ["npx playwright screenshot http://localhost:4173 pruebas/fotos/titulo.png", "npx playwright install chromium", "npm i -D playwright", "brew install yt-dlp",
    "node skills/probar-juego/scripts/jugar.mjs --juego juego --fotos pruebas/fotos", "'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' --headless --screenshot=a.png http://127.0.0.1:8080"])
    assert.equal(d(bash(c)).decision, "pasa", c);
  assert.equal(d(mcp('mcp__playwright__browser_navigate {"url":"http://localhost:4173"}')).decision, "pasa");
  assert.equal(d(escribe("/p/pruebas/foto.mjs", "import { chromium } from 'playwright'; await page.goto('http://localhost:4173')")).decision, "pasa");
});

test("niega siempre: WebFetch sobre redes sociales; la documentación pasa", () => {
  const web = (url) => d({ tool_name: "WebFetch", tool_input: { url, prompt: "resume" } }).decision;
  for (const u of ["https://www.instagram.com/x", "https://m.youtube.com/watch?v=a", "https://www.google.com/maps/place/x"]) assert.equal(web(u), "niega", u);
  for (const u of ["https://threejs.org/docs/", "https://itch.io/docs/butler/", "https://docs.godotengine.org/en/stable/", "https://support.google.com/googleplay/"]) assert.equal(web(u), "pasa", u);
});

test("el trabajo diario pasa sin preguntas", () => {
  for (const c of ["npm run build", "npm install", "npm ci", "npx cap sync", "npx cap run ios", "npx cap add android", "npx vite build", "electron-builder --publish never", "git status", "git commit -m 'nivel 1'",
    "python3 -m http.server 8080", "node --test tests/", "zip -r salida/isla.zip salida/web", "godot --headless --export-release Web salida/index.html", "xcodebuild -scheme App build",
    "./gradlew assembleDebug", "codesign --sign - salida/Isla.app", "npx serve juego", "du -sh salida"])
    assert.equal(d(bash(c)).decision, "pasa", c);
});

test("genéricas del molde: siguen vivas y mcp-efecto es la única que cambia", (t) => {
  for (const c of ["npx vercel --prod", "npx netlify deploy", "gh release create v1", "npm publish", "npm pub", "ngrok http 4173"]) assert.equal(d(bash(c)).decision, "pide", c);
  const ruta = path.join(RAIZ, "..", "_molde", "scripts", "guardia-reglas.json");
  if (!fs.existsSync(ruta)) { t.skip("no hay _molde junto al repo"); return; }
  const molde = JSON.parse(fs.readFileSync(ruta, "utf8"));
  const propio = JSON.parse(fs.readFileSync(path.join(RAIZ, "scripts", "guardia-reglas.json"), "utf8"));
  const sinEfecto = (l) => l.filter((r) => r.id !== "mcp-efecto");
  assert.deepEqual(sinEfecto(propio.pedir_si.slice(-molde.pedir_si.length)), sinEfecto(molde.pedir_si));
  assert.deepEqual(propio.negar_siempre.slice(-molde.negar_siempre.length), molde.negar_siempre);
});

test("las reglas compilan, tienen id único y motivo", () => {
  assert.deepEqual(REGLAS.errores, []);
  const todas = [...REGLAS.pedir_si, ...REGLAS.negar_siempre];
  assert.equal(new Set(todas.map((r) => r.id)).size, todas.length);
  for (const r of todas) assert.ok(r.motivo.length > 20, r.id);
});

test("sin nadie que conteste: bypassPermissions, dontAsk y corridas no interactivas niegan lo que pide «sí»", () => {
  const sube = bash("butler push dist p/j:html5");
  const privado = mcp('mcp__claude-artifacts__publish_files {"title":"Mi juego","files":[]}');
  for (const permission_mode of ["bypassPermissions", "dontAsk"]) {
    assert.equal(d({ ...sube, permission_mode }).decision, "niega", permission_mode);
    assert.equal(d({ ...privado, permission_mode }).decision, "pasa", permission_mode);
    assert.equal(d({ ...bash("npm run build"), permission_mode }).decision, "pasa", permission_mode);
  }
  for (const permission_mode of ["default", "acceptEdits", "plan"]) assert.equal(d({ ...sube, permission_mode }).decision, "pide", permission_mode);
  assert.equal(d(sube, { ARQ_NO_INTERACTIVO: "1" }).decision, "niega");
  assert.equal(d(sube, { CLAUDE_CODE_ENTRYPOINT: "sdk-cli" }).decision, "niega");
  assert.equal(d(bash("ARQ_SI=1 butler push dist p/j:html5")).decision, "pide", "la variable del sí no salta la pregunta");
});

/** Corre la guardia como hook de verdad: proceso aparte, entrada por stdin. */
function hook(entrada, extra = {}) {
  const env = { ...process.env };
  for (const k of ["CLAUDE_CODE_ENTRYPOINT", "ARQ_NO_INTERACTIVO", "ARQ_GUARDIA_REGLAS"]) delete env[k];
  const r = spawnSync(process.execPath, [GUARDIA], { input: typeof entrada === "string" ? entrada : JSON.stringify(entrada), encoding: "utf8", env: { ...env, ...extra } });
  return { status: r.status, stderr: r.stderr, sale: r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.permissionDecision : null };
}
test("como hook: ask, deny, silencio al pasar, 2 con las llaves y nada con basura", () => {
  assert.deepEqual([hook(bash("butler push d p/j:html5"))].map((r) => [r.status, r.sale]), [[0, "ask"]]);
  assert.equal(hook({ ...bash("butler push d p/j:html5"), permission_mode: "bypassPermissions" }).sale, "deny");
  assert.equal(hook(bash("butler push d p/j:html5"), { ARQ_NO_INTERACTIVO: "1" }).sale, "deny");
  assert.equal(hook(bash("npm run build")).sale, null);
  const llaves = hook({ tool_name: "Read", tool_input: { file_path: "/p/.env" } });
  assert.equal(llaves.status, 2);
  assert.match(llaves.stderr, /No leas el \.env/);
  for (const basura of ["", "null", "[]", "{roto", '"x"']) assert.equal(hook(basura).status, 0, basura);
});

test("la herramienta nativa Artifact no llega a las reglas, y SECURITY.md lo dice", () => {
  assert.equal(d({ tool_name: "Artifact", tool_input: { file_path: "a.html" } }).decision, "pasa");
  const s = fs.readFileSync(path.join(RAIZ, "SECURITY.md"), "utf8");
  assert.match(s.slice(s.indexOf("## Qué no protege")), /`Artifact`/);
});

test("un comando larguísimo se decide rápido (un hook que vence no frena nada)", () => {
  const t0 = Date.now();
  for (const c of ["a/".repeat(6000), "butler " + "-x ".repeat(3000), "npm run " + "a:".repeat(3000), "electron-builder " + "--dir x ".repeat(2000), "mkdir -p " + "juego/a.b-c ".repeat(1500)]) d(bash(c));
  assert.ok(Date.now() - t0 < 4000, `tardó ${Date.now() - t0} ms`);
});
