# Cornamusa: el juego de ejemplo

Una isla donde siempre llueve, un faro que nadie se atreve a apagar y una tormenta que sigue a la luz. Se hizo con Game
Architect para probar sus propias fases. Todo sale de código: no hay modelos, imágenes ni audios descargados.

- `mundo/CANON.md`: el mundo y sus reglas. **Cuenta el misterio completo**; juega antes de leerlo.
- `DISENO.md`: qué entra, qué no y con qué medidas.
- `DIVERSION.md`: qué se decide en el juego y qué cuesta. La prueba con personas está vacía porque nadie la ha hecho.
- `juego/`: el juego. `parametros.js` tiene los números que se ajustan jugando.
- `pruebas/partida.mjs`: una partida que gana y una que pierde, para repetirlas solas.
- `pruebas/estrategias.mjs`: cinco formas de jugar. Las cuatro que nunca deciden rinden menos que la que sí.

## Jugarlo
Pídele a Claude «abre el juego de ejemplo» o corre, desde esta carpeta:

```bash
npx --yes http-server juego -c-1 -o
```

Se navega con WASD o las flechas, Espacio prende el farol y E habla y usa. También con mando o con el dedo.

## Qué se probó
Lo jugó un guion de principio a fin, no una persona: gana, pierde, pausa, reinicia y guarda sin errores. Una versión
anterior también abrió como app de Mac, en el simulador de iPhone y en el emulador de Android. Falta lo que
ningún guion contesta: si es divertido, y cómo corre en un teléfono real.
