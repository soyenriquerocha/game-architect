<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/hero-en-static.svg">
    <img alt="Game Architect: share your idea and build it in phases: world, rules, scenes and a game you can play" src="assets/hero-en.svg" width="100%">
  </picture>
</p>

<p align="center">
  <a href="#quick-start"><img src="https://img.shields.io/badge/Claude_Code-Plugin-06B6D4?style=for-the-badge&logo=claude&logoColor=white&labelColor=0A0A0B" alt="Claude Code plugin"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-22C55E?style=for-the-badge&labelColor=0A0A0B" alt="MIT License"></a>
  <a href="README.md"><img src="https://img.shields.io/badge/Idioma-Espa%C3%B1ol-0A0A0B?style=for-the-badge&labelColor=0A0A0B" alt="Español"></a>
  <a href="README.en.md"><img src="https://img.shields.io/badge/Lang-English-06B6D4?style=for-the-badge&labelColor=0A0A0B" alt="English"></a>
</p>

<p align="center"><b>You have a game idea and zero code: tell it, and build it in phases until you can play it.</b></p>

<p align="center">
Game Architect is a Claude Code plugin that interviews you about your idea and builds a single-player 3D video game
with you. It first asks what the player does with their hands, then invents the world with you, makes a plan you can
finish and builds it in parts: scene, movement, rules, levels, sound and tests. You don't read code: you play, say what
feels wrong and give the “yes” to move on. You walk away with a short game that opens, plays and ends, and with its
world written down so it can keep growing.
</p>

<p align="center">
  <a href="#what-it-looks-like">What it looks like</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-it-builds-for-you">What it builds</a> ·
  <a href="#the-ten-phases">The ten phases</a> ·
  <a href="#where-your-game-can-go">Destinations</a> ·
  <a href="#skills">Skills</a> ·
  <a href="#requirements">Requirements</a> ·
  <a href="#how-it-keeps-you-safe">How it keeps you safe</a> ·
  <a href="#faq">FAQ</a>
</p>

---

## What it looks like

A sample conversation. Anything you don't know, you can answer with “you make it up”.

<p align="center"><img src="assets/conversacion-en.svg" alt="Example conversation with Game Architect" width="100%"></p>

<details>
<summary>Show the conversation as text</summary>

```text
You       I want to make a game about a boat reaching an island in the
          middle of a storm. I can't code.

Claude    It's three short messages and then I show you the plan.
          1. What does the player do almost all the time? I'd go with
             “sail through waves”: it's the strongest part of your idea.
          2. How do they win and how do they lose? I'd go with “light the
             lighthouse before the boat sinks”: it fits in five minutes.
          3. What should they feel? One word.

You       Sailing, yes. I like the lighthouse. They should feel relief.
          You make up the rest.

          ...

Claude    Your game: “The Last Lighthouse”. You sail through waves that
          push you, dodge rocks, gather three clues and light the
          lighthouse. One island, one storm, one ending. It opens from a
          link in the browser.
          I left for later: other boats, a shop and more islands.
          I'll create your game's folder here. Shall I go ahead?

You       Yes.

Claude    Done: the folder is ready, with the plan and the world written.
          We start with the scene, with two or three looks for you to
          pick from. Then comes the boat in grey boxes: before making it
          pretty, you get to steer it for two minutes.
```

</details>

## Quick start

In your terminal:

```bash
claude plugin marketplace add soyenriquerocha/game-architect
claude plugin install game-architect@game-architect
```

Or inside Claude Code: `/plugin marketplace add soyenriquerocha/game-architect` and then `/plugin install game-architect@game-architect`.

Then open **a new folder for your game** in Claude Code and type `/game-architect:empezar`, or just say it in plain
words: “I want to make a game about a boat in a storm”. When you come back another day, say “keep going with the game”.

<p align="center"><img src="assets/como-funciona-en.svg" alt="How Game Architect works in 5 steps: interview, plan, your yes, your agent and weekly improvement" width="100%"></p>

## What it builds for you

Everything lives in your project, never inside the plugin:

<p align="center"><img src="assets/tu-agente-en.svg" alt="The folder Game Architect builds in your project" width="100%"></p>

<details>
<summary>Show the tree as text</summary>

