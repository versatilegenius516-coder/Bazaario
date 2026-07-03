# Bazaario — Your Dropshipping Store

A free storefront with a real **Shopify-like admin panel**: add, edit, or
delete products from a screen (no code), manage your delivery charge and
payment numbers from a settings page, and see every order as it comes in
— all backed by a free Google Firebase project. Orders submit through a
real on-page form, not WhatsApp. A separate "Chat with us" WhatsApp button
is there for general questions only.

This README covers: (1) the one-time Firebase setup, (2) using the admin
panel day-to-day, (3) putting the site live for free, (4) how orders reach
you.

---

## 1. One-time setup: connect Firebase (~10 minutes, free, no card)

This is the only "technical" step, and you only do it once.

1. Go to **[console.firebase.google.com](https://console.firebase.google.com)**
   and sign in with any Google account.
2. Click **Add project** → give it any name (e.g. "Bazaario") → finish the
   wizard (you can decline Google Analytics if asked).
3. On your new project's home page, click the **`</>`** (Web) icon to
   register a web app. Give it any nickname. You don't need Firebase
   Hosting for this — skip that checkbox.
4. It will show a code block called `firebaseConfig` with values like
   `apiKey`, `authDomain`, etc. **Copy those into `firebase-config.js`**,
   replacing the placeholder values in `FIREBASE_CONFIG`.
5. In the left sidebar: **Build → Firestore Database → Create database**
   → choose **Start in production mode** → pick any location close to
   Pakistan (e.g. `asia-south1`) → Enable.
6. Still in Firestore, click the **Rules** tab, delete everything there,
   and paste this in its place, then click **Publish**:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /products/{productId} {
         allow read: if true;
         allow write: if request.auth != null;
       }
       match /settings/{docId} {
         allow read: if true;
         allow write: if request.auth != null;
       }
       match /orders/{orderId} {
         allow create: if true;
         allow read, update, delete: if request.auth != null;
       }
       match /reviews/{reviewId} {
         allow create: if true;
         allow read: if true;
         allow update, delete: if request.auth != null;
       }
     }
   }
   ```

   This means: anyone visiting your store can *read* products/settings and
   *create* an order, but only someone signed in as you can add/edit
   products, change settings, or view/manage orders.

7a. While you're in Firestore, also set up **Storage** (this is what holds
    your uploaded product photos): left sidebar → **Build → Storage** →
    **Get started** → click through the defaults → **Done**. Then go to
    Storage's **Rules** tab and paste this, then **Publish**:

    ```
    rules_version = '2';
    service firebase.storage {
      match /b/{bucket}/o {
        match /products/{allPaths=**} {
          allow read: if true;
          allow write: if request.auth != null;
        }
        match /settings/{allPaths=**} {
          allow read: if true;
          allow write: if request.auth != null;
        }
        match /reviews/{allPaths=**} {
          allow read: if true;
          allow write: if true;
        }
      }
    }
    ```

    Same idea as Firestore: anyone can view product photos, only you (signed
    in) can upload new ones.

7. In the left sidebar: **Build → Authentication → Get started** → enable
   the **Email/Password** sign-in method (just toggle it on, Save).
8. Go to the **Users** tab (still in Authentication) → **Add user** →
   enter an email and password. **This is your login for admin.html.**
   Use a real email of yours and a strong password — write it down
   somewhere safe.

That's it — your store now has a real, free backend.

---

## 2. Using the admin panel

Open `admin.html` directly (once deployed, e.g. `yourstore.netlify.app/admin.html`
— there's intentionally no link to it anywhere on the public storefront,
the same way Shopify's admin isn't linked from a storefront either; you
just bookmark the address yourself). Sign in with the email/password you
created in step 8 above.

**Products tab**
- "+ Add Product" → fill in title, price, optional "was" price (shows a
  discount badge), pick a category from the dropdown, add up to 4 photos,
  and write a description → Save. It appears on your live store within a
  second or two, no redeploy needed.
- **Photos**: either click "Choose Files" to upload directly from your
  computer or phone (these get stored for you automatically, free, via
  Firebase Storage — see step 7a above), or paste a direct image link in
  the box below it. Mix and match if you like. Click the ✕ on any photo
  to remove it before saving.
- **To edit an existing product**, click **"Edit"** next to it in the
  Products list (not "Delete" — easy to mix up at a glance, but they're
  separate buttons side by side). This opens the same form, pre-filled,
  photos included.
- **Categories** button (top of the Products tab) opens a separate
  screen where you add or remove the categories customers can filter by.
  These are the same categories you pick from in the product form's
  dropdown — add a new one here first if you need a category that
  doesn't exist yet.

**Orders tab**
- Every order placed on the store shows up here automatically — name,
  phone, address, items, total, and payment method (with the JazzCash/
  Easypaisa transaction ID if they paid in advance). This list has no
  monthly cap, unlike email-based methods.

**Settings tab**
- **Delivery charge** and a **free delivery toggle** — turn delivery
  charges on/off instantly (e.g. for a sale weekend) without changing the
  number itself.
- **Storefront announcement** — write a note (sale, delay notice,
  whatever) and a separate checkbox to actually show it to customers, so
  you can prepare it in advance and only flip it on when ready.
- **Visitor tracking (Google Analytics)** — paste in a free Measurement
  ID to start seeing how many people visit your store and which pages
  they look at. To get one: go to
  [analytics.google.com](https://analytics.google.com) → Admin → Create
  Property → give it any name → when it asks for a "data stream," choose
  **Web**, enter your store's URL → it'll show you a **Measurement ID**
  starting with `G-` → paste that into this field and save. Give it a few
  minutes after your first visit before data shows up in the dashboard.
- Store name, tagline, delivery cities, WhatsApp contact number, JazzCash/
  Easypaisa account details, and order notification settings — all
  editable here, no code. See the note below on **Order Notifications**
  specifically, since it's two separate, optional things.

**Order Notifications, explained simply:** every order is always saved
permanently to your Orders tab no matter what you set here — that part
never depends on this section. These two fields are purely an *extra*
way to also get pinged by email the instant an order comes in, so you
don't have to keep refreshing the Orders tab to check:
- **Formspree endpoint** — the better option. Free signup at
  [formspree.io](https://formspree.io) (no card, 50 emails/month free),
  paste the link it gives you here, and you'll get an instant email per
  order.
- **Fallback email** — only kicks in if you leave Formspree blank. The
  *customer's* email app pops open with the order details addressed to
  this address — works, but is clunkier since it depends on the customer
  actually hitting send.

---

## 2a. Cities — a ready-made list to paste into Settings

The "Delivery cities" field in Settings just takes a comma-separated
list, so you can paste in as many as you actually deliver to. Here's a
solid starting list covering Pakistan's major cities by population/order
volume — trim it down to only the cities your courier (HHC/AR) actually
covers:

```
Karachi, Lahore, Faisalabad, Rawalpindi, Gujranwala, Peshawar, Multan, Hyderabad, Islamabad, Quetta, Bahawalpur, Sargodha, Sialkot, Sukkur, Larkana, Sheikhupura, Rahim Yar Khan, Jhang, Gujrat, Mardan, Kasur, Dera Ghazi Khan, Sahiwal, Nawabshah, Okara, Mingora, Mirpur Khas, Chiniot, Kamoke, Burewala, Hafizabad, Muzaffargarh, Jhelum, Sadiqabad, Khanewal, Wah Cantonment, Kohat, Khanpur, Turbat, Dera Ismail Khan, Tando Adam, Muridke, Jacobabad, Shikarpur, Jaranwala, Khairpur, Daska, Pakpattan, Mandi Bahauddin, Abbottabad, Mianwali, Gojra, Vehari, Wazirabad, Chishtian, Kot Addu, Toba Tek Singh, Faqirwali, Bhalwal, Bhakkar, Attock, Murree, Other
```

Most stores find it simpler to keep the list to cities where the courier
has fast, reliable delivery, and use "Other" (already included) as a
catch-all for anywhere else you're still willing to ship to.

---

## 3. Put the site live for free

You still don't need Shopify or a paid host — the actual storefront files
(`index.html`, `admin.html`, etc.) are static and deploy free:

### Option A: Netlify (easiest)

1. Go to **[app.netlify.com/drop](https://app.netlify.com/drop)**
2. Drag the whole `store` folder onto the page
3. You'll get a live link like `bazaario-123.netlify.app` instantly —
   `admin.html` will be at `bazaario-123.netlify.app/admin.html`

### Option B: GitHub Pages

1. Create a free account at [github.com](https://github.com)
2. Create a repository, upload all the files in this folder
3. Settings → Pages → set source to the `main` branch → Save
4. Live at `yourusername.github.io/repo-name`

### Adding a real domain later

Buy one from any registrar (Namecheap, GoDaddy, a local Pakistani
registrar) and connect it via your host's free "custom domain" guide.
This is the only step that costs money, and only if you choose to do it.

---

## 4. How an order actually reaches you

When a customer fills out checkout and taps **"Place Order"**:

1. It's saved permanently to your **Orders tab** in admin.html (no cap,
   always there, even if you don't check it right away).
2. If you've set a **Formspree endpoint** (Settings tab), you also get an
   instant email. To get one: sign up free at
   [formspree.io](https://formspree.io) (no card, 50 free emails/month),
   create a form, copy the link it gives you (`https://formspree.io/f/xxxxx`)
   into Settings → "Formspree endpoint".
