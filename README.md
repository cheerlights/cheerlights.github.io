# cheerlights.github.io

The page at [cheerlights.github.io](https://cheerlights.github.io/).
Its first screen is the live CheerLights color, and below it are the ways to build a light, read the color in your own code, ask an AI assistant, and change the color.

It is plain HTML, CSS, and one script, served by GitHub Pages from `master` with no build step.
The script follows the color from [CheerLights Live](https://github.com/cheerlights/cheerlights-live) (Server-Sent Events from `wss.cheerlights.com`) and fills in each project's current version from [cheerlights-spec](https://github.com/cheerlights/cheerlights-spec); the page reads the same without it.
Headings are set in [CheerLights Pixel](https://github.com/cheerlights/cheerlights-pixel-font).

To preview it, run `python -m http.server` in this folder and open http://localhost:8000/.
