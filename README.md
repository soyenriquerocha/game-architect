<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/hero-static.svg">
    <img alt="Game Architect: cuéntale tu idea y constrúyela por fases: mundo, reglas, escenas y un juego que se juega" src="assets/hero.svg" width="100%">
  </picture>
</p>

<p align="center">
  <a href="#inicio-rápido"><img src="https://img.shields.io/badge/Claude_Code-Plugin-06B6D4?style=for-the-badge&logo=claude&logoColor=white&labelColor=0A0A0B" alt="Plugin para Claude Code"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/Licencia-MIT-22C55E?style=for-the-badge&labelColor=0A0A0B" alt="Licencia MIT"></a>
  <a href="README.md"><img src="https://img.shields.io/badge/Idioma-Espa%C3%B1ol-06B6D4?style=for-the-badge&labelColor=0A0A0B" alt="Español"></a>
  <a href="README.en.md"><img src="https://img.shields.io/badge/Lang-English-0A0A0B?style=for-the-badge&labelColor=0A0A0B" alt="English"></a>
</p>

<p align="center"><b>Tienes una idea de juego y cero código: cuéntala, y constrúyela por fases hasta poder jugarla.</b></p>

<p align="center">
Game Architect es un plugin de Claude Code que te entrevista sobre tu idea y construye contigo un videojuego 3D de un
jugador. Primero pregunta qué hace el jugador con las manos, luego inventa el mundo contigo, arma un plan que se puede
terminar y lo construye por partes: escena, movimiento, reglas, niveles, sonido y pruebas. Tú no lees código: juegas,
dices qué se siente mal y das el «sí» para avanzar. Sales con un juego corto que se abre, se juega y se termina, y con
su mundo escrito para seguir creciendo.
</p>

<p align="center">
  <a href="#así-se-ve">Así se ve</a> ·
  <a href="#inicio-rápido">Inicio rápido</a> ·
  <a href="#qué-te-arma">Qué te arma</a> ·
  <a href="#las-diez-fases">Las diez fases</a> ·
  <a href="#a-dónde-puede-llegar-tu-juego">Destinos</a> ·
  <a href="#skills">Skills</a> ·
  <a href="#requisitos">Requisitos</a> ·
  <a href="#cómo-te-cuida">Cómo te cuida</a> ·
  <a href="#preguntas-frecuentes">FAQ</a>
</p>

---

## Así se ve

Un ejemplo de conversación. Todo lo que no sepas lo puedes contestar con «invéntalo tú».

<p align="center"><img src="assets/conversacion.svg" alt="Conversación de ejemplo con Game Architect" width="100%"></p>

<details>
<summary>Ver la conversación como texto</summary>

```text
Tú        Quiero hacer un juego de un barco que llega a una isla en plena
          tormenta. No sé programar.

Claude    Son tres mensajes cortos y luego te enseño el plan.
          1. ¿Qué hace el jugador casi todo el tiempo? Yo pondría «navegar
             entre olas», porque es lo que más se siente en tu idea.
          2. ¿Cómo gana y cómo pierde? Yo pondría «prender el faro antes
             de que el barco se hunda»: cabe en cinco minutos.
          3. ¿Qué quieres que sienta? Una sola palabra.

Tú        Navegar, sí. Lo del faro me gusta. Que sienta alivio. Lo demás
          invéntalo tú.

          ...

Claude    Tu juego: «El último faro». Navegas con olas que empujan,
          esquivas rocas, juntas tres pistas y prendes el faro. Una isla,
          una tormenta, un final. Se abre con un enlace en el navegador.
          Dejé para después: otros barcos, tienda y más islas.
          Voy a crear la carpeta de tu juego aquí. ¿Lo hago así?

Tú        Sí.

Claude    Listo: quedó la carpeta con el plan y el mundo por escrito.
          Empezamos por la escena, con dos o tres aspectos para que
          elijas. Después viene el barco en cajas grises: antes de
          ponerlo bonito, lo vas a manejar tú dos minutos.
```

</details>

## Inicio rápido

En tu terminal:

```bash
claude plugin marketplace add soyenriquerocha/game-architect
claude plugin install game-architect@game-architect
```

