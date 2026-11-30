# NetVision console frontend (React)

The console is a React 18 single-page app built with Vite. The FastAPI
backend (`../app.py`) serves the built bundle at `/` and the JSON API under
`/api` — the API contract is unchanged from the previous vanilla-JS console.

## Develop

```sh
npm install
npm run dev        # vite dev server (proxy /api to a running backend yourself)
```

## Build

```sh
npm run build      # outputs to dist/
```

`../Dockerfile` does this automatically in its first stage and copies the
bundle to `static/console/` in the runtime image, so `docker compose up -d`
and the Render deploy need no extra steps. To run the backend without Docker,
build first and copy `dist/*` into `../static/console/`.

Layout: `src/App.jsx` shell + hash router, `src/pages/` one component per
console page, `src/components/` canvas chart wrappers, `src/charts.js` the
dependency-free chart helpers, `src/util.jsx` shared state/helpers.