```
CLAUDE.md                             what your game is, how work gets done in it and which skill to use when
.claude/agents/probador.md            plays full runs and says what fails; it changes nothing
.claude/agents/director-de-arte.md    looks at the game's photos and gives five fixes at most
.claude/rules/                        short rules for the engine, the scene, the world and what gets published
.claude/hooks/                        the guard, which travels with your game even without the plugin
.claude/settings.json                 sane permissions: no permission bypass, .env blocked
DISENO.md                             what the game is, its rules, its size and what was left for later
tareas.json                           the build list: each task with the test that marks it done
mundo/CANON.md                        what's true in your world, what's rumor and what's still open
arte/FICHA.md                         how it looks: colors, light, shapes and camera
recursos/REGISTRO.md                  where each outside file came from and under which license
juego/                                your game, in short files you can open in the browser
pruebas/                              a run that plays itself and photos of each step
salida/                               the packages ready to share
memoria/                              how you like to be spoken to, what you tried and what you learned
ESTADO.md                             which phase you're in, what was done and what's next
```

</details>

- **`juego/`** is the actual game. It uses [three.js](https://threejs.org), a free library for drawing 3D in the
  browser, and its own engine with water, terrain, weather, particles, camera and generated sound.
- **`mundo/CANON.md`** keeps your story so Claude doesn't change it halfway through.
- **`tareas.json`** isn't checked off by hand: a task is done only when its test passes.

## The ten phases

| Phase | What you walk away with | What you do |
|---|---|---|
| 1. Idea | One sentence: what the player does, how they win, how they lose and what they feel | You answer or say “you make it up” |
| 2. World | One place, one power, two groups and three rules in writing | You remove and change what you don't like |
| 3. Plan | The design, the look and the task list, trimmed so you can finish | You say “yes” to the size |
| 4. Scene | The place in a simple version, with two or three different looks | You pick one |
| 5. Movement | The character or the boat in grey boxes, with tuned controls | You say if it feels heavy, slow or slippery |
| 6. Rules | Winning, losing and starting over | **You play for two minutes** and give the “yes” |
| 7. Content | One finished level and then the rest | **You play the first one** and give the “yes” |
| 8. Fine layers | Rain, glow and details, one at a time, with before and after photos | You say which ones stay |
| 9. Wrap-up | Sound, screens, accessibility and credits | You try the settings |
| 10. Delivery | A full checked run and the packaged game | You decide where to share it |

If you'd rather not review every step, say “finish it yourself”: it goes on alone until the next gate where you have to
play. That sentence never includes publishing or spending.

## Where your game can go

| Destination | How it's shared | What it takes on your side |
|---|---|---|
| Claude artifact | A private page in your account; you decide whether to pass the link along | Your Claude account; publishing it from Claude Code takes a paid plan |
| Web page | A folder or a ZIP for itch.io or another site | Your account on that site and your “yes” to upload it |
| Desktop app | A program that opens with a double click | Installing free tools; selling on Steam takes a separate account and payment |
| Phone app | A project for iPhone or Android | Xcode or Android Studio; the stores require a developer account |
| Godot | A project to keep growing in [Godot 4](https://godotengine.org), a free game engine | Installing Godot |

Start with the artifact or the web. The other destinations get added later without redoing the game, except Godot, which
is moved over in parts.

### What was tested and what wasn't

| Destination | Checked | Not tested |
|---|---|---|
| Artifact | Private publishing and what the browser allows in there | Claude's mobile app |
| Web page | On the computer and at phone size | A real phone |
| Desktop | On a Mac, with a local signature | Windows, Linux, Apple's review and Steam |
| Phone | iPhone simulator and Android emulator | Real devices and stores |
| Godot | Running, taking photos and exporting on a Mac | Signing and stores |

### The example game

![Four moments from Cornamusa: a boat between red buoys, a raft in the rain, the lantern lit in the storm and the bay with the lighthouse](assets/ejemplo-cornamusa.jpg)

**Cornamusa** is an island where it always rains. You bring oil to the lighthouse, find out why the storm won't leave
and lead it out to sea. It's complete in [`ejemplos/isla-cornamusa/`](ejemplos/isla-cornamusa/LEEME.md), made only with
code, and it opens in the first four destinations of the table. A script played it from start to finish; whether it's
fun is up to you. The game is in Spanish.

## Skills

<p align="center"><img src="assets/skills-en.svg" alt="Game Architect skills: what you say and what happens" width="100%"></p>

<details>
<summary>Show the skills table</summary>

| What you say | What happens |
|---|---|
| “I want to make a video game” | `empezar` interviews you in three messages and creates your game's folder |
| “Invent my game's world” | `mundo` turns a vague idea into a place with rules, groups and names; nothing gets in unless it's seen or played |
| “I want it to look epic” | `palabras-exactas` swaps that word for concrete terms, with what you'll see and what it costs |
| “Plan my game” | `plan-del-juego` trims the size and writes the design and the task list |
| “Is my game fun?” | `diversion` looks for what the player decides, which option always wins and where it gets boring, before decorating it |
| “Keep going with the game” | `construir-fase` picks up, does the next task, tests it, shows you and waits for your “yes” |
| “Make the first scene” | `escena` sets up light, colors and effects, each with its own switch |
| “The character feels heavy” | `sensacion` tunes movement, camera, controls and impact |
| “Add enemies and levels” | `reglas-y-niveles` sets up winning, losing, saving, rivals and levels |
| “Write the missions” | `historia-y-misiones` writes missions, clues and dialogue, and checks that nobody gets stuck |
| “Make me the character” | `modelos-y-texturas` creates characters and objects with code, and logs the license of what you bring |
| “Add music and sounds” | `sonido` generates effects, ambience and music, and looks after the mix |
| “Test my game” | `probar-juego` plays it on its own, takes photos, measures and checks it can be read and tapped |
| “It gets stuck on the wall” | `corregir` repeats the bug, changes one single thing and compares before and after |
| “I want to share my game” | `empacar` gets it ready for artifact, web, desktop or phone, without uploading it |
| “Move it to Godot” | `godot` moves your game to Godot 4 in parts |
| “What did we learn from this game?” | `evolucionar` reviews what worked and proposes changes to its memory; applies them on your “yes” |
| “I want to use it without the plugin” | `exportar` copies the skills into your project (`.claude/skills/`) |

</details>

You don't have to learn the names: talk normally and Claude picks. The skills that build need the game's folder; if it
doesn't exist, they offer to create it.

## Requirements

- [Claude Code](https://code.claude.com) with your Claude account.
- [Node.js](https://nodejs.org) 20 or newer (the LTS version). Check with `node --version`.
- A recent browser and a folder for your game.
- Internet the first time you open the game: it downloads three.js from a public address.
- Optional: Playwright, a program that opens your game and tests it on its own. Claude asks for permission before
  installing it; without it, it guides you to test by hand.

### On claude.ai

There's also a single-ZIP version to upload as a skill on claude.ai. You build it from a copy of this repo:

```bash
node scripts/hacer-zip.mjs
```

The file ends up in `salida/game-architect.zip`. Upload it from the skills section of your account; it needs code
execution turned on. It includes the phases, the engine, the vocabulary and packaging into a single HTML file. It
doesn't include the guard, the subagents, Godot or the apps. Which plans allow it is up to Anthropic: check their
[help center](https://support.claude.com/en/articles/12512180-use-skills-in-claude).

## Keys and connectors

> [!WARNING]
> Your keys (passwords that programs use for a service) go only in your `.env` file. Never paste them in the chat or
> push them to GitHub. If you pasted one by mistake, rotate it today in that service.

You don't need any key or connector. Characters, textures and sounds are made with code. If you want to bring something
from outside:

| From where | What for | Cost and license |
|---|---|---|
| [Poly Haven](https://polyhaven.com), [ambientCG](https://ambientcg.com) and [Kenney](https://kenney.nl) | Ready-made textures, skies and models | Free; the license is logged in `recursos/REGISTRO.md` |
| A model or sound generator you already have connected | Custom pieces | Spends your credits: it shows you amount and cost, and waits for your “yes” |

## How it keeps you safe

<p align="center"><img src="assets/guardia-en.svg" alt="Every action goes through the guard: it goes through, asks you or refuses" width="100%"></p>

- **Nothing gets uploaded without your “yes”.** itch.io, Steam, Apple, Google Play, GitHub (a `git push` too) and other sites
  go through the guard (a program that checks every action before it happens). It asks you, and refuses when Claude runs unattended.
- **Your credits don't spend themselves.** Generating models, music or textures with a paid service always asks.
- **What you already shared doesn't change by surprise.** A private artifact updates freely; if other people can see it,
  Claude works on a copy and asks for your permission.
- **Passwords stay out of commands.** The guard refuses the ones it recognizes: you sign in from your own terminal.
- **No bots on social networks and no downloading other people's music.** Automatic photos are only of your own game, on
  your computer.
- **An original world.** If you ask for “one like that game”, it takes the action, the camera and the pace; names,
  characters, map and music are your own. It doesn't extract models or code from other games.
- **Made so more people can play.** Flashes, contrast, text size and buttons are checked before delivery. A script
  doesn't replace a medical or specialist review.
- **Your stuff is never overwritten.** What's already in `memoria/`, `trabajo/` and `juego/` isn't erased when the folder is updated.

The guard is a safety net against accidents, not a perfect barrier. What it doesn't cover is in [SECURITY.md](SECURITY.md).

## What it does NOT do

- It doesn't promise big-studio quality, sales or players.
- It doesn't make online multiplayer games or huge open worlds: it recommends trimming so you finish.
- It doesn't publish, charge, fill in store forms or spend on its own.
- It doesn't clone other people's games or characters.
- It doesn't guarantee a game is safe for people with epilepsy: it lowers the risk and tells you so plainly.
- It doesn't read or store your keys.

Not affiliated with Anthropic, Godot, itch.io, Steam (Valve), Apple or Google. This is an independent project.

## FAQ

**How much does it cost?**
The plugin is free and open source (MIT). You use your Claude account as usual: a game takes several sessions and uses
up your plan. three.js and Godot are free. Stores charge separately: check the cost on each one's page.

**Do I need to know how to code?**
No. You decide, play and say what feels wrong. Claude writes the code and runs the commands.

**How long does it take?**
It depends on your idea and how many changes you ask for. That's why the first game is trimmed to five to ten minutes of
play. You can stop any time: when you come back, “keep going with the game” picks up where it left off.

**Does it look like a console game?**
We don't promise that. It can have careful light, water, fog and particles, within what a browser can draw without
stuttering. A simple, consistent style usually looks better than half-finished realism.

**Is the game mine?**
You can use it and sell it; the engine's MIT license asks you to keep its notice. Outside assets come with their own
license. In some countries, AI-generated work may have less protection, so keep your decisions, sketches and texts.
Several stores ask you to disclose AI use, and Claude prepares a draft for you.

**Can I use it without the plugin?**
Yes. Say “I want to use it without the plugin” and `exportar` copies the skills into your project. If you created the
folder with `empezar`, the guard travels with it. The game never depends on the plugin.

**What about games for kids?**
By default the game asks for no accounts, has no chat or ads and saves progress only on the device. If you publish it for
kids, check the rules of your country and of the store: the plugin doesn't decide that.

**Something doesn't work, what do I do?**
Tell Claude what you did and what you saw, for example “I jump and get stuck on the wall”. If the plugin fails, update it
(`claude plugin update game-architect@game-architect`), close and reopen Claude Code and try again. If it still fails,
open an [issue](https://github.com/soyenriquerocha/game-architect/issues) with what you typed and what came out
(without keys).

## About

Game Architect is part of the **Architect series**: Claude Code plugins that interview you and build with you, from
agents for Instagram, YouTube, LinkedIn or TikTok to this one, which builds games. It was made by
[Enrique Rocha](https://www.tododeia.com) (@soyenriquerocha) for the [tododeia](https://www.tododeia.com) community, as
part of Claude Marathon 2026.

## License

[MIT](LICENSE). Use it, change it, share it.

<!-- marca-agua:inicio -->

---

<sub>Made by **Enrique Rocha (@soyenriquerocha)** · [tododeia.com](https://www.tododeia.com)⁠​‌‌​​‌​‌​‌‌‌​​‌​​​‌​‌‌​‌​​‌‌​​​​​​‌‌​‌​​​‌‌​​​‌‌​​‌‌‌​​‌​​‌‌​​​​​​‌‌​​‌‌​​‌‌‌​​​​​‌‌​‌​‌⁠</sub>
<!-- marca-agua:fin -->
