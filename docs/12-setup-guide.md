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

### A9. Connect the webhook (do this in Part C, step C8, once the app and ngrok are running)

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

## Part C: Run Storemate on your computer and test it in the Shopify admin

How the pieces connect while you test:

```
Shopify admin  ──(tunnel the Shopify CLI creates for you)──►  Storemate on your computer (port 3000)
WhatsApp/Meta  ──(your ngrok address, never changes)────────►  Storemate on your computer (port 3000)
```

You keep **three windows** open while testing: Docker Desktop (the database), the **app** terminal and the **ngrok** terminal.

Commands below are for a Mac. Windows differences are noted as **Windows:**.

### C1. Open a terminal

- **Mac**: press Cmd + Space, type `Terminal`, press Enter.
- **Windows**: press Start, type `PowerShell`, open **Windows PowerShell**.

Type each command and press Enter. A line starting with `#` is a comment; you don't need to type it.

### C2. Install the tools (one time)

1. **Node.js 22**: go to nodejs.org → download the **LTS** installer (version 22 or newer) → run it. Check it worked:
   ```bash
   node -v      # should print v22.x or higher
   ```
2. **Git**: Mac: run `git --version`; if it isn't installed, macOS offers to install it, so accept. **Windows**: install from git-scm.com with the default options.
3. **Docker Desktop**: download from docker.com/products/docker-desktop → install → **open Docker Desktop and leave it running** (whale icon in the menu bar / system tray).
4. **Shopify CLI**:
   ```bash
   npm install -g @shopify/cli@latest
   shopify version     # prints a version number
   ```
   If the Mac says "permission denied", run `sudo npm install -g @shopify/cli@latest` and enter your Mac password.
5. **ngrok**:
   - **Mac**: install Homebrew first if you don't have it (copy the one-line command from brew.sh, run it, and follow the "Next steps" it prints), then:
     ```bash
     brew install ngrok
     ```
   - **Windows**: `winget install ngrok.ngrok` in PowerShell, or install "ngrok" from the Microsoft Store.
   - Check: `ngrok version`.

### C3. Set up your ngrok account (one time)

1. Go to **ngrok.com** → **Sign up** (free) → confirm your email.
2. In the ngrok dashboard, open **Getting Started → Your Authtoken**. Copy the command shown there. It looks like:
   ```bash
   ngrok config add-authtoken 2abcDEF...your-token...
   ```
   Paste it in the terminal and press Enter. You should see `Authtoken saved to configuration file`.
3. In the dashboard, open **Domains**. Free accounts get **one free address** that never changes, like `quiet-otter-1234.ngrok-free.app`. If the list is empty, click **New Domain** / **Create Domain** to claim it. **Copy this address**; it's your ngrok address from now on.

### C4. Get the Storemate code (one time)

```bash
cd ~                       # your home folder (Windows: cd $HOME)
git clone https://github.com/saandhyganeriwala/hello-world.git
cd hello-world
git checkout claude/eager-einstein-5fok7o
cd apps/shopify-app
npm install                # takes a minute or two
```

Every later command runs from this `apps/shopify-app` folder. To get back to it in a new terminal: `cd ~/hello-world/apps/shopify-app`.

### C5. Database and settings (one time)

1. Make sure Docker Desktop is running, then start the database:
   ```bash
   docker compose up -d
   ```
   The first time it downloads Postgres; then it prints `Started`.
2. Create your settings file:
   ```bash
   cp .env.example .env       # Windows: copy .env.example .env
   ```
3. Make up a webhook password (the "verify token" for Meta):
   ```bash
   openssl rand -hex 16       # prints something like 4f9c1a...; copy it
   ```
   **Windows**: any random mix of 20+ letters and numbers works; type one yourself.
4. Open `.env` in a text editor: run `open -e .env` on a Mac, or `notepad .env` on Windows. Fill in:

   | Line | What to put |
   |---|---|
   | `DATABASE_URL=` | leave as it is |
   | `SHOPIFY_API_KEY=`, `SHOPIFY_API_SECRET=`, `SHOPIFY_APP_URL=` | leave empty (the Shopify CLI fills them) |
   | `WHATSAPP_DISPLAY_NUMBER=` | your WhatsApp number, e.g. `+91 98100 00000` |
   | `WHATSAPP_PHONE_NUMBER_ID=` | from Meta API Setup (A8) |
   | `WHATSAPP_ACCESS_TOKEN=` | the permanent token (A7) |
   | `META_APP_SECRET=` | Meta App settings → Basic → App secret |
   | `WHATSAPP_VERIFY_TOKEN=` | the password from step 3 |
   | `ANTHROPIC_API_KEY=` | your Claude API key (console.anthropic.com → API keys) |
   | `PLAN_OVERRIDE=` | `group` while testing (`solo` to see the Solo experience) |
   | `SUPPORT_EMAIL=` | your support email |

   Save and close the file. Never share it or commit it (git already ignores it).

### C6. Start Storemate (every time you test) — terminal 1

```bash
cd ~/hello-world/apps/shopify-app
npm run dev
```

The **first time** only:

1. It asks you to log in: press Enter, log in to your Shopify Partner account in the browser that opens, then come back to the terminal.
2. **"Create this project as a new app on Shopify?"** → choose **Yes, create it as a new app** → name it `Storemate`.
3. **Which store?** → pick the dev store from Part B.
4. If it asks to update the app URLs automatically → **Yes**.

