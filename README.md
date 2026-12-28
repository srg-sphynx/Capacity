<a href="https://srg-sphynx.github.io/Capacity/"><img src="docs/banner.jpg" alt="Capacity, a horror game in a lift. A dripping figure stands in a flooded corridor beyond the open doors."></a>

<p align="center">
  <a href="https://srg-sphynx.github.io/Capacity/"><img src="https://img.shields.io/badge/Play_it_now-in_your_browser-d9b66b?style=for-the-badge&labelColor=0b1412" alt="Play it now in your browser"></a>
  <a href="https://github.com/srg-sphynx/Capacity/actions/workflows/site.yml"><img src="https://img.shields.io/github/actions/workflow/status/srg-sphynx/Capacity/site.yml?branch=main&style=for-the-badge&label=fair%20play%20checks&labelColor=0b1412" alt="Status of the fair play checks"></a>
</p>

You run the lift. It goes down, it stops, and the doors open. Let people in, shut monsters out, and reach the street with somebody still alive.

Then the lamp turns red. One of your passengers only looks human, and it strikes when your back is turned.

**[Play Capacity](https://srg-sphynx.github.io/Capacity/)** on a computer, tablet or phone. Nothing to install, no account, no ads.

> [!WARNING]
> Contains jump scares, sudden loud sounds and flashing lights. You can turn flashes and shaking down under Settings, Comfort.

<p align="center"><img src="docs/loop.gif" width="640" alt="The doors open on a boiler corridor. Something red sprints towards the lift, and gets its arms between the closing doors."></p>

## The four rules

1. **People walk straight in.** Let them. You can hear their footsteps.
2. **Monsters look wrong, or stop and ask.** Shut the doors before they reach you.
3. **A red lamp means a fake is aboard.** Test each passenger, then throw the fake out.
4. **A fake only strikes behind your back.** Turning round is always safe.

There is always a fair way through. A real person passes every test, and a fake fails at least one.

| | |
|:--:|:--:|
| <img src="docs/play.jpg" alt="A passenger in a long coat walks down a hotel corridor towards the open lift"> | <img src="docs/inspect.jpg" alt="Checking number 6, the cook: 0 kg, and nobody in the mirror"> |
| Footsteps, walking straight in. That is a person. | The cook weighs 0 kg and the mirror is empty. |
| <img src="docs/jam.jpg" alt="A skinless figure forces the lift doors apart while the button says Push"> | <img src="docs/notes.jpg" alt="Field notes on the Lintel, with its silhouette in the corridor"> |
| Too slow. Push. | Field notes tell you how to survive what you have met. |

## Twelve shifts, twelve rules

| Shift | From floor | What changes |
|---|:--:|---|
| **First night** | 40 | Start here. The lift teaches you one thing at a time. |
| **Night shift** | 72 | Monsters outside, fakes inside, and a lift that sometimes breaks. |
| **Liar's lift** | 60 | Everyone looks human. Some are lying. |
| **Dead bulbs** | 54 | The halls are dark. Trust your torch and your ears. |
| **Familiar faces** | 58 | People walk in. Monsters stop and ask. |
| **Rush hour** | 88 | Fast doors, a full lift, and a weight limit. |
| **Out of order** | 48 | Something breaks between every floor. |
| **Last child** | 66 | Get one child home. The child always points at the fake. |
| **House rules** | 80 | One test at a time, and it changes every three floors. |
| **Graveyard shift** | 100 | Everything at once, and the red lamp is broken. |
| **Bottomless** | ∞ | No floor 1. How deep can you get? |
| **Tonight's shift** | 72 | A new ride every day, the same for everyone. |

## What is out there

<img src="docs/bestiary.jpg" alt="Eight monsters, each standing in its own corridor">

Twenty passengers, twenty-one kinds of trouble, eleven sorts of corridor and nineteen achievements. Every body, surface and sound is made by code in this repository.

## Controls

| | Keyboard | Touch |
|---|---|---|
| Shut the doors, brake, hold, push | <kbd>Space</kbd> | Gold button |
| Turn round, and back | <kbd>S</kbd> | Swipe |
| Look at a passenger | <kbd>1</kbd> to <kbd>9</kbd>, then <kbd>A</kbd> <kbd>D</kbd> | Tap them |
| Throw out whoever you are looking at | <kbd>E</kbd> | Red button |
| Hint | <kbd>H</kbd> | Hint |
| How to play | <kbd>G</kbd> | How to play |
| Full screen | <kbd>F</kbd> | Corner button on the title |
| Pause | <kbd>Esc</kbd> | Pause button |

Controllers work too. You can change the keys under Settings, Controls. Headphones help: you can hear who has footsteps.

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer. There are no packages to install.

```bash
npm start
```

Then open http://localhost:4173. `npm run build` writes the finished site to `dist/`, and `npm test` plays every shift with a perfect player and fails if any of them is unfair.

### The Mac app

The same game also runs as a native Mac app, drawn with Metal and with no web view inside. It needs macOS 14 and Xcode's command line tools:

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
| [`js/`](js) | The game: [rules](js/game.js), [people, monsters and shifts](js/data.js), [corridors](js/world.js), [characters](js/actors.js), [surfaces](js/art.js), and the [WebGL renderer](js/engine.js) |
| [`web/`](web) | The browser version: page, interface, sound, input, and the build script |
| [`mac/`](mac) | The Mac version, and the menu logic and sound scores both versions share |
| [`tools/`](tools) | The sculptor that makes every body, and the [fairness test](tools/test.mjs) |

Some details for the curious:

- **Lighting** is worked out per pixel with soft shadows, light shafts, wet reflections, contact shading and depth of field. On an HDR screen, in browsers that allow it, lamps and eyes shine brighter than white.
- **It keeps itself smooth.** On Automatic, the game watches for late frames and trades a little sharpness for speed, then takes it back when it can.
- **It opens quickly.** Simple bodies (1.6 MB) load first, and the detailed ones (7.8 MB) arrive while you read the title.
- **Your progress stays with you.** It is saved in your browser and sent nowhere.

## Reporting a problem

[Open an issue](https://github.com/srg-sphynx/Capacity/issues/new/choose) and say which shift you were on and what you were using. If a ride felt unfair, that counts as a bug.

No open-source licence has been chosen yet, so please ask before reusing the code or art.