3. If you skip Formspree, the customer's email app opens instead with the
   order pre-filled to your fallback email — a bit clunkier, but nothing
   breaks.

The **"Chat with us"** floating button is separate and only for questions
— it uses the WhatsApp number from Settings. Orders themselves never
require WhatsApp.

---

## Is the store actually public, and how do I get sales?

**Yes — once deployed on Netlify (or GitHub Pages), the storefront is a
real, public website.** Anyone with the link can browse it, add to cart,
and place an order, from anywhere. Nothing about it is private or
test-only. The *admin panel* is the only password-protected part.

But "public" just means *reachable* — it doesn't mean anyone will find
it on their own. A store with zero visitors gets zero sales no matter how
good it looks. Getting actual sales takes deliberate traffic, almost
always through one (or both) of these paths:

**1. Organic / free traffic — start here, costs nothing**
- Post product photos/videos on your own WhatsApp status, Facebook, and
  Instagram, with a link to the store
- Join Pakistani buy-and-sell or deals Facebook groups and post there
  (check each group's rules first — some ban direct selling)
- Ask friends/family to share your store link once
- This alone won't scale you to big numbers, but it's the right way to
  get your *first* handful of real orders and test that checkout/delivery
  actually works smoothly before spending money on ads

**2. Paid ads — once you've validated the above works**
For Pakistan specifically, here's the honest comparison:

- **Facebook/Instagram (Meta) Ads** — the most commonly used platform by
  Pakistani dropshippers, with the largest user base (40M+ active users
  in Pakistan) and the most mature targeting tools, including
  "lookalike audiences" (show ads to people similar to your past buyers).
  Typical cost: roughly Rs. 5–25 per click, and a realistic starting
  budget is **Rs. 500–1,000/day** while you're still learning what
  works — don't expect much below that.
- **TikTok Ads** — generally **cheaper per click** than Meta and very
  strong for younger audiences (Gen Z), especially for visually
  impressive or "satisfying" products (like the jade roller or
  straightener). Pakistan has 60M+ TikTok users. If your budget is tight,
  TikTok often stretches further than Meta for the same spend.

**Realistic recommendation for your situation:** start with Facebook/
Instagram, since beauty and personal-care products (what you're selling)
have a slightly older average buyer too, and Meta's targeting is more
mature for that audience. Budget **Rs. 500–1,000/day** for the first 1–2
weeks purely to test — expect this period to feel like you're "paying to
learn," not "paying for guaranteed sales." Once you see which product/ad
actually gets clicks and orders, you scale that one, not all three at
once.

**A few things that affect sales more than the ad platform itself:**
- **Photos matter enormously** for COD trust — supplier stock photos
  (like what you're using now) work fine to start, but real photos/videos
  of the actual product convert noticeably better once you can take them
  - Reviews/testimonials (even just screenshots of WhatsApp chats from
  happy customers) build trust fast in Pakistan's COD market, where
  buyers are wary of being scammed
- **Respond fast** — orders that don't get confirmed within a few hours
  often get cancelled or never followed through

This is genuinely a big topic — if you want, I can help you actually
write ad copy, structure a first Facebook campaign step by step, or build
a simple "before you spend money" checklist once you're ready for that
stage.

---

## What this setup doesn't do (yet)

- **No automatic payment collection.** JazzCash/Easypaisa advances are
  manual transfers you verify yourself via the transaction ID. A real
  merchant-account integration needs business registration directly with
  JazzCash/Easypaisa — a separate, non-free step for later.
- **No inventory sync with HHC/AR Dropshipping.** You add products
  through the admin panel yourself; neither supplier offers a plugin for
  a custom site like this.
- **No instant push notification for new orders beyond email.** Formspree
  email is the closest thing to "instant" without paid tools — checking
  the Orders tab periodically covers the rest.
- **Firebase's free (Spark) tier has generous limits** (50K reads / 20K
  writes per day) — more than enough for a starting store, and you'd know
  well in advance if you ever needed to upgrade.

None of this blocks you from launching today — they're the natural next upgrades as the store grows.
