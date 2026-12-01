/* Sticker decor for the home page. Plain JS, no libraries.
   The markup holds every sticker in _data/stickers.csv, with its dates and side. Each day
   shows only a few of them (PER_SIDE a side), picked by the date from those live today, so
   the page stays calm and changes from day to day. When dated ones (a season, such as the
   holidays) are live, they come first. ?day=2026-12-24 previews another day.
   Two tidy columns in the side margins, never over the content: the left one beside the
   intro and below the map, the right one below the map (the orbit face fills the right
   of the intro). All shown stickers share one height, evenly spaced. */
(function () {
  var layer = document.querySelector(".stickers");
  var main = document.querySelector("main");
  if (!layer || !main) return;

  var PER_SIDE = 3;
  var pool = Array.prototype.slice.call(layer.querySelectorAll(".stk"));

  // Today's picks: a shuffle seeded by the date, the same for everyone all day.
  var day = (location.search.match(/[?&]day=(\d{4}-\d{2}-\d{2})/) || [])[1] ||
    new Date().toLocaleDateString("en-CA");   // YYYY-MM-DD, the visitor's own date
  var seed = 0;
  for (var c = 0; c < day.length; c++) seed = (seed * 31 + day.charCodeAt(c)) >>> 0;
  function rand() {   // mulberry32
    seed = (seed + 0x6D2B79F5) >>> 0;
    var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  // Is today inside [start, end]? Blank is open. MM-DD repeats yearly and may wrap New Year.
  function live(s) {
    var a = s.dataset.start || "", b = s.dataset.end || "";
    if (a.length === 5 || b.length === 5) {
      var md = day.slice(5);
      a = a.slice(-5) || "01-01"; b = b.slice(-5) || "12-31";
      return a <= b ? (md >= a && md <= b) : (md >= a || md <= b);
    }
    return (!a || day >= a) && (!b || day <= b);
  }
  function shuffle(list) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1)), tmp = list[i];
      list[i] = list[j]; list[j] = tmp;
    }
    return list;
  }
  var today = pool.filter(live);
  var dated = shuffle(today.filter(function (s) { return s.dataset.start || s.dataset.end; }));
  var open = shuffle(today.filter(function (s) { return !(s.dataset.start || s.dataset.end); }));
  var leftCol = [], rightCol = [];
  dated.concat(open).forEach(function (s) {   // fill both columns, keeping any fixed side
    var side = s.dataset.side;
    if (side !== "r" && leftCol.length < PER_SIDE && (side === "l" || leftCol.length <= rightCol.length)) leftCol.push(s);
    else if (side !== "l" && rightCol.length < PER_SIDE) rightCol.push(s);
    else if (side !== "r" && leftCol.length < PER_SIDE) leftCol.push(s);
  });
  var picks = leftCol.concat(rightCol);
  var CONTENT = 1000;  // px, the text column (main's width)
  var EDGE = 10;       // px kept clear at the window's edge and beside the content
  var MAX_H = 130, MIN_H = 80, GAP = 28;

  function span(sel) {
    var el = document.querySelector(sel);
    if (!el) return null;
    var r = el.getBoundingClientRect();
    return { top: r.top + window.scrollY, bottom: r.bottom + window.scrollY };
  }
  function ratio(s) { return (s.getAttribute("width") / s.getAttribute("height")) || 0.72; }

  // Share n stickers among the spans by length, then space each span's share evenly.
  function slots(spans, n) {
    var total = spans.reduce(function (a, s) { return a + s.bottom - s.top; }, 0);
    var counts = spans.map(function (s) { return Math.floor(n * (s.bottom - s.top) / total); });
    var left = n - counts.reduce(function (a, c) { return a + c; }, 0);
    spans.map(function (s, i) { return [n * (s.bottom - s.top) / total - counts[i], i]; })
      .sort(function (a, b) { return b[0] - a[0]; })
      .slice(0, left).forEach(function (x) { counts[x[1]]++; });
    var out = [], pitch = Infinity;
    spans.forEach(function (s, i) {
      var step = (s.bottom - s.top) / counts[i];
      if (counts[i]) pitch = Math.min(pitch, step);
      for (var k = 0; k < counts[i]; k++) out.push(s.top + step * (k + 0.5));
    });
    return { centers: out, pitch: pitch };
  }

  function layout() {
    pool.forEach(function (s) { s.classList.remove("on"); });
    var vw = document.documentElement.clientWidth;
    var margin = (vw - CONTENT) / 2;
    var about = span("#about"), atlas = span(".atlas"), now = span("#now"), reading = span("#reading");
    if (!about || !atlas || !now || !reading || margin < 60) return;

    var bottom = reading.bottom;
    var L = slots([about, { top: now.top, bottom: bottom }], leftCol.length);
    var R = slots([{ top: now.top, bottom: bottom }], rightCol.length);

    // One height for every sticker: the tightest column and the widest sticker decide it.
    var maxW = margin - 2 * EDGE;
    var widest = Math.max.apply(null, picks.map(ratio));
    var h = Math.min(MAX_H, L.pitch - GAP, R.pitch - GAP, maxW / widest);
    if (h < MIN_H) return;

    var o = layer.getBoundingClientRect(), ox = o.left, oy = o.top + window.scrollY;
    function put(list, centers, cx, tilt) {
      list.forEach(function (s, i) {
        var w = h * ratio(s);
        s.style.width = Math.round(w) + "px";
        s.style.left = Math.round(cx - w / 2 - ox) + "px";
        s.style.top = Math.round(centers[i] - h / 2 - oy) + "px";
        s.style.setProperty("--r", (i % 2 ? tilt : -tilt) + "deg");
        s.classList.add("on");
      });
    }
    put(leftCol, L.centers, margin / 2, 3);
    put(rightCol, R.centers, vw - margin / 2, -3);
  }

  var queued = false;
  function relayout() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; layout(); });
  }
  // A click opens the sticker on its own spot on the stickers page (/stickers/#<file name>).
  layer.addEventListener("click", function (e) {
    var s = e.target.closest(".stk");
    if (s) location.href = "/stickers/#" + s.getAttribute("src").split("/").pop().replace(/\.webp$/, "");
  });
  window.addEventListener("resize", relayout);
  window.addEventListener("load", relayout);
  // The page grows when fonts, images and the map load; follow it.
  if ("ResizeObserver" in window) new ResizeObserver(relayout).observe(main);
  layout();
})();
