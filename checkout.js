/* Trinket secure checkout (one self-contained file).
   Lives at netlify/functions/checkout.js in the GitHub repository. */
/* Server-side helpers shared by the checkout and webhook functions.
   Runs on Netlify with the Firebase Admin SDK, so it can read cost prices,
   change stock and write orders/payments that the browser is not allowed to. */
const admin = require("firebase-admin");
const crypto = require("crypto");
const Calc = require("../../trinket-calc.js");

function serviceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT || "";
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set in Netlify.");
  const text = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  return JSON.parse(text);
}
if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(serviceAccount()) });
const db = admin.firestore();

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; this.expose = true; }
}
const json = (status, body) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body: JSON.stringify(body)
});

async function verifyUser(event) {
  const h = event.headers.authorization || event.headers.Authorization || "";
  const token = h.replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "Please sign in to place an order.");
  try { return await admin.auth().verifyIdToken(token); }
  catch (e) { throw new HttpError(401, "Your sign-in has expired. Please sign in again."); }
}

async function settings() {
  const s = await db.collection("settings").doc("store").get();
  return Object.assign({}, Calc.DEFAULTS, s.exists ? s.data() : {});
}

// Price a cart using only the prices stored in Firestore.
async function quote(cart, promoCode, reserved) {
  reserved = reserved || {};
  if (!Array.isArray(cart) || !cart.length || cart.length > 30) throw new HttpError(400, "Your bag is empty.");
  const want = {};
  cart.forEach((c) => {
    const id = String(c.id || "").slice(0, 60);
    const qty = Math.max(1, Math.min(20, parseInt(c.qty, 10) || 1));
    if (id) want[id] = (want[id] || 0) + qty;
  });
  const ids = Object.keys(want);
  const snaps = await db.getAll(...ids.map((id) => db.collection("products").doc(id)));
  const lines = [], problems = [];
  snaps.forEach((s) => {
    if (!s.exists || s.data().active === false) { problems.push("A piece in your bag is no longer for sale."); return; }
    const p = s.data();
    lines.push({ id: s.id, name: p.name, category: p.category, price: Number(p.price), qty: want[s.id] });
    const avail = (p.stock || 0) + (reserved[s.id] || 0);
    if (avail < want[s.id]) problems.push(avail > 0 ? `Only ${avail} left of ${p.name}.` : `${p.name} just sold out.`);
  });
  const code = Calc.norm(promoCode);
  let promo = null;
  if (code) {
    const ps = await db.collection("promos").doc(code).get();
    promo = ps.exists ? Object.assign({ code }, ps.data()) : null;
  }
  const autoSnap = await db.collection("promos").where("auto", "==", true).get();
  const autos = autoSnap.docs.map((d) => Object.assign({ code: d.id }, d.data())).filter((p) => p.active !== false);
  const totals = Calc.totals(lines, promo, await settings(), Date.now(), autos);
  if (code && !promo) totals.promo = { ok: false, reason: "That code doesn't exist." };
  return { lines, totals, problems };
}

// Mark an order paid exactly once, take the pieces out of stock and record the payment.
async function markPaid(orderId, pay) {
  const orderRef = db.collection("orders").doc(orderId);
  const payRef = db.collection("payments").doc(pay.gatewayPayment);
  return db.runTransaction(async (tx) => {
    const os = await tx.get(orderRef);
    if (!os.exists) throw new HttpError(404, "Order not found.");
    const o = os.data();
    if (o.paymentStatus === "paid") return Object.assign({ id: orderId }, o);
    const prodRefs = o.lines.map((l) => db.collection("products").doc(l.id));
    const prods = await Promise.all(prodRefs.map((r) => tx.get(r)));
    const promoRef = o.promoCode ? db.collection("promos").doc(o.promoCode) : null;
    const promoSnap = promoRef ? await tx.get(promoRef) : null;
    let short = [];
    prods.forEach((s, i) => {
      const have = s.exists ? s.data().stock || 0 : 0, need = o.lines[i].qty;
      if (have < need) short.push(o.lines[i].name);
      tx.update(prodRefs[i], { stock: Math.max(0, have - need) });
    });
    if (promoSnap && promoSnap.exists) tx.update(promoRef, { used: admin.firestore.FieldValue.increment(1) });
    const amountOk = Math.abs(pay.amount - o.totals.total) < 0.5;
    const note = [short.length ? "Paid but out of stock: " + short.join(", ") + ". Contact the customer or refund." : "", amountOk ? "" : "Amount differs from order total."].filter(Boolean).join(" ");
    const upd = { paymentStatus: "paid", status: "placed", paidAt: Date.now(), paymentId: pay.gatewayPayment,
      history: admin.firestore.FieldValue.arrayUnion({ status: "paid", at: Date.now() }) };
    if (note) upd.flag = note;
    tx.update(orderRef, upd);
    tx.set(payRef, Object.assign({ orderId, customer: o.customer.name, createdAt: Date.now(), note }, pay));
    return Object.assign({ id: orderId }, o, upd, { history: o.history });
  });
}

