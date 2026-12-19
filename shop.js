/* Trinket storefront */
(function () {
  var TK = window.TK, C = window.TrinketCalc, A = window.TKArt, I = A.icon, inr = C.inr;
  var root = document.getElementById("shop");
  if (!root) return;

  var CATS = [
    { id: "earrings", label: "Earrings", icon: "earring" },
    { id: "rings", label: "Rings", icon: "ring" },
    { id: "necklaces", label: "Necklaces", icon: "necklace" },
    { id: "bracelets", label: "Bracelets", icon: "bracelet" }
  ];
  var S = { products: [], settings: {}, promos: [], cat: "all", q: "", sort: "featured", inStock: false };
  var artCache = {};

  function store(key, val) {
    try { if (val === undefined) return JSON.parse(localStorage.getItem(key) || "null"); localStorage.setItem(key, JSON.stringify(val)); } catch (e) { return null; }
  }
  var bag = store("trinket.bag") || [];
  var wish = store("trinket.wish") || [];
  var promoCode = store("trinket.promo") || "";
  var seen = {};
  function saveBag() { store("trinket.bag", bag); store("trinket.promo", promoCode); updateCounts(); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function prod(id) { return S.products.filter(function (p) { return p.id === id; })[0]; }
  function img(p, i) {
    if (p.images && p.images.length) return p.images[i || 0] || p.images[0];
    if (p.cover) return p.cover;
    if (!artCache[p.id]) artCache[p.id] = A.art(Object.assign({ kind: p.category }, p.art || {}));
    return artCache[p.id];
  }
  // ----- festive sale -----
  function liveAutos() {
    var now = Date.now();
    return (S.promos || []).filter(function (o) { return o.auto && o.active !== false && (!o.starts || now >= o.starts) && (!o.ends || now <= o.ends); });
  }
  function offerText(o) {
    var v = o.type === "flat" ? inr(+o.value) + " off" : (+o.value) + "% off";
    return v + (o.minOrder ? " on orders of " + inr(o.minOrder) + "+" : " on everything") + (o.categories && o.categories.length ? " (" + o.categories.join(", ") + ")" : "");
  }
  function saleBanner() {
    var l = liveAutos(); if (!l.length) return "";
    l.sort(function (a, b) { return (a.minOrder || 0) - (b.minOrder || 0); });
    var title = l.map(function (o) { return o.note; }).filter(Boolean)[0] || "Festive Sale";
    var ends = Math.max.apply(null, l.map(function (o) { return o.ends || 0; }));
    var st = S.settings || {};
    var ship = st.freeShipAbove > 0 ? "Free shipping from " + inr(st.freeShipAbove) : "Free shipping on every order";
    return '<section class="sale"><div class="wrap"><div class="sale-in"><div class="sale-spark" aria-hidden="true">' + I("sparkle", 22) + "</div>" +
      '<div class="sale-copy"><div class="sale-t">' + esc(title) + '</div><div class="sale-tiers">' + l.map(function (o) { return "<span>" + esc(offerText(o)) + "</span>"; }).join("") + "<span>" + ship + "</span></div>" +
      '<div class="sale-note">Applied automatically in your bag. No code needed.' + (ends ? ' <b class="sale-cd" data-ends="' + ends + '"></b>' : "") + "</div></div>" +
      '<button class="btn btn-primary btn-sm" data-act="shopnow">Shop the sale ' + I("right", 16) + "</button></div></div></section>";
  }
  function tickCountdown() {
    document.querySelectorAll(".sale-cd").forEach(function (el) {
      var ms = +el.dataset.ends - Date.now();
      if (ms <= 0) { el.textContent = "Ends today"; return; }
      var d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
      el.textContent = "Ends in " + (d ? d + "d " : "") + h + "h " + (d ? "" : m + "m");
    });
  }
  setInterval(tickCountdown, 30000);
  // Next bigger offer the shopper can reach by adding a little more.
  function nextOffer(t) {
    var goods = t.subtotal, best = null;
    liveAutos().forEach(function (o) {
      if (!o.minOrder || o.minOrder <= goods || (o.categories && o.categories.length)) return;
      var off = o.type === "flat" ? +o.value : Math.round(o.minOrder * (+o.value) / 100);
      if (o.maxDiscount) off = Math.min(off, +o.maxDiscount);
      if (off <= (t.discount || 0)) return;
      if (!best || o.minOrder < best.minOrder) best = o;
    });
    return best ? { short: best.minOrder - goods, text: offerText(best).replace(/ on orders of .*$/, "") } : null;
  }
  // ----- sharing -----
  function shopUrl(id) { return location.origin + "/" + (id ? "?p=" + encodeURIComponent(id) : ""); }
  function shareText(p) { var o = offerFor(p); return p.name + " · " + inr(o ? o.price : p.price) + (o ? " (" + o.pct + "% off)" : "") + " · Trinket by Sheela Daniel"; }
  function payWays() {
    var st = S.settings || {}, w = [], cod = st.codMin != null ? +st.codMin : 1000;
    if (TK.cfg.onlinePayments) w.push("Card");
    if (TK.cfg.onlinePayments || st.upiId) w.push("UPI (Google Pay, PhonePe, Paytm)");
    w.push(cod > 0 ? "cash on delivery on orders from " + inr(cod) : "cash on delivery");
    return w.length > 1 ? w.slice(0, -1).join(", ") + " or " + w[w.length - 1] : w[0].charAt(0).toUpperCase() + w[0].slice(1);
  }
  function views(n) { n = n || 0; return n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k" : String(n); }
  function stockChip(p) {
    if (p.stock <= 0) return '<span class="chip bad">Sold out</span>';
    if (p.stock <= 3) return '<span class="chip warn">Only ' + p.stock + " left</span>";
    return '<span class="chip ok">In stock</span>';
  }
  // Best automatic offer for one piece (no code needed)
  function offerFor(p) {
    var now = Date.now(), best = null;
    (S.promos || []).forEach(function (o) {
      if (!o.auto || o.active === false || (o.starts && now < o.starts) || (o.ends && now > o.ends)) return;
      if (o.categories && o.categories.length && o.categories.indexOf(p.category) < 0) return;
      if (o.minOrder && o.minOrder > p.price) return;
      var off = o.type === "flat" ? Math.min(+o.value || 0, p.price) : Math.round(p.price * (+o.value || 0) / 100);
      if (o.maxDiscount) off = Math.min(off, +o.maxDiscount);
      if (off > 0 && (!best || off > best.off)) best = { off: off, price: p.price - off, label: o.note || o.code, pct: Math.round(off / p.price * 100) };
    });
    return best;
  }
  function priceHtml(p) {
    var o = offerFor(p);
    if (o) return '<div class="price"><b>' + inr(o.price) + "</b><s>" + inr(p.mrp && p.mrp > p.price ? p.mrp : p.price) + '</s><span class="off">' + Math.round((1 - o.price / (p.mrp && p.mrp > p.price ? p.mrp : p.price)) * 100) + '% off</span></div><div class="offer-line">' + I("sparkle", 13) + " " + esc(o.label) + "</div>";
    var off = p.mrp && p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
    return '<div class="price"><b>' + inr(p.price) + "</b>" + (off ? "<s>" + inr(p.mrp) + '</s><span class="off">' + off + "% off</span>" : "") + "</div>";
  }

  /* ---------- toasts ---------- */
  var toastHost = document.getElementById("toasts");
  function toast(html, cls, ms) {
    var t = document.createElement("div"); t.className = "toast " + (cls || ""); t.innerHTML = html;
    toastHost.appendChild(t); setTimeout(function () { t.remove(); }, ms || 3200);
  }
  TK.on("warn", function (m) { toast(I("alert", 18) + "<span>" + esc(m) + "</span>", "", 6000); });

  /* ---------- sheets ---------- */
  var Z = 100, sheets = {};
  function sheet(id, cls, title, body, foot) {
    var s = sheets[id];
    if (!s) {
      var scrim = document.createElement("div"); scrim.className = "scrim"; scrim.dataset.act = "close"; scrim.dataset.sheet = id;
      var el = document.createElement("div"); el.className = "sheet " + cls; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.id = "sheet-" + id;
      document.body.appendChild(scrim); document.body.appendChild(el);
      s = sheets[id] = { el: el, scrim: scrim };
      Z += 2; scrim.style.zIndex = Z; el.style.zIndex = Z + 1;
      requestAnimationFrame(function () { scrim.classList.add("on"); el.classList.add("on"); });
      document.body.style.overflow = "hidden";
    }
    s.el.innerHTML = '<div class="sheet-hd"><h2>' + title + '</h2><button class="iconbtn" data-act="close" data-sheet="' + id + '" aria-label="Close">' + I("close") + "</button></div>" +
      '<div class="sheet-bd">' + body + "</div>" + (foot ? '<div class="sheet-ft">' + foot + "</div>" : "");
    return s.el;
  }
  function closeSheet(id) {
    var s = sheets[id]; if (!s) return;
    delete sheets[id];
    s.el.classList.remove("on"); s.scrim.classList.remove("on");
    setTimeout(function () { s.el.remove(); s.scrim.remove(); }, 260);
    if (!Object.keys(sheets).length) document.body.style.overflow = "";
    if (s.onclose) s.onclose();
  }
  function topSheet() { var ids = Object.keys(sheets); return ids[ids.length - 1]; }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && topSheet()) closeSheet(topSheet()); });

  /* ---------- shell ---------- */

  // ----- Trinket logo mark: a faceted gold gem with a sparkle -----
  var markN = 0;
  function logoMark(size, cls) {
    var g = "tkg" + (++markN);
    return '<svg class="tk-mark' + (cls ? " " + cls : "") + '" width="' + size + '" height="' + size + '" viewBox="0 0 100 100" aria-hidden="true">' +
      '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF1C9"/><stop offset=".45" stop-color="#E2B45A"/><stop offset="1" stop-color="#A06C22"/></linearGradient></defs>' +
      '<circle cx="50" cy="52" r="43" fill="none" stroke="url(#' + g + ')" stroke-width="2.6"/><circle cx="50" cy="52" r="37.5" fill="none" stroke="url(#' + g + ')" stroke-width="1"/>' +
      '<path d="M30 33h40v9.5h-2.4c-.6-3.6-2.2-5.4-6-5.4h-7.4v31.6c0 2.8 1 3.8 4.6 4.1v2.2H41.2v-2.2c3.6-.3 4.6-1.3 4.6-4.1V37.1h-7.4c-3.8 0-5.4 1.8-6 5.4H30z" fill="url(#' + g + ')"/>' +
      '<path d="M50 1.5l2.3 4.7 4.7 2.3-4.7 2.3L50 15.5l-2.3-4.7-4.7-2.3 4.7-2.3z" fill="url(#' + g + ')"/></svg>';
  }
  function logoLockup() {
    return '<div class="tk-emblem" role="img" aria-label="Trinket by Sheela Daniel">' + logoMark(130, "big") +
      '<span class="wm">Trinket</span><span class="wb">by Sheela Daniel</span>' +
      '<span class="tk-rule" aria-hidden="true"><i></i>' + logoMark(20) + '<i></i></span><span class="tk-tag">Handmade jewellery</span></div>';
  }
  var ASSETS = window.TRINKET_ASSETS || { logo: "assets/trinket-logo.jpg", banner: "assets/trinket-banner.jpg" };
  var IG_DEFAULT = "trinket116";
  function igName(h) {
    h = String(h || "").trim() || IG_DEFAULT;
    h = h.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[?#].*$/, "").replace(/\/.*$/, "");
    return /^[A-Za-z0-9._]{1,30}$/.test(h) ? h : IG_DEFAULT;
  }
  function instaUrl(h) { return "https://www.instagram.com/" + igName(h) + "/"; }
  function instaHandle(h) { return "@" + igName(h); }
  function shell() {
    var st = S.settings, ig = instaUrl(st.instagram), handle = instaHandle(st.instagram);
    var pics = S.products.filter(function (p) { return p.active !== false; }).sort(function (a, b) { return (b.views || 0) - (a.views || 0); }).slice(0, 6);
    root.innerHTML =
      '<header class="hdr"><div class="wrap">' +
        '<a class="wordmark with-mark" href="#" data-act="home" aria-label="Trinket by Sheela Daniel, home">' + logoMark(46) + '<span class="wm">Trinket</span><span class="wb">by Sheela Daniel</span></a>' +
        '<nav class="navcats" aria-label="Categories">' + CATS.map(function (c) { return '<button data-act="cat" data-cat="' + c.id + '" aria-pressed="false">' + c.label + "</button>"; }).join("") + "</nav>" +
        '<div class="hdr-actions">' +
          '<button class="iconbtn" data-act="find" aria-label="Search">' + I("search") + "</button>" +
          '<button class="iconbtn" data-act="wishlist" aria-label="Wishlist">' + I("heart") + '<span class="dot-count" id="wish-ct" hidden></span></button>' +
          '<button class="iconbtn" data-act="account" aria-label="Account">' + I("user") + "</button>" +
          '<button class="iconbtn" data-act="bag" aria-label="Bag">' + I("bag") + '<span class="dot-count" id="bag-ct" hidden></span></button>' +
        "</div></div></header>" +
      saleBanner() +
      '<section class="hero"><div class="wrap"><div class="hero-copy">' +
        '<div class="eyebrow">Earrings · Rings · Necklaces · Bracelets</div>' +
        "<h1>Little treasures, made to be <em>loved</em>.</h1>" +
        '<p class="lead">Handpicked sparkle for every day and every celebration. Offers are applied for you automatically.</p>' +
        '<div class="ctas"><button class="btn btn-primary" data-act="shopnow">Shop the collection ' + I("right", 18) + "</button></div>" +
      '</div><div class="hero-art">' + logoLockup() + '</div></div></section>' +
      '<section class="cats"><div class="wrap"><div class="cat-circles" aria-label="Shop by category">' +
        CATS.map(function (c) {
          var p = S.products.filter(function (x) { return x.category === c.id && x.active !== false; }).sort(function (a, b) { return (b.featured ? 1 : 0) - (a.featured ? 1 : 0); })[0];
          return '<button data-act="cat" data-cat="' + c.id + '" aria-pressed="' + (S.cat === c.id) + '"><span class="ring">' + (p ? '<img src="' + img(p) + '" alt="">' : '<span class="ring-ico">' + I(c.icon, 34) + "</span>") + "</span>" + c.label + "</button>";
        }).join("") +
      "</div></div></section>" +
      '<section class="catalog" id="catalog"><div class="wrap">' +
        '<div class="cat-tabs" id="cat-tabs"></div>' +
        '<div class="toolbar"><label class="search"><span class="sr">Search</span>' + I("search", 18) + '<input class="input" id="q" type="search" placeholder="Search earrings, rings, stones" autocomplete="off"></label>' +
          '<label class="sr" for="sort">Sort</label><select class="input" id="sort"><option value="featured">Featured</option><option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="views">Most viewed</option></select>' +
          '<label class="toggle"><input type="checkbox" id="instock"> In stock only</label></div>' +
        '<div class="count-line" id="count-line"></div><div class="grid" id="grid"></div>' +
      "</div></section>" +
      '<section class="insta"><div class="wrap"><div class="head"><div><div class="eyebrow">Instagram</div><h2>Follow Trinket on Instagram</h2>' + (handle ? '<div class="handle">' + esc(handle) + "</div>" : "") + "</div>" +
        '<a class="btn btn-line" href="' + esc(ig) + '" target="_blank" rel="noopener">' + I("instagram", 18) + " Open Instagram</a></div>" +
        (pics.length ? '<div class="insta-grid">' : '<div class="insta-grid" hidden>') + pics.map(function (p) { return '<a href="' + esc(ig) + '" target="_blank" rel="noopener" aria-label="' + esc(p.name) + ' on Instagram"><img src="' + img(p) + '" alt="" loading="lazy"></a>'; }).join("") + "</div></div></section>" +
      '<footer class="foot"><div class="wrap">' +
        '<div><a class="wordmark with-mark" href="#" data-act="home">' + logoMark(46) + '<span class="wm">Trinket</span><span class="wb">by Sheela Daniel</span></a></div>' +
        '<div><h4>Help</h4><ul><li><a href="policies.html#shipping">Shipping</a></li><li><a href="policies.html#returns">Returns &amp; refunds</a></li><li><a href="policies.html#terms">Terms</a></li><li><a href="policies.html#privacy">Privacy</a></li></ul></div>' +
        '<div><h4>Contact</h4><ul>' + (st.email ? '<li style="font-size:14px">' + esc(st.email) + "</li>" : "") +
          '<li><a href="' + esc(ig) + '" target="_blank" rel="noopener">' + I("instagram", 15) + " Instagram</a></li></ul></div>" +
        '<div class="legal"><span>© ' + new Date().getFullYear() + " Trinket by Sheela Daniel</span></div>" +
      "</div></footer>";
    document.getElementById("q").addEventListener("input", function (e) { S.q = e.target.value; renderGrid(); });
    document.getElementById("sort").addEventListener("change", function (e) { S.sort = e.target.value; renderGrid(); });
    document.getElementById("instock").addEventListener("change", function (e) { S.inStock = e.target.checked; renderGrid(); });
    renderTabs(); renderGrid(); updateCounts();
  }

  function renderTabs() {
    var act = S.products.filter(function (p) { return p.active !== false; });
    document.getElementById("cat-tabs").innerHTML = [{ id: "all", label: "All pieces", icon: "sparkle" }].concat(CATS).map(function (c) {
      var n = c.id === "all" ? act.length : act.filter(function (p) { return p.category === c.id; }).length;
      return '<button data-act="cat" data-cat="' + c.id + '" aria-pressed="' + (S.cat === c.id) + '">' + I(c.icon, 18) + c.label + ' <span class="ct">' + n + "</span></button>";
    }).join("");
    document.querySelectorAll(".navcats button, .cat-circles button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.cat === S.cat)); });
  }
  function filtered() {
    var q = S.q.trim().toLowerCase();
    var l = S.products.filter(function (p) {
      return p.active !== false && (S.cat === "all" || p.category === S.cat) && (!S.inStock || p.stock > 0) &&
        (!q || (p.name + " " + p.description + " " + p.material + " " + p.category).toLowerCase().indexOf(q) >= 0);
    });
    var f = { featured: function (a, b) { return (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (b.stock > 0) - (a.stock > 0); },
      new: function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); }, low: function (a, b) { return a.price - b.price; },
      high: function (a, b) { return b.price - a.price; }, views: function (a, b) { return (b.views || 0) - (a.views || 0); } }[S.sort];
    return l.sort(f);
  }
  function card(p) {
    var w = wish.indexOf(p.id) >= 0;
    return '<article class="card' + (p.stock <= 0 ? " soldout" : "") + '">' +
      '<div class="frame" data-act="open" data-id="' + p.id + '"><img src="' + img(p) + '" alt="' + esc(p.name) + '" loading="lazy"><div class="badges">' + (offerFor(p) && p.stock > 0 ? '<span class="chip offer">Offer</span>' : "") + stockChip(p) + "</div></div>" +
      '<button class="wish" data-act="wish" data-id="' + p.id + '" aria-pressed="' + w + '" aria-label="Save ' + esc(p.name) + '">' + I("heart", 19) + "</button>" +
      '<div class="info"><div class="name" data-act="open" data-id="' + p.id + '">' + esc(p.name) + "</div>" + priceHtml(p) +
      '<div class="meta"><span>' + esc(CATS.filter(function (c) { return c.id === p.category; })[0].label) + '</span><span class="views">' + I("eye", 14) + views(p.views) + " views</span></div></div></article>";
  }
  function renderGrid() {
    var l = filtered(), g = document.getElementById("grid");
    document.getElementById("count-line").textContent = l.length + (l.length === 1 ? " PIECE" : " PIECES") + (S.cat !== "all" ? " IN " + S.cat.toUpperCase() : "");
    g.innerHTML = l.length ? l.map(card).join("") :
      '<div class="empty" style="grid-column:1/-1">' + I("gem", 40) + (S.products.some(function (p) { return p.active !== false; }) ? "<h3>Nothing matches yet</h3><p>Try another word, or show sold-out pieces too.</p>" : "<h3>New pieces are on their way</h3><p>Our first collection is being added. Follow us on Instagram to see it first.</p>") + "</div>";
  }
  function updateCounts() {
    var b = document.getElementById("bag-ct"), w = document.getElementById("wish-ct");
    if (!b) return;
    var n = bag.reduce(function (a, l) { return a + l.qty; }, 0);
    b.hidden = !n; b.textContent = n; w.hidden = !wish.length; w.textContent = wish.length;
  }

  /* ---------- product ---------- */
  function openProduct(id, imgIx, qty) {
    var p = prod(id); if (!p) return;
    if (!seen[id]) { seen[id] = 1; p.views = (p.views || 0) + 1; TK.bumpView(id); }
    imgIx = imgIx || 0; qty = qty || 1;
    var imgs = p.images && p.images.length ? p.images : [img(p)];
    if (p.photoCount && !(p.images && p.images.length) && !p._loadingPhotos) {
      p._loadingPhotos = true;
      TK.photos(id).then(function (list) { if (list && list.length) { p.images = list; if (sheets.product) openProduct(id, 0, qty); } }).catch(function () {});
    }
    var cat = CATS.filter(function (c) { return c.id === p.category; })[0];
    var inBag = bag.filter(function (l) { return l.id === id; })[0];
    var max = Math.max(0, p.stock - (inBag ? inBag.qty : 0));
    var el = sheet("product", "full", esc(cat.label), '<div class="pd">' +
      '<div class="pd-gallery"><div class="pd-main"' + (/^data:image\/(jpeg|png|webp)/.test(imgs[imgIx]) ? ' style="--pd-bg:url(\'' + imgs[imgIx] + '\')"' : "") + '><img src="' + imgs[imgIx] + '" alt="' + esc(p.name) + '"></div>' +
        (imgs.length > 1 ? '<div class="pd-thumbs">' + imgs.map(function (u, i) { return '<button data-act="pd-img" data-id="' + id + '" data-ix="' + i + '" aria-pressed="' + (i === imgIx) + '"><img src="' + u + '" alt=""></button>'; }).join("") + "</div>" : "") + "</div>" +
      '<div class="pd-info"><div class="by"><span>Designed by</span><span class="sign">Sheela Daniel</span></div><h1>' + esc(p.name) + "</h1>" + priceHtml(p) +
        '<div class="pd-stats">' + stockChip(p) + '<span class="stat-pill">' + I("eye", 16) + (p.views || 0).toLocaleString("en-IN") + " views</span>" +
          (p.stock > 0 ? '<span class="stat-pill">' + I("stock", 16) + p.stock + " in stock</span>" : "") + "</div>" +
        "<p style=\"margin:0;font-size:16px\">" + esc(p.description || "") + "</p>" +
        (p.stock > 0 ? '<div class="pd-buy"><div class="qty"><button data-act="pd-qty" data-id="' + id + '" data-d="-1" aria-label="Less">' + I("minus", 16) + "</button><output>" + qty +
          '</output><button data-act="pd-qty" data-id="' + id + '" data-d="1" aria-label="More">' + I("plus", 16) + '</button></div><button class="btn btn-primary" data-act="pd-add" data-id="' + id + '" data-qty="' + qty + '"' + (max < 1 ? " disabled" : "") + ">" + I("bag", 18) + (max < 1 ? " All in your bag" : " Add to bag") + "</button>" +
          '<button class="iconbtn" style="border:1.5px solid var(--line);width:46px;height:46px" data-act="wish" data-id="' + id + '" aria-pressed="' + (wish.indexOf(id) >= 0) + '" aria-label="Save">' + I("heart") + "</button></div>"
          : '<div class="notice">' + I("info", 18) + "<span>Sold out for now. Save it to your wishlist and check back.</span></div>") +
        (offerFor(p) ? '<div class="nudge">' + I("sparkle", 18) + "<span><b>" + esc(offerFor(p).label) + "</b>. The offer is applied automatically in your bag.</span></div>" : "") +
        '<dl class="specs"><div><dt>Material</dt><dd>' + esc(p.material || "—") + "</dd></div><div><dt>Category</dt><dd>" + cat.label + "</dd></div><div><dt>Piece code</dt><dd class=\"mono\">" + esc(p.id) +
        "</dd></div><div><dt>Payment</dt><dd>" + payWays() + "</dd></div></dl>" +
        '<div class="share"><span class="muted">Share this piece</span><a class="btn btn-line btn-sm" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(shareText(p) + "\n" + shopUrl(p.id)) + '">' + I("whatsapp", 16) + ' WhatsApp</a><button class="btn btn-line btn-sm" data-act="share" data-id="' + esc(p.id) + '">' + I("copy", 16) + " Copy link</button></div>" +
      "</div></div>");
    el.dataset.qty = qty;
  }

  /* ---------- bag ---------- */
  var lastQuote = null;
  async function quote() {
    var cart = bag.map(function (l) { return { id: l.id, qty: l.qty }; });
    lastQuote = await TK.quote(cart, promoCode);
    return lastQuote;
  }
  function sumHtml(t) {
    return '<div class="sum"><div><span>Subtotal (' + t.items + (t.items === 1 ? " piece" : " pieces") + ')</span><span class="num">' + inr(t.subtotal) + "</span></div>" +
      (t.discount ? '<div class="disc"><span>' + (t.auto ? esc(t.offerLabel || "Offer") : "Code " + esc(t.promoCode)) + '</span><span class="num">−' + inr(t.discount) + "</span></div>" : "") +
      "<div><span>Shipping</span><span class=\"num\">" + (t.shipping ? inr(t.shipping) : "Free") + "</span></div>" +
      '<div class="tot"><span>Total</span><span class="num">' + inr(t.total) + "</span></div></div>";
  }
  function promoHtml(t) {
    var html = "";
    if (t.auto) html += '<div class="applied"><span>' + I("sparkle", 16) + " <b>" + esc(t.offerLabel || "Offer") + "</b> applied automatically. You save " + inr(t.discount) + "</span></div>";
    else if (t.promoCode) return '<div class="applied"><span>' + I("check", 16) + " Code <b>" + esc(t.promoCode) + "</b> saves you " + inr(t.discount) + '</span><button class="btn-quiet btn btn-sm" data-act="promo-off">Remove</button></div>';
    return html + '<details class="codebox"' + (promoCode ? " open" : "") + '><summary>Have a promo code?</summary><form class="promo-box" data-form="promo"><label class="sr" for="promo-in">Promo code</label><input class="input" id="promo-in" name="code" placeholder="Promo code" value="' + esc(promoCode) + '" autocomplete="off"><button class="btn btn-line btn-sm" style="min-height:46px">Apply</button></form>' +
      (promoCode && t.promo && !t.promo.ok ? '<div class="err" style="margin-top:6px">' + esc(t.promo.reason) + "</div>" : promoCode && t.auto ? '<div class="hint" style="margin-top:6px">Your automatic offer is bigger than this code, so we kept the offer.</div>' : "") + "</details>";
  }

  async function openBag() {
    if (!bag.length) {
      sheet("bag", "right", "Your bag", '<div class="empty">' + I("bag", 44) + "<h3>Your bag is empty</h3><p>Pieces you add will wait here.</p><button class=\"btn btn-primary\" data-act=\"shopnow\">Browse pieces</button></div>");
      return;
    }
    if (!sheets.bag) sheet("bag", "right", "Your bag", '<p class="muted">Working out your total…</p>');
    var q;
    try { q = await quote(); } catch (e) { sheet("bag", "right", "Your bag", '<div class="notice">' + I("alert", 18) + "<span>" + esc(e.message) + "</span></div>"); return; }
    var t = q.totals;
    var msg = S.settings.announcement ? '<div class="bagmsg">' + I("sparkle", 20) + "<span>" + esc(S.settings.announcement) + "</span></div>" : "";
    var body = msg + q.lines.map(function (l) {
      var p = prod(l.id) || {}; var max = p.stock || 0;
      return '<div class="line"><img src="' + img(p) + '" alt=""><div><div class="ln">' + esc(l.name) + '</div><div class="muted num" style="font-size:13px">' + inr(l.price) + " each</div>" +
        (l.qty > max ? '<div class="err">Only ' + max + " left</div>" : "") +
        '<div class="qty"><button data-act="bq" data-id="' + l.id + '" data-d="-1" aria-label="Less">' + I("minus", 14) + "</button><output>" + l.qty + '</output><button data-act="bq" data-id="' + l.id + '" data-d="1" aria-label="More"' + (l.qty >= max ? " disabled" : "") + ">" + I("plus", 14) + "</button></div></div>" +
        '<div style="display:grid;justify-items:end;gap:8px"><b class="num">' + inr(l.price * l.qty) + '</b><button class="btn-quiet btn btn-sm" data-act="bq-rm" data-id="' + l.id + '">Remove</button></div></div>';
    }).join("") + promoHtml(t) +
      (function () { var n = nextOffer(t); return n ? '<div class="nudge sale-nudge" style="margin-top:14px">' + I("sparkle", 18) + "<span>Add <b>" + inr(n.short) + "</b> more to get <b>" + esc(n.text) + "</b> on your whole order.</span></div>" : ""; })() +
      (t.freeShipShort ? '<div class="nudge" style="margin-top:14px">' + I("truck", 18) + "<span>Add " + inr(t.freeShipShort) + " more for free shipping.</span></div>" : "") +
      (!t.codAllowed ? '<div class="nudge" style="margin-top:8px">' + I("cash", 18) + "<span>Cash on delivery unlocks at " + inr(t.codMin) + ". " + (TK.cfg.onlinePayments ? "Card and UPI work" : "UPI works") + " for any amount.</span></div>" : "");
    sheet("bag", "right", "Your bag", body, sumHtml(t) + '<button class="btn btn-primary btn-block" data-act="checkout">' + I("lock", 18) + " Checkout securely</button>");
  }
  function addToBag(id, qty) {
    var p = prod(id); if (!p || p.stock <= 0) return;
    var l = bag.filter(function (x) { return x.id === id; })[0];
    var have = l ? l.qty : 0, can = Math.min(qty, p.stock - have);
    if (can <= 0) { toast(I("info", 18) + "<span>All " + p.stock + " in stock are already in your bag.</span>"); return; }
    if (l) l.qty += can; else bag.push({ id: id, qty: can });
    saveBag(); toast(I("check", 18) + "<span>" + esc(p.name) + " added to your bag.</span>");
  }

  /* ---------- auth ---------- */
  var authNext = null, authTab = "signin", otpSession = null;
  function openAuth(next, why) {
    authNext = next || authNext; authTab = authTab || "signin";
    var tabs = '<div class="seg" role="tablist">' + [["signin", "mail", "Sign in"], ["signup", "user", "Create account"]].map(function (t) {
      return '<button type="button" data-act="auth-tab" data-tab="' + t[0] + '" aria-pressed="' + (authTab === t[0]) + '">' + I(t[1], 15) + t[2] + "</button>";
    }).join("") + "</div>";
    var f;
    if (authTab === "signin") f = '<form class="form-grid" data-form="signin"><label class="field"><span>Email</span><input class="input" id="si-email" name="email" type="email" autocomplete="email" required></label>' +
      '<label class="field"><span>Password</span><input class="input" id="si-pw" name="pw" type="password" autocomplete="current-password" required></label><div class="err" id="auth-err"></div>' +
      '<button class="btn btn-primary btn-block">Sign in</button><button type="button" class="btn btn-quiet btn-sm" data-act="forgot">Forgot password?</button></form>';
    else if (authTab === "signup") f = '<form class="form-grid" data-form="signup"><label class="field"><span>Your name</span><input class="input" id="su-name" name="name" autocomplete="name" required></label>' +
      '<label class="field"><span>Email</span><input class="input" id="su-email" name="email" type="email" autocomplete="email" required></label>' +
      '<label class="field"><span>Password</span><input class="input" id="su-pw" name="pw" type="password" minlength="8" autocomplete="new-password" required><span class="hint">At least 8 characters.</span></label><div class="err" id="auth-err"></div>' +
      '<button class="btn btn-primary btn-block">Create account</button></form>';
    else if (!otpSession) f = '<form class="form-grid" data-form="phone"><label class="field"><span>Mobile number</span><div class="phone-in"><span class="cc">+91</span><input class="input mono" id="ph-num" name="phone" type="tel" inputmode="numeric" maxlength="10" placeholder="98765 43210" autocomplete="tel-national" required></div>' +
      '<span class="hint">We\'ll text a 6-digit code. Standard SMS rates may apply.</span></label><div class="err" id="auth-err"></div><div id="rc-shop"></div><button class="btn btn-primary btn-block" id="send-otp">Send code</button></form>';
    else f = '<form class="form-grid" data-form="otp"><p style="margin:0">Enter the code sent to <b class="mono">' + esc(TK.prettyPhone(otpSession.phone)) + '</b></p><label class="field"><span>6-digit code</span><input class="input otp" id="otp-in" name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required></label><div class="err" id="auth-err"></div>' +
      '<button class="btn btn-primary btn-block">Verify and continue</button><button type="button" class="btn btn-quiet btn-sm" data-act="otp-back">Use a different number</button></form>';
    sheet("auth", "center", "Welcome to Trinket", (why ? '<p class="muted" style="margin:0 0 14px">' + esc(why) + "</p>" : "") + tabs + f +
      '<p class="hint" style="margin-top:14px">By continuing you agree to our <a href="policies.html#terms">terms</a> and <a href="policies.html#privacy">privacy policy</a>.</p>');
    setTimeout(function () { var i = document.querySelector("#sheet-auth input"); if (i) i.focus(); }, 60);
  }
  function authDone() {
    closeSheet("auth"); otpSession = null; document.querySelectorAll(".toast.demo").forEach(function (x) { x.remove(); });
    toast(I("check", 18) + "<span>Signed in" + (TK.user && TK.user.name ? " as " + esc(TK.user.name) : "") + ".</span>");
    var n = authNext; authNext = null; if (n) n();
  }

  /* ---------- account ---------- */
  var statusText = { awaiting_payment: "Awaiting payment", placed: "Order placed", packed: "Packed", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled" };
  async function openAccount() {
    if (!TK.user) return openAuth(openAccount);
    var u = TK.user;
    sheet("account", "right", "Your account", '<p class="muted">Loading your orders…</p>');
    var orders = []; try { orders = await TK.myOrders(); } catch (e) {}
    var body = '<div style="display:grid;gap:4px;margin-bottom:18px"><div class="sign" style="font-size:40px">' + esc(u.name || "Hello") + "</div>" +
      (u.email ? '<div class="muted">' + I("mail", 15) + " " + esc(u.email) + "</div>" : "") + (u.phone ? '<div class="muted mono">' + I("phone", 15) + " " + esc(TK.prettyPhone(u.phone)) + "</div>" : "") + "</div>" +
      (!u.name ? '<form class="promo-box" data-form="name" style="margin:0 0 18px"><input class="input" id="acc-name" name="name" placeholder="Add your name" required><button class="btn btn-line btn-sm" style="min-height:46px">Save</button></form>' : "") +
      '<h3 style="font-size:20px;margin-bottom:10px">Your orders</h3><div class="olist">' +
      (orders.length ? orders.map(function (o) {
        var tone = o.status === "delivered" ? "ok" : o.status === "cancelled" ? "bad" : "gold";
        myOrderCache[o.id] = o;
        var payNow = o.method === "upi_direct" && o.paymentStatus === "upi_pending" && o.status !== "cancelled";
        return '<div class="ocard"><div class="top"><b class="mono">' + esc(o.id) + '</b><span class="chip ' + tone + '">' + (statusText[o.status] || o.status) + "</span></div>" +
          '<div class="muted" style="font-size:13px">' + new Date(o.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) + " · " +
          o.lines.map(function (l) { return esc(l.name) + (l.qty > 1 ? " ×" + l.qty : ""); }).join(", ") + "</div>" +
          '<div class="top"><span class="muted" style="font-size:13px">' + payLabel(o) + '</span><b class="num">' + inr(o.totals.total) + "</b></div>" +
          '<div class="oacts">' + (payNow ? '<button class="btn btn-primary btn-sm" data-act="paynow" data-id="' + esc(o.id) + '">' + I("upi", 16) + " Pay now</button>" : "") +
          '<button class="btn btn-line btn-sm" data-act="order-view" data-id="' + esc(o.id) + '">' + (canEdit(o) || canCancel(o) ? "View, change or cancel" : "View details") + "</button>" +
          '<button class="btn btn-quiet btn-sm" data-act="invoice" data-id="' + esc(o.id) + '">Invoice</button></div></div>';
      }).join("") : '<p class="muted">No orders yet.</p>') + "</div>";
    sheet("account", "right", "Your account", body, '<button class="btn btn-line btn-block" data-act="signout">' + I("logout", 18) + " Sign out</button>");
  }
  function openAccountQuiet() { if (sheets.account) openAccount(); }
  function payLabel(o) {
    var m = { card: "Card", upi: "UPI", upi_direct: "UPI", cod: "Cash on delivery" }[o.method] || o.method;
    var s = { paid: "paid", pending: "not paid", cod_due: "pay on delivery", cod_collected: "paid", upi_pending: "waiting for your payment", upi_verify: "payment being checked", refunded: "refunded", not_received: "payment not received", refund_due: "refund on its way", not_charged: "nothing charged" }[o.paymentStatus] || o.paymentStatus;
    return m + " · " + s;
  }

  function canCancel(o) { return o.status === "placed" || o.status === "awaiting_payment"; }
  function canEdit(o) { return o.status === "placed" && (o.paymentStatus === "cod_due" || o.paymentStatus === "upi_pending"); }
  function day(t) { return new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
  function openInvoice(o) {
    var html = C.invoiceHtml(o, S.settings);
    var w = null; try { w = window.open("", "_blank"); } catch (e) {}
    if (w && w.document) { w.document.open(); w.document.write(html); w.document.close(); return; }
    sheet("invoice", "full", "Invoice " + esc(o.id), '<iframe class="inv-frame" title="Invoice"></iframe>');
    var f = document.querySelector("#sheet-invoice .inv-frame"); if (f) f.srcdoc = html;
  }
  function orderView(o, mode) {
    myOrderCache[o.id] = o;
    var a = o.address || {}, t = o.totals;
    var tone = o.status === "delivered" ? "ok" : o.status === "cancelled" ? "bad" : "gold";
    var payNow = o.method === "upi_direct" && o.paymentStatus === "upi_pending" && o.status !== "cancelled";
    var body = '<div class="odetail"><div class="top"><span class="muted">Placed ' + day(o.createdAt) + (o.editedAt ? " · changed " + day(o.editedAt) : "") + '</span><span class="chip ' + tone + '">' + (statusText[o.status] || o.status) + "</span></div>" +
      '<div class="olines">' + o.lines.map(function (l) {
        return '<div class="line" style="grid-template-columns:52px 1fr auto"><img src="' + img(prod(l.id) || {}) + '" alt="" style="width:52px;height:64px"><div><div class="ln" style="font-size:15px">' + esc(l.name) + '</div><div class="muted" style="font-size:12.5px">' + inr(l.price) + " × " + l.qty + '</div></div><b class="num">' + inr(l.price * l.qty) + "</b></div>";
      }).join("") + "</div>" + sumHtml(t) +
      '<div class="obox"><div class="eyebrow">Payment</div><div>' + payLabel(o) + (o.utr ? ' · <span class="mono">UTR ' + esc(o.utr) + "</span>" : "") + "</div>" +
        (o.paymentStatus === "refund_due" ? '<p class="hint" style="margin:6px 0 0">We\'ll send your money back to the UPI account it came from, usually within 2–3 working days.</p>' : "") + "</div>" +
      '<div class="obox"><div class="eyebrow">Delivering to</div><div><b>' + esc(a.name) + "</b></div><div>" + esc(a.line) + "</div><div>" + esc([a.city, a.state, a.pin].filter(Boolean).join(", ")) + '</div><div class="mono">' + esc(TK.prettyPhone(a.phone || "")) + "</div></div>";
    if (mode === "cancel") {
      var paidIn = o.paymentStatus === "paid" || o.paymentStatus === "upi_verify";
      body += '<form class="obox ocancel" data-form="cancel-order"><input type="hidden" name="order" value="' + esc(o.id) + '"><div class="eyebrow">Cancel this order?</div>' +
        '<p style="margin:0">' + (paidIn ? "You've paid " + inr(t.total) + ". After you cancel, we'll refund it to the UPI account it came from." : "Nothing has been charged, so there's nothing to refund.") + "</p>" +
        '<label class="field"><span>Reason (optional)</span><select class="input" name="reason"><option value="">Choose a reason</option><option>Ordered by mistake</option><option>Want to change the pieces</option><option>Found it cheaper elsewhere</option><option>Delivery takes too long</option><option>Other</option></select></label>' +
        '<div class="err"></div><div class="oacts"><button class="btn btn-danger">Yes, cancel order</button><button type="button" class="btn btn-line" data-act="order-view" data-id="' + esc(o.id) + '">Keep my order</button></div></form>';
    } else {
      body += '<div class="oacts">' + (payNow ? '<button class="btn btn-primary" data-act="paynow" data-id="' + esc(o.id) + '">' + I("upi", 18) + " Pay " + inr(t.total) + " now</button>" : "") +
        (canEdit(o) ? '<button class="btn btn-line" data-act="order-edit" data-id="' + esc(o.id) + '">' + I("plus", 16) + " Add or remove pieces</button>" : "") +
        (canCancel(o) ? '<button class="btn btn-line" data-act="order-cancel" data-id="' + esc(o.id) + '">Cancel order</button>' : "") +
        '<button class="btn btn-quiet" data-act="invoice" data-id="' + esc(o.id) + '">Invoice</button></div>' +
        (!canEdit(o) && canCancel(o) && o.paymentStatus !== "pending" ? '<p class="hint" style="margin:0">You\'ve already paid, so the pieces can\'t be changed. You can cancel for a refund and place a new order.</p>' : "") +
        (!canCancel(o) && o.status !== "cancelled" ? '<p class="hint" style="margin:0">This order is already ' + (statusText[o.status] || o.status).toLowerCase() + ", so it can't be changed or cancelled here.</p>" : "");
    }
    sheet("order", "right", "Order " + esc(o.id), body + "</div>");
  }

  // ----- change the pieces in an unpaid order -----
  var edit = null;
  function openEdit(o) {
    var held = {};
    o.lines.forEach(function (l) { held[l.id] = (held[l.id] || 0) + l.qty; });
    edit = { order: o, held: held, cart: o.lines.map(function (l) { return { id: l.id, qty: l.qty }; }), q: "" };
    drawEdit();
  }
  function maxFor(id) { var p = prod(id); return (p ? Math.max(0, p.stock || 0) : 0) + (edit.held[id] || 0); }
  async function drawEdit() {
    var o = edit.order, inCart = {};
    edit.cart.forEach(function (c) { inCart[c.id] = c.qty; });
    var t = null, errMsg = "";
    if (edit.cart.length) { try { t = (await TK.quote(edit.cart, o.promoCode || "")).totals; } catch (e) { errMsg = e.message; } }
    var rows = edit.cart.map(function (c) {
      var p = prod(c.id) || (o.lines.filter(function (l) { return l.id === c.id; })[0]) || { name: "Piece", price: 0 };
      return '<div class="line"><img src="' + img(prod(c.id) || {}) + '" alt=""><div><div class="ln">' + esc(p.name) + '</div><div class="muted" style="font-size:13px">' + inr(p.price) + "</div>" +
        '<div class="qty"><button data-act="eq" data-id="' + esc(c.id) + '" data-d="-1" aria-label="One less">' + I("minus", 14) + "</button><output>" + c.qty + '</output><button data-act="eq" data-id="' + esc(c.id) + '" data-d="1" aria-label="One more"' + (c.qty >= maxFor(c.id) ? " disabled" : "") + ">" + I("plus", 14) + "</button></div></div>" +
        '<div style="display:grid;justify-items:end;gap:8px"><b class="num">' + inr(p.price * c.qty) + '</b><button class="btn btn-quiet btn-sm" data-act="eq-rm" data-id="' + esc(c.id) + '">Remove</button></div></div>';
    }).join("");
    var q = edit.q.toLowerCase();
    var more = S.products.filter(function (p) { return p.active !== false && !inCart[p.id] && maxFor(p.id) > 0 && (!q || (p.name + " " + p.category).toLowerCase().indexOf(q) >= 0); }).slice(0, 24);
    var warn = "";
    if (!edit.cart.length) warn = "Your order needs at least one piece. To remove everything, cancel the order instead.";
    else if (t && o.method === "cod" && !t.codAllowed) warn = "Cash on delivery needs at least " + inr(t.codMin) + ". Add " + inr(t.codShort) + " more.";
    var body = '<p class="muted" style="margin-top:0">Change quantities, remove pieces or add new ones. Your total updates as you go.</p>' +
      '<div class="lines">' + (rows || '<p class="muted">No pieces left.</p>') + "</div>" +
      (t ? sumHtml(t) + (t.total !== o.totals.total ? '<p class="hint" style="margin:6px 0 0">Was ' + inr(o.totals.total) + ". " + (o.method === "upi_direct" ? "You'll pay the new total by UPI." : "You'll pay the new total on delivery.") + "</p>" : "") : "") +
      (errMsg ? '<p class="err">' + esc(errMsg) + "</p>" : "") +
      '<h3 style="font-size:18px;margin:22px 0 8px">Add more pieces</h3><input class="input" id="edit-q" type="search" placeholder="Search pieces" value="' + esc(edit.q) + '" autocomplete="off">' +
      '<div class="addlist">' + (more.length ? more.map(function (p) {
        return '<div class="line" style="grid-template-columns:52px 1fr auto"><img src="' + img(p) + '" alt="" style="width:52px;height:64px"><div><div class="ln" style="font-size:15px">' + esc(p.name) + '</div><div class="muted" style="font-size:12.5px">' + inr(p.price) + "</div></div>" +
          '<button class="btn btn-line btn-sm" data-act="eq-add" data-id="' + esc(p.id) + '">' + I("plus", 14) + " Add</button></div>";
      }).join("") : '<p class="muted">No other pieces in stock' + (q ? " match" : "") + ".</p>") + "</div>";
    var foot = '<div class="err" id="edit-err">' + esc(warn) + '</div><button class="btn btn-primary btn-block" data-act="edit-save"' + (warn || !t ? " disabled" : "") + ">Save changes" + (t ? " · " + inr(t.total) : "") + '</button><button class="btn btn-quiet btn-block" data-act="order-view" data-id="' + esc(o.id) + '">Back without saving</button>';
    var keepScroll = sheets.order ? sheets.order.el.querySelector(".sheet-bd") : null, y = keepScroll ? keepScroll.scrollTop : 0;
    sheet("order", "right", "Change order " + esc(o.id), body, foot);
    var nb = sheets.order && sheets.order.el.querySelector(".sheet-bd"); if (nb) nb.scrollTop = y;
    var qi = document.getElementById("edit-q");
    if (qi) qi.addEventListener("input", function (e) { edit.q = e.target.value; clearTimeout(qi._t); qi._t = setTimeout(function () { drawEdit().then(function () { var n = document.getElementById("edit-q"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }); }, 250); });
  }
  function openWishlist() {
    var l = wish.map(prod).filter(Boolean);
    sheet("wish", "right", "Saved pieces", l.length ? '<div class="grid" style="grid-template-columns:1fr 1fr;gap:22px 12px">' + l.map(card).join("") + "</div>" :
      '<div class="empty">' + I("heart", 44) + "<h3>Nothing saved yet</h3><p>Tap the heart on any piece to keep it here.</p></div>");
  }

  /* ---------- checkout ---------- */
  var payMethod = "upi";
  async function openCheckout() {
    if (!bag.length) return openBag();
    if (!TK.user) return openAuth(openCheckout, "Sign in or create an account to place your order. You can keep browsing without one.");
    var q; try { q = await quote(); } catch (e) { toast(esc(e.message)); return; }
    var t = q.totals, a = store("trinket.addr") || {};
    if (payMethod === "cod" && !t.codAllowed) payMethod = "upi";
    var u = TK.user, online = TK.cfg.onlinePayments !== false;
    var direct = !online && !!S.settings.upiId;
    if (!online && payMethod !== "cod" && payMethod !== "upi_direct") payMethod = direct ? "upi_direct" : "cod";
    if (payMethod === "upi_direct" && !direct) payMethod = "cod";
    if (payMethod === "cod" && !t.codAllowed && direct) payMethod = "upi_direct";
    function opt(id, icon, title, sub, off) {
      return '<label class="' + (off ? "off" : "") + '"><input type="radio" name="pay" value="' + id + '"' + (payMethod === id ? " checked" : "") + (off ? " disabled" : "") + '><span><span class="pt">' + I(icon, 20) + title + '</span><span class="ps">' + sub + "</span></span></label>";
    }
    var body = '<form class="co" data-form="checkout" id="co-form"><section>' +
      '<h3><span class="step">01</span>Delivery address</h3><div class="form-grid">' +
        '<div class="row2"><label class="field"><span>Full name</span><input class="input" id="co-name" name="name" required autocomplete="name" value="' + esc(a.name || u.name || "") + '"></label>' +
        '<label class="field"><span>Mobile number</span><input class="input mono" id="co-phone" name="phone" type="tel" required autocomplete="tel" value="' + esc(a.phone || (u.phone ? u.phone.replace("+91", "") : "")) + '"></label></div>' +
        '<label class="field"><span>House, street, area</span><input class="input" id="co-line" name="line" required autocomplete="street-address" value="' + esc(a.line || "") + '"></label>' +
        '<div class="row2"><label class="field"><span>City</span><input class="input" id="co-city" name="city" required autocomplete="address-level2" value="' + esc(a.city || "") + '"></label>' +
        '<label class="field"><span>PIN code</span><input class="input mono" id="co-pin" name="pin" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="postal-code" value="' + esc(a.pin || "") + '"></label></div>' +
        '<label class="field"><span>State</span><input class="input" id="co-state" name="state" required autocomplete="address-level1" value="' + esc(a.state || "") + '"></label>' +
      '</div><h3 style="margin-top:28px"><span class="step">02</span>Payment</h3><div class="paym" id="paym">' +
        (online ? opt("upi", "upi", "UPI", "GPay, PhonePe, Paytm or any UPI app") +
        opt("card", "card", "Credit or debit card", "Visa, Mastercard, RuPay") : "") +
        (direct ? opt("upi_direct", "upi", "UPI", "Pay from PhonePe, GPay, Paytm or any UPI app") : "") +
        opt("cod", "cash", "Cash on delivery", t.codAllowed ? "Pay when your order arrives" : "Available on orders of " + inr(t.codMin) + " and above. Add " + inr(t.codShort) + " more.", !t.codAllowed) +
      '</div><p class="secure" style="margin-top:12px">' + I("shield", 18) + (online ? "Card and UPI payments are handled by Razorpay. Trinket never sees or stores your card number." : direct ? "UPI payments go straight to Trinket's bank account. We confirm your order once the payment shows up." : "Online payments are coming soon.") + "</p>" +
      '</section><section class="co-sum"><h3>Order summary</h3>' +
        q.lines.map(function (l) { return '<div class="line" style="grid-template-columns:52px 1fr auto"><img src="' + img(prod(l.id) || {}) + '" alt="" style="width:52px;height:64px"><div><div class="ln" style="font-size:15px">' + esc(l.name) + '</div><div class="muted" style="font-size:12.5px">Qty ' + l.qty + '</div></div><b class="num">' + inr(l.price * l.qty) + "</b></div>"; }).join("") +
        '<div style="margin:6px 0 14px">' + promoHtml(t) + "</div>" + sumHtml(t) +
        '<div class="err" id="co-err" style="margin-top:10px"></div><button class="btn btn-primary btn-block" id="co-go" style="margin-top:8px">' + I("lock", 18) + " <span id=\"co-go-t\">" + goText(t) + "</span></button>" +
      "</section></form>";
    sheet("checkout", "full", "Checkout", body);
  }
  function goText(t) { return payMethod === "cod" ? "Place order · " + inr(t.total) : payMethod === "upi_direct" ? "Place order and pay " + inr(t.total) + " by UPI" : "Pay " + inr(t.total); }

  // Direct UPI: show the QR code / app button, then ask for the 12-digit transaction ID.
  function loadQr() {
    return new Promise(function (res, rej) {
      if (window.QRCode) return res();
      var sc = document.createElement("script"); sc.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
      sc.onload = res; sc.onerror = rej; document.head.appendChild(sc);
    });
  }
  function upiLink(o) {
    var to = o.payTo || { upiId: S.settings.upiId, name: S.settings.upiName || "Trinket" };
    return "upi://pay?pa=" + encodeURIComponent(to.upiId) + "&pn=" + encodeURIComponent(to.name || "Trinket") + "&am=" + Number(o.totals.total).toFixed(2) + "&cu=INR&tn=" + encodeURIComponent("Trinket " + o.id);
  }
  function upiAppButtons(o) {
    var mobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent || "");
    if (!mobile) return '<p class="hint upi-desk">Open Google Pay, PhonePe or Paytm on your phone and scan this QR code.</p>';
    return '<div class="upi-apps"><button type="button" class="btn btn-primary btn-block" data-act="save-qr" data-order="' + esc(o.id) + '">' + I("check", 18) + " Save QR to my phone</button>" +
      '<ol class="upi-how upi-phone"><li>Tap <b>Save QR to my phone</b>.</li><li>Open <b>Google Pay</b>, <b>PhonePe</b> or <b>Paytm</b> and tap <b>Scan QR</b>.</li><li>Tap the <b>gallery / photo</b> icon and pick the saved QR. The amount fills in by itself.</li></ol></div>';
  }
  function openUpiPay(o) {
    bag = []; promoCode = ""; saveBag(); closeSheet("bag");
    var to = o.payTo || { upiId: S.settings.upiId, name: S.settings.upiName || "Trinket" };
    sheet("checkout", "full", "Pay by UPI", '<div class="upi-pay">' +
      '<div class="upi-amt"><span class="muted">Order <b class="mono">' + esc(o.id) + '</b> is reserved for you. Pay</span><b class="num">' + inr(o.totals.total) + "</b></div>" +
      '<div class="upi-grid"><div class="upi-qr-box"><div id="upi-qr" aria-label="UPI QR code"></div><span class="hint">Scan with Google Pay, PhonePe or Paytm</span></div>' +
      '<div class="upi-steps">' + upiAppButtons(o) +
      '<div class="upi-id" id="upi-id-box" hidden><span class="hint">Pay to this UPI ID</span><div><b class="mono" id="upi-id-text">' + esc(to.upiId) + '</b><button type="button" class="btn btn-quiet btn-sm" data-act="copy-upi" data-v="' + esc(to.upiId) + '">' + I("copy", 15) + " Copy</button></div><span class=\"hint\">Name shown: " + esc(to.name || "Trinket") + "</span></div>" +
      '<ol class="upi-how"><li>Pay exactly <b>' + inr(o.totals.total) + "</b>.</li><li>Open the payment in your UPI app and find the <b>UPI transaction ID / UTR</b> (12 digits).</li><li>Type it below so we can match your payment.</li></ol>" +
      '<form class="form-grid" data-form="utr"><input type="hidden" name="order" value="' + esc(o.id) + '"><label class="field"><span>UPI transaction ID (UTR)</span><input class="input mono" id="utr-in" name="utr" inputmode="numeric" maxlength="14" placeholder="12-digit number" autocomplete="off" required></label>' +
      '<div class="err" id="utr-err"></div><button class="btn btn-primary btn-block">' + I("check", 18) + " I've paid</button><button type=\"button\" class=\"btn btn-quiet btn-sm\" data-act=\"pay-later\">I'll pay later from my account</button></form></div></div></div>");
    loadQr().then(function () {
      var box = document.getElementById("upi-qr"); if (!box) return;
      box.innerHTML = ""; new window.QRCode(box, { text: upiLink(o), width: 220, height: 220, correctLevel: window.QRCode.CorrectLevel.M });
    }).catch(function () { var box = document.getElementById("upi-qr"); if (box) box.innerHTML = '<p class="hint">QR code couldn\'t load. Use the UPI ID instead.</p>'; var ib = document.getElementById("upi-id-box"); if (ib) ib.hidden = false; });
  }
  var myOrderCache = {};

  // Practice gateway used only in demo mode
  function demoGateway(o) {
    return new Promise(function (resolve) {
      var tab = o.method;
      function draw() {
        var el = sheet("gateway", "center", "Payment", '<div class="demo-flag">' + I("info", 18) + "<span>Practice gateway: no money moves. In the live shop this window is Razorpay.</span></div>" +
          '<div style="margin:16px 0 6px" class="muted">Paying Trinket for ' + esc(o.orderId) + '</div><div class="gw-amt num">' + inr(o.amount) + "</div>" +
          '<div class="gw-tabs" style="margin:16px 0">' + [["upi", "upi", "UPI"], ["card", "card", "Card"]].map(function (t) { return '<button type="button" data-gw="' + t[0] + '" aria-pressed="' + (tab === t[0]) + '">' + I(t[1], 18) + t[2] + "</button>"; }).join("") + "</div>" +
          (tab === "card" ? '<div class="form-grid"><label class="field"><span>Card number</span><input class="input mono" id="gw-card" value="4111 1111 1111 1111"></label><div class="row2"><label class="field"><span>Expiry</span><input class="input mono" id="gw-exp" value="12/29"></label><label class="field"><span>CVV</span><input class="input mono" id="gw-cvv" value="123"></label></div></div>'
            : '<label class="field"><span>UPI ID</span><input class="input mono" id="gw-vpa" value="success@razorpay"></label>'),
          '<button class="btn btn-primary btn-block" data-gw-pay="1">' + I("lock", 18) + " Pay " + inr(o.amount) + '</button><button class="btn btn-quiet btn-block" data-gw-pay="0">Simulate a failed payment</button>');
        el.onclick = function (e) {
          var b = e.target.closest("[data-gw],[data-gw-pay]"); if (!b) return;
          if (b.dataset.gw) { tab = b.dataset.gw; draw(); return; }
          var ok = b.dataset.gwPay === "1";
          sheets.gateway.onclose = null; closeSheet("gateway");
          resolve(ok ? { ok: true, method: tab } : { ok: false, method: tab, reason: tab === "card" ? "The bank declined this card. Nothing was charged." : "UPI request was declined. Nothing was charged." });
        };
        sheets.gateway.onclose = function () { resolve({ ok: false, reason: "Payment window closed. Nothing was charged. Your bag is still here." }); };
      }
      draw();
    });
  }

  function orderDone(o) {
    bag = []; promoCode = ""; saveBag();
    sheet("checkout", "full", "Thank you", '<div class="done"><div class="seal">' + I("check", 44) + '</div><div class="sign" style="font-size:54px">Thank you</div>' +
      "<h2 style=\"font-size:26px\">Order <span class=\"mono\">" + esc(o.id) + "</span> is confirmed</h2><p class=\"muted\" style=\"max-width:44ch;margin:0\">" +
      (o.method === "cod" ? "Please keep " + inr(o.totals.total) + " ready when it arrives." : o.method === "upi_direct" ? "We've got your UPI transaction ID and will confirm your payment of " + inr(o.totals.total) + " shortly." : "We received your payment of " + inr(o.totals.total) + ".") +
      " You'll find it any time under Account.</p><div class=\"ctas\" style=\"display:flex;gap:10px;flex-wrap:wrap;justify-content:center\"><button class=\"btn btn-primary\" data-act=\"done-shop\">Keep browsing</button><button class=\"btn btn-line\" data-act=\"done-orders\">See my orders</button></div></div>");
    closeSheet("bag"); refresh();
  }

  /* ---------- events ---------- */
  document.addEventListener("click", async function (e) {
    var t = e.target.closest("[data-act]"); if (!t || !document.body.contains(t)) return;
    var act = t.dataset.act, id = t.dataset.id;
    if (t.tagName === "A") e.preventDefault();
    switch (act) {
      case "close": closeSheet(t.dataset.sheet); break;
      case "home": window.scrollTo({ top: 0, behavior: "smooth" }); break;
      case "shopnow": Object.keys(sheets).forEach(closeSheet); document.getElementById("catalog").scrollIntoView({ behavior: "smooth" }); break;
      case "find": document.getElementById("catalog").scrollIntoView({ behavior: "smooth" }); setTimeout(function () { document.getElementById("q").focus(); }, 400); break;
      case "cat": S.cat = t.dataset.cat; renderTabs(); renderGrid();
        if (!t.closest(".cat-tabs")) document.getElementById("catalog").scrollIntoView({ behavior: "smooth" }); break;
      case "open": openProduct(id); break;
      case "pd-img": openProduct(id, +t.dataset.ix, +document.getElementById("sheet-product").dataset.qty); break;
      case "pd-qty": var el = document.getElementById("sheet-product"), p = prod(id), have = (bag.filter(function (l) { return l.id === id; })[0] || { qty: 0 }).qty;
        var nq = Math.max(1, Math.min(p.stock - have, (+el.dataset.qty || 1) + +t.dataset.d)); openProduct(id, 0, nq || 1); break;
      case "pd-add": addToBag(id, +t.dataset.qty || 1); openProduct(id); break;
      case "wish": var i = wish.indexOf(id); if (i >= 0) wish.splice(i, 1); else wish.push(id); store("trinket.wish", wish);
        document.querySelectorAll('[data-act="wish"][data-id="' + id + '"]').forEach(function (b) { b.setAttribute("aria-pressed", String(i < 0)); });
        updateCounts(); if (i < 0) toast(I("heart", 18) + "<span>Saved to your wishlist.</span>"); break;
      case "bag": openBag(); break;
      case "bq": var l = bag.filter(function (x) { return x.id === id; })[0]; l.qty += +t.dataset.d; if (l.qty < 1) bag = bag.filter(function (x) { return x.id !== id; }); saveBag(); openBag(); break;
      case "bq-rm": bag = bag.filter(function (x) { return x.id !== id; }); saveBag(); openBag(); break;
      case "promo-off": promoCode = ""; saveBag(); if (sheets.checkout) openCheckout(); openBag(); break;
      case "use-code": promoCode = t.dataset.code; saveBag();
        try { await navigator.clipboard.writeText(promoCode); } catch (err) {}
        toast(I("ticket", 18) + "<span><b class=\"mono\">" + esc(promoCode) + "</b> is ready in your bag" + (bag.length ? "." : ". Add a piece to use it.") + "</span>"); if (bag.length) openBag(); break;
      case "checkout": openCheckout(); break;
      case "account": openAccount(); break;
      case "wishlist": openWishlist(); break;
      case "auth-tab": authTab = t.dataset.tab; openAuth(); break;
      case "otp-back": otpSession = null; openAuth(); break;
      case "forgot": var em = document.getElementById("si-email").value;
        if (!em) { document.getElementById("auth-err").textContent = "Type your email above first, then tap Forgot password."; break; }
        try { toast(esc(await TK.resetPassword(em)), "", 5000); } catch (err) { document.getElementById("auth-err").textContent = err.message; } break;
      case "signout": await TK.signOut(); closeSheet("account"); toast("Signed out."); break;
      case "done-shop": closeSheet("checkout"); break;
      case "done-orders": closeSheet("checkout"); openAccount(); break;
      case "pay-later": closeSheet("checkout"); openAccount(); toast(I("info", 18) + "<span>Your order is saved. Tap <b>Pay now by UPI</b> in your orders when you're ready.</span>", "", 5000); break;
      case "share": (function () {
          var sp = prod(id); if (!sp) return; var url = shopUrl(id);
          if (navigator.share) { navigator.share({ title: sp.name, text: shareText(sp), url: url }).catch(function () {}); return; }
          (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { toast(I("check", 18) + "<span>Link copied. Paste it in WhatsApp or Instagram.</span>"); }, function () { window.prompt("Copy this link", url); });
        })(); break;
      case "order-view": if (myOrderCache[id]) orderView(myOrderCache[id]); break;
      case "order-cancel": if (myOrderCache[id]) orderView(myOrderCache[id], "cancel"); break;
      case "order-edit": if (myOrderCache[id]) openEdit(myOrderCache[id]); break;
      case "invoice": if (myOrderCache[id]) openInvoice(myOrderCache[id]); break;
      case "eq": var ec = edit.cart.filter(function (x) { return x.id === id; })[0]; if (ec) { ec.qty = Math.min(maxFor(id), ec.qty + +t.dataset.d); if (ec.qty < 1) edit.cart = edit.cart.filter(function (x) { return x.id !== id; }); } drawEdit(); break;
      case "eq-rm": edit.cart = edit.cart.filter(function (x) { return x.id !== id; }); drawEdit(); break;
      case "eq-add": if (maxFor(id) > 0) edit.cart.push({ id: id, qty: 1 }); drawEdit(); break;
      case "edit-save": t.disabled = true; t.textContent = "Saving…";
        try {
          var eo = await TK.editOrder(edit.order.id, edit.cart);
          myOrderCache[eo.id] = eo; await refresh(); edit = null;
          toast(I("check", 18) + "<span>Order " + esc(eo.id) + " updated. New total " + inr(eo.totals.total) + ".</span>", "", 5000);
          if (eo.method === "upi_direct" && eo.paymentStatus === "upi_pending") { closeSheet("order"); closeSheet("account"); openUpiPay(eo); } else { orderView(eo); openAccountQuiet(); }
        } catch (x) { var ee = document.getElementById("edit-err"); if (ee) ee.textContent = x.message; t.disabled = false; t.textContent = "Save changes"; }
        break;
      case "paynow": if (myOrderCache[id]) { closeSheet("order"); closeSheet("account"); openUpiPay(myOrderCache[id]); } break;
      case "save-qr": (function () {
          var box = document.getElementById("upi-qr"); if (!box) return;
          var cv = box.querySelector("canvas"), img = box.querySelector("img");
          var src = cv ? cv.toDataURL("image/png") : (img && img.src);
          if (!src) { toast("<span>QR is still loading. Try again in a second.</span>"); return; }
          var out = document.createElement("canvas"); out.width = 300; out.height = 300;
          var g = out.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 300, 300);
          var im = new Image(); im.onload = function () {
            g.drawImage(im, 40, 40, 220, 220);
            var a = document.createElement("a"); a.href = out.toDataURL("image/png"); a.download = "Trinket-pay-" + (t.dataset.order || "order") + ".png";
            document.body.appendChild(a); a.click(); a.remove();
            toast(I("check", 18) + "<span>QR saved. If it opened as a picture, press and hold it to save.</span>");
          }; im.src = src;
        })(); break;
      case "copy-upi": try { await navigator.clipboard.writeText(t.dataset.v); toast(I("check", 18) + "<span>UPI ID copied.</span>"); } catch (err) { var r = document.createRange(); r.selectNodeContents(document.getElementById("upi-id-text")); var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); } break;
      case "owner": if (window.TRINKET_SHOW_ADMIN) window.TRINKET_SHOW_ADMIN(); else location.href = "admin.html"; break;
    }
  });
  document.addEventListener("change", async function (e) {
    if (e.target.name === "pay") {
      payMethod = e.target.value;
      if (lastQuote) document.getElementById("co-go-t").textContent = goText(lastQuote.totals);
    }
  });
  document.addEventListener("submit", async function (e) {
    var f = e.target.closest("[data-form]"); if (!f || !document.body.contains(f)) return;
    e.preventDefault();
    var kind = f.dataset.form, d = Object.fromEntries(new FormData(f).entries());
    var err = f.querySelector(".err"), btn = f.querySelector("button:not([type=button])");
    function fail(m) { if (err) err.textContent = m; else toast(esc(m)); if (btn) btn.disabled = false; }
    if (btn) btn.disabled = true;
    try {
      if (kind === "promo") { promoCode = C.norm(d.code); saveBag(); if (sheets.checkout) await openCheckout(); if (sheets.bag) await openBag(); }
      else if (kind === "signin") { await TK.signInEmail(d.email, d.pw); authDone(); }
      else if (kind === "signup") { await TK.signUpEmail(d.name, d.email, d.pw); authDone(); if (TK.mode === "live") toast(I("mail", 18) + "<span>We sent a link to confirm your email.</span>", "", 5000); }
      else if (kind === "phone") {
        otpSession = await TK.startPhone(d.phone, "rc-shop");
        openAuth();
        if (otpSession.demoCode) toast(I("phone", 18) + '<span>Demo SMS to ' + esc(TK.prettyPhone(otpSession.phone)) + ': your Trinket code is <b class="mono">' + otpSession.demoCode + "</b></span>", "demo", 15000);
      }
      else if (kind === "otp") { await otpSession.confirm(d.code); authDone(); }
      else if (kind === "utr") { var od = await TK.submitUtr(d.order, d.utr); orderDone(Object.assign({ id: d.order, method: "upi_direct", totals: od && od.totals ? od.totals : { total: 0 } }, od || {})); }
      else if (kind === "cancel-order") {
        var co = await TK.cancelOrder(d.order, d.reason);
        myOrderCache[co.id] = co; await refresh(); orderView(co); openAccountQuiet();
        toast(I("check", 18) + "<span>Order " + esc(co.id) + " is cancelled." + (co.paymentStatus === "refund_due" ? " Your refund is on its way." : "") + "</span>", "", 5000);
      }
      else if (kind === "name") { await TK.updateProfile({ name: d.name }); openAccount(); }
      else if (kind === "checkout") {
        if (!/^\d{6}$/.test(d.pin)) return fail("PIN code should be 6 digits.");
        var phone = TK.normPhone(d.phone); if (!/^\+91\d{10}$/.test(phone)) return fail("Enter a 10-digit mobile number for delivery updates.");
        var addr = { name: d.name, phone: phone, line: d.line, city: d.city, pin: d.pin, state: d.state };
        store("trinket.addr", Object.assign({}, addr, { phone: phone.replace("+91", "") }));
        var cart = bag.map(function (l) { return { id: l.id, qty: l.qty }; });
        document.getElementById("co-go-t").textContent = payMethod === "cod" ? "Placing order…" : "Opening payment…";
        var o = await TK.placeOrder({ cart: cart, promoCode: promoCode, address: addr, method: payMethod }, { demoGateway: demoGateway });
        if (o.method === "upi_direct") openUpiPay(o); else orderDone(o);
      }
    } catch (x) {
      fail(x.message || String(x));
      if (kind === "checkout" && lastQuote) document.getElementById("co-go-t").textContent = goText(lastQuote.totals);
    }
  });

  async function refresh() {
    var r = await Promise.all([TK.products(), TK.settings(), TK.publicPromos().catch(function () { return []; })]);
    S.products = r[0]; S.settings = r[1]; S.promos = C.withBuiltin(r[2], S.settings);
    document.documentElement.dataset.skin = S.settings.skin || "aurora";
    document.documentElement.dataset.font = S.settings.font || "luxe";
    var y = window.scrollY; shell(); window.scrollTo(0, y); tickCountdown();
    if (!refresh.done) {
      refresh.done = true;
      var want = new URLSearchParams(location.search).get("p");
      if (want && prod(want)) openProduct(want, 0, 1);
    }
  }
  window.TRINKET_SHOP_REFRESH = refresh;
  TK.on("external", function () { if (!Object.keys(sheets).length) refresh(); });
  TK.ready.then(refresh);
})();
