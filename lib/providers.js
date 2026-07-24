const axios = require('axios');

// Demo provider wrappers. They will only be called if keys are present in environment (server sets from config.json)
async function fetchFreightos(shipperRequest) {
  const key = process.env.FREIGHTOS_API_KEY;
  if (!key) throw new Error('FREIGHTOS_KEY_MISSING');
  // Replace with Freightos developer docs for exact endpoint and body
  const url = 'https://api.freightos.com/v1/rates/search';
  const res = await axios.post(url, shipperRequest, { headers: { Authorization: `Bearer ${key}` } });
  return res.data;
}

async function fetchXeneta() {
  const key = process.env.XENETA_API_KEY;
  if (!key) throw new Error('XENETA_KEY_MISSING');
  const url = 'https://api.xeneta.com/v2/indices';
  const res = await axios.get(url, { headers: { Authorization: `Bearer ${key}` } });
  return res.data;
}

async function fetchMarineTraffic(params) {
  const key = process.env.MARINETRAFFIC_API_KEY;
  if (!key) throw new Error('MARINETRAFFIC_KEY_MISSING');
  const url = 'https://services.marinetraffic.com/api/exportvessels/v:3/';
  const res = await axios.get(url, { params: { ...params, key } });
  return res.data;
}

async function aggregateMarketData({ shipperRequest = {}, carrierInventory = [] }) {
  const out = {};
  // Run each provider only if a key exists in environment (server sets from config.json)
  const promises = [];
  if (process.env.FREIGHTOS_API_KEY) promises.push(fetchFreightos(shipperRequest).then(d => out.freightos = d).catch(e => out.freightos = { error: e.message }));
  if (process.env.XENETA_API_KEY) promises.push(fetchXeneta().then(d => out.xeneta = d).catch(e => out.xeneta = { error: e.message }));
  if (process.env.MARINETRAFFIC_API_KEY) promises.push(fetchMarineTraffic({}).then(d => out.marinetraffic = d).catch(e => out.marinetraffic = { error: e.message }));
  await Promise.allSettled(promises);
  out._meta = { timestamp: new Date().toISOString(), enabled: {
    freightos: !!process.env.FREIGHTOS_API_KEY,
    xeneta: !!process.env.XENETA_API_KEY,
    marinetraffic: !!process.env.MARINETRAFFIC_API_KEY
  }};
  return out;
}

module.exports = { aggregateMarketData };
