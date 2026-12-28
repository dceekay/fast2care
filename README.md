# Fast to Care

Fast to Care is a starter for a pharmacy, diagnostics center, and clinic website. The web app and API are separate projects:

- `frontend/` — React + Vite web application
- `backend/` — TypeScript + Express API

## Start locally

Open two terminals.

Terminal 1 — API:

```powershell
cd backend
Copy-Item .env.example .env
npm install
npm run dev
```

Terminal 2 — web app:

```powershell
cd frontend
npm install
npm run dev
```

Vite prints the local frontend URL (normally `http://localhost:5173`). The API defaults to `http://localhost:3001` and currently exposes `GET /api/health` and `GET /api/services`.

This is a starting point, not a patient portal. It does not collect medical or payment information. Replace placeholder contact details and service information with verified business details before publishing.
