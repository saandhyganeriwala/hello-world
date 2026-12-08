# 12. Setup guide: WhatsApp Cloud API, Shopify Partner account, first test

Do these in order. Some steps wait on Meta reviews, so start Part A early.

| Waits | Typical time |
|---|---|
| Meta business verification | a few days to 2 weeks |
| Message template approval | up to 24 hours |
| Official Business Account (needed for groups) | only after 30 days on the platform, then Meta's review |

---

## Part A: WhatsApp Cloud API number (direct with Meta, no BSP)

### A0. Have these ready

- **A phone number for Storemate** that you own, with a country code, that can receive SMS or a voice call. A new mobile SIM is easiest.
  - It must **not** be on WhatsApp or the WhatsApp Business app. If it is, delete that account first (WhatsApp → Settings → Account → Delete account). After registration it can't be used in the WhatsApp app any more.
- A **Facebook account** with two-factor authentication on.
- **Business details**: legal business name, address, and documents for verification (in India typically GST certificate, Certificate of Incorporation or Udyam registration, or a utility bill in the business name).
- A **website on your own domain** showing the same business name, contact details and a **privacy policy** page, plus an email address on that domain.
- A **payment card**. Since 1 Oct 2026 Meta charges for messages beyond 1,000 free service messages a month. Without a payment method, messages past the free tier are **not delivered**.

### A1. Register as a Meta developer

1. Go to developers.facebook.com and click **Get started** (or **Log in**).
2. Accept the terms and verify your account (phone or email) when asked.

### A2. Create a business portfolio

1. Go to business.facebook.com and click **Create account**.
2. Enter the business name, your name and your business email. Confirm the email.

(You can also create it during A3, step 5.)

### A3. Create the Meta app

1. Open the App Dashboard (developers.facebook.com/apps) and click **Create App**.
2. App name: `Storemate`; add your contact email.
3. Use case: **Connect with customers through WhatsApp** → **Next**.
4. Select your business portfolio.
5. Review → **Create app**. You land on **Use cases → Customize → Quickstart**.

### A4. Send a first test message (Meta's test number)

