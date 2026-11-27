# Dashboard (Vite + React + TypeScript + Tailwind + Recharts)

```bash
npm install
npm run dev      # http://localhost:5173 — /api is proxied to FastAPI on :8000
npm run build    # static files in dist/, served by FastAPI in production
```

Set `VITE_API_URL` at build time only if the API is hosted on a different domain.