function hmac(secret, text) { return crypto.createHmac("sha256", secret).update(text).digest("hex"); }
function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
async function razorpay(path, method, body) {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const r = await fetch("https://api.razorpay.com/v1" + path, {
    method, headers: { Authorization: "Basic " + auth, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined
  });
  const j = await r.json();
  if (!r.ok) throw new Error("Razorpay: " + ((j.error && j.error.description) || r.status));
  return j;
}


/* POST /.netlify/functions/checkout
   action "quote"  : price a bag (no sign-in needed)
   action "create" : create the order (COD) or a Razorpay order (card / UPI)
   action "verify" : check Razorpay's signature, then mark the order paid      */

function cleanAddress(a) {
  a = a || {};
  const s = (v, n) => String(v || "").trim().slice(0, n);
  const out = { name: s(a.name, 80), phone: s(a.phone, 16), line: s(a.line, 200), city: s(a.city, 60), state: s(a.state, 60), pin: s(a.pin, 6) };
  if (!out.name || !out.line || !out.city || !out.state) throw new HttpError(400, "Please fill in the full delivery address.");
  if (!/^\+91\d{10}$/.test(out.phone)) throw new HttpError(400, "Enter a 10-digit mobile number for delivery updates.");
  if (!/^\d{6}$/.test(out.pin)) throw new HttpError(400, "PIN code should be 6 digits.");
  return out;
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Use POST." });
  let body;
  try { body = JSON.parse(event.body || "{}"); } catch (e) { return json(400, { error: "Bad request." }); }
  try {
    if (body.action === "quote") {
      const q = await quote(body.cart, body.promoCode);
      return json(200, { lines: q.lines, totals: q.totals });
    }

    const user = await verifyUser(event);

    if (body.action === "create") {
      const method = body.method;
      if (!["upi", "card", "cod", "upi_direct"].includes(method)) throw new HttpError(400, "Choose UPI or cash on delivery.");
      const q = await quote(body.cart, body.promoCode);
      if (q.problems.length) throw new HttpError(409, q.problems.join(" "));
      const store = await settings();
      if (method === "upi_direct" && !store.upiId) throw new HttpError(400, "UPI payments aren't set up yet. Please choose cash on delivery.");
      if (method !== "cod" && method !== "upi_direct" && !(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)) throw new HttpError(400, "Card and UPI payments aren't switched on yet. Please choose cash on delivery.");
      if (method === "cod" && !q.totals.codAllowed) throw new HttpError(400, `Cash on delivery starts at ${Calc.inr(q.totals.codMin)}.`);
      const address = cleanAddress(body.address);
      const id = "TK" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 4).toUpperCase();
      const order = {
        uid: user.uid, customer: { name: address.name, email: user.email || "", phone: address.phone }, address,
        lines: q.lines, totals: q.totals, promoCode: q.totals.promoCode, method, createdAt: Date.now(),
        status: method === "cod" || method === "upi_direct" ? "placed" : "awaiting_payment",
        paymentStatus: method === "cod" ? "cod_due" : method === "upi_direct" ? "upi_pending" : "pending",
        history: [{ status: "placed", at: Date.now() }]
      };
      delete order.totals.promo;
      if (method === "upi_direct") order.payTo = { upiId: store.upiId, name: store.upiName || "Trinket" };

      if (method === "cod" || method === "upi_direct") {
        // Take stock now, inside a transaction, so two people can't buy the last piece.
        await db.runTransaction(async (tx) => {
          const refs = q.lines.map((l) => db.collection("products").doc(l.id));
          const snaps = await Promise.all(refs.map((r) => tx.get(r)));
          snaps.forEach((s, i) => {
            const have = s.data().stock || 0;
            if (have < q.lines[i].qty) throw new HttpError(409, `${q.lines[i].name} just sold out.`);
            tx.update(refs[i], { stock: have - q.lines[i].qty });
          });
          if (order.promoCode && !Calc.FESTIVE_CODES.includes(order.promoCode)) tx.update(db.collection("promos").doc(order.promoCode), { used: admin.firestore.FieldValue.increment(1) });
          tx.set(db.collection("orders").doc(id), order);
        });
        return json(200, { order: Object.assign({ id }, order) });
      }

      const rz = await razorpay("/orders", "POST", { amount: Math.round(q.totals.total * 100), currency: "INR", receipt: id, notes: { orderId: id } });
      order.razorpayOrderId = rz.id;
      await db.collection("orders").doc(id).set(order);
      return json(200, { order: Object.assign({ id }, order), keyId: process.env.RAZORPAY_KEY_ID, razorpayOrderId: rz.id, amount: rz.amount });
    }

    // Direct UPI: the customer sends the 12-digit UPI transaction ID; the owner checks it by hand.
    if (body.action === "utr") {
      const utr = String(body.utr || "").replace(/\s/g, "");
      if (!/^\d{12}$/.test(utr)) throw new HttpError(400, "The UPI transaction ID (UTR) is the 12-digit number in your UPI app's payment details.");
      const ref = db.collection("orders").doc(String(body.orderId || ""));
      const payRef = db.collection("payments").doc("UPI-" + utr);
      const order = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new HttpError(404, "Order not found.");
        const o = snap.data();
        if (o.uid !== user.uid) throw new HttpError(403, "This order belongs to another account.");
        if (o.method !== "upi_direct" || !["upi_pending", "upi_verify"].includes(o.paymentStatus) || o.status === "cancelled") throw new HttpError(400, "This order doesn't need a UPI payment.");
        const used = await tx.get(payRef);
        if (used.exists && used.data().orderId !== ref.id) throw new HttpError(409, "That transaction ID was already used for another order.");
        tx.set(payRef, { orderId: ref.id, method: "upi", amount: o.totals.total, utr, status: "pending_verification", verified: false, createdAt: Date.now(), customer: o.customer.name });
        tx.update(ref, { paymentStatus: "upi_verify", utr, history: admin.firestore.FieldValue.arrayUnion({ status: "utr_sent", at: Date.now() }) });
        return Object.assign({ id: ref.id }, o, { paymentStatus: "upi_verify", utr });
      });
      return json(200, { order });
    }

    // Customer changes or cancels their own order (before it is packed).
    if (body.action === "cancel" || body.action === "modify") {
      const ref = db.collection("orders").doc(String(body.orderId || "").slice(0, 40));
      const first = await ref.get();
      if (!first.exists) throw new HttpError(404, "Order not found.");
      const o0 = first.data();
      if (o0.uid !== user.uid) throw new HttpError(403, "This order belongs to another account.");
      const tookStock = (o) => o.method === "cod" || o.method === "upi_direct" || o.paymentStatus === "paid";

      if (body.action === "cancel") {
        if (!["placed", "awaiting_payment"].includes(o0.status)) throw new HttpError(400, o0.status === "cancelled" ? "This order is already cancelled." : "This order has already been packed, so it can't be cancelled here. Please contact us.");
        const reason = String(body.reason || "").trim().slice(0, 200);
        const order = await db.runTransaction(async (tx) => {
          const snap = await tx.get(ref); const o = snap.data();
          if (!["placed", "awaiting_payment"].includes(o.status)) throw new HttpError(409, "This order changed just now. Please refresh.");
          const prodRefs = o.lines.map((l) => db.collection("products").doc(l.id));
          const prods = tookStock(o) ? await Promise.all(prodRefs.map((r) => tx.get(r))) : [];
          const promoRef = o.promoCode && tookStock(o) ? db.collection("promos").doc(o.promoCode) : null;
          const promoSnap = promoRef ? await tx.get(promoRef) : null;
          const payRef = o.utr ? db.collection("payments").doc("UPI-" + o.utr) : null;
          const paySnap = payRef ? await tx.get(payRef) : null;
          prods.forEach((ps, i) => { if (ps.exists) tx.update(prodRefs[i], { stock: (ps.data().stock || 0) + o.lines[i].qty }); });
          if (promoSnap && promoSnap.exists && (promoSnap.data().used || 0) > 0) tx.update(promoRef, { used: admin.firestore.FieldValue.increment(-1) });
          const moneyIn = o.paymentStatus === "paid" || o.paymentStatus === "upi_verify";
          const upd = { status: "cancelled", cancelledBy: "customer", cancelledAt: Date.now(), cancelReason: reason,
            paymentStatus: moneyIn ? "refund_due" : "not_charged",
            history: admin.firestore.FieldValue.arrayUnion({ status: "cancelled", by: "customer", at: Date.now() }) };
          if (paySnap && paySnap.exists) tx.update(payRef, { status: "refund_due", note: "Customer cancelled the order. Refund if the money arrived." });
          tx.update(ref, upd);
          return Object.assign({ id: ref.id }, o, upd, { history: (o.history || []).concat([{ status: "cancelled", by: "customer", at: Date.now() }]) });
        });
        return json(200, { order });
      }

      // modify: replace the pieces in an order that hasn't been paid or packed yet
      if (o0.status !== "placed" || !["cod_due", "upi_pending"].includes(o0.paymentStatus))
        throw new HttpError(400, o0.paymentStatus === "upi_verify" || o0.paymentStatus === "paid" ? "You've already paid for this order, so its pieces can't be changed. You can cancel it for a refund and place a new one." : "This order can't be changed any more.");
      const reserved = {};
      o0.lines.forEach((l) => { reserved[l.id] = (reserved[l.id] || 0) + l.qty; });
      const q = await quote(body.cart, o0.promoCode || "", reserved);
      if (q.problems.length) throw new HttpError(409, q.problems.join(" "));
      if (o0.method === "cod" && !q.totals.codAllowed) throw new HttpError(400, `Cash on delivery needs an order of at least ${Calc.inr(q.totals.codMin)}. Add ${Calc.inr(q.totals.codShort)} more, or cancel this order and pay by UPI.`);
      delete q.totals.promo;
      const order = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref); const o = snap.data();
        if (o.status !== "placed" || !["cod_due", "upi_pending"].includes(o.paymentStatus)) throw new HttpError(409, "This order changed just now. Please refresh.");
        const oldQ = {}, newQ = {};
        o.lines.forEach((l) => { oldQ[l.id] = (oldQ[l.id] || 0) + l.qty; });
        q.lines.forEach((l) => { newQ[l.id] = (newQ[l.id] || 0) + l.qty; });
        const ids = Array.from(new Set(Object.keys(oldQ).concat(Object.keys(newQ))));
        const refs = ids.map((id) => db.collection("products").doc(id));
        const snaps = await Promise.all(refs.map((r) => tx.get(r)));
        const oldPromo = o.promoCode || null, newPromo = q.totals.promoCode || null;
        const promoReads = [];
        if (oldPromo !== newPromo) {
          if (oldPromo) promoReads.push([db.collection("promos").doc(oldPromo), -1]);
          if (newPromo) promoReads.push([db.collection("promos").doc(newPromo), 1]);
        }
        const promoSnaps = await Promise.all(promoReads.map((x) => tx.get(x[0])));
        snaps.forEach((ps, i) => {
          const id = ids[i], delta = (newQ[id] || 0) - (oldQ[id] || 0);
          if (!delta || !ps.exists) return;
          const have = ps.data().stock || 0;
          if (delta > 0 && have < delta) throw new HttpError(409, have > 0 ? `Only ${have} more of ${ps.data().name} available.` : `${ps.data().name} just sold out.`);
          tx.update(refs[i], { stock: have - delta });
        });
        promoSnaps.forEach((ps, i) => { if (ps.exists) tx.update(promoReads[i][0], { used: admin.firestore.FieldValue.increment(promoReads[i][1]) }); });
        const upd = { lines: q.lines, totals: q.totals, promoCode: newPromo, editedAt: Date.now(),
          history: admin.firestore.FieldValue.arrayUnion({ status: "edited", by: "customer", at: Date.now(), total: q.totals.total }) };
        tx.update(ref, upd);
        return Object.assign({ id: ref.id }, o, upd, { history: (o.history || []).concat([{ status: "edited", by: "customer", at: Date.now(), total: q.totals.total }]) });
      });
      return json(200, { order });
    }

    if (body.action === "verify") {
      const ref = db.collection("orders").doc(String(body.orderId || ""));
      const snap = await ref.get();
      if (!snap.exists) throw new HttpError(404, "Order not found.");
      const o = snap.data();
      if (o.uid !== user.uid) throw new HttpError(403, "This order belongs to another account.");
      const expected = hmac(process.env.RAZORPAY_KEY_SECRET, `${o.razorpayOrderId}|${body.razorpay_payment_id}`);
      if (body.razorpay_order_id !== o.razorpayOrderId || !safeEqual(expected, body.razorpay_signature || "")) {
        await db.collection("payments").add({ orderId: ref.id, customer: o.customer.name, method: o.method, amount: o.totals.total, status: "signature_mismatch",
          verified: false, gatewayOrder: o.razorpayOrderId, gatewayPayment: String(body.razorpay_payment_id || ""), createdAt: Date.now(), note: "Signature check failed. Order not marked paid." });
        throw new HttpError(400, "We couldn't confirm this payment. If money left your account, it will be refunded automatically by your bank or Razorpay.");
      }
      // Ask Razorpay directly as a second check, and to learn the real method and amount.
      const p = await razorpay("/payments/" + encodeURIComponent(body.razorpay_payment_id), "GET");
      if (p.order_id !== o.razorpayOrderId || !["captured", "authorized"].includes(p.status)) throw new HttpError(400, "Razorpay hasn't confirmed this payment yet. Please refresh your orders in a minute.");
      const order = await markPaid(ref.id, { method: p.method, amount: p.amount / 100, status: "captured", verified: true, gatewayOrder: p.order_id, gatewayPayment: p.id, source: "checkout" });
      return json(200, { order });
    }

    return json(400, { error: "Unknown action." });
  } catch (e) {
    console.error(e);
    return json(e.status || 500, { error: e.expose ? e.message : "Something went wrong on our side. Nothing was charged. Please try again." });
  }
};
