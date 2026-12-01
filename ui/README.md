# UI prototype

Standalone React prototype for reviewing the 38 desktop screens.
It uses local sample data only; API, authentication, and business rules are not
connected. The screen picker in the header is a reviewer control.

```powershell
npm ci
npm run dev
```

Open the Vite URL (normally `http://localhost:5174`). Build check:

```powershell
npm run build
```

The production app remains in `../frontend/`. Once the UI is approved, migrate
the reusable layout and screen components into that app and connect its existing
API client and authentication context.
