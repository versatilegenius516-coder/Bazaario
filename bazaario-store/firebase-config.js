/* ============================================================
   FIREBASE CONFIGURATION
   This connects your store to a free Firebase database, which is
   what powers the admin panel — add/edit/delete products and
   settings from a screen instead of editing code.

   HOW TO GET YOUR OWN KEYS (free, ~10 minutes, no credit card):
     1. Go to https://console.firebase.google.com
     2. Click "Add project", give it any name, finish the wizard
        (you can skip Google Analytics if asked)
     3. In your new project, click the "</>" (Web) icon to register
        a web app. Give it any nickname, no need to set up Hosting.
     4. It will show you a `firebaseConfig` object — copy those
        values into FIREBASE_CONFIG below.
     5. In the left sidebar: Build → Firestore Database → Create
        database → Start in **production mode** → pick any location.
     6. In the left sidebar: Build → Authentication → Get started →
        enable "Email/Password" sign-in method.
     7. Still in Authentication, go to the "Users" tab → "Add user"
        → create yourself an email + password. This is your admin
        login for admin.html.
     8. Back in Firestore → "Rules" tab, paste the rules from
        README.md ("Firestore security rules" section) and Publish.

   Until you do this, the site automatically runs in DEMO MODE using
   the FALLBACK data below, so nothing is broken in the meantime —
   you just won't be able to save changes from admin.html yet.
   ============================================================ */

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDc7Je2b2AK_y6zIiAPmDqqQ0J6gtNa-Pk",
  authDomain: "bazaario-5ac65.firebaseapp.com",
  projectId: "bazaario-5ac65",
  storageBucket: "bazaario-5ac65.firebasestorage.app",
  messagingSenderId: "703027478448",
  appId: "1:703027478448:web:a8e6e7dfec4f9b102b2075",
};

// The site checks this to know whether you've connected a real
// Firebase project yet. You don't need to touch this line.
function isFirebaseConfigured() {
  return FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.apiKey !== "YOUR_API_KEY";
}

/* ============================================================
   FALLBACK DATA — shown automatically until Firebase is connected,
   so you can preview the store immediately. Once Firebase is set
   up, all of this is managed from admin.html instead, and these
   values are ignored.
   ============================================================ */

const FALLBACK_SETTINGS = {
  brandName: "Bazaario",
  tagline: "Trending picks, delivered across Pakistan",
  logoUrl: "",
  whatsappNumber: "923468852326",
  deliveryCharge: 200,
  freeDelivery: false,
  noteEnabled: false,
  noteText: "",
  gaId: "",
  reviewsRequireApproval: true,
  allowReviewMedia: true,
  allowReviewComments: true,
  jazzCashNumber: "0300-1234567",
  jazzCashAccountTitle: "Your Name",
  easypaisaNumber: "0300-1234567",
  easypaisaAccountTitle: "Your Name",
  currency: "Rs.",
  cities: "Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, Multan, Peshawar, Quetta, Sialkot, Hyderabad, Other",
  formspreeEndpoint: "",
  ownerEmail: "youremail@example.com",
};

const FALLBACK_PRODUCTS = [
  {
    id: "fallback-1",
    title: "3-in-1 Facial Care Combo — Jade Roller, Ice Roller & Derma Roller",
    price: 1799,
    compareAt: 2599,
    category: "Beauty",
    emoji: "💎",
    image: "images/jade-roller-combo.jpg",
    description: "A complete at-home facial care set: a jade roller for relaxing facial massage and circulation, an ice roller to reduce puffiness and tighten skin, and a derma roller to help your serums and creams absorb better. Lightweight, travel-friendly, and suitable for all skin types."
  },
  {
    id: "fallback-2",
    title: "Finishing Touch Yes Hair Remover — Rechargeable Painless Epilator",
    price: 1599,
    compareAt: 2299,
    category: "Beauty",
    emoji: "✨",
    image: "images/hair-remover.jpg",
    description: "Rechargeable, cordless hair removal device that works gently on the face, upper lip, underarms, bikini line, and legs. No cuts, no burns, no irritation — just quick, salon-style results at home. Compact, lightweight, and easy to clean."
  },
  {
    id: "fallback-3",
    title: "2-in-1 Mini Hair Straightener & Curler",
    price: 1299,
    compareAt: 1899,
    category: "Beauty",
    emoji: "💇",
    image: "images/hair-straightener.jpg",
    description: "Portable ceramic flat iron that switches between straightening and curling. Heats up in 1–2 minutes with a safe, stable temperature range, works on dry or damp hair, and is compact enough to carry in a handbag or suitcase."
  },
];
