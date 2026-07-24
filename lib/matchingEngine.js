function sampleNormal(mean = 0, sd = 1) {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return z * sd + mean;
}

async function runMatchingEngine({ shipperRequest = {}, carrierInventory = [], marketData = {}, options = {} }) {
  const iterations = options.iterations || 1500;
  const slots = carrierInventory.map(c => ({ carrier: c, scores: [], spreads: [], cuts: [] }));
  const baseMarketRate = marketData?.freightos?.rate || marketData?.xeneta?.index || shipperRequest?.target_rate || 2000;

  for (let i = 0; i < iterations; i++) {
    const shock = sampleNormal(0, 0.05);
    const instRate = baseMarketRate * (1 + shock);
    slots.forEach(s => {
      const c = s.carrier;
      const carrierRate = c.rate || c.proposed_rate || instRate * (1 + (c.premium_pct || 0)/100);
      const rateDiff = (instRate - carrierRate) / Math.max(1, instRate);
      const capacityFactor = Math.min(1, (c.available_slots || 10) / Math.max(1, shipperRequest?.boxes || 1));
      const raw = 0.6 * Math.max(0, rateDiff + 0.1) + 0.4 * capacityFactor + sampleNormal(0, 0.05);
      const prob = Math.max(0, Math.min(1, raw));
      const shipperWilling = shipperRequest?.max_rate || instRate;
      const gross = Math.max(0, shipperWilling - carrierRate);
      const brokerPct = options.brokerPct ?? 0.15;
      const brokerCut = gross * brokerPct;
      s.scores.push(raw);
      s.spreads.push(gross);
      s.cuts.push(brokerCut);
    });
  }

  const result = slots.map(s => {
    const meanScore = s.scores.reduce((a,b) => a+b,0)/s.scores.length;
    const meanGross = s.spreads.reduce((a,b) => a+b,0)/s.spreads.length;
    const meanCut = s.cuts.reduce((a,b) => a+b,0)/s.cuts.length;
    return {
      carrierId: s.carrier.id || s.carrier.cr || s.carrier.name,
      carrier: s.carrier,
      score: meanScore,
      probability: Math.round(meanScore * 100),
      expectedGrossSpread: Math.round(meanGross),
      brokerCut: Math.round(meanCut)
    };
  }).sort((a,b) => b.score - a.score);

  return result;
}

module.exports = { runMatchingEngine };
