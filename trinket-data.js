/* Trinket data layer. One API, two engines:
   - demo: everything in this browser's localStorage (no setup, nothing charged)
   - live: Firebase Auth + Firestore + Storage, with checkout handled by the
           Netlify function so prices, stock and payments are checked on the server. */
(function () {
  var CFG = window.TRINKET_CONFIG || {};
  var C = window.TrinketCalc;
  var listeners = {};
  var TK = {
    mode: CFG.firebase ? "live" : "demo",
    cfg: CFG,
    user: null,
    on: function (ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    emit: function (ev, data) { (listeners[ev] || []).forEach(function (f) { try { f(data); } catch (e) { console.error(e); } }); }
  };
  window.TK = TK;

  TK.normPhone = function (raw) {
    var d = String(raw || "").replace(/[^\d+]/g, "");
    if (d.indexOf("+") === 0) return "+" + d.slice(1).replace(/\D/g, "");
    d = d.replace(/\D/g, "");
    if (d.length === 10) return "+91" + d;
    if (d.length === 12 && d.indexOf("91") === 0) return "+" + d;
    return d ? "+" + d : "";
  };
  TK.prettyPhone = function (p) {
    p = TK.normPhone(p);
    var m = /^\+91(\d{5})(\d{5})$/.exec(p);
    return m ? "+91 " + m[1] + " " + m[2] : p;
  };
  // The owner studio keeps its own sign-in, separate from shopping in the same browser.
  var OWNER_PAGE = !!document.getElementById("admin") && !document.getElementById("shop");
  var SESS = OWNER_PAGE ? "ownerSession" : "session";
  TK.isOwnerPhone = function (p) { return !!p && TK.normPhone(p) === TK.normPhone(CFG.ownerPhone); };
  TK.isOwnerEmail = function (e) { return !!e && String(e).trim().toLowerCase() === String(CFG.ownerEmail || "").trim().toLowerCase(); };
  TK.uid = function (prefix) { return (prefix || "") + Date.now().toString(36).toUpperCase().slice(-5) + Math.random().toString(36).slice(2, 6).toUpperCase(); };

  // ---------- Photos ----------
  // Phone photos are turned into sharp, small JPEGs before they are stored in the free database.
  var HEIC_LIB = "https://cdnjs.cloudflare.com/ajax/libs/heic2any/0.0.4/heic2any.min.js";
  function isHeic(file) { return /heic|heif/i.test(file.type || "") || /\.(heic|heif)$/i.test(file.name || ""); }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (document.querySelector('script[src="' + src + '"]')) return res();
      var sc = document.createElement("script"); sc.src = src; sc.onload = res; sc.onerror = function () { rej(new Error("Couldn't load the photo converter. Check your internet and try again.")); };
      document.head.appendChild(sc);
    });
  }
  function decodeBlob(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { resolve({ img: im, done: function () { URL.revokeObjectURL(url); } }); };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error("decode")); };
      im.src = url;
    });
  }
  TK.decodePhoto = async function (file) {
    var okType = /^image\//.test(file.type || "") || /\.(jpe?g|png|webp|gif|heic|heif|avif)$/i.test(file.name || "");
    if (!okType) throw new Error((file.name || "That file") + " isn't a photo. Choose a JPG, PNG or iPhone photo.");
    try { return await decodeBlob(file); }
    catch (e) {
      if (!isHeic(file)) throw new Error((file.name || "That photo") + " couldn't be opened. Try saving it as a JPG first, or take a screenshot of it.");
      await loadScript(HEIC_LIB);
      var jpg = await window.heic2any({ blob: file, toType: "image/jpeg", quality: 0.92 });
      return decodeBlob(Array.isArray(jpg) ? jpg[0] : jpg);
    }
  };
  // Draw an image (optionally rotated / cropped) to a canvas of at most maxPx pixels.
  function draw(img, o) {
    o = o || {};
    var rot = ((o.rotate || 0) % 360 + 360) % 360, sw = img.naturalWidth || img.width, sh = img.naturalHeight || img.height;
    var sx = 0, sy = 0;
    if (o.aspect) { // centre-crop to width/height = aspect
      if (sw / sh > o.aspect) { var nw = Math.round(sh * o.aspect); sx = Math.round((sw - nw) / 2); sw = nw; }
      else { var nh = Math.round(sw / o.aspect); sy = Math.round((sh - nh) / 2); sh = nh; }
    }
    var s = Math.min(1, Math.sqrt((o.maxPx || 1.4e6) / (sw * sh)), (o.maxEdge || 1800) / Math.max(sw, sh));
    var w = Math.max(1, Math.round(sw * s)), h = Math.max(1, Math.round(sh * s));
    var side = rot % 180 !== 0;
    var c = document.createElement("canvas"); c.width = side ? h : w; c.height = side ? w : h;
    var g = c.getContext("2d"); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.translate(c.width / 2, c.height / 2); g.rotate(rot * Math.PI / 180);
    g.drawImage(img, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
    return c;
  }
  function toJpeg(c, q) { return new Promise(function (r) { c.toBlob(function (b) { r(b); }, "image/jpeg", q); }); }
  // Re-encode until it fits: first lower quality a little, then size.
  async function fit(img, o, budget) {
    var steps = [[1, .86], [1, .8], [1, .74], [.75, .8], [.75, .72], [.55, .74], [.4, .7]], b;
    for (var i = 0; i < steps.length; i++) {
      var c = draw(img, Object.assign({}, o, { maxPx: (o.maxPx || 1.4e6) * steps[i][0] }));
      b = await toJpeg(c, steps[i][1]);
      if (b.size <= budget) break;
    }
    return blobToDataURL(b);
  }
  // A shop photo: up to ~1.4 megapixels, at most 175 KB, so 4 photos fit in one free-database record.
  TK.fileToPhoto = async function (file) {
    var d = await TK.decodePhoto(file);
    try { return await fit(d.img, { maxPx: 1.4e6, maxEdge: 1800 }, 175000); } finally { d.done(); }
  };
  TK.compressImage = function (file) { return TK.fileToPhoto(file); };
  // Turn a stored photo by 90 degrees.
  TK.rotatePhoto = async function (dataUrl, deg) {
    var im = await new Promise(function (r, j) { var i = new Image(); i.onload = function () { r(i); }; i.onerror = j; i.src = dataUrl; });
    return fit(im, { rotate: deg || 90, maxPx: 1.4e6, maxEdge: 1800 }, 175000);
  };
  // The shop-grid picture: cropped to the card's 4:5 shape, sharp on phones, about 50 KB.
  TK.makeThumb = function (dataUrl) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () { fit(im, { aspect: 4 / 5, maxPx: 640 * 800, maxEdge: 800 }, 70000).then(resolve, function () { resolve(""); }); };
      im.onerror = function () { resolve(""); };
      im.src = dataUrl;
    });
  };
  function blobToDataURL(b) {
    return new Promise(function (r) { var f = new FileReader(); f.onload = function () { r(f.result); }; f.readAsDataURL(b); });
  }
  async function sha256(text) {
    try {
      var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf)).map(function (x) { return x.toString(16).padStart(2, "0"); }).join("");
    } catch (e) {
      var h = 0; for (var i = 0; i < text.length; i++) { h = (h * 31 + text.charCodeAt(i)) | 0; } return "x" + h;
    }
  }

  /* ================================================================
     DEMO ENGINE
     ================================================================ */
  function demoEngine() {
    var KEY = "trinket.demo.v6", mem = null;
    // Another tab of this site changed the data (for example an order placed in the shop
    // while the owner studio is open): drop the cached copy and tell the pages to redraw.
    window.addEventListener("storage", function (e) {
      if (e.key !== KEY) return;
      mem = null;
      var d = load(); var u = d[SESS] && d.users.filter(function (x) { return x.uid === d[SESS]; })[0];
      TK.user = userOut(u);
      TK.emit("external");
    });
    function load() {
      if (mem) return mem;
      try { mem = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { mem = null; }
      if (!mem) { mem = seed(); save(); }
      return mem;
    }
    function save() {
      try { localStorage.setItem(KEY, JSON.stringify(mem)); }
      catch (e) { TK.emit("warn", "This browser's storage is full. Remove a few large photos, or go live to store photos in the cloud."); }
      TK.emit("change");
    }
    var DAY = 86400000;
    function seed() {
      var now = Date.now();
      var P = [
        ["Monsoon Drop Earrings", "earrings", 1450, 1890, 640, 14, { gem: "#8E1F3F", metal: "gold", variant: 0 }, "Garnet-red glass drops on a gold-plated brass hook. Light enough to wear all day.", "Gold-plated brass, glass stone"],
        ["Halo Hoops", "earrings", 1190, 0, 520, 22, { gem: "#2D4F9E", metal: "silver", variant: 1 }, "Polished silver hoops with a single sapphire-blue stone that sways at the base.", "925 silver, cubic zirconia"],
        ["Petal Studs", "earrings", 690, 890, 260, 3, { gem: "#D2648A", metal: "rose", variant: 2 }, "Small rose-pink studs in a dotted rose-gold frame, sized for everyday wear.", "Rose-gold plated silver"],
        ["Leaf Light Drops", "earrings", 1690, 0, 760, 0, { gem: "#1F7A5A", metal: "gold", variant: 0 }, "Deep emerald-green drops that catch the light when you turn your head.", "Gold-plated brass, glass stone"],
        ["Promise Solitaire", "rings", 2490, 2990, 1180, 9, { gem: "#CFE4F2", metal: "silver", variant: 0 }, "A single clear stone raised in a six-claw setting on a slim silver band.", "925 silver, cubic zirconia"],
        ["Garnet Trio Ring", "rings", 1890, 0, 820, 6, { gem: "#9B1C3A", metal: "gold", variant: 1 }, "Three garnet-red stones, the centre one largest, on a gold-plated band.", "Gold-plated silver, garnet glass"],
        ["Lilac Eternity Band", "rings", 1290, 1590, 540, 18, { gem: "#B48AD8", metal: "rose", variant: 2 }, "Five lilac stones set flush across a wide rose-gold band.", "Rose-gold plated brass"],
        ["Emerald Signet", "rings", 2190, 0, 980, 2, { gem: "#167055", metal: "gold", variant: 0 }, "A bold emerald-green stone on a heavier gold-plated band.", "Gold-plated silver"],
        ["Raindrop Pendant", "necklaces", 1590, 1990, 690, 11, { gem: "#5DB3CA", metal: "silver", variant: 0 }, "An aquamarine-blue teardrop on a fine 18-inch silver chain.", "925 silver, glass stone"],
        ["Five Stone Collar", "necklaces", 3990, 4790, 1820, 4, { gem: "#B2213F", metal: "gold", variant: 1 }, "Five graduated ruby-red stones on a short gold-plated chain. Made for weddings and evenings.", "Gold-plated brass, ruby glass"],
        ["Moon Circle Pendant", "necklaces", 1390, 0, 600, 25, { gem: "#E7DCCB", metal: "rose", variant: 2 }, "A pearl-toned stone floating inside an open rose-gold circle.", "Rose-gold plated silver, shell pearl"],
        ["Kundan Teardrop", "necklaces", 4990, 5990, 2300, 1, { gem: "#1C6B4E", metal: "gold", variant: 0 }, "A large emerald teardrop with a hand-set gold bail. One of a kind this season.", "Gold-plated brass, kundan stone"],
        ["Pearl Line Bracelet", "bracelets", 990, 1290, 410, 30, { gem: "#EFE7DC", metal: "silver", variant: 0 }, "Nine shell pearls spaced along a fine silver chain with an extender.", "925 silver, shell pearl"],
        ["Tennis Bracelet", "bracelets", 2790, 3290, 1290, 7, { gem: "#DCE8F4", metal: "silver", variant: 1 }, "A continuous line of clear stones with a hidden box clasp.", "Rhodium-plated brass, cubic zirconia"],
        ["Garnet Statement Cuff", "bracelets", 2290, 0, 1020, 0, { gem: "#8A1C38", metal: "gold", variant: 2 }, "A wide open cuff with one garnet-red stone at the centre.", "Gold-plated brass"],
        ["Amethyst Charm Bangle", "bracelets", 1490, 1790, 650, 12, { gem: "#8A58B3", metal: "rose", variant: 0 }, "A slim rose-gold bangle with amethyst-purple charms all the way round.", "Rose-gold plated brass"]
      ];
      var products = [], costs = {};
      P.forEach(function (r, i) {
        var id = "P" + (101 + i);
        products.push({ id: id, name: r[0], category: r[1], price: r[2], mrp: r[3] || null, stock: r[5], art: r[6],
          images: [], description: r[7], material: r[8], active: true, featured: i % 4 === 0,
          views: 140 + ((i * 397) % 2300), createdAt: now - (20 - i) * DAY });
        costs[id] = r[4];
      });
      var promos = [
        { code: "RINGWEEK", type: "percent", value: 20, maxDiscount: 0, minOrder: 0, categories: ["rings"], auto: true, public: true, active: true, used: 8, maxUses: 0, note: "Ring Week: 20% off all rings", ends: now + 9 * DAY },
        { code: "EARRINGEDIT", type: "percent", value: 15, maxDiscount: 0, minOrder: 0, categories: ["earrings"], auto: true, public: true, active: true, used: 5, maxUses: 0, note: "Earring Edit: 15% off earrings", ends: now + 14 * DAY },
        { code: "SHEELA10", type: "percent", value: 10, maxDiscount: 500, minOrder: 0, categories: [], public: false, active: true, used: 31, maxUses: 0, note: "10% off everything, up to ₹500", ends: now + 30 * DAY },
        { code: "FIRSTSPARKLE", type: "flat", value: 150, minOrder: 999, categories: [], public: false, active: true, used: 12, maxUses: 200, note: "₹150 off a first order over ₹999" },
        { code: "VIP300", type: "flat", value: 300, minOrder: 2000, categories: [], public: false, active: true, used: 2, maxUses: 50, note: "Private code for repeat customers" }
      ];
      var names = [["Ananya Rao", "ananya.r@example.com", "+919812300011"], ["Meera Pillai", "meera.p@example.com", "+919812300012"], ["Divya Thomas", "divya.t@example.com", "+919812300013"],
        ["Kavya Iyer", "kavya.i@example.com", "+919812300014"], ["Riya Joseph", "riya.j@example.com", "+919812300015"], ["Sana Khan", "sana.k@example.com", "+919812300016"],
        ["Priya Nair", "priya.n@example.com", "+919812300017"], ["Lekha Menon", "lekha.m@example.com", "+919812300018"]];
      var users = names.map(function (n, i) { return { uid: "U" + (501 + i), name: n[0], email: n[1], phone: n[2], createdAt: now - (25 - i * 2) * DAY, sample: true }; });
      var orders = [], payments = [], methods = ["upi", "card", "upi", "cod", "upi", "card"];
      for (var k = 0; k < 26; k++) {
        var u = users[(k * 3) % users.length];
        var a = products[(k * 5) % products.length], b = products[(k * 7 + 3) % products.length];
        var lines = [{ id: a.id, name: a.name, category: a.category, price: a.price, qty: 1 }];
        if (k % 3 === 0) lines.push({ id: b.id, name: b.name, category: b.category, price: b.price, qty: 1 });
        var promo = k % 4 === 0 ? promos[2] : null;
        var t = C.totals(lines, promo, {}, now, []);
        var method = methods[k % methods.length];
        if (method === "cod" && !t.codAllowed) method = "upi";
        var age = Math.floor(k * 0.75), at = now - age * DAY - ((k * 7919) % 36000) * 1000;
        var status = age > 6 ? "delivered" : age > 3 ? "shipped" : age > 1 ? "packed" : "placed";
        var id = "TK" + (24100 + k);
        orders.push({ id: id, uid: u.uid, customer: { name: u.name, email: u.email, phone: u.phone },
          address: { line: (12 + k) + ", Rose Street", city: ["Kochi", "Chennai", "Bengaluru", "Mumbai"][k % 4], pin: "6820" + (10 + k), phone: u.phone },
          lines: lines, totals: t, promoCode: t.promoCode, method: method,
          paymentStatus: method === "cod" ? (status === "delivered" ? "cod_collected" : "cod_due") : "paid",
          status: status, createdAt: at, sample: true, history: [{ status: "placed", at: at }] });
        if (method !== "cod") {
          payments.push({ id: "PAY" + (8800 + k), orderId: id, method: method, amount: t.total, status: "captured", verified: true,
            gatewayOrder: "order_demo" + (k + 100), gatewayPayment: "pay_demo" + (k + 300), createdAt: at + 60000, customer: u.name, sample: true });
        } else if (status === "delivered") {
          payments.push({ id: "PAY" + (8800 + k), orderId: id, method: "cod", amount: t.total, status: "cod_collected", verified: true, createdAt: at + 5 * DAY, customer: u.name, sample: true });
        }
        if (k === 4 || k === 15) {
          payments.push({ id: "PAY" + (9900 + k), orderId: id, method: "card", amount: t.total, status: "failed", verified: false,
            gatewayOrder: "order_demo" + (k + 100), note: "Card declined by bank, customer retried with UPI", createdAt: at, customer: u.name, sample: true });
        }
      }
      return {
        // Production start: no sample pieces, promos, orders, customers or payments.
        products: [], costs: {}, promos: [], users: [], orders: [], payments: [],
        settings: { storeName: "Trinket", skin: "aurora", font: "luxe", instagram: "", whatsapp: "", email: "",
          shipFee: 99, freeShipAbove: 1499, codMin: 1000, announcement: "Free shipping on orders above ₹1,499 · Cash on delivery from ₹1,000" },
        audit: [],
        accounts: {}, session: null
      };
    }

    function userOut(u) { return u ? { uid: u.uid, name: u.name, email: u.email || "", phone: u.phone || "", isOwner: TK.isOwnerEmail(u.email) } : null; }
    function setSession(u) { var d = load(); d[SESS] = u ? u.uid : null; save(); TK.user = userOut(u); TK.emit("auth", TK.user); }
    function findUser(pred) { return load().users.filter(pred)[0]; }
    var pendingOtp = null;

    var E = {
      init: async function () { var d = load(); var u = d[SESS] && findUser(function (x) { return x.uid === d[SESS]; }); TK.user = userOut(u); TK.emit("auth", TK.user); },
      signInEmail: async function (email, pw) {
        email = String(email || "").trim().toLowerCase();
        var acc = load().accounts[email];
        if (!acc) throw new Error("No account uses " + email + ". Create one instead.");
        if (acc.hash !== await sha256(email + "|" + pw)) throw new Error("That password doesn't match. Try again or reset it.");
        setSession(findUser(function (x) { return x.uid === acc.uid; }));
      },
      signUpEmail: async function (name, email, pw) {
        email = String(email || "").trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Enter a valid email address.");
        if (String(pw).length < 8) throw new Error("Use at least 8 characters for the password.");
        var d = load();
        if (d.accounts[email]) throw new Error("An account already uses " + email + ". Sign in instead.");
        var u = { uid: TK.uid("U"), name: name || email.split("@")[0], email: email, phone: "", createdAt: Date.now() };
        d.users.push(u); d.accounts[email] = { uid: u.uid, hash: await sha256(email + "|" + pw) };
        setSession(u);
      },
      resetPassword: async function (email) {
        if (!load().accounts[String(email).trim().toLowerCase()]) throw new Error("No account uses that email.");
        return "Demo: in the live shop a reset link is emailed. Here, just create a new demo account.";
      },
      startPhone: async function (phone) {
        phone = TK.normPhone(phone);
        if (!/^\+\d{11,14}$/.test(phone)) throw new Error("Enter a 10-digit mobile number.");
        var code = String(Math.floor(100000 + Math.random() * 900000));
        pendingOtp = { phone: phone, code: code, at: Date.now() };
        return {
          demoCode: code, phone: phone,
          confirm: async function (entered) {
            if (!pendingOtp || Date.now() - pendingOtp.at > 5 * 60000) throw new Error("This code has expired. Send a new one.");
            if (String(entered).trim() !== pendingOtp.code) throw new Error("That code is wrong. Check the SMS and try again.");
            var u = findUser(function (x) { return x.phone === phone; });
            if (!u) { u = { uid: TK.uid("U"), name: "", email: "", phone: phone, createdAt: Date.now() }; load().users.push(u); }
            pendingOtp = null; setSession(u); return TK.user;
          }
        };
      },
      signOut: async function () { setSession(null); },
      updateProfile: async function (p) {
        var u = findUser(function (x) { return x.uid === TK.user.uid; });
        if (p.name != null) u.name = p.name;
        if (p.email != null && !u.email) u.email = p.email;
        setSession(u);
      },
      products: async function () { return load().products.slice(); },
      saveProduct: async function (p) {
        var d = load(), cost = p.cost; delete p.cost;
        if (!p.id) { p.id = TK.uid("P"); p.views = 0; p.createdAt = Date.now(); d.products.unshift(p); }
        else { var i = d.products.findIndex(function (x) { return x.id === p.id; }); d.products[i] = Object.assign(d.products[i], p); }
        if (cost != null) d.costs[p.id] = Number(cost) || 0;
        save(); return p.id;
      },
      deleteProduct: async function (id) { var d = load(); d.products = d.products.filter(function (x) { return x.id !== id; }); delete d.costs[id]; save(); },
      uploadImage: async function (file) { return TK.fileToPhoto(file); },
      photos: async function (id) { var p = load().products.filter(function (x) { return x.id === id; })[0]; return p ? (p.images || []) : []; },
      refreshCovers: async function (progress) { var l = load().products.filter(function (p) { return (p.images || []).length; }); if (progress) progress(l.length, l.length); return l.length; },
      ownerSetup: async function (email, pw) {
        if (!TK.isOwnerEmail(email)) throw new Error("Only the owner's email can open this studio.");
        var d = load(), key = String(email).trim().toLowerCase();
        if (d.accounts[key]) return E.signInEmail(email, pw);
        if (String(pw).length < 8) throw new Error("Use at least 8 characters for the password.");
        var u = { uid: TK.uid("U"), name: "Owner", email: key, phone: "", createdAt: Date.now() };
        d.users.push(u); d.accounts[key] = { uid: u.uid, hash: await sha256(key + "|" + pw) }; setSession(u);
      },
      hasAccount: async function (email) { return !!load().accounts[String(email).trim().toLowerCase()]; },
      costs: async function () { return Object.assign({}, load().costs); },
      bumpView: async function (id) { var p = load().products.filter(function (x) { return x.id === id; })[0]; if (p) { p.views = (p.views || 0) + 1; save(); } },
      setStock: async function (id, n) { var p = load().products.filter(function (x) { return x.id === id; })[0]; p.stock = Math.max(0, n | 0); save(); },
      publicPromos: async function () { var now = Date.now(); return load().promos.filter(function (p) { return p.public && p.active !== false && (!p.ends || p.ends > now); }); },
      promos: async function () { return load().promos.slice(); },
      savePromo: async function (p) { var d = load(), i = d.promos.findIndex(function (x) { return x.code === p.code; }); if (i >= 0) d.promos[i] = Object.assign(d.promos[i], p); else d.promos.unshift(Object.assign({ used: 0 }, p)); save(); },
      deletePromo: async function (code) { var d = load(); d.promos = d.promos.filter(function (x) { return x.code !== code; }); save(); },
      settings: async function () { return Object.assign({}, load().settings); },
      saveSettings: async function (s) { var d = load(); d.settings = Object.assign(d.settings, s); save(); },
      quote: async function (cart, code) {
        var d = load(), lines = priced(cart, d.products);
        var promo = code ? d.promos.filter(function (p) { return p.code === C.norm(code); })[0] : null;
        var autos = d.promos.filter(function (p) { return p.auto && p.active !== false; });
        var t = C.totals(lines, code ? promo || null : null, d.settings, Date.now(), autos);
        if (code && !promo) t.promo = { ok: false, reason: "That code doesn't exist." };
        return { lines: lines, totals: t };
      },
      placeOrder: async function (o, ui) {
        var d = load(), q = await E.quote(o.cart, o.promoCode);
        q.lines.forEach(function (l) {
          var p = d.products.filter(function (x) { return x.id === l.id; })[0];
          if (!p || p.active === false) throw new Error(l.name + " is no longer available.");
          if (p.stock < l.qty) throw new Error(p.stock ? "Only " + p.stock + " left of " + p.name + "." : p.name + " just sold out.");
        });
        if (o.method === "cod" && !q.totals.codAllowed) throw new Error("Cash on delivery starts at " + C.inr(q.totals.codMin) + ".");
        if (o.method === "upi_direct" && !d.settings.upiId) throw new Error("UPI payments aren't set up yet. Please choose cash on delivery.");
        var order = { id: "TK" + (24200 + d.orders.length), uid: TK.user.uid, customer: { name: o.address.name, email: TK.user.email, phone: o.address.phone },
          address: o.address, lines: q.lines, totals: q.totals, promoCode: q.totals.promoCode, method: o.method,
          paymentStatus: o.method === "cod" ? "cod_due" : "pending", status: o.method === "cod" ? "placed" : "awaiting_payment", createdAt: Date.now(),
          history: [{ status: "placed", at: Date.now() }] };
        if (o.method === "upi_direct") {
          order.paymentStatus = "upi_pending"; order.status = "placed";
          order.payTo = { upiId: d.settings.upiId, name: d.settings.upiName || "Trinket" };
        } else if (o.method !== "cod") {
          var gw = "order_demo" + Date.now().toString(36);
          var r = await ui.demoGateway({ amount: q.totals.total, method: o.method, orderId: order.id });
          d.payments.unshift({ id: TK.uid("PAY"), orderId: order.id, method: r.method || o.method, amount: q.totals.total, status: r.ok ? "captured" : "failed",
            verified: !!r.ok, gatewayOrder: gw, gatewayPayment: r.ok ? "pay_demo" + Date.now().toString(36) : "", note: r.ok ? "" : r.reason || "Customer closed the payment window",
            createdAt: Date.now(), customer: o.address.name });
          if (!r.ok) { save(); throw new Error(r.reason || "Payment didn't go through. Nothing was charged. You can try again."); }
          order.paymentStatus = "paid"; order.status = "placed";
        }
        q.lines.forEach(function (l) { var p = d.products.filter(function (x) { return x.id === l.id; })[0]; p.stock -= l.qty; });
        if (order.promoCode) { var pr = d.promos.filter(function (p) { return p.code === order.promoCode; })[0]; if (pr) pr.used = (pr.used || 0) + 1; }
        d.orders.unshift(order); save();
        return order;
      },
      submitUtr: async function (orderId, utr) {
        utr = String(utr || "").replace(/\s/g, "");
        if (!/^\d{12}$/.test(utr)) throw new Error("The UPI transaction ID (UTR) is the 12-digit number in your UPI app's payment details.");
        var d = load(), o = d.orders.filter(function (x) { return x.id === orderId; })[0];
        if (!o || !TK.user || o.uid !== TK.user.uid) throw new Error("Order not found.");
        if (d.payments.some(function (p) { return p.utr === utr && p.orderId !== orderId; })) throw new Error("That transaction ID was already used for another order.");
        if (o.paymentStatus !== "upi_pending" && o.paymentStatus !== "upi_verify") throw new Error("This order doesn't need a UPI payment.");
        o.paymentStatus = "upi_verify"; o.utr = utr;
        d.payments = d.payments.filter(function (p) { return !(p.orderId === orderId && p.status === "pending_verification"); });
        d.payments.unshift({ id: "UPI-" + utr, orderId: orderId, method: "upi", amount: o.totals.total, utr: utr, status: "pending_verification", verified: false, createdAt: Date.now(), customer: o.customer.name });
        save(); return o;
      },
      markUpi: async function (orderId, result) {
        var d = load(), o = d.orders.filter(function (x) { return x.id === orderId; })[0];
        var pay = d.payments.filter(function (p) { return p.orderId === orderId && p.method === "upi" && p.utr === o.utr; })[0];
        if (result === "paid") { o.paymentStatus = "paid"; if (pay) { pay.status = "upi_received"; pay.verified = true; pay.verifiedAt = Date.now(); } }
        else if (result === "refunded") { o.paymentStatus = "refunded"; if (pay) { pay.status = "refunded"; pay.refundedAt = Date.now(); } }
        else if (result === "not_received") { if (pay) { pay.status = "not_received"; pay.note = "Owner could not find this payment"; } o.paymentStatus = "not_received"; save(); if (o.status !== "cancelled") return E.setOrderStatus(orderId, "cancelled"); }
        save();
      },
      cancelOrder: async function (orderId, reason) {
        var d = load(), o = d.orders.filter(function (x) { return x.id === orderId; })[0];
        if (!o || !TK.user || o.uid !== TK.user.uid) throw new Error("Order not found.");
        if (["placed", "awaiting_payment"].indexOf(o.status) < 0) throw new Error(o.status === "cancelled" ? "This order is already cancelled." : "This order has already been packed, so it can't be cancelled here. Please contact us.");
        if (o.method === "cod" || o.method === "upi_direct" || o.paymentStatus === "paid") {
          o.lines.forEach(function (l) { var p = d.products.filter(function (x) { return x.id === l.id; })[0]; if (p) p.stock += l.qty; });
          if (o.promoCode) { var pr = d.promos.filter(function (x) { return x.code === o.promoCode; })[0]; if (pr && pr.used > 0) pr.used--; }
        }
        var moneyIn = o.paymentStatus === "paid" || o.paymentStatus === "upi_verify";
        d.payments.forEach(function (p) { if (p.orderId === orderId && o.utr && p.utr === o.utr) { p.status = "refund_due"; p.note = "Customer cancelled the order. Refund if the money arrived."; } });
        o.status = "cancelled"; o.cancelledBy = "customer"; o.cancelledAt = Date.now(); o.cancelReason = String(reason || "").slice(0, 200);
        o.paymentStatus = moneyIn ? "refund_due" : "not_charged";
        o.history = (o.history || []).concat([{ status: "cancelled", by: "customer", at: Date.now() }]);
        save(); return o;
      },
      editOrder: async function (orderId, cart) {
        var d = load(), o = d.orders.filter(function (x) { return x.id === orderId; })[0];
        if (!o || !TK.user || o.uid !== TK.user.uid) throw new Error("Order not found.");
        if (o.status !== "placed" || ["cod_due", "upi_pending"].indexOf(o.paymentStatus) < 0) throw new Error(o.paymentStatus === "upi_verify" || o.paymentStatus === "paid" ? "You've already paid for this order, so its pieces can't be changed. You can cancel it for a refund and place a new one." : "This order can't be changed any more.");
        if (!cart.length) throw new Error("Your order needs at least one piece. To remove everything, cancel the order.");
        var q = await E.quote(cart, o.promoCode || "");
        var oldQ = {}, newQ = {};
        o.lines.forEach(function (l) { oldQ[l.id] = (oldQ[l.id] || 0) + l.qty; });
        q.lines.forEach(function (l) { newQ[l.id] = (newQ[l.id] || 0) + l.qty; });
        q.lines.forEach(function (l) {
          var p = d.products.filter(function (x) { return x.id === l.id; })[0];
          if (!p || p.active === false) throw new Error(l.name + " is no longer available.");
          var avail = p.stock + (oldQ[l.id] || 0);
          if (avail < l.qty) throw new Error(avail ? "Only " + avail + " left of " + p.name + "." : p.name + " just sold out.");
        });
        if (o.method === "cod" && !q.totals.codAllowed) throw new Error("Cash on delivery needs an order of at least " + C.inr(q.totals.codMin) + ". Add " + C.inr(q.totals.codShort) + " more, or cancel this order and pay by UPI.");
        Object.keys(Object.assign({}, oldQ, newQ)).forEach(function (id) { var p = d.products.filter(function (x) { return x.id === id; })[0]; if (p) p.stock -= (newQ[id] || 0) - (oldQ[id] || 0); });
        delete q.totals.promo;
        o.lines = q.lines; o.totals = q.totals; o.promoCode = q.totals.promoCode; o.editedAt = Date.now();
        o.history = (o.history || []).concat([{ status: "edited", by: "customer", at: Date.now(), total: q.totals.total }]);
        save(); return o;
      },
      myOrders: async function () { return load().orders.filter(function (o) { return TK.user && o.uid === TK.user.uid; }); },
      orders: async function () { return load().orders.slice(); },
      setOrderStatus: async function (id, status) {
        var d = load(), o = d.orders.filter(function (x) { return x.id === id; })[0];
        o.status = status; o.history = (o.history || []).concat([{ status: status, at: Date.now() }]);
        if (status === "delivered" && o.method === "cod" && o.paymentStatus === "cod_due") {
          o.paymentStatus = "cod_collected";
          d.payments.unshift({ id: TK.uid("PAY"), orderId: o.id, method: "cod", amount: o.totals.total, status: "cod_collected", verified: true, createdAt: Date.now(), customer: o.customer.name });
        }
        if (status === "cancelled") o.lines.forEach(function (l) { var p = d.products.filter(function (x) { return x.id === l.id; })[0]; if (p) p.stock += l.qty; });
        save();
      },
      payments: async function () { return load().payments.slice(); },
      customers: async function () { return load().users.slice(); },
      audit: async function () { return load().audit.slice(); },
      log: async function (action, detail) { var d = load(); d.audit.unshift({ id: TK.uid("A"), action: action, detail: detail || "", at: Date.now(), by: TK.user ? (TK.user.email || TK.user.phone) : "" }); if (d.audit.length > 500) d.audit.length = 500; save(); },
      clearSamples: async function () { var d = load(); ["orders", "payments", "users"].forEach(function (k) { d[k] = d[k].filter(function (x) { return !x.sample; }); }); save(); },
      resetDemo: async function () { try { localStorage.removeItem(KEY); } catch (e) {} mem = null; load(); await E.init(); }
    };
    return E;
  }

  function priced(cart, products) {
    return cart.map(function (c) {
      var p = products.filter(function (x) { return x.id === c.id; })[0];
      return p ? { id: p.id, name: p.name, category: p.category, price: p.price, qty: Math.max(1, c.qty | 0) } : null;
    }).filter(Boolean);
  }

  /* ================================================================
     LIVE ENGINE (Firebase + Netlify function + Razorpay)
     ================================================================ */
  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (document.querySelector('script[src="' + src + '"]')) return res();
      var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = function () { rej(new Error("Couldn't load " + src)); };
      document.head.appendChild(s);
    });
  }
  function liveEngine() {
    var V = "10.14.1", fb, app, auth, db;
    function col(n) { return db.collection(n); }
    function all(snap) { return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); }
    async function api(body, needAuth) {
      var headers = { "Content-Type": "application/json" };
      if (needAuth) headers.Authorization = "Bearer " + (await auth.currentUser.getIdToken());
      var r = await fetch(CFG.checkoutEndpoint, { method: "POST", headers: headers, body: JSON.stringify(body) });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(j.error || "The checkout server didn't answer. Please try again.");
      return j;
    }
    function toUser(u) {
      return u ? { uid: u.uid, name: u.displayName || "", email: u.email || "", phone: u.phoneNumber || "", isOwner: TK.isOwnerEmail(u.email), emailVerified: u.emailVerified } : null;
    }
    var E = {
      init: async function () {
        await loadScript("https://www.gstatic.com/firebasejs/" + V + "/firebase-app-compat.js");
        await Promise.all(["auth", "firestore"].map(function (m) { return loadScript("https://www.gstatic.com/firebasejs/" + V + "/firebase-" + m + "-compat.js"); }));
        fb = window.firebase;
        app = OWNER_PAGE ? fb.initializeApp(CFG.firebase, "owner-studio") : fb.initializeApp(CFG.firebase);
        auth = app.auth(); db = app.firestore();
        await new Promise(function (resolve) {
          var first = true;
          auth.onAuthStateChanged(function (u) {
            TK.user = toUser(u);
            if (u) col("users").doc(u.uid).set({ name: u.displayName || "", email: u.email || "", phone: u.phoneNumber || "", lastSeen: Date.now() }, { merge: true }).catch(function () {});
            TK.emit("auth", TK.user);
            if (first) { first = false; resolve(); }
          });
        });
      },
      signInEmail: async function (email, pw) {
        try { await auth.signInWithEmailAndPassword(String(email).trim(), pw); }
        catch (e) { throw new Error(/wrong-password|invalid-credential|user-not-found/.test(e.code) ? "Email or password is wrong." : e.message); }
      },
      signUpEmail: async function (name, email, pw) {
        try {
          var c = await auth.createUserWithEmailAndPassword(String(email).trim(), pw);
          await c.user.updateProfile({ displayName: name });
          await c.user.sendEmailVerification().catch(function () {});
          await col("users").doc(c.user.uid).set({ name: name, email: c.user.email, phone: "", createdAt: Date.now() }, { merge: true });
          TK.user = toUser(auth.currentUser); TK.emit("auth", TK.user);
        } catch (e) { throw new Error(e.code === "auth/email-already-in-use" ? "An account already uses that email. Sign in instead." : e.code === "auth/weak-password" ? "Use at least 8 characters for the password." : e.message); }
      },
      resetPassword: async function (email) { await auth.sendPasswordResetEmail(String(email).trim()); return "We've emailed you a link to set a new password."; },
      startPhone: async function (phone, holderId) {
        phone = TK.normPhone(phone);
        if (!/^\+\d{11,14}$/.test(phone)) throw new Error("Enter a 10-digit mobile number.");
        if (E._verifier) { try { E._verifier.clear(); } catch (e) {} }
        var holder = document.getElementById(holderId); holder.innerHTML = "<div></div>";
        E._verifier = new fb.auth.RecaptchaVerifier(holder.firstChild, { size: "invisible" }, app);
        try {
          var res = await auth.signInWithPhoneNumber(phone, E._verifier);
          return { phone: phone, confirm: async function (code) {
            try { await res.confirm(String(code).trim()); return TK.user; }
            catch (e) { throw new Error(e.code === "auth/invalid-verification-code" ? "That code is wrong. Check the SMS and try again." : e.message); } } };
        } catch (e) { throw new Error(e.code === "auth/too-many-requests" ? "Too many tries from this device. Please wait a while." : e.message); }
      },
      signOut: async function () { await auth.signOut(); },
      updateProfile: async function (p) {
        if (p.name != null) await auth.currentUser.updateProfile({ displayName: p.name });
        await col("users").doc(auth.currentUser.uid).set(p, { merge: true });
        TK.user = toUser(auth.currentUser); TK.emit("auth", TK.user);
      },
      products: async function () { return all(await col("products").get()); },
      saveProduct: async function (p) {
        var cost = p.cost; delete p.cost;
        var ref = p.id ? col("products").doc(p.id) : col("products").doc();
        var data = Object.assign({}, p); delete data.id;
        if (!p.id) { data.views = 0; data.createdAt = Date.now(); }
        if (Array.isArray(p.images)) {
          // Full photos live in photos/{id}; the piece keeps one small cover for the shop grid.
          await col("photos").doc(ref.id).set({ list: p.images.slice(0, 4), updatedAt: Date.now() });
          data.cover = p.images[0] ? await TK.makeThumb(p.images[0]) : "";
          data.photoCount = Math.min(4, p.images.length);
          data.images = [];
        }
        await ref.set(data, { merge: true });
        if (cost != null) await col("costs").doc(ref.id).set({ cost: Number(cost) || 0 });
        TK.emit("change"); return ref.id;
      },
      deleteProduct: async function (id) { await col("products").doc(id).delete(); await col("costs").doc(id).delete().catch(function () {}); await col("photos").doc(id).delete().catch(function () {}); TK.emit("change"); },
      uploadImage: async function (file) { return TK.fileToPhoto(file); },
      photos: async function (id) { var d = await col("photos").doc(id).get(); return d.exists ? (d.data().list || []) : []; },
      // Rebuild every piece's shop-grid picture from its stored photos (sharper covers).
      refreshCovers: async function (progress) {
        var prods = all(await col("products").get()).filter(function (p) { return p.photoCount; }), n = 0;
        for (var i = 0; i < prods.length; i++) {
          var d = await col("photos").doc(prods[i].id).get(), list = d.exists ? (d.data().list || []) : [];
          if (list[0]) { var cv = await TK.makeThumb(list[0]); if (cv) { await col("products").doc(prods[i].id).update({ cover: cv }); n++; } }
          if (progress) progress(i + 1, prods.length);
        }
        TK.emit("change"); return n;
      },
      ownerSetup: async function (email, pw) { return E.signInEmail(email, pw); },
      hasAccount: async function () { return true; },
      costs: async function () { var m = {}; (await col("costs").get()).docs.forEach(function (d) { m[d.id] = d.data().cost; }); return m; },
      bumpView: async function (id) { await col("products").doc(id).update({ views: fb.firestore.FieldValue.increment(1) }).catch(function () {}); },
      setStock: async function (id, n) { await col("products").doc(id).update({ stock: Math.max(0, n | 0) }); TK.emit("change"); },
      publicPromos: async function () { var now = Date.now(); return all(await col("promos").where("public", "==", true).get()).filter(function (p) { return p.active !== false && (!p.ends || p.ends > now); }); },
      promos: async function () { return all(await col("promos").get()).map(function (p) { p.code = p.code || p.id; return p; }); },
      savePromo: async function (p) { await col("promos").doc(p.code).set(p, { merge: true }); TK.emit("change"); },
      deletePromo: async function (code) { await col("promos").doc(code).delete(); TK.emit("change"); },
      settings: async function () { var d = await col("settings").doc("store").get(); return Object.assign({}, C.DEFAULTS, { storeName: "Trinket" }, d.exists ? d.data() : {}); },
      saveSettings: async function (s) { await col("settings").doc("store").set(s, { merge: true }); TK.emit("change"); },
      quote: async function (cart, code) { return api({ action: "quote", cart: cart, promoCode: code || "" }); },
      placeOrder: async function (o) {
        var r = await api({ action: "create", cart: o.cart, promoCode: o.promoCode || "", address: o.address, method: o.method }, true);
        if (o.method === "cod" || o.method === "upi_direct") return r.order;
        await loadScript("https://checkout.razorpay.com/v1/checkout.js");
        var paid = await new Promise(function (resolve, reject) {
          var rz = new window.Razorpay({
            key: r.keyId, order_id: r.razorpayOrderId, amount: r.amount, currency: "INR",
            name: "Trinket", description: "Order " + r.order.id + " · designed by Sheela Daniel",
            prefill: { name: o.address.name, email: TK.user.email || "", contact: o.address.phone },
            theme: { color: "#7B1E3E" },
            config: { display: { blocks: { pay: { name: "Card or UPI", instruments: [{ method: "upi" }, { method: "card" }] } }, sequence: ["block.pay"], preferences: { show_default_blocks: false } } },
            handler: function (resp) { resolve(resp); },
            modal: { ondismiss: function () { reject(new Error("Payment window closed. Nothing was charged. Your bag is still here.")); } }
          });
          rz.on("payment.failed", function (resp) { reject(new Error((resp.error && resp.error.description) || "Payment failed. Nothing was charged.")); });
          rz.open();
        });
        var v = await api({ action: "verify", orderId: r.order.id, razorpay_order_id: paid.razorpay_order_id, razorpay_payment_id: paid.razorpay_payment_id, razorpay_signature: paid.razorpay_signature }, true);
        return v.order;
      },
      submitUtr: async function (orderId, utr) { return (await api({ action: "utr", orderId: orderId, utr: String(utr || "").replace(/\s/g, "") }, true)).order; },
      markUpi: async function (orderId, result) {
        var ref = col("orders").doc(orderId), o = (await ref.get()).data();
        var payRef = o.utr ? col("payments").doc("UPI-" + o.utr) : null;
        if (result === "paid") {
          await ref.update({ paymentStatus: "paid", history: fb.firestore.FieldValue.arrayUnion({ status: "upi_paid", at: Date.now() }) });
          if (payRef) await payRef.update({ status: "upi_received", verified: true, verifiedAt: Date.now() });
        } else if (result === "refunded") {
          await ref.update({ paymentStatus: "refunded", history: fb.firestore.FieldValue.arrayUnion({ status: "refunded", at: Date.now() }) });
          if (payRef) await payRef.update({ status: "refunded", refundedAt: Date.now() });
        } else if (result === "not_received") {
          if (payRef) await payRef.update({ status: "not_received", note: "Owner could not find this payment" });
          await ref.update({ paymentStatus: "not_received" });
          if (o.status !== "cancelled") await E.setOrderStatus(orderId, "cancelled");
        }
        TK.emit("change");
      },
      cancelOrder: async function (orderId, reason) { var r = (await api({ action: "cancel", orderId: orderId, reason: reason || "" }, true)).order; TK.emit("change"); return r; },
      editOrder: async function (orderId, cart) {
        if (!cart.length) throw new Error("Your order needs at least one piece. To remove everything, cancel the order.");
        var r = (await api({ action: "modify", orderId: orderId, cart: cart }, true)).order; TK.emit("change"); return r;
      },
      myOrders: async function () { var l = all(await col("orders").where("uid", "==", TK.user.uid).get()); return l.sort(function (a, b) { return b.createdAt - a.createdAt; }); },
      orders: async function () { return all(await col("orders").orderBy("createdAt", "desc").limit(1000).get()); },
      setOrderStatus: async function (id, status) {
        var u = { status: status, history: fb.firestore.FieldValue.arrayUnion({ status: status, at: Date.now() }) };
        var o = (await col("orders").doc(id).get()).data();
        if (status === "delivered" && o.method === "cod" && o.paymentStatus === "cod_due") {
          u.paymentStatus = "cod_collected";
          await col("payments").add({ orderId: id, method: "cod", amount: o.totals.total, status: "cod_collected", verified: true, createdAt: Date.now(), customer: o.customer.name, by: "owner" });
        }
        if (status === "cancelled" && o.status !== "cancelled" && o.status !== "awaiting_payment") {
          // put the pieces back in stock
          await Promise.all(o.lines.map(function (l) { return col("products").doc(l.id).update({ stock: fb.firestore.FieldValue.increment(l.qty) }).catch(function () {}); }));
        }
        await col("orders").doc(id).update(u); TK.emit("change");
      },
      payments: async function () { return all(await col("payments").orderBy("createdAt", "desc").limit(1000).get()); },
      customers: async function () { return all(await col("users").get()).map(function (u) { u.uid = u.id; return u; }); },
      audit: async function () { return all(await col("audit").orderBy("at", "desc").limit(500).get()); },
      log: async function (action, detail) { await col("audit").add({ action: action, detail: detail || "", at: Date.now(), by: TK.user ? (TK.user.email || TK.user.phone) : "" }).catch(function () {}); },
      clearSamples: async function () {},
      resetDemo: async function () {}
    };
    return E;
  }

  var engine = TK.mode === "live" ? liveEngine() : demoEngine();
  Object.keys(engine).forEach(function (k) { if (typeof engine[k] === "function") TK[k] = engine[k]; });
  TK.ready = engine.init().catch(function (e) { console.error(e); TK.emit("warn", "Couldn't connect to the shop's database: " + e.message); });
})();