O dentro de Claude Code: `/plugin marketplace add soyenriquerocha/game-architect` y luego `/plugin install game-architect@game-architect`.

Después abre **una carpeta nueva para tu juego** en Claude Code y escribe `/game-architect:empezar`, o dilo en palabras
normales: «quiero hacer un juego de un barco en una tormenta». Al volver otro día, di «sigue con el juego».

<p align="center"><img src="assets/como-funciona.svg" alt="Cómo funciona Game Architect en 5 pasos: entrevista, plan, tu sí, tu agente y mejora semanal" width="100%"></p>

## Qué te arma

Todo queda en tu proyecto, nunca dentro del plugin:

<p align="center"><img src="assets/tu-agente.svg" alt="La carpeta que arma Game Architect en tu proyecto" width="100%"></p>

<details>
<summary>Ver el árbol como texto</summary>

```
CLAUDE.md                             qué es tu juego, cómo se trabaja en él y qué skill usar cuándo
.claude/agents/probador.md            juega partidas completas y dice qué falla; no cambia nada
.claude/agents/director-de-arte.md    mira las fotos del juego y da cinco arreglos como máximo
.claude/rules/                        reglas cortas para el motor, la escena, el mundo y lo que se publica
.claude/hooks/                        la guardia, que viaja con tu juego aunque no esté el plugin
.claude/settings.json                 permisos sanos: nada de saltarse permisos, .env bloqueado
DISENO.md                             qué es el juego, sus reglas, su tamaño y lo que quedó para después
tareas.json                           la lista de construcción: cada tarea con la prueba que la da por hecha
mundo/CANON.md                        lo que es verdad en tu mundo, lo que es rumor y lo que sigue abierto
arte/FICHA.md                         cómo se ve: colores, luz, formas y cámara
recursos/REGISTRO.md                  de dónde salió cada archivo ajeno y con qué licencia
juego/                                tu juego, en archivos cortos que puedes abrir en el navegador
pruebas/                              una partida que se juega sola y las fotos de cada avance
salida/                               los paquetes listos para compartir
memoria/                              cómo te gusta que te hablen, lo que probaste y lo que aprendiste
ESTADO.md                             en qué fase vas, qué se hizo y qué sigue
```

</details>

