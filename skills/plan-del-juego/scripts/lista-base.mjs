// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// lista-base.mjs: la lista de tareas con la que nace un juego. La usa tareas.mjs con --nuevo; no se ejecuta sola.
// Es un punto de partida completo y válido: Claude cambia títulos y criterios por los del juego de la persona.

// ${CLAUDE_PLUGIN_ROOT} se guarda tal cual y lo resuelve tareas.mjs al correr. Así la lista sigue sirviendo cuando el
// plugin se actualiza y cambia de carpeta, o cuando las skills se exportan a .claude/skills/.
const guion = (skill, archivo) => `node "\${CLAUDE_PLUGIN_ROOT}/skills/${skill}/scripts/${archivo}"`;
const TAREAS = guion("plan-del-juego", "tareas.mjs");
const JUGAR = `${guion("probar-juego", "jugar.mjs")} --juego juego`;
// Antes de la fase 6 todavía no hay reglas: se prueba que abra, responda y no junte basura, no que se gane.
const VIVO = `${JUGAR} --solo abre,consola,semilla,controles,azar,reinicio`;
const PARTIDA = `${JUGAR} --guion pruebas/partida.mjs --fotos pruebas/fotos`;
const DIVERSION = guion("diversion", "revisar-diversion.mjs"); // por qué alguien jugaría y qué decide
const GODOT = `${guion("godot", "revisar-godot.mjs")} --proyecto juego-godot`;

export const DESTINOS = ["artefacto", "web", "escritorio", "celular", "godot"];
export const TAMANOS = ["XS", "S"];
export const TIPOS = ["juego", "escena"];

