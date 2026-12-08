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

## Part C: Run Storemate and see it in your Shopify admin (beginner version)

### First, what are all these pieces?

- **Storemate** is a small program. While you are testing, it runs **on your own computer**. Later it moves to an always-on cloud server.
- **The Shopify admin** shows Storemate's pages (Home, Activity, Settings), but those pages actually come from the Storemate program on your computer.
- **Terminal** is a window where you type short commands instead of clicking buttons. You'll type four commands in total.
- **Shopify CLI** is a free helper program from Shopify. When Storemate starts, the CLI:
  1. logs you in and creates the "Storemate" app in your Shopify account (first time only),
  2. starts Storemate on your computer,
  3. connects it to your test store, so Storemate appears inside your Shopify admin.
  It is installed automatically with Storemate, so you don't install it yourself.
- **ngrok** gives your computer a public web address, like a forwarding post box. Your computer can't normally be reached from the internet, but WhatsApp needs somewhere to deliver the messages people send to Storemate. Meta delivers them to your ngrok address (for example `quiet-otter-1234.ngrok-free.app`), and ngrok passes them on to Storemate on your computer. Storemate's start command opens ngrok for you, so you don't install it either.
- **Neon** is a free online database: Storemate's notebook for settings, connected numbers and history.
- **Your settings** (database address, keys, tokens) are saved in a file called `.env` on your computer only.

```
Your Shopify admin ──► (Shopify CLI connection) ──┐
                                                  ├──► Storemate on your computer ──► Neon database
WhatsApp messages  ──► (your ngrok address) ──────┘
```

While you test, your computer must be on and the Terminal window open. When you close it, Storemate stops replying until you start it again.

### C1. Create the free accounts and copy what you need (websites only)

Keep a note open and paste each item into it.

1. **Database (Neon)**: go to neon.tech → **Sign up** → **Create project** (name `storemate`, region **Asia Pacific (Singapore)**) → click **Connect** → switch **Connection pooling** OFF → **copy** the connection string. It starts with `postgresql://`.
2. **ngrok**: go to ngrok.com → **Sign up**.
   - Copy your **authtoken**: dashboard → Getting Started → Your Authtoken → copy just the long token.
   - Copy your **address**: dashboard → Domains. If the list is empty, click **Create Domain**. It looks like `quiet-otter-1234.ngrok-free.app`.
3. **Claude key**: go to console.anthropic.com → **API keys** → **Create key** → copy it. It starts with `sk-ant-`.
4. **From Meta** (Part A): Phone number ID, permanent access token, App secret, and your Storemate WhatsApp number.

### C2. Install Node.js (one time)

Go to **nodejs.org** → click the big **LTS** download button → open the downloaded file → click **Continue / Next** until it finishes. Node.js is what runs Storemate. This is the only program you install.

### C3. Download Storemate (one time)

1. Go to **github.com/saandhyganeriwala/hello-world** (log in to GitHub).
2. Click the branch button (it says **main**) → choose **claude/eager-einstein-5fok7o**.
3. Click the green **Code** button → **Download ZIP**.
4. Open the downloaded ZIP; you get a folder (named like `hello-world-claude-eager-einstein-5fok7o`). Move it into your **Documents** folder.

### C4. Open Terminal inside the Storemate folder

- **Mac**:
  1. Press Cmd + Space, type `Terminal`, press Enter.
  2. Type `cd` followed by a **space** (don't press Enter yet).
  3. In Finder, open the Storemate folder from C3, then the **apps** folder. **Drag the `shopify-app` folder** into the Terminal window; its location appears after `cd `.
  4. Press Enter.
- **Windows**: open the Storemate folder → **apps** → **shopify-app** in File Explorer → click the address bar at the top → type `powershell` → press Enter.

### C5. Install Storemate's parts (one time)

Type this and press Enter, then wait 1–3 minutes until it finishes:

```
npm install
```

(Warnings in yellow are normal.)

### C6. Enter your settings (one time; run again to change anything)

```
npm run configure
```

It asks for each item from C1, one at a time, and says where to find it. Paste (Cmd + V on Mac, right-click on Windows) and press Enter. Press Enter on its own to skip something for now. It creates the WhatsApp "verify token" for you.

### C7. Start Storemate

```
npm run storemate
```

1. A box says ngrok is connected. **Don't go to Meta yet.**
2. The **first time**, the Shopify part asks a few questions. Use the arrow keys and Enter:
   - **Log in**: press Enter; your browser opens. Log in to your Shopify Partner account, then come back to Terminal.
   - **"Create this project as a new app on Shopify?"** → choose **Yes**, and name it `Storemate`.
   - **Which store?** → choose your dev store from Part B.
   - **Update URLs?** → **Yes**.
3. When you see **"Press p to open"**, press **p**. Your browser opens your test store's admin and asks to **install Storemate**. Click **Install**.
4. You're in: Storemate's **Home** page shows inside your Shopify admin.
5. Look back at the Terminal window. Within a minute a box starting with **READY** appears, showing your **Callback URL** and **Verify token**. Now is the time for C8. Keep the Terminal window open.

### C8. Paste the two values into Meta (one time, only after the READY box appears)

Meta tests your address the moment you click "Verify and save", so Storemate must be running at that moment. That's why you wait for the READY box. In the Meta "Configure Webhooks" screen:

1. **Callback URL**: paste the Callback URL from the READY box (it ends in `/webhooks/whatsapp`).
2. **Verify token**: paste the Verify token from the READY box.
3. Leave the certificate switch **off** → click **Verify and save**.
4. Tick these fields: `messages`, `group_lifecycle_update`, `group_participants_update`, `group_settings_update`, `group_status_update`.
5. **Publish the Meta app** (App settings → Basic → fill in the privacy policy URL, icon and category → Publish). Until then, real WhatsApp messages won't arrive.

Your ngrok address never changes, so you only do this once.

### C9. Try it

1. In Storemate's Home page → **Connect your WhatsApp** → **Open WhatsApp** (or scan the QR code with your phone) → press send. The step turns green, and your phone gets a welcome message.
2. Message Storemate on WhatsApp: "How were sales this week?"
3. Send 2–3 product photos, then: "Cotton kurta, 799, sizes S M L, 10 each". Tap **Publish** when it asks.
4. "Increase kurta price by 10%" → tap **Approve** → then send `UNDO`.

### C10. Stopping and starting again

- **Stop**: click the Terminal window and press **Ctrl + C**.
- **Start again later**: open Terminal in the folder (C4), type `npm run storemate`, then press **p** when asked. You don't need to repeat the other steps.

### C11. If something goes wrong

Copy the last lines from the Terminal window (or take a screenshot) and send them to me. Common ones:

| You see | Do this |
|---|---|
| `npm: command not found` | Node.js isn't installed (C2), or close Terminal and open it again. |
| `No settings yet` | Run `npm run configure`. |
| `Couldn't connect ngrok` | Check the ngrok token and address: run `npm run configure` again. |
| Meta: "callback URL couldn't be verified" | Wait for the READY box in Terminal before clicking Verify and save, and keep Terminal open. |
| "Storemate needs an active plan" on WhatsApp | Run `npm run configure`, then restart; it sets the test plan automatically. |

### Advanced (for developers)

You can use a local database instead of Neon (`docker compose up -d` and the default `DATABASE_URL`), or run `npm run dev` and your own tunnel. See the app README.
