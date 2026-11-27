# JPanic

The JPlay arcade at **jpanic.jplay.cloud**: a small static site that hosts browser games.

```
site/
  index.html            arcade home page (game list)
  games.js              game catalogue: add an entry per game
  favicon.svg
  games/
    record-run/         first game: maze chase
      index.html
      thumb.png         card image on the home page
```

## Add a game

1. Create `site/games/<id>/index.html`. Plain HTML, CSS and JS; link back to `/`.
2. Optionally add `site/games/<id>/thumb.png` (4:3).
3. Add an entry to `site/games.js`.

Games share JPlay's look (dark, light and retro themes) through the `jpanic-theme` key in localStorage.
High scores use `jpanic-<id without dashes>-hi`, which the home page shows as "Best".

## Run locally

```bash
docker build -t jpanic . && docker run -p 8080:8080 jpanic
```

## Deploy

Pushing to `main` builds `ghcr.io/jpvaneerde/jpanic` (amd64) through GitHub Actions.
`k8s/jpanic.yaml` has the Deployment, Service and Ingress for `jpanic.jplay.cloud`.
