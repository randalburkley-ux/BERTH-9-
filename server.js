const express = require('express');
const path = require('path');
const bodyParser = require('body-parser');
const fs = require('fs-extra');
const { aggregateMarketData } = require('./lib/providers');
const { runMatchingEngine } = require('./lib/matchingEngine');
const { askLLM } = require('./lib/llmClients');
const stripeLib = require('stripe');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

const CONFIG_PATH = path.join(__dirname, 'config.json');

async function readConfig() {
  try {
    return await fs.readJson(CONFIG_PATH);
  } catch {
    return {};
  }
}
async function writeConfig(obj) {
  await fs.writeJson(CONFIG_PATH, obj, { spaces: 2 });
}

// API: Save settings (demo - saves locally)
// IMPORTANT: In production use environment variables / secrets manager instead.
app.post('/api/settings', async (req, res) => {
  const { FREIGHTOS_API_KEY, ANTHROPIC_API_KEY, STRIPE_SECRET_KEY } = req.body;
  const cfg = await readConfig();
  if (FREIGHTOS_API_KEY) cfg.FREIGHTOS_API_KEY = FREIGHTOS_API_KEY;
  if (ANTHROPIC_API_KEY) cfg.ANTHROPIC_API_KEY = ANTHROPIC_API_KEY;
  if (STRIPE_SECRET_KEY) cfg.STRIPE_SECRET_KEY = STRIPE_SECRET_KEY;
  await writeConfig(cfg);
  res.json({ success: true, enabled: {
    freightos: !!cfg.FREIGHTOS_API_KEY,
    anthropic: !!cfg.ANTHROPIC_API_KEY,
    stripe: !!cfg.STRIPE_SECRET_KEY
  }});
});

// API: Top-level match run
app.post('/api/match', async (req, res) => {
  try {
    const cfg = await readConfig();
    // Apply keys from config into process.env for provider modules (simple demo)
    process.env.FREIGHTOS_API_KEY = cfg.FREIGHTOS_API_KEY;
    process.env.ANTHROPIC_API_KEY = cfg.ANTHROPIC_API_KEY;

    const { shipperRequest, carrierInventory, options } = req.body;
    const marketData = await aggregateMarketData({ shipperRequest, carrierInventory });
    const matchCandidates = await runMatchingEngine({ shipperRequest, carrierInventory, marketData, options });
    // Ask LLM for a short analysis
    const prompt = `You are a logistics broker assistant. Shipper: ${JSON.stringify(shipperRequest)}. Top matches: ${JSON.stringify(matchCandidates.slice(0,5))}`;
    const analysis = await askLLM(prompt, { context: { shipperRequest, marketData, matchCandidates } });

    res.json({ success: true, marketData, matchCandidates, analysis });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// API: Generate invoice (simple HTML download)
app.post('/api/invoice', async (req, res) => {
  try {
    const { match } = req.body;
    const invoiceId = uuidv4();
    const html = `
      <html><body>
        <h1>Invoice — ${invoiceId}</h1>
        <p>Broker: Your Portal</p>
        <h2>Match</h2>
        <pre>${JSON.stringify(match, null, 2)}</pre>
        <p>Total due: $${match.expectedGrossSpread || 0}</p>
        <p>Broker margin: $${match.brokerCut || 0}</p>
      </body></html>
    `;
    res.setHeader('Content-disposition', `attachment; filename=invoice-${invoiceId}.html`);
    res.setHeader('Content-type', 'text/html');
    res.send(html);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// API: Stripe Connect Checkout session demo
app.post('/api/create-checkout', async (req, res) => {
  try {
    const cfg = await readConfig();
    if (!cfg.STRIPE_SECRET_KEY) return res.status(400).json({ error: 'Stripe secret key not set in settings' });
    const stripe = stripeLib(cfg.STRIPE_SECRET_KEY);
    const { amountCents, currency = 'usd', connectedAccountId } = req.body;
    const session = await stripe.checkout.sessions.create({
      line_items: [{ price_data: { currency, product_data: { name: 'Freight Booking' }, unit_amount: amountCents }, quantity: 1 }],
      mode: 'payment',
      payment_method_types: ['card'],
      success_url: `${req.headers.origin || 'http://localhost:3000'}/success.html`,
      cancel_url: `${req.headers.origin || 'http://localhost:3000'}/`,
      payment_intent_data: connectedAccountId ? {
        application_fee_amount: Math.round(amountCents * 0.15),
        transfer_data: { destination: connectedAccountId }
      } : undefined
    });
    res.json({ url: session.url });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// Simple endpoint to read which keys are configured (for UI)
app.get('/api/keys', async (req, res) => {
  const cfg = await readConfig();
  res.json({
    freightos: !!cfg.FREIGHTOS_API_KEY,
    anthropic: !!cfg.ANTHROPIC_API_KEY,
    stripe: !!cfg.STRIPE_SECRET_KEY
  });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Berth portal running on http://localhost:${port}`));
