# Sandbox setup (not live)

This repository uses Cloudflare Pages with Pages Functions and D1. The website and test checkout do not collect real money. Do not change the link to live mode until Stripe explicitly approves this reward-based fundraising campaign, tax classification is resolved, and the production fulfillment, privacy, refund, accounting, and email workflows are tested.

## Cloudflare setup
1. Create a free Cloudflare account or use an existing one. From Workers & Pages, create a Pages project using the GitHub repository Millionaire-Estates/million-dollar-experiment. Use the main branch, no framework preset, no build command, and output directory public.
2. Create a D1 database named million-dollar-experiment-test and run schema.sql. In the Pages project settings, bind it as DB. Do not store secrets in Git.
3. Set STRIPE_PAYMENT_LINK_ID to the sandbox payment link's plink_ identifier (not the public checkout URL); set STRIPE_SECRET_KEY to a sandbox secret via Cloudflare's encrypted secrets interface. Use a least-privilege restricted key if supported; if using one, update the test-only prefix validation accordingly.
4. In Stripe sandbox, create a webhook event destination at https://YOUR-PAGES-HOST/api/webhook. Select checkout.session.completed and checkout.session.async_payment_succeeded. Save its signing secret as STRIPE_WEBHOOK_SECRET in Cloudflare, then redeploy.
5. Edit Stripe's sandbox payment link After payment settings to redirect to https://YOUR-PAGES-HOST/?session_id={CHECKOUT_SESSION_ID}. Preserve the literal placeholder. Make a new test payment and verify certificate and print-to-PDF. Retry the same session to verify stable numbering; test rejected/other-link/unpaid sessions and webhook retries.

## Deliberate limits
- A test payment produces a clearly marked test certificate. All public statistics show no real contributions in sandbox.
- The database holds only a session identifier, amount, and time. The provided name is privately retrieved from Stripe on demand. No supporter names are posted publicly.
- No automated email delivery yet. The checkout redirect offers a print/save-to-PDF certificate; real email delivery and recovery require their own verified workflow and provider.
- Live mode is hard-disabled in code. Before launch implement separate live database, verified live stats (including refunds/chargebacks), secure certificate links/recovery and transactional email, proper privacy/support policies, rate limits, and verified Stripe eligibility. Keep production and preview environments separate.
- Actual usage limits and provider costs must be checked before scaling to one million payments; no hosting or domain purchase is required for initial sandbox setup.