1. Click **Start using the API** → **API Setup**.
2. Connect a **Messaging account** (Meta's new name for the WhatsApp Business account): pick one or click **Create a WhatsApp Business account**. Note the **Messaging account ID**.
3. Click **Generate access token** (temporary, about 24 hours).
4. **From**: the test number Meta created. **To**: add your own WhatsApp number and confirm the code.
5. Click **Send message**, then reply to it from your phone.

The test number works with up to 5 recipient numbers. It's fine for early development, but merchants need the real number.

### A5. Add the real Storemate number

1. On **API Setup**, click **Add phone number** (or WhatsApp Manager → Phone numbers → Add).
2. **Display name**: `Storemate`. It must match your brand and website, per Meta's display name guidelines. Choose a category and short description.
3. Verify the number with the SMS or voice code.
4. Copy its **Phone number ID** from API Setup.

### A6. Register the number for Cloud API (API call, with a 6-digit PIN)

Meta only allows this step through the API. Pick a 6-digit PIN; it becomes the number's two-step verification PIN. Keep it safe.

```bash
curl -X POST "https://graph.facebook.com/v27.0/<PHONE_NUMBER_ID>/register" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{ "messaging_product": "whatsapp", "pin": "<6-DIGIT-PIN>", "data_localization_region": "IN" }'
```

- `data_localization_region: "IN"` keeps message data at rest in India (optional, helpful for DPDP). Leave it out if you don't want it.
- Use the token from A7 (or the temporary one from A4). Success returns `{"success": true}`.
- Limit: 10 register attempts per 72 hours.

### A7. Create a permanent access token (system user)

1. business.facebook.com → **Settings** (Business settings) → **Users → System users** → **Add**.
2. Name `storemate-server`, role **Admin** → Create.
3. Click the system user → **Assign assets**:
   - **Apps → Storemate → Manage app (Full control)**.
   - Also assign the **WhatsApp account** and the **Messaging account** with full control (the Business settings screen doesn't do this automatically).
4. Reload, confirm the app shows Full control, then **Generate token**:
   - App: Storemate.
   - Expiration: **Never**.
   - Permissions: `business_management`, `whatsapp_business_management`, `whatsapp_business_messaging`.
5. Copy the token. This is `WHATSAPP_ACCESS_TOKEN`. Store it in a password manager; never put it in git or chat.

### A8. Collect the values Storemate needs

| Variable | Where |
|---|---|
| `WHATSAPP_ACCESS_TOKEN` | A7 |
| `WHATSAPP_PHONE_NUMBER_ID` | API Setup, under the real number |
| `WHATSAPP_DISPLAY_NUMBER` | The number itself, e.g. `+91 98100 00000` |
| `META_APP_SECRET` | App Dashboard → **App settings → Basic → App secret** (Show) |
| `WHATSAPP_VERIFY_TOKEN` | Any random string you choose, e.g. output of `openssl rand -hex 16` |

### A9. Connect the webhook (after Part C step C5, when the app is running)

1. App Dashboard → **Use cases → Customize → Configuration**.
2. **Callback URL**: `https://<your-public-host>/webhooks/whatsapp`.
3. **Verify token**: the same `WHATSAPP_VERIFY_TOKEN`. Click **Verify and save** (the app must be running).
4. Under **Webhook fields**, subscribe to: `messages`, `group_lifecycle_update`, `group_participants_update`, `group_settings_update`, `group_status_update` (optionally `account_alerts`).
5. If messages to the real number don't arrive, subscribe the app to the Messaging account once:

```bash
curl -X POST "https://graph.facebook.com/v27.0/<MESSAGING_ACCOUNT_ID>/subscribed_apps" \
  -H "Authorization: Bearer <WHATSAPP_ACCESS_TOKEN>"
```

### A10. Business verification (start now; it takes days)

1. Business settings → **Security Center** → **Start verification**.
2. Enter the legal name, address, phone and website exactly as on your documents, and upload them.
3. Confirm via the email, phone or domain method offered.

Verification raises messaging limits and is required for an Official Business Account.

### A11. Payment method and business profile

1. WhatsApp Manager → **Billing** (Billing Hub) → add your card.
2. WhatsApp Manager → your phone number → **Profile**: logo, description, website, email.

### A12. Message templates (for updates outside the 24-hour window)

WhatsApp Manager → **Message templates** → **Create template**, category **Utility**, language English:

| Name (put it in the env var) | Body |
|---|---|
| `storemate_sales_summary` → `WHATSAPP_TEMPLATE_SUMMARY` | `Sales update for {{1}}, {{2}}: revenue {{3}}, orders {{4}}. Reply to see details.` |
| `storemate_checkout_digest` → `WHATSAPP_TEMPLATE_CHECKOUT_DIGEST` | `{{1}} abandoned checkouts worth {{2}}. Reply and I'll draft follow-up messages.` |

Group invite: **Template Library** → **Group invite link** → tick **Group invite upon request** → pick a template → **Submit** without editing it (edits change its price category). Put its name in `WHATSAPP_TEMPLATE_GROUP_INVITE`.

### A13. Official Business Account (needed for the Group plan)

Eligibility: 30+ days on the WhatsApp Business Platform, verified business, two-step verification on, approved display name.

1. WhatsApp Manager → **Overview** → click the number → turn on two-step verification if needed.
2. **Phone numbers → Profile → Official business account → Submit request**.
3. If refused, you can reapply after 30 days.

Until this is approved, creating a team group fails (Meta error `131215`). Launch with Solo first, or show Group as "coming soon".

### A14. Make the Meta app live

App Dashboard → **App settings → Basic**: add the privacy policy URL, app icon and category, then switch the app to **Live**. Storemate uses only your own business's WhatsApp assets, so the WhatsApp permissions don't need App Review. (You only need App Review if you later onboard merchants' own numbers as a Tech Provider.)

---

## Part B: Shopify Partner account

1. Go to **partners.shopify.com** → **Join now**. Sign up with your email; business name `Storemate` (or your company). It's free.
2. In the **Partner Dashboard**, open **Settings**: complete business details, then **Payouts** and tax information (needed before you can earn from app charges).
3. Open the **Dev Dashboard** (linked from the Partner Dashboard; dev.shopify.com). Apps and dev stores are created and configured here. Distribution, pricing and the App Store listing stay in the Partner Dashboard.
4. **Create a dev store**: Dev Dashboard → **Dev stores** → **Create dev store**. Give it a name, choose to **start with test data**, and create it. This is your free test store.
5. Don't create the app by hand. The Shopify CLI creates it from the repo in Part C.

Later, before App Store submission (Partner Dashboard → Apps → Storemate):

- **Distribution → Public (Shopify App Store)**. This choice is permanent.
- **Pricing → Managed pricing**: create plans named **Solo** ($5.99) and **Group** ($9.99), with a free trial if you want. Storemate reads the plan from the subscription name.
- **API access → Protected customer data**: request name and phone access, explaining abandoned checkout follow-ups.
- **App listing**: copy, screenshots (see docs/screenshots), demo instructions for reviewers.

---

## Part C: Run Storemate and test it in your dev store's admin

### C1. Install tools on your computer

- **Node.js 22.12 or newer** (nodejs.org, or `nvm install 22`)
- **Git**
- **Docker Desktop** (runs the local database)
- **Shopify CLI**: `npm install -g @shopify/cli@latest`
- **ngrok** (free account): in the ngrok dashboard, claim your **free static domain**, e.g. `storemate-dev.ngrok-free.app`. A stable URL means you set Meta's webhook once.

### C2. Get the code

```bash
git clone https://github.com/saandhyganeriwala/hello-world.git
cd hello-world
git checkout claude/eager-einstein-5fok7o
cd apps/shopify-app
npm install
```

### C3. Database and settings

```bash
docker compose up -d          # local Postgres on port 5432
cp .env.example .env
```

Edit `.env`:

| Variable | Value |
|---|---|
| `DATABASE_URL` | keep the default `postgresql://postgres:postgres@localhost:5432/storemate` |
| `SHOPIFY_*` | leave empty (the CLI fills them) |
| `WHATSAPP_*`, `META_APP_SECRET` | from A8 (leave empty to test the admin without WhatsApp: messages are then only logged) |
| `ANTHROPIC_API_KEY` | your Claude API key (Claude Console → API keys), billed to Platform credits |
| `PLAN_OVERRIDE` | `group` while testing (until Managed Pricing is set up), or `solo` to test the Solo experience |
| `SUPPORT_EMAIL` | your support address |

### C4. Start the tunnel (keep this terminal open)

```bash
ngrok http --url=storemate-dev.ngrok-free.app 3000
```

### C5. Start the app (second terminal, in `apps/shopify-app`)

```bash
npm run dev -- --tunnel-url https://storemate-dev.ngrok-free.app:3000
```

On the first run the CLI:

1. Opens a browser to log in to your Shopify Partner account.
2. Asks **"Create this project as a new app on Shopify?"** → **Yes**, name `Storemate`. It writes the app's `client_id` into `shopify.app.toml`. Commit that change.
3. Asks which **dev store** to use → pick the one from B4.
4. Updates the app URLs, applies the database migrations, starts the server and the banner theme extension.

Press **p** (or open the preview URL shown) → Shopify asks you to **install Storemate** on the dev store and shows the permissions → **Install**. The Storemate **Home** page opens inside the Shopify admin.

Now do **A9** (Meta webhook) with `https://storemate-dev.ngrok-free.app/webhooks/whatsapp`.

### C6. Test checklist

1. **Connect WhatsApp**: Home → step 1 → **Open WhatsApp** (or scan the QR) → send the prefilled message. The step turns green and your phone gets the welcome message.
2. **Ask about sales**: "How were sales this week?"
3. **Add a product**: send 2–3 photos, then "Cotton kurta, 799, sizes S M L, 10 each". You get a preview, a short summary and **Publish / Keep as draft** buttons. Tap **Publish**, then check Products in the admin.
4. **Change a price**: "Increase kurta price by 10%" → **Approve** → check the product → reply `UNDO`.
5. **Banner**: Home → step "Show banners on your store" → **Open theme editor** → make sure **Storemate banner** is on → **Save**. Then send "Add a banner: Diwali sale 20% off till Sunday" → **Approve** → view the storefront (the dev store password is under Online Store → Preferences).
6. **Shipping and discounts**: "Free shipping above 999", "Create a 10% code DIWALI10" → approve.
7. **Activity** page: approvals and history with Undo. **Settings**: numbers, preferences, summaries.
8. **Group plan** (`PLAN_OVERRIDE=group`): Home → **Create your team group**. This only works once the number has Official Business Account status (A13). Before that you'll see "The group couldn't be created".

### C7. If something doesn't work

| Symptom | Fix |
|---|---|
| Meta says the callback URL couldn't be verified | The app must be running; `WHATSAPP_VERIFY_TOKEN` in `.env` must equal Meta's Verify token; restart `npm run dev` after editing `.env`. |
| Messages to the number get no reply | Check the `messages` webhook field is subscribed (A9.4), run the `subscribed_apps` call (A9.5), and watch the terminal for `[whatsapp]` log lines. |
| "Storemate needs an active plan" | Set `PLAN_OVERRIDE=group` (or `solo`) in `.env` and restart. |
| "Sorry, something went wrong" replies | Check `ANTHROPIC_API_KEY`; the terminal shows the error. |
| Database errors on start | `docker compose up -d`, then `npx prisma migrate deploy`. |
| Banner doesn't show | The app embed must be on and saved in the theme editor, and the banner approved. |

### C8. Later: a hosted test server

Once things work locally, deploy to Railway (or similar) with a Postgres database, set the same environment variables there plus `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, `SHOPIFY_APP_URL`, and `SCOPES`, then run `shopify app deploy` and point Meta's webhook at the hosted URL.
