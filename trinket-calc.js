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
  function totals(lines, promo, settings, now, autos) {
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

  return { inr: inr, norm: norm, evalPromo: evalPromo, totals: totals, orderProfit: orderProfit, DEFAULTS: DEFAULTS };
});
