/* Trinket owner admin. Opens only for the one owner phone number.
   In live mode the same rule is enforced by firestore.rules and storage.rules,
   so even a modified copy of this page cannot read or change shop data. */
(function () {
  var TK = window.TK, C = window.TrinketCalc, A = window.TKArt, I = A.icon, inr = C.inr;
  var root = document.getElementById("admin");
  if (!root) return;

  var CATS = { earrings: "Earrings", rings: "Rings", necklaces: "Necklaces", bracelets: "Bracelets" };
  var STATUSES = [["placed", "Placed"], ["packed", "Packed"], ["shipped", "Shipped"], ["delivered", "Delivered"], ["cancelled", "Cancelled"]];
  var D = { products: [], costs: {}, orders: [], payments: [], promos: [], customers: [], audit: [], settings: {} };
  var V = { view: "dashboard", range: 30, oFilter: "all", oSearch: "", pFilter: "all", sFilter: "all" };
  var artCache = {}, otp = null;
  var SKINS = [["aurora", "Pastel aurora", "radial-gradient(circle at 15% 10%,#FFCDBA,transparent 60%),radial-gradient(circle at 90% 20%,#CBAAFF,transparent 60%),radial-gradient(circle at 50% 100%,#B0ECDB,#FFF8F6 70%)"],
    ["rosegold", "Rose gold", "linear-gradient(135deg,#FFF4F1,#F6C9C0)"], ["marble", "Ivory marble", "linear-gradient(135deg,#FBF8F4,#E9E1D6)"], ["champagne", "Champagne", "linear-gradient(135deg,#FBF6EC,#F1E2C4)"],
    ["pearl", "Pearl white", "linear-gradient(135deg,#fff,#F6F2FA)"], ["lavender", "Soft lavender", "linear-gradient(135deg,#F6F0FD,#EADCFB)"], ["emerald", "Emerald gold", "linear-gradient(135deg,#0A2621,#1E4A40)"],
    ["midnight", "Midnight gold", "linear-gradient(135deg,#0E0E12,#2A2618)"], ["violet", "Royal violet", "linear-gradient(135deg,#1B0B2E,#4A1E7A)"]];
  var FONTS = [["luxe", "Luxe (Bodoni)", "'Bodoni Moda',serif"], ["classic", "Classic (Playfair)", "'Playfair Display',serif"], ["modern", "Modern (Outfit)", "Outfit,sans-serif"], ["bold", "Bold (Syne)", "Syne,sans-serif"]];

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

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function img(p) {
    if (p.images && p.images.length) return p.images[0];
    if (p.cover) return p.cover;
    if (!artCache[p.id]) artCache[p.id] = A.art(Object.assign({ kind: p.category }, p.art || {}));
    return artCache[p.id];
  }
  function dt(ms, withTime) {
    var d = new Date(ms);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) + (withTime ? " " + d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "");
  }
  function short(n) { return n >= 100000 ? "₹" + (n / 100000).toFixed(1).replace(/\.0$/, "") + "L" : n >= 1000 ? "₹" + (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k" : "₹" + Math.round(n); }
  function isSale(o) { return o.status !== "cancelled" && o.status !== "awaiting_payment"; }
  function stockChip(n) { return n <= 0 ? '<span class="chip bad">Sold out</span>' : n <= 3 ? '<span class="chip warn">Low · ' + n + "</span>" : '<span class="chip ok">' + n + " in stock</span>"; }

  /* ---------- toasts + sheets ---------- */
  var host = document.getElementById("toasts");
  function toast(h, ms) { var t = document.createElement("div"); t.className = "toast"; t.innerHTML = h; host.appendChild(t); setTimeout(function () { t.remove(); }, ms || 3000); }
  TK.on("warn", function (m) { if (!root.hidden) toast(I("alert", 18) + "<span>" + esc(m) + "</span>", 6000); });
  var Z = 300, sheets = {};
  function sheet(id, cls, title, body, foot) {
    var s = sheets[id];
    if (!s) {
      var sc = document.createElement("div"); sc.className = "scrim"; sc.dataset.a = "close"; sc.dataset.sheet = id;
      var el = document.createElement("div"); el.className = "sheet " + cls; el.setAttribute("role", "dialog"); el.id = "adm-" + id;
      document.body.appendChild(sc); document.body.appendChild(el); s = sheets[id] = { el: el, sc: sc };
      Z += 2; sc.style.zIndex = Z; el.style.zIndex = Z + 1;
      requestAnimationFrame(function () { sc.classList.add("on"); el.classList.add("on"); });
    }
    s.el.innerHTML = '<div class="sheet-hd"><h2>' + title + '</h2><button class="iconbtn" data-a="close" data-sheet="' + id + '" aria-label="Close">' + I("close") + "</button></div>" +
      '<div class="sheet-bd">' + body + "</div>" + (foot ? '<div class="sheet-ft">' + foot + "</div>" : "");
    return s.el;
  }
  function closeSheet(id) { var s = sheets[id]; if (!s) return; delete sheets[id]; s.el.classList.remove("on"); s.sc.classList.remove("on"); setTimeout(function () { s.el.remove(); s.sc.remove(); }, 250); }
  document.addEventListener("keydown", function (e) { var ids = Object.keys(sheets); if (e.key === "Escape" && ids.length) closeSheet(ids[ids.length - 1]); });

  /* ---------- login gate ---------- */
  var gateMode = "signin";
  async function gate(msg) {
    var u = TK.user, demo = TK.mode === "demo";
    var owner = TK.cfg.ownerEmail || "";
    if (demo && !u) { try { gateMode = (await TK.hasAccount(owner)) ? (gateMode === "setup" ? "signin" : gateMode) : "setup"; } catch (e) {} }
    var form;
    if (u && !u.isOwner) {
      form = '<div class="notice">' + I("lock", 18) + '<span class="grow">You\'re signed in as ' + esc(u.email || u.phone) + ". The owner studio opens only for the owner's email.</span></div>" +
        '<button class="btn btn-primary btn-block" data-a="signout">' + I("logout", 18) + " Sign out</button>";
    } else if (gateMode === "setup") {
      form = '<form class="form-grid" data-f="gate-setup"><p style="margin:0">First time here: choose a password for <b>' + esc(owner) + '</b>.</p>' +
        '<input type="hidden" name="email" value="' + esc(owner) + '">' +
        '<label class="field"><span>New password</span><input class="input" id="g-pw" name="pw" type="password" minlength="8" autocomplete="new-password" required><span class="hint">At least 8 characters.</span></label>' +
        '<label class="field"><span>Type it again</span><input class="input" id="g-pw2" name="pw2" type="password" minlength="8" autocomplete="new-password" required></label>' +
        '<div class="err" id="g-err">' + esc(msg || "") + '</div><button class="btn btn-primary btn-block">' + I("lock", 18) + " Save password and open studio</button></form>";
    } else {
      form = '<form class="form-grid" data-f="gate-signin"><label class="field"><span>Owner email</span><input class="input" id="g-email" name="email" type="email" autocomplete="username" required></label>' +
        '<label class="field"><span>Password</span><input class="input" id="g-pw" name="pw" type="password" autocomplete="current-password" required></label>' +
        '<div class="err" id="g-err">' + esc(msg || "") + '</div><button class="btn btn-primary btn-block">' + I("lock", 18) + " Sign in</button>" +
        '<button type="button" class="btn btn-quiet btn-sm" data-a="forgot">Forgot password?</button></form>';
    }
    root.innerHTML = '<div class="gate"><div class="gate-art"><span></span>' +
      '<div>' + logoLockup() + '<div class="eyebrow" style="margin-top:22px">Owner studio</div>' +
      '<p style="max-width:40ch;opacity:.8;margin:10px 0 0">Photos, prices, promos, stock, payments and profit for Trinket, in one place.</p></div>' +
      '<div style="font-size:12px;opacity:.6">' + (demo ? "Demo mode · data stays in this browser" : "Secured by Firebase") + "</div></div>" +
      '<div class="gate-form"><div class="gate-card"><h1>Owner sign in</h1>' + form +
      '<div class="lockline">' + I("shield", 20) + "<span>The owner studio is locked to one account. The database refuses every other login" + (demo ? " (in the live shop)." : ".") + "</span></div>" +
      '<button class="btn btn-quiet btn-sm" data-a="to-shop">' + I("left", 16) + " Back to the shop</button></div></div></div>";
    var inp = root.querySelector("input:not([type=hidden])"); if (inp) setTimeout(function () { inp.focus(); }, 50);
  }

  /* ---------- frame ---------- */
  var NAV = [["dashboard", "chart", "Dashboard"], ["products", "gem", "Pieces & photos"], ["stock", "stock", "Stock"], ["orders", "bag", "Orders"],
    ["payments", "receipt", "Payments audit"], ["promos", "ticket", "Promos & offers"], ["customers", "users", "Customers"], ["activity", "clock", "Activity log"], ["settings", "dial", "Settings"]];
  function frame(content) {
    var openOrders = D.orders.filter(function (o) { return o.status === "placed" || o.status === "packed" || o.paymentStatus === "upi_verify"; }).length;
    var toCheck = D.orders.filter(function (o) { return o.paymentStatus === "upi_verify" && o.status !== "cancelled"; });
    var low = D.products.filter(function (p) { return p.stock <= 3; }).length;
    root.innerHTML = '<div class="adm"><aside class="side" id="side"><a class="brand" href="index.html" data-a="to-shop" style="flex-direction:column;align-items:flex-start;gap:6px"><span class="wordmark with-mark">' + logoMark(34) + '<span class="wm">Trinket</span><span class="wb">by Sheela Daniel</span></span><span class="tagline">Owner studio</span></a><nav>' +
      NAV.map(function (n) {
        var ct = n[0] === "orders" && openOrders ? '<span class="ct">' + openOrders + "</span>" : n[0] === "stock" && low ? '<span class="ct">' + low + "</span>" : "";
        return '<button data-a="nav" data-v="' + n[0] + '"' + (V.view === n[0] ? ' aria-current="page"' : "") + ">" + I(n[1], 19) + n[2] + ct + "</button>";
      }).join("") + '</nav><div class="owner"><span>Signed in as owner</span><b style="overflow-wrap:anywhere">' + esc(TK.user.email) + '</b><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-sm btn-gold" data-a="to-shop">' + I("store", 16) + ' Shop</button><button class="btn btn-sm" style="color:var(--velvet-ink);border:1px solid rgba(255,255,255,.2)" data-a="signout">' + I("logout", 16) + " Sign out</button></div></div></aside>" +
      '<main class="main"><div class="mtop"><button class="iconbtn" data-a="menu" aria-label="Menu">' + I("menu") + '</button><span class="wordmark with-mark">' + logoMark(28) + '<span class="wm">Trinket</span></span><span class="eyebrow" style="margin-left:auto">Owner</span></div>' +
      '<div class="main-in" style="margin-top:14px">' + (toCheck.length ? '<div class="notice">' + I("upi", 18) + '<span class="grow"><b>' + toCheck.length + " UPI payment" + (toCheck.length > 1 ? "s" : "") + " to check.</b> Look for the transaction ID in your UPI app, then mark the order paid or not received.</span><button class=\"btn btn-line btn-sm\" data-a=\"order\" data-id=\"" + esc(toCheck[0].id) + "\">Check now</button></div>" : "") + (TK.mode === "demo" ? '<div class="notice">' + I("info", 18) + '<span class="grow"><b>Demo mode:</b> you only see orders placed in this same browser on this device. Orders from other phones or computers appear once Firebase is connected (see SETUP-GUIDE.md).</span></div>' : "") + (TK.mode === "demo" && D.orders.some(function (o) { return o.sample; }) ? '<div class="notice info">' + I("info", 18) + '<span class="grow">You\'re looking at sample orders, payments and customers so the dashboard has something to show. Pieces and promos are real demo records you can edit.</span><button class="btn btn-line btn-sm" data-a="clear-samples">Clear sample orders</button></div>' : "") +
      content + "</div></main></div>";
  }
  function head(title, sub, actions) {
    return '<div class="ph"><div><div class="eyebrow">' + sub + "</div><h1>" + title + '</h1></div><div class="actions">' + (actions || "") + "</div></div>";
  }

  /* ---------- dashboard ---------- */
  // ----- one-tap festive sale -----
  var FEST_END = new Date("2027-01-15T23:59:59+05:30").getTime();
  var FEST_NOTE = "Christmas · New Year · Sankranti Sale";
  function festLive() {
    var now = Date.now();
    return C.withBuiltin(D.promos.filter(function (p) { return p.auto; }), D.settings, now).filter(function (p) { return p.active !== false && (!p.ends || p.ends > now) && (!p.starts || p.starts <= now); });
  }
  function festivePanel() {
    var live = festLive();
    if (live.length) return '<div class="panel fest on"><div><h2 style="margin:0">' + I("sparkle", 18) + ' Sale is live</h2><p class="muted" style="margin:4px 0 0">' +
      live.map(function (p) { return "<b>" + esc(p.code) + "</b> " + esc(promoDesc(p)); }).join(" · ") + (live[0].ends ? " · ends " + dt(live[0].ends) : "") +
      '. Customers see the sale banner and get the discount automatically.' + (D.settings.freeShipAbove !== 499 ? ' <b>Tip:</b> tap <b>Use sale shipping</b> for ₹60 shipping, free from ₹499.' : "") + '</p></div><div style="display:flex;gap:8px;flex-wrap:wrap">' +
      (D.settings.freeShipAbove !== 499 ? '<button class="btn btn-primary btn-sm" data-a="fest-start">Use sale shipping</button>' : "") + '<button class="btn btn-line btn-sm" data-a="fest-stop">End sale now</button></div></div>';
    return '<div class="panel fest"><div><h2 style="margin:0">' + I("sparkle", 18) + ' Christmas, New Year &amp; Sankranti sale</h2><p class="muted" style="margin:4px 0 0">One tap starts it until 15 January: <b>10% off on ₹499+</b>, <b>15% off on ₹999+</b> (up to ₹250), shipping ₹60 and <b>free from ₹499</b>. Shows the sale banner on the shop.</p></div>' +
      '<button class="btn btn-primary" data-a="fest-start">' + I("sparkle", 18) + " Start festive sale</button></div>";
  }
  function dashboard() {
    var now = Date.now(), from = V.range ? now - V.range * 86400000 : 0;
    var orders = D.orders.filter(function (o) { return isSale(o) && o.createdAt >= from; });
    var rev = 0, profit = 0, goods = 0;
    orders.forEach(function (o) { rev += o.totals.total; goods += o.totals.subtotal - o.totals.discount; profit += C.orderProfit(o, D.costs); });
    var pays = D.payments.filter(function (p) { return p.createdAt >= from; });
    var collected = pays.filter(function (p) { return p.status === "captured" || p.status === "cod_collected" || p.status === "upi_received"; }).reduce(function (a, p) { return a + p.amount; }, 0);
    var codDue = D.orders.filter(function (o) { return o.paymentStatus === "cod_due" && o.status !== "cancelled"; }).reduce(function (a, o) { return a + o.totals.total; }, 0);
    var stockCost = D.products.reduce(function (a, p) { return a + (D.costs[p.id] || 0) * Math.max(0, p.stock); }, 0);
    var stockRetail = D.products.reduce(function (a, p) { return a + p.price * Math.max(0, p.stock); }, 0);
    var sold = {}; orders.forEach(function (o) { o.lines.forEach(function (l) { sold[l.id] = (sold[l.id] || 0) + l.qty; }); });
    var mix = { upi: 0, card: 0, cod: 0 }; orders.forEach(function (o) { mix[o.method] = (mix[o.method] || 0) + o.totals.total; });
    var low = D.products.filter(function (p) { return p.stock <= 3; }).sort(function (a, b) { return a.stock - b.stock; });
    var top = D.products.slice().sort(function (a, b) { return (sold[b.id] || 0) - (sold[a.id] || 0) || b.views - a.views; }).slice(0, 5);

    // chart: daily, last N days (max 30 bars; 90 days grouped by 3)
    var days = V.range || 60, group = days > 30 ? Math.ceil(days / 30) : 1, buckets = [];
    for (var i = Math.ceil(days / group) - 1; i >= 0; i--) {
      var end = new Date(); end.setHours(23, 59, 59, 999); end = end.getTime() - i * group * 86400000;
      var start = end - group * 86400000 + 1, b = { start: start, rev: 0, profit: 0 };
      D.orders.forEach(function (o) { if (isSale(o) && o.createdAt >= start && o.createdAt <= end) { b.rev += o.totals.total; b.profit += C.orderProfit(o, D.costs); } });
      buckets.push(b);
    }
    var rangeSel = '<select class="input" id="range" style="width:auto;min-height:40px;border-radius:999px">' + [[7, "Last 7 days"], [30, "Last 30 days"], [90, "Last 90 days"], [0, "All time"]].map(function (r) {
      return '<option value="' + r[0] + '"' + (V.range === r[0] ? " selected" : "") + ">" + r[1] + "</option>"; }).join("") + "</select>";
    var mixTot = mix.upi + mix.card + mix.cod || 1;
    frame(head("Good to see you", new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }), rangeSel + '<button class="btn btn-primary btn-sm" data-a="new-product">' + I("plus", 16) + " Add a piece</button>") +
      festivePanel() +
      '<div class="kpis">' +
        '<div class="kpi hero-k"><div class="k">' + I("coins", 17) + 'Profit</div><div class="v">' + inr(profit) + '</div><div class="s">' + (goods ? Math.round(profit / goods * 100) : 0) + "% margin on " + inr(goods) + " of goods</div></div>" +
        '<div class="kpi"><div class="k">' + I("chart", 17) + 'Sales</div><div class="v">' + inr(rev) + '</div><div class="s">' + orders.length + " orders · avg " + inr(orders.length ? rev / orders.length : 0) + "</div></div>" +
        '<div class="kpi"><div class="k">' + I("receipt", 17) + 'Money received</div><div class="v">' + inr(collected) + '</div><div class="s">' + inr(codDue) + " cash on delivery still due</div></div>" +
        '<div class="kpi"><div class="k">' + I("stock", 17) + 'Stock on hand</div><div class="v">' + inr(stockRetail) + '</div><div class="s">Cost ' + inr(stockCost) + " · " + low.length + " low or sold out</div></div>" +
      "</div>" +
      '<div class="two"><div class="panel chart"><h2>Sales and profit <small>' + (group > 1 ? group + "-DAY BARS" : "DAILY") + "</small></h2>" + chartSvg(buckets, group) +
        '<div class="legend"><span><i style="background:var(--gold)"></i>Sales</span><span><i style="background:#FF8FB1"></i>Profit</span></div></div>' +
        '<div class="panel"><h2>Needs restocking <small>' + low.length + "</small></h2>" + (low.length ? '<div class="mini-list">' + low.slice(0, 6).map(function (p) {
          return '<div class="it"><img src="' + img(p) + '" alt=""><div><div style="font-weight:600">' + esc(p.name) + '</div><div class="muted" style="font-size:12px">' + p.views.toLocaleString("en-IN") + ' views</div></div>' + stockChip(p.stock) + "</div>"; }).join("") +
          '</div><button class="btn btn-line btn-sm btn-block" style="margin-top:10px" data-a="nav" data-v="stock">Update stock</button>' : '<p class="muted">Everything is well stocked.</p>') + "</div></div>" +
      '<div class="two"><div class="panel"><h2>Best sellers <small>SOLD · VIEWS · CONVERSION</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Piece</th><th class="r">Sold</th><th class="r">Views</th><th class="r">Buy rate</th><th class="r">Profit each</th></tr></thead><tbody>' + (top.length ? "" : '<tr><td colspan="5" class="muted" style="text-align:center;padding:24px">Add your first piece to see best sellers here.</td></tr>') +
        top.map(function (p) { var s = sold[p.id] || 0; return "<tr><td><div style=\"display:flex;gap:10px;align-items:center\"><img class=\"thumb\" src=\"" + img(p) + "\" alt=\"\"><span class=\"pname\">" + esc(p.name) + '</span></div></td><td class="r">' + s + '</td><td class="r">' + (p.views || 0).toLocaleString("en-IN") +
          '</td><td class="r">' + (p.views ? (s / p.views * 100).toFixed(1) : "0.0") + '%</td><td class="r">' + inr(p.price - (D.costs[p.id] || 0)) + "</td></tr>"; }).join("") + "</tbody></table></div></div>" +
        '<div class="panel"><h2>How customers pay</h2><div style="display:grid;gap:14px">' + [["upi", "UPI", "var(--gold)"], ["card", "Card", "#FF8FB1"], ["cod", "Cash on delivery", "var(--ok)"]].map(function (m) {
          var pc = Math.round(mix[m[0]] / mixTot * 100);
          return '<div><div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:6px"><span>' + m[1] + '</span><span class="num">' + inr(mix[m[0]]) + " · " + pc + '%</span></div><div class="bar"><i style="width:' + pc + "%;background:" + m[2] + '"></i></div></div>'; }).join("") +
        '</div><p class="hint" style="margin-top:14px">Cash on delivery is offered only on orders of ' + inr(D.settings.codMin || 1000) + " and above.</p></div></div>");
  }
  function chartSvg(b, group) {
    var W = 720, H = 250, L = 50, R = 12, T = 14, B = 28;
    var max = Math.max.apply(null, b.map(function (x) { return x.rev; }).concat([1000]));
    var p10 = Math.pow(10, Math.floor(Math.log10(max))), n = max / p10, nice = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p10;
    var minP = Math.min(0, Math.min.apply(null, b.map(function (x) { return x.profit; })));
    var y = function (v) { return T + (H - T - B) * (1 - (v - minP) / (nice - minP)); };
    var bw = (W - L - R) / b.length, s = "";
    for (var k = 0; k <= 4; k++) { var v = minP + (nice - minP) * k / 4; s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" style="stroke:var(--line)" stroke-width="1"/><text x="' + (L - 8) + '" y="' + (y(v) + 3.5) + '" text-anchor="end">' + short(v) + "</text>"; }
    b.forEach(function (x, i) {
      var h = y(0) - y(x.rev);
      s += '<rect x="' + (L + i * bw + bw * 0.18) + '" y="' + y(x.rev) + '" width="' + bw * 0.64 + '" height="' + Math.max(0, h) + '" rx="2" style="fill:var(--gold)" opacity=".85"><title>' + dt(x.start) + ": " + inr(x.rev) + " sales, " + inr(x.profit) + " profit</title></rect>";
      var every = Math.ceil(b.length / 8);
      if ((i % every === 0 && b.length - 1 - i >= every / 2) || i === b.length - 1) s += '<text x="' + (L + i * bw + bw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + dt(x.start) + "</text>";
    });
    var pts = b.map(function (x, i) { return (L + i * bw + bw / 2).toFixed(1) + "," + y(x.profit).toFixed(1); });
    s += '<polyline points="' + pts.join(" ") + '" fill="none" style="stroke:#FF8FB1" stroke-width="2.2" stroke-linejoin="round"/>';
    var last = pts[pts.length - 1].split(",");
    s += '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="4.5" style="fill:#FF8FB1;stroke:var(--surface)" stroke-width="2"/>';
    return '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Sales and profit chart">' + s + "</svg>";
  }

  /* ---------- products ---------- */
  function products() {
    var l = D.products.filter(function (p) { return V.pFilter === "all" || p.category === V.pFilter; });
    frame(head("Pieces & photos", D.products.length + " pieces in the shop", '<select class="input" id="pfilter" style="width:auto;min-height:40px;border-radius:999px"><option value="all">All categories</option>' +
      Object.keys(CATS).map(function (k) { return '<option value="' + k + '"' + (V.pFilter === k ? " selected" : "") + ">" + CATS[k] + "</option>"; }).join("") + '</select><button class="btn btn-primary btn-sm" data-a="new-product">' + I("plus", 16) + " Add a piece</button>") +
      '<div class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Piece</th><th>Category</th><th class="r">Price</th><th class="r">Cost</th><th class="r">Margin</th><th>Stock</th><th class="r">Views</th><th>On sale</th><th></th></tr></thead><tbody>' +
      l.map(function (p) {
        var c = D.costs[p.id] || 0, m = p.price ? Math.round((p.price - c) / p.price * 100) : 0;
        return '<tr><td><div style="display:flex;gap:10px;align-items:center;min-width:200px"><img class="thumb" src="' + img(p) + '" alt=""><div><div class="pname">' + esc(p.name) + '</div><div class="muted mono" style="font-size:11px">' + esc(p.id) + " · " + (function (n) { return n ? n + " photo" + (n > 1 ? "s" : "") : "no photo yet"; })((p.images || []).length || p.photoCount || 0) + "</div></div></div></td>" +
          "<td>" + CATS[p.category] + '</td><td class="r">' + inr(p.price) + (p.mrp ? '<div class="muted" style="font-size:11.5px"><s>' + inr(p.mrp) + "</s></div>" : "") + '</td><td class="r">' + inr(c) + '</td><td class="r">' + m + "%</td><td>" + stockChip(p.stock) +
          '</td><td class="r">' + (p.views || 0).toLocaleString("en-IN") + '</td><td><label class="toggle" style="min-height:0"><input type="checkbox" data-a="toggle-active" data-id="' + p.id + '"' + (p.active !== false ? " checked" : "") + ' aria-label="On sale"></label></td>' +
          '<td><div style="display:flex;gap:2px"><button class="iconbtn" data-a="edit-product" data-id="' + p.id + '" aria-label="Edit">' + I("edit", 18) + '</button><button class="iconbtn" data-a="del-product" data-id="' + p.id + '" aria-label="Delete">' + I("trash", 18) + "</button></div></td></tr>";
      }).join("") + "</tbody></table></div></div>");
  }
  var draft = null;
  async function editProduct(id) {
    var p = id ? D.products.filter(function (x) { return x.id === id; })[0] : null;
    draft = p ? JSON.parse(JSON.stringify(p)) : { category: "earrings", images: [], active: true, featured: false, stock: 10, art: { gem: "#7B1E3E", metal: "gold", variant: 0 } };
    if (p) { draft.cost = D.costs[p.id] || 0; delete draft.cover; delete draft.photoCount; }
    if (p && p.photoCount && !(p.images || []).length) {
      try { draft.images = await TK.photos(p.id); } catch (e) { draft.images = []; }
      if (!draft.images.length) { draft.photosMissing = true; toast(I("alert", 18) + "<span>This piece's photos couldn't be loaded. Check your internet. Saving now keeps the photos it already has.</span>", 6000); }
    }
    drawEditor();
  }
  function drawEditor() {
    var p = draft;
    var imgs = '<div class="imgs" id="imgs">' + (p.images || []).map(function (u, i) {
      return '<div class="im"><img src="' + u + '" alt="">' + (i === 0 ? '<span class="cover">COVER</span>' : '<button type="button" data-a="img-cover" data-ix="' + i + '" style="top:4px;left:4px;right:auto" aria-label="Make cover">' + I("sparkle", 14) + "</button>") +
        '<button type="button" data-a="img-rm" data-ix="' + i + '" aria-label="Remove photo">' + I("close", 14) + "</button>" +
        '<button type="button" class="rot" data-a="img-rot" data-ix="' + i + '" aria-label="Turn photo">' + I("refresh", 14) + "</button></div>"; }).join("") +
      (photoBusy ? '<div class="im busy"><span>' + esc(photoBusy) + "</span></div>" : "") + "</div>";
    sheet("editor", "right", p.id ? "Edit piece" : "New piece",
      '<form class="form-grid" data-f="product" id="pform">' +
      '<div class="field"><span>Photos</span>' + imgs + '<label class="drop" id="drop">' + I("upload", 26) + '<b>Upload photos</b><span class="hint">Tap to choose from your phone, or drag here. Any photo works, including iPhone photos. Up to 4; the first is the cover. Use the turn button if one is sideways.</span><input type="file" id="pfiles" accept="image/*" multiple hidden></label>' +
        (!(p.images || []).length ? '<span class="hint">Until you add a photo, the shop shows an illustration of the piece.</span>' : "") + "</div>" +
      '<label class="field"><span>Name</span><input class="input" id="p-name" name="name" required value="' + esc(p.name || "") + '"></label>' +
      '<div class="row2"><label class="field"><span>Category</span><select class="input" id="p-cat" name="category">' + Object.keys(CATS).map(function (k) { return '<option value="' + k + '"' + (p.category === k ? " selected" : "") + ">" + CATS[k] + "</option>"; }).join("") + "</select></label>" +
        '<label class="field"><span>Stock</span><input class="input num" id="p-stock" name="stock" type="number" min="0" step="1" required value="' + (p.stock != null ? p.stock : 0) + '"></label></div>' +
      '<div class="row2"><label class="field"><span>Selling price (₹)</span><input class="input num" id="p-price" name="price" type="number" min="1" required value="' + (p.price || "") + '"></label>' +
        '<label class="field"><span>Was price (₹) <i class="muted">optional</i></span><input class="input num" id="p-mrp" name="mrp" type="number" min="0" value="' + (p.mrp || "") + '"></label></div>' +
      '<label class="field"><span>Your cost (₹). Private, used for profit</span><input class="input num" id="p-cost" name="cost" type="number" min="0" value="' + (p.cost != null ? p.cost : "") + '"><span class="hint" id="p-margin"></span></label>' +
      '<label class="field"><span>Material</span><input class="input" id="p-mat" name="material" value="' + esc(p.material || "") + '" placeholder="e.g. 925 silver, cubic zirconia"></label>' +
      '<label class="field"><span>Description</span><textarea class="input" id="p-desc" name="description">' + esc(p.description || "") + "</textarea></label>" +
      '<label class="toggle"><input type="checkbox" id="p-active" name="active"' + (p.active !== false ? " checked" : "") + '> On sale in the shop</label>' +
      '<label class="toggle"><input type="checkbox" id="p-feat" name="featured"' + (p.featured ? " checked" : "") + "> Feature at the top</label>" +
      '<div class="err" id="p-err"></div></form>',
      '<button class="btn btn-primary btn-block" form="pform" id="p-save">' + I("check", 18) + (p.id ? " Save changes" : " Add to shop") + "</button>");
    var drop = document.getElementById("drop"), inp = document.getElementById("pfiles");
    inp.onchange = function () { addFiles(inp.files); };
    ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
    drop.addEventListener("drop", function (e) { addFiles(e.dataTransfer.files); });
    var form = document.getElementById("pform");
    function margin() { var pr = +form.price.value, c = +form.cost.value; document.getElementById("p-margin").textContent = pr && form.cost.value !== "" ? "Profit per piece " + inr(pr - c) + " (" + Math.round((pr - c) / pr * 100) + "% margin)" : ""; }
    form.price.oninput = form.cost.oninput = margin; margin();
  }
  function keepForm() {
    var f = document.getElementById("pform"); if (!f) return;
    ["name", "category", "stock", "price", "mrp", "cost", "material", "description"].forEach(function (k) { draft[k] = f[k].value; });
    draft.active = f.active.checked; draft.featured = f.featured.checked;
  }
  var photoBusy = "";
  function setSaveBusy(on) { var b = document.getElementById("p-save"); if (b) { b.disabled = !!on; b.style.opacity = on ? ".6" : ""; } }
  async function addFiles(files) {
    keepForm();
    var list = Array.from(files || []);
    if (!list.length) return;
    var room = 4 - (draft.images || []).length;
    if (room <= 0) { toast(I("info", 18) + "<span>Each piece can have up to 4 photos. Remove one to add another.</span>", 4500); return; }
    if (list.length > room) { toast(I("info", 18) + "<span>Only the first " + room + " photo" + (room > 1 ? "s were" : " was") + " added. Each piece can have up to 4.</span>", 4500); list = list.slice(0, room); }
    var added = 0;
    for (var i = 0; i < list.length; i++) {
      photoBusy = "Preparing " + (list.length > 1 ? (i + 1) + " of " + list.length : "photo") + "…";
      keepForm(); drawEditor(); setSaveBusy(true);
      try { draft.images = (draft.images || []).concat([await TK.uploadImage(list[i])]); added++; draft.photosMissing = false; }
      catch (e) { toast(I("alert", 18) + "<span>" + esc(e.message) + "</span>", 6000); }
    }
    photoBusy = ""; keepForm(); drawEditor(); setSaveBusy(false);
    if (added) toast(I("check", 18) + "<span>" + added + " photo" + (added > 1 ? "s" : "") + " ready. Tap <b>Save</b> to put " + (added > 1 ? "them" : "it") + " in the shop.</span>", 4500);
  }

  /* ---------- stock ---------- */
  function stock() {
    var l = D.products.filter(function (p) { return V.sFilter === "all" || (V.sFilter === "low" ? p.stock > 0 && p.stock <= 3 : V.sFilter === "out" ? p.stock <= 0 : p.stock > 3); });
    var units = D.products.reduce(function (a, p) { return a + Math.max(0, p.stock); }, 0);
    var out = D.products.filter(function (p) { return p.stock <= 0; }).length, low = D.products.filter(function (p) { return p.stock > 0 && p.stock <= 3; }).length;
    var maxS = Math.max.apply(null, D.products.map(function (p) { return p.stock; }).concat([10]));
    frame(head("Stock", units + " pieces on hand", '<div class="filters">' + [["all", "All"], ["ok", "In stock"], ["low", "Low (" + low + ")"], ["out", "Sold out (" + out + ")"]].map(function (f) {
      return '<button class="btn btn-sm ' + (V.sFilter === f[0] ? "btn-primary" : "btn-line") + '" data-a="sfilter" data-v="' + f[0] + '">' + f[1] + "</button>"; }).join("") + "</div>") +
      '<div class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Piece</th><th>Availability</th><th style="min-width:120px">Level</th><th>Change stock</th><th class="r">Value at cost</th></tr></thead><tbody>' +
      l.map(function (p) {
        var col = p.stock <= 0 ? "var(--bad)" : p.stock <= 3 ? "var(--warn)" : "var(--ok)";
        return '<tr><td><div style="display:flex;gap:10px;align-items:center;min-width:180px"><img class="thumb" src="' + img(p) + '" alt=""><div><div class="pname">' + esc(p.name) + '</div><div class="muted" style="font-size:12px">' + CATS[p.category] + "</div></div></div></td><td>" + stockChip(p.stock) +
          '</td><td><div class="bar"><i style="width:' + Math.min(100, Math.max(0, p.stock) / maxS * 100) + "%;background:" + col + '"></i></div></td>' +
          '<td><div class="stockctl"><button data-a="st" data-id="' + p.id + '" data-d="-1" aria-label="One less">' + I("minus", 14) + '</button><input class="input" type="number" min="0" id="st-' + p.id + '" data-a-stock="' + p.id + '" value="' + p.stock + '" aria-label="Stock for ' + esc(p.name) + '"><button data-a="st" data-id="' + p.id + '" data-d="1" aria-label="One more">' + I("plus", 14) + "</button></div></td>" +
          '<td class="r">' + inr((D.costs[p.id] || 0) * Math.max(0, p.stock)) + "</td></tr>";
      }).join("") + "</tbody></table></div><p class=\"hint\" style=\"margin-top:12px\">Stock goes down automatically when an order is paid (or placed, for cash on delivery) and comes back if you cancel the order.</p></div>");
  }

  /* ---------- orders ---------- */
  function orderRows() {
    var q = V.oSearch.toLowerCase();
    return D.orders.filter(function (o) {
      return (V.oFilter === "all" || o.status === V.oFilter) && (!q || (o.id + " " + o.customer.name + " " + (o.customer.phone || "") + " " + (o.customer.email || "")).toLowerCase().indexOf(q) >= 0);
    });
  }
  var PAYCHIP = { paid: ["ok", "Paid"], cod_collected: ["ok", "Cash collected"], cod_due: ["warn", "COD due"], pending: ["bad", "Not paid"], refunded: ["plain", "Refunded"],
    upi_pending: ["plain", "Waiting for UPI"], upi_verify: ["bad", "Check UPI payment"], not_received: ["bad", "UPI not received"],
    refund_due: ["bad", "Refund due"], not_charged: ["plain", "Not charged"] };
  var METHOD = { upi: "UPI (Razorpay)", upi_direct: "UPI", card: "Card", cod: "Cash on delivery" };
  function orders() {
    var l = orderRows();
    frame(head("Orders", D.orders.length + " orders in total", '<button class="btn btn-line btn-sm" data-a="csv-orders">' + I("download", 16) + " Export CSV</button>") +
      '<div class="panel"><div class="filters" style="margin-bottom:12px"><input class="input" id="osearch" placeholder="Search order, name, phone" value="' + esc(V.oSearch) + '" style="flex:1 1 220px">' +
      '<select class="input" id="ofilter"><option value="all">All statuses</option>' + STATUSES.concat([["awaiting_payment", "Awaiting payment"]]).map(function (s) { return '<option value="' + s[0] + '"' + (V.oFilter === s[0] ? " selected" : "") + ">" + s[1] + "</option>"; }).join("") + "</select></div>" +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Order</th><th>Customer</th><th>Pieces</th><th class="r">Total</th><th>Payment</th><th>Status</th></tr></thead><tbody>' +
      (l.length ? l.map(function (o) {
        var pc = PAYCHIP[o.paymentStatus] || ["plain", o.paymentStatus];
        return '<tr><td><button class="mono" style="font-weight:600;text-decoration:underline" data-a="order" data-id="' + o.id + '">' + esc(o.id) + '</button><div class="muted" style="font-size:12px">' + dt(o.createdAt, true) + "</div></td>" +
          "<td>" + esc(o.customer.name) + '<div class="muted mono" style="font-size:11.5px">' + esc(TK.prettyPhone(o.customer.phone || "")) + "</div></td>" +
          '<td style="max-width:220px">' + o.lines.map(function (x) { return esc(x.name) + (x.qty > 1 ? " ×" + x.qty : ""); }).join(", ") + "</td>" +
          '<td class="r">' + inr(o.totals.total) + (o.promoCode ? '<div class="muted mono" style="font-size:11px">' + esc(o.promoCode) + "</div>" : "") + "</td>" +
          '<td><span class="chip ' + pc[0] + '">' + pc[1] + '</span><div class="muted" style="font-size:11.5px;margin-top:3px">' + (METHOD[o.method] || o.method) + "</div></td>" +
          '<td><select class="input" data-a-status="' + o.id + '" aria-label="Status of ' + o.id + '">' + STATUSES.map(function (s) { return '<option value="' + s[0] + '"' + (o.status === s[0] ? " selected" : "") + ">" + s[1] + "</option>"; }).join("") +
          (o.status === "awaiting_payment" ? '<option selected value="awaiting_payment">Awaiting payment</option>' : "") + "</select></td></tr>";
      }).join("") : '<tr><td colspan="6" class="muted" style="text-align:center;padding:30px">No orders match.</td></tr>') + "</tbody></table></div></div>");
  }
  function upiBox(o) {
    if (o.method !== "upi_direct") return "";
    var head = '<div class="panel" style="padding:14px;display:grid;gap:10px"><div class="eyebrow">UPI payment</div><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><span>Amount</span><b class="num">' + inr(o.totals.total) + "</b></div>";
    if (o.paymentStatus === "upi_pending") return head + '<p class="muted" style="margin:0">The customer hasn\'t sent a transaction ID yet. If nobody pays within a day, cancel the order to put the pieces back in stock.</p></div>';
    var utr = '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><span>Transaction ID (UTR)</span><b class="mono">' + esc(o.utr || "") + "</b></div>";
    if (o.paymentStatus === "upi_verify") return head + utr + '<p class="muted" style="margin:0">Open your UPI app or bank statement and look for <b>' + inr(o.totals.total) + "</b> with this transaction ID. Ship only after you find it.</p>" +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary btn-sm" data-a="upi-paid" data-id="' + esc(o.id) + '">' + I("check", 16) + ' I received it</button><button class="btn btn-line btn-sm" data-a="upi-none" data-id="' + esc(o.id) + '">Not received, cancel order</button></div></div>';
    if (o.paymentStatus === "refund_due") return head + utr + '<p class="muted" style="margin:0"><b>The customer cancelled this order.</b> Check your UPI app for <b>' + inr(o.totals.total) + "</b>" + (o.utr ? " with this transaction ID" : "") + ". If it arrived, send it back from your UPI app to the account it came from, then tap <b>Refund sent</b>. If it never arrived, tap <b>Money never arrived</b>.</p>" +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary btn-sm" data-a="upi-refund" data-id="' + esc(o.id) + '">Refund sent</button>' + (o.utr ? '<button class="btn btn-line btn-sm" data-a="upi-none" data-id="' + esc(o.id) + '">Money never arrived</button>' : "") + "</div></div>";
    if (o.paymentStatus === "paid") return head + utr + '<p class="muted" style="margin:0">Payment confirmed. If the customer cancels, send the money back from your UPI app to the account it came from, then mark it refunded here.</p>' +
      '<div><button class="btn btn-line btn-sm" data-a="upi-refund" data-id="' + esc(o.id) + '">Mark as refunded</button></div></div>';
    return head + utr + '<p class="muted" style="margin:0">' + ({ refunded: "Refunded.", not_received: "Marked as not received.", not_charged: "Cancelled before payment. Nothing to refund." }[o.paymentStatus] || "") + "</p></div>";
  }
  function orderDetail(id) {
    var o = D.orders.filter(function (x) { return x.id === id; })[0], a = o.address || {};
    var pays = D.payments.filter(function (p) { return p.orderId === id; });
    var HIST = { edited: "Changed by customer", utr_sent: "UPI transaction ID sent", upi_paid: "UPI payment confirmed", paid: "Paid", refunded: "Refunded" };
    sheet("order", "right", "Order " + esc(o.id),
      '<div style="display:grid;gap:18px">' +
      (o.status === "cancelled" && o.cancelledBy === "customer" ? '<div class="panel" style="padding:12px 14px;background:var(--bad-soft);border-color:transparent"><b>Cancelled by the customer</b> on ' + dt(o.cancelledAt, true) + (o.cancelReason ? '<div class="muted">Reason: ' + esc(o.cancelReason) + "</div>" : "") + (o.method === "cod" ? '<div class="muted">Cash on delivery, so nothing to refund. The pieces are back in stock.</div>' : '<div class="muted">The pieces are back in stock.</div>') + "</div>" : "") +
      (o.editedAt ? '<div class="muted" style="font-size:13px">The customer changed the pieces on ' + dt(o.editedAt, true) + ". Pack what's listed below.</div>" : "") +
      '<div><button class="btn btn-line btn-sm" data-a="invoice" data-id="' + esc(o.id) + '">' + I("download", 16) + ' Invoice</button></div>' +
      '<div><div class="eyebrow">Deliver to</div><div style="font-weight:600;margin-top:4px">' + esc(a.name || o.customer.name) + "</div><div>" + esc(a.line || "") + "</div><div>" + esc([a.city, a.state, a.pin].filter(Boolean).join(", ")) + '</div><div class="mono">' + esc(TK.prettyPhone(a.phone || o.customer.phone || "")) + "</div>" + (o.customer.email ? "<div>" + esc(o.customer.email) + "</div>" : "") + "</div>" +
      "<div>" + o.lines.map(function (l) { return '<div style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)"><span>' + esc(l.name) + " × " + l.qty + '</span><b class="num">' + inr(l.price * l.qty) + "</b></div>"; }).join("") +
      '<div class="sum" style="margin-top:10px"><div><span>Subtotal</span><span>' + inr(o.totals.subtotal) + "</span></div>" + (o.totals.discount ? '<div class="disc"><span>Code ' + esc(o.promoCode) + "</span><span>−" + inr(o.totals.discount) + "</span></div>" : "") +
      "<div><span>Shipping</span><span>" + (o.totals.shipping ? inr(o.totals.shipping) : "Free") + '</span></div><div class="tot"><span>Total</span><span>' + inr(o.totals.total) + "</span></div><div><span>Profit on this order</span><b>" + inr(C.orderProfit(o, D.costs)) + "</b></div></div></div>" +
      upiBox(o) +
      '<div><div class="eyebrow" style="margin-bottom:6px">Payments</div>' + (pays.length ? pays.map(function (p) { return '<div class="ocard" style="margin-bottom:8px"><div class="top"><b>' + ({ upi: "UPI", card: "Card", cod: "Cash" }[p.method] || p.method) + " · " + inr(p.amount) + "</b>" + payChip(p) + '</div><div class="muted mono" style="font-size:11.5px">' + esc(p.gatewayPayment || p.id) + " · " + dt(p.createdAt, true) + "</div>" + (p.note ? '<div class="muted" style="font-size:12.5px">' + esc(p.note) + "</div>" : "") + "</div>"; }).join("") : '<p class="muted" style="margin:0">No payment recorded yet.</p>') + "</div>" +
      '<div><div class="eyebrow" style="margin-bottom:6px">History</div>' + (o.history || []).map(function (h) { return '<div style="display:flex;justify-content:space-between;font-size:13.5px;padding:4px 0"><span>' + esc(HIST[h.status] || ((STATUSES.filter(function (s) { return s[0] === h.status; })[0] || [0, h.status])[1] + (h.by === "customer" ? " by customer" : ""))) + (h.total ? " · new total " + inr(h.total) : "") + '</span><span class="muted">' + dt(h.at, true) + "</span></div>"; }).join("") + "</div></div>");
  }

  /* ---------- payments audit ---------- */
  function payChip(p) {
    if (p.status === "pending_verification") return '<span class="chip bad">Check in your UPI app</span>';
    if (p.status === "upi_received") return '<span class="chip ok">Received</span>';
    if (p.status === "not_received") return '<span class="chip bad">Not received</span>';
    return p.status === "captured" ? '<span class="chip ok">Captured</span>' : p.status === "cod_collected" ? '<span class="chip ok">Cash collected</span>' :
      p.status === "failed" ? '<span class="chip bad">Failed</span>' : p.status === "refunded" ? '<span class="chip plain">Refunded</span>' : '<span class="chip warn">' + esc(p.status) + "</span>";
  }
  function payments() {
    var P = D.payments, sum = function (f) { return P.filter(f).reduce(function (a, p) { return a + p.amount; }, 0); };
    var online = sum(function (p) { return p.status === "captured" || p.status === "upi_received"; }), cash = sum(function (p) { return p.status === "cod_collected"; });
    var failed = P.filter(function (p) { return p.status === "failed"; }).length;
    var byOrder = {}; D.orders.forEach(function (o) { byOrder[o.id] = o; });
    var issues = P.filter(function (p) {
      var o = byOrder[p.orderId];
      p._issue = (p.status === "captured" && !p.verified) ? "Signature not verified" : (p.status === "captured" || p.status === "cod_collected") && o && Math.abs(o.totals.total - p.amount) > 0.5 ? "Amount differs from order (" + inr(o.totals.total) + ")" : (p.status === "captured" && !o) ? "No matching order" : "";
      return !!p._issue;
    });
    var paidNoPay = D.orders.filter(function (o) { return o.paymentStatus === "paid" && !P.some(function (p) { return p.orderId === o.id && p.status === "captured"; }); });
    frame(head("Payments audit", "Every payment attempt, checked against its order", '<button class="btn btn-line btn-sm" data-a="csv-pay">' + I("download", 16) + " Export CSV</button>") +
      '<div class="kpis"><div class="kpi"><div class="k">' + I("card", 17) + 'UPI + card received</div><div class="v">' + inr(online) + '</div><div class="s">' + (sum(function (p) { return p.status === "pending_verification"; }) ? inr(sum(function (p) { return p.status === "pending_verification"; })) + " still to check in your UPI app" : "Paid into your bank account") + '</div></div>' +
      '<div class="kpi"><div class="k">' + I("cash", 17) + 'Cash collected</div><div class="v">' + inr(cash) + '</div><div class="s">Marked when you set an order to Delivered</div></div>' +
      '<div class="kpi"><div class="k">' + I("alert", 17) + 'Failed attempts</div><div class="v">' + failed + '</div><div class="s">Customer was not charged</div></div>' +
      '<div class="kpi' + (issues.length + paidNoPay.length ? "" : "") + '"><div class="k">' + I("shield", 17) + 'Needs a look</div><div class="v" style="color:' + (issues.length + paidNoPay.length ? "var(--bad)" : "var(--ok)") + '">' + (issues.length + paidNoPay.length) + '</div><div class="s">' + (issues.length + paidNoPay.length ? "See flagged rows below" : "All payments match their orders") + "</div></div></div>" +
      (paidNoPay.length ? '<div class="notice">' + I("alert", 18) + '<span class="grow">' + paidNoPay.length + " order(s) are marked paid without a captured payment: " + paidNoPay.map(function (o) { return esc(o.id); }).join(", ") + ". Check them in your Razorpay dashboard.</span></div>" : "") +
      '<div class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Order</th><th>Customer</th><th>Method</th><th class="r">Amount</th><th>Status</th><th>Signature</th><th>Gateway reference</th></tr></thead><tbody>' +
      P.map(function (p) {
        return "<tr" + (p._issue ? ' style="background:var(--bad-soft)"' : "") + '><td style="white-space:nowrap">' + dt(p.createdAt, true) + '</td><td><button class="mono" style="text-decoration:underline" data-a="order" data-id="' + esc(p.orderId) + '">' + esc(p.orderId) + "</button></td><td>" + esc(p.customer || "") +
          "</td><td>" + ({ upi: "UPI", card: "Card", cod: "Cash" }[p.method] || esc(p.method)) + '</td><td class="r">' + inr(p.amount) + "</td><td>" + payChip(p) + "</td><td>" +
          (p.method === "cod" ? '<span class="muted">n/a</span>' : p.method === "upi" && p.utr ? (p.verified ? '<span style="color:var(--ok)">' + I("check", 16) + " Checked by you</span>" : '<span class="muted">UTR ' + esc(p.utr) + "</span>") : p.verified ? '<span style="color:var(--ok)">' + I("check", 16) + " Verified</span>" : p.status === "failed" ? '<span class="muted">—</span>' : '<span class="flag">' + I("alert", 16) + " Not verified</span>") +
          (p._issue ? '<div class="flag" style="font-size:12px">' + esc(p._issue) + "</div>" : p.note ? '<div class="muted" style="font-size:12px">' + esc(p.note) + "</div>" : "") +
          '</td><td class="mono muted" style="font-size:11.5px">' + esc(p.gatewayPayment || "") + (p.gatewayOrder ? "<br>" + esc(p.gatewayOrder) : "") + "</td></tr>";
      }).join("") + "</tbody></table></div><p class=\"hint\" style=\"margin-top:12px\">Signature check: the checkout server confirms each Razorpay payment with your secret key before an order is marked paid. Payments only the server can write, so this list can't be edited from the browser.</p></div>");
  }

  /* ---------- promos ---------- */
  function promoDesc(p) {
    var bits = [p.type === "flat" ? inr(p.value) + " off" : p.value + "% off" + (p.maxDiscount ? " (max " + inr(p.maxDiscount) + ")" : "")];
    if (p.minOrder) bits.push("orders over " + inr(p.minOrder));
    if (p.categories && p.categories.length) bits.push(p.categories.map(function (c) { return CATS[c]; }).join(", ") + " only");
    return bits.join(" · ");
  }
  function promos() {
    var now = Date.now();
    frame(head("Promos & offers", "Codes customers type in their bag", '<button class="btn btn-primary btn-sm" data-a="new-promo">' + I("plus", 16) + " New code</button>") +
      festivePanel() +
      '<div class="panel"><h2>Bag message <small>SHOWN IN THE BAG AFTER A PIECE IS ADDED</small></h2><form class="promo-box" data-f="announce" style="margin:0"><input class="input" id="ann" name="announcement" value="' + esc(D.settings.announcement || "") + '" placeholder="e.g. Diwali sale: 15% off with DIWALI15"><button class="btn btn-primary btn-sm" style="min-height:46px">Publish</button></form></div>' +
      '<div class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Code</th><th>Offer</th><th>Dates</th><th class="r">Used</th><th>Automatic</th><th>Live</th><th></th></tr></thead><tbody>' +
      D.promos.map(function (p) {
        var expired = p.ends && p.ends < now;
        return '<tr><td><b class="mono" style="color:#FF8FB1;letter-spacing:.06em">' + esc(p.code) + "</b>" + (p.note ? '<div class="muted" style="font-size:12px;max-width:220px">' + esc(p.note) + "</div>" : "") + "</td><td>" + promoDesc(p) + '</td><td style="white-space:nowrap">' +
          (p.starts ? "From " + dt(p.starts) + "<br>" : "") + (p.ends ? (expired ? '<span class="chip bad">Ended ' + dt(p.ends) + "</span>" : "Until " + dt(p.ends)) : '<span class="muted">No end date</span>') + '</td><td class="r">' + (p.used || 0) + (p.maxUses ? " / " + p.maxUses : "") + "</td>" +
          '<td><label class="toggle" style="min-height:0"><input type="checkbox" data-a="promo-flag" data-k="auto" data-code="' + esc(p.code) + '"' + (p.auto ? " checked" : "") + ' aria-label="Apply automatically"></label></td>' +
          '<td><label class="toggle" style="min-height:0"><input type="checkbox" data-a="promo-flag" data-k="active" data-code="' + esc(p.code) + '"' + (p.active !== false ? " checked" : "") + ' aria-label="Live"></label></td>' +
          '<td><div style="display:flex;gap:2px"><button class="iconbtn" data-a="edit-promo" data-code="' + esc(p.code) + '" aria-label="Edit">' + I("edit", 18) + '</button><button class="iconbtn" data-a="del-promo" data-code="' + esc(p.code) + '" aria-label="Delete">' + I("trash", 18) + "</button></div></td></tr>";
      }).join("") + '</tbody></table></div><p class="hint" style="margin-top:12px">Automatic offers apply by themselves to matching pieces: customers see the offer price on the piece and in the bag, no code needed. Other codes work only when a customer types them in the bag, so share them on Instagram or WhatsApp.</p></div>');
  }
  function editPromo(code) {
    var p = code ? D.promos.filter(function (x) { return x.code === code; })[0] : { type: "percent", value: 10, active: true, auto: true, public: true, categories: [] };
    var d = function (ms) { return ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 10) : ""; };
    sheet("promo", "right", code ? "Edit " + esc(code) : "New promo code",
      '<form class="form-grid" data-f="promo" id="prform"><input type="hidden" name="orig" value="' + esc(code || "") + '">' +
      '<label class="field"><span>Code</span><input class="input mono" id="pr-code" name="code" required maxlength="20" style="text-transform:uppercase;letter-spacing:.08em" value="' + esc(p.code || "") + '"' + (code ? " readonly" : "") + '><span class="hint">Letters and numbers, e.g. DIWALI15.</span></label>' +
      '<div class="row2"><label class="field"><span>Discount type</span><select class="input" id="pr-type" name="type"><option value="percent"' + (p.type !== "flat" ? " selected" : "") + '>Percent off</option><option value="flat"' + (p.type === "flat" ? " selected" : "") + ">Rupees off</option></select></label>" +
        '<label class="field"><span>Amount</span><input class="input num" id="pr-val" name="value" type="number" min="1" required value="' + (p.value || "") + '"></label></div>' +
      '<div class="row2"><label class="field"><span>Max discount (₹) <i class="muted">optional</i></span><input class="input num" id="pr-max" name="maxDiscount" type="number" min="0" value="' + (p.maxDiscount || "") + '"></label>' +
        '<label class="field"><span>Minimum order (₹)</span><input class="input num" id="pr-min" name="minOrder" type="number" min="0" value="' + (p.minOrder || "") + '"></label></div>' +
      '<div class="field"><span>Works on</span><div class="filters">' + Object.keys(CATS).map(function (k) { return '<label class="toggle" style="min-height:36px"><input type="checkbox" name="cat" value="' + k + '"' + ((p.categories || []).indexOf(k) >= 0 ? " checked" : "") + "> " + CATS[k] + "</label>"; }).join("") + '</div><span class="hint">Leave all off to apply to every piece.</span></div>' +
      '<div class="row2"><label class="field"><span>Starts</span><input class="input" id="pr-start" name="starts" type="date" value="' + d(p.starts) + '"></label><label class="field"><span>Ends</span><input class="input" id="pr-end" name="ends" type="date" value="' + d(p.ends) + '"></label></div>' +
      '<label class="field"><span>Use limit <i class="muted">optional</i></span><input class="input num" id="pr-uses" name="maxUses" type="number" min="0" value="' + (p.maxUses || "") + '"></label>' +
      '<label class="field"><span>Offer name shown to customers</span><input class="input" id="pr-note" name="note" value="' + esc(p.note || "") + '" placeholder="e.g. 15% off all earrings this weekend"></label>' +
      '<label class="toggle"><input type="checkbox" id="pr-auto" name="auto"' + (p.auto ? " checked" : "") + '> Apply automatically to matching pieces (no code needed)</label>' +
      '<label class="toggle"><input type="checkbox" id="pr-act" name="active"' + (p.active !== false ? " checked" : "") + "> Live</label><div class=\"err\"></div></form>",
      '<button class="btn btn-primary btn-block" form="prform">' + I("check", 18) + " Save code</button>");
  }

  /* ---------- customers, activity, settings ---------- */
  function customers() {
    var stats = {}; D.orders.forEach(function (o) { var s = stats[o.uid] = stats[o.uid] || { n: 0, spent: 0, last: 0 }; if (isSale(o)) { s.n++; s.spent += o.totals.total; } s.last = Math.max(s.last, o.createdAt); });
    var l = D.customers.slice().sort(function (a, b) { return ((stats[b.uid] || {}).spent || 0) - ((stats[a.uid] || {}).spent || 0); });
    frame(head("Customers", l.length + " accounts", "") + '<div class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th class="r">Orders</th><th class="r">Spent</th></tr></thead><tbody>' +
      l.map(function (u) { var s = stats[u.uid] || { n: 0, spent: 0 }; return '<tr><td class="pname">' + esc(u.name || "—") + "</td><td>" + esc(u.email || "—") + '</td><td class="mono">' + esc(u.phone ? TK.prettyPhone(u.phone) : "—") + "</td><td>" + (u.createdAt ? dt(u.createdAt) : "—") + '</td><td class="r">' + s.n + '</td><td class="r">' + inr(s.spent) + "</td></tr>"; }).join("") +
      "</tbody></table></div></div>");
  }
  function activity() {
    frame(head("Activity log", "Every change made in the owner studio", "") + '<div class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>What</th><th>Details</th><th>By</th></tr></thead><tbody>' +
      D.audit.map(function (a) { return '<tr><td style="white-space:nowrap">' + dt(a.at, true) + '</td><td class="pname">' + esc(a.action) + "</td><td>" + esc(a.detail) + '</td><td class="mono" style="font-size:12px">' + esc(String(a.by || "").indexOf("@") > 0 ? a.by : TK.prettyPhone(a.by || "")) + "</td></tr>"; }).join("") +
      '</tbody></table></div><p class="hint" style="margin-top:12px">Entries can be added but never edited or deleted, so the log stays a true record.</p></div>');
  }
  function settings() {
    var s = D.settings;
    frame(head("Settings", "Shop details, delivery and cash on delivery", "") +
      '<div class="two"><div class="panel"><form class="form-grid" data-f="settings" id="sform">' +
      '<label class="field"><span>Contact email (shown in the shop and on invoices)</span><input class="input" id="s-email" name="email" type="email" value="' + esc(s.email || "") + '"></label>' +
      '<label class="field"><span>Business address on invoices</span><textarea class="input" id="s-addr" name="bizAddress" rows="3" placeholder="Shop or home address, city, state, PIN">' + esc(s.bizAddress || "") + '</textarea><span class="hint">Printed on every invoice. Your phone number is never shown to customers.</span></label>' +
      '<label class="field"><span>GSTIN (only if you are GST registered)</span><input class="input mono" id="s-gst" name="gstin" maxlength="15" value="' + esc(s.gstin || "") + '" placeholder="Leave empty if not registered"></label>' +
      '<div class="row2"><label class="field"><span>Shipping fee (₹)</span><input class="input num" id="s-ship" name="shipFee" type="number" min="0" value="' + (s.shipFee != null ? s.shipFee : 99) + '"></label><label class="field"><span>Free shipping from (₹)</span><input class="input num" id="s-free" name="freeShipAbove" type="number" min="0" value="' + (s.freeShipAbove != null ? s.freeShipAbove : 1499) + '"></label></div>' +
      '<div class="row2"><label class="field"><span>Your UPI ID (where customers pay)</span><input class="input mono" id="s-upi" name="upiId" value="' + esc(s.upiId || "") + '" placeholder="e.g. 9490781097@ybl"></label><label class="field"><span>Name on that UPI account</span><input class="input" id="s-upin" name="upiName" value="' + esc(s.upiName || "") + '" placeholder="As your UPI app shows it"></label></div>' +
      '<p class="hint" style="margin:-6px 0 0">Leave the UPI ID empty to hide UPI at checkout. Customers pay you directly (no fees); you confirm each payment in Orders.</p>' +
      '<label class="field"><span>Cash on delivery from (₹)</span><input class="input num" id="s-cod" name="codMin" type="number" min="0" value="' + (s.codMin != null ? s.codMin : 1000) + '"><span class="hint">Orders below this pay by card or UPI. The checkout server enforces it too.</span></label>' +
      '<label class="field"><span>Instagram page</span><input class="input" id="s-ig" name="instagram" value="' + esc(s.instagram || "trinket116") + '" placeholder="@yourhandle or full Instagram link"><span class="hint">Shown on the shop as "Follow Trinket on Instagram".</span></label>' +
      '<div class="field"><span>Website background</span><div class="skin-pick">' + SKINS.map(function (k) { return '<label><input type="radio" name="skin" value="' + k[0] + '"' + ((s.skin || "aurora") === k[0] ? " checked" : "") + '><span class="sw" style="background:' + k[2] + '"></span>' + k[1] + "</label>"; }).join("") + '</div><span class="hint">Changes the background of the shop for every customer.</span></div>' +
      '<div class="field"><span>Lettering style</span><div class="font-pick">' + FONTS.map(function (k) { return '<label><input type="radio" name="font" value="' + k[0] + '"' + ((s.font || "luxe") === k[0] ? " checked" : "") + '><span class="smp" style="font-family:' + k[2] + '">Little treasures</span>' + k[1] + "</label>"; }).join("") + '</div></div>' +
      '<div><button class="btn btn-primary">' + I("check", 18) + " Save settings</button></div></form></div>" +
      '<div class="panel"><h2>Shop photos</h2><p class="muted" style="margin-top:0">New photos are made sharp automatically. Tap once to also sharpen the pictures of pieces you added before this update.</p><button class="btn btn-line btn-sm" data-a="sharpen">' + I("sparkle", 16) + ' Make shop photos sharper</button></div>' +
      '<div class="panel"><h2>Admin access</h2><div class="lockline" style="margin-bottom:14px">' + I("lock", 20) + '<span>Only <b>' + esc(TK.cfg.ownerEmail) + "</b> can open this studio. To change it, update the email in trinket-config.js and the owner ID in firestore.rules, then redeploy. See SETUP-GUIDE.md.</span></div>" +
      (TK.mode === "demo" ? '<h2 style="margin-top:8px">Demo data</h2><p class="muted" style="margin-top:0">Everything here is saved only in this browser.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-line btn-sm" data-a="clear-samples">Clear sample orders</button><button class="btn btn-line btn-sm" data-a="reset-demo" id="reset-demo">' + I("refresh", 16) + " Reset demo</button></div>"
        : '<p class="muted">Live mode · Firebase project <b class="mono">' + esc(TK.cfg.firebase.projectId) + "</b></p>") + "</div></div>");
  }

  /* ---------- render ---------- */
  var VIEWS = { dashboard: dashboard, products: products, stock: stock, orders: orders, payments: payments, promos: promos, customers: customers, activity: activity, settings: settings };
  async function load() {
    var r = await Promise.all([TK.products(), TK.costs(), TK.orders(), TK.payments(), TK.promos(), TK.customers(), TK.audit(), TK.settings()]);
    document.documentElement.dataset.skin = r[7].skin || "aurora"; document.documentElement.dataset.font = r[7].font || "luxe";
    D = { products: r[0], costs: r[1], orders: r[2].sort(function (a, b) { return b.createdAt - a.createdAt; }), payments: r[3].sort(function (a, b) { return b.createdAt - a.createdAt; }), promos: r[4], customers: r[5], audit: r[6].sort(function (a, b) { return b.at - a.at; }), settings: r[7] };
  }
  async function render() {
    if (root.hidden) return;
    if (!TK.user || !TK.user.isOwner) return gate();
    try { await load(); } catch (e) { root.innerHTML = '<div class="wrap" style="padding:40px 16px"><div class="notice">' + I("alert", 18) + "<span>Couldn't load shop data: " + esc(e.message) + ". Check that firestore.rules has your owner number.</span></div></div>"; return; }
    var y = window.scrollY; VIEWS[V.view](); window.scrollTo(0, y);
  }
  window.TRINKET_ADMIN_RENDER = render;

  function csv(name, rows) {
    var s = rows.map(function (r) { return r.map(function (c) { c = String(c == null ? "" : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(","); }).join("\n");
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([s], { type: "text/csv" })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    toast(I("download", 18) + "<span>" + name + " downloaded.</span>");
  }

  /* ---------- events ---------- */
  document.addEventListener("click", async function (e) {
    if (root.hidden) return;
    var t = e.target.closest("[data-a]"); if (!t) return;
    var a = t.dataset.a, id = t.dataset.id;
    if (t.tagName === "INPUT") return; // toggles handled on change
    if (t.tagName === "A") e.preventDefault();
    try {
      switch (a) {
        case "close": closeSheet(t.dataset.sheet); break;
        case "nav": V.view = t.dataset.v; document.getElementById("side") && document.getElementById("side").classList.remove("open"); window.scrollTo(0, 0); render(); break;
        case "menu": document.getElementById("side").classList.toggle("open"); break;
        case "to-shop": if (window.TRINKET_SHOW_SHOP) window.TRINKET_SHOW_SHOP(); else location.href = "index.html"; break;
        case "signout": await TK.signOut(); otp = null; render(); break;
        case "forgot":
          var em = document.getElementById("g-email").value.trim();
          if (!TK.isOwnerEmail(em)) { document.getElementById("g-err").textContent = "Type the owner email above first, then tap Forgot password."; break; }
          if (TK.mode === "demo") { document.getElementById("g-err").textContent = "This preview can't send emails. Use the password you chose, or reset the demo in Settings."; break; }
          await TK.resetPassword(em); document.getElementById("g-err").textContent = "We've emailed you a link to set a new password.";
          break;
        case "otp-back": otp = null; gate(); break;
        case "new-product": editProduct(null); break;
        case "edit-product": editProduct(id); break;
        case "del-product":
          if (t.dataset.sure) { var p = D.products.filter(function (x) { return x.id === id; })[0]; await TK.deleteProduct(id); await TK.log("Deleted piece", p.name); toast("Deleted " + esc(p.name) + "."); render(); }
          else { t.dataset.sure = "1"; t.innerHTML = '<span class="flag" style="font-size:12px">Sure?</span>'; t.style.width = "auto"; t.style.padding = "0 8px"; setTimeout(function () { if (document.body.contains(t)) render(); }, 3000); }
          break;
        case "img-rm": keepForm(); draft.images.splice(+t.dataset.ix, 1); drawEditor(); break;
        case "img-rot": keepForm(); t.disabled = true; setSaveBusy(true);
          try { draft.images[+t.dataset.ix] = await TK.rotatePhoto(draft.images[+t.dataset.ix], 90); } catch (e) { toast(I("alert", 18) + "<span>Couldn't turn that photo.</span>"); }
          drawEditor(); setSaveBusy(false); break;
        case "fest-start": t.disabled = true; t.textContent = "Starting…";
          try {
            var base = { type: "percent", categories: [], starts: null, ends: FEST_END, maxUses: 0, note: FEST_NOTE, auto: true, public: true, active: true };
            await TK.savePromo(Object.assign({ code: "FESTIVE10", value: 10, maxDiscount: 0, minOrder: 499 }, base));
            await TK.savePromo(Object.assign({ code: "FESTIVE15", value: 15, maxDiscount: 250, minOrder: 999 }, base));
            await TK.saveSettings({ shipFee: 60, freeShipAbove: 499, whatsapp: "", instagram: D.settings.instagram || "trinket116", festiveOff: false });
            await TK.log("Started festive sale", "FESTIVE10 + FESTIVE15 until 15 Jan, free shipping from ₹499");
            toast(I("check", 18) + "<span>The festive sale is live on your shop.</span>", 5000); render();
          } catch (e) { toast(I("alert", 18) + "<span>" + esc(e.message) + "</span>", 6000); t.disabled = false; t.textContent = "Start festive sale"; }
          break;
        case "fest-stop":
          if (!t.dataset.sure) { t.dataset.sure = "1"; t.textContent = "Tap again to end the sale"; setTimeout(function () { if (document.body.contains(t)) { delete t.dataset.sure; t.textContent = "End sale now"; } }, 4000); break; }
          t.disabled = true;
          try { var lv = festLive(); for (var k = 0; k < lv.length; k++) if (!lv[k].builtin) await TK.savePromo(Object.assign({}, lv[k], { active: false })); await TK.saveSettings({ festiveOff: true }); await TK.log("Ended sale", lv.map(function (p) { return p.code; }).join(", ")); toast(I("check", 18) + "<span>Sale ended.</span>"); render(); }
          catch (e) { toast(I("alert", 18) + "<span>" + esc(e.message) + "</span>", 6000); t.disabled = false; }
          break;
        case "sharpen": t.disabled = true;
          try {
            var nn = await TK.refreshCovers(function (i, n) { t.textContent = "Improving " + i + " of " + n + "…"; });
            await TK.log("Sharpened shop photos", nn + " pieces"); toast(I("check", 18) + "<span>Done. " + nn + " shop photos are sharper now.</span>", 5000); render();
          } catch (e) { toast(I("alert", 18) + "<span>" + esc(e.message) + "</span>", 6000); t.disabled = false; t.textContent = "Make shop photos sharper"; }
          break;
        case "img-cover": keepForm(); var im = draft.images.splice(+t.dataset.ix, 1)[0]; draft.images.unshift(im); drawEditor(); break;
        case "sfilter": V.sFilter = t.dataset.v; render(); break;
        case "st": var inp = document.getElementById("st-" + id), n = Math.max(0, (+inp.value || 0) + +t.dataset.d); inp.value = n; await setStock(id, n); break;
        case "order": orderDetail(id); break;
        case "invoice": (function () {
            var o = D.orders.filter(function (x) { return x.id === id; })[0]; if (!o) return;
            var html = C.invoiceHtml(o, D.settings), w = null;
            try { w = window.open("", "_blank"); } catch (e) {}
            if (w && w.document) { w.document.open(); w.document.write(html); w.document.close(); }
            else { sheet("invoice", "full", "Invoice " + esc(o.id), '<iframe class="inv-frame" title="Invoice"></iframe>'); var f = document.querySelector("#sheet-invoice .inv-frame"); if (f) f.srcdoc = html; }
          })(); break;
        case "upi-paid": case "upi-none": case "upi-refund":
          if (!t.dataset.sure) { t.dataset.sure = "1"; t.textContent = a === "upi-paid" ? "Tap again: I found the payment" : a === "upi-none" ? "Tap again to cancel the order" : "Tap again: refund sent"; break; }
          await TK.markUpi(id, a === "upi-paid" ? "paid" : a === "upi-none" ? "not_received" : "refunded");
          await TK.log(a === "upi-paid" ? "UPI payment confirmed" : a === "upi-none" ? "UPI not received, order cancelled" : "UPI refund recorded", id);
          closeSheet("order"); toast(I("check", 18) + "<span>Order " + esc(id) + " updated.</span>"); render();
          break;
        case "new-promo": editPromo(null); break;
        case "edit-promo": editPromo(t.dataset.code); break;
        case "del-promo":
          if (t.dataset.sure) { await TK.deletePromo(t.dataset.code); await TK.log("Deleted promo", t.dataset.code); render(); }
          else { t.dataset.sure = "1"; t.innerHTML = '<span class="flag" style="font-size:12px">Sure?</span>'; t.style.width = "auto"; t.style.padding = "0 8px"; }
          break;
        case "csv-orders": csv("trinket-orders.csv", [["Order", "Date", "Customer", "Phone", "Email", "Pieces", "Subtotal", "Discount", "Code", "Shipping", "Total", "Profit", "Method", "Payment", "Status", "City", "PIN"]].concat(D.orders.map(function (o) {
          return [o.id, new Date(o.createdAt).toISOString(), o.customer.name, o.customer.phone, o.customer.email, o.lines.map(function (l) { return l.name + " x" + l.qty; }).join("; "), o.totals.subtotal, o.totals.discount, o.promoCode || "", o.totals.shipping, o.totals.total, C.orderProfit(o, D.costs), o.method, o.paymentStatus, o.status, (o.address || {}).city, (o.address || {}).pin]; }))); break;
        case "csv-pay": csv("trinket-payments-audit.csv", [["Payment", "Date", "Order", "Customer", "Method", "Amount", "Status", "Signature verified", "Gateway payment", "Gateway order", "Note"]].concat(D.payments.map(function (p) {
          return [p.id, new Date(p.createdAt).toISOString(), p.orderId, p.customer, p.method, p.amount, p.status, p.method === "cod" ? "n/a" : p.verified ? "yes" : "no", p.gatewayPayment, p.gatewayOrder, p._issue || p.note]; }))); break;
        case "clear-samples": await TK.clearSamples(); await TK.log("Cleared sample orders", ""); render(); break;
        case "reset-demo":
          if (t.dataset.sure) { await TK.resetDemo(); otp = null; render(); }
          else { t.dataset.sure = "1"; t.textContent = "Tap again to erase everything"; }
          break;
      }
    } catch (x) { toast(I("alert", 18) + "<span>" + esc(x.message) + "</span>", 5000); }
  });
  async function setStock(id, n) {
    var p = D.products.filter(function (x) { return x.id === id; })[0], before = p.stock;
    await TK.setStock(id, n); p.stock = n; await TK.log("Stock changed", p.name + ": " + before + " → " + n);
    var row = document.getElementById("st-" + id).closest("tr"); row.children[1].innerHTML = stockChip(n);
  }
  document.addEventListener("change", async function (e) {
    if (root.hidden) return;
    var t = e.target;
    try {
      if (t.id === "range") { V.range = +t.value; render(); }
      else if (t.id === "pfilter") { V.pFilter = t.value; render(); }
      else if (t.id === "ofilter") { V.oFilter = t.value; render(); }
      else if (t.dataset.aStock) { await setStock(t.dataset.aStock, Math.max(0, +t.value || 0)); }
      else if (t.dataset.aStatus) { await TK.setOrderStatus(t.dataset.aStatus, t.value); await TK.log("Order " + t.value, t.dataset.aStatus); toast("Order " + esc(t.dataset.aStatus) + " is now " + esc(t.value) + "."); render(); }
      else if (t.dataset.a === "toggle-active") { var p = D.products.filter(function (x) { return x.id === t.dataset.id; })[0]; await TK.saveProduct({ id: p.id, active: t.checked }); await TK.log(t.checked ? "Put on sale" : "Taken off sale", p.name); render(); }
      else if (t.dataset.a === "promo-flag") { var u = { code: t.dataset.code }; u[t.dataset.k] = t.checked; if (t.dataset.k === "auto") u.public = t.checked; await TK.savePromo(u); await TK.log("Promo " + t.dataset.code, (t.dataset.k === "auto" ? "automatic: " : "live: ") + (t.checked ? "yes" : "no")); }
    } catch (x) { toast(I("alert", 18) + "<span>" + esc(x.message) + "</span>", 5000); render(); }
  });
  var searchT;
  document.addEventListener("input", function (e) { if (e.target.id === "osearch") { clearTimeout(searchT); searchT = setTimeout(function () { V.oSearch = e.target.value; render().then(function () { var i = document.getElementById("osearch"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); }, 250); } });
  document.addEventListener("submit", async function (e) {
    if (root.hidden) return;
    var f = e.target.closest("[data-f]"); if (!f) return;
    e.preventDefault();
    var kind = f.dataset.f, fd = new FormData(f), d = Object.fromEntries(fd.entries());
    var err = f.querySelector(".err") || document.getElementById("p-err");
    var btns = document.querySelectorAll('button[form="' + f.id + '"], #' + (f.id || "x") + " button:not([type=button])");
    if (!f.id) btns = f.querySelectorAll("button:not([type=button])");
    btns.forEach(function (b) { b.disabled = true; });
    try {
      if (kind === "gate-signin") {
        if (!TK.isOwnerEmail(d.email)) throw new Error("This email isn't the owner's. The owner studio is locked to one account.");
        await TK.signInEmail(d.email, d.pw);
        if (!TK.user || !TK.user.isOwner) { await TK.signOut(); throw new Error("This account isn't the owner's."); }
        await TK.log("Owner signed in", ""); V.view = "dashboard"; render();
      } else if (kind === "gate-setup") {
        if (d.pw !== d.pw2) throw new Error("The two passwords don't match.");
        await TK.ownerSetup(d.email, d.pw); gateMode = "signin";
        await TK.log("Owner password set", ""); V.view = "dashboard"; render();
      } else if (kind === "product") {
        if (photoBusy) throw new Error("Wait a moment, your photos are still being prepared.");
        keepForm();
        var p = { id: draft.id, name: d.name.trim(), category: d.category, price: Math.round(+d.price), mrp: +d.mrp > +d.price ? Math.round(+d.mrp) : null, stock: Math.max(0, Math.round(+d.stock)),
          cost: d.cost === "" ? null : Math.round(+d.cost), material: d.material.trim(), description: d.description.trim(), active: !!f.active.checked, featured: !!f.featured.checked, images: draft.photosMissing ? undefined : (draft.images || []), art: draft.art || null };
        if (p.images === undefined) delete p.images;
        if (!p.id) delete p.id;
        if (!(p.price > 0)) throw new Error("Enter a selling price above zero.");
        var nid = await TK.saveProduct(p);
        await TK.log(draft.id ? "Edited piece" : "Added piece", p.name + " · " + inr(p.price) + " · stock " + p.stock);
        closeSheet("editor"); toast(I("check", 18) + "<span>" + esc(p.name) + (draft.id ? " saved." : " is now in the shop.") + "</span>"); draft = null; V.view = "products"; render();
      } else if (kind === "promo") {
        var code = C.norm(d.code);
        if (!code) throw new Error("Enter a code using letters and numbers.");
        if (!d.orig && D.promos.some(function (x) { return x.code === code; })) throw new Error(code + " already exists. Edit it instead.");
        var pr = { code: code, type: d.type, value: +d.value, maxDiscount: +d.maxDiscount || 0, minOrder: +d.minOrder || 0, categories: fd.getAll("cat"),
          starts: d.starts ? new Date(d.starts + "T00:00:00").getTime() : null, ends: d.ends ? new Date(d.ends + "T23:59:59").getTime() : null,
          maxUses: +d.maxUses || 0, note: d.note.trim(), auto: !!f.auto.checked, public: !!f.auto.checked, active: !!f.active.checked };
        if (pr.type === "percent" && pr.value > 90) throw new Error("Percent off can't be more than 90%.");
        await TK.savePromo(pr); await TK.log(d.orig ? "Edited promo" : "Created promo", code + " · " + promoDesc(pr));
        closeSheet("promo"); toast(I("ticket", 18) + "<span><b class=\"mono\">" + code + "</b> saved.</span>"); render();
      } else if (kind === "announce") {
        await TK.saveSettings({ announcement: d.announcement.trim() }); await TK.log("Bag message", d.announcement.trim() || "(removed)");
        toast(I("check", 18) + "<span>Bag message published.</span>"); render();
      } else if (kind === "settings") {
        var s = { whatsapp: "", email: d.email.trim(), bizAddress: String(d.bizAddress || "").trim().slice(0, 300), gstin: String(d.gstin || "").trim().toUpperCase().slice(0, 15), shipFee: +d.shipFee || 0, freeShipAbove: +d.freeShipAbove || 0, codMin: +d.codMin || 0, instagram: String(d.instagram || "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[?#].*$/, "").replace(/\/.*$/, ""), upiId: d.upiId.trim(), upiName: d.upiName.trim(), skin: d.skin || "aurora", font: d.font || "luxe" };
        await TK.saveSettings(s); await TK.log("Settings saved", "Shipping " + inr(s.shipFee) + ", free from " + inr(s.freeShipAbove) + ", COD from " + inr(s.codMin));
        document.documentElement.dataset.skin = s.skin; document.documentElement.dataset.font = s.font; toast(I("check", 18) + "<span>Settings saved.</span>"); render();
      }
    } catch (x) {
      if (err) err.textContent = x.message; else toast(I("alert", 18) + "<span>" + esc(x.message) + "</span>", 5000);
    }
    btns.forEach(function (b) { b.disabled = false; });
  });

  TK.on("auth", function () { render(); });
  TK.on("external", function () { if (!Object.keys(sheets).length) render(); });
  window.addEventListener("focus", function () { if (TK.mode === "demo" && !Object.keys(sheets).length) render(); });
  TK.ready.then(render);
})();