- **`juego/`** es el juego de verdad. Usa [three.js](https://threejs.org), una biblioteca libre para dibujar en 3D en
  el navegador, y un motor propio con agua, terreno, clima, partículas, cámara y sonido generado.
- **`mundo/CANON.md`** guarda tu historia para que Claude no la cambie a media construcción.
- **`tareas.json`** no se marca a mano: una tarea queda hecha solo cuando su prueba sale bien.

## Las diez fases

| Fase | Con qué sales | Tú qué haces |
|---|---|---|
| 1. Idea | Una frase: qué hace el jugador, cómo gana, cómo pierde y qué siente | Contestas o dices «invéntalo tú» |
| 2. Mundo | Un lugar, un poder, dos grupos y tres reglas por escrito | Quitas y cambias lo que no te guste |
| 3. Plan | El diseño, el aspecto y la lista de tareas, recortados para poder terminar | Dices «sí» al tamaño |
| 4. Escena | El lugar en versión sencilla, con dos o tres aspectos distintos | Eliges uno |
| 5. Movimiento | El personaje o el barco en cajas grises, con el control afinado | Dices si se siente pesado, lento o resbaloso |
| 6. Reglas | Ganar, perder y volver a empezar | **Juegas dos minutos** y das el «sí» |
| 7. Contenido | Un nivel terminado y luego el resto | **Juegas el primero** y das el «sí» |
| 8. Capas finas | Lluvia, brillos y detalles, uno por uno, con foto antes y después | Dices cuáles se quedan |
| 9. Cierre | Sonido, pantallas, accesibilidad y créditos | Pruebas los ajustes |
| 10. Entrega | Una partida completa revisada y el juego empacado | Decides dónde compartirlo |

Si prefieres no revisar cada paso, di «termínalo tú»: sigue solo hasta la siguiente compuerta donde toca jugar. Esa
frase nunca incluye publicar ni gastar.

## A dónde puede llegar tu juego

| Destino | Cómo se comparte | Lo que hace falta de tu lado |
|---|---|---|
| Artefacto de Claude | Una página privada en tu cuenta; tú decides si pasas el enlace | Tu cuenta de Claude; publicarlo desde Claude Code pide un plan de pago |
| Página web | Una carpeta o un ZIP para itch.io u otro sitio | Tu cuenta en ese sitio y tu «sí» para subirlo |
| App de escritorio | Un programa que se abre con doble clic | Instalar herramientas gratis; vender en Steam pide cuenta y pago aparte |
| App de celular | Un proyecto para iPhone o Android | Xcode o Android Studio; las tiendas piden cuenta de desarrollador |
| Godot | Un proyecto para seguir creciendo en [Godot 4](https://godotengine.org), un motor de juegos libre | Instalar Godot |

Empieza por el artefacto o la web. Los otros destinos se agregan después sin rehacer el juego, salvo Godot, que se
traslada por partes.

### Qué se probó y qué no

| Destino | Se comprobó | No se ha probado |
|---|---|---|
| Artefacto | Publicación privada y qué deja usar el navegador ahí dentro | La app móvil de Claude |
| Página web | En la computadora y en tamaño de celular | Un teléfono real |
| Escritorio | En una Mac, con firma local | Windows, Linux, la revisión de Apple y Steam |
| Celular | Simulador de iPhone y emulador de Android | Aparatos reales y tiendas |
| Godot | Correr, tomar fotos y exportar en una Mac | Firma y tiendas |

### El juego de ejemplo

![Cuatro momentos de Cornamusa: una lancha entre boyas rojas, una balsa bajo la lluvia, el farol prendido en la tormenta y la bahía con el faro](assets/ejemplo-cornamusa.jpg)

**Cornamusa** es una isla donde siempre llueve. Llevas aceite al faro, averiguas por qué la tormenta no se va y te la
llevas mar adentro. Está completo en [`ejemplos/isla-cornamusa/`](ejemplos/isla-cornamusa/LEEME.md), hecho solo con
código, y abre en los cuatro primeros destinos de la tabla. Lo jugó un guion de principio a fin; si es divertido lo
decides tú. El juego está en español.

## Skills

<p align="center"><img src="assets/skills.svg" alt="Las skills de Game Architect: lo que dices y lo que pasa" width="100%"></p>

<details>
<summary>Ver la tabla de skills</summary>

| Lo que dices | Lo que pasa |
|---|---|
| «Quiero hacer un videojuego» | `empezar` te entrevista en tres mensajes y crea la carpeta de tu juego |
| «Inventa el mundo de mi juego» | `mundo` convierte una idea vaga en un lugar con reglas, grupos y nombres; nada entra si no se ve o se juega |
| «Quiero que se vea épico» | `palabras-exactas` cambia esa palabra por términos concretos, con lo que se va a ver y lo que cuesta |
| «Arma el plan de mi juego» | `plan-del-juego` recorta el tamaño y escribe el diseño y la lista de tareas |
| «¿Mi juego es divertido?» | `diversion` busca qué decide el jugador, qué opción gana siempre y dónde se aburre, antes de decorarlo |
| «Sigue con el juego» | `construir-fase` retoma, hace la siguiente tarea, la prueba, te la enseña y espera tu «sí» |
| «Haz la primera escena» | `escena` arma luz, colores y efectos, cada uno con su interruptor |
| «El personaje se siente pesado» | `sensacion` ajusta movimiento, cámara, controles e impacto |
| «Ponle enemigos y niveles» | `reglas-y-niveles` arma ganar, perder, guardar, rivales y niveles |
| «Escribe las misiones» | `historia-y-misiones` escribe misiones, pistas y diálogos, y revisa que nadie se quede atorado |
| «Hazme el personaje» | `modelos-y-texturas` crea personajes y objetos con código, y registra la licencia de lo que traigas |
| «Ponle música y sonidos» | `sonido` genera efectos, ambiente y música, y cuida la mezcla |
| «Prueba mi juego» | `probar-juego` lo juega solo, toma fotos, mide y revisa que se pueda leer y tocar |
| «Se atora en la pared» | `corregir` repite la falla, cambia una sola cosa y compara antes y después |
| «Quiero compartir mi juego» | `empacar` lo prepara para artefacto, web, escritorio o celular, sin subirlo |
| «Pásalo a Godot» | `godot` traslada tu juego por partes a Godot 4 |
| «¿Qué aprendimos de este juego?» | `evolucionar` revisa lo que funcionó y propone cambios a la memoria; aplica con tu «sí» |
| «Quiero usarlo sin el plugin» | `exportar` copia las skills a tu proyecto (`.claude/skills/`) |

</details>

No tienes que aprenderte los nombres: habla normal y Claude elige. Las skills que construyen necesitan la carpeta del
juego; si no existe, te ofrecen crearla.

## Requisitos

- [Claude Code](https://code.claude.com) con tu cuenta de Claude.
- [Node.js](https://nodejs.org) 20 o más nuevo (la versión LTS). Revisa con `node --version`.
- Un navegador reciente y una carpeta para tu juego.
- Internet la primera vez que abres el juego: baja three.js de una dirección pública.
- Opcional: Playwright, un programa que abre tu juego y lo prueba solo. Claude te pide permiso antes de instalarlo; sin
  él, te guía para probar a mano.

### En claude.ai

También hay una versión en un solo ZIP para subir como skill en claude.ai. Se arma desde una copia de este repo:

```bash
node scripts/hacer-zip.mjs
```

El archivo queda en `salida/game-architect.zip`. Súbelo desde la sección de skills de tu cuenta; necesita tener
activada la ejecución de código. Trae las fases, el motor, el vocabulario y el empaque en un solo archivo HTML. No trae
la guardia, los subagentes, Godot ni las apps. Qué planes lo permiten lo decide Anthropic: revísalo en su
[centro de ayuda](https://support.claude.com/en/articles/12512180-use-skills-in-claude).

## Llaves y conectores

> [!WARNING]
> Tus llaves (contraseñas de servicios para programas) van solo en tu archivo `.env`. Nunca las pegues en el chat ni
> las subas a GitHub. Si pegaste una por error, cámbiala hoy en su servicio.

No necesitas ninguna llave ni conector. Personajes, texturas y sonidos se hacen con código. Si quieres traer algo de
afuera:

| De dónde | Para qué | Costo y licencia |
|---|---|---|
| [Poly Haven](https://polyhaven.com), [ambientCG](https://ambientcg.com) y [Kenney](https://kenney.nl) | Texturas, cielos y modelos ya hechos | Gratis; la licencia se anota en `recursos/REGISTRO.md` |
| Un generador de modelos o sonido que ya tengas conectado | Piezas a la medida | Gasta tus créditos: te enseña cantidad y costo, y espera tu «sí» |

## Cómo te cuida

<p align="center"><img src="assets/guardia.svg" alt="Cada acción pasa por la guardia: pasa, te pregunta o se niega" width="100%"></p>

- **Nada se sube sin tu «sí».** itch.io, Steam, Apple, Google Play, GitHub (también un `git push`) y otros sitios pasan por
  la guardia (un programa que revisa cada acción antes de que pase). Te pregunta, y se niega si Claude corre sin supervisión.
- **Tus créditos no se gastan solos.** Generar modelos, música o texturas con un servicio de pago siempre pregunta.
- **Lo que ya compartiste no cambia de sorpresa.** Un artefacto privado se actualiza libre; si ya lo ve otra gente,
  Claude trabaja en una copia y te pide permiso.
- **Contraseñas fuera de los comandos.** La guardia niega las que reconoce: tú inicias sesión en tu terminal.
- **Sin robots en redes sociales ni descargas de música ajena.** Las fotos automáticas son solo de tu propio juego, en tu
  computadora.
- **Mundo original.** Si pides «uno como tal juego», toma la acción, la cámara y el ritmo; nombres, personajes, mapa y
  música son propios. No extrae modelos ni código de otros juegos.
- **Pensado para que más gente pueda jugar.** Los destellos, el contraste, el tamaño de letra y los botones se revisan
  antes de entregar. Un script no reemplaza una revisión médica ni especializada.
- **Tus cosas no se pisan.** Lo que ya existe en `memoria/`, `trabajo/` y `juego/` no se borra al poner al día la carpeta.

La guardia es una red contra accidentes, no una barrera perfecta. Lo que no cubre está en [SECURITY.md](SECURITY.md).

## Qué NO hace

- No promete calidad de un gran estudio, ventas ni jugadores.
- No hace juegos en línea para varios jugadores ni mundos abiertos enormes: recomienda recortar para que termines.
- No publica, no cobra, no llena formularios de tiendas ni gasta por su cuenta.
- No clona juegos ni personajes ajenos.
- No garantiza que un juego sea seguro para personas con epilepsia: baja el riesgo y te lo dice claro.
- No lee ni guarda tus llaves.

No está afiliado a Anthropic, Godot, itch.io, Steam (Valve), Apple ni Google. Es un proyecto independiente.

## Preguntas frecuentes

**¿Cuánto cuesta?**
El plugin es gratis y de código abierto (MIT). Usas tu cuenta de Claude como siempre: un juego toma varias sesiones y
gasta de tu plan. three.js y Godot son gratis. Las tiendas cobran aparte: revisa el costo en la página de cada una.

**¿Necesito saber programar?**
No. Tú decides, juegas y dices qué se siente mal. Claude escribe el código y corre los comandos.

**¿Cuánto tarda?**
Depende de tu idea y de cuántos cambios pidas. Por eso el primer juego se recorta a algo de cinco a diez minutos de
partida. Puedes parar cuando quieras: al volver, «sigue con el juego» retoma donde quedó.

**¿Se ve como un juego de consola?**
No lo prometemos. Puede tener luz, agua, niebla y partículas cuidadas, dentro de lo que un navegador dibuja sin
trabarse. Un estilo sencillo y consistente suele verse mejor que uno realista a medias.

**¿El juego es mío?**
Puedes usarlo y venderlo; la licencia MIT del motor pide conservar su aviso. Los recursos ajenos traen su propia
licencia. En algunos países lo generado con IA puede tener menos protección, así que guarda tus decisiones, bocetos y
textos. Varias tiendas piden declarar el uso de IA, y Claude te prepara un borrador.

**¿Puedo usarlo sin el plugin?**
Sí. Di «quiero usarlo sin el plugin» y `exportar` copia las skills a tu proyecto. Si creaste la carpeta con `empezar`, la
guardia viaja con ella. El juego nunca depende del plugin.

**¿Qué pasa con los juegos para niños?**
Por defecto el juego no pide cuentas, no tiene chat ni anuncios y guarda el avance solo en el aparato. Si lo publicas para
niños, revisa las reglas de tu país y de la tienda: eso no lo decide el plugin.

**Algo no funciona, ¿qué hago?**
Dile a Claude qué hiciste y qué viste, por ejemplo «salto y me quedo trabado en la pared». Si falla el plugin,
actualízalo (`claude plugin update game-architect@game-architect`), cierra y abre Claude Code y vuelve a intentar. Si
sigue, abre un [issue](https://github.com/soyenriquerocha/game-architect/issues) con lo que escribiste y lo que salió
(sin llaves).

## Acerca de

Game Architect es parte de la **serie Architect**: plugins de Claude Code que te entrevistan y arman contigo, desde
agentes para Instagram, YouTube, LinkedIn o TikTok hasta este, que construye juegos. Lo hizo
[Enrique Rocha](https://www.tododeia.com) (@soyenriquerocha) para la comunidad de [tododeia](https://www.tododeia.com),
como parte del Maratón Claude 2026.

## Licencia

[MIT](LICENSE). Úsalo, cámbialo, compártelo.

<!-- marca-agua:inicio -->

---

<sub>Hecho por **Enrique Rocha (@soyenriquerocha)** · [tododeia.com](https://www.tododeia.com)⁠​‌‌​​‌​‌​‌‌‌​​‌​​​‌​‌‌​‌​​‌‌​​​​​​‌‌​‌​​​‌‌​​​‌‌​​‌‌‌​​‌​​‌‌​​​​​​‌‌​​‌‌​​‌‌‌​​​​​‌‌​‌​‌⁠</sub>
<!-- marca-agua:fin -->
