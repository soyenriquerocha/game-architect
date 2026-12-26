# Cambios

Todo cambio que notes va aquí, en español y en palabras simples. Formato:
[Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/), versiones [semver](https://semver.org/lang/es/).

## [1.0.0] · 2026-12-25

### Agregado
- `empezar`: te entrevista en tres mensajes cortos, empezando por lo que el jugador hace con las manos, y crea la carpeta
  de tu juego. Primero te enseña el plan y escribe solo con tu «sí».
- `mundo`: inventa contigo el lugar, sus reglas, grupos y nombres, y los guarda para que no cambien solos.
- `palabras-exactas`: cambia «épico» o «realista» por palabras concretas, con lo que se va a ver, su costo y con qué
  chocan.
- `plan-del-juego`: recorta el tamaño y escribe el diseño y la lista de tareas, cada una con su prueba.
- `diversion`: antes de construir, escribe contigo qué emoción busca el juego, qué decide el jugador y por qué jugaría otra
  vez. Encuentra la opción que gana siempre, pone a jugar a robots que no deciden y no deja decorar hasta que las cajas
  grises den ganas de repetir.
- `construir-fase`: hace la siguiente tarea, la prueba, te la enseña y espera tu «sí». Trae un motor 3D propio sobre
  three.js y un juego pequeño que ya se juega.
- `escena`, `sensacion`, `reglas-y-niveles`, `historia-y-misiones`, `modelos-y-texturas` y `sonido`: las partes del
  juego, cada una con sus reglas.
- La ficha de arte dice con qué palabras se hace cada superficie. La fase 4 no cierra sin ella y la 8 no cierra hasta que
  el juego las use. El motor trae piedra, pintura gastada y estela listas (`acabados.js`).
- `probar-juego` y `corregir`: juegan solos, toman fotos, miden, revisan accesibilidad y arreglan una cosa a la vez.
- `empacar`: prepara el juego para artefacto, web, escritorio o celular, sin subirlo.
- `godot`: traslada el juego por partes a Godot 4.
- `evolucionar` y `exportar`: aprenden de lo que funcionó y copian las skills a tu proyecto.
- Subagentes `probador`, `director-de-arte` y `revisor`: miran y opinan, no cambian el juego.
- La guardia: pide tu aprobación antes de subir el juego, gastar créditos o cambiar un artefacto ya compartido por
  conector; niega contraseñas en comandos, descargadores y scraping; y se niega a todo lo que pide «sí» si Claude corre
  sin supervisión.
- `ejemplos/isla-cornamusa`: un juego completo hecho con este motor, con su ficha de arte, sus palabras por superficie y sus
  decisiones.
- `scripts/hacer-zip.mjs`: arma un ZIP para subir a claude.ai como una sola skill.
