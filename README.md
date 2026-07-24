Berth Portal — Local demo

Quick start
1. Copy all files into a folder.
2. npm install
3. npm run start
4. Visit http://localhost:3000

Settings / API keys
- Open Settings in the app.
- Paste your Freightos API key and Anthropic (Claude) key (and Stripe secret key if you want to test Checkout).
- This demo saves them to config.json on the server. For production, set environment variables instead:
  - FREIGHTOS_API_KEY
  - ANTHROPIC_API_KEY
  - STRIPE_SECRET_KEY

Production deployment notes
- Use environment variables (Vercel/Heroku/AWS) instead of config.json.
- Ensure server-side endpoints remain server-only. Never embed provider keys in client JS.
- For payments and marketplace routing, use Stripe Connect with connected accounts and application_fee to capture the broker margin.

Stripe Connect example
- Demonstrated in /api/create-checkout. To implement properly:
  - Use OAuth to onboard connected accounts.
  - Create Checkout sessions with payment_intent_data.transfer_data.destination and application_fee_amount.
  - Handle webhooks (payment_intent.succeeded) to record completed deals and update balances.

Legal & compliance
- Before acting as a broker/operator, consult legal counsel for contracting, liability, insurance, and tax implications.
