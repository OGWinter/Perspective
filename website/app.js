"use strict";
(() => {
  // preview/runtime.ts
  var owner = null;
  var listener = null;
  var writes = [];
  var queue = /* @__PURE__ */ new Set();
  var settled = [];
  var scheduled = false;
  var schedule = () => {
    if (!scheduled) {
      scheduled = true;
      queueMicrotask(flush);
    }
  };
  function flush() {
    for (let guard = 0; guard < 100; guard++) {
      if (writes.length) {
        const w = writes;
        writes = [];
        w.forEach((f) => f());
      }
      if (queue.size) {
        const q = [...queue];
        queue.clear();
        q.forEach((c) => {
          if (!c.dead) run(c);
        });
        continue;
      }
      if (settled.length) {
        const s = settled;
        settled = [];
        s.forEach((f) => f());
        continue;
      }
      if (!writes.length) break;
    }
    scheduled = false;
  }
  var comp = (fn, kind) => {
    const c = { fn, deps: /* @__PURE__ */ new Set(), cleanups: [], kids: [], owner, dead: false, kind, dirty: true };
    owner?.kids.push(c);
    return c;
  };
  var clean = (c) => {
    c.kids.forEach((k) => {
      k.dead = true;
      clean(k);
    });
    c.kids = [];
    c.cleanups.splice(0).forEach((f) => f());
    c.deps.forEach((d) => d.delete(c));
    c.deps.clear();
  };
  var run = (c) => {
    clean(c);
    const o = owner, l = listener;
    owner = c;
    listener = c;
    c.dirty = false;
    try {
      c.fn();
    } finally {
      owner = o;
      listener = l;
    }
  };
  var untrack = (f) => {
    const l = listener;
    listener = null;
    try {
      return f();
    } finally {
      listener = l;
    }
  };
  function createSignal(value) {
    const subs = /* @__PURE__ */ new Set();
    let next2 = value;
    return [
      () => {
        if (listener) {
          subs.add(listener);
          listener.deps.add(subs);
        }
        return value;
      },
      (v) => {
        next2 = typeof v === "function" ? v(next2) : v;
        writes.push(() => {
          if (Object.is(next2, value)) return;
          value = next2;
          notify(subs);
        });
        schedule();
      }
    ];
  }
  var notify = (subs) => [...subs].forEach((c) => {
    if (c.kind === 1) {
      if (!c.dirty) {
        c.dirty = true;
        c.subs && notify(c.subs);
      }
    } else queue.add(c);
  });
  function createMemo(fn) {
    let v;
    const subs = /* @__PURE__ */ new Set();
    const c = comp(() => {
      v = fn();
    }, 1);
    c.subs = subs;
    return () => {
      if (c.dirty) run(c);
      if (listener) {
        subs.add(listener);
        listener.deps.add(subs);
      }
      return v;
    };
  }
  var renderEffect = (fn) => run(comp(fn, 0));
  function createEffect(compute, apply) {
    let undo;
    const c = comp(() => {
      const v = compute();
      const me = c;
      settled.push(() => {
        if (me.dead) return;
        undo?.();
        undo = untrack(() => apply(v));
      });
      schedule();
    }, 0);
    owner?.cleanups.push(() => {
      undo?.();
    });
    run(c);
  }
  function onSettled(f) {
    const o = owner;
    settled.push(() => {
      if (o?.dead) return;
      const u = untrack(f);
      if (u) o?.cleanups.push(u);
    });
    schedule();
  }
  var SVG = new Set("svg g path rect circle ellipse line polyline polygon defs clipPath pattern use text tspan mask symbol linearGradient radialGradient stop".split(" "));
  var PROPS = /* @__PURE__ */ new Set(["value", "checked", "muted"]);
  var cls = (v) => !v ? "" : typeof v === "string" ? v : Array.isArray(v) ? v.map(cls).filter(Boolean).join(" ") : Object.entries(v).filter((e) => e[1]).map((e) => e[0]).join(" ");
  var isGetter = (o, k) => !!Object.getOwnPropertyDescriptor(o, k)?.get;
  function setAttr(el3, k, v) {
    if (k === "class") el3.setAttribute("class", cls(v));
    else if (k === "style" && v && typeof v === "object") {
      for (const [a, b] of Object.entries(v)) {
        if (b == null) el3.style.removeProperty(a);
        else el3.style.setProperty(a, String(b));
      }
    } else if (PROPS.has(k)) el3[k] = v;
    else if (v == null || v === false) el3.removeAttribute(k);
    else el3.setAttribute(k, v === true ? "" : String(v));
  }
  function h(tag, props, ...kids) {
    const el3 = SVG.has(tag) ? document.createElementNS("http://www.w3.org/2000/svg", tag) : document.createElement(tag);
    for (const k in props) {
      if (k === "ref") untrack(() => props[k](el3));
      else if (/^on[A-Z]/.test(k)) {
        const f = props[k];
        el3.addEventListener(k.slice(2).toLowerCase(), (e) => {
          f(e);
        });
      } else if (isGetter(props, k)) renderEffect(() => setAttr(el3, k, props[k]));
      else setAttr(el3, k, props[k]);
    }
    kids.forEach((k) => insert(el3, k));
    return el3;
  }
  var flat = (v) => v == null || typeof v === "boolean" ? [] : Array.isArray(v) ? v.flatMap(flat) : v instanceof Node ? [v] : [document.createTextNode(String(v))];
  function insert(parent, v) {
    if (typeof v === "function") {
      const end = document.createComment("");
      parent.appendChild(end);
      let cur = [];
      renderEffect(() => {
        let x = v;
        while (typeof x === "function") x = x();
        const frag = document.createDocumentFragment();
        const box = [];
        (Array.isArray(x) ? x : [x]).forEach((i) => {
          if (typeof i === "function") {
            insert(frag, i);
          } else flat(i).forEach((n) => frag.appendChild(n));
        });
        box.push(...Array.from(frag.childNodes));
        cur.forEach((n) => {
          if (!box.includes(n)) n.remove();
        });
        end.parentNode.insertBefore(frag, end);
        cur = box;
      });
    } else if (Array.isArray(v)) v.forEach((i) => insert(parent, i));
    else flat(v).forEach((n) => parent.appendChild(n));
  }
  var createComponent = (C, p) => untrack(() => C(p));
  function render(f, el3) {
    insert(el3, untrack(f));
    flush();
    return () => {
      el3.textContent = "";
    };
  }
  function For(p) {
    return () => {
      const l = p.each;
      return untrack(() => l.map((x, i) => p.children(x, () => i)));
    };
  }
  function Show(p) {
    const on = createMemo(() => !!p.when);
    return () => {
      const o = on();
      return untrack(() => {
        if (!o) return p.fallback;
        const c = p.children;
        return typeof c === "function" && c.length ? c(() => p.when) : c;
      });
    };
  }
  function Match(p) {
    return p;
  }
  function Switch(p) {
    const ms = [].concat(p.children);
    const idx = createMemo(() => ms.findIndex((m) => m.when));
    return () => {
      const i = idx();
      return untrack(() => i < 0 ? p.fallback : ms[i].children);
    };
  }

  // src/lib/env.ts
  var mq = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
  var reducedMotion = () => !!mq?.matches;
  var coarse = () => matchMedia("(hover: none), (pointer: coarse)").matches;
  var clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  var lerp = (a, b, t) => a + (b - a) * t;
  var damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
  var store = {
    get(k) {
      try {
        return localStorage.getItem("p77:" + k);
      } catch {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem("p77:" + k, v);
      } catch {
      }
    }
  };
  function loop(el3, frame) {
    let raf = 0, last = 0, seen = false, dead = false;
    const tick = (now2) => {
      raf = 0;
      const dt = Math.min(0.05, last ? (now2 - last) / 1e3 : 0.016);
      last = now2;
      frame(now2 / 1e3, dt);
      want();
    };
    const want = () => {
      if (!raf && seen && !document.hidden && !dead) raf = requestAnimationFrame(tick);
    };
    const io2 = new IntersectionObserver((e) => {
      seen = e[e.length - 1].isIntersecting;
      last = 0;
      want();
    }, { rootMargin: "-1px" });
    io2.observe(el3);
    const vis = () => {
      last = 0;
      want();
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      io2.disconnect();
      document.removeEventListener("visibilitychange", vis);
    };
  }
  function fit(c, maxDpr, on) {
    const go2 = () => {
      const r = c.getBoundingClientRect();
      const d = Math.min(maxDpr, devicePixelRatio || 1);
      const w = Math.max(1, r.width), h2 = Math.max(1, r.height);
      c.width = Math.round(w * d);
      c.height = Math.round(h2 * d);
      on(w, h2, d);
    };
    const ro = new ResizeObserver(go2);
    ro.observe(c);
    go2();
    return () => ro.disconnect();
  }
  var pointer = { x: -1, y: -1, moved: 0, down: false };
  if (typeof window !== "undefined") {
    const set2 = (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.moved = performance.now();
    };
    addEventListener("pointermove", set2, { passive: true });
    addEventListener("pointerdown", (e) => {
      set2(e);
      pointer.down = true;
    }, { passive: true });
    addEventListener("pointerup", () => {
      pointer.down = false;
    }, { passive: true });
    addEventListener("pointercancel", () => {
      pointer.down = false;
    }, { passive: true });
  }

  // src/site.config.ts
  var site = {
    name: "Perspective2077",
    /** 3D models, made by the scripts in tools/. A gzipped base64 .json copy works too. */
    watcher: "models/watcher.glb",
    netrunner: "models/netrunner.glb",
    pianist: "models/pianist.glb",
    /** What the pianist's fingers play: the real notes of each built-in tape. */
    notes: "audio/notes.json",
    /** What only the first prototype uses: the android, the person at the wall, and the faces and hands in it. */
    prototype1: { android: "models/android.glb", walker: "models/walker.glb", shapes: "models/shapes.json" },
    /** Empty = the built-in synthesised sound. Put a file you own here (say 'audio/wall.mp3') to loop that at the wall instead. */
    wallSound: "",
    links: {
      kofi: "https://ko-fi.com/perspective2077",
      github: { label: "Perspective2077", url: "https://github.com/Perspective2077" },
      discord: { label: "Perspective2077", id: "788593763722854440", url: "https://discord.com/users/788593763722854440" }
    },
    donate: {
      /** Replace public/img/donate-qr.svg with your real payment QR, or point this at another file. */
      qr: "img/donate-qr.svg",
      currency: { code: "INR", symbol: "₹", min: 50, max: 5e3, step: 50, start: 500 },
      /** Your server route that creates a Razorpay order. Empty = demo mode. The secret key stays on the server. */
      orderEndpoint: "",
      /** Publishable key id only (rzp_test_…). Never put the key secret here. */
      razorpayKeyId: "rzp_test_REPLACE_ME"
    },
    contact: {
      /** Free key from web3forms.com. While it is the placeholder the form runs as a demo and sends nothing. */
      web3formsKey: "YOUR_WEB3FORMS_ACCESS_KEY",
      endpoint: "https://api.web3forms.com/submit"
    },
    /** Which transition each route uses when the footer switch is on "Mix". */
    transitions: { me: "glitch", "more-me": "crt", donate: "network", contact: "network", "404": "glitch" }
  };

  // src/content/routes.ts
  var routes = [
    { name: "me", label: "Me", color: "#C6FF1A", ink: "#000000", note: "A watcher, a billboard, a netrunner" },
    { name: "more-me", label: "More me", color: "#EDEEE8", ink: "#000000", note: "Music, movies, games" },
    { name: "donate", label: "Donate", color: "#FF2E88", ink: "#000000", note: "Ko-fi, QR code, custom amount" },
    { name: "contact", label: "Contact", color: "#1B2BFF", ink: "#FFFFFF", note: "Form, GitHub, Discord" }
  ];
  var wall = { name: "404", label: "The wall", color: "#FF1F2D", ink: "#FFFFFF", note: "Nothing past here" };
  var routeInfo = (n) => routes.find((r) => r.name === n) ?? wall;

  // src/scenes/transitions.ts
  var io = (t) => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  var out = (t) => 1 - (1 - t) ** 3;
  var face = (px, stretch = "normal") => `900 ${stretch === "normal" ? "" : stretch + " "}${px}px Anybody, "Archivo Black", sans-serif`;
  var styles = {
    /** Slats slam in from both sides with their colour channels out of register, then slide off. */
    glitch: { ms: 820, mid: 0.52, draw({ g, w, h: h2, rnd: rnd2, color, ink, to }, p) {
      const n = 9, sh = Math.ceil(h2 / n), inn = p < 0.52;
      for (const [tint, lag] of [["#19E3FF", 0.05], ["#FF2E88", 0.025], [color, 0]]) {
        g.fillStyle = tint;
        for (let i = 0; i < n; i++) {
          const dir = i % 2 ? 1 : -1, d = rnd2[i] * 0.16;
          const q = inn ? io(clamp((p + lag - d) / 0.3)) : 1 - io(clamp((p - 0.56 - lag - d) / 0.22));
          if (q <= 0) continue;
          const ww = w * q;
          g.fillRect(inn === dir > 0 ? 0 : w - ww, i * sh, ww + 1, sh + 1);
        }
      }
      const a = p > 0.28 && p < 0.72;
      if (!a) return;
      const size = Math.min(w / (to.length * 0.72), h2 * 0.42);
      g.font = face(size, "expanded");
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = ink;
      for (let i = 0; i < n; i++) {
        const jump = Math.abs(p - 0.5) > 0.08 ? (rnd2[(i + Math.floor(p * 24)) % rnd2.length] - 0.5) * w * 0.12 : 0;
        g.save();
        g.beginPath();
        g.rect(0, i * sh, w, sh);
        g.clip();
        g.fillText(to, w / 2 + jump, h2 / 2 + size * 0.04, w * 0.94);
        g.restore();
      }
    } },
    /** A route is negotiated hop by hop; the cells it passes through close over the old page. */
    network: { ms: 980, mid: 0.6, draw({ g, w, h: h2, rnd: rnd2, color, from, to }, p) {
      const cols = w < 700 ? 6 : 12, s = Math.ceil(w / cols), rows = Math.ceil(h2 / s);
      const inn = p < 0.6;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const d = x / cols * 0.62 + rnd2[(x * 7 + y * 13) % rnd2.length] * 0.2;
        const q = inn ? clamp((p / 0.42 - d) / 0.22) : 1 - clamp(((p - 0.64) / 0.34 - d) / 0.2);
        if (q <= 0) continue;
        const e = s * (1 - q) * 0.5;
        g.fillStyle = "#000";
        g.fillRect(x * s + e, y * s + e, s - 2 * e + 1, s - 2 * e + 1);
      }
      if (p < 0.12 || p > 0.8) return;
      const k = clamp((p - 0.12) / 0.42), pts = 7, y0 = h2 * 0.5, px = Math.min(w * 0.08, 90), W = w - px * 2;
      g.globalAlpha = p > 0.7 ? 1 - (p - 0.7) / 0.1 : 1;
      g.lineWidth = 2;
      g.strokeStyle = "#EDEEE8";
      g.fillStyle = color;
      g.beginPath();
      const pos = (i) => [px + W * i / (pts - 1), y0 + (i % (pts - 1) ? (rnd2[i + 3] - 0.5) * h2 * 0.34 : 0)];
      for (let i = 0; i < pts; i++) {
        const f = k * (pts - 1);
        if (i > f + 1) break;
        const [x, y] = pos(i);
        if (!i) g.moveTo(x, y);
        else {
          const [a, b] = pos(i - 1), t = clamp(f - i + 1);
          g.lineTo(a + (x - a) * t, b + (y - b) * t);
        }
      }
      g.stroke();
      for (let i = 0; i < pts; i++) if (k * (pts - 1) >= i - 0.02) {
        const [x, y] = pos(i), r = i % (pts - 1) ? 7 : 14;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      g.fillStyle = "#EDEEE8";
      g.font = '500 13px "Martian Mono", monospace';
      g.textBaseline = "alphabetic";
      g.textAlign = "left";
      g.fillText(from, px - 14, y0 + 40);
      g.textAlign = "right";
      if (k > 0.9) g.fillText(to, w - px + 14, y0 + 40);
      g.textAlign = "left";
      g.font = face(Math.min(w * 0.1, 88), "expanded");
      g.fillText(String(Math.round(k * 100)), px - 14, h2 - px);
    } },
    /** The picture collapses to a line, the tube goes dark, the next page opens from the line. */
    crt: { ms: 860, mid: 0.5, draw({ g, w, h: h2, rnd: rnd2, color }, p) {
      const close = p < 0.5 ? out(clamp(p / 0.3)) : 1 - io(clamp((p - 0.6) / 0.36));
      const bar = h2 / 2 * close;
      g.fillStyle = "#000";
      g.fillRect(0, 0, w, bar + 1);
      g.fillRect(0, h2 - bar - 1, w, bar + 2);
      if (close > 0.96) {
        const q = p < 0.5 ? 1 - io(clamp((p - 0.3) / 0.18)) : io(clamp((p - 0.5) / 0.1));
        const ww = Math.max(6, w * q);
        g.fillStyle = color;
        g.fillRect((w - ww) / 2, h2 / 2 - 5, ww, 10);
        g.fillStyle = "#fff";
        g.fillRect((w - ww) / 2, h2 / 2 - 1.5, ww, 3);
      } else {
        g.fillStyle = "#fff";
        g.fillRect(0, bar - 2, w, 3);
        g.fillRect(0, h2 - bar - 1, w, 3);
        g.fillStyle = "rgba(0,0,0,.34)";
        for (let y = bar; y < h2 - bar; y += 4) g.fillRect(0, y, w, 2);
        g.fillStyle = color;
        for (let i = 0; i < 5; i++) {
          const y = bar + (h2 - 2 * bar) * rnd2[(i + Math.floor(p * 18)) % rnd2.length];
          g.fillRect(rnd2[i + 4] * w * 0.6, y, w * 0.4 * rnd2[i + 9], 3);
        }
      }
    } }
  };
  var canvas = null;
  function playTransition(style, from, to, swap) {
    return new Promise((done) => {
      canvas ??= Object.assign(document.createElement("canvas"), { className: "transition-layer", ariaHidden: "true" });
      document.body.append(canvas);
      const w = innerWidth, h2 = innerHeight, d = Math.min(1.5, devicePixelRatio || 1);
      canvas.width = w * d;
      canvas.height = h2 * d;
      const g = canvas.getContext("2d");
      if (!g) {
        swap();
        canvas.remove();
        done();
        return;
      }
      const a = routeInfo(from), b = routeInfo(to), s = styles[style] ?? styles.glitch;
      const c = { g, w, h: h2, from: a.label, to: b.label, color: b.color, ink: b.ink, rnd: Array.from({ length: 97 }, Math.random) };
      let start = 0, swapped = false;
      const finish = () => {
        if (!swapped) {
          swapped = true;
          swap();
        }
        canvas?.remove();
        done();
      };
      const guard = setTimeout(() => {
        cancelAnimationFrame(raf);
        finish();
      }, s.ms + 1500);
      const tick = (now2) => {
        start ||= now2;
        const p = Math.min(1, (now2 - start) / s.ms);
        g.setTransform(d, 0, 0, d, 0, 0);
        g.globalAlpha = 1;
        g.clearRect(0, 0, w, h2);
        s.draw(c, swapped ? p : Math.min(p, s.mid));
        if (!swapped && p >= s.mid) {
          swapped = true;
          swap();
          start = performance.now() - s.mid * s.ms;
        }
        if (p < 1) raf = requestAnimationFrame(tick);
        else {
          clearTimeout(guard);
          finish();
        }
      };
      let raf = requestAnimationFrame(tick);
    });
  }

  // src/lib/router.ts
  var names = ["me", "more-me", "donate", "contact", "404"];
  var read = () => {
    const h2 = location.hash.slice(1);
    return !h2 ? "me" : names.includes(h2) ? h2 : "404";
  };
  var [route, setRoute] = createSignal(read());
  var saved = store.get("transition");
  var [transitionChoice, setChoice] = createSignal(saved ?? "mix");
  var chooseTransition = (c) => {
    setChoice(c);
    store.set("transition", c);
  };
  var href = (n) => "#" + n;
  var go = (n) => {
    if (read() !== n) location.hash = n;
  };
  var shown = read();
  var busy = false;
  async function change() {
    if (busy || read() === shown) return;
    busy = true;
    const from = shown;
    const swap = () => {
      shown = read();
      setRoute(shown);
      flush();
      scrollTo({ top: 0, behavior: "instant" });
      document.getElementById("main")?.focus({ preventScroll: true });
    };
    if (reducedMotion()) swap();
    else {
      const c = transitionChoice();
      const to = read();
      await playTransition(c === "mix" ? site.transitions[to] : c, from, to, swap);
    }
    busy = false;
    if (read() !== shown) void change();
  }
  async function flip(swap) {
    if (busy) return;
    busy = true;
    const act = () => {
      swap();
      flush();
    };
    if (reducedMotion()) act();
    else {
      const c = transitionChoice();
      await playTransition(c === "mix" ? site.transitions[shown] : c, shown, shown, act);
    }
    busy = false;
    if (read() !== shown) void change();
  }
  addEventListener("hashchange", () => void change());

  // src/lib/decode.ts
  var SET = "ABCDEFGHKMNPRSTVXYZ0123456789/<>=+*#";
  function decode(el3, text, delay = 0, ms = 520) {
    if (reducedMotion()) {
      el3.textContent = text;
      return () => {
      };
    }
    let raf = 0;
    const t0 = performance.now() + delay;
    el3.textContent = " ";
    const tick = (now2) => {
      const p = (now2 - t0) / ms;
      if (p >= 1) {
        el3.textContent = text;
        return;
      }
      if (p > 0) {
        const n = Math.floor(p * text.length);
        let s = text.slice(0, n);
        for (let i = n; i < Math.min(text.length, n + 7); i++) s += text[i] === " " ? " " : SET[Math.floor(Math.random() * SET.length)];
        el3.textContent = s;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }

  // src/lib/version.ts
  var [version, set] = createSignal(store.get("prototype") === "1" ? 1 : 2);
  var setVersion = (v) => {
    set(v);
    store.set("prototype", String(v));
  };

  // src/content/music.ts
  var tracks = [
    { id: "moonlight", title: "Moonlight Sonata", artist: "Beethoven, first movement", src: "audio/moonlight.mp3", colors: ["#EDEEE8", "#8FA2FF", "#0B0A1E"], art: "moon", note: "The opening bars, arranged to loop" },
    { id: "brick-phone", title: "Brick phone", artist: "House tape, rap", src: "audio/brick-phone.mp3", colors: ["#FF4B14", "#FCEE0A", "#1A0500"], art: "phone", note: "84 bpm, 808s, a choir through a bad speaker" },
    { id: "riot-grid", title: "Riot grid", artist: "House tape, punk", src: "audio/riot-grid.mp3", colors: ["#FF2E88", "#FFFFFF", "#1C0010"], art: "grid", note: "178 bpm, three chords, one minute" },
    { id: "last-train", title: "Last train", artist: "House tape, synth", src: "audio/last-train.mp3", colors: ["#19E3FF", "#C6FF1A", "#00141A"], art: "train", note: "100 bpm, for walking home at night" }
  ];
  var rotation = [
    { name: "The Eminence in Shadow OST", line: "The reason someone is playing piano under a moon." },
    { name: "Kanye West", line: "Loud, strange, never the same record twice." },
    { name: "Rap and hip-hop", line: "Drums first, everything else after.", track: "brick-phone" },
    { name: "Punk", line: "Finished before you get tired of it.", track: "riot-grid" },
    { name: "Cool tunes", line: "No genre. If it moves, it goes on the tape.", track: "last-train" }
  ];

  // src/content/movies.ts
  var movies = [
    { title: "Akira", year: "1988", by: "Katsuhiro Otomo", line: "A city that keeps getting rebuilt on top of its own explosion.", cover: "blast" },
    { title: "Ghost in the Shell", year: "1995", by: "Mamoru Oshii", line: "If every part of you can be swapped out, which part is asking the question?", cover: "ripple" },
    { title: "Innocence", year: "2004", by: "Mamoru Oshii", line: "The quieter, stranger second look at the same world.", cover: "lantern" }
  ];

  // src/content/games.ts
  var games = [
    { title: "Cyberpunk 2077", year: "2020", by: "CD Projekt Red", line: "Half of my name comes from here. So does the taste for yellow.", cover: "towers" },
    { title: "Phantom Liberty", year: "2023", by: "CD Projekt Red", line: "Spies, a walled-off district, and nobody telling you the whole truth.", cover: "spire" },
    { title: "Marathon", year: "2026", by: "Bungie", line: "Flat colour, hard edges, type the size of a building. This site took notes.", cover: "runner" }
  ];

  // src/lib/audio.ts
  var el = new Audio();
  el.preload = "none";
  var [list, setList] = createSignal(tracks);
  var [index, setIndex] = createSignal(0);
  var [playing, setPlaying] = createSignal(false);
  var [loading, setLoading] = createSignal(false);
  var [time, setTime] = createSignal(0);
  var [duration, setDuration] = createSignal(0);
  var [volume, setVol] = createSignal(Number(store.get("volume") ?? 0.8));
  var [error, setError] = createSignal("");
  var current = () => list()[index()] ?? list()[0];
  el.volume = volume();
  var ctx = null;
  var an = null;
  var fine = null;
  var loaded = "";
  var bins = new Uint8Array(256);
  var blobs = /* @__PURE__ */ new Map();
  function graph() {
    if (ctx) {
      void ctx.resume();
      return;
    }
    try {
      ctx = new AudioContext();
      an = ctx.createAnalyser();
      an.fftSize = 512;
      an.smoothingTimeConstant = 0.72;
      an.minDecibels = -78;
      an.maxDecibels = -18;
      const src = ctx.createMediaElementSource(el);
      src.connect(an);
      an.connect(ctx.destination);
      fine = ctx.createAnalyser();
      fine.fftSize = 8192;
      fine.smoothingTimeConstant = 0.35;
      fine.minDecibels = -80;
      fine.maxDecibels = -15;
      src.connect(fine);
    } catch {
      ctx = null;
      an = null;
    }
  }
  function spectrum() {
    if (an && !el.paused) an.getByteFrequencyData(bins);
    else for (let i = 0; i < bins.length; i++) bins[i] = bins[i] * 0.9;
    return bins;
  }
  function level(from, to) {
    let s = 0;
    for (let i = from; i < to; i++) s += bins[i];
    return s / (to - from) / 255;
  }
  var position = () => el.currentTime;
  var wide = new Uint8Array(4096);
  var was = new Float32Array(128);
  function heard() {
    if (!fine || !ctx || el.paused) return [];
    fine.getByteFrequencyData(wide);
    const hz = ctx.sampleRate / fine.fftSize, up = [];
    for (let k = 36; k <= 88; k++) {
      const f = 440 * 2 ** ((k - 69) / 12) / hz, a = Math.floor(f), v = Math.max(wide[a], wide[a + 1]), side = (wide[Math.max(0, a - 4)] + wide[a + 5]) / 2, rise = v - was[k];
      was[k] = was[k] * 0.6 + v * 0.4;
      if (v > 70 && rise > 16 && v > side * 1.04) up.push([rise, k]);
    }
    return up.sort((a, b) => b[0] - a[0]).slice(0, 3).map((u) => u[1]);
  }
  async function resolve(t) {
    if (/^blob:/.test(t.src)) return t.src;
    const hit = blobs.get(t.id);
    if (hit) return hit;
    try {
      const r = await fetch(t.src);
      if (!r.ok) throw new Error(String(r.status));
      const u = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: "audio/mpeg" }));
      blobs.set(t.id, u);
      return u;
    } catch {
      return t.src;
    }
  }
  var ask = 0;
  async function play(i = index(), l = list()) {
    const t = l[i];
    if (!t) return;
    graph();
    setError("");
    setIndex(i);
    const me = ++ask;
    if (loaded !== t.id) {
      el.pause();
      setTime(0);
      setDuration(0);
      setLoading(true);
      const src = await resolve(t);
      if (me !== ask) return;
      el.src = src;
      loaded = t.id;
    }
    try {
      await el.play();
    } catch (e) {
      if (me === ask && e.name !== "AbortError") setError("This track would not play. Try another one.");
    }
    if (me === ask) setLoading(false);
  }
  var pause = () => {
    ask++;
    setLoading(false);
    el.pause();
  };
  var toggle = () => el.paused ? play() : pause();
  var playId = (id) => {
    const i = list().findIndex((t) => t.id === id);
    if (i >= 0) {
      if (current().id === id && !el.paused) pause();
      else void play(i);
    }
  };
  var step = (d) => {
    const n = list().length;
    void play((index() + d + n) % n);
  };
  var next = () => step(1);
  var prev = () => {
    if (el.currentTime > 3) {
      el.currentTime = 0;
    } else step(-1);
  };
  var seek = (s) => {
    if (Number.isFinite(el.duration)) {
      el.currentTime = s;
      setTime(s);
    }
  };
  var setVolume = (v) => {
    el.volume = v;
    setVol(v);
    store.set("volume", String(v));
  };
  function addFiles(files) {
    const ok = Array.from(files).filter((f) => f.type.startsWith("audio/") || /\.(mp3|wav|ogg|flac|m4a|aac|opus)$/i.test(f.name));
    if (!ok.length) {
      setError("That is not an audio file. Pick an mp3, wav, ogg or flac.");
      return;
    }
    const add = ok.map((f, i) => ({ id: `file-${Date.now()}-${i}`, title: f.name.replace(/\.[^.]+$/, ""), artist: "Your file", src: URL.createObjectURL(f), colors: ["#EDEEE8", "#FF4B14", "#141414"], art: "file", note: "Stays on this device" }));
    const l = [...list(), ...add];
    setList(l);
    void play(l.length - add.length, l);
  }
  el.addEventListener("play", () => setPlaying(true));
  el.addEventListener("pause", () => setPlaying(false));
  el.addEventListener("timeupdate", () => setTime(el.currentTime));
  el.addEventListener("durationchange", () => setDuration(Number.isFinite(el.duration) ? el.duration : 0));
  el.addEventListener("ended", next);
  var clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

  // src/components/Radio.tsx
  function Cassette(p) {
    const done = () => duration() ? time() / duration() : 0;
    const reel = (cx, r) => h("g", {}, h("circle", { cx, cy: "60", get r() {
      return r();
    }, fill: "#17120f" }), h("g", { class: "reel", style: { "transform-origin": `${cx}px 60px` } }, h("circle", { cx, cy: "60", r: "12", fill: "#EDEEE8" }), h("path", { fill: "#000", d: `M${cx - 2.5} 48h5v6h-5zM${cx - 2.5} 66h5v6h-5zM${cx - 12} 57.500h6v5h-6zM${cx + 6} 57.500h6v5h-6z` })));
    return h("svg", { get class() {
      return [p.class ?? "", { spin: playing() }];
    }, viewBox: "0 0 200 126", "aria-hidden": "true" }, h("path", { get fill() {
      return p.mini ? "currentColor" : current().colors[0];
    }, d: "M8 0h184l8 8v104l-14 14H14L0 112V8z" }), createComponent(Show, { get when() {
      return !p.mini;
    }, get children() {
      return [h("path", { get fill() {
        return current().colors[1];
      }, d: "M12 10h176v24H12z" }), h("path", { fill: "#000", d: "M12 86h176v5H12zM40 126l8-22h104l8 22z" }), h("path", { get fill() {
        return current().colors[0];
      }, d: "M62 111h7v7h-7zM131 111h7v7h-7zM96.500 108h7v7h-7z" })];
    } }), h("path", { get fill() {
      return p.mini ? "#000" : "#2a2b2e";
    }, d: "M30 40h140v40H30z" }), h("svg", { x: "34", y: "42", width: "132", height: "36", viewBox: "34 42 132 36" }, () => reel(62, () => 36 - done() * 17), () => reel(138, () => 19 + done() * 17)), h("path", { get fill() {
      return p.mini ? "currentColor" : current().colors[0];
    }, "fill-rule": "evenodd", d: "M12 36h176v48H12zM34 42v36h132V42z" }));
  }
  var Key = (p) => h("button", { type: "button", get class() {
    return ["key", { "key-wide": p.wide, "key-on": p.on }];
  }, get "aria-label"() {
    return p.label;
  }, onClick: () => p.act() }, h("svg", { viewBox: "0 0 24 24", class: "size-6", "aria-hidden": "true" }, h("path", { fill: "currentColor", get d() {
    return p.path;
  } })));
  var PLAY = "M6 3v18l15-9z";
  var PAUSE = "M5 3h5v18H5zM14 3h5v18h-5z";
  var PREV = "M4 3h4v18H4zM21 3v18L9 12z";
  var NEXT = "M16 3h4v18h-4zM3 3v18l12-9z";
  function FileButton(p) {
    return h("label", { get class() {
      return p.class ?? "file";
    } }, h("input", { type: "file", accept: "audio/*", multiple: true, class: "sr-only", onChange: (e) => {
      const i = e.currentTarget;
      if (i.files)
        addFiles(i.files);
      i.value = "";
    } }), h("span", {}, () => p.children));
  }
  function Radio() {
    const [open, setOpen] = createSignal(false);
    let box, btn;
    createEffect(open, (o) => {
      if (!o)
        return;
      const away = (e) => {
        if (!box.contains(e.target))
          setOpen(false);
      }, esc = (e) => {
        if (e.key === "Escape") {
          setOpen(false);
          btn.focus();
        }
      };
      addEventListener("pointerdown", away);
      addEventListener("keydown", esc);
      return () => {
        removeEventListener("pointerdown", away);
        removeEventListener("keydown", esc);
      };
    });
    return h("div", { ref: (e) => {
      box = e;
    }, class: "relative" }, h("button", { ref: (e) => {
      btn = e;
    }, type: "button", class: "chip px-3", get "aria-expanded"() {
      return open() ? "true" : "false";
    }, "aria-controls": "radio", get "aria-label"() {
      return open() ? "Close radio" : "Open radio";
    }, onClick: () => setOpen((o) => !o) }, createComponent(Cassette, { mini: true, class: "h-6 w-auto" })), h("section", { id: "radio", get class() {
      return ["radio", { open: open() }];
    }, "aria-label": "Radio", get inert() {
      return !open();
    } }, h("div", { class: "relative" }, createComponent(Cassette, { class: "block w-full" }), h("div", { class: "tape-label" }, h("b", {}, () => current().title), h("span", {}, () => current().artist))), h("div", { class: "flex items-center gap-3 px-1 pt-3" }, h("span", { class: "mono w-10" }, () => clock(time())), h("input", { id: "radio-seek", type: "range", class: "range grow", "aria-label": "Position", min: "0", get max() {
      return Math.max(1, Math.round(duration()));
    }, step: "1", get value() {
      return Math.round(time());
    }, onInput: (e) => seek(+e.currentTarget.value) }), h("span", { class: "mono w-10 text-right" }, () => clock(duration()))), h("div", { class: "mt-3 flex gap-1" }, createComponent(Key, { label: "Previous track", path: PREV, act: prev }), createComponent(Key, { wide: true, get on() {
      return playing();
    }, get label() {
      return playing() ? "Pause" : "Play";
    }, get path() {
      return playing() ? PAUSE : PLAY;
    }, act: () => void toggle() }), createComponent(Key, { label: "Next track", path: NEXT, act: next })), h("div", { class: "mt-3 flex items-center gap-3 px-1" }, h("label", { for: "radio-vol", class: "text-sm" }, "Volume"), h("input", { id: "radio-vol", type: "range", class: "range grow", min: "0", max: "1", step: "0.01", get value() {
      return volume();
    }, onInput: (e) => setVolume(+e.currentTarget.value) })), h("ul", { class: "mt-3" }, createComponent(For, { get each() {
      return list();
    }, get children() {
      return (t, i) => h("li", {}, h("button", { type: "button", get class() {
        return ["tape-row", { on: current().id === t.id }];
      }, onClick: () => void play(i()) }, h("span", { class: "size-3 shrink-0", get style() {
        return { background: t.colors[0] };
      } }), h("span", { class: "truncate" }, () => t.title)));
    } })), createComponent(FileButton, { class: "file mt-2", get children() {
      return "Play a file from this device";
    } }), h("p", { class: "min-h-5 pt-1 text-sm", role: "status" }, () => error() || (loading() ? "Loading tape" : ""))));
  }

  // src/components/Nav.tsx
  var code = {
    me: `open /me  load watcher.glb netrunner.glb  via ${site.transitions.me}`,
    "more-me": `open /more-me  tapes ${tracks.length}  films ${movies.length}  games ${games.length}  via ${site.transitions["more-me"]}`,
    donate: `open /donate  mode test  via ${site.transitions.donate}`,
    contact: `open /contact  fields 4  via ${site.transitions.contact}`
  };
  var first = { note: "The name, a billboard, an android thinking", code: `open /me  load android.glb  via ${site.transitions.me}` };
  function Nav() {
    const [open, setOpen] = createSignal(false);
    let btn, panel;
    const lines = [];
    createEffect(open, (o) => {
      document.documentElement.classList.toggle("menu-open", o);
      document.getElementById("main")?.toggleAttribute("inert", o);
      if (!o)
        return;
      const stops = lines.map((l, i) => decode(l, i === 0 && version() === 1 ? first.code : code[routes[i].name], 240 + i * 70, 620));
      panel.querySelector("a")?.focus({ preventScroll: true });
      const key = (e) => {
        const items = [...panel.querySelectorAll("a")], at3 = items.indexOf(document.activeElement);
        if (e.key === "Escape") {
          setOpen(false);
          btn.focus();
        }
        if (e.key === "ArrowDown") {
          e.preventDefault();
          items[(at3 + 1) % items.length].focus();
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          items[(at3 - 1 + items.length) % items.length].focus();
        }
      };
      addEventListener("keydown", key);
      return () => {
        stops.forEach((s) => s());
        removeEventListener("keydown", key);
      };
    });
    return h("header", { class: "fixed inset-x-0 top-0 z-50 flex items-start justify-between gap-2 p-3 sm:p-4 pointer-events-none" }, createComponent(Show, { get when() {
      return route() !== "404" && version() === 2;
    }, get fallback() {
      return h("span", {});
    }, get children() {
      return h("a", { get href() {
        return href("me");
      }, class: "wordmark", get "aria-label"() {
        return `${site.name}, home`;
      }, get "aria-current"() {
        return route() === "me" ? "page" : void 0;
      }, onClick: () => {
        setOpen(false);
        if (route() === "me")
          scrollTo({ top: 0, behavior: reducedMotion() ? "instant" : "smooth" });
      } }, () => site.name);
    } }), h("div", { class: "flex items-start gap-1 pointer-events-auto" }, createComponent(Show, { get when() {
      return route() !== "404";
    }, get children() {
      return createComponent(Radio, {});
    } }), h("button", { ref: (e) => {
      btn = e;
    }, type: "button", class: "chip px-4 min-w-24", get "aria-expanded"() {
      return open() ? "true" : "false";
    }, "aria-controls": "menu", onClick: () => setOpen((o) => !o) }, () => open() ? "Close" : "Menu")), h("nav", { id: "menu", ref: (e) => {
      panel = e;
    }, get class() {
      return ["menu pointer-events-auto", { open: open() }];
    }, "aria-label": "Main", get inert() {
      return !open();
    } }, createComponent(For, { each: routes, get children() {
      return (r, i) => h("a", { get href() {
        return href(r.name);
      }, class: "slat", get "aria-current"() {
        return route() === r.name ? "page" : void 0;
      }, get style() {
        return { "--c": r.color, "--k": r.ink, "--i": i() };
      }, onClick: () => setOpen(false) }, h("span", { class: "slat-name" }, () => r.label), h("span", { class: "slat-side" }, h("span", {}, () => r.name === "me" && version() === 1 ? first.note : r.note), h("code", { "aria-hidden": "true", ref: (e) => {
        lines[i()] = e;
      } }, () => code[r.name])));
    } })));
  }

  // src/lib/barcode.ts
  var T = { "0": "nnnwwnwnn", "1": "wnnwnnnnw", "2": "nnwwnnnnw", "3": "wnwwnnnnn", "4": "nnnwwnnnw", "5": "wnnwwnnnn", "6": "nnwwwnnnn", "7": "nnnwnnwnw", "8": "wnnwnnwnn", "9": "nnwwnnwnn", A: "wnnnnwnnw", B: "nnwnnwnnw", C: "wnwnnwnnn", D: "nnnnwwnnw", E: "wnnnwwnnn", F: "nnwnwwnnn", G: "nnnnnwwnw", H: "wnnnnwwnn", I: "nnwnnwwnn", J: "nnnnwwwnn", K: "wnnnnnnww", L: "nnwnnnnww", M: "wnwnnnnwn", N: "nnnnwnnww", O: "wnnnwnnwn", P: "nnwnwnnwn", Q: "nnnnnnwww", R: "wnnnnnwwn", S: "nnwnnnwwn", T: "nnnnwnwwn", U: "wwnnnnnnw", V: "nwwnnnnnw", W: "wwwnnnnnn", X: "nwnnwnnnw", Y: "wwnnwnnnn", Z: "nwwnwnnnn", "-": "nwnnnnwnw", ".": "wwnnnnwnn", " ": "nwwnnnwnn", "*": "nwnnwnwnn" };
  function code39(text) {
    const bars = [];
    let x = 0;
    for (const ch of `*${text.toUpperCase().replace(/[^0-9A-Z\-. ]/g, "-")}*`) {
      [...T[ch]].forEach((c, i) => {
        const w = c === "w" ? 2.5 : 1;
        if (i % 2 === 0) bars.push([x, w]);
        x += w;
      });
      x += 1;
    }
    return { bars, width: x };
  }

  // src/scenes/covers.ts
  var rnd = (i) => {
    const s = Math.sin(i * 127.1 + 11.7) * 43758.5;
    return s - Math.floor(s);
  };
  var disc = (g, x, y, r) => {
    g.beginPath();
    g.arc(x, y, Math.max(0, r), 0, 7);
    g.fill();
  };
  var poly = (g, ...p) => {
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[i], p[i + 1]);
    g.closePath();
    g.fill();
  };
  var covers = {
    blast(g, w, h2) {
      g.fillStyle = "#000";
      g.fillRect(0, 0, w, h2);
      const x = w * 0.6, y = h2 * 0.72, R = Math.max(w * 0.34, h2 * 0.7);
      for (let i = 0; i < 40; i++) {
        const a = Math.PI + i / 39 * Math.PI, l = R * (1.25 + rnd(i) * 1.6), t = 8e-3 + rnd(i + 50) * 0.022;
        g.fillStyle = i % 5 === 0 ? "#FCEE0A" : i % 3 ? "#FF1F2D" : "#7d0b13";
        poly(g, x, y, x + Math.cos(a - t) * l, y + Math.sin(a - t) * l, x + Math.cos(a + t) * l, y + Math.sin(a + t) * l);
      }
      ["#FFFFFF", "#FF1F2D", "#FFFFFF", "#000000", "#FFFFFF"].forEach((c, i) => {
        g.fillStyle = c;
        disc(g, x, y, R * (1 - [0, 0.1, 0.16, 0.5, 0.56][i]));
      });
      for (let i = 0; i < 46; i++) {
        const bw = w / 46, d = Math.abs(i * bw - x) / w, bh = h2 * (0.1 + rnd(i + 9) * 0.2 + d * 0.34);
        g.fillStyle = i % 2 ? "#1c0204" : "#000";
        g.fillRect(i * bw, h2 - bh, bw + 1, bh);
        g.fillStyle = "#FF1F2D";
        for (let q = 0; q < 4; q++) if (rnd(i * 7 + q) > 0.6) g.fillRect(i * bw + bw * 0.3, h2 - bh + 8 + q * 12, bw * 0.3, 4);
      }
    },
    ripple(g, w, h2) {
      g.fillStyle = "#021014";
      g.fillRect(0, 0, w, h2);
      const n = Math.round(w / 13), cs = [[0.66, 0.46, 0.44], [0.84, 0.74, 0.22], [0.5, 0.86, 0.16]];
      for (let y = 0; y < h2; y += 3) for (let i = 0; i < n; i++) {
        let x = i / n * w, k = 0;
        for (const [a, b, r] of cs) {
          const dx = x - a * w, dy = y - b * h2, q = Math.hypot(dx, dy) / (r * h2);
          if (q < 1) {
            x = a * w + dx * (0.42 + 0.58 * q * q) + Math.sin(q * 16) * 5;
            k = Math.max(k, 1 - q * 0.7);
          }
        }
        g.fillStyle = k ? i % 7 === 0 ? "#EDEEE8" : k > 0.55 ? "#19E3FF" : "#0a8ea3" : i % 9 === 0 ? "#0e4b57" : "#08262d";
        g.fillRect(x, y, k ? 3.4 : 5, 3);
      }
    },
    lantern(g, w, h2) {
      g.fillStyle = "#120500";
      g.fillRect(0, 0, w, h2);
      const hz = h2 * 0.56;
      for (let i = 0; i < 26; i++) {
        const z = rnd(i + 3), r = h2 * (0.025 + z * z * 0.12), x = w * rnd(i * 3 + 1), y = hz - h2 * (0.03 + z * 0.4 * rnd(i + 70)) - r, c = z > 0.75 ? "#FCEE0A" : z > 0.4 ? "#FF8A00" : "#a33a00";
        g.fillStyle = c;
        g.beginPath();
        g.ellipse(x, y, r * 0.82, r, 0, 0, 7);
        g.fill();
        g.fillStyle = "#120500";
        for (let q = -2; q <= 2; q++) g.fillRect(x - r, y + q * r * 0.36, r * 2, Math.max(1, r * 0.05));
        g.fillRect(x - r * 0.3, y - r * 1.08, r * 0.6, r * 0.16);
        g.fillStyle = c;
        for (let q = 0; q < 9; q++) {
          const yy = hz + (hz - y) * 0.5 + q * r * 0.32, ww = r * (1.5 - q * 0.13) * (0.6 + rnd(i + q * 9) * 0.6);
          g.globalAlpha = 0.75 - q * 0.075;
          g.fillRect(x - ww / 2 + Math.sin(q * 2 + i) * r * 0.2, yy, ww, r * 0.13);
        }
        g.globalAlpha = 1;
      }
      g.fillStyle = "#5a1f00";
      g.fillRect(0, hz, w, 2);
    },
    towers(g, w, h2) {
      g.fillStyle = "#19E3FF";
      g.fillRect(0, 0, w, h2);
      g.fillStyle = "#FF1F2D";
      const r = h2 * 0.36;
      for (let i = 0; i < 12; i++) {
        const y = h2 * 0.4 - r + i / 12 * r * 2, yy = y + r / 12 - h2 * 0.4, hw = Math.sqrt(Math.max(0, r * r - yy * yy));
        g.fillRect(w * 0.6 - hw, y, hw * 2, r / 6 * (1 - i * 0.055));
      }
      [["#0a5c69", 18, 0.62, 0], ["#062c33", 13, 0.5, 40], ["#000000", 9, 0.38, 90]].forEach(([c, n, m, s]) => {
        const N = n, bw = w / N;
        for (let i = 0; i < N; i++) {
          const bh = h2 * (m * (0.45 + rnd(i + s) * 0.9));
          g.fillStyle = c;
          g.fillRect(i * bw, h2 - bh, bw * (0.72 + rnd(i) * 0.3), bh);
          if (rnd(i + 20) > 0.6) g.fillRect(i * bw + bw * 0.3, h2 - bh - h2 * 0.09, 3, h2 * 0.09);
          if (c === "#000000") {
            g.fillStyle = "#FCEE0A";
            for (let y = h2 - bh + 12; y < h2; y += 13) for (let x = 6; x < bw * 0.66; x += 11) if (rnd(i * 31 + x * 3 + y) > 0.62) g.fillRect(i * bw + x, y, 6, 4);
          }
        }
      });
    },
    spire(g, w, h2) {
      g.fillStyle = "#FF1F2D";
      g.fillRect(0, 0, w, h2);
      const x = w * 0.58;
      g.fillStyle = "#c40d1a";
      for (const [a, s] of [[0.1, 0.3], [0.42, 0.52], [0.78, 0.92]]) poly(g, x, h2 * 0.95, w * a, 0, w * s, 0);
      g.fillStyle = "#000";
      poly(g, x - w * 0.035, h2, x - w * 0.012, h2 * 0.16, x, 0, x + w * 0.012, h2 * 0.16, x + w * 0.035, h2);
      g.fillRect(x - w * 0.05, h2 * 0.36, w * 0.1, h2 * 0.035);
      g.fillRect(x - w * 0.036, h2 * 0.24, w * 0.072, h2 * 0.02);
      g.fillStyle = "#fff";
      g.fillRect(x - 2, h2 * 0.2, 4, h2 * 0.13);
      g.fillStyle = "#000";
      for (let i = 0; i < 30; i++) {
        const bw = w / 30, d = Math.abs(i * bw - x) / w, bh = h2 * (0.08 + d * 0.3 * (0.5 + rnd(i)));
        g.fillRect(i * bw, h2 - bh, bw + 1, bh);
      }
      g.fillStyle = "#000";
      for (let y = 0; y < h2; y += 7) g.fillRect(0, y, w * 0.12 * (1 - y / h2), 3);
    },
    runner(g, w, h2) {
      g.fillStyle = "#C6FF1A";
      g.fillRect(0, 0, w, h2);
      const u = Math.min(w, h2) / 6;
      g.fillStyle = "#1B2BFF";
      g.fillRect(w * 0.42, 0, w * 0.34, h2);
      g.fillStyle = "#FF4B14";
      disc(g, w * 0.76, h2 * 0.38, h2 * 0.34);
      g.fillStyle = "#000";
      g.fillRect(w * 0.76, 0, w * 0.24, h2);
      g.fillStyle = "#C6FF1A";
      g.beginPath();
      g.arc(w * 0.76, h2 * 0.38, h2 * 0.34, -Math.PI / 2, Math.PI / 2);
      g.fill();
      g.fillStyle = "#000";
      disc(g, w * 0.76, h2 * 0.38, h2 * 0.1);
      g.fillStyle = "#EDEEE8";
      for (let i = 0; i < 4; i++) {
        const x = w * 0.44 + i * u * 0.95;
        poly(g, x, h2 * 0.72, x + u * 0.5, h2 * 0.72, x + u * 0.95, h2 * 0.82, x + u * 0.5, h2 * 0.92, x, h2 * 0.92, x + u * 0.45, h2 * 0.82);
      }
      g.fillStyle = "#000";
      for (let i = 0; i < 9; i++) g.fillRect(w * 0.04 + i * u * 0.34, h2 * 0.1, u * (0.06 + rnd(i) * 0.18), h2 * 0.5);
      poly(g, w * 0.04, h2 * 0.7, w * 0.3, h2 * 0.7, w * 0.36, h2 * 0.92, w * 0.04, h2 * 0.92);
    },
    moon(g, w, h2) {
      g.fillStyle = "#0B0A1E";
      g.fillRect(0, 0, w, h2);
      g.fillStyle = "#EDEEE8";
      disc(g, w * 0.62, h2 * 0.42, h2 * 0.3);
      g.fillStyle = "#c9cce0";
      disc(g, w * 0.55, h2 * 0.34, h2 * 0.06);
      disc(g, w * 0.7, h2 * 0.5, h2 * 0.09);
      g.strokeStyle = "#8FA2FF";
      g.lineWidth = 1.5;
      const s = h2 * 0.09;
      for (let r = 0; r < 4; r++) for (let c = -1; c < w / s / 1.7 + 1; c++) {
        const x = c * s * 1.732 + r % 2 * s * 0.866, y = h2 * 0.74 + r * s * 1.5;
        g.beginPath();
        for (let k = 0; k < 7; k++) {
          const a = k * Math.PI / 3 + Math.PI / 6;
          g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
        }
        g.stroke();
      }
    },
    phone(g, w, h2) {
      g.fillStyle = "#FF4B14";
      g.fillRect(0, 0, w, h2);
      g.save();
      g.translate(w * 0.5, h2 * 0.54);
      g.rotate(-0.32);
      g.fillStyle = "#000";
      const a = h2 * 0.2, b = h2 * 0.42;
      g.fillRect(-a, -b, a * 2, b * 2);
      g.fillRect(a * 0.45, -b * 1.5, a * 0.36, b * 0.6);
      g.fillStyle = "#FCEE0A";
      g.fillRect(-a * 0.72, -b * 0.8, a * 1.44, b * 0.5);
      g.fillStyle = "#FF4B14";
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) g.fillRect(-a * 0.7 + c * a * 0.52, -b * 0.12 + r * b * 0.25, a * 0.36, b * 0.14);
      g.restore();
    },
    grid(g, w, h2) {
      g.fillStyle = "#FF2E88";
      g.fillRect(0, 0, w, h2);
      g.fillStyle = "#000";
      const n = 7, s = w / n;
      for (let y = 0; y < h2 / s + 1; y++) for (let x = 0; x < n; x++) if ((x + y) % 2 && rnd(x * 5 + y * 11) > 0.12) g.fillRect(x * s, y * s, s + 0.5, s + 0.5);
      g.save();
      g.translate(w / 2, h2 / 2);
      g.rotate(-0.2);
      g.fillStyle = "#fff";
      g.fillRect(-w, -h2 * 0.11, w * 2, h2 * 0.22);
      g.fillStyle = "#000";
      for (let i = -6; i < 7; i++) poly(g, i * h2 * 0.17, h2 * 0.07, i * h2 * 0.17 + h2 * 0.05, -h2 * 0.07, i * h2 * 0.17 + h2 * 0.1, h2 * 0.07);
      g.restore();
    },
    train(g, w, h2) {
      g.fillStyle = "#00141A";
      g.fillRect(0, 0, w, h2);
      const x = w * 0.68, y = h2 * 0.4;
      for (let i = 0; i < 22; i++) {
        g.fillStyle = i % 4 === 0 ? "#C6FF1A" : "#19E3FF";
        g.globalAlpha = 0.35 + rnd(i) * 0.65;
        const a = (rnd(i + 5) - 0.42) * 1.5;
        poly(g, x, y, -w * 0.1, y + a * h2 - h2 * 0.012, -w * 0.1, y + a * h2 + h2 * 0.022);
      }
      g.globalAlpha = 1;
      g.fillStyle = "#EDEEE8";
      g.fillRect(x - h2 * 0.05, y - h2 * 0.05, h2 * 0.1, h2 * 0.1);
    },
    file(g, w, h2) {
      g.fillStyle = "#EDEEE8";
      g.fillRect(0, 0, w, h2);
      g.fillStyle = "#000";
      for (let i = 0; i < 24; i++) {
        const v = h2 * (0.1 + rnd(i) * 0.7);
        g.fillRect(w * 0.1 + i * w * 0.8 / 24, (h2 - v) / 2, w * 0.018, v);
      }
      g.fillStyle = "#FF4B14";
      g.fillRect(w * 0.1, h2 / 2 - 2, w * 0.8, 4);
    }
  };
  function mountCover(c, kind) {
    return fit(c, 2, (w, h2, d) => {
      const g = c.getContext("2d");
      g.setTransform(d, 0, 0, d, 0, 0);
      covers[kind](g, w, h2);
    });
  }

  // src/components/ui.tsx
  function Btn(p) {
    return p.href ? h("a", { get class() {
      return ["btn", `btn-${p.kind}`];
    }, get href() {
      return p.href;
    }, get target() {
      return p.external ? "_blank" : void 0;
    }, get rel() {
      return p.external ? "noopener noreferrer" : void 0;
    } }, h("span", {}, () => p.children)) : h("button", { get class() {
      return ["btn", `btn-${p.kind}`];
    }, get type() {
      return p.type ?? "button";
    }, get disabled() {
      return p.disabled;
    }, onClick: (e) => p.onPress?.(e) }, h("span", {}, () => p.children));
  }
  function Barcode(p) {
    const c = () => code39(p.text);
    return h("svg", { get class() {
      return p.class ?? "h-10 w-full";
    }, get viewBox() {
      return `0 0 ${c().width} 10`;
    }, preserveAspectRatio: "none", role: "img", get "aria-label"() {
      return `Barcode: ${p.text}`;
    } }, h("path", { fill: "currentColor", get d() {
      return c().bars.map(([x, w]) => `M${x} 0h${w}v10h-${w}z`).join("");
    } }));
  }
  function Cover(p) {
    let el3;
    onSettled(() => mountCover(el3, p.kind));
    return h("canvas", { ref: (e) => {
      el3 = e;
    }, get class() {
      return p.class ?? "block size-full";
    }, "aria-hidden": "true" });
  }
  var [now, setNow] = createSignal(/* @__PURE__ */ new Date());
  if (typeof window !== "undefined")
    setInterval(() => setNow(/* @__PURE__ */ new Date()), 1e3);
  var Clock = () => h("time", { class: "tabular-nums" }, () => now().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
  var FakeIp = () => h("span", {}, "203.0.113.77");
  var icons = {
    github: "M12 1.3a10.9 10.9 0 0 0-3.4 21.2c.5.1.7-.2.7-.5v-1.9c-3 .7-3.7-1.3-3.7-1.3-.5-1.2-1.2-1.6-1.2-1.6-1-.7.1-.7.1-.7 1.1.1 1.7 1.1 1.7 1.1 1 1.7 2.6 1.2 3.2.9.1-.7.4-1.2.7-1.5-2.4-.3-5-1.2-5-5.4 0-1.2.4-2.2 1.1-2.9-.1-.3-.5-1.4.1-2.9 0 0 .9-.3 3 1.1a10.300 10.300 0 0 1 5.400 0c2.100-1.400 3-1.100 3-1.100.600 1.500.200 2.600.100 2.900.700.700 1.100 1.700 1.100 2.900 0 4.200-2.600 5.100-5 5.400.400.300.700 1 .700 2v3c0 .300.200.600.800.500A10.900 10.900 0 0 0 12 1.300z",
    discord: "M20.300 4.600A19 19 0 0 0 15.600 3l-.600 1.200a17.600 17.600 0 0 0-6 0L8.400 3a19 19 0 0 0-4.700 1.600C.700 9 0 13.400.300 17.700a19 19 0 0 0 5.800 3l1.200-2-1.900-.900.500-.400a13.600 13.600 0 0 0 12.200 0l.500.400-1.900.900 1.200 2a19 19 0 0 0 5.800-3c.400-5-.800-9.300-3.400-13.100zM8.300 15.200c-1.100 0-2.100-1.100-2.100-2.400s.900-2.400 2.100-2.400 2.100 1.100 2.100 2.400-.900 2.400-2.100 2.400zm7.400 0c-1.100 0-2.100-1.100-2.100-2.400s.900-2.400 2.100-2.400 2.100 1.100 2.100 2.400-.900 2.400-2.100 2.400z"
  };
  var cursorColor = { me: "#FF1F2D", "more-me": "#8FA2FF", donate: "#FCEE0A", contact: "#FF4B14", "404": "#FFFFFF" };

  // src/components/Footer.tsx
  var opts = [["mix", "Mix"], ["glitch", "Glitch"], ["network", "Network"], ["crt", "CRT"]];
  function Footer() {
    return h("footer", { class: "bg-black text-bone px-4 sm:px-8 pt-14 pb-8" }, h("div", { class: "mx-auto grid max-w-[1400px] gap-10 md:grid-cols-[1.2fr_1fr_1fr]" }, h("div", {}, createComponent(Barcode, { text: "PERSPECTIVE2077", class: "h-16 w-full max-w-md text-bone" }), h("p", { class: "mono mt-3 text-steel" }, createComponent(FakeIp, {}), "   ", createComponent(Clock, {}))), h("nav", { "aria-label": "Footer" }, h("ul", { class: "grid grid-cols-2 gap-x-6" }, createComponent(For, { each: routes, get children() {
      return (r) => h("li", {}, h("a", { class: "foot", get href() {
        return href(r.name);
      } }, () => r.label));
    } }), h("li", {}, h("a", { class: "foot", get href() {
      return href("404");
    } }, "The wall"))), h("div", { class: "mt-4 flex gap-2" }, h("a", { class: "social", get href() {
      return site.links.github.url;
    }, target: "_blank", rel: "noopener noreferrer", "aria-label": "GitHub" }, h("svg", { viewBox: "0 0 24 24", class: "size-6", "aria-hidden": "true" }, h("path", { fill: "currentColor", get d() {
      return icons.github;
    } }))), h("a", { class: "social", get href() {
      return site.links.discord.url;
    }, target: "_blank", rel: "noopener noreferrer", "aria-label": "Discord" }, h("svg", { viewBox: "0 0 24 24", class: "size-6", "aria-hidden": "true" }, h("path", { fill: "currentColor", get d() {
      return icons.discord;
    } }))))), h("fieldset", {}, h("legend", { class: "mb-2" }, "Page change effect"), h("div", { class: "grid grid-cols-4 gap-px bg-iron" }, createComponent(For, { each: opts, get children() {
      return ([v, l]) => h("button", { type: "button", get class() {
        return ["opt", { on: transitionChoice() === v }];
      }, get "aria-pressed"() {
        return transitionChoice() === v ? "true" : "false";
      }, onClick: () => chooseTransition(v) }, l);
    } })))));
  }

  // src/components/VersionToggle.tsx
  function VersionToggle() {
    const next2 = () => version() === 2 ? 1 : 2;
    return createComponent(Show, { get when() {
      return route() === "me" || route() === "404";
    }, get children() {
      return h("button", { type: "button", get class() {
        return ["version", { "at-wall": route() === "404", two: version() === 2 }];
      }, get "aria-label"() {
        return `Prototype ${version()} is showing. Switch to prototype ${next2()}`;
      }, onClick: () => {
        const v = next2();
        void flip(() => setVersion(v));
      } }, h("span", {}, "Prototype"), h("i", { "aria-hidden": "true" }, h("b", {}, "1"), h("b", {}, "2")));
    } });
  }

  // src/scenes/cynosure.ts
  function mountCynosure(canvas2, label, color) {
    const S = 460, R = 25, D = Math.min(2, devicePixelRatio || 1);
    canvas2.width = canvas2.height = S * D;
    const g = canvas2.getContext("2d"), rm = reducedMotion();
    const ball = document.createElement("canvas");
    ball.width = ball.height = 2 * (R + 3) * D;
    {
      const b = ball.getContext("2d");
      b.scale(D, D);
      b.translate(R + 3, R + 3);
      let q = b.createRadialGradient(-R * 0.35, -R * 0.5, R * 0.1, 0, 0, R * 1.05);
      q.addColorStop(0, "#4b505c");
      q.addColorStop(0.4, "#1a1c22");
      q.addColorStop(0.85, "#060709");
      q.addColorStop(1, "#0b3a44");
      b.fillStyle = q;
      b.beginPath();
      b.arc(0, 0, R, 0, 7);
      b.fill();
      q = b.createLinearGradient(0, R * 0.4, 0, R);
      q.addColorStop(0, "rgba(25,227,255,0)");
      q.addColorStop(1, "rgba(25,227,255,.34)");
      b.fillStyle = q;
      b.beginPath();
      b.arc(0, 0, R - 0.5, 0, 7);
      b.fill();
      b.strokeStyle = "rgba(255,255,255,.7)";
      b.lineWidth = 1.1;
      b.beginPath();
      b.arc(0, 0, R - 1.2, 3.7, 5.1);
      b.stroke();
    }
    const face2 = () => !!document.querySelector(".watch") && [...document.querySelectorAll(".watch, .construct-canvas")].some((e) => {
      const r = e.getBoundingClientRect();
      return r.bottom > innerHeight * 0.4 && r.top < innerHeight * 0.6;
    });
    const tight = () => innerWidth < Math.max(760, innerHeight * 1.05);
    const under = () => {
      const e = document.querySelector(".construct-text")?.getBoundingClientRect(), b = document.querySelector(".construct-text > :last-child")?.getBoundingClientRect();
      return e && b && e.top < innerHeight * 0.6 && b.bottom > 0 ? b.bottom + 56 : 0;
    };
    let shy = face2(), show = shy && tight() ? 0 : 1;
    let x = innerWidth * (shy ? 0.22 : 0.82), y = innerHeight * 0.36, vx = 0, vy = 0, ax = 0, ay = 0, lx = 0, ly = 0, mood = "roam", until = 0, tx = x, ty = y, gx = 0, gy = 0, energy = 0, calm = 0, spin = 0, blink = 3, lid = 0, scan = 0, orbit = 0, raf = 0, dead = false, last = 0, seen = pointer.moved, ox = pointer.x, oy = pointer.y, focus = null, seedT = Math.random() * 99, text = "";
    const say = (s) => {
      if (show < 0.3) s = "";
      if (s !== text) {
        text = s;
        label.textContent = s;
        label.style.opacity = s ? "1" : "0";
      }
    };
    const set2 = (m, s, t) => {
      mood = m;
      until = t + s;
      if (m !== "scan") {
        scan = 0;
        focus = null;
        say("");
      }
    };
    const wander = (t) => {
      const els = [...document.querySelectorAll("main h1, main h2, main .btn, main canvas[role]")].map((e) => e.getBoundingClientRect()).filter((b) => b.top > 70 && b.bottom < innerHeight - 20 && b.width > 0 && b.width < innerWidth * 0.8);
      const m = 70;
      if (els.length && Math.random() < 0.38) {
        const b = els[Math.floor(Math.random() * els.length)];
        tx = clamp(b.right + 46, m, innerWidth - m);
        ty = clamp(b.top - 14, m, innerHeight - m);
        gx = b.left + b.width / 2;
        gy = b.top + b.height / 2;
      } else {
        const side = Math.random();
        tx = side < 0.42 ? innerWidth * (0.8 + Math.random() * 0.15) : side < 0.66 ? innerWidth * (0.05 + Math.random() * 0.12) : innerWidth * (0.2 + Math.random() * 0.6);
        ty = innerHeight * (0.16 + Math.random() * 0.7);
        gx = Math.random() * innerWidth;
        gy = Math.random() * innerHeight;
      }
      set2("roam", 5 + Math.random() * 5, t);
    };
    let words = [], looked = 0;
    const box = document.createRange();
    const read2 = () => {
      words = [...document.querySelectorAll("main :is(h1, h2, h3, p, a, button, label, input, textarea, img), .menu.open a, .radio")].map((e) => {
        if (/^(IMG|INPUT|TEXTAREA)$/.test(e.tagName)) return e.getBoundingClientRect();
        box.selectNodeContents(e);
        return box.getBoundingClientRect();
      }).filter((b) => b.width > 2 && b.height > 2 && b.bottom > 0 && b.top < innerHeight);
    };
    const covers2 = (u, v) => words.some((b) => u > b.left - 40 && u < b.right + 40 && v > b.top - 40 && v < b.bottom + 40);
    const settle = (lo, hi, top) => {
      if (!covers2(tx, ty)) return;
      let best = Infinity, bu = tx, bv = ty;
      for (let v = top; v <= innerHeight - 44; v += 36) for (let u = lo; u <= hi; u += 36) {
        const d = Math.hypot(u - tx, v - ty);
        if (d < best && !covers2(u, v)) {
          best = d;
          bu = u;
          bv = v;
        }
      }
      tx = bu;
      ty = bv;
    };
    const ring = (ang, from = 0, to = Math.PI * 2, step2 = 0.2) => {
      const l = Math.min(0.98, Math.hypot(ax, ay)), dz = Math.sqrt(Math.max(0, 1 - l * l)), d = [ax, ay, dz], up = Math.abs(dz) > 0.9 ? [1, 0, 0] : [0, 0, 1];
      const c = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      let u = c(up, d);
      const m = Math.hypot(...u);
      u = u.map((v2) => v2 / m);
      const v = c(d, u);
      let pen = false;
      for (let a = from; a <= to + 0.01; a += step2) {
        const p = [0, 1, 2].map((i) => d[i] * Math.cos(ang) + (u[i] * Math.cos(a) + v[i] * Math.sin(a)) * Math.sin(ang));
        if (p[2] < -0.02) {
          pen = false;
          continue;
        }
        if (pen) g.lineTo(p[0] * R, p[1] * R);
        else g.moveTo(p[0] * R, p[1] * R);
        pen = true;
      }
    };
    const name = (e) => {
      const el3 = e?.closest("a,button,input,textarea,h1,h2,[role=tab],canvas,p");
      if (!el3) return "";
      const kind = el3.tagName === "A" ? "link" : /BUTTON/.test(el3.tagName) ? "button" : /INPUT|TEXTAREA/.test(el3.tagName) ? "input" : el3.tagName === "CANVAS" ? "picture" : "text";
      const s = kind === "input" || kind === "picture" ? "" : (el3.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 22);
      return s ? `${kind}: ${s}` : kind;
    };
    const tick = (now2) => {
      raf = requestAnimationFrame(tick);
      if (dead) return;
      const t = now2 / 1e3, dt = Math.min(0.05, last ? t - last : 0.016);
      last = t;
      spin += dt * (mood === "scan" ? 4.2 : mood === "chase" ? 2.2 : 0.5);
      if (pointer.moved !== seen) {
        if (ox >= 0) energy += Math.hypot(pointer.x - ox, pointer.y - oy);
        ox = pointer.x;
        oy = pointer.y;
        seen = pointer.moved;
      }
      energy *= Math.exp(-dt * 0.55);
      calm -= dt;
      const px = pointer.x, py = pointer.y, dist = Math.hypot(px - x, py - y);
      if ((mood === "roam" || mood === "perch") && energy > 2600 && calm < 0 && px >= 0) set2("chase", 6, t);
      if (mood === "roam") {
        if (Math.hypot(tx - x, ty - y) < 26 || t > until) {
          if (Math.random() < 0.72) set2("perch", 2.5 + Math.random() * 4.5, t);
          else wander(t);
        }
      } else if (mood === "perch") {
        if (t > until) wander(t);
        else if (Math.random() < dt * 0.55) {
          gx = Math.random() * innerWidth;
          gy = Math.random() * innerHeight;
        }
      } else if (mood === "chase") {
        orbit += dt * 1.1;
        tx = px + Math.cos(orbit) * 96;
        ty = py + Math.sin(orbit) * 74;
        gx = px;
        gy = py;
        if (dist < 150) {
          set2("scan", 3.4, t);
          const e = document.elementFromPoint(px, py);
          const el3 = e?.closest("a,button,input,textarea,h1,h2,[role=tab],p");
          const b = el3?.getBoundingClientRect();
          focus = b && b.width < innerWidth * 0.75 && b.height < innerHeight * 0.5 ? b : null;
          say("");
        } else if (t > until) {
          calm = 8;
          energy = 0;
          wander(t);
        }
      } else {
        orbit += dt * 0.7;
        const cx = focus ? clamp(px, focus.left, focus.right) : px;
        tx = cx + Math.cos(orbit) * 120;
        ty = clamp(py + Math.sin(orbit) * 90, 80, innerHeight - 60);
        gx = px;
        gy = py;
        scan += dt;
        if (scan > 0.9) say(scan < 2 ? `${Math.round(px)}, ${Math.round(py)}` : name(document.elementFromPoint(px, py)) || "nothing here");
        if (t > until) {
          calm = 14 + Math.random() * 10;
          energy = 0;
          wander(t);
        }
      }
      shy = face2();
      show = damp(show, shy && tight() ? 0 : (mood === "roam" || mood === "perch") && covers2(x, y) ? 0.12 : 1, 5, dt);
      canvas2.style.opacity = show.toFixed(2);
      tx = clamp(tx, 44, shy ? innerWidth * 0.33 : innerWidth - 44);
      ty = clamp(shy ? Math.max(ty, under()) : ty, 64, innerHeight - 44);
      if (mood === "roam" || mood === "perch") {
        if (t - looked > 0.4) {
          looked = t;
          read2();
        }
        settle(44, shy ? innerWidth * 0.33 : innerWidth - 44, shy ? Math.max(64, Math.min(under(), innerHeight - 44)) : 64);
      }
      const hurry = mood !== "chase" && mood !== "scan" && covers2(x, y);
      const k = mood === "chase" ? 15 : mood === "scan" ? 11 : hurry ? 5 : 1.5, f = mood === "chase" || mood === "scan" ? 5.4 : 2.1;
      vx += ((tx - x) * k - vx * f) * dt;
      vy += ((ty - y) * k - vy * f) * dt;
      const vm = Math.hypot(vx, vy), cap = mood === "chase" ? 1100 : mood === "scan" ? 560 : hurry ? 420 : 150;
      if (vm > cap) {
        vx *= cap / vm;
        vy *= cap / vm;
      }
      if (!rm) {
        x += vx * dt;
        y += vy * dt;
      }
      const bx = x + (rm ? 0 : Math.sin(t * 0.9 + seedT) * 5), by = y + (rm ? 0 : Math.sin(t * 1.3 + seedT) * 7), wx = gx - bx, wy = gy - by, wl = Math.hypot(wx, wy) || 1, amt = clamp(wl / 260) * 0.74;
      lx = damp(lx, wx / wl * amt, mood === "perch" ? 7 : 5, dt);
      ly = damp(ly, wy / wl * amt, mood === "perch" ? 7 : 5, dt);
      ax = lx;
      ay = ly;
      blink -= dt;
      if (blink < 0) {
        blink = 2.2 + Math.random() * 5;
        lid = 1;
      }
      lid = Math.max(0, lid - dt * 6);
      const col = color();
      canvas2.style.transform = `translate3d(${bx - S / 2}px,${by - S / 2}px,0) scale(${innerWidth < 700 ? 0.72 : 1})`;
      g.setTransform(D, 0, 0, D, 0, 0);
      g.clearRect(0, 0, S, S);
      g.translate(S / 2, S / 2);
      if (mood === "scan") {
        const q = clamp(scan / 0.35) * clamp((until - t) / 0.35), a = Math.atan2(wy, wx), L = Math.min(wl + 34, S / 2 - 6), hw = 0.3, sw = Math.sin(scan * 5.2) * hw;
        g.save();
        g.globalAlpha = 0.2 * q;
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(ax * R, ay * R);
        g.lineTo(Math.cos(a - hw) * L, Math.sin(a - hw) * L);
        g.lineTo(Math.cos(a + hw) * L, Math.sin(a + hw) * L);
        g.fill();
        g.globalAlpha = q;
        g.strokeStyle = col;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(ax * R, ay * R);
        g.lineTo(Math.cos(a + sw) * L, Math.sin(a + sw) * L);
        g.stroke();
        g.lineWidth = 1;
        for (let i = 1; i < 5; i++) {
          const r = L * ((i / 4 + scan * 0.5) % 1) | 0;
          if (r < R + 4) continue;
          g.globalAlpha = q * 0.7;
          g.beginPath();
          g.arc(0, 0, r, a - hw, a + hw);
          g.stroke();
        }
        g.globalAlpha = q;
        const cxp = px - bx, cyp = py - by, s = 15 + 3 * Math.sin(scan * 7);
        if (Math.abs(cxp) < S / 2 - 24 && Math.abs(cyp) < S / 2 - 24) {
          g.lineWidth = 2.4;
          for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            g.beginPath();
            g.moveTo(cxp + i * s, cyp + j * (s - 7));
            g.lineTo(cxp + i * s, cyp + j * s);
            g.lineTo(cxp + i * (s - 7), cyp + j * s);
            g.stroke();
          }
        }
        g.restore();
      }
      const mvx = clamp(-vx / 420, -1, 1), mvy = clamp(-vy / 420, -1, 1), an2 = Math.atan2(mvy, mvx), sp = Math.hypot(mvx, mvy);
      g.save();
      g.strokeStyle = "#0c0d11";
      g.lineCap = "butt";
      for (let i = 0; i < 4; i++) {
        const base = i * Math.PI / 2 + 0.78 + spin * 0.22, d = Math.atan2(Math.sin(an2 - base), Math.cos(an2 - base)), a = base + d * Math.min(0.6, sp * 1.2);
        g.lineWidth = 5;
        g.beginPath();
        g.arc(0, 0, R + 6 + (mood === "scan" ? 3 : 0), a - 0.3, a + 0.3);
        g.stroke();
        g.lineWidth = 1.4;
        g.strokeStyle = col;
        g.beginPath();
        g.arc(0, 0, R + 9.5 + (mood === "scan" ? 3 : 0), a - 0.12, a + 0.12);
        g.stroke();
        g.strokeStyle = "#0c0d11";
      }
      g.restore();
      g.drawImage(ball, -(R + 3), -(R + 3), 2 * (R + 3), 2 * (R + 3));
      g.strokeStyle = "rgba(255,255,255,.5)";
      g.lineWidth = 1.6;
      for (let i = 0; i < 8; i++) {
        g.beginPath();
        ring(0.98, spin + i * 0.785, spin + i * 0.785 + 0.24, 0.12);
        g.stroke();
      }
      const op = (mood === "scan" ? 0.4 : mood === "chase" ? 0.62 : 0.52) * (1 - lid * 0.92) + 0.02;
      g.strokeStyle = col;
      g.globalAlpha = 0.3;
      g.lineWidth = 8;
      g.beginPath();
      ring(op);
      g.stroke();
      g.globalAlpha = 1;
      g.lineWidth = 3;
      g.beginPath();
      ring(op);
      g.stroke();
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(ax * R, ay * R, 2.6 * (1 - lid * 0.8), 0, 7);
      g.fill();
      if (text) label.style.transform = `translate3d(${clamp(px + 24, 8, innerWidth - 220)}px,${clamp(py + 24, 8, innerHeight - 40)}px,0)`;
    };
    const vis = () => {
      cancelAnimationFrame(raf);
      last = 0;
      if (!document.hidden) raf = requestAnimationFrame(tick);
    };
    document.addEventListener("visibilitychange", vis);
    raf = requestAnimationFrame(tick);
    const dbg = window;
    if (/^(localhost|127\.)/.test(location.hostname)) dbg.__iris = () => mood;
    return { destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", vis);
    } };
  }

  // src/scenes/billboard.ts
  var wrap = (g, text, max) => {
    const out2 = [];
    let l = "";
    for (const w of text.split(" ")) {
      const t = l ? l + " " + w : w;
      if (g.measureText(t).width > max && l) {
        out2.push(l);
        l = w;
      } else l = t;
    }
    out2.push(l);
    return out2;
  };
  function drawPoster(c, P, w, h2, d) {
    c.width = w * d;
    c.height = h2 * d;
    const g = c.getContext("2d");
    g.scale(d, d);
    g.fillStyle = P.bg;
    g.fillRect(0, 0, w, h2);
    const tall = h2 > w * 0.9;
    g.save();
    const cx = tall ? w * 0.62 : w * 0.8, cy = tall ? h2 * 0.26 : h2 * 0.5, R = tall ? w * 0.52 : h2 * 0.62;
    g.fillStyle = P.accent;
    if (P.art === "eye") {
      for (let i = 0; i < 9; i++) {
        const k = 1 - i / 9, x = cx + (1 - k) * R * 0.35, y2 = cy - (1 - k) * R * 0.18, s = R * k;
        g.fillStyle = i % 2 ? P.bg : i === 0 ? P.accent : P.ink;
        g.beginPath();
        g.moveTo(x - s, y2 - s * 0.7);
        g.lineTo(x + s * 0.7, y2 - s);
        g.lineTo(x + s, y2 + s * 0.7);
        g.lineTo(x - s * 0.7, y2 + s);
        g.fill();
      }
    } else if (P.art === "year") {
      const n = tall ? 9 : 15;
      for (let i = 0; i < n; i++) {
        const a = Math.sin(i * 12.9) * 0.5 + 0.5, bw = w * (tall ? 1 : 0.62) / n, x = (tall ? 0 : w * 0.4) + i * bw, bh = h2 * (0.22 + 0.6 * a) * (tall ? 0.6 : 1), y0 = tall ? h2 * 0.5 : h2;
        g.fillStyle = i % 4 === 1 ? P.ink : P.accent;
        g.fillRect(x, y0 - bh, bw - 3, bh);
        g.fillStyle = P.bg;
        for (let y2 = y0 - bh + 12; y2 < y0 - 8; y2 += 15) for (let q = 5; q < bw - 9; q += 11) if (Math.sin(x * 3 + y2 * 7 + q) > 0.1) g.fillRect(x + q, y2, 5, 7);
      }
      g.fillStyle = P.ink;
      g.beginPath();
      g.arc(cx, tall ? h2 * 0.13 : h2 * 0.22, R * 0.17, 0, 7);
      g.fill();
    } else {
      const cols = [P.accent, P.ink, P.bg, P.ink];
      cols.forEach((col, i) => {
        const s = R * (1 - i * 0.2), ox = cx - i * R * 0.1, oy = cy + i * R * 0.07;
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(ox - s * 0.42, oy + s);
        g.lineTo(ox - s * 0.36, oy + s * 0.5);
        g.lineTo(ox - s * 0.62, oy + s * 0.42);
        g.lineTo(ox - s * 0.6, oy + s * 0.16);
        g.lineTo(ox - s * 0.78, oy + s * 0.08);
        g.lineTo(ox - s * 0.58, oy - s * 0.24);
        g.lineTo(ox - s * 0.5, oy - s * 0.7);
        g.lineTo(ox - s * 0.12, oy - s * 0.96);
        g.lineTo(ox + s * 0.4, oy - s * 0.86);
        g.lineTo(ox + s * 0.72, oy - s * 0.42);
        g.lineTo(ox + s * 0.6, oy + s * 0.18);
        g.lineTo(ox + s * 0.36, oy + s * 0.5);
        g.lineTo(ox + s * 0.46, oy + s);
        g.fill();
      });
    }
    g.restore();
    const pad = Math.max(18, w * 0.035), maxW = tall ? w - pad * 2 : w * 0.56;
    let size = tall ? w * 0.125 : Math.min(w * 0.066, h2 * 0.17), lines = [];
    for (let i = 0; i < 12; i++) {
      g.font = `900 ${size}px Anybody, "Archivo Black", sans-serif`;
      lines = wrap(g, P.big, maxW);
      if (lines.length * size * 0.98 < (tall ? h2 * 0.44 : h2 * 0.8)) break;
      size *= 0.93;
    }
    g.textBaseline = "alphabetic";
    const lh = size * 0.98, y = h2 - pad - (lines.length - 1) * lh;
    if (tall) {
      g.fillStyle = P.bg;
      g.fillRect(0, y - size - pad * 0.6, w, h2);
    }
    g.fillStyle = P.ink;
    lines.forEach((l, i) => g.fillText(l, pad, y + i * lh));
  }
  function mountBillboard(canvas2, posters2) {
    const g = canvas2.getContext("2d");
    const faces = posters2.map(() => document.createElement("canvas"));
    let w = 1, h2 = 1, d = 1, N = 24, ang = [], goal = 0, dead = false;
    const still = reducedMotion();
    const paint = () => {
      faces.forEach((c, i) => drawPoster(c, posters2[i], w, h2, d));
      if (still) frame(0, 1);
    };
    const T2 = Math.PI * 2 / 3;
    const frame = (_t, dt) => {
      const r = canvas2.getBoundingClientRect(), mx = pointer.x - r.left, my = pointer.y - r.top, near = pointer.moved > 0 && my > -20 && my < h2 + 20;
      const s = w / N, inr = s / (2 * Math.sqrt(3));
      g.setTransform(d, 0, 0, d, 0, 0);
      g.fillStyle = "#000";
      g.fillRect(0, 0, w, h2);
      for (let i = 0; i < N; i++) {
        const cx = (i + 0.5) * s;
        const lean = near && !still ? clamp(1 - Math.abs(mx - cx) / (w * 0.16)) ** 2 * 0.5 * clamp((mx - cx) / (w * 0.05), -1, 1) : 0;
        const target = goal * T2 + lean;
        const lag = still ? 60 : 3.2 + 5 * (1 - i / N);
        ang[i] = damp(ang[i] ?? target, target, lag, dt);
        for (let f = 0; f < 3; f++) {
          const n = posters2.length, a = ((f * T2 - ang[i]) % (3 * T2) + 4.5 * T2) % (3 * T2) - 1.5 * T2, c = Math.cos(a);
          if (c < 0.02) continue;
          const mid = cx + inr * Math.sin(a) * 1, ww = s * c, src = faces[f % n];
          g.drawImage(src, i * src.width / N, 0, src.width / N, src.height, mid - ww / 2, 0, ww + 0.6, h2);
          g.fillStyle = `rgba(0,0,0,${clamp((1 - c) * 1.25 + (a > 0 ? 0.1 * Math.min(1, a * 6) : 0))})`;
          g.fillRect(mid - ww / 2, 0, ww + 0.8, h2);
        }
      }
      g.fillStyle = "rgba(0,0,0,.5)";
      for (let i = 1; i < N; i++) g.fillRect(i * s - 0.5, 0, 1, h2);
    };
    const unfit = fit(canvas2, 1.75, (a, b, c) => {
      w = a;
      h2 = b;
      d = c;
      N = Math.max(12, Math.round(w / 40));
      ang = Array(N).fill(goal * T2);
      paint();
    });
    void document.fonts?.load("900 40px Anybody").then(() => {
      if (!dead) paint();
    }, () => {
    });
    const stop = loop(canvas2, frame);
    return { show(i) {
      const cur = (goal % 3 + 3) % 3;
      goal += (i - cur + 4) % 3 - 1;
      if (still) {
        ang = ang.map(() => goal * T2);
        frame(0, 1);
      }
    }, destroy() {
      dead = true;
      unfit();
      stop();
    } };
  }

  // src/sections/Billboard.tsx
  var posters = [
    { tab: "Perspective", bg: "#EDEEE8", ink: "#000000", accent: "#1B2BFF", big: "Stand somewhere else and look again.", art: "eye", text: "The first half of the name. Most ideas have more than one side, and the first one you see is only the one that was facing you." },
    { tab: "2077", bg: "#000000", ink: "#FCEE0A", accent: "#FF1F2D", big: "A year nobody can tell you that you got wrong.", art: "year", text: "The second half. It comes from Cyberpunk 2077: too much neon, bad weather, and people trying to stay themselves in a machine that would rather they did not." },
    { tab: "Me", bg: "#FF4B14", ink: "#000000", accent: "#EDEEE8", big: "Four outlines. They do not agree.", art: "self", text: "I collect soundtracks, films and games that feel like being somewhere else for an hour. This site is where I put them." }
  ];
  function Billboard() {
    let c, scene;
    const [i, setI] = createSignal(0);
    onSettled(() => {
      scene = mountBillboard(c, posters);
      return () => scene?.destroy();
    });
    const show = (k) => {
      setI(k);
      scene?.show(k);
    };
    return h("section", { class: "bg-black text-bone", "aria-label": "About" }, h("canvas", { ref: (e) => {
      c = e;
    }, class: "block h-[74svh] min-h-[440px] w-full", role: "img", get "aria-label"() {
      return posters[i()].big;
    }, onClick: () => show((i() + 1) % 3) }), h("div", { class: "grid md:grid-cols-[auto_1fr]" }, h("div", { class: "grid grid-cols-3 md:w-[34rem]", role: "group", "aria-label": "Turn the billboard" }, createComponent(For, { each: posters, get children() {
      return (p, k) => h("button", { type: "button", get class() {
        return ["side", { on: i() === k() }];
      }, get "aria-pressed"() {
        return i() === k() ? "true" : "false";
      }, onClick: () => show(k()) }, () => p.tab);
    } })), h("p", { class: "max-w-3xl px-4 py-7 text-lg leading-relaxed sm:px-8 md:min-h-36", "aria-live": "polite" }, () => posters[i()].text)));
  }

  // src/scenes/gaze.ts
  var clamp2 = (v, a, b) => Math.min(b, Math.max(a, v));
  var mix = (a, b, t) => a + (b - a) * t;
  var ease = (t) => t * t * t * (10 - 15 * t + 6 * t * t);
  function createGaze(calm = false, rnd2 = Math.random) {
    const range = (a, b) => mix(a, b, rnd2()), bell = () => (rnd2() + rnd2() + rnd2() - 1.5) / 0.5, to = (a, b, rate, dt) => mix(a, b, 1 - Math.exp(-rate * dt));
    let mood = "idle", left = 0.9, x = 0, y = 0, dx = 0, dy = 0, vx = 0, vy = 0, jump = null, rest = 0, hold = 0.6, micro = 0.7, count = 0, far = 0, farTo = 0;
    let px = 0, py = 0, attention = 0.3, wide2 = 0, startle = 0, hx = 0, hy = 0, hvx = 0, hvy = 0, t = 0, pupil = 1.65, was2 = 99;
    let next2 = 2.6, since = 9, phase = -1, depth = 1, again = false, close = 0.08, open = 0.18, lid = 0;
    const shut = () => {
      phase = 0;
      since = 0;
      const k = rnd2();
      depth = k < 0.07 ? range(0.42, 0.66) : 1;
      again = depth === 1 && k > 0.88;
      close = calm ? 0.16 : range(0.07, 0.092);
      open = calm ? 0.34 : range(0.16, 0.215);
      next2 = calm ? range(9, 17) : 2 + 5 * (rnd2() + rnd2()) / 2;
    };
    const leap = (x1, y1, aim = true) => {
      const a = Math.hypot(x1 - x, y1 - y);
      if (a < 0.05) return;
      const short = aim && a > 5 ? range(0.9, 0.99) : 1, tx = mix(x, x1, short), ty = mix(y, y1, short);
      jump = { x0: x, y0: y, x1: tx, y1: ty, t: 0, d: 0.021 + 23e-4 * a, fix: short < 0.965 ? 1 : 0 };
      if (a > 1) count++;
      if (a > 9 && since > 2 && rnd2() < 0.4) shut();
    };
    const enter = (m) => {
      mood = m;
      if (m === "noticing") {
        left = range(0.7, 1.2);
        hold = range(0.15, 0.3);
        startle = 1;
        farTo = 0;
      }
      if (m === "holding") {
        left = 3 + 7 * rnd2() + 4 * rnd2() * rnd2();
        hold = range(0.25, 0.9);
        farTo = 0;
      }
      if (m === "idle") {
        left = range(2.5, 6);
        hold = range(0.3, 0.9);
        farTo = 0;
      }
      if (m === "away") {
        left = range(0.7, 2.2);
        hold = range(0.5, 1.3);
        farTo = 1;
        const s = rnd2() < 0.5 ? -1 : 1;
        leap(s * range(7, 17), range(-7, 5));
      }
    };
    const face2 = { x: 0, y: 0, far: 0, upper: 0.16, lower: 0.15, blink: 0, pupil, brow: 0, headX: 0, headY: 0, headZ: 0, mood, saccades: 0 };
    return function step2(dt, s) {
      t += dt;
      left -= dt;
      since += dt;
      const k = s.at ? 0.8 : 0;
      px = to(px, (s.at?.[0] ?? 0) * k, 3.2, dt);
      py = to(py, (s.at?.[1] ?? 0) * k, 3.2, dt);
      if (!calm) {
        if (s.at && s.still < 0.25 && was2 > 2.5 && mood !== "noticing") enter("noticing");
        was2 = s.still;
        if (left <= 0 && !jump) enter(mood === "noticing" ? "holding" : mood === "holding" ? rnd2() < 0.62 ? "away" : "idle" : mood === "away" ? rnd2() < 0.7 ? "holding" : "idle" : rnd2() < 0.7 ? "holding" : "away");
        hold -= dt;
        micro -= dt;
        if (jump) {
          jump.t += dt;
          const q = clamp2(jump.t / jump.d, 0, 1), e = ease(q);
          x = mix(jump.x0, jump.x1, e);
          y = mix(jump.y0, jump.y1, e);
          if (q >= 1) {
            const fix = jump.fix;
            jump = null;
            rest = 0.14;
            if (fix) hold = Math.min(hold, range(0.12, 0.2));
          }
        } else if ((rest -= dt) <= 0) {
          const home = mood === "idle" ? [px * 0.6, py * 0.6] : [px, py], off = Math.hypot(home[0] - x, home[1] - y);
          if (hold <= 0) {
            if (mood === "away") {
              if (rnd2() < 0.6) leap(x + bell() * 3.2, y + bell() * 2);
              hold = range(0.35, 1.2);
            } else {
              const w2 = mood === "idle" ? 2.6 : 1.15;
              leap(home[0] + bell() * w2, home[1] + bell() * w2 * 0.7);
              hold = (mood === "idle" ? 0.35 : 0.45) + 1.5 * rnd2() * rnd2() + 0.7 * rnd2();
            }
          } else if (mood !== "away" && off > 4.5 && rnd2() < dt * 5) {
            leap(home[0] + bell() * 0.7, home[1] + bell() * 0.5);
            hold = range(0.4, 1.1);
          } else if (micro <= 0) {
            const a = rnd2() * 6.283, r = range(0.08, 0.38);
            leap(x - dx * 0.6 + Math.cos(a) * r, y - dy * 0.6 + Math.sin(a) * r * 0.7, false);
            micro = range(0.35, 1.5);
          }
        }
        vx += (-vx * 3 - dx * 1.5) * dt + bell() * 0.42 * Math.sqrt(dt);
        vy += (-vy * 3 - dy * 1.5) * dt + bell() * 0.34 * Math.sqrt(dt);
        dx += vx * dt;
        dy += vy * dt;
      }
      attention = to(attention, mood === "holding" ? 1 : mood === "noticing" ? 0.75 : mood === "away" ? 0.12 : 0.3, mood === "holding" ? 0.9 : 1.6, dt);
      startle = to(startle, 0, 2.4, dt);
      wide2 = to(wide2, startle, 11, dt);
      far = to(far, farTo, 9, dt);
      face2.brow = to(face2.brow, wide2 * 0.8 - attention * 0.5, 4, dt);
      next2 -= dt;
      if (next2 <= 0 && phase < 0) shut();
      if (phase >= 0) {
        phase += dt;
        const hang = 0.028, a = phase / close, b = (phase - close - hang) / open;
        lid = depth * (a < 1 ? a * a * (3 - 2 * a) : b < 0 ? 1 : 1 - (1 - Math.pow(1 - clamp2(b, 0, 1), 2.2)));
        if (b >= 1) {
          phase = -1;
          lid = 0;
          if (again) {
            again = false;
            phase = 0;
            depth = range(0.9, 1);
            since = 0;
          }
        }
      }
      const gx = calm ? 0 : clamp2(x * 0.34, -5.5, 5.5), gy = calm ? 0 : clamp2(y * 0.3, -3, 3), w = 1.9;
      hvx += (w * w * (gx - hx) - 2 * w * hvx) * dt;
      hvy += (w * w * (gy - hy) - 2 * w * hvy) * dt;
      hx += hvx * dt;
      hy += hvy * dt;
      const sway = calm ? 0 : 1;
      face2.headX = hx + sway * (0.55 * Math.sin(t * 0.31) + 0.25 * Math.sin(t * 0.83 + 1));
      face2.headY = hy + sway * (0.35 * Math.sin(t * 0.47 + 2) + 0.18 * Math.sin(t * 1.35));
      face2.headZ = sway * 0.5 * Math.sin(t * 0.23 + 0.5) - hx * 0.1;
      const hip = calm ? 0 : 0.05 * Math.sin(t * 1.9) + 0.07 * Math.sin(t * 0.77 + 1) + 0.04 * Math.sin(t * 3.1 + 2);
      pupil = to(pupil, 1.62 + attention * 0.22 + wide2 * 0.25 - (s.light ?? 0) * 0.35, 2.2, dt);
      face2.x = x + dx;
      face2.y = y + dy - lid * 1.1;
      face2.far = far;
      face2.blink = lid;
      face2.pupil = pupil + hip;
      face2.mood = mood;
      face2.saccades = count;
      const up = clamp2(0.215 - face2.y * 0.0165 + attention * 0.055 - wide2 * 0.085, -0.08, 0.7), lo = clamp2(0.12 + attention * 0.3 + face2.y * 0.035, -0.7, 0.8);
      face2.upper = mix(up, 1, lid);
      face2.lower = mix(lo, 1, Math.min(1, lid * 1.05));
      return face2;
    };
  }

  // src/scenes/gl.ts
  function program(gl, vs, fs) {
    const mk = (t, s) => {
      const o = gl.createShader(t);
      gl.shaderSource(o, "#version 300 es\nprecision highp float;precision highp int;\n" + s);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) ?? "shader");
      return o;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    ["aP", "aN", "aC", "aU"].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
    const cache = /* @__PURE__ */ new Map();
    return { p, u: (n) => {
      if (!cache.has(n)) cache.set(n, gl.getUniformLocation(p, n));
      return cache.get(n);
    } };
  }
  var FULL = "void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0.,1.);}";
  var persp = (fov, asp, n, f) => {
    const t = 1 / Math.tan(fov / 2);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
  };
  var ortho = (s, n, f) => new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]);
  var mul = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
    return o;
  };
  var look = (e, c) => {
    const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], nm = (a) => {
      const l = Math.hypot(...a);
      return [a[0] / l, a[1] / l, a[2] / l];
    }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = nm(sub2(e, c)), x = nm(cr([0, 1, 0], z)), y = cr(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dt(x, e), -dt(y, e), -dt(z, e), 1]);
  };

  // src/scenes/stage.ts
  async function loadModel(url, size, progress, stop) {
    const res = await fetch(url, { signal: stop });
    if (!res.ok || !res.body) throw new Error("The 3D model did not load");
    const total = Number(res.headers.get("content-length")) || size, rd = res.body.getReader(), parts = [];
    let got = 0;
    for (; ; ) {
      const { done, value } = await rd.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      progress(clamp(got / total, 0, 0.98));
    }
    let file = new Uint8Array(got);
    parts.reduce((o, b) => (file.set(b, o), o + b.length), 0);
    if (url.endsWith(".json")) {
      const raw = Uint8Array.from(atob(JSON.parse(new TextDecoder().decode(file))[0]), (c) => c.charCodeAt(0));
      file = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    }
    const jl = new DataView(file.buffer).getUint32(12, true);
    return { J: JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + jl))), bin: file.subarray(28 + jl) };
  }
  var KIND = { ceramic: 1, shell: 9, brain: 2, lens: 3, glass: 4, ivory: 6, ebony: 6, lacquer: 7, shirt: 8 };
  var VS = `in vec3 aP;in vec3 aN;in vec4 aC;in vec2 aU;uniform mat4 uM,uVP,uL;uniform int uBend;uniform float uK[88];uniform vec3 uS,uE,uW;uniform float uT,uFlip;out vec3 vP,vN,vO;out vec4 vS;out float vA,vU;
vec3 lim(float f){float a=.40,b=.64,m=.52;vec3 p0=mix(uS,uE,a/m),p1=mix(uE,uW,(b-m)/(1.-m));if(f<a)return mix(uS,uE,f/m);if(f>b)return mix(uE,uW,(f-m)/(1.-m));float t=(f-a)/(b-a);return mix(mix(p0,uE,t),mix(uE,p1,t),t);}
void main(){vec3 p=aP,n=aN;vU=aU.x;
if(uBend==1){int k=int(aU.x+.5)-21;p.y-=uK[k]*.0105*clamp((.15-p.x)/.15,0.,1.);}
if(uBend==2){float f=aU.x;vec3 c=lim(f),t=normalize(lim(min(f+.02,1.))-lim(max(f-.02,0.)));vec3 b=normalize(cross(uE-uS,uW-uE)),d=cross(t,b);p=c+b*aP.x+d*aP.z;n=normalize(b*aN.x+d*aN.z);}
if(uBend==3){float f=aU.x*aU.x;p.x+=f*.020*sin(uT*1.1+p.z*7.);p.z+=f*.008*sin(uT*.8+p.y*5.);}
vO=aP;vec4 w=uM*vec4(p,1.);w.y*=uFlip;vP=w.xyz;vN=mat3(uM)*n;vN.y*=uFlip;vA=aC.r;vS=uL*vec4(vP+normalize(vN)*.004,1.);gl_Position=uVP*w;}`;
  var FS = `in vec3 vP,vN,vO;in vec4 vS;in float vA,vU;uniform vec3 uCam,uCol,uKey,uKeyC,uRimA,uRimAC,uRimB,uRimBC,uLo,uHi,uSoft,uGlow;uniform float uT,uMet,uRou,uHead,uShT,uDim,uView;uniform int uKind;uniform vec4 uWave[5];uniform highp sampler2DShadow uSh;out vec4 o;
float shadow(){vec3 s=vS.xyz*.5+.5;if(s.z>1.||abs(vS.x)>1.||abs(vS.y)>1.)return 1.;float a=0.;for(int i=0;i<9;i++){vec2 f=vec2(i%3-1,i/3-1)*1.5*uShT;a+=texture(uSh,vec3(s.xy+f,s.z-.0016));}return a/9.;}
float bx(vec3 r,vec3 d,vec2 z,float s){vec3 x=normalize(cross(vec3(0,1,0),d)),y=cross(d,x);float k=dot(r,d);vec2 q=vec2(dot(r,x),dot(r,y))/max(k,.001);return k>0.?smoothstep(z.x+s,z.x-s,abs(q.x))*smoothstep(z.y+s,z.y-s,abs(q.y)):0.;}
vec3 env(vec3 r,float ro){float s=.05+ro*.75,m=1./(1.+ro*2.2);vec3 c=mix(uLo,uHi,smoothstep(-.6,.8,r.y));c+=uSoft*bx(r,normalize(uKey),vec2(.45,.32),s)*m;c+=uRimAC*.55*bx(r,normalize(uRimA),vec2(.10,.9),s)*m;c+=uRimBC*.55*bx(r,normalize(uRimB),vec2(.12,.9),s)*m;return c;}
vec3 lit(vec3 N,vec3 V,vec3 L,vec3 lc,vec3 al,float me,float ro){vec3 H=normalize(L+V);float nl=max(dot(N,L),0.),nv=max(dot(N,V),.02),nh=max(dot(N,H),0.),a=ro*ro,a2=a*a,dd=nh*nh*(a2-1.)+1.,D=a2/(3.1416*dd*dd),k=(ro+1.)*(ro+1.)/8.,G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);vec3 F0=mix(vec3(.04),al,me),F=F0+(1.-F0)*pow(1.-max(dot(H,V),0.),5.);return (al*(1.-me)*(1.-F)/3.1416+min(D*G,40.)*F)*lc*nl;}
/* Panel seams, drawn in the model's own space so they stay razor sharp. */
float seg(vec2 p,vec2 a,vec2 b){vec2 d=b-a,q=p-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
float seam(vec3 p){float x=abs(p.x),g=9.;if(p.z<.0)g=min(g,abs(p.z+.52+.18*p.y));if(p.z<.10&&p.y<-.20)g=min(g,abs(p.y+.36-.5*(p.z)));if(p.z>.4&&p.y>.2)g=min(g,max(x-.0,abs(p.y-.34)-.03)+.0);if(p.z>.3){vec2 q=vec2(x-.30,p.y+.135);g=min(g,seg(q,vec2(0.,0.),vec2(.10,.045)));}return g;}
void main(){vec3 N=normalize(vN),V=normalize(uCam-vP);if(dot(N,V)<0.&&uKind!=4)N=reflect(N,V);vec3 al=uCol;float me=uMet,ro=uRou,ao=vA;vec3 em=vec3(0);
if((uKind==1||uKind==9)&&uHead>.5){float g=seam(vO),w=min(fwidth(g),.012);float l=1.-smoothstep(.0035,.0035+w*1.2,g);al*=1.-.88*l;ao*=1.-.4*l;if(uKind==1){/* lips: a warmer, slightly glossier porcelain */float x=abs(vO.x),my=-.3585-.30*x*x;float y=vO.y-my;float e=(1.-smoothstep(.95,1.12,length(vec2(x/.112,y>0.?y/.040:y/.062))))*step(.5,vO.z);al=mix(al,vec3(.60,.20,.17),e*.72);ro=mix(ro,.24,e);vec2 k=vec2(x-.31,vO.y+.10);al=mix(al,al*vec3(1.,.80,.74),exp(-dot(k*vec2(5.,8.),k*vec2(5.,8.)))*.55*step(.2,vO.z));}}
if(uKind==2){float t=0.;for(int i=0;i<5;i++){float d=distance(vO,uWave[i].xyz),a=uWave[i].w;if(a<2.5){float q=(d-a*1.05)/.075;t+=exp(-q*q)*exp(-a*1.7)+.55*exp(-d*d*26.)*exp(-a*4.5);}}float v=abs(sin(vO.x*31.+3.*sin(vO.z*17.)+2.*sin(vO.y*23.)))*abs(sin(vO.z*29.+3.*sin(vO.y*19.)+1.7*sin(vO.x*13.)));float th=1.-smoothstep(.0,.16,v);em=uGlow*t*(.32+2.6*th)+uGlow*th*.030;al*=.35+.5*ao;ao*=.75;}
if(uKind==3){/* the eye: porcelain white, graphite iris, a thin lit ring. It never moves. */vec3 e=vec3(sign(vO.x)*.215,.036,.572),d=normalize(vO-e);vec3 g=normalize(vec3(-sign(vO.x)*.03,-.14,1.));float a=acos(clamp(dot(d,g),-1.,1.));vec3 t=d-g*dot(d,g);float an=atan(t.y,t.x);float w=fwidth(a);float ir=1.-smoothstep(.40-w,.40+w,a),pu=1.-smoothstep(.155-w,.155+w,a);float f=.5+.5*sin(an*46.+3.*sin(an*7.));al=mix(vec3(.66,.67,.70),mix(vec3(.030,.045,.07),vec3(.12,.17,.24),f*smoothstep(.40,.17,a)),ir);al=mix(al,vec3(.003),pu);al*=1.-.75*smoothstep(-.02,.16,d.y+.0);em=uGlow*(smoothstep(.030,.0,abs(a-.29))*.85+smoothstep(.02,.0,abs(a-.40))*.10);ro=.07;}
if(uKind==8){float l=step(fract((vO.y-1.05)*42.),.10);al*=1.-.55*l*step(1.04,vO.y);}
float sh=shadow();vec3 c=lit(N,V,normalize(uKey),uKeyC*sh,al,me,ro)+lit(N,V,normalize(uRimA),uRimAC,al,me,ro)+lit(N,V,normalize(uRimB),uRimBC,al,me,ro);
if(uKind==1){vec3 K=normalize(uKey);float w=max((dot(N,K)+.35)/1.35,0.)-max(dot(N,K),0.);c+=al*vec3(1.,.72,.62)*uKeyC*w*.10*mix(.5,1.,sh);vec3 H=normalize(K+V);c+=uKeyC*pow(max(dot(N,H),0.),420.)*.55*sh;}
vec3 F0=mix(vec3(.04),al,me),R=reflect(-V,N),F=F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-max(dot(N,V),0.),5.);
if(uKind==4){float f=pow(1.-abs(dot(N,V)),2.6);vec3 s=env(reflect(-V,N),.02);float a=clamp(.015+f*.55+dot(s,vec3(.055)),0.,.85);vec3 g=mix(uHi*1.1+.05,vec3(.85,.95,1.),f)*(.25+f)+s*.55;g=g*(2.51*g+.03)/(g*(2.43*g+.59)+.14);o=vec4(pow(g,vec3(1./2.2))*a,a)*uDim;return;}
c+=(al*(1.-me)*env(N,1.)*.45+env(R,ro)*F*.9)*ao*mix(.6,1.,sh);
if(uView==1.){float h=.5+.5*dot(N,normalize(vec3(-.4,.7,.55)));c=vec3(.9)*mix(vec3(.25,.28,.5),vec3(1.),h)*ao*mix(.7,1.,sh)*.8;}
c+=em;c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2))*uDim,1.);}`;
  var DV = VS.replace(/out vec3 vP,vN,vO;out vec4 vS;out float vA,vU;/, "vec3 vP,vN,vO;vec4 vS;float vA,vU;");
  var NV = `layout(location=0) in vec3 aA;layout(location=1) in vec3 aB;layout(location=2) in vec4 aT;uniform mat4 uM,uVP;uniform vec2 uR;uniform float uFlip,uPx,uBi;out float vK;out vec4 vT;out float vS;
void main(){float k=float(gl_VertexID/2),s=float(gl_VertexID%2)*2.-1.;vec4 a=uM*vec4(aA,1.),b=uM*vec4(aB,1.);a.y*=uFlip;b.y*=uFlip;vec4 A=uVP*a,B=uVP*b;vec2 d=normalize((B.xy/B.w-A.xy/A.w)*uR+1e-5);vec4 P=mix(A,B,k);P.xy+=vec2(-d.y,d.x)*s*uPx/uR*P.w*2.;P.z-=uBi*P.w;gl_Position=P;vK=k;vT=aT;vS=s;}`;
  var NF = `in float vK,vS;in vec4 vT;uniform vec2 uAge;uniform vec3 uGlow;uniform float uDim;out vec4 o;float sp(float a,float b,float t){if(min(a,b)>50.)return 0.;float q=t-mix(a,b,vK);return (exp(-q*q*900.)*1.5+.55*step(0.,q)*exp(-q*5.))*exp(-t*.55);}
void main(){float e=sp(vT.x,vT.y,uAge.x)+sp(vT.z,vT.w,uAge.y);float w=1.-vS*vS*.75;o=vec4((uGlow*(.20+e*1.7)+vec3(1.)*e*e*.55)*w*uDim,0.);}`;
  var PV = `layout(location=0) in vec3 aA;layout(location=2) in vec2 aT;uniform mat4 uM,uVP;uniform vec2 uAge,uR;uniform float uFlip,uPx,uBi;out float vE;void main(){vec4 a=uM*vec4(aA,1.);a.y*=uFlip;gl_Position=uVP*a;gl_Position.z-=uBi*1.3*gl_Position.w;float e=0.;float x=uAge.x-aT.x,y=uAge.y-aT.y;if(aT.x<50.&&x>0.)e+=exp(-x*5.5);if(aT.y<50.&&y>0.)e+=exp(-y*5.5);vE=e;gl_PointSize=uPx*(2.2+7.*min(e,1.));}`;
  var PF = `in float vE;uniform vec3 uGlow;uniform float uDim;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float c=exp(-r*5.);o=vec4((mix(uGlow,vec3(1.),min(vE,1.)*c)*c*(.40+1.9*vE))*uDim,0.);}`;
  var ident = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  function createStage(gl, model, shadowSize = 1536) {
    const main = program(gl, VS, FS), dep = program(gl, DV, "void main(){}"), link = program(gl, NV, NF), dot = program(gl, PV, PF);
    const { J, bin } = model;
    const prims = [], rest = {};
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
    J.nodes.forEach((nd) => {
      rest[nd.name] = nd.matrix ? new Float32Array(nd.matrix) : ident();
      J.meshes[nd.mesh].primitives.forEach((pr) => {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        ["POSITION", "NORMAL", "COLOR_0", "TEXCOORD_0"].forEach((k, i) => {
          const ai = pr.attributes[k];
          if (ai === void 0) {
            gl.vertexAttrib4f(i, 0, 0, 0, 1);
            return;
          }
          const a = J.accessors[ai], v = J.bufferViews[a.bufferView];
          gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
          gl.bufferData(gl.ARRAY_BUFFER, bin.subarray(v.byteOffset, v.byteOffset + v.byteLength), gl.STATIC_DRAW);
          gl.enableVertexAttribArray(i);
          gl.vertexAttribPointer(i, size[a.type], a.componentType, a.componentType !== gl.FLOAT, v.byteStride ?? 0, 0);
        });
        const ia = J.accessors[pr.indices], iv = J.bufferViews[ia.bufferView];
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bin.subarray(iv.byteOffset, iv.byteOffset + iv.byteLength), gl.STATIC_DRAW);
        const m = J.materials[pr.material], q = m.pbrMetallicRoughness;
        prims.push({ node: nd.name, mat: m.name, vao, n: ia.count, type: ia.componentType, col: q.baseColorFactor.slice(0, 3), met: q.metallicFactor, rou: q.roughnessFactor, kind: KIND[m.name] ?? 0, bend: nd.name === "keys" ? 1 : nd.name.startsWith("sleeve") ? 2 : nd.name === "tails" ? 3 : 0, head: nd.name === "head" ? 1 : 0 });
      });
    });
    gl.bindVertexArray(null);
    const tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, shadowSize, shadowSize);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.DEPTH_TEST);
    const nn = J.extras.neurons, P = nn.p, E = nn.e, count = P.length / 3, links = E.length / 2, near = Array.from({ length: count }, () => []);
    for (let i = 0; i < E.length; i += 2) {
      const a = E[i], b = E[i + 1], d = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
      near[a].push([b, d]);
      near[b].push([a, d]);
    }
    const seg = new Float32Array(links * 6), lt = new Float32Array(links * 4).fill(99), pt = new Float32Array(count * 2).fill(99);
    for (let i = 0; i < links; i++) for (let k = 0; k < 3; k++) {
      seg[i * 6 + k] = P[E[i * 2] * 3 + k];
      seg[i * 6 + 3 + k] = P[E[i * 2 + 1] * 3 + k];
    }
    const lvao = gl.createVertexArray(), lb = gl.createBuffer(), pvao = gl.createVertexArray(), pb = gl.createBuffer();
    gl.bindVertexArray(lvao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, seg, gl.STATIC_DRAW);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, lb);
    gl.bufferData(gl.ARRAY_BUFFER, lt, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(pvao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.bufferData(gl.ARRAY_BUFFER, pt, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    const waves = Array.from({ length: 5 }, () => [0, 0, 0, 9]);
    let ages = [9, 9], wi = 0;
    const fire = (which = Math.floor(Math.random() * count), reach = 1) => {
      const at3 = new Float32Array(count).fill(99);
      at3[which] = 0;
      const open = [which], done = new Uint8Array(count);
      while (open.length) {
        let b = 0;
        for (let i = 1; i < open.length; i++) if (at3[open[i]] < at3[open[b]]) b = i;
        const u = open.splice(b, 1)[0];
        if (done[u]) continue;
        done[u] = 1;
        for (const [v, d] of near[u]) {
          const t = at3[u] + d / 1.25 + 0.012;
          if (t < at3[v] && t < reach) {
            at3[v] = t;
            open.push(v);
          }
        }
      }
      for (let i = 0; i < links; i++) {
        lt[i * 4 + 2] = lt[i * 4];
        lt[i * 4 + 3] = lt[i * 4 + 1];
        lt[i * 4] = at3[E[i * 2]];
        lt[i * 4 + 1] = at3[E[i * 2 + 1]];
      }
      for (let i = 0; i < count; i++) {
        pt[i * 2 + 1] = pt[i * 2];
        pt[i * 2] = at3[i];
      }
      ages = [0, ages[0]];
      waves[wi] = [P[which * 3], P[which * 3 + 1], P[which * 3 + 2], 0];
      wi = (wi + 1) % 5;
      gl.bindBuffer(gl.ARRAY_BUFFER, lb);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, lt);
      gl.bindBuffer(gl.ARRAY_BUFFER, pb);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, pt);
    };
    const tick = (dt) => {
      ages = [ages[0] + dt, ages[1] + dt];
      waves.forEach((w) => {
        w[3] += dt;
      });
    };
    const keys = new Float32Array(88), sleeves = {};
    const st = { hidden: /* @__PURE__ */ new Set(), t: 0, clay: 0 };
    const shape = (pg, p, M) => {
      gl.uniformMatrix4fv(pg.u("uM"), false, M);
      gl.uniform1i(pg.u("uBend"), p.bend);
      if (p.bend === 2) {
        const s = sleeves[p.node];
        gl.uniform3fv(pg.u("uS"), s.s);
        gl.uniform3fv(pg.u("uE"), s.e);
        gl.uniform3fv(pg.u("uW"), s.w);
      }
      gl.bindVertexArray(p.vao);
      gl.drawElements(gl.TRIANGLES, p.n, p.type, 0);
    };
    const each = (list2, f, want) => {
      for (const [n, M] of list2) {
        if (st.hidden.has(n)) continue;
        for (const p of prims) if (p.node === n && want(p)) f(p, M);
      }
    };
    const shadow = (L, list2) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.viewport(0, 0, shadowSize, shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(dep.p);
      gl.uniformMatrix4fv(dep.u("uVP"), false, L);
      gl.uniform1f(dep.u("uFlip"), 1);
      gl.uniform1f(dep.u("uT"), st.t);
      gl.uniform1fv(dep.u("uK"), keys);
      each(list2, (p, M) => shape(dep, p, M), (p) => p.kind !== 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };
    const draw = (o) => {
      const { u } = main, l = o.light, dim = o.dim ?? 1;
      gl.useProgram(main.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(u("uSh"), 0);
      gl.uniformMatrix4fv(u("uVP"), false, o.VP);
      gl.uniformMatrix4fv(u("uL"), false, o.L);
      gl.uniform3fv(u("uCam"), o.cam);
      gl.uniform1f(u("uShT"), 1 / shadowSize);
      gl.uniform1f(u("uT"), st.t);
      gl.uniform1f(u("uFlip"), o.flip ? -1 : 1);
      gl.uniform1f(u("uDim"), dim);
      gl.uniform1f(u("uView"), st.clay);
      for (const [k, v] of [["uKey", l.key], ["uKeyC", l.keyC], ["uRimA", l.rimA], ["uRimAC", l.rimAC], ["uRimB", l.rimB], ["uRimBC", l.rimBC], ["uLo", l.lo], ["uHi", l.hi], ["uSoft", l.soft], ["uGlow", l.glow]]) gl.uniform3fv(u(k), v);
      gl.uniform4fv(u("uWave[0]"), waves.flat());
      gl.uniform1fv(u("uK"), keys);
      const one = (p, M) => {
        gl.uniform3fv(u("uCol"), p.col);
        gl.uniform1f(u("uMet"), p.met);
        gl.uniform1f(u("uRou"), p.rou);
        gl.uniform1i(u("uKind"), p.kind);
        gl.uniform1f(u("uHead"), p.head);
        shape(main, p, M);
      };
      each(o.list, one, (p) => p.kind !== 4);
      const brain = o.list.find((i) => i[0] === "head_brain")?.[1];
      if (brain && !st.clay) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.depthMask(false);
        for (const [pg, vao] of [[link, lvao], [dot, pvao]]) {
          gl.useProgram(pg.p);
          gl.uniformMatrix4fv(pg.u("uM"), false, brain);
          gl.uniformMatrix4fv(pg.u("uVP"), false, o.VP);
          gl.uniform2f(pg.u("uR"), o.w * o.dpr, o.h * o.dpr);
          gl.uniform2f(pg.u("uAge"), ages[0], ages[1]);
          gl.uniform3fv(pg.u("uGlow"), l.glow);
          gl.uniform1f(pg.u("uFlip"), o.flip ? -1 : 1);
          gl.uniform1f(pg.u("uDim"), dim);
          gl.uniform1f(pg.u("uBi"), o.bias ?? 6e-4);
          gl.uniform1f(pg.u("uPx"), (pg === link ? 0.8 : 1) * o.dpr);
          gl.bindVertexArray(vao);
          if (pg === link) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, links);
          else gl.drawArrays(gl.POINTS, 0, count);
        }
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      gl.useProgram(main.p);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      each(o.list, one, (p) => p.kind === 4);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    };
    return { rest, nodes: J.nodes.map((n) => n.name), keys, sleeves, state: st, shadowTex: tex, neuronCount: count, neurons: P, fire, tick, shadow, draw, zw: J.extras.zw ?? {} };
  }

  // src/scenes/watcher.ts
  var MOVE = `uniform vec4 uLid;uniform vec3 uGz[2];uniform float uBrow;
vec2 turn(vec2 yz,float a){float s=sin(a),c=cos(a);return vec2(yz.x*c+yz.y*s,yz.y*c-yz.x*s);}
float lidT(vec3 p,float up){return p.x>0.?mix(uLid.y,uLid.x,up):mix(uLid.w,uLid.z,up);}
vec3 frown(vec3 p){float w=exp(-pow((p.y-20.)/9.,2.))*smoothstep(4.,13.,p.y);p.y+=uBrow*w*1.5;p.x-=min(uBrow,0.)*sign(p.x)*-1.*w*smoothstep(34.,8.,abs(p.x))*.9;return p;}
vec3 bulge(vec3 u,vec3 g,float k){float l=length(u);vec3 d=u/l;float a=acos(clamp(dot(d,g),-1.,1.))/.46;return u+d*1.24*exp(-a*a)*k;}
void swing(inout vec3 p,vec3 d,inout vec3 n,vec3 dn,float t,float prox){vec3 c=vec3(p.x>0.?32.:-32.,0.,0.),g=p.x>0.?uGz[0]:uGz[1],u=p-c,v=u+d;float r0=length(u.yz),r1=length(v.yz),w0=atan(u.y,u.z),dw=atan(v.y,v.z)-w0;dw-=6.2831853*floor(dw/6.2831853+.5);
float w=w0+t*dw,r=mix(r0,r1,t),k=smoothstep(4.,8.,min(r0,r1));vec3 q=mix(mix(u,v,t),vec3(mix(u.x,v.x,t),r*sin(w),r*cos(w)),k);vec3 a=n,b=n+dn;a.yz=turn(a.yz,t*dw*k);b.yz=turn(b.yz,(t-1.)*dw*k);n=normalize(mix(a,b,clamp(t,0.,1.)));p=c+bulge(q,g,prox);}`;
  var VS2 = `in vec3 aP;in vec3 aN;in vec4 aC;in vec2 aU;layout(location=4) in vec3 aD;layout(location=5) in vec3 aE;layout(location=6) in vec2 aL;uniform mat4 uVP,uL;uniform int uMorph,uIsEye;uniform mat3 uE;uniform vec3 uEc;uniform float uOff;out vec3 vP,vN,vO;out vec4 vS,vC;out vec2 vU,vL;${MOVE}
void main(){vec3 p=aP,n=aN;vC=aC;vL=aL;if(uMorph==1){float t=lidT(p,aL.x);swing(p,aD,n,aE,t,aL.y);p=frown(p);vC.r=mix(aC.r,aC.a,clamp(t,0.,1.));}if(uIsEye==1){p=uE*p;p.x+=sign(p.x)*1.75*smoothstep(7.8,12.2,abs(p.x));p+=uEc;n=uE*n;}vO=aP;vP=p;vN=n;vU=aU;vS=uL*vec4(p+normalize(n)*uOff,1.);gl_Position=uVP*vec4(p,1.);}`;
  var HV = `in vec3 aP;in vec3 aN;in vec4 aC;in vec2 aU;layout(location=4) in vec3 aD;layout(location=6) in vec2 aL;uniform mat4 uVP,uL;uniform vec3 uCam;uniform float uPx;out vec3 vP,vT;out vec4 vS,vC;out float vA,vX;${MOVE}
void main(){vec3 T=normalize(aN),B=cross(T,vec3(0,0,1));B/=max(length(B),1e-5);vec3 m=aP-B*aU.x*aU.y,c=vec3(aP.x>0.?32.:-32.,0.,0.),u=aP-c,v=u+aD;float dw=atan(v.y,v.z)-atan(u.y,u.z);dw-=6.2831853*floor(dw/6.2831853+.5);dw*=lidT(aP,aL.x);vec3 q=m-c;q.yz=turn(q.yz,dw);T.yz=turn(T.yz,dw);vec3 g=aP.x>0.?uGz[0]:uGz[1];q=c+bulge(q,g,aL.y);q=frown(q);
vec3 V=normalize(uCam-q);float px=uPx*length(uCam-q),w=max(aU.y,px*.62);vA=min(1.,aU.y/w);vec3 S=normalize(cross(T,V));q+=S*aU.x*w;vP=q;vT=T;vC=aC;vX=aU.x;vS=uL*vec4(q,1.);gl_Position=uVP*vec4(q,1.);}`;
  var DV2 = VS2.replace(/out vec3 vP,vN,vO;out vec4 vS,vC;out vec2 vU,vL;/, "vec3 vP,vN,vO;vec4 vS,vC;vec2 vU,vL;");
  var LIGHT = `uniform vec3 uCam,uKey,uKeyC;uniform vec3 uLine[8];uniform float uShT,uClay,uFade,uSeed;uniform highp sampler2DShadow uSh;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float shade(vec4 S,float rad){vec3 s=S.xyz*.5+.5;if(s.z>1.||abs(S.x)>1.||abs(S.y)>1.)return 1.;float a=0.,r=hash(gl_FragCoord.xy)*6.283;for(int i=0;i<14;i++){float t=float(i)*2.39996+r,q=sqrt((float(i)+.5)/14.);a+=texture(uSh,vec3(s.xy+vec2(cos(t),sin(t))*q*rad*uShT,s.z-.0011-.00022*rad*q));}return a/14.;}
float bx(vec3 r,vec3 d,vec2 z,float s){vec3 x=normalize(cross(vec3(0,1,0),d)),y=cross(d,x);float k=dot(r,d);vec2 q=vec2(dot(r,x),dot(r,y))/max(k,.001);return k>0.?smoothstep(z.x+s,z.x-s,abs(q.x))*smoothstep(z.y+s,z.y-s,abs(q.y)):0.;}
/* What a shiny thing sees: one tall soft window at the key, a faint bounce, and black. */
vec3 room(vec3 r,float ro){float s=.03+ro*.9,m=1./(1.+ro*5.);vec3 K=normalize(uKey);vec3 c=uKeyC*32.*bx(r,K,vec2(.18,.46),s)*m*(.75+.25*r.y);if(ro>.05)c*=.15;c+=uKeyC*.06*bx(r,normalize(vec3(-.25,.75,.6)),vec2(.7,.25),.35+s)*m;c+=vec3(.010,.011,.012)*(.35+.65*smoothstep(-.4,.9,r.y));return c;}
vec3 spill(vec3 p,vec3 n,float wrap){vec3 c=vec3(0);for(int i=0;i<8;i++){vec3 d=uLine[i]-p;float q=dot(d,d);c+=max((dot(n,d)/sqrt(q)+wrap)/(1.+wrap),0.)/(q+9.);}return vec3(.50,1.,.012)*c*uFade;}
float ggx(float nh,float nl,float nv,float ro){float a=ro*ro,a2=a*a,d=nh*nh*(a2-1.)+1.,k=(ro+1.)*(ro+1.)/8.;return min(a2/(3.1416*d*d)/((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.),60.);}
vec3 film(vec3 c){c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}
vec4 done(vec3 c){float g=hash(gl_FragCoord.xy+uSeed)-.5;c=film(c);return vec4(c+g*(.006+.012*c.g*(1.-c.g))*step(.0005,c.g+c.r),1.);}
vec3 clay(vec3 N,vec3 V,float ao,float sh){float h=max(dot(N,normalize(uKey)),0.)*sh;return vec3(.62)*(ao*(.14+.12*max(N.y+.4,0.))+h*.85)+.04*pow(max(dot(reflect(-V,N),normalize(uKey)),0.),20.);}`;
  var SKIN = `in vec3 vP,vN,vO;in vec4 vS,vC;in vec2 vU,vL;out vec4 o;uniform sampler2D uAlb,uDet;uniform vec4 uLid;${LIGHT}
void main(){vec3 N=normalize(vN),V=normalize(uCam-vP),K=normalize(uKey);if(dot(N,V)<0.)N=-N;float ao=vC.r,sh=shade(vS,5.);ao=mix(ao,max(ao,.5),vC.g);sh=mix(sh,.2+.8*sh,vC.g);
if(uClay>.5){o=done(clay(N,V,ao,sh));return;}
vec3 al=texture(uAlb,vU).rgb,dt=texture(uDet,vU).rgb;vec2 b=(dt.xy-.5)*2.;vec3 px=dFdx(vP),py=dFdy(vP);vec2 ux=dFdx(vU),uy=dFdy(vU);vec3 T=normalize(px*uy.y-py*ux.y+1e-7),B=normalize(py*ux.x-px*uy.x+1e-7);float dtm=sign(ux.x*uy.y-ux.y*uy.x);T*=dtm;B*=dtm;T=normalize(T-N*dot(N,T));B=normalize(B-N*dot(N,B));
float wet=vC.g,t=clamp(vO.x>0.?uLid.x:uLid.z,0.,1.)*vL.x*vL.y;float str=.72*(1.-wet*.8)*(1.-.45*t);vec3 D=normalize(N+(T*b.x+B*b.y)*str);
al=mix(al,vec3(.36,.165,.140),wet*.85);
/* light goes in, spreads and comes out red: each colour sees its own, softer version of the surface */
vec3 Nr=normalize(mix(D,N,.80)),Ng=normalize(mix(D,N,.38));vec3 dif=vec3((dot(Nr,K)+.22)/1.22,(dot(Ng,K)+.12)/1.12,(dot(D,K)+.07)/1.07);dif=max(dif,0.);dif=pow(dif,vec3(1.25));vec3 ss=vec3(pow(sh,.76),pow(sh,.94),sh);
vec3 aoc=pow(vec3(ao),vec3(.93,1.03,1.05));vec3 c=al*dif*ss*uKeyC*mix(vec3(1.),aoc,.55);
vec3 am=mix(vec3(.010,.011,.013),vec3(.036,.038,.040),.5+.5*N.y);am+=uKeyC*.018*max(dot(N,normalize(vec3(.55,.1,.8))),0.);c+=al*am*aoc*1.5;
float nv=max(dot(D,V),.03),nl=max(dot(D,K),0.);vec3 H=normalize(K+V);float nh=max(dot(D,H),0.),cav=smoothstep(.12,.62,dt.b),F=.028+.972*pow(1.-max(dot(H,V),0.),5.);
float s=ggx(nh,nl,nv,.50)*.72+ggx(nh,nl,nv,.30)*.34;s*=mix(cav,1.,wet)*(1.+.35*vL.y);c+=uKeyC*F*s*nl*sh*.62;
if(wet>.02){c+=room(reflect(-V,normalize(N+vec3(noise(vO.xy*3.)-.5,noise(vO.yx*3.+7.)-.5,0.)*.35)),.10)*(.03+.5*pow(1.-nv,5.))*wet*sh*1.6;}
c+=room(reflect(-V,N),.7)*(.02+.35*pow(1.-max(dot(N,V),0.),4.))*ao*mix(.25,1.,sh);
c+=al*spill(vP,normalize(mix(D,N,.5)),.35)*9.*ao;
c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.86);o=done(c*uFade);}`;
  var EYE = `in vec3 vP,vN,vO;in vec4 vS,vC;in vec2 vU,vL;out vec4 o;uniform sampler2D uIris,uIrisH,uScl;uniform mat3 uE;uniform vec3 uEc;uniform vec4 uTab[48];uniform vec4 uLid;uniform float uPupil,uFix;${LIGHT}
const float R=12.2,CZ=5.61,CR=7.8;
/* the exact eyeball: a sphere with a smaller, steeper sphere (the cornea) growing out of it */
vec2 prof(float a){float s=sin(a),c=cos(a),b=CZ*c,q=sqrt(max(CR*CR-CZ*CZ+b*b,.01)),r=b+q,dr=-CZ*s*(1.+b/q),h=clamp(.5+.5*(r-R)/.35,0.,1.);return vec2(mix(R,r,h)+.35*h*(1.-h),dr*h);}
void main(){vec3 V=normalize(uCam-vP),K=normalize(uKey),d=vP-uEc,e=uFix>.5?d*uE:vO;float l=length(e),a=acos(clamp(e.z/l,-1.,1.)),rr=length(e.xy);vec2 az=e.xy/max(rr,1e-4),pr=prof(a);vec3 rad=e/l,tan_=vec3(az*cos(a),-sin(a)),n=normalize(rad*pr.x-tan_*pr.y);vec3 N=uE*n,p=rad*pr.x;float sh=shade(vS,5.);
/* where the lids are, in millimetres above and below this point */
float sd=uEc.x>0.?1.:-1.,lx=clamp((d.x*sd+15.)/28.*23.,0.,22.999),el=atan(d.y,d.z);int i0=int(lx)+(sd>0.?0:24);vec4 tb=mix(uTab[i0],uTab[i0+1],smoothstep(0.,1.,fract(lx)));vec2 ld=sd>0.?uLid.xy:uLid.zw;float du=(mix(tb.x,tb.y,ld.x)-el)*12.2,dl=(el-mix(tb.z,tb.w,ld.y))*12.2;du=max(du,0.);dl=max(dl,0.);
float ao=(1.-.70*exp(-du/1.6))*(1.-.50*exp(-dl/1.0))*(1.-.35*exp(-du/5.))*smoothstep(-16.5,-9.,d.x*sd)*mix(.4,1.,smoothstep(13.5,9.,d.x*sd));
if(uClay>.5){o=done(clay(N,V,ao,sh));return;}
/* ---- white ---- */
vec2 su=az*a/1.7453*vec2(sd,1.)*.5+.5;vec3 al=texture(uScl,su).rgb;vec3 wob=vec3(noise(su*90.)-.5,noise(su*90.+31.)-.5,0.)*.05*smoothstep(.5,.75,a);vec3 Ns=normalize(N+wob);
al=mix(al,vec3(.44,.24,.205),max(smoothstep(-9.,-13.4,d.x*sd)*.75,smoothstep(8.,13.4,d.x*sd)*.50));vec3 dif=max(vec3((dot(N,K)+.42)/1.42,(dot(N,K)+.30)/1.30,(dot(N,K)+.24)/1.24),0.);float sg=.16+.84*sh;vec3 ssh=vec3(pow(sg,.85),pow(sg,.95),sg);vec3 am=vec3(.034,.036,.039);vec3 aoc=pow(vec3(ao),vec3(.8,1.,1.05));vec3 c=al*(dif*ssh*uKeyC*.80+am*1.6)*aoc;
/* ---- iris, seen through the cornea: the view ray bends, then lands on a slightly domed disc three millimetres down ---- */
vec3 ve=V*uE,le=K*uE;vec3 rd=refract(-ve,n,1./1.336);float zi=10.05,t=(zi-p.z)/min(rd.z,-.05);vec2 h=p.xy+rd.xy*t;float hr=length(h);t=(zi+.35*(1.-smoothstep(0.,5.9,hr))-.10-p.z)/min(rd.z,-.05);h=p.xy+rd.xy*t;hr=length(h);
vec2 hd=h/max(hr,1e-4);float ir=hr/5.95,pp=uPupil/5.95,q=clamp((ir-pp)/(1.-pp),0.,1.),tr=mix(.17,.985,pow(q,.92));vec2 iu=hd*tr*vec2(sd,1.)*.5+.5;vec3 ia=texture(uIris,iu).rgb;ia=mix(vec3(dot(ia,vec3(.3,.59,.11))),ia,.72)*vec3(.92,.90,.88);float e1=.0035,h0=texture(uIrisH,iu).r,hx=texture(uIrisH,iu+vec2(e1,0.)).r,hy=texture(uIrisH,iu+vec2(0.,e1)).r;vec2 gr=vec2(hx-h0,hy-h0)*vec2(sd,1.);
vec3 li=normalize(vec3(le.xy*.72,max(le.z,.12)+.25)),ni=normalize(vec3(-gr*5.5+hd*.10,1.));float dn=max(dot(ni,li),0.);vec2 lh=normalize(le.xy+1e-4);float ca=.62+1.15*smoothstep(-.35,.95,dot(hd*min(ir,1.),-lh));float wall=1.-.55*smoothstep(.45,1.,dot(hd,lh)*ir);
float ph=smoothstep(.0,.35,h0);vec3 ic=ia*(dn*ca*wall*uKeyC*1.5*mix(.35,1.,sh)+am*2.4)*mix(.55,1.1,ph);ic*=mix(1.,.10,smoothstep(.74,1.02,ir));ic*=mix(.55,1.,smoothstep(0.,.10,q));
float w=max(fwidth(ir),.012);float pu=1.-smoothstep(pp-w*1.2,pp+w*1.2,ir+.010*(h0-.5));ic=mix(ic,vec3(.0012,.0012,.0014),pu);ic*=mix(ao,1.,.25);
float lim=smoothstep(5.35,6.35,rr+.10*(noise(az*4.+9.)-.5));vec3 edge=mix(ic,c*vec3(.50,.52,.56),.30);c=mix(mix(ic,edge,smoothstep(.0,.45,lim)),c,smoothstep(.18,1.,lim));c*=1.-.30*exp(-pow((rr-6.05)/.45,2.));
/* ---- the tear film over everything ---- */
float men=smoothstep(.34,.02,dl);vec3 Nw=normalize(mix(Ns,N,1.-lim)+vec3(0.,1.,.25)*men*.9);vec3 Rv=reflect(-V,Nw);float nv=max(dot(Nw,V),0.),F=.024+.976*pow(1.-nv,5.);
float lash=.55+.45*sin(d.x*5.2+2.*sin(d.x*1.7))*sin(d.x*3.1+1.);float blk=smoothstep(.10,.75,Rv.y*.9+1.0*exp(-du/2.4)-.25*lash);float vis=(1.-blk*.96)*mix(.12,1.,sh);
vec3 sp=room(Rv,.02)*F*vis*(.35+.65*ao)*mix(1.,.55,lim)*(1.-.55*men);sp+=uKeyC*ggx(max(dot(Nw,normalize(K+V)),0.),max(dot(Nw,K),0.),max(nv,.05),.16)*F*.05*sh*lim*ao;c=c*(1.-F)+sp;
vec3 sl=spill(vP,N,.2);c+=al*sl*6.*ao*lim+ia*sl*3.*(1.-lim);
c=mix(c,c*vec3(1.05,.80,.74)+vec3(.010,.003,.002)*dif,smoothstep(.55,.0,min(du,dl))*.55);o=done(c*uFade);}`;
  var WORN = `in vec3 vP,vN,vO;in vec4 vS,vC;in vec2 vU,vL;out vec4 o;uniform vec3 uCol;uniform int uKind;uniform float uMet,uRou,uVar;${LIGHT}
vec2 flat_(vec3 p){vec3 d=normalize(p-vec3(0,5,-60));float a=acos(clamp(d.z,-1.,1.));return d.xy/max(length(d.xy),1e-4)*a*85.;}
float seg(vec2 p,vec2 a,vec2 b){vec2 d=b-a,q=p-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
/* cuts and engraved lines on the plates, in millimetres; negative is inside a cut */
float cuts(vec2 q){float g=9.;if(uKind==1){vec2 v=q-vec2(-54.,-76.);float c=.93,s=-.36;v=vec2(v.x*c+v.y*s,-v.x*s+v.y*c);float i=clamp(floor(v.y/3.3+.5),-2.,2.);v.y-=i*3.3;g=min(g,length(vec2(max(abs(v.x+i*1.1)-6.5,0.),v.y))-.62);}return g;}
float lines(vec2 q){float g=9.;if(uKind==2){g=min(g,seg(q,vec2(4.,-33.),vec2(26.,-37.)));g=min(g,seg(q,vec2(26.,-37.),vec2(35.,-47.)));g=min(g,abs(length(q-vec2(24.,-72.))-1.5));}if(uKind==1){g=min(g,seg(q,vec2(-94.,-30.),vec2(-60.,-41.)));g=min(g,seg(q,vec2(-60.,-41.),vec2(-34.,-38.)));g=min(g,seg(q,vec2(62.,-34.),vec2(99.,-26.)));g=min(g,seg(q,vec2(58.,-88.),vec2(84.,-73.)));}return g;}
void main(){vec3 N=normalize(vN),V=normalize(uCam-vP),K=normalize(uKey);if(dot(N,V)<0.)N=reflect(N,V);float ao=vC.r,sh=shade(vS,2.6);if(uClay>.5){o=done(clay(N,V,ao,sh));return;}
vec3 al=uCol;float ro=uRou,F0=.04,cl=0.;vec2 q=flat_(vO);
if(uKind==1||uKind==2||uKind==5){
 float n1=noise(q*.9)*.6+noise(q*3.1)*.4,n2=noise(q*9.);
 if(uKind!=5){float g=cuts(q),wd=max(fwidth(g),.05);vec3 gx=dFdx(vP),gy=dFdy(vP);vec2 gg=vec2(dFdx(g),dFdy(g));vec3 dir=(gx*gg.x/max(dot(gx,gx),1e-5)+gy*gg.y/max(dot(gy,gy),1e-5));float lip=smoothstep(.75,.0,abs(g-.25));N=normalize(N+dir*lip*-1.1*step(g,3.));float in_=1.-smoothstep(-wd,wd,g);al*=1.-.97*in_;ao*=1.-.97*in_;
 float ln=lines(q),lw=max(fwidth(ln),.02);float li=1.-smoothstep(.16,.16+lw*1.3,ln);al*=1.-.8*li;ao*=1.-.7*li;
 /* wear: edges rubbed thin, a few chips and hair scratches */
 float ed=vU.y,ch=smoothstep(.6,.15,ed);if(uKind==1)al=mix(al,vec3(.11,.108,.105),ch*.45);else al=mix(al,vec3(.13,.12,.105),ch*.7);
 float sc=smoothstep(.985,1.,noise(vec2(q.x*.35+q.y*1.9,q.y*.10-q.x*.05)*3.))*.5;ro=mix(ro+.10*(n1-.5),.55,sc*.5);if(uKind==2)al*=.90+.13*n1-.10*smoothstep(5.,0.,ed)*n2;else al*=.93+.14*n1;}
 cl=uKind==5?0.:.8;}
if(uKind==3||uKind==4){/* cloth: a tight twill, rolled edges, two rows of stitches */
 vec2 w=q*(uVar>.5?1.9:1.45);w.x+=w.y;float tw=sin(w.x*6.283*.62)*.5+.5,wf=sin((w.x*.5-w.y*2.)*6.283*.62);float fd=1.-smoothstep(.12,.40,length(fwidth(w)));float hgt=(tw*.7+wf*.3)*fd;vec3 tx=normalize(cross(vec3(0,1,0),N)),ty=cross(N,tx);N=normalize(N+tx*(cos(w.x*6.283*.62)*.22)*fd+ty*(cos((w.x*.5-w.y*2.)*3.9)*.14)*fd+(tx*(noise(q*.23)-.5)+ty*(noise(q*.23+40.)-.5))*.22);al*=.72+.55*hgt*fd+.25*(1.-fd)+.18*(noise(q*2.7)-.5);
 if(uKind==3){float ed=vU.y;for(int k=0;k<1;k++){float y=ed-2.6,x=fract(vU.x/3.1+float(k)*.5)*3.1-1.55;float st=length(vec2(max(abs(x)-.92,0.),y));float on=1.-smoothstep(.20,.20+max(fwidth(ed),.05),st);float dip=smoothstep(1.1,.2,abs(y));ao*=1.-.35*dip*(1.-on);al=mix(al,vec3(.062,.062,.060),on*.8);N=normalize(N+vec3(0.,.35,0.)*on*sign(y));}}
 if(uVar>.5){ro=.52;F0=.045;cl=.22;}}
float nv=max(dot(N,V),.03),nl=max(dot(N,K),0.);vec3 H=normalize(K+V);float nh=max(dot(N,H),0.),fr=pow(1.-max(dot(H,V),0.),5.);vec3 f0=mix(vec3(F0),al,uMet),F=f0+(1.-f0)*fr;
vec3 c=al*(1.-uMet)*nl*sh*uKeyC*mix(1.,ao,.4)+F*ggx(nh,nl,nv,ro)*nl*sh*uKeyC*.8;
c+=(al*(1.-uMet)*vec3(.030,.031,.034)*(.5+.5*N.y)+room(reflect(-V,N),ro)*(f0+(1.-f0)*pow(1.-nv,5.)*(1.-ro*.6))*mix(.12,1.,sh)*(uMet>.5?.8:.55))*ao;
if(cl>0.)c+=(room(reflect(-V,N),.13)*(.035+.6*pow(1.-nv,5.))*mix(.08,1.,sh))*ao*cl;
if(uKind==3||uKind==4){float f=pow(1.-nv,3.);c+=vec3(.05,.051,.05)*f*uKeyC*max(dot(N,K)+.25,0.)*sh*ao*.35;}
c+=(al+.03)*spill(vP,N,.1)*(uMet>.5?18.:11.)*mix(ao,1.,.3);
if(uKind<3)c*=smoothstep(.0,.16,nv);
if(uKind==6)c=vec3(.42,1.,.010)*2.1*(.6+.4*max(dot(N,V),0.));
c*=smoothstep(-205.,-96.,vP.y);o=done(c*uFade);}`;
  var WET_ = SKIN.replace(/vec3 al=texture[\s\S]*?al=mix\(al,vec3\([^;]*wet\*\.85\);/, "float wet=1.;vec3 dt=vec3(.5,.5,.6);vec3 D=normalize(N+vec3(noise(vO.xy*4.)-.5,noise(vO.yx*4.+3.)-.5,0.)*.5),al=mix(vec3(.42,.15,.125),vec3(.56,.30,.25),noise(vO.xy*2.3));float lx=abs(vO.x)-32.;al=mix(vec3(.40,.19,.165),al*.8,.35);al=mix(al,vec3(.36,.27,.24)*mix(1.,.36,step(0.,lx)),vU.x);ao=max(ao,.65);sh=.32+.68*sh;");
  var WET = WET_.replace("*wet*sh*1.6", "*wet*sh*.35");
  var HAIR = `in vec3 vP,vT;in vec4 vS,vC;in float vA,vX;out vec4 o;uniform vec3 uCol;${LIGHT}
void main(){vec3 T=normalize(vT),V=normalize(uCam-vP),K=normalize(uKey);float sh=shade(vS,2.);float tl=dot(T,K),tv=dot(T,V),sl=sqrt(max(1.-tl*tl,0.)),sv=sqrt(max(1.-tv*tv,0.));float d=sl,s=pow(max(sl*sv-tl*tv,0.),38.),s2=pow(max(sl*sv-(tl+.12)*(tv+.12),0.),9.);
vec3 al=uCol*(.7+.8*vC.g);vec3 c=al*d*uKeyC*.55*mix(.25,1.,sh)+uKeyC*(s*.050+s2*.055*al/max(uCol.r*8.,.02)*.12)*mix(.1,1.,sh)+al*.05;if(uClay>.5)c=vec3(.10)+.2*d*sh;c+=al*spill(vP,normalize(V-T*tv),.4)*5.;
float a=vA*(1.-smoothstep(.55,1.,abs(vX))*.6)*mix(1.,.35,smoothstep(.75,1.,vC.r));vec3 f=done(c*mix(vC.a,1.,.4)*uFade).rgb;o=vec4(f*a,a);}`;
  var KINDS = { ceramic: 1, bone: 2, cloth: 3, liner: 4, metal: 5, light: 6 };
  async function mountWatcher(canvas2, url, shown2, gone, leave) {
    const gl = canvas2.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("This browser has no WebGL2");
    const free = () => gl.getExtension("WEBGL_lose_context")?.loseContext(), model = await loadModel(url, 6e6, () => {
    }, leave).catch((e) => {
      free();
      throw e;
    });
    const J = model.J, bin = model.bin;
    const pics = await Promise.all(J.images.map(async (i) => {
      const v = J.bufferViews[i.bufferView];
      return createImageBitmap(new Blob([bin.slice(v.byteOffset, v.byteOffset + v.byteLength)], { type: i.mimeType }), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    }));
    const rm = reducedMotion();
    let dead = false;
    const trash = [];
    const mk = (v, f) => {
      const p = program(gl, v, f);
      trash.push(() => gl.deleteProgram(p.p));
      return p;
    };
    const skin = mk(VS2, SKIN), eye = mk(VS2, EYE), worn = mk(VS2, WORN), wet = mk(VS2, WET), hair = mk(HV, HAIR), depth = mk(DV2, "void main(){}");
    const buf = (target, i) => {
      const v = J.bufferViews[i], b = gl.createBuffer();
      gl.bindBuffer(target, b);
      gl.bufferData(target, bin.subarray(v.byteOffset, v.byteOffset + v.byteLength), gl.STATIC_DRAW);
      trash.push(() => gl.deleteBuffer(b));
    };
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, parts = [];
    J.nodes.forEach((nd) => J.meshes[nd.mesh].primitives.forEach((pr, k) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      trash.push(() => gl.deleteVertexArray(vao));
      const put = (slot, ai) => {
        if (ai === void 0) return;
        const a = J.accessors[ai], v = J.bufferViews[a.bufferView];
        buf(gl.ARRAY_BUFFER, a.bufferView);
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot, size[a.type], a.componentType, !!a.normalized, v.byteStride ?? 0, 0);
      };
      const at3 = pr.attributes, tg = pr.targets?.[0];
      [at3.POSITION, at3.NORMAL, at3.COLOR_0, at3.TEXCOORD_0, tg?.POSITION, tg?.NORMAL, at3.TEXCOORD_1].forEach((a, i) => put(i, a));
      const ia = J.accessors[pr.indices];
      buf(gl.ELEMENT_ARRAY_BUFFER, ia.bufferView);
      const m = J.materials[pr.material], q = m.pbrMetallicRoughness;
      parts.push({ node: nd.name, mat: m.name, vao, n: ia.count, type: ia.componentType, col: q.baseColorFactor.slice(0, 3), met: q.metallicFactor, rou: q.roughnessFactor, morph: !!tg, vary: nd.name === "whites" ? 1 - k * 2 : nd.name === "hood" && (k === 0 || k === 3) ? 1 : 0 });
    }));
    gl.bindVertexArray(null);
    const aniso = gl.getExtension("EXT_texture_filter_anisotropic"), tex = {};
    pics.forEach((im, i) => {
      const name = J.images[i].name, t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      const linear = name === "skin_detail" || name === "iris_height";
      gl.texImage2D(gl.TEXTURE_2D, 0, linear ? gl.RGBA8 : gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      im.close();
      tex[name] = t;
      trash.push(() => gl.deleteTexture(t));
    });
    const SM = 2048, st = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, st);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, st, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    trash.push(() => {
      gl.deleteTexture(st);
      gl.deleteFramebuffer(fb);
    });
    const lp = J.extras.lightpath, line = new Float32Array(24);
    for (let i = 0; i < 8; i++) {
      const f = (i + 0.5) / 8 * (lp.length / 3 - 1), a = Math.floor(f), t = f - a;
      for (let k = 0; k < 3; k++) line[i * 3 + k] = lp[a * 3 + k] * (1 - t) + lp[(a + 1) * 3 + k] * t;
    }
    const table = new Float32Array([...J.extras.lid_l, ...J.extras.lid_r]);
    let W = 1, H = 1, mm = 0.2, sx = 0, sy = 0, turn0 = -0.2, eyeX = 0, eyeY = 0, cap = 1.75, stop = () => {
    };
    const CAM = 1150;
    const frame = (w, h2) => {
      W = w;
      H = h2;
      const wide2 = w > h2 * 1.05;
      mm = wide2 ? Math.max(178 / h2, 158 / (w * 0.6)) : Math.max(122 / w, 210 / h2);
      eyeX = wide2 ? 0.655 : 0.462;
      eyeY = wide2 ? 0.44 : 0.335;
      sx = eyeX * 2 - 1;
      sy = 1 - eyeY * 2;
      turn0 = wide2 ? -0.2 : -0.13;
    };
    const size0 = () => {
      stop();
      stop = fit(canvas2, cap, frame);
    };
    size0();
    const think = createGaze(rm);
    let face2 = think(0.016, { at: null, still: 9 }), lit = 0, on = false, pose = null, only = false, slow = 0;
    const KEY2 = [-0.74, 0.385, 0.55];
    const rotY = (a) => new Float32Array([Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]), rotX = (a) => new Float32Array([1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1]), rotZ = (a) => new Float32Array([Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
    const back = (M, v, w) => {
      const p = [v[0] - w * M[12], v[1] - w * M[13], v[2] - w * M[14]];
      return [0, 1, 2].map((i) => M[i * 4] * p[0] + M[i * 4 + 1] * p[1] + M[i * 4 + 2] * p[2]);
    };
    const rad = Math.PI / 180;
    const draw = () => {
      const f = face2, p = pose, g = p?.gaze ?? [f.x, f.y], far = p?.far ?? f.far, hd = p?.head ?? [f.headX, f.headY, f.headZ], bl = p?.blink ?? 0, z = p?.zoom;
      const up = p?.upper ?? f.upper, lo = p?.lower ?? f.lower, u0 = up + (1 - up) * bl, l0 = lo + (1 - lo) * bl;
      const M = mul(move(0, -70, -75), mul(mul(rotY(turn0 + hd[0] * rad), rotX(-hd[1] * rad + 0.02)), mul(rotZ(hd[2] * rad), move(0, 70, 75))));
      const asp = W / H, tall = (z ? z.mm / W : mm) * H, P = persp(2 * Math.atan(tall / 2 / CAM), asp, 500, 2200), cy = z?.yaw ?? 0, cp = z?.pitch ?? 0, mid = [M[12] + M[8] * 6, M[13] + M[9] * 6, M[14] + M[10] * 6];
      let tx = mid;
      if (z) {
        const v = [z.x, z.y, 8];
        tx = [0, 1, 2].map((i) => M[i] * v[0] + M[4 + i] * v[1] + M[8 + i] * v[2] + M[12 + i]);
      } else {
        P[8] = -sx;
        P[9] = -sy;
      }
      const cam = [tx[0] + CAM * Math.sin(cy) * Math.cos(cp), tx[1] + CAM * Math.sin(cp), tx[2] + CAM * Math.cos(cy) * Math.cos(cp)], VP = mul(mul(P, look(cam, tx)), M), camH = back(M, cam, 1), keyH = back(M, KEY2, 0);
      const vis = z ? [mid[0], mid[1], mid[2] + CAM] : cam, dist = CAM * (1 + far * 2.2), ax = g[0] * rad, ay = g[1] * rad, goal = back(M, [mid[0] + (vis[0] - mid[0]) + Math.tan(ax) * dist, mid[1] + (vis[1] - mid[1]) + Math.tan(ay) * dist, mid[2] + dist], 1);
      const gz = [32, -32].map((x) => {
        const d = [goal[0] - x, goal[1], goal[2]], l = Math.hypot(...d), yaw = clamp(Math.atan2(d[0], d[2]), -0.62, 0.62), pit = clamp(Math.asin(d[1] / l), -0.5, 0.42);
        return [Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)];
      });
      const lids = [u0, l0, u0 + 0.012 * (1 - bl), l0], gza = new Float32Array(gz.flat()), brow = p?.brow ?? f.brow;
      const LM = mul(mul(ortho(142, 200, 640), look([KEY2[0] * 420, KEY2[1] * 420 - 18, KEY2[2] * 420 - 30], [0, -18, -30])), M);
      const basis = (d) => {
        const h2 = Math.hypot(d[0], d[2]), x = [d[2] / h2, 0, -d[0] / h2], y = [d[1] * x[2], d[2] * x[0] - d[0] * x[2], -d[1] * x[0]];
        return new Float32Array([...x, ...y, ...d]);
      };
      const moveU = (pg, m) => {
        gl.uniform4fv(pg.u("uLid"), lids);
        gl.uniform3fv(pg.u("uGz[0]"), gza);
        gl.uniform1f(pg.u("uBrow"), brow);
        if (pg !== hair) {
          gl.uniform1i(pg.u("uMorph"), m.morph ? 1 : 0);
          gl.uniform1i(pg.u("uIsEye"), 0);
          gl.uniform1f(pg.u("uOff"), pg === worn ? 0.7 : 0.14);
        }
      };
      const go2 = (m) => {
        gl.bindVertexArray(m.vao);
        gl.drawElements(gl.TRIANGLES, m.n, m.type, 0);
      };
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.viewport(0, 0, SM, SM);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(depth.p);
      gl.uniformMatrix4fv(depth.u("uVP"), false, LM);
      gl.uniformMatrix4fv(depth.u("uL"), false, LM);
      for (const m of parts) {
        if (m.mat === "light" || m.mat === "eye") continue;
        if (m.mat === "lash" || m.mat === "brow") gl.disable(gl.CULL_FACE);
        moveU(depth, m);
        go2(m);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas2.width, canvas2.height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, st);
      const use = (pg) => {
        gl.useProgram(pg.p);
        gl.uniformMatrix4fv(pg.u("uVP"), false, VP);
        gl.uniformMatrix4fv(pg.u("uL"), false, LM);
        gl.uniform3fv(pg.u("uCam"), camH);
        gl.uniform3fv(pg.u("uKey"), keyH);
        gl.uniform3f(pg.u("uKeyC"), 1.5, 1.5, 1.45);
        gl.uniform3fv(pg.u("uLine[0]"), line);
        gl.uniform1f(pg.u("uShT"), 1 / SM);
        gl.uniform1i(pg.u("uSh"), 0);
        gl.uniform1f(pg.u("uClay"), p?.clay ? 1 : 0);
        gl.uniform1f(pg.u("uFade"), lit);
        gl.uniform1f(pg.u("uSeed"), p ? 0 : Math.random() * 9);
      };
      const bind = (pg, list2) => list2.forEach(([u, t], i) => {
        gl.activeTexture(gl.TEXTURE1 + i);
        gl.bindTexture(gl.TEXTURE_2D, tex[t]);
        gl.uniform1i(pg.u(u), i + 1);
      });
      use(skin);
      bind(skin, [["uAlb", "skin"], ["uDet", "skin_detail"]]);
      for (const m of parts) if (m.mat === "skin") {
        moveU(skin, m);
        go2(m);
      }
      use(wet);
      for (const m of parts) if (m.mat === "wet") {
        moveU(wet, m);
        go2(m);
      }
      use(worn);
      for (const m of parts) {
        const k = KINDS[m.mat];
        if (!k) continue;
        moveU(worn, m);
        gl.uniform3fv(worn.u("uCol"), m.col);
        gl.uniform1f(worn.u("uMet"), m.met);
        gl.uniform1f(worn.u("uRou"), m.rou);
        gl.uniform1i(worn.u("uKind"), k);
        gl.uniform1f(worn.u("uVar"), m.vary);
        go2(m);
      }
      use(eye);
      bind(eye, [["uIris", "iris"], ["uIrisH", "iris_height"], ["uScl", "sclera"]]);
      gl.uniform4fv(eye.u("uTab[0]"), table);
      gl.uniform1f(eye.u("uPupil"), p?.pupil ?? f.pupil);
      for (const m of parts) if (m.mat === "eye") [32, -32].forEach((x, i) => {
        if (m.vary * x < 0) return;
        moveU(eye, m);
        gl.uniform1i(eye.u("uIsEye"), m.vary ? 0 : 1);
        gl.uniform1f(eye.u("uFix"), m.vary ? 1 : 0);
        gl.uniformMatrix3fv(eye.u("uE"), false, basis(gz[i]));
        gl.uniform3f(eye.u("uEc"), x, 0, 0);
        go2(m);
      });
      use(hair);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.uniform1f(hair.u("uPx"), tall / CAM / canvas2.height);
      for (const m of parts) if (m.mat === "lash" || m.mat === "brow") {
        moveU(hair, m);
        gl.uniform3fv(hair.u("uCol"), m.col);
        go2(m);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
      if (!on) {
        on = true;
        shown2();
      }
    };
    const quit = loop(canvas2, (_, dt) => {
      if (dead || only) return;
      const r = canvas2.getBoundingClientRect(), seen = pointer.x >= 0 && pointer.moved > 0;
      let at3 = null;
      if (seen) {
        const px = (pointer.x - r.left - eyeX * W) * mm, py = (r.top + eyeY * H - pointer.y) * mm;
        at3 = [clamp(Math.atan(px / 520) / rad, -15, 15), clamp(Math.atan(py / 520) / rad, -10, 9)];
      }
      face2 = think(dt, { at: at3, still: seen ? (performance.now() - pointer.moved) / 1e3 : 9, light: clamp(-face2.x / 14) });
      lit = rm ? 1 : damp(lit, 1, 1.6, dt);
      draw();
      if (dt > 0.034) {
        const d = devicePixelRatio || 1, now2 = Math.min(cap, d), least = d < 1.5 ? 0.75 : 1;
        if (++slow > 50 && now2 > least) {
          slow = 0;
          cap = Math.max(least, now2 * 0.78);
          size0();
        }
      } else slow = Math.max(0, slow - 1);
    });
    const lost = (e) => {
      e.preventDefault();
      dead = true;
      canvas2.style.visibility = "hidden";
      gone();
    };
    canvas2.addEventListener("webglcontextlost", lost);
    const dbg = window;
    if (/^(localhost|127\.)/.test(location.hostname)) dbg.__watcher = { pose: (p) => {
      pose = p;
      only = true;
      lit = 1;
      draw();
      return gl.getError();
    }, play: () => {
      pose = null;
      only = false;
    }, face: () => ({ ...face2 }), tris: parts.reduce((a, m) => a + m.n / 3 * (m.mat === "eye" ? 2 : 1), 0) };
    return { destroy() {
      if (dbg.__watcher) delete dbg.__watcher;
      quit();
      stop();
      dead = true;
      canvas2.removeEventListener("webglcontextlost", lost);
      trash.forEach((f) => f());
      free();
    } };
  }

  // src/sections/Hero.tsx
  function Hero() {
    let c, scene, gone = false;
    const leave = new AbortController();
    const [on, setOn] = createSignal(false), [still, setStill] = createSignal(false);
    onSettled(() => {
      const start = () => {
        if (!gone)
          mountWatcher(c, site.watcher, () => setOn(true), () => setStill(true), leave.signal).then((s) => {
            if (gone)
              s.destroy();
            else
              scene = s;
          }, () => {
            if (!gone)
              setStill(true);
          });
      };
      const wait = "requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 600 }) : setTimeout(start, 60);
      return () => {
        gone = true;
        leave.abort();
        if ("cancelIdleCallback" in window)
          cancelIdleCallback(wait);
        else
          clearTimeout(wait);
        scene?.destroy();
      };
    });
    return h("section", { class: "watch" }, h("h1", { class: "sr-only" }, "Perspective2077"), h("canvas", { ref: (e) => {
      c = e;
    }, get class() {
      return ["watch-canvas", { on: on() }];
    }, role: "img", "aria-label": "A hooded, masked head in the dark. Only the eyes are uncovered, and they look back at you." }), createComponent(Show, { get when() {
      return still();
    }, get children() {
      return h("img", { class: "watch-still", src: "img/watcher.jpg", alt: "" });
    } }), h("div", { class: "watch-text" }, h("p", {}, "Look long enough and it looks back."), h("span", {}, "Scroll down")));
  }

  // src/scenes/netrunner.ts
  var KEY = [-2, 3.4, 5.2];
  var RIM = [5.4, 1.3, -1.5];
  var BACK = [-5.5, 2.6, -3.4];
  var vec = (v) => `normalize(vec3(${v.map((x) => x.toFixed(2)).join()}))`;
  var LIB = `uniform vec4 uView;uniform float uShift,uWide;
const vec3 KEY=${vec(KEY)},RIM=${vec(RIM)},BACK=${vec(BACK)};
const vec3 KC=vec3(1.86,1.76,1.62),RC=vec3(.42,.62,3.3),BC=vec3(.28,.42,2.3),EMB=vec3(1.,.165,.022);
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
/* The room: blue-black, with one field of electric blue far behind her. Fog fades to exactly this, so the hoses dissolve into it. */
vec3 room(vec2 px){vec2 q=px/uView.xy*2.-1.;q.x=(q.x-uShift)*uView.x/uView.y;vec2 a=q-vec2(.30,.16);float d=length(a*vec2(.82,1.));float g=exp(-d*d*1.55)*.135+exp(-d*d*.42)*.028;return vec3(.0022,.0034,.0125)+vec3(.013,.030,1.)*g*.8;}
float veil(vec2 px){return uWide>.5?smoothstep(.20,.50,px.x/uView.x):1.;}
vec3 done(vec3 c,vec2 px){c=mix(vec3(.0022,.0034,.0125),c,veil(px));c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2))+(h21(px+.37)-.5)/255.;}
`;
  var VS3 = `in vec3 aP;in vec3 aN;in vec4 aC;in vec2 aU;layout(location=4) in vec3 aD;uniform mat4 uVP,uL,uH;uniform vec3 uCam,uPiv,uTurn;uniform float uPx,uHead,uRib,uBreath,uT,uSway;out vec3 vP,vN,vD,vO;out vec4 vC,vL;out vec2 vU;out float vW;
vec3 rx(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);}
vec3 ry(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);}
void main(){vec3 p=aP,n=aN,d=aD;vC=aC;vU=aU;vW=1.;
if(uRib>.5){vec3 s=normalize(cross(d,n)+1e-5);p-=s*aU.x;}
vO=p;
float w=uHead>.5?1.:uHead<-.5?0.:smoothstep(-1.55,-.75,p.y);
if(w>0.){vec3 q=p-uPiv;q=ry(rx(q,uTurn.x*w),uTurn.y*w);n=ry(rx(n,uTurn.x*w),uTurn.y*w);d=ry(rx(d,uTurn.x*w),uTurn.y*w);p=q+uPiv;}
vec3 held=p;if(uSway<.5){float c=1.-w;p.y+=uBreath*(.018*c+.008*w);p.z+=uBreath*.022*c*smoothstep(-1.2,-2.4,p.y)*step(0.,p.z);}
else{float k=aC.g*6.283;p+=aC.a*vec3(.16*sin(uT*.61+k),.11*sin(uT*.47+k*1.7),.10*sin(uT*.53+k*2.3));}
n=normalize(n);
/* a hair is a flat strip that always faces you and is never thinner than half a pixel; what it lacks in width it loses in cover */
if(uRib>.5){vec3 V=normalize(uCam-p),s=normalize(cross(d,V));float px=distance(uCam,p)*uPx,ww=max(abs(aU.x),px*.55);vW=clamp(abs(aU.x)/ww,0.,1.);p+=s*ww*sign(aU.x);}
vP=p;vN=n;vD=d;vL=uL*vec4(held+n*.012,1.);gl_Position=uVP*vec4(p,1.);}`;
  var DEPTH = VS3.replace("out vec3 vP,vN,vD,vO;out vec4 vC,vL;out vec2 vU;out float vW;", "vec3 vP,vN,vD,vO;vec4 vC,vL;vec2 vU;float vW;");
  var FS2 = `in vec3 vP,vN,vD,vO;in vec4 vC,vL;in vec2 vU;in float vW;uniform vec3 uCam,uCol,uMap;uniform vec2 uCloth;uniform float uMet,uRou,uT,uClay,uShT,uFire[6];uniform int uSub;uniform vec3 uPort[10];uniform mat4 uH;uniform highp sampler2DShadow uSh;uniform sampler2D uTc,uTn;out vec4 o;
float shadow(float r){vec3 s=vL.xyz*.5+.5;if(s.z>1.||abs(vL.x)>1.||abs(vL.y)>1.)return 1.;float a=0.,k=h21(gl_FragCoord.xy)*6.283;for(int i=0;i<12;i++){float t=float(i)*2.4+k,q=sqrt((float(i)+.5)/12.)*r*uShT;a+=texture(uSh,vec3(s.xy+vec2(cos(t),sin(t))*q,s.z-.0011));}return a/12.;}
float box(vec3 r,vec3 d,vec2 z,float s){vec3 x=normalize(cross(vec3(0,1,0),d)),y=cross(d,x);float k=dot(r,d);vec2 q=vec2(dot(r,x),dot(r,y))/max(k,.001);return k>0.?smoothstep(z.x+s,z.x-s,abs(q.x))*smoothstep(z.y+s,z.y-s,abs(q.y)):0.;}
vec3 env(vec3 r,float ro){float s=.04+ro*.8,m=1./(1.+ro*2.4);vec3 c=mix(vec3(.004,.006,.030),vec3(.030,.040,.11),smoothstep(-.7,.9,r.y));c+=KC*.75*box(r,KEY,vec2(.34,.46),s)*m;c+=RC*.42*box(r,RIM,vec2(.16,.9),s)*m;c+=BC*.42*box(r,BACK,vec2(.16,.9),s)*m;c+=vec3(.02,.04,.6)*smoothstep(.1,-1.,r.z)*.20;return c;}
float ggx(float nh,float ro){float a=ro*ro,a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(3.1416*d*d);}
float spec(vec3 N,vec3 V,vec3 L,float ro,float f0){vec3 H=normalize(L+V);float nl=max(dot(N,L),0.),nv=max(dot(N,V),.03),k=(ro+1.)*(ro+1.)/8.,F=f0+(1.-f0)*pow(1.-max(dot(H,V),0.),5.);return min(ggx(max(dot(N,H),0.),ro),60.)*F*nl/((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);}
/* The ports are small and close: real point lights with a short reach. */
vec3 ember(vec3 p,vec3 N,float wrap){vec3 c=vec3(0);for(int i=0;i<10;i++){vec3 d=uPort[i]-p;float r2=dot(d,d);c+=EMB*max((dot(N,d/sqrt(r2))+wrap)/(1.+wrap),0.)*.085/(.045+r2)*exp(-r2*.55);}return c;}
/* The lower edge of the visor, from the same rule as the sculpt. Light leaks out under it onto the cheekbones and the nose. */
float under(vec3 h){float t=smoothstep(5.4,2.4,h.z),B=-1.42+1.42*exp(-h.x*h.x/1.5625)-.36*smoothstep(1.2,3.6,h.x)*smoothstep(6.2,4.,h.x)+.018*h.x*h.x;return mix(B,.30,t);}
#if K==0
vec3 tnorm(vec3 N,vec3 q,vec2 g){vec3 T=normalize(vec3(q.z,0.,-q.x));T=normalize(T-N*dot(N,T));vec3 B=cross(N,T);if(B.y<0.)B=-B;return normalize(N+T*g.x+B*g.y);}
/* Skin: light goes in and comes out redder and softer, so each colour channel sees a differently blurred normal. */
void main(){vec3 V=normalize(uCam-vP),h=(uH*vec4(vO,1.)).xyz;vec3 Ng=normalize(vN),Ns=normalize(vD);vec2 uv=vec2(atan(h.x,h.z-uMap.x)/6.28318+.5,(uMap.z-h.y)/(uMap.z-uMap.y));vec2 dx=dFdx(uv),dy=dFdy(uv);dx.x=fract(dx.x+.5)-.5;dy.x=fract(dy.x+.5)-.5;
vec3 al=pow(textureGrad(uTc,uv,dx,dy).rgb,vec3(2.2)),q=textureGrad(uTn,uv,dx,dy).rgb;vec2 g=(q.xy-.502)*1.2;float ro=clamp(q.z,.18,.9);vec3 N=tnorm(Ng,h-vec3(0.,0.,uMap.x),g*1.05);
if(uClay>.5){float s=shadow(5.);o=vec4(done(vec3(.55)*(max(dot(N,KEY),0.)*s*1.6+vC.r*.35),gl_FragCoord.xy),1.);return;}
vec3 nr=normalize(mix(N,Ns,.42)),ng=normalize(mix(N,Ns,.22)),nb=normalize(mix(N,Ns,.12));float sh=shadow(11.),ao=vC.r;vec3 shc=pow(vec3(sh),vec3(.88,.98,1.01)),aoc=pow(vec3(ao),vec3(.88,.99,1.02));
#define DIF(L) vec3(max((dot(nr,L)+.13)/1.13,0.),max((dot(ng,L)+.075)/1.075,0.),max((dot(nb,L)+.05)/1.05,0.))
vec3 dk=DIF(KEY),dr=DIF(RIM),db=DIF(BACK);vec3 c=al*dk*KC*shc*aoc/3.1416*1.22;c+=al*(dr*RC*.62+db*BC*.85)*aoc/3.1416;c+=al*aoc*mix(vec3(.022,.024,.040),vec3(.050,.054,.085),nr.y*.5+.5);c+=al*ember(vP,ng,.35)*aoc;
vec3 q3=h*10.;float gap=under(q3)-q3.y;c+=(al*.8+.10)*vec3(.035,.075,1.)*exp(-max(gap,0.)*.80)*smoothstep(-.35,.10,gap)*smoothstep(4.2,6.6,q3.z)*(.35+.65*max(dot(N,normalize(vec3(0.,.8,.6))),0.))*1.35;
c+=vec3(.70,.22,.13)*vC.g*(max(dot(-Ns,KEY),0.)*KC*.10+max(dot(-Ns,RIM),0.)*vec3(1.1,.4,.9)*.08);
float s1=spec(N,V,KEY,ro*.78,.030)*.62+spec(normalize(mix(N,Ns,.25)),V,KEY,min(ro*1.45,1.),.030)*.75;c+=KC*s1*sh*ao*.92;c+=(RC*spec(N,V,RIM,ro,.03)*.6+BC*spec(N,V,BACK,ro,.03)*.8)*ao*.8;
float fr=.03+.55*pow(1.-max(dot(N,V),0.),5.)*(1.-ro);c+=env(reflect(-V,N),ro)*fr*ao*ao*mix(.4,1.,sh)*1.5;o=vec4(done(c,gl_FragCoord.xy),1.);}
#elif K==1
/* Hair: two stretched highlights along the strand, light bleeding through from behind. */
float kk(vec3 T,vec3 V,vec3 L,vec3 N,float s,float e){vec3 t=normalize(T+N*s),H=normalize(L+V);float d=dot(t,H);return pow(sqrt(max(1.-d*d,0.)),e)*smoothstep(-1.,0.,d);}
void main(){vec3 V=normalize(uCam-vP),N=normalize(vN),T=normalize(vD);float al=1.,sd=vC.g,ao=vC.r;vec3 col=uCol;
if(uSub==0){float hp=vn(vec2(vU.x*26.,3.))*.55+vn(vec2(vU.x*7.,8.))*.45;al=smoothstep(0.,.50,vC.b-hp*.50);col*=mix(.16,1.,smoothstep(.05,.95,vC.b));float a=vn(vec2(vU.x*9.,vU.y*.35)),b=vn(vec2(vU.x*31.,vU.y*.8+9.));sd=a*.5+b*.5;float g=(b-.5)*.8+(a-.5)*.7;N=normalize(N+cross(N,T)*g);col*=.62;ao*=.62+.5*b;}
else{float e=1.-smoothstep(.9,1.,vU.y);al=vW*mix(1.,e,.9);float rt=smoothstep(.02,.55,vU.y);col*=mix(.14,1.,rt);al*=mix(.18,1.,smoothstep(0.,.22,vU.y));N=normalize(N+cross(N,T)*(sd-.5)*.9);}
const float sk=.62;col*=mix(.26,.74,sd*sd*.7+sd*.3);col=mix(col,vec3(.055,.052,.055),step(.80,fract(sd*7.31+vC.b*3.))*.75);
if(uClay>.5){o=vec4(vec3(.4)*ao,al);return;}
float sh=shadow(6.);vec3 c=vec3(0);
#define HL(L,LC,S) {float tl=dot(T,L),df=sqrt(max(1.-tl*tl,0.))*max((dot(N,L)+.35)/1.35,0.);c+=LC*S*(col*df*.42+sk*(kk(T,V,L,N,-.10+.12*(sd-.5),70.)*.10+kk(T,V,L,N,.13,16.)*col*.42)*smoothstep(-.25,.45,dot(N,L)));}
HL(KEY,KC,mix(.10,1.,sh)) HL(RIM,RC,.6) HL(BACK,BC,.6) c+=(RC*pow(max(dot(-V,RIM),0.),6.)+BC*pow(max(dot(-V,BACK),0.),6.))*.35*col*sk;c+=col*(vec3(.035,.045,.10)+ember(vP,N,.5)*.5);c*=ao;o=vec4(done(c,gl_FragCoord.xy),al);}
#elif K==2
/* Quilted canvas. The seams are recomputed here from the same rules the sculpt used, so the thread is always sharp. */
void main(){vec3 V=normalize(uCam-vP),N=normalize(vN),p=vO*10.;p=vec3(p.x/uCloth.x,(p.y-uCloth.y*10.)/uCloth.x,(p.z+4.)/uCloth.x-4.);float ao=vC.r,a=abs(p.x),px=length(fwidth(p));vec2 th=vec2(9.,0.);float zone=0.;vec2 wv;
if(uSub==1){float cy=p.y+17.8,n=cy/2.35;th=vec2(abs(fract(n+.5)-.5)*2.35,atan(p.x,p.z+3.6)*7.3);wv=vec2(th.y,p.y);zone=.35;ao*=mix(.62,1.,smoothstep(0.,.45,th.x));}
else{float e=-1.6-.05*(p.y+20.),w=8.2+.9*smoothstep(-19.,-15.,p.y);float f=max(abs(p.x-(e+w*.5))-w*.5,-(p.z-1.)),y=max(-(p.y+26.2+.10*a+.004*a*a-.8*exp(-a*a/9.)),a-13.8-.08*(p.y+24.));
if(f<0.){th=vec2(abs(f+.5),p.y);zone=1.;wv=p.xy;ao*=mix(.75,1.,smoothstep(0.,-.35,f));}
else if(y<0.){th=vec2(abs(y+.55),p.x+p.y);zone=.7;wv=vec2(p.x,p.y+p.z*.6);ao*=mix(.75,1.,smoothstep(0.,-.35,y))*mix(.55,1.,smoothstep(0.,.5,f));}
else{float Y=p.y+.40*sin(p.x*.21+1.)*sin(p.y*.17+.4)+.25*sin(p.x*.47+p.y*.31+2.)+.28*sin(p.z*.35+p.x*.1);float arm=a-14.2-.08*(Y+24.);vec2 q;if(arm>0.){float t=(a-16.6)*.122-(Y+22.4)*.992,h=atan(p.z+5.2,(a-16.6)*.992+.4)*5.6;q=vec2(t+h*.62,t-h*.62)/6.2;}else{float h=Y-.45*max(-(p.z+2.),0.)+.35*(p.z-4.);q=vec2(a+h,a-h)/7.4;}
vec2 d=abs(fract(q+.5)-.5)*(arm>0.?5.:5.2);th=d.x<d.y?vec2(d.x,q.y*5.2):vec2(d.y,q.x*5.2);wv=q*5.2;ao*=mix(.50,1.,smoothstep(0.,.55,th.x))*mix(.45,1.,smoothstep(0.,.8,min(y,f)));}
}
mat2 ro2=mat2(.8,-.6,.6,.8);vec2 wq=p.xy*.43+p.z*vec2(.31,.17);float wear=0.,wa=.5;for(int i=0;i<4;i++){wear+=wa*vn(wq);wq=ro2*wq*2.17+3.1;wa*=.5;}wear=clamp(wear*1.06,0.,1.);vec2 k=wv*13.;float tw=(sin((k.x+k.y)*3.1416)*.5+.5)*smoothstep(.032,.012,px);
vec3 col=zone>.6?vec3(.066,.071,.083):zone>.2?vec3(.050,.052,.060):vec3(.036,.039,.050);col*=.72+.56*wear;col*=1.-.30*tw;col=mix(col,col*1.9+.012,smoothstep(.52,.85,wear)*.28*(zone>.2?1.:.6));
float dash=smoothstep(.36,.30,abs(fract(th.y/.62)-.5)),line=smoothstep(.040+px*.7,.022,th.x)*dash*smoothstep(.40,.10,px);col=mix(col,vec3(.150,.060,.034)*(.45+.7*wear),line*.70);ao*=1.-.45*smoothstep(.20,.04,th.x)*(1.-line);
N=normalize(N+(vec3(vn(p.xy*3.1+p.z),vn(p.yz*3.3),vn(p.zx*2.9))-.5)*.16+vec3(tw-.5,.5-tw,0.)*.10);if(uClay>.5){float s=shadow(5.);o=vec4(done(vec3(.4)*(max(dot(N,KEY),0.)*s*1.6+ao*.35),gl_FragCoord.xy),1.);return;}
float sh=shadow(7.),ro=.68-.12*wear;vec3 c=col*(max((dot(N,KEY)+.1)/1.1,0.)*KC*sh+max(dot(N,RIM),0.)*RC+max(dot(N,BACK),0.)*BC)/3.1416*1.25;float fz=pow(1.-max(dot(N,V),0.),3.);c+=col*fz*(KC*.16*sh*max(dot(N,KEY),0.)+RC*.42*max(dot(N,RIM),0.)+BC*.42*max(dot(N,BACK),0.));
c+=(KC*spec(N,V,KEY,ro,.04)*sh+RC*spec(N,V,RIM,ro,.04)+BC*spec(N,V,BACK,ro,.04))*.75;c+=col*mix(vec3(.05,.055,.10),vec3(.11,.13,.26),N.y*.5+.5)*.9+col*ember(vP,N,.2)*1.6;c*=ao;float low=smoothstep(-3.5,-2.2,vP.y);c=mix(room(gl_FragCoord.xy)*.5,c,low);o=vec4(done(c,gl_FragCoord.xy),1.);}
#else
/* Metal, rubber, wet flesh and light. uSub: 0 steel, 1 hose, 2 thin line, 3 ember, 4 visor, 5 pad and straps */
void main(){vec3 V=normalize(uCam-vP),N=normalize(vN);vec3 al=uCol,em=vec3(0);float me=uMet,ro=uRou,ao=vC.r;float px=length(fwidth(vP))*10.;
if(uSub==1){float u=vU.x,a=vU.y;if(vC.b<.25){float s=sin(u*8.),f=smoothstep(.55,.12,px);N=normalize(N+normalize(vD)*cos(u*8.)*.55*f);ao*=mix(1.,.55+.45*smoothstep(-1.,.3,s),f);}
else if(vC.b<.75){vec2 q=vec2(a*14.,u*1.4);float k=max(sin((q.x+q.y)*3.1416),sin((q.x-q.y)*3.1416));al*=.8+.9*smoothstep(.2,.9,k)*smoothstep(.5,.1,px);ro=.42;me=.35;}else{al=vec3(.040,.043,.060);ro=.6;float w=fract(u*.42+a);al*=.75+.35*w;ao*=mix(1.,.6,smoothstep(.10,.0,w));}}
if(uSub==2){ro=.8;me=0.;al*=.5;int i=int(vC.b*8.+.5);float x=uFire[i]*70.-vU.x;float tail=step(0.,x)*exp(-x*.11),hd=exp(-x*x*.16);float live=exp(-uFire[i]*.75);em=(vec3(.05,.10,1.)*tail*.75+vec3(.45,.58,1.)*hd*.8)*live+vec3(.004,.007,.045);}
if(uSub==3)em=EMB*(3.4+.5*sin(uT*1.9+vC.g*6.28));
if(uSub==4){vec3 h=(uH*vec4(vO,1.)).xyz*10.;float pw=length(fwidth(h));/* a few thin slits, cut at the angle of a blind */float sl=0.;for(int i=0;i<4;i++){float f=float(i),y=i==3?1.62:1.02+.03*h.x,x0=i==0?-4.6:i==1?1.7:i==2?3.9:-4.2,x1=i==0?1.3:i==1?3.6:i==2?4.5:-2.9;sl+=smoothstep(.042+pw*.6,.020,abs(h.y-y))*smoothstep(0.,.05+pw,h.x-x0)*smoothstep(0.,.05+pw,x1-h.x)*step(5.,h.z);}
float ed=h.y-under(h);em=vec3(.03,.07,1.)*(sl*.30+smoothstep(.20,.0,ed)*smoothstep(3.4,5.,h.z)*.22);al*=1.-.8*sl;ao*=1.-.6*sl;float gr=vn(h.xy*5.+h.z)*.6+vn(h.xy*19.)*.4;ro=.40+.16*gr;}
if(uSub==5){vec3 h=(uH*vec4(vO,1.)).xyz*10.;float px2=length(fwidth(h));al*=.8+.5*vn(h.xy*9.+h.z*7.);al*=1.-.35*(sin((h.x+h.y+h.z)*34.)*.5+.5)*smoothstep(.12,.03,px2);}
if(uClay>.5){o=vec4(done(vec3(.4)*(max(dot(N,KEY),0.)+ao*.35),gl_FragCoord.xy),1.);return;}
if(uSub==2)N=normalize(vN);float sh=shadow(5.);vec3 F0=mix(vec3(.04),al,me),R=reflect(-V,N),df=al*(1.-me)/3.1416;float f0=max(F0.r,max(F0.g,F0.b));vec3 tint=F0/f0;vec3 c=df*(max(dot(N,KEY),0.)*KC*sh+max(dot(N,RIM),0.)*RC+max(dot(N,BACK),0.)*BC);c+=tint*(KC*spec(N,V,KEY,ro,f0)*sh+RC*spec(N,V,RIM,ro,f0)+BC*spec(N,V,BACK,ro,f0));
vec3 F=F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-max(dot(N,V),0.),5.);c+=env(R,ro)*F*ao+al*(1.-me)*vec3(.03,.036,.09)*ao;c+=(al*.8+.02)*ember(vP,N,.1)*(uSub==3?0.:.55);
c*=mix(ao,1.,.25);if(uSub==2)c*=.30;if(uSub<=3){float far=max(-vP.z-1.5,0.),f=1.-exp(-far*.30-far*far*.035);c=mix(c,room(gl_FragCoord.xy),f);em*=1.-f*.55;}
c+=em;o=vec4(done(c,gl_FragCoord.xy),1.);}
#endif`;
  var BG = "out vec4 o;void main(){o=vec4(done(room(gl_FragCoord.xy),gl_FragCoord.xy),1.);}";
  var GV = "uniform mat4 uVP;uniform vec3 uPort[10];uniform vec2 uPr;out vec2 vQ;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vQ=q;vec4 p=uVP*vec4(uPort[gl_InstanceID],1.);p.xy+=q*uPr*.62;p.z-=.004*p.w;gl_Position=p;}";
  var GF = "in vec2 vQ;out vec4 o;void main(){float r=dot(vQ,vQ);if(r>1.)discard;o=vec4(vec3(1.,.27,.07)*exp(-r*7.)*(1.-r)*veil(gl_FragCoord.xy)*.30,0.);}";
  var PART = { skin: [0, 0, 0, 0, 0], hair: [1, 1, 1, 1, 0], hair_cap: [1, 0, 1, 0, 0], jacket: [2, 0, -1, 0, 0], collar: [2, 1, -1, 0, 0], visor: [3, 4, 1, 0, 0], pad: [3, 5, 1, 0, 0], strap: [3, 5, 1, 0, 0], lead: [3, 5, 1, 0, 0], rack: [3, 0, -1, 0, 1], rack_dark: [3, 0, -1, 0, 1], ports: [3, 3, -1, 0, 1], hoses: [3, 1, -1, 0, 1], lines: [3, 2, -1, 0, 1] };
  async function mountNetrunner(canvas2, url, progress, onFire, lost, leave) {
    const gl = canvas2.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL is off in this browser");
    const free = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
    const model = await loadModel(url, 59e5, progress, leave).catch((e) => {
      free();
      throw e;
    }), J = model.J, X = J.extras, bin = model.bin;
    const progs = [0, 1, 2, 3].map((k) => program(gl, VS3, `#define K ${k}
${LIB}${FS2}`)), dep = program(gl, DEPTH, "void main(){}"), bg = program(gl, FULL, LIB + BG), glow = program(gl, GV, LIB + GF);
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, at3 = ["POSITION", "NORMAL", "COLOR_0", "TEXCOORD_0"];
    const parts = J.nodes.map((nd) => {
      const pr = J.meshes[nd.mesh].primitives[0], vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      [...at3, pr.attributes._SOFT !== void 0 ? "_SOFT" : "_DIR"].forEach((k, i) => {
        const ai = pr.attributes[k];
        if (ai === void 0) return;
        const a = J.accessors[ai], v = J.bufferViews[a.bufferView];
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, bin.subarray(v.byteOffset, v.byteOffset + v.byteLength), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, size[a.type], a.componentType, a.componentType !== gl.FLOAT, v.byteStride ?? 0, 0);
      });
      const ia = J.accessors[pr.indices], iv = J.bufferViews[ia.bufferView];
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bin.subarray(iv.byteOffset, iv.byteOffset + iv.byteLength), gl.STATIC_DRAW);
      const q = J.materials[pr.material].pbrMetallicRoughness, [prog, sub2, head, rib, sway] = PART[nd.name] ?? [3, 0, -1, 0, 0];
      return { name: nd.name, vao, n: ia.count, type: ia.componentType, col: q.baseColorFactor.slice(0, 3), met: q.metallicFactor, rou: q.roughnessFactor, prog, sub: sub2, head, rib, sway };
    });
    gl.bindVertexArray(null);
    const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    const maps = await Promise.all(J.images.map(async (im) => {
      const v = J.bufferViews[im.bufferView], b = await createImageBitmap(new Blob([bin.slice(v.byteOffset, v.byteOffset + v.byteLength)], { type: "image/jpeg" }), { colorSpaceConversion: "none" }), t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, b);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      b.close();
      return t;
    }));
    const S = coarse() ? 1536 : 2048, tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const H = new Float32Array(X.toHead);
    const kl = Math.hypot(...KEY), L = mul(ortho(2.35, 2, 14), look([KEY[0] / kl * 8, -0.7 + KEY[1] / kl * 8, KEY[2] / kl * 8 - 0.4], [0, -0.7, -0.4]));
    const C = X.cam, still = reducedMotion(), fires = new Float32Array(6).fill(99), sentAt = new Float64Array(6).fill(-99);
    let w = 1, h2 = 1, yaw = C.yaw, pitch = C.pitch, tyaw = yaw, tpitch = pitch, grab = false, moved = 0, lx = 0, ly = 0, since = 0, turn = 0, clay = 0, dead = false, nth = 0, pose = [0, 0, 0], breath = 0, now2 = 0;
    const fire = () => {
      if (dead) return;
      if (!still) sentAt[turn] = performance.now() / 1e3;
      turn = (turn + 1) % 6;
      onFire();
    };
    const dbg = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? window.__net ??= {} : null;
    const vertex = (g, VP, cam, px) => {
      const { u } = g;
      gl.useProgram(g.p);
      gl.uniformMatrix4fv(u("uVP"), false, VP);
      gl.uniformMatrix4fv(u("uL"), false, L);
      gl.uniformMatrix4fv(u("uH"), false, H);
      gl.uniform3fv(u("uCam"), cam);
      gl.uniform3fv(u("uPiv"), X.pivot);
      gl.uniform3fv(u("uTurn"), pose);
      gl.uniform1f(u("uPx"), px);
      gl.uniform1f(u("uBreath"), breath);
      gl.uniform1f(u("uT"), now2);
    };
    const put = (g, p) => {
      gl.uniform1f(g.u("uHead"), p.head);
      gl.uniform1f(g.u("uRib"), p.rib);
      gl.uniform1f(g.u("uSway"), p.sway);
      gl.bindVertexArray(p.vao);
      gl.drawElements(gl.TRIANGLES, p.n, p.type, 0);
    };
    const frame = (t, dt) => {
      if (gl.isContextLost()) return;
      if (t - since >= 1) {
        since = t;
        fire();
      }
      for (let i = 0; i < 6; i++) fires[i] = Math.min(99, t - sentAt[i]);
      now2 = still ? 0 : t;
      yaw = damp(yaw, tyaw, still ? 60 : 8, dt);
      pitch = damp(pitch, tpitch, still ? 60 : 8, dt);
      if (!still) {
        pose = [0.014 * Math.sin(t * 0.31) + 6e-3 * Math.sin(t * 0.83), 0.026 * Math.sin(t * 0.23 + 1) + 8e-3 * Math.sin(t * 0.61), 0];
        breath = Math.sin(t * 1.45);
      }
      if (dbg) {
        if (dbg.yaw !== void 0) yaw = tyaw = dbg.yaw;
        if (dbg.pitch !== void 0) pitch = tpitch = dbg.pitch;
        clay = dbg.clay ?? 0;
        dbg.now = { yaw, pitch };
      }
      if (nth++ % 3 === 0) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.viewport(0, 0, S, S);
        gl.enable(gl.DEPTH_TEST);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        {
          const b = breath;
          breath = 0;
          vertex(dep, L, KEY.map((v) => v * 2), 6e-4);
          breath = b;
        }
        for (const p of parts) put(dep, p);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      const asp = w / h2, wide2 = w > 1e3 && !dbg?.at, dist = C.dist * (dbg?.zoom ?? 1) * (wide2 ? Math.max(1, 1.5 / asp) : Math.max(1, 0.62 / asp * 1.02)), cp = Math.cos(pitch), A = dbg?.at ?? C.at, eye = [A[0] + Math.sin(yaw) * cp * dist, A[1] + Math.sin(pitch) * dist, A[2] + Math.cos(yaw) * cp * dist], P = persp(C.fov, asp, 1, 60), shift = wide2 ? 0.3 : 0;
      P[8] = -shift;
      const VP = mul(P, look(eye, A));
      const screen = (g) => {
        gl.uniform4f(g.u("uView"), canvas2.width, canvas2.height, 0, 0);
        gl.uniform1f(g.u("uShift"), shift);
        gl.uniform1f(g.u("uWide"), wide2 ? 1 : 0);
      };
      gl.viewport(0, 0, canvas2.width, canvas2.height);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(bg.p);
      screen(bg);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
      [tex, ...maps].forEach((m, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, m);
      });
      progs.forEach((g, i) => {
        const { u } = g;
        vertex(g, VP, eye, 2 * Math.tan(C.fov / 2) / canvas2.height);
        screen(g);
        gl.uniform1i(u("uSh"), 0);
        gl.uniform1i(u("uTc"), 1);
        gl.uniform1i(u("uTn"), 2);
        gl.uniform1f(u("uShT"), 1 / S);
        gl.uniform1f(u("uClay"), clay);
        gl.uniform3fv(u("uPort[0]"), X.ports);
        gl.uniform1fv(u("uFire[0]"), fires);
        gl.uniform3fv(u("uMap"), X.map);
        gl.uniform2fv(u("uCloth"), X.cloth);
        if (i === 1) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        for (const p of parts) {
          if (p.prog !== i) continue;
          gl.uniform1i(u("uSub"), p.sub);
          gl.uniform3fv(u("uCol"), p.col);
          gl.uniform1f(u("uMet"), p.met);
          gl.uniform1f(u("uRou"), p.rou);
          put(g, p);
        }
        if (i === 1) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      });
      if (!clay) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.depthMask(false);
        gl.useProgram(glow.p);
        screen(glow);
        gl.uniformMatrix4fv(glow.u("uVP"), false, VP);
        gl.uniform3fv(glow.u("uPort[0]"), X.ports);
        gl.uniform2f(glow.u("uPr"), P[0], P[5]);
        gl.bindVertexArray(null);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, X.ports.length / 3);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      if (dbg) dbg.frames = nth;
    };
    const aim = (dx, dy) => {
      tyaw = clamp(tyaw + dx, -0.62, 1);
      tpitch = clamp(tpitch + dy, -0.1, 0.3);
    };
    const down = (e) => {
      grab = true;
      moved = 0;
      lx = e.clientX;
      ly = e.clientY;
      canvas2.setPointerCapture(e.pointerId);
    };
    const move = (e) => {
      if (!grab) return;
      const dx = e.clientX - lx, dy = e.clientY - ly;
      moved += Math.abs(dx) + Math.abs(dy);
      aim(-dx * 5e-3, coarse() ? 0 : dy * 3e-3);
      lx = e.clientX;
      ly = e.clientY;
    };
    const up = (e) => {
      if (grab && moved < 6 && e.type === "pointerup") for (let i = 0; i < 3; i++) setTimeout(fire, i * 120);
      grab = false;
    };
    canvas2.addEventListener("pointerdown", down);
    canvas2.addEventListener("pointermove", move);
    canvas2.addEventListener("pointerup", up);
    canvas2.addEventListener("pointercancel", up);
    let cap = 1.75, slow = 0, unfit = () => {
    };
    const size0 = () => {
      unfit();
      unfit = fit(canvas2, cap, (a, b) => {
        w = a;
        h2 = b;
      });
    };
    size0();
    const stop = loop(canvas2, (t, dt) => {
      frame(t, dt);
      if (dt > 0.034) {
        const d = devicePixelRatio || 1, now3 = Math.min(cap, d), least = d < 1.5 ? 0.75 : 1;
        if (++slow > 50 && now3 > least) {
          slow = 0;
          cap = Math.max(least, now3 * 0.78);
          size0();
        }
      } else slow = Math.max(0, slow - 1);
    });
    const drop = (e) => {
      e.preventDefault();
      dead = true;
      stop();
      lost(new Error("The browser took the graphics memory back"));
    };
    canvas2.addEventListener("webglcontextlost", drop);
    progress(1);
    return { fire, nudge: aim, destroy() {
      dead = true;
      canvas2.removeEventListener("webglcontextlost", drop);
      unfit();
      stop();
      canvas2.removeEventListener("pointerdown", down);
      canvas2.removeEventListener("pointermove", move);
      canvas2.removeEventListener("pointerup", up);
      canvas2.removeEventListener("pointercancel", up);
      free();
    } };
  }

  // src/sections/Netrunner.tsx
  function Netrunner() {
    let c, box, scene, gone = false, sent = 0;
    const leave = new AbortController(), failed = (e) => {
      if (!gone)
        setFail(/^(WebGL|The 3D|The browser)/.test(e.message) ? e.message : "The portrait could not start");
    };
    const [load, setLoad] = createSignal(0);
    const [fail, setFail] = createSignal("");
    const [count, setCount] = createSignal(0);
    onSettled(() => {
      const io2 = new IntersectionObserver((es) => {
        if (!es.some((e) => e.isIntersecting))
          return;
        io2.disconnect();
        mountNetrunner(c, site.netrunner, setLoad, () => setCount(++sent), failed, leave.signal).then((s) => {
          if (gone)
            s.destroy();
          else
            scene = s;
        }, failed);
      }, { rootMargin: "600px" });
      io2.observe(box);
      return () => {
        gone = true;
        leave.abort();
        io2.disconnect();
        scene?.destroy();
      };
    });
    const keys = (e) => {
      const m = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] };
      const d = m[e.key];
      if (d) {
        e.preventDefault();
        scene?.nudge(...d);
      }
    };
    return h("section", { ref: (e) => {
      box = e;
    }, class: "construct relative overflow-hidden text-white" }, h("canvas", { ref: (e) => {
      c = e;
    }, tabindex: "0", role: "img", "aria-label": "3D portrait of a netrunner: a woman in her forties with silver hair tied in a knot, a dark work visor over her eyes and a quilted jacket. Hoses run from a rack behind her back into the dark. Drag or use the arrow keys to turn her.", get class() {
      return ["construct-canvas", { hidden: !!fail() }];
    }, onKeyDown: keys }), createComponent(Show, { get when() {
      return load() < 1 || fail();
    }, get children() {
      return h("div", { class: "construct-load" }, createComponent(Show, { get when() {
        return !fail();
      }, get fallback() {
        return h("p", {}, () => fail(), ". Everything else on the page still works.");
      }, get children() {
        return [h("p", { class: "mono" }, "Loading the model, ", () => Math.round(load() * 100), "%"), h("div", { class: "mt-2 h-2 bg-black" }, h("div", { class: "h-full bg-lime", get style() {
          return { width: `${load() * 100}%` };
        } }))];
      } }));
    } }), h("div", { class: "construct-text" }, h("h2", { class: "display" }, "Still connected"), h("p", { class: "mt-5 max-w-md text-lg leading-relaxed" }, "She sees the network. You see her. Every second one packet leaves through the thin lines behind her."), h("p", { class: "mt-6 flex items-baseline gap-3" }, h("b", { class: "thoughts" }, () => count()), " packets out since you got here"), h("div", { class: "mt-6 flex flex-wrap items-center gap-5" }, createComponent(Btn, { kind: "block", onPress: () => {
      for (let i = 0; i < 3; i++)
        setTimeout(() => scene?.fire(), i * 160);
    }, get children() {
      return "Send three more";
    } }), h("span", {}, () => coarse() ? "Swipe sideways to look around" : "Drag to look around"))));
  }

  // src/prototype1/stage.ts
  async function loadModel2(url, size, progress) {
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error("The 3D model did not load");
    const total = Number(res.headers.get("content-length")) || size, rd = res.body.getReader(), parts = [];
    let got = 0;
    for (; ; ) {
      const { done, value } = await rd.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      progress(clamp(got / total, 0, 0.98));
    }
    let file = new Uint8Array(got);
    parts.reduce((o, b) => (file.set(b, o), o + b.length), 0);
    if (url.endsWith(".json")) {
      const raw = Uint8Array.from(atob(JSON.parse(new TextDecoder().decode(file))[0]), (c) => c.charCodeAt(0));
      file = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    }
    const jl = new DataView(file.buffer).getUint32(12, true);
    return { J: JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + jl))), bin: file.subarray(28 + jl) };
  }
  var KIND2 = { ceramic: 1, shell: 9, brain: 2, lens: 3, glass: 4, wire_black: 5, wire_orange: 5, wire_lime: 5, wire_white: 5, ivory: 6, ebony: 6, lacquer: 7, shirt: 8, glow: 10 };
  var VS4 = `in vec3 aP;in vec3 aN;in vec4 aC;in vec2 aU;uniform mat4 uM,uVP,uL;uniform int uBend;uniform float uK[88];uniform vec3 uS,uE,uW;uniform float uT,uFlip;out vec3 vP,vN,vO;out vec4 vS;out float vA,vU;
vec3 lim(float f){float a=.40,b=.64,m=.52;vec3 p0=mix(uS,uE,a/m),p1=mix(uE,uW,(b-m)/(1.-m));if(f<a)return mix(uS,uE,f/m);if(f>b)return mix(uE,uW,(f-m)/(1.-m));float t=(f-a)/(b-a);return mix(mix(p0,uE,t),mix(uE,p1,t),t);}
void main(){vec3 p=aP,n=aN;vU=aU.x;
if(uBend==1){int k=int(aU.x+.5)-21;p.y-=uK[k]*.0105*clamp((.15-p.x)/.15,0.,1.);}
if(uBend==2){float f=aU.x;vec3 c=lim(f),t=normalize(lim(min(f+.02,1.))-lim(max(f-.02,0.)));vec3 b=normalize(cross(uE-uS,uW-uE)),d=cross(t,b);p=c+b*aP.x+d*aP.z;n=normalize(b*aN.x+d*aN.z);}
if(uBend==3){float f=aU.x*aU.x;p.x+=f*.020*sin(uT*1.1+p.z*7.);p.z+=f*.008*sin(uT*.8+p.y*5.);}
vO=aP;vec4 w=uM*vec4(p,1.);w.y*=uFlip;vP=w.xyz;vN=mat3(uM)*n;vN.y*=uFlip;vA=aC.r;vS=uL*vec4(vP+normalize(vN)*.004,1.);gl_Position=uVP*w;}`;
  var FS3 = `in vec3 vP,vN,vO;in vec4 vS;in float vA,vU;uniform vec3 uCam,uCol,uKey,uKeyC,uRimA,uRimAC,uRimB,uRimBC,uLo,uHi,uSoft,uGlow;uniform float uT,uMet,uRou,uHead,uShT,uPulse,uDim,uView;uniform int uKind;uniform vec4 uWave[5];uniform highp sampler2DShadow uSh;out vec4 o;
float shadow(){vec3 s=vS.xyz*.5+.5;if(s.z>1.||abs(vS.x)>1.||abs(vS.y)>1.)return 1.;float a=0.;for(int i=0;i<9;i++){vec2 f=vec2(i%3-1,i/3-1)*1.5*uShT;a+=texture(uSh,vec3(s.xy+f,s.z-.0016));}return a/9.;}
float bx(vec3 r,vec3 d,vec2 z,float s){vec3 x=normalize(cross(vec3(0,1,0),d)),y=cross(d,x);float k=dot(r,d);vec2 q=vec2(dot(r,x),dot(r,y))/max(k,.001);return k>0.?smoothstep(z.x+s,z.x-s,abs(q.x))*smoothstep(z.y+s,z.y-s,abs(q.y)):0.;}
vec3 env(vec3 r,float ro){float s=.05+ro*.75,m=1./(1.+ro*2.2);vec3 c=mix(uLo,uHi,smoothstep(-.6,.8,r.y));c+=uSoft*bx(r,normalize(uKey),vec2(.45,.32),s)*m;c+=uRimAC*.55*bx(r,normalize(uRimA),vec2(.10,.9),s)*m;c+=uRimBC*.55*bx(r,normalize(uRimB),vec2(.12,.9),s)*m;return c;}
vec3 lit(vec3 N,vec3 V,vec3 L,vec3 lc,vec3 al,float me,float ro){vec3 H=normalize(L+V);float nl=max(dot(N,L),0.),nv=max(dot(N,V),.02),nh=max(dot(N,H),0.),a=ro*ro,a2=a*a,dd=nh*nh*(a2-1.)+1.,D=a2/(3.1416*dd*dd),k=(ro+1.)*(ro+1.)/8.,G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);vec3 F0=mix(vec3(.04),al,me),F=F0+(1.-F0)*pow(1.-max(dot(H,V),0.),5.);return (al*(1.-me)*(1.-F)/3.1416+min(D*G,40.)*F)*lc*nl;}
/* Panel seams and small print, drawn in the model's own space so they stay razor sharp. */
float seg(vec2 p,vec2 a,vec2 b){vec2 d=b-a,q=p-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
float seam(vec3 p){float x=abs(p.x),g=9.;if(uHead<1.5){if(p.z<.0)g=min(g,abs(p.z+.52+.18*p.y));if(p.z<.10&&p.y<-.20)g=min(g,abs(p.y+.36-.5*(p.z)));if(p.z>.4&&p.y>.2)g=min(g,max(x-.0,abs(p.y-.34)-.03)+.0);if(p.z>.3){vec2 q=vec2(x-.30,p.y+.135);g=min(g,seg(q,vec2(0.,0.),vec2(.10,.045)));}return g;}
float cp=length(p*vec3(sign(p.x),1.,1.)-vec3(.98,-2.10,-.36))-.455;g=abs(cp);if(p.z>0.&&cp>0.)g=min(g,abs(x-(.105+.10*clamp(-1.75-p.y,0.,1.))));if(cp>0.)g=min(g,abs(p.y+2.62-.25*x));if(cp>0.&&p.z>-.1){vec2 q=vec2(x,p.y);g=min(g,min(abs(length(q-vec2(.26,-1.93))-.020),abs(length(q-vec2(.60,-1.96))-.020)));}if(cp<0.)g=min(g,abs(length(p*vec3(sign(p.x),1.,1.)-vec3(1.34,-2.02,-.20))-.17));return g;}
float print_(vec3 p){if(p.z<0.)return 0.;vec2 q=p.xy-vec2(.33,-2.12);float b=step(0.,q.x)*step(q.x,.30)*step(0.,q.y)*step(q.y,.055);float i=floor(q.x*150.);b*=step(.42,fract(sin(i*12.9898)*43758.5453));vec2 r=p.xy-vec2(-.34,-2.09);float t=step(abs(r.x),.014)*step(abs(r.y),.05)+step(abs(r.y),.014)*step(abs(r.x),.05);return clamp(b+t,0.,1.);}
void main(){vec3 N=normalize(vN),V=normalize(uCam-vP);if(dot(N,V)<0.&&uKind!=4)N=reflect(N,V);vec3 al=uCol;float me=uMet,ro=uRou,ao=vA;vec3 em=vec3(0);
if((uKind==1||uKind==9)&&uHead>.5){float g=seam(vO),w=min(fwidth(g),.012);float l=1.-smoothstep(.0035,.0035+w*1.2,g);al*=1.-.88*l;ao*=1.-.4*l;if(uKind==9)em+=vec3(1.,.27,.03)*l*.0;if(uKind==1){if(uHead>1.5)al=mix(al,vec3(.02),print_(vO));else{/* lips: a warmer, slightly glossier porcelain */float x=abs(vO.x),my=-.3585-.30*x*x;float y=vO.y-my;float e=(1.-smoothstep(.95,1.12,length(vec2(x/.112,y>0.?y/.040:y/.062))))*step(.5,vO.z);al=mix(al,vec3(.60,.20,.17),e*.72);ro=mix(ro,.24,e);vec2 k=vec2(x-.31,vO.y+.10);al=mix(al,al*vec3(1.,.80,.74),exp(-dot(k*vec2(5.,8.),k*vec2(5.,8.)))*.55*step(.2,vO.z));}}}
if(uKind==2){float t=0.;for(int i=0;i<5;i++){float d=distance(vO,uWave[i].xyz),a=uWave[i].w;if(a<2.5){float q=(d-a*1.05)/.075;t+=exp(-q*q)*exp(-a*1.7)+.55*exp(-d*d*26.)*exp(-a*4.5);}}float v=abs(sin(vO.x*31.+3.*sin(vO.z*17.)+2.*sin(vO.y*23.)))*abs(sin(vO.z*29.+3.*sin(vO.y*19.)+1.7*sin(vO.x*13.)));float th=1.-smoothstep(.0,.16,v);em=uGlow*t*(.32+2.6*th)+uGlow*th*.030;al*=.35+.5*ao;ao*=.75;}
if(uKind==3){/* the eye: porcelain white, graphite iris, a thin lit ring. It never moves. */vec3 e=vec3(sign(vO.x)*.215,.036,.572),d=normalize(vO-e);vec3 g=normalize(vec3(-sign(vO.x)*.03,-.14,1.));float a=acos(clamp(dot(d,g),-1.,1.));vec3 t=d-g*dot(d,g);float an=atan(t.y,t.x);float w=fwidth(a);float ir=1.-smoothstep(.40-w,.40+w,a),pu=1.-smoothstep(.155-w,.155+w,a);float f=.5+.5*sin(an*46.+3.*sin(an*7.));al=mix(vec3(.66,.67,.70),mix(vec3(.030,.045,.07),vec3(.12,.17,.24),f*smoothstep(.40,.17,a)),ir);al=mix(al,vec3(.003),pu);al*=1.-.75*smoothstep(-.02,.16,d.y+.0);em=uGlow*(smoothstep(.030,.0,abs(a-.29))*.85+smoothstep(.02,.0,abs(a-.40))*.10);ro=.07;}
if(uKind==5){float a=(vU-.5)/3.*0.;a=clamp((vU-.0),0.,1.);float q=(a-uPulse*.52)/.018;em=uCol*.10+(uGlow*1.2+.35)*exp(-q*q)*step(uPulse,1.4)*1.6;}
if(uKind==10)em=uCol*(.62+.16*sin(uT*2.6));
if(uKind==8){float l=step(fract((vO.y-1.05)*42.),.10);al*=1.-.55*l*step(1.04,vO.y);}
float sh=shadow();vec3 c=lit(N,V,normalize(uKey),uKeyC*sh,al,me,ro)+lit(N,V,normalize(uRimA),uRimAC,al,me,ro)+lit(N,V,normalize(uRimB),uRimBC,al,me,ro);
if(uKind==1){vec3 K=normalize(uKey);float w=max((dot(N,K)+.35)/1.35,0.)-max(dot(N,K),0.);c+=al*vec3(1.,.72,.62)*uKeyC*w*.10*mix(.5,1.,sh);vec3 H=normalize(K+V);c+=uKeyC*pow(max(dot(N,H),0.),420.)*.55*sh;}
vec3 F0=mix(vec3(.04),al,me),R=reflect(-V,N),F=F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-max(dot(N,V),0.),5.);
if(uKind==4){float f=pow(1.-abs(dot(N,V)),2.6);vec3 s=env(reflect(-V,N),.02);float a=clamp(.015+f*.55+dot(s,vec3(.055)),0.,.85);vec3 g=mix(uHi*1.1+.05,vec3(.85,.95,1.),f)*(.25+f)+s*.55;g=g*(2.51*g+.03)/(g*(2.43*g+.59)+.14);o=vec4(pow(g,vec3(1./2.2))*a,a)*uDim;return;}
c+=(al*(1.-me)*env(N,1.)*.45+env(R,ro)*F*.9)*ao*mix(.6,1.,sh);
if(uView==1.){float h=.5+.5*dot(N,normalize(vec3(-.4,.7,.55)));c=vec3(.9)*mix(vec3(.25,.28,.5),vec3(1.),h)*ao*mix(.7,1.,sh)*.8;}
c+=em;c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2))*uDim,1.);}`;
  var DV3 = VS4.replace(/out vec3 vP,vN,vO;out vec4 vS;out float vA,vU;/, "vec3 vP,vN,vO;vec4 vS;float vA,vU;");
  var NV2 = `layout(location=0) in vec3 aA;layout(location=1) in vec3 aB;layout(location=2) in vec4 aT;uniform mat4 uM,uVP;uniform vec2 uR;uniform float uFlip,uPx,uBi;out float vK;out vec4 vT;out float vS;
void main(){float k=float(gl_VertexID/2),s=float(gl_VertexID%2)*2.-1.;vec4 a=uM*vec4(aA,1.),b=uM*vec4(aB,1.);a.y*=uFlip;b.y*=uFlip;vec4 A=uVP*a,B=uVP*b;vec2 d=normalize((B.xy/B.w-A.xy/A.w)*uR+1e-5);vec4 P=mix(A,B,k);P.xy+=vec2(-d.y,d.x)*s*uPx/uR*P.w*2.;P.z-=uBi*P.w;gl_Position=P;vK=k;vT=aT;vS=s;}`;
  var NF2 = `in float vK,vS;in vec4 vT;uniform vec2 uAge;uniform vec3 uGlow;uniform float uDim;out vec4 o;float sp(float a,float b,float t){if(min(a,b)>50.)return 0.;float q=t-mix(a,b,vK);return (exp(-q*q*900.)*1.5+.55*step(0.,q)*exp(-q*5.))*exp(-t*.55);}
void main(){float e=sp(vT.x,vT.y,uAge.x)+sp(vT.z,vT.w,uAge.y);float w=1.-vS*vS*.75;o=vec4((uGlow*(.20+e*1.7)+vec3(1.)*e*e*.55)*w*uDim,0.);}`;
  var PV2 = `layout(location=0) in vec3 aA;layout(location=2) in vec2 aT;uniform mat4 uM,uVP;uniform vec2 uAge,uR;uniform float uFlip,uPx,uBi;out float vE;void main(){vec4 a=uM*vec4(aA,1.);a.y*=uFlip;gl_Position=uVP*a;gl_Position.z-=uBi*1.3*gl_Position.w;float e=0.;float x=uAge.x-aT.x,y=uAge.y-aT.y;if(aT.x<50.&&x>0.)e+=exp(-x*5.5);if(aT.y<50.&&y>0.)e+=exp(-y*5.5);vE=e;gl_PointSize=uPx*(2.2+7.*min(e,1.));}`;
  var PF2 = `in float vE;uniform vec3 uGlow;uniform float uDim;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float c=exp(-r*5.);o=vec4((mix(uGlow,vec3(1.),min(vE,1.)*c)*c*(.40+1.9*vE))*uDim,0.);}`;
  var ident2 = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  function createStage2(gl, model, shadowSize = 1536) {
    const main = program(gl, VS4, FS3), dep = program(gl, DV3, "void main(){}"), link = program(gl, NV2, NF2), dot = program(gl, PV2, PF2);
    const { J, bin } = model;
    const prims = [], rest = {};
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
    J.nodes.forEach((nd) => {
      rest[nd.name] = nd.matrix ? new Float32Array(nd.matrix) : ident2();
      J.meshes[nd.mesh].primitives.forEach((pr) => {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        ["POSITION", "NORMAL", "COLOR_0", "TEXCOORD_0"].forEach((k, i) => {
          const ai = pr.attributes[k];
          if (ai === void 0) {
            gl.vertexAttrib4f(i, 0, 0, 0, 1);
            return;
          }
          const a = J.accessors[ai], v = J.bufferViews[a.bufferView];
          gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
          gl.bufferData(gl.ARRAY_BUFFER, bin.subarray(v.byteOffset, v.byteOffset + v.byteLength), gl.STATIC_DRAW);
          gl.enableVertexAttribArray(i);
          gl.vertexAttribPointer(i, size[a.type], a.componentType, a.componentType !== gl.FLOAT, v.byteStride ?? 0, 0);
        });
        const ia = J.accessors[pr.indices], iv = J.bufferViews[ia.bufferView];
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bin.subarray(iv.byteOffset, iv.byteOffset + iv.byteLength), gl.STATIC_DRAW);
        const m = J.materials[pr.material], q = m.pbrMetallicRoughness;
        prims.push({ node: nd.name, mat: m.name, vao, n: ia.count, type: ia.componentType, col: q.baseColorFactor.slice(0, 3), met: q.metallicFactor, rou: q.roughnessFactor, kind: KIND2[m.name] ?? 0, bend: nd.name === "keys" ? 1 : nd.name.startsWith("sleeve") ? 2 : nd.name === "tails" ? 3 : 0, head: nd.name === "head" ? 1 : nd.name === "bust" ? 2 : 0 });
      });
    });
    gl.bindVertexArray(null);
    const tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, shadowSize, shadowSize);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.DEPTH_TEST);
    const nn = J.extras.neurons, P = nn.p, E = nn.e, count = P.length / 3, links = E.length / 2, near = Array.from({ length: count }, () => []);
    for (let i = 0; i < E.length; i += 2) {
      const a = E[i], b = E[i + 1], d = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
      near[a].push([b, d]);
      near[b].push([a, d]);
    }
    const seg = new Float32Array(links * 6), lt = new Float32Array(links * 4).fill(99), pt = new Float32Array(count * 2).fill(99);
    for (let i = 0; i < links; i++) for (let k = 0; k < 3; k++) {
      seg[i * 6 + k] = P[E[i * 2] * 3 + k];
      seg[i * 6 + 3 + k] = P[E[i * 2 + 1] * 3 + k];
    }
    const lvao = gl.createVertexArray(), lb = gl.createBuffer(), pvao = gl.createVertexArray(), pb = gl.createBuffer();
    gl.bindVertexArray(lvao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, seg, gl.STATIC_DRAW);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, lb);
    gl.bufferData(gl.ARRAY_BUFFER, lt, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(pvao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.bufferData(gl.ARRAY_BUFFER, pt, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    const waves = Array.from({ length: 5 }, () => [0, 0, 0, 9]);
    let ages = [9, 9], wi = 0;
    const fire = (which = Math.floor(Math.random() * count), reach = 1) => {
      const at3 = new Float32Array(count).fill(99);
      at3[which] = 0;
      const open = [which], done = new Uint8Array(count);
      while (open.length) {
        let b = 0;
        for (let i = 1; i < open.length; i++) if (at3[open[i]] < at3[open[b]]) b = i;
        const u = open.splice(b, 1)[0];
        if (done[u]) continue;
        done[u] = 1;
        for (const [v, d] of near[u]) {
          const t = at3[u] + d / 1.25 + 0.012;
          if (t < at3[v] && t < reach) {
            at3[v] = t;
            open.push(v);
          }
        }
      }
      for (let i = 0; i < links; i++) {
        lt[i * 4 + 2] = lt[i * 4];
        lt[i * 4 + 3] = lt[i * 4 + 1];
        lt[i * 4] = at3[E[i * 2]];
        lt[i * 4 + 1] = at3[E[i * 2 + 1]];
      }
      for (let i = 0; i < count; i++) {
        pt[i * 2 + 1] = pt[i * 2];
        pt[i * 2] = at3[i];
      }
      ages = [0, ages[0]];
      waves[wi] = [P[which * 3], P[which * 3 + 1], P[which * 3 + 2], 0];
      wi = (wi + 1) % 5;
      gl.bindBuffer(gl.ARRAY_BUFFER, lb);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, lt);
      gl.bindBuffer(gl.ARRAY_BUFFER, pb);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, pt);
    };
    const tick = (dt) => {
      ages = [ages[0] + dt, ages[1] + dt];
      waves.forEach((w) => {
        w[3] += dt;
      });
    };
    const keys = new Float32Array(88), sleeves = {};
    const st = { hidden: /* @__PURE__ */ new Set(), t: 0, clay: 0 };
    const shape = (pg, p, M) => {
      gl.uniformMatrix4fv(pg.u("uM"), false, M);
      gl.uniform1i(pg.u("uBend"), p.bend);
      if (p.bend === 2) {
        const s = sleeves[p.node];
        gl.uniform3fv(pg.u("uS"), s.s);
        gl.uniform3fv(pg.u("uE"), s.e);
        gl.uniform3fv(pg.u("uW"), s.w);
      }
      gl.bindVertexArray(p.vao);
      gl.drawElements(gl.TRIANGLES, p.n, p.type, 0);
    };
    const each = (list2, f, want) => {
      for (const [n, M] of list2) {
        if (st.hidden.has(n)) continue;
        for (const p of prims) if (p.node === n && want(p)) f(p, M);
      }
    };
    const shadow = (L, list2) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.viewport(0, 0, shadowSize, shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(dep.p);
      gl.uniformMatrix4fv(dep.u("uVP"), false, L);
      gl.uniform1f(dep.u("uFlip"), 1);
      gl.uniform1f(dep.u("uT"), st.t);
      gl.uniform1fv(dep.u("uK"), keys);
      each(list2, (p, M) => shape(dep, p, M), (p) => p.kind !== 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };
    const draw = (o) => {
      const { u } = main, l = o.light, dim = o.dim ?? 1;
      gl.useProgram(main.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(u("uSh"), 0);
      gl.uniformMatrix4fv(u("uVP"), false, o.VP);
      gl.uniformMatrix4fv(u("uL"), false, o.L);
      gl.uniform3fv(u("uCam"), o.cam);
      gl.uniform1f(u("uShT"), 1 / shadowSize);
      gl.uniform1f(u("uT"), st.t);
      gl.uniform1f(u("uFlip"), o.flip ? -1 : 1);
      gl.uniform1f(u("uDim"), dim);
      gl.uniform1f(u("uPulse"), ages[0]);
      gl.uniform1f(u("uView"), st.clay);
      for (const [k, v] of [["uKey", l.key], ["uKeyC", l.keyC], ["uRimA", l.rimA], ["uRimAC", l.rimAC], ["uRimB", l.rimB], ["uRimBC", l.rimBC], ["uLo", l.lo], ["uHi", l.hi], ["uSoft", l.soft], ["uGlow", l.glow]]) gl.uniform3fv(u(k), v);
      gl.uniform4fv(u("uWave[0]"), waves.flat());
      gl.uniform1fv(u("uK"), keys);
      const one = (p, M) => {
        gl.uniform3fv(u("uCol"), p.col);
        gl.uniform1f(u("uMet"), p.met);
        gl.uniform1f(u("uRou"), p.rou);
        gl.uniform1i(u("uKind"), p.kind);
        gl.uniform1f(u("uHead"), p.head);
        shape(main, p, M);
      };
      each(o.list, one, (p) => p.kind !== 4);
      const brain = o.list.find((i) => i[0] === "head_brain")?.[1];
      if (brain && !st.clay) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.depthMask(false);
        for (const [pg, vao] of [[link, lvao], [dot, pvao]]) {
          gl.useProgram(pg.p);
          gl.uniformMatrix4fv(pg.u("uM"), false, brain);
          gl.uniformMatrix4fv(pg.u("uVP"), false, o.VP);
          gl.uniform2f(pg.u("uR"), o.w * o.dpr, o.h * o.dpr);
          gl.uniform2f(pg.u("uAge"), ages[0], ages[1]);
          gl.uniform3fv(pg.u("uGlow"), l.glow);
          gl.uniform1f(pg.u("uFlip"), o.flip ? -1 : 1);
          gl.uniform1f(pg.u("uDim"), dim);
          gl.uniform1f(pg.u("uBi"), o.bias ?? 6e-4);
          gl.uniform1f(pg.u("uPx"), (pg === link ? 0.8 : 1) * o.dpr);
          gl.bindVertexArray(vao);
          if (pg === link) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, links);
          else gl.drawArrays(gl.POINTS, 0, count);
        }
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      gl.useProgram(main.p);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      each(o.list, one, (p) => p.kind === 4);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    };
    return { rest, nodes: J.nodes.map((n) => n.name), keys, sleeves, state: st, shadowTex: tex, neuronCount: count, neurons: P, fire, tick, shadow, draw, zw: J.extras.zw ?? {} };
  }

  // src/prototype1/android.ts
  var light = { key: [-2.4, 3.4, 3.6], keyC: [4, 3.9, 3.75], rimA: [3.2, 0.7, -1.4], rimAC: [0.62, 0.7, 0.86], rimB: [-3, -0.2, -1.8], rimBC: [2.6, 0.55, 0.15], lo: [0.03, 0.045, 0.32], hi: [0.24, 0.29, 0.78], soft: [2.6, 2.6, 2.6], glow: [0.62, 1, 0.12] };
  async function mountAndroid(canvas2, url, progress, onFire) {
    const gl = canvas2.getContext("webgl2", { antialias: true, alpha: true, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL is off in this browser");
    const st = createStage2(gl, await loadModel2(url, 52e5, progress), 2048), list2 = st.nodes.map((n) => [n, st.rest[n]]);
    const L = mul(ortho(2.3, 1, 14), look([-4, 5.4, 6], [0, -0.7, 0]));
    st.shadow(L, list2);
    let w = 1, h2 = 1, dpr = 1, yaw = 0.46, pitch = 0.03, tyaw = 0.46, tpitch = 0.03, grab = false, moved = 0, lx = 0, ly = 0, since = 0;
    const still = reducedMotion();
    const fire = () => {
      st.fire(void 0, 1.15);
      onFire();
    };
    const frame = (t, dt) => {
      if (t - since >= 1) {
        since = t;
        fire();
      }
      st.tick(dt);
      st.state.t = t;
      yaw = damp(yaw, tyaw, still ? 60 : 9, dt);
      pitch = damp(pitch, tpitch, still ? 60 : 9, dt);
      const asp = w / h2, wide2 = asp > 1.1, dist = wide2 ? 7 : 7.6, cy = -0.4, eye = [Math.sin(yaw) * Math.cos(pitch) * dist, cy + 0.25 + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist];
      const P = persp(wide2 ? 0.44 : 0.5, asp, 0.5, 40);
      if (wide2) P[8] = -0.24;
      const VP = mul(P, look(eye, [0, cy, 0]));
      gl.viewport(0, 0, canvas2.width, canvas2.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      st.draw({ VP, L, cam: eye, light, list: list2, w, h: h2, dpr });
    };
    const down = (e) => {
      grab = true;
      moved = 0;
      lx = e.clientX;
      ly = e.clientY;
      canvas2.setPointerCapture(e.pointerId);
    };
    const move = (e) => {
      if (!grab) return;
      const dx = e.clientX - lx, dy = e.clientY - ly;
      moved += Math.abs(dx) + Math.abs(dy);
      tyaw -= dx * 75e-4;
      if (!coarse()) tpitch = clamp(tpitch + dy * 4e-3, -0.3, 0.75);
      lx = e.clientX;
      ly = e.clientY;
    };
    const up = (e) => {
      if (grab && moved < 6 && e.type === "pointerup") for (let i = 0; i < 3; i++) setTimeout(fire, i * 90);
      grab = false;
    };
    canvas2.addEventListener("pointerdown", down);
    canvas2.addEventListener("pointermove", move);
    canvas2.addEventListener("pointerup", up);
    canvas2.addEventListener("pointercancel", up);
    const unfit = fit(canvas2, 1.75, (a, b, c) => {
      w = a;
      h2 = b;
      dpr = c;
    }), stop = loop(canvas2, frame);
    progress(1);
    return { fire, nudge(dx, dy) {
      tyaw += dx;
      tpitch = clamp(tpitch + dy, -0.3, 0.75);
    }, destroy() {
      unfit();
      stop();
      canvas2.removeEventListener("pointerdown", down);
      canvas2.removeEventListener("pointermove", move);
      canvas2.removeEventListener("pointerup", up);
      canvas2.removeEventListener("pointercancel", up);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    } };
  }

  // src/prototype1/FirstAndroid.tsx
  function FirstAndroid() {
    let c, box, scene, gone = false, sparks = 0;
    const [load, setLoad] = createSignal(0);
    const [fail, setFail] = createSignal("");
    const [count, setCount] = createSignal(0);
    onSettled(() => {
      const io2 = new IntersectionObserver((es) => {
        if (!es.some((e) => e.isIntersecting))
          return;
        io2.disconnect();
        mountAndroid(c, site.prototype1.android, setLoad, () => setCount(++sparks)).then((s) => {
          if (gone)
            s.destroy();
          else
            scene = s;
        }, (e) => setFail(e.message));
      }, { rootMargin: "900px" });
      io2.observe(box);
      return () => {
        gone = true;
        io2.disconnect();
        scene?.destroy();
      };
    });
    const keys = (e) => {
      const m = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] };
      const d = m[e.key];
      if (d) {
        e.preventDefault();
        scene?.nudge(...d);
      }
    };
    return h("section", { ref: (e) => {
      box = e;
    }, class: "construct relative overflow-hidden bg-blue text-white" }, h("canvas", { ref: (e) => {
      c = e;
    }, tabindex: "0", role: "img", "aria-label": "3D android bust, head bowed, with a glowing brain under glass. Drag or use the arrow keys to turn it.", class: "construct-canvas", onKeyDown: keys }), createComponent(Show, { get when() {
      return load() < 1 || fail();
    }, get children() {
      return h("div", { class: "construct-load" }, createComponent(Show, { get when() {
        return !fail();
      }, get fallback() {
        return h("p", {}, () => fail(), ". Everything else on the page still works.");
      }, get children() {
        return [h("p", { class: "mono" }, "Loading the model, ", () => Math.round(load() * 100), "%"), h("div", { class: "mt-2 h-2 bg-black" }, h("div", { class: "h-full bg-lime", get style() {
          return { width: `${load() * 100}%` };
        } }))];
      } }));
    } }), h("div", { class: "construct-text" }, h("h2", { class: "display" }, "One thought per second"), h("p", { class: "mt-5 max-w-md text-lg leading-relaxed" }, "It sits still and does not look at you. Behind the glass, one of 640 neurons fires every second. The signal runs until it fades, or leaves through the wires to the ring."), h("p", { class: "mt-6 flex items-baseline gap-3" }, h("b", { class: "thoughts" }, () => count()), " since you got here"), h("div", { class: "mt-6 flex flex-wrap items-center gap-5" }, createComponent(Btn, { kind: "block", onPress: () => {
      for (let i = 0; i < 4; i++)
        setTimeout(() => scene?.fire(), i * 110);
    }, get children() {
      return "Give it an idea";
    } }), h("span", {}, () => coarse() ? "Swipe sideways to look around" : "Drag to look around"))));
  }

  // src/prototype1/nameplate.ts
  var plates = [
    { rows: ["", ""], bg: ["#C6FF1A", "#1B2BFF"], ink: ["#000000", "#EDEEE8"], mark: "#FF4B14" },
    { rows: ["", ""], bg: ["#EDEEE8", "#FF1F2D"], ink: ["#000000", "#000000"], mark: "#1B2BFF" },
    { rows: ["", ""], bg: ["#FF4B14", "#000000"], ink: ["#000000", "#FCEE0A"], mark: "#EDEEE8" }
  ];
  var NS = "http://www.w3.org/2000/svg";
  var el2 = (tag, at3, to) => {
    const e = document.createElementNS(NS, tag);
    for (const k in at3) e.setAttribute(k, String(at3[k]));
    to?.append(e);
    return e;
  };
  var FONT = 'Anybody, "Archivo Black", "Arial Black", sans-serif';
  function mountName(svg) {
    const still = reducedMotion();
    let rows = [], ghosts = [], clips = [], w = 1, h2 = 1, dead = false, pal = 0, glitch = 0, nextG = 3.5, cap = 0.72, runner;
    const ctx2 = document.createElement("canvas").getContext("2d");
    const paint = () => {
      const p = plates[pal];
      rows.forEach((r) => {
        r.band.setAttribute("fill", p.bg[r.colour]);
        r.g.setAttribute("fill", p.ink[r.colour]);
        r.line.setAttribute("stroke", p.mark);
        r.box.setAttribute("stroke", p.mark);
      });
      ghosts.forEach((g, i) => g.setAttribute("fill", i % 2 ? p.mark : p.bg[1]));
      runner?.setAttribute("fill", p.mark);
    };
    const build = () => {
      const b = svg.getBoundingClientRect();
      w = Math.max(280, b.width);
      h2 = Math.max(300, b.height);
      svg.setAttribute("viewBox", `0 0 ${w} ${h2}`);
      svg.textContent = "";
      rows = [];
      ghosts = [];
      clips = [];
      const tall = w < 700, words = tall ? ["PERSP", "ECTIVE", "2077"] : ["PERSPECTIVE", "2077"], strip = 34, top = tall ? 78 : 84, defs = el2("defs", {}, svg);
      ctx2.font = `900 100px ${FONT}`;
      const m = ctx2.measureText("H");
      cap = (m.actualBoundingBoxAscent || 72) / 100;
      const free = h2 - top - strip * words.length, share = tall ? [0.3, 0.3, 0.4] : [0.46, 0.54];
      let y = top;
      const all = el2("g", { id: "name-all" });
      words.forEach((word, i) => {
        const last = i === words.length - 1, rh = free * share[i], pad = Math.max(12, w * 0.014), inner = rh - pad * (tall ? 1.2 : 1.6), band = el2("rect", { x: 0, y: i ? y : 0, width: w, height: (i ? rh : rh + top) + 1 }, svg), g = el2("g", { "font-family": FONT, "font-weight": 900, "font-size": inner / cap, id: `row-${i}` }, all), base = y + pad * 0.7 + inner;
        el2("rect", { x: 0, y: y + rh, width: w, height: strip, fill: "#000" }, svg);
        const letters = [...word].map((ch) => {
          const t = el2("text", { y: base, lengthAdjust: "spacingAndGlyphs" }, g);
          t.textContent = ch;
          const n = el2("text", { y: y + rh + 22, fill: "#EDEEE8", "font-family": '"Martian Mono", monospace', "font-size": tall ? 10 : 12, "text-anchor": "middle" }, svg), tick = el2("line", { y1: y + rh, y2: y + rh + 9, stroke: "#EDEEE8", "stroke-width": 1.5 }, svg);
          return { t, n, tick, nat: ctx2.measureText(ch).width / 100, w: 0, x: 0 };
        });
        const line = el2("line", { y1: i ? y : 0, y2: y + rh + strip, "stroke-width": 2 }, svg), box = el2("path", { fill: "none", "stroke-width": 3 }, svg);
        rows.push({ y: y + pad * 0.7, h: inner, band, g, letters, focus: i % 2 ? 0.8 : 0.15, line, box, colour: last ? 1 : 0 });
        y += rh + strip;
      });
      svg.append(all);
      rows.forEach((r) => svg.append(r.line, r.box));
      for (let i = 0; i < 6; i++) {
        const c = el2("clipPath", { id: `cut-${i}` }, defs);
        clips.push(el2("rect", { x: 0, y: 0, width: w, height: 0 }, c));
        const cg = el2("g", { "clip-path": `url(#cut-${i})` }, svg);
        ghosts.push(el2("use", { href: "#name-all", visibility: "hidden" }, cg));
      }
      runner = el2("rect", { width: 26, height: 5, y: rows[0].y }, svg);
      paint();
      frame(0, 0.016);
    };
    const frame = (t, dt) => {
      const b = svg.getBoundingClientRect(), over = pointer.moved > 0 && performance.now() - pointer.moved < (coarse() ? 1800 : 6e3) && pointer.y > b.top && pointer.y < b.bottom;
      const pad = Math.max(12, w * 0.014), gap = Math.max(3, w * 45e-4);
      rows.forEach((r, i) => {
        const auto = 0.5 + 0.46 * Math.sin(t * (0.34 + i * 0.07) + i * 2.1), goal = still ? 0.3 + i * 0.3 : over ? clamp((pointer.x - b.left) / w) : auto;
        r.focus = damp(r.focus, goal, still ? 60 : over ? 6 : 2.2, dt);
        const n = r.letters.length, total = w - pad * 2 - gap * (n - 1), sig = n > 5 ? 0.115 : 0.22;
        let sum = 0;
        const want = r.letters.map((l, k2) => {
          const c2 = (k2 + 0.5) / n, v = l.nat * (0.42 + 1.95 * Math.exp(-(((c2 - r.focus) / sig) ** 2)));
          sum += v;
          return v;
        });
        let x = pad, wide2 = 0;
        r.letters.forEach((l, k2) => {
          l.w = want[k2] / sum * total;
          l.x = x;
          const st = clamp(l.w / (l.nat * r.h / cap) * 100, 50, 150);
          l.t.setAttribute("x", x.toFixed(2));
          l.t.setAttribute("textLength", l.w.toFixed(2));
          l.t.style.fontStretch = `${st.toFixed(1)}%`;
          l.n.setAttribute("x", (x + l.w / 2).toFixed(1));
          const s = String(Math.round(l.w));
          if (l.n.textContent !== s) l.n.textContent = l.w > 24 ? s : "";
          l.tick.setAttribute("x1", x.toFixed(1));
          l.tick.setAttribute("x2", x.toFixed(1));
          if (l.w > r.letters[wide2].w) wide2 = k2;
          x += l.w + gap;
        });
        const fx = pad + r.focus * (w - pad * 2);
        r.line.setAttribute("x1", fx.toFixed(1));
        r.line.setAttribute("x2", fx.toFixed(1));
        const q = r.letters[wide2], a = q.x - gap * 0.5, z = q.x + q.w + gap * 0.5, u = r.y - gap, d = r.y + r.h + gap, c = Math.min(26, q.w * 0.25);
        r.box.setAttribute("d", `M${a} ${u + c}V${u}H${a + c}M${z - c} ${u}H${z}V${u + c}M${z} ${d - c}V${d}H${z - c}M${a + c} ${d}H${a}V${d - c}`);
      });
      if (still) return;
      const rr = rows[Math.floor(t / 4) % rows.length], k = t % 4 / 4;
      runner.setAttribute("x", (k * (w + 40) - 30).toFixed(1));
      runner.setAttribute("y", (rr.y + rr.h + Math.max(12, w * 0.014) * 0.9 + 1).toFixed(1));
      if (t > nextG && glitch <= 0) {
        glitch = 0.42;
        nextG = t + 5 + Math.random() * 5;
      }
      if (glitch > 0) {
        glitch -= dt;
        const step2 = Math.floor(glitch * 14);
        ghosts.forEach((g, i) => {
          const s = (n) => {
            const v = Math.sin(step2 * 7.13 + i * 13.7 + n * 3.1) * 43758.5;
            return v - Math.floor(v);
          }, on = glitch > 0 && s(9) > 0.25;
          g.setAttribute("visibility", on ? "visible" : "hidden");
          clips[i].setAttribute("y", (s(1) * h2).toFixed(0));
          clips[i].setAttribute("height", (8 + s(2) * h2 * 0.09).toFixed(0));
          g.setAttribute("x", ((s(3) - 0.5) * w * 0.1).toFixed(1));
        });
      }
    };
    const ro = new ResizeObserver(() => {
      if (!dead) build();
    });
    ro.observe(svg);
    void document.fonts?.load(`900 40px Anybody`).then(() => {
      if (!dead) build();
    }, () => {
    });
    const stop = loop(svg, (t, dt) => {
      if (!still && rows.length) frame(t, dt);
    });
    return { colours(i) {
      pal = i % plates.length;
      glitch = still ? 0 : 0.42;
      paint();
    }, destroy() {
      dead = true;
      ro.disconnect();
      stop();
    } };
  }

  // src/prototype1/NameHero.tsx
  function NameHero() {
    let v, scene;
    const [pal, setPal] = createSignal(0);
    onSettled(() => {
      scene = mountName(v);
      return () => scene?.destroy();
    });
    return h("section", { class: "name-hero flex h-svh min-h-[560px] flex-col bg-black text-bone" }, h("h1", { class: "sr-only" }, "Perspective2077"), h("svg", { ref: (e) => {
      v = e;
    }, class: "block min-h-0 w-full grow", preserveAspectRatio: "none", "aria-hidden": "true" }), h("div", { class: "hero-foot" }, h("p", {}, "Look at one part long enough and the rest gets out of the way."), createComponent(Btn, { kind: "block", onPress: () => {
      const n = (pal() + 1) % plates.length;
      setPal(n);
      scene?.colours(n);
    }, get children() {
      return "Change colours";
    } }), h("p", { class: "mono ml-auto hidden gap-6 lg:flex" }, createComponent(FakeIp, {}), createComponent(Clock, {}))));
  }

  // src/routes/Me.tsx
  function Me() {
    return [createComponent(Show, { get when() {
      return version() === 2;
    }, get fallback() {
      return createComponent(NameHero, {});
    }, get children() {
      return createComponent(Hero, {});
    } }), createComponent(Billboard, {}), createComponent(Show, { get when() {
      return version() === 2;
    }, get fallback() {
      return h("div", { class: "p1" }, createComponent(FirstAndroid, {}));
    }, get children() {
      return createComponent(Netrunner, {});
    } }), h("section", { class: "bg-lime text-black" }, h("a", { class: "onward", get href() {
      return href("more-me");
    } }, h("span", {}, "More me"), h("small", {}, "Music, movies, games")))];
  }

  // src/scenes/pianist.ts
  var rx = (a) => {
    const c = Math.cos(a), s = Math.sin(a), m = ident();
    m[5] = c;
    m[6] = s;
    m[9] = -s;
    m[10] = c;
    return m;
  };
  var ry = (a) => {
    const c = Math.cos(a), s = Math.sin(a), m = ident();
    m[0] = c;
    m[2] = -s;
    m[8] = s;
    m[10] = c;
    return m;
  };
  var rz = (a) => {
    const c = Math.cos(a), s = Math.sin(a), m = ident();
    m[0] = c;
    m[1] = s;
    m[4] = -s;
    m[5] = c;
    return m;
  };
  var tr = (x, y, z) => {
    const m = ident();
    m[12] = x;
    m[13] = y;
    m[14] = z;
    return m;
  };
  var chain = (...m) => m.reduce(mul);
  var at = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
  var sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  var len = (a) => Math.hypot(...a);
  var nrm = (a) => {
    const l = len(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  var cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  var BLACK = /* @__PURE__ */ new Set([1, 3, 6, 8, 10]);
  var ROOT = [[0.024, -0.01, -0.03], [0.088, 3e-3, -0.028], [0.092, 6e-3, -85e-4], [0.087, 4e-3, 0.0115], [0.077, -1e-3, 0.03]];
  var SIZE = [0.98, 0.95, 1.04, 0.98, 0.82];
  var OFF = [-0.06, -0.032, -85e-4, 0.0145, 0.039];
  var REACH = [0.026, 0.044, 0.05, 0.046, 0.034];
  var FINGERS = [[], [2], [1, 3], [0, 2, 4], [0, 1, 2, 4], [0, 1, 2, 3, 4]];
  var SKY = `uniform vec2 uR,uSh;uniform vec3 uX,uY,uZ,uCam,uMd,uTint;uniform float uTan,uA,uB,uT,uFloor;uniform mat4 uL;uniform sampler2D uMoon;uniform highp sampler2DShadow uS;out vec4 o;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 sky(vec3 r){vec3 mx=normalize(cross(vec3(0,1,0),-uMd)),my=cross(-uMd,mx);float k=dot(r,uMd);vec2 q=vec2(dot(r,mx),dot(r,my))/max(k,.001)/uA;float d=k>0.?length(q):9.;vec3 c=mix(vec3(.020,.018,.060),vec3(.004,.004,.016),smoothstep(-.1,.7,r.y));c+=vec3(.34,.38,.95)*.34*exp(-max(d-1.,0.)*(1.9-uB*.8))+uTint*.10*exp(-max(d-1.,0.)*3.5)*(1.+uB*2.);c+=vec3(.75,.8,1.)*.38*exp(-max(d-1.,0.)*14.);
if(d<1.01){vec3 m=texture(uMoon,q*.5+.5).rgb;c=mix(c,m*(.90+uB*.16),smoothstep(1.006,.996,d));}
else{vec3 a=abs(r);vec2 s=a.x>a.y&&a.x>a.z?r.yz/a.x+3.:a.y>a.z?r.xz/a.y+7.:r.xy/a.z;s*=58.;vec2 i=floor(s);float b=h1(i);c+=vec3(.8,.87,1.)*step(.986,b)*smoothstep(.22,.0,length(fract(s)-.5))*(.3+.7*h1(i+7.));}return c;}
void main(){vec2 p=(gl_FragCoord.xy*2.-uR)/uR;p+=uSh;vec3 r=normalize(uZ+uX*p.x*uTan*uR.x/uR.y+uY*p.y*uTan);
if(uFloor<.5){if(r.y<0.)r.y=-r.y;vec3 c=sky(r);o=vec4(pow(max(c,0.),vec3(.80)),1.);return;}
if(r.y>-.0005)discard;float t=-uCam.y/r.y;vec3 x=uCam+r*t;vec4 s=uL*vec4(x+vec3(0,.004,0),1.);float sh=1.;if(abs(s.x)<1.&&abs(s.y)<1.){sh=0.;for(int i=0;i<9;i++)sh+=texture(uS,vec3(s.xy*.5+.5+vec2(i%3-1,i/3-1)*2.2/1536.,s.z*.5+.498));sh/=9.;}
float fr=pow(1.+r.y,4.);float d=length(x.xz-vec2(.4,0.));float g=exp(-d*.22);vec3 c=vec3(.095,.105,.21)*sh*g+vec3(.010,.010,.028);float ring=smoothstep(.012,.004,abs(d-2.9))*.25*sh;c+=uTint*ring*(.35+uB);float a=mix(.90,.52,fr);o=vec4(pow(c,vec3(.80))*a,a);}`;
  var MOON = `out vec4 o;float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<7;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
void main(){vec2 q=gl_FragCoord.xy/512.-1.;float d=length(q);vec3 n=vec3(q,sqrt(max(0.,1.-d*d)));vec2 s=q*(1.+.30*d*d);float f=fb(s*1.9+4.),g=fb(s*8.+9.),w=fb(s*3.4+vec2(f*2.,1.));vec3 k=mix(vec3(1.,.985,.94),vec3(.52,.56,.74),smoothstep(.40,.66,f)*.85);k*=.80+.40*g;k*=.90+.2*w;
for(int i=0;i<46;i++){float a=h1(vec2(i,1.))*6.283,r=sqrt(h1(vec2(i,3.)))*.95;vec2 c=vec2(cos(a),sin(a))*r,e=q-c;float R=.012+.085*pow(h1(vec2(i,8.)),3.5);float l=length(e);k*=1.-.16*smoothstep(R,R*.6,l);k+=.17*smoothstep(R*.28,.0,abs(l-R))*dot(normalize(e+1e-4),vec2(-.6,.8));k+=.05*smoothstep(R*4.,R,l)*step(R,l)*step(.06,R);}k*=.42+.62*pow(n.z,.55);o=vec4(clamp(k,0.,1.6),1.);}`;
  var SHEET_V = `layout(location=0) in vec2 aQ;uniform mat4 uM,uVP;uniform float uF;out vec2 vQ;out vec3 vN;void main(){vQ=aQ;vec3 p=vec3((aQ.x-.5)*.21,(aQ.y-.5)*.297,.030*sin(aQ.y*3.1+uF)+.012*sin(aQ.x*4.+uF*1.7));vN=mat3(uM)*normalize(vec3(-.04*cos(aQ.x*4.+uF*1.7),-.3*cos(aQ.y*3.1+uF),1.));gl_Position=uVP*uM*vec4(p,1.);}`;
  var SHEET_F = `in vec2 vQ;in vec3 vN;out vec4 o;void main(){vec2 q=vQ;float m=step(.10,q.x)*step(q.x,.90);float b=fract(q.y*7.);float l=0.;for(int i=0;i<5;i++)l=max(l,smoothstep(.016,.006,abs(b-.30-.09*float(i))));l*=m*step(.07,q.y)*step(q.y,.93);vec2 n=vec2(fract(q.x*13.)-.5,b-.48-.22*sin(floor(q.x*13.)*2.3+floor(q.y*7.)*5.));l=max(l,m*smoothstep(.20,.14,length(n*vec2(.75,2.8)))*step(.07,q.y)*step(q.y,.93));float t=.5+.5*abs(dot(normalize(vN),normalize(vec3(-.4,.5,-1.))));vec3 c=mix(vec3(.72,.75,.92),vec3(.05,.05,.12),l*.8)*t;o=vec4(c,1.);}`;
  var shots = {
    wide: { eye: (f) => [0.05 + f.u * 0.55, 1 + f.u * 0.12, f.tall ? 6.6 : 5], aim: (f) => [f.tall ? 0.12 : 0.36, f.tall ? 0.86 : 0.84, 0], fov: 0.52, moon: [-0.1, 0.2, -1], size: 0.235 },
    hands: { eye: (f) => [0.02 + f.u * 0.05, 1.03 - f.u * 0.05, clamp(f.right + 0.52 - f.u * 0.08, 0.3, 0.67)], aim: (f) => [-0.015, 0.75, lerp(f.hands, f.right, 0.62)], fov: 0.54, moon: [-0.25, 0.1, -1], size: 0.4 },
    face: { eye: (f) => [0.44 - f.u * 0.05, 1.19 + f.u * 0.03, 0.62 - f.u * 0.14], aim: (f) => [f.tall ? -0.27 : -0.315, 1.235, f.tall ? -0.07 : 0], fov: 0.46, moon: [-0.72, 0.12, -0.66], size: 0.24 },
    behind: { eye: (f) => [-2.5 + f.u * 0.4, 1.75, 1.7 - f.u * 0.5], aim: () => [0.35, 0.88, -0.06], fov: 0.5, moon: [0.93, 0.02, -0.55], size: 0.3 },
    over: { eye: (f) => [-0.22 + f.u * 0.1, 2.05 - f.u * 0.18, 0.16], aim: (f) => [0.09, 0.74, f.hands * 0.5], fov: 0.52, moon: [0.2, 0.4, -1], size: 0.3 }
  };
  var ORDER = ["wide", "hands", "face", "wide", "over", "behind", "hands", "face"];
  async function mountPianist(canvas2, url, notesUrl, progress, onShot, lost, leave) {
    const gl = canvas2.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL is off in this browser");
    const free = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
    const [model, scores] = await Promise.all([loadModel(url, 54e5, progress, leave), fetch(notesUrl, { signal: leave }).then((r) => r.ok ? r.json() : {}).catch(() => ({}))]).catch((e) => {
      free();
      throw e;
    });
    const st = createStage(gl, model, 1536), skyP = program(gl, FULL, SKY), sheetP = program(gl, SHEET_V, SHEET_F), empty = gl.createVertexArray();
    const moonT = gl.createTexture(), mfb = gl.createFramebuffer(), mp = program(gl, "void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0.,1.);}", MOON);
    gl.bindTexture(gl.TEXTURE_2D, moonT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1024, 1024, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, mfb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, moonT, 0);
    gl.viewport(0, 0, 1024, 1024);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(mp.p);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.DEPTH_TEST);
    gl.generateMipmap(gl.TEXTURE_2D);
    const G = 9, quad = [];
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) quad.push(...[0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1].map((v, i) => (v + (i % 2 ? y : x)) / G));
    const sv = gl.createVertexArray();
    gl.bindVertexArray(sv);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(quad), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    const zOf = (k) => {
      const z = st.zw[String(k)];
      return z !== void 0 ? z : (st.zw[String(k - 1)] + st.zw[String(k + 1)]) / 2;
    };
    const finger = (ks, k, side) => {
      const s = [...new Set(ks)].sort((a, b) => (a - b) * side);
      let i = s.indexOf(k), n = s.length;
      if (n > 5) {
        i = Math.round(i / (n - 1) * 4);
        n = 5;
      }
      return FINGERS[n][i];
    };
    const plan = (id) => {
      const r = scores[id];
      if (!r) return null;
      const out2 = [[], []];
      for (let i = 0; i < r.length; i += 4) out2[r[i + 3]].push({ t: r[i] / 100, end: (r[i] + r[i + 1]) / 100, key: r[i + 2], finger: 0, base: 0 });
      out2.forEach((l, hi) => {
        const side = hi ? 1 : -1;
        l.sort((a2, b) => a2.t - b.t);
        let a = 0;
        l.forEach((n) => {
          while (l[a].t < n.t - 0.42) a++;
          const ks = [];
          for (let j = a; j < l.length && l[j].t < n.t + 0.42; j++) if (Math.abs(l[j].key - n.key) <= 13) ks.push(l[j].key);
          n.finger = finger(ks, n.key, side);
          n.base = zOf(n.key) - OFF[n.finger] * side;
        });
      });
      return out2;
    };
    const plans = /* @__PURE__ */ new Map();
    const heardNotes = [[], []];
    const hand = [0, 1].map((i) => ({ side: i ? 1 : -1, z: i ? 0.17 : -0.17, dip: 0, tip: OFF.map((o, f) => [REACH[f], 0.752, (i ? 0.17 : -0.17) + o * (i ? 1 : -1)]) }));
    let w = 1, h2 = 1, dpr = 1, si = 0, su = 0, len0 = 7.5, bass = 0, tint = [0.6, 0.7, 1], cur = [...tint], lean = 0, nod = 0, turn = 0, last = -1, lastFire = 0, px = 0;
    const still = reducedMotion();
    const sheets = Array.from({ length: 15 }, (_, i) => ({ s: i * 1.7, x: -2.4 + i * 0.618 % 1 * 5.4, z: -0.9 - i * 0.381 % 1 * 3.4, v: 0.055 + i * 0.27 % 1 * 0.06 }));
    const light2 = { key: [-1.5, 2.6, -2.9], keyC: [5.2, 5.4, 6.4], rimA: [-2.4, 0.9, 1.3], rimAC: [0.34, 0.42, 1.1], rimB: [2.2, 1.6, 2.4], rimBC: [0.6, 0.62, 0.8], lo: [0.012, 0.012, 0.03], hi: [0.07, 0.08, 0.19], soft: [2.2, 2.3, 2.8], glow: [0.62, 1, 0.12] };
    const L = mul(ortho(2.35, 0.5, 9), look([0.5 - 1.5 * 1.25, 0.6 + 2.6 * 1.25, -2.9 * 1.25], [0.5, 0.6, 0]));
    const pose = (t, dt) => {
      const on = playing(), now2 = position(), tr0 = current();
      if (!plans.has(tr0.id)) plans.set(tr0.id, plan(tr0.id));
      let both = plans.get(tr0.id) ?? null;
      if (!both) {
        if (on) for (const k of heard()) {
          const hi = k >= 60 ? 1 : 0, l = heardNotes[hi];
          if (l.some((n) => n.key === k && n.end > now2 && n.t <= now2)) continue;
          const side = hi ? 1 : -1, ks = [...l.filter((n) => n.t > now2 - 0.35 && Math.abs(n.key - k) < 13).map((n) => n.key), k], f = finger(ks, k, side);
          l.push({ t: now2, end: now2 + 0.26, key: k, finger: f, base: zOf(k) - OFF[f] * side });
          if (l.length > 24) l.shift();
        }
        both = heardNotes;
      }
      const list2 = [];
      st.keys.fill(0);
      let hit = 0, mean = 0;
      hand.forEach((H, hi) => {
        const notes = both[hi];
        let a = 0, b = notes.length;
        while (a < b) {
          const m = a + b >> 1;
          if (notes[m].t < now2 - 2.3) a = m + 1;
          else b = m;
        }
        let zs = 0, ws = 0;
        const act = [], soon = [];
        if (on) for (let i = a; i < notes.length && notes[i].t < now2 + 0.7; i++) {
          const n = notes[i], held = n.t <= now2 && n.end > now2, wt = held ? 1 : Math.exp(-(((n.t - now2 - 0.06) / 0.2) ** 2)) * (n.end > now2 ? 1 : 0.4);
          zs += n.base * wt;
          ws += wt;
          if (held) {
            if (!act[n.finger] || act[n.finger].t < n.t) act[n.finger] = n;
          } else if (n.t > now2 && n.t < now2 + 0.22 && !soon[n.finger]) soon[n.finger] = n;
          if (n.t <= now2 && n.t > last && now2 - last < 0.5) hit = Math.max(hit, n.key);
        }
        const rest = H.side * (0.17 + 6e-3 * Math.sin(t * 0.7 + hi));
        H.z = damp(H.z, ws > 0.02 ? clamp(zs / ws, -0.6, 0.6) : on ? H.z : rest, on ? 13 : 3, dt);
        if (hi ? H.z < hand[0].z + 0.1 : H.z > hand[1].z - 0.1) H.z = (hi ? hand[0].z : hand[1].z) + H.side * 0.1;
        mean += H.z / 2;
        const press = act.filter(Boolean).length;
        H.dip = damp(H.dip, press ? 1 : 0, 16, dt);
        const W = [-0.082 + (act.some((n) => n && BLACK.has(n.key % 12)) ? 0.018 : 0), 0.806 - H.dip * 5e-3 + (on ? 3e-3 * Math.sin(t * 2.1 + hi * 2) : 1e-3 * Math.sin(t * 1.2)), H.z], yaw = clamp(H.z * -0.55, -0.4, 0.4);
        const mir = ident();
        mir[10] = H.side;
        const palm = chain(tr(...W), ry(yaw), rz(-0.1), mir);
        list2.push(["palm", palm]);
        for (let f = 0; f < 5; f++) {
          const n = act[f], s = soon[f];
          const q = n ?? s;
          let g;
          if (q) {
            const bl = BLACK.has(q.key % 12), top = bl ? 0.7475 : 0.735, d = n ? Math.min(1, (now2 - n.t) / 0.035 + 0.35) : 0;
            if (n) st.keys[q.key - 21] = Math.max(st.keys[q.key - 21], d);
            g = [(bl ? 0.078 : 0.03) + (f === 0 ? -8e-3 : 0), top + 62e-4 - (n ? d * 95e-4 : -0.016), zOf(q.key)];
          } else g = [REACH[f], 0.752 + (on ? 6e-3 : 0) - (on ? 0 : 95e-4), H.z + OFF[f] * H.side];
          const T2 = H.tip[f], rate = n ? 46 : 20;
          T2[0] = damp(T2[0], g[0], rate, dt);
          T2[1] = damp(T2[1], g[1], rate, dt);
          T2[2] = damp(T2[2], g[2], rate, dt);
          const dx = T2[0] - W[0], dy = T2[1] - W[1], dz = T2[2] - W[2], c = Math.cos(yaw), sn = Math.sin(yaw);
          let lx = c * dx - sn * dz, lz = sn * dx + c * dz;
          const ly0 = dy, cp = Math.cos(0.1), sp = Math.sin(0.1);
          const ly = ly0 * cp + lx * sp;
          lx = lx * cp - ly0 * sp;
          lz *= H.side;
          const r = ROOT[f], X = lx - r[0], Y = ly - r[1], Z = lz - r[2], k = SIZE[f], A = 0.046 * k, B = 0.029 * k, C = 0.0245 * k, side = clamp(Math.atan2(-Z, Math.max(X, 0.012)), -0.95, 0.95), R = Math.hypot(X, Z), D = clamp(Math.hypot(R, Y), 0.03, (A + B + C) * 0.998);
          let lo = 0.02, hiA = 1.9;
          const tip = (q2) => [A + B * Math.cos(q2) + C * Math.cos(1.55 * q2), -B * Math.sin(q2) - C * Math.sin(1.55 * q2)];
          for (let i = 0; i < 13; i++) {
            const m = (lo + hiA) / 2, e2 = tip(m);
            if (Math.hypot(e2[0], e2[1]) > D) lo = m;
            else hiA = m;
          }
          const e = tip(lo), q1 = Math.atan2(Y, R) - Math.atan2(e[1], e[0]);
          const sc = ident();
          sc[0] = sc[5] = sc[10] = k;
          const m0 = chain(palm, tr(...r), ry(side), rz(clamp(q1, -1.2, 1.2))), m1 = chain(m0, tr(A, 0, 0), rz(-lo)), m2 = chain(m1, tr(B, 0, 0), rz(-0.55 * lo));
          list2.push(["ph0", mul(m0, sc)], ["ph1", mul(m1, sc)], ["ph2", mul(m2, sc)]);
        }
      });
      if (hit && t - lastFire > 0.11) {
        lastFire = t;
        st.fire(Math.floor(hit * 0.137 % 1 * st.neuronCount), 0.8);
      }
      if (!on && t - lastFire > 1) {
        lastFire = t;
        st.fire(void 0, 0.8);
      }
      last = now2;
      const beat = on ? bass : 0;
      lean = damp(lean, 0.13 + beat * 0.05 + 0.018 * Math.sin(t * 0.9), 2.2, dt);
      nod = damp(nod, (on ? 0.02 + beat * 0.1 : 0.06) + 0.03 * Math.sin(t * 0.62), 3, dt);
      turn = damp(turn, clamp(mean * 1.6, -0.5, 0.5), 1.6, dt);
      const hip = [-0.5, 0.545, 0], torso = chain(tr(...hip), rx(turn * 0.16 + 0.012 * Math.sin(t * 0.7)), rz(-lean), tr(-hip[0], -hip[1], -hip[2]));
      list2.push(["torso", torso]);
      const nk = [-0.345, 1.165, 0], neck = chain(torso, tr(...nk), ry(-turn * 0.55), rz(-nod), tr(-nk[0], -nk[1], -nk[2]));
      for (const n of ["head", "head_glass", "head_brain"]) list2.push([n, mul(neck, st.rest[n])]);
      for (const H of hand) {
        const S = at(torso, [-0.402, 1.012, H.side * 0.182]), W = [-0.108, 0.802 - H.dip * 4e-3, H.z - H.side * 4e-3], d = sub(W, S), D = Math.min(len(d), 0.552), n = nrm(d), a = (0.0841 - 0.0729 + D * D) / (2 * D), hh = Math.sqrt(Math.max(4e-4, 0.0841 - a * a));
        let pole = [-0.55, -0.72, H.side * 0.72];
        const dp = pole[0] * n[0] + pole[1] * n[1] + pole[2] * n[2];
        pole = nrm([pole[0] - n[0] * dp, pole[1] - n[1] * dp, pole[2] - n[2] * dp]);
        const E = [S[0] + n[0] * a + pole[0] * hh, S[1] + n[1] * a + pole[1] * hh, S[2] + n[2] * a + pole[2] * hh], nm = H.side < 0 ? "sleeve_L" : "sleeve_R";
        st.sleeves[nm] = { s: S, e: E, w: W };
        list2.push([nm, ident()]);
        const f = nrm(sub(W, E)), z = nrm(cross(f, [0, 1, 0])), y = cross(z, f), m = ident();
        m.set([f[0], f[1], f[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, W[0] + f[0] * 6e-3, W[1] + f[1] * 6e-3, W[2] + f[2] * 6e-3, 1]);
        list2.push(["cuff", m]);
      }
      for (const n of ["piano", "keys", "bench", "legs", "tails", "sheet", "pedal_0", "pedal_1"]) list2.push([n, ident()]);
      const pd = ident();
      pd[13] = on ? -0.012 : 0;
      list2.push(["pedal_2", pd]);
      return list2;
    };
    const frame = (t, dt) => {
      spectrum();
      bass += (level(1, 9) - bass) * Math.min(1, dt * 9);
      cur = cur.map((c, i) => c + (tint[i] - c) * Math.min(1, dt * 2));
      st.tick(dt);
      st.state.t = t;
      const list2 = pose(t, dt);
      su += dt;
      if (!still && su > len0) {
        su = 0;
        si = (si + 1) % ORDER.length;
        len0 = 5 + Math.random() * 5;
        onShot(ORDER[si]);
      }
      const S = shots[ORDER[si]], asp = w / h2, f = { u: still ? 0.5 : su / len0, hands: (hand[0].z + hand[1].z) / 2, right: hand[1].z, tall: asp < 1 };
      const eye = S.eye(f), aim = S.aim(f);
      px = damp(px, pointer.moved && !still ? clamp(pointer.x / innerWidth - 0.5, -0.5, 0.5) : 0, 2, dt);
      eye[0] += px * 0.16;
      const fov = S.fov * (asp < 1 && ORDER[si] !== "wide" ? 1.25 : 1), P = persp(fov, asp, 0.05, 40), sx = asp > 1.25 ? -0.1 : 0, sy = asp < 1 ? -0.22 : -0.12;
      P[8] = sx;
      P[9] = sy;
      const V = look(eye, aim), VP = mul(P, V), X = [V[0], V[4], V[8]], Y = [V[1], V[5], V[9]], Z = [-V[2], -V[6], -V[10]];
      const glow = cur.map((c) => 0.25 + c * 0.75);
      light2.glow = glow;
      light2.rimAC = [0.18 + cur[0] * 0.5, 0.2 + cur[1] * 0.5, 0.45 + cur[2] * 0.7];
      const close = ORDER[si] === "face" || ORDER[si] === "hands" || ORDER[si] === "over";
      light2.rimBC = close ? [1.15, 1.2, 1.55] : [0.5, 0.52, 0.72];
      st.shadow(L, list2);
      gl.viewport(0, 0, canvas2.width, canvas2.height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const sky = (floor) => {
        gl.useProgram(skyP.p);
        gl.bindVertexArray(empty);
        const { u } = skyP;
        gl.uniform2f(u("uR"), canvas2.width, canvas2.height);
        gl.uniform2f(u("uSh"), sx, sy);
        gl.uniform3fv(u("uX"), X);
        gl.uniform3fv(u("uY"), Y);
        gl.uniform3fv(u("uZ"), Z);
        gl.uniform3fv(u("uCam"), eye);
        gl.uniform3fv(u("uMd"), nrm(S.moon));
        gl.uniform3fv(u("uTint"), cur);
        gl.uniform1f(u("uTan"), Math.tan(fov / 2));
        gl.uniform1f(u("uA"), S.size * (asp < 1 && ORDER[si] === "wide" ? 0.72 : 1));
        gl.uniform1f(u("uB"), bass);
        gl.uniform1f(u("uT"), t);
        gl.uniform1f(u("uFloor"), floor);
        gl.uniformMatrix4fv(u("uL"), false, L);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, st.shadowTex);
        gl.uniform1i(u("uS"), 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, moonT);
        gl.uniform1i(u("uMoon"), 1);
        gl.activeTexture(gl.TEXTURE0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      gl.disable(gl.DEPTH_TEST);
      sky(0);
      gl.enable(gl.DEPTH_TEST);
      const o = { VP, L, cam: eye, light: light2, list: list2, w, h: h2, dpr, bias: 3e-5 };
      if (eye[1] < 1.9 && !close) {
        st.draw({ ...o, flip: true });
        gl.clear(gl.DEPTH_BUFFER_BIT);
      }
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      sky(1);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(sheetP.p);
      gl.uniformMatrix4fv(sheetP.u("uVP"), false, VP);
      gl.bindVertexArray(sv);
      for (const q of sheets) {
        const life = (t * q.v + q.s) % 3.4, m = chain(tr(q.x + 0.35 * Math.sin(t * 0.3 + q.s), 3.3 - life, q.z + 0.3 * Math.sin(t * 0.23 + q.s * 2)), ry(t * 0.35 + q.s * 3), rx(0.9 * Math.sin(t * 0.5 + q.s)), rz(t * 0.22 + q.s));
        gl.uniformMatrix4fv(sheetP.u("uM"), false, m);
        gl.uniform1f(sheetP.u("uF"), t * 1.3 + q.s);
        gl.drawArrays(gl.TRIANGLES, 0, quad.length / 2);
      }
      st.draw(o);
    };
    let slow = 0, scale = 1;
    const unfit = fit(canvas2, 1.6, (a, b, c) => {
      w = a;
      h2 = b;
      dpr = c * scale;
      if (scale < 1) {
        canvas2.width = Math.round(a * dpr);
        canvas2.height = Math.round(b * dpr);
      }
    });
    const stop = loop(canvas2, (t, dt) => {
      frame(t, dt);
      if (dt > 0.034) {
        if (++slow > 60 && scale > 0.5) {
          scale *= 0.8;
          slow = 0;
          dpr *= 0.8;
          canvas2.width = Math.round(w * dpr);
          canvas2.height = Math.round(h2 * dpr);
        }
      } else slow = Math.max(0, slow - 0.5);
    });
    const gone = (e) => {
      e.preventDefault();
      stop();
      lost(new Error("The browser took the graphics memory back"));
    };
    canvas2.addEventListener("webglcontextlost", gone);
    progress(1);
    onShot(ORDER[0]);
    if (typeof location !== "undefined" && /^(localhost|127\.)/.test(location.hostname)) window.__shot = (n) => {
      si = ORDER.indexOf(n);
      su = 0;
      len0 = 999;
      onShot(n);
    };
    return { tint(hex) {
      tint = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 1.6);
    }, destroy() {
      canvas2.removeEventListener("webglcontextlost", gone);
      unfit();
      stop();
      free();
    } };
  }

  // src/routes/MoreMe.tsx
  function Music() {
    let c;
    const [scene, setScene] = createSignal(null);
    const [load, setLoad] = createSignal(0);
    const [fail, setFail] = createSignal("");
    const [shot, setShot] = createSignal("wide");
    onSettled(() => {
      let s = null, gone = false;
      const leave = new AbortController(), failed = (e) => {
        if (!gone)
          setFail(e.message);
      };
      mountPianist(c, site.pianist, site.notes, setLoad, setShot, failed, leave.signal).then((v) => {
        if (gone)
          v.destroy();
        else {
          s = v;
          setScene(v);
        }
      }, failed);
      return () => {
        gone = true;
        leave.abort();
        s?.destroy();
      };
    });
    createEffect(() => [scene(), current().colors[1]], ([s, col]) => s?.tint(col));
    const Ico = (p) => h("svg", { viewBox: "0 0 24 24", class: "size-6", "aria-hidden": "true" }, h("path", { fill: "currentColor", get d() {
      return p.d;
    } }));
    return h("section", { id: "music", class: "night relative overflow-hidden text-bone" }, h("canvas", { ref: (e) => {
      c = e;
    }, get class() {
      return ["absolute inset-x-0 top-0 h-svh min-h-[640px] w-full", { hidden: !!fail() }];
    }, role: "img", "aria-label": "An android pianist in a black tailcoat plays a concert grand under a huge moon" }), createComponent(Show, { get when() {
      return load() < 1 && !fail();
    }, get children() {
      return h("div", { class: "absolute inset-x-0 top-[44svh] mx-auto w-64" }, h("p", { class: "mono" }, "Tuning the piano, ", () => Math.round(load() * 100), "%"), h("div", { class: "mt-2 h-2 bg-[#1b1a38]" }, h("div", { class: "h-full bg-bone", get style() {
        return { width: `${load() * 100}%` };
      } })));
    } }), h("div", { class: "relative flex h-svh min-h-[640px] flex-col justify-end gap-5 px-4 pt-24 pb-6 lg:flex-row-reverse lg:items-end lg:justify-between sm:px-8 sm:pb-8" }, h("h1", { get class() {
      return ["display stage-title lg:max-w-[6ch] lg:text-right", { away: shot() !== "wide" }];
    } }, "Under the moon"), h("div", { class: "deck" }, h("div", { class: "deck-art" }, createComponent(For, { get each() {
      return [current()];
    }, get children() {
      return (t) => createComponent(Cover, { get kind() {
        return t.art;
      } });
    } })), h("div", { class: "grow" }, h("p", { class: "text-2xl font-semibold leading-tight" }, () => current().title), h("p", { class: "text-bone/80" }, () => current().artist), h("div", { class: "mt-3 flex items-center gap-3" }, h("span", { class: "mono" }, () => clock(time())), h("input", { id: "deck-seek", type: "range", class: "range grow", "aria-label": "Position", min: "0", get max() {
      return Math.max(1, Math.round(duration()));
    }, get value() {
      return Math.round(time());
    }, onInput: (e) => seek(+e.currentTarget.value) }), h("span", { class: "mono" }, () => clock(duration())))), h("div", { class: "flex" }, h("button", { type: "button", class: "deck-key", "aria-label": "Previous track", onClick: prev }, createComponent(Ico, { d: PREV })), h("button", { type: "button", class: "deck-key deck-play", get "aria-label"() {
      return playing() ? "Pause" : "Play";
    }, onClick: () => void toggle() }, createComponent(Ico, { get d() {
      return playing() ? PAUSE : PLAY;
    } })), h("button", { type: "button", class: "deck-key", "aria-label": "Next track", onClick: next }, createComponent(Ico, { d: NEXT }))), h("p", { class: "basis-full text-sm", role: "status" }, () => error() || (loading() ? "Loading tape" : playing() ? current().art === "file" ? "He is playing what he can hear in your file." : "Those are the real notes." : "His hands are on the keys. Press play.")))), h("div", { class: "relative px-4 py-16 sm:px-8" }, h("div", { class: "mx-auto grid max-w-[1400px] gap-x-16 gap-y-12 lg:grid-cols-2" }, h("div", {}, h("h2", { class: "text-3xl font-bold" }, "On this tape"), h("ul", { class: "mt-6" }, createComponent(For, { get each() {
      return list();
    }, get children() {
      return (t, i) => h("li", {}, h("button", { type: "button", get class() {
        return ["track", { on: current().id === t.id }];
      }, onClick: () => {
        if (current().id === t.id)
          void toggle();
        else
          void play(i());
      } }, h("span", { class: "track-art" }, createComponent(Cover, { get kind() {
        return t.art;
      } })), h("span", { class: "grow text-left" }, h("b", {}, () => t.title), h("small", {}, () => t.note)), createComponent(Ico, { get d() {
        return current().id === t.id && playing() ? PAUSE : PLAY;
      } })));
    } }))), h("div", {}, h("h2", { class: "text-3xl font-bold" }, "What I listen to"), h("ul", { class: "mt-6" }, createComponent(For, { each: rotation, get children() {
      return (r) => h("li", { class: "rota" }, h("span", {}, h("b", {}, () => r.name), h("small", {}, () => r.line)), () => r.track ? createComponent(Btn, { kind: "hairline", onPress: () => playId(r.track), get children() {
        return current().id === r.track && playing() ? "Pause" : "Play a tape";
      } }) : createComponent(FileButton, { class: "btn btn-hairline", get children() {
        return "Add your copy";
      } }));
    } })), h("p", { class: "mt-5 text-bone/80" }, "Files you add play from your own device and are never uploaded.")))));
  }
  function Movies() {
    const [open, setOpen] = createSignal(0);
    return h("section", { id: "movies", class: "bg-red text-black", "aria-labelledby": "movies-h" }, h("h2", { id: "movies-h", class: "px-4 pt-24 text-3xl font-bold sm:px-8" }, "Movies"), h("ul", { class: "mt-6" }, createComponent(For, { each: movies, get children() {
      return (m, i) => h("li", { get class() {
        return ["film", { open: open() === i() }];
      } }, h("button", { type: "button", class: "film-name", get "aria-expanded"() {
        return open() === i() ? "true" : "false";
      }, onClick: () => setOpen((o) => o === i() ? -1 : i()), get style() {
        return { "--n": m.title.length };
      } }, h("span", {}, () => m.title)), h("div", { class: "film-body", get inert() {
        return open() !== i();
      } }, h("div", { class: "film-inner" }, h("div", { class: "film-art" }, createComponent(Cover, { get kind() {
        return m.cover;
      } })), h("div", { class: "film-text" }, h("p", { class: "text-2xl leading-snug font-semibold" }, () => m.line), h("p", { class: "mt-4" }, () => m.by, ", ", () => m.year)))));
    } })));
  }
  function Games() {
    const [i, setI] = createSignal(0);
    let line;
    const cur = () => games[i()];
    createEffect(i, (k) => {
      if (line)
        return decode(line, games[k].line, 180, 700);
    });
    const key = (e) => {
      const d = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
      if (!d)
        return;
      e.preventDefault();
      const n = (i() + d + games.length) % games.length;
      setI(n);
      document.getElementById(`game-${n}`)?.focus();
    };
    return h("section", { id: "games", class: "bg-yellow text-black" }, h("div", { class: "mx-auto grid max-w-[1400px] gap-10 px-4 py-20 sm:px-8 lg:grid-cols-[1fr_minmax(0,30rem)] lg:items-center" }, h("div", {}, h("h2", { class: "text-3xl font-bold" }, "Games"), h("div", { role: "tablist", "aria-label": "Games", "aria-orientation": "vertical", class: "mt-6", onKeyDown: key }, createComponent(For, { each: games, get children() {
      return (g, k) => h("button", { type: "button", role: "tab", get id() {
        return `game-${k()}`;
      }, "aria-controls": "game-panel", get "aria-selected"() {
        return i() === k() ? "true" : "false";
      }, get tabindex() {
        return i() === k() ? 0 : -1;
      }, get class() {
        return ["cart-tab", { on: i() === k() }];
      }, onClick: () => setI(k()) }, () => g.title);
    } })), h("p", { class: "mt-7 min-h-24 max-w-lg text-xl leading-relaxed" }, h("span", { class: "sr-only", "aria-live": "polite" }, () => cur().line), h("span", { "aria-hidden": "true", ref: (e) => {
      line = e;
    } }, () => games[0].line))), h("div", { class: "cart-slot", id: "game-panel", role: "tabpanel", get "aria-labelledby"() {
      return `game-${i()}`;
    } }, createComponent(For, { get each() {
      return [cur()];
    }, get children() {
      return (g) => h("div", { class: "cart" }, h("div", { class: "cart-grip", "aria-hidden": "true" }), h("div", { class: "cart-art" }, createComponent(Cover, { get kind() {
        return g.cover;
      } })), h("div", { class: "cart-label" }, h("b", {}, () => g.title), h("span", {}, () => g.by, ", ", () => g.year)));
    } }))));
  }
  function MoreMe() {
    return [createComponent(Music, {}), createComponent(Movies, {}), createComponent(Games, {})];
  }

  // src/lib/donate.ts
  async function createOrder(rupees) {
    const { orderEndpoint, currency } = site.donate;
    const amount = Math.round(rupees * 100);
    if (!orderEndpoint) {
      await new Promise((r2) => setTimeout(r2, 900));
      return { id: "order_demo_" + Math.random().toString(36).slice(2, 10), amount, currency: currency.code, demo: true };
    }
    const r = await fetch(orderEndpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ amount, currency: currency.code }) });
    if (!r.ok) throw new Error("The payment server did not answer. Try again, or use Ko-fi.");
    return { ...await r.json(), demo: false };
  }
  async function openCheckout(o) {
    const w = window;
    if (!w.Razorpay) await new Promise((ok, no) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = () => ok();
      s.onerror = () => no(new Error("Razorpay could not load. Try again, or use Ko-fi."));
      document.head.append(s);
    });
    return new Promise((res) => new w.Razorpay({ key: site.donate.razorpayKeyId, order_id: o.id, amount: o.amount, currency: o.currency, name: site.name, theme: { color: "#FF2E88" }, handler: () => res(true), modal: { ondismiss: () => res(false) } }).open());
  }

  // src/routes/Donate.tsx
  function Donate() {
    const { currency: cur } = site.donate;
    const [amt, setAmt] = createSignal(cur.start);
    const [busy2, setBusy] = createSignal(false);
    const [order, setOrder] = createSignal(null);
    const [msg, setMsg] = createSignal("");
    const fmt = (n) => cur.symbol + n.toLocaleString("en-IN");
    const fill = () => clamp((amt() - cur.min) / (cur.max - cur.min));
    const set2 = (v) => {
      setAmt(v);
      setOrder(null);
      setMsg("");
    };
    const pay = async () => {
      if (!(amt() >= cur.min && amt() <= cur.max)) {
        setMsg(`Pick an amount from ${fmt(cur.min)} to ${fmt(cur.max)}.`);
        return;
      }
      setBusy(true);
      setMsg("");
      setOrder(null);
      try {
        const o = await createOrder(amt());
        if (o.demo)
          setOrder(o);
        else
          setMsg(await openCheckout(o) ? "Payment received. Thank you." : "Checkout closed. Nothing was charged.");
      } catch (e) {
        setMsg(e.message);
      }
      setBusy(false);
    };
    return h("section", { class: "min-h-svh bg-pink text-black" }, h("div", { class: "grid lg:grid-cols-[1fr_26rem]" }, h("div", { class: "flex min-h-svh flex-col justify-between px-4 pt-24 pb-10 sm:px-8" }, h("div", {}, h("h1", { class: "display max-w-[11ch]" }, "Keep the lights on"), h("p", { class: "mt-5 max-w-md text-lg leading-relaxed" }, "Only if you want to. Nothing here is locked, and closing this page is fine too.")), h("form", { class: "mt-12", onSubmit: (e) => {
      e.preventDefault();
      void pay();
    } }, h("output", { for: "amount", class: "amount", get style() {
      return { "--w": 60 + fill() * 45 };
    } }, () => fmt(amt() || 0)), h("input", { id: "amount", type: "range", class: "range range-big mt-2 w-full", "aria-label": "Amount", get min() {
      return cur.min;
    }, get max() {
      return cur.max;
    }, get step() {
      return cur.step;
    }, get value() {
      return amt();
    }, onInput: (e) => set2(+e.currentTarget.value) }), h("div", { class: "mt-6 flex flex-wrap items-end gap-3" }, createComponent(For, { each: [100, 500, 2077], get children() {
      return (v) => h("button", { type: "button", get class() {
        return ["stub", { on: amt() === v }];
      }, get "aria-pressed"() {
        return amt() === v ? "true" : "false";
      }, onClick: () => set2(v) }, () => fmt(v));
    } }), h("label", { class: "block", for: "exact" }, h("span", { class: "block text-sm" }, "Exact amount"), h("input", { id: "exact", class: "field-line w-32", type: "number", inputmode: "numeric", get min() {
      return cur.min;
    }, get max() {
      return cur.max;
    }, get value() {
      return amt();
    }, onInput: (e) => set2(Math.floor(+e.currentTarget.value)) })), createComponent(Btn, { kind: "ticket", type: "submit", get disabled() {
      return busy2();
    }, get children() {
      return busy2() ? "Creating test order" : `Try ${fmt(amt() || 0)} in test mode`;
    } })), h("div", { class: "mt-5 min-h-28 max-w-xl", role: "status" }, createComponent(Show, { get when() {
      return order();
    }, get fallback() {
      return h("p", {}, () => msg() || "Razorpay is in test mode, so this button never charges anyone.");
    }, get children() {
      return (o) => h("div", { class: "receipt" }, h("p", {}, h("b", {}, "Test order made. No money moved.")), h("dl", { class: "mono mt-2 grid grid-cols-[6rem_1fr]" }, h("dt", {}, "Order"), h("dd", {}, () => o().id), h("dt", {}, "Amount"), h("dd", {}, () => o().amount, " paise")));
    } })))), h("aside", { class: "flex flex-col justify-between gap-10 bg-black px-6 py-24 text-bone sm:px-8" }, h("div", {}, h("h2", { class: "text-3xl font-bold" }, "Ko-fi"), h("p", { class: "mt-3 text-bone/85" }, "The real one. Any amount, no account needed."), h("div", { class: "mt-6" }, createComponent(Btn, { kind: "ticket", get href() {
      return site.links.kofi;
    }, external: true, get children() {
      return "Open Ko-fi";
    } }))), h("div", { class: "ticket" }, h("img", { get src() {
      return site.donate.qr;
    }, alt: "QR code that opens ko-fi.com/perspective2077", class: "block w-full", width: "296", height: "296" }), h("p", { class: "mt-3 font-semibold" }, "Scan for Ko-fi"), h("p", { class: "text-sm break-words" }, "ko-fi.com/perspective2077")))));
  }

  // src/routes/Contact.tsx
  var fields = [{ id: "name", label: "Name", max: 80, auto: "name" }, { id: "email", label: "Email", type: "email", max: 120, auto: "email" }, { id: "subject", label: "Subject", max: 120 }, { id: "message", label: "Message", max: 2e3 }];
  var blank = () => ({ name: "", email: "", subject: "", message: "" });
  var draft = () => {
    try {
      return { ...blank(), ...JSON.parse(store.get("draft") ?? "{}") };
    } catch {
      return blank();
    }
  };
  var check = (v) => {
    const e = {};
    if (!v.name.trim())
      e.name = "Add a name so I know who to answer.";
    if (!/^\S+@\S+\.\S{2,}$/.test(v.email.trim()))
      e.email = "That email looks incomplete.";
    if (!v.subject.trim())
      e.subject = "Give it a subject.";
    if (v.message.trim().length < 10)
      e.message = "Write at least 10 characters.";
    return e;
  };
  function Contact() {
    const [v, setV] = createSignal(draft());
    const [err, setErr] = createSignal({});
    const [state, setState] = createSignal("idle");
    const [copied, setCopied] = createSignal("");
    let trap;
    const opened = Date.now();
    const demo = site.contact.web3formsKey.startsWith("YOUR_");
    const put = (k, s) => {
      const nv = { ...v(), [k]: s };
      setV(nv);
      store.set("draft", JSON.stringify(nv));
      if (err()[k])
        setErr(check(nv));
      if (state() !== "sending")
        setState("idle");
    };
    const send = async () => {
      const e = check(v());
      setErr(e);
      const first2 = fields.find((f) => e[f.id]);
      if (first2) {
        document.getElementById(first2.id)?.focus();
        return;
      }
      if (trap.checked || Date.now() - opened < 2e3) {
        setState("sent");
        return;
      }
      setState("sending");
      if (demo) {
        await new Promise((r) => setTimeout(r, 1100));
        setState("demo");
        return;
      }
      try {
        const r = await fetch(site.contact.endpoint, { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify({ access_key: site.contact.web3formsKey, from_name: site.name, botcheck: "", ...v() }) });
        if (!r.ok)
          throw new Error();
        setState("sent");
        setV(blank());
        store.set("draft", "{}");
      } catch {
        setState("error");
      }
    };
    const copy = async (s) => {
      try {
        await navigator.clipboard.writeText(s);
        setCopied("Copied");
      } catch {
        setCopied("Select the ID to copy it");
      }
      setTimeout(() => setCopied(""), 2200);
    };
    const code2 = () => (v().message.trim() || "WRITE SOMETHING").slice(-18);
    return h("section", { class: "min-h-svh bg-bone text-black" }, h("div", { class: "contact" }, h("div", { class: "bg-blue px-4 pt-24 pb-10 text-white sm:px-8" }, h("h1", { class: "display max-w-[8ch]" }, "Send a signal"), h("p", { class: "mt-5 max-w-sm text-lg leading-relaxed" }, "Questions, songs I should hear, a game I missed. All good."), h("ul", { class: "mt-10 grid gap-1" }, createComponent(For, { get each() {
      return [{ k: "github", name: "GitHub", ...site.links.github }, { k: "discord", name: "Discord", ...site.links.discord }];
    }, get children() {
      return (l) => h("li", {}, h("a", { class: "link-row", get href() {
        return l.url;
      }, target: "_blank", rel: "noopener noreferrer" }, h("svg", { viewBox: "0 0 24 24", class: "size-8 shrink-0", "aria-hidden": "true" }, h("path", { fill: "currentColor", get d() {
        return icons[l.k];
      } })), h("span", {}, h("b", {}, () => l.name), h("small", {}, () => l.label))));
    } })), h("p", { class: "mt-6" }, "Discord ID"), h("p", { class: "mono mt-1 flex flex-wrap items-center gap-3 text-base" }, h("span", { class: "select-all" }, () => site.links.discord.id), h("button", { type: "button", class: "copy", onClick: () => void copy(site.links.discord.id) }, () => copied() || "Copy"))), h("form", { class: "flex flex-col px-4 pt-14 pb-14 sm:px-10 lg:pt-28", novalidate: true, onSubmit: (e) => {
      e.preventDefault();
      void send();
    } }, h("div", { class: "grid gap-x-8 gap-y-6 sm:grid-cols-2" }, createComponent(For, { each: fields, get children() {
      return (f) => h("div", { get class() {
        return f.id === "name" || f.id === "email" ? "" : "sm:col-span-2";
      } }, h("label", { get for() {
        return f.id;
      }, class: "font-semibold" }, () => f.label), () => f.id === "message" ? h("textarea", { get id() {
        return f.id;
      }, class: "field", rows: "6", get maxlength() {
        return f.max;
      }, get value() {
        return v()[f.id];
      }, get "aria-invalid"() {
        return err()[f.id] ? "true" : void 0;
      }, get "aria-describedby"() {
        return `${f.id}-e`;
      }, onInput: (e) => put(f.id, e.currentTarget.value) }) : h("input", { get id() {
        return f.id;
      }, class: "field", get type() {
        return f.type ?? "text";
      }, get autocomplete() {
        return f.auto ?? "off";
      }, get maxlength() {
        return f.max;
      }, get value() {
        return v()[f.id];
      }, get "aria-invalid"() {
        return err()[f.id] ? "true" : void 0;
      }, get "aria-describedby"() {
        return `${f.id}-e`;
      }, onInput: (e) => put(f.id, e.currentTarget.value) }), h("p", { get id() {
        return `${f.id}-e`;
      }, class: "min-h-6 text-sm font-medium text-[#b3000e]" }, () => err()[f.id] ?? ""));
    } })), h("input", { ref: (e) => {
      trap = e;
    }, type: "checkbox", name: "botcheck", class: "hidden", tabindex: "-1", "aria-hidden": "true", autocomplete: "off" }), h("div", { class: "mt-2" }, createComponent(Barcode, { get text() {
      return code2();
    }, class: "h-20 w-full" }), h("p", { class: "mt-2 text-sm" }, "The end of your message as a barcode. It scans.")), h("div", { class: "mt-7 flex flex-wrap items-center gap-6" }, createComponent(Btn, { kind: "bracket", type: "submit", get disabled() {
      return state() === "sending";
    }, get children() {
      return state() === "sending" ? "Sending" : "Send message";
    } }), h("p", { class: "max-w-md grow font-medium", role: "status" }, createComponent(Show, { get when() {
      return state() === "demo";
    }, get children() {
      return "The form works, but it is in demo mode: nothing was sent. Reach me on Discord for now.";
    } }), createComponent(Show, { get when() {
      return state() === "sent";
    }, get children() {
      return "Message sent. Thank you.";
    } }), createComponent(Show, { get when() {
      return state() === "error";
    }, get children() {
      return "It did not send. Your text is still here, so try again in a minute.";
    } }), createComponent(Show, { get when() {
      return state() === "idle" && demo;
    }, get children() {
      return "Demo mode until a Web3Forms key is added.";
    } }))))));
  }

  // src/scenes/wall.ts
  var SEG = 256;
  var TALL = 64;
  var COMMON = `uniform sampler2D uN,uF;uniform float uT,uNear;uniform vec3 uCam;
vec4 rn(ivec2 p){return texelFetch(uN,p&255,0);}
/* r damage, g heat, b relief, a mottling */
vec4 fld(vec2 p,float l){return textureLod(uF,p/vec2(${SEG}.,${TALL}.),l);}
float wet(vec2 p){return smoothstep(.40,.62,textureLod(uF,p*vec2(.021,.055),0.).a*.7+textureLod(uF,p.yx*vec2(.11,.17),0.).a*.3);}
float haze(float d){return exp(-d*.020);}`;
  var WALL = `${COMMON}
uniform mat3 uBasis;uniform vec2 uTan,uRes,uClip;uniform vec4 uB[3];uniform float uPx,uSway;uniform int uSteps;out vec4 o;
float bulge(vec2 c,float n){float s=0.;for(int i=0;i<3;i++){vec2 d=(c-uB[i].xy)/uB[i].z;d.y*=.8;s+=uB[i].w*exp(-dot(d,d)*(.45+1.3*n));}return s;}
struct Hit{float t;vec2 a,s,off;vec4 f;float h;int ax;vec4 r;float press,top,near;};
/* The block under p: its box in wall space, and how far it stands out. up=true means nothing in this plate reaches p.z, skip it whole. */
void block(vec3 p,int lv,out vec2 a,out vec2 b,out Hit q,out bool up){
  vec2 R=floor(p.xy/16.);a=R*16.;b=a+16.;ivec2 Ri=ivec2(R);vec4 g=rn(Ri*ivec2(7,13)+ivec2(11,3));vec2 off=vec2(0.);
  if(g.x<.34){float w=g.y<.5?1.:2.,k=floor(p.y/w);a.y=k*w;b.y=a.y+w;vec4 z=rn(ivec2(int(k)*3+Ri.x*5,Ri.x+41));if(z.y<.55+.3*uNear){float T=uT*(.10+.30*z.z)+z.w*37.;int n=int(floor(T));float m=mix(rn(ivec2(n,int(k)+97)).x,rn(ivec2(n+1,int(k)+97)).x,smoothstep(0.,.07,fract(T)));off.x=(m-.5)*(3.+5.*uNear);}}
  else if(g.x<.56){float k=floor(p.x);a.x=k;b.x=k+1.;vec4 z=rn(ivec2(int(k)*5+7,Ri.y+171));if(z.y<.7){float T=uT*(.12+.45*z.z)*uSway+z.w*41.,n=floor(T);off.y=(n+min(fract(T)*(2.+2.*z.x),1.))*(1.+floor(z.w*3.));}}
  vec2 c=p.xy+off,A=floor(c*.25)*4.,S=vec2(4.);ivec2 seed=Ri*73;vec4 pr=rn(ivec2(A*.25)+seed+5);q.near=0.;q.f=fld(A+2.-off,0.);float D=q.f.r;
  q.press=bulge(A+2.-off,q.f.a);float base=(floor(q.f.b*6.)/6.)*1.25+(pr.z-.5)*.35-.35;
  up=p.z>base+.95*(.30+D)+q.press+.35;q.off=off;q.a=A;q.s=S;q.r=pr;q.h=base+.95*(.30+D)+q.press+.34;if(up){a=max(a,A-off);b=min(b,A+S-off);return;}
  float close=smoothstep(7.,3.,uCam.z)*smoothstep(6.,3.5,length(A+2.-off-uCam.xy))*.93;vec4 r=pr;float sp=max(.66+.34*D,close);
  for(int i=0;i<lv;i++){if(r.x>sp&&i>(D>.5?2:1))break;vec2 k=r.y<.22?vec2(.5,1.):r.y<.50?vec2(1.,.5):vec2(.5);S*=k;A+=S*floor((c-A)/S);r=rn(ivec2(A*8.)+ivec2(i*37+19,i*91+7)+seed);sp*=.90;}
  vec2 m=A+S*.5-off;float pm=bulge(m,q.f.a);q.press=pm;float h=base+r.z*r.z*.95*(.30+D)+pm;
  if(r.w<.012+.62*D*D)h=-3.;
  float op=smoothstep(2.7,1.0,length((m-uCam.xy)*vec2(1.,.8)))*smoothstep(6.,1.8,uCam.z);if(h>-2.)h=mix(h,min(h,max(uCam.z-1.5-.8*r.z,-1.1-.55*r.y)),op);
  q.top=h;
  // within a few metres every block turns out to be shattered: uneven pieces, small steps in depth, and slits you can look into
  float cl=smoothstep(6.5,3.,length(vec3(m-uCam.xy,uCam.z-max(h,-1.))));q.near=cl;if(cl>.02&&h>-2.){ivec2 K=ivec2(r.zw*255.)+ivec2(A*8.);for(int i=0;i<min(lv,4);i++){if(r.y>.90&&i>0||min(S.x,S.y)<.05)break;vec2 cut=mix(vec2(.24),vec2(.76),r.zw);if(S.x>S.y*1.7||r.x<.30)cut.y=1.;else if(S.y>S.x*1.7||r.x>.78)cut.x=1.;vec2 w=(c-A)/S,s=step(cut,w)*step(cut,vec2(.99));A+=S*cut*s;S*=mix(cut,mix(vec2(1.),1.-cut,step(cut,vec2(.99))),s);K=(K*3+ivec2(s*vec2(17.,43.))+ivec2(29+i*7,11))&255;r=rn(K);h+=(r.z-.72)*min(min(S.x,S.y),.5)*.62*cl;if(r.w<.085){h-=.35+.6*r.x;break;}}h=max(h,-1.6);}
  q.a=A;q.s=S;q.r=r;q.h=h;a=max(a,A-off);b=min(b,A+S-off);
}
bool march(vec3 ro,vec3 rd,int n,float loPx,out Hit q){
  float t=0.;const float ZF=4.2,ZB=-1.7;if(ro.z>ZF){if(rd.z>-1e-4)return false;t=(ZF-ro.z)/rd.z;}
  int ax=2;vec3 iv=1./(abs(rd)+1e-6)*sign(rd+1e-9);
  for(int i=0;i<64;i++){if(i>=n)break;vec3 p=ro+rd*t;if(p.z<ZB||p.z>ZF+.1)break;float e=t*loPx;int lv=e<.0032?6:e<.030?5:e<.065?4:e<.15?3:e<.35?2:1;vec2 a,b;bool up;block(p+vec3(rd.xy*1e-4,0.),lv,a,b,q,up);
    if(!up&&p.z<=q.h){q.t=t;q.ax=ax;return true;}
    vec2 tb=(mix(a,b,step(0.,rd.xy))-ro.xy)*iv.xy;float te=min(tb.x,tb.y),tz=rd.z<0.?(q.h-ro.z)*iv.z:1e9;
    if(tz<=te&&tz>=t){if(!up&&q.h<ZB){t=(ZB-.05-ro.z)*iv.z;break;}if(!up){q.t=tz;q.ax=2;return true;}t=tz+1e-4;ax=2;continue;}
    ax=tb.x<tb.y?0:1;t=max(te,t)+1e-4*(1.+t*.02);if(t>260.)break;}
  q.t=t;q.ax=3;return false;}
/* What moves behind the holes: two slow sheets of bigger blocks, dimmed wherever something is leaning. */
float behind(vec3 ro,vec3 rd,float px){float s=0.;if(rd.z>-.02)return 0.;for(int k=0;k<2;k++){float z=k==0?-4.5:-10.,t=(z-ro.z)/rd.z;vec2 p=(ro+rd*t).xy;vec2 g=k==0?vec2(.34,.17):vec2(1.5,.6);float row=floor(p.y/g.y);vec4 w=rn(ivec2(int(row),k*31+9));p.x+=uT*(w.x-.5)*(k==0?1.6:1.)+w.y*40.;ivec2 c=ivec2(floor(p.x/g.x),row);vec4 r=rn(c+k*57);vec2 u=fract(vec2(p.x/g.x,p.y/g.y));float in_=step(.08,u.x)*step(.12,u.y)*step(u.x,.92)*step(u.y,.88);float f=fld((ro+rd*t).xy,2.).g;s+=in_*step(.50,r.x)*(.12+r.y*r.y)*(.25+f)*(k==0?.30:.26)*(1.+2.2*uNear)*exp(-t*.02)*(.3+.7*step(.25,rn(ivec2(int(uT*(1.+5.*r.z)),int(r.w*255.))).x));}
  vec2 p=(ro+rd*((-3.-ro.z)/rd.z)).xy;return s*(1.-.85*clamp(bulge(p,.4)*.8,0.,1.));}
/* Raw surface: no grid. Uneven rows of uneven dashes over a mottled ground, and a few scratches. */
float grain(vec2 p,float px,int k){float R=p.y*9.+textureLod(uF,vec2(.3,p.y*.9),0.).a*3.,row=floor(R);vec4 w=rn(ivec2(int(row),k));float c=floor(p.x*mix(3.,17.,w.x*w.x)+w.y*9.);float x=rn(ivec2(int(c)+int(w.z*200.),int(row)+k)).x;
  float R2=p.y*37.,row2=floor(R2);vec4 w2=rn(ivec2(int(row2),k+71));float x2=rn(ivec2(int(floor(p.x*mix(9.,60.,w2.x)+w2.y*7.)),int(row2)+k)).y;float mo=textureLod(uF,p*vec2(.37,1.1)+w.zw*.01,0.).a,m=smoothstep(.10,.03,px),n=smoothstep(.014,.004,px);
  float sc=step(.985,textureLod(uF,vec2(p.x*.05+p.y*.31,p.y*.9-p.x*.8),0.).a+.33*x2);return mix(.45,.10+1.0*x*x*x+.25*mo,m)*mix(1.,.35+1.1*x2*x2+.5*mo+sc,n);}
float tone(Hit q,vec3 p,vec3 rd,float px){
  vec4 r=rn(ivec2(q.a*8.)+ivec2(137,61)+ivec2(q.s*8.));float D=q.f.r,H=q.f.g;float fade=exp(-p.y*.030);
  float stress=clamp(q.press*(1.35-q.press)*2.4,0.,1.);
  // the mass behind the wall: a whole region goes dark as it passes, and burns around the edge of it
  float shade=(1.-.93*smoothstep(.22,.80,q.press))*(1.+.75*smoothstep(.02,.16,q.press)*smoothstep(.45,.20,q.press));
  // light that leaks out between the blocks: strongest deep in the gaps
  float deep=exp(-max(p.z-q.press-q.f.b*1.25+1.1,0.)*2.7);
  float dep=q.top-p.z;deep=mix(deep,pow(smoothstep(.12,1.7,dep),1.6)+.05*exp(-dep*9.),q.near);if(q.ax<2){float lo=q.ax==0?p.y:p.x;float gate=mix(smoothstep(.62,1.,r.x),.55+.45*r.y,max(min(1.,D*1.3),q.near));float run_=rn(ivec2(floor(lo*8.),q.ax+7)).x;float bars=2.1*grain(vec2(lo,p.z-floor(uT*8.*(.2+run_))*.03125*step(.55,run_)),px,q.ax*31+5);return (.002+deep*mix(2.1*H*H*smoothstep(.12,.45,H)+.8*D*D,.22+1.25*H*H,q.near)*bars*gate+.010*H*H*bars)*fade*shade*(q.ax==1&&rd.y>0.?.75:1.);}
  vec2 u=clamp((p.xy+q.off-q.a)/q.s,0.,.9999);float M=max(q.s.x,q.s.y),N=M>=2.?32.:M>=.5?16.:M>=.25?8.:4.;vec2 nn=vec2(N)*q.s/max(q.s.x,q.s.y);nn=max(nn,2.);vec2 g=u*nn,c=floor(g);
  // each block shows one leftover of the picture it once held: a cosine pattern, crushed to four levels
  vec2 k=floor(r.xy*vec2(5.,6.));float w=cos((2.*c.x+1.)*k.x*1.5708/nn.x)*cos((2.*c.y+1.)*k.y*1.5708/nn.y);float tick=floor(uT*(.7+7.*r.z)+r.w*50.);
  float nz=rn(ivec2(c)+ivec2(q.a*8.)+(r.w<.25?int(tick)*13:0)).y;float v=floor(clamp(w*.5+.5+(nz-.5)*.55,0.,.999)*4.)/3.;
  float cell=max(q.s.x/nn.x,q.s.y/nn.y),fine=smoothstep(.75,.25,px/cell);v=mix(.42,v,fine);
  v=mix(v,(v*.75+.25)*1.3*grain(p.xy+q.off,px,3),q.near);
  float lit=smoothstep(1.-(.035+.62*D*D+.10*stress),1.02-(.035+.62*D*D),r.x*.97);float fl=r.w<.30?mix(1.,step(.42,rn(ivec2(int(tick),int(r.y*255.))).z),.85):1.;
  float e=lit*(.10+1.25*r.y*r.y*(.3+D))*v*fl;e+=step(.965,r.z)*step(.55,D)*v*1.6*fl;
  // far from any wound a few blocks still smoulder, so you can feel how far the thing goes; and it wakes where you lean in
  e+=step(.80,r.x)*(.021+.11*pow(r.y,3.))*v*fl*(1.+.9*exp(-p.y*.05));float op=smoothstep(3.2,.5,length(p.xy-uCam.xy))*smoothstep(5.,.6,uCam.z);e+=op*(.030+.22*pow(r.y,4.))*(.35+.65*v)*fl;
  // cold blocks still catch some of the light: each is tilted by a hair, so no two answer alike
  vec2 ti=(r.zw-.5);float sh=pow(clamp(.55+dot(ti,rd.xy*2.2+vec2(.3,.5)),0.,1.),3.);e+=(.011+.125*H*H*(1.-.45*uNear))*sh*(.25+1.5*v*(.4+.6*nz));
  e*=1.-.30*q.near;e+=q.near*smoothstep(.12,.95,dep)*(.10+.75*H*H)*grain(p.yx+q.off,px,9);
  vec2 ed=min(u,1.-u)*q.s;float rim=smoothstep(.030+px,.0,min(ed.x,ed.y))*smoothstep(.12,.02,px)*(1.-q.near);e+=q.near*.05*(.2+H)*smoothstep(.010+px,.0,min(ed.x,ed.y))*step(.35,r.x)*(.4+v);e+=rim*(.16*H*H*step(.70,r.y)+.05*stress);
  return e*fade*shade+stress*.035*v;}
float scene(vec3 ro,vec3 rd,int n,float loPx,out float dist){Hit q;bool hit=march(ro,rd,n,loPx,q);dist=q.t;if(hit){vec3 p=ro+rd*q.t;return tone(q,p,rd,q.t*uPx)*haze(q.t);}if(rd.z>-1e-3||q.t<=0.){dist=400.;vec2 a=vec2(atan(rd.x,rd.z)*46.,asin(clamp(rd.y,-1.,1.))*46.+uT*.10);ivec2 c=ivec2(floor(a));vec4 r=rn(c);vec2 u=fract(a)-.25-.5*r.zw*.9;float s=.05+.13*r.w;return step(.955,r.x)*step(max(abs(u.x),abs(u.y)),s)*(.03+.10*r.y)*(.6+.4*sin(uT*.7*r.z+r.w*40.));}dist=q.t;vec3 p=ro+rd*q.t;return p.z<-1.5?behind(ro,rd,uPx)*exp(-p.y*.03):.004*haze(q.t);}
void main(){vec2 v=(gl_FragCoord.xy/uRes*2.-1.)*uTan;vec3 rd=normalize(uBasis*vec3(v,-1.)),ro=uCam;float d=400.,h=0.;float tf=rd.y<-1e-4?-ro.y/rd.y:1e9;vec3 f=ro+rd*tf;
  if(tf<1e8&&f.z>-1.2){
    // the floor: big worn slabs under a film of water
    d=tf;vec2 g=f.xz/vec2(5.,3.2);g.x+=.5*mod(floor(g.y),2.);vec2 gi=floor(g),gf=abs(fract(g)-.5);vec4 r=rn(ivec2(gi)+31);float px=tf*uPx/max(-rd.y,.05);
    float seam=smoothstep(.0,.012+px*.4,min((.5-gf.x)*5.,(.5-gf.y)*3.2)-.02);float W=wet(f.xz)*seam;vec4 a=textureLod(uF,f.xz*vec2(.31,.9)+uT*vec2(.004,.009),0.),b=textureLod(uF,f.zx*vec2(.13,.35)-uT*.004,0.);
    vec2 n2=(vec2(a.a,b.a)-.5)*(.055+.05*uNear)*mix(1.,.35,smoothstep(8.,40.,tf))+(r.xy-.5)*.018;vec3 n=normalize(vec3(n2.x*.55,1.,n2.y));vec3 rr=reflect(rd,n);rr.y=abs(rr.y);float F=.10+.90*pow(1.-clamp(dot(-rd,n),0.,1.),4.);
    float Z=max(f.z,.15);vec2 wp=vec2(f.x+rr.x/max(-rr.z,.12)*Z,rr.y/max(-rr.z,.12)*Z);float soft=rr.z<-.05?fld(wp,clamp(2.+Z*.12,2.,5.)).g:0.;soft*=soft*exp(-wp.y*.05);
    float dry=fld(vec2(f.x,2.),4.).g;h=(dry*dry*.42/(1.+Z*.16)+.026*exp(-tf*.035))*(.35+.65*r.z)*(.45+.9*a.a)*.55*mix(.25,1.,seam)+soft*F*.22*(1.-W)*(.4+.9*a.a);
    if(W>.03&&rr.z<0.){float dd;h+=scene(vec3(f.x,.0,f.z),rr,uSteps*2/3,uPx*2.2,dd)*W*F*1.25;}h*=haze(tf);
  }else h=scene(ro,rd,uSteps,uPx,d);
  // low mist, lit from the wall side
  float T=min(d,120.),k=.55,yy=rd.y*k;float od=exp(-k*ro.y)*(abs(yy)<1e-4?T:(1.-exp(-yy*T))/yy);vec3 m=ro+rd*min(T,60.);float glow=fld(vec2(m.x,3.),4.5).g;float side=smoothstep(.35,-1.,rd.z);h+=glow*glow*side*(1.-exp(-od*.055))*(.13+.15*textureLod(uF,vec2(m.x*.03+uT*.004,rd.y*2.),0.).a);
  h+=(.004+.017*exp(-abs(rd.y)*6.))*(1.-exp(-min(d,120.)*.022))*mix(.22,1.,smoothstep(-.35,.2,rd.z));
  o=vec4(h,h,h,1.);float zv=max(d*dot(rd,-uBasis[2]),.06);gl_FragDepth=clamp(.5*(uClip.x+uClip.y/zv)+.5,0.,1.);}`;
  var BOXV = `${COMMON}
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=4) in vec4 iP;layout(location=5) in vec4 iS;layout(location=6) in vec4 iQ;uniform mat4 uVP;uniform float uFlip;out vec3 vW,vN,vL;flat out vec4 vS;flat out float vH;
vec3 turn(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){vL=aP*iS.xyz;vN=turn(iQ,aN);vW=iP.xyz+turn(iQ,vL);vS=iS;vH=iP.w;gl_Position=uVP*vec4(vW.x,vW.y*uFlip,vW.z,1.);}`;
  var BOXF = `${COMMON}
in vec3 vW,vN,vL;flat in vec4 vS;flat in float vH;uniform float uFlip;out vec4 o;
void main(){if(vW.y<0.)discard;vec3 n=normalize(vN);float d=length(uCam-vW);vec3 a=abs(vL)/vS.xyz*2.;float still=step(vH,-.5),h;
  // the light comes from the wall, so the sides that face you stay dark and only edges burn
  vec4 f=fld(vec2(vW.x,vW.y+1.),3.);float L=max(dot(n,normalize(vec3(0.,.25,-1.))),0.),up=max(n.y,0.);float reach=1./(1.+max(vW.z,0.)*.10);float lit=f.g*f.g*(L*.8+up*.10+.02)*reach;
  vec3 e=(1.-a)*vS.xyz*.5;float w=.012+d*.0012;float m=min(e.x+step(.999,a.x)*9.,min(e.y+step(.999,a.y)*9.,e.z+step(.999,a.z)*9.));float edge=smoothstep(w,0.,m);
  if(still>.5){vec3 k=step(.999,a);vec2 q=k.x>.5?vL.zy:k.y>.5?vL.xz:vL.xy;float x=rn(ivec2(floor(q*12.))+int(vS.w*200.)).x;h=lit*(.35+1.1*x)+edge*f.g*f.g*.10*reach*(.3+x)+f.g*f.g*.055*reach*exp(-vW.y*1.1)*(.3+x);}
  else{vec3 g=floor(vL*64.+.01*sign(vL));float x=rn(ivec2(g.xy+g.zz*vec2(7.,13.))+int(vS.w*250.)).x;float face=(.35+.65*abs(dot(n,normalize(vec3(.4,.7,.6)))))*mix(1.,.25+1.4*x*x,smoothstep(9.,3.,d));h=vH*face*(.55+.6*edge)+lit*.6;}
  h*=haze(d);float al=1.;if(uFlip<0.){vec3 q=vec3(vW.x,-vW.y,vW.z);float k=uCam.y/(uCam.y+vW.y);vec3 p=mix(uCam,q,k);float c=abs(normalize(q-uCam).y);al=wet(p.xz)*.9*(.12+.88*pow(1.-c,4.));}o=vec4(vec3(h)*al,al);}`;
  var POST = `${COMMON}
uniform sampler2D uS;uniform vec2 uRes,uOut;uniform float uTear,uFlash,uEnc;out vec4 o;
float dec(float v){return uEnc>.5?v*v*6.:v;}
float s(vec2 u,float l){return dec(textureLod(uS,u,l).r);}
float soft(vec2 u,float l){vec2 e=exp2(l)*.5/uRes;return .25*(s(u+e,l)+s(u-e,l)+s(u+vec2(e.x,-e.y),l)+s(u+vec2(-e.x,e.y),l));}
void main(){vec2 u=gl_FragCoord.xy/uOut,uv=u;float asp=uOut.x/uOut.y;
  // torn strips and crushed blocks, a few at a time, more of them the closer you stand
  int k=int(floor(uT*7.));float rows=18.+30.*rn(ivec2(k,3)).x;ivec2 b=ivec2(floor(uv.x*asp*5.+rn(ivec2(int(uv.y*rows),k)).x*4.),int(uv.y*rows));vec4 r=rn(b*ivec2(3,1)+ivec2(k*17,k*5));vec4 q=rn(ivec2(int(uv.y*rows*.5),k/3+77));
  if(r.x<uTear*.10)uv.x+=(r.y-.5)*.055*uTear;if(q.x<uTear*.09)uv.x+=(q.y-.5)*.030*uTear;
  float h=s(uv,0.);if(r.z<uTear*.055){vec2 g=(uv.y>.0?vec2(16.):vec2(8.))/uRes;h=mix(h,s((floor(uv/g)+.5)*g,4.)*1.5,.85);}
  float bl=soft(uv,2.)*.10+soft(uv,3.5)*.12+soft(uv,5.)*.13+soft(uv,6.5)*.12;h=h*.86+bl;
  vec2 c=u-.5;h*=1.-.75*dot(c,c);h+=uFlash;h=max(h-.010,0.)*mix(1.65,.52,uNear);
  float x=h/(h+.55)*1.45;x=min(x,1.6);float l=pow(clamp(x,0.,1.),.70);vec3 col=vec3(1.,.105,.150)*l;col.gb*=mix(.55,1.,l);col=mix(col,vec3(1.,.58,.47),smoothstep(1.02,1.42,x)*.85);
  float n=rn(ivec2(gl_FragCoord.xy)+ivec2(k*37,k*91)).x+rn(ivec2(gl_FragCoord.yx)+ivec2(k*11,k*53)).y-1.;col+=n*vec3(.016,.004,.005)*(.35+l);o=vec4(max(col,0.),1.);}`;
  var seeded = (s) => () => {
    s = s + 1831565813 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  var smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  var FW = 512;
  var FH = 128;
  function survey() {
    const R = seeded(2077), g = Float32Array.from({ length: 4096 }, R);
    const noise = (x, y, per, k) => {
      const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
      const at3 = (i, j) => g[(i % per + per) % per * 131 + j * 37 + k * 977 & 4095];
      return lerp(lerp(at3(xi, yi), at3(xi + 1, yi), a), lerp(at3(xi, yi + 1), at3(xi + 1, yi + 1), a), b);
    };
    const fbm = (x, y, per, k) => noise(x, y, per, k) * 0.55 + noise(x * 2, y * 2, per * 2, k + 1) * 0.29 + noise(x * 4, y * 4, per * 4, k + 2) * 0.16;
    const cracks = [[7, 0.1, 2.1, 1.1, 46], [-9, -0.42, 0.9, 0.7, 20], [30, 0.35, 1.2, 0.85, 30], [52, -0.2, 2.6, 0.9, 38], [92, 0.15, 1.6, 0.9, 50], [128, -0.3, 2.2, 1, 30], [168, 0.3, 1.4, 0.8, 44], [203, -0.12, 2.4, 1, 40], [226, 0.25, 1.1, 0.8, 26]];
    const dmg = new Float32Array(FW * FH), out2 = new Uint8Array(FW * FH * 4);
    for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
      const x = (i + 0.5) * SEG / FW, y = (j + 0.5) * TALL / FH;
      let d = 0.62 * smooth(0.54, 0.8, fbm(x / 8, y / 5, 32, 3));
      cracks.forEach(([cx, lean, w, s, h2], n) => {
        const mid = cx + lean * y + (noise(0, y * 0.16, 9, 40 + n) - 0.5) * 9 + (noise(0, y * 0.7, 9, 60 + n) - 0.5) * 2.6;
        let e = Math.abs(x - mid);
        e = Math.min(e, SEG - e);
        const wide2 = w * (0.45 + 1.1 * noise(1, y * 0.3, 9, 80 + n)) + 1.5 * Math.exp(-y / 2.2);
        d += s * Math.exp(-((e / wide2) ** 2)) * smooth(h2, h2 * 0.45, y);
      });
      dmg[j * FW + i] = clamp(d + (noise(x, y, 256, 20) - 0.5) * 0.35 * smooth(0.08, 0.4, d));
    }
    const heat = Float32Array.from(dmg), tmp = new Float32Array(heat.length);
    for (let k = 0; k < 3; k++) {
      for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
        let s = 0;
        for (let o = -5; o <= 5; o++) s += heat[j * FW + (i + o + FW) % FW];
        tmp[j * FW + i] = s / 11;
      }
      for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
        let s = 0;
        for (let o = -5; o <= 5; o++) s += tmp[clamp(j + o, 0, FH - 1) * FW + i];
        heat[j * FW + i] = s / 11;
      }
    }
    for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
      const n = j * FW + i, x = i * SEG / FW, y = j * TALL / FH;
      out2[n * 4] = dmg[n] * 255;
      out2[n * 4 + 1] = clamp(heat[n] * 1.25 + 0.1 * fbm(x / 8, y / 8, 32, 9) + 0.18 * dmg[n]) * 255;
      out2[n * 4 + 2] = clamp((fbm(x / 16, y / 11, 16, 13) - 0.28) * 2.1) * 255;
      out2[n * 4 + 3] = clamp((fbm(x / 2, y / 2, 128, 17) - 0.2) * 1.65) * 255;
    }
    return { out: out2, at: (x, y) => dmg[clamp(Math.floor(y * FH / TALL), 0, FH - 1) * FW + (Math.floor(x * FW / SEG) % FW + FW) % FW] };
  }
  var START = { x: 0, z: 34, yaw: 0.5, pitch: 0.19 };
  var EYE2 = 1.66;
  var BITS = 900;
  var FALLEN = 260;
  function mountWall(canvas2, on) {
    const gl = canvas2.getContext("webgl2", { antialias: false, alpha: false, depth: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL is off in this browser");
    const deep = !!gl.getExtension("EXT_color_buffer_float"), wall2 = program(gl, FULL, WALL), box = program(gl, BOXV, BOXF), post = program(gl, FULL, POST), map = survey(), still = reducedMotion(), touch = coarse();
    const tex = (w2, h3, data, filter, wrapT) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w2, h3, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter === gl.LINEAR ? gl.LINEAR_MIPMAP_LINEAR : filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
      if (filter === gl.LINEAR) gl.generateMipmap(gl.TEXTURE_2D);
      return t;
    };
    const R0 = seeded(404), dice = tex(256, 256, Uint8Array.from({ length: 256 * 256 * 4 }, () => R0() * 256), gl.NEAREST, gl.REPEAT), field = tex(FW, FH, map.out, gl.LINEAR, gl.MIRRORED_REPEAT);
    const cube = [];
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0], n = [0, 0, 0];
      p[a] = s * 0.5;
      p[(a + 1) % 3] = u * 0.5 * s;
      p[(a + 2) % 3] = v * 0.5;
      n[a] = s;
      cube.push(...p, ...n);
    }
    const empty = gl.createVertexArray(), vao = gl.createVertexArray(), cb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, cb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cube), gl.STATIC_DRAW);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
    }
    const inst = new Float32Array((BITS + FALLEN) * 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, ib);
    gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW);
    for (const i of [0, 1, 2]) {
      gl.enableVertexAttribArray(4 + i);
      gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 48, i * 16);
      gl.vertexAttribDivisor(4 + i, 1);
    }
    const big = [];
    {
      const R = seeded(19);
      let n = 0;
      for (let tries = 0; n < FALLEN && tries < 9e3; tries++) {
        const x2 = (R() - 0.5) * 170, far = R() ** 2.4, z2 = 1.6 + far * 21;
        if (R() > map.at(x2, 1) * (1 - far * 0.6) + 0.05 * (1 - far)) continue;
        const slab = n < 26, s = slab ? 0.8 + R() * 1.1 : 0.1 + R() ** 3 * 0.75;
        const sx = s * (slab ? 1 + R() * 1.2 : 0.6 + R() * 0.8), sy = s * (slab ? 1.6 + R() * 2.2 : 0.6 + R() * 0.8), sz = s * (slab ? 0.5 + R() * 0.4 : 0.6 + R() * 0.8);
        if (slab && (z2 < 3 || Math.hypot(x2 - START.x, z2 - START.z) < 15 || Math.abs(x2 - z2 * 0.05 - 1.5) < 2.4 || z2 > 9 && Math.abs(Math.atan2(x2, START.z - z2) - 0.56) < 0.22)) continue;
        const a = R() * 6.28, b = slab ? (R() < 0.5 ? -1 : 1) * (0.62 + R() * 0.55) : R() < 0.6 ? 0 : (R() - 0.5) * 0.8, ca = Math.cos(a / 2), sa = Math.sin(a / 2), cb2 = Math.cos(b / 2), sb = Math.sin(b / 2);
        inst.set([x2, sy * (slab ? 0.3 : 0.42) * Math.cos(b), z2, -1, sx, sy, sz, R(), ca * sb, sa * cb2, -sa * sb, ca * cb2], n * 12);
        if (slab) big.push({ x: x2, z: z2, r: Math.max(sx, sz) * 0.55 + 0.45 + Math.abs(b) * sy * 0.3 });
        n++;
      }
      for (; n < FALLEN; n++) inst.set([0, -50, 0, -1, 0.1, 0.1, 0.1, 0, 0, 0, 0, 1], n * 12);
    }
    let bits = [];
    const fbo = gl.createFramebuffer(), zb = gl.createRenderbuffer();
    let shot = null, w = 1, h2 = 1, sw = 1, sh = 1, scale = 1, enc = !deep, pinned = false;
    const size = () => {
      const d = Math.min(1.5, devicePixelRatio || 1);
      canvas2.width = Math.round(w * d);
      canvas2.height = Math.round(h2 * d);
      const s = Math.min(1.2, devicePixelRatio || 1) * scale * Math.min(1, Math.sqrt(17e5 / (w * h2 * Math.min(1.2, devicePixelRatio || 1) ** 2)));
      sw = Math.max(64, Math.round(w * s));
      sh = Math.max(64, Math.round(h2 * s));
      if (shot) gl.deleteTexture(shot);
      shot = gl.createTexture();
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, shot);
      const lv = Math.floor(Math.log2(Math.max(sw, sh))) + 1;
      gl.texStorage2D(gl.TEXTURE_2D, lv, enc ? gl.RGBA8 : gl.R16F, sw, sh);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindRenderbuffer(gl.RENDERBUFFER, zb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, sw, sh);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shot, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, zb);
    };
    const unfit = fit(canvas2, 1.5, (a, b) => {
      w = a;
      h2 = b;
      size();
    });
    const held = /* @__PURE__ */ new Set();
    let x = START.x, z = START.z, vx = 0, vz = 0, base = START.yaw, yaw = START.yaw, pitch = START.pitch, aimX = 0, aimY = 0, edge = 0, idle = 0, stride = 0, amp = 0, foot = 0, first2 = true, crossed = false, since = 0, resting = false, T2 = 40, swellAt = 6, frozen = false;
    const press = Array.from({ length: 3 }, () => ({ x: 0, y: 6, r: 8, a: 0, t: 0, len: 0, top: 0, vx: 0, vy: 0 }));
    const nearness = () => clamp(1 - (z - 1) / 30) ** 1.7, pan = (wx) => {
      const dx = wx - x, a = Math.atan2(dx, Math.max(z, 1)) - yaw;
      return clamp(Math.sin(a), -1, 1);
    };
    const shed = (bx, by, n, force) => {
      const far = 1 - nearness();
      for (let i = 0; i < n; i++) {
        if (bits.length >= BITS) bits.splice(0, 1);
        const s = (0.025 + Math.random() ** 3.4 * 0.2) * (1 + 1.9 * far), flat2 = Math.random(), a = Math.random() * 6.28, e = Math.random(), l = Math.sqrt(1 - e * e);
        bits.push({ p: [bx + (Math.random() - 0.5) * 1.1, Math.max(0.1, by + (Math.random() - 0.5) * 0.9), 0.7 + Math.random() * 0.8], v: [(Math.random() - 0.5) * 1.5 * force, (Math.random() - 0.38) * 1.5 * force, (1 + Math.random() * 3.4) * force * (1 + 0.8 * far)], s: [s * (flat2 < 0.3 ? 2.6 : 1), s * (flat2 > 0.75 ? 1.9 : 1), s * (flat2 < 0.55 ? 0.3 : 1)], q: [Math.sin(a) * l * 0.7, e * 0.7, Math.cos(a) * l * 0.7, 0.71], w: [(Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5], age: 0, life: 3 + Math.random() * 6, heat: (0.25 + Math.random() ** 1.6 * 1.9) * (1 + 1.6 * far), seed: Math.random() });
      }
    };
    const spot = (near) => {
      let best = [x, 2, -1];
      for (let i = 0; i < 7; i++) {
        const sx = x + Math.sin(yaw) * z * 0.6 + (Math.random() - 0.5) * (46 - near * 38), sy = Math.random() ** 1.5 * (17 - near * 12) + 0.3, d = map.at(sx, sy);
        if (d > best[2]) best = [sx, sy, d];
      }
      return best;
    };
    let drip = 0, blast = 2, massAt = 11, late = 0;
    const stir = (dt, near) => {
      drip -= dt;
      if (drip < 0) {
        drip = (0.2 - near * 0.11) * (0.4 + Math.random());
        const s = spot(near);
        if (s[2] > 0.35) shed(s[0], s[1], 2 + Math.floor(Math.random() * (3 + near * 5)), 0.55 + near * 0.5);
      }
      blast -= dt;
      if (blast < 0) {
        blast = (still ? 14 : 7) * (1 - near * 0.6) * (0.4 + Math.random() * 1.3);
        const s = spot(near);
        if (s[2] > 0.4) {
          const v = 0.35 + near * 0.4 + Math.random() * 0.25;
          shed(s[0], s[1], Math.round(26 + v * 60), 0.9 + near * 0.5);
          on.burst(v, pan(s[0]));
        }
      }
      massAt -= dt;
      if (massAt < 0) {
        massAt = 30 + Math.random() * 22;
        const m = press[0], d = Math.random() < 0.5 ? -1 : 1;
        m.r = 12 + Math.random() * 4 - near * 5;
        m.len = 20 + Math.random() * 6;
        m.vx = -d * (34 - near * 18) / m.len;
        m.x = x + Math.sin(yaw) * z * 0.75 + d * (17 - near * 9);
        m.y = 6 + Math.random() * 4;
        m.vy = (Math.random() - 0.3) * 0.15;
        m.t = 0;
        m.top = 1.25;
        on.swell(0.9, pan(m.x));
        late = m.len * 0.42;
      }
      if (late > 0 && (late -= dt) <= 0) on.swell(1.3, pan(press[0].x));
      swellAt -= dt;
      if (swellAt < 0) {
        const p = press.find((q, i) => i > 0 && q.t >= q.len);
        swellAt = 9 + Math.random() * 13 - near * 4;
        if (p) {
          p.x = x + Math.sin(yaw) * z * 0.5 + (Math.random() - 0.5) * (34 - near * 22);
          p.y = 2 + Math.random() * 10;
          p.r = 4 + Math.random() * 5 - near;
          p.t = 0;
          p.len = 9 + Math.random() * 9;
          p.top = 0.7 + Math.random() * 0.4;
          p.vx = (Math.random() - 0.5) * 0.9;
          p.vy = (Math.random() - 0.4) * 0.3;
          on.swell(p.top * (0.5 + near * 0.5), pan(p.x));
        }
      }
      for (const p of press) if (p.t < p.len) {
        p.t += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const u = clamp(p.t / p.len);
        p.a = p.top * Math.sin(Math.PI * u ** 0.75) ** 2;
      } else p.a = 0;
      for (const b of bits) {
        b.age += dt;
        const k = Math.exp(-dt * 0.75), u = b.age / b.life;
        b.v[0] *= k;
        b.v[1] = b.v[1] * k - dt * 0.1;
        b.v[2] *= k;
        const dx = x - b.p[0], dy = EYE2 - b.p[1], dz = z - b.p[2], d = Math.hypot(dx, dy, dz) + 0.3, pull = dt * near * 1.7 * clamp(1.6 - d / 7) * (1 - u);
        b.v[0] += dx / d * pull;
        b.v[1] += dy / d * pull;
        b.v[2] += dz / d * pull;
        if (d < 1.9) {
          const f2 = dt * 7 * (1.9 - d);
          b.v[0] -= dx / d * f2;
          b.v[1] -= dy / d * f2;
          b.v[2] -= dz / d * f2;
        }
        for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt;
        if (b.p[1] < 0.03) {
          b.p[1] = 0.03;
          b.v[1] *= -0.2;
          b.w = b.w.map((q) => q * 0.6);
        }
        const f = dt * 0.5 * (1 - u * 0.7), [qx, qy, qz, qw] = b.q, [a, c, e] = b.w;
        const n = [qx + f * (a * qw + c * qz - e * qy), qy + f * (c * qw + e * qx - a * qz), qz + f * (e * qw + a * qy - c * qx), qw - f * (a * qx + c * qy + e * qz)], l = Math.hypot(...n);
        b.q = [n[0] / l, n[1] / l, n[2] / l, n[3] / l];
      }
      bits = bits.filter((b) => b.age < b.life);
    };
    const draw = (near, t) => {
      const bob = still ? 0 : amp, sway = still ? 0 : 1, eye = [x + bob * 0.022 * Math.sin(stride * Math.PI), Math.max(0.6, EYE2 + bob * 0.032 * Math.cos(stride * Math.PI * 2) + sway * 0.01 * Math.sin(t * 1.13)), z];
      const shake = still ? 0 : near * near * 22e-4 + (crossed ? 0.012 : 0), yw = yaw + sway * (45e-4 * Math.sin(t * 0.61) + 3e-3 * Math.sin(t * 0.97)) + shake * Math.sin(t * 31), pt = pitch + sway * 4e-3 * Math.sin(t * 0.83) + bob * 3e-3 * Math.sin(stride * Math.PI * 2) + shake * Math.sin(t * 37);
      const tall = w / h2 < 0.8, fov = (tall ? 1.18 : 1.05) + near * 0.1, tan = Math.tan(fov / 2), cp = Math.cos(pt), dir = [Math.sin(yw) * cp, Math.sin(pt), -Math.cos(yw) * cp], N = 0.06, F = 300, V = look(eye, [eye[0] + dir[0], eye[1] + dir[1], eye[2] + dir[2]]), VP = mul(persp(fov, w / h2, N, F), V);
      const common = (u) => {
        gl.uniform1i(u("uN"), 0);
        gl.uniform1i(u("uF"), 1);
        gl.uniform1f(u("uT"), t);
        gl.uniform1f(u("uNear"), near);
        gl.uniform3fv(u("uCam"), eye);
      };
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dice);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, field);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, sw, sh);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.ALWAYS);
      gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
      {
        const { u } = wall2;
        gl.useProgram(wall2.p);
        common(u);
        gl.uniformMatrix3fv(u("uBasis"), false, [V[0], V[4], V[8], V[1], V[5], V[9], V[2], V[6], V[10]]);
        gl.uniform2f(u("uTan"), tan * w / h2, tan);
        gl.uniform2f(u("uRes"), sw, sh);
        gl.uniform2f(u("uClip"), (F + N) / (F - N), -2 * F * N / (F - N));
        gl.uniform4fv(u("uB[0]"), press.flatMap((p) => [p.x, p.y, p.r, p.a]));
        gl.uniform1f(u("uPx"), 2 * tan / sh);
        gl.uniform1f(u("uSway"), still ? 0.3 : 1);
        gl.uniform1i(u("uSteps"), scale < 0.7 ? 36 : 52);
        gl.bindVertexArray(empty);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      {
        const { u } = box;
        bits.forEach((b, i) => {
          const k = b.age / b.life, s = smooth(1, 0.75, k) * smooth(0, 0.03, k) * smooth(0.4, 2.4, Math.hypot(b.p[0] - eye[0], b.p[1] - eye[1], b.p[2] - eye[2]));
          inst.set([...b.p, b.heat * (1 - k) ** 2.4, b.s[0] * s, b.s[1] * s, b.s[2] * s, b.seed, ...b.q], (FALLEN + i) * 12);
        });
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, ib);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, (FALLEN + bits.length) * 12);
        gl.useProgram(box.p);
        common(u);
        gl.uniformMatrix4fv(u("uVP"), false, VP);
        gl.enable(gl.CULL_FACE);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.disable(gl.DEPTH_TEST);
        gl.cullFace(gl.FRONT);
        gl.uniform1f(u("uFlip"), -1);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, FALLEN + bits.length);
        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.cullFace(gl.BACK);
        gl.uniform1f(u("uFlip"), 1);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, FALLEN + bits.length);
        gl.disable(gl.CULL_FACE);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas2.width, canvas2.height);
      gl.disable(gl.DEPTH_TEST);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, shot);
      gl.generateMipmap(gl.TEXTURE_2D);
      {
        const { u } = post;
        gl.useProgram(post.p);
        common(u);
        gl.uniform1i(u("uS"), 2);
        gl.uniform2f(u("uRes"), sw, sh);
        gl.uniform2f(u("uOut"), canvas2.width, canvas2.height);
        gl.uniform1f(u("uTear"), still ? 0 : 0.1 + near * 0.9 + (crossed ? 1.5 : 0));
        gl.uniform1f(u("uFlash"), crossed ? Math.min(0.5, since * 0.5) : 0);
        gl.uniform1f(u("uEnc"), enc ? 1 : 0);
        gl.bindVertexArray(empty);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };
    let slow = 0, quick = 0, roof = 1;
    const frame = (_, dt) => {
      if (resting) return;
      if (frozen) {
        draw(nearness(), T2);
        return;
      }
      T2 += dt * (still ? 0.35 : 1);
      idle += dt;
      base += edge * 1.5 * dt * smooth(4.6, 3.8, idle);
      const ty = base + aimX, tp = clamp(START.pitch * (touch ? 1 : 0.35) + aimY, -0.95, 1.15);
      yaw = damp(yaw, first2 && !aimX && !aimY ? START.yaw : ty, 9, dt);
      pitch = damp(pitch, first2 && !aimX && !aimY ? START.pitch : tp, 9, dt);
      const run2 = held.has("run") ? 2 : 1, near = nearness(), thick = 1 - 0.55 * smooth(4, 0.8, z);
      let ix = (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0), iz = (held.has("up") ? 1 : 0) - (held.has("down") ? 0.7 : 0);
      const l = Math.max(1, Math.hypot(ix, iz));
      ix /= l;
      iz /= l;
      const s = Math.sin(yaw), c = Math.cos(yaw), v = 2.5 * run2;
      let gx = (s * iz + c * ix) * v, gz = (-c * iz + s * ix) * v;
      if (gz < 0) gz *= thick;
      if (crossed) {
        gx = 0;
        gz = -0.9;
        since += dt;
      }
      vx = damp(vx, gx, 6, dt);
      vz = damp(vz, gz, 6, dt);
      x = clamp(x + vx * dt, -78, 78);
      z = clamp(z + vz * dt, -2.4, 44);
      for (const b of big) {
        const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz);
        if (d < b.r && d > 1e-3) {
          x = b.x + dx / d * b.r;
          z = b.z + dz / d * b.r;
        }
      }
      const sp = Math.hypot(vx, vz);
      amp = damp(amp, clamp(sp / 2), 7, dt);
      stride += dt * sp / (0.74 + 0.3 * clamp((sp - 2) / 2));
      if (sp > 0.4 && first2) {
        first2 = false;
        on.moved();
      }
      if (Math.floor(stride) !== foot) {
        foot = Math.floor(stride);
        if (sp > 0.4 && !crossed) on.step(run2 > 1);
      }
      on.near(near);
      if (!crossed) stir(dt * (still ? 0.35 : 1), near);
      if (z < -0.15 && !crossed) {
        crossed = true;
        since = 0;
        held.clear();
        on.cross();
      }
      draw(near, T2);
      if (dt > 0.026) {
        quick = 0;
        if (++slow > 40 && scale > 0.45 && !pinned) {
          roof = scale * 0.99;
          scale = Math.max(0.45, scale * 0.8);
          slow = 0;
          size();
        }
      } else {
        slow = Math.max(0, slow - 0.5);
        if (dt < 0.019 && scale < 1 && ++quick > 600) {
          quick = 0;
          if (scale / 0.8 <= roof) {
            scale = Math.min(1, scale / 0.8);
            size();
          }
        }
      }
    };
    const aim = (e) => {
      if (touch || e.pointerType === "touch" || !e.movementX && !e.movementY) return;
      idle = 0;
      const r = canvas2.getBoundingClientRect(), px = clamp((e.clientX - r.left) / r.width) - 0.5, py = clamp((e.clientY - r.top) / r.height) - 0.5;
      aimX = px * 1.9;
      aimY = -py * 1.7;
      edge = Math.abs(px) > 0.4 ? Math.sign(px) * (Math.abs(px) - 0.4) * 10 : 0;
    }, away = () => {
      edge = 0;
    };
    let finger = -1, lx = 0, ly = 0;
    const down = (e) => {
      if (e.pointerType === "mouse" || finger >= 0) return;
      finger = e.pointerId;
      lx = e.clientX;
      ly = e.clientY;
      canvas2.setPointerCapture(finger);
    }, drag = (e) => {
      if (e.pointerId !== finger) return;
      aimX -= (e.clientX - lx) / innerWidth * 2.2;
      aimY = clamp(aimY + (e.clientY - ly) / innerHeight * 2.2, -1, 1);
      lx = e.clientX;
      ly = e.clientY;
    }, lift = (e) => {
      if (e.pointerId === finger) finger = -1;
    };
    const lost = (e) => {
      e.preventDefault();
      if (!gone) on.lost();
    };
    let gone = false;
    canvas2.addEventListener("pointermove", aim);
    canvas2.addEventListener("pointerleave", away);
    canvas2.addEventListener("pointerdown", down);
    canvas2.addEventListener("pointermove", drag);
    canvas2.addEventListener("pointerup", lift);
    canvas2.addEventListener("pointercancel", lift);
    canvas2.addEventListener("webglcontextlost", lost);
    const warm = () => {
      for (let i = 0; i < 100; i++) stir(0.045, 0);
    };
    warm();
    const stop = loop(canvas2, frame);
    const win = window;
    if (/^(localhost|127\.)/.test(location.hostname)) win.__wall = { pose(px, pz, y, p, secs = 6) {
      pinned = true;
      if (scale !== 1) {
        scale = 1;
        size();
      }
      x = px;
      z = pz;
      yaw = y;
      pitch = p;
      for (let i = 0; i < secs * 30; i++) {
        T2 += 1 / 30;
        stir(1 / 30, nearness());
      }
      frozen = true;
    }, free() {
      frozen = false;
      pinned = false;
    }, put(pz) {
      z = pz;
      base = -aimX;
    }, state: () => ({ x, z, yaw, pitch, T: T2, crossed, bits: bits.length, scale, sw, sh, deep }), low(v) {
      scale = v;
      pinned = true;
      size();
    } };
    return {
      walk(d, v) {
        if (v) held.add(d);
        else held.delete(d);
      },
      rest(v) {
        resting = v;
      },
      reset() {
        x = START.x;
        z = START.z;
        vx = vz = 0;
        base = yaw = START.yaw;
        pitch = START.pitch;
        aimX = aimY = edge = 0;
        first2 = true;
        crossed = false;
        since = 0;
        bits = [];
        press.forEach((p) => {
          p.t = p.len = p.a = 0;
        });
        massAt = 11;
        late = 0;
        held.clear();
        resting = false;
        warm();
      },
      destroy() {
        gone = true;
        unfit();
        stop();
        canvas2.removeEventListener("pointermove", aim);
        canvas2.removeEventListener("pointerleave", away);
        canvas2.removeEventListener("pointerdown", down);
        canvas2.removeEventListener("pointermove", drag);
        canvas2.removeEventListener("pointerup", lift);
        canvas2.removeEventListener("pointercancel", lift);
        canvas2.removeEventListener("webglcontextlost", lost);
        delete win.__wall;
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
    };
  }

  // src/scenes/death.ts
  var LOG = ["Boundary crossed", "Something on the other side looked up", "Trace: complete", "Motor control: lost", "Vision: 61%", "Vision: 12%", "Memory: unmounting", "Heart rate: 188", "Heart rate: 41", "Heart rate: 0"];
  function playDeath(canvas2, done) {
    const g = canvas2.getContext("2d"), w = innerWidth, h2 = innerHeight, d = Math.min(1.5, devicePixelRatio || 1);
    canvas2.width = w * d;
    canvas2.height = h2 * d;
    const MS = 5200;
    let start = 0, raf = 0, over = false;
    const R = Array.from({ length: 400 }, Math.random), font = (s, m = false) => m ? `500 ${s}px "Martian Mono", monospace` : `900 expanded ${s}px Anybody, "Archivo Black", sans-serif`;
    const end = () => {
      if (over) return;
      over = true;
      cancelAnimationFrame(raf);
      clearTimeout(guard);
      removeEventListener("keydown", key);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas2.width, canvas2.height);
      done();
    };
    const key = (e) => {
      if (e.key === "Escape") end();
    };
    addEventListener("keydown", key);
    const guard = setTimeout(end, MS + 1500);
    const tick = (now2) => {
      start ||= now2;
      const t = (now2 - start) / MS;
      if (t >= 1) {
        end();
        return;
      }
      g.setTransform(d, 0, 0, d, 0, 0);
      g.clearRect(0, 0, w, h2);
      const s = Math.max(22, w / 34), cols = Math.ceil(w / s), rows = Math.ceil(h2 / s);
      const f = Math.floor(t * 14), eat = clamp(t / 0.5) ** 1.5;
      for (let y = 0; y < rows; y += 2) for (let x = 0; x < cols; x += 2) {
        const whole = R[(x * 11 + y * 29) % 400] < 0.45, n2 = whole ? 1 : 4, z = whole ? s * 2 : s;
        for (let i = 0; i < n2; i++) {
          const cx = x + (i & 1), cy = y + (i >> 1), r = R[(cx * 31 + cy * 17) % 400], e = Math.max(Math.abs(x / cols - 0.5), Math.abs(y / rows - 0.5)) * 2;
          if (1 - e + (r - 0.5) * 0.7 >= eat * 1.55) continue;
          const q = R[(cx * 7 + cy * 3 + f) % 400], px = cx * s, py = cy * s;
          g.fillStyle = "#000";
          g.fillRect(px, py, z + 1, z + 1);
          if (q > 0.9 && t < 0.62) {
            const m = z / 4;
            for (let k = 0; k < 16; k++) {
              const v = R[(k * 23 + cx * 5 + cy * 13 + f) % 400];
              if (v < 0.45) continue;
              g.fillStyle = v > 0.93 ? "#FF1F2D" : v > 0.7 ? "#7d0b13" : "#2c0408";
              g.fillRect(px + (k & 3) * m, py + (k >> 2) * m, m - 1, m - 1);
            }
          }
        }
      }
      if (t < 0.62) for (let i = 0; i < 9; i++) {
        const y = Math.floor(R[(i * 13 + f) % 400] * rows) * s, hh = s * (i % 3 ? 0.25 : 0.5), x = (R[(i + f * 3) % 400] - 0.3) * w;
        g.fillStyle = i % 2 ? "#8d0d18" : "#33050a";
        g.fillRect(x, y, w * 0.6, hh);
        g.fillStyle = "#000";
        g.fillRect(x + w * 0.2 * R[(i * 7 + f) % 400], y, s * 2, hh);
      }
      const n = Math.min(LOG.length, Math.floor(t * 15));
      g.font = font(clamp(w / 80, 13, 18), true);
      g.textAlign = "left";
      const lh = clamp(w / 44, 22, 30);
      if (t < 0.72) for (let i = 0; i < n; i++) {
        const y = h2 * 0.14 + i * lh;
        g.fillStyle = "#000";
        g.fillRect(w * 0.06 - 8, y - lh * 0.7, g.measureText(LOG[i]).width + 16, lh);
        g.fillStyle = i === n - 1 ? "#fff" : "#FF1F2D";
        g.fillText(LOG[i], w * 0.06, y);
      }
      if (t > 0.14 && t < 0.66) {
        const z = Math.min(w * 0.13, 190), j = (1 - clamp((t - 0.14) / 0.2)) * 90 + 6, T2 = t < 0.42 ? "GO BACK" : "FLATLINE", top = h2 * 0.62 - z * 0.95, n2 = 7, sh = z * 1.2 / n2;
        g.font = font(z);
        g.textAlign = "center";
        for (let i = 0; i < n2; i++) {
          const q = R[(i * 41 + f * 3) % 400] - 0.5;
          g.save();
          g.beginPath();
          g.rect(0, top + i * sh, w, sh - (i % 2 ? 2 : 0));
          g.clip();
          g.fillStyle = Math.abs(q) > 0.42 ? "#FF1F2D" : "#fff";
          g.fillText(T2, w / 2 + q * j * (Math.abs(q) > 0.3 ? 2 : 0.4), h2 * 0.62, w * 0.92);
          g.restore();
        }
      }
      if (t > 0.5) {
        const q = clamp((t - 0.5) / 0.4), y0 = h2 * 0.76;
        g.strokeStyle = "#FF1F2D";
        g.lineWidth = 3;
        g.beginPath();
        for (let x = 0; x <= w * q; x += 3) {
          const b = x / w * 7, a = Math.max(0, 1 - x / w * 1.8), f2 = b % 1, k = f2 > 0.4 && f2 < 0.6 ? Math.sin((f2 - 0.4) * 5 * Math.PI * 4) * (1 - Math.abs(f2 - 0.5) * 10) : 0;
          x ? g.lineTo(x, y0 - k * h2 * 0.14 * a) : g.moveTo(x, y0);
        }
        g.stroke();
        g.fillStyle = "#fff";
        g.fillRect(w * q - 5, y0 - 5, 10, 10);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return end;
  }

  // src/lib/wallSound.ts
  var TAU = Math.PI * 2;
  function composeWall(ctx2, dest, rnd2 = Math.random) {
    let close = 0, over = false;
    const R = (a, b) => a + rnd2() * (b - a);
    const gain = (v, to) => {
      const g = ctx2.createGain();
      g.gain.value = v;
      g.connect(to);
      return g;
    };
    const filt = (type, f, q, to, db = 0) => {
      const b = ctx2.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      b.gain.value = db;
      b.connect(to);
      return b;
    };
    const pan = (v, to) => {
      const p = ctx2.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, v));
      p.connect(to);
      return p;
    };
    const osc = (f, to, type = "sine") => {
      const o = ctx2.createOscillator(), a = rnd2() * TAU;
      if (type === "sine") o.setPeriodicWave(ctx2.createPeriodicWave(new Float32Array([0, Math.cos(a)]), new Float32Array([0, Math.sin(a)]), { disableNormalization: true }));
      else o.type = type;
      o.frequency.value = f;
      o.connect(to);
      o.start();
      return o;
    };
    const noiseBuf = (s, brown = 0) => {
      const n = Math.floor(ctx2.sampleRate * s), b = ctx2.createBuffer(1, n, ctx2.sampleRate), d = b.getChannelData(0);
      let l = 0;
      for (let i = 0; i < n; i++) {
        const w = rnd2() * 2 - 1;
        l += (w - l) * (1 - brown);
        d[i] = brown ? l * 3 : w;
      }
      const f = Math.floor(ctx2.sampleRate * 0.05);
      for (let i = 0; i < f; i++) {
        const k = i / f;
        d[i] = d[i] * k + d[n - f + i] * (1 - k);
      }
      return b;
    };
    const ceil = ctx2.createWaveShaper(), curve = new Float32Array(4097);
    for (let i = 0; i <= 4096; i++) {
      const x = i / 2048 - 1, a = Math.abs(x);
      curve[i] = Math.sign(x) * (a < 0.4 ? a : 0.4 + 0.26 * Math.tanh((a - 0.4) / 0.26));
    }
    ceil.curve = curve;
    ceil.connect(dest);
    const lim = ctx2.createDynamicsCompressor();
    lim.threshold.value = -9;
    lim.knee.value = 6;
    lim.ratio.value = 10;
    lim.attack.value = 4e-3;
    lim.release.value = 0.22;
    const trim = gain(0.73, ceil);
    lim.connect(trim);
    const out2 = filt("peaking", 3200, 0.7, filt("lowpass", 7500, 0.5, lim), -9), room = gain(0.85, out2);
    {
      const n = Math.floor(ctx2.sampleRate * 3.4), ir = ctx2.createBuffer(2, n, ctx2.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        let l = 0;
        for (let i = 0; i < n; i++) {
          const t = i / n;
          l += (rnd2() * 2 - 1 - l) * (0.42 - 0.36 * t ** 0.5);
          d[i] = i < ctx2.sampleRate * 0.018 ? 0 : l * (1 - t) ** 4;
        }
      }
      const v = ctx2.createConvolver();
      v.buffer = ir;
      v.connect(room);
      room.verb = v;
    }
    const verb = room.verb;
    const bed = gain(1, out2), tide = gain(0.85, bed), dip = gain(1, tide), send = gain(0.22, verb);
    dip.connect(send);
    osc(0.0613, gain(0.24, tide.gain));
    osc(0.0977, gain(0.19, tide.gain));
    osc(0.0271, gain(0.13, tide.gain));
    const shake = gain(1, dip), shakeBy = gain(0.1, shake.gain), shakeOsc = osc(8.6, shakeBy);
    osc(0.071, gain(2.4, shakeOsc.frequency));
    osc(0.0437, gain(1.7, shakeOsc.frequency));
    const sub2 = gain(0, dip), subLfo = gain(0.75, sub2);
    const s1 = osc(33.5, subLfo), s2 = osc(41.3, gain(0.55, subLfo));
    osc(0.0193, gain(0.9, s1.frequency));
    osc(0.0317, gain(1.3, s2.frequency));
    osc(0.057, gain(0.22, subLfo.gain));
    const dark = filt("lowpass", 520, 0.4, shake), deep = gain(0.5, dark), high = gain(0.35, dark), drift = [];
    const mass = [[58.7, 5.3, 0.3, -0.15, 0.0713, 0.0311], [83.1, 7.9, 0.3, 0.25, 0.0587, 0.0231], [117.9, 6.1, 0.26, -0.65, 0.0931, 0.0407], [149.3, 9.7, 0.22, 0.7, 0.0817, 0.0269], [203.7, 11.9, 0.2, -0.85, 0.1103, 0.0373], [271.9, 8.3, 0.17, 0.9, 0.1277, 0.0457], [389.3, 13.1, 0.085, -0.4, 0.1483, 0.0523], [613.1, 10.7, 0.042, 0.5, 0.1709, 0.0609]];
    mass.forEach(([f, beat, v, side, a, b], i) => {
      const g = gain(v, pan(side, i < 4 ? deep : high));
      const x = osc(f, g), y = osc(f + beat, gain(0.62, g)), z = osc(f * 2.013 + beat, gain(0.13, g));
      drift.push(x, y, z);
      osc(a, gain(v * 0.52, g.gain));
      osc(b, gain(v * 0.4, g.gain));
      osc(b * 0.61, gain(f * 0.011, x.frequency));
    });
    const air = gain(0.05, shake);
    [[7.13, 190, 1.1, -0.7, 0.037], [11.41, 340, 1.4, 0.7, 0.053]].forEach(([len2, f, q, side, w]) => {
      const s = ctx2.createBufferSource();
      s.buffer = noiseBuf(len2, 0.55);
      s.loop = true;
      osc(w, gain(0.09, s.playbackRate));
      const b = filt("bandpass", f, q, pan(side, air));
      osc(w * 1.7, gain(f * 0.35, b.frequency));
      s.connect(b);
      s.start();
    });
    const white = noiseBuf(4.7);
    const ramp = (p, v, t, tc) => {
      p.cancelScheduledValues(t);
      p.setTargetAtTime(v, t, tc);
    };
    const near = (v, t, tc = 1) => {
      if (over) return;
      close = v;
      const c = v * v;
      ramp(sub2.gain, 8e-3 + 0.135 * v ** 2.4, t, tc);
      ramp(deep.gain, 0.06 + 0.3 * c, t, tc);
      ramp(high.gain, 0.105 + 0.215 * v, t, tc);
      ramp(dark.frequency, 900 - 480 * v, t, tc);
      ramp(shakeBy.gain, 0.09 + 0.17 * v, t, tc);
      ramp(air.gain, 0.07 + 0.14 * v, t, tc);
      ramp(dip.gain, v > 0.93 ? 0.42 : 1, t, 0.5);
    };
    const slice = (t, d, v, f, q, to, type = "bandpass") => {
      const s = ctx2.createBufferSource(), g = gain(0, to);
      s.buffer = white;
      s.playbackRate.value = R(0.5, 1.2);
      s.connect(filt(type, f, q, g));
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + Math.min(6e-3, d * 0.2));
      g.gain.setTargetAtTime(0, t + d * 0.45, d * 0.18);
      s.start(t, rnd2() * 3.5, d * 1.8);
    };
    const tone = (t, d, v, f0, f1, to, att = 4e-3, type = "sine") => {
      const o = ctx2.createOscillator(), g = gain(0, to);
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + d);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + att);
      g.gain.setTargetAtTime(0, t + att, Math.max(0.01, (d - att) * 0.26));
      o.connect(g);
      o.start(t);
      o.stop(t + d * 1.35);
    };
    const spot = (side, dry, wet) => {
      const p = pan(side, gain(dry, out2));
      p.connect(gain(wet, verb));
      return p;
    };
    const cluster = (t) => {
      const n = 1 + Math.floor(R(0, 3 + close * 5)), side = R(-0.95, 0.95), to = spot(side, 0.35 + 0.5 * close, 0.7), base = R(260, 900) * (1 - 0.25 * close);
      let a = t;
      for (let i = 0; i < n; i++) {
        const d = R(0.04, 0.12), v = (0.05 + 0.1 * close) * R(0.4, 1);
        if (rnd2() < 0.62) slice(a, d, v * 1.5, base * R(0.7, 2.4), R(2, 7), to);
        else tone(a, d, v * 0.55, base * R(0.8, 1.5), base * R(0.4, 1.1), to, 3e-3, "triangle");
        if (rnd2() < 0.18) slice(a, 0.03, v * 0.5, R(2200, 4200), 3, to);
        a += d + R(0.03, 0.3);
      }
    };
    const swell = (v, side, t) => {
      if (over) return;
      const k = 0.35 + 0.65 * close, att = R(0.8, 2), d = att + R(2.4, 4.2), lo = gain(0, dip), mid = gain(0, pan(side * 0.7, dip));
      const o = ctx2.createOscillator();
      o.frequency.setValueAtTime(R(44, 52), t);
      o.frequency.linearRampToValueAtTime(R(33, 38), t + d);
      o.connect(lo);
      const s = ctx2.createBufferSource(), f = filt("lowpass", 120, 2, mid);
      s.buffer = white;
      s.loop = true;
      s.playbackRate.value = 0.35;
      s.connect(f);
      f.frequency.linearRampToValueAtTime(200 + 170 * v, t + att);
      f.frequency.linearRampToValueAtTime(90, t + d);
      const c = ctx2.createOscillator(), cg = gain(0.55, mid), f1 = R(96, 142);
      c.frequency.setValueAtTime(f1, t);
      c.frequency.linearRampToValueAtTime(f1 * R(0.72, 0.9), t + d);
      c.connect(cg);
      for (const [g, a] of [[lo, 0.17], [mid, 0.115]]) {
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(a * v * k, t + att);
        g.gain.setTargetAtTime(0, t + att, (d - att) / 3);
      }
      o.start(t);
      s.start(t, rnd2() * 3);
      c.start(t);
      for (const n of [o, s, c]) n.stop(t + d + 1.5);
    };
    const burst = (v, side, t) => {
      if (over) return;
      const k = 0.3 + 0.7 * close, to = spot(side, 0.55, 0.75);
      let a = t;
      const n = 3 + Math.floor(v * 7);
      for (let i = 0; i < n; i++) {
        const d = R(0.035, 0.1);
        slice(a, d, 0.34 * v * k * R(0.5, 1), R(240, 760), 1.6, to);
        if (rnd2() < 0.5) tone(a, d * 1.6, 0.2 * v * k, R(150, 260), R(60, 110), to);
        a += d * R(0.5, 1.7);
      }
      tone(t, 0.55, 0.24 * v * k, 92, 41, to);
      for (let i = 0; i < 4 + v * 9; i++) slice(a + R(0.1, 2.2) ** 1.3, R(0.015, 0.04), 0.045 * v * k * R(0.3, 1), R(700, 2300), 5, to);
    };
    let left = 0;
    const step2 = (run2, t) => {
      if (over) return;
      left ^= 1;
      const v = run2 ? 1.35 : 1, to = spot(left ? -0.1 : 0.1, 0.75, 0.42), l = R(0.05, 0.08);
      tone(t, 0.13, 0.085 * v * R(0.8, 1.1), R(98, 116), 56, to, 3e-3);
      slice(t + 4e-3, 0.045, 0.06 * v, R(420, 640), 1.2, to);
      slice(t + 0.018, R(0.07, 0.12), 0.034 * v * R(0.6, 1.3), R(1100, 1700), 1, to);
      slice(t + l, 0.05, 0.042 * v, R(300, 430), 1.1, to);
      if (rnd2() < 0.3) slice(t + R(0.12, 0.3), 0.025, 0.018, R(1500, 2300), 6, to);
    };
    let next2 = R(1, 3);
    return {
      near,
      step: step2,
      swell,
      burst,
      /** Throws the small events up to time `t`. Call it a little ahead of the clock. */
      until(t, from = 0) {
        if (over) return;
        next2 = Math.max(next2, from);
        while (next2 < t) {
          cluster(next2);
          const gap = 1 - close;
          next2 += rnd2() < 0.35 + close * 0.35 ? R(0.35, 1.3) : R(1 + gap, 2.6 + gap * 5);
        }
      },
      /** Crossing: the sound is cut, not raised. What is left is a hum in an empty room that goes out. */
      crash(t) {
        if (over) return;
        over = true;
        bed.gain.cancelScheduledValues(t);
        bed.gain.setValueAtTime(1, t);
        bed.gain.linearRampToValueAtTime(0, t + 0.025);
        room.gain.setValueAtTime(0.85, t);
        room.gain.linearRampToValueAtTime(0.3, t + 0.03);
        const to = spot(0, 0.8, 0.5);
        tone(t, 0.3, 0.16, 70, 34, to);
        const hum = gain(0, out2);
        hum.gain.setValueAtTime(0, t + 0.5);
        hum.gain.linearRampToValueAtTime(0.03, t + 1.6);
        hum.gain.setValueAtTime(0.03, t + 3.2);
        hum.gain.linearRampToValueAtTime(0, t + 5.4);
        for (const f of [101.7, 107.9, 163.3]) {
          const o = ctx2.createOscillator();
          o.frequency.setValueAtTime(f, t);
          o.frequency.linearRampToValueAtTime(f * 0.86, t + 5.4);
          o.connect(hum);
          o.start(t);
          o.stop(t + 5.5);
        }
        let a = t + 0.25;
        for (let i = 0; i < 11; i++) {
          slice(a, R(0.02, 0.06), 0.05 * (1 - i / 13), R(400, 1500), 5, spot(R(-0.8, 0.8), 0.7, 0.8));
          a += R(0.08, 0.7);
        }
      }
    };
  }
  function startWallSound() {
    let ctx2 = null, master = null, piece = null, file = null, muted = false, dead = false, crashed = false, close = 0, told = -1, set2 = -1, clock2 = 0, nap = 0, bye = 0;
    const wakers = ["pointerdown", "pointerup", "keydown"];
    const level2 = (v, tc) => {
      if (!ctx2 || !master) return;
      const t = ctx2.currentTime;
      set2 = v;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(v, t, tc);
    }, loud = () => muted ? 0 : volume();
    const wake = () => {
      if (dead || crashed) return;
      if (!ctx2) begin();
      void ctx2?.resume();
      if (file?.paused) void file.play().catch(() => {
      });
    };
    const begin = () => {
      try {
        ctx2 = new AudioContext();
      } catch {
        return;
      }
      master = ctx2.createGain();
      master.gain.value = 0;
      master.connect(ctx2.destination);
      if (site.wallSound) {
        file = new Audio(site.wallSound);
        file.loop = true;
        ctx2.createMediaElementSource(file).connect(master);
      } else {
        piece = composeWall(ctx2, master);
        piece.near(close, 0, 0.01);
      }
      let up = false;
      const tick = () => {
        if (!ctx2 || ctx2.state !== "running") return;
        const t = ctx2.currentTime;
        if (!up) {
          up = true;
          level2(loud(), 1.1);
        } else if (!crashed && !document.hidden && Math.abs(set2 - loud()) > 4e-3) level2(loud(), 0.1);
        if (piece && !crashed) {
          if (Math.abs(close - told) > 4e-3) {
            told = close;
            piece.near(close, t);
          }
          piece.until(t + 0.9, t + 0.1);
        }
      };
      clock2 = setInterval(tick, 250);
      ctx2.addEventListener("statechange", tick);
    };
    const hide = () => {
      clearTimeout(nap);
      if (!ctx2 || crashed) return;
      if (document.hidden) {
        level2(0, 0.12);
        file?.pause();
        nap = setTimeout(() => void ctx2?.suspend(), 500);
      } else {
        void ctx2.resume().then(() => level2(loud(), 0.5));
        if (file) void file.play().catch(() => {
        });
      }
    };
    const close_ = () => {
      if (dead) return;
      dead = true;
      clearInterval(clock2);
      clearTimeout(nap);
      clearTimeout(bye);
      wakers.forEach((n) => removeEventListener(n, wake));
      document.removeEventListener("visibilitychange", hide);
      level2(0, 0.09);
      file?.pause();
      const c = ctx2;
      if (c) setTimeout(() => void c.close(), 450);
    };
    wakers.forEach((n) => addEventListener(n, wake));
    document.addEventListener("visibilitychange", hide);
    if (navigator.userActivation?.hasBeenActive) wake();
    const live = () => !crashed && !dead && ctx2?.state === "running" ? ctx2.currentTime + 0.01 : 0;
    return {
      near(v) {
        close = v;
      },
      step(run2) {
        const t = live();
        if (t) piece?.step(run2, t);
      },
      burst(v, p) {
        const t = live();
        if (t) piece?.burst(v, p, t);
      },
      swell(v, p) {
        const t = live();
        if (t) piece?.swell(v, p, t);
      },
      crash() {
        const t = live();
        crashed = true;
        if (t) piece?.crash(t);
        file?.pause();
        bye = setTimeout(close_, 6e3);
      },
      mute(m) {
        muted = m;
        level2(loud(), 0.05);
      },
      stop: close_
    };
  }
  if (typeof location !== "undefined" && /^(localhost|127\.)/.test(location.hostname)) window.__composeWall = composeWall;

  // src/routes/NotFound.tsx
  var KEYS = { KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", ShiftLeft: "run", ShiftRight: "run" };
  var PAD = [["up", "Walk forward", "M12 5l8 12H4z"], ["left", "Walk left", "M5 12l12-8v16z"], ["down", "Walk back", "M12 19L4 7h16z"], ["right", "Walk right", "M19 12L7 20V4z"]];
  function NotFound() {
    let c, layer, scene, sound, stop;
    const [state, setState] = createSignal("wall");
    const [moved, setMoved] = createSignal(false);
    const [broken, setBroken] = createSignal(false);
    const [mute, setMute] = createSignal(store.get("wall-mute") === "1");
    let now2 = "wall";
    const to = (s) => {
      now2 = s;
      setState(s);
      scene?.rest(s === "dead");
    };
    const listen = () => {
      sound?.stop();
      sound = startWallSound();
      if (mute())
        sound.mute(true);
    };
    const cross3 = () => {
      to("dying");
      sound?.crash();
      if (reducedMotion()) {
        to("dead");
        return;
      }
      stop = playDeath(layer, () => {
        stop = void 0;
        to("dead");
      });
    };
    onSettled(() => {
      pause();
      listen();
      try {
        scene = mountWall(c, { near: (v) => sound?.near(v), step: (r) => sound?.step(r), burst: (v, p) => sound?.burst(v, p), swell: (v, p) => sound?.swell(v, p), moved: () => setMoved(true), cross: cross3, lost: () => setBroken(true) });
      } catch {
        setBroken(true);
      }
      const key = (e) => {
        const d = KEYS[e.code];
        if (!d)
          return;
        if (e.type === "keyup") {
          scene?.walk(d, false);
          return;
        }
        if (now2 !== "wall" || e.ctrlKey || e.metaKey || e.altKey || document.documentElement.classList.contains("menu-open"))
          return;
        if (d !== "run")
          e.preventDefault();
        scene?.walk(d, true);
      };
      const drop = () => {
        for (const d of Object.values(KEYS))
          scene?.walk(d, false);
      };
      addEventListener("keydown", key);
      addEventListener("keyup", key);
      addEventListener("blur", drop);
      return () => {
        removeEventListener("keydown", key);
        removeEventListener("keyup", key);
        removeEventListener("blur", drop);
        stop?.();
        scene?.destroy();
        sound?.stop();
      };
    });
    const again = () => {
      scene?.reset();
      listen();
      setMoved(false);
      to("wall");
    };
    return h("section", { get class() {
      return ["wall relative h-svh min-h-[480px] overflow-hidden bg-black text-white", state()];
    } }, h("h1", { class: "sr-only" }, "You cannot go past this"), h("canvas", { ref: (e) => {
      c = e;
    }, class: "absolute inset-0 size-full", role: "img", get "aria-label"() {
      return `You stand on a wet floor in front of a dark wall of broken red blocks that has no top and no ends. ${coarse() ? "Hold the arrow buttons to walk, drag to look around." : "Walk with W, A, S and D, turn with the mouse."}`;
    } }), createComponent(Show, { get when() {
      return broken();
    }, get children() {
      return h("div", { class: "grave" }, h("p", { class: "display" }, "The wall is dark"), h("p", { class: "mt-4 max-w-md text-lg" }, "This page needs WebGL 2, and this browser is not giving it any. Nothing else on the site is affected."), h("div", { class: "mt-8" }, createComponent(Btn, { kind: "static", onPress: () => go("me"), get children() {
        return "Go home";
      } })));
    } }), createComponent(Show, { get when() {
      return state() === "wall" && !broken();
    }, get children() {
      return [h("p", { get class() {
        return ["wasd", { gone: moved() }];
      } }, h("span", {}, () => coarse() ? "Hold an arrow to walk, drag to look" : [h("kbd", {}, "W"), h("kbd", {}, "A"), h("kbd", {}, "S"), h("kbd", {}, "D"), " to walk, mouse to look"])), h("button", { type: "button", class: "wall-mute", onClick: () => {
        const m = !mute();
        setMute(m);
        sound?.mute(m);
        store.set("wall-mute", m ? "1" : "0");
      } }, () => mute() ? "Sound off" : "Sound on"), createComponent(Show, { get when() {
        return coarse();
      }, get children() {
        return h("div", { class: "pad" }, () => PAD.map(([d, label, path]) => h("button", { type: "button", class: `pad-${d}`, "aria-label": label, onPointerDown: () => scene?.walk(d, true), onPointerUp: () => scene?.walk(d, false), onPointerLeave: () => scene?.walk(d, false), onPointerCancel: () => scene?.walk(d, false) }, h("svg", { viewBox: "0 0 24 24", class: "size-7", "aria-hidden": "true" }, h("path", { fill: "currentColor", d: path })))));
      } })];
    } }), h("canvas", { ref: (e) => {
      layer = e;
    }, class: "pointer-events-none fixed inset-0 z-[60] size-full", "aria-hidden": "true" }), createComponent(Show, { get when() {
      return state() === "dying";
    }, get children() {
      return h("button", { type: "button", class: "skip", onClick: () => stop?.() }, "Skip");
    } }), createComponent(Show, { get when() {
      return state() === "dead";
    }, get children() {
      return h("div", { class: "grave", role: "alert" }, h("p", { class: "display" }, "You went past it"), h("p", { class: "mt-4 max-w-md text-lg" }, "Signal lost at ", () => (/* @__PURE__ */ new Date()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), ". Your browser is fine. That was the page, not you."), h("div", { class: "mt-8 flex flex-wrap gap-3" }, createComponent(Btn, { kind: "static", onPress: () => go("me"), get children() {
        return "Wake up";
      } }), createComponent(Btn, { kind: "hairline", onPress: again, get children() {
        return "Walk in again";
      } })));
    } }));
  }

  // src/prototype1/wall.ts
  var NOISE = `float h(float n){return fract(sin(n*91.345)*47453.5453);}float h2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
vec3 tone(float k){vec3 a=vec3(1.,.04,.09),b=vec3(1.,.07,.50),c=vec3(.42,.16,1.);return k<.55?mix(a,b,smoothstep(.2,.55,k)):mix(b,c,smoothstep(.55,.95,k));}`;
  var COUNT = 18;
  var WY = 7.2;
  var WARP = "float warp(float s){return s*6.5+s*s*s*15.5;}";
  var HF = `${WARP}uniform vec4 uA[${COUNT}],uB[${COUNT}];uniform vec2 uR;uniform float uX,uT,uNear;uniform sampler2D uS;out vec4 o;${NOISE}
void main(){vec2 uv=gl_FragCoord.xy/uR,p=vec2(uX+warp(uv.x*2.-1.),uv.y*${WY.toFixed(1)});float H=0.,M=0.;
for(int i=0;i<${COUNT};i++){vec4 a=uA[i],b=uB[i];if(a.w<.004)continue;vec2 q=p-a.xy;float tr=a.w*(.012+.030*uNear);q+=tr*vec2(sin(uT*47.+float(i)*3.),sin(uT*53.+float(i)*5.));float c=cos(b.z),s=sin(b.z);q=vec2(c*q.x+s*q.y,-s*q.x+c*q.y)/a.z;float r=dot(q,q);if(r>5.)continue;q.x*=b.y;float lobe=exp(-r*(b.x>1.5?3.4:2.0));float re=0.;if(abs(q.x)<.99&&abs(q.y)<.99){vec2 t=vec2((q.x*.5+.5),((q.y*.5+.5)+b.x)/3.);re=texture(uS,t).r*smoothstep(.99,.72,max(abs(q.x),abs(q.y)));}
float push=a.w*lobe*(b.x>1.5?.50:.36)+re*b.w*min(1.,a.w*4.+.10);H=max(H,push)+min(H,push)*.22;M=max(M,re*smoothstep(0.,.18,a.w));}
/* the whole skin breathes and shivers */
H+=.05*n2(p*1.3+vec2(uT*.4,-uT*.7))+(.010+.030*uNear)*(1.-.7*smoothstep(.02,.3,M))*(n2(vec2(p.x*7.,p.y*3.-uT*9.))-.5)+(.004+.010*uNear)*sin(p.y*46.+uT*61.+p.x*13.)*(1.-.92*smoothstep(.02,.3,M));H*=smoothstep(0.,.35,p.y);o=vec4(max(H,0.),M,0.,1.);}`;
  var WV = `${WARP}uniform sampler2D uH;uniform mat4 uVP;uniform float uX,uFlip;uniform ivec2 uG;out vec3 vP;out vec2 vUV;void main(){int c=gl_VertexID%6,q=gl_VertexID/6;ivec2 k=ivec2(q%uG.x,q/uG.x)+ivec2(c==1||c==2||c==4?1:0,c==2||c==4||c==5?1:0);if(c==3)k=ivec2(q%uG.x,q/uG.x);vUV=vec2(k)/vec2(uG);float e=textureLod(uH,vUV,0.).r;vP=vec3(uX+warp(vUV.x*2.-1.),vUV.y*${WY.toFixed(1)},-e);gl_Position=uVP*vec4(vP.x,vP.y*uFlip,vP.z,1.);}`;
  var WF = `in vec3 vP;in vec2 vUV;uniform sampler2D uH;uniform vec3 uCam;uniform float uT,uNear,uFlip,uDim,uPx;out vec4 o;${NOISE}
void main(){vec2 d=vec2(1./2048.,1./640.)*1.2;float e=texture(uH,vUV).r,m=texture(uH,vUV).g;float dx=(texture(uH,vUV+vec2(d.x,0.)).r-texture(uH,vUV-vec2(d.x,0.)).r)/(2.*d.x*2.*(6.5+46.5*(vUV.x*2.-1.)*(vUV.x*2.-1.))),dy=(texture(uH,vUV+vec2(0.,d.y)).r-texture(uH,vUV-vec2(0.,d.y)).r)/(2.*d.y*${WY.toFixed(1)});vec3 N=normalize(vec3(dx,dy,-1.));vec3 V=normalize(vec3(uCam.x,uCam.y*uFlip,uCam.z)-vP);float dist=length(uCam-vP);
vec2 w=vP.xy/1.55;w.x+=.02*sin(w.y*1.7+uT*.6);vec3 c=vec3(0.);float zone=n2(vec2(vP.x*.27+uT*.03,vP.y*.24-uT*.06));float live=smoothstep(.03,.35,e);zone=clamp(zone+live*.10,0.,1.);
for(int l=0;l<2;l++){float f=l==0?17.:43.;float x=w.x*f+float(l)*9.3,i=floor(x),u=abs(fract(x)-.5),r=h(i+float(l)*77.);float fall=fract(w.y*.16*(.6+r)+uT*(.06+.17*r)*(1.+uNear*2.5+live*2.)+r*7.);float body=.22+.78*pow(fall,2.2);float seg=step(.13,h2(vec2(i,floor(w.y*(4.+r*9.)+uT*(1.+3.*r)))));float wd=l==0?.125:.10,aa=fwidth(x);float ln=smoothstep(wd+aa,wd*.3,u)/(1.+max(0.,aa-.5)*1.5);float on=step(l==0?.10:.30,h(i*3.7+float(l)));float b=ln*on*body*mix(.40,1.,seg)*(.50+3.4*zone*zone);c+=tone(clamp(zone*.95+r*.22-.05,0.,1.))*b*(l==0?1.:.50);c+=vec3(1.,.85,.95)*pow(ln*on,5.)*body*(.08+.9*live*m)*zone;}
/* form: grazing light rakes across whatever is pressing out */
vec3 L=normalize(vec3(.75,.55,-.42)),L2=normalize(vec3(-.8,-.25,-.35));float g=max(dot(N,L)-dot(vec3(0,0,-1),L),0.)*1.35,g2=max(dot(N,L2)-dot(vec3(0,0,-1),L2),0.)*1.2;float fr=pow(1.-clamp(dot(N,V),0.,1.),2.2);vec3 t=tone(zone);float ed=clamp(abs(dx)+abs(dy),0.,2.5);
float sd=clamp(1.-(max(-dot(N,L)+dot(vec3(0,0,-1),L),0.))*2.2,.06,1.);float av=smoothstep(.10,.55,m);float nv=clamp(dot(N,V),0.,1.);float cav=mix(1.,smoothstep(.25,.95,nv),.65*av);c=mix(c,(c*(.70+g*4.2+g2*1.8)+t*(.05+g*1.15+g2*.50)+mix(t,vec3(1.,.72,.88),.5)*fr*.60)*sd*cav,live);vec3 HV=normalize(L+V);c+=live*av*mix(t,vec3(1.,.82,.92),.55)*pow(max(dot(N,HV),0.),26.)*1.5;
c*=smoothstep(${WY.toFixed(1)},4.2,vP.y)*exp(-dist*.035);c+=vec3(1.,.10,.42)*exp(-vP.y*8.)*.40*exp(-dist*.04);float ex=smoothstep(.5,.36,abs(vUV.x-.5));c*=ex*uDim;c=c/(1.+c*.35);o=vec4(pow(max(c,0.),vec3(.80))+(h2(gl_FragCoord.xy+fract(uT))-.5)*.02,1.);}`;
  var GV2 = "uniform mat4 uVP;uniform vec2 uC;out vec3 vP;void main(){vec2 q=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1.,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.);vP=vec3(uC.x+q.x*30.,0.,q.y>0.?.6:-34.);gl_Position=uVP*vec4(vP,1.);}";
  var GF2 = `in vec3 vP;uniform float uT,uNear;uniform vec3 uCam,uPos;uniform vec4 uSt[4];uniform mat4 uL;uniform highp sampler2DShadow uSh;out vec4 o;${NOISE}
void main(){float z=max(-vP.z,0.);vec2 q=vP.xz*8.2;vec2 i=floor(q),u=fract(q)-.5;float r=h2(i),aa=max(fwidth(q.x),fwidth(q.y)),sz=.11+.11*r;float dt=smoothstep(sz+aa*.8,sz*.5,length(u));float zone=n2(vec2(vP.x*.27+uT*.03,-.4+vP.z*.05));float tw=.4+.6*step(.3,h2(i+floor(uT*(1.+r*3.))));float near=exp(-z*.20);float wv=0.;for(int k=0;k<4;k++){float a=uSt[k].z,d=length(vP.xz-uSt[k].xy)-a*2.6;wv+=exp(-d*d*16.)*exp(-a*1.9)*step(a,3.);}
vec4 s=uL*vec4(vP,1.);float sh=1.;if(abs(s.x)<1.&&abs(s.y)<1.){sh=0.;for(int k=0;k<9;k++)sh+=texture(uSh,vec3(s.xy*.5+.5+vec2(k%3-1,k/3-1)*2.6/1024.,s.z*.5+.498));sh/=9.;}
vec3 c=tone(clamp(zone*.95+r*.2-.05,0.,1.))*dt*tw*step(.18,r)*(.10+1.7*near+wv*2.6)/(1.+aa*2.4);c+=tone(zone*.8)*(.030+.20*near*(1.+uNear))*(.5+.5*sh);c*=mix(.16,1.,sh);float d=length(uCam-vP);c*=exp(-d*.045);float a=mix(.74,.42,pow(1.-clamp(uCam.y/d,0.,1.),4.));c=c/(1.+c*.35);o=vec4(pow(max(c,0.),vec3(.80)),a);}`;
  var FULLV = "void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0.,1.);}";
  var rot = (ax, a) => {
    const c = Math.cos(a), s = Math.sin(a), m = ident2(), [i, j] = [[1, 2], [2, 0], [0, 1]][ax];
    m[i * 5] = c;
    m[j * 5] = c;
    m[i * 4 + j] = s;
    m[j * 4 + i] = -s;
    return m;
  };
  var tr2 = (x, y, z) => {
    const m = ident2();
    m[12] = x;
    m[13] = y;
    m[14] = z;
    return m;
  };
  var chain2 = (...m) => m.reduce(mul);
  var at2 = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
  var nrm2 = (a) => {
    const l = Math.hypot(...a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  var cross2 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  async function mountWall2(canvas2, urls, on) {
    const gl = canvas2.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL is off in this browser");
    const float = gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float");
    const [model, raw] = await Promise.all([loadModel2(urls.walker, 19e5, on.progress), fetch(urls.shapes).then((r) => r.json())]);
    const st = createStage2(gl, model, 1024);
    const hp = program(gl, FULLV, HF), wp = program(gl, WV, WF), gp = program(gl, GV2, GF2), empty = gl.createVertexArray();
    const tex = (w2, h3, inner, fmt, type, data) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, inner, w2, h3, 0, fmt, type, data);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    };
    const shapes = tex(224, 672, gl.R8, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(atob(raw[0]), (c) => c.charCodeAt(0)));
    const HW = 2048, HH = 640, height = tex(HW, HH, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, null), hfb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, hfb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, height, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const held = /* @__PURE__ */ new Set(), still = reducedMotion(), touch = coarse();
    let dragX = 0, dragY = 0;
    const START2 = -10.5;
    let x = 0, z = START2, vx = 0, vz = 0, face2 = 0, ph = 0, amp = 0, yaw = 0.12, pitch = 0.05, crossed = false, w = 1, h2 = 1, dpr = 1, scale = 1, slow = 0, si = 0, foot = -1, first2 = true, spawn = 0, crossT = 0, shake = 0;
    const steps = Array.from({ length: 4 }, () => [0, 0, 9, 0]);
    let beings = [];
    const size = () => {
      dpr = Math.min(1.5, devicePixelRatio || 1) * scale;
      canvas2.width = Math.round(w * dpr);
      canvas2.height = Math.round(h2 * dpr);
    };
    const unfit = fit(canvas2, 1.5, (a, b) => {
      w = a;
      h2 = b;
      size();
    });
    const add = (b) => {
      if (beings.length >= COUNT) beings.splice(beings.findIndex((q) => q.t > q.out + q.hold) || 0, 1);
      beings.push({ mir: Math.random() < 0.5 ? -1 : 1, turn: (Math.random() - 0.5) * 0.5, relief: b.kind === 2 ? 0.46 * b.size : 0.5 * b.size, t: 0, out: 0.5 + Math.random() * 0.9, hold: 1.2 + Math.random() * 2.6, back: 0.35 + Math.random() * 0.5, ...b });
    };
    const birth = (near) => {
      const q = Math.random(), sx = x + (Math.random() - 0.5) * (9 - near * 5.5), gap = Math.max(0.25, -z);
      if (q < 0.2) {
        const s = 1.4 + Math.random() * 0.8;
        add({ kind: Math.random() < 0.6 ? 0 : 1, x: sx * 1 + (sx > x ? 1.2 : -1.2) * (1 - near), y: 1.7 + s * 0.55 + Math.random(), size: s, reach: 0.42 + near * 0.45, turn: (Math.random() - 0.5) * 0.35, out: 1.6, hold: 2.6 });
        on.lunge(0.7 + near * 0.3);
      } else if (q < 0.62) {
        const y = 1.15 + Math.random() * 1.2, r = Math.min(gap * 0.75, 0.34 + near * 0.75), hold = 1.6 + Math.random() * 2.4, d = 0.66 + Math.random() * 0.2;
        add({ kind: Math.random() < 0.7 ? 0 : 1, x: sx, y, size: 0.62, reach: r * 0.75, hold, turn: (Math.random() - 0.5) * 0.6 });
        for (const s of [-1, 1]) add({ kind: 2, x: sx + s * d, y: y - 0.1 + (Math.random() - 0.3) * 0.5, size: 0.46, mir: -s, turn: -s * (0.1 + Math.random() * 0.4), reach: r, hold, out: 0.5 + Math.random() * 0.4 });
        on.lunge(0.4 + near * 0.6);
      } else add({ kind: 2, x: sx, y: 0.7 + Math.random() * 1.9, size: 0.42 + Math.random() * 0.16, reach: Math.min(gap * 0.85, 0.36 + near * (0.7 + Math.random() * 0.5)), turn: (Math.random() - 0.5) * 1.3 });
    };
    const stir = (dt, near) => {
      spawn -= dt;
      if (spawn < 0 && !(still && beings.length > 5)) {
        spawn = (1.15 - near * 0.85) * (0.5 + Math.random());
        birth(near);
        if (near > 0.72) add({ kind: 2, x: x + (Math.random() - 0.5) * 1.5, y: 0.7 + Math.random() * 1.2, size: 0.44, reach: Math.max(0.3, -z + 0.05), out: 0.3, hold: 1.4 });
      }
      beings.forEach((b) => {
        b.t += still ? dt * 0.3 : dt;
      });
      beings = beings.filter((b) => b.t < b.out + b.hold + b.back);
    };
    const frame = (t, dt) => {
      const near = clamp(1 + (z + 0.3) / 6) ** 1.5, run2 = held.has("run") ? 1.9 : 1, drag2 = 1 - 0.5 * clamp(1 + (z + 0.4) / 2.2);
      let ix = (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0), iz = (held.has("up") ? 1 : 0) - (held.has("down") ? 1 : 0);
      const l = Math.hypot(ix, iz) || 1;
      ix /= l;
      iz /= l;
      const live = pointer.moved > 0 && !touch, px = touch ? dragX : live ? clamp(pointer.x / innerWidth - 0.5, -0.5, 0.5) : 0.04 * Math.sin(t * 0.3), py = touch ? dragY : live ? clamp(pointer.y / innerHeight - 0.5, -0.5, 0.5) : 0;
      yaw = damp(yaw, -px * 2.1 + 0.1, 4.5, dt);
      pitch = damp(pitch, 0.05 + py * 0.55, 4.5, dt);
      const fx = Math.sin(yaw), fz = Math.cos(yaw), rx2 = -fz, rz2 = fx;
      let gx = (fx * iz + rx2 * ix) * 1.7 * run2, gz = (fz * iz + rz2 * ix) * 1.7 * run2;
      if (gz > 0) gz *= drag2;
      if (crossed) {
        gx = 0;
        gz = 0.5;
        crossT += dt;
      }
      vx = damp(vx, gx, 7, dt);
      vz = damp(vz, gz, 7, dt);
      x = clamp(x + vx * dt, -60, 60);
      z = clamp(z + vz * dt, -15, 1.4);
      const sp = Math.hypot(vx, vz);
      if (sp > 0.15) {
        let d = Math.atan2(vx, vz) - face2;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        face2 += d * Math.min(1, dt * 9);
      }
      amp = damp(amp, clamp(sp / 1.4), 8, dt);
      const S = 0.98 + 0.34 * clamp((sp - 1.2) / 2);
      ph = (ph + (sp > 0.05 ? dt * sp / S : 0)) % 1;
      if (sp > 0.3 && first2) {
        first2 = false;
        on.moved();
      }
      const ft = ph < 0.5 ? 0 : 1;
      if (ft !== foot && sp > 0.3) {
        foot = ft;
        steps[si] = [x, z, 0, 0];
        si = (si + 1) % 4;
        on.step();
      }
      steps.forEach((s) => {
        s[2] += dt;
      });
      on.near(near);
      if (z > -0.3 && !crossed) {
        crossed = true;
        on.cross();
      }
      stir(dt, near);
      const A = new Float32Array(COUNT * 4), B = new Float32Array(COUNT * 4);
      beings.forEach((b, i) => {
        const o = clamp(b.t / b.out), e = 1 - (1 - o) ** 3, k = 1 - clamp((b.t - b.out - b.hold) / b.back) ** 2, strain = 1 + 0.1 * Math.sin(b.t * 5.1 + i) + (still ? 0 : 0.05 * Math.sin(b.t * 31));
        A.set([b.x, b.y, b.size, Math.max(0, b.reach * e * k * strain)], i * 4);
        B.set([b.kind, b.mir, b.turn + 0.06 * Math.sin(b.t * 2.3 + i), b.relief], i * 4);
      });
      const bob = amp * 0.018 * Math.cos(ph * Math.PI * 4), hy = 0.925 - amp * 0.028 + bob + 3e-3 * Math.sin(t * 1.7), shiver = still ? 0 : near * 4e-3 * Math.sin(t * 41), root = chain2(tr2(x + shiver, hy, z), rot(1, face2));
      const list2 = [];
      const sw = Math.sin(ph * Math.PI * 2);
      list2.push(["hips", chain2(root, rot(1, 0.1 * sw * amp))]);
      const torso = chain2(root, tr2(0, 0, 0), rot(1, -0.13 * sw * amp), rot(0, 0.05 * amp + 0.05 * (run2 - 1) * amp - 0.08 * near * (1 - amp)));
      list2.push(["torso", torso]);
      let look0 = yaw - face2;
      look0 = clamp(Math.atan2(Math.sin(look0), Math.cos(look0)), -0.9, 0.9);
      const hs = ident2();
      hs[0] = hs[5] = hs[10] = 0.118;
      list2.push(["head", chain2(torso, tr2(0, 0.672, 0.028), rot(1, 0.6 * look0 + 0.1 * sw * amp), rot(0, -0.1 - near * 0.18), hs)]);
      for (const sd of [-1, 1]) {
        const p = (ph + (sd > 0 ? 0.5 : 0)) % 1, stance = p < 0.6, q = stance ? p / 0.6 : (p - 0.6) / 0.4, sz = stance ? 0.3 - 0.6 * q : -0.3 + 0.6 * (q * q * (3 - 2 * q)), lift = stance ? Math.max(0, q - 0.72) * 0.2 : Math.sin(q * Math.PI) * 0.12 + 0.05 * (1 - q);
        const zf = sz * S * amp, yf = 0.098 + lift * amp, pit = (stance ? q < 0.18 ? -0.35 * (1 - q / 0.18) : Math.max(0, q - 0.7) * 1.9 : 0.57 * (1 - q) - 0.35 * q) * amp;
        const H = at2(root, [sd * 0.088, -0.065, 0]), F = at2(chain2(tr2(x, 0, z), rot(1, face2)), [sd * (0.105 - 0.03 * amp), yf, zf]), d = [F[0] - H[0], F[1] - H[1], F[2] - H[2]], D = Math.min(Math.hypot(...d), 0.835), n = nrm2(d), hh = Math.sqrt(Math.max(2e-4, 0.42 * 0.42 - D * D / 4)), fw = [Math.sin(face2), 0, Math.cos(face2)], dp = fw[0] * n[0] + fw[2] * n[2], pole = nrm2([fw[0] - n[0] * dp, -n[1] * dp, fw[2] - n[2] * dp]);
        const K = [H[0] + n[0] * D / 2 + pole[0] * hh, H[1] + n[1] * D / 2 + pole[1] * hh, H[2] + n[2] * D / 2 + pole[2] * hh], E = [H[0] + n[0] * D, H[1] + n[1] * D, H[2] + n[2] * D], nm = sd < 0 ? "sleeve_legL" : "sleeve_legR";
        st.sleeves[nm] = { s: H, e: K, w: E };
        list2.push([nm, ident2()], ["boot", chain2(tr2(...E), rot(1, face2 + sd * -0.1), rot(0, pit))]);
        const ap = Math.sin((ph + (sd > 0 ? 0 : 0.5)) * Math.PI * 2), guard = clamp((near - 0.45) * 2.2) * (sd > 0 ? 1 : 0.55), th = (ap * 0.46 * amp + 0.04) * (1 - guard) + guard * 1.15, bend = (0.22 + 0.35 * amp + 0.7 * (run2 - 1) * amp) * (1 - guard) + guard * 0.95, sh = [sd * 0.176, 0.412, -8e-3], el3 = [sh[0] + sd * (0.055 - 0.02 * guard), sh[1] - 0.275 * Math.cos(th), sh[2] + 0.275 * Math.sin(th)], wr = [el3[0] - sd * (0.035 + 0.07 * guard), el3[1] - 0.25 * Math.cos(th + bend), el3[2] + 0.25 * Math.sin(th + bend)];
        const s0 = at2(torso, sh), e0 = at2(torso, el3), w0 = at2(torso, wr), am = sd < 0 ? "sleeve_L" : "sleeve_R";
        st.sleeves[am] = { s: s0, e: e0, w: w0 };
        list2.push([am, ident2()]);
        const dn = nrm2([e0[0] - w0[0], e0[1] - w0[1], e0[2] - w0[2]]), zz = nrm2(cross2([torso[0], torso[1], torso[2]], dn)), xx = cross2(dn, zz), m = ident2();
        m.set([xx[0] * sd, xx[1] * sd, xx[2] * sd, 0, dn[0], dn[1], dn[2], 0, zz[0], zz[1], zz[2], 0, w0[0], w0[1], w0[2], 1]);
        list2.push(["hand", m]);
      }
      shake = still ? 0 : near * near * 0.012 + (crossed ? 0.03 : 0);
      const T2 = [x + rx2 * 0.42 + shake * Math.sin(t * 37), 1.18 + shake * Math.sin(t * 43), z + rz2 * 0.42], tall = w / h2 < 0.8;
      let dist = (tall ? 3.7 : 3.15) - near * 0.4;
      const cp = Math.cos(pitch), sp2 = Math.sin(pitch);
      const ez = T2[2] - fz * cp * dist;
      if (ez > -0.55) dist = Math.max(0.6, dist * 0.98);
      const eye = [T2[0] - fx * cp * dist, Math.max(0.35, T2[1] + sp2 * dist), Math.min(ez, -0.9)];
      const P = persp(tall ? 0.95 : 0.86 + near * 0.1, w / h2, 0.05, 60), VP = mul(P, look(eye, T2));
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(empty);
      if (float) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, hfb);
        gl.viewport(0, 0, HW, HH);
        gl.useProgram(hp.p);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, shapes);
        gl.uniform1i(hp.u("uS"), 0);
        gl.uniform4fv(hp.u("uA[0]"), A);
        gl.uniform4fv(hp.u("uB[0]"), B);
        gl.uniform2f(hp.u("uR"), HW, HH);
        gl.uniform1f(hp.u("uX"), x);
        gl.uniform1f(hp.u("uT"), still ? 3 : t % 600);
        gl.uniform1f(hp.u("uNear"), near);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      gl.enable(gl.DEPTH_TEST);
      const L = mul(ortho(1.7, 0.5, 8), look([x + 0.5, 3, z + 3], [x, 0.7, z - 0.4]));
      st.state.t = t;
      st.shadow(L, list2);
      gl.viewport(0, 0, canvas2.width, canvas2.height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const wall2 = (flip2, dim) => {
        const GX = flip2 > 0 ? 840 : 420, GY = flip2 > 0 ? 200 : 100;
        const { u } = wp;
        gl.useProgram(wp.p);
        gl.bindVertexArray(empty);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, height);
        gl.uniform1i(u("uH"), 0);
        gl.uniformMatrix4fv(u("uVP"), false, VP);
        gl.uniform1f(u("uX"), x);
        gl.uniform1f(u("uFlip"), flip2);
        gl.uniform1f(u("uDim"), dim);
        gl.uniform2i(u("uG"), GX, GY);
        gl.uniform3fv(u("uCam"), eye);
        gl.uniform1f(u("uT"), still ? 3 : t % 600);
        gl.uniform1f(u("uNear"), near);
        gl.drawArrays(gl.TRIANGLES, 0, GX * GY * 6);
      };
      wall2(-1, 0.55);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      {
        const { u } = gp;
        gl.useProgram(gp.p);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, st.shadowTex);
        gl.uniform1i(u("uSh"), 0);
        gl.uniformMatrix4fv(u("uVP"), false, VP);
        gl.uniformMatrix4fv(u("uL"), false, L);
        gl.uniform2f(u("uC"), x, z);
        gl.uniform3fv(u("uCam"), eye);
        gl.uniform3f(u("uPos"), x, 0, z);
        gl.uniform1f(u("uT"), t % 600);
        gl.uniform1f(u("uNear"), near);
        gl.uniform4fv(u("uSt[0]"), steps.flat());
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.disable(gl.BLEND);
      }
      wall2(1, 1);
      const g = 0.75 + near * 3.2, pulse = still ? 1 : 0.9 + 0.1 * Math.sin(t * 9);
      const light2 = { key: [0.5, 1.3, 2.7], keyC: [2.7 * g * pulse, 0.32 * g, 0.85 * g], rimA: [2.6, 0.5, 1.2], rimAC: [1.25 * g, 0.1 * g, 0.85 * g], rimB: [-1.4, 2.2, -2.2], rimBC: [0.62, 0.7, 0.95], lo: [0.05, 0.012, 0.03], hi: [0.16, 0.1, 0.2], soft: [1.4, 0.4, 0.8], glow: [0.7, 1, 0.1] };
      st.draw({ VP, L, cam: eye, light: light2, list: list2, w, h: h2, dpr });
      if (dt > 0.034) {
        if (++slow > 45 && scale > 0.5) {
          scale *= 0.8;
          slow = 0;
          size();
        }
      } else slow = Math.max(0, slow - 0.5);
    };
    const drag = (e) => {
      if (!touch || !(e.buttons & 1)) return;
      dragX = clamp(dragX - e.movementX / innerWidth, -0.5, 0.5);
      dragY = clamp(dragY - e.movementY / innerHeight * 0.7, -0.3, 0.4);
    };
    canvas2.addEventListener("pointermove", drag);
    const stop = loop(canvas2, frame);
    on.progress(1);
    if (/^(localhost|127\.)/.test(location.hostname)) window.__wall = (to, s) => {
      z = to;
      const n = clamp(1 + (z + 0.3) / 6) ** 1.5;
      for (let i = 0; i < s * 20; i++) stir(0.05, n);
    };
    return { walk(d, v) {
      if (v) held.add(d);
      else held.delete(d);
    }, reset() {
      z = START2;
      vx = vz = 0;
      face2 = 0;
      crossed = false;
      crossT = 0;
      beings = [];
      held.clear();
    }, destroy() {
      unfit();
      stop();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    } };
  }

  // src/prototype1/death.ts
  var LOG2 = ["Boundary crossed", "Something on the other side looked up", "Trace: complete", "Motor control: lost", "Vision: 61%", "Vision: 12%", "Memory: unmounting", "Heart rate: 188", "Heart rate: 41", "Heart rate: 0"];
  function playDeath2(canvas2, done) {
    const g = canvas2.getContext("2d"), w = innerWidth, h2 = innerHeight, d = Math.min(1.5, devicePixelRatio || 1);
    canvas2.width = w * d;
    canvas2.height = h2 * d;
    const MS = 5200;
    let start = 0, raf = 0, over = false;
    const R = Array.from({ length: 400 }, Math.random), font = (s, m = false) => m ? `500 ${s}px "Martian Mono", monospace` : `900 expanded ${s}px Anybody, "Archivo Black", sans-serif`;
    const end = () => {
      if (over) return;
      over = true;
      cancelAnimationFrame(raf);
      clearTimeout(guard);
      removeEventListener("keydown", key);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas2.width, canvas2.height);
      done();
    };
    const key = (e) => {
      if (e.key === "Escape") end();
    };
    addEventListener("keydown", key);
    const guard = setTimeout(end, MS + 1500);
    const tick = (now2) => {
      start ||= now2;
      const t = (now2 - start) / MS;
      if (t >= 1) {
        end();
        return;
      }
      g.setTransform(d, 0, 0, d, 0, 0);
      g.clearRect(0, 0, w, h2);
      const s = Math.max(22, w / 34), cols = Math.ceil(w / s), rows = Math.ceil(h2 / s);
      const eat = clamp(t / 0.5) ** 1.5;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const r = R[(x * 31 + y * 17) % 400], e = Math.max(Math.abs(x / cols - 0.5), Math.abs(y / rows - 0.5)) * 2;
        if (1 - e + (r - 0.5) * 0.7 < eat * 1.55) {
          const q = R[(x * 7 + y * 3 + Math.floor(t * 14)) % 400];
          g.fillStyle = q > 0.965 && t < 0.62 ? "#FF1F2D" : q > 0.94 && t < 0.62 ? "#7d0b13" : "#000";
          g.fillRect(x * s, y * s, s + 1, s + 1);
        }
      }
      if (t < 0.62) for (let i = 0; i < 9; i++) {
        const f = Math.floor(t * 14), y = R[(i * 13 + f) % 400] * h2, hh = 3 + R[(i * 5 + f) % 400] * h2 * 0.035, x = (R[(i + f * 3) % 400] - 0.3) * w;
        g.globalCompositeOperation = "screen";
        g.fillStyle = i % 2 ? "#b0101c" : "#0a6d7d";
        g.fillRect(x, y, w * 0.6, hh);
        g.fillRect(x + 14, y + hh * 0.5, w * 0.5, hh * 0.6);
        g.globalCompositeOperation = "source-over";
      }
      const n = Math.min(LOG2.length, Math.floor(t * 15));
      g.font = font(clamp(w / 80, 13, 18), true);
      g.textAlign = "left";
      const lh = clamp(w / 44, 22, 30);
      if (t < 0.72) for (let i = 0; i < n; i++) {
        const y = h2 * 0.14 + i * lh;
        g.fillStyle = "#000";
        g.fillRect(w * 0.06 - 8, y - lh * 0.7, g.measureText(LOG2[i]).width + 16, lh);
        g.fillStyle = i === n - 1 ? "#fff" : "#FF1F2D";
        g.fillText(LOG2[i], w * 0.06, y);
      }
      if (t > 0.14 && t < 0.66) {
        const z = Math.min(w * 0.13, 190), j = (1 - clamp((t - 0.14) / 0.2)) * 60 + 7;
        g.font = font(z);
        g.textAlign = "center";
        const T2 = t < 0.42 ? "GO BACK" : "FLATLINE";
        const f = Math.floor(t * 14);
        g.globalCompositeOperation = "lighter";
        [["#ff0000", -1], ["#00ff00", 0.15], ["#0000ff", 1]].forEach(([c, k]) => {
          g.fillStyle = c;
          g.fillText(T2, w / 2 + k * j * (0.5 + R[f % 400]), h2 * 0.62 + k * 3, w * 0.92);
        });
        g.globalCompositeOperation = "source-over";
        g.fillStyle = "#000";
        for (let i = 0; i < 4; i++) g.fillRect(0, h2 * 0.62 - z * R[(f + i * 9) % 400], w, 4);
      }
      if (t > 0.5) {
        const q = clamp((t - 0.5) / 0.4), y0 = h2 * 0.76;
        g.strokeStyle = "#FF1F2D";
        g.lineWidth = 3;
        g.beginPath();
        for (let x = 0; x <= w * q; x += 3) {
          const b = x / w * 7, a = Math.max(0, 1 - x / w * 1.8), f = b % 1, k = f > 0.4 && f < 0.6 ? Math.sin((f - 0.4) * 5 * Math.PI * 4) * (1 - Math.abs(f - 0.5) * 10) : 0;
          x ? g.lineTo(x, y0 - k * h2 * 0.14 * a) : g.moveTo(x, y0);
        }
        g.stroke();
        g.fillStyle = "#fff";
        g.fillRect(w * q - 5, y0 - 5, 10, 10);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return end;
  }

  // src/prototype1/wallSound.ts
  function startWallSound2() {
    const ctx2 = new AudioContext(), out2 = ctx2.createGain(), comp2 = ctx2.createDynamicsCompressor(), master = ctx2.createGain();
    out2.connect(comp2);
    comp2.connect(master);
    master.connect(ctx2.destination);
    master.gain.value = 0;
    let muted = false, dead = false, prox = 0, crashed = false;
    const now2 = () => ctx2.currentTime;
    const loud = () => muted ? 0 : 0.75 * volume();
    const ramp = (p, v, s) => {
      p.cancelScheduledValues(now2());
      p.setTargetAtTime(v, now2(), s);
    };
    const wake = () => {
      void ctx2.resume();
    };
    addEventListener("pointerdown", wake);
    addEventListener("keydown", wake);
    void ctx2.resume();
    ramp(master.gain, loud(), 1.2);
    const noiseBuf = ctx2.createBuffer(1, ctx2.sampleRate * 3, ctx2.sampleRate);
    {
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const ir = ctx2.createBuffer(2, ctx2.sampleRate * 4, ctx2.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / d.length;
        lp += (Math.random() * 2 - 1 - lp) * (0.5 - 0.42 * t);
        d[i] = lp * (1 - t) ** 3.2;
      }
    }
    const verb = ctx2.createConvolver();
    verb.buffer = ir;
    const wet = ctx2.createGain();
    wet.gain.value = 0.9;
    verb.connect(wet);
    wet.connect(out2);
    const gain = (v, to = out2) => {
      const g = ctx2.createGain();
      g.gain.value = v;
      g.connect(to);
      return g;
    };
    const osc = (type, f, to) => {
      const o = ctx2.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.connect(to);
      o.start();
      return o;
    };
    const filt = (type, f, q, to) => {
      const b = ctx2.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      b.connect(to);
      return b;
    };
    const noise = (to, rate = 1) => {
      const s = ctx2.createBufferSource();
      s.buffer = noiseBuf;
      s.loop = true;
      s.playbackRate.value = rate;
      s.connect(to);
      s.start(0, Math.random() * 2);
      return s;
    };
    if (site.wallSound) {
      const el3 = new Audio(site.wallSound);
      el3.loop = true;
      ctx2.createMediaElementSource(el3).connect(out2);
      const go2 = () => void el3.play().catch(() => {
      });
      go2();
      addEventListener("keydown", go2, { once: true });
      addEventListener("pointerdown", go2, { once: true });
      return { near() {
      }, step() {
      }, lunge() {
      }, crash() {
        el3.pause();
      }, mute(m) {
        muted = m;
        ramp(master.gain, loud(), 0.05);
      }, stop() {
        el3.pause();
        removeEventListener("pointerdown", wake);
        removeEventListener("keydown", wake);
        void ctx2.close();
      } };
    }
    const drone = gain(0.24), dl = filt("lowpass", 150, 3, drone);
    [36.7, 36.95, 55.1, 73.3].forEach((f, i) => osc(i === 2 ? "square" : "sawtooth", f, gain(i === 2 ? 0.18 : 0.5, dl)));
    const lfo = osc("sine", 0.09, gain(60, dl.frequency));
    void lfo;
    const sub2 = gain(0.26);
    osc("sine", 32.7, sub2);
    const breath = gain(0.05), bv = gain(0.8, verb);
    breath.connect(bv);
    const vow = [filt("bandpass", 420, 9, breath), filt("bandpass", 1050, 11, breath), filt("bandpass", 2500, 13, breath)];
    const br = gain(3.2, vow[0]);
    br.connect(vow[1]);
    br.connect(vow[2]);
    noise(br, 0.7);
    const hiss = gain(6e-3), hf = filt("highpass", 5200, 0.7, hiss);
    noise(hf, 1.4);
    const choir = gain(0, verb);
    [146.8, 155.6, 220, 233.1].forEach((f) => {
      const o = osc("sawtooth", f, filt("bandpass", f * 2.1, 6, gain(0.12, choir)));
      osc("sine", 0.13 + Math.random() * 0.2, gain(f * 0.012, o.frequency));
    });
    const VOW = [[300, 870, 2240], [530, 1840, 2480], [660, 1720, 2410], [570, 840, 2410], [440, 1020, 2240]];
    const blip = () => {
      const t = now2(), n = 3 + Math.floor(Math.random() * 9), base = 300 + Math.random() * 2200, o = ctx2.createOscillator(), g = gain(0, verb), dry = gain(0.4);
      o.type = Math.random() < 0.5 ? "square" : "sawtooth";
      const f = filt("bandpass", base, 4, g);
      o.connect(f);
      g.connect(dry);
      for (let i = 0; i < n; i++) {
        const a = t + i * 0.045;
        o.frequency.setValueAtTime(base * [0.5, 1, 1.5, 2, 0.75][Math.floor(Math.random() * 5)], a);
        g.gain.setValueAtTime(Math.random() < 0.7 ? 0.06 + prox * 0.07 : 0, a);
      }
      g.gain.setValueAtTime(0, t + n * 0.045);
      o.start(t);
      o.stop(t + n * 0.045 + 0.02);
    };
    const groan = () => {
      const t = now2(), d = 2.6 + Math.random() * 2.4, f0 = 70 + Math.random() * 120, c = ctx2.createOscillator(), m = ctx2.createOscillator(), mg = ctx2.createGain(), g = gain(0, verb);
      c.frequency.setValueAtTime(f0, t);
      c.frequency.exponentialRampToValueAtTime(f0 * (0.5 + Math.random() * 0.35), t + d);
      m.frequency.value = f0 * 1.414;
      mg.gain.setValueAtTime(f0 * 1.2, t);
      mg.gain.linearRampToValueAtTime(f0 * 5, t + d * 0.6);
      m.connect(mg);
      mg.connect(c.frequency);
      c.connect(filt("bandpass", 520, 1.2, g));
      g.gain.linearRampToValueAtTime(0.16 + prox * 0.16, t + d * 0.45);
      g.gain.linearRampToValueAtTime(0, t + d);
      c.start(t);
      m.start(t);
      c.stop(t + d);
      m.stop(t + d);
    };
    const thump = (v, f = 58, to = out2) => {
      const t = now2(), o = ctx2.createOscillator(), g = gain(0, to);
      o.frequency.setValueAtTime(f * 1.9, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.13);
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(8e-4, t + 0.26);
      o.connect(g);
      o.start(t);
      o.stop(t + 0.3);
    };
    const timers = /* @__PURE__ */ new Set();
    const every = (f, wait) => {
      const id = setTimeout(() => {
        timers.delete(id);
        if (dead || crashed) return;
        if (ctx2.state === "running") f();
        every(f, wait);
      }, wait());
      timers.add(id);
    };
    every(blip, () => 2600 - prox * 2250 + Math.random() * (2400 - prox * 2100));
    every(groan, () => 4200 - prox * 2400 + Math.random() * 4500);
    every(() => {
      const v = VOW[Math.floor(Math.random() * 5)];
      vow.forEach((f, i) => f.frequency.setTargetAtTime(v[i] * (0.82 + Math.random() * 0.2), now2(), 0.12));
      breath.gain.setTargetAtTime((0.07 + prox * 0.24) * (Math.random() < 0.3 ? 0.15 : 1), now2(), 0.09);
    }, () => 170 + Math.random() * 330);
    every(() => {
      if (prox > 0.25) {
        thump(0.25 + prox * 0.55);
        setTimeout(() => {
          if (!dead && !crashed) thump(0.16 + prox * 0.4, 50);
        }, 150);
      }
    }, () => 1100 - prox * 640);
    const near = (v) => {
      if (crashed) return;
      prox = v;
      ramp(dl.frequency, 130 + v * v * 900, 0.3);
      ramp(sub2.gain, 0.26 + v * 0.16, 0.3);
      ramp(choir.gain, v * v * 0.34, 0.5);
      ramp(hiss.gain, 6e-3 + v * 0.022, 0.3);
    };
    return {
      near,
      step() {
        if (crashed) return;
        const t = now2(), s = ctx2.createBufferSource(), g = gain(0, verb), d = gain(0.7);
        s.buffer = noiseBuf;
        g.connect(d);
        s.connect(filt("bandpass", 900 + Math.random() * 500, 1.4, g));
        g.gain.setValueAtTime(0.16, t);
        g.gain.exponentialRampToValueAtTime(1e-3, t + 0.07);
        s.start(t, Math.random() * 2, 0.09);
        thump(0.1, 74);
      },
      /** Something throws itself at the wall: a dull impact and half a scream, muffled by the surface. */
      lunge(v) {
        if (crashed || ctx2.state !== "running") return;
        const t = now2(), d = 0.7 + Math.random() * 0.9, g = gain(0, verb), dry = gain(0.35), f0 = 170 + Math.random() * 190;
        g.connect(dry);
        thump(0.18 + v * 0.4, 46);
        const mix2 = filt("bandpass", 900 + Math.random() * 500, 2.2, g), hi = filt("bandpass", 2300, 5, gain(0.5, g));
        for (const k of [1, 1.013, 1.5]) {
          const o = ctx2.createOscillator();
          o.type = "sawtooth";
          o.frequency.setValueAtTime(f0 * k, t);
          o.frequency.linearRampToValueAtTime(f0 * k * (1.5 + Math.random() * 0.5), t + d * 0.3);
          o.frequency.exponentialRampToValueAtTime(f0 * k * 0.55, t + d);
          const vib = ctx2.createOscillator(), vg = ctx2.createGain();
          vib.frequency.value = 23 + Math.random() * 18;
          vg.gain.value = f0 * 0.14;
          vib.connect(vg);
          vg.connect(o.frequency);
          const a = gain(0.4, mix2);
          o.connect(a);
          a.connect(hi);
          o.start(t);
          vib.start(t);
          o.stop(t + d);
          vib.stop(t + d);
        }
        g.gain.linearRampToValueAtTime(0.03 + v * v * 0.17, t + d * 0.28);
        g.gain.linearRampToValueAtTime(0, t + d);
      },
      crash() {
        if (crashed) return;
        crashed = true;
        const t = now2(), end = t + 2.7, sh = ctx2.createWaveShaper(), curve = new Float32Array(1024);
        for (let i = 0; i < 1024; i++) curve[i] = Math.tanh((i / 512 - 1) * 9);
        sh.curve = curve;
        const g = gain(0, sh), post = gain(0.42, out2);
        sh.connect(post);
        post.connect(verb);
        [98, 103.8, 147, 311, 466].forEach((f2, i) => {
          const o2 = ctx2.createOscillator();
          o2.type = "sawtooth";
          o2.frequency.setValueAtTime(f2, t);
          for (let k = 0; k < 22; k++) o2.frequency.setValueAtTime(f2 * (0.5 + Math.random() * (1.4 + k * 0.05)), t + k * 0.11 + i * 0.01);
          o2.connect(g);
          o2.start(t);
          o2.stop(end);
        });
        g.gain.setValueAtTime(0.5, t);
        for (let k = 0; k < 24; k++) g.gain.setValueAtTime(Math.random() < 0.24 ? 0 : 0.35 + Math.random() * 0.4, t + k * 0.11);
        g.gain.setValueAtTime(0, end);
        thump(1, 42);
        for (const p of [drone.gain, sub2.gain, breath.gain, choir.gain, hiss.gain]) {
          p.cancelScheduledValues(t);
          p.setTargetAtTime(0, t + 0.25, 0.35);
        }
        const o = ctx2.createOscillator(), f = gain(0);
        o.frequency.value = 880;
        o.connect(f);
        f.gain.setValueAtTime(0, t + 2.7);
        f.gain.linearRampToValueAtTime(0.05, t + 2.75);
        f.gain.setValueAtTime(0.05, t + 4.6);
        f.gain.linearRampToValueAtTime(0, t + 5.4);
        o.start(t + 2.7);
        o.stop(t + 5.5);
      },
      mute(m) {
        muted = m;
        ramp(master.gain, loud(), 0.05);
      },
      stop() {
        if (dead) return;
        dead = true;
        timers.forEach(clearTimeout);
        removeEventListener("pointerdown", wake);
        removeEventListener("keydown", wake);
        ramp(master.gain, 0, 0.12);
        setTimeout(() => void ctx2.close(), 700);
      }
    };
  }

  // src/prototype1/FirstWall.tsx
  var KEYS2 = { KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", ShiftLeft: "run", ShiftRight: "run" };
  var PAD2 = [["up", "Walk forward", "M12 5l8 12H4z"], ["left", "Walk left", "M5 12l12-8v16z"], ["down", "Walk back", "M12 19L4 7h16z"], ["right", "Walk right", "M19 12L7 20V4z"]];
  function FirstWall() {
    let c, layer, scene, sound, stop;
    const [state, setState] = createSignal("wall");
    const [moved, setMoved] = createSignal(false);
    const [load, setLoad] = createSignal(0);
    const [mute, setMute] = createSignal(store.get("wall-mute") === "1");
    let now2 = "wall";
    const to = (s) => {
      now2 = s;
      setState(s);
    };
    const listen = () => {
      sound?.stop();
      sound = startWallSound2();
      if (mute())
        sound.mute(true);
    };
    const cross3 = () => {
      to("dying");
      sound?.crash();
      if (reducedMotion()) {
        to("dead");
        return;
      }
      stop = playDeath2(layer, () => {
        stop = void 0;
        to("dead");
      });
    };
    onSettled(() => {
      pause();
      listen();
      let gone = false;
      mountWall2(c, { walker: site.prototype1.walker, shapes: site.prototype1.shapes }, { progress: setLoad, near: (v) => sound?.near(v), step: () => sound?.step(), lunge: (v) => sound?.lunge(v), moved: () => setMoved(true), cross: cross3 }).then((v) => {
        if (gone)
          v.destroy();
        else
          scene = v;
      }, () => setLoad(1));
      const key = (e) => {
        const d = KEYS2[e.code];
        if (!d || now2 !== "wall" || e.ctrlKey || e.metaKey)
          return;
        if (d !== "run")
          e.preventDefault();
        scene?.walk(d, e.type === "keydown");
      };
      const drop = () => {
        for (const d of Object.values(KEYS2))
          scene?.walk(d, false);
      };
      addEventListener("keydown", key);
      addEventListener("keyup", key);
      addEventListener("blur", drop);
      return () => {
        gone = true;
        removeEventListener("keydown", key);
        removeEventListener("keyup", key);
        removeEventListener("blur", drop);
        stop?.();
        scene?.destroy();
        sound?.stop();
      };
    });
    const again = () => {
      scene?.reset();
      listen();
      setMoved(false);
      to("wall");
    };
    return h("section", { get class() {
      return ["wall relative h-svh min-h-[480px] overflow-hidden bg-black text-white", state()];
    } }, h("h1", { class: "sr-only" }, "You cannot go past this"), h("canvas", { ref: (e) => {
      c = e;
    }, class: "absolute inset-0 size-full", role: "img", "aria-label": "Third-person view of a person facing a wall of red light. Faces and hands push out of it. Walk with W, A, S and D, turn with the mouse." }), createComponent(Show, { get when() {
      return load() < 1;
    }, get children() {
      return h("p", { class: "mono absolute inset-x-0 top-1/2 text-center" }, "Waking it, ", () => Math.round(load() * 100), "%");
    } }), createComponent(Show, { get when() {
      return state() === "wall";
    }, get children() {
      return [h("p", { get class() {
        return ["wasd", { gone: moved() }];
      } }, () => coarse() ? "Hold an arrow to walk, drag to look" : [h("kbd", {}, "W"), h("kbd", {}, "A"), h("kbd", {}, "S"), h("kbd", {}, "D"), " to walk, mouse to look"]), h("button", { type: "button", class: "wall-mute", get "aria-pressed"() {
        return mute() ? "true" : "false";
      }, onClick: () => {
        const m = !mute();
        setMute(m);
        sound?.mute(m);
        store.set("wall-mute", m ? "1" : "0");
      } }, () => mute() ? "Sound off" : "Sound on"), createComponent(Show, { get when() {
        return coarse();
      }, get children() {
        return h("div", { class: "pad" }, () => PAD2.map(([d, label, path]) => h("button", { type: "button", class: `pad-${d}`, "aria-label": label, onPointerDown: () => scene?.walk(d, true), onPointerUp: () => scene?.walk(d, false), onPointerLeave: () => scene?.walk(d, false), onPointerCancel: () => scene?.walk(d, false) }, h("svg", { viewBox: "0 0 24 24", class: "size-7", "aria-hidden": "true" }, h("path", { fill: "currentColor", d: path })))));
      } })];
    } }), h("canvas", { ref: (e) => {
      layer = e;
    }, class: "pointer-events-none fixed inset-0 z-[60] size-full", "aria-hidden": "true" }), createComponent(Show, { get when() {
      return state() === "dying";
    }, get children() {
      return h("button", { type: "button", class: "skip", onClick: () => stop?.() }, "Skip");
    } }), createComponent(Show, { get when() {
      return state() === "dead";
    }, get children() {
      return h("div", { class: "grave", role: "alert" }, h("p", { class: "display" }, "You went past it"), h("p", { class: "mt-4 max-w-md text-lg" }, "Signal lost at ", () => (/* @__PURE__ */ new Date()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), ". Your browser is fine. The one who walked in is not."), h("div", { class: "mt-8 flex flex-wrap gap-3" }, createComponent(Btn, { kind: "static", onPress: () => go("me"), get children() {
        return "Wake up";
      } }), createComponent(Btn, { kind: "hairline", onPress: again, get children() {
        return "Walk in again";
      } })));
    } }));
  }

  // src/App.tsx
  function Cynosure() {
    let c, f;
    onSettled(() => {
      const s = mountCynosure(c, f, () => cursorColor[route()]);
      return () => s.destroy();
    });
    return [h("canvas", { ref: (e) => {
      c = e;
    }, class: "cynosure", "aria-hidden": "true" }), h("span", { ref: (e) => {
      f = e;
    }, class: "iris-label mono", "aria-hidden": "true" })];
  }
  function App() {
    createEffect(route, (r) => {
      document.title = r === "me" ? "Perspective2077" : `${routeInfo(r).label} | Perspective2077`;
    });
    return [createComponent(Nav, {}), h("main", { id: "main", tabindex: "-1", class: "outline-none" }, createComponent(Switch, { get fallback() {
      return createComponent(Show, { get when() {
        return version() === 2;
      }, get fallback() {
        return createComponent(FirstWall, {});
      }, get children() {
        return createComponent(NotFound, {});
      } });
    }, get children() {
      return [createComponent(Match, { get when() {
        return route() === "me";
      }, get children() {
        return createComponent(Me, {});
      } }), createComponent(Match, { get when() {
        return route() === "more-me";
      }, get children() {
        return createComponent(MoreMe, {});
      } }), createComponent(Match, { get when() {
        return route() === "donate";
      }, get children() {
        return createComponent(Donate, {});
      } }), createComponent(Match, { get when() {
        return route() === "contact";
      }, get children() {
        return createComponent(Contact, {});
      } })];
    } }), createComponent(Show, { get when() {
      return route() !== "404";
    }, get children() {
      return createComponent(Footer, {});
    } })), createComponent(VersionToggle, {}), createComponent(Show, { get when() {
      return route() !== "404";
    }, get children() {
      return createComponent(Cynosure, {});
    } })];
  }

  // src/index.tsx
  render(() => createComponent(App, {}), document.getElementById("app"));
})();
