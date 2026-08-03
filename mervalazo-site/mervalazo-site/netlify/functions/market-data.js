// netlify/functions/market-data.js
//
// Junta varias fuentes públicas y gratuitas en un solo JSON prolijo
// para que el frontend haga un solo fetch() en vez de pegarle a cada API.
//
// Fuentes:
//  - dolarapi.com          -> dólar oficial / MEP / CCL / blue (documentada y estable)
//  - data912.com           -> bonos soberanos y CEDEARs de BYMA (API pública, no oficial,
//                             el propio proveedor aclara que NO es tiempo real estricto,
//                             tiene cacheo de Cloudflare de ~2hs)
//
// Cache: guardamos el último resultado bueno en memoria (dura mientras la
// función esté "caliente") para no romper la pantalla si una fuente falla.

let lastGood = null;

exports.handler = async function () {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=30", // el navegador puede cachear 30s
  };

  try {
    const [dolares, bonos, cedears] = await Promise.allSettled([
      fetchJSON("https://dolarapi.com/v1/dolares"),
      fetchJSON("https://data912.com/live/arg_bonds"),
      fetchJSON("https://data912.com/live/arg_cedears"),
    ]);

    const payload = {
      actualizado: new Date().toISOString(),
      dolar: dolares.status === "fulfilled" ? mapDolares(dolares.value) : null,
      bonos: bonos.status === "fulfilled" ? mapBonos(bonos.value) : null,
      cedears: cedears.status === "fulfilled" ? mapCedears(cedears.value) : null,
    };

    // Si TODO falló, devolvemos el último dato bueno que tengamos guardado
    const huboAlgunDato = payload.dolar || payload.bonos || payload.cedears;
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

// dolarapi.com devuelve un array de objetos { casa, nombre, compra, venta, fechaActualizacion }
function mapDolares(data) {
  const porCasa = {};
  for (const d of data) {
    porCasa[d.casa] = { compra: d.compra, venta: d.venta, actualizado: d.fechaActualizacion };
  }
  return {
    oficial: porCasa.oficial?.venta ?? null,
    blue: porCasa.blue?.venta ?? null,
    mep: porCasa.bolsa?.venta ?? null, // dolarapi llama "bolsa" al MEP
    ccl: porCasa.contadoconliqui?.venta ?? null,
  };
}

// data912 es una API no oficial/no documentada oficialmente: el formato exacto de
// cada item puede variar. Mapeamos los nombres de campo más comunes que devuelve
// hoy (symbol/px_bid/px_ask/c) y dejamos "raw" por si hay que ajustar mapeo.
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
