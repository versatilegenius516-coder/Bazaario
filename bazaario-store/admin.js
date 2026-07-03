/* ============================================================
   ADMIN LOGIC
   ============================================================ */

(function () {
  "use strict";

  let db = null;
  let auth = null;
  let storage = null;

  let categories = []; // live list, kept in sync from Firestore
  let pendingMedia = []; // photos/videos attached to the product currently being edited
  let pendingFiles = []; // raw File objects queued for upload on save
  let reviewFilter = "pending";
  let productsCache = []; // used to label reviews with product titles

  document.addEventListener("DOMContentLoaded", () => {
    if (!isFirebaseConfigured()) {
      show("notConfiguredScreen");
      return;
    }

    try {
      firebase.initializeApp(FIREBASE_CONFIG);
      db = firebase.firestore();
      auth = firebase.auth();
      storage = firebase.storage();

      auth.onAuthStateChanged((user) => {
        if (user) {
          show("adminApp");
          initAdminApp();
        } else {
          show("loginScreen");
        }
      });

      bindLogin();
    } catch (err) {
      showSetupError(err);
    }
  });

  function showSetupError(err) {
    const card = document.querySelector("#notConfiguredScreen .admin-card");
    card.innerHTML =
      "<h2>Something's wrong with the Firebase setup</h2>" +
      "<p>The page tried to connect to Firebase but hit an error:</p>" +
      "<p><code>" + escapeHtml(err && err.message ? err.message : String(err)) + "</code></p>" +
      "<p>Double-check the values in <code>firebase-config.js</code> match exactly what Firebase showed you — no extra spaces, every value still in quotes, variable name spelled <code>FIREBASE_CONFIG</code>.</p>";
    show("notConfiguredScreen");
  }

  function show(id) {
    ["notConfiguredScreen", "loginScreen", "adminApp"].forEach(s => {
      document.getElementById(s).hidden = (s !== id);
    });
  }

  /* ---------------- LOGIN ---------------- */
  function bindLogin() {
    document.getElementById("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("loginEmail").value;
      const password = document.getElementById("loginPassword").value;
      const errorEl = document.getElementById("loginError");
      errorEl.hidden = true;
      try {
        await auth.signInWithEmailAndPassword(email, password);
      } catch (err) {
        errorEl.textContent = "Couldn't sign in — check your email and password.";
        errorEl.hidden = false;
      }
    });

    document.getElementById("logoutBtn").addEventListener("click", () => auth.signOut());
  }

  /* ---------------- ADMIN APP INIT (runs once per login) ---------------- */
  let initialized = false;
  function initAdminApp() {
    if (initialized) return;
    initialized = true;

    // Quick write-permission check so we catch rules issues immediately
    db.collection("settings").doc("_admin_ping").set({ ts: Date.now() })
      .then(() => db.collection("settings").doc("_admin_ping").delete())
      .catch((err) => {
        const banner = document.createElement("div");
        banner.style.cssText = "background:#C0392B;color:#fff;padding:12px 20px;font-size:0.88rem;font-weight:600;";
        banner.textContent = "⚠️ Firebase write permission denied. Your Firestore rules may not be published correctly. Nothing will save until this is fixed. Error: " + (err.message || err);
        document.getElementById("adminApp").prepend(banner);
      });

    bindTabs();
    bindProductModal();
    bindCategoryModal();
    bindSettingsForm();
    bindImportStarter();
    bindReviewFilters();

    listenToCategories();
    listenToProducts();
    listenToOrders();
    listenToReviews();
    loadSettingsIntoForm();
  }

  function bindTabs() {
    document.querySelectorAll(".tab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        document.querySelectorAll(".tab-panel").forEach(p => p.hidden = true);
        document.getElementById("tab-" + btn.dataset.tab).hidden = false;
      });
    });
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str == null ? "" : String(str);
    return div.innerHTML;
  }

  const fmt = (n) => `Rs. ${Number(n || 0).toLocaleString()}`;

  function isVideoUrl(url) {
    return /\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i.test(url || "");
  }

  /* ---------------- CATEGORIES ---------------- */
  function listenToCategories() {
    db.collection("settings").doc("categories").onSnapshot((doc) => {
      categories = doc.exists && Array.isArray(doc.data().list) ? doc.data().list : ["Beauty"];
      renderCategorySelect();
      renderCategoriesList();
    });
  }

  function renderCategorySelect() {
    const select = document.getElementById("prod_category");
    const current = select.value;
    select.innerHTML = categories.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    if (categories.includes(current)) select.value = current;
  }

  function renderCategoriesList() {
    const list = document.getElementById("categoriesList");
    if (categories.length === 0) {
      list.innerHTML = `<p class="admin-empty">No categories yet.</p>`;
      return;
    }
    list.innerHTML = categories.map(c => `
      <div class="admin-row">
        <div class="row-info"><div class="row-title">${escapeHtml(c)}</div></div>
        <div class="row-actions">
          <button class="btn-link btn-link-danger" data-cat="${escapeHtml(c)}">Remove</button>
        </div>
      </div>
    `).join("");

    list.querySelectorAll("[data-cat]").forEach(btn => {
      btn.addEventListener("click", () => removeCategory(btn.dataset.cat));
    });
  }

  function bindCategoryModal() {
    document.getElementById("manageCategoriesBtn").addEventListener("click", () => {
      document.getElementById("categoryModal").classList.add("open");
      document.getElementById("categoryOverlay").classList.add("visible");
    });
    document.getElementById("closeCategoryModal").addEventListener("click", closeCategoryModal);
    document.getElementById("categoryOverlay").addEventListener("click", closeCategoryModal);
    document.getElementById("addCategoryBtn").addEventListener("click", addCategory);
  }

  function closeCategoryModal() {
    document.getElementById("categoryModal").classList.remove("open");
    document.getElementById("categoryOverlay").classList.remove("visible");
  }

  async function addCategory() {
    const input = document.getElementById("newCategoryInput");
    const name = input.value.trim();
    if (!name) return;
    if (categories.includes(name)) { input.value = ""; return; }
    const updated = [...categories, name];
    await db.collection("settings").doc("categories").set({ list: updated }, { merge: true });
    input.value = "";
  }

  async function removeCategory(name) {
    if (!confirm(`Remove "${name}"? Products already using it will keep showing it until you edit them.`)) return;
    const updated = categories.filter(c => c !== name);
    await db.collection("settings").doc("categories").set({ list: updated }, { merge: true });
  }

  /* ---------------- IMPORT STARTER PRODUCTS ---------------- */
  function bindImportStarter() {
    document.getElementById("importStarterBtn").addEventListener("click", async () => {
      const btn = document.getElementById("importStarterBtn");
      btn.disabled = true;
      btn.textContent = "Importing...";
      try {
        for (const p of FALLBACK_PRODUCTS) {
          const images = Array.isArray(p.images) ? p.images : (p.image ? [p.image] : []);
          await db.collection("products").add({
            title: p.title,
            price: p.price,
            compareAt: p.compareAt || null,
            category: p.category,
            images,
            image: images[0] || "",
            emoji: p.emoji || "",
            description: p.description || "",
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          });
        }
        document.getElementById("importStarterBanner").hidden = true;
      } catch (err) {
        alert("Couldn't import starter products: " + (err.message || err));
        btn.disabled = false;
        btn.textContent = "Import the 3 starter products";
      }
    });
  }

  /* ---------------- PRODUCTS ---------------- */
  function listenToProducts() {
    db.collection("products").orderBy("createdAt", "desc").onSnapshot((snapshot) => {
      const list = document.getElementById("productsList");
      productsCache = snapshot.docs.map(d => Object.assign({ id: d.id }, d.data()));

      // Show the "import starter products" prompt only while the store is
      // still running purely on hardcoded fallback data (no real products
      // saved yet) — once any product exists, this banner is irrelevant.
      document.getElementById("importStarterBanner").hidden = !snapshot.empty;

      if (snapshot.empty) {
        list.innerHTML = `<p class="admin-empty">No products saved yet — the 3 starter products are showing on your storefront from built-in demo data. Click "Add Product" to create a real one, or import the starter products above to manage them here too.</p>`;
        return;
      }
      list.innerHTML = snapshot.docs.map(doc => {
        const p = doc.data();
        const firstMedia = (p.images && p.images[0]) || p.image || "";
        const isVideo = isVideoUrl(firstMedia);
        const thumb = firstMedia
          ? (isVideo
              ? `<video src="${escapeHtml(firstMedia)}" muted></video><span class="video-badge">▶</span>`
              : `<img src="${escapeHtml(firstMedia)}" alt="">`)
          : `<span class="row-emoji">${p.emoji || "🛍️"}</span>`;
        return `
          <div class="admin-row">
            <div class="row-thumb">${thumb}</div>
            <div class="row-info">
              <div class="row-title">${escapeHtml(p.title)}</div>
              <div class="row-sub">${escapeHtml(p.category)} · ${fmt(p.price)}${p.compareAt ? ` <span class="row-strike">${fmt(p.compareAt)}</span>` : ""}</div>
            </div>
            <div class="row-actions">
              <button class="btn-link" data-action="edit" data-id="${doc.id}">Edit</button>
              <button class="btn-link btn-link-danger" data-action="delete" data-id="${doc.id}">Delete</button>
            </div>
          </div>
        `;
      }).join("");

      list.querySelectorAll("[data-action='edit']").forEach(btn => {
        btn.addEventListener("click", () => openProductModal(btn.dataset.id));
      });
      list.querySelectorAll("[data-action='delete']").forEach(btn => {
        btn.addEventListener("click", () => deleteProduct(btn.dataset.id));
      });
    });
  }

  async function deleteProduct(id) {
    if (!confirm("Delete this product? This can't be undone.")) return;
    await db.collection("products").doc(id).delete();
  }

  function bindProductModal() {
    document.getElementById("newProductBtn").addEventListener("click", () => openProductModal(null));
    document.getElementById("closeProductModal").addEventListener("click", closeProductModal);
    document.getElementById("productOverlay").addEventListener("click", closeProductModal);
    document.getElementById("productForm").addEventListener("submit", saveProduct);

    document.getElementById("prod_image_file").addEventListener("change", (e) => {
      const files = Array.from(e.target.files || []);
      files.forEach(file => {
        pendingFiles.push(file);
        pendingMedia.push({
          previewUrl: URL.createObjectURL(file),
          isFile: true,
          fileRef: file,
          isVideo: file.type.startsWith("video/"),
        });
      });
      e.target.value = "";
      renderMediaList();
    });

    document.getElementById("addImageUrlBtn").addEventListener("click", () => {
      const input = document.getElementById("prod_image_url_input");
      const url = input.value.trim();
      if (!url) return;
      pendingMedia.push({ previewUrl: url, isFile: false, isVideo: isVideoUrl(url) });
      input.value = "";
      renderMediaList();
    });
  }

  function renderMediaList() {
    const wrap = document.getElementById("prod_images_list");
    if (pendingMedia.length === 0) {
      wrap.innerHTML = `<p class="admin-subtle">No photos or videos added yet — upload from your device or paste a link below.</p>`;
      return;
    }
    wrap.innerHTML = pendingMedia.map((m, i) => `
      <div class="image-thumb-card">
        ${m.isVideo
          ? `<video src="${escapeHtml(m.previewUrl)}" muted></video><span class="video-badge">▶</span>`
          : `<img src="${escapeHtml(m.previewUrl)}" alt="">`}
        <button type="button" class="image-remove-btn" data-idx="${i}">✕</button>
      </div>
    `).join("");

    wrap.querySelectorAll(".image-remove-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.idx);
        const removed = pendingMedia.splice(idx, 1)[0];
        if (removed && removed.isFile) {
          pendingFiles = pendingFiles.filter(f => f !== removed.fileRef);
        }
        renderMediaList();
      });
    });
  }

  async function openProductModal(id) {
    const form = document.getElementById("productForm");
    form.reset();
    document.getElementById("prod_id").value = "";
    document.getElementById("productModalTitle").textContent = id ? "Edit Product" : "Add Product";
    pendingMedia = [];
    pendingFiles = [];
    renderCategorySelect();

    if (id) {
      const doc = await db.collection("products").doc(id).get();
      if (doc.exists) {
        const p = doc.data();
        document.getElementById("prod_id").value = id;
        document.getElementById("prod_title").value = p.title || "";
        document.getElementById("prod_price").value = p.price || "";
        document.getElementById("prod_compareAt").value = p.compareAt || "";
        if (p.category && categories.includes(p.category)) {
          document.getElementById("prod_category").value = p.category;
        }
        document.getElementById("prod_emoji").value = p.emoji || "";
        document.getElementById("prod_description").value = p.description || "";

        const existingMedia = Array.isArray(p.images) ? p.images : (p.image ? [p.image] : []);
        pendingMedia = existingMedia.map(url => ({ previewUrl: url, isFile: false, existing: true, isVideo: isVideoUrl(url) }));
      }
    }

    renderMediaList();
    document.getElementById("productModal").classList.add("open");
    document.getElementById("productOverlay").classList.add("visible");
  }

  function closeProductModal() {
    document.getElementById("productModal").classList.remove("open");
    document.getElementById("productOverlay").classList.remove("visible");
    // Reset status text so it doesn't carry over to next open
    const statusEl = document.getElementById("productSaveStatus");
    if (statusEl) { statusEl.hidden = true; statusEl.textContent = ""; }
    const saveBtn = document.getElementById("saveProductBtn");
    if (saveBtn) saveBtn.disabled = false;
    pendingMedia = [];
    pendingFiles = [];
  }

  function withTimeout(promise, ms, label) {
    return Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error(
        `${label} timed out after ${ms / 1000}s. This usually means Firebase Storage isn't fully set up yet — ` +
        `double-check you completed BOTH steps in the README: "Get started" in Storage, AND publishing the Storage security rules.`
      )), ms))
    ]);
  }

  async function uploadPendingFile(file) {
    const path = `products/${Date.now()}_${Math.random().toString(36).slice(2)}_${file.name}`;
    const ref = storage.ref(path);
    await withTimeout(ref.put(file), 20000, "Upload");
    return await withTimeout(ref.getDownloadURL(), 10000, "Getting file link");
  }

  async function saveProduct(e) {
    e.preventDefault();
    const saveBtn = document.getElementById("saveProductBtn");
    const statusEl = document.getElementById("productSaveStatus");
    saveBtn.disabled = true;
    statusEl.hidden = false;
    statusEl.style.color = "var(--ink-soft)";
    statusEl.textContent = "Saving...";

    try {
      const finalMedia = [];
      let uploadCount = 0;
      const totalFiles = pendingMedia.filter(m => m.isFile).length;
      for (const m of pendingMedia) {
        if (m.isFile) {
          uploadCount++;
          statusEl.textContent = `Uploading ${uploadCount} of ${totalFiles}...`;
          const url = await uploadPendingFile(m.fileRef);
          finalMedia.push(url);
        } else {
          finalMedia.push(m.previewUrl);
        }
      }

      statusEl.textContent = "Saving to database...";
      const id = document.getElementById("prod_id").value;
      const data = {
        title: document.getElementById("prod_title").value.trim(),
        price: Number(document.getElementById("prod_price").value),
        compareAt: document.getElementById("prod_compareAt").value ? Number(document.getElementById("prod_compareAt").value) : null,
        category: document.getElementById("prod_category").value,
        images: finalMedia,
        image: finalMedia[0] || "",
        emoji: document.getElementById("prod_emoji").value.trim(),
        description: document.getElementById("prod_description").value.trim(),
      };

      if (id) {
        await db.collection("products").doc(id).update(data);
      } else {
        data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
        await db.collection("products").add(data);
      }
      // Success — close modal (which resets statusEl)
      closeProductModal();
    } catch (err) {
      // Keep the modal open so user can read the error and retry
      saveBtn.disabled = false;
      statusEl.hidden = false;
      statusEl.style.color = "var(--danger)";
      statusEl.textContent = "Error: " + (err.message || String(err));
    }
  }

  /* ---------------- ORDERS ---------------- */
  function listenToOrders() {
    db.collection("orders").orderBy("createdAt", "desc").limit(100).onSnapshot((snapshot) => {
      const list = document.getElementById("ordersList");
      if (snapshot.empty) {
        list.innerHTML = `<p class="admin-empty">No orders yet.</p>`;
        return;
      }
      list.innerHTML = snapshot.docs.map(doc => {
        const o = doc.data();
        const when = o.createdAt && o.createdAt.toDate ? o.createdAt.toDate().toLocaleString() : "";
        const itemsText = (o.items || []).map(i => `${i.qty} × ${i.title}`).join(", ");
        const methodLabel = { cod: "Cash on Delivery", jazzcash: "JazzCash", easypaisa: "Easypaisa" }[o.paymentMethod] || o.paymentMethod;
        return `
          <div class="admin-row admin-row-order">
            <div class="row-info">
              <div class="row-title">${escapeHtml(o.name)} — ${fmt(o.total)}</div>
              <div class="row-sub">${escapeHtml(itemsText)}</div>
              <div class="row-sub">${escapeHtml(o.phone)} · ${escapeHtml(o.city)} · ${escapeHtml(methodLabel)}${o.transactionId ? " · Txn: " + escapeHtml(o.transactionId) : ""}</div>
              <div class="row-sub row-faint">${escapeHtml(o.address)}</div>
              <div class="row-faint">${when}</div>
            </div>
            <div class="row-actions">
              <span class="status-badge status-${escapeHtml(o.status || "new")}">${escapeHtml(o.status || "new")}</span>
            </div>
          </div>
        `;
      }).join("");
    });
  }

  /* ---------------- REVIEWS ---------------- */
  function bindReviewFilters() {
    document.querySelectorAll(".review-filter-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".review-filter-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        reviewFilter = btn.dataset.filter;
        renderReviewsList();
      });
    });
  }

  let allReviews = [];
  function listenToReviews() {
    db.collection("reviews").orderBy("createdAt", "desc").onSnapshot((snapshot) => {
      allReviews = snapshot.docs.map(d => Object.assign({ id: d.id }, d.data()));
      renderReviewsList();
    });
  }

  function productTitleFor(productId) {
    const p = productsCache.find(p => p.id === productId);
    return p ? p.title : "(product no longer exists)";
  }

  function renderReviewsList() {
    const list = document.getElementById("reviewsList");
    const filtered = reviewFilter === "all"
      ? allReviews
      : allReviews.filter(r => (r.status || "pending") === reviewFilter);

    if (filtered.length === 0) {
      list.innerHTML = `<p class="admin-empty">No ${reviewFilter === "all" ? "" : reviewFilter + " "}reviews.</p>`;
      return;
    }

    list.innerHTML = filtered.map(r => {
      const stars = "★".repeat(r.rating || 0) + "☆".repeat(5 - (r.rating || 0));
      const media = (r.media || []).map(url =>
        isVideoUrl(url)
          ? `<video src="${escapeHtml(url)}" controls class="review-media-item"></video>`
          : `<img src="${escapeHtml(url)}" class="review-media-item" alt="">`
      ).join("");
      const comments = (r.comments || []).map(c =>
        `<div class="review-comment"><strong>${escapeHtml(c.name)}:</strong> ${escapeHtml(c.text)}</div>`
      ).join("");

      return `
        <div class="admin-row admin-row-review">
          <div class="row-info">
            <div class="row-title">${escapeHtml(r.customerName)} <span class="review-stars">${stars}</span></div>
            <div class="row-sub row-faint">on ${escapeHtml(productTitleFor(r.productId))}</div>
            <div class="row-sub">${escapeHtml(r.text)}</div>
            ${media ? `<div class="review-media-row">${media}</div>` : ""}
            ${comments ? `<div class="review-comments">${comments}</div>` : ""}
          </div>
          <div class="row-actions review-actions">
            <span class="status-badge status-${escapeHtml(r.status || "pending")}">${escapeHtml(r.status || "pending")}</span>
            ${r.status !== "approved" ? `<button class="btn-link" data-action="approve" data-id="${r.id}">Approve</button>` : ""}
            ${r.status !== "rejected" ? `<button class="btn-link" data-action="reject" data-id="${r.id}">Reject</button>` : ""}
            <button class="btn-link btn-link-danger" data-action="delete-review" data-id="${r.id}">Delete</button>
          </div>
        </div>
      `;
    }).join("");

    list.querySelectorAll("[data-action='approve']").forEach(btn => {
      btn.addEventListener("click", () => setReviewStatus(btn.dataset.id, "approved"));
    });
    list.querySelectorAll("[data-action='reject']").forEach(btn => {
      btn.addEventListener("click", () => setReviewStatus(btn.dataset.id, "rejected"));
    });
    list.querySelectorAll("[data-action='delete-review']").forEach(btn => {
      btn.addEventListener("click", () => deleteReview(btn.dataset.id));
    });
  }

  async function setReviewStatus(id, status) {
    await db.collection("reviews").doc(id).update({ status });
  }

  async function deleteReview(id) {
    if (!confirm("Delete this review permanently? This also removes any comments on it.")) return;
    await db.collection("reviews").doc(id).delete();
  }

  /* ---------------- SETTINGS ---------------- */
  let currentLogoUrl = ""; // tracks the saved/uploaded Firebase URL, separate from preview src

  async function loadSettingsIntoForm() {
    const doc = await db.collection("settings").doc("store").get();
    const s = Object.assign({}, FALLBACK_SETTINGS, doc.exists ? doc.data() : {});

    currentLogoUrl = s.logoUrl || "";

    document.getElementById("set_brandName").value = s.brandName || "";
    document.getElementById("set_tagline").value = s.tagline || "";

    // Logo preview
    if (currentLogoUrl) {
      document.getElementById("logoPreview").src = currentLogoUrl;
      document.getElementById("logoPreviewWrap").hidden = false;
    } else {
      document.getElementById("logoPreviewWrap").hidden = true;
    }
    document.getElementById("set_deliveryCharge").value = s.deliveryCharge != null ? s.deliveryCharge : 0;
    document.getElementById("set_freeDelivery").checked = !!s.freeDelivery;
    document.getElementById("set_cities").value = s.cities || "";
    document.getElementById("set_noteEnabled").checked = !!s.noteEnabled;
    document.getElementById("set_noteText").value = s.noteText || "";
    document.getElementById("set_gaId").value = s.gaId || "";
    document.getElementById("set_reviewsRequireApproval").checked = s.reviewsRequireApproval !== false;
    document.getElementById("set_allowReviewMedia").checked = s.allowReviewMedia !== false;
    document.getElementById("set_allowReviewComments").checked = s.allowReviewComments !== false;
    document.getElementById("set_whatsappNumber").value = s.whatsappNumber || "";
    document.getElementById("set_jazzCashNumber").value = s.jazzCashNumber || "";
    document.getElementById("set_jazzCashAccountTitle").value = s.jazzCashAccountTitle || "";
    document.getElementById("set_easypaisaNumber").value = s.easypaisaNumber || "";
    document.getElementById("set_easypaisaAccountTitle").value = s.easypaisaAccountTitle || "";
    document.getElementById("set_formspreeEndpoint").value = s.formspreeEndpoint || "";
    document.getElementById("set_ownerEmail").value = s.ownerEmail || "";
  }

  function bindSettingsForm() {
    // Logo preview when file selected (just for visual preview — not uploaded yet)
    document.getElementById("set_logoFile").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      document.getElementById("logoPreview").src = url;
      document.getElementById("logoPreviewWrap").hidden = false;
      // Don't set currentLogoUrl yet — that only gets set after real upload on save
    });

    // Remove logo
    document.getElementById("removeLogoBtn").addEventListener("click", async () => {
      if (!confirm("Remove the store logo? The header will show the store name as text instead.")) return;
      document.getElementById("set_logoFile").value = "";
      document.getElementById("logoPreviewWrap").hidden = true;
      document.getElementById("logoPreview").src = "";
      currentLogoUrl = "";
      try {
        await db.collection("settings").doc("store").set({ logoUrl: "" }, { merge: true });
      } catch (err) {
        alert("Error removing logo: " + (err.message || err));
      }
    });

    document.getElementById("settingsForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector("button[type='submit']");
      const savedEl = document.getElementById("settingsSaved");
      btn.disabled = true;
      btn.textContent = "Saving...";

      try {
        // Only upload a new logo file if one was actually chosen this session
        const logoFile = document.getElementById("set_logoFile").files && document.getElementById("set_logoFile").files[0];
        if (logoFile) {
          btn.textContent = "Uploading logo...";
          const path = `settings/logo_${Date.now()}_${logoFile.name}`;
          const ref = storage.ref(path);
          await ref.put(logoFile);
          currentLogoUrl = await ref.getDownloadURL();
          document.getElementById("logoPreview").src = currentLogoUrl;
          document.getElementById("logoPreviewWrap").hidden = false;
          document.getElementById("set_logoFile").value = "";
        }

        btn.textContent = "Saving settings...";
        const data = {
          brandName: document.getElementById("set_brandName").value.trim(),
          tagline: document.getElementById("set_tagline").value.trim(),
          logoUrl: currentLogoUrl,
          deliveryCharge: Number(document.getElementById("set_deliveryCharge").value || 0),
          freeDelivery: document.getElementById("set_freeDelivery").checked,
          cities: document.getElementById("set_cities").value.trim(),
          noteEnabled: document.getElementById("set_noteEnabled").checked,
          noteText: document.getElementById("set_noteText").value.trim(),
          gaId: document.getElementById("set_gaId").value.trim(),
          reviewsRequireApproval: document.getElementById("set_reviewsRequireApproval").checked,
          allowReviewMedia: document.getElementById("set_allowReviewMedia").checked,
          allowReviewComments: document.getElementById("set_allowReviewComments").checked,
          whatsappNumber: document.getElementById("set_whatsappNumber").value.trim(),
          jazzCashNumber: document.getElementById("set_jazzCashNumber").value.trim(),
          jazzCashAccountTitle: document.getElementById("set_jazzCashAccountTitle").value.trim(),
          easypaisaNumber: document.getElementById("set_easypaisaNumber").value.trim(),
          easypaisaAccountTitle: document.getElementById("set_easypaisaAccountTitle").value.trim(),
          formspreeEndpoint: document.getElementById("set_formspreeEndpoint").value.trim(),
          ownerEmail: document.getElementById("set_ownerEmail").value.trim(),
          currency: "Rs.",
        };
        await db.collection("settings").doc("store").set(data, { merge: true });

        savedEl.hidden = false;
        savedEl.style.color = "var(--emerald)";
        savedEl.textContent = "Saved ✓";
        setTimeout(() => { savedEl.hidden = true; }, 3000);
      } catch (err) {
        savedEl.hidden = false;
        savedEl.style.color = "var(--danger)";
        savedEl.textContent = "Error saving: " + (err.message || String(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Save Settings";
      }
    });
  }
})();
