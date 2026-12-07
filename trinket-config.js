/* ------------------------------------------------------------------
   TRINKET SETTINGS
   ------------------------------------------------------------------
   Live mode: connected to the Firebase project "trinket-703a6" on the
   free Spark plan. These web settings are meant to be public; the
   rules in firestore.rules protect the data.
   Set firebase to null to run the in-browser demo instead.
------------------------------------------------------------------- */
window.TRINKET_CONFIG = {
  firebase: {
    apiKey: "AIzaSyBKHQC7RWa2vj5aSpz87h8jSGoajCF52Kg",
    authDomain: "trinket-703a6.firebaseapp.com",
    projectId: "trinket-703a6",
    storageBucket: "trinket-703a6.firebasestorage.app",
    messagingSenderId: "63943593747",
    appId: "1:63943593747:web:e49cd74e326923059994e6"
  },

  // The ONE email that can open the owner studio (free Spark plan: email + password).
  // The real lock is the owner's user ID in firestore.rules.
  ownerEmail: "davidsregime@gmail.com",

  // Card and UPI through Razorpay. Keep false until Razorpay approves you and its keys
  // are added in Netlify; until then customers see cash on delivery only.
  onlinePayments: false,

  // Old phone-login setting, not used on the free plan.
  ownerPhone: "+919490781097",

  // Where the secure checkout function lives (leave as is on Netlify).
  checkoutEndpoint: "/.netlify/functions/checkout"
};
