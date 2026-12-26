# The Infinite Science Museum

A browser museum of living mathematical worlds. Three rooms, each with Play, Understand and Research modes, in Chinese, English and Japanese (with furigana). The museum opens in the browser's language; add `?lang=zh`, `?lang=en` or `?lang=ja` to a link to choose one.

| Room | Question | Computation |
| --- | --- | --- |
| The Edge of Chaos | Why can a deterministic system become practically unpredictable? | Double pendulum: five integrators, divergence rates, atlas of starting angles, integrator audit |
| The Information Laboratory | How do information, surprise, uncertainty and meaning differ? | Entropy, noisy channel, joint distributions, estimator bias, entropy versus usefulness |
| The Evolution of Exploration | Why can exploring worse-looking options pay off? | Greedy, epsilon-greedy, UCB, Thompson Sampling in steady, flipping and drifting worlds |

**[Watch the film on YouTube](https://youtu.be/FxRrnfwqEvU)** · **[Visit the museum online](https://stardatacraft.github.io/infinite-science-museum/)** · **[Print the paper kit (PDF)](https://stardatacraft.github.io/infinite-science-museum/museum-at-home.pdf)**

## Three ways in

| Form | File | Good for |
| --- | --- | --- |
| Film, 101 s | `media/almost-the-same.mp4` | Seeing and hearing the three ideas, with nothing to operate. Japanese and English on screen, optional Chinese subtitles |
| Paper kit, 6 A4 pages | `media/museum-at-home.pdf` | Doing the experiments with bricks, dice and pencils. In Japanese with furigana, plus one page for adults in Chinese |
| Interactive museum | `dist/index.html` | Changing the parameters, measuring, exporting data |

The film's experiments are drawn and scored from the same models as the museum: one tone per pendulum, a music box read from the noisy picture, one note per pond.

## Open it

Open `dist/index.html` in a current browser. It is one self-contained file: no server, account, network or paid service.

## Develop

Needs Node 22 or later.

```sh
npm ci
npm run dev        # development server
npm run build      # type-check, then write dist/index.html
npm test           # unit, numerical and content tests
npm run validate   # re-measure docs/validation-results.md
npx playwright install chromium
npm run film       # render media/almost-the-same.mp4 (needs ffmpeg)
npm run kit        # print media/museum-at-home.pdf
npm run test:e2e   # browser tests of dist/index.html (build first)
```

To use a browser that is already installed: `CHROMIUM=/path/to/chrome npm run test:e2e`.

## Layout

| Path | Contents |
| --- | --- |
| `src/models` | Simulations only. No interface code |
| `src/engine` | Random numbers, portable sine/cosine, statistics, parameters, cancellable jobs, records and export |
| `src/content` | Text in three languages, prediction cards, challenges, mathematics |
| `src/exhibits` | One view per room |
| `src/notebook` | Notebook storage, import, export, comparison |
| `src/ui` | Shared controls, charts, panels, entrance |
| `film`, `kit` | Sources of the film and the paper kit |
| `tests`, `e2e` | Unit and browser tests |
| `docs` | Validation report, measured results, roadmap, Chinese summary |

## Explanations

Understand mode holds a five-step explanation per room (`src/content/story.ts`) that starts from an everyday example and ends with the formula read as a sentence. Its figures are computed in `src/content/storyData.ts`, and `tests/story.test.ts` checks every number it states.

## Reproduce an experiment

Every CSV and JSON export carries the software version, method, full configuration, random generator and all seeds. In the notebook, "Load these settings" restores a configuration. `trialsJob`, `ftleJob`, `samplingJob` and the other jobs in `src/models` accept the same configuration in a script.

## Add an exhibit

1. Write a model with a parameter table (`src/engine/params.ts`) and tests.
2. Write its content (`ExhibitContent` in `src/content/types.ts`). `tests/content.test.ts` shows how to require that each explanation matches a computed outcome and each challenge has a solution.
3. Write a view that takes `RoomProps`, then register it in `src/content/index.ts` and `src/App.tsx`.
4. Run `npm run fonts` if the text uses new characters (needs Python with `fonttools` and `brotli`, and the original TTF files from the Google Fonts repository).

## Data and privacy

The notebook lives in this browser's local storage. Clearing browser data deletes it, so export a copy. Nothing is sent anywhere.

## Licences

Code: MIT. See `THIRD_PARTY.md` for libraries and fonts.
