---
paths:
  - "juego/**"
  - "pruebas/**"
---

# Esto es una escena para ver, no un juego

- Nadie gana ni pierde: `estado().resultado` se queda en null. Al hacer el lugar en la fase 4 se quitan de `juego/` el
  reloj, el marcador, las tres luces de ejemplo y la pantalla de fin.
- El peso va en la fase 4 (escena) y la 8 (capas finas). La 5 es la cámara: cómo se mueve la mirada con ratón, dedo y
  teclado. Las fases 6 y 7 no existen aquí. No agregues puntos, vidas ni misiones.
- El trabajo está en la composición: una cosa importante, algo que la acompaña y un fondo que da tamaño.
- La escena se mueve aunque nadie toque nada, y se ve bien quieta para quien pidió menos movimiento.
- `pruebas/partida.mjs` deja de jugar: pon `gana: null` y `pierde: null`, y deja `fotos`, una por punto de vista.
- Hay dos compuertas: la persona elige la dirección visual al cerrar la fase 4 y, al cerrar la 8, mira la escena
  terminada dos minutos en su pantalla y dice qué le llamó la atención primero.
