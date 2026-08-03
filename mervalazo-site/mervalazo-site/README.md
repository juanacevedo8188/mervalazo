# Mervalazo — sitio + datos en vivo

## Qué es cada cosa
- `index.html` → la página (la versión "amigable" que ya vimos), ahora conectada a datos reales.
- `netlify/functions/market-data.js` → función serverless que junta dólar (dolarapi.com) + bonos y CEDEARs (data912.com) en un solo JSON.
- `netlify.toml` → le dice a Netlify dónde están las funciones y redirige `/api/market-data` a la función.

## Cómo probarlo en tu compu (opcional)
```
npm install -g netlify-cli
netlify dev
```
Esto levanta el sitio + la función localmente en `http://localhost:8888`.

## Cómo deployarlo (gratis)
1. Subí esta carpeta a un repo de GitHub (público o privado, da igual).
2. Entrá a [app.netlify.com](https://app.netlify.com) → "Add new site" → "Import an existing project" → elegí el repo.
3. Netlify va a detectar el `netlify.toml` solo. No hace falta build command ni carpeta de publish especial.
4. Deploy. Listo — la función queda en `tu-sitio.netlify.app/.netlify/functions/market-data` y el sitio la consume sola vía `/api/market-data`.

## Cosas para revisar una vez deployado
- **Campos de data912**: es una API pública pero no oficial — el proveedor mismo aclara que los nombres de campo pueden no ser 100% estables. Si al deployar ves que bonos/CEDEARs no traen precio, abrí `tu-sitio.netlify.app/.netlify/functions/market-data` directo en el navegador, mirá el JSON crudo y ajustá el mapeo en `mapBonos` / `mapCedears` dentro de `market-data.js`.
- **Frecuencia de refresco**: el HTML pide datos nuevos cada 60 segundos (`REFRESCO_MS` en el script). El dólar y los bonos alcanzan con eso; si en algún momento sumás algo que cambia más rápido, bajá ese número.
- **Rendimientos de FCI (CAFCI)**: todavía no está conectado en esta primera versión — quedó afuera porque requiere parsear el sitio de CAFCI en vez de pegarle a un JSON directo. Es el siguiente paso natural una vez que este esqueleto esté funcionando.
