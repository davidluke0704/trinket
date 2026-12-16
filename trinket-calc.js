/* Trinket pricing rules. The same file runs in the browser and in the Netlify
   checkout function, so the price a customer sees is the price the server charges. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TrinketCalc = factory();
})(typeof self !== "undefined" ? self : this, function () {
  var DEFAULTS = { shipFee: 99, freeShipAbove: 1499, codMin: 1000 };

  function inr(n) {
    return "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
  }

  function norm(code) {
    return String(code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  }

  // Returns { ok, discount, reason, eligible }
  function evalPromo(promo, lines, now) {
    now = now || Date.now();
    var subtotal = lines.reduce(function (s, l) { return s + l.price * l.qty; }, 0);
    if (!promo) return { ok: false, discount: 0, reason: "That code doesn't exist." };
    if (promo.active === false) return { ok: false, discount: 0, reason: "This code is paused right now." };
    if (promo.starts && now < promo.starts) return { ok: false, discount: 0, reason: "This code isn't live yet." };
    if (promo.ends && now > promo.ends) return { ok: false, discount: 0, reason: "This code has expired." };
    if (promo.maxUses && (promo.used || 0) >= promo.maxUses) return { ok: false, discount: 0, reason: "This code has been fully used." };
    if (promo.minOrder && subtotal < promo.minOrder)
      return { ok: false, discount: 0, reason: "Add " + inr(promo.minOrder - subtotal) + " more to use " + promo.code + "." };
    var cats = promo.categories && promo.categories.length ? promo.categories : null;
    var eligible = lines.reduce(function (s, l) {
      return !cats || cats.indexOf(l.category) >= 0 ? s + l.price * l.qty : s;
    }, 0);
    if (!eligible) return { ok: false, discount: 0, reason: promo.code + " works on " + cats.join(", ") + " only." };
    var d = promo.type === "flat" ? Math.min(Number(promo.value) || 0, eligible)
                                  : Math.round((eligible * (Number(promo.value) || 0)) / 100);
    if (promo.maxDiscount) d = Math.min(d, Number(promo.maxDiscount));
    return { ok: d > 0, discount: Math.max(0, Math.round(d)), eligible: eligible, reason: d > 0 ? "" : "Nothing to discount." };
  }

  // lines: [{id, price, qty, category}], settings: store settings,
  // autos: offers that apply by themselves (no code). The bigger saving wins; they never stack.
  // Built-in festive sale: on by itself from 16 Dec 2026 to 15 Jan 2027 (owner can switch it off in the studio).
  var FEST_START = Date.parse("2026-12-16T00:00:00+05:30"), FEST_END = Date.parse("2027-01-15T23:59:59+05:30");
  var FEST_NOTE = "Christmas · New Year · Sankranti Sale";
  var FESTIVE = [
    { code: "FESTIVE10", type: "percent", value: 10, maxDiscount: 0, minOrder: 499 },
    { code: "FESTIVE15", type: "percent", value: 15, maxDiscount: 250, minOrder: 999 }
  ];
  function withBuiltin(list, settings, now) {
    list = (list || []).slice(); now = now || Date.now();
    if ((settings && settings.festiveOff) || now < FEST_START || now > FEST_END) return list;
    FESTIVE.forEach(function (f) {
      if (list.some(function (p) { return (p.code || p.id) === f.code; })) return;
      list.push({ code: f.code, type: f.type, value: f.value, maxDiscount: f.maxDiscount, minOrder: f.minOrder, categories: [], starts: FEST_START, ends: FEST_END,
        maxUses: 0, note: FEST_NOTE, auto: true, public: true, active: true, builtin: true });
    });
    return list;
  }
  function totals(lines, promo, settings, now, autos) {
    autos = withBuiltin(autos, settings, now);
    var s = Object.assign({}, DEFAULTS, settings || {});
    var subtotal = lines.reduce(function (a, l) { return a + l.price * l.qty; }, 0);
    var items = lines.reduce(function (a, l) { return a + l.qty; }, 0);
    var p = promo ? evalPromo(promo, lines, now) : null;
    var a = null;
    (autos || []).forEach(function (o) {
      if (!o || !o.auto) return;
      var r = evalPromo(o, lines, now);
      if (r.ok && (!a || r.discount > a.discount)) a = { discount: r.discount, code: o.code, label: o.note || o.code };
    });
    var useAuto = !!a && (!(p && p.ok) || a.discount >= p.discount);
    var discount = useAuto ? a.discount : p && p.ok ? p.discount : 0;
    var goods = subtotal - discount;
    var shipping = items === 0 || goods >= s.freeShipAbove ? 0 : Number(s.shipFee) || 0;
    var total = goods + shipping;
    return {
      items: items,
      subtotal: subtotal,
      discount: discount,
      promo: p,
      promoCode: useAuto ? a.code : p && p.ok ? promo.code : null,
      auto: useAuto,
      offerLabel: useAuto ? a.label : null,
      shipping: shipping,
      total: total,
      codMin: s.codMin,
      codAllowed: total >= s.codMin,
      codShort: Math.max(0, s.codMin - total),
      freeShipShort: shipping ? Math.max(0, s.freeShipAbove - goods) : 0
    };
  }

  // Profit for one order: what the customer paid for goods minus what the goods cost.
  function orderProfit(order, costs) {
    var cost = (order.lines || []).reduce(function (a, l) {
      var c = costs && costs[l.id] != null ? Number(costs[l.id]) : (l.cost || 0);
      return a + c * l.qty;
    }, 0);
    var t = order.totals || {};
    return (t.subtotal || 0) - (t.discount || 0) - cost;
  }

  // Indian-style amount in words, e.g. 125000 -> "One Lakh Twenty-Five Thousand Rupees Only"
  function words(n) {
    n = Math.round(Number(n) || 0);
    var a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
    var b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
    function two(x) { return x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? "-" + a[x % 10] : ""); }
    function three(x) { var h = Math.floor(x / 100), r = x % 100; return (h ? a[h] + " Hundred" + (r ? " " : "") : "") + (r ? two(r) : ""); }
    if (n === 0) return "Zero Rupees Only";
    var parts = [], cr = Math.floor(n / 10000000); n %= 10000000;
    var la = Math.floor(n / 100000); n %= 100000;
    var th = Math.floor(n / 1000); n %= 1000;
    if (cr) parts.push(three(cr) + " Crore");
    if (la) parts.push(two(la) + " Lakh");
    if (th) parts.push(two(th) + " Thousand");
    if (n) parts.push(three(n));
    return parts.join(" ") + " Rupees Only";
  }

  // A complete, printable invoice page for one order.
  function invoiceHtml(o, st) {
    st = st || {};
    function e(x) { return String(x == null ? "" : x).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function money(x) { return "₹" + (Number(x) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function day(t) { return t ? new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""; }
    function ph(x) { var d = String(x || "").replace(/\D/g, ""); if (d.length === 12 && d.indexOf("91") === 0) d = d.slice(2); return d.length === 10 ? "+91 " + d.slice(0, 5) + " " + d.slice(5) : String(x || ""); }
    var t = o.totals || {}, a = o.address || {}, c = o.customer || {};
    var method = { upi: "UPI", upi_direct: "UPI", card: "Card", cod: "Cash on delivery" }[o.method] || o.method || "";
    var payState = { paid: "Paid", cod_collected: "Paid (cash)", cod_due: "To be paid on delivery", upi_pending: "Not paid yet", upi_verify: "Payment being checked",
      pending: "Not paid", refund_due: "Refund due", refunded: "Refunded", not_received: "Payment not received", not_charged: "Not charged" }[o.paymentStatus] || o.paymentStatus || "";
    var paid = o.paymentStatus === "paid" || o.paymentStatus === "cod_collected";
    var stamp = o.status === "cancelled" ? "CANCELLED" : o.paymentStatus === "refunded" ? "REFUNDED" : paid ? "PAID" : "";
    var gst = (st.gstin || "").trim();
    var rows = (o.lines || []).map(function (l, i) {
      return "<tr><td>" + (i + 1) + "</td><td>" + e(l.name) + "</td><td class=r>" + l.qty + "</td><td class=r>" + money(l.price) + "</td><td class=r>" + money(l.price * l.qty) + "</td></tr>";
    }).join("");
    var seller = [st.bizAddress ? e(st.bizAddress).replace(/\n/g, "<br>") : "", st.email ? e(st.email) : "", gst ? "GSTIN: " + e(gst) : ""].filter(Boolean).join("<br>");
    return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Invoice ' + e(o.id) + " · Trinket</title><style>" +
      "*{box-sizing:border-box}body{margin:0;background:#f3f0f2;font:14px/1.5 -apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#2a1f26}" +
      ".bar{position:sticky;top:0;display:flex;gap:10px;justify-content:center;padding:12px;background:#2a1f26}.bar button{font:600 15px inherit;padding:10px 22px;border-radius:999px;border:0;cursor:pointer;background:#fff;color:#2a1f26}" +
      ".pg{position:relative;max-width:800px;margin:20px auto;background:#fff;padding:40px 44px;border-radius:6px;box-shadow:0 4px 30px rgba(0,0,0,.08);overflow:hidden}" +
      ".hd{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap;border-bottom:2px solid #2a1f26;padding-bottom:18px}" +
      ".brand b{display:block;font:600 34px/1 Georgia,'Times New Roman',serif;letter-spacing:.5px}.brand span{display:block;font-size:11px;letter-spacing:3px;text-transform:uppercase;margin:6px 0 10px;color:#7a6470}.brand div{font-size:12.5px;color:#5d4b55}" +
      ".ttl{text-align:right}.ttl h1{margin:0 0 8px;font:600 26px Georgia,serif;letter-spacing:2px}.ttl table td{padding:1px 0 1px 14px;font-size:13px}.ttl table td:first-child{color:#7a6470}" +
      ".pt{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:22px 0}.pt h3{margin:0 0 4px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#7a6470}" +
      "table.it{width:100%;border-collapse:collapse}table.it th{background:#2a1f26;color:#fff;font-weight:600;font-size:12.5px;text-align:left;padding:9px 10px}table.it td{padding:10px;border-bottom:1px solid #eadfe5;vertical-align:top}.r{text-align:right!important}" +
      ".tot{margin-left:auto;width:min(320px,100%);margin-top:14px}.tot div{display:flex;justify-content:space-between;padding:5px 0}.tot .g{border-top:2px solid #2a1f26;margin-top:6px;padding-top:10px;font-size:17px;font-weight:700}" +
      ".wd{margin-top:14px;font-size:13px;color:#5d4b55}.pay{margin-top:22px;padding:12px 14px;background:#f8f3f6;border-radius:6px;font-size:13.5px}.ft{margin-top:30px;text-align:center;font-size:12px;color:#7a6470}" +
      ".stamp{position:absolute;top:150px;right:40px;transform:rotate(-14deg);border:3px solid currentColor;padding:4px 14px;font:700 26px/1.2 Georgia,serif;letter-spacing:4px;opacity:.5;border-radius:6px}.stamp.PAID{color:#1d7a46}.stamp.CANCELLED,.stamp.REFUNDED{color:#b3261e}" +
      "@media(max-width:600px){.pg{padding:24px 18px;margin:0;border-radius:0}.ttl{text-align:left}.ttl table td{padding:1px 14px 1px 0}.pt{grid-template-columns:1fr}table.it th:nth-child(4),table.it td:nth-child(4){display:none}.stamp{top:120px;right:14px;font-size:20px}}" +
      "@media print{body{background:#fff}.bar{display:none}.pg{box-shadow:none;margin:0;max-width:none;padding:10mm}@page{size:A4;margin:10mm}}" +
      "</style></head><body>" +
      '<div class="bar"><button onclick="window.print()">Print or save as PDF</button><button onclick="window.close()">Close</button></div>' +
      '<div class="pg">' + (stamp ? '<div class="stamp ' + stamp + '">' + stamp + "</div>" : "") +
      '<div class="hd"><div class="brand"><b>Trinket</b><span>by Sheela Daniel</span><div>' + seller + "</div></div>" +
      '<div class="ttl"><h1>' + "INVOICE" + "</h1><table><tr><td>Invoice no.</td><td><b>INV-" + e(o.id) + "</b></td></tr><tr><td>Order no.</td><td>" + e(o.id) + "</td></tr><tr><td>Order date</td><td>" + day(o.createdAt) + "</td></tr>" +
      (o.editedAt ? "<tr><td>Updated</td><td>" + day(o.editedAt) + "</td></tr>" : "") + "</table></div></div>" +
      '<div class="pt"><div><h3>Bill to</h3><b>' + e(c.name || a.name) + "</b><br>" + (c.email ? e(c.email) + "<br>" : "") + e(ph(a.phone || c.phone)) + "</div>" +
      "<div><h3>Ship to</h3><b>" + e(a.name || c.name) + "</b><br>" + e(a.line) + "<br>" + e([a.city, a.state].filter(Boolean).join(", ")) + (a.pin ? " – " + e(a.pin) : "") + "</div></div>" +
      '<table class="it"><thead><tr><th>#</th><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>' + rows + "</tbody></table>" +
      '<div class="tot"><div><span>Subtotal (' + (t.items || 0) + " item" + (t.items === 1 ? "" : "s") + ")</span><span>" + money(t.subtotal) + "</span></div>" +
      (t.discount ? "<div><span>Discount" + (o.promoCode ? " (" + e(o.promoCode) + ")" : "") + "</span><span>−" + money(t.discount) + "</span></div>" : "") +
      "<div><span>Shipping</span><span>" + (t.shipping ? money(t.shipping) : "Free") + "</span></div>" +
      '<div class="g"><span>Total</span><span>' + money(t.total) + "</span></div></div>" +
      '<div class="wd">Amount in words: <b>' + words(t.total) + "</b></div>" +
      (gst ? '<div class="wd">Prices are inclusive of GST.</div>' : "") +
      '<div class="pay"><b>Payment:</b> ' + e(method) + " · " + e(payState) + (o.utr ? " · UPI ref " + e(o.utr) : "") + (o.paymentId ? " · Ref " + e(o.paymentId) : "") +
      (o.status === "cancelled" ? "<br><b>This order was cancelled" + (o.cancelledAt ? " on " + day(o.cancelledAt) : "") + ".</b>" : "") + "</div>" +
      '<div class="ft">Thank you for shopping with Trinket by Sheela Daniel.<br>This is a computer-generated invoice and does not need a signature.</div>' +
      "</div></body></html>";
  }

  return { inr: inr, norm: norm, evalPromo: evalPromo, totals: totals, withBuiltin: withBuiltin, FESTIVE_CODES: FESTIVE.map(function (f) { return f.code; }), FEST_END: FEST_END, orderProfit: orderProfit, words: words, invoiceHtml: invoiceHtml, DEFAULTS: DEFAULTS };
});
