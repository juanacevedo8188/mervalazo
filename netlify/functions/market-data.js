// netlify/functions/market-data.js
//
// Junta varias fuentes públicas y gratuitas en un solo JSON prolijo
// para que el frontend haga un solo fetch() en vez de pegarle a cada API.
//
// Fuentes:
//  - dolarapi.com            -> dólar oficial / MEP / CCL / blue (documentada y estable)
//  - data912.com             -> bonos soberanos y CEDEARs de BYMA (API pública, no oficial,
//                               el propio proveedor aclara que NO es tiempo real estricto,
//                               tiene cacheo de Cloudflare de ~2hs)
//  - api.argentinadatos.com  -> riesgo país y rendimientos en pesos (documentada, estable)
//
// Cache: guardamos el último resultado bueno en memoria (dura mientras la
// función esté "caliente") para no romper la pantalla si una fuente falla.

let lastGood = null;

exports.handler = async function () {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=30",
  };

  try {
    const [dolares, bonos, cedears, riesgoPais, rendimientosPesos] = await Promise.allSettled([
      fetchJSON("https://dolarapi.com/v1/dolares"),
      fetchJSON("https://data912.com/live/arg_bonds"),
      fetchJSON("https://data912.com/live/arg_cedears"),
      fetchJSON("https://api.argentinadatos.com/v1/finanzas/indices/riesgo-pais/ultimo"),
      fetchJSON("https://api.argentinadatos.com/v1/finanzas/fci/otros/ultimo"),
    ]);

    const payload = {
      actualizado: new Date().toISOString(),
      dolar: dolares.status === "fulfilled" ? mapDolares(dolares.value) : null,
      bonos: bonos.status === "fulfilled" ? mapBonos(bonos.value) : null,
      cedears: cedears.status === "fulfilled" ? mapCedears(cedears.value) : null,
      riesgo_pais: riesgoPais.status === "fulfilled" ? mapRiesgoPais(riesgoPais.value) : null,
      rendimientos_pesos: rendimientosPesos.status === "fulfilled" ? mapRendimientos(rendimientosPesos.value) : null,
    };

    const huboAlgunDato = payload.dolar || payload.bonos || payload.cedears || payload.riesgo_pais || payload.rendimientos_pesos;
    if (!huboAlgunDato && lastGood) {
      return { statusCode: 200, headers, body: JSON.stringify(lastGood) };
    }

    lastGood = payload;
    return { statusCode: 200, headers, body: JSON.stringify(payload) };
  } catch (err) {
    if (lastGood) {
      return { statusCode: 200, headers, body: JSON.stringify(lastGood) };
    }
    return {
      statusCode: 502,
      headers,
      body: JSON.stringify({ error: "No se pudo obtener datos de mercado", detalle: String(err) }),
    };
  }
};

async function fetchJSON(url) {
  const res = await fetch(url, { headers: { "User-Agent": "mervalazo-site/1.0" } });
  if (!res.ok) throw new Error(`${url} respondió ${res.status}`);
  return res.json();
}

function mapDolares(data) {
  const porCasa = {};
  for (const d of data) {
    porCasa[d.casa] = { compra: d.compra, venta: d.venta, actualizado: d.fechaActualizacion };
  }
  return {
    oficial: porCasa.oficial?.venta ?? null,
    blue: porCasa.blue?.venta ?? null,
    mep: porCasa.bolsa?.venta ?? null,
    ccl: porCasa.contadoconliqui?.venta ?? null,
  };
}

function mapBonos(data) {
  if (!Array.isArray(data)) return null;
  return data.slice(0, 8).map((b) => ({
    ticker: b.symbol ?? b.ticker ?? "?",
    precio: b.c ?? b.px_bid ?? b.last ?? null,
    var_dia: b.pct_change ?? b.change_pct ?? null,
  }));
}

function mapCedears(data) {
  if (!Array.isArray(data)) return null;
  return data.slice(0, 8).map((c) => ({
    ticker: c.symbol ?? c.ticker ?? "?",
    precio: c.c ?? c.px_bid ?? c.last ?? null,
    var_dia: c.pct_change ?? c.change_pct ?? null,
  }));
}

function mapRiesgoPais(data) {
  if (!data) return null;
  return { valor: data.valor ?? null, fecha: data.fecha ?? null };
}

function mapRendimientos(data) {
  if (!Array.isArray(data)) return null;
  return data
    .filter((r) => r.tna != null)
    .sort((a, b) => (b.tna ?? 0) - (a.tna ?? 0))
    .slice(0, 3)
    .map((r) => ({ nombre: r.fondo, tna: r.tna, tea: r.tea }));
}
