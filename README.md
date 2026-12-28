<a href="https://srg-sphynx.github.io/Capacity/"><img src="docs/banner.jpg" alt="Capacity, a horror game in a lift. A dripping figure stands in a flooded corridor beyond the open doors."></a>

<p align="center">
  <a href="https://srg-sphynx.github.io/Capacity/"><img src="https://img.shields.io/badge/Play_it_now-in_your_browser-d9b66b?style=for-the-badge&labelColor=0b1412" alt="Play it now in your browser"></a>
  <a href="https://github.com/srg-sphynx/Capacity/actions/workflows/site.yml"><img src="https://img.shields.io/github/actions/workflow/status/srg-sphynx/Capacity/site.yml?branch=main&style=for-the-badge&label=fair%20play%20checks&labelColor=0b1412" alt="Status of the fair play checks"></a>
</p>

**Let people in. Shut monsters out.** Three hearts, a few seconds at each floor, and one passenger who may not be a person.

**[Play Capacity](https://srg-sphynx.github.io/Capacity/)** on a phone, tablet or computer. Nothing to install, no account, no ads. A ride takes about five minutes.

<p align="center"><img src="docs/loop.gif" width="640" alt="The lift doors open. A person in a red coat hurries in, and something skinless sprints after them. The doors shut just in time."></p>

> [!WARNING]
> Contains jump scares, sudden loud sounds and flashing lights. You can turn flashes and shaking down under Settings, Comfort.

## How to play

| Let them in | Shut them out | Push the claws out |
|:--:|:--:|:--:|
| <img src="docs/person.jpg" alt="A bride walks down a hotel corridor towards the lift."> | <img src="docs/monster.jpg" alt="A thing with five heads walks down a hospital corridor. The button says: Shut the doors."> | <img src="docs/claws.jpg" alt="Clawed hands hold the lift doors apart. The button says: Push!"> |
| People walk in by themselves. | Tap anywhere, or press <kbd>Space</kbd>. | Shut the doors too late and it grabs them. Tap fast. |

| Find the fake | Stop the fall | Lights out |
|:--:|:--:|:--:|
| <img src="docs/fake.jpg" alt="A passenger in a red scarf stands in the lift. The mirror held up beside them is empty. The game says: One of these 3 is not a person. The buttons say Next and Throw out."> | <img src="docs/cable.jpg" alt="The lift falls in red light. A white marker slides along a bar with a green part. The button says: Stop the lift."> | <img src="docs/dark.jpg" alt="A dark lift full of passengers. One pair of eyes glows."> |
| The lamp turned red. Look at them one by one, then throw it out. | The cable snapped. Tap while the marker is in the green. | Somebody extra got in. Tap the glowing eyes. |

- **The game will not tell you what to do** unless you ask. Tap **?** or press <kbd>H</kbd> for a hint. One also appears if you are clearly stuck. A hint says how to tell, never who is who.
- **Three mistakes end the ride.** Fill the lift and everybody gets out safely. The first two lifts give you back a heart. After that, only a lift without a mistake does.
- **Take one of two things with you** after every full lift, such as slower monsters or one more heart.
- **Every five right in a row** raises your points, up to 5×.
- **Shut the doors at the last second** for extra points, if you dare.
- **Six different lifts**, each with its own floors. New monsters join as you go.
- **Look out for helpers.** The nurse gives you a heart, the guard stops one monster, and the singer doubles your points.
- **Watch the eyes, and the hands.** Some monsters look like people. One waves: wait while its hand is up.
- **How to tell a fake.** The mirror shows nothing, or something horrible. Their eyes turn black. On a computer there is more to check: everyone aboard is a suspect, some have no pulse, and some changed what they were wearing.
- **Today's ride** is a new ride every day, the same for everyone. Come back tomorrow to keep your run of days going.

## What is out there

<img src="docs/bestiary.jpg" alt="Eight monsters, each standing in its own corridor">

Twenty passengers, twenty-one kinds of trouble, eleven sorts of corridor and nineteen achievements. Every body, surface and sound is made by code in this repository.

## The full game

Want more to think about? Choose **Full game** on the menu. The lift goes down floor by floor to the street, and one of your passengers may only look human.

| | |
|:--:|:--:|
| <img src="docs/inspect.jpg" alt="Looking at the cook. The mirror beside them is empty, and the lamp says a fake is aboard."> | <img src="docs/notes.jpg" alt="Field notes on the Lintel, with its silhouette in the corridor"> |
| The mirror is empty. That is a fake. | Field notes tell you how to survive what you have met. |

1. **People walk straight in.** Monsters look wrong, or stop and ask.
2. **A red lamp means a fake is aboard.** Turn round and test your passengers. A real person passes every test.
3. **Throw the fake out.** It only strikes behind your back, so turning round is always safe.

Start with **First night**, then try **Night shift**, **Graveyard shift** and **Bottomless**.

<details>
<summary>Eight more shifts</summary>

| Shift | What changes |
|---|---|
| **Liar's lift** | Everyone looks human. Some are lying. |
| **Dead bulbs** | The halls are dark. Trust your torch and your ears. |
| **Familiar faces** | People walk in. Monsters stop and ask. |
| **Rush hour** | Fast doors and a full lift. |
| **Out of order** | Something breaks between every floor. |
| **Last child** | Get one child home. The child always points at the fake. |
| **House rules** | One test at a time, and it changes every three floors. |
| **Tonight's shift** | A new ride every day, the same for everyone. |

</details>

<details>
<summary>Controls for the full game</summary>

| | Keyboard | Touch |
|---|---|---|
| Shut the doors, brake, hold, push | <kbd>Space</kbd> | Gold button |
| Turn round, and back | <kbd>S</kbd> | Swipe |
| Look at a passenger | <kbd>1</kbd> to <kbd>9</kbd>, then <kbd>A</kbd> <kbd>D</kbd> | Tap them |
| Throw out whoever you are looking at | <kbd>E</kbd> | Red button |
| Hint | <kbd>H</kbd> | Hint |
| How to play | <kbd>G</kbd> | How to play |
| Full screen | <kbd>F</kbd> | Button on the menu |
| Pause | <kbd>Esc</kbd> | Pause button |

You can change the keys under Settings, Controls. Headphones help: you can hear who has footsteps.

</details>

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer. There are no packages to install.

```bash
npm start
```

Then open http://localhost:4173. `npm run build` writes the finished site to `dist/`, and `npm test` plays the quick ride and every shift by itself and fails if any of them is unfair.

### The Mac app

The full game also runs as a native Mac app, drawn with Metal and with no web view inside. It needs macOS 14 and Xcode's command line tools:

```bash
mac/build.sh
```

This makes `Capacity.app` in the project folder.

## How it works

One set of plain JavaScript files holds the rules, the scene and the menus' logic. Each version brings its own way to draw, play sound and show the interface.

```mermaid
flowchart LR
  T["tools/<br>sculpts the bodies"] --> G
  G["js/<br>rules, scene, characters"] --> W["web/<br>WebGL 2, Web Audio, HTML"]
  G --> M["mac/<br>Metal, Core Audio, SwiftUI"]
  W --> S["GitHub Pages"]
  M --> A["Capacity.app"]
```

| Folder | What is in it |
|---|---|
| [`js/`](js) | The game: [the quick ride](js/quick.js), [the full game's rules](js/game.js), [people, monsters and shifts](js/data.js), [corridors](js/world.js), [characters](js/actors.js), [surfaces](js/art.js), and the [WebGL renderer](js/engine.js) |
| [`web/`](web) | The browser version: page, interface, sound, input, the build script, and what it [leaves out of the full game](web/rules.js) |
| [`mac/`](mac) | The Mac version, and the menu logic and sound scores both versions share |
| [`tools/`](tools) | The sculptor that makes every body, and the [fairness test](tools/test.mjs) |

Some details for the curious:

- **Lighting** is worked out per pixel with soft shadows, light shafts, wet reflections, contact shading and depth of field. On an HDR screen, in browsers that allow it, lamps and eyes shine brighter than white.
- **It keeps itself smooth.** On Automatic, the game watches for late frames and trades a little sharpness for speed, then takes it back when it can.
- **It opens quickly.** Simple bodies (1.6 MB) load first, and the detailed ones (7.8 MB) arrive while you read the title.
- **Your progress stays with you.** It is saved in your browser and sent nowhere.

## Reporting a problem

[Open an issue](https://github.com/srg-sphynx/Capacity/issues/new/choose) and say what you were playing and what you were using. If a ride felt unfair, that counts as a bug.

No open-source licence has been chosen yet, so please ask before reusing the code or art.
