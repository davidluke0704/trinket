/* Trinket's own icon set (drawn for this shop, jeweller's-loupe style) and the
   illustrated placeholder pieces shown until the owner uploads real photos. */
(function () {
  var P = {
    bag: '<path d="M6.6 9.2c.1-1.2.8-2 1.9-2h7c1.1 0 1.8.8 1.9 2l1.2 9.3c.2 1.4-.8 2.5-2.2 2.5H7.6c-1.4 0-2.4-1.1-2.2-2.5Z"/><path d="M9 7.2V6.5C9 4.6 10.3 3 12 3s3 1.6 3 3.5v.7"/><path d="M12 11.6l1.4 1.7-1.4 1.8-1.4-1.8Z"/>',
    heart: '<path d="M12 20.2 4.6 12.6a4.4 4.4 0 0 1 6.2-6.2L12 7.6l1.2-1.2a4.4 4.4 0 0 1 6.2 6.2Z"/><path d="M8.2 9.6 12 12.4l3.8-2.8" opacity=".55"/>',
    user: '<ellipse cx="12" cy="12" rx="7.6" ry="9.4"/><circle cx="12" cy="10" r="2.6"/><path d="M7.9 18.2c1-2.2 2.4-3.3 4.1-3.3s3.1 1.1 4.1 3.3"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.2"/><path d="m15.2 15.2 5.3 5.3"/><path d="M7.8 8.6a3.2 3.2 0 0 1 2.6-1.5" opacity=".6"/>',
    close: '<path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5"/>',
    plus: '<path d="M12 5.5v13M5.5 12h13"/>',
    minus: '<path d="M5.5 12h13"/>',
    right: '<path d="M4.5 12h15M13.5 6l6 6-6 6"/>',
    left: '<path d="M19.5 12h-15M10.5 6l-6 6 6 6"/>',
    down: '<path d="m6 9.5 6 6 6-6"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    eye: '<path d="M2.5 12S6 5.6 12 5.6 21.5 12 21.5 12 18 18.4 12 18.4 2.5 12 2.5 12Z"/><path d="M12 9.2l2.3 2.8-2.3 2.8-2.3-2.8Z"/>',
    stock: '<path d="M3.5 8.5 12 4l8.5 4.5v7L12 20l-8.5-4.5Z"/><path d="M3.5 8.5 12 13l8.5-4.5M12 13v7"/>',
    ticket: '<path d="M3 6.5h18v3.6a1.9 1.9 0 0 0 0 3.8v3.6H3v-3.6a1.9 1.9 0 0 0 0-3.8Z"/><path d="M15.5 7v10" stroke-dasharray="1.6 1.8"/>',
    card: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3 9.8h18M6.5 14.6h3.5"/>',
    upi: '<path d="M6 6.5 11.5 12 6 17.5"/><path d="M12.5 6.5 18 12l-5.5 5.5"/>',
    cash: '<rect x="2.5" y="6.5" width="19" height="11" rx="1.6"/><circle cx="12" cy="12" r="2.5"/><path d="M5.6 9.6v4.8M18.4 9.6v4.8"/>',
    truck: '<path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    shield: '<path d="M12 3 19.5 6v5.6c0 4.5-3.2 8.1-7.5 9.4-4.3-1.3-7.5-4.9-7.5-9.4V6Z"/><path d="m9 12 2.2 2.2L15.3 10"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.4h2"/>',
    mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.6 7 8.4 6.2L20.4 7"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2.4"/>',
    logout: '<path d="M10 4H5.5v16H10M14 8l4 4-4 4M18 12H9"/>',
    menu: '<path d="M4 7h16M4 12h10M4 17h16"/>',
    chart: '<path d="M4 4v16h16"/><path d="m7.5 15 3.5-4 3 2.5L19.5 7"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="m3.5 16 5-4.5 4 3.5 2.5-2 5 4"/><circle cx="15.5" cy="9" r="1.5"/>',
    upload: '<path d="M12 15.5V4M7 8.5l5-4.5 5 4.5M4.5 15v4.5h15V15"/>',
    edit: '<path d="M4 20l1.1-4.1L15.6 5.4a2.1 2.1 0 0 1 3 3L8.1 18.9Z"/><path d="m13.6 7.4 3 3"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.8 7l1 13h8.4l1-13"/>',
    gem: '<path d="M6.5 4.5h11L21 9.2 12 20 3 9.2Z"/><path d="M3 9.2h18M9.6 4.5 12 9.2l2.4-4.7M7.8 9.2 12 20l4.2-10.8"/>',
    ring: '<circle cx="12" cy="15" r="6"/><path d="M9.6 6.4 12 3.5l2.4 2.9L12 9Z"/>',
    earring: '<path d="M12 3c1.5 0 2.4 1 2.4 2.3 0 1.6-2.4 2.2-2.4 4.2"/><path d="M12 11c2.3 2.6 3.4 4.5 3.4 6.1a3.4 3.4 0 0 1-6.8 0c0-1.6 1.1-3.5 3.4-6.1Z"/>',
    necklace: '<path d="M4 3.5c0 6.8 3.6 10.6 8 10.6s8-3.8 8-10.6"/><path d="M12 14.1l2.1 2.6L12 20.5l-2.1-3.8Z"/>',
    bracelet: '<ellipse cx="12" cy="12" rx="8.5" ry="5.6"/><circle cx="12" cy="6.4" r="1.5"/><circle cx="12" cy="17.6" r="1.5"/><circle cx="3.6" cy="12" r="1.3"/><circle cx="20.4" cy="12" r="1.3"/>',
    sparkle: '<path d="M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7Z"/><path d="M19 16.5c.2 1.3.9 2 2.2 2.2-1.3.2-2 .9-2.2 2.2-.2-1.3-.9-2-2.2-2.2 1.3-.2 2-.9 2.2-2.2Z"/>',
    filter: '<path d="M4 7h9M17.2 7H20M4 17h2.8M11.2 17H20"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
    receipt: '<path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21Z"/><path d="M9 8h6M9 11.5h6M9 15h3.5"/>',
    coins: '<ellipse cx="9.5" cy="7" rx="5.5" ry="2.5"/><path d="M4 7v4c0 1.4 2.5 2.5 5.5 2.5S15 12.4 15 11V7"/><path d="M9 15.3v1.2c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-4c0-1.3-2-2.3-4.6-2.5"/>',
    users: '<circle cx="9" cy="9" r="3"/><path d="M3.5 19c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5"/><path d="M15.4 6.2a3 3 0 0 1 0 5.6M17 14.8c1.8.6 3 2 3.5 4.2"/>',
    dial: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1"/>',
    store: '<path d="M4.5 10.5V20h15v-9.5M3 10.5 5 4h14l2 6.5c0 1.4-1.2 2.5-2.6 2.5s-2.6-1.1-2.6-2.5c0 1.4-1.2 2.5-2.6 2.5h-.4c-1.4 0-2.6-1.1-2.6-2.5 0 1.4-1.2 2.5-2.6 2.5S3 11.9 3 10.5Z"/><path d="M10 20v-4.5h4V20"/>',
    copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V5.8c0-1-.8-1.8-1.8-1.8H5.8C4.8 4 4 4.8 4 5.8v7.9c0 1 .8 1.8 1.8 1.8h2.7"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.2M12 7.8v.1"/>',
    alert: '<path d="M12 3.8 21.5 20h-19Z"/><path d="M12 10v4.6M12 17.2v.1"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4v4h-4"/>',
    instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6" fill="currentColor"/>',
    whatsapp: '<path d="M4.2 19.8 5.3 16A8.2 8.2 0 1 1 8.4 19Z"/><path d="M9.2 8.6c.2 2.9 2.4 5.6 5.6 6.3l1.2-1.3-1.8-1-1 .8a4.6 4.6 0 0 1-2.4-2.4l.8-1-1-1.8Z"/>'
  };

  function icon(name, size, extra) {
    size = size || 20;
    return '<svg class="ico' + (extra ? " " + extra : "") + '" width="' + size + '" height="' + size +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (P[name] || P.gem) + "</svg>";
  }

  var METALS = {
    gold: ["#F6DE9C", "#C9952F", "#8A5E14"],
    rose: ["#F7D2C2", "#C98468", "#8C4B36"],
    silver: ["#F4F4F6", "#B9BCC6", "#6E7280"]
  };
  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    function c(v) { return Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt))); }
    return "#" + ((1 << 24) + (c(r) << 16) + (c(g) << 8) + c(b)).toString(16).slice(1);
  }
  function gemDefs(id, gem) {
    return '<radialGradient id="g' + id + '" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="' + shade(gem, 0.7) +
      '"/><stop offset=".45" stop-color="' + gem + '"/><stop offset="1" stop-color="' + shade(gem, -0.55) + '"/></radialGradient>';
  }
  function gemShape(cx, cy, r, id, cut) {
    if (cut === "drop") {
      return '<path d="M' + cx + " " + (cy - r * 1.5) + "C" + (cx + r * 0.2) + " " + (cy - r * 0.6) + " " + (cx + r) + " " + (cy - r * 0.2) + " " + (cx + r) + " " + (cy + r * 0.4) +
        "A" + r + " " + r + " 0 0 1 " + (cx - r) + " " + (cy + r * 0.4) + "C" + (cx - r) + " " + (cy - r * 0.2) + " " + (cx - r * 0.2) + " " + (cy - r * 0.6) + " " + cx + " " + (cy - r * 1.5) +
        'Z" fill="url(#g' + id + ')"/><path d="M' + (cx - r * 0.45) + " " + (cy + r * 0.1) + "q" + r * 0.15 + " " + (-r * 0.6) + " " + r * 0.4 + " " + (-r * 0.9) + '" stroke="#fff" stroke-opacity=".7" stroke-width="' + r * 0.12 + '" fill="none" stroke-linecap="round"/>';
    }
    var pts = [];
    for (var i = 0; i < 8; i++) { var a = (Math.PI / 4) * i + Math.PI / 8; pts.push((cx + r * Math.cos(a)).toFixed(1) + "," + (cy + r * Math.sin(a)).toFixed(1)); }
    var inner = [];
    for (var j = 0; j < 8; j++) { var b = (Math.PI / 4) * j + Math.PI / 8; inner.push((cx + r * 0.55 * Math.cos(b)).toFixed(1) + "," + (cy + r * 0.55 * Math.sin(b)).toFixed(1)); }
    return '<polygon points="' + pts.join(" ") + '" fill="url(#g' + id + ')"/><polygon points="' + inner.join(" ") +
      '" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="' + r * 0.06 + '"/><circle cx="' + (cx - r * 0.3) + '" cy="' + (cy - r * 0.35) + '" r="' + r * 0.14 + '" fill="#fff" fill-opacity=".8"/>';
  }

  // spec: {kind, gem, metal, variant, bg}
  function art(spec) {
    var id = Math.random().toString(36).slice(2, 7);
    var m = METALS[spec.metal] || METALS.gold, gem = spec.gem || "#7B1E3E", v = spec.variant || 0;
    var bg = spec.bg || shade(gem, 0.86);
    var defs = '<linearGradient id="m' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + m[0] + '"/><stop offset=".5" stop-color="' + m[1] + '"/><stop offset="1" stop-color="' + m[2] + '"/></linearGradient>' +
      gemDefs(id, gem) +
      '<radialGradient id="b' + id + '" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="' + shade(bg, 0.35) + '"/><stop offset="1" stop-color="' + bg + '"/></radialGradient>';
    var M = "url(#m" + id + ")", body = "";
    var shadow = '<ellipse cx="200" cy="420" rx="110" ry="14" fill="' + shade(bg, -0.35) + '" opacity=".35"/>';
    if (spec.kind === "rings") {
      body = shadow + '<ellipse cx="200" cy="300" rx="92" ry="98" fill="none" stroke="' + M + '" stroke-width="' + (v === 2 ? 26 : 16) + '"/>' +
        '<ellipse cx="200" cy="300" rx="92" ry="98" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2" transform="translate(-4 -4)"/>';
      if (v === 1) body += gemShape(162, 205, 20, id) + gemShape(238, 205, 20, id) + gemShape(200, 190, 30, id);
      else if (v === 2) body += [150, 175, 200, 225, 250].map(function (x, i) { return gemShape(x, 212 - (i === 2 ? 6 : Math.abs(2 - i) * -2), 11, id); }).join("");
      else body += '<path d="M178 214 200 176 222 214" fill="none" stroke="' + M + '" stroke-width="6"/>' + gemShape(200, 182, 36, id);
    } else if (spec.kind === "earrings") {
      [130, 270].forEach(function (x) {
        if (v === 1) {
          body += '<circle cx="' + x + '" cy="250" r="62" fill="none" stroke="' + M + '" stroke-width="12"/>' + gemShape(x, 312, 16, id);
        } else if (v === 2) {
          body += gemShape(x, 210, 30, id) + '<circle cx="' + x + '" cy="210" r="40" fill="none" stroke="' + M + '" stroke-width="5" stroke-dasharray="3 6"/>';
        } else {
          body += '<path d="M' + x + ' 120c22 0 30 18 22 34-6 12-22 16-22 36" fill="none" stroke="' + M + '" stroke-width="6" stroke-linecap="round"/>' +
            '<circle cx="' + x + '" cy="196" r="9" fill="' + M + '"/>' + gemShape(x, 280, 40, id, "drop");
        }
      });
      body = shadow + body;
    } else if (spec.kind === "necklaces") {
      var chain = "M48 30C70 200 130 270 200 276S330 200 352 30";
      body = '<path d="' + chain + '" fill="none" stroke="' + M + '" stroke-width="5" stroke-dasharray="' + (v === 1 ? "10 5" : "3 4") + '" stroke-linecap="round"/>';
      if (v === 1) body += [150, 175, 200, 225, 250].map(function (x, i) { return gemShape(x, 258 + (i === 2 ? 20 : i % 2 ? 12 : 0), i === 2 ? 22 : 13, id); }).join("");
      else if (v === 2) body += '<circle cx="200" cy="312" r="34" fill="none" stroke="' + M + '" stroke-width="7"/>' + gemShape(200, 312, 18, id);
      else body += '<circle cx="200" cy="282" r="8" fill="' + M + '"/>' + gemShape(200, 332, 36, id, "drop");
    } else {
      body = shadow + '<ellipse cx="200" cy="270" rx="140" ry="96" fill="none" stroke="' + M + '" stroke-width="' + (v === 2 ? 22 : 10) + '"/>';
      var n = v === 1 ? 14 : v === 2 ? 1 : 9;
      for (var k = 0; k < n; k++) {
        var a = Math.PI * 2 * k / n + Math.PI / 2;
        var gx = 200 + 140 * Math.cos(a), gy = 270 + 96 * Math.sin(a);
        body += v === 2 ? gemShape(200, 366, 22, id) : gemShape(gx, gy, v === 1 ? 10 : 15, id);
      }
    }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><defs>' + defs + '</defs><rect width="400" height="500" fill="url(#b' + id + ')"/>' +
      '<g transform="translate(0 20)">' + body + "</g></svg>";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  window.TKArt = { icon: icon, art: art, icons: Object.keys(P) };
})();
