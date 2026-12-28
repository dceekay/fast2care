# Fast to Care — Frontend

React 19 + TypeScript + Vite public website for the Fast to Care pharmacy, diagnostics center, and clinic.

## Local development

```powershell
npm install
npm run dev
```

Vite prints the local URL when the server is ready. `npm run build` type-checks and builds the production bundle; `npm run lint` runs Oxlint.

## Source layout

- `src/pages/` — page-level composition
- `src/components/layout/` — site header, footer, and brand
- `src/components/sections/` — reusable landing page sections
- `src/components/ui/` — shared interface primitives
- `src/data/` — content data, including the service catalog
- `src/assets/` — imported, bundled assets

Keep contact details and service information as verified content before publishing. This public site does not collect health information or provide diagnosis.
