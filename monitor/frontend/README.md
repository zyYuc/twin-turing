# Twin Turing Monitor Frontend

React/Vite frontend for the local vLLM monitoring dashboard.

## Development

```bash
npm install
npm run dev
```

The development server listens on `127.0.0.1:3000` by default and calls the dashboard backend through relative `/api/*` paths. Set `VITE_PANEL_API_BASE` when the backend runs on a different origin:

```bash
VITE_PANEL_API_BASE=http://127.0.0.1:8088 npm run dev
```

## Production Build

```bash
npm run build
cp -R dist/* ..
```

The Python backend in `../server.py` serves the built static files and the `/api/status`, `/api/probe`, `/api/purge-kv-cache`, and `/api/reload-model` endpoints.
