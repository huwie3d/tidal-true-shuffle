<h1 align="center">True Shuffle</h1>

<p align="center">
  A <a href="https://github.com/Inrixia/TidaLuna">TidaLuna</a> plugin that shuffles your whole TIDAL playlist, not just part of it.
</p>

<p align="center">
  <img src="assets/banner.png" alt="Every track: the whole playlist is shuffled. One click: next to TIDAL's shuffle. Red means on: True Shuffle is playing.">
</p>

## Features

- **The whole playlist** is shuffled, however large it is
- **No repeats**: songs you have heard stay out until you reach the reset point (80% by default)
- **Artists spaced out**: the same artist does not play twice in a row where possible, featurings included
- **Light queue**: songs are added 50 at a time as you listen
- **Native look**: a button next to TIDAL's shuffle, red while True Shuffle is playing

## Install

1. Install [TidaLuna](https://github.com/Inrixia/TidaLuna)
2. In TIDAL, open **Luna Settings > Plugin Store** and add this URL:

   ```
   https://github.com/huwie3d/tidal-true-shuffle/releases/download/latest/store.json
   ```

3. Install **TrueShuffle**

## Use

Open a playlist and click **True Shuffle**. To go back to normal listening, just play something the usual way.

| Action | Result |
| --- | --- |
| Click **True Shuffle** | Shuffles the songs you have not heard yet and starts playing |
| Shift + click | Clears that playlist's history, then shuffles |
| **Ctrl+Alt+T** (can be changed in settings) | Shuffles the open playlist, or the last shuffled one from any other page. Add Shift to clear its history |
| **Pure Fisher-Yates** switch | Uses the plain [Fisher–Yates shuffle](https://en.wikipedia.org/wiki/Fisher%E2%80%93Yates_shuffle), without spacing out artists |
| **Repeat songs after** slider | Sets how much of a playlist to play before songs can come back, from 0 to 100% |
| **Clear listening history** | Clears the history of every playlist |

## Development

```sh
npm i -g pnpm
pnpm install
pnpm run watch
```

Then install **TrueShuffle** from the DEV store and keep the terminal open.

## License

[MIT](LICENSE)
