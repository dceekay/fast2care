# Fast to Care API

A TypeScript/Express API starter kept separate from the React application.

## Requirements

- Node.js 20+
- npm

## Run locally

```powershell
cd backend
Copy-Item .env.example .env
npm install
npm run dev
```

The API listens on `http://localhost:3001` by default. Available public endpoints:

- `GET /api/health`
- `GET /api/services`

Configure `CORS_ORIGINS` as a comma-separated list of exact frontend origins. Production startup requires it to be set explicitly. Do not put credentials, patient data, or other sensitive values in this starter.

## Security defaults

- Helmet security headers and disabled Express fingerprint header
- Exact-origin CORS allowlist
- JSON body size cap
- Per-IP API rate limit
- No-store API responses
- Generic client errors with server-side error logging outside tests
- Runtime validation for environment configuration

Before deploying, configure a production CORS allowlist and review hosting-specific proxy and rate-limit settings.
