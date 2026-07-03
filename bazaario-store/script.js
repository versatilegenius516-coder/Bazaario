/* ============================================================
   STORE LOGIC — you shouldn't need to edit this file. Everything
   you'd want to customize (store settings, products) is managed
   either through admin.html (once Firebase is connected) or the
   FALLBACK_* data in firebase-config.js (before it's connected).
   ============================================================ */

(function () {
  "use strict";

  let SETTINGS = FALLBACK_SETTINGS;
  let PRODUCTS = FALLBACK_PRODUCTS;
  let STORE_CATEGORIES = []; // admin-defined categories, loaded from Firestore
  let db = null;
  let storage = null;
  let usingFirebase = false;

  let cart = loadCart();
  let activeCategory = "All";

  /* ---------------- INIT ---------------- */
  document.addEventListener("DOMContentLoaded", async () => {
    if (isFirebaseConfigured()) {
      try {
        firebase.initializeApp(FIREBASE_CONFIG);
        db = firebase.firestore();
        storage = firebase.storage();
        usingFirebase = true;
        listenToSettingsFromFirebase(); // live updates
        listenToProductsFromFirebase(); // live updates
        listenToCategoriesFromFirebase(); // live updates
      } catch (err) {
        console.warn("Firebase unavailable, using fallback data:", err);
        renderAll();
      }
    } else {
      renderAll();
    }

    if (!usingFirebase) renderAll();
    bindEvents();
  });

  function listenToSettingsFromFirebase() {
    db.collection("settings").doc("store").onSnapshot(
      (doc) => {
        SETTINGS = Object.assign({}, FALLBACK_SETTINGS, doc.exists ? doc.data() : {});
        applySettingsToPage();
      },
      (err) => {
        console.warn("Could not load settings from Firebase, using fallback:", err);
        SETTINGS = FALLBACK_SETTINGS;
        applySettingsToPage();
      }
    );
  }

  function listenToProductsFromFirebase() {
    db.collection("products").orderBy("createdAt", "desc").onSnapshot(
      (snapshot) => {
        if (!snapshot.empty) {
          PRODUCTS = snapshot.docs.map(d => Object.assign({ id: d.id }, d.data()));
        } else {
          PRODUCTS = FALLBACK_PRODUCTS;
        }
        renderCategoryFilters();
        renderProducts();
      },
      (err) => {
        console.warn("Could not load products from Firebase, using fallback:", err);
        PRODUCTS = FALLBACK_PRODUCTS;
        renderCategoryFilters();
        renderProducts();
      }
    );
  }

  function listenToCategoriesFromFirebase() {
    db.collection("settings").doc("categories").onSnapshot(
      (doc) => {
        STORE_CATEGORIES = doc.exists && Array.isArray(doc.data().list) ? doc.data().list : [];
        renderCategoryFilters();
      },
      (err) => {
        console.warn("Could not load categories from Firebase:", err);
      }
    );
  }

  function renderAll() {
    applySettingsToPage();
    renderCategoryFilters();
    renderProducts();
    renderCart();
  }

  function applySettingsToPage() {
    document.getElementById("brandName").textContent = SETTINGS.brandName;
    document.querySelectorAll(".brandFooter").forEach(el => el.textContent = SETTINGS.brandName);
    document.getElementById("heroTagline").innerHTML = escapeHtml(SETTINGS.tagline).replace(", ", ",<br>");
    document.title = `${SETTINGS.brandName} — ${SETTINGS.tagline}`;
    document.getElementById("year").textContent = new Date().getFullYear();

    // Logo: if admin uploaded one, show it; otherwise show text brand name
    const brandEl = document.getElementById("brandName");
    if (SETTINGS.logoUrl) {
      brandEl.innerHTML = `<img src="${escapeAttr(SETTINGS.logoUrl)}" alt="${escapeHtml(SETTINGS.brandName)}" class="header-logo">`;
    } else {
      brandEl.textContent = SETTINGS.brandName;
    }

    setupWhatsappFloat();
    setupCityOptions();
    renderAnnouncementBanner();
    loadGoogleAnalytics();
    renderCart();
  }

  let gaLoaded = false;
  function loadGoogleAnalytics() {
    const id = (SETTINGS.gaId || "").trim();
    if (!id || gaLoaded) return;
    gaLoaded = true;

    const script1 = document.createElement("script");
    script1.async = true;
    script1.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
    document.head.appendChild(script1);

    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    gtag("js", new Date());
    gtag("config", id);
  }

  function renderAnnouncementBanner() {
    const banner = document.getElementById("announcementBanner");
    const textEl = document.getElementById("announcementText");
    const shouldShow = SETTINGS.noteEnabled && SETTINGS.noteText && SETTINGS.noteText.trim();
    if (shouldShow) {
      textEl.textContent = SETTINGS.noteText;
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }
  }

  const fmt = (n) => `${SETTINGS.currency} ${Number(n || 0).toLocaleString()}`;

  function getDeliveryCharge() {
    return SETTINGS.freeDelivery ? 0 : Number(SETTINGS.deliveryCharge || 0);
  }

  function fmtDelivery() {
    return SETTINGS.freeDelivery ? "Free" : fmt(SETTINGS.deliveryCharge);
  }

  function setupWhatsappFloat() {
    const link = document.getElementById("whatsappFloat");
    link.href = `https://wa.me/${SETTINGS.whatsappNumber}?text=${encodeURIComponent("Hi! I'd like to ask about a product on " + SETTINGS.brandName)}`;
  }

  function setupCityOptions() {
    const select = document.getElementById("custCity");
    const cities = (SETTINGS.cities || "").split(",").map(c => c.trim()).filter(Boolean);
    select.innerHTML = '<option value="">Select city</option>';
    cities.forEach(city => {
      const opt = document.createElement("option");
      opt.value = city;
      opt.textContent = city;
      select.appendChild(opt);
    });
  }

  function isVideoUrl(url) {
    return /\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i.test(url || "");
  }

  /* ---------------- PRODUCT RENDERING ---------------- */
  function renderCategoryFilters() {
    // Merge admin-defined categories with any categories products actually use,
    // so newly added admin categories show immediately even with no products yet.
    const productCats = PRODUCTS.map(p => p.category).filter(Boolean);
    const allCats = [...new Set([...STORE_CATEGORIES, ...productCats])];
    const cats = allCats.length ? ["All", ...allCats] : ["All"];

    const wrap = document.getElementById("categoryFilters");
    wrap.innerHTML = cats.map(cat =>
      `<button class="filter-btn ${cat === activeCategory ? "active" : ""}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
    ).join("");

    wrap.querySelectorAll(".filter-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        activeCategory = btn.dataset.cat;
        wrap.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        renderProducts();
      });
    });
  }

  function renderProducts() {
    const grid = document.getElementById("productGrid");
    const list = activeCategory === "All" ? PRODUCTS : PRODUCTS.filter(p => p.category === activeCategory);

    if (list.length === 0) {
      grid.innerHTML = `<p class="empty-cart">No products yet — add some from the store admin.</p>`;
      return;
    }

    grid.innerHTML = list.map(p => {
      const discount = p.compareAt ? Math.round(100 - (p.price / p.compareAt) * 100) : null;
      const firstMedia = (p.images && p.images[0]) || p.image || "";
      const isVideo = isVideoUrl(firstMedia);
      const thumb = firstMedia
        ? (isVideo
            ? `<video src="${escapeAttr(firstMedia)}" muted></video><span class="video-badge">▶</span>`
            : `<img src="${escapeAttr(firstMedia)}" alt="${escapeHtml(p.title)}">`)
        : (p.emoji || "🛍️");
      return `
        <div class="product-card">
          <div class="product-thumb" data-action="view" data-id="${escapeAttr(String(p.id))}">
            ${discount ? `<span class="discount-tag">-${discount}%</span>` : ""}
            ${thumb}
          </div>
          <div class="product-info">
            <span class="product-cat">${escapeHtml(p.category)}</span>
            <span class="product-title" data-action="view" data-id="${escapeAttr(String(p.id))}">${escapeHtml(p.title)}</span>
            <div class="price-row">
              <span class="price">${fmt(p.price)}</span>
              ${p.compareAt ? `<span class="compare-price">${fmt(p.compareAt)}</span>` : ""}
            </div>
            <button class="add-btn" data-id="${escapeAttr(String(p.id))}">Add to Cart</button>
          </div>
        </div>
      `;
    }).join("");

    grid.querySelectorAll(".add-btn").forEach(btn => {
      btn.addEventListener("click", () => addToCart(btn.dataset.id));
    });
    grid.querySelectorAll("[data-action='view']").forEach(el => {
      el.addEventListener("click", () => openProductDetail(el.dataset.id));
    });
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str == null ? "" : String(str);
    return div.innerHTML;
  }
  function escapeAttr(str) { return escapeHtml(str); }

  /* ---------------- PRODUCT DETAIL MODAL + REVIEWS ---------------- */
  let currentDetailProduct = null;
  let currentDetailReviews = [];
  let reviewMediaFiles = []; // pending File objects for the review form
  let reviewMediaPreviews = []; // {previewUrl, isVideo} matching reviewMediaFiles by index

  function openProductDetail(id) {
    const p = PRODUCTS.find(p => String(p.id) === String(id));
    if (!p) return;
    currentDetailProduct = p;
    reviewMediaFiles = [];
    reviewMediaPreviews = [];
    renderProductDetail();
    document.getElementById("detailModal").classList.add("open");
    document.getElementById("detailOverlay").classList.add("visible");

    if (usingFirebase) {
      listenToReviewsForProduct(p.id);
    } else {
      currentDetailReviews = [];
      renderReviewsSection();
    }
  }

  function closeProductDetail() {
    document.getElementById("detailModal").classList.remove("open");
    document.getElementById("detailOverlay").classList.remove("visible");
    if (reviewsUnsubscribe) { reviewsUnsubscribe(); reviewsUnsubscribe = null; }
  }

  function renderProductDetail() {
    const p = currentDetailProduct;
    const media = (p.images && p.images.length ? p.images : (p.image ? [p.image] : []));
    const discount = p.compareAt ? Math.round(100 - (p.price / p.compareAt) * 100) : null;

    const galleryHtml = media.length
      ? media.map((url, i) => {
          const isVideo = isVideoUrl(url);
          return `<div class="detail-gallery-item ${i === 0 ? "active" : ""}" data-idx="${i}">
            ${isVideo ? `<video src="${escapeAttr(url)}" controls></video>` : `<img src="${escapeAttr(url)}" alt="">`}
          </div>`;
        }).join("")
      : `<div class="detail-gallery-item active"><div class="detail-emoji-fallback">${p.emoji || "🛍️"}</div></div>`;

    const thumbsHtml = media.length > 1
      ? `<div class="detail-thumbs">${media.map((url, i) => {
          const isVideo = isVideoUrl(url);
          return `<button class="detail-thumb-btn ${i === 0 ? "active" : ""}" data-idx="${i}">
            ${isVideo ? `<video src="${escapeAttr(url)}" muted></video><span class="video-badge">▶</span>` : `<img src="${escapeAttr(url)}" alt="">`}
          </button>`;
        }).join("")}</div>`
      : "";

    document.getElementById("detailBody").innerHTML = `
      <div class="detail-gallery">${galleryHtml}</div>
      ${thumbsHtml}
      <div class="detail-info">
        <span class="product-cat">${escapeHtml(p.category)}</span>
        <h2 class="detail-title">${escapeHtml(p.title)}</h2>
        <div id="ratingSummary" class="rating-summary"></div>
        <div class="price-row">
          <span class="price">${fmt(p.price)}</span>
          ${p.compareAt ? `<span class="compare-price">${fmt(p.compareAt)}</span>` : ""}
          ${discount ? `<span class="discount-tag-inline">-${discount}%</span>` : ""}
        </div>
        <p class="detail-description">${escapeHtml(p.description || "")}</p>
        <button class="btn btn-primary btn-full" id="detailAddBtn">Add to Cart</button>
      </div>
      <div class="detail-reviews-section" id="detailReviewsSection"></div>
    `;

    document.getElementById("detailAddBtn").addEventListener("click", () => {
      addToCart(String(p.id));
    });

    if (media.length > 1) {
      const galleryItems = document.querySelectorAll(".detail-gallery-item");
      document.querySelectorAll(".detail-thumb-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.idx);
          document.querySelectorAll(".detail-thumb-btn").forEach(b => b.classList.remove("active"));
          btn.classList.add("active");
          galleryItems.forEach(g => g.classList.toggle("active", Number(g.dataset.idx) === idx));
        });
      });
    }
  }

  let reviewsUnsubscribe = null;
  function listenToReviewsForProduct(productId) {
    if (reviewsUnsubscribe) reviewsUnsubscribe();
    reviewsUnsubscribe = db.collection("reviews")
      .where("productId", "==", String(productId))
      .where("status", "==", "approved")
      .onSnapshot(
        (snapshot) => {
          currentDetailReviews = snapshot.docs.map(d => Object.assign({ id: d.id }, d.data()));
          currentDetailReviews.sort((a, b) => {
            const at = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
            const bt = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
            return bt - at;
          });
          renderReviewsSection();
        },
        (err) => {
          console.warn("Could not load reviews:", err);
          currentDetailReviews = [];
          renderReviewsSection();
        }
      );
  }

  function renderReviewsSection() {
    const wrap = document.getElementById("detailReviewsSection");
    if (!wrap) return;

    const count = currentDetailReviews.length;
    const avg = count ? (currentDetailReviews.reduce((s, r) => s + (r.rating || 0), 0) / count) : 0;

    const summaryEl = document.getElementById("ratingSummary");
    if (summaryEl) {
      summaryEl.innerHTML = count
        ? `<span class="review-stars">${starString(Math.round(avg))}</span> <span class="rating-text">${avg.toFixed(1)} out of 5 (${count} review${count === 1 ? "" : "s"})</span>`
        : `<span class="rating-text">No reviews yet — be the first!</span>`;
    }

    const reviewsHtml = currentDetailReviews.map(r => {
      const media = (r.media || []).map(url =>
        isVideoUrl(url)
          ? `<video src="${escapeAttr(url)}" controls class="review-media-item"></video>`
          : `<img src="${escapeAttr(url)}" class="review-media-item" alt="">`
      ).join("");
      const comments = (r.comments || []).map(c =>
        `<div class="review-comment"><strong>${escapeHtml(c.name)}:</strong> ${escapeHtml(c.text)}</div>`
      ).join("");

      const commentForm = SETTINGS.allowReviewComments !== false
        ? `<form class="comment-form" data-review-id="${r.id}">
             <input type="text" class="comment-name-input" placeholder="Your name" required>
             <input type="text" class="comment-text-input" placeholder="Add a comment..." required>
             <button type="submit" class="btn-link">Post</button>
           </form>`
        : "";

      return `
        <div class="review-card">
          <div class="review-card-header">
            <strong>${escapeHtml(r.customerName)}</strong>
            <span class="review-stars">${starString(r.rating || 0)}</span>
          </div>
          <p class="review-text">${escapeHtml(r.text)}</p>
          ${media ? `<div class="review-media-row">${media}</div>` : ""}
          ${comments ? `<div class="review-comments">${comments}</div>` : ""}
          ${commentForm}
        </div>
      `;
    }).join("");

    const mediaUploadHtml = SETTINGS.allowReviewMedia !== false
      ? `<div class="form-group">
           <label>Add a photo or video (optional)</label>
           <div id="reviewMediaList" class="image-list"></div>
           <input type="file" id="reviewMediaInput" accept="image/*,video/*" multiple>
         </div>`
      : "";

    wrap.innerHTML = `
      <h3 class="reviews-heading">Customer Reviews</h3>
      <div class="reviews-list">${reviewsHtml || ""}</div>

      <div class="write-review-card">
        <h4>Write a Review</h4>
        <form id="reviewForm">
          <div class="form-group">
            <label for="reviewName">Your name</label>
            <input type="text" id="reviewName" required>
          </div>
          <div class="form-group">
            <label>Rating</label>
            <div class="star-picker" id="starPicker">
              ${[1,2,3,4,5].map(n => `<span class="star-pick" data-val="${n}">★</span>`).join("")}
            </div>
            <input type="hidden" id="reviewRating" value="5">
          </div>
          <div class="form-group">
            <label for="reviewText">Your review</label>
            <textarea id="reviewText" required placeholder="What did you think of this product?"></textarea>
          </div>
          ${mediaUploadHtml}
          <p id="reviewSubmitStatus" class="admin-subtle" hidden></p>
          <button type="submit" class="btn btn-primary">Submit Review</button>
        </form>
      </div>
    `;

    bindReviewFormEvents();
  }

  function starString(n) {
    return "★".repeat(n) + "☆".repeat(5 - n);
  }

  function bindReviewFormEvents() {
    const starPicker = document.getElementById("starPicker");
    if (starPicker) {
      const stars = starPicker.querySelectorAll(".star-pick");
      const ratingInput = document.getElementById("reviewRating");
      function paintStars(val) {
        stars.forEach(s => s.classList.toggle("picked", Number(s.dataset.val) <= val));
      }
      paintStars(5);
      stars.forEach(s => {
        s.addEventListener("click", () => {
          ratingInput.value = s.dataset.val;
          paintStars(Number(s.dataset.val));
        });
      });
    }

    const mediaInput = document.getElementById("reviewMediaInput");
    if (mediaInput) {
      mediaInput.addEventListener("change", (e) => {
        const files = Array.from(e.target.files || []);
        files.forEach(file => {
          reviewMediaFiles.push(file);
          reviewMediaPreviews.push({
            previewUrl: URL.createObjectURL(file),
            isVideo: file.type.startsWith("video/"),
          });
        });
        e.target.value = "";
        renderReviewMediaList();
      });
    }

    const reviewForm = document.getElementById("reviewForm");
    if (reviewForm) {
      reviewForm.addEventListener("submit", handleReviewSubmit);
    }

    document.querySelectorAll(".comment-form").forEach(form => {
      form.addEventListener("submit", handleCommentSubmit);
    });
  }

  function renderReviewMediaList() {
    const wrap = document.getElementById("reviewMediaList");
    if (!wrap) return;
    if (reviewMediaPreviews.length === 0) {
      wrap.innerHTML = "";
      return;
    }
    wrap.innerHTML = reviewMediaPreviews.map((m, i) => `
      <div class="image-thumb-card">
        ${m.isVideo ? `<video src="${escapeAttr(m.previewUrl)}" muted></video><span class="video-badge">▶</span>` : `<img src="${escapeAttr(m.previewUrl)}" alt="">`}
        <button type="button" class="image-remove-btn" data-idx="${i}">✕</button>
      </div>
    `).join("");

    wrap.querySelectorAll(".image-remove-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.idx);
        reviewMediaFiles.splice(idx, 1);
        reviewMediaPreviews.splice(idx, 1);
        renderReviewMediaList();
      });
    });
  }

  async function uploadReviewFile(file) {
    const path = `reviews/${Date.now()}_${Math.random().toString(36).slice(2)}_${file.name}`;
    const ref = storage.ref(path);
    await ref.put(file);
    return await ref.getDownloadURL();
  }

  async function handleReviewSubmit(e) {
    e.preventDefault();
    const statusEl = document.getElementById("reviewSubmitStatus");
    const submitBtn = e.target.querySelector('button[type="submit"]');

    if (!usingFirebase) {
      statusEl.hidden = false;
      statusEl.textContent = "Reviews aren't available in demo mode — connect Firebase first (see README).";
      return;
    }

    submitBtn.disabled = true;
    statusEl.hidden = false;
    statusEl.textContent = "Submitting...";

    try {
      const mediaUrls = [];
      for (const file of reviewMediaFiles) {
        statusEl.textContent = "Uploading media...";
        const url = await uploadReviewFile(file);
        mediaUrls.push(url);
      }

      const status = SETTINGS.reviewsRequireApproval === false ? "approved" : "pending";

      await db.collection("reviews").add({
        productId: String(currentDetailProduct.id),
        customerName: document.getElementById("reviewName").value.trim(),
        rating: Number(document.getElementById("reviewRating").value),
        text: document.getElementById("reviewText").value.trim(),
        media: mediaUrls,
        comments: [],
        status,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      });

      reviewMediaFiles = [];
      reviewMediaPreviews = [];
      e.target.reset();
      statusEl.textContent = status === "approved"
        ? "Thanks for your review!"
        : "Thanks! Your review will appear once it's approved.";
    } catch (err) {
      statusEl.textContent = "Something went wrong: " + (err.message || err);
    } finally {
      submitBtn.disabled = false;
    }
  }

  async function handleCommentSubmit(e) {
    e.preventDefault();
    if (!usingFirebase) return;
    const reviewId = e.target.dataset.reviewId;
    const nameInput = e.target.querySelector(".comment-name-input");
    const textInput = e.target.querySelector(".comment-text-input");
    const name = nameInput.value.trim();
    const text = textInput.value.trim();
    if (!name || !text) return;

    const btn = e.target.querySelector("button");
    btn.disabled = true;
    try {
      await db.collection("reviews").doc(reviewId).update({
        comments: firebase.firestore.FieldValue.arrayUnion({ name, text, ts: Date.now() }),
      });
      nameInput.value = "";
      textInput.value = "";
    } catch (err) {
      console.warn("Could not post comment:", err);
    } finally {
      btn.disabled = false;
    }
  }

  /* ---------------- CART LOGIC ---------------- */
  function loadCart() {
    try {
      const raw = localStorage.getItem("bazaario_cart");
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveCart() {
    try { localStorage.setItem("bazaario_cart", JSON.stringify(cart)); }
    catch (e) { /* storage unavailable, fail silently */ }
  }

  function addToCart(productId) {
    const existing = cart.find(item => item.id === productId);
    if (existing) {
      existing.qty += 1;
    } else {
      cart.push({ id: productId, qty: 1 });
    }
    saveCart();
    renderCart();
    openCart();
  }

  function updateQty(productId, delta) {
    const item = cart.find(i => i.id === productId);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) {
      cart = cart.filter(i => i.id !== productId);
    }
    saveCart();
    renderCart();
  }

  function removeFromCart(productId) {
    cart = cart.filter(i => i.id !== productId);
    saveCart();
    renderCart();
  }

  function cartLines() {
    return cart.map(item => {
      const product = PRODUCTS.find(p => String(p.id) === String(item.id));
      return product ? { ...product, qty: item.qty } : null;
    }).filter(Boolean);
  }

  function cartSubtotal() {
    return cartLines().reduce((sum, line) => sum + line.price * line.qty, 0);
  }

  function renderCart() {
    const lines = cartLines();
    const wrap = document.getElementById("cartItems");
    const countEl = document.getElementById("cartCount");
    const subtotalEl = document.getElementById("cartSubtotal");
    const checkoutBtn = document.getElementById("checkoutBtn");

    countEl.textContent = lines.reduce((s, l) => s + l.qty, 0);

    if (lines.length === 0) {
      wrap.innerHTML = `<p class="empty-cart">Your cart is empty.</p>`;
      checkoutBtn.disabled = true;
    } else {
      wrap.innerHTML = lines.map(line => {
        const thumb = line.image ? `<img src="${escapeAttr(line.image)}" alt="">` : (line.emoji || "🛍️");
        return `
          <div class="cart-item">
            <div class="cart-item-thumb">${thumb}</div>
            <div class="cart-item-details">
              <div class="cart-item-title">${escapeHtml(line.title)}</div>
              <div class="qty-control">
                <button class="qty-btn" data-action="dec" data-id="${escapeAttr(String(line.id))}">−</button>
                <span class="qty-val">${line.qty}</span>
                <button class="qty-btn" data-action="inc" data-id="${escapeAttr(String(line.id))}">+</button>
                <button class="remove-btn" data-action="remove" data-id="${escapeAttr(String(line.id))}">Remove</button>
              </div>
            </div>
            <div class="cart-item-price">${fmt(line.price * line.qty)}</div>
          </div>
        `;
      }).join("");
      checkoutBtn.disabled = false;
    }

    subtotalEl.textContent = fmt(cartSubtotal());

    wrap.querySelectorAll("[data-action]").forEach(btn => {
      const id = btn.dataset.id;
      btn.addEventListener("click", () => {
        if (btn.dataset.action === "inc") updateQty(id, 1);
        if (btn.dataset.action === "dec") updateQty(id, -1);
        if (btn.dataset.action === "remove") removeFromCart(id);
      });
    });
  }

  /* ---------------- CART DRAWER OPEN/CLOSE ---------------- */
  function openCart() {
    document.getElementById("cartDrawer").classList.add("open");
    document.getElementById("overlay").classList.add("visible");
  }
  function closeCart() {
    document.getElementById("cartDrawer").classList.remove("open");
    document.getElementById("overlay").classList.remove("visible");
  }

  /* ---------------- CHECKOUT MODAL ---------------- */
  function openCheckout() {
    renderOrderSummary();
    closeCart();
    document.getElementById("checkoutModal").classList.add("open");
    document.getElementById("checkoutOverlay").classList.add("visible");
  }
  function closeCheckoutModal() {
    document.getElementById("checkoutModal").classList.remove("open");
    document.getElementById("checkoutOverlay").classList.remove("visible");
    resetCheckoutView();
  }

  function renderOrderSummary() {
    const lines = cartLines();
    const deliveryCharge = getDeliveryCharge();
    const subtotal = cartSubtotal();
    const total = subtotal + deliveryCharge;

    const summaryEl = document.getElementById("orderSummary");
    summaryEl.innerHTML = lines.map(l =>
      `<div class="order-summary-row"><span>${l.qty} × ${escapeHtml(l.title)}</span><span>${fmt(l.price * l.qty)}</span></div>`
    ).join("") +
      `<div class="order-summary-row"><span>Delivery</span><span>${fmtDelivery()}</span></div>` +
      `<div class="order-summary-row" style="font-weight:700;border-top:1px solid var(--line);padding-top:6px;margin-top:2px;"><span>Total</span><span>${fmt(total)}</span></div>`;

    document.getElementById("checkoutTotal").textContent = fmt(total);
  }

  function togglePaymentInstructions() {
    const method = document.querySelector('input[name="payment"]:checked').value;
    const box = document.getElementById("advanceInstructions");
    const text = document.getElementById("advanceText");

    if (method === "jazzcash") {
      box.hidden = false;
      text.innerHTML = `Send your advance to <strong>JazzCash ${escapeHtml(SETTINGS.jazzCashNumber)}</strong> (${escapeHtml(SETTINGS.jazzCashAccountTitle)}), then enter the transaction ID below.`;
    } else if (method === "easypaisa") {
      box.hidden = false;
      text.innerHTML = `Send your advance to <strong>Easypaisa ${escapeHtml(SETTINGS.easypaisaNumber)}</strong> (${escapeHtml(SETTINGS.easypaisaAccountTitle)}), then enter the transaction ID below.`;
    } else {
      box.hidden = true;
    }
  }

  /* ---------------- ORDER SUBMIT (real form, not WhatsApp) ---------------- */
  function buildOrderText() {
    const lines = cartLines();
    const deliveryCharge = getDeliveryCharge();
    const total = cartSubtotal() + deliveryCharge;
    const method = document.querySelector('input[name="payment"]:checked').value;
    const methodLabel = { cod: "Cash on Delivery", jazzcash: "JazzCash (advance)", easypaisa: "Easypaisa (advance)" }[method];
    const txnId = document.getElementById("txnId").value.trim();

    let msg = `Order — ${SETTINGS.brandName}\n\n`;
    msg += lines.map(l => `• ${l.qty} × ${l.title} — ${fmt(l.price * l.qty)}`).join("\n");
    msg += `\n\nDelivery: ${fmtDelivery()}`;
    msg += `\nTotal: ${fmt(total)}`;
    msg += `\n\nPayment method: ${methodLabel}`;
    if (txnId) msg += `\nTransaction ID: ${txnId}`;
    return msg;
  }

  function setSubmitting(isSubmitting) {
    const btn = document.getElementById("placeOrderBtn");
    btn.disabled = isSubmitting;
    btn.textContent = isSubmitting ? "Placing order..." : "Place Order";
  }

  function showOrderSuccess() {
    document.getElementById("checkoutFooterDefault").hidden = true;
    document.querySelector(".checkout-body").hidden = true;
    const successEl = document.getElementById("orderSuccess");
    successEl.hidden = false;

    const wa = document.getElementById("successWhatsapp");
    wa.href = `https://wa.me/${SETTINGS.whatsappNumber}?text=${encodeURIComponent("Hi! I just placed an order on " + SETTINGS.brandName + " and wanted to confirm.")}`;
  }

  function resetCheckoutView() {
    document.getElementById("checkoutFooterDefault").hidden = false;
    document.querySelector(".checkout-body").hidden = false;
    document.getElementById("orderSuccess").hidden = true;
    setSubmitting(false);
  }

  async function saveOrderToFirebase() {
    if (!usingFirebase) return;
    const lines = cartLines();
    const deliveryCharge = getDeliveryCharge();
    const method = document.querySelector('input[name="payment"]:checked').value;
    try {
      await db.collection("orders").add({
        items: lines.map(l => ({ id: l.id, title: l.title, price: l.price, qty: l.qty })),
        deliveryCharge,
        total: cartSubtotal() + deliveryCharge,
        name: document.getElementById("custName").value,
        phone: document.getElementById("custPhone").value,
        city: document.getElementById("custCity").value,
        address: document.getElementById("custAddress").value,
        paymentMethod: method,
        transactionId: document.getElementById("txnId").value.trim(),
        note: document.getElementById("custNote").value.trim(),
        status: "new",
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      });
    } catch (err) {
      // Order notification (Formspree/mailto) still goes out even if this fails.
      console.warn("Could not save order to Firebase:", err);
    }
  }

  async function handleCheckoutSubmit(e) {
    e.preventDefault();
    const form = e.target;

    document.getElementById("orderDetails").value = buildOrderText();
    document.getElementById("orderTotalField").value = fmt(cartSubtotal() + getDeliveryCharge());

    setSubmitting(true);

    // 1) Permanent record + visible in the admin "Orders" tab.
    await saveOrderToFirebase();

    // 2) Instant alert to the store owner.
    const endpoint = (SETTINGS.formspreeEndpoint || "").trim();
    if (endpoint) {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { Accept: "application/json" },
          body: new FormData(form),
        });
        if (!res.ok) throw new Error("Form submission failed");
      } catch (err) {
        // Order is already saved to Firebase (if configured), so this
        // failing isn't fatal — just less instant notification.
        console.warn("Formspree notification failed:", err);
      }
      finishOrder(form);
      return;
    }

    // Fallback if Formspree isn't configured: open the customer's email
    // app with the order pre-filled. Still no WhatsApp involved.
    const subject = encodeURIComponent(`New order — ${SETTINGS.brandName}`);
    const body = encodeURIComponent(
      buildOrderText() +
      `\n\nName: ${document.getElementById("custName").value}` +
      `\nPhone: ${document.getElementById("custPhone").value}` +
      `\nCity: ${document.getElementById("custCity").value}` +
      `\nAddress: ${document.getElementById("custAddress").value}` +
      `\nNote: ${document.getElementById("custNote").value}`
    );
    window.location.href = `mailto:${SETTINGS.ownerEmail}?subject=${subject}&body=${body}`;
    finishOrder(form);
  }

  function finishOrder(form) {
    cart = [];
    saveCart();
    renderCart();
    showOrderSuccess();
    form.reset();
    setSubmitting(false);
  }

  function handleSuccessClose() {
    closeCheckoutModal();
  }

  /* ---------------- EVENT BINDING ---------------- */
  function bindEvents() {
    document.getElementById("cartToggle").addEventListener("click", openCart);
    document.getElementById("closeCart").addEventListener("click", closeCart);
    document.getElementById("overlay").addEventListener("click", closeCart);

    document.getElementById("closeDetailModal").addEventListener("click", closeProductDetail);
    document.getElementById("detailOverlay").addEventListener("click", closeProductDetail);

    document.getElementById("checkoutBtn").addEventListener("click", openCheckout);
    document.getElementById("closeCheckout").addEventListener("click", closeCheckoutModal);
    document.getElementById("checkoutOverlay").addEventListener("click", closeCheckoutModal);
    document.getElementById("successClose").addEventListener("click", handleSuccessClose);

    document.querySelectorAll('input[name="payment"]').forEach(radio => {
      radio.addEventListener("change", togglePaymentInstructions);
    });

    document.getElementById("checkoutForm").addEventListener("submit", handleCheckoutSubmit);
  }
})();
