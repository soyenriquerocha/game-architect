---
paths:
  - "juego/**"
  - "pruebas/**"
---

# Reglas para `juego/` y `pruebas/`

Se cargan cuando tocas el juego. Las ocho reglas del motor están en `CLAUDE.md`; aquí va cómo se trabaja.

## Antes de cambiar
- Lee el archivo que vas a tocar y la tarea en curso de `tareas.json`. Si el cambio no cabe en esa tarea, dilo.
- Un número que se ajusta jugando va en `juego/parametros.js`, con un comentario que diga qué se siente al subirlo.
- `juego/motor/` es la base común. Se cambia solo si el problema está ahí, y se dice.

## Al cambiar
- Un archivo por tema. Si pasa de 400 líneas (criterio nuestro), propón partirlo antes de seguir.
- Lo nuevo que deba probarse sale en `estado()`: posición, marcador, `metas` pendientes y `resultado` (null, `gana` o
  `pierde`).
- Una capa nueva se apaga con su interruptor y el juego sigue siendo jugable sin ella.
- Nada de archivos de otros sitios sin su renglón en `recursos/REGISTRO.md`.

## Después de cambiar
- Corre la prueba de la tarea. Si cambiaste reglas, controles o el lugar, corre también la partida completa.
- Si cambió lo que hay que hacer para ganar, `pruebas/partida.mjs` cambia en el mismo turno. No se afloja la prueba para
  que pase: si el juego ya no se puede ganar, eso es la falla.
- Un cambio que se ve lleva foto antes y después, desde la misma cámara, en `pruebas/fotos/`.
