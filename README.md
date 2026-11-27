# Salt Loom

A deterministic weave. One seed word in, the same cloth out — on any machine,
forever.

Salt Loom is a single static page: a canvas draws two families of threads (weft
rows underneath, warp columns on top) whose wander, thickness and colour all
come from a 32-bit hash of the seed string. It uses no libraries, makes no
network requests, and stores nothing, so the same seed renders the same cloth
in any browser, at any canvas size.

- **Live demo (GitHub Pages):** https://parksiihu7.github.io/salt-loom/
- **Live demo (ABX FS, Base mainnet):** https://fs.abx.io/g/p/8453/0x91fb3003e63773e60b1bfc22f634dd43194adbca/0/latest/
- **Token page:** https://fs.abx.io/projects/8453/0x91fb3003e63773e60b1bfc22f634dd43194adbca/0
- **Source:** https://github.com/parksiihu7/salt-loom

## Behaviour

- Enter a seed (any text up to 48 characters) and press **Weave**; the same
  seed always reproduces the same cloth.
- **Random seed** picks a two-word seed; **Save PNG** downloads the current
  cloth at the canvas's current resolution.
- Moving the pointer pushes the threads aside; clicking re-weaves the current
  seed.
- The readout shows the seed, the first 24 hex characters of the seed's
  128-bit hash (four 32-bit words, used to seed the generator), and the thread
  counts (44 × 26).

The cloth is *not* a random process: `hashSeed()` (a 128-bit string hash) is
plumbed into a `mulberry32` generator, and every geometric jitter, hue offset,
slub, salt speck and worn patch is drawn from that generator. The drawing code
reads nothing from the clock, the viewport size or `Math.random()` except the
pointer position, which only displaces the threads and is not part of the
cloth's identity.

## Run it locally

```sh
git clone https://github.com/parksiihu7/salt-loom
cd salt-loom
python3 -m http.server 8080     # or: npx serve .
# open http://localhost:8080/
```

`index.html` also opens directly from disk (`file://`); there is no build step.

## Publish it with ABX FS

Content-addressed, immutable static hosting on Base (or Base Sepolia for a
rehearsal). Node 22.13 or newer:

```sh
npm install -g @artblocks/abxfs-cli
abxfs auth login
abxfs upload ./ --chain base-sepolia --name salt-loom --embedded   # rehearsal
abxfs upload ./ --chain base --name salt-loom --embedded           # mainnet
```

`--embedded` uses the ABX sponsored creator wallet, so no personal gas is
needed. Reads need nothing: once published, the root CID resolves over the
gateway without a wallet.

## Deployment record

Published with ABX FS (CLI 0.5.0), paid entirely by ABX gas sponsorship.

| | Mainnet | Rehearsal |
| --- | --- | --- |
| Network | Base (8453) | Base Sepolia (84532) |
| Org | `0x91fB3003E63773e60b1BFC22F634dD43194AdbCa` | `0x901a3f38752911514CEA44B6cFCaE01bEeA2f4E3` |
| Project | #0 (`salt-loom`) | #0 (`salt-loom`) |
| Root CID | `0xcdce3e14050afc880dd733e8187afcc93fd2be99c54cc1989cbd4f20f2b798ce` | same bytes, same root |
| Publish tx | see the bounty submission | `0x3a0de0e19125197929174a32d292f293dbadef642b834d3bd4006765c8263e1a` |

The three files deployed are exactly `index.html`, `style.css` and `app.js` in
this repository; no build step changes them.

## Assets and licences

All code, markup and art in this repository were written for this project. No
third-party libraries, fonts, images or templates are used; the page relies on
the system UI and monospace font stacks. Code is MIT licensed (see `LICENSE`).
