# Seguridad

## Cómo reportar un problema
Si encuentras una falla de seguridad (por ejemplo, una forma de que Claude suba tu juego o gaste tus créditos sin tu
«sí», o de que lea tu `.env`), **no abras un issue público**. Usa el reporte privado de GitHub:
pestaña **Security → Report a vulnerability** en
[github.com/soyenriquerocha/game-architect](https://github.com/soyenriquerocha/game-architect/security/advisories/new).

Incluye qué escribiste, qué pasó y qué esperabas. Nunca mandes llaves reales: si una se filtró, cámbiala primero en su
servicio. Te respondo en cuanto pueda y te aviso cuando salga el arreglo.

## Qué protege la guardia
La guardia (`scripts/guardia.mjs`) es un hook (un programa que corre antes de cada acción de Claude) que viene con el
plugin y viaja en la carpeta de tu juego. Hace esto:

- **Deja pasar** lo que no sale de tu computadora: construir, abrir el juego en `localhost`, tomarle fotos con un
  navegador automático, empacarlo y crear o cambiar un artefacto privado por conector.
- **Pide tu aprobación** antes de:
  - subir a itch.io (`butler push`; el ensayo con `--dry-run` y `push-preview` pasan), a Steam (`steamcmd` con una
    compilación o un guion), a Apple (`altool --upload-…`, `notarytool submit`) o correr una lane de `fastlane`;
  - `git push` (salvo con `--dry-run`): con GitHub Pages o una automatización, subir el código puede publicar tu juego;
  - publicar en internet: rama `gh-pages`, Cloudflare, Firebase, Surge, Vercel, Netlify, Railway, Fly, npm, Docker y
    túneles;
  - crear o cambiar algo en GitHub con `gh`: repos, releases, gists, pull requests, automatizaciones o su API;
  - mandar archivos a otro servidor con `scp`, `rsync`, `aws s3` o `curl` (`-T`, `-F archivo=@…`);
  - `electron-builder` con `--publish` distinto de `never`;
  - scripts con nombre de publicar (`npm run deploy`, `node publicar.mjs`, `./subir.sh`);
  - gastar créditos en generadores de modelos, imagen, sonido o música: por su API, su programa, un conector o un
    archivo de código que los llame;
  - cambiar o borrar un artefacto que ya compartiste, si la herramienta es un conector y dice con quién está compartido;
  - conectores que corren comandos en otra computadora o que ejecutan acciones de otros servicios, cuando se ve que
    publican, mandan algo o gastan.

  También reconoce esas herramientas llamadas por su ruta (`./node_modules/.bin/…`), con `npx`, después de un `cd`, dentro
  de `bash -c "…"` o guardadas en una variable. Claude Code te muestra la pregunta y tú decides.
- **Se niega** a todo lo anterior cuando no hay nadie que conteste: en modo `bypassPermissions` o `dontAsk`, o con
  `claude -p` (y con `ARQ_NO_INTERACTIVO=1`).
- **Niega siempre**, aunque digas que sí:
  - contraseñas y llaves escritas dentro de un comando, en las formas que reconoce (Steam, Apple, firma de Android,
    itch.io, GitHub, npm, Vercel, Netlify, Cloudflare y generadores) y las que van dentro de una dirección;
  - descargadores como `yt-dlp` sobre una dirección;
  - automatizar un navegador sobre Instagram, YouTube, LinkedIn o Google Maps, o correr código en otra computadora
    contra esas páginas o TikTok, o pedirlas con WebFetch.
- **Protege tus llaves**: frena lecturas de `.env` y búsquedas amplias que lo incluirían. Para saber si una llave
  existe, Claude usa `guardia.mjs --revisar NOMBRE`, que responde sí o no sin mostrar el valor.

Las reglas exactas están en `scripts/guardia-reglas.json`: primero las de este plugin y al final las de la serie
Architect. Gana la primera que casa.

## Qué no protege
- **La herramienta nativa `Artifact` de Claude Code.** La guardia no revisa lo que se publica con ella, ni siquiera si
  el artefacto ya está compartido. Ahí quien pide permiso es Claude Code, según el modo en que lo corras; en
  `bypassPermissions` puede no preguntar. Las skills piden tu «sí» por escrito antes de cambiar algo compartido, pero
  eso es una instrucción, no un candado.
- Lo que hace un programa por dentro. La guardia lee el comando, no el código: `node armar.mjs` puede subir algo y no se
  ve. Tampoco reconoce un nombre partido o cifrado a propósito, ni un `npm run build` que publique por su cuenta.
- Extraer modelos o código de juegos ajenos: las skills lo prohíben, pero no hay un patrón fiable para frenarlo.
- Subir desde Xcode, Transporter, Steam o el panel web de una tienda.
- Un conector con nombres que la guardia no conoce: si genera o publica con otra palabra, puede pasar. Revisa los
  permisos de cada conector que agregues.
- Lo que apruebas tú: si dices «sí», la acción pasa.
- Las skills copiadas con `exportar` a un proyecto que no creó `empezar`, y la versión en ZIP para claude.ai: ahí no
  corre la guardia.
- Sus propios archivos: no frena que Claude edite `.claude/hooks/` o `.claude/settings.json`. Lo que cuida eso es Claude
  Code, que pregunta antes de tocar `.claude/`. Si ves esa pregunta y no la pediste, di que no.
- Tu cuenta, tu computadora o los servicios que conectes: usa permisos mínimos en cada uno.

## A qué se conecta el plugin
- `cdn.jsdelivr.net`: de ahí baja three.js cada juego que se abre en el navegador, con la versión fija.
- `registry.npmjs.org`: solo al empacar o instalar Playwright, y con tu permiso.

El plugin no manda datos tuyos ni tiene analítica.

## Versiones con soporte
Solo la última versión publicada recibe arreglos de seguridad. Actualiza con
`claude plugin update game-architect@game-architect`.
