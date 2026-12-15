# TRANSIX – utas felület (React + Vite)
npm install
npm run dev   # http://localhost:8443

Az API-hívások a /api útvonalon mennek, a vite.config.js proxyja továbbítja az Azure-os API-ra.
Ha a Swaggerben más a végpontok útvonala vagy a mezőnevek, csak a src/api.js-t kell módosítani (ENDPOINTS és normTrip).