/** Devuelve el objeto completo de tareas.json. Las tareas salen en orden de construcción. */
export function crearLista({ juego, destino, tamano, tipo = "juego" }) {
  const escena = tipo === "escena", enGodot = destino === "godot", grande = tamano === "S";
  // Desde la fase 7 un proyecto de Godot se prueba en Godot; hasta la 6 se prueba en el navegador, que es más rápido.
  const tarde = enGodot ? [GODOT] : [PARTIDA];
  const FICHA = `${guion("escena", "revisar-ficha.mjs")} --destino ${destino}`; // huecos y palabras de arte/FICHA.md
  const tareas = [], cuenta = {};
  let anterior = null;
  /** Agrega una tarea. Si no dice de qué depende, depende de la anterior. Devuelve su id. */
  const t = (fase, titulo, criterio, prueba = [], { persona = false, tras = null } = {}) => {
    cuenta[fase] = (cuenta[fase] ?? 0) + 1;
    const id = `F${fase}-${String(cuenta[fase]).padStart(2, "0")}`;
    tareas.push({ id, fase, titulo, depende: tras ?? (anterior ? [anterior] : []), criterio, prueba, persona, evidencia: "", estado: "pendiente" });
    anterior = id;
    return id;
  };

  // 1 Idea · 2 Mundo · 3 Plan
  t(1, escena ? "Escribir qué se mira, qué cambia y qué se siente" : "Escribir la frase del juego, cómo se gana y cómo se pierde",
    [escena ? "DISENO.md dice qué puede hacer quien mira, qué cambia solo y una emoción principal" : "DISENO.md trae la frase «tú haces, luego, para poder», una victoria, una derrota y una emoción principal", "La persona leyó la frase y dijo «sí»"],
    [`${TAREAS} --diseno DISENO.md --parte idea${escena ? " --tipo escena" : ""}`]);
  t(2, escena ? "Escribir el lugar en mundo/CANON.md" : "Escribir el lugar y sus reglas en mundo/CANON.md",
    ["El canon separa lo fijo, el rumor y lo abierto", "Cada cosa fija dice en qué se ve o en qué se juega"],
    [`${guion("mundo", "revisar-canon.mjs")} --canon mundo/CANON.md${escena ? " --tipo escena" : ""}`]);
  t(3, "Completar DISENO.md y separar lo indispensable de lo que va después",
    ["Cada elemento lleva «sin esto no hay juego» o «después»", "La lista para el próximo juego existe, aunque esté corta"],
    [`${TAREAS} --diseno DISENO.md${escena ? " --tipo escena" : ""}`]);
  t(3, escena ? "Escribir por qué alguien se quedaría mirando" : "Escribir qué decide el jugador y por qué jugaría otra vez",
    [escena ? "DIVERSION.md dice qué emoción busca, qué la provoca y dos cosas que no se ven al entrar" : "DIVERSION.md trae la emoción con la regla que la provoca y tres decisiones; en cada una, ninguna opción conviene siempre",
      "La persona leyó dónde se puede aburrir alguien y dijo «sí»"],
    [`${DIVERSION}${escena ? " --tipo escena" : ""}`]);
  t(3, "Adaptar esta lista a las palabras del juego",
    ["Cada criterio nombra cosas de este juego y no del ejemplo", "La persona vio la lista resumida por fases y dijo «sí»"],
    [`${TAREAS} --archivo tareas.json --revisar`]);
  if (["escritorio", "celular", "godot"].includes(destino)) t(3, "Saber qué le falta a la computadora para empacar",
    ["Hay una lista de programas que faltan, con su tamaño y para qué sirven", "La persona decidió si los instala ahora o al final"]);

  // 4 Escena
  t(4, "Abrir el juego de arranque en esta computadora",
    ["La página abre sin errores en la consola y llega a la pantalla de título", "La misma semilla da el mismo estado dos veces"], [VIVO]);
  t(4, escena ? "Hacer el lugar en versión plana y quitar las reglas del ejemplo" : "Hacer el primer lugar en versión plana",
    ["Desde el inicio se reconoce el lugar por su silueta, con todas las capas apagadas (tecla 0)", escena ? "Ya no hay reloj, marcador, luces de ejemplo ni pantalla de final" : "La meta o el punto principal se ve sin mover la cámara más de una vuelta"], [VIVO]);
  if (escena && grande) t(4, "Acomodar los otros dos puntos de vista",
    ["Cada punto tiene una silueta propia y algo distinto que mirar, todavía en versión plana"], [VIVO]);
  t(4, escena ? "Compuerta 1: la persona elige la dirección visual" : "Enseñar dos o tres direcciones visuales y elegir una",
    ["Hay una foto por dirección en pruebas/fotos/, tomada desde el mismo punto", "arte/FICHA.md guarda la elegida y tres cosas prohibidas",
      "La ficha no tiene huecos y dice, superficie por superficie, qué palabras exactas se usan y qué se debe ver"], [VIVO, FICHA], { persona: escena });

  // 5 Movimiento
  t(5, escena ? "Mover la mirada: paseo o cámara" : "Mover al personaje en un cuarto de cajas grises",
    [escena ? "Quien mira llega de un extremo al otro sin meterse en el suelo ni en un objeto" : "Arranca, frena, da la vuelta y hace la acción principal, con una respuesta visible en cada una", "Los números viven en juego/parametros.js"], [VIVO]);
  if (!escena) t(5, "Medir hasta dónde llega el jugador",
    ["Hay una sala de medidas con huecos y alturas crecientes", "DISENO.md anota el hueco y la altura máximos que sí se logran"], [VIVO]);
  t(5, "Ajustar la cámara y los controles",
    ["El personaje o el centro de la escena nunca queda tapado durante 30 segundos de recorrido", "Se puede jugar solo con teclado y solo con el dedo"], [VIVO, `${JUGAR} --solo abre,controles,fotos --tamano 390x844 --fotos pruebas/fotos`]);
  if (escena) t(5, "Escribir el recorrido de prueba",
    ["pruebas/partida.mjs dice gana: null y pierde: null, y toma una foto en cada punto de vista"], [PARTIDA]);

  if (!escena) {
    // 6 Reglas
    t(6, "Ganar", ["Al cumplir la meta aparece la pantalla de final y estado().resultado vale 'gana'"], [`${JUGAR} --solo consola,semilla,gana,otra`]);
    t(6, "Perder y volver a empezar",
      ["Al fallar, estado().resultado vale 'pierde' y se entiende por qué", "Empezar de nuevo deja todo como al principio, diez veces seguidas"], [`${JUGAR} --solo consola,pierde,otra,reinicio`]);
    t(6, "Escribir la partida de prueba",
      ["pruebas/partida.mjs gana una partida y pierde otra jugando con entradas, sin tocar el estado por dentro"], [PARTIDA]);
    t(6, "Comprobar que decidir sirve",
      ["pruebas/estrategias.mjs trae una forma de jugar que nunca decide por cada decisión de DIVERSION.md, y otra que sí decide", "A la que decide le va mejor"], [`${guion("diversion", "estrategias.mjs")} --juego juego`]);
    t(6, "Compuerta 1: la persona juega dos minutos en cajas grises",
      ["La persona dijo dónde se aburrió, qué repetiría y si perdió por su culpa", "DIVERSION.md guarda si pidió otra partida sin que se lo pidieran y el veredicto es «sigue»", "La persona dijo «sí» a seguir"], [PARTIDA, `${DIVERSION} --gris`], { persona: true });
  }

  // 7 Contenido (en una escena, el traslado a Godot abre la fase 8: no hay niveles)
  if (enGodot) t(escena ? 8 : 7, "Pasar a Godot lo que ya se aprobó",
    [escena ? "El proyecto juego-godot/ abre y se recorre desde los mismos puntos de vista" : "El proyecto juego-godot/ abre, se mueve, se gana y se pierde con los mismos números de juego/parametros.js"], [GODOT]);
  let base8 = null;
  if (!escena) {
    t(7, "Terminar un solo nivel con calidad final",
      ["Ese tramo ya tiene forma, color, luz, sonido y respuesta; nada quedó en caja gris"], tarde);
    base8 = [t(7, "Compuerta 2: la persona juega el nivel terminado",
      ["La persona dijo si así quiere que se vea todo y qué cambiaría primero", "La persona dijo «sí» a producir el resto"], tarde, { persona: true })];
    if (grande) {
      t(7, "Hacer el segundo nivel: el mismo verbo en una situación nueva", ["Pide usar la acción principal de una forma que el primero no pedía", "La partida de prueba lo termina"], tarde);
      t(7, "Hacer el tercer nivel: el pico de dificultad", ["Combina las dos situaciones anteriores y tiene un final distinto", "La partida de prueba lo termina"], tarde);
      t(7, "Poner la historia dentro del juego", ["Cada pista o diálogo se encuentra jugando y ninguna deja la partida sin salida"], [`${guion("historia-y-misiones", "revisar-historia.mjs")} --historia juego/historia.js`]);
    } else t(7, "Agregar una variación del reto", ["En la segunda mitad de la partida pasa algo que en la primera no pasaba"], tarde);
  }

  // 8 Capas finas: una por tarea, para poder comparar antes y después
  if (escena) {
    t(8, "Hacer que la escena cambie sola", ["En dos minutos cambian al menos dos cosas (luz, clima, ruta de algo) y el ciclo vuelve a empezar sin corte"], tarde);
    t(8, "Dar una respuesta a quien toca o se acerca", ["Al menos una acción de quien mira cambia algo visible en menos de medio segundo"], tarde);
  }
  const finas = [];
  for (const [titulo, criterio] of [
    ["Capa fina 1: la luz y el aire", "Con la capa apagada y prendida, dos fotos del mismo punto se distinguen a simple vista"],
    ["Capa fina 2: el material o el agua que más se mira", "La foto de después cumple la ficha de arte y la partida de prueba sigue saliendo igual"],
    ...(grande ? [[escena ? "Capa fina 3: partículas del lugar" : "Capa fina 3: partículas y respuesta al golpe", escena ? "Las partículas dicen algo del lugar (viento, polvo, lluvia) y se pueden apagar" : "Cada partícula informa algo que acaba de pasar y se puede apagar"]] : []),
  ]) finas.push(t(8, titulo, [criterio, "Es una capa con interruptor y su costo está anotado"], tarde, { tras: base8 }));
  t(8, "Construir todas las palabras de la ficha y compararlas en fotos",
    ["Cada superficie de arte/FICHA.md tiene su capa en el juego, y en la foto se ve lo que promete la columna «Qué debes ver»", "El director de arte comparó las fotos con la ficha y contestó COINCIDE CON LA FICHA"],
    [enGodot ? FICHA : `${FICHA} --juego juego`], { tras: finas });
  if (escena) t(8, "Compuerta 2: la persona mira la escena terminada",
    ["La persona la miró dos minutos y dijo qué le llamó la atención primero y qué cambiaría", "La persona dijo «sí» a cerrar"], tarde, { persona: true });

  // 9 Cierre
  t(9, "Poner sonido y ambiente", ["Nada suena antes del primer clic; hay volumen de música, ambiente y efectos"], tarde);
  t(9, "Cerrar pantallas, pausa, ajustes y guardado", [`Título, pausa${escena ? "" : ", final"} y ajustes se alcanzan sin ratón`, "Si el navegador no deja guardar, el juego arranca igual"], tarde);
  if (!enGodot) t(9, "Revisar destellos, contraste, letra y botones", ["La revisión de accesibilidad no deja bloqueos", `Se ${escena ? "recorre" : "juega"} completo en 390×844`], [`${guion("probar-juego", "accesible.mjs")} --juego juego`]);
  t(9, "Escribir créditos y licencias", ["Todo archivo que no se hizo con código está en recursos/REGISTRO.md con su licencia"], [`${guion("modelos-y-texturas", "registro.mjs")} --juego ${enGodot ? "juego-godot" : "juego"} --registro recursos/REGISTRO.md`]);

  // 10 Entrega
  t(10, `Medir y repetir ${escena ? "el recorrido completo" : "la partida completa"}`, ["La prueba completa pasa y la medición quedó anotada con el nombre del equipo"], enGodot ? [GODOT] : [PARTIDA, `${guion("probar-juego", "medir.mjs")} --juego juego${destino === "celular" ? " --destino celular" : ""}`]);
  t(10, "Empacar para el destino", ["Existe el paquete en salida/ y nada se subió a ningún lado"], enGodot ? [GODOT] : [`${guion("empacar", "empacar.mjs")} --juego juego --destino ${destino} --salida salida`]);
  // Una escena solo tiene dos compuertas; en un juego, además, la persona abre el paquete antes de darlo por entregado.
  if (!escena) t(10, "Compuerta final: la persona abre el paquete y juega", ["La persona lo abrió como lo abriría un amigo y llegó al final", "Se le dijo qué no se probó en este equipo"], enGodot ? [GODOT] : [PARTIDA], { persona: true });

  return { version: 1, juego, tipo, destino, tamano, tareas };
}