It then sets up the database, creates a secure Shopify tunnel by itself and starts the app. When it's ready you'll see a line like `Preview URL: https://...` and `Press p to open`.

- Press **p**. Your dev store's admin opens and asks you to **install Storemate**. Review the permissions and click **Install**.
- Storemate's **Home** page now shows inside the Shopify admin.
- Leave this terminal running. Ctrl + C stops the app.

The first run also adds your app's ID to `shopify.app.toml`. That's expected; keep it.

### C7. Start ngrok (every time you test) — terminal 2

Open a **second** terminal window (Cmd + N in Terminal, or a new PowerShell window) and run, using your address from C3:

```bash
ngrok http 3000 --url https://quiet-otter-1234.ngrok-free.app
```

You should see a screen with `Session Status  online` and
`Forwarding  https://quiet-otter-1234.ngrok-free.app -> http://localhost:3000`. Leave it running.

If ngrok says the `--url` flag is unknown (older version), use `--domain quiet-otter-1234.ngrok-free.app` instead, or update ngrok.

**Check it works**: open this in your browser, with your address and your verify token:

```
https://quiet-otter-1234.ngrok-free.app/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=YOUR_VERIFY_TOKEN&hub.challenge=hello
```

ngrok first shows a free-plan warning page; click **Visit Site**. The page should then show just **hello**.

| You see | Meaning |
|---|---|
| `hello` | Everything is connected |
| `Forbidden` | The verify token in the link doesn't match `.env`; fix `.env` and restart terminal 1 |
| ngrok error `ERR_NGROK_8012` | Storemate isn't running; check terminal 1 |
| `Blocked request. This host is not allowed` | Pull the latest code (`git pull`) and restart terminal 1 |

### C8. Connect Meta's webhook (one time)

In the Meta App Dashboard (the "Configure Webhooks" screen, or Use cases → Customize → Configuration):

1. **Callback URL**: `https://quiet-otter-1234.ngrok-free.app/webhooks/whatsapp` (your address)
2. **Verify token**: your verify token from `.env`
3. Leave "Attach a client certificate" **off**. Click **Verify and save**.
4. Subscribe to the fields `messages`, `group_lifecycle_update`, `group_participants_update`, `group_settings_update`, `group_status_update`.
5. **Publish the Meta app** (A14). Until it's published, Meta only sends test webhooks, not real messages from your phone.

Because your ngrok address never changes, you won't need to change this again.

### C9. Test checklist

1. **Connect WhatsApp**: Home → step 1 → **Open WhatsApp** (or scan the QR with your phone) → send the prefilled message. The step turns green and your phone gets the welcome message.
2. **Ask about sales**: "How were sales this week?"
3. **Add a product**: send 2–3 photos, then "Cotton kurta, 799, sizes S M L, 10 each". You get a preview, a short summary and **Publish / Keep as draft** buttons. Tap **Publish**, then check Products in the admin.
4. **Change a price**: "Increase kurta price by 10%" → **Approve** → check the product → reply `UNDO`.
5. **Banner**: Home → "Show banners on your store" → **Open theme editor** → make sure **Storemate banner** is on → **Save**. Then send "Add a banner: Diwali sale 20% off till Sunday" → **Approve** → view the storefront (the dev store password is under Online Store → Preferences).
6. **Shipping and discounts**: "Free shipping above 999", "Create a 10% code DIWALI10" → approve.
7. **Activity** page: approvals and history with Undo. **Settings**: numbers, preferences, summaries.
8. **Group plan** (`PLAN_OVERRIDE=group`): Home → **Create your team group**. This only works once the number has Official Business Account status (A13); before that you'll see "The group couldn't be created".

Watch terminal 1 while testing: lines starting with `[whatsapp]`, `[agent]` or `[worker]` show what Storemate is doing, and errors appear there.

### C10. Every time after the first

1. Open Docker Desktop. The database starts with it; if not, run `docker compose up -d`.
2. Terminal 1: `cd ~/hello-world/apps/shopify-app` then `npm run dev`, then press **p**.
3. Terminal 2: `ngrok http 3000 --url https://<your-address>`.

To get code updates: stop the app (Ctrl + C), run `git pull`, then `npm install` and `npm run dev`.

### C11. If something doesn't work

| Symptom | Fix |
|---|---|
| Meta says the callback URL couldn't be verified | Terminals 1 and 2 must both be running; the verify token must match `.env` exactly; restart terminal 1 after editing `.env`. |
| Messages to the number get no reply | Publish the Meta app; check the `messages` field is subscribed; run the `subscribed_apps` call (A9.5); watch terminal 1 for `[whatsapp]` lines. |
| "Storemate needs an active plan" | Set `PLAN_OVERRIDE=group` (or `solo`) in `.env` and restart terminal 1. |
| "Sorry, something went wrong" replies | Check `ANTHROPIC_API_KEY`; terminal 1 shows the error. |
| `Can't reach database server` | Open Docker Desktop, run `docker compose up -d`, restart terminal 1. |
| `Port 3000 is already in use` | Another program uses port 3000. Close it, or restart the computer. |
| Banner doesn't show | The app embed must be on and saved in the theme editor, and the banner approved. |

### C12. Later: a hosted test server

Once things work locally, deploy to Railway (or similar) with a Postgres database, set the same environment variables there plus `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, `SHOPIFY_APP_URL`, and `SCOPES`, then run `shopify app deploy` and point Meta's webhook at the hosted URL. Then you no longer need ngrok or a computer that stays on.
