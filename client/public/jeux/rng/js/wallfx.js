/* RNG∞ — fonds d'écran qui ont besoin d'un peu de JavaScript (2026-10-28).
 * Les autres fonds sont en CSS seul (css/style.css, .wp-<id>). Ceux-ci posent leurs propres calques dans #wallpaper :
 *   lastrolls     Your Last Rolls (idée de G8_floppa) : les 10 derniers nombres du joueur flottent, très pâles
 *   fishing       The Fisher (idée de kingston) : un pêcheur sur un ponton, une prise au hasard de temps en temps
 *   condensation  Condensation (idée d'AnnJoe) : de la buée sur une vitre, des gouttes qui coulent en traces claires
 * Six fonds de joueurs (2026-11-01), sur le même échafaudage (stage) : farm (HSI), keyboard (kingston), thunderstorm
 *   et solarsystem (finnnnn), meteorshower (Ggggssnoop), party (jia jun).
 * app.js appelle mount(layer, id, ctx) à chaque pose du fond (sans effet si c'est déjà le bon) et roll(tier, n, rank)
 * à la révélation d'un tirage. Tout est visuel et local : rien ne change le tirage ni n'est envoyé au serveur.
 * Mouvement réduit et mode performance : une image fixe (redessinée au redimensionnement et après un tirage).
 * Les canevas s'arrêtent d'eux-mêmes dès que le fond change (le calque est vidé par app.js) ou que l'onglet est caché
 * (requestAnimationFrame ne tourne plus).
 */
(function (root) {
  'use strict';
  const doc = root.document;
  // motion-ok : le joueur a choisi « Off » au mode performance, ce qui l'emporte sur le système (js/app.js, setMotionOk).
  const still = () => doc.documentElement.classList.contains('perf') || (!doc.documentElement.classList.contains('motion-ok') && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const dark = () => doc.documentElement.classList.contains('dark');
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // in-out
  const easeOut = t => 1 - Math.pow(1 - t, 3);

  // Boucle d'animation d'une scène sur canevas : au plus ~60 images/s (les écrans 120 Hz ne paient pas double), arrêt
  // dès que la scène n'est plus en place. En image fixe, frame() n'est appelé qu'à la demande (draw()).
  function loop(scene) {
    let raf = 0, last = 0, stopped = false;
    const tick = now => {
      if (stopped) return;
      if (!scene.alive()) { api.stop(); return; }
      raf = requestAnimationFrame(tick);
      if (last && now - last < 15) return;
      const dt = last ? Math.min(now - last, 100) / 1000 : 1 / 60;
      last = now;
      scene.frame(now / 1000, dt);
    };
    const api = {
      start() { if (!stopped && !raf) raf = requestAnimationFrame(tick); },
      stop() { stopped = true; cancelAnimationFrame(raf); raf = 0; },
      draw() { if (!stopped && scene.alive()) scene.frame(performance.now() / 1000, 0); },
    };
    // un onglet revenu au premier plan repart sans saut (dt plafonné) ; en image fixe, rien ne tourne
    const onVis = () => { last = 0; };
    doc.addEventListener('visibilitychange', onVis);
    const stop0 = api.stop;
    api.stop = () => { stop0(); doc.removeEventListener('visibilitychange', onVis); };
    return api;
  }

  // Un canevas plein écran (ou une zone) à une densité de pixels plafonnée : assez net, jamais ruineux sur un téléphone.
  function canvas(layer, cls, maxDpr) {
    const c = doc.createElement('canvas');
    c.className = cls;
    layer.appendChild(c);
    const fit = scale => {
      const dpr = Math.min(root.devicePixelRatio || 1, maxDpr) * (scale || 1);
      const w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; return true; }
      return false;
    };
    return { c, g: c.getContext('2d'), fit };
  }

  const SCENES = {};

  /* ---------------------------------------------------------------------------------------------------------------
   * 🔢 Your Last Rolls (idée de G8_floppa, 2026-10-28) : les 10 derniers nombres tirés flottent doucement sur tout le
   * fond, très pâles (ils ne doivent jamais concurrencer le vrai nombre). Des nombres au hasard complètent tant qu'il n'y
   * en a pas 10 (invité, nouveau joueur). À la révélation, le plus ancien s'efface et le nouveau part de la carte du
   * tirage pour rejoindre l'essaim. Tout en CSS (transform / opacity) : ici, on ne fait que poser le texte et les places.
   * <i> = la place (et le trajet d'arrivée), <b> = la dérive lente, en boucle.
   */
  SCENES.lastrolls = (layer, ctx) => {
    const N = 10;
    const fmt6 = n => String(Math.max(0, Math.floor(n))).padStart(6, '0');
    const randomNum = () => Math.floor(Math.random() * 1000000);
    const mine = (ctx && ctx.rolls ? ctx.rolls() : []).slice(-N);
    const nums = Array.from({ length: N - mine.length }, randomNum).concat(mine);
    const box = doc.createElement('div');
    box.className = 'wlr-box';
    layer.appendChild(box);
    // Places : une grille tramée (2 colonnes en portrait, 4 en paysage) avec un peu de hasard dans chaque case, pour que
    // les nombres couvrent tout l'écran sans se chevaucher.
    const cells = () => {
      const portrait = innerHeight > innerWidth * 1.1, cols = portrait ? 2 : 4, rows = Math.ceil(12 / cols) + (portrait ? -1 : 0);
      const all = [];
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) all.push({ x: (k + .5 + (r % 2 ? .18 : -.18)) / cols * 100, y: (r + .5) / rows * 100 });
      return all.sort(() => Math.random() - .5).slice(0, N);
    };
    const place = (el, cell) => {
      const depth = Math.random(); // 0 = loin (petit, pâle), 1 = près
      const x = cell.x + rnd(-6, 6), y = cell.y + rnd(-4, 4);
      // en haut au milieu (la carte du tirage, les ??????, le titre) : encore plus pâle, pour ne rien disputer au vrai nombre
      const k = x > 22 && x < 78 && y < 40 ? .4 : 1;
      el.style.cssText = `left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;--z:${(.62 + depth * .6).toFixed(2)};--a:${((.55 + depth * .45) * k).toFixed(2)}`;
      const b = el.firstChild;
      b.style.cssText = `--dx:${rnd(-5, 5).toFixed(1)}vmin;--dy:${rnd(-4, 4).toFixed(1)}vmin;--r:${rnd(-4, 4).toFixed(1)}deg;--d:${rnd(38, 64).toFixed(1)}s;animation-delay:${rnd(-60, 0).toFixed(1)}s`;
    };
    const free = cells();
    const els = nums.map((n, i) => {
      const el = doc.createElement('i'), b = doc.createElement('b');
      el.className = 'wlr-n' + (i === N - 1 && mine.length ? ' new' : '');
      b.textContent = fmt6(n);
      el.appendChild(b);
      place(el, free[i]);
      el._cell = free[i];
      box.appendChild(el);
      return el;
    });
    return {
      alive: () => box.isConnected,
      stop() { box.remove(); },
      roll(tier, n) {
        if (!Number.isFinite(n)) return;
        const old = els.shift();
        els.forEach(e => e.classList.remove('new'));
        // le plus ancien s'efface, puis revient comme le nouveau nombre (même élément : il y en a toujours 10)
        old.classList.add('out');
        setTimeout(() => {
          if (!box.isConnected) return;
          old.classList.remove('out', 'join', 'new');
          old.firstChild.textContent = fmt6(n);
          place(old, old._cell);
          // départ : là où est la carte du tirage (le centre haut de l'écran si elle n'est pas là)
          const card = doc.getElementById('num-card'), r = card && card.getBoundingClientRect();
          const from = r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: innerWidth / 2, y: innerHeight * .25 };
          const at = old.getBoundingClientRect();
          old.style.setProperty('--fx', `${Math.round(from.x - (at.left + at.width / 2))}px`);
          old.style.setProperty('--fy', `${Math.round(from.y - (at.top + at.height / 2))}px`);
          void old.offsetWidth;
          old.classList.add('join', 'new');
          els.push(old);
        }, still() ? 0 : 900);
      },
    };
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 💧 Condensation (idée d'AnnJoe, 2026-10-28) : de la buée sur une vitre froide, devant une ville floue la nuit (ou
   * un jour de pluie en thème clair, décor en CSS). Trois canevas :
   *   la buée     basse définition (1 pixel pour 6 px d'écran : elle est floue de toute façon), blanche ; sa force est
   *               l'opacité du canevas (CSS, selon le thème). Une goutte qui coule l'efface ; elle revient doucement.
   *   les perles  la micro-buée (des milliers de minuscules gouttes), dessinée une fois, gommée là où l'eau passe et
   *               reposée peu à peu sur les traces anciennes.
   *   les gouttes redessinées à chaque image : elles apparaissent, grossissent, et au-delà d'une taille coulent en
   *               zigzag avec de petits arrêts, avalent celles qu'elles touchent et laissent une trace claire.
   * Un bon tirage essuie la vitre : Epic / Anomaly un arc, Mythic / Celestial un aller-retour, Divine et mieux un « ∞ »
   * tracé au doigt en plus. En dessous, quelques gouttes se mettent juste à couler.
   */
  SCENES.condensation = layer => {
    const FS = 1 / 6;
    const fog = canvas(layer, 'wcd-fog', 1), beads = canvas(layer, 'wcd-beads', 1), drops = canvas(layer, 'wcd-drops', 1.5);
    const fg = fog.g, bg = beads.g, dg = drops.g;
    const mk = n => { const c = doc.createElement('canvas'); c.width = c.height = n; return c; };
    // une goutte : une petite lentille (bord bas sombre, centre clair), un reflet en haut à gauche, un éclat en bas
    const drop = mk(64);
    { const g = drop.getContext('2d'), gr = g.createRadialGradient(30, 26, 3, 32, 32, 31);
      gr.addColorStop(0, 'rgba(255,255,255,.12)'); gr.addColorStop(.68, 'rgba(10,20,40,.16)'); gr.addColorStop(.9, 'rgba(4,8,22,.55)'); gr.addColorStop(1, 'rgba(4,8,22,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(32, 32, 31, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(23, 21, 7.5, 4.5, -.6, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.38)'; g.beginPath(); g.ellipse(35, 51, 11, 3.2, 0, 0, 7); g.fill(); }
    // la gomme : un disque au bord doux
    const brush = mk(64);
    { const g = brush.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.6, 'rgba(0,0,0,.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
    let W = 0, H = 0, dpr = 1, list = [], trail = [], wipes = [], refogT = 0, alive = true;
    // la buée aussi part en lot (toutes les 3 images) : c'est le canevas le plus cher à réafficher (agrandi 6 fois)
    let fq = [], refog = 0;
    const eraseFog = (x, y, r) => fq.push(x, y, r);
    const flushFog = () => {
      if (refog) { fg.globalCompositeOperation = 'source-over'; fg.fillStyle = `rgba(255,255,255,${Math.min(1, .022 * refog)})`; fg.fillRect(0, 0, fog.c.width, fog.c.height); refog = 0; }
      fg.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < fq.length; i += 3) { const x = fq[i], y = fq[i + 1], r = fq[i + 2]; fg.drawImage(brush, (x - r) * FS, (y - r) * FS, 2 * r * FS, 2 * r * FS); }
      fq = [];
    };
    // la micro-buée change peu : ses retouches attendent et partent en lot ~8 fois par seconde (un canevas plein écran
    // modifié à chaque image coûtait cher à afficher), et elle se contente d'une densité 1
    let bq = [], bqN = 0, bd = 1;
    const eraseBeads = (x, y, r) => bq.push(0, x, y, r);
    const bead = (x, y, r) => bq.push(1, x, y, r);
    const flushBeads = () => {
      for (let i = 0; i < bq.length; i += 4) {
        const x = bq[i + 1], y = bq[i + 2], r = bq[i + 3];
        bg.globalCompositeOperation = bq[i] ? 'source-over' : 'destination-out';
        bg.drawImage(bq[i] ? drop : brush, (x - r) * bd, (y - r) * bd, 2 * r * bd, 2 * r * bd);
      }
      bq = [];
    };
    const spawn = (x, y, r) => { list.push({ x, y, r, run: false, vy: 0, dx: 0, stop: 0, moved: 0, grow: rnd(.02, .14), at: rnd(4.8, 7) }); };
    function reset() {
      W = innerWidth; H = innerHeight; dpr = Math.min(root.devicePixelRatio || 1, 1.5); bd = Math.min(root.devicePixelRatio || 1, 1);
      fog.fit(FS); beads.fit(); drops.fit(); bq = []; fq = []; refog = 0;
      fg.setTransform(1, 0, 0, 1, 0, 0); bg.setTransform(1, 0, 0, 1, 0, 0);
      fg.globalCompositeOperation = 'source-over'; fg.fillStyle = '#fff'; fg.fillRect(0, 0, fog.c.width, fog.c.height);
      bg.globalCompositeOperation = 'source-over'; bg.clearRect(0, 0, beads.c.width, beads.c.height);
      for (let i = 0, n = Math.min(7000, W * H / 240); i < n; i++) bead(Math.random() * W, Math.random() * H, rnd(.5, 1.7));
      list = []; trail = []; wipes = [];
      for (let i = 0, n = W * H / 14000; i < n; i++) spawn(Math.random() * W, Math.random() * H, Math.random() < .08 ? rnd(4, 5) : rnd(1.2, 3.4));
      // quelques secondes de vitre déjà vécues : des traces, des gouttes de toutes les tailles
      for (let i = 0; i < 360; i++) step(1 / 30, true);
      flushBeads(); flushFog();
    }
    const maxDrops = () => Math.round(W * H / 7000);
    function step(dt, warm) {
      // nouvelles gouttes, qui grossissent avec la buée
      if (list.length < maxDrops() && Math.random() < dt * W * H / 90000) spawn(Math.random() * W, Math.random() * H * .95, Math.random() < .1 ? rnd(3.5, 4.6) : rnd(1, 2.4));
      for (const d of list) {
        if (!d.run) {
          d.r += d.grow * dt;
          if (d.r > d.at) { d.run = true; d.vy = 0; }
          continue;
        }
        if (d.stop > 0) { d.stop -= dt; continue; }
        if (Math.random() < dt * .7) { d.stop = rnd(.15, .7); continue; } // elle accroche la vitre un instant
        const target = 20 + d.r * 13;
        d.vy += (target - d.vy) * Math.min(1, dt * 3);
        // elle zigzague : une dérive qui change lentement, et de petits écarts brusques (la vitre n'est pas lisse)
        d.dx = clamp(d.dx + (Math.random() - .5) * 220 * dt, -32, 32);
        if (Math.random() < dt * 1.5) d.dx = rnd(-40, 40);
        const dy = d.vy * dt;
        d.y += dy; d.x += d.dx * dt;
        d.moved += dy;
        while (d.moved > 3) {
          d.moved -= 3;
          eraseFog(d.x, d.y - d.r * .3, d.r * rnd(1, 1.3));
          eraseBeads(d.x, d.y - d.r * .3, d.r * 1.05);
          d.r -= .02;
          if (Math.random() < .12) { const rr = d.r * rnd(.2, .4); bead(d.x + rnd(-d.r, d.r) * .5, d.y - d.r * 2, rr); }
          trail.push(d.x, d.y, 0);
        }
        if (d.r < 2.3) { d.run = false; d.at = 99; } // trop petite : elle reste collée
      }
      // une goutte qui coule avale celles qu'elle touche
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (!a.run || a.dead) continue;
        for (let j = 0; j < list.length; j++) {
          const b = list[j];
          if (i === j || b.dead) continue;
          const dx = a.x - b.x, dy = a.y - b.y, rr = a.r + b.r * .8;
          if (dx * dx + dy * dy < rr * rr) { a.r = Math.min(11, Math.sqrt(a.r * a.r + b.r * b.r)); b.dead = true; }
        }
      }
      list = list.filter(d => !d.dead && d.y - d.r < H + 4);
      // la buée revient, et la micro-buée se repose sur les vieilles traces
      refogT += dt;
      if (refogT > .12) { refogT = 0; refog++; }
      for (let k = 2; k < trail.length; k += 3) trail[k] += dt;
      let drop0 = 0;
      for (let k = 0; k < trail.length; k += 3) {
        if (trail[k + 2] > 3 && Math.random() < dt * 1.2) bead(trail[k] + rnd(-6, 6), trail[k + 1] + rnd(-6, 6), rnd(.5, 1.3));
        if (trail[k + 2] > 16) drop0 = k + 3;
      }
      if (drop0) trail.splice(0, drop0);
      if (trail.length > 9000) trail.splice(0, trail.length - 9000);
      // les coups de chiffon / de doigt en cours
      for (const w of wipes) wipeStep(w, warm ? 99 : dt);
      wipes = wipes.filter(w => w.p < 1);
    }
    function draw() {
      if (++bqN % 8 === 0 || still()) flushBeads();
      if (bqN % 3 === 0 || still()) flushFog();
      dg.setTransform(dpr, 0, 0, dpr, 0, 0);
      dg.clearRect(0, 0, W, H);
      for (const d of list) {
        const s = d.run && d.stop <= 0 ? Math.min(.7, d.vy / 220) : 0;
        dg.drawImage(drop, d.x - d.r, d.y - d.r * (1 + 2 * s), 2 * d.r, 2 * d.r * (1 + s));
      }
    }
    // un essuyage : une suite de points (x, y) parcourue en dur secondes avec une gomme de rayon br
    function wipeStep(w, dt) {
      if (w.delay > 0) { w.delay -= dt; return; }
      const p0 = w.p;
      w.p = Math.min(1, w.p + dt / w.dur);
      const e0 = ease(p0), e1 = ease(w.p), n = Math.max(1, Math.ceil((e1 - e0) * w.len / (w.br * .35)));
      for (let i = 1; i <= n; i++) {
        const q = w.path(e0 + (e1 - e0) * i / n);
        eraseFog(q.x, q.y, w.br); eraseFog(q.x, q.y, w.br);
        eraseBeads(q.x, q.y, w.br * .92);
        for (const d of list) if (Math.hypot(d.x - q.x, d.y - q.y) < w.br * .85) d.dead = true;
      }
      list = list.filter(d => !d.dead);
      // le bord d'un coup de chiffon laisse un bourrelet de gouttes, dont certaines coulent aussitôt
      if (w.p >= 1 && w.edge) for (let t = 0; t <= 1; t += 22 / w.len) {
        const q = w.path(t), o = w.path(Math.min(1, t + .01)), nx = -(o.y - q.y), ny = o.x - q.x, nl = Math.hypot(nx, ny) || 1;
        for (const side of [-1, 1]) if (Math.random() < .7) {
          const k = side * w.br * rnd(.85, 1);
          spawn(q.x + nx / nl * k, q.y + ny / nl * k, Math.random() < .2 ? rnd(4.5, 6.5) : rnd(1.4, 3.2));
        }
      }
    }
    const arc = (cx, cy, R, a0, a1) => t => { const a = a0 + (a1 - a0) * t; return { x: cx + Math.sin(a) * R, y: cy - Math.cos(a) * R }; };
    function wipe(rank) {
      const br = clamp(Math.min(W, H) * .085, 28, 84), R = H * .95, cx = W / 2, cy = H * 1.32;
      const span = Math.min(1.1, Math.asin(Math.min(1, (W / 2 + br) / R)) + .05);
      wipes.push({ p: 0, delay: .15, dur: .75, br, len: R * span * 2, edge: true, path: arc(cx, cy, R, -span, span) });
      if (rank >= 6) wipes.push({ p: 0, delay: .95, dur: .7, br: br * 1.1, len: R * span * 2, edge: true, path: arc(cx, cy + br * 1.7, R, span, -span) });
      if (rank >= 8) {
        // le ∞ au doigt (une lemniscate) : sur grand écran dans la marge de droite (le milieu est caché par la page),
        // sur téléphone au milieu, au-dessus des arcs
        const wide = W > 1000, a = wide ? Math.min((W - 760) / 4.4, H * .16) : Math.min(W * .3, H * .2), ox = wide ? W - a * 1.45 - 24 : W / 2, oy = H * (wide ? .3 : .4);
        const inf = t => { const u = t * Math.PI * 2 + Math.PI / 2, s = Math.sin(u), k = 1 + s * s; return { x: ox + a * Math.cos(u) / k, y: oy + a * .9 * s * Math.cos(u) / k }; };
        wipes.push({ p: 0, delay: 1.9, dur: 1.7, br: br * .3, len: a * 6.2, edge: false, path: inf });
      }
    }
    function nudge(k) { // quelques grosses gouttes se mettent à couler
      list.filter(d => !d.run && d.r > 2.6).sort(() => Math.random() - .5).slice(0, k).forEach(d => { d.r = Math.max(d.r, 4.8); d.run = true; d.stop = 0; });
    }
    const lp = loop({ alive: () => alive && fog.c.isConnected, frame(t, dt) { if (dt) step(dt); draw(); } });
    let rt = 0;
    const onResize = () => { clearTimeout(rt); rt = setTimeout(() => { reset(); lp.draw(); }, 250); };
    addEventListener('resize', onResize);
    reset();
    if (still()) lp.draw(); else lp.start();
    let stillT = 0;
    return {
      alive: () => alive && fog.c.isConnected,
      stop() { alive = false; lp.stop(); clearTimeout(stillT); clearTimeout(rt); removeEventListener('resize', onResize); [fog, beads, drops].forEach(x => x.c.remove()); },
      roll(tier, n, rank) {
        if (doc.hidden) return;
        if (rank >= 4) wipe(rank); else nudge(rank >= 2 ? 3 : 1);
        if (still()) {
          // image fixe : l'essuyage d'un coup, et la buée revient d'un coup 12 s plus tard
          for (const w of wipes) while (w.p < 1) wipeStep(w, 99);
          wipes = [];
          lp.draw();
          clearTimeout(stillT);
          stillT = setTimeout(() => { for (let i = 0; i < 200; i++) step(1 / 10, true); lp.draw(); }, 12000);
        }
      },
    };
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🎣 The Fisher (idée de kingston, 2026-10-28) : un petit pêcheur (barbe blanche, ciré jaune, bob vert) assis au bout
   * d'un ponton, au crépuscule (thème sombre, avec une lanterne) ou par un après-midi doré (thème clair). Le ciel, l'eau
   * et la rive d'en face sont en CSS ; le ponton, le pêcheur, la canne, le fil, le bouchon et les prises sont dessinés
   * ici, sur un canevas qui ne couvre que le bas de l'écran.
   * Un cycle : le bouchon frétille (deux touches), plonge, le pêcheur ferre, la prise jaillit en arc avec des
   * éclaboussures, pend au fil en se balançant, puis va au seau (ou retourne à l'eau : la botte, la baleine, le canard
   * qui s'en va en flottant), et il relance : la canne recule, fouette, le bouchon vole et retombe avec un rond.
   * Prises : poisson argenté, perche, botte, poisson-globe, canard en plastique, poisson doré (rare), petite baleine
   * (très rare). Un tirage Epic+ fait mordre tout de suite avec plus de chances de rare ; Mythic / Celestial donnent un
   * poisson doré, Divine et mieux la petite baleine. Purement visuel, rien n'est compté ni envoyé.
   */
  SCENES.fishing = layer => {
    const cv = canvas(layer, 'wfi-c', 1.25), g = cv.g;
    const CATCH = [['minnow', 33], ['perch', 25], ['boot', 12], ['puffer', 11], ['duck', 8], ['golden', 7], ['whale', 4]];
    const SIZE = { minnow: .68, perch: .78, boot: .66, puffer: .62, duck: .6, golden: .82, whale: 1.3 };
    const KEEP = { minnow: 1, perch: 1, puffer: 1, golden: 1 }; // au seau ; les autres retournent à l'eau
    const BASE = { coat: '#f4c430', coatD: '#b98a12', skin: '#f1c27d', skinD: '#d39a5c', beard: '#eef0f3', hat: '#2f6b46', hatD: '#1f4a30', boot: '#2e4a3a', pants: '#3b5b8c', pantsD: '#2c4670',
      wood: '#8a5a33', woodD: '#5e3b1f', woodL: '#b07d4f', rod: '#5a3a22', bucket: '#8b98a5', bucketD: '#5b6670', lamp: '#3a2a1a', ink: '#1d1b2c' };
    // crépuscule : tout est mêlé de bleu nuit (la lanterne, elle, reste vive)
    const mix = (hex, to, k) => { const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16); const c = s => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k); return `rgb(${c(16)},${c(8)},${c(0)})`; };
    let pal = {}, isDark = null;
    const palette = () => { isDark = dark(); for (const k in BASE) pal[k] = isDark ? mix(BASE[k], '#16233d', k === 'skin' || k === 'coat' || k === 'beard' ? .32 : .45) : BASE[k]; };
    let W, H, S, hz, yd, xe, xm, top, dpr, bob0, alive = true;
    function geo() {
      W = innerWidth; H = innerHeight;
      const portrait = H >= W;
      hz = H * (portrait ? .55 : .5);
      S = clamp(Math.min(W, H) / 8.5, 44, 104);
      yd = H * (portrait ? .87 : .81);
      xe = portrait ? W * .4 : clamp(W * .28, S * 3.4, W * .4);
      xm = xe - .5 * S;
      top = Math.max(0, Math.floor(yd - 3.6 * S));
      cv.c.style.top = top + 'px'; cv.c.style.height = (H - top) + 'px';
      cv.fit();
      dpr = cv.c.width / Math.max(1, cv.c.clientWidth);
      bob0 = { x: xe + (W - xe) * (portrait ? .5 : .4), y: hz + (yd - hz) * .45 };
    }
    // état du cycle
    let T = 0, st = 'idle', t0 = 0, nextBite = rnd(4, 9), kind = 'minnow', boost = 0, hurry = false;
    let bob = { x: 0, y: 0, on: true }, cast = null, toss = null, bucketHop = -9;
    const ripples = [], drops = [], sparks = [], floaters = [];
    let theta = -.8, bend = 0;
    const hands = () => ({ x: xm + .4 * S, y: yd - .52 * S });
    const tipOf = () => { const h = hands(), L = 2.35 * S; return { x: h.x + Math.cos(theta) * L, y: h.y + Math.sin(theta) * L + bend * .6 }; };
    const ring = (x, y, big) => ripples.push({ x, y, t: 0, m: (big ? 1.6 : 1) * S * .55 });
    const splash = (x, y, n, pow) => { for (let i = 0; i < n; i++) drops.push({ x, y, vx: rnd(-1, 1) * S * 1.6 * pow, vy: -rnd(.8, 1.9) * S * 2.2 * pow, t: 0 }); };
    const choose = () => {
      if (boost >= 8) return 'whale';
      if (boost >= 6) return 'golden';
      const w = CATCH.map(([k, p]) => [k, boost >= 4 && (k === 'golden' || k === 'whale') ? p * 3 : p]);
      let u = Math.random() * w.reduce((a, x) => a + x[1], 0);
      for (const [k, p] of w) { if ((u -= p) < 0) return k; }
      return 'minnow';
    };
    const go = s => { st = s; t0 = T; };
    // Où retombe le bouchon : un nouvel endroit à chaque lancer, de près du ponton jusqu'au large et plus ou moins loin
    // vers l'horizon, assez loin du précédent pour que ça se voie (signalé le 2026-11-07 : « il lance toujours au même
    // endroit » ; avant, ±12 % de la largeur autour du dernier point, toujours sur la même ligne).
    const spot = () => {
      let s = null;
      for (let i = 0; i < 8; i++) {
        // en hauteur, jamais au-dessus du canevas (sur téléphone en portrait, il commence sous l'horizon)
        const y0 = Math.max(hz + (yd - hz) * .3, top + .5 * S), y1 = Math.max(y0, hz + (yd - hz) * .62);
        // en largeur, jamais sous le bout de la canne (sur téléphone, la canne couvre presque un tiers de l'eau)
        const x0 = Math.max(xe + (W - xe) * .3, hands().x + 2.4 * S), x1 = Math.max(x0, xe + (W - xe) * .88);
        s = { x: x0 + (x1 - x0) * Math.random(), y: y0 + (y1 - y0) * Math.random() };
        if (Math.hypot((s.x - bob0.x) / (W - xe), (s.y - bob0.y) / (yd - hz)) > .25) break;
      }
      return s;
    };
    function update(dt) {
      T += dt;
      const p = T - t0;
      const th0 = -.8 + Math.sin(T * .7) * .025;
      if (st === 'idle') {
        theta += (th0 - theta) * Math.min(1, dt * 4); bend *= .9;
        bob.y = bob0.y + Math.sin(T * 2.1) * 1.2;
        if (Math.random() < dt * .25) ring(bob.x, bob.y);
        if (T >= nextBite) { hurry = boost >= 4; kind = choose(); boost = 0; go('nibble'); }
      } else if (st === 'nibble') { // deux touches : le bouchon s'enfonce un peu, deux fois
        const d = Math.max(0, Math.sin(clamp((p - .2) / .35, 0, 1) * Math.PI)) * 3 + Math.max(0, Math.sin(clamp((p - .85) / .35, 0, 1) * Math.PI)) * 5;
        bob.y = bob0.y + d;
        if (Math.abs(p - .3) < dt || Math.abs(p - .97) < dt) ring(bob.x, bob.y);
        if (p > (hurry ? .95 : 1.45)) { go('bite'); ring(bob.x, bob.y, true); }
      } else if (st === 'bite') { // il plonge : la canne plie (l'anticipation du ferrage)
        const q = clamp(p / .3, 0, 1);
        bob.y = bob0.y + easeOut(q) * 10; bob.on = q < .8;
        theta = th0 + .14 * easeOut(q); bend = .22 * S * q;
        if (p > .3) { go('hook'); splash(bob.x, bob.y, kind === 'whale' ? 18 : 10, kind === 'whale' ? 1.3 : 1); ring(bob.x, bob.y, true); }
      } else if (st === 'hook') { // il ferre d'un coup sec
        const q = clamp(p / .28, 0, 1);
        theta = th0 + .14 - .44 * easeOut(q); bend = .22 * S * (1 - q) + .1 * S * q;
        if (p > .28) go('fly');
      } else if (st === 'fly') {
        theta = th0 - .3 + Math.sin(p * 9) * .02; bend = (kind === 'whale' ? .45 : .15) * S;
        if (p > .9) go('show');
      } else if (st === 'show') { // la prise pend et se balance ; la canne plie sous le poids
        const wgt = kind === 'whale' ? .5 : kind === 'boot' ? .26 : .16;
        theta = th0 - .3 + (kind === 'whale' ? .18 : 0); bend = wgt * S * (1 + Math.sin(p * 5) * .15 * Math.exp(-p));
        if (kind === 'golden' && Math.random() < dt * 10) { const c = catchPos(); sparks.push({ x: c.x + rnd(-.4, .4) * S, y: c.y + rnd(-.4, .4) * S, t: 0 }); }
        if (p > 2.3) {
          const c = catchPos();
          toss = KEEP[kind] ? { from: c, to: { x: xm - .85 * S, y: yd - .3 * S }, keep: true } : { from: c, to: { x: xe + rnd(.9, 1.6) * S, y: hz + (yd - hz) * rnd(.62, .8) }, keep: false };
          go('stash');
        }
      } else if (st === 'stash') {
        const q = clamp(p / .7, 0, 1);
        theta = th0 - .3 - (toss.keep ? .35 : -.1) * Math.sin(q * Math.PI); bend *= .92;
        if (q >= 1) {
          if (toss.keep) bucketHop = T;
          else { splash(toss.to.x, toss.to.y, kind === 'whale' ? 16 : 8, kind === 'whale' ? 1.2 : .8); ring(toss.to.x, toss.to.y, true); if (kind === 'duck') floaters.push({ x: toss.to.x, y: toss.to.y, t: 0 }); }
          toss = null; go('cast');
        }
      } else if (st === 'cast') { // relance : la canne recule, fouette, le bouchon vole et retombe
        if (p < .45) { theta = th0 - .3 - .63 * ease(p / .45); bend = -.05 * S; }
        else if (p < .62) { theta = th0 - .93 + 1.18 * easeOut((p - .45) / .17); bend = .2 * S; }
        else { theta += (th0 - theta) * Math.min(1, dt * 5); bend *= .9; }
        if (!cast && p >= .55) { const tp = tipOf(); cast = { from: tp, to: spot(), t: 0 }; bob.on = true; }
        if (cast) {
          cast.t += dt / .8;
          const q = Math.min(1, cast.t);
          bob.x = cast.from.x + (cast.to.x - cast.from.x) * q;
          bob.y = cast.from.y + (cast.to.y - cast.from.y) * q - Math.sin(q * Math.PI) * 1.1 * S;
          if (q >= 1) { bob.x = cast.to.x; bob0.x = cast.to.x; bob0.y = cast.to.y; bob.y = bob0.y; ring(bob.x, bob.y, true); splash(bob.x, bob.y, 5, .5); cast = null; nextBite = T + (boost ? 1 : rnd(7, 15)); go('idle'); }
        }
      }
      for (const r of ripples) r.t += dt;
      while (ripples.length && ripples[0].t > 2.2) ripples.shift();
      for (const d of drops) { d.t += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += S * 9 * dt; }
      for (let i = drops.length - 1; i >= 0; i--) if (drops[i].t > 1.4 || drops[i].y > yd + S) drops.splice(i, 1);
      for (const s of sparks) s.t += dt;
      while (sparks.length && sparks[0].t > .8) sparks.shift();
      for (const f of floaters) { f.t += dt; f.x += S * .12 * dt; }
      while (floaters.length && floaters[0].t > 24) floaters.shift();
    }
    // où est la prise (le bout du fil), selon l'étape
    function catchPos() {
      const tp = tipOf(), hang = .75 * S;
      if (st === 'fly') {
        const q = easeOut(clamp((T - t0) / .9, 0, 1)), a = { x: bob.x, y: bob0.y }, b = { x: tp.x, y: tp.y + hang }, c = { x: (a.x + b.x) / 2 + .3 * S, y: Math.min(a.y, b.y) - .6 * S };
        return { x: (1 - q) * (1 - q) * a.x + 2 * (1 - q) * q * c.x + q * q * b.x, y: (1 - q) * (1 - q) * a.y + 2 * (1 - q) * q * c.y + q * q * b.y, a: (1 - q) * -1.2 };
      }
      if (st === 'show') { const p = T - t0, sw = .45 * Math.exp(-p * 1.1) * Math.sin(p * 5.5); return { x: tp.x + Math.sin(sw) * hang, y: tp.y + Math.cos(sw) * hang, a: sw }; }
      if (st === 'stash' && toss) {
        const q = ease(clamp((T - t0) / .7, 0, 1)), f = toss.from, to = toss.to;
        return { x: f.x + (to.x - f.x) * q, y: f.y + (to.y - f.y) * q - Math.sin(q * Math.PI) * .9 * S, a: q * (toss.keep ? -2 : 3), s: toss.keep ? 1 - q * .5 : 1 };
      }
      return null;
    }
    // ---- dessin
    const E = (x, y, rx, ry, r) => { g.beginPath(); g.ellipse(x, y, Math.max(.1, rx), Math.max(.1, ry), r || 0, 0, Math.PI * 2); };
    const fill = c => { g.fillStyle = c; g.fill(); };
    const line = (pts, w, c) => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.lineWidth = w; g.strokeStyle = c; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); };
    const shade = (c, k) => isDark ? mix(c, '#16233d', k == null ? .35 : k) : c;
    function drawCatch(k, x, y, a, sc) {
      const s = SIZE[k] * S * (sc || 1);
      g.save(); g.translate(x, y); g.rotate(a);
      g.lineWidth = Math.max(1, s * .035); g.strokeStyle = pal.ink;
      if (k === 'minnow' || k === 'golden' || k === 'perch') {
        const gold = k === 'golden', perch = k === 'perch', body = gold ? '#f6c33b' : perch ? '#b7c94b' : '#9cc3e6', back = gold ? '#d99a12' : perch ? '#6f8a2a' : '#4f7fae';
        g.beginPath(); g.moveTo(-s * .3, 0); g.lineTo(-s * .58, -s * .2); g.quadraticCurveTo(-s * .5, 0, -s * .58, s * .2); g.closePath(); g.fillStyle = shade(gold ? '#fbbf24' : perch ? '#f07c3a' : back); g.fill(); g.stroke();
        if (perch) { g.beginPath(); g.moveTo(-s * .12, -s * .14); g.lineTo(-s * .02, -s * .3); g.lineTo(s * .06, -s * .17); g.lineTo(s * .12, -s * .27); g.lineTo(s * .18, -s * .13); g.closePath(); g.fillStyle = shade('#f07c3a'); g.fill(); g.stroke(); }
        E(0, 0, s * .4, s * (perch ? .19 : .16)); g.fillStyle = shade(body); g.fill(); g.stroke();
        E(-s * .02, -s * .06, s * .3, s * .05); fill(shade(back));
        if (perch) for (const bx of [-.16, -.02, .12]) { g.beginPath(); g.moveTo(s * bx, -s * .15); g.lineTo(s * (bx - .03), s * .14); g.lineWidth = s * .05; g.strokeStyle = shade('#4b5a1e'); g.stroke(); }
        if (gold) { E(s * .02, -s * .02, s * .2, s * .04, -.1); fill('rgba(255,255,255,.7)'); }
        E(s * .25, -s * .03, s * .05, s * .05); fill('#fff'); E(s * .265, -s * .03, s * .025, s * .025); fill(pal.ink);
      } else if (k === 'puffer') {
        g.fillStyle = shade('#e3b23c');
        for (let i = 0; i < 12; i++) { const u = i / 12 * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(u - .18) * s * .3, Math.sin(u - .18) * s * .3); g.lineTo(Math.cos(u) * s * .44, Math.sin(u) * s * .44); g.lineTo(Math.cos(u + .18) * s * .3, Math.sin(u + .18) * s * .3); g.fill(); }
        E(0, 0, s * .33, s * .32); g.fillStyle = shade('#f4d35e'); g.fill(); g.stroke();
        E(0, s * .12, s * .22, s * .14); fill(shade('#fdf0b5'));
        E(s * .13, -s * .08, s * .08, s * .08); fill('#fff'); E(s * .15, -s * .08, s * .04, s * .04); fill(pal.ink);
        E(s * .3, s * .04, s * .04, s * .05); fill(shade('#b45309'));
      } else if (k === 'whale') {
        g.beginPath(); g.moveTo(-s * .38, 0); g.quadraticCurveTo(-s * .5, -s * .02, -s * .62, -s * .16); g.quadraticCurveTo(-s * .56, -s * .02, -s * .62, s * .1); g.quadraticCurveTo(-s * .5, s * .04, -s * .38, s * .06); g.fillStyle = shade('#3f73b3'); g.fill(); g.stroke();
        E(0, 0, s * .44, s * .21); g.fillStyle = shade('#4f86c6'); g.fill(); g.stroke();
        E(s * .06, s * .09, s * .32, s * .09); fill(shade('#dbe9f6'));
        E(s * .26, -s * .05, s * .035, s * .035); fill(pal.ink);
        g.beginPath(); g.arc(s * .3, s * .02, s * .07, .2, 1.3); g.lineWidth = s * .02; g.stroke();
      } else if (k === 'boot') {
        g.beginPath(); g.moveTo(-s * .18, -s * .4); g.lineTo(s * .08, -s * .4); g.lineTo(s * .1, -s * .02); g.quadraticCurveTo(s * .34, s * .02, s * .36, s * .14); g.lineTo(s * .36, s * .2); g.lineTo(-s * .2, s * .2); g.closePath();
        g.fillStyle = shade('#7b4a26'); g.fill(); g.stroke();
        g.fillStyle = shade('#3b2414'); g.fillRect(-s * .2, s * .14, s * .56, s * .07);
        for (let i = 0; i < 3; i++) line([-s * .02, -s * .3 + i * s * .1, s * .1, -s * .26 + i * s * .1], s * .025, shade('#e7d7b5'));
        E(-s * .05, -s * .4, s * .13, s * .03); fill(shade('#5a3519'));
      } else if (k === 'duck') {
        E(0, s * .08, s * .32, s * .19); g.fillStyle = shade('#ffd23f'); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(-s * .26, 0); g.lineTo(-s * .38, -s * .12); g.lineTo(-s * .22, -s * .06); g.fill();
        E(s * .16, -s * .14, s * .15, s * .15); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(s * .28, -s * .16); g.quadraticCurveTo(s * .44, -s * .14, s * .29, -s * .07); g.closePath(); g.fillStyle = shade('#ff8c1a'); g.fill(); g.stroke();
        E(s * .2, -s * .18, s * .03, s * .03); fill(pal.ink);
      }
      g.restore();
    }
    function draw() {
      if (isDark !== dark()) palette();
      g.setTransform(dpr, 0, 0, dpr, 0, -top * dpr);
      g.clearRect(0, top, W, H - top);
      // lanterne (crépuscule) : un halo qui vacille un peu
      const lx = xm - 1.55 * S, ly = yd - 1.25 * S;
      if (isDark) {
        const fl = .85 + Math.sin(T * 7.3) * .05 + Math.sin(T * 13.1) * .04, gr = g.createRadialGradient(lx, ly + .2 * S, 0, lx, ly + .2 * S, 1.9 * S);
        gr.addColorStop(0, `rgba(253,186,116,${.42 * fl})`); gr.addColorStop(.35, `rgba(251,146,60,${.14 * fl})`); gr.addColorStop(1, 'rgba(251,146,60,0)');
        g.fillStyle = gr; g.fillRect(lx - 2 * S, ly - 1.8 * S, 4 * S, 4 * S);
      }
      // ronds dans l'eau (aplatis : on les voit de biais)
      for (const r of ripples) { const q = r.t / 2.2; E(r.x, r.y + 1, r.m * (.15 + q), r.m * (.15 + q) * .26); g.lineWidth = 1.4; g.strokeStyle = `rgba(255,255,255,${(1 - q) * (isDark ? .45 : .7)})`; g.stroke(); }
      // canards partis à la dérive
      for (const f of floaters) { const a = Math.min(1, (24 - f.t) / 4); g.globalAlpha = a; drawCatch('duck', f.x, f.y - .12 * S + Math.sin(f.t * 2) * 1.5, Math.sin(f.t * 1.7) * .08, .8); g.globalAlpha = 1; }
      // le ponton : pieux, tablier vu de côté, planches
      for (let x = xe - .3 * S; x > -S; x -= 1.35 * S) {
        g.fillStyle = pal.woodD; g.fillRect(x, yd, .17 * S, .62 * S);
        g.fillStyle = isDark ? 'rgba(10,18,34,.5)' : 'rgba(30,64,90,.25)'; g.fillRect(x, yd + .5 * S, .17 * S, .12 * S);
        g.fillStyle = isDark ? 'rgba(10,18,34,.3)' : 'rgba(30,64,90,.16)'; g.fillRect(x + Math.sin(T * 1.5 + x) * 1.5, yd + .66 * S, .17 * S, .35 * S); // reflet
      }
      g.fillStyle = pal.wood; g.fillRect(-10, yd - .02 * S, xe + 10, .22 * S);
      g.fillStyle = pal.woodL; g.fillRect(-10, yd - .07 * S, xe + 10, .07 * S);
      g.fillStyle = pal.woodD; for (let x = xe - .38 * S; x > -10; x -= .38 * S) g.fillRect(x, yd - .02 * S, Math.max(1, .025 * S), .22 * S);
      // la lanterne sur son poteau
      g.fillStyle = pal.woodD; g.fillRect(lx - .05 * S, ly - .25 * S, .1 * S, yd - ly + .25 * S);
      line([lx, ly - .22 * S, lx + .28 * S, ly - .22 * S, lx + .28 * S, ly - .1 * S], .04 * S, pal.lamp);
      g.fillStyle = pal.lamp; g.fillRect(lx + .16 * S, ly - .12 * S, .24 * S, .05 * S); g.fillRect(lx + .18 * S, ly + .2 * S, .2 * S, .05 * S);
      g.fillStyle = isDark ? '#fde68a' : shade('#fef3c7'); g.fillRect(lx + .2 * S, ly - .07 * S, .16 * S, .27 * S);
      // le seau (il sursaute quand une prise tombe dedans)
      const hop = T - bucketHop < .35 ? Math.sin((T - bucketHop) / .35 * Math.PI) * .08 * S : 0, bx = xm - .85 * S, by = yd - .07 * S - hop;
      g.beginPath(); g.moveTo(bx - .22 * S, by - .4 * S); g.lineTo(bx + .22 * S, by - .4 * S); g.lineTo(bx + .17 * S, by); g.lineTo(bx - .17 * S, by); g.closePath(); g.fillStyle = pal.bucket; g.fill();
      g.fillStyle = pal.bucketD; g.fillRect(bx - .21 * S, by - .3 * S, .42 * S, .04 * S);
      E(bx, by - .4 * S, .22 * S, .05 * S); fill(pal.bucketD);
      g.beginPath(); g.arc(bx, by - .4 * S, .2 * S, Math.PI * 1.1, Math.PI * 1.9); g.lineWidth = .025 * S; g.strokeStyle = pal.bucketD; g.stroke();
      // le pêcheur : jambes qui pendent au bout du ponton
      const sw = Math.sin(T * 1.3) * .05 * S, knee = { x: xe + .02 * S, y: yd - .1 * S }, ank = { x: xe + .1 * S + sw, y: yd + .36 * S };
      line([xm, yd - .14 * S, knee.x, knee.y, ank.x, ank.y], .2 * S, pal.pants);
      E(ank.x + .08 * S, ank.y + .04 * S, .14 * S, .08 * S); fill(pal.boot);
      // le buste (il respire), le bras de derrière, la tête, le bob, le bras de devant
      const br = Math.sin(T * 1.6) * .015 * S, exc = st === 'show' && kind === 'whale' ? Math.abs(Math.sin((T - t0) * 9)) * .04 * S : 0;
      const h = hands(), sh = { x: xm + .1 * S, y: yd - .72 * S - br };
      line([sh.x - .05 * S, sh.y + .05 * S, xm + .25 * S, yd - .4 * S, h.x - .05 * S, h.y + .02 * S], .12 * S, pal.coatD);
      g.beginPath(); g.moveTo(xm - .24 * S, yd - .04 * S); g.lineTo(xm + .26 * S, yd - .04 * S); g.lineTo(xm + .22 * S, yd - .78 * S - br); g.quadraticCurveTo(xm + .02 * S, yd - .9 * S - br, xm - .16 * S, yd - .78 * S - br); g.closePath();
      g.fillStyle = pal.coat; g.fill(); g.lineWidth = Math.max(1, .025 * S); g.strokeStyle = pal.coatD; g.stroke();
      line([xm + .02 * S, yd - .66 * S, xm + .04 * S, yd - .2 * S], .02 * S, pal.coatD);
      const hx = xm + .06 * S, hy = yd - 1.03 * S - br - exc;
      E(hx, hy, .24 * S, .24 * S); fill(pal.skin);
      g.beginPath(); g.moveTo(hx - .15 * S, hy + .06 * S); g.quadraticCurveTo(hx + .04 * S, hy + .15 * S, hx + .22 * S, hy + .1 * S); g.quadraticCurveTo(hx + .16 * S, hy + .36 * S, hx - .02 * S, hy + .32 * S); g.quadraticCurveTo(hx - .17 * S, hy + .22 * S, hx - .15 * S, hy + .06 * S); fill(pal.beard);
      E(hx + .25 * S, hy + .04 * S, .075 * S, .065 * S); fill(pal.skinD);
      E(hx + .05 * S, hy + .02 * S, .05 * S, .035 * S); fill(isDark ? 'rgba(244,114,182,.18)' : 'rgba(244,114,182,.35)');
      E(hx + .14 * S, hy - .03 * S, .03 * S, st === 'show' && kind !== 'boot' && kind !== 'duck' ? .048 * S : .03 * S); fill(pal.ink);
      g.beginPath(); g.arc(hx, hy - .15 * S, .24 * S, Math.PI, 0); fill(pal.hat);
      E(hx + .03 * S, hy - .15 * S, .42 * S, .065 * S); fill(pal.hatD);
      // la canne (courbée selon bend) et le bras de devant qui la tient
      const tp = tipOf(), mx = (h.x + tp.x) / 2, my = (h.y + tp.y) / 2, nx = -Math.sin(theta), ny = Math.cos(theta);
      g.beginPath(); g.moveTo(h.x - Math.cos(theta) * .35 * S, h.y - Math.sin(theta) * .35 * S); g.quadraticCurveTo(mx + nx * bend * .5, my + ny * bend * .5, tp.x, tp.y); g.lineWidth = Math.max(1.5, .045 * S); g.strokeStyle = pal.rod; g.stroke();
      line([sh.x + .04 * S, sh.y + .02 * S, xm + .34 * S, yd - .38 * S, h.x, h.y], .13 * S, pal.coat);
      E(h.x, h.y, .07 * S, .07 * S); fill(pal.skin);
      // le fil : vers le bouchon (un peu de mou), vers la prise (tendu), ou rien pendant le lancer
      const c = catchPos(), lc = isDark ? 'rgba(226,232,240,.55)' : 'rgba(30,41,59,.55)';
      g.lineWidth = 1; g.strokeStyle = lc; g.beginPath(); g.moveTo(tp.x, tp.y);
      if (c && st !== 'stash') g.lineTo(c.x, c.y);
      else if (st === 'stash' && c) g.lineTo(c.x, c.y);
      else if (bob.on) { const sag = st === 'idle' ? .35 * S : .1 * S; g.quadraticCurveTo((tp.x + bob.x) / 2, Math.max(tp.y, bob.y) + sag * (cast ? 0 : 1), bob.x, bob.y - .06 * S); }
      g.stroke();
      // le bouchon : rouge dessus, blanc dessous, à moitié dans l'eau
      if (bob.on && !c) {
        const r = .085 * S;
        g.save(); g.beginPath(); g.rect(bob.x - r * 2, bob.y - r * 3, r * 4, cast ? r * 6 : r * 3 + .5); g.clip();
        E(bob.x, bob.y - r * .3, r, r * 1.15); fill('#f8fafc'); g.beginPath(); g.ellipse(bob.x, bob.y - r * .3, r, r * 1.15, 0, Math.PI, 0); fill('#e8423f');
        g.restore();
        E(bob.x, bob.y + 1, r * 1.6, r * .4); g.lineWidth = 1; g.strokeStyle = isDark ? 'rgba(255,255,255,.3)' : 'rgba(255,255,255,.6)'; g.stroke();
      }
      // la prise
      if (c) {
        const vertical = !(kind === 'boot' || kind === 'duck'), s = SIZE[kind] * S;
        const ang = (vertical ? -Math.PI / 2 : 0) + (c.a || 0) + (st === 'show' && vertical ? Math.sin((T - t0) * 14) * .12 * Math.exp(-(T - t0) * .6) : 0);
        const off = vertical ? s * .42 : s * .3; // le fil tient la prise par la bouche (ou par le lacet)
        drawCatch(kind, c.x - Math.sin(c.a || 0) * off * 0, c.y + off, ang, c.s);
        if (kind === 'whale' && st === 'show') for (let i = 0; i < 3; i++) { const q = ((T - t0) * 1.5 + i / 3) % 1; E(c.x + (i - 1) * .12 * S * q, c.y + off - s * .5 - q * .5 * S, .04 * S, .04 * S); fill(`rgba(219,234,254,${1 - q})`); }
      }
      // éclaboussures et étincelles
      g.fillStyle = isDark ? 'rgba(219,234,254,.8)' : 'rgba(255,255,255,.95)';
      for (const d of drops) { E(d.x, d.y, .03 * S, .045 * S); g.fill(); }
      for (const s of sparks) { const q = s.t / .8, r = .09 * S * Math.sin(q * Math.PI); g.save(); g.translate(s.x, s.y); g.rotate(q); g.fillStyle = `rgba(254,240,138,${1 - q})`; g.beginPath(); g.moveTo(0, -r); g.lineTo(r * .25, -r * .25); g.lineTo(r, 0); g.lineTo(r * .25, r * .25); g.lineTo(0, r); g.lineTo(-r * .25, r * .25); g.lineTo(-r, 0); g.lineTo(-r * .25, -r * .25); g.fill(); g.restore(); }
      // la bulle « ! » (doré, baleine) ou « ? » (botte, canard)
      const say = kind === 'whale' || kind === 'golden' ? '!' : kind === 'boot' || kind === 'duck' ? '?' : '';
      if (say && (st === 'show' || st === 'stash')) {
        const q = st === 'show' ? clamp((T - t0) / .3, 0, 1) : 1 - clamp((T - t0) / .4, 0, 1), k = q < 1 && st === 'show' ? 1 + Math.sin(q * Math.PI) * .25 : 1;
        const x = hx + .5 * S, y = hy - .55 * S, w = .36 * S * k;
        g.globalAlpha = q; g.fillStyle = isDark ? '#e2e8f0' : '#fff';
        g.beginPath(); g.roundRect ? g.roundRect(x - w / 2, y - w / 2, w, w, w * .3) : g.rect(x - w / 2, y - w / 2, w, w); g.fill();
        g.beginPath(); g.moveTo(x - w * .25, y + w * .4); g.lineTo(x - w * .45, y + w * .75); g.lineTo(x, y + w * .45); g.fill();
        g.fillStyle = say === '!' ? '#dc2626' : '#334155'; g.font = `800 ${Math.round(w * .78)}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(say, x, y + w * .04);
        g.globalAlpha = 1;
      }
    }
    const lp = loop({ alive: () => alive && cv.c.isConnected, frame(t, dt) { if (dt) update(dt); draw(); } });
    let rt = 0;
    const onResize = () => { clearTimeout(rt); rt = setTimeout(() => { geo(); bob.x = bob0.x; bob.y = bob0.y; lp.draw(); }, 200); };
    addEventListener('resize', onResize);
    palette(); geo(); bob.x = bob0.x; bob.y = bob0.y;
    if (still()) lp.draw(); else lp.start();
    return {
      alive: () => alive && cv.c.isConnected,
      stop() { alive = false; lp.stop(); clearTimeout(rt); removeEventListener('resize', onResize); cv.c.remove(); },
      roll(tier, n, rank) {
        if (!(rank >= 4) || still()) return;
        boost = Math.max(boost, rank);
        if (st === 'idle') nextBite = Math.min(nextBite, T + .5);
      },
      // pour les films de vérification (review) : forcer une prise ; purement visuel
      _debug: (force) => { if (force) { kind = force; boost = 0; go('nibble'); } return { st, kind, T, nextBite }; },
    };
  };

  /* ===============================================================================================================
   * Six fonds d'idées de joueurs (2026-11-01) : Farm, Keyboard ASMR, Thunderstorm, Solar System, Meteor Shower, Party.
   * Même échafaudage pour les six (stage) : le ciel ou le fond uni est en CSS (.wp-<id>, repris par l'aperçu de la
   * boutique) ; un canevas « décor » est peint une seule fois (au redimensionnement et au changement de thème), et un
   * canevas « vie » est redessiné à chaque image, sur tout l'écran ou sur une bande (S.fgTop, S.fgH). Avec lazy, il ne
   * l'est que si quelque chose bouge (le clavier). Mouvement réduit et mode performance : une image fixe, redessinée au
   * redimensionnement, au changement de thème et après un tirage.
   */
  const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // un clic sur le fond lui-même, jamais sur le jeu : même règle que les bulles ASMR (js/app.js)
  const onBackground = t => { const r = doc.documentElement; return t === doc.body || t === r || t.id === 'app' || (r.classList.contains('wall-trying') && !t.closest('.wall-try-bar')); };
  const rr = (g, x, y, w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h / 2)); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const ell = (g, x, y, rx, ry, a) => { g.beginPath(); g.ellipse(x, y, Math.max(.01, rx), Math.max(.01, ry), a || 0, 0, Math.PI * 2); };
  const mixHex = (hex, to, k) => { const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16); const c = s => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k); return `rgb(${c(16)},${c(8)},${c(0)})`; };
  // Un ciel d'étoiles au hasard (un motif CSS répété se voyait en grille) : peint sur le décor ; rgb sans « rgba( ».
  function starfield(g, W, H, n, seed, rgb, a) {
    const r = seeded(seed);
    for (let i = 0; i < n; i++) {
      const x = r() * W, y = r() * H, k = r(), rad = .5 + k * k * 1.1;
      g.fillStyle = `rgba(${rgb},${(a * (.35 + .65 * r())).toFixed(3)})`; ell(g, x, y, rad, rad); g.fill();
    }
  }
  // Quelques étoiles qui scintillent (redessinées à chaque image : une trentaine de points, rien de cher).
  const twinklers = (n, maxY) => Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random() * maxY, ph: Math.random() * 7, sp: rnd(.6, 1.6), r: rnd(.9, 1.6) }));
  function twinkle(g, list, W, H, rgb, a, T) {
    for (const s of list) { const k = .5 + .5 * Math.sin(T * s.sp + s.ph); g.fillStyle = `rgba(${rgb},${(a * k).toFixed(3)})`; ell(g, s.x * W, s.y * H, s.r * (.7 + .5 * k), s.r * (.7 + .5 * k)); g.fill(); }
  }
  function stage(layer, pre, h) {
    const bg = canvas(layer, pre + '-bg', 1.5), fg = canvas(layer, pre + '-fg', 1.5);
    const S = { W: 1, H: 1, T: 0, dark: dark(), still: still(), fgTop: 0, fgH: 0, dirty: true };
    let alive = true, rt = 0;
    const scaled = cv => { const k = cv.c.width / Math.max(1, cv.c.clientWidth); cv.g.setTransform(k, 0, 0, k, 0, 0); };
    function layout() {
      S.W = innerWidth; S.H = innerHeight; S.dark = dark(); S.still = still(); S.fgTop = 0; S.fgH = 0;
      h.layout(S);
      fg.c.style.top = S.fgTop + 'px'; fg.c.style.height = (S.fgH || S.H - S.fgTop) + 'px';
      bg.fit(); fg.fit(); scaled(bg); scaled(fg);
      bg.g.clearRect(0, 0, S.W, S.H);
      if (h.paint) h.paint(S, bg.g);
      S.dirty = true;
    }
    function draw() {
      const g = fg.g;
      g.clearRect(0, 0, S.W, S.fgH || S.H - S.fgTop);
      g.save(); g.translate(0, -S.fgTop); h.draw(S, g); g.restore();
    }
    const lp = loop({ alive: () => alive && fg.c.isConnected, frame(t, dt) {
      if (dt && S.still) return; // passé en mouvement réduit ou en mode performance : l'image fixe suffit
      const t0 = performance.now();
      S.T += dt;
      if (h.update && dt) h.update(S, dt);
      if (h.lazy && dt && !S.dirty) return;
      S.dirty = false;
      draw();
      S.ms = (S.ms || 0) * .95 + (performance.now() - t0) * .05; // temps moyen d'une image (tools/wall-preview.mjs)
    } });
    // thème clair / sombre ou mode performance changés : on repeint le décor
    const mo = new MutationObserver(() => {
      if (dark() === S.dark && still() === S.still) return;
      layout(); lp.draw(); if (!S.still) lp.start();
    });
    mo.observe(doc.documentElement, { attributes: true, attributeFilter: ['class'] });
    const onResize = () => { clearTimeout(rt); rt = setTimeout(() => { layout(); lp.draw(); }, 200); };
    addEventListener('resize', onResize);
    layout();
    if (S.still) lp.draw(); else lp.start();
    return {
      S,
      redraw() { S.dirty = true; if (S.still) lp.draw(); },
      // repeindre aussi le décor (après un changement que paint dessine, comme une fissure de Cracked Screen)
      repaint() { layout(); lp.draw(); },
      alive: () => alive && fg.c.isConnected,
      stop() { alive = false; lp.stop(); mo.disconnect(); clearTimeout(rt); removeEventListener('resize', onResize); if (h.stop) h.stop(); bg.c.remove(); fg.c.remove(); },
      roll(tier, n, rank) { if (h.roll) h.roll(S, tier, n, rank); if (S.still) lp.draw(); },
      // pour les films de vérification : forcer un évènement (purement visuel)
      _debug: (...a) => (h.debug ? h.debug(S, ...a) : S),
    };
  }

  /* ===============================================================================================================
   * Fonds d'idées de joueurs du 2026-11-05 (tri de Sacha), lot « ciel et espace » : Blue Skies, Milky Way, Sky Gate,
   * et la bille lumineuse d'Aether. Même échafaudage (stage) que la ferme ; chaque fond garde une zone calme derrière le
   * haut du site (calm) pour que le texte posé sur le fond reste lisible.
   */
  // Une zone plus calme derrière le haut du site (le nombre, le slogan, les réglages du tirage) : un voile très doux de la
  // couleur du ciel, sans bord visible. rgb sans « rgba( ».
  // Le texte posé sur le fond descend jusqu'à ~58 % de la hauteur sur ordinateur, ~75 % en portrait : la zone est plus haute et plus large.
  function calm(g, S, rgb, a) {
    const portrait = S.H > S.W, cx = S.W / 2, cy = S.H * (portrait ? .38 : .32), rx = Math.max(S.W * (portrait ? .62 : .4), 280), ry = S.H * (portrait ? .42 : .36);
    g.save(); g.translate(cx, cy); g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(.6, `rgba(${rgb},${(a * .75).toFixed(3)})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore();
  }
  // La même zone calme, en élément CSS posé par-dessus les canevas : pour les fonds dont tout le décor bouge (repeindre ce
  // grand dégradé à chaque image coûtait plus que le reste du dessin). Retirée par stop() de la scène.
  // k agrandit la zone (pour un décor très chargé, comme la carte du monde).
  function calmEl(layer, S, rgb, a, k = 1) {
    const portrait = S.H > S.W, cx = S.W / 2, cy = S.H * (portrait ? .38 : .32), rx = Math.max(S.W * (portrait ? .62 : .4), 280) * k, ry = S.H * (portrait ? .42 : .36) * k;
    let el = layer.querySelector(':scope > .wcalm');
    if (!el) { el = doc.createElement('i'); el.className = 'wcalm'; layer.appendChild(el); }
    el.style.cssText = `left:${(cx - rx).toFixed(0)}px;top:${(cy - ry).toFixed(0)}px;width:${(rx * 2).toFixed(0)}px;height:${(ry * 2).toFixed(0)}px;background:radial-gradient(closest-side,rgba(${rgb},${a}),rgba(${rgb},${(a * .75).toFixed(3)}) 60%,rgba(${rgb},0))`;
    return el;
  }
  // 0 hors de la zone du texte (celle de calm), jusqu'à 1 en son centre : pour y semer moins de détails
  function quiet(S, x, y) {
    const portrait = S.H > S.W, rx = Math.max(S.W * (portrait ? .62 : .4), 280), ry = S.H * (portrait ? .42 : .36);
    return Math.max(0, 1 - Math.hypot((x - S.W / 2) / rx, (y - S.H * (portrait ? .38 : .32)) / ry));
  }
  const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * .87; // à peu près normale, écart 0,5

  /* ---------------------------------------------------------------------------------------------------------------
   * ✈️ Blue Skies (idée d'IXOLAF2, 2026-10-27) : « un fond de ciel avec des avions qui passent de temps en temps ».
   * Un grand ciel bleu, des cumulus sur trois plans qui défilent à des vitesses différentes (la profondeur), le soleil en
   * haut à droite. Toutes les 10 à 18 s un avion passe : un long-courrier très haut qui laisse une traînée de
   * condensation (elle s'élargit et s'efface), ou un petit avion à hélice plus bas qui tire une banderole. Thème sombre :
   * la même chose la nuit, nuages éclairés par la lune, avions en silhouette avec leurs feux (feu de position, flash
   * blanc, gyrophare rouge) et les hublots allumés. Livrées inventées, aucune compagnie.
   */
  SCENES.blueskies = layer => {
    const R = Math.random;
    let G = {}, clouds = [], planes = [], next = rnd(1.2, 2.5);
    const tw = twinklers(34, .75);
    // un cumulus peint une fois hors écran : des boules posées sur une base plate, le haut éclairé, le dessous plus gris
    function puff(seed, w, S) {
      const r = seeded(seed), h = Math.round(w * .55), cv = doc.createElement('canvas');
      cv.width = w; cv.height = h;
      const g = cv.getContext('2d'), base = h * .86, n = 6 + Math.floor(r() * 4);
      const top = S.dark ? '#5a6890' : '#ffffff', mid = S.dark ? '#3a466c' : '#f6f9fd', low = S.dark ? '#26304f' : '#dce6f1';
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1), rad = w * (.1 + .13 * Math.sin(k * Math.PI) + r() * .05), x = w * (.16 + .68 * k) + (r() - .5) * w * .06, y = base - rad * (.35 + r() * .5);
        const gr = g.createRadialGradient(x - rad * .25, y - rad * .45, rad * .1, x, y, rad * 1.05);
        gr.addColorStop(0, top); gr.addColorStop(.6, mid); gr.addColorStop(1, low);
        ell(g, x, y, rad, rad); g.fillStyle = gr; g.fill();
      }
      // la base plate (et l'ombre du dessous)
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fillRect(0, base, w, h);
      g.globalCompositeOperation = 'source-atop';
      const sh = g.createLinearGradient(0, base - h * .45, 0, base); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, S.dark ? 'rgba(10,14,30,.45)' : 'rgba(120,145,175,.18)');
      g.fillStyle = sh; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
      return cv;
    }
    // trois plans : loin (petits, pâles, lents), milieu, près (grands, plus rapides)
    // (le haut de l'écran reste un ciel dégagé, derrière le texte du site : c'est là que passent les avions de ligne)
    const PLANES = [{ k: .13, a: .55, v: 3.5, n: 7, y: [.44, .66] }, { k: .21, a: .82, v: 8, n: 5, y: [.56, .84] }, { k: .32, a: .96, v: 15, n: 3, y: [.74, 1.02] }];
    function newCloud(S, p, x) {
      const w = Math.round(clamp(Math.max(S.W, S.H) * p.k * rnd(.75, 1.25), 60, 640));
      return { p, w, img: null, seed: 1 + Math.floor(R() * 9999), x: x == null ? -w : x, y: S.H * rnd(p.y[0], p.y[1]), v: p.v * rnd(.8, 1.2) * G.u / 6 };
    }
    // ----- les avions (dessinés vers la droite ; dir = -1 les retourne)
    function jet(g, S, L, T) {
      const h = L * .1, D = S.dark;
      const body = D ? '#1c2440' : '#f8fafc', belly = D ? '#121830' : '#d5dee9', wing = D ? '#161d36' : '#c7d2e0', fin = D ? '#202a4a' : '#0f8f8c';
      // l'aile et le stabilisateur du fond, derrière le fuselage
      g.fillStyle = D ? '#121830' : '#b9c6d6';
      g.beginPath(); g.moveTo(L * .05, -h * .2); g.lineTo(-L * .1, -h * 1.5); g.lineTo(-L * .17, -h * 1.5); g.lineTo(-L * .07, -h * .2); g.fill();
      g.beginPath(); g.moveTo(-L * .36, -h * .35); g.lineTo(-L * .45, -h * 1.05); g.lineTo(-L * .49, -h * 1.05); g.lineTo(-L * .45, -h * .35); g.fill();
      // la dérive
      g.fillStyle = fin; g.beginPath(); g.moveTo(-L * .3, -h * .45); g.lineTo(-L * .45, -h * 2.4); g.lineTo(-L * .51, -h * 2.4); g.lineTo(-L * .5, -h * .5); g.fill();
      // le fuselage : nez arrondi, queue relevée
      g.beginPath();
      g.moveTo(L * .5, h * .05);
      g.bezierCurveTo(L * .5, -h * .4, L * .45, -h * .5, L * .36, -h * .5);
      g.lineTo(-L * .3, -h * .5); g.lineTo(-L * .5, -h * .62); g.lineTo(-L * .5, -h * .3);
      g.bezierCurveTo(-L * .42, h * .2, -L * .32, h * .5, -L * .22, h * .5);
      g.lineTo(L * .36, h * .5);
      g.bezierCurveTo(L * .46, h * .5, L * .5, h * .35, L * .5, h * .05);
      g.closePath();
      g.fillStyle = body; g.fill();
      g.save(); g.clip(); g.fillStyle = belly; g.fillRect(-L * .6, h * .12, L * 1.2, h); if (!D) { g.fillStyle = fin; g.fillRect(-L * .6, -h * .05, L * 1.2, h * .1); } g.restore();
      // la nuit, le dessus du fuselage éclairé par la lune (sinon l'avion disparaît dans le ciel)
      if (D) { g.strokeStyle = 'rgba(203,213,225,.55)'; g.lineWidth = Math.max(1, h * .14); g.beginPath(); g.moveTo(L * .4, -h * .48); g.lineTo(-L * .3, -h * .48); g.lineTo(-L * .47, -h * 2.35); g.stroke(); }
      // hublots (allumés la nuit) et poste de pilotage
      g.fillStyle = D ? 'rgba(253,224,140,.85)' : '#475569';
      for (let x = -L * .26; x < L * .33; x += L * .034) g.fillRect(x, -h * .3, Math.max(1, L * .012), Math.max(1, h * .2));
      g.fillStyle = D ? 'rgba(253,224,140,.6)' : '#334155'; g.beginPath(); g.moveTo(L * .43, -h * .32); g.lineTo(L * .48, -h * .18); g.lineTo(L * .42, -h * .18); g.fill();
      // l'aile du premier plan et son réacteur
      g.fillStyle = wing; g.beginPath(); g.moveTo(L * .1, h * .25); g.lineTo(-L * .12, h * 2.1); g.lineTo(-L * .2, h * 2.1); g.lineTo(-L * .06, h * .3); g.fill();
      g.fillStyle = D ? '#0d1226' : '#94a3b8'; rr(g, -L * .04, h * .55, L * .13, h * .55, h * .27); g.fill();
      g.fillStyle = D ? '#121830' : '#b9c6d6'; g.beginPath(); g.moveTo(-L * .38, h * .1); g.lineTo(-L * .47, h * .8); g.lineTo(-L * .5, h * .8); g.lineTo(-L * .47, h * .1); g.fill();
      if (D) lights(g, T, -L * .2, h * 2.1, L * .02, -L * .32, -h * .52);
    }
    function prop(g, S, L, T) {
      const h = L * .15, D = S.dark;
      const body = D ? '#1c2440' : '#ef4444', stripe = D ? '#28335a' : '#ffffff', wing = D ? '#161d36' : '#fbfbfb';
      g.fillStyle = D ? '#121830' : '#e5e7eb';
      g.beginPath(); g.moveTo(-L * .34, -h * .2); g.lineTo(-L * .44, -h * .7); g.lineTo(-L * .48, -h * .7); g.lineTo(-L * .45, -h * .2); g.fill();
      g.fillStyle = body; g.beginPath(); g.moveTo(-L * .28, -h * .4); g.lineTo(-L * .44, -h * 1.7); g.lineTo(-L * .5, -h * 1.7); g.lineTo(-L * .48, -h * .3); g.fill();
      g.beginPath(); g.moveTo(L * .42, -h * .3); g.lineTo(L * .2, -h * .55); g.lineTo(-L * .3, -h * .35); g.lineTo(-L * .5, -h * .25); g.lineTo(-L * .5, h * .05); g.lineTo(-L * .2, h * .4); g.lineTo(L * .32, h * .45); g.lineTo(L * .42, h * .25); g.closePath();
      g.fillStyle = body; g.fill();
      g.save(); g.clip(); g.fillStyle = stripe; g.fillRect(-L * .6, -h * .02, L * 1.2, h * .14); g.restore();
      // la verrière, l'aile haute, les roues
      g.fillStyle = D ? 'rgba(253,224,140,.55)' : '#bfe3f7'; g.beginPath(); g.moveTo(L * .2, -h * .5); g.lineTo(L * .05, -h * .95); g.lineTo(-L * .08, -h * .95); g.lineTo(-L * .06, -h * .45); g.fill();
      g.fillStyle = wing; rr(g, -L * .2, -h * 1.12, L * .4, h * .22, h * .1); g.fill();
      g.strokeStyle = D ? '#0d1226' : '#475569'; g.lineWidth = Math.max(1, L * .012);
      g.beginPath(); g.moveTo(L * .12, h * .4); g.lineTo(L * .16, h * .85); g.stroke();
      g.fillStyle = D ? '#0d1226' : '#1f2937'; ell(g, L * .17, h * .9, h * .2, h * .2); g.fill();
      // l'hélice : un disque flou qui papillote
      g.fillStyle = D ? 'rgba(148,163,184,.25)' : 'rgba(30,41,59,.22)'; ell(g, L * .45, 0, L * .02, h * (.9 + .15 * Math.sin(T * 40))); g.fill();
      g.fillStyle = D ? '#28335a' : '#1f2937'; ell(g, L * .44, 0, L * .03, h * .14); g.fill();
      if (D) lights(g, T, -L * .2, -h * 1.05, L * .02, -L * .47, -h * 1.7);
    }
    // feux la nuit : feu de position vert au bout de l'aile, flash blanc double, gyrophare rouge sur la dérive
    function lights(g, T, wx, wy, r, bx, by) {
      const glow = (x, y, c, a, k) => { const gr = g.createRadialGradient(x, y, 0, x, y, r * k); gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - r * k, y - r * k, r * k * 2, r * k * 2); };
      glow(wx, wy, '74,222,128', .9, 3);
      const f = T % 1.3; if (f < .06 || (f > .16 && f < .22)) glow(wx - r * 2, wy, '255,255,255', 1, 7);
      if ((T + .4) % 1 < .18) glow(bx, by, '248,113,113', .95, 4);
    }
    // une banderole qui ondule derrière le petit avion (texte du jeu, aucune marque)
    function banner(g, S, L, T) {
      const D = S.dark, h = L * .26, w = L * 1.7, x0 = -L * .62, gap = L * .5, n = 14;
      g.strokeStyle = D ? 'rgba(148,163,184,.5)' : 'rgba(51,65,85,.6)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(-L * .48, -h * .1); g.lineTo(x0 - gap, 0); g.stroke();
      const top = [], bot = [];
      for (let i = 0; i <= n; i++) { const k = i / n, x = x0 - gap - k * w, y = Math.sin(T * 5 - k * 6) * h * .16 * k; top.push([x, y - h / 2]); bot.push([x, y + h / 2]); }
      g.beginPath(); top.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); bot.reverse().forEach(([x, y]) => g.lineTo(x, y)); g.closePath();
      g.fillStyle = D ? 'rgba(203,213,225,.8)' : '#fffdf5'; g.fill();
      g.strokeStyle = D ? 'rgba(248,113,113,.7)' : '#ef4444'; g.lineWidth = Math.max(1, h * .07); g.stroke();
      return { x: x0 - gap - w / 2, h };
    }
    function spawn(S) {
      const dir = R() < .5 ? 1 : -1, big = R() < .4;
      const L = G.u * (big ? rnd(12, 14) : rnd(12, 15)), y = big ? S.H * rnd(.6, .78) : S.H * rnd(.14, .34);
      const cross = big ? rnd(22, 28) : rnd(17, 23), span = S.W + L * (big ? 6 : 3);
      planes.push({ kind: big ? 'prop' : 'jet', dir, L, y, x: dir > 0 ? -L * (big ? 4 : 1.5) : S.W + L * (big ? 4 : 1.5), v: span / cross, trail: [], tt: 0, ph: R() * 7 });
    }
    const st = stage(layer, 'wbs', {
      layout(S) {
        G = { u: clamp(Math.min(S.W, S.H) / 100, 3.6, 11) };
        if (!clouds.length) for (const p of PLANES) for (let i = 0; i < p.n; i++) clouds.push(newCloud(S, p, R() * (S.W + 300) - 150));
        for (const c of clouds) { c.img = puff(c.seed, c.w, S); c.y = clamp(c.y, 0, S.H); }
      },
      paint(S, g) {
        if (S.dark) {
          starfield(g, S.W, S.H * .8, Math.round(S.W * S.H / 3200), 17, '226,232,240', .7);
          // la lune, en haut à droite
          const mx = S.W * .84, my = S.H * .14, mr = G.u * 3.2;
          const halo = g.createRadialGradient(mx, my, mr, mx, my, mr * 7); halo.addColorStop(0, 'rgba(203,213,225,.18)'); halo.addColorStop(1, 'rgba(203,213,225,0)');
          g.fillStyle = halo; g.fillRect(mx - mr * 7, my - mr * 7, mr * 14, mr * 14);
          const mg = g.createRadialGradient(mx - mr * .3, my - mr * .3, mr * .2, mx, my, mr); mg.addColorStop(0, '#f8fafc'); mg.addColorStop(1, '#cbd5e1');
          ell(g, mx, my, mr, mr); g.fillStyle = mg; g.fill();
          g.fillStyle = 'rgba(148,163,184,.35)'; ell(g, mx + mr * .3, my - mr * .2, mr * .22, mr * .22); g.fill(); ell(g, mx - mr * .25, my + mr * .35, mr * .15, mr * .15); g.fill();
          calm(g, S, '11,18,40', .35);
        } else {
          const sx = S.W * .86, sy = S.H * .12, sr = G.u * 4;
          const halo = g.createRadialGradient(sx, sy, sr * .5, sx, sy, sr * 9); halo.addColorStop(0, 'rgba(255,251,225,.85)'); halo.addColorStop(.25, 'rgba(255,247,200,.35)'); halo.addColorStop(1, 'rgba(255,247,200,0)');
          g.fillStyle = halo; g.fillRect(sx - sr * 9, sy - sr * 9, sr * 18, sr * 18);
          ell(g, sx, sy, sr, sr); g.fillStyle = '#fffbea'; g.fill();
          calm(g, S, '246,251,255', .8);
        }
      },
      update(S, dt) {
        for (const c of clouds) { c.x += c.v * dt; if (c.x > S.W + 20) { Object.assign(c, newCloud(S, c.p)); c.img = puff(c.seed, c.w, S); } }
        if (S.T > next && planes.length < 2) { spawn(S); next = S.T + rnd(10, 18); }
        for (const p of planes) {
          p.x += p.v * p.dir * dt; p.tt += dt;
          // la traînée : un point toutes les 0,08 s derrière le réacteur, qui dérive un peu avec le vent
          if (p.kind === 'jet' && p.tt > .08) { p.tt = 0; p.trail.push({ x: p.x - p.dir * p.L * .5, y: p.y + p.L * .02, t: S.T }); }
          for (const q of p.trail) q.x += 3 * dt;
          while (p.trail.length && S.T - p.trail[0].t > 9) p.trail.shift();
        }
        planes = planes.filter(p => (p.dir > 0 ? p.x < S.W + p.L * 6 : p.x > -p.L * 6) || p.trail.length);
      },
      draw(S, g) {
        if (S.dark) twinkle(g, tw, S.W, S.H, '255,255,255', .8, S.T);
        const cloudsOf = i => { for (const c of clouds) if (c.p === PLANES[i]) { g.globalAlpha = c.p.a; g.drawImage(c.img, c.x, c.y - c.img.height * .86); } g.globalAlpha = 1; };
        cloudsOf(0);
        // les traînées, puis les avions hauts
        for (const p of planes) {
          // par tronçons de 6 points (largeur et opacité constantes par tronçon) : pas de pointillés aux raccords
          const tr = p.trail;
          g.lineCap = 'butt'; g.lineJoin = 'round';
          for (let i = 0; i < tr.length - 1; i += 6) {
            const age = S.T - tr[i].t, a = (S.dark ? .32 : .8) * Math.max(0, 1 - age / 9);
            if (a <= 0) continue;
            g.strokeStyle = S.dark ? `rgba(203,213,225,${a.toFixed(3)})` : `rgba(255,255,255,${a.toFixed(3)})`;
            g.lineWidth = G.u * (.2 + age * .17);
            g.beginPath(); g.moveTo(tr[i].x, tr[i].y); for (let j = i + 1; j <= Math.min(i + 6, tr.length - 1); j++) g.lineTo(tr[j].x, tr[j].y); g.stroke();
          }
        }
        for (const p of planes) if (p.kind === 'jet') { g.save(); g.translate(p.x, p.y + Math.sin(S.T * .7 + p.ph) * G.u * .1); g.scale(p.dir, 1); jet(g, S, p.L, S.T); g.restore(); }
        cloudsOf(1);
        for (const p of planes) if (p.kind === 'prop') {
          g.save(); g.translate(p.x, p.y + Math.sin(S.T * 1.1 + p.ph) * G.u * .3); g.scale(p.dir, 1); g.rotate(Math.sin(S.T * 1.1 + p.ph + 1.2) * .03);
          const b = banner(g, S, p.L, S.T);
          // le texte de la banderole, toujours à l'endroit (même quand l'avion va vers la gauche)
          g.save(); g.translate(b.x, Math.sin(S.T * 5 - 3) * b.h * .08); g.scale(p.dir, 1);
          g.fillStyle = S.dark ? '#1e293b' : '#1e3a8a'; g.font = `800 ${Math.round(b.h * .62)}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText('ROLL ∞', 0, b.h * .04); g.restore();
          prop(g, S, p.L, S.T); g.restore();
        }
        cloudsOf(2);
      },
      debug(S, what) { if (what === 'jet' || what === 'prop') { const n = planes.length; spawn(S); const p = planes[n]; p.kind = what; p.L = G.u * (what === 'prop' ? 13 : 13); p.y = S.H * (what === 'prop' ? .7 : .2); p.x = S.W * .3; p.dir = 1; } return { planes: planes.length }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🌌 Milky Way (idée de Ggggssnoop, 2026-10-29) : « un fond Voie lactée ». Un ciel de campagne sans lune : la Voie
   * lactée traverse l'écran en diagonale, avec son cœur orangé en bas à gauche, ses bandes de poussière sombres et des
   * milliers d'étoiles (peintes une fois). Au premier plan, des collines et des sapins en silhouette, une petite tente
   * éclairée. Une trentaine d'étoiles scintillent, une étoile filante passe de temps en temps et un satellite traverse
   * lentement le ciel. Thème clair : la même Voie lactée sur une carte du ciel imprimée (papier crème, encre bleue).
   * Identifiant « milkynight » : « milkyway » est déjà un skin.
   */
  SCENES.milkynight = layer => {
    let G = {}, meteor = null, nextMet = rnd(3, 6), sat = null, nextSat = rnd(8, 14);
    const tw = twinklers(40, .82);
    // un point le long de la bande : t de 0 (en bas à gauche) à 1, n l'écart perpendiculaire en largeurs de bande
    const at = (t, n) => ({ x: G.ax + (G.bx - G.ax) * t + G.px * n * G.wid, y: G.ay + (G.by - G.ay) * t + G.py * n * G.wid });
    // les bandes de poussière : deux filaments sombres qui serpentent le long du milieu de la bande
    const lane = t => [Math.sin(t * 9 + 1) * .12 + .05, Math.sin(t * 6 + 3) * .14 - .25];
    const inLane = (t, n) => lane(t).some(c => Math.abs(n - c) < .07 + .05 * Math.sin(t * 17));
    function land(g, S) {
      const { W, H } = S, hz = G.hz, u = G.u, ink = S.dark ? '#02030a' : '#34466e', ground = S.dark ? '#02030a' : '#e6dcc2', line = S.dark ? null : 'rgba(43,58,94,.55)';
      g.fillStyle = S.dark ? '#05070f' : '#efe7d1';
      g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, hz - u * (3 + 2.4 * Math.sin(x / W * 4 + .6) + Math.sin(x / W * 11) * .8)); g.lineTo(W, H); g.fill();
      if (line) { g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); for (let x = 0; x <= W + 8; x += 8) { const y = hz - u * (3 + 2.4 * Math.sin(x / W * 4 + .6) + Math.sin(x / W * 11) * .8); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      g.fillStyle = ground; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, hz + u * (1.4 + 1.3 * Math.sin(x / W * 3 + 2))); g.lineTo(W, H); g.fill();
      if (line) { g.strokeStyle = line; g.beginPath(); for (let x = 0; x <= W + 8; x += 8) { const y = hz + u * (1.4 + 1.3 * Math.sin(x / W * 3 + 2)); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      // des sapins sur la crête, plus nombreux sur les côtés
      const r = seeded(7);
      for (let i = 0; i < Math.round(W / (u * 2.2)); i++) {
        const x = r() * W, side = Math.abs(x / W - .5) * 2; if (r() > .25 + side * .75) continue;
        const y = hz + u * (1.4 + 1.3 * Math.sin(x / W * 3 + 2)) + u * .4, h = u * (3 + r() * 4.5) * (.6 + side * .6), w = h * .38;
        g.fillStyle = ink; g.beginPath(); g.moveTo(x, y - h);
        for (let k = 1; k <= 4; k++) { const yy = y - h + h * k / 4.4; g.lineTo(x + w * k / 4, yy); g.lineTo(x + w * k / 9, yy - h * .04); }
        g.lineTo(x + w * .08, y); g.lineTo(x - w * .08, y);
        for (let k = 4; k >= 1; k--) { const yy = y - h + h * k / 4.4; g.lineTo(x - w * k / 9, yy - h * .04); g.lineTo(x - w * k / 4, yy); }
        g.closePath(); g.fill();
      }
      // la petite tente éclairée, en bas à droite
      const tx = W * (W > H ? .78 : .7), ty = hz + u * (1.4 + 1.3 * Math.sin(tx / W * 3 + 2)) + u * .5, ts = u * 2.4;
      if (S.dark) { const gl = g.createRadialGradient(tx, ty - ts * .4, 0, tx, ty - ts * .4, ts * 3.4); gl.addColorStop(0, 'rgba(251,191,36,.35)'); gl.addColorStop(1, 'rgba(251,191,36,0)'); g.fillStyle = gl; g.fillRect(tx - ts * 4, ty - ts * 4, ts * 8, ts * 8); }
      g.fillStyle = S.dark ? '#f59e0b' : '#f3d9a4'; g.beginPath(); g.moveTo(tx - ts, ty); g.lineTo(tx, ty - ts * 1.1); g.lineTo(tx + ts, ty); g.closePath(); g.fill();
      if (line) { g.strokeStyle = line; g.stroke(); }
      g.fillStyle = S.dark ? '#7c2d12' : 'rgba(43,58,94,.5)'; g.beginPath(); g.moveTo(tx - ts * .22, ty); g.lineTo(tx, ty - ts * .7); g.lineTo(tx + ts * .22, ty); g.fill();
    }
    const st = stage(layer, 'wmw', {
      layout(S) {
        const portrait = S.H > S.W;
        G = { u: clamp(Math.min(S.W, S.H) / 100, 3.6, 11), hz: S.H * (portrait ? .88 : .86) };
        // la bande : du bas à gauche (le cœur) vers le haut à droite
        Object.assign(G, portrait ? { ax: -S.W * .3, ay: S.H * .95, bx: S.W * 1.25, by: -S.H * .05 } : { ax: S.W * .02, ay: S.H * 1.05, bx: S.W * 1.02, by: -S.H * .25 });
        const dx = G.bx - G.ax, dy = G.by - G.ay, d = Math.hypot(dx, dy);
        G.px = -dy / d; G.py = dx / d; G.ang = Math.atan2(dy, dx); G.len = d; G.wid = Math.max(S.W, S.H) * (portrait ? .16 : .12);
      },
      paint(S, g) {
        const { W, H } = S, D = S.dark, r = seeded(11);
        if (!D) {
          // la carte du ciel : un quadrillage courbe très pâle
          g.strokeStyle = 'rgba(43,58,94,.08)'; g.lineWidth = 1;
          for (let i = 1; i < 7; i++) { ell(g, W / 2, H * 1.6, W * .2 * i, H * .26 * i); g.stroke(); }
          for (let i = -6; i <= 6; i++) { g.beginPath(); g.moveTo(W / 2, H * 1.6); g.lineTo(W / 2 + i * W * .22, -H * .1); g.stroke(); }
        }
        // la lueur de la bande, puis le cœur chaud, en taches allongées le long de l'axe
        // derrière le texte du site, la bande s'efface à moitié
        const blob = (t, n, rx, ry, c) => { const p = at(t, n), q = 1 - .6 * quiet(S, p.x, p.y); if (q < 1) c = c.replace(/[\d.]+\)$/, m => (parseFloat(m) * q).toFixed(3) + ')'); g.save(); g.translate(p.x, p.y); g.rotate(G.ang); g.scale(1, ry / rx); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, c); gr.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = gr; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore(); };
        for (let t = -.05; t <= 1.05; t += .05) {
          const k = t < .15 ? 1.5 : t < .45 ? 1.2 : .85;
          blob(t, r() * .3 - .15, G.wid * 1.7, G.wid * 1, D ? `rgba(160,180,255,${(.085 * k).toFixed(3)})` : `rgba(80,110,190,${(.06 * k).toFixed(3)})`);
        }
        // des nuages d'étoiles : des taches plus claires et inégales le long de la bande (elle n'est jamais lisse)
        for (let i = 0; i < 46; i++) { const t = r() * 1.05, s = G.wid * (.18 + r() * .4); blob(t, gauss() * .45, s * 1.6, s, D ? `rgba(220,228,255,${(.05 + r() * .07).toFixed(3)})` : `rgba(60,90,170,${(.04 + r() * .05).toFixed(3)})`); }
        for (let t = .0; t <= .34; t += .03) blob(t, r() * .3 - .15, G.wid * 1.3, G.wid * .75, D ? 'rgba(255,196,140,.16)' : 'rgba(214,150,90,.1)');
        if (D) for (let t = .04; t <= .3; t += .045) blob(t, .1, G.wid * .8, G.wid * .5, 'rgba(255,150,170,.06)');
        // les bandes de poussière : des taches sombres le long des filaments
        for (let t = 0; t <= 1; t += .015) for (const c of lane(t)) blob(t, c + gauss() * .03, G.wid * .45, G.wid * .13, D ? 'rgba(4,5,14,.5)' : 'rgba(247,241,226,.55)');
        // les étoiles de la bande (des milliers de points, plus serrés au milieu) et celles de tout le ciel
        const N = Math.round(W * H / (D ? 110 : 170));
        for (let i = 0; i < N; i++) {
          const t = r() * 1.1 - .05, n = gauss() * (r() < .7 ? .45 : .9);
          if (inLane(t, n) && r() < .85) continue;
          const p = at(t, n); if (p.y > G.hz || r() < quiet(S, p.x, p.y) * 4.5) continue;
          const k = r(), a = D ? (.25 + .6 * k * k) * (t < .3 ? 1 : .85) : .3 + .5 * k;
          g.fillStyle = D ? (k > .93 ? `rgba(255,214,170,${a})` : `rgba(235,240,255,${a.toFixed(2)})`) : `rgba(43,58,94,${a.toFixed(2)})`;
          const s = k > .97 ? 1.6 : k > .8 ? 1.1 : .8; g.fillRect(p.x, p.y, s, s);
        }
        for (let i = 0, n = Math.round(W * H / (D ? 1400 : 2600)); i < n; i++) {
          const x = r() * W, y = r() * G.hz, k = r(); if (r() < quiet(S, x, y) * 4.5) continue;
          g.fillStyle = D ? `rgba(255,255,255,${(.3 + .5 * k).toFixed(2)})` : `rgba(43,58,94,${(.2 + .3 * k).toFixed(2)})`; ell(g, x, y, .5 + k * k, .5 + k * k); g.fill();
        }
        // quelques étoiles brillantes avec leurs aigrettes
        for (let i = 0; i < 9; i++) {
          const x = r() * W, y = r() * G.hz * .85, s = G.u * (.5 + r() * .5); if (quiet(S, x, y) > .1) continue;
          g.strokeStyle = D ? 'rgba(226,232,255,.55)' : 'rgba(43,58,94,.6)'; g.lineWidth = 1;
          g.beginPath(); g.moveTo(x - s * 2, y); g.lineTo(x + s * 2, y); g.moveTo(x, y - s * 2); g.lineTo(x, y + s * 2); g.stroke();
          g.fillStyle = D ? '#fff' : '#2b3a5e'; ell(g, x, y, s * .35, s * .35); g.fill();
        }
        calm(g, S, D ? '5,6,16' : '252,249,240', D ? .45 : .85);
        land(g, S);
      },
      update(S, dt) {
        if (!meteor && S.T > nextMet) {
          const x = S.W * rnd(.05, .95), y = S.H * rnd(.05, .4), a = rnd(.35, .7) * (x > S.W / 2 ? 1 : -1) + (x > S.W / 2 ? Math.PI : 0);
          meteor = { x, y, dx: Math.cos(a), dy: Math.abs(Math.sin(a)), v: Math.max(S.W, S.H) * rnd(.7, 1), t: 0, life: rnd(.5, .8) };
        }
        if (meteor && (meteor.t += dt) > meteor.life) { meteor = null; nextMet = S.T + rnd(9, 18); }
        if (!sat && S.T > nextSat) { const l = Math.random() < .5; sat = { x: l ? -10 : S.W + 10, y: S.H * rnd(.08, .5), vx: (l ? 1 : -1) * S.W / rnd(40, 55), vy: rnd(-.04, .04) * S.H / 40 }; }
        if (sat) { sat.x += sat.vx * dt; sat.y += sat.vy * dt; if (sat.x < -20 || sat.x > S.W + 20) { sat = null; nextSat = S.T + rnd(25, 45); } }
      },
      draw(S, g) {
        twinkle(g, tw, S.W, G.hz, S.dark ? '255,255,255' : '43,58,94', S.dark ? .9 : .5, S.T);
        if (sat) { g.fillStyle = S.dark ? 'rgba(255,255,255,.75)' : 'rgba(43,58,94,.7)'; ell(g, sat.x, sat.y, 1.3, 1.3); g.fill(); }
        if (meteor) {
          const m = meteor, q = m.t / m.life, x = m.x + m.dx * m.v * m.t, y = m.y + m.dy * m.v * m.t, L = m.v * .14 * Math.sin(q * Math.PI);
          const gr = g.createLinearGradient(x, y, x - m.dx * L, y - m.dy * L);
          gr.addColorStop(0, S.dark ? 'rgba(255,255,255,.9)' : 'rgba(43,58,94,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.strokeStyle = gr; g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - m.dx * L, y - m.dy * L); g.stroke();
        }
      },
      debug(S, what) { if (what === 'meteor') nextMet = S.T; if (what === 'sat') nextSat = S.T; return { meteor: !!meteor, sat: !!sat }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🌅 Sky Gate (idée de Ggggssnoop, 2026-10-29, « heaven's gate ») : une grande porte de lumière posée sur
   * une mer de nuages. Volontairement sans aucun symbole religieux (Sacha) : deux piliers, une arche et un soleil
   * géométrique au sommet, des battants en ferronnerie. Les battants s'ouvrent lentement (un cycle de ~40 s) et la
   * lumière passe par l'ouverture : des rayons dorés en éventail, des poussières de lumière qui montent. Deux nappes de
   * nuages glissent devant et derrière la porte. Thème clair : l'aube, porte en pierre blanche et or ; thème sombre :
   * la nuit, la porte rayonne doucement. Les rayons s'effacent avant d'atteindre le haut du site (le texte).
   */
  SCENES.skygate = layer => {
    let G = {}, seaFar = null, seaNear = null, gate = null, motes = [], rays = [];
    const tw = twinklers(28, .55);
    // la mer de nuages : une bande peinte une fois, qui boucle sur sa largeur ; des bosses rondes sur le dessus
    function sea(S, seed, y0, depth) {
      const r = seeded(seed), w = Math.ceil(S.W * 1.5), h = Math.ceil(S.H - y0 + G.u * 8), cv = doc.createElement('canvas');
      cv.width = w; cv.height = h;
      const g = cv.getContext('2d'), D = S.dark;
      const body = D ? (depth ? '#2c2a55' : '#3b3567') : (depth ? '#f6e7ee' : '#fff7f2'), top = D ? (depth ? '#4a4380' : '#6a5a96') : '#ffffff', shade = D ? '#1d1b3d' : (depth ? '#e7cfe0' : '#f1dcd9');
      // un corps plein un peu plus bas, puis deux rangées de bosses qui dépassent : le dessus n'a jamais de bord droit
      g.fillStyle = body; g.fillRect(0, G.u * 10, w, h);
      for (let i = 0; i < Math.round(w / (G.u * 2.6)); i++) {
        const back = i % 2, x = r() * w, rad = G.u * (3 + r() * 5) * (depth ? .8 : 1.2) * (back ? .8 : 1.1), y = G.u * (back ? 6 : 9.5) + rad * (.1 + r() * .35);
        for (const ox of [x - w, x, x + w]) {
          if (ox + rad < 0 || ox - rad > w) continue;
          const gr = g.createRadialGradient(ox - rad * .2, y - rad * .5, rad * .1, ox, y, rad);
          gr.addColorStop(0, top); gr.addColorStop(.7, body); gr.addColorStop(1, shade);
          ell(g, ox, y, rad, rad * .62); g.fillStyle = gr; g.fill();
        }
      }
      return { cv, w, h, y0 };
    }
    // la porte (piliers, arche, soleil) peinte une fois ; l'ouverture reste transparente
    function frame(S) {
      const { gw, gh } = G, pw = gw * .15, cv = doc.createElement('canvas'), pad = gw * .2;
      cv.width = Math.ceil(gw + pad * 2); cv.height = Math.ceil(gh + gw * .35);
      const g = cv.getContext('2d'), D = S.dark, ox = cv.width / 2, oy = cv.height, ri = gw / 2 - pw, cy = oy - G.spring;
      const stone = D ? '#3d3760' : '#fffaf0', stone2 = D ? '#2b2648' : '#efe3cc', gold = D ? '#f5c66a' : '#c99a2e';
      const sg = g.createLinearGradient(ox - gw / 2, 0, ox + gw / 2, 0); sg.addColorStop(0, stone2); sg.addColorStop(.25, stone); sg.addColorStop(.75, stone); sg.addColorStop(1, stone2);
      g.fillStyle = sg;
      // l'arche et les deux piliers, en un seul tracé (le vide intérieur découpé)
      g.beginPath();
      g.moveTo(ox - gw / 2, oy); g.lineTo(ox - gw / 2, cy); g.arc(ox, cy, gw / 2, Math.PI, 0); g.lineTo(ox + gw / 2, oy);
      g.lineTo(ox + ri, oy); g.lineTo(ox + ri, cy); g.arc(ox, cy, ri, 0, Math.PI, true); g.lineTo(ox - ri, oy); g.closePath();
      g.fill();
      g.strokeStyle = gold; g.lineWidth = Math.max(1, gw * .012);
      g.beginPath(); g.arc(ox, cy, gw / 2 - pw * .18, Math.PI, 0); g.stroke();
      g.beginPath(); g.arc(ox, cy, ri + pw * .18, Math.PI, 0); g.stroke();
      // cannelures et chapiteaux des piliers
      for (const s of [-1, 1]) {
        const x0 = ox + s * (gw / 2 - pw / 2);
        g.strokeStyle = D ? 'rgba(245,198,106,.35)' : 'rgba(201,154,46,.4)'; g.lineWidth = Math.max(1, pw * .06);
        for (const k of [-.25, 0, .25]) { g.beginPath(); g.moveTo(x0 + k * pw, oy); g.lineTo(x0 + k * pw, cy + pw * .4); g.stroke(); }
        g.fillStyle = gold; g.fillRect(x0 - pw * .62, cy - pw * .12, pw * 1.24, pw * .24); g.fillRect(x0 - pw * .62, cy + gh * .08, pw * 1.24, pw * .1);
      }
      // le soleil géométrique au sommet de l'arche
      const sx = ox, sy = cy - gw / 2 - gw * .02, sr = gw * .1;
      g.fillStyle = gold;
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, L = sr * (i % 2 ? 1.6 : 2.1); g.beginPath(); g.moveTo(sx + Math.cos(a - .1) * sr * .9, sy + Math.sin(a - .1) * sr * .9); g.lineTo(sx + Math.cos(a) * L, sy + Math.sin(a) * L); g.lineTo(sx + Math.cos(a + .1) * sr * .9, sy + Math.sin(a + .1) * sr * .9); g.fill(); }
      ell(g, sx, sy, sr, sr); g.fillStyle = D ? '#ffe2a3' : '#f2c95b'; g.fill(); g.strokeStyle = gold; g.stroke();
      return { cv, ox, oy, pad };
    }
    // un battant : des barreaux, deux cercles et une bordure dorée ; o = ouverture (0 fermé, 1 ouvert à plat)
    function leaf(g, S, side, o) {
      const { gw } = G, pw = gw * .15, ri = gw / 2 - pw, x0 = G.cx + side * ri, top = G.base - G.spring, w = ri * Math.cos(o * 1.35), D = S.dark;
      const gold = D ? `rgba(245,198,106,${(.95 - o * .4).toFixed(2)})` : `rgba(180,135,40,${(.95 - o * .3).toFixed(2)})`;
      g.save();
      g.beginPath(); g.rect(G.cx - ri, top - ri, ri * 2, G.base - top + ri); g.clip();
      g.translate(x0, 0); g.scale(-side * Math.max(.02, w / ri), 1);
      g.strokeStyle = gold; g.lineWidth = Math.max(1, gw * .01);
      // la bordure du battant suit l'arche
      g.beginPath(); g.moveTo(0, G.base); g.lineTo(0, top); g.arc(ri, top, ri, Math.PI, Math.PI * 1.5); g.lineTo(ri, G.base); g.stroke();
      for (let k = 1; k < 6; k++) { const x = ri * k / 6, yt = top - Math.sqrt(Math.max(0, ri * ri - (ri - x) * (ri - x))); g.beginPath(); g.moveTo(x, G.base); g.lineTo(x, yt); g.stroke(); }
      for (const y of [G.base - (G.base - top) * .35, G.base - (G.base - top) * .75]) { ell(g, ri * .5, y, ri * .28, ri * .28); g.stroke(); }
      g.beginPath(); g.moveTo(0, G.base - (G.base - top) * .55); g.lineTo(ri, G.base - (G.base - top) * .55); g.stroke();
      g.restore();
    }
    // l'ouverture des battants : fermé, s'ouvre, reste ouvert, se referme (40 s) ; déjà bien ouvert au départ
    const openAt = T => { const c = (T + 15) % 40; return c < 8 ? 0 : c < 15 ? ease((c - 8) / 7) : c < 32 ? 1 : c < 39 ? 1 - ease((c - 32) / 7) : 0; };
    const st = stage(layer, 'wsg', {
      layout(S) {
        // jamais derrière le texte du site : sur le côté droit en paysage (le site est au milieu), en bas au milieu en
        // portrait (sous le texte, derrière les panneaux)
        const wide = S.W > S.H * 1.2;
        G = { u: clamp(Math.min(S.W, S.H) / 100, 3.6, 11), cx: wide ? S.W * .84 : S.W / 2, base: S.H * (wide ? .88 : 1), wide };
        G.gw = wide ? Math.min(S.W * .2, S.H * .34) : Math.min(S.W * .4, S.H * .17);
        G.gh = G.gw * 1.25; G.spring = G.gh - G.gw / 2; G.seaY = S.H * (wide ? .8 : .9);
        seaFar = sea(S, 3, G.seaY - G.u * 6, 1); seaNear = sea(S, 8, G.base - G.u * 4, 0); gate = frame(S);
        // les rayons : un éventail de 11 pointes, une sur deux dans chaque canevas, posés derrière le canevas animé
        const L = Math.round(G.wide ? Math.min(S.H * .7, G.gw * 3.4) : G.gw * 1.9), oy = G.base - G.spring - (G.gw / 2 - G.gw * .15) * .2;
        rays.forEach(cv => cv.remove());
        G.rays = rays = [0, 1].map(odd => {
          const cv = doc.createElement('canvas'); cv.width = Math.ceil(L / 2) * 2; cv.height = Math.ceil(L / 2);
          cv.className = 'wsg-rays'; cv.style.cssText = `left:${G.cx - L}px;top:${oy - L}px;width:${L * 2}px;height:${L}px;opacity:0`;
          layer.insertBefore(cv, layer.querySelector('.wsg-fg'));
          const g = cv.getContext('2d'); g.scale(.5, .5);
          const gr = g.createRadialGradient(L, L, 0, L, L, L);
          gr.addColorStop(0, 'rgba(255,228,160,1)'); gr.addColorStop(.6, 'rgba(255,228,160,.3)'); gr.addColorStop(1, 'rgba(255,228,160,0)');
          g.fillStyle = gr;
          for (let i = odd; i < 11; i += 2) { const a = -Math.PI / 2 + (i - 5) * .2, w = odd ? .035 : .05; g.beginPath(); g.moveTo(L, L); g.arc(L, L, L, a - w, a + w); g.closePath(); g.fill(); }
          return cv;
        });
        S.fgTop = Math.max(0, G.base - G.gh - G.gw * .3 - S.H * .25);
        // la lueur de la porte sur les nuages du fond, peinte une fois (petite, puis agrandie)
        { const r0 = Math.round(G.gw * 1.7), cv = doc.createElement('canvas'); cv.width = cv.height = r0; const g = cv.getContext('2d'), gl = g.createRadialGradient(r0 / 2, r0 / 2, 0, r0 / 2, r0 / 2, r0 / 2);
          gl.addColorStop(0, S.dark ? 'rgba(253,200,120,.38)' : 'rgba(255,214,140,.5)'); gl.addColorStop(1, 'rgba(253,200,120,0)'); g.fillStyle = gl; g.fillRect(0, 0, r0, r0);
          G.glow = doc.createElement('canvas'); G.glow.width = G.glow.height = r0 * 2; G.glow.getContext('2d').drawImage(cv, 0, 0, r0 * 2, r0 * 2); }
        if (!motes.length) motes = Array.from({ length: 34 }, () => ({ x: rnd(-1, 1), y: Math.random(), v: rnd(.03, .07), r: rnd(.5, 1.4), ph: rnd(0, 7) }));
      },
      paint(S, g) {
        if (S.dark) { starfield(g, S.W, S.H * .7, Math.round(S.W * S.H / 3000), 41, '255,255,255', .7); calm(g, S, '12,10,36', .35); }
        else calm(g, S, '255,248,244', .6);
        // une grande lueur derrière la porte
        const gl = g.createRadialGradient(G.cx, G.base - G.gh * .45, 0, G.cx, G.base - G.gh * .45, G.gw * (G.wide ? 2.4 : 1.6));
        gl.addColorStop(0, S.dark ? 'rgba(253,200,120,.22)' : 'rgba(255,220,150,.45)'); gl.addColorStop(1, 'rgba(253,200,120,0)');
        g.fillStyle = gl; g.fillRect(0, 0, S.W, S.H);
      },
      update(S, dt) { for (const m of motes) { m.y += m.v * dt; if (m.y > 1) { m.y = 0; m.x = rnd(-1, 1); } } },
      draw(S, g) {
        const D = S.dark, T = S.T, o = openAt(T), { gw, cx, base } = G, ri = gw / 2 - gw * .15, top = base - G.spring, scroll = T * G.u * .9;
        if (D) twinkle(g, tw, S.W, S.H, '255,255,255', .8, T);
        // les rayons : deux canevas peints une fois, que le navigateur fait seulement tourner et pâlir (opacity et
        // transform : aucun nouveau dessin) ; ils s'effacent bien avant le haut de l'écran
        G.rays.forEach((cv, i) => { cv.style.opacity = (o * (D ? .2 : .34) * (i ? .75 : 1)).toFixed(3); cv.style.transform = `rotate(${(Math.sin(T * (.25 + i * .07) + i * 2) * .025).toFixed(4)}rad)`; });
        // la nappe de nuages du fond
        const sx = -(scroll * .5 % seaFar.w); g.drawImage(seaFar.cv, sx, seaFar.y0); g.drawImage(seaFar.cv, sx + seaFar.w, seaFar.y0);
        // la lumière de la porte sur le dessus des nuages du fond
        g.drawImage(G.glow, cx - G.glow.width / 2, G.seaY - G.glow.height / 2);
        // la lumière dans l'ouverture : plus vive quand la porte est ouverte
        g.save(); g.beginPath(); g.moveTo(cx - ri, base); g.lineTo(cx - ri, top); g.arc(cx, top, ri, Math.PI, 0); g.lineTo(cx + ri, base); g.closePath(); g.clip();
        const li = g.createLinearGradient(0, top - ri, 0, base);
        li.addColorStop(0, D ? `rgba(255,236,190,${(.35 + .55 * o).toFixed(2)})` : `rgba(255,250,232,${(.55 + .45 * o).toFixed(2)})`); li.addColorStop(1, D ? `rgba(253,186,116,${(.25 + .5 * o).toFixed(2)})` : `rgba(255,214,150,${(.5 + .4 * o).toFixed(2)})`);
        g.fillStyle = li; g.fillRect(cx - ri, top - ri, ri * 2, base - top + ri);
        const mid = g.createRadialGradient(cx, base - (base - top) * .4, 0, cx, base - (base - top) * .4, ri * (.4 + 1.2 * o));
        mid.addColorStop(0, `rgba(255,255,255,${(.9 * o).toFixed(2)})`); mid.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = mid; g.fillRect(cx - ri, top - ri, ri * 2, base - top + ri);
        g.restore();
        leaf(g, S, -1, o); leaf(g, S, 1, o);
        g.drawImage(gate.cv, cx - gate.ox, base - gate.oy);
        // les poussières de lumière qui montent de l'ouverture
        for (const m of motes) {
          const y = base - (base - top + ri) * .3 - m.y * S.H * .45, x = cx + m.x * ri * (1 + m.y * 2.5) + Math.sin(T * .8 + m.ph) * G.u, a = (D ? .8 : .7) * Math.sin(m.y * Math.PI) * (.35 + .65 * o);
          g.fillStyle = D ? `rgba(255,226,160,${a.toFixed(3)})` : `rgba(214,160,50,${a.toFixed(3)})`; ell(g, x, y, m.r * G.u * .25, m.r * G.u * .25); g.fill();
        }
        const nx = -(scroll % seaNear.w); g.drawImage(seaNear.cv, nx, seaNear.y0); g.drawImage(seaNear.cv, nx + seaNear.w, seaNear.y0);
      },
      stop() { rays.forEach(cv => cv.remove()); },
      debug(S, what) { if (what === 'open') S.T = 10; if (what === 'closed') S.T = 26; st.redraw(); return { o: openAt(S.T) }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * ♾️ Aether, la bille lumineuse (idée d'Angelicide9, 2026-10-21) : « une boule lumineuse suit toujours le tracé, et plus
   * le nombre est bon, plus elle va vite ; le signe infini brille de la couleur de la rareté : gris pour Common, vert
   * Uncommon, bleu Rare, violet Epic, orange Anomaly, blanc Mythic, bleu clair Celestial, jaune Divine, rouge Godlike et
   * arc-en-ciel pour Infinite ». Le signe et les réactions restent en CSS (.wp-aether) ; ce canevas suit exactement le
   * même tracé que le SVG du fond (viewBox -6 -6 112 62, centré, largeur min(88vw, 900px), à 42 % de la hauteur).
   * La couleur reste jusqu'au tirage suivant ; avant le premier tirage, la bille est blanc-violet et le signe tel quel.
   */
  SCENES.aether = layer => {
    const COL = { landwaste: '107,114,128', garbage: '107,114,128', trash: '107,114,128', common: '156,163,175', uncommon: '34,197,94', rare: '59,130,246', epic: '168,85,247', anomaly: '249,115,22', mythic: '255,255,255', celestial: '125,211,252', divine: '250,204,21', godlike: '239,68,68' };
    // en clair, des teintes plus soutenues (le blanc de Mythic deviendrait invisible sur le fond pâle)
    const COL_LIGHT = Object.assign({}, COL, { common: '107,114,128', mythic: '100,116,139', celestial: '14,165,233', divine: '202,138,4' });
    // secondes par tour selon la rareté (rang -2 à 10) ; avant le premier tirage : 9 s
    const LOOP = [14, 12, 10, 8, 6.5, 5, 4, 3.2, 2.5, 2, 1.6, 1.2, .8];
    const SEGS = [[50, 25, 62, 8, 96, 2, 96, 25], [96, 25, 96, 48, 62, 42, 50, 25], [50, 25, 38, 8, 4, 2, 4, 25], [4, 25, 4, 48, 38, 42, 50, 25]];
    // le tracé rééchantillonné à pas égaux (en unités du viewBox), une fois pour toutes
    const M = 720, base = [];
    {
      const raw = [];
      for (const [x0, y0, x1, y1, x2, y2, x3, y3] of SEGS) for (let i = 0; i < 240; i++) { const t = i / 240, w = 1 - t; raw.push([w * w * w * x0 + 3 * w * w * t * x1 + 3 * w * t * t * x2 + t * t * t * x3, w * w * w * y0 + 3 * w * w * t * y1 + 3 * w * t * t * y2 + t * t * t * y3]); }
      raw.push(raw[0]);
      const acc = [0]; for (let i = 1; i < raw.length; i++) acc.push(acc[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
      const total = acc[acc.length - 1];
      for (let k = 0, j = 1; k < M; k++) { const s = k / M * total; while (acc[j] < s) j++; const f = (s - acc[j - 1]) / (acc[j] - acc[j - 1] || 1); base.push([raw[j - 1][0] + (raw[j][0] - raw[j - 1][0]) * f, raw[j - 1][1] + (raw[j][1] - raw[j - 1][1]) * f]); }
    }
    let G = {}, pts = [], pos = .02, speed = 1 / 9, target = 1 / 9, tier = null, flare = 0;
    const P = f => pts[((Math.floor(f * M) % M) + M) % M];
    const rgbOf = (S, f, T) => (tier === 'infinite' ? hsl((f * 720 + T * 160) % 360, S) : (S.dark ? COL : COL_LIGHT)[tier] || (S.dark ? '216,200,255' : '124,58,237'));
    const hsl = (h, S) => { const l = S.dark ? .62 : .45, a = .9 * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return `${f(0)},${f(8)},${f(4)}`; };
    const st = stage(layer, 'wae', {
      layout(S) {
        const w = Math.min(S.W * .88, 900), h = w * 62 / 112, left = (S.W - w) / 2, top = (S.H - h) * .42, k = w / 112;
        G = { k, w };
        pts = base.map(([x, y]) => [left + (x + 6) * k, top + (y + 6) * k]);
        S.fgTop = Math.max(0, top - k * 12); S.fgH = h + k * 24;
      },
      update(S, dt) {
        speed += (target - speed) * Math.min(1, dt * 1.6);
        pos = (pos + speed * dt) % 1;
        flare = Math.max(0, flare - dt / 2.6);
      },
      draw(S, g) {
        const D = S.dark, T = S.T, k = G.k;
        g.save(); g.globalCompositeOperation = D ? 'lighter' : 'source-over'; g.lineCap = 'round'; g.lineJoin = 'round';
        // le signe brille de la couleur de la rareté (fort à la révélation, puis une lueur qui reste)
        if (tier) {
          const a = .14 + .66 * flare, CH = tier === 'infinite' ? 48 : 1;
          g.lineCap = 'butt'; // les tronçons de l'arc-en-ciel se touchent sans se chevaucher (pas de points clairs)
          for (const [lw, al] of [[3.6, .22], [1.6, .45], [.55, .9]]) {
            g.lineWidth = Math.max(1, lw * k);
            for (let c = 0; c < CH; c++) {
              g.strokeStyle = `rgba(${rgbOf(S, c / CH, T)},${(a * al).toFixed(3)})`;
              g.beginPath(); const i0 = Math.floor(c / CH * M), i1 = Math.floor((c + 1) / CH * M);
              for (let i = i0; i <= i1; i++) { const p = pts[i % M]; i === i0 ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1]); }
              g.stroke();
            }
          }
        }
        g.lineCap = 'round';
        // la traînée : plus longue quand la bille va vite
        // la traînée : des traits emboîtés qui partent tous de la bille, de plus en plus longs et fins ; leurs opacités
        // s'additionnent près de la bille et s'effacent vers l'arrière, sans aucun joint (des ronds séparés faisaient des
        // perles à grande vitesse, des tronçons bout à bout des coutures)
        const tl = clamp(speed * .45, .04, .3), n = 10, step = 1 / M;
        g.globalCompositeOperation = 'source-over'; g.lineCap = 'round'; g.lineJoin = 'round';
        for (let j = 1; j <= n; j++) {
          const q = j / n, f0 = pos - tl * q;
          g.strokeStyle = `rgba(${rgbOf(S, pos - tl * q * .5, T)},.13)`; g.lineWidth = k * (2.9 - 2 * q);
          g.beginPath(); for (let f = f0; f <= pos; f += step) { const p = P(f); f === f0 ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1]); } g.stroke();
        }
        g.globalCompositeOperation = D ? 'lighter' : 'source-over';
        // la bille : un halo de la couleur, un cœur blanc
        const p = P(pos), c = rgbOf(S, pos, T), R0 = k * (2 + 1.4 * flare);
        const halo = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], R0 * 2.5);
        halo.addColorStop(0, `rgba(${c},.8)`); halo.addColorStop(.35, `rgba(${c},.3)`); halo.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = halo; g.fillRect(p[0] - R0 * 2.5, p[1] - R0 * 2.5, R0 * 5, R0 * 5);
        g.globalCompositeOperation = 'source-over';
        ell(g, p[0], p[1], k * 1.25, k * 1.25); g.fillStyle = D ? '#ffffff' : `rgb(${c})`; g.fill();
        if (!D) { g.fillStyle = 'rgba(255,255,255,.85)'; ell(g, p[0] - k * .35, p[1] - k * .35, k * .45, k * .45); g.fill(); }
        g.restore();
      },
      roll(S, t, n, rank) {
        if (!t) return;
        tier = t; flare = 1;
        target = 1 / LOOP[clamp((rank == null ? 1 : rank) + 2, 0, LOOP.length - 1)];
        if (S.still) speed = target;
      },
      debug(S, what) { return { tier, speed: Math.round(1 / speed * 100) / 100, pos: Math.round(pos * 1000) / 1000 }; },
    });
    return st;
  };

  /* ===============================================================================================================
   * Fonds d'idées de joueurs du 2026-11-05, lot « lieux » : World Map, Pyramids, Ice Caps, Circus.
   */

  /* ---------------------------------------------------------------------------------------------------------------
   * 🗺️ World Map (idée de qwertyuiop, 2026-10-29, aussi demandée par Jguz01 « les 7 continents » et ichi « un fond
   * monde ») : le monde en points, comme une carte lumineuse. Les sept continents sont des polygones grossiers
   * (longitude, latitude) passés dans une grille de points une fois pour toutes ; la carte défile lentement vers la gauche
   * et boucle, comme un globe qui tourne. Les lumières des grandes villes scintillent et, de temps en temps, un vol trace un
   * arc d'une ville à l'autre. Thème sombre : la nuit, des points cyan sur un océan bleu nuit ; thème clair : une carte
   * marine pâle, des points vert sauge, et une rose des vents.
   */
  const WORLD = [
    // Amérique du Nord, Groenland, Amérique du Sud
    [[-168, 66], [-162, 70], [-140, 70], [-125, 72], [-95, 72], [-80, 73], [-62, 66], [-55, 52], [-66, 45], [-76, 38], [-81, 31], [-80, 25], [-84, 30], [-90, 29], [-97, 26], [-97, 21], [-90, 21], [-87, 15], [-83, 9], [-78, 8], [-80, 7], [-86, 12], [-92, 15], [-105, 20], [-110, 24], [-115, 31], [-118, 34], [-124, 40], [-124, 48], [-133, 56], [-148, 60], [-158, 57], [-165, 61]],
    [[-55, 60], [-44, 60], [-20, 70], [-20, 80], [-40, 83], [-60, 82], [-70, 77], [-58, 70]],
    [[-80, 8], [-72, 12], [-62, 11], [-50, 1], [-35, -5], [-38, -13], [-48, -25], [-58, -35], [-65, -41], [-68, -52], [-74, -53], [-73, -40], [-71, -30], [-70, -18], [-76, -14], [-81, -5], [-80, 1]],
    // Europe et Asie (un seul bloc), Afrique, Madagascar
    [[-10, 36], [-9, 43], [-2, 44], [-5, 48], [2, 51], [8, 54], [10, 57], [5, 62], [14, 68], [25, 71], [40, 68], [60, 70], [70, 73], [80, 73], [100, 77], [115, 74], [140, 72], [160, 70], [180, 68], [180, 65], [170, 60], [160, 58], [156, 51], [142, 47], [140, 40], [130, 42], [127, 35], [121, 31], [120, 24], [110, 20], [106, 10], [100, 13], [100, 3], [104, 1], [98, 8], [92, 22], [80, 15], [77, 8], [72, 20], [66, 25], [57, 25], [56, 27], [50, 30], [48, 29], [51, 24], [56, 26], [59, 22], [52, 16], [43, 12], [39, 20], [34, 28], [32, 31], [35, 36], [27, 37], [24, 40], [20, 40], [18, 40], [15, 38], [12, 44], [8, 44], [3, 43], [-1, 37], [-6, 36]],
    [[-17, 15], [-17, 21], [-13, 28], [-9, 32], [-5, 36], [10, 37], [11, 33], [20, 31], [32, 31], [34, 28], [43, 12], [51, 12], [42, -1], [40, -10], [35, -24], [32, -29], [27, -34], [19, -35], [16, -29], [12, -17], [13, -6], [9, -1], [9, 4], [4, 6], [-8, 4], [-13, 8]],
    [[44, -25], [47, -25], [50, -15], [49, -12], [44, -17]],
    // Océanie, Antarctique, et quelques îles qu'on reconnaît
    [[114, -22], [122, -18], [130, -12], [137, -12], [142, -11], [146, -19], [153, -26], [150, -37], [140, -38], [132, -32], [115, -35]],
    [[-180, -72], [-120, -73], [-60, -64], [-57, -63], [-60, -70], [0, -70], [60, -67], [120, -66], [180, -70], [180, -90], [-180, -90]],
    [[-6, 50], [2, 51], [-2, 58], [-6, 58]], [[130, 31], [141, 36], [142, 45], [139, 40]], [[95, 5], [106, -6], [115, -8], [119, -5], [117, 6], [109, 2], [100, 0]],
    [[131, -1], [150, -6], [147, -10], [138, -8]], [[172, -41], [178, -38], [174, -46], [167, -46]], [[-24, 64], [-14, 64], [-15, 66], [-23, 66]],
  ];
  // de grandes villes (longitude, latitude) : leurs lumières et les vols
  const CITIES = [[-74, 41], [-118, 34], [-87, 42], [-99, 19], [-46, -23], [-58, -35], [-77, -12], [-0, 51], [2, 49], [13, 52], [37, 56], [28, 41], [31, 30], [3, 6], [36, -1], [18, -34], [55, 25], [72, 19], [77, 29], [88, 22], [100, 14], [104, 1], [116, 40], [121, 31], [114, 22], [127, 37], [139, 36], [151, -34], [145, -38], [174, -37], [-123, 49], [-80, 26], [-3, 40], [12, 42], [30, 50], [44, 33], [67, 25]];
  function inPoly(x, y, P) {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
    return c;
  }
  SCENES.worldmap = layer => {
    let G = {}, map = null, flights = [], nextFlight = rnd(1, 2.5), off = 0;
    const lit = CITIES.map(c => ({ c, ph: rnd(0, 7), sp: rnd(.8, 1.8) }));
    // longitude, latitude → point de la carte (avant défilement) ; la carte va de 84° N à 84° S
    const xy = (lon, lat) => [(lon + 180) / 360 * G.mw, (84 - lat) / 168 * G.mh];
    function paintMap(S) {
      const cv = doc.createElement('canvas'); cv.width = Math.ceil(G.mw); cv.height = Math.ceil(G.mh);
      const g = cv.getContext('2d'), D = S.dark, step = 1.5, d = G.mw / 360 * step;
      // le quadrillage (méridiens et parallèles tous les 30°)
      g.strokeStyle = D ? 'rgba(103,232,249,.07)' : 'rgba(30,64,90,.09)'; g.lineWidth = 1;
      for (let lon = -180; lon < 180; lon += 30) { const [x] = xy(lon, 0); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, G.mh); g.stroke(); }
      for (let lat = -60; lat <= 60; lat += 30) { const [, y] = xy(0, lat); g.beginPath(); g.moveTo(0, y); g.lineTo(G.mw, y); g.stroke(); }
      const r = seeded(5);
      for (let lat = 84 - step / 2; lat > -84; lat -= step) for (let lon = -180 + step / 2; lon < 180; lon += step) {
        if (!WORLD.some(P => inPoly(lon, lat, P))) continue;
        const [x, y] = xy(lon, lat), k = r(), rad = d * (.26 + k * .1);
        g.fillStyle = D ? `rgba(94,234,212,${(.38 + .3 * k).toFixed(2)})` : `rgba(74,122,92,${(.38 + .25 * k).toFixed(2)})`;
        ell(g, x, y, rad, rad); g.fill();
      }
      return cv;
    }
    // un vol : un arc (courbe de Bézier relevée vers le pôle) d'une ville à une autre, assez loin
    function newFlight() {
      let a, b; do { a = pick(CITIES); b = pick(CITIES); } while (a === b || Math.abs(a[0] - b[0]) < 25 || Math.abs(a[0] - b[0]) > 150);
      flights.push({ a, b, t: 0, dur: rnd(5, 8) });
    }
    const st = stage(layer, 'wwm', {
      layout(S) {
        // La carte couvre tout l'écran en hauteur (signalé par Electroproton, 2026-11-19 : sur téléphone, en portrait, elle
        // n'en prenait que 62 % et s'arrêtait net en haut et en bas, quadrillage et Antarctique coupés). Elle est zoomée un
        // peu au-delà de l'écran (4 %) pour que ses bords haut et bas restent dehors ; elle défile de toute façon, donc la
        // largeur en trop ne se perd pas. Le tour du monde dure toujours 4 minutes (update).
        G = { mh: S.H * 1.04, u: clamp(Math.min(S.W, S.H) / 100, 3.6, 11) };
        G.mw = G.mh * 360 / 168;
        // la carte doit couvrir l'écran en largeur pour boucler sans trou
        if (G.mw < S.W) { G.mw = S.W; G.mh = G.mw * 168 / 360; }
        G.my = (S.H - G.mh) / 2;
        // au premier dessin, les Amériques au milieu de l'écran si l'écran est étroit (zoomée, la carte d'un téléphone en
        // portrait commençait sur le Pacifique vide) ; sur un écran large, rien ne change (départ à 180° O)
        if (!map) off = Math.max(0, xy(-75, 0)[0] - S.W / 2);
        map = paintMap(S);
        calmEl(layer, S, S.dark ? '4,13,26' : '249,252,252', S.dark ? .6 : .9, 1.3);
      },
      paint(S, g) {
        if (S.dark) {
          const gl = g.createRadialGradient(S.W / 2, S.H / 2, 0, S.W / 2, S.H / 2, Math.max(S.W, S.H) * .7);
          gl.addColorStop(0, 'rgba(14,116,144,.14)'); gl.addColorStop(1, 'rgba(14,116,144,0)'); g.fillStyle = gl; g.fillRect(0, 0, S.W, S.H);
        } else {
          // une rose des vents, en bas à droite
          const cx = S.W * .9, cy = S.H * .86, R0 = G.u * 6;
          g.save(); g.translate(cx, cy); g.strokeStyle = 'rgba(30,64,90,.35)'; g.fillStyle = 'rgba(30,64,90,.28)'; g.lineWidth = 1;
          ell(g, 0, 0, R0, R0); g.stroke(); ell(g, 0, 0, R0 * .8, R0 * .8); g.stroke();
          for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, L = i % 2 ? R0 * .6 : R0 * 1.1; g.beginPath(); g.moveTo(Math.cos(a) * L, Math.sin(a) * L); g.lineTo(Math.cos(a + .25) * R0 * .18, Math.sin(a + .25) * R0 * .18); g.lineTo(Math.cos(a - .25) * R0 * .18, Math.sin(a - .25) * R0 * .18); g.closePath(); g.fill(); }
          g.font = `700 ${Math.round(R0 * .35)}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.fillText('N', 0, -R0 * 1.2);
          g.restore();
        }
      },
      update(S, dt) {
        off = (off + dt * G.mw / 240) % G.mw; // un tour du monde en 4 minutes
        if (S.T > nextFlight && flights.length < 3) { newFlight(); nextFlight = S.T + rnd(2.5, 5); }
        for (const f of flights) f.t += dt;
        flights = flights.filter(f => f.t < f.dur + 1.5);
      },
      draw(S, g) {
        const D = S.dark, x0 = -off;
        for (let x = x0; x < S.W; x += G.mw) g.drawImage(map, x, G.my);
        // (le voile calme derrière le texte est un élément CSS par-dessus : calmEl)
        const at = (lon, lat) => { const [x, y] = xy(lon, lat); let X = x - off; while (X < -G.mw * .5) X += G.mw; return [X, y + G.my]; };
        for (const c of lit) {
          const [x, y] = at(c.c[0], c.c[1]); if (x < -10 || x > S.W + 10) continue;
          const k = .55 + .45 * Math.sin(S.T * c.sp + c.ph), q = 1 - .7 * quiet(S, x, y), R0 = G.u * .9 * (.7 + .3 * k);
          const gr = g.createRadialGradient(x, y, 0, x, y, R0 * 2.5);
          gr.addColorStop(0, D ? `rgba(253,224,71,${(.85 * k * q).toFixed(3)})` : `rgba(217,119,6,${(.7 * k * q).toFixed(3)})`); gr.addColorStop(1, 'rgba(253,224,71,0)');
          g.fillStyle = gr; g.fillRect(x - R0 * 2.5, y - R0 * 2.5, R0 * 5, R0 * 5);
        }
        g.lineCap = 'round';
        for (const f of flights) {
          let [ax, ay] = at(f.a[0], f.a[1]), [bx, by] = at(f.b[0], f.b[1]);
          if (Math.abs(bx - ax) > G.mw / 2) bx += bx < ax ? G.mw : -G.mw; // le plus court, par-dessus le bord de la carte
          const cx = (ax + bx) / 2, cy = Math.min(ay, by) - Math.abs(bx - ax) * .28, q = clamp(f.t / f.dur, 0, 1), fade = clamp(1 - (f.t - f.dur) / 1.5, 0, 1);
          const B = t => [(1 - t) * (1 - t) * ax + 2 * t * (1 - t) * cx + t * t * bx, (1 - t) * (1 - t) * ay + 2 * t * (1 - t) * cy + t * t * by];
          g.strokeStyle = D ? `rgba(165,243,252,${(.45 * fade).toFixed(3)})` : `rgba(30,64,90,${(.45 * fade).toFixed(3)})`; g.lineWidth = 1.3;
          g.setLineDash([4, 5]); g.beginPath(); for (let i = 0; i <= 30; i++) { const [x, y] = B(q * i / 30); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); g.setLineDash([]);
          if (q < 1) { const [x, y] = B(q); g.fillStyle = D ? '#ecfeff' : '#1e3a5a'; ell(g, x, y, G.u * .35, G.u * .35); g.fill(); }
        }
      },
      stop() { const c = layer.querySelector(':scope > .wcalm'); if (c) c.remove(); },
      debug(S, what) { if (what === 'flight') { newFlight(); flights[flights.length - 1].t = 2.5; } return { flights: flights.length, off }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🏜️ Pyramids (idée de whywhywaylon, 2026-10-29) : « un fond des pyramides de Gizeh ». Le désert à l'heure dorée :
   * les trois grandes pyramides en perspective (la grande à gauche, la plus petite à droite) et un petit sphinx, des dunes
   * sur plusieurs plans, le soleil bas derrière. Une caravane de chameaux traverse les dunes très lentement, du sable
   * file au ras du sol et un faucon tourne dans le ciel. Thème sombre : la nuit, la lune, les étoiles, les pyramides
   * gris-bleu sous la lune et une lanterne qui se balance au cou du premier chameau.
   * (le skin « tablette de pierre » de la même idée est pour la session des skins)
   */
  SCENES.pyramids = layer => {
    const R = Math.random;
    let G = {}, caravan = null, wisps = [], hawk = { a: 0 };
    // une pyramide vue de trois quarts : la face au soleil claire, l'autre à l'ombre, des assises en lignes fines
    function pyramid(g, S, x, base, w, h, P) {
      const apex = [x + w * .08, base - h], L = [x - w / 2, base], M = [x + w * .2, base + h * .02], Rr = [x + w / 2, base - h * .02];
      g.fillStyle = P.lit; g.beginPath(); g.moveTo(...apex); g.lineTo(...L); g.lineTo(...M); g.closePath(); g.fill();
      g.fillStyle = P.shade; g.beginPath(); g.moveTo(...apex); g.lineTo(...M); g.lineTo(...Rr); g.closePath(); g.fill();
      g.strokeStyle = P.course; g.lineWidth = 1;
      for (let k = 1; k < 14; k++) {
        const t = k / 14, y = apex[1] + (base - apex[1]) * t;
        g.beginPath(); g.moveTo(apex[0] + (L[0] - apex[0]) * t, y); g.lineTo(apex[0] + (M[0] - apex[0]) * t, apex[1] + (M[1] - apex[1]) * t); g.lineTo(apex[0] + (Rr[0] - apex[0]) * t, apex[1] + (Rr[1] - apex[1]) * t); g.stroke();
      }
    }
    function dune(g, S, y0, amp, freq, ph, col) {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, S.H);
      for (let x = 0; x <= S.W + 8; x += 8) g.lineTo(x, y0 - amp * (Math.sin(x / S.W * freq + ph) * .6 + Math.sin(x / S.W * freq * 2.3 + ph * 2) * .4));
      g.lineTo(S.W, S.H); g.fill();
    }
    const duneY = (S, x) => G.d1 - G.u * 2 * (Math.sin(x / S.W * 3 + 1) * .6 + Math.sin(x / S.W * 6.9 + 2) * .4);
    // un chameau de profil (vers la droite) : corps, bosse, long cou, pattes qui marchent
    function camel(g, s, T, ph, col, lantern) {
      const step = Math.sin(T * 3.2 + ph), bob = Math.abs(Math.cos(T * 3.2 + ph)) * s * .04;
      g.save(); g.translate(0, -bob); g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round';
      g.lineWidth = s * .09;
      for (const [x, k] of [[-.32, 1], [-.22, -1], [.2, -1], [.3, 1]]) { const sw = step * k * .12; g.beginPath(); g.moveTo(s * x, -s * .55); g.lineTo(s * (x + sw), -s * .02 + bob); g.stroke(); }
      ell(g, 0, -s * .68, s * .44, s * .2); g.fill();
      ell(g, -s * .05, -s * .86, s * .2, s * .17); g.fill();
      g.lineWidth = s * .12; g.beginPath(); g.moveTo(s * .38, -s * .72); g.quadraticCurveTo(s * .62, -s * .8, s * .6, -s * 1.12); g.stroke();
      ell(g, s * .67, -s * 1.13, s * .12, s * .07); g.fill();
      g.lineWidth = s * .04; g.beginPath(); g.moveTo(-s * .43, -s * .7); g.quadraticCurveTo(-s * .52, -s * .55, -s * .48, -s * .45); g.stroke();
      if (lantern) {
        const sw = Math.sin(T * 2.4 + ph) * .3, lx = s * .55 + Math.sin(sw) * s * .14, ly = -s * .86 + Math.cos(sw) * s * .14;
        g.lineWidth = 1; g.strokeStyle = col; g.beginPath(); g.moveTo(s * .55, -s * .86); g.lineTo(lx, ly); g.stroke();
        const gr = g.createRadialGradient(lx, ly, 0, lx, ly, s * .5); gr.addColorStop(0, 'rgba(253,186,116,.55)'); gr.addColorStop(1, 'rgba(253,186,116,0)');
        g.fillStyle = gr; g.fillRect(lx - s * .5, ly - s * .5, s, s); g.fillStyle = '#fed7aa'; ell(g, lx, ly, s * .05, s * .06); g.fill();
      }
      g.restore();
    }
    const st = stage(layer, 'wpy', {
      layout(S) {
        const wide = S.W > S.H * 1.1;
        // en portrait, le texte du site descend jusqu'à ~75 % de la hauteur : l'horizon et les pyramides plus bas
        G = { u: clamp(Math.min(S.W, S.H) / 100, 3.6, 11), hz: S.H * (wide ? .74 : .86), wide };
        G.d1 = S.H * (wide ? .86 : .92);
        G.pyr = wide
          ? [[S.W * .14, S.H * .38], [S.W * .3, S.H * .26], [S.W * .86, S.H * .2]]
          : [[S.W * .14, S.H * .13], [S.W * .78, S.H * .1], [S.W * .94, S.H * .07]];
        if (!wisps.length) wisps = Array.from({ length: 14 }, () => ({ x: R(), y: R(), v: rnd(.03, .07), l: rnd(.05, .14), ph: rnd(0, 7) }));
        S.fgTop = Math.round(S.H * .08);
      },
      paint(S, g) {
        const D = S.dark, { W, H, hz } = { W: S.W, H: S.H, hz: G.hz };
        if (D) { starfield(g, W, hz, Math.round(W * H / 2400), 13, '255,255,255', .8); }
        // le soleil (ou la lune) bas, derrière la grande pyramide du milieu
        const sx = G.wide ? W * .42 : W * .4, sy = hz - G.u * 9, sr = G.u * (D ? 3 : 5);
        const halo = g.createRadialGradient(sx, sy, sr * .5, sx, sy, sr * 9);
        halo.addColorStop(0, D ? 'rgba(226,232,240,.2)' : 'rgba(255,214,140,.7)'); halo.addColorStop(1, D ? 'rgba(226,232,240,0)' : 'rgba(255,214,140,0)');
        g.fillStyle = halo; g.fillRect(sx - sr * 9, sy - sr * 9, sr * 18, sr * 18);
        ell(g, sx, sy, sr, sr); g.fillStyle = D ? '#e2e8f0' : '#fff1c7'; g.fill();
        calm(g, S, D ? '12,16,38' : '253,240,218', D ? .4 : .7);
        // dunes du fond, pyramides, dune du milieu, sphinx
        dune(g, S, hz, G.u * 1.2, 4, 0, D ? '#2a2d4a' : '#e9c48e');
        const P = D ? { lit: '#5b6385', shade: '#363b5a', course: 'rgba(20,24,44,.35)' } : { lit: '#e8b56a', shade: '#b77b3f', course: 'rgba(120,70,30,.22)' };
        for (const [x, h] of G.pyr) pyramid(g, S, x, hz + G.u * .6, h * 1.55, h, P);
        dune(g, S, hz + G.u * 4, G.u * 1.6, 3, 2, D ? '#24273f' : '#e1b57a');
        // le sphinx : un corps allongé et une tête, en silhouette, devant la pyramide de droite
        const fx = G.wide ? W * .7 : W * .45, fy = hz + G.u * 4.5, fs = G.u * 2.2;
        g.fillStyle = D ? '#30344f' : '#c99a5c';
        g.beginPath(); g.moveTo(fx - fs * 3, fy); g.lineTo(fx - fs * 2.8, fy - fs * .9); g.lineTo(fx + fs * .6, fy - fs * 1.1); g.lineTo(fx + fs * .9, fy - fs * 2.2); g.lineTo(fx + fs * 1.6, fy - fs * 2.3); g.lineTo(fx + fs * 1.8, fy - fs * 1.4); g.lineTo(fx + fs * 2.4, fy - fs * .5); g.lineTo(fx + fs * 2.6, fy); g.closePath(); g.fill();
        dune(g, S, G.d1, G.u * 2, 3, 1, D ? '#1d1f33' : '#d9a965');
        dune(g, S, S.H * .97, G.u * 1.5, 2, 4, D ? '#17192a' : '#cf9b56');
      },
      update(S, dt) {
        if (!caravan) caravan = { x: -G.u * 30, v: G.u * 1.6 };
        caravan.x += caravan.v * dt; if (caravan.x > S.W + G.u * 30) caravan.x = -G.u * 30;
        for (const w of wisps) { w.x += w.v * dt; if (w.x > 1.2) { w.x = -.2; w.y = R(); } }
        hawk.a += dt * .35;
      },
      draw(S, g) {
        const D = S.dark, T = S.T, col = D ? '#0e1020' : '#6b4423';
        // le faucon : de grands cercles lents à droite, ailes qui battent rarement
        const hx = S.W * (G.wide ? .8 : .7) + Math.cos(hawk.a) * G.u * 9, hy = S.H * .26 + Math.sin(hawk.a) * G.u * 3, flap = Math.sin(T * 9) * (Math.sin(T * .7) > .6 ? 1 : .15);
        g.strokeStyle = D ? 'rgba(203,213,225,.55)' : 'rgba(87,56,30,.7)'; g.lineWidth = Math.max(1.2, G.u * .22); g.lineCap = 'round';
        g.beginPath(); g.moveTo(hx - G.u * 1.6, hy - G.u * flap * .6); g.quadraticCurveTo(hx - G.u * .7, hy - G.u * .5, hx, hy); g.quadraticCurveTo(hx + G.u * .7, hy - G.u * .5, hx + G.u * 1.6, hy - G.u * flap * .6); g.stroke();
        // la caravane, sur la crête de la dune du premier plan
        if (caravan) for (let i = 0; i < 4; i++) {
          const x = caravan.x - i * G.u * 6.5; if (x < -G.u * 6 || x > S.W + G.u * 6) continue;
          g.save(); g.translate(x, duneY(S, x) + G.u * .3); camel(g, G.u * (i ? 4.2 : 4.6), T, i * 1.3, col, D && i === 0); g.restore();
          if (i === 1) { g.save(); g.translate(x - G.u * 3.2, duneY(S, x - G.u * 3.2) + G.u * .3); const b = Math.abs(Math.sin(T * 3.4)) * G.u * .2; g.fillStyle = col; ell(g, 0, -G.u * 2.6 - b, G.u * .45, G.u * .45); g.fill(); g.fillRect(-G.u * .4, -G.u * 2.2 - b, G.u * .8, G.u * 1.6); g.lineWidth = G.u * .3; g.strokeStyle = col; g.beginPath(); g.moveTo(-G.u * .2, -G.u * .6 - b); g.lineTo(-G.u * .2 + Math.sin(T * 3.4) * G.u * .5, 0); g.moveTo(G.u * .2, -G.u * .6 - b); g.lineTo(G.u * .2 - Math.sin(T * 3.4) * G.u * .5, 0); g.stroke(); g.restore(); }
        }
        // le sable qui file au ras des dunes
        g.lineWidth = 1;
        for (const w of wisps) {
          const x = w.x * S.W, y = G.hz + (S.H - G.hz) * (.2 + .7 * w.y) + Math.sin(T + w.ph) * G.u * .3, L = w.l * S.W;
          const gr = g.createLinearGradient(x - L, 0, x, 0); gr.addColorStop(0, 'rgba(255,240,210,0)'); gr.addColorStop(1, D ? 'rgba(148,163,184,.22)' : 'rgba(255,244,220,.55)');
          g.strokeStyle = gr; g.beginPath(); g.moveTo(x - L, y + G.u * .3); g.quadraticCurveTo(x - L / 2, y - G.u * .4, x, y); g.stroke();
        }
      },
      debug(S, what) { if (what === 'caravan') { caravan = caravan || { v: G.u * 1.6 }; caravan.x = S.W * .55; } return { x: caravan && caravan.x }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🧊 Ice Caps (idée de finnnnn, 2026-10-24), assorti au bouton et au skin Ice : « des pics de glace hauts et pointus, ou
   * une rivière gelée avec des montagnes enneigées ». Les deux : des montagnes enneigées au fond, de grands pics de glace
   * bleue à facettes sur les côtés, et une rivière d'eau froide au milieu où dérivent des plaques de glace. La neige tombe,
   * des reflets brillent sur les facettes de temps en temps. Thème sombre : la nuit polaire et une aurore verte qui ondule
   * en haut ; thème clair : un ciel bleu glacé, la glace presque blanche.
   */
  SCENES.icecaps = layer => {
    const R = Math.random;
    let G = {}, floes = [], flakes = [], glints = [], spires = [];
    function spire(g, S, s) {
      const D = S.dark, { x, base, w, h, lean } = s, tip = [x + lean * w, base - h];
      const faces = [[[x - w / 2, base], tip, [x - w * .1, base]], [[x - w * .1, base], tip, [x + w * .2, base]], [[x + w * .2, base], tip, [x + w / 2, base]]];
      const cols = D ? ['#1e3a5f', '#2d5a86', '#16304f'] : ['#cfeefc', '#f5fcff', '#9fd8f2'];
      faces.forEach((f, i) => { g.fillStyle = cols[i]; g.beginPath(); g.moveTo(...f[0]); g.lineTo(...f[1]); g.lineTo(...f[2]); g.closePath(); g.fill(); });
      // une arête claire et de la neige sur la base
      g.strokeStyle = D ? 'rgba(165,243,252,.45)' : 'rgba(255,255,255,.95)'; g.lineWidth = Math.max(1, w * .02);
      g.beginPath(); g.moveTo(...tip); g.lineTo(x - w * .1, base); g.stroke();
      g.fillStyle = D ? '#5b6b88' : '#ffffff'; ell(g, x, base, w * .62, w * .1); g.fill();
    }
    const st = stage(layer, 'wic', {
      layout(S) {
        const wide = S.W > S.H * 1.1, u = clamp(Math.min(S.W, S.H) / 100, 3.6, 11);
        G = { u, hz: S.H * (wide ? .7 : .78), wide };
        G.river = [S.W * (wide ? .36 : .25), S.W * (wide ? .64 : .75)];
        const H = S.H, W = S.W, r = seeded(9);
        spires = [];
        // de grands pics sur les côtés (jamais derrière le texte du site), plus petits vers le milieu
        for (const side of [-1, 1]) for (let i = 0; i < (wide ? 4 : 2); i++) {
          const k = i / (wide ? 4 : 2), x = side < 0 ? W * (.03 + k * .3) : W * (.97 - k * .3);
          spires.push({ x, base: H * (wide ? .9 : .95) + r() * u * 3, w: u * (7 + r() * 5) * (1 - k * .4), h: H * (wide ? .42 : .3) * (1 - k * .5) * (.75 + r() * .35), lean: (r() - .5) * .3 });
        }
        spires.sort((a, b) => a.base - b.base);
        if (!floes.length) floes = Array.from({ length: 7 }, (_, i) => ({ y: i / 7, x: R(), s: rnd(.6, 1.2), ph: rnd(0, 7) }));
        if (!flakes.length) flakes = Array.from({ length: 70 }, () => ({ x: R(), y: R(), v: rnd(.03, .08), r: rnd(.6, 1.8), ph: rnd(0, 7) }));
      },
      paint(S, g) {
        const D = S.dark, { W, H } = S, u = G.u, hz = G.hz;
        if (D) starfield(g, W, hz, Math.round(W * H / 3000), 29, '255,255,255', .75);
        // les montagnes enneigées au fond, en deux rangs
        // une chaîne : de larges sommets, des cols entre eux, et un capuchon de neige qui suit les deux pentes
        const range = (y0, amp, seed, col, snow, shade) => {
          const r = seeded(seed), pts = [];
          for (let x = -u * 10; x <= W + u * 20; x += u * (16 + r() * 14)) pts.push([x, y0 - amp * (.5 + r() * .5)]);
          const vals = pts.slice(0, -1).map((p, i) => [(p[0] + pts[i + 1][0]) / 2 + (r() - .5) * u * 4, y0 - amp * r() * .2]);
          g.fillStyle = col; g.beginPath(); g.moveTo(pts[0][0], H); pts.forEach((p, i) => { g.lineTo(p[0], p[1]); if (vals[i]) g.lineTo(...vals[i]); }); g.lineTo(pts[pts.length - 1][0], H); g.fill();
          pts.forEach((p, i) => {
            const L = vals[i - 1] || [p[0] - u * 12, y0], Rv = vals[i] || [p[0] + u * 12, y0], k = .32, lx = p[0] + (L[0] - p[0]) * k, ly = p[1] + (L[1] - p[1]) * k, rx = p[0] + (Rv[0] - p[0]) * k, ry = p[1] + (Rv[1] - p[1]) * k;
            // le versant à l'ombre (à droite), puis la neige, dentelée en bas
            g.fillStyle = shade; g.beginPath(); g.moveTo(...p); g.lineTo(...Rv); g.lineTo(p[0] + (Rv[0] - p[0]) * .25, y0 + amp * .05); g.closePath(); g.fill();
            g.fillStyle = snow; g.beginPath(); g.moveTo(...p); g.lineTo(lx, ly);
            for (let j = 1; j < 4; j++) { const t = j / 4; g.lineTo(lx + (rx - lx) * t, ly + (ry - ly) * t + (j % 2 ? u * 1.2 : -u * .2)); }
            g.lineTo(rx, ry); g.closePath(); g.fill();
          });
        };
        range(hz - u * 1, H * (G.wide ? .2 : .1), 3, D ? '#1b2a44' : '#c9dcec', D ? '#8aa0bf' : '#ffffff', D ? 'rgba(8,15,32,.35)' : 'rgba(120,150,180,.18)');
        range(hz + u * 1.5, H * .1, 7, D ? '#14223a' : '#b2cbe0', D ? '#a7b8cf' : '#f4fbff', D ? 'rgba(8,15,32,.4)' : 'rgba(120,150,180,.2)');
        calm(g, S, D ? '8,15,32' : '236,247,253', D ? .45 : .85);
        // la neige des rives et la rivière (l'eau sombre et froide, en perspective)
        g.fillStyle = D ? '#3a4a66' : '#f8fcff'; g.fillRect(0, hz + u * 2, W, H);
        const [a, b] = G.river, mid = (a + b) / 2;
        const wg = g.createLinearGradient(0, hz, 0, H); wg.addColorStop(0, D ? '#0b2540' : '#5fb2d9'); wg.addColorStop(1, D ? '#123a5c' : '#2f86b8');
        g.fillStyle = wg; g.beginPath(); g.moveTo(mid - u * 2, hz + u * 2); g.lineTo(mid + u * 2, hz + u * 2); g.bezierCurveTo(b - u * 4, H * .82, b + u * 6, H * .9, b + u * 8, H); g.lineTo(a - u * 8, H); g.bezierCurveTo(a - u * 6, H * .9, a + u * 4, H * .82, mid - u * 2, hz + u * 2); g.fill();
        for (const s of spires) spire(g, S, s);
      },
      update(S, dt) {
        for (const f of floes) { f.y += dt * .022; if (f.y > 1) { f.y = 0; f.x = R(); } }
        for (const k of flakes) { k.y += k.v * dt; if (k.y > 1.02) { k.y = -.02; k.x = R(); } }
        if (R() < dt * .8 && spires.length) { const s = pick(spires); glints.push({ x: s.x + s.lean * s.w * .6, y: s.base - s.h * rnd(.3, .7), t: 0 }); }
        for (const q of glints) q.t += dt;
        glints = glints.filter(q => q.t < .9);
      },
      draw(S, g) {
        const D = S.dark, T = S.T, u = G.u, hz = G.hz, [a, b] = G.river, mid = (a + b) / 2;
        // l'aurore (sombre seulement) : deux rideaux verts qui ondulent, sur les côtés hauts de l'écran
        if (D) {
          g.save(); g.globalCompositeOperation = 'lighter';
          for (const [x0, x1, c] of [[0, S.W * .4, '52,211,153'], [S.W * .6, S.W, '45,212,191']]) {
            for (let x = x0; x < x1; x += 6) {
              const y = S.H * (.12 + .05 * Math.sin(x / 90 + T * .4) + .03 * Math.sin(x / 37 - T * .7)), h = S.H * (.16 + .06 * Math.sin(x / 50 + T * .5));
              // jamais derrière le texte du site, et des bouts de rideau fondus (pas de bord vertical)
              const q = (1 - quiet(S, x, y + h * .7)) * Math.sin(Math.PI * (x - x0) / (x1 - x0)); if (q < .02) continue;
              const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, `rgba(${c},0)`); gr.addColorStop(.7, `rgba(${c},${(.14 * q).toFixed(3)})`); gr.addColorStop(1, `rgba(${c},0)`);
              g.fillStyle = gr; g.fillRect(x, y, 6, h);
            }
          }
          g.restore();
        }
        // les plaques de glace qui descendent la rivière (plus grandes près de nous), et un reflet qui ondule
        for (const f of floes) {
          const p = f.y, y = hz + u * 2 + (S.H - hz - u * 2) * p * p, half = (u * 2 + ((b - a) / 2 + u * 8) * p * p), x = mid + (f.x - .5) * half * 1.4;
          const s = u * f.s * (.6 + 4 * p * p), bob = Math.sin(T * 1.3 + f.ph) * s * .05;
          g.fillStyle = D ? '#a9bfd6' : '#ffffff'; g.beginPath(); g.moveTo(x - s, y + bob); g.lineTo(x - s * .4, y - s * .3 + bob); g.lineTo(x + s * .7, y - s * .25 + bob); g.lineTo(x + s, y + s * .05 + bob); g.lineTo(x + s * .2, y + s * .3 + bob); g.closePath(); g.fill();
          g.fillStyle = D ? 'rgba(14,30,52,.6)' : 'rgba(47,134,184,.35)'; g.fillRect(x - s * .8, y + s * .3 + bob, s * 1.6, Math.max(1, s * .08));
        }
        g.strokeStyle = D ? 'rgba(165,243,252,.18)' : 'rgba(255,255,255,.5)'; g.lineWidth = 1;
        for (let i = 0; i < 5; i++) { const p = (i + .5) / 5, y = hz + u * 2 + (S.H - hz) * p * p, half = u * 2 + ((b - a) / 2) * p * p; g.beginPath(); g.moveTo(mid - half * .6 + Math.sin(T + i) * u, y); g.lineTo(mid + half * .2 + Math.sin(T + i) * u, y); g.stroke(); }
        // les reflets : une petite étoile qui s'allume sur une facette
        for (const q of glints) { const k = Math.sin(q.t / .9 * Math.PI), s = u * 1.4 * k; g.strokeStyle = `rgba(255,255,255,${(.9 * k).toFixed(2)})`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(q.x - s, q.y); g.lineTo(q.x + s, q.y); g.moveTo(q.x, q.y - s); g.lineTo(q.x, q.y + s); g.stroke(); }
        // la neige
        for (const k of flakes) {
          const x = (k.x + Math.sin(T * .6 + k.ph) * .01) * S.W, y = k.y * S.H, q = 1 - .6 * quiet(S, x, y);
          g.fillStyle = D ? `rgba(255,255,255,${(.75 * q).toFixed(2)})` : `rgba(148,184,214,${(.8 * q).toFixed(2)})`; ell(g, x, y, k.r, k.r); g.fill();
        }
      },
      debug(S, what) { if (what === 'glint') for (const s of spires) glints.push({ x: s.x + s.lean * s.w * .6, y: s.base - s.h * .5, t: .4 }); return { spires: spires.length }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🎪 Circus (idée de sennybex1, 2026-10-28) : « un fond de cirque, avec des animaux, des drapeaux, à manger et à boire,
   * des obstacles, et un effet de rotation qui change la caméra ». On lève les yeux sous le grand chapiteau : les bandes
   * rouges et crème du toit convergent vers le mât, au-dessus du site, et tournent très lentement (la caméra qui tourne).
   * Des guirlandes de fanions, deux projecteurs qui balaient la piste. En bas, la piste : un éléphant fait rouler un
   * ballon, une otarie jongle, un cerceau à franchir (l'obstacle), un cornet de pop-corn qui saute et un gobelet de soda
   * sur le rebord. Thème sombre : le chapiteau le soir (rouge sombre, ampoules) ; thème clair : en plein jour (rouge vif et
   * crème, pâles en haut pour le texte).
   */
  SCENES.circus = layer => {
    const R = Math.random;
    let G = {}, pops = [], el = { x: .2, dir: 1 }, seal = { t: 0 }, roof = null;
    const FLAGS = ['#ef4444', '#facc15', '#3b82f6', '#22c55e', '#f97316', '#a855f7'];
    const st = stage(layer, 'wci', {
      layout(S) {
        const wide = S.W > S.H * 1.1, u = clamp(Math.min(S.W, S.H) / 100, 3.6, 11);
        G = { u, wide, cx: S.W / 2, cy: -S.H * .12, ringY: S.H * (wide ? .9 : .93), ringRx: S.W * (wide ? .46 : .6), ringRy: S.H * .07 };
        G.ringTop = G.ringY - G.ringRy;
        // le toit tourne : peint une fois dans son propre canevas (à demi-résolution), sous le décor, que le navigateur fait
        // seulement tourner (transform : aucun nouveau dessin)
        const Rr = Math.hypot(Math.max(G.cx, S.W - G.cx), S.H - G.cy) + 4, half = Math.ceil(Rr * .5);
        if (roof) roof.remove();
        const cv = roof = doc.createElement('canvas');
        cv.width = cv.height = half * 2; cv.className = 'wci-roof';
        cv.style.cssText = `left:${G.cx - Rr}px;top:${G.cy - Rr}px;width:${Rr * 2}px;height:${Rr * 2}px`;
        layer.insertBefore(cv, layer.querySelector('.wci-bg'));
        const g = cv.getContext('2d'), n = 24; g.scale(.5, .5);
        const c1 = S.dark ? '#5a1620' : '#f6c9c4', c2 = S.dark ? '#2a0c14' : '#fff4e6';
        for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? c1 : c2; g.beginPath(); g.moveTo(Rr, Rr); g.arc(Rr, Rr, Rr, i / n * Math.PI * 2, (i + 1) / n * Math.PI * 2); g.closePath(); g.fill(); }
        // les coutures et l'ombre qui monte vers le mât
        const sh = g.createRadialGradient(Rr, Rr, 0, Rr, Rr, Rr); sh.addColorStop(0, S.dark ? 'rgba(0,0,0,.55)' : 'rgba(120,40,40,.18)'); sh.addColorStop(.35, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(0, 0, Rr * 2, Rr * 2);
        G.Rr = Rr;
        calmEl(layer, S, S.dark ? '24,6,10' : '255,248,240', S.dark ? .6 : .82);
      },
      paint(S, g) {
        // la piste : le sable, le rebord rouge à étoiles dorées
        const D = S.dark, { cx, ringY, ringRx, ringRy, u } = G;
        g.fillStyle = D ? '#3b2a1a' : '#e9cf9e'; ell(g, cx, ringY + ringRy * .25, ringRx, ringRy * 1.4); g.fill();
        g.strokeStyle = D ? '#7f1d1d' : '#dc2626'; g.lineWidth = u * 1.6; ell(g, cx, ringY, ringRx, ringRy); g.stroke();
        g.fillStyle = D ? '#f5c66a' : '#facc15';
        for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, x = cx + Math.cos(a) * ringRx, y = ringY + Math.sin(a) * ringRy; if (Math.sin(a) < -.2) continue; ell(g, x, y, u * .3, u * .3); g.fill(); }
      },
      update(S, dt) {
        // l'éléphant va et vient sur la gauche de la piste et passe dans le cerceau (sur ordinateur, le milieu de la piste
        // est caché par les panneaux du site)
        el.x += el.dir * dt * .022; if (el.x > .3) el.dir = -1; if (el.x < .03) el.dir = 1;
        seal.t += dt;
        if (R() < dt * 1.5) pops.push({ x: rnd(-.3, .3), vy: -rnd(60, 110), y: 0, vx: rnd(-20, 20), t: 0 });
        for (const p of pops) { p.t += dt; p.vy += 220 * dt; p.y += p.vy * dt; p.x += p.vx * dt / 100; }
        pops = pops.filter(p => p.t < 1.4);
      },
      draw(S, g) {
        const D = S.dark, T = S.T, { cx, cy, u } = G;
        // le toit qui tourne (lentement : un tour en 3 minutes), puis un voile calme derrière le texte
        if (roof) roof.style.transform = `rotate(${(T * 2).toFixed(2)}deg)`;
        // deux guirlandes de fanions, qui se balancent un peu
        for (const [y0, sag, ph] of [[S.H * .1, S.H * .07, 0], [S.H * .2, S.H * .05, 2]]) {
          const P = t => [t * S.W, y0 + 4 * (sag + Math.sin(T * .8 + ph) * u * .3) * t * (1 - t)];
          g.strokeStyle = D ? 'rgba(254,243,199,.35)' : 'rgba(120,53,15,.4)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= 30; i++) { const [x, y] = P(i / 30); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
          const n = Math.round(S.W / (u * 4));
          for (let i = 1; i < n; i++) {
            const [x, y] = P(i / n), q = 1 - .75 * quiet(S, x, y);
            g.globalAlpha = (D ? .75 : .9) * q; g.fillStyle = FLAGS[(i + ph) % FLAGS.length];
            g.beginPath(); g.moveTo(x - u * .9, y); g.lineTo(x + u * .9, y); g.lineTo(x + Math.sin(T * 2 + i) * u * .15, y + u * 1.7); g.closePath(); g.fill();
          }
          g.globalAlpha = 1;
        }
        // les projecteurs : deux cônes de lumière qui balaient la piste depuis les coins hauts
        g.save(); g.globalCompositeOperation = D ? 'lighter' : 'source-over';
        for (const [x0, ph] of [[S.W * .02, 0], [S.W * .98, 2.2]]) {
          const tx = cx + Math.sin(T * .35 + ph) * G.ringRx * .7, ty = G.ringY, a = Math.atan2(ty - 0, tx - x0), L = Math.hypot(tx - x0, ty), w = .07;
          const gr = g.createLinearGradient(x0, 0, tx, ty); gr.addColorStop(0, D ? 'rgba(254,243,199,0)' : 'rgba(255,240,200,0)'); gr.addColorStop(1, D ? 'rgba(254,243,199,.18)' : 'rgba(255,236,170,.4)');
          g.fillStyle = gr; g.beginPath(); g.moveTo(x0, 0); g.arc(x0, 0, L, a - w, a + w); g.closePath(); g.fill();
          ell(g, tx, ty, G.ringRx * .16, G.ringRy * .5); g.fillStyle = D ? 'rgba(254,243,199,.16)' : 'rgba(255,248,220,.6)'; g.fill();
        }
        g.restore();
        const ink = D ? '#1a0b10' : '#3b2a2a';
        // le cerceau (l'obstacle), à gauche de la piste, sur le chemin de l'éléphant
        const hx = cx - G.ringRx * .78, hy = G.ringTop - u * 6;
        g.strokeStyle = D ? '#f59e0b' : '#f97316'; g.lineWidth = u * .5; ell(g, hx, hy, u * 3.4, u * 5.5); g.stroke();
        g.strokeStyle = ink; g.lineWidth = u * .35; g.beginPath(); g.moveTo(hx, hy + u * 5.5); g.lineTo(hx, G.ringTop + u * .5); g.stroke();
        // l'éléphant qui fait rouler son ballon (il marche dessus, le ballon tourne)
        const ex = cx - G.ringRx + G.ringRx * 2 * el.x, br = u * 3, by = G.ringTop - br, rot = ex / br;
        g.save(); g.translate(ex, by); g.rotate(rot);
        for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? (D ? '#1e40af' : '#3b82f6') : (D ? '#b91c1c' : '#ef4444'); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, br, i * Math.PI / 2, (i + 1) * Math.PI / 2); g.closePath(); g.fill(); }
        g.fillStyle = D ? '#facc15' : '#fde047'; ell(g, 0, 0, br * .25, br * .25); g.fill();
        g.restore();
        {
          const s = u * 5, bob = Math.sin(T * 4) * u * .15;
          g.save(); g.translate(ex, by - br - bob); g.scale(el.dir, 1);
          g.fillStyle = D ? '#64748b' : '#94a3b8';
          ell(g, 0, -s * .45, s * .55, s * .38); g.fill();
          for (const [x, k] of [[-.3, 1], [.25, -1]]) { g.fillRect(s * x - s * .09, -s * .2, s * .18, s * .22 + Math.sin(T * 4) * k * s * .03); }
          ell(g, s * .5, -s * .65, s * .28, s * .26); g.fill();
          g.fillStyle = D ? '#475569' : '#7c8ea5'; ell(g, s * .38, -s * .65, s * .16, s * .22); g.fill();
          g.strokeStyle = D ? '#64748b' : '#94a3b8'; g.lineWidth = s * .1; g.lineCap = 'round'; g.beginPath(); g.moveTo(s * .72, -s * .6); g.quadraticCurveTo(s * .9, -s * .3, s * (.8 + Math.sin(T * 2) * .08), -s * .15); g.stroke();
          g.fillStyle = ink; ell(g, s * .58, -s * .72, s * .03, s * .03); g.fill();
          g.fillStyle = FLAGS[0]; g.beginPath(); g.moveTo(s * .4, -s * .9); g.lineTo(s * .55, -s * 1.15); g.lineTo(s * .62, -s * .88); g.closePath(); g.fill();
          g.restore();
        }
        // l'otarie qui jongle : assise à droite, le ballon monte et redescend sur son nez
        {
          const sx = cx + G.ringRx * .92, sy = G.ringTop, s = u * 4.2, j = Math.abs(Math.sin(seal.t * 2.4)), nose = [sx - s * .32, sy - s * 1.25];
          g.fillStyle = D ? '#334155' : '#475569';
          g.beginPath(); g.moveTo(sx + s * .4, sy); g.quadraticCurveTo(sx + s * .45, sy - s * .7, sx - s * .1, sy - s * 1.05); g.quadraticCurveTo(sx - s * .4, sy - s * 1.3, nose[0], nose[1] + s * .05); g.quadraticCurveTo(sx - s * .1, sy - s * .8, sx - s * .2, sy); g.closePath(); g.fill();
          ell(g, sx - s * .25, sy - s * .05, s * .22, s * .07); g.fill();
          g.fillStyle = ink; ell(g, sx - s * .15, sy - s * 1.12, s * .03, s * .03); g.fill();
          const bx = nose[0], byy = nose[1] - s * .22 - j * s * 1.1, bs = s * .2;
          g.save(); g.translate(bx, byy); g.rotate(seal.t * 5);
          for (let i = 0; i < 3; i++) { g.fillStyle = [FLAGS[1], FLAGS[2], FLAGS[0]][i]; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, bs, i * Math.PI * 2 / 3, (i + 1) * Math.PI * 2 / 3); g.closePath(); g.fill(); }
          g.restore();
        }
        // le pop-corn qui saute de son cornet, et le gobelet de soda, sur le rebord à gauche
        {
          const px = cx + G.ringRx * .68, py = G.ringTop + u * .5, s = u * 2.2;
          g.fillStyle = '#fffbeb'; for (const p of pops) { ell(g, px + p.x * s * 3, py - s * 1.5 + p.y, u * .32, u * .28); g.fill(); }
          g.fillStyle = '#fef3c7'; for (let i = 0; i < 5; i++) { ell(g, px + (i - 2) * s * .22, py - s * 1.45 - (i % 2) * s * .15, s * .2, s * .17); g.fill(); }
          g.fillStyle = '#dc2626'; g.beginPath(); g.moveTo(px - s * .55, py - s * 1.4); g.lineTo(px + s * .55, py - s * 1.4); g.lineTo(px + s * .38, py); g.lineTo(px - s * .38, py); g.closePath(); g.fill();
          g.fillStyle = '#fff'; for (const k of [-.18, .18]) g.fillRect(px + k * s - s * .06, py - s * 1.4, s * .12, s * 1.4);
          const dx = px + s * 1.4;
          g.fillStyle = D ? '#1d4ed8' : '#3b82f6'; g.beginPath(); g.moveTo(dx - s * .4, py - s * 1.2); g.lineTo(dx + s * .4, py - s * 1.2); g.lineTo(dx + s * .3, py); g.lineTo(dx - s * .3, py); g.closePath(); g.fill();
          g.fillStyle = '#fff'; g.fillRect(dx - s * .44, py - s * 1.3, s * .88, s * .12);
          g.strokeStyle = '#f472b6'; g.lineWidth = s * .08; g.beginPath(); g.moveTo(dx + s * .05, py - s * 1.3); g.lineTo(dx + s * .25, py - s * 1.9); g.stroke();
        }
      },
      stop() { if (roof) roof.remove(); const c = layer.querySelector(':scope > .wcalm'); if (c) c.remove(); },
      debug(S, what) { return { el: el.x }; },
    });
    return st;
  };

  /* ===============================================================================================================
   * Fonds d'idées de joueurs du 2026-11-05, lot « étranges » : 4th Dimension (légendaire), Avernus, Candy Land,
   * Cracked Screen, Stacks of Money.
   */
  const hslA = (h, s, l, a) => `hsla(${Math.round(((h % 360) + 360) % 360)},${s}%,${l}%,${a})`;
  // couleur de chaque rareté (comme la bille d'Aether) ; Infinite = arc-en-ciel, décidé par chaque scène
  const TIER_HUE = { common: [0, 0, 70], uncommon: [142, 70, 50], rare: [217, 90, 60], epic: [271, 90, 65], anomaly: [25, 95, 55], mythic: [0, 0, 100], celestial: [199, 90, 70], divine: [48, 96, 55], godlike: [0, 84, 60] };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🌀 4th Dimension (idée de finnnnn, 2026-10-27, légendaire) : « des formes qui se retournent dans différentes
   * orientations, des couleurs qui changent bizarrement dans l'espace ou le temps, avec des motifs sur tout l'écran ».
   * Un hypercube (tesseract) en fil de lumière tourne dans les plans de la quatrième dimension : vu en perspective, son
   * cube intérieur passe dehors et l'extérieur rentre dedans. Un 16-cellules plus petit tourne de l'autre côté. Derrière,
   * une trame de points dont la taille et la couleur suivent des ondes qui se croisent : les couleurs glissent dans
   * l'espace et le temps. Réactions (fond légendaire) : à partir de Rare, une onde de la couleur de la rareté traverse la
   * trame et les formes accélèrent ; à partir de Mythic, le tesseract se retourne entièrement (un demi-tour dans un plan
   * de la 4e dimension) dans un éclair ; Infinite fait tout cela en arc-en-ciel.
   */
  SCENES.fourthdim = layer => {
    const TES = [], TE = [], CELL = [], CE = [];
    for (let i = 0; i < 16; i++) TES.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1]);
    for (let i = 0; i < 16; i++) for (let b = 0; b < 4; b++) { const j = i ^ (1 << b); if (j > i) TE.push([i, j]); }
    for (let a = 0; a < 4; a++) for (const s of [1, -1]) { const v = [0, 0, 0, 0]; v[a] = s * 1.5; CELL.push(v); }
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) if ((i >> 1) !== (j >> 1)) CE.push([i, j]);
    let G = {}, ang = [0, 0, 0, 0], boost = 0, flip = null, waves = [], hueOff = 0, tierHSL = null;
    // rotation dans un plan (i, j) de l'espace à 4 dimensions
    const rot = (v, i, j, a) => { const c = Math.cos(a), s = Math.sin(a), r = v.slice(); r[i] = v[i] * c - v[j] * s; r[j] = v[i] * s + v[j] * c; return r; };
    const proj = (v, cx, cy, sc) => { const k = 1 / (3 - v[3]), x = v[0] * k, y = v[1] * k, z = v[2] * k, k2 = 1 / (3.2 - z); return [cx + x * k2 * sc, cy + y * k2 * sc, v[3]]; };
    function shape(g, S, V, E, cx, cy, sc, extra, hue0) {
      const D = S.dark, P = V.map(v => { let p = rot(v, 0, 3, ang[0] + extra); p = rot(p, 1, 3, ang[1]); p = rot(p, 2, 3, ang[2]); p = rot(p, 0, 1, ang[3]); return proj(p, cx, cy, sc); });
      g.lineCap = 'round';
      for (const pass of [0, 1]) E.forEach(([a, b], i) => {
        const h = hue0 + i * 11 + hueOff + (P[a][2] + P[b][2]) * 40, l = D ? 62 : 45;
        g.strokeStyle = pass ? hslA(h, 90, D ? 75 : 40, .9) : hslA(h, 90, l, D ? .16 : .14); g.lineWidth = pass ? Math.max(1, G.u * .22) : G.u * 1.1;
        g.beginPath(); g.moveTo(P[a][0], P[a][1]); g.lineTo(P[b][0], P[b][1]); g.stroke();
      });
      for (const p of P) { g.fillStyle = D ? 'rgba(255,255,255,.85)' : 'rgba(30,27,75,.8)'; ell(g, p[0], p[1], G.u * .32, G.u * .32); g.fill(); }
    }
    const st = stage(layer, 'w4d', {
      layout(S) {
        const wide = S.W > S.H * 1.1, u = clamp(Math.min(S.W, S.H) / 100, 3.6, 11);
        // le tesseract sur le côté droit en paysage (le site est au milieu), en bas en portrait ; le 16-cellules en face
        G = { u, wide, a: wide ? [S.W * .84, S.H * .5, Math.min(S.W * .5, S.H * 1.1)] : [S.W * .5, S.H * .86, S.W * 1.3], b: wide ? [S.W * .13, S.H * .62, Math.min(S.W * .3, S.H * .7)] : [S.W * .5, S.H * .1, S.W * .5] };
        G.step = Math.max(20, Math.round(Math.min(S.W, S.H) / 28));
        calmEl(layer, S, S.dark ? '9,6,24' : '250,249,255', S.dark ? .65 : .85);
      },
      update(S, dt) {
        const sp = 1 + boost;
        ang[0] += dt * .31 * sp; ang[1] += dt * .23 * sp; ang[2] += dt * .17 * sp; ang[3] += dt * .07 * sp;
        boost = Math.max(0, boost - dt * boost * .7 - dt * .05);
        hueOff += dt * 18;
        if (flip && (flip.t += dt) > 1.8) flip = null;
        for (const w of waves) w.t += dt;
        waves = waves.filter(w => w.t < 3);
      },
      draw(S, g) {
        const D = S.dark, T = S.T, st0 = G.step;
        // la trame : des carrés dont la taille et la teinte suivent trois ondes qui se croisent (et les ondes des tirages)
        for (let y = st0 / 2; y < S.H; y += st0) for (let x = st0 / 2; x < S.W; x += st0) {
          let v = Math.sin(x * .011 + T * .7) + Math.sin(y * .014 - T * .5) + Math.sin((x + y) * .007 + T * .3);
          let wc = null;
          for (const w of waves) { const d = Math.hypot(x - w.x, y - w.y) - w.t * Math.max(S.W, S.H) * .45, k = Math.exp(-d * d / 4000) * (1 - w.t / 3); if (k > .05) { v += k * 3; wc = w; } }
          const q = 1 - .85 * quiet(S, x, y), s = st0 * (.1 + .12 * (v + 3) / 2) * (wc ? 1.4 : 1);
          if (q < .1) continue;
          g.fillStyle = wc && wc.hsl ? hslA(wc.hsl[0], wc.hsl[1], wc.hsl[2], (D ? .5 : .55) * q) : hslA(v * 50 + T * 20 + x * .05, 80, D ? 60 : 50, (D ? .22 : .3) * q);
          g.fillRect(x - s / 2, y - s / 2, s, s);
        }
        g.save(); if (D) g.globalCompositeOperation = 'lighter';
        const fl = flip ? Math.PI * ease(Math.min(1, flip.t / 1.4)) : 0;
        shape(g, S, TES, TE, ...G.a, fl, 0);
        shape(g, S, CELL, CE, ...G.b, 0, 180);
        g.restore();
        if (flip && flip.t < .5) { const k = 1 - flip.t / .5, [cx, cy, sc] = G.a, r = sc * .6, gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, flip.c.replace('ALPHA', (.55 * k).toFixed(3))); gr.addColorStop(1, flip.c.replace('ALPHA', '0')); g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2); }
      },
      roll(S, tier, n, rank) {
        // image fixe : l'onde et l'éclair resteraient figés (même souci que Yin and Yang, Fwm, 2026-11-08)
        if (S.still || !(rank >= 3)) return;
        const hsl = tier === 'infinite' ? null : TIER_HUE[tier] || null;
        boost = 1 + rank * .5;
        waves.push({ x: G.a[0], y: G.a[1], t: 0, hsl });
        if (rank >= 6) { const c = hsl ? hslA(hsl[0], hsl[1], Math.min(hsl[2], 85), 'ALPHA') : hslA(hueOff, 90, 70, 'ALPHA'); flip = { t: 0, c }; }
      },
      stop() { const c = layer.querySelector(':scope > .wcalm'); if (c) c.remove(); },
      debug(S, what) { if (what === 'mythic') st.roll('mythic', 1, 6); if (what === 'rare') st.roll('rare', 1, 3); return { boost, flip: !!flip }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * ☯️ Yin and Yang (idée de MAYO, 2026-11-06, légendaire) : « le symbole qui tourne et les couleurs qui se mélangent ;
   * un fond légendaire qui irait avec l'animation Yin and Yang » (le skin de kaz), d'après son image : un grand taiji
   * lumineux dans une fumée noire et blanche qui tourbillonne. Le taiji tourne lentement sur le côté (en bas en portrait),
   * des bras de fumée en spirale partent de son bord, et des volutes noires et blanches tournent autour en changeant de
   * couleur selon leur côté du symbole : le blanc se mêle au noir. Sombre : de la fumée lumineuse dans la nuit ; clair :
   * de l'encre sur du papier. Réactions (fond légendaire) : à partir de Rare, un anneau de la couleur de la rareté part
   * du symbole et la fumée accélère ; à partir de Mythic, le noir et le blanc s'échangent dans un demi-tour (comme le
   * skin) ; Infinite fait tout cela en arc-en-ciel.
   */
  SCENES.taiji = layer => {
    const R = Math.random, TAU = Math.PI * 2;
    let G = {}, smoke = [], rot = 0, boost = 0, puff = 0, inv = false, swap = null, rings = [], spr = null;
    // une volute de fumée : un disque flou peint une fois, blanc ou noir
    const blob = rgb => { const c = doc.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'), gr = g.createRadialGradient(48, 48, 0, 48, 48, 48); gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(.45, `rgba(${rgb},.55)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, 96, 96); return c; };
    const WHITE = blob('255,255,255'), BLACK = blob('0,0,0');
    // le taiji peint une fois, avec son halo et de la fumée dans chaque moitié
    // signalé par Electroproton (2026-11-20) : « a little crusty; you can see the individual pixels ». L'image était peinte
    // en pixels CSS puis agrandie par la densité de l'écran (×2 sur Retina) : elle est peinte à cette densité (k, au plus 2)
    // et dessinée à sa taille CSS (n / k).
    function taiji(r, D, k = 1) {
      const pad = r * .45, n = Math.ceil((r + pad) * 2), c = doc.createElement('canvas'); c.width = c.height = Math.ceil(n * k);
      const g = c.getContext('2d'), o = n / 2, W = '#f4f4f5', K = '#060607', rs = seeded(13);
      g.scale(c.width / n, c.width / n);
      const halo = g.createRadialGradient(o, o, r * .9, o, o, r + pad); halo.addColorStop(0, D ? 'rgba(255,255,255,.55)' : 'rgba(10,10,12,.35)'); halo.addColorStop(.25, D ? 'rgba(226,232,240,.18)' : 'rgba(10,10,12,.12)'); halo.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = halo; g.fillRect(0, 0, n, n);
      // le disque clair, puis la moitié sombre par-dessus (à droite, sa tête en haut)
      ell(g, o, o, r, r); g.fillStyle = W; g.fill();
      const yin = () => { g.beginPath(); g.arc(o, o, r, -Math.PI / 2, Math.PI / 2); g.arc(o, o + r / 2, r / 2, Math.PI / 2, -Math.PI / 2, true); g.arc(o, o - r / 2, r / 2, Math.PI / 2, -Math.PI / 2); g.closePath(); };
      yin(); g.fillStyle = K; g.fill();
      // de la fumée dans chaque moitié : des voiles de l'autre couleur, très légers, pour que ce ne soit pas un aplat
      g.save(); ell(g, o, o, r, r); g.clip();
      for (let i = 0; i < 26; i++) { const a = rs() * TAU, d = rs() * r, x = o + Math.cos(a) * d, y = o + Math.sin(a) * d, s = r * (.25 + rs() * .45); g.globalAlpha = .1 + rs() * .1; g.drawImage(x > o ? WHITE : BLACK, x - s, y - s, s * 2, s * 2); }
      g.restore(); g.globalAlpha = 1;
      // les deux points, et le bord lumineux (sombre) ou à l'encre (clair)
      ell(g, o, o - r / 2, r * .14, r * .14); g.fillStyle = W; g.fill();
      ell(g, o, o + r / 2, r * .14, r * .14); g.fillStyle = K; g.fill();
      g.strokeStyle = D ? 'rgba(255,255,255,.9)' : 'rgba(10,10,12,.85)'; g.lineWidth = Math.max(1.5, r * .018); ell(g, o, o, r, r); g.stroke();
      return c;
    }
    // sa version inversée : le même taiji retourné d'un demi-tour (noir et blanc échangés, au pixel près). Avant, une
    // version repeinte à part : à la fin de l'échange, le symbole revenait d'un coup à ses couleurs d'avant puis
    // s'inversait sans transition (signalé par Potato_Potato, 2026-11-08).
    const turned = c => { const t = doc.createElement('canvas'); t.width = t.height = c.width; const g = t.getContext('2d'); g.translate(c.width, c.height); g.rotate(Math.PI); g.drawImage(c, 0, 0); return t; };
    // un bras de fumée en spirale qui part du bord du taiji : un ruban qui s'affine et ondule
    function arm(g, S, i, white, lag) {
      const { cx, cy, r, ex } = G, base = (i + lag * .5) / G.arms * TAU + rot * .55 - lag * .35, L = [], Rr = [], N = 30, len = 2.6 + (i % 3) * .5 - lag * .6;
      for (let k = 0; k <= N; k++) {
        const q = k / N, th = q * len, d = r * (1.02 + th * .72 + Math.sin(th * 2.6 + S.T * .9 + i * 1.7) * .07), a = base + th * 1.2 + th * th * .16;
        const x = cx + Math.cos(a) * d * ex, y = cy + Math.sin(a) * d, wdt = r * (.3 - lag * .12) * Math.sin(Math.PI * Math.min(1, q * 1.3 + .04)) * (1 - q * .7);
        const nx = -Math.sin(a), ny = Math.cos(a);
        L.push([x + nx * wdt, y + ny * wdt]); Rr.push([x - nx * wdt, y - ny * wdt]);
      }
      const D = S.dark, f = lag ? .5 : 1;
      // une couleur qui s'efface vers la zone du texte du site (même centre que calm) : le texte gris reste lisible ; les
      // dégradés sont gardés jusqu'au prochain layout (en créer 30 par image coûtait cher)
      const fade = (rgb, a) => { const key = rgb + a; if (G.fades.has(key)) return G.fades.get(key); const portrait = S.H > S.W, x = S.W / 2, y = S.H * (portrait ? .38 : .32), rad = Math.max(S.W * (portrait ? .62 : .4), 280) * 1.15, gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${rgb},${(a * .04).toFixed(3)})`); gr.addColorStop(.6, `rgba(${rgb},${(a * .3).toFixed(3)})`); gr.addColorStop(1, `rgba(${rgb},${a.toFixed(3)})`); G.fades.set(key, gr); return gr; };
      g.beginPath(); L.forEach((p, k) => (k ? g.lineTo(...p) : g.moveTo(...p))); for (let k = Rr.length - 1; k >= 0; k--) g.lineTo(...Rr[k]); g.closePath();
      g.fillStyle = white ? (D ? fade('241,245,249', .2 * f) : `rgba(255,255,255,${.7 * f})`) : (D ? `rgba(0,0,0,${.75 * f})` : fade('12,12,14', .2 * f));
      g.fill();
      // le bord éclairé, d'un seul côté : c'est lui qui fait la flamme
      g.beginPath(); L.forEach((p, k) => (k ? g.lineTo(...p) : g.moveTo(...p)));
      g.strokeStyle = D ? fade('255,255,255', (white ? .55 : .4) * f) : fade('12,12,14', (white ? .3 : .45) * f);
      g.lineWidth = Math.max(1, r * .012); g.stroke();
    }
    const st = stage(layer, 'wyy', {
      layout(S) {
        const wide = S.W > S.H * 1.1, u = clamp(Math.min(S.W, S.H) / 100, 3.6, 11);
        // le taiji à droite en paysage (le site est au milieu), en bas en portrait
        G = wide ? { u, wide, cx: S.W * .8, cy: S.H * .56, r: Math.min(S.W * .15, S.H * .3), ex: 1.35, arms: 8 } : { u, wide, cx: S.W * .5, cy: S.H * .9, r: Math.min(S.W * .4, S.H * .17), ex: 1.1, arms: 6 };
        G.k = Math.min(root.devicePixelRatio || 1, 2);
        const t0 = taiji(G.r, S.dark, G.k); spr = [t0, turned(t0)]; G.fades = new Map();
        const n = Math.round(clamp(S.W * S.H / 16000, 40, 75));
        if (smoke.length !== n) smoke = Array.from({ length: n }, () => ({ a: R() * TAU, r0: 1.1 + Math.pow(R(), .8) * 4.2, ph: R() * TAU, sz: rnd(.35, .8), v: rnd(.7, 1.3), front: R() < .3 }));
        calmEl(layer, S, S.dark ? '5,5,7' : '246,246,244', S.dark ? .62 : .94);
      },
      paint(S, g) {
        if (S.dark) starfield(g, S.W, S.H, Math.round(S.W * S.H / 5000), 23, '226,232,240', .55);
        else { const r = seeded(29); for (let i = 0; i < S.W * S.H / 6000; i++) { g.fillStyle = `rgba(20,20,24,${(.05 + r() * .08).toFixed(3)})`; ell(g, r() * S.W, r() * S.H, .5 + r(), .5 + r()); g.fill(); } }
      },
      update(S, dt) {
        const sp = 1 + boost;
        rot += dt * .28 * sp;
        for (const p of smoke) p.a += dt * (.05 + .22 / p.r0) * p.v * sp;
        boost = Math.max(0, boost - dt * boost * .6 - dt * .04);
        puff = Math.max(0, puff - dt * .7);
        if (swap && (swap.t += dt) > 1.4) { inv = !inv; swap = null; }
        for (const w of rings) w.t += dt;
        rings = rings.filter(w => w.t < 2.6);
      },
      draw(S, g) {
        const D = S.dark, T = S.T, { cx, cy, r, ex } = G;
        // l'échange (Mythic+) : k va de 0 à 1 ; tout passe à l'autre couleur en douceur, puis inv bascule sans saut
        const k = swap ? ease(Math.min(1, swap.t / 1.2)) : 0;
        // les volutes : leur couleur dépend du côté du symbole où elles passent, elle change en tournant (le mélange)
        const vol = front => {
          const k0 = g.getTransform().a;
          for (const p of smoke) {
            if (p.front !== front) continue;
            const d = r * (p.r0 + Math.sin(T * .17 + p.ph) * .3 + puff * .8), x = cx + Math.cos(p.a) * d * ex, y = cy + Math.sin(p.a) * d;
            const s = r * p.sz * (.4 + p.r0 * .1) * (1 + puff * .3), q = 1 - .85 * quiet(S, x, y);
            if (q < .08 || x < -s * 2 || x > S.W + s * 2 || y < -s || y > S.H + s) continue;
            const wv = .5 + .5 * Math.sin(p.a - rot * .55 + p.ph * .4 + (inv ? Math.PI : 0) + k * Math.PI);
            const a = (front ? .5 : 1) * q * (D ? .3 : .22), tang = Math.atan2(Math.cos(p.a), -Math.sin(p.a) * ex);
            g.setTransform(k0, 0, 0, k0, x * k0, y * k0); g.rotate(tang); g.scale(2.4, .7);
            // une seule image quand la volute est presque toute blanche ou toute noire (ce sont de grandes images)
            const aw = a * (D ? wv : wv * .5), ak = a * (1 - wv) * (D ? 1.4 : .7);
            if (aw > .012) { g.globalAlpha = aw; g.drawImage(WHITE, -s, -s, s * 2, s * 2); }
            if (ak > .012) { g.globalAlpha = ak; g.drawImage(BLACK, -s, -s, s * 2, s * 2); }
          }
          g.setTransform(k0, 0, 0, k0, 0, 0); g.globalAlpha = 1;
        };
        vol(false);
        // les bras en spirale, blancs et noirs à tour de rôle (inversés après un échange, en fondu pendant)
        for (const lag of [1, 0]) for (let i = 0; i < G.arms; i++) {
          const w = (i % 2 === 0) !== inv;
          if (!k) { arm(g, S, i, w, lag); continue; }
          g.globalAlpha = 1 - k; arm(g, S, i, w, lag); g.globalAlpha = k; arm(g, S, i, !w, lag);
        }
        g.globalAlpha = 1;
        // le taiji : il tourne, et l'échange le fait tourner d'un demi-tour de plus ; à la fin, sa version inversée sans
        // ce demi-tour est la même image
        const n = spr[0].width / G.k; // taille CSS de l'image (peinte à la densité de l'écran)
        g.save(); g.translate(cx, cy); g.rotate(rot + k * Math.PI); g.drawImage(spr[inv ? 1 : 0], -n / 2, -n / 2, n, n); g.restore();
        vol(true);
        // les anneaux des tirages (Rare+), de la couleur de la rareté ; Infinite en arc-en-ciel
        for (const w of rings) {
          const q = w.t / 2.6, rad = r * (1.05 + easeOut(q) * 3.2), a = (1 - q) * (1 - q);
          g.lineWidth = r * (.1 - q * .07);
          g.strokeStyle = w.hsl ? hslA(w.hsl[0], w.hsl[1], D ? Math.max(w.hsl[2], 60) : Math.min(w.hsl[2], 50), a * .85) : hslA(T * 120 + q * 200, 90, D ? 65 : 50, a * .85);
          g.beginPath(); g.ellipse(cx, cy, rad * ex, rad, 0, 0, TAU); g.stroke();
        }
        // l'éclair de l'échange
        if (swap && swap.t < .5) { const f = 1 - swap.t / .5, rad = r * 1.6, gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad); gr.addColorStop(0, swap.c.replace('ALPHA', (.6 * f).toFixed(3))); gr.addColorStop(1, swap.c.replace('ALPHA', '0')); g.fillStyle = gr; g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); }
      },
      roll(S, tier, n, rank) {
        if (!(rank >= 3)) return;
        // image fixe (mode performance) : l'anneau et l'éclair restaient figés à leur première image (signalé par Fwm,
        // 2026-11-08) ; on échange seulement les couleurs, sans animation
        if (S.still) { if (rank >= 6) inv = !inv; return; }
        const hsl = tier === 'infinite' ? null : TIER_HUE[tier] || null;
        boost = 1 + rank * .45; puff = Math.min(1, .3 + rank * .08);
        rings.push({ t: 0, hsl });
        if (rank >= 6 && !swap) swap = { t: 0, c: hsl ? hslA(hsl[0], hsl[1], Math.min(hsl[2], 85), 'ALPHA') : hslA(S.T * 120, 90, 75, 'ALPHA') };
      },
      stop() { const c = layer.querySelector(':scope > .wcalm'); if (c) c.remove(); },
      debug(S, what) { if (what === 'mythic') st.roll('mythic', 1, 6); if (what === 'rare') st.roll('rare', 1, 3); if (what === 'infinite') st.roll('infinite', 1, 10); return { boost, inv, swap: !!swap }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🎇 Fireworks Night (idée de Big Sexy, 2026-11-06, acceptée par Sacha le 2026-11-11, légendaire) : « un fond de feux
   * d'artifice : plus la rareté est grande, plus le boum est gros, et la couleur est celle de la rareté ». Une nuit de
   * fête au-dessus d'une ville sur la colline, avec une grande roue. Au repos, une petite fusée monte de temps en temps
   * et s'ouvre doucement (peu d'activité : le texte reste lisible). À chaque révélation : la fusée monte (anticipation),
   * la bombe éclate (éclair, gerbe blanche puis colorée, le ciel s'éclaire) et les étincelles ralentissent, tombent et
   * s'éteignent (frottement + gravité). La taille et le nombre de bombes suivent la rareté, la couleur est celle de la
   * rareté (la table --wr des fonds, css/style.css) : Common un petit pop, Rare une pivoine avec un cœur, Epic deux bombes
   * qui crépitent, Mythic+ un vrai spectacle (anneaux, chrysanthèmes), Divine / Godlike / Infinite un bouquet final
   * (saules dorés, paillettes, une salve finale, l'arc-en-ciel pour Infinite). Trash et pire : la fusée monte de travers
   * et fait pschitt (un pétard mouillé). Id « fireworks » : « firework » est le skin de HSI.
   * Les étincelles ne sont pas intégrées pas à pas : leur position a une formule exacte (frottement linéaire k, gravité g)
   * x = x0 + vx·A(t), y = y0 + vy·A(t) + g·(t − A(t))/k avec A(t) = (1 − e^(−k·t))/k. Une bombe = un seul temps : deux
   * exponentielles par image et par point de traînée, puis une multiplication par étincelle. Au plus ~1 600 étincelles.
   */
  SCENES.fireworks = layer => {
    const R = Math.random, TAU = Math.PI * 2, CAP = 1600;
    // [couleur, seconde couleur] de chaque rareté (rgb sans « rgba( ») : la table --wr des fonds (css/style.css) ;
    // les mauvaises raretés (pétard mouillé) gardent leur teinte de carte : brun, gris, vert pâle
    const PAL = {
      landwaste: ['163,230,53', '120,113,108'], garbage: ['168,162,158', '120,113,108'], trash: ['200,168,124', '146,64,14'],
      common: ['209,213,219', '255,255,255'], uncommon: ['16,185,129', '167,243,208'], rare: ['59,130,246', '191,219,254'],
      epic: ['168,85,247', '233,213,255'], anomaly: ['249,115,22', '254,215,170'], mythic: ['244,63,94', '255,255,255'],
      celestial: ['56,189,248', '255,255,255'], divine: ['253,224,71', '255,255,255'], godlike: ['251,191,36', '244,63,94'],
    };
    // au repos : des couleurs de fête au hasard, plus douces
    const IDLE = ['244,114,182', '250,204,21', '56,189,248', '74,222,128', '192,132,252', '251,146,60'];
    const rainbow = i => { const h = i / 6 * 360, f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (.62 - .55 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return `${f(0)},${f(8)},${f(4)}`; };
    // thème clair (ciel du soir) : des couleurs plus soutenues, le blanc devient la couleur foncée (sinon invisible)
    const toneMemo = new Map();
    const tone = (rgb, D) => {
      if (D) return rgb;
      let v = toneMemo.get(rgb);
      if (!v) { const c = rgb.split(',').map(Number), l = (c[0] + c[1] + c[2]) / 3, k = l > 215 ? .42 : l > 150 ? .62 : .8; v = c.map(x => Math.round(x * k)).join(','); toneMemo.set(rgb, v); }
      return v;
    };
    let G = {}, shells = [], rockets = [], sparks = [], smoke = [], queue = [], next = rnd(2, 4), live = 0, frozen = null;
    // une volute de fumée : un disque flou peint une fois, clair la nuit, gris sur le ciel du soir (thème clair)
    const blob = rgb => { const c = doc.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(.5, `rgba(${rgb},.45)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c; };
    const PUFF = blob('255,255,255'), PUFF_L = blob('70,74,110');
    // un endroit du ciel pour une bombe de rayon r : loin du texte du site (quiet), des bords et des bombes récentes
    // 1 si un panneau opaque du site cache ce point (les cartes de quêtes, la cagnotte…) : une bombe dessous ne se verrait pas
    const covered = (x, y) => {
      if (doc.documentElement.classList.contains('wall-trying')) return 0; // aperçu plein écran : le site est effacé
      let el = doc.elementFromPoint(x, y);
      for (let k = 0; el && k < 8 && el !== doc.body && el.id !== 'app'; k++, el = el.parentElement) {
        const cs = getComputedStyle(el), bg = cs.backgroundColor;
        if (cs.backgroundImage !== 'none' || (bg !== 'transparent' && !/,\s*0\)$/.test(bg))) return 1;
      }
      return 0;
    };
    // band : une bande de hauteur imposée (fractions de l'écran), pour le pétard mouillé qui monte peu
    function spot(S, r, band) {
      let best = null, bs = 1e9;
      for (let i = 0; i < 14; i++) {
        // en portrait, le haut de l'écran est le titre et le nombre : là-haut, seulement sur les côtés
        const up = !band && G.portrait && R() < .25, y = band ? rnd(band[0], band[1]) * S.H : G.portrait ? (up ? rnd(.12, .3) : rnd(.5, .76)) * S.H : rnd(.14, .64) * S.H;
        const x = (up ? (R() < .5 ? rnd(.06, .24) : rnd(.76, .94)) : rnd(.07, .93)) * S.W;
        let s = quiet(S, x, y) * 3 + covered(x, y) * 2.5 + Math.max(0, r - x) / r + Math.max(0, x + r - S.W) / r + Math.max(0, y + r * .4 - G.hz) / r;
        for (const o of shells) if (S.T - o.t0 < o.life * .8) s += Math.max(0, 1 - Math.hypot(o.x - x, o.y - y) / (o.R + r)) * 2;
        for (const q of queue) if (q.x != null) s += Math.max(0, 1 - Math.hypot(q.x - x, q.y - y) / (r * 2)) * 2;
        if (s < bs) { bs = s; best = { x, y }; }
      }
      return best;
    }
    // une bombe : o = { x, y, r (rayon en px), n, kind, cols (une couleur par groupe), split, crackle, glit, a }
    //   kind : pop (petit, court), peony (pivoine), chrys (chrysanthème : longues traînées), ring (anneau incliné),
    //          willow (saule : retombe longtemps), dud (pétard mouillé), pistil (le cœur d'une pivoine)
    const KIND = {
      pop: { k: 3, g: 10, life: 1.35, trail: [0, .03, .06, .1], w: .9 },
      peony: { k: 2.6, g: 12, life: 1.75, trail: [0, .04, .08, .13], w: 1 },
      pistil: { k: 2.8, g: 12, life: 1.3, trail: [0, .03, .06], w: .85 },
      chrys: { k: 2.4, g: 13, life: 2.1, trail: [0, .06, .12, .19, .27], w: 1 },
      ring: { k: 2.6, g: 10, life: 1.6, trail: [0, .04, .08, .13], w: 1.05 },
      willow: { k: 3.4, g: 24, life: 3.2, trail: [0, .1, .2, .32, .46, .62], w: .9 },
      dud: { k: 4, g: 46, life: 1.1, trail: [0, .05, .1, .16], w: .8 },
    };
    function burst(S, o) {
      const K = KIND[o.kind], u = G.u, n = Math.max(6, Math.min(o.n, CAP - live));
      const cols = o.cols, groups = cols.map(c => ({ c, vx: [], vy: [] }));
      const rot = R() * TAU, tilt = rnd(.35, .8), tr = R() * TAU, v = o.r * K.k;
      for (let i = 0; i < n; i++) {
        let dx, dy;
        if (o.kind === 'ring') { const a = i / n * TAU + rot, cx = Math.cos(a), cy = Math.sin(a) * tilt; dx = cx * Math.cos(tr) - cy * Math.sin(tr); dy = cx * Math.sin(tr) + cy * Math.cos(tr); }
        else { const z = 1 - 2 * (i + .5) / n, rr = Math.sqrt(1 - z * z), th = i * 2.39996 + rot; dx = rr * Math.cos(th); dy = rr * Math.sin(th); } // une sphère régulière (spirale dorée), vue de face
        const j = o.kind === 'pop' || o.kind === 'dud' ? rnd(.45, 1) : rnd(.9, 1.03);
        const gi = o.rainbow ? Math.floor(((Math.atan2(dy, dx) + Math.PI) / TAU) * cols.length) % cols.length : cols.length > 1 && i % (o.split || 3) === 0 ? 1 : 0;
        groups[gi].vx.push(dx * v * j); groups[gi].vy.push(dy * v * j);
      }
      live += n;
      shells.push({ x: o.x, y: o.y, t0: S.T, R: o.r, n, k: K.k, g: K.g * u, life: K.life * (o.long || 1), trail: K.trail, w: K.w * clamp(u * .32, 1.2, 2.8), groups: groups.filter(g => g.vx.length), crackle: o.crackle, glit: o.glit, a: o.a || 1, idle: o.idle, kill: 0, glow: o.kind !== 'pistil' && o.r > u * 7 });
      if (o.kind !== 'pistil' && smoke.length < 8) smoke.push({ x: o.x, y: o.y, r: o.r * (o.kind === 'dud' ? 1.6 : .8), t: 0, life: rnd(5, 8), vx: rnd(4, 10) * (R() < .5 ? -1 : 1), a: o.kind === 'dud' ? 3 : o.a || 1 });
    }
    // une fusée qui monte jusqu'à (x, y) puis lance ses bombes (spec) ; dud : elle monte mal et fait pschitt
    function launch(S, x, y, spec, dud, idle) {
      const y0 = G.hz - G.u * rnd(.5, 2), x0 = x + G.u * rnd(-3, 3);
      rockets.push({ x0, y0, x1: x, y1: y, t0: S.T, dur: dud ? 1.1 : clamp(.42 + (y0 - y) / S.H * .55, .45, .85), wob: R() * 7, dud, idle, spec });
    }
    const rpos = (r, t) => { const p = clamp(t / r.dur, 0, 1), e = 1 - Math.pow(1 - p, 2.2); return [r.x0 + (r.x1 - r.x0) * e + Math.sin(p * (r.dud ? 14 : 6) + r.wob) * G.u * (r.dud ? 1.2 : .25) * p, r.y0 + (r.y1 - r.y0) * e]; };
    // les bombes d'un tirage selon la rareté (rang de js/app.js : 0 trash, 1 common … 6 mythic … 10 infinite)
    function show(S, tier, rank) {
      const u = G.u, pal = PAL[tier] || PAL.common, inf = tier === 'infinite', c = inf ? null : pal[0], c2 = inf ? null : pal[1];
      for (const o of shells) if (o.idle && !o.kill) o.kill = S.T;
      rockets = rockets.filter(r => !r.idle); queue = queue.filter(q => !q.idle);
      if (!(rank >= 1)) { // pétard mouillé : quelques étincelles ternes et de la fumée
        const r = u * 5, p = spot(S, r * 2, G.portrait ? [.6, .76] : [.46, .66]);
        queue.push({ at: S.T, x: p.x, y: p.y, dud: true, spec: [{ kind: 'dud', r, n: 18, cols: [pal[0], pal[1]], split: 2, a: 1 }] });
        return;
      }
      const RB = Array.from({ length: 6 }, (_, i) => rainbow(i));
      const main = [0, 8, 9.5, 12, 13.5, 15, 17, 18.5, 20, 21, 23][rank] * u, nMain = [0, 40, 52, 70, 90, 100, 120, 130, 140, 150, 170][rank];
      const shots = [];
      // la première bombe (toujours là)
      if (rank === 1) shots.push([{ kind: 'pop', r: main, n: nMain, cols: [c] }]);
      else if (rank === 2) shots.push([{ kind: 'peony', r: main, n: nMain, cols: [c, c2], split: 5 }]);
      else shots.push([{ kind: rank >= 6 ? 'chrys' : 'peony', r: main, n: nMain, cols: inf ? RB : [c], rainbow: inf, crackle: rank >= 4 }, { kind: 'pistil', r: main * .35, n: 26, cols: [inf ? '255,255,255' : c2] }]);
      // les suivantes
      const extra = [0, 0, 0, 0, 1, 2, 4, 5, 6, 8, 10][rank];
      for (let i = 0; i < extra; i++) {
        const r = main * rnd(.6, .85), kinds = rank >= 7 ? ['peony', 'ring', 'chrys', 'willow'] : rank >= 5 ? ['peony', 'ring', 'chrys'] : ['peony'];
        const kind = rank >= 8 && i % 3 === 2 ? 'willow' : pick(kinds);
        const cols = inf ? [RB[(i * 2) % 6], RB[(i * 2 + 3) % 6]] : kind === 'willow' ? [c] : i % 2 ? [c2 === '255,255,255' ? c : c2, c] : [c];
        const s = [{ kind, r, n: Math.round(nMain * (kind === 'ring' ? .45 : .6)), cols, split: 4, crackle: rank >= 6 && kind !== 'ring', glit: rank >= 8 }];
        if (kind === 'ring' && rank >= 6) s.push({ kind: 'pistil', r: r * .4, n: 22, cols: [c2 || '255,255,255'] });
        shots.push(s);
      }
      // Divine+ : le bouquet final, une salve de trois puis la plus grosse bombe, qui scintille
      if (rank >= 8) {
        for (let i = 0; i < 3; i++) shots.push([{ kind: i === 1 ? 'willow' : 'peony', r: main * .75, n: Math.round(nMain * .55), cols: inf ? [RB[i * 2]] : [i === 1 && c2 !== '255,255,255' ? c2 : c], glit: true, salvo: true }]);
        shots.push([{ kind: 'chrys', r: main * 1.15, n: nMain + 20, cols: inf ? RB : [c, c2], rainbow: inf, split: 3, crackle: true, glit: true, long: 1.25, final: true }, { kind: 'ring', r: main * .7, n: 48, cols: [inf ? '255,255,255' : c2] }]);
      }
      // le calendrier : les fusées partent l'une après l'autre (plus serrées pour un bouquet), la salve ensemble
      const gap = rank >= 8 ? .3 : rank >= 6 ? .42 : .5;
      let at = S.T;
      shots.forEach((s, i) => {
        if (i) at += s[0].salvo && shots[i - 1][0].salvo ? .06 : s[0].final ? .55 : gap * rnd(.75, 1.2);
        queue.push({ at, spec: s });
      });
      queue.sort((a, b) => a.at - b.at);
    }
    function freeze(S, cols) {
      // image fixe (mouvement réduit, mode performance) : trois bombes figées en pleine ouverture, de la couleur du dernier
      // tirage (ou de couleurs de fête)
      shells = []; rockets = []; sparks = []; smoke = []; queue = []; live = 0;
      const u = G.u;
      [[.17, .28, 13], [.84, .25, 15], [.22, .6, 8]].forEach(([fx, fy, rr], i) => {
        const r = rr * u, p = G.portrait ? { x: S.W * (i ? fx : .3), y: S.H * (i === 1 ? .62 : i ? .72 : .55) } : { x: S.W * fx, y: S.H * fy };
        burst(S, { x: p.x, y: p.y, kind: i === 1 ? 'chrys' : 'peony', r, n: 90, cols: cols ? [cols[i % cols.length]] : [IDLE[i * 2]] });
        const s = shells[shells.length - 1]; s.t0 = S.T - s.life * (.32 + i * .06);
      });
      smoke = [];
    }
    const hash = (i, k) => ((Math.imul(i + 1, 2654435761) ^ Math.imul(k + 7, 40503)) >>> 0) % 1000 / 1000;
    const st = stage(layer, 'wfw', {
      layout(S) {
        const portrait = S.H > S.W * 1.1;
        G = { portrait, u: clamp(Math.min(S.W, S.H) / 100, 4.2, 10), hz: S.H * (portrait ? .9 : .87) };
        calmEl(layer, S, S.dark ? '5,7,20' : '214,216,240', S.dark ? .5 : .72);
        if (S.still) { freeze(S, frozen); }
      },
      paint(S, g) {
        const { hz, u } = G, W = S.W, H = S.H, D = S.dark, r = seeded(77), sr = (a, b) => a + r() * (b - a);
        starfield(g, W, hz * .8, Math.round(W * hz / (D ? 2600 : 5200)), 19, '255,255,255', D ? .6 : .45);
        const far = D ? '#0e1232' : '#6a70a6', mid = D ? '#090c24' : '#555b92', near = D ? '#04050d' : '#3d4277';
        // la lueur de la ville sur l'horizon
        const glow = g.createLinearGradient(0, hz - u * 14, 0, hz);
        glow.addColorStop(0, D ? 'rgba(251,146,60,0)' : 'rgba(253,186,116,0)'); glow.addColorStop(1, D ? 'rgba(251,146,60,.12)' : 'rgba(253,186,116,.3)');
        g.fillStyle = glow; g.fillRect(0, hz - u * 14, W, u * 14);
        const hill = x => hz - u * (2.2 + 1.6 * Math.sin(x / W * 3.4 + .8) + .7 * Math.sin(x / W * 9.5));
        g.fillStyle = far; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, hill(x)); g.lineTo(W, H); g.fill();
        // la grande roue de la fête, à gauche (à droite en portrait, le texte du jeu est au milieu)
        const wx = W * (G.portrait ? .82 : .14), wr = u * (G.portrait ? 7 : 8.5), wy = hill(wx) - wr - u * 1.2;
        g.strokeStyle = far; g.lineWidth = Math.max(1.2, u * .28);
        g.beginPath(); g.moveTo(wx - wr * .55, hill(wx) + u); g.lineTo(wx, wy); g.lineTo(wx + wr * .55, hill(wx) + u); g.stroke();
        g.lineWidth = Math.max(1, u * .16); ell(g, wx, wy, wr, wr); g.stroke();
        g.lineWidth = Math.max(.8, u * .08); g.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.moveTo(wx, wy); g.lineTo(wx + Math.cos(a) * wr, wy + Math.sin(a) * wr); } g.stroke();
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .26; g.fillStyle = far; rr(g, wx + Math.cos(a) * wr - u * .55, wy + Math.sin(a) * wr, u * 1.1, u * .9, u * .2); g.fill(); }
        for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; g.fillStyle = i % 2 ? (D ? 'rgba(253,224,71,.75)' : 'rgba(255,240,200,.85)') : (D ? 'rgba(244,114,182,.65)' : 'rgba(255,214,231,.85)'); ell(g, wx + Math.cos(a) * wr, wy + Math.sin(a) * wr, u * .17, u * .17); g.fill(); }
        // la ville sur la colline : des toits et des fenêtres allumées (pas derrière la roue)
        const bx0 = G.portrait ? W * .04 : W * .3, bx1 = G.portrait ? W * .66 : W * .96;
        for (let x = bx0; x < bx1;) {
          const bw = u * sr(2.2, 5), bh = u * sr(2, x > W * .55 && x < W * .75 ? 9 : 6), y = hill(x + bw / 2) + u * .6;
          g.fillStyle = mid; g.fillRect(x, y - bh, bw, bh + u * 2);
          for (let wy2 = y - bh + u * .7; wy2 < y - u * .4; wy2 += u * 1.1) for (let wx2 = x + u * .45; wx2 < x + bw - u * .5; wx2 += u * 1.05) if (r() < .4) { g.fillStyle = r() < .6 ? (D ? 'rgba(253,224,71,.6)' : 'rgba(255,236,170,.8)') : (D ? 'rgba(254,215,170,.45)' : 'rgba(255,245,225,.7)'); g.fillRect(wx2, wy2, u * .42, u * .48); }
          x += bw + u * sr(.1, 1.2);
        }
        // le premier plan : une colline sombre et quelques arbres
        const near0 = x => H - u * (4 + 1.6 * Math.sin(x / W * 2.4 + 2));
        g.fillStyle = near; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, Math.max(near0(x), hz + u * .8)); g.lineTo(W, H); g.fill();
        for (let x = r() * u * 4; x < W; x += u * sr(3, 9)) { if (x > W * .3 && x < W * .7 && r() < .7) continue; const y = Math.max(near0(x), hz + u * .8) + u * .4, h = u * sr(2.5, 4.5); g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + h * .3, y); g.lineTo(x - h * .3, y); g.closePath(); g.fill(); }
      },
      update(S, dt) {
        const T = S.T, u = G.u;
        // au repos : une petite fusée de temps en temps, jamais pendant un spectacle
        if (T > next) {
          if (!queue.length && !rockets.length && shells.length < 2) { const r = u * rnd(6, 8.5), p = spot(S, r); queue.push({ at: T, x: p.x, y: p.y, idle: true, spec: [{ kind: 'peony', r, n: 48, cols: [pick(IDLE)], a: .7, idle: true }] }); }
          next = T + rnd(4, 8);
        }
        while (queue.length && queue[0].at <= T) {
          const q = queue.shift(), p = q.x != null ? q : spot(S, q.spec[0].r);
          launch(S, p.x, p.y, q.spec, q.dud, q.idle);
        }
        for (let i = rockets.length - 1; i >= 0; i--) {
          const rk = rockets[i], t = T - rk.t0, [x, y] = rpos(rk, t);
          if (sparks.length < 260 && R() < (rk.dud ? .9 : .7)) sparks.push({ x, y, vx: rnd(-14, 14), vy: rnd(5, 30), t: 0, life: rnd(.25, .55) });
          if (t >= rk.dur) {
            rockets.splice(i, 1); for (const o of rk.spec) burst(S, Object.assign({ x, y }, o));
            // pschitt : la mèche crachote encore un peu en retombant
            if (rk.dud) for (let j = 0; j < 30; j++) sparks.push({ x: x + rnd(-1, 1) * u, y, vx: rnd(-25, 25), vy: rnd(-30, 10), t: -j * .025, life: rnd(.35, .7), c: rk.spec[0].cols[j % 2] });
          }
        }
        for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.t += dt; if (s.t < 0) continue; s.x += s.vx * dt; s.y += (s.vy += u * 12 * dt) * dt; if (s.t > s.life) sparks.splice(i, 1); }
        for (let i = shells.length - 1; i >= 0; i--) if (T - shells[i].t0 > shells[i].life) { live -= shells[i].n; shells.splice(i, 1); }
        for (let i = smoke.length - 1; i >= 0; i--) { const m = smoke[i]; m.t += dt; m.x += m.vx * dt; m.y -= u * .25 * dt; m.r += u * .4 * dt; if (m.t > m.life) smoke.splice(i, 1); }
      },
      draw(S, g) {
        const D = S.dark, T = S.T, u = G.u;
        // l'éclat des bombes récentes éclaire la fumée
        let lit = 0;
        for (const s of shells) { const t = T - s.t0; if (t < .6) lit += (1 - t / .6) * s.R / (u * 12); }
        lit = Math.min(1.5, lit);
        for (const m of smoke) {
          const k = Math.min(1, m.t / .6) * (1 - m.t / m.life), a = (D ? .05 + .07 * lit : .06) * k * m.a;
          if (a < .005) continue;
          g.globalAlpha = Math.min(.3, a); g.drawImage(D ? PUFF : PUFF_L, m.x - m.r, m.y - m.r * .8, m.r * 2, m.r * 1.6);
        }
        g.globalAlpha = 1;
        g.globalCompositeOperation = D ? 'lighter' : 'source-over';
        // le ciel s'éclaire autour des grosses bombes (sombre seulement), et l'éclair blanc de l'éclatement
        let glows = 0;
        for (let i = shells.length - 1; i >= 0; i--) {
          const s = shells[i], t = T - s.t0;
          if (D && s.glow && t < .8 && glows < 1) {
            glows++;
            const r = s.R * 1.9, k = Math.pow(1 - t / .8, 2) * .22 * s.a, gr = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
            gr.addColorStop(0, `rgba(${s.groups[0].c},${k.toFixed(3)})`); gr.addColorStop(1, `rgba(${s.groups[0].c},0)`);
            g.fillStyle = gr; g.fillRect(s.x - r, s.y - r, r * 2, r * 2);
          }
          if (t < .12) {
            const k = 1 - t / .12, r = s.R * (.05 + .12 * (1 - k)), gr = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, r), c0 = D ? '255,255,255' : tone(s.groups[0].c, D), a0 = (D ? .75 : .55) * k * s.a;
            gr.addColorStop(0, `rgba(${c0},${a0.toFixed(3)})`); gr.addColorStop(.35, `rgba(${c0},${(a0 * .35).toFixed(3)})`); gr.addColorStop(1, `rgba(${c0},0)`);
            g.fillStyle = gr; g.fillRect(s.x - r, s.y - r, r * 2, r * 2);
          }
        }
        // les fusées : une traînée chaude qui s'amincit, la tête blanche, les étincelles qui tombent
        g.lineCap = 'round';
        const warm = D ? '255,214,150' : '150,80,20';
        for (const rk of rockets) {
          const t = T - rk.t0;
          for (let j = 0; j < 5; j++) {
            const [xa, ya] = rpos(rk, Math.max(0, t - j * .045)), [xb, yb] = rpos(rk, Math.max(0, t - (j + 1) * .045));
            g.strokeStyle = `rgba(${warm},${(.75 * (1 - j / 5)).toFixed(3)})`; g.lineWidth = Math.max(1, u * .22 * (1 - j / 6));
            g.beginPath(); g.moveTo(xa, ya); g.lineTo(xb, yb); g.stroke();
          }
          const [x, y] = rpos(rk, t);
          g.fillStyle = D ? '#fff' : `rgb(${warm})`; ell(g, x, y, Math.max(1.2, u * .2), Math.max(1.2, u * .2)); g.fill();
        }
        for (const s of sparks) { if (s.t < 0) continue; g.fillStyle = `rgba(${s.c ? tone(s.c, D) : warm},${(.8 * (1 - s.t / s.life)).toFixed(3)})`; const z = s.c ? 2.6 : 1.8; g.fillRect(s.x - z / 2, s.y - z / 2, z, z); }
        // les bombes : chaque étincelle est un petit trait de sa position actuelle à celle d'un peu plus tôt (la traînée),
        // en plusieurs passes de plus en plus pâles ; blanc brûlant au début, puis la couleur
        for (const s of shells) {
          const t = T - s.t0, q = t / s.life;
          if (t < 0) continue;
          const fade = (q < .45 ? 1 : Math.pow(Math.max(0, 1 - (q - .45) / .55), 1.4)) * s.a * (s.kill ? Math.max(0, 1 - (T - s.kill) / .35) : 1);
          if (fade < .01) continue;
          const m = s.trail.length, A = [], B = [];
          for (let j = 0; j < m; j++) { const tj = Math.max(0, t - s.trail[j]), a = (1 - Math.exp(-s.k * tj)) / s.k; A.push(a); B.push(s.g * (tj - a) / s.k); }
          const lw = s.w * (1 - .35 * q);
          for (const gr of s.groups) {
            const c = tone(gr.c, D), vx = gr.vx, vy = gr.vy, nn = vx.length;
            // trois passes : la tête, le milieu de la traînée, sa queue (une ligne brisée par étincelle et par passe)
            const mid = Math.min(m - 1, 1 + Math.ceil((m - 2) / 2));
            for (const [ja, jb, k] of [[0, 1, 1], [1, mid, .55], [mid, m - 1, .25]]) {
              if (ja >= jb || A[ja] === A[jb]) continue;
              g.strokeStyle = `rgba(${c},${(fade * k).toFixed(3)})`; g.lineWidth = lw * (1 - ja / m * .6);
              g.beginPath();
              for (let i = 0; i < nn; i++) { g.moveTo(s.x + vx[i] * A[ja], s.y + vy[i] * A[ja] + B[ja]); for (let j = ja + 1; j <= jb; j++) g.lineTo(s.x + vx[i] * A[j], s.y + vy[i] * A[j] + B[j]); }
              g.stroke();
            }
            // le blanc brûlant des premiers instants (sombre)
            if (D && t < .3) {
              g.strokeStyle = `rgba(255,255,255,${((1 - t / .3) * .85 * s.a).toFixed(3)})`; g.lineWidth = lw * .8;
              g.beginPath(); for (let i = 0; i < nn; i++) { g.moveTo(s.x + vx[i] * A[0], s.y + vy[i] * A[0] + B[0]); g.lineTo(s.x + vx[i] * A[1], s.y + vy[i] * A[1] + B[1]); } g.stroke();
            }
            // crépitement / paillettes en fin de vie : des points qui s'allument et s'éteignent au hasard
            if ((s.crackle || s.glit) && q > .5) {
              const step = Math.floor(T * 22), cc = s.glit ? (D ? '255,250,225' : '120,90,10') : (D ? '255,255,255' : c), sz = Math.max(1.4, u * .2);
              g.fillStyle = `rgba(${cc},${Math.min(1, fade * 1.6).toFixed(3)})`;
              for (let i = 0; i < nn; i++) if (hash(i + nn * (s.glit ? 3 : 1), step) < (s.glit ? .35 : .22)) g.fillRect(s.x + vx[i] * A[0] - sz / 2, s.y + vy[i] * A[0] + B[0] - sz / 2, sz, sz);
            }
          }
        }
        g.globalCompositeOperation = 'source-over';
      },
      roll(S, tier, n, rank) {
        if (S.still) {
          // image fixe : les bombes figées prennent la couleur du tirage (Infinite : l'arc-en-ciel) ; un pétard mouillé ne change rien
          if (!(rank >= 1)) return;
          frozen = tier === 'infinite' ? [rainbow(0), rainbow(2), rainbow(4)] : [PAL[tier] ? PAL[tier][0] : PAL.common[0]];
          freeze(S, frozen);
          return;
        }
        show(S, tier, rank == null ? 1 : rank);
        next = Math.max(next, S.T + 6); // pas de fusée au repos juste après
      },
      stop() { const c = layer.querySelector(':scope > .wcalm'); if (c) c.remove(); },
      debug(S, what) { if (PAL[what] || what === 'infinite') st.roll(what, 1, { landwaste: -2, garbage: -1, trash: 0, common: 1, uncommon: 2, rare: 3, epic: 4, anomaly: 5, mythic: 6, celestial: 7, divine: 8, godlike: 9, infinite: 10 }[what]); return { shells: shells.length, live, rockets: rockets.length, queue: queue.length }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🌋 Avernus (idée de qwertyuiop, 2026-10-27) : « une dimension infernale, mais plus orange / rouge clair ». Un monde
   * de volcans sous un ciel de fumée orangée : des pics d'obsidienne bordés de lumière, des rivières de lave qui coulent
   * (des reflets qui avancent le long du lit), un lac de lave, des braises qui montent, des îlots de roche qui flottent en
   * laissant goutter la lave, et de temps en temps un geyser de lave sur le côté. Aucun symbole religieux ni occulte :
   * seulement le paysage. Thème clair : un ciel pêche et corail, la roche brun-rouge ; thème sombre : la nuit rouge.
   */
  SCENES.avernus = layer => {
    const R = Math.random;
    let G = {}, embers = [], blobs = [], nextGeyser = rnd(3, 5);
    const rivers = [];
    const st = stage(layer, 'wav', {
      layout(S) {
        const wide = S.W > S.H * 1.1, u = clamp(Math.min(S.W, S.H) / 100, 3.6, 11);
        G = { u, wide, hz: S.H * (wide ? .7 : .8) };
        // deux rivières de lave qui descendent des volcans des côtés jusqu'au lac
        rivers.length = 0;
        rivers.push([[S.W * .08, G.hz - S.H * .14], [S.W * .18, G.hz + S.H * .02], [S.W * .1, S.H * .88], [S.W * .32, S.H]]);
        rivers.push([[S.W * .9, G.hz - S.H * .16], [S.W * .78, G.hz], [S.W * .94, S.H * .86], [S.W * .7, S.H]]);
        G.isles = wide ? [[S.W * .1, S.H * .34, u * 3.6], [S.W * .9, S.H * .3, u * 3.2], [S.W * .8, S.H * .5, u * 2.2]] : [[S.W * .1, S.H * .7, u * 2.6], [S.W * .9, S.H * .72, u * 2.6]];
        if (!embers.length) embers = Array.from({ length: 60 }, () => ({ x: R(), y: R(), v: rnd(.03, .09), s: rnd(.6, 1.8), ph: rnd(0, 7) }));
      },
      paint(S, g) {
        const D = S.dark, { W, H } = S, u = G.u, hz = G.hz, r = seeded(17);
        calm(g, S, D ? '28,8,8' : '255,246,240', D ? .4 : .88);
        // la chaîne de volcans du fond, un rang de pics d'obsidienne, bordés d'orange
        const ridge = (y0, amp, seed, col, rim, n) => {
          const rr = seeded(seed), pts = [[-20, H]];
          for (let i = 0; i <= n; i++) { const x = i / n * (W + 40) - 20, side = Math.abs(x / W - .5) * 2; pts.push([x, y0 - amp * (.3 + rr() * .7) * (.45 + side * .9)]); pts.push([x + W / n * .5, y0 - amp * rr() * .25]); }
          pts.push([W + 20, H]);
          g.fillStyle = col; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.fill();
          g.strokeStyle = rim; g.lineWidth = Math.max(1, u * .3); g.beginPath(); pts.slice(1, -1).forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke();
        };
        ridge(hz - u * 2, H * .22, 4, D ? '#2a0d0d' : '#b4583f', D ? 'rgba(251,146,60,.5)' : 'rgba(255,200,150,.8)', 9);
        ridge(hz + u * 2, H * .12, 8, D ? '#1a0707' : '#8f3f2d', D ? 'rgba(251,146,60,.4)' : 'rgba(255,190,140,.7)', 13);
        // le lac de lave et sa lueur
        const lg = g.createLinearGradient(0, hz + u * 3, 0, H); lg.addColorStop(0, D ? '#7c1d0c' : '#e8673a'); lg.addColorStop(1, D ? '#c2410c' : '#f59e5b');
        g.fillStyle = lg; g.fillRect(0, hz + u * 4, W, H);
        g.fillStyle = D ? 'rgba(0,0,0,.35)' : 'rgba(120,40,20,.25)';
        for (let i = 0; i < 30; i++) { const x = r() * W, y = hz + u * 5 + r() * (H - hz), w = u * (2 + r() * 6); ell(g, x, y, w, w * .25); g.fill(); }
        // deux volcans sur les côtés : les rivières partent de leur cratère
        for (const P of rivers) {
          const [cx, cy] = P[0], w = S.W * (G.wide ? .16 : .3), b = hz + u * 4;
          g.fillStyle = D ? '#240b0b' : '#9a4532'; g.beginPath(); g.moveTo(cx - w, b); g.lineTo(cx - u * 2.4, cy); g.lineTo(cx + u * 2.4, cy); g.lineTo(cx + w, b); g.closePath(); g.fill();
          g.strokeStyle = D ? 'rgba(251,146,60,.45)' : 'rgba(255,200,150,.8)'; g.lineWidth = Math.max(1, u * .3); g.beginPath(); g.moveTo(cx - w, b); g.lineTo(cx - u * 2.4, cy); g.lineTo(cx + u * 2.4, cy); g.lineTo(cx + w, b); g.stroke();
          const cg = g.createRadialGradient(cx, cy, 0, cx, cy, u * 7); cg.addColorStop(0, D ? 'rgba(253,186,116,.7)' : 'rgba(255,170,90,.7)'); cg.addColorStop(1, 'rgba(253,186,116,0)'); g.fillStyle = cg; g.fillRect(cx - u * 7, cy - u * 7, u * 14, u * 7);
          ell(g, cx, cy, u * 2.4, u * .7); g.fillStyle = D ? '#fb923c' : '#f97316'; g.fill();
        }
        // les lits des rivières (la lave qui coule est dessinée par-dessus, à chaque image)
        for (const P of rivers) { g.strokeStyle = D ? '#9a3412' : '#ea580c'; g.lineWidth = u * 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(...P[0]); g.bezierCurveTo(...P[1], ...P[2], ...P[3]); g.stroke(); }
      },
      update(S, dt) {
        for (const e of embers) { e.y -= e.v * dt; e.x += Math.sin(S.T + e.ph) * dt * .004; if (e.y < -.02) { e.y = 1.02; e.x = R(); } }
        if (S.T > nextGeyser) {
          nextGeyser = S.T + rnd(7, 12);
          const left = R() < .5, x = S.W * (left ? .06 : .94), y = G.hz + G.u * 4;
          for (let i = 0; i < 26; i++) blobs.push({ x, y, vx: rnd(-.4, .4) * G.u * 10 + (left ? G.u * 3 : -G.u * 3), vy: -rnd(.6, 1) * S.H * .55, t: 0, s: rnd(.4, 1) });
        }
        for (const b of blobs) { b.t += dt; b.vy += S.H * .8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
        blobs = blobs.filter(b => b.t < 2.2 && b.y < S.H + 20);
      },
      draw(S, g) {
        const D = S.dark, T = S.T, u = G.u;
        // la lave qui coule : des tirets clairs qui avancent le long de chaque rivière
        g.lineCap = 'round';
        for (const P of rivers) for (const [w, dash, gap, sp, c] of [[u * 1.8, u * 3, u * 5, 26, D ? 'rgba(251,146,60,.85)' : 'rgba(253,186,116,.9)'], [u * .7, u * 1.5, u * 7, 40, D ? 'rgba(254,240,138,.9)' : 'rgba(255,247,200,.95)']]) {
          g.strokeStyle = c; g.lineWidth = w; g.setLineDash([dash, gap]); g.lineDashOffset = -T * sp;
          g.beginPath(); g.moveTo(...P[0]); g.bezierCurveTo(...P[1], ...P[2], ...P[3]); g.stroke();
        }
        g.setLineDash([]);
        // les îlots de roche qui flottent, et la lave qui en goutte
        for (const [x0, y0, s] of G.isles) {
          const y = y0 + Math.sin(T * .6 + x0) * u * .8;
          // un rocher déchiqueté : de petits pics dessus, un dessous en éboulis
          const top = [[-1.5, 0], [-1.1, -.5], [-.8, -.1], [-.4, -1.1], [-.1, -.2], [.3, -.6], [.6, -.1], [1, -.8], [1.5, 0]];
          g.fillStyle = D ? '#1f0a0a' : '#7c2d1f'; g.beginPath(); top.forEach(([a, b], i) => (i ? g.lineTo(x0 + a * s, y + b * s) : g.moveTo(x0 + a * s, y + b * s)));
          g.lineTo(x0 + s * 1.1, y + s * .6); g.lineTo(x0 + s * .5, y + s * .9); g.lineTo(x0 + s * .2, y + s * 1.6); g.lineTo(x0 - s * .3, y + s * 1); g.lineTo(x0 - s * 1, y + s * .7); g.closePath(); g.fill();
          g.strokeStyle = D ? 'rgba(251,146,60,.6)' : 'rgba(254,215,170,.9)'; g.lineWidth = Math.max(1, u * .2); g.beginPath(); top.forEach(([a, b], i) => (i ? g.lineTo(x0 + a * s, y + b * s) : g.moveTo(x0 + a * s, y + b * s))); g.stroke();
          const d = (T * .7 + x0) % 1.6; if (d < 1) { g.fillStyle = D ? '#fb923c' : '#f97316'; ell(g, x0 + s * .2, y + s * 1.6 + d * u * 8, u * .3, u * .45); g.fill(); }
        }
        // le geyser de lave
        for (const b of blobs) { const k = 1 - b.t / 2.2; g.fillStyle = `rgba(${D ? '253,186,116' : '249,115,22'},${k.toFixed(2)})`; ell(g, b.x, b.y, u * .6 * b.s, u * .6 * b.s); g.fill(); }
        // les braises qui montent (plus rares derrière le texte du site)
        for (const e of embers) {
          const x = e.x * S.W, y = e.y * S.H, q = 1 - .85 * quiet(S, x, y), f = .5 + .5 * Math.sin(T * 6 + e.ph);
          g.fillStyle = D ? `rgba(253,186,116,${(.8 * f * q).toFixed(2)})` : `rgba(234,88,12,${(.7 * f * q).toFixed(2)})`; ell(g, x, y, e.s, e.s); g.fill();
        }
      },
      debug(S, what) { if (what === 'geyser') nextGeyser = S.T; return { blobs: blobs.length }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🍭 Candy Land (idée de jia jun, 2026-10-29) : un pays en bonbons. Des collines en gélifiés pastel, une rivière de
   * chocolat, des sucettes géantes dont la spirale tourne doucement, des sucres d'orge plantés dans les collines, des nuages
   * en barbe à papa qui passent, des vermicelles de toutes les couleurs qui tombent, et de temps en temps un gélifié qui
   * saute. Thème sombre : le même pays au crépuscule (ciel violet, couleurs plus profondes, petites lumières).
   */
  SCENES.candyland = layer => {
    const R = Math.random, SPR = ['#f472b6', '#60a5fa', '#facc15', '#4ade80', '#c084fc', '#fb923c'];
    let G = {}, sprinkles = [], clouds = [], hop = null, nextHop = rnd(2, 4);
    const col = (S, c) => (S.dark ? mixHex(c, '#2a1747', .38) : c);
    function lolly(g, S, x, y, r, T, c1, c2, dir) {
      g.strokeStyle = S.dark ? '#d9c8e8' : '#ffffff'; g.lineWidth = r * .16; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y + r * .8); g.lineTo(x, y + r * 3.2); g.stroke();
      ell(g, x, y, r, r); g.fillStyle = col(S, c1); g.fill();
      g.save(); g.beginPath(); ell(g, x, y, r, r); g.clip(); g.strokeStyle = col(S, c2); g.lineWidth = r * .22;
      g.beginPath(); for (let a = 0; a < Math.PI * 6; a += .2) { const rr = r * a / (Math.PI * 6), aa = a * dir + T * .8 * dir; g.lineTo(x + Math.cos(aa) * rr, y + Math.sin(aa) * rr); } g.stroke(); g.restore();
      g.fillStyle = 'rgba(255,255,255,.35)'; ell(g, x - r * .35, y - r * .4, r * .25, r * .15); g.fill();
    }
    const st = stage(layer, 'wcl', {
      layout(S) {
        const wide = S.W > S.H * 1.1, u = clamp(Math.min(S.W, S.H) / 100, 3.6, 11);
        G = { u, wide, hz: S.H * (wide ? .72 : .8) };
        G.lollies = wide ? [[S.W * .08, S.H * .5, u * 5, '#fde68a', '#f472b6', 1], [S.W * .22, S.H * .6, u * 3.6, '#bae6fd', '#3b82f6', -1], [S.W * .9, S.H * .46, u * 5.5, '#fbcfe8', '#a855f7', -1], [S.W * .78, S.H * .62, u * 3.4, '#bbf7d0', '#ef4444', 1]]
          : [[S.W * .12, S.H * .7, u * 4.5, '#fde68a', '#f472b6', 1], [S.W * .88, S.H * .68, u * 5, '#fbcfe8', '#a855f7', -1]];
        G.drops = [[S.W * .3, G.hz + u * 4, '#f472b6'], [S.W * .62, G.hz + u * 6, '#4ade80'], [S.W * .7, G.hz + u * 3, '#facc15'], [S.W * .4, G.hz + u * 8, '#60a5fa']];
        if (!sprinkles.length) sprinkles = Array.from({ length: 50 }, () => ({ x: R(), y: R(), v: rnd(.04, .09), r: rnd(0, 6), sp: rnd(-3, 3), c: pick(SPR) }));
        if (!clouds.length) clouds = Array.from({ length: 4 }, (_, i) => ({ x: R(), y: rnd(.05, .4), s: rnd(.7, 1.2), v: rnd(.004, .008), c: i % 2 ? '#fbcfe8' : '#ddd6fe' }));
      },
      paint(S, g) {
        const D = S.dark, { W, H } = S, u = G.u, hz = G.hz;
        if (D) starfield(g, W, hz, Math.round(W * H / 4000), 19, '255,240,255', .6);
        calm(g, S, D ? '35,18,60' : '255,246,252', D ? .45 : .8);
        // les collines gélifiées, sur trois rangs, avec un reflet sucré
        const hills = [['#f9a8d4', hz - u * 2, 3.1, 0], ['#a7f3d0', hz + u * 3, 4.3, 1.4], ['#c4b5fd', hz + u * 8, 2.6, 2.9]];
        for (const [c, y0, f, ph] of hills) {
          g.fillStyle = col(S, c); g.beginPath(); g.moveTo(0, H);
          for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, y0 - u * 4 * Math.abs(Math.sin(x / W * f + ph)));
          g.lineTo(W, H); g.fill();
          g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = u * .5; g.beginPath();
          for (let x = 0; x <= W + 8; x += 8) { const y = y0 - u * 4 * Math.abs(Math.sin(x / W * f + ph)) + u * .8; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
        }
        // la rivière de chocolat qui serpente au milieu, avec une ride de crème
        g.strokeStyle = col(S, '#7c4a2d'); g.lineWidth = u * 5; g.lineCap = 'round';
        g.beginPath(); g.moveTo(W * .5, hz + u * 2); g.bezierCurveTo(W * .7, hz + u * 8, W * .25, H * .9, W * .45, H + u * 4); g.stroke();
        g.strokeStyle = col(S, '#a16207'); g.lineWidth = u * 1.2; g.stroke();
        // des sucres d'orge plantés dans les collines
        for (const [x, y, h, a] of [[W * .16, hz + u * 2, u * 9, -.1], [W * .86, hz + u * 1, u * 10, .12], [W * .55, hz + u * 7, u * 6, -.06]]) {
          g.save(); g.translate(x, y); g.rotate(a);
          g.lineCap = 'round'; g.lineWidth = u * 1.3; g.strokeStyle = col(S, '#ffffff');
          g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -h); g.arc(-u * 2, -h, u * 2, 0, Math.PI, true); g.stroke();
          g.save(); g.setLineDash([u * .9, u * .9]); g.strokeStyle = col(S, '#ef4444'); g.stroke(); g.restore();
          g.restore();
        }
      },
      update(S, dt) {
        for (const k of sprinkles) { k.y += k.v * dt; k.r += k.sp * dt; if (k.y > 1.02) { k.y = -.02; k.x = R(); } }
        for (const c of clouds) { c.x += c.v * dt; if (c.x > 1.25) c.x = -.25; }
        if (!hop && S.T > nextHop) { hop = { i: Math.floor(R() * G.drops.length), t: 0 }; }
        if (hop && (hop.t += dt) > .9) { hop = null; nextHop = S.T + rnd(2.5, 5); }
      },
      draw(S, g) {
        const D = S.dark, T = S.T, u = G.u;
        // les nuages en barbe à papa
        for (const c of clouds) {
          const x = c.x * S.W, y = c.y * S.H, s = u * 7 * c.s, q = 1 - .7 * quiet(S, x, y);
          g.globalAlpha = (D ? .45 : .8) * q; g.fillStyle = col(S, c.c);
          for (const [dx, dy, r] of [[-1, .2, .6], [-.3, -.2, .8], [.5, 0, .7], [1.1, .25, .5]]) { ell(g, x + dx * s, y + dy * s, r * s, r * s * .8); g.fill(); }
        }
        g.globalAlpha = 1;
        // les sucettes qui tournent
        for (const L of G.lollies) lolly(g, S, L[0], L[1], L[2], T, L[3], L[4], L[5]);
        // les gélifiés (l'un saute de temps en temps : il s'écrase, bondit, retombe)
        G.drops.forEach(([x, y, c], i) => {
          let dy = 0, sq = 1;
          if (hop && hop.i === i) { const t = hop.t / .9; dy = -Math.sin(t * Math.PI) * u * 5; sq = t < .12 ? 1 - t * 2 : t > .9 ? .85 : 1.08; }
          const w = u * 2.2 / Math.sqrt(sq), h = u * 2.4 * sq;
          g.fillStyle = col(S, c); g.beginPath(); g.moveTo(x - w, y + dy); g.quadraticCurveTo(x - w, y - h + dy, x, y - h + dy); g.quadraticCurveTo(x + w, y - h + dy, x + w, y + dy); g.closePath(); g.fill();
          g.fillStyle = 'rgba(255,255,255,.45)'; for (const [a, b] of [[-.4, -.6], [.2, -.4], [-.1, -.2]]) { ell(g, x + a * w, y + b * h + dy, u * .18, u * .18); g.fill(); }
        });
        // les vermicelles qui tombent
        for (const k of sprinkles) {
          const x = k.x * S.W, y = k.y * S.H, q = 1 - .8 * quiet(S, x, y); if (q < .1) continue;
          g.save(); g.translate(x, y); g.rotate(k.r); g.globalAlpha = (D ? .75 : .85) * q; g.fillStyle = k.c; rr(g, -u * .45, -u * .12, u * .9, u * .24, u * .12); g.fill(); g.restore();
        }
        g.globalAlpha = 1;
      },
      debug(S, what) { if (what === 'hop') { hop = { i: 0, t: .3 }; } return { hop: !!hop }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 📱 Cracked Screen (idée de jia jun, 2026-10-29) : « un fond d'écran cassé ». Une toile de fissures part d'un point
   * d'impact dans un coin : des rayons brisés et des cercles de fissures entre eux, quelques éclats de verre un peu plus
   * clairs. Un reflet glisse sur le verre de temps en temps, et deux lignes de pixels morts (vert et magenta) clignotent
   * près de l'impact. Un clic sur le fond (jamais sur le jeu) fissure l'écran à cet endroit : la fissure se propage en
   * quelques dixièmes de seconde (au plus 6 impacts, le plus ancien s'efface). Près du texte du site, les fissures sont plus
   * pâles. Rien n'est cassé pour de vrai, bien sûr.
   */
  SCENES.crackscreen = layer => {
    const R = Math.random;
    let G = {}, base = null, hits = [], glint = { t: -10 }, nextGlint = rnd(2, 4); // base : la fissure du coin ; hits : celles des clics
    // une étoile de fissures : des rayons en zigzag, et des segments en arc entre deux rayons voisins
    function crack(x, y, size, seed) {
      const r = seeded(seed), n = 9 + Math.floor(r() * 6), rays = [];
      for (let i = 0; i < n; i++) {
        const a0 = i / n * Math.PI * 2 + r() * .4, len = size * (.45 + r() * .75), pts = [[x, y]];
        let a = a0, px = x, py = y;
        for (let d = 0; d < len;) { const st = size * (.04 + r() * .08); d += st; a += (r() - .5) * .35; px += Math.cos(a) * st; py += Math.sin(a) * st; pts.push([px, py]); }
        rays.push(pts);
      }
      const rings = [];
      for (const k of [.12, .25, .42]) for (let i = 0; i < n; i++) {
        if (r() < .3) continue;
        const A = rays[i], B = rays[(i + 1) % n], ia = Math.floor(A.length * k * (1 + r() * .3)), ib = Math.floor(B.length * k * (1 + r() * .3));
        if (A[ia] && B[ib]) rings.push([A[ia], [(A[ia][0] + B[ib][0]) / 2 + (r() - .5) * size * .03, (A[ia][1] + B[ib][1]) / 2 + (r() - .5) * size * .03], B[ib]]);
      }
      return { x, y, size, rays, rings, t: 0, grow: 1 };
    }
    // chaque trait deux fois : une ombre décalée d'un pixel, puis la fissure claire (sombre en thème clair) ; chaque
    // segment est plus pâle s'il passe derrière le texte du site
    function drawCrack(g, S, c, p) {
      const D = S.dark;
      g.lineJoin = 'round'; g.lineCap = 'round';
      for (const pass of [0, 1]) {
        const rgb = pass ? (D ? '241,245,249' : '30,41,59') : (D ? '0,0,0' : '255,255,255'), a0 = pass ? (D ? .75 : .6) : (D ? .6 : .9), dy = pass ? 0 : 1;
        g.lineWidth = pass ? 1 : 2.2;
        for (const ray of c.rays) {
          const m = Math.max(2, Math.ceil(ray.length * p));
          for (let i = 1; i < m; i++) {
            const [x0, y0] = ray[i - 1], [x1, y1] = ray[i];
            g.strokeStyle = `rgba(${rgb},${(a0 * (1 - .75 * quiet(S, x1, y1))).toFixed(3)})`;
            g.beginPath(); g.moveTo(x0, y0 + dy); g.lineTo(x1, y1 + dy); g.stroke();
          }
        }
        if (p >= 1) for (const ring of c.rings) { g.strokeStyle = `rgba(${rgb},${(a0 * (1 - .75 * quiet(S, ...ring[1]))).toFixed(3)})`; g.beginPath(); g.moveTo(ring[0][0], ring[0][1] + dy); g.quadraticCurveTo(ring[1][0], ring[1][1] + dy, ring[2][0], ring[2][1] + dy); g.stroke(); }
      }
      // l'impact : un petit éclat de verre pilé
      g.fillStyle = D ? 'rgba(241,245,249,.35)' : 'rgba(30,41,59,.25)'; ell(g, c.x, c.y, 3, 3); g.fill();
    }
    const onDown = e => {
      if (e.button > 0 || !onBackground(e.target)) return;
      const c = crack(e.clientX, e.clientY, Math.min(st.S.W, st.S.H) * rnd(.35, .5), Math.floor(R() * 1e6)); c.grow = 0;
      hits.push(c); if (hits.length > 6) hits.shift();
      st.S.dirty = true; if (st.S.still) { c.grow = 1; bake(); }
    };
    doc.addEventListener('pointerdown', onDown);
    // les fissures finies sont peintes dans le décor (bg) ; seules celles qui se propagent sont redessinées à chaque image
    let bake = () => {};
    const st = stage(layer, 'wcs', {
      layout(S) {
        const wide = S.W > S.H * 1.1, u = clamp(Math.min(S.W, S.H) / 100, 3.6, 11);
        G = { u, wide };
        base = crack(S.W * (wide ? .9 : .82), S.H * (wide ? .84 : .9), Math.max(S.W, S.H) * .8, 7);
        calmEl(layer, S, S.dark ? '10,12,18' : '246,247,249', S.dark ? .55 : .75);
      },
      paint(S, g) {
        // les éclats un peu plus clairs entre deux rayons, près de l'impact
        const c = base, D = S.dark;
        c.rays.forEach((A, i) => { if (i % 3) return; const B = c.rays[(i + 1) % c.rays.length], a = A[Math.floor(A.length * .3)], b = B[Math.floor(B.length * .3)]; if (!a || !b) return; g.fillStyle = D ? 'rgba(255,255,255,.035)' : 'rgba(30,41,59,.035)'; g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(...a); g.lineTo(...b); g.closePath(); g.fill(); });
        drawCrack(g, S, base, 1);
        for (const h of hits) if (h.grow >= 1) drawCrack(g, S, h, 1);
      },
      update(S, dt) {
        for (const h of hits) if (h.grow < 1) { h.grow = Math.min(1, h.grow + dt / .45); if (h.grow >= 1) bake(); }
        if (S.T > nextGlint) { glint = { t: S.T }; nextGlint = S.T + rnd(5, 9); }
      },
      draw(S, g) {
        const D = S.dark, T = S.T, c = base;
        for (const h of hits) if (h.grow < 1) drawCrack(g, S, h, easeOut(h.grow));
        // le reflet qui glisse en diagonale sur le verre
        const k = (T - glint.t) / 1.6;
        if (k >= 0 && k <= 1) {
          const x = -S.W * .3 + k * S.W * 1.6, gr = g.createLinearGradient(x - S.W * .15, 0, x + S.W * .15, S.H * .3);
          gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, D ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr; g.fillRect(0, 0, S.W, S.H);
        }
        // les pixels morts : deux lignes fines qui clignotent près de l'impact
        const on = Math.sin(T * 2.3) > -.2, f = .5 + .5 * Math.sin(T * 17);
        if (on) { g.fillStyle = `rgba(74,222,128,${(.5 * f).toFixed(2)})`; g.fillRect(c.x - S.W * .12, 0, 1.5, S.H); g.fillStyle = `rgba(232,121,249,${(.45 * (1 - f)).toFixed(2)})`; g.fillRect(c.x - S.W * .2, c.y - S.H * .5, 1.5, S.H * .5); }
      },
      stop() { doc.removeEventListener('pointerdown', onDown); const el = layer.querySelector(':scope > .wcalm'); if (el) el.remove(); },
      debug(S, what) { if (what === 'tap') { onDown({ button: 0, target: doc.body, clientX: S.W * .2, clientY: S.H * .75 }); } return { hits: hits.length }; },
    });
    // repeindre le décor (layout + paint) quand une fissure a fini de se propager
    bake = () => st.repaint();
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 💵 Stacks of Money (idée de jia jun, 2026-10-29) : des liasses de billets et des tas de pièces d'or, dans une salle
   * des coffres. Des billets tombent en voltigeant, des pièces brillent. Les billets sont inventés (vert, le signe ∞ au
   * milieu et dans les coins) : aucune vraie monnaie, aucun visage. Thème sombre : la salle des coffres la nuit, des
   * spots dorés ; thème clair : une salle claire couleur menthe.
   * (id « moneystacks » : « money » est déjà un skin)
   */
  SCENES.moneystacks = layer => {
    const R = Math.random;
    let G = {}, bills = [], sparks = [], sprite = null;
    // un billet inventé, centré en (0, 0), largeur w
    function bill(g, S, w, shade) {
      const h = w * .46, D = S.dark;
      rr(g, -w / 2, -h / 2, w, h, w * .04); g.fillStyle = mixHex(D ? '#2f7d4f' : '#86d19b', '#000000', shade); g.fill();
      rr(g, -w / 2 + w * .05, -h / 2 + h * .1, w * .9, h * .8, w * .03); g.strokeStyle = D ? 'rgba(187,247,208,.45)' : 'rgba(22,101,52,.55)'; g.lineWidth = Math.max(1, w * .015); g.stroke();
      ell(g, 0, 0, h * .32, h * .32); g.fillStyle = D ? 'rgba(187,247,208,.3)' : 'rgba(255,255,255,.55)'; g.fill();
      g.fillStyle = D ? 'rgba(220,252,231,.85)' : 'rgba(21,94,52,.85)'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `800 ${Math.round(h * .42)}px Inter, system-ui, sans-serif`; g.fillText('∞', 0, h * .03);
      g.font = `800 ${Math.round(h * .2)}px Inter, system-ui, sans-serif`; g.fillText('∞', -w * .36, -h * .26); g.fillText('∞', w * .36, h * .26);
    }
    // une liasse vue de face : des tranches de billets empilées, et une bande de papier au milieu
    function stack(g, S, x, base, w, n) {
      const D = S.dark, t = w * .06;
      for (let i = 0; i < n; i++) { const y = base - i * t, off = Math.sin(i * 2.7) * w * .02; g.fillStyle = mixHex(D ? '#2f7d4f' : '#86d19b', '#000000', .1 + (i % 2) * .08); g.fillRect(x - w / 2 + off, y - t, w, t * .92); g.fillStyle = D ? 'rgba(220,252,231,.2)' : 'rgba(255,255,255,.45)'; g.fillRect(x - w / 2 + off, y - t, w, Math.max(1, t * .15)); }
      g.save(); g.translate(x, base - n * t - w * .23); bill(g, S, w, 0); g.restore();
      g.fillStyle = D ? '#b08f3a' : '#f3d27a'; g.fillRect(x - w * .1, base - n * t - w * .46, w * .2, n * t + w * .46);
    }
    function coins(g, S, x, base, r, n) {
      const D = S.dark;
      for (let i = 0; i < n; i++) {
        const row = Math.floor(Math.sqrt(i * 2)), cx = x + (i - row * (row + 1) / 2 - row / 2) * r * 1.6 + Math.sin(i) * r * .2, cy = base - row * r * .7;
        ell(g, cx, cy + r * .12, r, r * .38); g.fillStyle = D ? '#7a5a12' : '#c08a1e'; g.fill();
        ell(g, cx, cy, r, r * .38); g.fillStyle = D ? '#d4a52a' : '#facc15'; g.fill(); g.strokeStyle = D ? '#f6d77a' : '#fde68a'; g.lineWidth = 1; g.stroke();
      }
    }
    const st = stage(layer, 'wmo', {
      layout(S) {
        const wide = S.W > S.H * 1.1, u = clamp(Math.min(S.W, S.H) / 100, 3.6, 11);
        G = { u, wide, floor: S.H * (wide ? .8 : .86) };
        if (!bills.length) bills = Array.from({ length: 12 }, () => ({ x: R(), y: R(), v: rnd(.025, .05), ph: rnd(0, 7), sp: rnd(1.5, 3), s: rnd(.7, 1.1) }));
        G.piles = wide ? [[S.W * .07, u * 11, 9], [S.W * .17, u * 9, 6], [S.W * .86, u * 11, 11], [S.W * .95, u * 8, 5]] : [[S.W * .12, u * 10, 6], [S.W * .88, u * 10, 7]];
        // le billet qui tombe, peint une fois (le texte ∞ coûtait cher à redessiner à chaque image)
        { const w = Math.round(u * 9), cv = doc.createElement('canvas'), k = 2; cv.width = w * k; cv.height = Math.ceil(w * .46) * k; const g = cv.getContext('2d'); g.scale(k, k); g.translate(w / 2, w * .23); bill(g, S, w, .05); sprite = { cv, w, h: w * .46 }; }
        G.coins = wide ? [[S.W * .27, u * 1.6, 15], [S.W * .74, u * 1.8, 21]] : [[S.W * .3, u * 1.4, 10], [S.W * .7, u * 1.4, 10]];
      },
      paint(S, g) {
        const D = S.dark, { W, H } = S, u = G.u, fl = G.floor;
        // la salle : les spots dorés, le sol, la grande porte ronde du coffre sur le côté
        for (const x of [W * .15, W * .85]) { const gr = g.createRadialGradient(x, 0, 0, x, 0, H * .9); gr.addColorStop(0, D ? 'rgba(250,204,21,.16)' : 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(250,204,21,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
        calm(g, S, D ? '6,20,14' : '240,250,244', D ? .45 : .8);
        // (la porte ronde du coffre seulement sur un écran large : en portrait, elle passait derrière le texte)
        const vx = W * .96, vy = fl - H * .28, vr = H * .22;
        if (G.wide) { ell(g, vx, vy, vr, vr); g.fillStyle = D ? '#1f2b27' : '#cfd8d3'; g.fill(); g.strokeStyle = D ? '#3b4a44' : '#9fb0a8'; g.lineWidth = vr * .08; g.stroke(); }
        if (G.wide) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.beginPath(); g.moveTo(vx, vy); g.lineTo(vx + Math.cos(a) * vr * .45, vy + Math.sin(a) * vr * .45); g.lineWidth = vr * .05; g.stroke(); }
        const fg = g.createLinearGradient(0, fl, 0, H); fg.addColorStop(0, D ? '#0f1a16' : '#e3ece7'); fg.addColorStop(1, D ? '#0a120f' : '#d3dfd8');
        g.fillStyle = fg; g.fillRect(0, fl, W, H);
        for (const [x, r, n] of G.coins) coins(g, S, x, fl + u * 3, r, n);
        for (const [x, w, n] of G.piles) stack(g, S, x, fl + u * 4, w, n);
        // des lingots d'or empilés, au pied d'une liasse
        for (const [x, y] of [[G.piles[1][0] + u * 7, fl + u * 4], [G.piles[1][0] + u * 10.5, fl + u * 4], [G.piles[1][0] + u * 8.7, fl + u * 2.3]]) {
          g.fillStyle = D ? '#b8860b' : '#eab308'; g.beginPath(); g.moveTo(x - u * 1.8, y); g.lineTo(x + u * 1.8, y); g.lineTo(x + u * 1.3, y - u * 1.6); g.lineTo(x - u * 1.3, y - u * 1.6); g.closePath(); g.fill();
          g.fillStyle = D ? '#f6d77a' : '#fde68a'; g.fillRect(x - u * 1.3, y - u * 1.6, u * 2.6, u * .35);
        }
      },
      update(S, dt) {
        for (const b of bills) { b.y += b.v * dt; if (b.y > 1.05) { b.y = -.05; b.x = R(); } }
        if (R() < dt * 3) { const p = pick(G.coins); sparks.push({ x: p[0] + rnd(-1, 1) * p[1] * 3, y: G.floor + G.u * 3 - rnd(0, 3) * p[1] * .7, t: 0 }); }
        for (const s of sparks) s.t += dt;
        sparks = sparks.filter(s => s.t < .8);
      },
      draw(S, g) {
        const D = S.dark, T = S.T, u = G.u;
        // les billets qui tombent en voltigeant (on voit leur tranche quand ils se retournent) ; pâles près du texte
        for (const b of bills) {
          const x = b.x * S.W + Math.sin(T * .8 + b.ph) * u * 4, y = b.y * S.H, q = 1 - quiet(S, x, y) * 3; if (q < .1) continue; // aucun billet derrière le texte du site
          g.save(); g.globalAlpha = q * (D ? .85 : .9); g.translate(x, y); g.rotate(Math.sin(T * .9 + b.ph) * .6); g.scale(Math.cos(T * b.sp + b.ph) * b.s, b.s);
          g.drawImage(sprite.cv, -sprite.w / 2, -sprite.h / 2, sprite.w, sprite.h); g.restore();
        }
        // les éclats sur les pièces
        for (const s of sparks) { const k = Math.sin(s.t / .8 * Math.PI), r0 = u * 1.2 * k; g.strokeStyle = `rgba(255,255,240,${(.95 * k).toFixed(2)})`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(s.x - r0, s.y); g.lineTo(s.x + r0, s.y); g.moveTo(s.x, s.y - r0); g.lineTo(s.x, s.y + r0); g.stroke(); }
      },
      debug(S) { return { bills: bills.length }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🐄 Farm (idée de HSI, 2026-11-01) : « une ferme par une journée ensoleillée, des animaux et une grange rouge au
   * fond ». Un livre d'images : collines en patchwork, grange rouge et silo, chemin de terre, clôture en bois. Les
   * vaches broutent, les moutons trottinent, les poules picorent par petites courses ; un tracteur passe sur le chemin
   * de temps en temps. Le coq, sur un piquet de la clôture, chante sur un tirage Epic+ (élan en arrière, cou tendu,
   * bec ouvert, ondes) ; sur un Mythic+, toutes les poules battent des ailes en sautillant. En thème sombre, la même
   * ferme au soir : couleurs éteintes, la lucarne de la grange et la cabine du tracteur allumées. Le ciel et les nuages
   * sont en CSS (.wp-farm).
   */
  SCENES.farm = layer => {
    const PAL = {
      day: { far: '#a9d3ae', far2: '#90c796', field: '#8ccb72', field2: '#a4d885', patch: ['#c8df88', '#e6d690', '#acd47e'], road: '#e6d3a6', roadD: '#cfb98b',
        barn: '#c9473e', barnD: '#a3352e', trim: '#fff8ee', roof: '#5f4237', silo: '#c9d1d8', siloD: '#9ba7b2', win: '#6a4436', glow: null,
        post: '#b98b5c', postD: '#8f6740', rail: '#c99d6d', tree: '#5ea65e', treeD: '#4b8f4f', trunk: '#7b5836', tuft: '#74b25e', flower: ['#ffffff', '#fde68a', '#f9a8d4'],
        cow: '#fbf8f3', spot: '#2f2b29', pink: '#f2a9a9', horn: '#efe3c8', wool: '#f8f4ea', woolD: '#ddd5c4', face: '#3d3634', hen: '#fffaf1', henB: '#d08c4f', comb: '#e2443a', beak: '#f5b335', leg: '#e9a23b',
        roo: '#c4572d', rooN: '#e8a33d', rooW: '#8f3a1f', rooT: '#2f4f3f', rooT2: '#3f6b55', tractor: '#3f9142', tractorD: '#2e6e31', hub: '#f4c430', tire: '#2a2a2a', glass: 'rgba(207,232,245,.75)', skin: '#f1c27d', hat: '#e9c46a',
        smoke: '255,255,255', shadow: 'rgba(40,70,30,.16)', ring: '#f59e0b' },
      dusk: { far: '#2c4650', far2: '#273f47', field: '#284636', field2: '#2d4f3b', patch: ['#33573a', '#475336', '#34553b'], road: '#57503f', roadD: '#4a4436',
        barn: '#7a2e2b', barnD: '#622422', trim: '#c9bfb2', roof: '#36272a', silo: '#68717c', siloD: '#545b65', win: '#ffcf73', glow: 'rgba(255,190,90,.35)',
        post: '#665140', postD: '#4f3f30', rail: '#725c48', tree: '#2a4a36', treeD: '#223d2e', trunk: '#46372a', tuft: '#2f583d', flower: ['#bdb8cc', '#bfa967', '#ad849c'],
        cow: '#cbc5be', spot: '#262322', pink: '#b08282', horn: '#b7ad99', wool: '#cdc8bc', woolD: '#a9a397', face: '#2e2927', hen: '#d2cdc4', henB: '#a06d44', comb: '#b3423a', beak: '#c79433', leg: '#bb8735',
        roo: '#984a2c', rooN: '#b48439', rooW: '#6e3018', rooT: '#21372d', rooT2: '#2d4b3c', tractor: '#2e6a35', tractorD: '#235129', hub: '#c49f30', tire: '#1d1d1f', glass: 'rgba(255,214,130,.85)', skin: '#b99470', hat: '#b3974f',
        smoke: '200,196,214', shadow: 'rgba(0,0,0,.24)', ring: 'rgba(255,231,176,.8)' },
    };
    const R = Math.random;
    let G = {}, portrait = false;
    const herd = [];
    // les animaux préfèrent les côtés : le milieu de l'écran est derrière le jeu
    const side = () => R() < .72 ? (R() < .5 ? rnd(.03, .3) : rnd(.7, .97)) : rnd(.3, .7);
    const add = (k, n) => { for (let i = 0; i < n; i++) herd.push({ k, nx: side(), ny: R(), tx: 0, ty: 0, dir: R() < .5 ? -1 : 1, st: 'idle', until: rnd(.5, 4), ph: R() * 6, head: 0, flapT: -9,
      spots: [[rnd(-.32, -.05), rnd(-.78, -.55), rnd(.11, .17)], [rnd(.08, .32), rnd(-.68, -.48), rnd(.09, .14)], [rnd(-.2, .2), rnd(-.5, -.42), rnd(.06, .09)]], brown: k === 'hen' && R() < .4 }); };
    const tr = { on: false, next: rnd(8, 14), x: 0, dir: 1, v: 0, rot: 0, puff: 0 };
    const smoke = [];
    let crowT = -9;
    const hillA = x => G.hz - G.u * (.62 + .3 * Math.sin(x / G.W * 4.4 + .8) + .12 * Math.sin(x / G.W * 9.7 + 2.1));
    const hillB = x => G.hz - G.u * (.16 + .14 * Math.sin(x / G.W * 3.1 + 2.4) + .05 * Math.sin(x / G.W * 12 + 1));

    function barn(g, p, x, base, w) {
      const hW = w * .52, pts = [[x, base], [x, base - hW], [x + w * .15, base - hW - w * .3], [x + w * .5, base - hW - w * .47], [x + w * .85, base - hW - w * .3], [x + w, base - hW], [x + w, base]];
      const path = () => { g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); };
      path(); g.fillStyle = p.barn; g.fill();
      g.save(); path(); g.clip(); g.strokeStyle = p.barnD; g.globalAlpha = .55; g.lineWidth = Math.max(1, w * .008);
      for (let i = 1; i < 14; i++) { g.beginPath(); g.moveTo(x + i * w / 14, base - hW - w * .5); g.lineTo(x + i * w / 14, base); g.stroke(); }
      g.restore();
      // le toit : un bord sombre, puis la bordure blanche
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath(); pts.slice(1, 6).forEach(([a, b], i) => (i ? g.lineTo(a, b - w * .02) : g.moveTo(a - w * .03, b - w * .02))); g.strokeStyle = p.roof; g.lineWidth = w * .075; g.stroke();
      g.beginPath(); pts.slice(1, 6).forEach(([a, b], i) => (i ? g.lineTo(a, b + w * .012) : g.moveTo(a, b + w * .012))); g.strokeStyle = p.trim; g.lineWidth = w * .032; g.stroke();
      // la grande porte à croix
      const dx = x + w * .29, dw = w * .42, dh = hW * .74, dy = base - dh;
      g.fillStyle = p.barnD; g.fillRect(dx, dy, dw, dh);
      g.strokeStyle = p.trim; g.lineWidth = w * .026;
      g.strokeRect(dx, dy, dw, dh);
      g.beginPath(); g.moveTo(dx + dw / 2, dy); g.lineTo(dx + dw / 2, base);
      g.moveTo(dx, dy); g.lineTo(dx + dw / 2, base); g.moveTo(dx + dw / 2, dy); g.lineTo(dx, base);
      g.moveTo(dx + dw / 2, dy); g.lineTo(dx + dw, base); g.moveTo(dx + dw, dy); g.lineTo(dx + dw / 2, base); g.stroke();
      // la lucarne du grenier (allumée le soir)
      const wx = x + w * .41, wy = base - hW - w * .25, ww = w * .18, wh = w * .15;
      if (p.glow) { const gr = g.createRadialGradient(wx + ww / 2, wy + wh / 2, 0, wx + ww / 2, wy + wh / 2, w * .5); gr.addColorStop(0, p.glow); gr.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = gr; g.fillRect(wx - w * .5, wy - w * .5, w * 1.2, w * 1.2); }
      g.fillStyle = p.win; g.fillRect(wx, wy, ww, wh); g.strokeStyle = p.trim; g.lineWidth = w * .022; g.strokeRect(wx, wy, ww, wh);
      g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.stroke();
    }
    function silo(g, p, x, base, w, h) {
      g.fillStyle = p.silo; g.fillRect(x, base - h, w, h);
      g.beginPath(); g.arc(x + w / 2, base - h, w / 2, Math.PI, 0); g.fill();
      g.fillStyle = p.siloD; g.globalAlpha = .6; g.fillRect(x + w * .66, base - h, w * .34, h); g.globalAlpha = 1;
      g.strokeStyle = p.siloD; g.lineWidth = Math.max(1, w * .04);
      for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(x, base - h * i / 6); g.lineTo(x + w, base - h * i / 6); g.stroke(); }
    }
    function tree(g, p, x, y, r) {
      g.fillStyle = p.trunk; g.fillRect(x - r * .12, y - r * .9, r * .24, r * .9);
      g.fillStyle = p.treeD; ell(g, x + r * .15, y - r * 1.25, r * .85, r * .8); g.fill();
      g.fillStyle = p.tree; ell(g, x - r * .1, y - r * 1.35, r * .8, r * .75); g.fill();
    }

    // ---- les animaux, de profil, tournés vers la droite (dir = −1 : retournés) ; s = la taille, origine aux pieds
    function cow(g, p, a, x, y, s, T) {
      const walk = a.st === 'walk';
      g.save(); g.translate(x, y); g.scale(a.dir * s, s);
      ell(g, 0, 0, .6, .07); g.fillStyle = p.shadow; g.fill();
      g.lineCap = 'round'; g.lineWidth = .085;
      for (const [lx, o] of [[-.36, 0], [-.22, Math.PI], [.2, Math.PI], [.34, 0]]) {
        const d = walk ? Math.sin(a.ph + o) * .07 : 0;
        g.strokeStyle = p.cow; g.beginPath(); g.moveTo(lx, -.44); g.lineTo(lx + d, -.03); g.stroke();
        g.fillStyle = p.spot; ell(g, lx + d, -.025, .05, .03); g.fill();
      }
      // la queue qui chasse les mouches
      const sw = Math.sin(T * 1.7 + a.ph) * .05;
      g.strokeStyle = p.cow; g.lineWidth = .035; g.beginPath(); g.moveTo(-.5, -.78); g.quadraticCurveTo(-.62 + sw, -.62, -.58 + sw * 1.4, -.44); g.stroke();
      g.fillStyle = p.spot; ell(g, -.58 + sw * 1.4, -.42, .035, .05); g.fill();
      rr(g, -.52, -.88, 1, .48, .2); g.fillStyle = p.cow; g.fill();
      g.save(); rr(g, -.52, -.88, 1, .48, .2); g.clip(); g.fillStyle = p.spot;
      for (const [sx, sy, sr] of a.spots) { ell(g, sx, sy, sr * 1.35, sr); g.fill(); }
      g.restore();
      g.fillStyle = p.pink; ell(g, -.16, -.41, .1, .06); g.fill();
      // la tête : relevée, ou dans l'herbe (head = 1)
      const hd = a.head, hx = .52 + .05 * hd, hy = -.86 + .58 * hd;
      g.strokeStyle = p.cow; g.lineWidth = .22; g.beginPath(); g.moveTo(.36, -.72); g.lineTo(hx - .02, hy + .04); g.stroke();
      g.fillStyle = p.cow; g.save(); g.translate(hx, hy); g.rotate(hd * .5);
      ell(g, -.1, -.12, .1, .045, -.3); g.fill();
      g.fillStyle = p.horn; ell(g, -.02, -.17, .03, .055, .2); g.fill();
      g.fillStyle = p.cow; rr(g, -.09, -.15, .26, .3, .1); g.fill();
      g.fillStyle = p.pink; ell(g, .09, .1, .1, .075); g.fill();
      g.fillStyle = p.spot; ell(g, .06, -.04, .024, .03); g.fill(); ell(g, .1, .09, .015, .012); g.fill(); ell(g, .15, .09, .015, .012); g.fill();
      g.restore(); g.restore();
    }
    function sheep(g, p, a, x, y, s) {
      const walk = a.st === 'walk', bob = walk ? Math.abs(Math.sin(a.ph)) * .05 : 0;
      g.save(); g.translate(x, y); g.scale(a.dir * s, s);
      ell(g, 0, 0, .45, .06); g.fillStyle = p.shadow; g.fill();
      g.lineCap = 'round'; g.lineWidth = .065; g.strokeStyle = p.face;
      for (const [lx, o] of [[-.26, 0], [-.14, Math.PI], [.14, Math.PI], [.26, 0]]) { const d = walk ? Math.sin(a.ph + o) * .06 : 0; g.beginPath(); g.moveTo(lx, -.36); g.lineTo(lx + d, -.02); g.stroke(); }
      g.translate(0, -bob);
      const puffs = [[-.3, -.55, .2], [-.1, -.68, .22], [.12, -.66, .21], [.28, -.54, .19], [-.18, -.42, .19], [.08, -.42, .2], [0, -.55, .25]];
      g.fillStyle = p.woolD; for (const [px, py, pr] of puffs) { ell(g, px, py + .03, pr, pr); g.fill(); }
      g.fillStyle = p.wool; for (const [px, py, pr] of puffs) { ell(g, px - .01, py, pr * .94, pr * .94); g.fill(); }
      const hd = a.head, hx = .4 + .05 * hd, hy = -.62 + .42 * hd;
      g.save(); g.translate(hx, hy); g.rotate(.25 + hd * .4);
      g.fillStyle = p.face; ell(g, -.1, -.08, .08, .035, -.4); g.fill(); ell(g, 0, 0, .12, .16); g.fill();
      g.fillStyle = '#fff'; ell(g, .04, -.04, .022, .022); g.fill();
      g.fillStyle = p.wool; ell(g, -.03, -.15, .08, .07); g.fill();
      g.restore(); g.restore();
    }
    function hen(g, p, a, x, y, s, T) {
      const c = T - a.flapT, flapping = c >= 0 && c < 1.6;
      const hop = flapping ? Math.max(0, Math.sin(c * Math.PI / .4)) * .35 * (1 - c / 1.6) : 0;
      const pk = a.st === 'eat' && !flapping ? Math.max(0, Math.sin(a.ph * 2.2)) : 0;
      const walk = a.st === 'walk';
      g.save(); g.translate(x, y); g.scale(a.dir * s, s);
      ell(g, 0, 0, .3 * (1 - hop * .6), .05); g.fillStyle = p.shadow; g.fill();
      g.translate(0, -hop);
      g.lineCap = 'round'; g.lineWidth = .05; g.strokeStyle = p.leg;
      const d = walk ? Math.sin(a.ph) * .07 : 0;
      g.beginPath(); g.moveTo(-.05, -.26); g.lineTo(-.06 + d, 0); g.moveTo(.06, -.26); g.lineTo(.06 - d, 0); g.stroke();
      g.translate(0, -.26); g.rotate(pk * .55); g.translate(0, .26);
      const body = a.brown ? p.henB : p.hen;
      g.fillStyle = body; g.beginPath(); g.moveTo(-.22, -.5); g.lineTo(-.46, -.82); g.lineTo(-.36, -.5); g.closePath(); g.fill();
      ell(g, 0, -.45, .32, .24); g.fill();
      g.fillStyle = 'rgba(0,0,0,.08)';
      const fl = flapping ? Math.abs(Math.sin(c * 16)) : 0;
      g.save(); g.translate(-.02, -.5); g.rotate(-fl * 1.1); ell(g, -.08, .03, .17, .09); g.fill(); g.restore();
      g.fillStyle = body; ell(g, .22, -.72, .12, .12); g.fill();
      g.fillStyle = p.comb; ell(g, .18, -.85, .045, .045); g.fill(); ell(g, .24, -.87, .05, .05); g.fill(); ell(g, .3, -.83, .04, .04); g.fill(); ell(g, .31, -.63, .03, .045); g.fill();
      g.fillStyle = p.beak; g.beginPath(); g.moveTo(.33, -.75); g.lineTo(.44, -.7); g.lineTo(.33, -.66); g.closePath(); g.fill();
      g.fillStyle = '#222'; ell(g, .26, -.75, .022, .022); g.fill();
      g.restore();
    }
    // le coq sur son piquet ; c = temps depuis le début du chant (négatif : au repos)
    function rooster(g, p, x, y, s, dir, c, T) {
      const crowing = c >= 0 && c < 2.1;
      const lean = !crowing ? Math.sin(T * .9) * .02 : c < .25 ? .2 * easeOut(c / .25) : c < .45 ? .2 - .36 * ease((c - .25) / .2) : c < 1.6 ? -.16 : -.16 * (1 - ease(Math.min(1, (c - 1.6) / .4)));
      const neck = !crowing ? 0 : c < .25 ? 0 : c < .45 ? (c - .25) / .2 : c < 1.6 ? 1 : Math.max(0, 1 - (c - 1.6) / .4);
      const beak = crowing && c > .4 && c < 1.55 ? .8 + .2 * Math.sin(c * 40) : 0;
      const flap = crowing && c > .2 && c < 1.1 ? Math.abs(Math.sin((c - .2) * 11)) : 0;
      g.save(); g.translate(x, y); g.scale(dir * s, s);
      g.lineCap = 'round'; g.lineWidth = .055; g.strokeStyle = p.leg;
      g.beginPath(); g.moveTo(-.06, -.28); g.lineTo(-.08, 0); g.moveTo(.06, -.28); g.lineTo(.08, 0); g.stroke();
      g.translate(0, -.28); g.rotate(lean); g.translate(0, .28);
      // la queue : de grandes plumes sombres en arc
      g.lineWidth = .085;
      for (let i = 0; i < 5; i++) { g.strokeStyle = i % 2 ? p.rooT2 : p.rooT; g.beginPath(); g.moveTo(-.24, -.55); g.quadraticCurveTo(-.66 - i * .03, -1.02 + i * .1, -.5 + i * .05, -.36 + i * .04); g.stroke(); }
      g.fillStyle = p.roo; ell(g, 0, -.5, .33, .27); g.fill();
      g.save(); g.translate(-.04, -.58); g.rotate(-flap * 1.1); g.fillStyle = p.rooW; ell(g, -.1, .04, .2, .11); g.fill(); g.restore();
      const hx = .27 + neck * .05, hy = -.9 - neck * .17;
      g.fillStyle = p.rooN; g.beginPath(); g.moveTo(.06, -.68); g.quadraticCurveTo(.12, hy + .05, hx - .06, hy + .06); g.lineTo(hx + .1, hy + .1); g.quadraticCurveTo(.3, -.6, .24, -.5); g.closePath(); g.fill();
      g.fillStyle = p.roo; ell(g, hx, hy, .13, .13); g.fill();
      g.fillStyle = p.comb;
      for (const [cx, cy, r] of [[-.09, -.1, .05], [-.03, -.15, .06], [.04, -.15, .06], [.1, -.11, .05]]) { ell(g, hx + cx, hy + cy, r, r); g.fill(); }
      ell(g, hx + .1, hy + .14, .04, .07); g.fill();
      g.fillStyle = p.beak;
      g.save(); g.translate(hx + .11, hy - .01); g.rotate(-beak * .32); g.beginPath(); g.moveTo(0, -.03); g.lineTo(.14, .01); g.lineTo(0, .03); g.closePath(); g.fill(); g.restore();
      g.save(); g.translate(hx + .11, hy + .01); g.rotate(beak * .32); g.beginPath(); g.moveTo(0, -.02); g.lineTo(.11, .01); g.lineTo(0, .03); g.closePath(); g.fill(); g.restore();
      g.fillStyle = '#1d1b2c'; ell(g, hx + .03, hy - .03, .024, .024); g.fill();
      g.restore();
      // le chant : trois ondes qui partent du bec, et deux notes qui montent
      if (crowing || (c >= 0 && c < 2.8)) {
        const bx = x + dir * s * (hx + .2), by = y - s * .28 + s * (hy + .28);
        g.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          const q = (c - .45 - i * .26) / .9;
          if (q <= 0 || q >= 1) continue;
          g.strokeStyle = p.ring; g.globalAlpha = (1 - q) * .9; g.lineWidth = Math.max(1.5, s * .045);
          g.beginPath(); g.arc(bx, by, s * (.12 + .7 * q), dir > 0 ? -.7 : Math.PI - .7, dir > 0 ? .5 : Math.PI + .5); g.stroke();
        }
        for (let i = 0; i < 2; i++) {
          const q = (c - .6 - i * .5) / 1.6;
          if (q <= 0 || q >= 1) continue;
          g.globalAlpha = Math.sin(q * Math.PI) * .9; g.fillStyle = p.ring;
          g.font = `700 ${Math.round(s * .38)}px system-ui, sans-serif`; g.textAlign = 'center';
          g.fillText(i ? '♫' : '♪', bx + dir * s * (.35 + q * .5) + Math.sin(q * 9) * s * .05, by - s * (.2 + q * 1.2));
        }
        g.globalAlpha = 1;
      }
    }
    function tractor(g, p, x, y, s, dir, rot, T) {
      g.save(); g.translate(x, y); g.scale(dir * s, s);
      ell(g, .05, 0, .78, .06); g.fillStyle = p.shadow; g.fill();
      const by = Math.sin(T * 17) * .008;
      const wheel = (wx, wy, r) => {
        g.fillStyle = p.tire; ell(g, wx, wy, r, r); g.fill();
        g.fillStyle = p.hub; ell(g, wx, wy, r * .6, r * .6); g.fill();
        g.strokeStyle = p.tractorD; g.lineWidth = r * .12;
        for (let i = 0; i < 4; i++) { const a = rot * (.36 / r) + i * Math.PI / 2; g.beginPath(); g.moveTo(wx, wy); g.lineTo(wx + Math.cos(a) * r * .55, wy + Math.sin(a) * r * .55); g.stroke(); }
        g.fillStyle = p.tractorD; ell(g, wx, wy, r * .17, r * .17); g.fill();
      };
      g.translate(0, by);
      g.fillStyle = '#4b4b4b'; g.fillRect(.4, -.92, .05, .3);
      rr(g, -.14, -.64, .82, .34, .07); g.fillStyle = p.tractor; g.fill();
      g.fillStyle = p.tractorD; for (let i = 0; i < 3; i++) g.fillRect(.6, -.58 + i * .09, .07, .045);
      g.fillStyle = p.glass; g.fillRect(-.56, -1.15, .42, .42);
      g.fillStyle = p.skin; ell(g, -.34, -.9, .09, .1); g.fill();
      g.fillStyle = p.hat; ell(g, -.34, -.98, .17, .04); g.fill(); ell(g, -.34, -1.03, .09, .06); g.fill();
      g.strokeStyle = p.tractorD; g.lineWidth = .05; g.beginPath(); g.moveTo(-.6, -.7); g.lineTo(-.6, -1.2); g.moveTo(-.1, -.66); g.lineTo(-.1, -1.2); g.stroke();
      rr(g, -.7, -1.27, .68, .08, .03); g.fillStyle = p.tractor; g.fill();
      g.translate(0, -by);
      g.fillStyle = p.tractorD; g.beginPath(); g.arc(-.32, -.38, .44, Math.PI, 0); g.fill();
      wheel(-.32, -.38, .38); wheel(.5, -.2, .2);
      g.restore();
    }

    const st = stage(layer, 'wfm', {
      layout(S) {
        const W = S.W, H = S.H; portrait = H > W * 1.05;
        // en portrait, l'horizon plus bas : la grange arrive à côté des cartes du jeu, pas derrière les réglages
        const u = clamp(Math.min(W, H) / 9, 34, 92), hz = H * (portrait ? .64 : .53);
        G = { W, H, u, hz, roadY: hz - u * .02, fenceY: hz + u * .9, step: u * 1.05 };
        G.pTop = G.fenceY + u * .45; G.pBot = H - u * .25;
        // en portrait, une grange plus petite tout à gauche, sans silo : elle reste à côté des réglages du tirage
        G.barnX = portrait ? W * .025 : W * .08; G.bw = u * (portrait ? 1.75 : 2.3);
        // le coq : sur le piquet le plus proche de 85 % de la largeur (80 % en portrait)
        const n0 = Math.round((W * (portrait ? .8 : .86) - G.step * .3) / G.step);
        G.rx = n0 * G.step + G.step * .3 + u * .06; G.ry = G.fenceY - u * .62;
        S.fgTop = Math.max(0, Math.floor(hz - u * 2.6));
        if (!herd.length) { add('cow', portrait ? 1 : 2); add('sheep', portrait ? 2 : 3); add('hen', portrait ? 3 : 4); }
      },
      paint(S, g) {
        const p = S.dark ? PAL.dusk : PAL.day, { u, hz, W, H, fenceY } = G, r = seeded(11);
        const fillHill = (f, col) => { g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, f(x)); g.lineTo(W, H); g.closePath(); g.fillStyle = col; g.fill(); };
        fillHill(hillA, p.far);
        // le patchwork de champs sur la colline du fond, séparés par des haies
        g.save(); g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, hillA(x)); g.lineTo(W, H); g.closePath(); g.clip();
        for (let i = 0, x = -u * 2; x < W + u; i++) {
          const w = u * (1.6 + r() * 1.6), top = hz - u * 1.3;
          g.fillStyle = p.patch[i % 3]; g.globalAlpha = S.dark ? .55 : .7;
          g.beginPath(); g.moveTo(x + u * .6, top); g.lineTo(x + w + u * .6, top); g.lineTo(x + w - u * .3, hz); g.lineTo(x - u * .3, hz); g.closePath(); g.fill();
          g.globalAlpha = 1; g.strokeStyle = p.treeD; g.lineWidth = Math.max(1, u * .05);
          g.beginPath(); g.moveTo(x + w + u * .6, top); g.lineTo(x + w - u * .3, hz); g.stroke();
          x += w;
        }
        g.restore();
        // des arbres ronds sur la colline du fond
        for (const fx of portrait ? [.62, .9] : [.58, .66, .93]) tree(g, p, W * fx, hillA(W * fx) + u * .25, u * .3);
        fillHill(hillB, p.far2);
        // le pré, jusqu'en bas
        const gr = g.createLinearGradient(0, hz, 0, H); gr.addColorStop(0, p.field); gr.addColorStop(1, p.field2);
        g.fillStyle = gr; g.fillRect(0, hz - 1, W, H - hz + 1);
        // le chemin de terre, au pied des collines
        g.lineCap = 'round';
        g.beginPath(); for (let x = -10; x <= W + 10; x += 10) g.lineTo(x, G.roadY + Math.sin(x / W * 3) * u * .05); g.strokeStyle = p.road; g.lineWidth = u * .22; g.stroke();
        g.beginPath(); for (let x = -10; x <= W + 10; x += 10) g.lineTo(x, G.roadY + Math.sin(x / W * 3) * u * .05); g.strokeStyle = p.roadD; g.lineWidth = Math.max(1, u * .025); g.stroke();
        // la grange et le silo, posés derrière le chemin
        if (!portrait) silo(g, p, G.barnX + G.bw + u * .1, G.roadY - u * .1, u * .6, u * 2.05);
        barn(g, p, G.barnX, G.roadY - u * .1, G.bw);
        // des bandes de fauche dans le pré, très légères
        g.save(); g.globalAlpha = S.dark ? .022 : .08; g.fillStyle = '#ffffff';
        for (let x = -W; x < W * 2; x += u * 2.2) { g.beginPath(); g.moveTo(x, fenceY); g.lineTo(x + u * 1.1, fenceY); g.lineTo(x + u * 1.1 + u * 3, H); g.lineTo(x + u * 3, H); g.closePath(); g.fill(); }
        g.restore();
        // touffes d'herbe et fleurs (toujours les mêmes : hasard fixé)
        const n = Math.round(W * (H - fenceY) / 2600);
        for (let i = 0; i < n; i++) {
          const x = r() * W, y = fenceY + u * .1 + r() * (H - fenceY), k = .5 + (y - fenceY) / (H - fenceY) * .7;
          if (r() < .7) { g.strokeStyle = p.tuft; g.lineWidth = Math.max(1, u * .025 * k); g.beginPath(); for (const a of [-.5, 0, .5]) { g.moveTo(x, y); g.lineTo(x + a * u * .1 * k, y - u * .14 * k); } g.stroke(); }
          else { g.fillStyle = p.flower[Math.floor(r() * 3)]; ell(g, x, y, u * .03 * k, u * .03 * k); g.fill(); }
        }
        // la clôture : deux lisses, puis les piquets
        g.fillStyle = p.rail;
        g.fillRect(0, fenceY - u * .5, W, u * .07); g.fillRect(0, fenceY - u * .26, W, u * .07);
        g.fillStyle = p.postD; g.globalAlpha = .5; g.fillRect(0, fenceY - u * .43, W, u * .015); g.fillRect(0, fenceY - u * .19, W, u * .015); g.globalAlpha = 1;
        for (let x = G.step * .3; x < W + G.step; x += G.step) {
          g.fillStyle = p.post; g.fillRect(x, fenceY - u * .62, u * .12, u * .66);
          g.fillStyle = p.postD; g.fillRect(x + u * .08, fenceY - u * .62, u * .04, u * .66);
        }
      },
      update(S, dt) {
        const T = S.T;
        for (const a of herd) {
          a.until -= dt;
          if (a.until <= 0) {
            const x = R();
            if (x < .45) { a.st = 'walk'; a.tx = R() < .35 ? side() : clamp(a.nx + rnd(-.22, .22), .02, .98); a.ty = clamp(a.ny + rnd(-.35, .35), 0, 1); a.until = 40; }
            else if (x < .82) { a.st = 'eat'; a.until = a.k === 'hen' ? rnd(.8, 2.2) : rnd(3, 8); }
            else { a.st = 'idle'; a.until = rnd(1.5, 4); }
          }
          if (a.st === 'walk') {
            const sp = (a.k === 'cow' ? .2 : a.k === 'sheep' ? .28 : .75) * G.u / S.W, d = a.tx - a.nx;
            if (Math.abs(d) <= sp * dt * 1.5) { a.st = 'idle'; a.until = rnd(.8, 3); } else { a.nx += Math.sign(d) * sp * dt; a.dir = Math.sign(d); }
            a.ny += (a.ty - a.ny) * Math.min(1, dt * .4);
            a.ph += dt * (a.k === 'hen' ? 15 : a.k === 'sheep' ? 8 : 5);
          } else if (a.st === 'eat') a.ph += dt * 6;
          a.head += ((a.st === 'eat' && a.k !== 'hen' ? 1 : 0) - a.head) * Math.min(1, dt * 2.5);
        }
        // le tracteur, sur le chemin, de temps en temps
        if (!tr.on && T > tr.next) { tr.on = true; tr.dir = R() < .5 ? 1 : -1; tr.x = tr.dir > 0 ? -G.u * 1.6 : S.W + G.u * 1.6; tr.v = Math.max(40, S.W / rnd(17, 24)); }
        if (tr.on) {
          tr.x += tr.dir * tr.v * dt; tr.rot += tr.v * dt / (G.u * .8);
          if ((tr.puff -= dt) <= 0) { tr.puff = .32; smoke.push({ x: tr.x + tr.dir * G.u * .8 * .42, y: G.roadY - G.u * .8 * .95, t: 0 }); }
          if (tr.x < -G.u * 2 || tr.x > S.W + G.u * 2) { tr.on = false; tr.next = T + rnd(40, 80); }
        }
        for (let i = smoke.length - 1; i >= 0; i--) { const q = smoke[i]; q.t += dt; q.y -= G.u * .45 * dt; q.x -= tr.dir * G.u * .15 * dt; if (q.t > 1.8) smoke.splice(i, 1); }
      },
      draw(S, g) {
        const p = S.dark ? PAL.dusk : PAL.day, T = S.T, u = G.u;
        for (const q of smoke) { g.fillStyle = `rgba(${p.smoke},${(.45 * (1 - q.t / 1.8)).toFixed(3)})`; ell(g, q.x, q.y, u * (.07 + q.t * .12), u * (.07 + q.t * .12)); g.fill(); }
        if (tr.on) tractor(g, p, tr.x, G.roadY + u * .02, u * .8, tr.dir, tr.rot, T);
        rooster(g, p, G.rx, G.ry, u * .74, portrait || G.rx > S.W / 2 ? -1 : 1, T - crowT, T);
        const span = G.pBot - G.pTop;
        for (const a of herd.slice().sort((a, b) => a.ny - b.ny)) {
          const x = a.nx * S.W, y = G.pTop + a.ny * span, s = u * (.62 + .45 * a.ny);
          if (a.k === 'cow') cow(g, p, a, x, y, s * 1.05, T); else if (a.k === 'sheep') sheep(g, p, a, x, y, s * .78); else hen(g, p, a, x, y, s * .44, T);
        }
      },
      roll(S, tier, n, rank) {
        if (S.still || !(rank >= 4)) return;
        if (S.T - crowT > 2.4) crowT = S.T + .15;
        if (rank >= 6) for (const a of herd) if (a.k === 'hen') a.flapT = S.T + rnd(.2, .9);
      },
      debug(S, what) { if (what === 'crow') crowT = S.T; if (what === 'tractor') tr.next = 0; if (what === 'flap') for (const a of herd) if (a.k === 'hen') a.flapT = S.T; return { T: S.T, tr: tr.on }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * ⌨️ Keyboard ASMR (idée de kingston, 2026-11-01) : « un fond clavier, thème ASMR ». Un clavier mécanique compact aux
   * touches pastel bien bombées, posé sur un tapis de bureau, en bas de l'écran. Les touches s'enfoncent toutes seules
   * par petites rafales, comme quelqu'un qui tape doucement (descente rapide, remontée avec un léger rebond, un halo de
   * lumière sous la touche). Un clic sur le fond (jamais sur le jeu) enfonce la touche visée, ou la plus proche, avec un
   * « thock » feutré (js/sound.js « wallKey », seulement si le son est activé). Après un tirage, la rangée des chiffres
   * tape le nombre, puis Entrée. Le clavier entier est sur le canevas décor ; seules les touches qui bougent sont
   * redessinées par-dessus, et rien n'est redessiné quand rien ne bouge.
   */
  SCENES.keyboard = layer => {
    const ROWS = [
      [['Esc', 1, 'a'], '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', ['⌫', 2, 'm'], ['Del', 1, 'm']],
      [['Tab', 1.5, 'm'], 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']', ['\\', 1.5, 'm'], ['PgUp', 1, 'm']],
      [['Caps', 1.75, 'm'], 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', '\'', ['Enter', 2.25, 'a'], ['PgDn', 1, 'm']],
      [['Shift', 2.25, 'm'], 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', ['Shift', 1.75, 'm'], ['↑', 1, 'p'], ['End', 1, 'm']],
      [['Ctrl', 1.25, 'm'], ['Fn', 1.25, 'm'], ['Alt', 1.25, 'm'], ['', 6.25, 'n'], ['Alt', 1, 'm'], ['Fn', 1, 'm'], ['Ctrl', 1, 'm'], ['←', 1, 'p'], ['↓', 1, 'p'], ['→', 1, 'p']],
    ];
    const keys = [];
    ROWS.forEach((row, r) => { let x = 0; for (const it of row) { const [label, w, kind] = Array.isArray(it) ? it : [it, 1, 'n']; keys.push({ r, x, w, label, kind, i: keys.length, t0: -9, hold: .07, p: 0, glow: 0, hue: 0 }); x += w; } });
    const byLabel = l => keys.find(k => k.label === l), rightOf = l => keys.filter(k => k.label === l).pop();
    const letters = keys.filter(k => /^[A-Z]$/.test(k.label)), space = keys.find(k => k.w > 6), back = byLabel('⌫'), enter = byLabel('Enter');
    const PAL = {
      light: { case: '#efe9f5', case2: '#ddd3ea', edge: 'rgba(255,255,255,.8)', plate: '#b3a8c6', shadow: 'rgba(90,70,120,.28)', glowA: .22, ink: 'source-over',
        n: ['#fffbf3', '#f3eadb', '#dcd0bc', '#ada3bd'], m: ['#dcd1f1', '#cbbfe6', '#a998cb', '#7d70a0'], a: ['#bfe9d8', '#a6dcc7', '#7fbca5', '#4f8a76'], p: ['#fad2c1', '#f3bfaa', '#d79c86', '#a86a56'] },
      dark: { case: '#2b2839', case2: '#1f1c2a', edge: 'rgba(255,255,255,.08)', plate: '#100e17', shadow: 'rgba(0,0,0,.55)', glowA: .5, ink: 'lighter',
        n: ['#423d52', '#36323f', '#24212d', '#bfb4e0'], m: ['#4e4666', '#423b57', '#2d2840', '#efc3d7'], a: ['#437868', '#386458', '#264740', '#d2f1e5'], p: ['#71524c', '#634641', '#45302c', '#f7d3c6'] },
    };
    let k = 40, kw = 0, kh = 0, pad = 0, cx = 0, cy = 0, ang = 0;
    const active = new Set(), queue = [];
    let nextBurst = rnd(.6, 1.5), hue0 = rnd(0, 360), was = false;
    const geo = key => { const gap = k * .055; return { x: pad + key.x * k + gap, y: pad + key.r * k + gap, w: key.w * k - gap * 2, h: k - gap * 2 }; };
    // une touche : la jupe (le flanc, vu un peu de face), puis le dessus bombé ; p = enfoncement (0 à 1, un peu moins de 0 au rebond)
    function cap(g, c, key, p) {
      const { x, y, w, h } = geo(key), col = c[key.kind], dy = p * k * .065, sh = Math.max(0, p) * k * .025;
      rr(g, x + sh, y + dy + sh, w - sh * 2, h - sh * 1.6, k * .13); g.fillStyle = col[2]; g.fill();
      const tx = x + k * .1 + sh * .4, ty = y + k * .05 + dy + sh * .5, tw = w - k * .2 - sh * .8, th = h - k * .05 - k * (.19 - Math.max(0, p) * .07) - sh;
      const gr = g.createLinearGradient(0, ty, 0, ty + th); gr.addColorStop(0, col[0]); gr.addColorStop(1, col[1]);
      rr(g, tx, ty, tw, th, k * .11); g.fillStyle = gr; g.fill();
      if (p > 0) { g.fillStyle = `rgba(0,0,0,${(.07 * p).toFixed(3)})`; g.fill(); }
      if (key.label) {
        g.fillStyle = col[3]; g.textBaseline = 'middle';
        const big = /^[A-Z0-9]$/.test(key.label) || key.label.length === 1;
        g.font = `600 ${(big ? k * .27 : k * .17).toFixed(1)}px system-ui, -apple-system, Segoe UI, sans-serif`;
        if (big) { g.textAlign = 'center'; g.fillText(key.label, tx + tw / 2, ty + th * .48); } else { g.textAlign = 'left'; g.fillText(key.label, tx + k * .08, ty + th * .36); }
      }
    }
    function press(key, user) {
      key.t0 = st.S.T; key.hold = user ? .06 : rnd(.05, .1); key.hue = (hue0 += 23) % 360; active.add(key); st.S.dirty = true;
      if (user && root.Sound) root.Sound.play('wallKey', { k: key.i % 6, big: key.w >= 2 ? 1 : 0 });
    }
    function burst(S) {
      let t = S.T + rnd(0, .2);
      for (let i = 0, n = Math.floor(rnd(2, 7)); i < n; i++) { queue.push({ key: pick(letters), at: t }); t += rnd(.08, .21); }
      if (Math.random() < .7) { queue.push({ key: space, at: t + rnd(.04, .12) }); t += .2; }
      if (Math.random() < .12) { queue.push({ key: back, at: t + .35 }, { key: back, at: t + .52 }); t += .6; }
      nextBurst = t + rnd(1.2, 3.4);
    }
    // le point de l'écran (x, y) dans le repère du clavier, et la touche visée (ou la plus proche)
    function keyAt(px, py) {
      const dx = px - cx, dy = py - cy, cs = Math.cos(-ang), sn = Math.sin(-ang);
      const lx = dx * cs - dy * sn + kw / 2, ly = dx * sn + dy * cs + kh / 2;
      let best = null, bd = Infinity;
      for (const key of keys) {
        const b = geo(key);
        if (lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h) return key;
        const d = Math.hypot(lx - (b.x + b.w / 2), ly - (b.y + b.h / 2)) - b.w / 2;
        if (d < bd) { bd = d; best = key; }
      }
      return best;
    }
    const onDown = e => {
      if (e.button > 0 || !layer.classList.contains('wp-keyboard') || !onBackground(e.target)) return;
      const key = keyAt(e.clientX, e.clientY);
      if (!key) return;
      press(key, true);
      if (st.S.still) { key.p = 1; st.redraw(); setTimeout(() => { key.p = 0; active.delete(key); st.redraw(); }, 150); }
    };
    doc.addEventListener('pointerdown', onDown);
    // Les vraies touches aussi (LEVIATHAN, 2026-11-02 : « pas de son quand on appuie sur les touches ») : la touche
    // correspondante s'enfonce avec son « thock ». Toutes les touches (Infin6, 2026-11-02 : « press any keys you press, not
    // just when you click ») : même en écrivant dans le chat, avec Ctrl/Cmd, Maj et les symboles (lus sur la position de
    // la touche, e.code : Maj+1 enfonce le 1, et un clavier AZERTY aussi), et la touche reste enfoncée tant qu'on la tient.
    // Jamais dans un champ de mot de passe : le fond montrerait les lettres tapées.
    const KEYMAP = { ' ': space, Backspace: back, Enter: enter, Escape: byLabel('Esc'), Tab: byLabel('Tab'), Delete: byLabel('Del'), Insert: byLabel('Del'), CapsLock: byLabel('Caps'), ArrowUp: byLabel('↑'), ArrowDown: byLabel('↓'), ArrowLeft: byLabel('←'), ArrowRight: byLabel('→'), PageUp: byLabel('PgUp'), PageDown: byLabel('PgDn'), Home: byLabel('PgUp'), End: byLabel('End') };
    const CODEMAP = { ShiftLeft: byLabel('Shift'), ShiftRight: rightOf('Shift'), ControlLeft: byLabel('Ctrl'), ControlRight: rightOf('Ctrl'), AltLeft: byLabel('Alt'), AltRight: rightOf('Alt'), MetaLeft: byLabel('Fn'), MetaRight: rightOf('Fn'), Backquote: byLabel('Esc'),
      Minus: byLabel('-'), Equal: byLabel('='), BracketLeft: byLabel('['), BracketRight: byLabel(']'), Backslash: byLabel('\\'), Semicolon: byLabel(';'), Quote: byLabel('\''), Comma: byLabel(','), Period: byLabel('.'), Slash: byLabel('/'), NumpadEnter: enter };
    const keyOf = e => {
      const c = e.code || '', d = /^(?:Digit|Numpad)(\d)$/.exec(c) || /^F(\d{1,2})$/.exec(c); // F1…F12 : la rangée des chiffres (couche Fn d'un clavier compact)
      if (/^[a-z]$/i.test(e.key || '')) return byLabel(e.key.toUpperCase()); // une lettre : celle qu'on a tapée (QWERTY ou AZERTY)
      return KEYMAP[e.key] || CODEMAP[c] || (d ? byLabel(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='][Number(d[1])]) : null) || (/^Key([A-Z])$/.test(c) ? byLabel(c.slice(3)) : null);
    };
    const held = new Map(); // code de la touche physique → touche dessinée, tant qu'elle est tenue
    const release = key => { if (!key || !key.down) return; key.down = false; key.hold = Math.max(.02, st.S.T - key.t0 - .045); if (st.S.still) { key.p = 0; active.delete(key); st.redraw(); } else st.S.dirty = true; };
    const onKey = e => {
      if (e.repeat || !layer.classList.contains('wp-keyboard')) return;
      const t = e.target;
      if (t && t.tagName === 'INPUT' && t.type === 'password') return;
      const key = keyOf(e);
      if (!key) return;
      held.set(e.code || e.key, key);
      press(key, true); key.down = true;
      if (st.S.still) { key.p = 1; st.redraw(); }
    };
    const onKeyUp = e => { const k = e.code || e.key, key = held.get(k); held.delete(k); release(key); };
    const releaseAll = () => { for (const key of held.values()) release(key); held.clear(); };
    // en capture : une touche que le jeu arrête en route (Espace sur le bouton de tirage…) s'enfonce quand même ici
    doc.addEventListener('keydown', onKey, true);
    doc.addEventListener('keyup', onKeyUp, true);
    root.addEventListener('blur', releaseAll);
    const st = stage(layer, 'wkb', {
      lazy: true,
      layout(S) {
        const W = S.W, H = S.H, portrait = H > W;
        // sur un téléphone, un gros plan (les côtés sortent de l'écran, comme dans les vidéos ASMR) plutôt qu'un clavier minuscule
        k = Math.max(Math.min(W * .95 / 16.7, 54, H * .085), Math.min(34, H * .05));
        kw = 16.7 * k; kh = 5.7 * k; pad = .35 * k;
        cx = W / 2; cy = H - Math.max(14, H * .05) - kh / 2; ang = portrait ? 0 : -.028;
        S.fgTop = Math.max(0, Math.floor(cy - kh / 2 - k * 1.6));
      },
      paint(S, g) {
        const c = S.dark ? PAL.dark : PAL.light;
        // l'ombre douce sous le clavier, puis la lumière d'ambiance (sombre : un liseré pastel)
        const sg = g.createRadialGradient(cx, cy + kh * .25, kw * .1, cx, cy + kh * .25, kw * .62);
        sg.addColorStop(0, c.shadow); sg.addColorStop(1, 'rgba(0,0,0,0)');
        g.save(); g.translate(cx, cy + kh * .28); g.scale(1, .32); g.translate(-cx, -(cy + kh * .28)); g.fillStyle = sg; g.fillRect(cx - kw, cy - kw, kw * 2, kw * 2); g.restore();
        g.save(); g.translate(cx, cy); g.rotate(ang); g.translate(-kw / 2, -kh / 2);
        if (S.dark) { g.shadowColor = 'rgba(167,139,250,.35)'; g.shadowBlur = k * .8; }
        rr(g, 0, 0, kw, kh, k * .36);
        const cg = g.createLinearGradient(0, 0, 0, kh); cg.addColorStop(0, c.case); cg.addColorStop(1, c.case2);
        g.fillStyle = cg; g.fill(); g.shadowBlur = 0; g.shadowColor = 'transparent';
        g.strokeStyle = c.edge; g.lineWidth = Math.max(1, k * .03); rr(g, k * .02, k * .02, kw - k * .04, kh - k * .04, k * .34); g.stroke();
        rr(g, pad * .7, pad * .7, kw - pad * 1.4, kh - pad * 1.4, k * .12); g.fillStyle = c.plate; g.fill();
        for (const key of keys) cap(g, c, key, 0);
        g.restore();
      },
      update(S, dt) {
        if (!queue.length && S.T > nextBurst) burst(S);
        while (queue.length && queue[0].at <= S.T) press(queue.shift().key, false);
        for (const key of active) {
          if (key.down) key.hold = Math.max(key.hold, S.T - key.t0 - .045); // tenue : reste en bas jusqu'au relâchement
          const t = S.T - key.t0, up = (t - .045 - key.hold) / .17;
          key.p = t < .045 ? easeOut(t / .045) : up < 0 ? 1 : up < 1 ? 1 - easeOut(up) - .14 * Math.sin(up * Math.PI) : 0;
          key.glow = Math.exp(-t / .45);
          if (t > 1.8 + key.hold && !key.down) { key.p = 0; key.glow = 0; active.delete(key); }
        }
        S.dirty = active.size > 0 || was;
        was = active.size > 0;
      },
      draw(S, g) {
        if (!active.size) return;
        const c = S.dark ? PAL.dark : PAL.light;
        g.save(); g.translate(cx, cy); g.rotate(ang); g.translate(-kw / 2, -kh / 2);
        for (const key of active) {
          const b = geo(key);
          if (key.glow > .02 && !S.still) {
            const mx = b.x + b.w / 2, my = b.y + b.h / 2, R = Math.max(b.w, b.h) * .5 + k * .6;
            const gr = g.createRadialGradient(mx, my, Math.min(b.w, b.h) * .3, mx, my, R);
            gr.addColorStop(0, `hsla(${key.hue},85%,72%,${(c.glowA * key.glow).toFixed(3)})`); gr.addColorStop(1, `hsla(${key.hue},85%,72%,0)`);
            g.globalCompositeOperation = c.ink; g.fillStyle = gr; g.fillRect(mx - R, my - R, R * 2, R * 2); g.globalCompositeOperation = 'source-over';
          }
          const gap = k * .03;
          rr(g, b.x - gap, b.y - gap, b.w + gap * 2, b.h + gap * 2, k * .14); g.fillStyle = c.plate; g.fill();
          cap(g, c, key, key.p);
        }
        g.restore();
      },
      roll(S, tier, n) {
        if (S.still || !Number.isFinite(n)) return;
        queue.length = 0;
        let t = S.T + .25;
        for (const ch of String(Math.max(0, Math.floor(n))).padStart(6, '0')) { queue.push({ key: byLabel(ch), at: t }); t += .13; }
        queue.push({ key: enter, at: t + .12 });
        nextBurst = t + 2.2;
      },
      stop() { doc.removeEventListener('pointerdown', onDown); doc.removeEventListener('keydown', onKey, true); doc.removeEventListener('keyup', onKeyUp, true); root.removeEventListener('blur', releaseAll); },
      debug(S, what) { if (what === 'type') { burst(S); } if (what && what.at) { const key = keyAt(what.at[0], what.at[1]); if (key) press(key, true); return key && key.label; } return { active: active.size, keys: [...active].map(k => k.label + (k.down ? '↓' : '')) }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * ⛈️ Thunderstorm (idée de finnnnn, 2026-11-01), assorti au skin Storm : « pas fort, plutôt calme, un ou deux éclairs
   * toutes les 10 s environ ». Une plaine sous un plafond de nuages lourds (deux couches qui glissent à des vitesses
   * différentes), une pluie fine en biais, une petite maison à la fenêtre allumée. Toutes les 8,5 à 13 s, un éclair au
   * loin, sur un côté (jamais derrière le nombre), parfois suivi d'un second plus faible ; puis un roulement de tonnerre
   * grave et bas (js/sound.js « thunder », seulement si le son est activé), une à trois secondes plus tard.
   * Photosensibilité : pas de stroboscope. Chaque éclair est UNE lueur douce (montée en 90 ms, extinction en ~0,5 s,
   * jamais de clignotement), qui éclaire surtout les nuages autour de l'éclair ; le voile sur tout le ciel reste très
   * faible ; au plus deux lueurs par épisode, au moins 0,7 s d'écart. En mouvement réduit ou en mode performance : aucun
   * éclair, une image fixe de pluie sous les nuages.
   */
  SCENES.thunderstorm = layer => {
    const R = Math.random;
    let G = {}, far = null, near = null, drops = [], bolts = [], nextStrike = rnd(3, 5), second = 0, thunderAt = 0;
    const PAL = {
      dark: { far: [30, 38, 56], near: [16, 21, 34], under: [52, 64, 92], rain: ['rgba(186,230,253,.16)', 'rgba(186,230,253,.28)'], hill: '#111827', hill2: '#0c121d', ground: '#090d16', house: '#0b0f18', win: '#fcd34d', glow: [190, 215, 255], veil: .05, lit: .32 },
      light: { far: [163, 173, 189], near: [141, 152, 169], under: [198, 206, 218], rain: ['rgba(51,65,85,.16)', 'rgba(51,65,85,.26)'], hill: '#7b8786', hill2: '#6d7978', ground: '#65716f', house: '#4b5563', win: '#fcd34d', glow: [255, 255, 255], veil: .1, lit: .3 },
    };
    // une bande de nuages, peinte une fois dans un canevas hors écran, qui boucle sur sa largeur
    // Des nappes aplaties (stratus d'orage) plutôt que des boules : chaque tache est un dégradé écrasé en hauteur, peu
    // opaque, et c'est leur empilement qui fait la masse ; le bas de la bande est toujours fondu.
    function strip(rgb, under, seed, baseY, blobs, big) {
      const r = seeded(seed), w = Math.ceil(G.W * 1.6), h = Math.ceil(baseY + G.H * big * .9), cv = doc.createElement('canvas');
      cv.width = w; cv.height = h;
      const g = cv.getContext('2d');
      for (let i = 0; i < blobs; i++) {
        const x = r() * w, y = baseY * (.1 + .9 * Math.pow(r(), .5)), rad = G.H * big * (.6 + r() * .8), sq = .32 + r() * .2;
        // le dessous des nuages un peu plus clair : la lumière de la ville au loin
        const k = clamp((y - baseY * .5) / (baseY * .5), 0, 1), col = rgb.map((v, j) => Math.round(v + (under[j] - v) * k * .5));
        for (const ox of [x - w, x, x + w]) {
          if (ox + rad < 0 || ox - rad > w) continue;
          g.save(); g.translate(ox, y); g.scale(1, sq);
          const gr = g.createRadialGradient(0, 0, 0, 0, 0, rad);
          gr.addColorStop(0, `rgba(${col},.5)`); gr.addColorStop(.5, `rgba(${col},.28)`); gr.addColorStop(1, `rgba(${col},0)`);
          g.fillStyle = gr; g.fillRect(-rad, -rad, rad * 2, rad * 2); g.restore();
        }
      }
      // le haut de l'écran reste couvert
      const top = g.createLinearGradient(0, 0, 0, baseY * .7); top.addColorStop(0, `rgba(${rgb},.95)`); top.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = top; g.fillRect(0, 0, w, baseY * .7);
      g.globalCompositeOperation = 'destination-out';
      const fade = g.createLinearGradient(0, h - G.H * .12, 0, h); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = fade; g.fillRect(0, h - G.H * .12, w, G.H * .12);
      return { cv, w, h };
    }
    // un trait d'éclair : déplacement du point milieu, de plus en plus fin
    function jag(x0, y0, x1, y1, depth, disp) {
      let pts = [[x0, y0], [x1, y1]];
      for (let d = 0; d < depth; d++, disp *= .55) {
        const out = [pts[0]];
        for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i]; out.push([(ax + bx) / 2 + rnd(-disp, disp), (ay + by) / 2 + rnd(-disp, disp) * .3], [bx, by]); }
        pts = out;
      }
      return pts;
    }
    function strike(S, power) {
      const left = R() < .5, y0 = G.base - S.H * rnd(.02, .06), y1 = G.hz + S.H * rnd(-.01, .012);
      let x0 = S.W * (left ? rnd(.05, .27) : rnd(.73, .95)), x1 = x0 + S.W * rnd(-.05, .05);
      // jamais sur la petite maison : l'éclair tombe au loin, à côté
      const hx = S.W * (S.W > S.H ? .84 : .74) + Math.min(S.W, S.H) * .025;
      if (Math.abs(x1 - hx) < S.W * .08) { const d = x1 < hx ? -S.W * .1 : S.W * .1; x0 += d; x1 += d; }
      const main = jag(x0, y0, x1, y1, 6, S.W * .045), segs = [main];
      for (let b = 0, n = 1 + Math.floor(R() * 3); b < n; b++) {
        const i = Math.floor(rnd(.15, .6) * main.length), [bx, by] = main[i];
        segs.push(jag(bx, by, bx + S.W * rnd(-.08, .08), by + (y1 - by) * rnd(.3, .6), 4, S.W * .02));
      }
      bolts.push({ segs, t0: S.T, x: x0, power });
    }
    const boltA = t => (t < .05 ? t / .05 : Math.exp(-(t - .05) / .16));
    const flashA = t => (t < .09 ? t / .09 : Math.exp(-(t - .09) / .4));
    const st = stage(layer, 'wts', {
      layout(S) {
        const portrait = S.H > S.W;
        G = { W: S.W, H: S.H, hz: S.H * (portrait ? .82 : .8), base: S.H * (portrait ? .3 : .36) };
        const p = S.dark ? PAL.dark : PAL.light;
        far = strip(p.far, p.under, 5, G.base, Math.round(S.W / 22) + 26, .16);
        near = strip(p.near, p.under, 9, G.base * .7, Math.round(S.W / 40) + 14, .11);
        const n = Math.round(Math.min(170, S.W * S.H / 8500));
        if (drops.length !== n) drops = Array.from({ length: n }, () => ({ x: R() * (S.W + 200) - 100, y: R() * S.H, l: rnd(10, 22), v: rnd(520, 860), b: R() < .3 ? 1 : 0 }));
      },
      paint(S, g) {
        const p = S.dark ? PAL.dark : PAL.light, { W, H, hz } = G, u = Math.min(W, H) / 100;
        // des collines basses au loin, le sol, un arbre seul et une petite maison à la fenêtre allumée
        g.fillStyle = p.hill; g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, hz - u * (2.2 + 1.6 * Math.sin(x / W * 5 + 1) + .8 * Math.sin(x / W * 13)));
        g.lineTo(W, H); g.fill();
        g.fillStyle = p.hill2; g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, hz + u * (.4 + 1.1 * Math.sin(x / W * 3.4 + 2.2)));
        g.lineTo(W, H); g.fill();
        g.fillStyle = p.ground; g.fillRect(0, hz + u * 2, W, H);
        const hx = W * (W > H ? .84 : .74), hy = hz + u * (.4 + 1.1 * Math.sin(hx / W * 3.4 + 2.2)) + u * .6;
        g.fillStyle = p.house; g.fillRect(hx, hy - u * 3, u * 5, u * 3);
        g.beginPath(); g.moveTo(hx - u * .6, hy - u * 3); g.lineTo(hx + u * 2.5, hy - u * 5.2); g.lineTo(hx + u * 5.6, hy - u * 3); g.fill();
        g.fillRect(hx + u * 3.6, hy - u * 5.4, u * .7, u * 1.6);
        const wg = g.createRadialGradient(hx + u * 1.5, hy - u * 1.6, 0, hx + u * 1.5, hy - u * 1.6, u * 4);
        wg.addColorStop(0, 'rgba(252,211,77,.28)'); wg.addColorStop(1, 'rgba(252,211,77,0)');
        g.fillStyle = wg; g.fillRect(hx - u * 3, hy - u * 6, u * 9, u * 9);
        g.fillStyle = p.win; g.fillRect(hx + u * 1, hy - u * 2.1, u * 1, u * 1);
        const tx = W * (W > H ? .12 : .16), ty = hz - u * 1.4;
        g.strokeStyle = p.house; g.lineWidth = u * .5; g.lineCap = 'round'; g.beginPath(); g.moveTo(tx, ty + u * 2); g.lineTo(tx, ty - u * 2); g.stroke();
        g.fillStyle = p.house; ell(g, tx, ty - u * 3.4, u * 2.4, u * 2.2); g.fill(); ell(g, tx - u * 1.6, ty - u * 2.3, u * 1.4, u * 1.2); g.fill(); ell(g, tx + u * 1.6, ty - u * 2.2, u * 1.5, u * 1.2); g.fill();
      },
      update(S, dt) {
        if (S.T >= nextStrike) { strike(S, 1); second = R() < .45 ? S.T + rnd(.7, 1.3) : 0; thunderAt = S.T + rnd(1.2, 3); nextStrike = S.T + rnd(8.5, 13); }
        if (second && S.T >= second) { strike(S, .6); second = 0; }
        if (thunderAt && S.T >= thunderAt) { thunderAt = 0; if (root.Sound) root.Sound.play('thunder', { k: Math.floor(R() * 3) }); }
        for (let i = bolts.length - 1; i >= 0; i--) if (S.T - bolts[i].t0 > 2) bolts.splice(i, 1);
        for (const d of drops) { d.y += d.v * dt; d.x += d.v * .2 * dt; if (d.y - d.l > S.H) { d.y = -rnd(0, 60); d.x = R() * (S.W + 200) - 200; } }
      },
      draw(S, g) {
        const p = S.dark ? PAL.dark : PAL.light;
        const tile = (s, speed) => { const o = ((S.T * speed) % s.w + s.w) % s.w; g.drawImage(s.cv, -o, 0); g.drawImage(s.cv, s.w - o, 0); };
        tile(far, 5); tile(near, 11);
        // la lueur : les nuages s'éclairent autour de l'éclair (source-atop : seulement là où il y a du nuage), puis un
        // voile très léger sur tout le ciel
        let f = 0, fx = S.W / 2;
        for (const b of bolts) { const a = flashA(S.T - b.t0) * b.power; if (a > f) { f = a; fx = b.x; } }
        if (f > .005) {
          g.globalCompositeOperation = 'source-atop';
          const gr = g.createRadialGradient(fx, G.base * .8, 0, fx, G.base * .8, S.W * .55);
          gr.addColorStop(0, `rgba(${p.glow},${(p.lit * f).toFixed(3)})`); gr.addColorStop(1, `rgba(${p.glow},0)`);
          g.fillStyle = gr; g.fillRect(0, 0, S.W, G.base * 1.4);
          g.globalCompositeOperation = 'source-over';
          g.fillStyle = `rgba(${p.glow},${(p.veil * f).toFixed(3)})`; g.fillRect(0, 0, S.W, S.H);
        }
        g.lineJoin = 'round'; g.lineCap = 'round';
        for (const b of bolts) {
          const a = boltA(S.T - b.t0) * b.power;
          if (a < .01) continue;
          b.segs.forEach((pts, i) => {
            const line = () => { g.beginPath(); pts.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y))); };
            // clair : un liseré gris ardoise autour du trait blanc, sinon il disparaît sur le ciel gris
            line(); g.strokeStyle = S.dark ? `rgba(125,211,252,${(.22 * a).toFixed(3)})` : `rgba(51,65,85,${(.3 * a).toFixed(3)})`; g.lineWidth = i ? 3 : S.dark ? 6 : 4; g.stroke();
            line(); g.strokeStyle = `rgba(${S.dark ? '240,251,255' : '255,255,255'},${((i ? .6 : .95) * a).toFixed(3)})`; g.lineWidth = i ? .9 : S.dark ? 1.6 : 1.9; g.stroke();
          });
        }
        // la pluie : deux épaisseurs, chacune en un seul tracé
        for (const b of [0, 1]) {
          g.strokeStyle = p.rain[b]; g.lineWidth = b ? 1.3 : 1; g.beginPath();
          for (const d of drops) if (d.b === b) { g.moveTo(d.x, d.y); g.lineTo(d.x - d.l * .2, d.y - d.l); }
          g.stroke();
        }
      },
      debug(S, what) { if (what === 'strike') nextStrike = S.T; return { T: S.T, next: nextStrike, bolts: bolts.length }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🪐 Solar System (idée de finnnnn, 2026-11-01) : « des étoiles qui tournent les unes autour des autres, comme le
   * système solaire ». Un soleil, huit planètes sur des orbites lumineuses vues un peu de biais (les plus proches du
   * soleil tournent plus vite, comme pour de vrai), la Lune autour de la Terre, l'anneau de Saturne, et de temps en temps
   * une comète qui passe près du soleil, sa queue toujours à l'opposé de lui. Le soleil est sous le milieu de l'écran,
   * derrière les cartes du jeu, jamais derrière le nombre. Thème sombre : l'espace profond. Thème clair : une carte du
   * ciel ancienne sur papier, orbites en pointillés à l'encre (.wp-solarsystem en CSS).
   * Retouches de deadshot44474 (2026-11-05) : la ceinture d'astéroïdes entre Mars et Jupiter, Cérès dedans avec sa tache
   * claire (le cratère Occator, une lueur bleutée qui passe avec sa rotation), Pluton sur son orbite excentrique et
   * inclinée (elle mord sur celle de Neptune, comme la vraie), la queue de la comète qui suit sa trajectoire au lieu de
   * pointer droit à l'opposé du soleil (« it looks weird »), et plus aucune orbite qui passe sur le soleil (« the sun is
   * over the line » : en paysage, l'orbite de Mercure était plus basse que le rayon du soleil).
   */
  SCENES.solarsystem = layer => {
    const PL = [
      { r: .75, c: ['#d8d0c6', '#6f665e'] }, { r: 1.2, c: ['#f4dfb0', '#a37f47'] }, { r: 1.3, c: ['#86bdf3', '#1f4f8f'], moon: 1 },
      { r: .95, c: ['#f0a07a', '#963c25'] }, { r: 2.8, c: ['#eed6b3', '#956743'], bands: 1 }, { r: 2.3, c: ['#f2e2b4', '#a2864f'], ring: 1 },
      { r: 1.7, c: ['#c2f0f3', '#4b97a2'] }, { r: 1.65, c: ['#8aa6f3', '#283d98'] },
    ].map(p => Object.assign(p, { th: rnd(0, Math.PI * 2) }));
    // Pluton : orbite plus grande, décalée (excentrique) et penchée ; Cérès et ~260 cailloux dans la ceinture.
    const PLUTO = { r: .75, c: ['#eadbc6', '#8b7461'], th: rnd(0, Math.PI * 2), tilt: .2 };
    const CERES = { r: .7, th: rnd(0, Math.PI * 2), spin: rnd(0, Math.PI * 2) };
    const BELT = Array.from({ length: 260 }, () => ({ f: Math.random(), th: rnd(0, Math.PI * 2), z: Math.pow(Math.random(), 2.2), tone: Math.random() }));
    let G = {}, comet = null, nextComet = rnd(6, 10);
    const tw = twinklers(26, 1);
    const INK = '#3b4a6b';
    const pos = (p, th) => ({ x: G.cx + p.a * Math.cos(th), y: G.cy + p.a * G.e * Math.sin(th), k: 1 + .1 * Math.sin(th) });
    // Pluton : l'ellipse décalée de off le long de son grand axe, puis penchée de tilt autour du soleil
    const plutoPos = th => {
      const lx = PLUTO.a * Math.cos(th) + PLUTO.off, ly = PLUTO.a * G.e * 1.1 * Math.sin(th), c = Math.cos(PLUTO.tilt), sn = Math.sin(PLUTO.tilt);
      return { x: G.cx + lx * c - ly * sn, y: G.cy + lx * sn + ly * c, k: 1 + .1 * Math.sin(th) };
    };
    // Cérès : une petite sphère grise ; la tache d'Occator tourne avec elle (visible sur la face avant), et luit en sombre.
    function ceres(g, S, P) {
      const r = Math.max(2.2, CERES.r * G.u * P.k), dx = G.cx - P.x, dy = G.cy - P.y, d = Math.hypot(dx, dy) || 1;
      const gr = g.createRadialGradient(P.x + dx / d * r * .45, P.y + dy / d * r * .45, r * .1, P.x, P.y, r * 1.05);
      gr.addColorStop(0, S.dark ? '#c9c4bc' : '#d6d1c9'); gr.addColorStop(1, S.dark ? '#3c3934' : '#7d776f');
      ell(g, P.x, P.y, r, r); g.fillStyle = gr; g.fill();
      if (!S.dark) { g.strokeStyle = INK; g.lineWidth = 1; g.stroke(); }
      const a = CERES.spin + S.T * .7, face = Math.cos(a);
      if (face > -.2) {
        const sx = P.x + Math.sin(a) * r * .55, sy = P.y - r * .18, sr = Math.max(.9, r * .2) * (.6 + .4 * Math.max(0, face)), lit = clamp(face + .2, 0, 1);
        if (S.dark) {
          const hg = g.createRadialGradient(sx, sy, 0, sx, sy, sr * 4.5);
          hg.addColorStop(0, `rgba(170,225,255,${(.75 * lit).toFixed(3)})`); hg.addColorStop(1, 'rgba(170,225,255,0)');
          g.globalCompositeOperation = 'lighter'; g.fillStyle = hg; g.fillRect(sx - sr * 4.5, sy - sr * 4.5, sr * 9, sr * 9); g.globalCompositeOperation = 'source-over';
        }
        ell(g, sx, sy, sr, sr * .8); g.fillStyle = S.dark ? `rgba(235,250,255,${lit.toFixed(3)})` : `rgba(56,152,214,${(.9 * lit).toFixed(3)})`; g.fill();
      }
    }
    // la ceinture : des cailloux qui tournent à la vitesse de leur distance (Kepler, comme les planètes)
    function belt(g, S) {
      const dk = S.dark;
      for (const b of BELT) {
        const a = G.b0 + (G.b1 - G.b0) * b.f, x = G.cx + a * Math.cos(b.th), y = G.cy + a * G.e * Math.sin(b.th), s = Math.max(.8, G.u * (.1 + .22 * b.z)) * (1 + .1 * Math.sin(b.th));
        g.fillStyle = dk ? `rgba(${b.tone < .5 ? '214,204,186' : '170,160,150'},${(.45 + .4 * b.z).toFixed(2)})` : `rgba(59,74,107,${(.35 + .4 * b.z).toFixed(2)})`;
        g.fillRect(x - s / 2, y - s / 2, s, s);
      }
    }
    function planet(g, S, p, P) {
      const r = Math.max(2, p.r * G.u * P.k), dx = G.cx - P.x, dy = G.cy - P.y, d = Math.hypot(dx, dy) || 1, lx = dx / d, ly = dy / d;
      if (p.ring) { g.strokeStyle = S.dark ? 'rgba(232,214,166,.7)' : 'rgba(162,134,79,.8)'; g.lineWidth = r * .32; ell(g, P.x, P.y, r * 2.1, r * .62, -.18); g.save(); g.beginPath(); g.rect(P.x - r * 3, P.y - r * 2, r * 6, r * 2); g.clip(); ell(g, P.x, P.y, r * 2.1, r * .62, -.18); g.stroke(); g.restore(); }
      const gr = g.createRadialGradient(P.x + lx * r * .45, P.y + ly * r * .45, r * .1, P.x, P.y, r * 1.05);
      gr.addColorStop(0, p.c[0]); gr.addColorStop(.6, mixHex(p.c[0], p.c[1], .5)); gr.addColorStop(1, S.dark ? mixHex(p.c[1], '#05060f', .55) : p.c[1]);
      ell(g, P.x, P.y, r, r); g.fillStyle = gr; g.fill();
      if (p.bands) { g.save(); ell(g, P.x, P.y, r, r); g.clip(); g.fillStyle = 'rgba(150,95,55,.35)'; for (const o of [-.45, -.05, .35]) g.fillRect(P.x - r, P.y + o * r, r * 2, r * .16); g.restore(); }
      if (!S.dark) { ell(g, P.x, P.y, r, r); g.strokeStyle = INK; g.lineWidth = 1; g.stroke(); }
      if (p.ring) { g.save(); g.beginPath(); g.rect(P.x - r * 3, P.y, r * 6, r * 2); g.clip(); ell(g, P.x, P.y, r * 2.1, r * .62, -.18); g.strokeStyle = S.dark ? 'rgba(232,214,166,.75)' : 'rgba(162,134,79,.85)'; g.lineWidth = r * .32; g.stroke(); g.restore(); }
      if (p.moon) {
        const m = S.T * 1.3, mx = P.x + Math.cos(m) * r * 2.4, my = P.y + Math.sin(m) * r * 1.1;
        if (Math.sin(m) < 0) { g.globalCompositeOperation = 'destination-over'; }
        ell(g, mx, my, Math.max(1.2, r * .3), Math.max(1.2, r * .3)); g.fillStyle = S.dark ? '#cfd3da' : '#9aa1ad'; g.fill();
        g.globalCompositeOperation = 'source-over';
      }
    }
    function sun(g, S) {
      const R0 = G.sun;
      if (S.dark) {
        const k = 1 + .04 * Math.sin(S.T * .7);
        const co = g.createRadialGradient(G.cx, G.cy, R0 * .6, G.cx, G.cy, R0 * 3.4 * k);
        co.addColorStop(0, 'rgba(255,224,150,.55)'); co.addColorStop(.35, 'rgba(255,170,70,.16)'); co.addColorStop(1, 'rgba(255,150,60,0)');
        g.fillStyle = co; g.fillRect(G.cx - R0 * 4, G.cy - R0 * 4, R0 * 8, R0 * 8);
        const core = g.createRadialGradient(G.cx - R0 * .2, G.cy - R0 * .2, R0 * .1, G.cx, G.cy, R0);
        core.addColorStop(0, '#fffdf0'); core.addColorStop(.6, '#ffd56b'); core.addColorStop(1, '#f59e0b');
        ell(g, G.cx, G.cy, R0, R0); g.fillStyle = core; g.fill();
      } else {
        g.strokeStyle = INK; g.globalAlpha = .55; g.lineWidth = 1.2;
        for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 + S.T * .04; g.beginPath(); g.moveTo(G.cx + Math.cos(a) * R0 * 1.3, G.cy + Math.sin(a) * R0 * 1.3); g.lineTo(G.cx + Math.cos(a) * R0 * (i % 2 ? 1.55 : 1.8), G.cy + Math.sin(a) * R0 * (i % 2 ? 1.55 : 1.8)); g.stroke(); }
        g.globalAlpha = 1;
        const core = g.createRadialGradient(G.cx - R0 * .2, G.cy - R0 * .2, R0 * .1, G.cx, G.cy, R0);
        core.addColorStop(0, '#ffe7a3'); core.addColorStop(1, '#f2a93b');
        ell(g, G.cx, G.cy, R0, R0); g.fillStyle = core; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke();
      }
    }
    // la comète : une courbe qui passe près du soleil ; la queue de poussière (large) et la queue d'ions (fine, bleue)
    function newComet(S) {
      const a = rnd(0, Math.PI * 2), D = Math.max(S.W, S.H) * .75, b = a + Math.PI + rnd(-.7, .7), side = Math.random() < .5 ? 1 : -1;
      const p0 = [G.cx + Math.cos(a) * D, G.cy + Math.sin(a) * D * .7], p2 = [G.cx + Math.cos(b) * D, G.cy + Math.sin(b) * D * .7];
      const mx = (p0[0] + p2[0]) / 2, my = (p0[1] + p2[1]) / 2, nx = -(p2[1] - p0[1]), ny = p2[0] - p0[0], nl = Math.hypot(nx, ny) || 1;
      const off = Math.min(S.W, S.H) * rnd(.18, .32) * side;
      comet = { p0, p1: [G.cx + (G.cx - mx) * .2 + nx / nl * off, G.cy + (G.cy - my) * .2 + ny / nl * off], p2, t: 0, dur: rnd(11, 15) };
    }
    // Queue (deadshot44474, 2026-11-05 : « the trail doesn't follow it ») : elle pointait droit à l'opposé du soleil, donc
    // devant la comète quand elle repartait. Maintenant la queue de poussière reprend le chemin parcouru (les positions
    // d'il y a un instant), à peine poussée à l'opposé du soleil, et la queue d'ions reste toujours derrière.
    const cometAt = (c, q) => { const w = 1 - q; return [w * w * c.p0[0] + 2 * w * q * c.p1[0] + q * q * c.p2[0], w * w * c.p0[1] + 2 * w * q * c.p1[1] + q * q * c.p2[1]]; };
    function drawComet(g, S) {
      const c = comet, q = c.t / c.dur, w = 1 - q;
      const [x, y] = cometAt(c, q);
      const dx = x - G.cx, dy = y - G.cy, d = Math.hypot(dx, dy) || 1, tx = dx / d, ty = dy / d;
      const near = clamp(1 - d / (Math.min(S.W, S.H) * .7), 0, 1), L = G.u * (9 + 22 * near), u = G.u;
      let vx = 2 * w * (c.p1[0] - c.p0[0]) + 2 * q * (c.p2[0] - c.p1[0]), vy = 2 * w * (c.p1[1] - c.p0[1]) + 2 * q * (c.p2[1] - c.p1[1]);
      const vl = Math.hypot(vx, vy) || 1; vx /= vl; vy /= vl;
      const back = (.09 + .07 * near) * (11 / c.dur); // longueur de la queue, en part du trajet (~1 à 1,8 s de chemin)
      // la traînée : un trait le long du chemin parcouru, épais et clair près de la tête, qui s'affine et s'efface (en
      // mélange normal : en « lighter », chaque jointure des segments brillait deux fois, on voyait des perles)
      g.lineCap = 'round';
      let px0 = x, py0 = y;
      for (let i = 1; i <= 24; i++) {
        const f = i / 24, [bx, by] = cometAt(c, Math.max(0, q - back * f)), push = L * f * f * .22, nx = bx + tx * push, ny = by + ty * push;
        g.strokeStyle = S.dark ? `rgba(255,240,205,${(.55 * (1 - f)).toFixed(3)})` : `rgba(59,74,107,${(.5 * (1 - f)).toFixed(3)})`;
        g.lineWidth = Math.max(.8, u * (1.1 - .9 * f)); g.beginPath(); g.moveTo(px0, py0); g.lineTo(nx, ny); g.stroke();
        px0 = nx; py0 = ny;
      }
      g.globalCompositeOperation = S.dark ? 'lighter' : 'source-over';
      for (let i = 1; i <= 16; i++) {
        const f = i / 16, [bx, by] = cometAt(c, Math.max(0, q - back * f)), push = L * f * f * .22;
        const ox = bx + tx * push, oy = by + ty * push, rad = u * (.4 + 2.6 * f);
        const gr = g.createRadialGradient(ox, oy, 0, ox, oy, rad), a = .2 * (1 - f) * (1 - f);
        gr.addColorStop(0, S.dark ? `rgba(255,244,214,${a.toFixed(3)})` : `rgba(59,74,107,${(a * .9).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,244,214,0)');
        g.fillStyle = gr; g.fillRect(ox - rad, oy - rad, rad * 2, rad * 2);
      }
      g.globalCompositeOperation = 'source-over';
      // queue d'ions : surtout derrière (−vitesse), un peu à l'opposé du soleil ; jamais devant
      let ix = -vx * .65 + tx * .35, iy = -vy * .65 + ty * .35; const il = Math.hypot(ix, iy) || 1; ix /= il; iy /= il;
      const ion = g.createLinearGradient(x, y, x + ix * L * .8, y + iy * L * .8);
      ion.addColorStop(0, S.dark ? 'rgba(147,197,253,.32)' : 'rgba(59,130,246,.25)'); ion.addColorStop(1, 'rgba(147,197,253,0)');
      g.strokeStyle = ion; g.lineWidth = Math.max(1, u * .18); g.beginPath(); g.moveTo(x, y); g.lineTo(x + ix * L * .8, y + iy * L * .8); g.stroke();
      const hg = g.createRadialGradient(x, y, 0, x, y, u * 1.6);
      hg.addColorStop(0, S.dark ? 'rgba(255,255,255,.95)' : 'rgba(59,74,107,.9)'); hg.addColorStop(.3, S.dark ? 'rgba(191,219,254,.45)' : 'rgba(59,130,246,.3)'); hg.addColorStop(1, 'rgba(191,219,254,0)');
      g.fillStyle = hg; g.fillRect(x - u * 1.6, y - u * 1.6, u * 3.2, u * 3.2);
    }
    const st = stage(layer, 'wss', {
      layout(S) {
        const portrait = S.H > S.W;
        // le soleil plus bas que les réglages du tirage, jamais sous du texte : derrière les cartes en paysage, entre deux
        // cartes en portrait
        G = { cx: S.W / 2, cy: S.H * (portrait ? .79 : .7), u: clamp(Math.min(S.W, S.H) / 100, 4.2, 11), e: clamp(S.H / S.W * .3, .3, .62) };
        G.sun = G.u * 3.4;
        // la première orbite passe toujours au-dessus et au-dessous du soleil et de ses rayons, jamais dessus (vue de biais,
        // son petit rayon est a0 × e)
        const a0 = Math.max(G.sun * 2.3, G.sun * 1.95 / G.e), a1 = Math.max(S.W * (portrait ? .62 : .45), a0 * 3.2);
        PL.forEach((p, i) => { p.a = a0 + (a1 - a0) * Math.pow(i / 7, 1.12); p.P = Math.min(420, 24 * Math.pow(p.a / a0, 1.5)); });
        // ceinture entre Mars (3) et Jupiter (4) ; Cérès au milieu ; Pluton un peu au-delà de Neptune, décalée
        G.b0 = PL[3].a + (PL[4].a - PL[3].a) * .28; G.b1 = PL[3].a + (PL[4].a - PL[3].a) * .66;
        CERES.a = (G.b0 + G.b1) / 2; CERES.P = 24 * Math.pow(CERES.a / a0, 1.5);
        for (const b of BELT) b.P = 24 * Math.pow((G.b0 + (G.b1 - G.b0) * b.f) / a0, 1.5);
        PLUTO.a = PL[7].a * 1.04; PLUTO.off = PLUTO.a * .2; PLUTO.P = 520;
      },
      paint(S, g) {
        starfield(g, S.W, S.H, Math.round(S.W * S.H / 2600), 31, S.dark ? '255,255,255' : '59,74,107', S.dark ? .75 : .3);
        // les orbites : un trait fin et lumineux (sombre), ou un pointillé à l'encre (clair)
        for (const p of PL) {
          if (S.dark) {
            ell(g, G.cx, G.cy, p.a, p.a * G.e); g.strokeStyle = 'rgba(147,197,253,.05)'; g.lineWidth = 5; g.stroke();
            ell(g, G.cx, G.cy, p.a, p.a * G.e); g.strokeStyle = 'rgba(165,205,255,.2)'; g.lineWidth = 1; g.stroke();
          } else {
            g.setLineDash([3, 5]); ell(g, G.cx, G.cy, p.a, p.a * G.e); g.strokeStyle = 'rgba(59,74,107,.38)'; g.lineWidth = 1; g.stroke(); g.setLineDash([]);
          }
        }
        // l'orbite de Pluton, plus discrète (pointillés fins dans les deux thèmes), et le voile de poussière de la ceinture
        g.save(); g.setLineDash([2, 6]); ell(g, G.cx + PLUTO.off * Math.cos(PLUTO.tilt), G.cy + PLUTO.off * Math.sin(PLUTO.tilt), PLUTO.a, PLUTO.a * G.e * 1.1, PLUTO.tilt);
        g.strokeStyle = S.dark ? 'rgba(200,190,230,.22)' : 'rgba(59,74,107,.3)'; g.lineWidth = 1; g.stroke(); g.restore();
        ell(g, G.cx, G.cy, (G.b0 + G.b1) / 2, (G.b0 + G.b1) / 2 * G.e); g.strokeStyle = S.dark ? 'rgba(214,204,186,.06)' : 'rgba(59,74,107,.07)'; g.lineWidth = Math.max(4, (G.b1 - G.b0) * .8 * G.e); g.stroke();
        if (S.dark) {
          const halo = g.createRadialGradient(G.cx, G.cy, 0, G.cx, G.cy, G.sun * 14);
          halo.addColorStop(0, 'rgba(255,190,100,.16)'); halo.addColorStop(1, 'rgba(255,190,100,0)');
          g.fillStyle = halo; g.fillRect(G.cx - G.sun * 14, G.cy - G.sun * 14, G.sun * 28, G.sun * 28);
        }
      },
      update(S, dt) {
        for (const p of PL) p.th += dt * Math.PI * 2 / p.P;
        for (const b of BELT) b.th += dt * Math.PI * 2 / b.P;
        CERES.th += dt * Math.PI * 2 / CERES.P; PLUTO.th += dt * Math.PI * 2 / PLUTO.P;
        if (!comet && S.T > nextComet) newComet(S);
        if (comet && (comet.t += dt) > comet.dur) { comet = null; nextComet = S.T + rnd(28, 50); }
      },
      draw(S, g) {
        if (S.dark) twinkle(g, tw, S.W, S.H, '255,255,255', .9, S.T);
        belt(g, S);
        const list = PL.map(p => ({ p, P: pos(p, p.th) })).concat([{ p: PLUTO, P: plutoPos(PLUTO.th) }, { p: CERES, P: pos(CERES, CERES.th), ceres: 1 }]).sort((a, b) => a.P.y - b.P.y);
        const body = o => (o.ceres ? ceres(g, S, o.P) : planet(g, S, o.p, o.P));
        for (const o of list) if (o.P.y < G.cy) body(o);
        sun(g, S);
        for (const o of list) if (o.P.y >= G.cy) body(o);
        if (comet) drawComet(g, S);
      },
      debug(S, what) { if (what === 'comet') { newComet(S); comet.t = comet.dur * .45; } return { T: S.T, comet: !!comet }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * ☄️ Meteor Shower (idée de Ggggssnoop, 2026-11-01), assorti au skin Meteor : un ciel de nuit au-dessus des collines et
   * d'une petite ville au loin. Des étoiles filantes passent de temps en temps, toutes venues du même point du ciel
   * (le radiant, hors de l'écran en haut à droite), comme une vraie pluie d'étoiles filantes. Un tirage Rare+ déclenche
   * une averse, plus fournie selon la rareté ; Mythic+ y ajoute un bolide (plus gros, verdâtre, qui laisse des
   * étincelles). Thème clair : l'heure bleue (le ciel d'avant l'aube), les traînées plus sombres pour rester visibles.
   * Les étoiles sont peintes au hasard sur le décor ; une trentaine scintillent.
   */
  SCENES.meteorshower = layer => {
    const R = Math.random;
    let G = {}, list = [], sparks = [], next = rnd(.5, 1.5), queue = [];
    const tw = twinklers(30, .7);
    function spawn(S, big) {
      let x = R() * S.W, y = R() * G.hz * .7;
      // moins souvent derrière le nombre (en haut au milieu)
      if (x > S.W * .3 && x < S.W * .7 && y < S.H * .42 && R() < .7) x = R() < .5 ? R() * S.W * .3 : S.W * (.7 + R() * .3);
      const dx = x - G.rx, dy = y - G.ry, d = Math.hypot(dx, dy) || 1;
      const v = G.diag * rnd(.5, .85) * (big ? .7 : 1), life = rnd(.45, .85) * (big ? 1.7 : 1);
      list.push({ x0: x - dx / d * v * life * .35, y0: y - dy / d * v * life * .35, dx: dx / d, dy: dy / d, v, life, len: G.diag * rnd(.06, .14) * (big ? 1.8 : 1), w: big ? 3.4 : rnd(.9, 1.7), big, t: 0 });
    }
    const st = stage(layer, 'wms', {
      layout(S) {
        const portrait = S.H > S.W;
        G = { hz: S.H * (portrait ? .85 : .84), rx: S.W * .85, ry: -S.H * .3, diag: Math.hypot(S.W, S.H), u: Math.min(S.W, S.H) / 100 };
      },
      paint(S, g) {
        const { hz, u } = G, W = S.W, H = S.H, r = seeded(23), sr = (a, b) => a + r() * (b - a);
        starfield(g, W, hz, Math.round(W * hz / 2200), 41, '255,255,255', S.dark ? .8 : .55);
        const far = S.dark ? '#0d1330' : '#6f7fb3', mid = S.dark ? '#090d22' : '#5a6aa0', near = S.dark ? '#05070f' : '#45538a';
        // la ville au loin : des toits sur la crête, des fenêtres allumées
        const hill = x => hz - u * (3 + 2.2 * Math.sin(x / W * 4 + 1.3) + .9 * Math.sin(x / W * 11));
        g.fillStyle = far; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, hill(x)); g.lineTo(W, H); g.fill();
        g.save(); g.translate(W * .66, hz); g.scale(W * .26, u * 13);
        const glow = g.createRadialGradient(0, 0, 0, 0, 0, 1); glow.addColorStop(0, S.dark ? 'rgba(251,146,60,.16)' : 'rgba(253,186,116,.3)'); glow.addColorStop(1, 'rgba(251,146,60,0)');
        g.fillStyle = glow; g.fillRect(-1, -1, 2, 2); g.restore();
        for (let x = W * .5; x < W * .82;) {
          const bw = u * sr(2, 4.5), bh = u * sr(1.8, 6), y = hill(x + bw / 2) + u * .8;
          g.fillStyle = far; g.fillRect(x, y - bh, bw, bh + u);
          for (let wy = y - bh + u * .7; wy < y - u * .3; wy += u * 1.1) for (let wx = x + u * .5; wx < x + bw - u * .5; wx += u * 1.1) if (r() < .45) { g.fillStyle = r() < .5 ? 'rgba(253,224,71,.75)' : 'rgba(254,215,170,.6)'; g.fillRect(wx, wy, u * .45, u * .5); }
          x += bw + u * sr(.2, 1.4);
        }
        // une colline plus proche avec des sapins, puis le premier plan
        const hill2 = x => hz + u * (1.4 + 1.6 * Math.sin(x / W * 3 + 4));
        g.fillStyle = mid; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, hill2(x)); g.lineTo(W, H); g.fill();
        for (let x = 0; x < W; x += u * sr(1.4, 3.2)) {
          if (x > W * .3 && x < W * .62 && r() < .8) continue;
          const y = hill2(x) + u * .5, h = u * sr(3, 6.5);
          g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + h * .28, y); g.lineTo(x - h * .28, y); g.closePath(); g.fill();
        }
        g.fillStyle = near; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, H - u * (3 + 2 * Math.sin(x / W * 2.2 + .5))); g.lineTo(W, H); g.fill();
      },
      update(S, dt) {
        if (S.T > next) { spawn(S, R() < .06); next = S.T + rnd(1, 3.2); }
        while (queue.length && queue[0].at <= S.T) spawn(S, queue.shift().big);
        for (let i = list.length - 1; i >= 0; i--) {
          const m = list[i]; m.t += dt;
          if (m.big && R() < .7) { const hx = m.x0 + m.dx * m.v * m.t, hy = m.y0 + m.dy * m.v * m.t; sparks.push({ x: hx, y: hy, vx: rnd(-20, 20) - m.dx * 40, vy: rnd(-20, 20) - m.dy * 40, t: 0 }); }
          if (m.t > m.life) list.splice(i, 1);
        }
        for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.t += dt; s.x += s.vx * dt; s.y += (s.vy += 40 * dt) * dt; if (s.t > .7) sparks.splice(i, 1); }
      },
      draw(S, g) {
        twinkle(g, tw, S.W, G.hz, '255,255,255', S.dark ? .95 : .7, S.T);
        g.lineCap = 'round';
        for (const m of list) {
          const q = m.t / m.life, b = Math.pow(Math.sin(Math.PI * q), .7), hx = m.x0 + m.dx * m.v * m.t, hy = m.y0 + m.dy * m.v * m.t;
          const L = m.len * Math.min(1, q / .35), tx = hx - m.dx * L, ty = hy - m.dy * L;
          const gr = g.createLinearGradient(hx, hy, tx, ty);
          const tail = S.dark ? (m.big ? '190,242,170' : '191,219,254') : (m.big ? '22,101,52' : '55,48,163');
          gr.addColorStop(0, S.dark ? `rgba(255,255,255,${b.toFixed(3)})` : `rgba(255,255,255,${b.toFixed(3)})`); gr.addColorStop(.15, `rgba(${tail},${(b * .7).toFixed(3)})`); gr.addColorStop(1, `rgba(${tail},0)`);
          if (m.big) { g.strokeStyle = `rgba(${tail},${(.22 * b).toFixed(3)})`; g.lineWidth = m.w * 3.2; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx - m.dx * L * .6, hy - m.dy * L * .6); g.stroke(); }
          g.strokeStyle = gr; g.lineWidth = m.w; g.beginPath(); g.moveTo(hx, hy); g.lineTo(tx, ty); g.stroke();
          const hr = m.w * (m.big ? 4.2 : 2.2), hg = g.createRadialGradient(hx, hy, 0, hx, hy, hr);
          hg.addColorStop(0, `rgba(255,255,255,${(b * .9).toFixed(3)})`); hg.addColorStop(1, `rgba(${tail},0)`);
          g.fillStyle = hg; g.fillRect(hx - hr, hy - hr, hr * 2, hr * 2);
        }
        for (const s of sparks) { g.fillStyle = S.dark ? `rgba(217,249,157,${(1 - s.t / .7).toFixed(3)})` : `rgba(22,101,52,${(.8 * (1 - s.t / .7)).toFixed(3)})`; g.fillRect(s.x - .8, s.y - .8, 1.6, 1.6); }
      },
      roll(S, tier, n, rank) {
        if (S.still || !(rank >= 3)) return;
        const count = rank >= 8 ? 26 : rank >= 7 ? 20 : rank >= 6 ? 15 : rank >= 5 ? 10 : rank >= 4 ? 7 : 3, bigs = rank >= 8 ? 2 : rank >= 6 ? 1 : 0, span = rank >= 6 ? 4 : 3;
        const add = Array.from({ length: count }, (_, i) => ({ at: S.T + .15 + span * Math.pow(i / count, .8) + rnd(0, .25), big: i < bigs * 3 && i % 3 === 1 }));
        queue = queue.concat(add).sort((a, b) => a.at - b.at);
      },
      debug(S, what) { if (what === 'still') { for (let i = 0; i < 3; i++) { spawn(S, i === 0); list[list.length - 1].t = list[list.length - 1].life * .45; } } return { T: S.T, n: list.length, q: queue.length }; },
    });
    // image fixe (mouvement réduit) : deux ou trois étoiles filantes figées, pour qu'on voie de quoi il s'agit
    if (st.S.still) { st._debug('still'); st.redraw(); }
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🎈 Party (idée de jia jun, 2026-11-01) : « une fête d'anniversaire, ou une fête ». Des guirlandes de fanions en haut,
   * des serpentins qui pendent et ondulent, des ballons qui montent doucement sur les côtés, des confettis qui tombent
   * lentement. Un bon tirage (Rare+) fait éclater un ballon : il gonfle un instant, puis éclate (un anneau, des
   * morceaux de caoutchouc et une poignée de confettis) ; Epic+ en éclate deux, Mythic+ plusieurs avec une pluie de
   * confettis, Divine+ tous. Le ballon revient d'en bas un peu plus tard.
   */
  SCENES.party = layer => {
    const R = Math.random, COLS = ['#ff6b8b', '#ffb547', '#4fd1a1', '#5aa9ff', '#b48cff', '#ff8fd1', '#ffd84d'];
    let G = {}, balloons = [], confetti = [], bits = [], rings = [], queue = [];
    const col = (c, S) => (S.dark ? mixHex(c, '#1d1233', .22) : c);
    const sideX = () => (R() < .5 ? rnd(.03, .25) : rnd(.75, .97));
    const newBalloon = (S, y) => ({ x: sideX(), y: y == null ? S.H + G.u * rnd(1, 4) : y, v: rnd(16, 30), ph: R() * 7, s: rnd(.82, 1.15), c: pick(COLS), popT: -1, gone: -1 });
    const newConf = (S, y) => ({ x: R() * S.W, y: y == null ? -10 : y, vx: rnd(-6, 6), vy: rnd(18, 38), rot: R() * 6, spin: rnd(-2.5, 2.5), w: rnd(5, 9), h: rnd(3, 4.5), c: pick(COLS), ph: R() * 7 });
    function pop(S, b) {
      b.gone = S.T;
      const s = b.s * G.u, x = b.x * S.W + Math.sin(S.T * .6 + b.ph) * G.u * .25, y = b.y;
      rings.push({ x, y, t: 0, r: s * .7, c: b.c });
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + rnd(-.3, .3), v = rnd(150, 280); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, rot: R() * 6, spin: rnd(-9, 9), w: s * .3, h: s * .15, c: b.c, t: 0, life: rnd(.6, .9), g: 700, shard: 1 }); }
      for (let i = 0; i < 24; i++) { const a = R() * Math.PI * 2, v = rnd(60, 200); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, rot: R() * 6, spin: rnd(-6, 6), w: rnd(5, 8), h: rnd(3, 4.5), c: pick(COLS), t: 0, life: rnd(2.2, 3.4), g: 160, drag: 1.6 }); }
    }
    function garland(S, g, ax, bx, y0, sag, phase) {
      const T = S.T, d = sag + Math.sin(T * .9 + phase) * 2, cxm = (ax + bx) / 2, P = t => [(1 - t) * (1 - t) * ax + 2 * t * (1 - t) * cxm + t * t * bx, y0 + 4 * d * t * (1 - t)];
      g.strokeStyle = S.dark ? 'rgba(255,240,250,.5)' : 'rgba(120,80,110,.55)'; g.lineWidth = 1.5;
      g.beginPath(); for (let i = 0; i <= 24; i++) { const [x, y] = P(i / 24); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      const n = Math.max(5, Math.round((bx - ax) / (G.u * .62)));
      for (let i = 1; i < n; i++) {
        const t = i / n, [x, y] = P(t), [x2, y2] = P(t + .01), a = Math.atan2(y2 - y, x2 - x) + Math.sin(T * 1.4 + i * .8 + phase) * .07;
        g.save(); g.translate(x, y); g.rotate(a);
        g.fillStyle = col(COLS[(i + Math.round(phase)) % COLS.length], S);
        g.beginPath(); g.moveTo(-G.u * .22, 0); g.lineTo(G.u * .22, 0); g.lineTo(0, G.u * .5); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(-G.u * .22, 0); g.lineTo(0, 0); g.lineTo(0, G.u * .5); g.closePath(); g.fill();
        g.restore();
      }
    }
    function streamer(S, g, x, y0, len, i) {
      const T = S.T, n = 36;
      g.lineCap = 'round';
      for (let j = 0; j < n; j++) {
        const t0 = j / n, t1 = (j + 1) / n, f = v => [x + Math.sin(v * 9 + T * 1.3 + i * 2) * G.u * .22 * (.3 + v), y0 + v * len];
        const [x0, ya] = f(t0), [x1, yb] = f(t1), tw = Math.abs(Math.cos(t0 * 9 + T * 1.3 + i * 2));
        g.strokeStyle = col(COLS[(i * 2 + 1) % COLS.length], S); g.globalAlpha = .55 + .45 * tw; g.lineWidth = 1 + 3.5 * tw;
        g.beginPath(); g.moveTo(x0, ya); g.lineTo(x1, yb); g.stroke();
      }
      g.globalAlpha = 1;
    }
    function balloon(S, g, b) {
      const T = S.T;
      let k = 1;
      if (b.popT >= 0 && b.gone < 0) k = 1 + .1 * Math.min(1, (T - b.popT) / .1);
      const s = b.s * G.u * k, x = b.x * S.W + Math.sin(T * .6 + b.ph) * G.u * .25, y = b.y, tilt = Math.sin(T * .6 + b.ph + .8) * .08;
      // en portrait, le texte du jeu prend toute la largeur : là-haut, le ballon s'efface presque
      g.globalAlpha = G.portrait ? clamp((y - S.H * .3) / (S.H * .14), .22, 1) : 1;
      // la ficelle
      g.strokeStyle = S.dark ? 'rgba(255,255,255,.35)' : 'rgba(90,70,90,.4)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y + s * .62); g.bezierCurveTo(x + Math.sin(T * 1.1 + b.ph) * s * .3, y + s * 1.3, x - Math.sin(T * 1.3 + b.ph) * s * .3, y + s * 1.9, x + Math.sin(T * .9 + b.ph) * s * .2, y + s * 2.6); g.stroke();
      const c = col(b.c, S);
      g.save(); g.translate(x, y); g.rotate(tilt);
      g.fillStyle = mixHex(b.c, '#000000', .25); g.beginPath(); g.moveTo(-s * .07, s * .63); g.lineTo(s * .07, s * .63); g.lineTo(0, s * .55); g.closePath(); g.fill();
      const gr = g.createRadialGradient(-s * .18, -s * .22, s * .05, 0, 0, s * .66);
      gr.addColorStop(0, mixHex(b.c, '#ffffff', S.dark ? .25 : .45)); gr.addColorStop(.55, c); gr.addColorStop(1, mixHex(b.c, '#000000', S.dark ? .45 : .25));
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, s * .58); g.bezierCurveTo(s * .62, s * .3, s * .58, -s * .62, 0, -s * .6); g.bezierCurveTo(-s * .58, -s * .62, -s * .62, s * .3, 0, s * .58); g.fill();
      g.fillStyle = `rgba(255,255,255,${S.dark ? .35 : .55})`; ell(g, -s * .2, -s * .28, s * .07, s * .15, .5); g.fill();
      g.restore();
    }
    const rgbOf = h => [16, 8, 0].map(k => (parseInt(h.slice(1), 16) >> k) & 255).join(',');
    const st = stage(layer, 'wpt', {
      // sombre : des lumières floues de fête, au hasard, sur le décor
      paint(S, g) {
        if (!S.dark) return;
        const r = seeded(51);
        for (let i = 0, n = Math.round(S.W * S.H / 26000); i < n; i++) {
          const x = r() * S.W, y = r() * S.H, rad = 8 + r() * 22, c = rgbOf(COLS[Math.floor(r() * COLS.length)]);
          const gr = g.createRadialGradient(x, y, 0, x, y, rad);
          gr.addColorStop(0, `rgba(${c},.16)`); gr.addColorStop(.55, `rgba(${c},.1)`); gr.addColorStop(1, `rgba(${c},0)`);
          g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
      },
      layout(S) {
        const portrait = S.H > S.W;
        // la guirlande juste sous la barre du site (sa hauteur change entre ordinateur et téléphone)
        const bar = doc.querySelector('.topbar'), hb = bar ? bar.getBoundingClientRect().bottom : 56;
        G = { u: clamp(Math.min(S.W, S.H) / 13, 32, 66), gy: clamp(hb + 8, 40, S.H * .2), portrait };
        const n = portrait ? 5 : 8;
        if (balloons.length !== n) balloons = Array.from({ length: n }, (_, i) => newBalloon(S, S.H * (i + R() * .6) / n));
        const m = Math.round(Math.min(46, S.W * S.H / 24000));
        if (confetti.length !== m) confetti = Array.from({ length: m }, () => newConf(S, R() * S.H));
      },
      update(S, dt) {
        const T = S.T;
        while (queue.length && queue[0].at <= T) { const b = queue.shift().b; if (b.gone < 0 && b.popT < 0) b.popT = T; }
        for (const b of balloons) {
          if (b.popT >= 0 && b.gone < 0 && T - b.popT > .1) pop(S, b);
          if (b.gone >= 0) { if (T - b.gone > 1.6) Object.assign(b, newBalloon(S)); continue; }
          b.y -= b.v * dt;
          if (b.y < -G.u * 3) Object.assign(b, newBalloon(S));
        }
        for (const c of confetti) { c.y += c.vy * dt; c.x += (c.vx + Math.sin(T * 1.1 + c.ph) * 10) * dt; c.rot += c.spin * dt; if (c.y > S.H + 10) Object.assign(c, newConf(S)); }
        for (let i = bits.length - 1; i >= 0; i--) {
          const b = bits[i]; b.t += dt;
          if (b.drag) { b.vx -= b.vx * b.drag * dt; b.vy -= b.vy * b.drag * dt; }
          b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.spin * dt;
          if (b.t > b.life) bits.splice(i, 1);
        }
        for (let i = rings.length - 1; i >= 0; i--) if ((rings[i].t += dt) > .35) rings.splice(i, 1);
      },
      draw(S, g) {
        const T = S.T, W = S.W;
        for (const c of confetti) {
          g.save(); g.translate(c.x, c.y); g.rotate(c.rot); g.scale(1, Math.cos(T * 3 + c.ph));
          g.fillStyle = col(c.c, S); g.globalAlpha = S.dark ? .7 : .8; g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); g.restore();
        }
        g.globalAlpha = 1;
        for (const b of balloons) if (b.gone < 0) balloon(S, g, b);
        g.globalAlpha = 1;
        for (const r of rings) {
          const q = r.t / .35;
          // l'anneau du « pop » : blanc la nuit, de la couleur du ballon sur le mur clair
          g.strokeStyle = S.dark ? '#ffffff' : r.c; g.globalAlpha = .9 * (1 - q); g.lineWidth = 2.5 * (1 - q) + .5;
          ell(g, r.x, r.y, r.r * (1 + q * 1.4), r.r * (1 + q * 1.4)); g.stroke();
          g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .2; g.moveTo(r.x + Math.cos(a) * r.r * (1.1 + q), r.y + Math.sin(a) * r.r * (1.1 + q)); g.lineTo(r.x + Math.cos(a) * r.r * (1.5 + q * 1.6), r.y + Math.sin(a) * r.r * (1.5 + q * 1.6)); } g.stroke();
        }
        g.globalAlpha = 1;
        for (const b of bits) {
          const a = b.shard ? 1 - b.t / b.life : Math.min(1, (b.life - b.t) / .6);
          g.save(); g.translate(b.x, b.y); g.rotate(b.rot); if (!b.shard) g.scale(1, Math.cos(T * 4 + b.rot)); g.globalAlpha = Math.max(0, a);
          g.fillStyle = col(b.c, S);
          if (b.shard) { g.beginPath(); g.moveTo(-b.w / 2, 0); g.quadraticCurveTo(0, -b.h * 1.4, b.w / 2, 0); g.quadraticCurveTo(0, -b.h * .4, -b.w / 2, 0); g.fill(); } else g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
          g.restore();
        }
        g.globalAlpha = 1;
        // les serpentins sur les côtés, puis les guirlandes de fanions par-dessus
        const len = S.H * (G.portrait ? .2 : .3);
        [.035, .13, .87, .965].forEach((f, i) => streamer(S, g, W * f, G.gy - 4, len * (i % 2 ? .75 : 1), i));
        garland(S, g, -W * .02, W * .5, G.gy - 6, S.H * .03, 0);
        garland(S, g, W * .5, W * 1.02, G.gy - 6, S.H * .03, 3);
      },
      roll(S, tier, n, rank) {
        if (S.still || !(rank >= 3)) return;
        const want = rank >= 8 ? 99 : rank >= 7 ? 4 : rank >= 6 ? 3 : rank >= 4 ? 2 : 1;
        const pool = balloons.filter(b => b.gone < 0 && b.popT < 0 && b.y > S.H * .14 && b.y < S.H * .9).sort(() => R() - .5).slice(0, want);
        pool.forEach((b, i) => queue.push({ b, at: S.T + .1 + i * .22 }));
        queue.sort((a, b) => a.at - b.at);
        if (rank >= 6) for (let i = 0; i < (rank >= 8 ? 80 : 50); i++) { const c = newConf(S, -10 - R() * S.H * .5); c.vy = rnd(70, 140); bits.push(Object.assign(c, { t: 0, life: 6, g: 0, drag: 0, vx: rnd(-20, 20) })); }
      },
      debug(S, what) { if (what === 'pop') { const b = balloons.find(b => b.gone < 0 && b.y > S.H * .2 && b.y < S.H * .85); if (b) b.popT = S.T; return !!b; } return { T: S.T, balloons: balloons.map(b => Math.round(b.y)) }; },
    });
    return st;
  };

  /* ===============================================================================================================
   * Fonds exclusifs de la route d'XP (Sacha, 2026-11-11) : ni en vente ni dans les caisses, ils se gagnent en jouant.
   *   nighthighway  Night Highway, au niveau 20 de la route d'XP
   *   seconddawn    Second Dawn, la récompense de la première Renaissance (prestige)
   * Tous deux réagissent à chaque tirage dans la couleur de sa rareté (la table --wr des fonds, css/style.css, comme
   * Fireworks Night), plus fort pour les raretés hautes. Au repos ils restent calmes : le texte du site passe avant.
   */
  const WR_RGB = { landwaste: '163,230,53', garbage: '168,162,158', trash: '200,168,124', common: '209,213,219', uncommon: '16,185,129', rare: '59,130,246', epic: '168,85,247', anomaly: '249,115,22', mythic: '244,63,94', celestial: '56,189,248', divine: '253,224,71', godlike: '251,191,36' };
  const TIER_N = { landwaste: -2, garbage: -1, trash: 0, common: 1, uncommon: 2, rare: 3, epic: 4, anomaly: 5, mythic: 6, celestial: 7, divine: 8, godlike: 9, infinite: 10 };
  const hslRGB = (h, s, l) => { h = ((h % 360) + 360) % 360; s /= 100; l /= 100; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return `${f(0)},${f(8)},${f(4)}`; };
  // la couleur d'une rareté (Infinite : l'arc-en-ciel, selon hue) ; thème clair : plus foncée, sinon invisible sur un ciel pâle
  const tierRGB = (tier, hue) => (tier === 'infinite' ? hslRGB(hue, 90, 62) : WR_RGB[tier] || WR_RGB.common);
  // (en gardant la teinte et la saturation : assombrir le jaune de Divine en multipliant le rendait olive)
  const wrTone = (rgb, D) => {
    if (D) return rgb;
    const [r, g, b] = rgb.split(',').map(x => x / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (d < .08) return [r, g, b].map(x => Math.round(x * 255 * .45)).join(','); // gris (Common) : plus foncé
    const s = d / (1 - Math.abs(2 * l - 1)), h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return hslRGB(h * 60, Math.max(70, s * 100), Math.min(l * 100, 46));
  };
  // force d'une réaction selon le rang (0 trash … 1 common … 6 mythic … 10 infinite)
  const PULSE_K = [0, .3, .38, .5, .62, .72, .85, .9, 1, 1, 1];
  // enveloppe d'une pulsation : un creux (anticipation, jusqu'à -1), l'éclat (jusqu'à 1), puis la retombée lente
  const pulseEnv = (t, dip, rise, decay) => (t < 0 ? 0 : t < dip ? -t / dip : t < dip + rise ? -1 + 2 * easeOut((t - dip) / rise) : Math.exp(-(t - dip - rise) / decay));
  const easeOutBack = t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const sprite = (w, h) => { const c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  // une copie d'une image teinte d'une couleur (seulement là où l'image est dessinée) ; paint(g, c) pose le style
  const tinted = (src, fill, op) => { const c = sprite(src.width, src.height), g = c.getContext('2d'); g.drawImage(src, 0, 0); g.globalCompositeOperation = op || 'source-in'; g.fillStyle = typeof fill === 'function' ? fill(g, c) : fill; g.fillRect(0, 0, c.width, c.height); return c; };
  // un halo rond (blanc, ou de la couleur donnée), peint une fois
  const halo = (rgb, n = 64) => { const c = sprite(n, n), g = c.getContext('2d'), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(.22, `rgba(${rgb},.55)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, n, n); return c; };
  const hash2 = (i, k) => ((Math.imul(i + 1, 2654435761) ^ Math.imul(k + 7, 40503)) >>> 0) % 1000 / 1000;

  /* ---------------------------------------------------------------------------------------------------------------
   * 🌃 Night Highway (route d'XP, niveau 20 ; Sacha, 2026-11-11) : une autoroute la nuit, vue depuis une colline, comme
   * une photo en pose longue. La route descend en perspective jusqu'à la ville sur l'horizon ; les phares (blancs, vers
   * nous) et les feux arrière (rouges, qui s'éloignent) laissent des traînées de lumière ; des lampadaires au sodium sur le
   * terre-plein. Les voitures suivent une vraie projection (profondeur z) : près de nous elles filent, au loin elles
   * rampent, c'est la parallaxe ; deux bancs de brume glissent dans le ciel à des vitesses différentes.
   * À chaque révélation, les fenêtres de la ville s'éteignent un instant (anticipation) puis s'allument dans la couleur
   * de la rareté (plus fort pour les raretés hautes) et retombent doucement. Mythic et mieux : une vague de lumière court
   * le long de l'autoroute jusqu'à l'horizon, allume chaque lampadaire au passage, et la ville éclate quand elle arrive
   * (deux vagues pour Divine et mieux, l'arc-en-ciel pour Infinite). Trash et pire : les lampadaires grésillent et
   * clignotent, la ville baisse (une coupure de courant). Thème clair : la même vue à l'heure bleue.
   */
  SCENES.nighthighway = layer => {
    const R = Math.random;
    let G = {}, cars = [], lamps = [], pulses = [], waves = [], flick = null, hue = 0, sirens = [], alarm = 0;
    const SODIUM = halo('255,176,92'), HEAD = halo('255,244,226'), TAIL = halo('255,52,52'), WHITE = halo('255,255,255');
    // Idée de deadshot44474 (2026-11-13) : « if you roll 911 in a number, ambulances, fire trucks or cop cars rush to the
    // city, and if you roll exactly 911 there will be multiple of each ». Un tirage qui contient 911 envoie trois véhicules
    // d'urgence (police, pompiers, ambulance) vers la ville, gyrophares allumés, sur les voies qui s'éloignent ; 911 tout
    // juste (le badge EMERGENCY_EXACT) envoie un convoi de neuf. Ils roulent deux fois plus vite que la circulation, et la
    // ville clignote rouge et bleu quand ils arrivent. Gyrophares : deux halos qui alternent à ~3 Hz (pas plus vite : le
    // fond reste derrière le jeu, et rien de stroboscopique).
    const RED = halo('255,40,48'), BLUE = halo('60,120,255'), AMBER = halo('255,170,40');
    const SIREN_LOOK = [[RED, BLUE], [RED, RED], [RED, WHITE]]; // police, pompiers, ambulance
    // la projection : la caméra est sur la colline, à la hauteur 1 ; un point du sol à la profondeur z et au décalage L
    // (en px à z = 1, depuis le milieu de la route) se voit en (X, Y) ; h : la hauteur au-dessus du sol
    const X = (L, z) => G.vx + (G.L0 + L) / z + G.bend * z;
    const Y = (z, h) => G.hz + G.F * (1 - (h || 0)) / z;
    const LANE_V = [2.5, 2.1, 1.7, 1.7, 2.1, 2.5];
    const newCar = (dir, z) => { const lane = (dir < 0 ? 0 : 3) + Math.floor(R() * 3); return { dir, lane, z, v: LANE_V[lane] * rnd(.85, 1.15), trail: rnd(3, 5), o: rnd(.18, .24) }; };
    // la ville : bâtiments, fenêtres, et le masque des fenêtres (pour les allumer d'une couleur) ; peints dans paint()
    function paintCity(S, g) {
      const { u, hz, k } = G, D = S.dark, W = S.W, r = seeded(41), sr = (a, b) => a + r() * (b - a);
      const x0 = G.portrait ? -W * .04 : Math.max(-W * .02, G.endX - W * .4), x1 = G.portrait ? W * 1.04 : Math.min(W * 1.02, G.endX + W * .4);
      const top = hz - u * 19;
      const mask = sprite((x1 - x0) * k, (hz - top) * k), mg = mask.getContext('2d');
      mg.scale(k, k); mg.translate(-x0, -top); mg.fillStyle = '#fff';
      G.city = { x0, x1, top, mask, wins: [], towers: [] };
      const cx = G.portrait ? W * .5 : G.endX, spread = G.portrait ? W * .26 : W * .13;
      for (const row of [0, 1]) {
        g.fillStyle = row ? (D ? '#070a1c' : '#585c86') : (D ? '#10153a' : '#7c7fa8');
        for (let x = x0; x < x1;) {
          const bw = u * sr(1.6, 4), tall = Math.exp(-Math.pow((x - cx) / spread, 2)), bh = u * (row ? sr(1.6, 4.5) + tall * sr(4, 12) : sr(3, 6) + tall * sr(5, 9));
          const y = hz - bh;
          g.fillRect(x, y, bw, bh + 1);
          if (tall > .5 && r() < .35) { g.fillRect(x + bw * .45, y - u * 2.2, Math.max(1, u * .14), u * 2.2); G.city.towers.push([x + bw * .45 + u * .07, y - u * 2.2]); }
          // les fenêtres : petites, allumées au hasard, chaudes (quelques-unes froides)
          const cw = u * .62, ch = u * .78, ww = Math.max(1, u * .26), wh = Math.max(1, u * .34);
          for (let wy = y + u * .5; wy < hz - u * .5; wy += ch) for (let wx = x + u * .35; wx < x + bw - u * .4; wx += cw) {
            if (r() > (row ? .36 : .22)) continue;
            const cool = r() < .18, a = (row ? .55 : .35) + r() * .4;
            g.fillStyle = cool ? (D ? `rgba(190,230,255,${a.toFixed(2)})` : `rgba(235,245,255,${a.toFixed(2)})`) : (D ? `rgba(255,212,140,${a.toFixed(2)})` : `rgba(255,236,190,${a.toFixed(2)})`);
            g.fillRect(wx, wy, ww, wh); mg.fillRect(wx, wy, ww, wh);
            if (row && G.city.wins.length < 22 && r() < .05) G.city.wins.push({ x: wx, y: wy, w: ww, h: wh, ph: r() * 9, sp: .05 + r() * .12, cool });
          }
          g.fillStyle = row ? (D ? '#070a1c' : '#585c86') : (D ? '#10153a' : '#7c7fa8');
          x += bw + u * sr(0, .5);
        }
      }
      G.city.towers = G.city.towers.sort((a, b) => a[1] - b[1]).slice(0, 4);
      // le masque assombri (l'anticipation : la ville retient son souffle) ; la teinte, elle, est faite à chaque tirage
      G.city.dark = tinted(mask, D ? '#080b20' : '#5f6390');
    }
    // la colline au premier plan (là où l'on est), une image : elle cache le bas de la route et les voitures dessous
    function paintHill(S) {
      const { u, k } = G, D = S.dark, W = S.W, H = S.H, r = seeded(53);
      const y0 = H - (H - G.hz) * .55, c = sprite(W * k, (H - y0) * k), g = c.getContext('2d');
      g.scale(k, k); g.translate(0, -y0);
      const crest = x => { const q = x / W; return H - (H - G.hz) * (G.portrait ? .1 + .3 * Math.pow(Math.max(0, q - .55) / .45, 1.6) : .12 + .34 * Math.pow(Math.max(0, q - .5) / .5, 1.5)) - u * .5 * Math.sin(x / u * .7); };
      g.fillStyle = D ? '#020308' : '#2b2e4c';
      g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, crest(x)); g.lineTo(W, H); g.closePath(); g.fill();
      // des herbes sur la crête, deux petits sapins et une clôture à droite
      g.strokeStyle = g.fillStyle; g.lineWidth = Math.max(1, u * .14);
      g.beginPath(); for (let x = 0; x < W; x += u * .45) { const y = crest(x) + 1, h = u * (.6 + r() * 1.2); g.moveTo(x, y); g.lineTo(x + u * (r() - .5) * .8, y - h); } g.stroke();
      for (const fx of [.82, .9]) { const x = W * fx, y = crest(x) + 2, h = u * (fx > .85 ? 7 : 5); g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + h * .28, y); g.lineTo(x - h * .28, y); g.closePath(); g.fill(); }
      g.lineWidth = Math.max(1, u * .2);
      g.beginPath(); for (let i = 0; i < 4; i++) { const x = W * (.6 + i * .045), y = crest(x) + 2; g.moveTo(x, y); g.lineTo(x, y - u * 1.8); } g.stroke();
      g.lineWidth = Math.max(.8, u * .08); g.beginPath(); for (const h of [1.5, .9]) { for (let i = 0; i < 4; i++) { const x = W * (.6 + i * .045), y = crest(x) + 2 - u * h; i ? g.lineTo(x, y) : g.moveTo(x, y); } } g.stroke();
      G.hill = { c, y0 };
    }
    // un banc de brume qui se répète sans couture (largeur W)
    function haze(S, n, rgb, a) {
      const W = S.W, hh = G.u * 16, c = sprite(W * .5, hh * .5), g = c.getContext('2d'), r = seeded(n * 7 + 3);
      g.scale(.5, .5);
      for (let i = 0; i < n; i++) {
        const x = r() * W, y = hh * (.4 + r() * .2), rx = G.u * (10 + r() * 16), ry = G.u * (2 + r() * 3);
        for (const dx of [-W, 0, W]) { if (x + dx + rx < 0 || x + dx - rx > W) continue; const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.save(); g.translate(x + dx, y); g.scale(1, ry / rx); g.fillStyle = gr; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore(); }
      }
      return { c, hh };
    }
    const st = stage(layer, 'wnh', {
      layout(S) {
        const portrait = S.H > S.W * 1.1, W = S.W, H = S.H, u = clamp(Math.min(W, H) / 100, 3.6, 11), hz = H * (portrait ? .76 : .66);
        G = { portrait, u, hz, k: Math.min(root.devicePixelRatio || 1, 1.5), F: (H - hz) * 1.3, vx: W * (portrait ? .44 : .62), L0: -W * (portrait ? .17 : .48), bend: W * (portrait ? .0011 : .0015), Wr: W * (portrait ? .48 : .26), z0: 1.25, zMax: 80 };
        G.lw = G.Wr * 2 / 6.5;
        // les voies : trois vers nous (phares), le terre-plein, trois qui s'éloignent (feux arrière)
        G.lanes = [0, 1, 2, 3.5, 4.5, 5.5].map(i => -G.Wr + G.lw * (i + .5));
        G.mid = -G.Wr + G.lw * 3.25;
        G.endX = X(0, G.zMax);
        // deadshot44474 (2026-11-13) : profondeur sous laquelle un point de la route (hauteur des phares) est sous le bas
        // de l'écran, marge comprise ; et la plus petite profondeur dessinée (au-delà, 1/z exploserait, et c'est hors champ).
        G.zOut = G.F * .98 / (H - hz + Math.max(12, u * 3)); G.zNear = G.zOut * .35;
        lamps = []; for (let z = 1.7; z < 48; z *= 1.2) lamps.push({ z });
        const n = portrait ? 11 : 16;
        if (cars.length !== n * 2) { cars = []; for (const dir of [-1, 1]) for (let i = 0; i < n; i++) cars.push(newCar(dir, G.z0 + (i + R()) / n * (G.zMax - G.z0))); }
        G.haze = [Object.assign(haze(S, 7, S.dark ? '150,140,200' : '255,255,255', S.dark ? .06 : .3), { y: hz - H * .4, v: 3 }), Object.assign(haze(S, 9, S.dark ? '190,140,170' : '255,236,240', S.dark ? .08 : .32), { y: hz - G.u * 15, v: 7.5 })];
        calmEl(layer, S, S.dark ? '4,6,18' : '224,222,240', S.dark ? .55 : .78);
      },
      paint(S, g) {
        const { u, hz } = G, W = S.W, H = S.H, D = S.dark, r = seeded(17);
        // le ciel (heure bleue en thème clair), la lueur orangée de la ville sur l'horizon
        const sky = g.createLinearGradient(0, 0, 0, hz);
        if (D) { sky.addColorStop(0, '#03050e'); sky.addColorStop(.55, '#0a1030'); sky.addColorStop(.86, '#1a1a42'); sky.addColorStop(1, '#3a2a4c'); } else { sky.addColorStop(0, '#b4b9de'); sky.addColorStop(.5, '#cfcde8'); sky.addColorStop(.85, '#ead5df'); sky.addColorStop(1, '#f2c7ae'); }
        g.fillStyle = sky; g.fillRect(0, 0, W, hz + 1);
        starfield(g, W, hz * .7, Math.round(W * hz / (D ? 3200 : 9000)), 31, '255,255,255', D ? .55 : .5);
        // un fin croissant de lune
        { const mx = W * (G.portrait ? .84 : .12), my = H * (G.portrait ? .06 : .13), mr = u * 2.2; g.fillStyle = D ? 'rgba(255,246,220,.85)' : 'rgba(255,255,255,.9)'; ell(g, mx, my, mr, mr); g.fill(); g.globalCompositeOperation = 'destination-out'; ell(g, mx + mr * .45, my - mr * .2, mr * .95, mr * .95); g.fill(); g.globalCompositeOperation = 'source-over'; }
        const glow = g.createRadialGradient(G.endX, hz, 0, G.endX, hz, W * .55);
        glow.addColorStop(0, D ? 'rgba(255,150,90,.28)' : 'rgba(255,190,140,.45)'); glow.addColorStop(1, 'rgba(255,150,90,0)');
        g.save(); g.translate(0, hz); g.scale(1, .45); g.translate(0, -hz); g.fillStyle = glow; g.fillRect(0, hz - W * .55, W, W * .55); g.restore();
        // des collines lointaines, puis la ville
        g.fillStyle = D ? '#0b0f28' : '#8f92b8';
        g.beginPath(); g.moveTo(0, hz + 1); for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, hz - u * (1.2 + 1.1 * Math.sin(x / W * 5 + 1) + .5 * Math.sin(x / W * 13))); g.lineTo(W, hz + 1); g.fill();
        paintCity(S, g);
        // la plaine sous l'horizon, quelques lumières de maisons
        const pl = g.createLinearGradient(0, hz, 0, H);
        pl.addColorStop(0, D ? '#0a0c1c' : '#7a7ca0'); pl.addColorStop(1, D ? '#040510' : '#4d5072');
        g.fillStyle = pl; g.fillRect(0, hz, W, H - hz);
        for (let i = 0; i < W / 9; i++) { const q = Math.pow(r(), 2.2), y = hz + 2 + q * (H - hz) * .5, x = r() * W; g.fillStyle = D ? `rgba(255,200,120,${(.5 - q * .3).toFixed(2)})` : `rgba(255,236,200,${(.7 - q * .3).toFixed(2)})`; g.fillRect(x, y, 1 + q * 1.5, 1 + q * 1.5); }
        // la route : un ruban d'asphalte de z0 à l'horizon (échantillonné en 1/z : régulier à l'écran)
        const N = 70, zs = Array.from({ length: N + 1 }, (_, i) => 1 / (1 / G.z0 - i / N * (1 / G.z0 - 1 / G.zMax)));
        const asph = g.createLinearGradient(0, hz, 0, H);
        asph.addColorStop(0, D ? '#1b1a30' : '#5c5e80'); asph.addColorStop(1, D ? '#0b0c17' : '#3d3f5c');
        g.fillStyle = asph; g.beginPath();
        zs.forEach((z, i) => (i ? g.lineTo(X(-G.Wr * 1.08, z), Y(z)) : g.moveTo(X(-G.Wr * 1.08, z), Y(z))));
        for (let i = N; i >= 0; i--) g.lineTo(X(G.Wr * 1.08, zs[i]), Y(zs[i]));
        g.closePath(); g.fill();
        const line = (L, a, wk, rgb) => { for (let i = 0; i < N; i++) { const z = zs[i], z2 = zs[i + 1]; g.strokeStyle = `rgba(${rgb},${(a * clamp(1.25 - z / 60, .25, 1)).toFixed(3)})`; g.lineWidth = Math.max(.5, G.lw * wk / z); g.beginPath(); g.moveTo(X(L, z), Y(z)); g.lineTo(X(L, z2), Y(z2)); g.stroke(); } };
        const paintW = D ? '235,235,245' : '245,245,250';
        line(-G.Wr, .5, .045, paintW); line(G.Wr, .5, .045, paintW);
        // le terre-plein : un muret de béton
        line(G.mid - G.lw * .12, .35, .05, D ? '150,150,175' : '200,200,215'); line(G.mid + G.lw * .12, .35, .05, D ? '150,150,175' : '200,200,215');
        // les pointillés des voies (au loin, ils se fondent en une ligne pâle)
        for (const L of [-G.Wr + G.lw, -G.Wr + G.lw * 2, -G.Wr + G.lw * 4.5, -G.Wr + G.lw * 5.5]) {
          for (let z = G.z0; z < 12; z += .9) { g.strokeStyle = `rgba(${paintW},.42)`; g.lineWidth = Math.max(.5, G.lw * .04 / z); g.beginPath(); g.moveTo(X(L, z), Y(z)); g.lineTo(X(L, z + .32), Y(z + .32)); g.stroke(); }
          line(L, .14, .03, paintW);
        }
        // la trace de la pose longue : chaque voie garde un voile de ses phares ou de ses feux
        g.globalCompositeOperation = D ? 'lighter' : 'source-over';
        G.lanes.forEach((L, i) => { line(L, D ? .07 : .08, .3, i < 3 ? '255,236,205' : '255,70,70'); line(L, D ? .22 : .2, .07, i < 3 ? '255,240,215' : '255,80,70'); });
        g.globalCompositeOperation = 'source-over';
        // les mâts des lampadaires (les lampes elles-mêmes sont dessinées à chaque image : elles clignotent, s'allument)
        g.strokeStyle = D ? 'rgba(70,72,100,.9)' : 'rgba(60,62,90,.75)';
        for (const l of lamps) {
          const z = l.z, xb = X(G.mid, z), yb = Y(z), yt = Y(z, .42), xa = X(G.mid - G.lw * .95, z), xc = X(G.mid + G.lw * .95, z);
          g.lineWidth = Math.max(.6, G.lw * .035 / z);
          g.beginPath(); g.moveTo(xb, yb); g.lineTo(xb, yt); g.moveTo(xa, Y(z, .41)); g.quadraticCurveTo(xb, yt - G.F * .02 / z, xc, Y(z, .41)); g.stroke();
          l.heads = [[xa, Y(z, .405)], [xc, Y(z, .405)]]; l.pools = [[X(G.mid - G.lw * 1.1, z), yb], [X(G.mid + G.lw * 1.1, z), yb]];
        }
        paintHill(S);
      },
      update(S, dt) {
        hue += dt * 110;
        for (const c of cars) {
          c.z += c.dir * c.v * dt;
          if (c.dir > 0 && c.z > G.zMax + 4) Object.assign(c, newCar(1, rnd(.6, 1.1)));
          // signalé par deadshot44474 (2026-11-13) : « the headlight just disappears on the bottom left ». La voiture qui
          // vient vers nous était retirée dès que ses phares passaient sous l'écran, et toute sa traînée (qui remonte
          // jusqu'au milieu de la route) s'effaçait d'un coup. Elle repart maintenant quand le bout de sa traînée est
          // sorti à son tour : la traînée glisse hors de l'écran, à toutes les tailles (G.zOut, voir layout).
          if (c.dir < 0 && c.z + c.trail < G.zOut) Object.assign(c, newCar(-1, G.zMax + rnd(0, 12)));
        }
        for (const v of sirens) { v.t += dt; if (v.t > 0) v.z += v.v * dt * (1 + v.z / 30); if (v.z > 34 && !v.hit) { v.hit = true; alarm = Math.max(alarm, 3.2); } }
        sirens = sirens.filter(v => v.z < G.zMax);
        alarm = Math.max(0, alarm - dt);
        for (const p of pulses) p.t += dt;
        pulses = pulses.filter(p => p.frozen || p.t < 4.5);
        for (const w of waves) {
          w.t += dt;
          if (w.t >= w.dur && !w.hit) { w.hit = true; if (w.city) pulses.push({ t: 0, k: w.k, mask: w.mask, rgb: w.rgb, inf: w.inf, dip: .02 }); }
        }
        waves = waves.filter(w => w.t < w.dur + .8);
        if (flick && (flick.t += dt) > flick.dur) flick = null;
      },
      draw(S, g) {
        const D = S.dark, T = S.T, { u, lw } = G, W = S.W, add = D ? 'lighter' : 'source-over';
        // 1. la brume (deux bancs, deux vitesses : la parallaxe du ciel)
        for (const h of G.haze) { const o = ((T * h.v) % W + W) % W; g.drawImage(h.c, -o, h.y, W, h.hh); g.drawImage(h.c, W - o, h.y, W, h.hh); }
        // 2. la ville : les fenêtres qui s'allument et s'éteignent, les feux rouges des tours
        const C = G.city;
        for (const w of C.wins) { const on = Math.sin(T * w.sp + w.ph) > -.2; if (!on) { g.fillStyle = D ? '#070a1c' : '#585c86'; g.fillRect(w.x, w.y, w.w, w.h); } }
        g.globalCompositeOperation = add;
        for (const [x, y] of C.towers) { const a = .35 + .65 * Math.max(0, Math.sin(T * 2.2 + x)); g.globalAlpha = a; g.drawImage(TAIL, x - u * .7, y - u * .7, u * 1.4, u * 1.4); }
        g.globalAlpha = 1;
        // la réaction : creux (la ville retient son souffle), puis les fenêtres et le ciel s'allument de la couleur
        let dip = flick ? .75 * Math.sin(Math.PI * Math.min(1, flick.t / flick.dur)) : 0;
        for (const p of pulses) {
          const e = p.frozen ? 1 : pulseEnv(p.t, p.dip == null ? .14 : p.dip, .22, 1.3);
          if (e < 0) { dip = Math.max(dip, -e * .8); continue; }
          const a = Math.min(1, e * p.k), rgb = p.inf ? hslRGB(hue, 90, D ? 62 : 45) : p.rgb;
          if (a < .01) continue;
          const gx = (C.x0 + C.x1) / 2, rx = (C.x1 - C.x0) * .6, gr = g.createRadialGradient(gx, G.hz, 0, gx, G.hz, rx);
          gr.addColorStop(0, `rgba(${rgb},${(a * (D ? .4 : .36)).toFixed(3)})`); gr.addColorStop(1, `rgba(${rgb},0)`);
          // la lueur du ciel au-dessus de la ville : c'est elle qui se voit quand les panneaux du site cachent la ville
          g.save(); g.translate(0, G.hz); g.scale(1, .75); g.translate(0, -G.hz); g.fillStyle = gr; g.fillRect(gx - rx, G.hz - rx, rx * 2, rx); g.restore();
          g.globalAlpha = Math.min(1, a * 1.2); g.drawImage(p.mask, C.x0, C.top, C.x1 - C.x0, G.hz - C.top);
          if (D) { g.globalAlpha = Math.min(1, a * .6); g.drawImage(p.mask, C.x0, C.top, C.x1 - C.x0, G.hz - C.top); } // deux fois en sombre : l'éclat sature
          g.globalAlpha = 1;
        }
        g.globalCompositeOperation = 'source-over';
        if (dip > .01) { g.globalAlpha = dip; g.drawImage(C.dark, C.x0, C.top, C.x1 - C.x0, G.hz - C.top); g.globalAlpha = 1; }
        // 3. les lampadaires : flaques orangées sur la route, lampes ; la vague les allume au passage, Trash les fait grésiller
        const zw = waves.map(w => (w.t < 0 ? 0 : 1 / (1 / G.z0 + (1 / G.zMax - 1 / G.z0) * ease(Math.min(1, w.t / w.dur)))));
        g.globalCompositeOperation = add;
        lamps.forEach((l, i) => {
          if (!l.heads) return;
          const I = flick ? (hash2(i, Math.floor(flick.t * 15)) < .6 * (1 - flick.t / flick.dur) ? .1 : 1) : 1, z = l.z, s = Math.max(1.2, lw * .26 / z), fade = clamp(1.3 - z / 40, .35, 1);
          g.globalAlpha = (D ? .3 : .3) * I * fade;
          for (const [x, y] of l.pools) g.drawImage(SODIUM, x - s * 3.4, y - s * .9, s * 6.8, s * 1.8);
          g.globalAlpha = (D ? .95 : .8) * I * fade;
          for (const [x, y] of l.heads) g.drawImage(SODIUM, x - s, y - s, s * 2, s * 2);
          // la vague : ce lampadaire a été dépassé, il brille de la couleur et s'éteint doucement derrière elle
          waves.forEach((w, j) => {
            if (!(zw[j] > z)) return;
            const f = Math.exp(-(Math.log(zw[j]) - Math.log(z)) * 1.8) * (w.t > w.dur ? Math.max(0, 1 - (w.t - w.dur) / .8) : 1);
            if (f < .02) return;
            g.globalAlpha = Math.min(1, f) * fade;
            const sp = w.inf ? WHITE : w.glow;
            for (const [x, y] of l.heads) g.drawImage(sp, x - s * 2, y - s * 2, s * 4, s * 4);
            for (const [x, y] of l.pools) g.drawImage(sp, x - s * 3.2, y - s, s * 6.4, s * 2);
          });
        });
        g.globalAlpha = 1;
        // 4. les voitures : une traînée de pose longue (plus pâle vers l'arrière), puis les deux feux
        g.lineCap = 'round';
        for (const c of cars) {
          const inc = c.dir < 0;
          // la voiture qui vient vers nous reste dessinée tant que sa traînée est à l'écran (deadshot44474, 2026-11-13) ;
          // ses phares, passés sous le bas de l'écran, ne sont plus suivis en dessous de G.zNear
          if (inc ? c.z + c.trail < G.zOut || c.z > G.zMax : c.z < G.z0 * .95 || c.z > G.zMax) continue;
          const L = G.lanes[c.lane], zt = inc ? Math.min(c.z + c.trail, G.zMax) : clamp(c.z - c.trail, G.z0 * .9, G.zMax), fade = clamp(1.25 - c.z / 60, .2, 1);
          const rgb = inc ? '255,240,215' : '255,60,60', offs = c.z < 9 ? [-lw * c.o, lw * c.o] : [0];
          for (const o of offs) for (let j = 0; j < 3; j++) {
            const za = Math.max(G.zNear, c.z + (zt - c.z) * j / 3), zb = Math.max(G.zNear, c.z + (zt - c.z) * (j + 1) / 3);
            if (zb - za < 1e-3) continue;
            g.strokeStyle = `rgba(${rgb},${(fade * [.95, .5, .2][j]).toFixed(3)})`; g.lineWidth = clamp(lw * .055 / za, .8, 4);
            g.beginPath(); g.moveTo(X(L + o, za), Y(za, .02)); g.lineTo(X(L + o, zb), Y(zb, .02)); g.stroke();
          }
          if (c.z < G.z0 * .95) continue; // phares déjà sous l'écran : il ne reste que la traînée
          const s = clamp(lw * (inc ? .3 : .22) / c.z, 1.4, 9);
          g.globalAlpha = fade;
          for (const o of offs) g.drawImage(inc ? HEAD : TAIL, X(L + o, c.z) - s, Y(c.z, .02) - s, s * 2, s * 2);
          g.globalAlpha = 1;
        }
        // 4b. les véhicules d'urgence (911, deadshot44474) : feux arrière, gyrophares qui alternent, un reflet sur la route
        for (const v of sirens) {
          if (v.t < 0 || v.z < G.z0 * .95) continue;
          const L = G.lanes[v.lane], fade = clamp(1.3 - v.z / 60, .25, 1), s = clamp(lw * .3 / v.z, 1.6, 11), on = Math.sin((T + v.ph) * Math.PI * 6) > 0;
          const [A, B] = SIREN_LOOK[v.kind], x = X(L, v.z), yb = Y(v.z, .02), yt = Y(v.z, v.kind === 1 ? .085 : .06), w = lw * .2 / v.z;
          // la lumière qui déborde autour du véhicule (c'est elle qui se lit de loin) et son reflet sur l'asphalte
          g.globalAlpha = fade * (D ? .5 : .4); g.drawImage(on ? A : B, x - s * 6, yt - s * 4, s * 12, s * 7);
          g.globalAlpha = fade * .6; g.drawImage(on ? A : B, x - s * 4, yb - s * .8, s * 8, s * 1.6);
          g.globalAlpha = fade;
          for (const o of [-1, 1]) g.drawImage(TAIL, x + o * w - s * .7, yb - s * .7, s * 1.4, s * 1.4);
          g.drawImage(on ? A : B, x - w - s * 2, yt - s * 2, s * 4, s * 4);
          g.drawImage(on ? B : A, x + w - s * 1.2, yt - s * 1.2, s * 2.4, s * 2.4);
          if (on) { g.globalAlpha = fade * .9; g.drawImage(WHITE, x - w - s * .8, yt - s * .8, s * 1.6, s * 1.6); }
          if (v.kind === 1) { g.globalAlpha = fade * .8; g.drawImage(AMBER, x - s * .6, yt - s * 1.6, s * 1.2, s * 1.2); }
          g.globalAlpha = 1;
        }
        // la ville prévenue : un halo rouge puis bleu au-dessus d'elle pendant que le convoi arrive
        if (alarm > 0) {
          const C2 = G.city, gx = (C2.x0 + C2.x1) / 2, rx = (C2.x1 - C2.x0) * .5, a = Math.min(1, alarm / .6) * (D ? .5 : .4);
          const gr = g.createRadialGradient(gx, G.hz, 0, gx, G.hz, rx), rgb = Math.sin(T * Math.PI * 3) > 0 ? '255,40,48' : '60,120,255';
          gr.addColorStop(0, `rgba(${rgb},${a.toFixed(3)})`); gr.addColorStop(1, `rgba(${rgb},0)`);
          g.save(); g.translate(0, G.hz); g.scale(1, .6); g.translate(0, -G.hz); g.fillStyle = gr; g.fillRect(gx - rx, G.hz - rx, rx * 2, rx); g.restore();
        }
        // 5. la vague de lumière (Mythic+) : une barre de la couleur en travers de la route, les lignes allumées derrière
        waves.forEach((w, j) => {
          if (w.t < 0) return;
          const z = zw[j], a = w.t > w.dur ? Math.max(0, 1 - (w.t - w.dur) / .5) : Math.min(1, w.t / .08), rgb = w.inf ? hslRGB(hue + j * 60, 90, D ? 62 : 45) : w.rgb;
          if (a < .01) return;
          for (const L of [-G.Wr, -G.Wr + lw, -G.Wr + lw * 2, G.mid - lw * .12, G.mid + lw * .12, -G.Wr + lw * 4.5, -G.Wr + lw * 5.5, G.Wr]) {
            const zb = Math.max(G.z0, z / 2.2);
            for (let i = 0; i < 6; i++) {
              const za = zb * Math.pow(z / zb, i / 6), z2 = zb * Math.pow(z / zb, (i + 1) / 6);
              g.strokeStyle = `rgba(${rgb},${(a * .85 * Math.pow((i + 1) / 6, 2)).toFixed(3)})`; g.lineWidth = Math.max(.7, lw * .07 / za);
              g.beginPath(); g.moveTo(X(L, za), Y(za)); g.lineTo(X(L, z2), Y(z2)); g.stroke();
            }
          }
          for (const [wk, al] of [[.6, .25], [.18, .9]]) { g.strokeStyle = `rgba(${rgb},${(a * al).toFixed(3)})`; g.lineWidth = Math.max(1, lw * wk / z); g.beginPath(); g.moveTo(X(-G.Wr, z), Y(z)); g.lineTo(X(G.Wr, z), Y(z)); g.stroke(); }
          { const r0 = Math.max(4, G.Wr * 1.3 / z); g.globalAlpha = a * .7; g.drawImage(w.inf ? WHITE : w.glow, X(0, z) - r0, Y(z) - r0 * .45, r0 * 2, r0 * .9); g.globalAlpha = 1; }
        });
        g.globalCompositeOperation = 'source-over';
        // 6. la colline par-dessus tout (elle cache le bas de la route)
        g.drawImage(G.hill.c, 0, G.hill.y0, W, S.H - G.hill.y0);
      },
      roll(S, tier, n, rank) {
        rank = rank == null ? 1 : rank;
        // 911 (deadshot44474) : trois véhicules, un de chaque ; 911 tout juste : un convoi de neuf (trois de chaque)
        if (!S.still && /911/.test(String(n))) {
          const many = Number(n) === 911;
          for (let i = 0; i < (many ? 9 : 3); i++) sirens.push({ t: -.5 - i * (many ? .32 : .55), z: rnd(.75, .9), v: rnd(4.2, 4.8), lane: 3 + (i % 3), kind: i % 3, ph: R() * 2 });
        }
        const D = S.dark, inf = tier === 'infinite', rgb = wrTone(tierRGB(tier, hue), D);
        const mask = () => tinted(G.city.mask, inf ? (g, c) => { const gr = g.createLinearGradient(0, 0, c.width, 0); for (let i = 0; i <= 6; i++) gr.addColorStop(i / 6, `rgb(${hslRGB(i * 60, 90, D ? 65 : 45)})`); return gr; } : `rgb(${rgb})`);
        // image fixe (mouvement réduit, mode performance) : la ville garde simplement la couleur du dernier tirage, sans animation
        if (S.still) { pulses = rank >= 1 ? [{ frozen: true, k: PULSE_K[Math.min(10, rank)] * .5, mask: mask(), rgb }] : []; return; }
        if (rank <= 0) { flick = { t: 0, dur: 1.9 }; return; }
        const k = PULSE_K[Math.min(10, rank)];
        if (rank >= 6) {
          const m = mask(), glow = halo(rgb);
          waves.push({ t: 0, dur: 1.6, rgb, inf, k, glow, mask: m, city: true });
          if (rank >= 8) waves.push({ t: -.45, dur: 1.6, rgb, inf, k, glow, mask: m, city: false });
        } else pulses.push({ t: 0, k, mask: mask(), rgb, inf });
      },
      stop() { const c = layer.querySelector(':scope > .wcalm'); if (c) c.remove(); },
      debug(S, what) {
        if (what in TIER_N) st.roll(what, 1, TIER_N[what]);
        if (what === '911' || what === 'n911') st.roll('rare', what === '911' ? 911 : 109113, 3); // film du convoi
        // 'cars' : les voitures qui viennent vers nous, avec le haut de leur traînée à l'écran (film de vérification)
        if (what === 'cars') return { H: S.H, W: S.W, zOut: G.zOut, inc: cars.map((c, i) => ({ i, z: c.z, tailY: Y(Math.min(c.z + c.trail, G.zMax), .02), tailX: X(G.lanes[c.lane], Math.min(c.z + c.trail, G.zMax)) })).filter((c, i) => cars[i].dir < 0) };
        return { cars: cars.length, pulses: pulses.length, waves: waves.length, flick: !!flick };
      },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🌅 Second Dawn (récompense de la première Renaissance ; Sacha, 2026-11-11) : une aube dorée au-dessus d'une mer de
   * nuages calme. Le soleil se lève au milieu, derrière les nuages ; trois couches de nuages glissent lentement (la plus
   * proche plus vite : la parallaxe), bordées d'or du côté du soleil ; des rayons doux partent du soleil et respirent ;
   * des plumes de lumière tombent en se balançant comme des feuilles. Précieux mais calme.
   * À chaque révélation, les rayons pâlissent un instant puis s'éclairent de la couleur de la rareté (plus fort pour les
   * raretés hautes) et le soleil aussi. Mythic et mieux : une paire d'ailes lumineuses se déploie un moment dans le ciel
   * (une lueur se rassemble, les ailes s'ouvrent avec un léger dépassement, battent une fois, puis se défont en plumes
   * qui tombent). Trash et pire : un petit nuage passe devant le soleil. Sombre : l'aube encore étoilée ; clair : le matin.
   */
  SCENES.seconddawn = layer => {
    const R = Math.random;
    let G = {}, feathers = [], loose = [], pulses = [], wings = [], shade = null, hue = 0, els = [];
    const GOLD = halo('255,214,140'), WHITE = halo('255,255,255');
    // le petit nuage de Trash (une volute sombre, peinte une fois)
    const PUFF = (() => { const c = sprite(128, 64), g = c.getContext('2d'); for (const [x, y, r] of [[40, 36, 22], [64, 30, 26], [88, 36, 20], [64, 42, 24]]) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(60,40,80,.9)'); gr.addColorStop(1, 'rgba(60,40,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 64); } return c; })();
    // une plume : un rachis courbe et deux vanes, une lueur douce autour (peinte une fois)
    function feather(n, seed, D) {
      const c = sprite(n * .5, n), g = c.getContext('2d'), r = seeded(seed), w = n * .5, bend = (r() - .5) * .25;
      g.translate(w / 2, n * .06);
      const at = q => [Math.sin(q * 2.2) * bend * n * .3, q * n * .86];
      g.shadowColor = D ? 'rgba(255,214,140,.9)' : 'rgba(217,130,30,.8)'; g.shadowBlur = n * .08;
      for (const side of [-1, 1]) {
        g.beginPath();
        for (let i = 0; i <= 20; i++) { const q = .06 + i / 20 * .9, [x, y] = at(q), wd = w * .34 * Math.sin(Math.PI * Math.min(1, q * 1.15)) * (side < 0 ? 1 : .8); i ? g.lineTo(x + side * wd, y + n * .05) : g.moveTo(x, y); }
        for (let i = 20; i >= 0; i--) { const q = .06 + i / 20 * .9, [x, y] = at(q); g.lineTo(x, y); }
        g.closePath();
        const gr = g.createLinearGradient(0, 0, 0, n);
        gr.addColorStop(0, D ? 'rgba(255,250,235,.95)' : 'rgba(255,255,255,1)'); gr.addColorStop(1, D ? 'rgba(255,214,150,.4)' : 'rgba(255,200,120,.8)');
        g.fillStyle = gr; g.fill();
      }
      g.shadowBlur = 0;
      // des encoches dans la vane (une vraie plume n'est pas un aplat), et le rachis
      g.globalCompositeOperation = 'destination-out'; g.lineWidth = Math.max(.6, n * .012);
      for (let i = 0; i < 4; i++) { const q = .3 + r() * .55, [x, y] = at(q), s = r() < .5 ? -1 : 1; g.beginPath(); g.moveTo(x + s * w * .05, y); g.lineTo(x + s * w * .4, y + n * .07); g.stroke(); }
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = D ? 'rgba(255,240,200,.95)' : 'rgba(190,110,20,.8)'; g.lineWidth = Math.max(.8, n * .018);
      g.beginPath(); for (let i = 0; i <= 12; i++) { const [x, y] = at(i / 12); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      return c;
    }
    // une aile (la droite ; la gauche est son miroir) : des rémiges le long du bord d'attaque, des couvertures par-dessus
    function wing(L, D) {
      const k = G.k, c = sprite(1.3 * L * k, .9 * L * k), g = c.getContext('2d');
      g.scale(k, k); g.translate(.06 * L, .56 * L);
      const edge = q => { const a = 1 - q; return [2 * a * q * .16 * L + q * q * .72 * L, 2 * a * q * -.5 * L + q * q * -.46 * L]; };
      const plume = (x, y, ang, len, wd, a0, a1) => {
        g.save(); g.translate(x, y); g.rotate(ang);
        g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * .45, wd, len, 0); g.quadraticCurveTo(len * .45, -wd, 0, 0); g.closePath();
        const gr = g.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, `rgba(255,252,240,${a0})`); gr.addColorStop(1, `rgba(255,226,170,${a1})`);
        g.fillStyle = gr; g.fill();
        g.strokeStyle = `rgba(255,255,255,${a0 * .6})`; g.lineWidth = Math.max(.6, L * .004); g.beginPath(); g.moveTo(0, 0); g.lineTo(len * .92, 0); g.stroke();
        g.restore();
      };
      g.shadowColor = D ? 'rgba(255,220,150,.8)' : 'rgba(255,190,90,.7)'; g.shadowBlur = L * .03;
      for (let i = 0; i < 20; i++) { const q = .06 + i / 19 * .94, [x, y] = edge(q); plume(x, y, 1.3 - 1.36 * q, L * (.26 + .22 * Math.pow(q, 1.2)), L * (.028 + .012 * q), .7, .12); }
      for (let i = 0; i < 14; i++) { const q = .04 + i / 13 * .86, [x, y] = edge(q); plume(x, y, 1.15 - 1.2 * q, L * (.12 + .08 * q), L * .03, .85, .3); }
      g.shadowBlur = 0;
      // le bord d'attaque : un trait de lumière qui s'affine vers l'épaule (un trait plein y faisait un arc dur)
      g.lineCap = 'round';
      for (let i = 4; i < 24; i++) { const q = i / 24, [x0, y0] = edge(q), [x1, y1] = edge((i + 1) / 24); g.strokeStyle = `rgba(255,255,255,${(.15 + .6 * q).toFixed(2)})`; g.lineWidth = Math.max(.8, L * .01 * q); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      return c;
    }
    // un calque posé dans #wallpaper entre le décor et le canevas du dessus : il bouge par transform / opacity (le
    // navigateur le compose sans le redessiner ; repeindre ces grandes images à chaque image coûtait ~20 ms)
    const fgOf = () => layer.querySelector(':scope > .wsd-fg');
    function put(c, cls, css) { c.className = cls; c.style.cssText = 'position:absolute;pointer-events:none;will-change:transform,opacity;' + css; layer.insertBefore(c, fgOf()); els.push(c); return c; }
    // des rayons doux qui partent du soleil vers le haut, en blanc, à très basse définition (le flou est gratuit)
    function raysW(S) {
      const { sun } = G, Rr = Math.hypot(Math.max(sun.x, S.W - sun.x), sun.y) * 1.05, sc = .2, c = sprite(2 * Rr * sc, Rr * 1.1 * sc), g = c.getContext('2d'), r = seeded(7);
      g.scale(sc, sc); g.translate(Rr, Rr);
      const n = 9;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI + (i + .5) / n * Math.PI + (r() - .5) * .22, wd = .045 + r() * .06, a0 = .45 + r() * .55;
        for (const f of [1, .6, .3]) {
          const gr = g.createRadialGradient(0, 0, sun.r * .6, 0, 0, Rr);
          gr.addColorStop(0, `rgba(255,255,255,${(a0 * .2).toFixed(3)})`); gr.addColorStop(.2, `rgba(255,255,255,${(a0 * .12).toFixed(3)})`); gr.addColorStop(.55, `rgba(255,255,255,${(a0 * .035).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, Rr, a - wd * f, a + wd * f); g.closePath(); g.fill();
        }
      }
      return { c, Rr };
    }
    // une couche de la mer de nuages, deux fois la largeur de l'écran (elle glisse puis revient sans couture) : de grands
    // dômes portant de petites bosses sur une base qui ondule, un liseré doré sur le bord (seulement le bord, plus fort
    // près du soleil), plus sombre en bas
    function clouds(S, i) {
      const { u, hz } = G, D = S.dark, W = Math.ceil(S.W), H = S.H, r = seeded(91 + i * 13);
      const pr = u * [3.2, 4.6, 6.6][i] * (G.portrait ? .8 : 1), line = [hz + u * .3, hz + (H - hz) * .3, hz + (H - hz) * .62][i], top = line - pr * 2.8, hh = Math.ceil(H - top + 2);
      const base = x => pr * 2.8 + pr * .35 * Math.sin(x / W * Math.PI * 6 + i) + pr * .2 * Math.sin(x / W * Math.PI * 14 + i * 2);
      const bumps = [];
      for (let x = 0; x < W; x += pr * (.85 + r() * .5)) {
        const big = [x, base(x) - pr * (.15 + r() * .45), pr * (.75 + r() * .55)];
        bumps.push(big);
        for (let j = 0, m = 1 + Math.floor(r() * 3); j < m; j++) bumps.push([x + big[2] * (r() - .5) * 1.1, big[1] - big[2] * (.45 + r() * .3), big[2] * (.3 + r() * .25)]);
      }
      // signalé par EnderCat (2026-12-01, « weird texture glitches ») : de fins traits verticaux là où les deux copies de
      // la couche se touchent. Le bord ne finissait pas en base(W) (pas de 8 px : un coin manquant à droite, le ciel
      // passait), et le liseré à un tiers de la définition s'estompait sur ses deux bords une fois agrandi. Le bord se
      // ferme maintenant en base(x1), et le liseré est peint plus large que l'écran (base et bosses se répètent tous les W).
      const shape = (g, dy, x0 = 0, x1 = W) => {
        g.beginPath(); g.moveTo(x0, hh + dy); for (let x = x0; x < x1; x += 8) g.lineTo(x, base(x) + dy); g.lineTo(x1, base(x1) + dy); g.lineTo(x1, hh + dy); g.closePath();
        for (const [x, y, rr] of bumps) for (const dx of [-W, 0, W]) { if (x + dx + rr < x0 || x + dx - rr > x1) continue; g.moveTo(x + dx + rr, y + dy); g.arc(x + dx, y + dy, rr, 0, Math.PI * 2); }
      };
      const one = sprite(W, hh), g = one.getContext('2d');
      const col = D ? [['#f6cf98', '#a8708c', '#4a3466'], ['#de9c80', '#6c4878', '#2e2550'], ['#b07a8a', '#45325f', '#1c1736']][i] : [['#fff6e4', '#f9d8bc', '#f2c4ab'], ['#fffaf0', '#f7d2bb', '#ecbaa8'], ['#ffffff', '#f6dacb', '#e8bfb3']][i];
      const gr = g.createLinearGradient(0, pr * .5, 0, hh); gr.addColorStop(0, col[0]); gr.addColorStop(.3, col[1]); gr.addColorStop(1, col[2]);
      g.fillStyle = gr; shape(g, 0); g.fill();
      // le liseré : la forme moins elle-même décalée vers le bas = une bande le long du bord du haut
      // (à un tiers de la définition : agrandi, il devient une lueur douce et non un trait de bande dessinée)
      const pad = 12, rim = sprite((W + 2 * pad) / 3, hh / 3), rg = rim.getContext('2d');
      rg.scale(1 / 3, 1 / 3); rg.translate(pad, 0);
      rg.fillStyle = D ? 'rgb(255,226,170)' : '#fff'; shape(rg, 0, -pad, W + pad); rg.fill();
      rg.globalCompositeOperation = 'destination-out'; shape(rg, pr * .28, -pad, W + pad); rg.fill();
      rg.globalCompositeOperation = 'destination-in';
      const hg = rg.createLinearGradient(0, 0, W, 0), near = x => Math.exp(-Math.pow((x - G.sun.x) / (S.W * .3), 2));
      for (let q = 0; q <= 10; q++) hg.addColorStop(q / 10, `rgba(0,0,0,${((D ? .25 : .5) + (D ? .65 : .45) * near(q / 10 * W)) * (1 - i * .3)})`);
      rg.fillStyle = hg; rg.fillRect(-pad, 0, W + 2 * pad, hh);
      g.drawImage(rim, pad / 3, 0, W / 3, hh / 3, 0, 0, W, hh);
      // la lueur chaude près du soleil, posée seulement sur le nuage
      g.globalCompositeOperation = 'source-atop';
      const sg = g.createRadialGradient(G.sun.x, G.sun.y - top, 0, G.sun.x, G.sun.y - top, S.W * .4);
      sg.addColorStop(0, D ? 'rgba(255,200,120,.5)' : 'rgba(255,230,170,.55)'); sg.addColorStop(1, 'rgba(255,200,120,0)');
      g.fillStyle = sg; g.fillRect(0, 0, W, hh);
      // l'élément : la couche deux fois, côte à côte
      const c = sprite(W * 2, hh), cg = c.getContext('2d'); cg.drawImage(one, 0, 0); cg.drawImage(one, W, 0);
      return { c, top, hh, W, v: [2.2, 4.5, 8][i] };
    }
    const newFeather = (S, y) => { const s = G.u * rnd(4.2, 6.6) * (G.portrait ? .85 : 1); return { x0: rnd(0, S.W), y: y == null ? -s * 2 : y, ph: rnd(0, 7), w: rnd(.6, 1), A: G.u * rnd(2, 5), v: rnd(9, 16) * (G.u / 6), s, r0: rnd(-.5, .5), sp: Math.floor(R() * 3), a: rnd(.55, 1) }; };
    // la teinte des rayons d'un tirage (le calque .wsd-tint) ; Infinite la repeint tous les 30° de l'arc-en-ciel
    function paintTint(rgb) { const g = G.tint.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(G.rays.c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = `rgb(${rgb})`; g.fillRect(0, 0, G.tint.width, G.tint.height); g.globalCompositeOperation = 'source-over'; G.tintRGB = rgb; }
    const st = stage(layer, 'wsd', {
      layout(S) {
        const portrait = S.H > S.W * 1.1, W = S.W, H = S.H, u = clamp(Math.min(W, H) / 100, 3.6, 11), hz = H * (portrait ? .85 : .72), D = S.dark;
        G = { portrait, u, hz, k: Math.min(root.devicePixelRatio || 1, 1.5), sun: { x: W * .5, y: hz + u * .6, r: u * (portrait ? 6 : 5.5) } };
        G.wing = { x: W * .5, y: portrait ? H * .58 : H * .5, L: portrait ? W * .47 : Math.min(W * .36, H * .66) };
        for (const e of els) e.remove();
        els = [];
        // les rayons : deux éventails (le second en miroir), et le calque de la teinte d'un tirage
        G.rays = raysW(S);
        const { Rr } = G.rays, box = `left:${(G.sun.x - Rr).toFixed(0)}px;top:${(G.sun.y - Rr).toFixed(0)}px;width:${(2 * Rr).toFixed(0)}px;height:${(1.1 * Rr).toFixed(0)}px;transform-origin:50% ${(100 / 1.1).toFixed(2)}%;`;
        const base = tinted(G.rays.c, D ? 'rgb(255,214,150)' : 'rgb(255,252,240)');
        G.fanA = put(base, 'wsd-rays', box); G.fanB = put(tinted(G.rays.c, D ? 'rgb(255,200,160)' : 'rgb(255,246,225)'), 'wsd-rays', box);
        G.tint = put(sprite(G.rays.c.width, G.rays.c.height), 'wsd-rays', box + 'opacity:0;'); G.tintRGB = null;
        G.clouds = [0, 1, 2].map(i => { const c = clouds(S, i); c.el = put(c.c, 'wsd-cloud', `left:0;top:${c.top.toFixed(1)}px;width:${c.W * 2}px;height:${c.hh}px;`); return c; });
        G.fsp = [0, 1, 2].map(i => feather(Math.round(u * 6.6 * G.k * 1.5), 5 + i * 11, D));
        G.wingSpr = wing(G.wing.L, D);
        G.twk = D ? twinklers(16, .38) : [];
        const n = Math.round(clamp(W * H / 75000, 7, 15));
        if (feathers.length !== n) feathers = Array.from({ length: n }, () => newFeather(S, rnd(-.05, .7) * H));
        pulses = pulses.filter(p => !p.frozen);
        calmEl(layer, S, D ? '14,10,34' : '253,242,226', D ? .5 : .72);
      },
      paint(S, g) {
        const { u, hz, sun } = G, W = S.W, H = S.H, D = S.dark;
        const sky = g.createLinearGradient(0, 0, 0, hz + u * 4);
        if (D) { sky.addColorStop(0, '#0a0922'); sky.addColorStop(.4, '#1c1640'); sky.addColorStop(.7, '#3d2552'); sky.addColorStop(.86, '#7e4459'); sky.addColorStop(.95, '#d98856'); sky.addColorStop(1, '#ffd08a'); } else { sky.addColorStop(0, '#fdf6ea'); sky.addColorStop(.45, '#fde9d0'); sky.addColorStop(.82, '#fcd6aa'); sky.addColorStop(1, '#ffd98e'); }
        g.fillStyle = sky; g.fillRect(0, 0, W, H);
        if (D) starfield(g, W, hz * .5, Math.round(W * hz / 6000), 59, '255,250,235', .45);
        // le soleil : un grand halo, le disque blanc-doré (le bas est caché par les nuages)
        const hg = g.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, Math.max(W, H) * .5);
        hg.addColorStop(0, D ? 'rgba(255,214,140,.5)' : 'rgba(255,214,130,.55)'); hg.addColorStop(.25, D ? 'rgba(255,170,100,.14)' : 'rgba(255,200,120,.22)'); hg.addColorStop(1, 'rgba(255,170,100,0)');
        g.fillStyle = hg; g.fillRect(0, 0, W, H);
        const dg = g.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sun.r);
        dg.addColorStop(0, '#fffdf4'); dg.addColorStop(.8, '#fff3c8'); dg.addColorStop(1, D ? 'rgba(255,220,150,.9)' : 'rgba(255,226,160,.95)');
        g.fillStyle = dg; ell(g, sun.x, sun.y, sun.r, sun.r); g.fill();
      },
      update(S, dt) {
        hue += dt * 110;
        for (const f of feathers) { f.ph += dt * f.w; f.y += dt * f.v * (.55 + .7 * Math.abs(Math.cos(f.ph))); if (f.y > G.hz + G.u * 2) Object.assign(f, newFeather(S)); }
        for (const f of loose) { f.t += dt; f.ph += dt * f.w; f.vx *= Math.pow(.25, dt); f.x0 += f.vx * dt; f.y += dt * (f.v * Math.min(1, f.t / 1.2) + f.vy * Math.max(0, 1 - f.t)); }
        loose = loose.filter(f => f.t < f.life && f.y < G.hz + G.u * 2);
        for (const p of pulses) p.t += dt;
        pulses = pulses.filter(p => p.frozen || p.t < 5);
        for (const w of wings) {
          w.t += dt;
          // le relâchement : les ailes se défont en plumes qui tombent (la suite du mouvement)
          if (w.t > 2.15 && !w.shed) {
            w.shed = true;
            const { x, y, L } = G.wing;
            for (let i = 0; i < 16; i++) { const side = i % 2 ? 1 : -1, q = rnd(.15, 1), f = newFeather(S, y - L * .42 * q + rnd(-.05, .15) * L); f.x0 = x + side * L * (.1 + .9 * q); f.vx = side * rnd(5, 25); f.vy = rnd(-8, 4); f.t = 0; f.life = rnd(4, 6); f.a = 1; f.glow = w.glow; loose.push(f); }
          }
        }
        wings = wings.filter(w => w.t < 3.4);
        if (shade && (shade.t += dt) > shade.dur) shade = null;
      },
      draw(S, g) {
        const D = S.dark, T = S.T, W = S.W, { sun, u } = G, add = D ? 'lighter' : 'source-over';
        // l'humeur des rayons : le creux de l'anticipation, l'éclat du tirage, le nuage de Trash
        let dip = 0, lit = 0, top = null;
        for (const p of pulses) { const e = p.frozen ? 1 : pulseEnv(p.t, .16, .3, 1.6); if (e < 0) dip = Math.max(dip, -e); else if (e * p.k > lit) { lit = e * p.k; top = p; } }
        const sh = shade ? Math.sin(Math.PI * Math.min(1, shade.t / shade.dur)) : 0;
        const base = (1 - .45 * dip) * (1 - .6 * sh);
        // les calques (rayons, nuages) : seulement transform et opacity
        const sw = Math.sin(T * .05) * .035;
        G.fanA.style.transform = `rotate(${sw.toFixed(4)}rad)`; G.fanA.style.opacity = ((D ? .75 : .9) * base * (.8 + .2 * Math.sin(T * .31))).toFixed(3);
        G.fanB.style.transform = `rotate(${(-sw * 1.4 + .04).toFixed(4)}rad) scaleX(-1)`; G.fanB.style.opacity = ((D ? .5 : .6) * base * (.8 + .2 * Math.sin(T * .23 + 2))).toFixed(3);
        if (top) { const rgb = top.inf ? wrTone(hslRGB(Math.round(hue / 30) * 30, 90, 62), D) : top.rgb; if (rgb !== G.tintRGB) paintTint(rgb); }
        G.tint.style.transform = G.fanA.style.transform; G.tint.style.opacity = Math.min(1, lit * (D ? 1.2 : 1)).toFixed(3);
        for (const c of G.clouds) c.el.style.transform = `translateX(${(-(((T * c.v) % c.W) + c.W) % c.W).toFixed(1)}px)`;
        if (D) twinkle(g, G.twk, W, S.H, '255,250,235', .55, T);
        // le soleil respire, et s'éclaire avec le tirage (par-dessus les nuages : un éblouissement)
        g.globalCompositeOperation = add;
        const sr = sun.r * 6, sa = (.2 + .06 * Math.sin(T * .5)) * base;
        g.globalAlpha = Math.min(1, sa); g.drawImage(GOLD, sun.x - sr, sun.y - sr, sr * 2, sr * 2);
        if (top && lit > .01) { g.globalAlpha = Math.min(1, lit * .5); g.drawImage(top.glow, sun.x - sr * .8, sun.y - sr * .8, sr * 1.6, sr * 1.6); }
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        // Trash : un petit nuage sombre passe devant le soleil
        if (shade) { const q = shade.t / shade.dur, x = sun.x + (q - .5) * sun.r * 9, rr = sun.r * 2.6; g.globalAlpha = sh * (D ? .75 : .5); g.drawImage(PUFF, x - rr * 1.6, sun.y - rr * .9, rr * 3.2, rr * 1.1); g.globalAlpha = 1; }
        // les ailes (Mythic+) : une lueur se rassemble, elles s'ouvrent avec un dépassement, battent une fois, se défont
        for (const w of wings) {
          const t = w.t, { x, y, L } = G.wing;
          let rot, sc, a;
          if (t < .32) { rot = 1.2; sc = .3 + .1 * t / .32; a = .35 * t / .32; } else if (t < 1.2) { const e = easeOutBack((t - .32) / .88); rot = 1.2 * (1 - e); sc = .4 + .6 * e; a = .35 + .65 * Math.min(1, (t - .32) / .25); } else if (t < 2.15) { rot = -.07 * Math.sin((t - 1.2) / .95 * Math.PI); sc = 1; a = 1; } else { const q = (t - 2.15) / 1.25; rot = .03 * q; sc = 1 + .04 * q; a = Math.pow(1 - q, 2); }
          a *= D ? .8 : .75;
          g.globalCompositeOperation = add;
          const spr = w.inf ? wingTint(w, Math.round(hue / 30) * 30, D) : w.spr;
          for (const side of [1, -1]) { g.save(); g.translate(x, y); g.scale(side, 1); g.rotate(rot); g.scale(sc, sc); g.globalAlpha = a; g.drawImage(spr, -.06 * L, -.56 * L, 1.3 * L, .9 * L); g.restore(); }
          // la lueur entre les ailes : elle grandit (anticipation), éclate à l'ouverture, puis s'éteint avec elles
          const o = t < .32 ? t / .32 * .7 : t < .6 ? .7 + .3 * Math.sin((t - .32) / .28 * Math.PI) : .7 * Math.max(0, 1 - (t - .6) / 2.4), rr = L * (.12 + .1 * Math.min(1, t / .5));
          g.globalAlpha = o * (D ? 1 : .85); g.drawImage(w.glow, x - rr, y - rr * .9, rr * 2, rr * 2); g.globalAlpha = 1;
          g.globalCompositeOperation = 'source-over';
        }
        // les plumes de lumière : elles se balancent en tombant, s'effacent dans les nuages et près du texte du site
        const fall = f => {
          const x = f.x0 + f.A * Math.sin(f.ph), y = f.y, q = 1 - .7 * quiet(S, x, y), lo = clamp((G.hz + u * 2 - y) / (u * 8), 0, 1), a = f.a * q * lo * (f.life ? Math.min(1, (f.life - f.t) / 1.2) : 1) * (D ? .85 : .95);
          if (a < .02) return;
          g.save(); g.translate(x, y); g.rotate(f.r0 + .6 * Math.cos(f.ph)); g.globalAlpha = a; g.globalCompositeOperation = add;
          g.drawImage(G.fsp[f.sp], -f.s * .25, -f.s * .06, f.s * .5, f.s);
          if (f.glow) { g.globalAlpha = a * .6; g.drawImage(f.glow, -f.s * .5, -f.s * .1, f.s, f.s); }
          g.restore();
        };
        for (const f of feathers) fall(f);
        for (const f of loose) fall(f);
        g.globalAlpha = 1;
      },
      roll(S, tier, n, rank) {
        rank = rank == null ? 1 : rank;
        const D = S.dark, inf = tier === 'infinite', rgb = wrTone(tierRGB(tier, hue), D), k = PULSE_K[Math.max(0, Math.min(10, rank))];
        // image fixe : les rayons gardent la couleur du dernier tirage, sans animation (ni ailes ni plumes)
        if (S.still) { pulses = rank >= 1 ? [{ frozen: true, k: k * .5, glow: halo(rgb), rgb, inf: false }] : []; return; }
        if (rank <= 0) { shade = { t: 0, dur: 2.6 }; return; }
        pulses.push({ t: 0, k, glow: inf ? WHITE : halo(rgb), rgb, inf });
        if (rank >= 6 && wings.length < 2) {
          // l'aile teinte : la couleur de la rareté posée sur le blanc-doré (le cœur reste lumineux)
          const spr = inf ? null : tinted(G.wingSpr, `rgba(${rgb},${D ? .55 : .8})`, 'source-atop');
          wings.push({ t: 0, spr, rgb, inf, glow: halo(inf ? '255,255,255' : rgb) });
        }
      },
      stop() { for (const e of els) e.remove(); const c = layer.querySelector(':scope > .wcalm'); if (c) c.remove(); },
      debug(S, what) { if (what in TIER_N) st.roll(what, 1, TIER_N[what]); return { feathers: feathers.length, loose: loose.length, pulses: pulses.length, wings: wings.length }; },
    });
    // Infinite : l'aile arc-en-ciel, repeinte une fois par pas de 30° (une image en cache)
    function wingTint(w, h, D) { w.cache = w.cache || {}; if (!w.cache[h]) w.cache[h] = tinted(G.wingSpr, `rgba(${wrTone(hslRGB(h, 90, 62), D)},${D ? .55 : .8})`, 'source-atop'); return w.cache[h]; }
    return st;
  };

  /* ===============================================================================================================
   * Route d'XP, phase 2 (Sacha, 2026-11-11) : Above the Clouds (niveau 75) et Starway (niveau 200). Même échafaudage
   * (stage), même table de couleurs des raretés (WR_RGB, wrTone, PULSE_K) que Night Highway et Second Dawn.
   */
  // un calque posé dans #wallpaper juste sous le canevas du dessus : il ne bouge que par transform / opacity, que le
  // navigateur compose sans repeindre (comme les rayons et les nuages de Second Dawn) ; els garde la liste pour stop()
  const putter = (layer, fgCls, els) => (el, cls, css) => { el.className = cls; el.style.cssText = 'position:absolute;pointer-events:none;will-change:transform,opacity;' + css; layer.insertBefore(el, layer.querySelector(':scope > .' + fgCls)); els.push(el); return el; };
  // n'écrire un style que s'il a changé : au repos, le navigateur n'a rien à recalculer
  const setSt = (el, k, v) => { if (el['_' + k] !== v) { el['_' + k] = v; el.style[k] = v; } };

  /* ---------------------------------------------------------------------------------------------------------------
   * ☁️ Above the Clouds (route d'XP, niveau 75 ; Sacha, 2026-11-11, phase 2) : le lever du soleil vu de très haut (un
   * sommet, ou le hublot d'un avion), au-dessus d'une mer de nuages sans fin. Un monde d'air, bleu et blanc (Second Dawn,
   * lui, est doré, avec des plumes) : le ciel d'altitude bleu profond en haut, presque blanc sur l'horizon ; des cirrus
   * très haut et trois couches de nuages qui glissent à des vitesses différentes (la plus proche plus vite : la
   * parallaxe), en dômes éclairés du côté du soleil ; deux sommets enneigés qui percent la mer de nuages ; un vol
   * d'oiseaux et un petit avion qui laisse une traînée passent de temps en temps.
   * À chaque révélation, le soleil baisse un instant (anticipation), puis le ciel prend la couleur de la rareté (plus fort
   * et plus large pour les raretés hautes) et retombe. Mythic et mieux : le soleil perce, ses rayons s'ouvrent avec un
   * léger dépassement, et une gloire (un arc-en-ciel en cercle complet) se pose sur les nuages en face ; Divine et mieux :
   * un second cercle. Trash et pire : un gros nuage gris passe devant le soleil et assombrit tout un moment.
   * Sombre : l'aube encore bleue ; clair : le plein matin.
   */
  SCENES.aboveclouds = layer => {
    const R = Math.random;
    let G = {}, pulses = [], breaks = [], gloom = null, flock = null, plane = null, nextFlock = 40, nextPlane = 70, born = false, hue = 0;
    const els = [], put = putter(layer, 'wac-fg', els), div = () => doc.createElement('div');
    const WHITE = halo('255,255,255');
    // un sommet enneigé : une arête dentelée (déplacement du point milieu), tout le sommet dans l'ombre bleue, puis le
    // versant tourné vers le soleil en neige blanche ; quelques rochers ; le sommet lointain pâli par l'air
    function peak(g, S, x, by, h, w, seed, far) {
      const D = S.dark, r = seeded(seed), lit = G.sun.x > x ? 1 : -1;
      const ridge = (a, b, n, amp) => {
        let pts = [a, b];
        for (let k = 0; k < n; k++) { const q = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], d = Math.hypot(x1 - x0, y1 - y0); q.push([(x0 + x1) / 2 + (r() - .5) * d * amp * .5, (y0 + y1) / 2 + (r() - .5) * d * amp]); q.push(pts[i]); } pts = q; }
        return pts;
      };
      const top = [x + (r() - .5) * w * .12, by - h];
      const outline = ridge([x - w, by], top, 5, .2).concat(ridge(top, [x + w, by], 5, .2).slice(1));
      const spur = ridge(top, [x + lit * w * .12, by], 5, .3);
      const path = pts => { g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath(); };
      const sh = g.createLinearGradient(0, by - h, 0, by);
      sh.addColorStop(0, D ? '#3e5a90' : '#a3bbdf'); sh.addColorStop(1, D ? '#1c2c58' : '#7f98c2');
      g.fillStyle = sh; path(outline); g.fill();
      // le versant au soleil : l'arête du côté du soleil, puis l'éperon qui redescend du sommet
      const side = lit > 0 ? outline.slice(outline.indexOf(top)) : outline.slice(0, outline.indexOf(top) + 1).reverse();
      const sn = g.createLinearGradient(0, by - h, 0, by);
      sn.addColorStop(0, D ? '#eef4ff' : '#ffffff'); sn.addColorStop(.6, D ? '#b9cdec' : '#f1f6fd'); sn.addColorStop(1, D ? '#7f99c8' : '#dbe6f5');
      g.fillStyle = sn; path(side.concat(spur.slice().reverse())); g.fill();
      // des rochers sombres qui percent la neige, côté ombre surtout
      g.fillStyle = D ? 'rgba(14,22,48,.55)' : 'rgba(80,98,135,.4)';
      for (let i = 0; i < 7; i++) {
        const q = .35 + r() * .55, sx = x - lit * w * (.15 + r() * .6) * q, sy = by - h * (1 - q) + h * .05, len = h * (.08 + r() * .12);
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - lit * len * .25, sy + len); g.lineTo(sx + lit * len * .12, sy + len * .9); g.closePath(); g.fill();
      }
      if (far) { g.fillStyle = D ? 'rgba(93,144,203,.38)' : 'rgba(225,239,253,.5)'; path(outline); g.fill(); }
      // signalé par 676767tungtung (2026-12-03 : « mountains don't load the lower half ») : la mer de nuages passe devant
      // le pied des sommets et le coupait net, comme une image à moitié chargée. Le pied se fond maintenant dans la brume.
      const mist = g.createLinearGradient(0, by - h * .5, 0, by);
      mist.addColorStop(0, D ? 'rgba(90,116,164,0)' : 'rgba(214,227,243,0)'); mist.addColorStop(1, D ? 'rgba(90,116,164,.95)' : 'rgba(214,227,243,.95)');
      g.fillStyle = mist; path(outline); g.fill();
    }
    // une couche de la mer de nuages, deux fois la largeur de l'écran (elle glisse puis revient sans couture) : une base
    // qui ondule et des dômes aplatis (de gros, et de petits posés dessus), éclairés par le haut et un peu par la droite
    // (le soleil), plus sombres en bas ; peinte à demi-définition puis agrandie : des bords doux de vapeur (en pleine
    // définition, des dômes ronds bien nets faisaient des bulles de savon). i = 0 la plus lointaine (petite, pâle, bleutée)
    function clouds(S, i) {
      const { u, hz } = G, D = S.dark, W = Math.ceil(S.W), H = S.H, r = seeded(211 + i * 17), q = .5;
      const pr = u * [1.6, 3.2, 5.6][i] * (G.portrait ? .8 : 1), line = [hz + u * .4, hz + (H - hz) * .3, hz + (H - hz) * .62][i];
      const top = Math.floor(line - pr * 2.4), hh = Math.ceil(H - top + 2);
      const base = x => pr * 2.4 + pr * .3 * Math.sin(x / W * Math.PI * 4 + i * 1.7) + pr * .16 * Math.sin(x / W * Math.PI * 10 + i);
      // plusieurs rangées (une seule pour la plus lointaine) : plus bas = plus près = plus gros ; une seule rangée faisait
      // une ligne de boules qui flottait au-dessus du vide
      const bumps = [];
      for (let row = 0; row <= i; row++) for (let x = r() * pr; x < W; x += pr * (.5 + r() * .45) * (1 + .25 * row)) {
        const big = [x, base(x) + row * pr * 1.2 - pr * (.05 + r() * .4), pr * (.55 + r() * .55) * (1 + .25 * row)];
        bumps.push(big);
        for (let j = 0, m = 2 + Math.floor(r() * 3); j < m; j++) bumps.push([x + big[2] * (r() - .5) * 1.5, big[1] - big[2] * (.22 + r() * .3), big[2] * (.25 + r() * .28)]);
      }
      bumps.sort((a, b) => a[1] - b[1]);
      // hi : le haut au soleil, mid, body : le cœur du nuage, low : le bas de la couche
      const C = D ? [['#c9daf2', '#8ea7d1', '#5a74a4', '#2c3f6c'], ['#d9e6f8', '#9ab2da', '#566f9f', '#22335c'], ['#e8f0fc', '#a6bde0', '#556e9e', '#1b2850']][i]
        : [['#ffffff', '#eef5fd', '#d6e3f3', '#bfd1e8'], ['#ffffff', '#f1f6fd', '#d5e1f1', '#b8cae3'], ['#ffffff', '#f4f8fe', '#d7e2f1', '#b0c2dd']][i];
      const one = sprite(W * q, hh * q), g = one.getContext('2d');
      g.scale(q, q);
      const bg = g.createLinearGradient(0, pr * 2, 0, hh); bg.addColorStop(0, C[2]); bg.addColorStop(1, C[3]);
      g.fillStyle = bg; g.beginPath(); g.moveTo(0, hh); for (let x = 0; x <= W; x += 8) g.lineTo(x, base(x)); g.lineTo(W, base(W)); g.lineTo(W, hh); g.closePath(); g.fill();
      for (const [x, y, rr] of bumps) for (const dx of [-W, 0, W]) {
        if (x + dx + rr < 0 || x + dx - rr > W) continue;
        const gr = g.createRadialGradient(x + dx + rr * .25, y - rr * .7, rr * .08, x + dx, y - rr * .25, rr * 1.2);
        gr.addColorStop(0, C[0]); gr.addColorStop(.5, C[1]); gr.addColorStop(1, C[2]);
        g.fillStyle = gr; ell(g, x + dx, y, rr, rr * .74); g.fill();
      }
      // l'ombre au pied de la couche (la suivante, plus proche, s'en détache) et la brume de l'air sur la plus lointaine
      g.globalCompositeOperation = 'source-atop';
      const sh = g.createLinearGradient(0, pr * 2.6, 0, hh); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, D ? 'rgba(10,18,44,.55)' : 'rgba(120,145,185,.35)');
      g.fillStyle = sh; g.fillRect(0, 0, W, hh);
      if (i === 0) { g.fillStyle = D ? 'rgba(79,128,189,.3)' : 'rgba(236,245,255,.45)'; g.fillRect(0, 0, W, hh); }
      const c = sprite(W * 2, hh), cg = c.getContext('2d'); cg.drawImage(one, 0, 0, W, hh); cg.drawImage(one, W, 0, W, hh);
      return { c, top, hh, W, v: [3, 6.5, 12][i] };
    }
    // les cirrus : de longs filaments très pâles tout en haut, qui glissent lentement (deux fois la largeur aussi)
    function cirrus(S) {
      const W = Math.ceil(S.W), hh = Math.ceil(G.hz * .5), D = S.dark, r = seeded(61), one = sprite(W * .5, hh * .5), g = one.getContext('2d');
      g.scale(.5, .5);
      for (let i = 0; i < 9; i++) {
        const x = r() * W, y = hh * (.15 + r() * .75), rx = G.u * (14 + r() * 22), ry = G.u * (.5 + r() * .7), a = r() * .3 - .15;
        for (const dx of [-W, 0, W]) {
          if (x + dx + rx < 0 || x + dx - rx > W) continue;
          g.save(); g.translate(x + dx, y); g.rotate(a); g.scale(1, ry / rx);
          const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, D ? 'rgba(200,222,255,.14)' : 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore();
        }
      }
      const c = sprite(W * 2, hh), cg = c.getContext('2d'); cg.drawImage(one, 0, 0, W, hh); cg.drawImage(one, W, 0, W, hh);
      return { c, top: G.hz * .06, hh, W, v: 1.5 };
    }
    // les rayons du soleil qui perce (Mythic+) : un éventail tout autour, à très basse définition (le flou est gratuit) ;
    // le bas est caché par les nuages, posés devant
    function raysSpr(S) {
      const Rr = Math.hypot(S.W, S.H) * .7, sc = .2, c = sprite(2 * Rr * sc, 2 * Rr * sc), g = c.getContext('2d'), r = seeded(19);
      g.scale(sc, sc); g.translate(Rr, Rr);
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * Math.PI * 2 + (r() - .5) * .2, wd = .025 + r() * .05, a0 = .5 + r() * .5;
        for (const f of [1, .45]) {
          const gr = g.createRadialGradient(0, 0, G.sun.r, 0, 0, Rr);
          gr.addColorStop(0, `rgba(255,255,255,${(a0 * .5).toFixed(3)})`); gr.addColorStop(.22, `rgba(255,255,255,${(a0 * .2).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, Rr, a - wd * f, a + wd * f); g.closePath(); g.fill();
        }
      }
      return { c, Rr };
    }
    // la gloire : un arc-en-ciel en cercle complet (rouge dehors, violet dedans), le cœur doucement de la couleur de la
    // rareté ; Divine et mieux, un second cercle plus pâle aux couleurs inversées (comme un vrai arc secondaire)
    function paintGlory(rgb, two, D) {
      const c = G.gloryEl, g = c.getContext('2d'), n = c.width / 2, rad = n / 1.42;
      g.clearRect(0, 0, c.width, c.height);
      const cg = g.createRadialGradient(n, n, 0, n, n, rad * .92);
      cg.addColorStop(0, `rgba(${rgb},${D ? .3 : .26})`); cg.addColorStop(.65, `rgba(${rgb},.1)`); cg.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = cg; g.fillRect(0, 0, c.width, c.height);
      const ring = (r0, w, rev, a) => {
        const cols = ['150,90,255', '70,130,255', '60,200,150', '250,225,70', '255,150,50', '250,60,70'], cs = rev ? cols.slice().reverse() : cols;
        const gr = g.createRadialGradient(n, n, Math.max(0, r0 - w), n, n, r0 + w);
        gr.addColorStop(0, `rgba(${cs[0]},0)`);
        cs.forEach((col, i) => gr.addColorStop(.14 + i / (cs.length - 1) * .72, `rgba(${col},${a})`));
        gr.addColorStop(1, `rgba(${cs[cs.length - 1]},0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(n, n, r0 + w, 0, Math.PI * 2); g.arc(n, n, Math.max(0, r0 - w), 0, Math.PI * 2, true); g.fill();
      };
      ring(rad, rad * .085, false, D ? .62 : .9);
      if (two) ring(rad * 1.3, rad * .06, true, D ? .3 : .45);
    }
    // le gros nuage gris de Trash (peint une fois par mise en page)
    function gloomSpr(S) {
      const D = S.dark, w = S.W * (G.portrait ? 1.2 : .62), h = w * .38, c = sprite(w * .3, h * .3), g = c.getContext('2d'), r = seeded(5);
      g.scale(.3, .3);
      for (let i = 0; i < 55; i++) {
        const x = w * (.06 + .88 * r()), y = h * (.52 + .22 * r()) - Math.sin(Math.PI * x / w) * h * .24, rr = h * (.1 + .16 * r());
        const gr = g.createRadialGradient(x + rr * .2, y - rr * .45, 0, x, y, rr);
        gr.addColorStop(0, D ? 'rgba(150,158,176,.7)' : 'rgba(186,192,204,.78)'); gr.addColorStop(.6, D ? 'rgba(88,96,116,.62)' : 'rgba(136,144,160,.66)'); gr.addColorStop(1, D ? 'rgba(88,96,116,0)' : 'rgba(136,144,160,0)');
        g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
      }
      return { c, w, h };
    }
    // un vol d'oiseaux en V (le meneur devant, les autres en arrière, en haut et en bas)
    const newFlock = (S, x, dir, y) => {
      const n = 4 + Math.floor(R() * 4), s = G.u * rnd(.75, 1.05);
      return { x, y: y == null ? S.H * rnd(.3, .46) : y, v: dir * G.u * rnd(2.4, 3.2), dir, birds: Array.from({ length: n }, (_, i) => { const k = Math.ceil(i / 2); return { dx: -dir * k * s * 2.8 + rnd(-.5, .5) * s, dy: (i % 2 ? -1 : 1) * k * s * 1.3 + rnd(-.3, .3) * s, ph: R() * 7, s: s * rnd(.85, 1.1) }; }) };
    };
    const newPlane = (S, x, dir) => ({ x, y: S.H * (G.portrait ? rnd(.05, .09) : rnd(.13, .24)), v: dir * G.u * 1.5, trail: [], tt: 0 });
    function paintGlow(rgb) {
      G.glowRGB = rgb;
      G.glow.style.background = `radial-gradient(closest-side,rgba(${rgb},.72),rgba(${rgb},.34) 28%,rgba(${rgb},.1) 62%,rgba(${rgb},0))`;
      G.band.style.background = `linear-gradient(180deg,rgba(${rgb},0),rgba(${rgb},.45) 64%,rgba(${rgb},.16) 82%,rgba(${rgb},0))`;
    }
    const st = stage(layer, 'wac', {
      layout(S) {
        const portrait = S.H > S.W * 1.1, W = S.W, H = S.H, u = clamp(Math.min(W, H) / 100, 3.6, 11), hz = H * (portrait ? .82 : .67), D = S.dark;
        G = { portrait, u, hz, sun: { x: W * (portrait ? .74 : .8), y: hz - u * (portrait ? 6 : 13), r: u * (portrait ? 3.4 : 2.9) } };
        G.peaks = portrait ? [[W * .16, hz + u * 3, u * 19, u * 15, 3, false], [W * .9, hz + u * 2, u * 8, u * 10, 9, true]]
          : [[W * .12, hz + u * 3, u * 21, u * 19, 3, false], [W * .27, hz + u * 2, u * 11, u * 12, 7, true], [W * .93, hz + u * 2, u * 7, u * 10, 9, true]];
        G.glory = portrait ? { x: W * .36, y: hz + H * .03, r: W * .44 } : { x: W * .3, y: hz + H * .05, r: Math.min(H * .42, W * .3) };
        for (const e of els) e.remove();
        els.length = 0;
        const { sun } = G;
        // de l'arrière vers l'avant : la lueur blanche du soleil, la lueur et la bande de la rareté, les rayons, les cirrus,
        // les trois couches de nuages (la gloire entre la deuxième et la plus proche), le nuage gris et son voile
        const sr = Math.max(W, H) * (D ? .24 : .3);
        G.sunEl = put(div(), 'wac-sun', `left:${(sun.x - sr).toFixed(0)}px;top:${(sun.y - sr).toFixed(0)}px;width:${(sr * 2).toFixed(0)}px;height:${(sr * 2).toFixed(0)}px;background:radial-gradient(closest-side,rgba(255,255,255,${D ? .5 : .6}),rgba(${D ? '200,225,255' : '255,246,215'},${D ? .16 : .22}) 34%,rgba(200,225,255,0));`);
        G.glow = put(div(), 'wac-glow', `left:${(sun.x - W * .75).toFixed(0)}px;top:${(sun.y - H * .7).toFixed(0)}px;width:${(W * 1.5).toFixed(0)}px;height:${(H * 1.4).toFixed(0)}px;opacity:0;`);
        G.band = put(div(), 'wac-band', `left:0;top:${(hz - H * .32).toFixed(0)}px;width:${W}px;height:${(H * .44).toFixed(0)}px;opacity:0;`);
        G.glowRGB = null;
        G.rays = raysSpr(S);
        G.raysEl = put(sprite(G.rays.c.width, G.rays.c.height), 'wac-rays', `left:${(sun.x - G.rays.Rr).toFixed(0)}px;top:${(sun.y - G.rays.Rr).toFixed(0)}px;width:${(G.rays.Rr * 2).toFixed(0)}px;height:${(G.rays.Rr * 2).toFixed(0)}px;opacity:0;`);
        G.layers = [cirrus(S), clouds(S, 0), clouds(S, 1)];
        const gl = G.glory, gs = gl.r * 1.42 * 2;
        G.gloryEl = sprite(gs * .5, gs * .5);
        G.layers.push(clouds(S, 2));
        G.layers.forEach((c, i) => {
          c.el = put(c.c, 'wac-cloud', `left:0;top:${c.top.toFixed(1)}px;width:${c.W * 2}px;height:${c.hh}px;`);
          if (i === 2) put(G.gloryEl, 'wac-glory', `left:${(gl.x - gs / 2).toFixed(0)}px;top:${(gl.y - gs / 2).toFixed(0)}px;width:${gs.toFixed(0)}px;height:${gs.toFixed(0)}px;opacity:0;`);
        });
        G.gl = gloomSpr(S);
        G.gloomEl = put(G.gl.c, 'wac-gloom', `left:0;top:${(sun.y - G.gl.h * .6).toFixed(0)}px;width:${G.gl.w.toFixed(0)}px;height:${G.gl.h.toFixed(0)}px;opacity:0;`);
        G.dimEl = put(div(), 'wac-dim', `left:0;top:0;width:100%;height:100%;opacity:0;background:${D ? '#08101f' : '#5d6779'};`);
        // le canevas du dessus ne couvre que le ciel (oiseaux, avion, éclat du soleil) : moins de pixels à effacer
        S.fgTop = 0; S.fgH = Math.ceil(hz);
        // au premier montage, un vol d'oiseaux et un avion sont déjà là (sinon on attendrait une minute pour les voir)
        if (!born) {
          born = true;
          flock = newFlock(S, W * (portrait ? .1 : .06), 1, H * (portrait ? .1 : .4));
          plane = newPlane(S, W * (portrait ? .2 : .56), 1);
          for (let a = 16; a > 0; a -= .5) plane.trail.push([plane.x - plane.v * a, plane.y, -a]);
        }
        pulses = pulses.filter(p => !p.frozen);
        calmEl(layer, S, D ? '6,14,40' : '232,243,253', D ? .58 : .72);
      },
      paint(S, g) {
        const { u, hz, sun } = G, W = S.W, H = S.H, D = S.dark;
        const sky = g.createLinearGradient(0, 0, 0, hz + u * 2);
        (D ? [[0, '#040b22'], [.42, '#0a1d4e'], [.78, '#163a78'], [.93, '#3c6aa8'], [1, '#7ea8d8']] : [[0, '#64a9ea'], [.42, '#a0cef5'], [.8, '#d6ebfc'], [1, '#eef7ff']]).forEach(([q, c]) => sky.addColorStop(q, c));
        g.fillStyle = sky; g.fillRect(0, 0, W, H);
        if (D) starfield(g, W, hz * .42, Math.round(W * hz / 7000), 77, '220,232,255', .42);
        // le halo fixe du soleil (l'air d'altitude est clair : un halo serré, blanc, à peine chaud tout près du disque)
        const hg = g.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, Math.max(W, H) * (D ? .36 : .5));
        hg.addColorStop(0, D ? 'rgba(255,244,222,.6)' : 'rgba(255,236,180,.75)'); hg.addColorStop(.08, D ? 'rgba(220,236,255,.3)' : 'rgba(255,248,226,.4)'); hg.addColorStop(1, 'rgba(200,225,255,0)');
        g.fillStyle = hg; g.fillRect(0, 0, W, H);
        // le disque du soleil : une image, posée à chaque image sur le canevas du dessus (par-dessus la lueur d'un tirage,
        // qui en faisait un anneau creux), voilée par le nuage gris
        { const n = Math.ceil(sun.r * 2 * 1.5), c = sprite(n, n), sg = c.getContext('2d'), m = n / 2, dg = sg.createRadialGradient(m, m, 0, m, m, m);
          dg.addColorStop(0, '#ffffff'); dg.addColorStop(D ? .75 : .55, D ? '#fffdf4' : '#fffbe6'); dg.addColorStop(1, D ? 'rgba(255,246,222,.85)' : '#ffdf8a');
          sg.fillStyle = dg; ell(sg, m, m, m, m); sg.fill(); G.disc = c; }
        for (const pk of G.peaks) peak(g, S, ...pk);
      },
      update(S, dt) {
        hue += dt * 110;
        for (const p of pulses) p.t += dt;
        pulses = pulses.filter(p => p.frozen || p.t < 6);
        for (const b of breaks) b.t += dt;
        breaks = breaks.filter(b => b.t < 5);
        if (gloom && (gloom.t += dt) > gloom.dur) gloom = null;
        const W = S.W;
        if (flock) { flock.x += flock.v * dt; if (flock.x < -W * .35 || flock.x > W * 1.35) { flock = null; nextFlock = S.T + rnd(30, 60); } } else if (S.T > nextFlock) { const dir = R() < .5 ? 1 : -1; flock = newFlock(S, dir > 0 ? -W * .05 : W * 1.05, dir); }
        if (plane) {
          const on = plane.x > -40 && plane.x < W + 40;
          plane.x += plane.v * dt;
          if (on && (plane.tt += dt) > .5) { plane.tt = 0; plane.trail.push([plane.x, plane.y, S.T]); }
          plane.trail = plane.trail.filter(p => S.T - p[2] < 24);
          if (!on && !plane.trail.length) { plane = null; nextPlane = S.T + rnd(40, 80); }
        } else if (S.T > nextPlane) { const dir = R() < .5 ? 1 : -1; plane = newPlane(S, dir > 0 ? -30 : W + 30, dir); }
      },
      draw(S, g) {
        const D = S.dark, T = S.T, W = S.W, { u, sun } = G, add = D ? 'lighter' : 'source-over';
        // 1. les nuages et les cirrus glissent (seulement transform)
        for (const c of G.layers) setSt(c.el, 'transform', `translateX(${(-(((T * c.v) % c.W) + c.W) % c.W).toFixed(1)}px)`);
        // 2. la lumière : le creux de l'anticipation, l'éclat de la rareté, le nuage gris
        let dip = 0, lit = 0, top = null;
        for (const p of pulses) { const e = p.frozen ? 1 : pulseEnv(p.t, .14, .3, p.decay); if (e < 0) dip = Math.max(dip, -e); else if (e * p.k > lit) { lit = e * p.k; top = p; } }
        let gq = 0, gx = 0, ga = 0;
        if (gloom) {
          const t = gloom.t, x0 = W + 10, x1 = sun.x - G.gl.w * .5;
          gq = t < 1 ? easeOut(t) : t < 2.4 ? 1 : Math.max(0, 1 - (t - 2.4));
          gx = t < 1.1 ? x0 + (x1 - x0) * easeOut(t / 1.1) : x1 - W * .07 * (t - 1.1) / 2.3;
          ga = t < .3 ? t / .3 : t < 2.3 ? 1 : Math.max(0, 1 - (t - 2.3) / 1.1);
        }
        setSt(G.sunEl, 'opacity', ((1 - .6 * dip) * (1 - .75 * gq)).toFixed(3));
        if (top) { const rgb = top.inf ? wrTone(hslRGB(Math.round(hue / 30) * 30, 90, 62), D) : top.rgb; if (rgb !== G.glowRGB) paintGlow(rgb); }
        setSt(G.glow, 'opacity', Math.min(1, lit * (D ? 1.15 : .7)).toFixed(3));
        setSt(G.glow, 'transform', `scale(${(.7 + .45 * (top ? top.k : 0)).toFixed(3)})`);
        setSt(G.band, 'opacity', Math.min(1, lit * (D ? .95 : .55)).toFixed(3));
        setSt(G.gloomEl, 'opacity', ga.toFixed(3));
        setSt(G.gloomEl, 'transform', `translateX(${gx.toFixed(1)}px)`);
        setSt(G.dimEl, 'opacity', (gq * (D ? .3 : .2)).toFixed(3));
        // 3. Mythic+ : le soleil perce (ses rayons s'ouvrent avec un dépassement), puis la gloire se pose sur les nuages
        let ro = 0, rs = 1, go = 0, gs = 1, flash = 0;
        for (const b of breaks) {
          const t = b.t - .18;
          if (t < 0) continue;
          const o = Math.min(1, t / .22) * (t > 2.3 ? Math.max(0, 1 - (t - 2.3) / 1.8) : 1) * (.6 + .4 * b.k);
          if (o > ro) { ro = o; rs = .55 + .45 * easeOutBack(Math.min(1, t / .65)); }
          const tg = t - .25, og = tg < 0 ? 0 : ease(Math.min(1, tg / 1)) * (tg > 2.8 ? Math.max(0, 1 - (tg - 2.8) / 1.5) : 1);
          if (og > go) { go = og; gs = .92 + .08 * easeOut(Math.min(1, Math.max(0, tg) / 1.3)); }
          flash = Math.max(flash, t < .5 ? Math.sin(Math.PI * t / .5) : 0);
        }
        setSt(G.raysEl, 'opacity', ro.toFixed(3));
        setSt(G.raysEl, 'transform', `rotate(${(T * .02).toFixed(4)}rad) scale(${rs.toFixed(3)})`);
        setSt(G.gloryEl, 'opacity', go.toFixed(3));
        setSt(G.gloryEl, 'transform', `scale(${gs.toFixed(3)})`);
        // 4. le canevas du ciel : l'éclat du soleil qui perce, l'avion et sa traînée, les oiseaux
        g.globalAlpha = (1 - .2 * dip) * (1 - .65 * gq); g.drawImage(G.disc, sun.x - sun.r, sun.y - sun.r, sun.r * 2, sun.r * 2); g.globalAlpha = 1;
        if (flash > .01) { const s = sun.r * 9; g.globalCompositeOperation = add; g.globalAlpha = flash * (D ? .9 : .8); g.drawImage(WHITE, sun.x - s, sun.y - s, s * 2, s * 2); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
        if (plane) {
          const tr = plane.trail, lw = Math.max(1, u * .14);
          g.lineCap = 'round';
          for (let i = 0; i < tr.length; i++) {
            const [x0, y0, t0] = tr[i], [x1, y1] = i + 1 < tr.length ? tr[i + 1] : [plane.x - plane.v * .25, plane.y], age = Math.max(0, T - t0), q = 1 - .7 * quiet(S, x0, y0);
            const a = (D ? .3 : .55) * Math.pow(Math.max(0, 1 - age / 24), 1.5) * q * Math.min(1, age / .8 + .3);
            if (a < .01) continue;
            g.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`; g.lineWidth = lw * (1 + age * .14);
            g.beginPath(); g.moveTo(x0, y0 + age * .04 * u); g.lineTo(x1, y1 + age * .04 * u); g.stroke();
          }
          if (plane.x > -10 && plane.x < W + 10) {
            const s = u * .5, q = 1 - .6 * quiet(S, plane.x, plane.y);
            g.globalAlpha = q; g.globalCompositeOperation = add; g.drawImage(WHITE, plane.x - s, plane.y - s, s * 2, s * 2); g.globalCompositeOperation = 'source-over';
            g.fillStyle = D ? '#dfe9fa' : '#5b6f92'; g.fillRect(plane.x - u * .35, plane.y - u * .06, u * .7, Math.max(1, u * .12)); g.fillRect(plane.x - u * .08, plane.y - u * .25, Math.max(1, u * .12), u * .5);
            g.globalAlpha = 1;
          }
        }
        if (flock) {
          g.lineCap = 'round'; g.lineJoin = 'round';
          for (const b of flock.birds) {
            const x = flock.x + b.dx, y = flock.y + b.dy + Math.sin(T * .7 + b.ph) * u * .25, s = b.s;
            if (x < -s * 2 || x > W + s * 2) continue;
            // un battement d'ailes, puis un plané ; les ailes en « m » aplati
            const flapOn = Math.sin(T * .8 + b.ph) > -.1, w = flapOn ? Math.sin(T * 9 + b.ph * 3) : .25, a = (D ? .85 : .75) * (1 - .6 * quiet(S, x, y));
            g.strokeStyle = D ? `rgba(8,16,40,${a.toFixed(3)})` : `rgba(38,52,82,${a.toFixed(3)})`; g.lineWidth = Math.max(1, s * .2);
            g.beginPath(); g.moveTo(x - s, y - s * .45 * w); g.quadraticCurveTo(x - s * .45, y - s * (.15 + .3 * w), x, y); g.quadraticCurveTo(x + s * .45, y - s * (.15 + .3 * w), x + s, y - s * .45 * w); g.stroke();
          }
        }
      },
      roll(S, tier, n, rank) {
        rank = rank == null ? 1 : rank;
        const D = S.dark, inf = tier === 'infinite', rgb = wrTone(tierRGB(tier, hue), D), k = PULSE_K[Math.max(0, Math.min(10, rank))];
        // image fixe (mouvement réduit, mode performance) : le ciel garde la couleur du dernier tirage, sans animation
        if (S.still) { pulses = rank >= 1 ? [{ frozen: true, k: k * .5, rgb, inf: false }] : []; return; }
        if (rank <= 0) { gloom = { t: 0, dur: 3.4 }; return; }
        pulses.push({ t: 0, k, rgb, inf, decay: rank >= 6 ? 2 : 1.4 });
        if (rank >= 6) {
          // les rayons prennent un peu de la couleur ; la gloire est repeinte pour ce tirage
          const rg = G.raysEl.getContext('2d');
          rg.globalCompositeOperation = 'copy'; rg.drawImage(G.rays.c, 0, 0);
          rg.globalCompositeOperation = 'source-atop'; rg.fillStyle = `rgba(${inf ? '255,255,255' : rgb},${D ? .4 : .5})`; rg.fillRect(0, 0, G.raysEl.width, G.raysEl.height);
          rg.globalCompositeOperation = 'source-over';
          paintGlory(inf ? '255,255,255' : rgb, rank >= 8, D);
          breaks.push({ t: 0, k });
          if (breaks.length > 2) breaks.shift();
        }
      },
      stop() { for (const e of els) e.remove(); const c = layer.querySelector(':scope > .wcalm'); if (c) c.remove(); },
      debug(S, what) { if (what in TIER_N) st.roll(what, 1, TIER_N[what]); return { pulses: pulses.length, breaks: breaks.length, gloom: !!gloom, flock: !!flock, plane: !!plane }; },
    });
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🌠 Starway (route d'XP, niveau 200 ; Sacha, 2026-11-11, phase 2) : une route de lumière à travers la galaxie,
   * jusqu'au fond de l'espace. Comme la photo d'une route sous la Voie lactée, mais la route est faite d'étoiles : deux
   * rangées de lumières (comme les feux d'une piste) en perspective jusqu'à un point de fuite où brille le cœur de la
   * galaxie ; la bande de la Voie lactée monte de ce point ; des nébuleuses douces. On avance lentement : les lumières et
   * la poussière d'étoiles de la route viennent vers nous, et deux couches d'étoiles s'ouvrent depuis le point de fuite
   * (la plus proche plus vite : la parallaxe) ; une étoile filante de temps en temps.
   * À chaque révélation, la route s'éteint un instant (anticipation), puis s'allume de près vers loin dans la couleur de
   * la rareté (plus fort pour les raretés hautes). Mythic et mieux : une vague de lumière court jusqu'au point de fuite et
   * une galaxie spirale s'y ouvre (avec un dépassement, une onde de choc) ; Divine et mieux : un saut en vitesse lumière
   * (des traînées d'étoiles partent du point de fuite). Trash et pire : la route clignote et baisse.
   * Sombre : l'espace profond ; clair : le même ciel en pastel (bleu lavande), les lumières plus foncées.
   */
  SCENES.starway = layer => {
    const R = Math.random;
    let G = {}, sweeps = [], flares = [], warps = [], flick = null, shoot = null, nextShoot = 3, hue = 0, travel = 0, motes = [];
    const els = [], put = putter(layer, 'wsw-fg', els);
    const WHITE = halo('255,255,255');
    const NL = 24, ZMAX = 34, SPAN = ZMAX - 1, V = .75; // lumières par bord ; la profondeur de l'horizon (1 = tout près) ; la vitesse
    // la route : p = 1/z (1 tout près, presque 0 à l'horizon) ; le milieu de la route à l'écran, une courbe douce
    const cx = p => G.vp.x + (G.nx - G.vp.x) * p + G.bx * p * (1 - p) * 4;
    const cy = p => G.vp.y + (G.ny - G.vp.y) * p + G.by * p * (1 - p) * 4;
    const pOf = s => 1 - s * (1 - 1 / ZMAX); // s : 0 tout près, 1 à l'horizon (régulier à l'écran)
    const sOf = p => (1 - p) / (1 - 1 / ZMAX);
    function ribbon(g, s0, s1, k, n = 28) {
      g.beginPath();
      for (let i = 0; i <= n; i++) { const p = pOf(s0 + (s1 - s0) * i / n); i ? g.lineTo(cx(p) - G.hw * p * k, cy(p)) : g.moveTo(cx(p) - G.hw * p * k, cy(p)); }
      for (let i = n; i >= 0; i--) { const p = pOf(s0 + (s1 - s0) * i / n); g.lineTo(cx(p) + G.hw * p * k, cy(p)); }
      g.closePath();
    }
    // une couche d'étoiles (plein écran) ; big : la couche proche, aux étoiles plus grosses
    function stars(S, n, seed, big) {
      const c = sprite(S.W, S.H), g = c.getContext('2d'), r = seeded(seed), D = S.dark;
      for (let i = 0; i < n; i++) {
        const x = r() * S.W, y = r() * S.H, k = r(), rad = big ? .6 + k * k * 1.3 : .35 + k * .6, warm = r() < .22, a = big ? .55 + .45 * r() : .35 + .5 * r();
        g.fillStyle = D ? `rgba(${warm ? '255,228,196' : '214,228,255'},${a.toFixed(2)})` : `rgba(${warm ? '128,82,170' : '58,62,132'},${(a * .7).toFixed(2)})`;
        ell(g, x, y, rad, rad); g.fill();
        if (big && D && k > .85) { g.globalAlpha = .35; g.drawImage(WHITE, x - rad * 5, y - rad * 5, rad * 10, rad * 10); g.globalAlpha = 1; }
      }
      return c;
    }
    // la galaxie spirale de Mythic+ : un bulbe, deux bras en spirale logarithmique faits d'étoiles et de lueur (en blanc ;
    // chaque tirage la teinte)
    function spiral(n) {
      const c = sprite(n, n), g = c.getContext('2d'), r = seeded(23), m = n / 2;
      const bl = g.createRadialGradient(m, m, 0, m, m, m * .32);
      bl.addColorStop(0, 'rgba(255,255,255,1)'); bl.addColorStop(.35, 'rgba(255,250,236,.55)'); bl.addColorStop(1, 'rgba(255,250,236,0)');
      g.fillStyle = bl; g.fillRect(0, 0, n, n);
      for (const arm of [0, Math.PI]) {
        for (let i = 0; i < 46; i++) {
          const th = i / 46 * 2.5 * Math.PI, rad = m * .09 * Math.exp(.31 * th), x = m + Math.cos(th + arm) * rad, y = m + Math.sin(th + arm) * rad, rr = m * (.06 + .05 * (1 - i / 46));
          const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, `rgba(255,255,255,${(.32 * (1 - i / 60)).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
        }
        for (let i = 0; i < 300; i++) {
          const q = r(), th = q * 2.5 * Math.PI, rad = m * .09 * Math.exp(.31 * th), sp = rad * .16 * gauss();
          const x = m + Math.cos(th + arm) * rad + sp * Math.cos(th + arm + 1.5), y = m + Math.sin(th + arm) * rad + sp * Math.sin(th + arm + 1.5), s = .6 + r() * 1.6 * (1 - q * .5);
          g.fillStyle = `rgba(255,255,255,${(.45 + .5 * r() * (1 - q * .6)).toFixed(2)})`; g.fillRect(x - s / 2, y - s / 2, s, s);
        }
      }
      return c;
    }
    const newShoot = S => { const dir = R() < .5 ? 1 : -1, x = S.W * (dir > 0 ? rnd(.02, .4) : rnd(.6, .98)); return { x, y: S.H * rnd(.04, .3), dx: dir * Math.cos(.45), dy: Math.sin(.45), t: 0, life: .9, len: G.u * rnd(10, 16) }; };
    const newWarp = (rgb, inf) => ({ t: 0, rgb, inf, st: Array.from({ length: 140 }, () => ({ a: R() * Math.PI * 2, r: rnd(.015, .3), v: rnd(.6, 1.5), w: rnd(.6, 1.6) })) });
    const st = stage(layer, 'wsw', {
      layout(S) {
        const portrait = S.H > S.W * 1.1, W = S.W, H = S.H, u = clamp(Math.min(W, H) / 100, 3.6, 11), D = S.dark;
        G = portrait ? { portrait, u, vp: { x: W * .68, y: H * .2 }, nx: W * .3, ny: H * 1.06, hw: W * .62, bx: -W * .06, by: H * .05 }
          : { portrait, u, vp: { x: W * .72, y: H * .36 }, nx: W * .2, ny: H * 1.08, hw: W * .32, bx: -W * .05, by: H * .07 };
        G.rG = Math.min(W, H) * (portrait ? .28 : .25);
        G.k = Math.min(root.devicePixelRatio || 1, 1.5);
        for (const e of els) e.remove();
        els.length = 0;
        // deux couches d'étoiles, chacune en deux copies qui se relaient (l'une s'ouvre et s'efface pendant que l'autre
        // apparaît) : un voyage sans fin, sans saut
        G.star = [];
        for (const [n, seed, big, per, amp] of [[Math.round(W * H / 5200), 11, false, 70, .4], [Math.round(W * H / 16000), 29, true, 34, .8]]) for (const off of [0, .5]) {
          const el = put(stars(S, n, seed + off * 10, big), 'wsw-stars', `left:0;top:0;width:${W}px;height:${H}px;transform-origin:${G.vp.x.toFixed(0)}px ${G.vp.y.toFixed(0)}px;opacity:0;`);
          G.star.push({ el, per, amp, off });
        }
        G.spiral = spiral(Math.round(G.rG * 2 * G.k));
        G.edge = D ? halo('196,222,255') : halo('104,86,214');
        G.spark = D ? halo('255,236,206') : halo('170,90,200');
        if (motes.length !== 46) motes = Array.from({ length: 46 }, () => ({ l: rnd(-.85, .85), z0: rnd(0, SPAN), ph: rnd(0, 7), sp: rnd(1.5, 4), s: rnd(.5, 1) }));
        sweeps = sweeps.filter(s => !s.frozen);
        calmEl(layer, S, D ? '4,5,18' : '232,230,248', D ? .55 : .74);
      },
      paint(S, g) {
        const { u, vp } = G, W = S.W, H = S.H, D = S.dark, r = seeded(7), add = D ? 'lighter' : 'source-over';
        const sky = g.createLinearGradient(0, 0, 0, H);
        (D ? [[0, '#02030c'], [.45, '#070a22'], [.8, '#110e33'], [1, '#1a1240']] : [[0, '#8f98d6'], [.45, '#b4b5e4'], [.8, '#d3c8e8'], [1, '#e2d0e6']]).forEach(([q, c]) => sky.addColorStop(q, c));
        g.fillStyle = sky; g.fillRect(0, 0, W, H);
        starfield(g, W, H, Math.round(W * H / (D ? 2600 : 5000)), 41, D ? '230,236,255' : '70,72,140', D ? .55 : .4);
        // les nébuleuses : des nuages de lueur douce, magenta en haut à droite, bleu-vert à gauche
        const neb = (x0, y0, rx, ry, rgb, a, seed) => { const rn = seeded(seed); for (let i = 0; i < 18; i++) { const x = x0 + (rn() - .5) * rx * 1.6, y = y0 + (rn() - .5) * ry * 1.6, rr = Math.min(rx, ry) * (.35 + rn() * .6); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); } };
        g.globalCompositeOperation = add;
        neb(W * (G.portrait ? .12 : .1), H * (G.portrait ? .08 : .12), W * .16, H * .16, D ? '196,70,190' : '255,160,215', D ? .06 : .16, 3);
        neb(W * (G.portrait ? .9 : .94), H * (G.portrait ? .5 : .62), W * .14, H * .2, D ? '50,170,215' : '140,205,235', D ? .055 : .16, 5);
        neb(W * .45, H * .08, W * .12, H * .08, D ? '110,90,230' : '190,170,250', D ? .04 : .12, 8);
        // la Voie lactée : une bande qui monte du point de fuite vers le haut à gauche ; une lueur, des milliers d'étoiles
        // et des bandes de poussière sombre, comme sur une photo de nuit
        const th = G.portrait ? -1.3 : -1.1, dx = Math.cos(th), dy = Math.sin(th), nx = -dy, ny = dx, Lm = Math.hypot(W, H) * 1.05, bw = u * (G.portrait ? 12 : 16);
        for (let i = 0; i < 30; i++) {
          const q = i / 30, x = vp.x + dx * Lm * q, y = vp.y + dy * Lm * q, rr = bw * (1 + q * .8) * (1.3 + r() * .6), warm = q < .25;
          g.save(); g.translate(x + nx * bw * (r() - .5) * .6, y + ny * bw * (r() - .5) * .6); g.rotate(th); g.scale(1, .55);
          const gr = g.createRadialGradient(0, 0, 0, 0, 0, rr); gr.addColorStop(0, D ? `rgba(${warm ? '255,226,196' : '176,190,255'},${warm ? .09 : .055})` : `rgba(255,255,255,${warm ? .3 : .22})`); gr.addColorStop(1, 'rgba(176,190,255,0)');
          g.fillStyle = gr; g.fillRect(-rr, -rr, rr * 2, rr * 2); g.restore();
        }
        for (let i = 0; i < W * H / 420; i++) {
          const q = r(), o = gauss() * bw * (.7 + q * .6), x = vp.x + dx * Lm * q + nx * o, y = vp.y + dy * Lm * q + ny * o, s = r() < .1 ? 1.6 : 1;
          g.fillStyle = D ? `rgba(225,232,255,${(.2 + .55 * r()).toFixed(2)})` : `rgba(${r() < .5 ? '255,255,255' : '80,80,150'},${(.25 + .4 * r()).toFixed(2)})`; g.fillRect(x, y, s, s);
        }
        g.globalCompositeOperation = 'source-over';
        if (D) for (let i = 0; i < 26; i++) {
          const q = .05 + i / 26 * .8, o = bw * (.15 + .25 * Math.sin(q * 9)), x = vp.x + dx * Lm * q + nx * o, y = vp.y + dy * Lm * q + ny * o, rr = bw * (.3 + r() * .35) * (1 + q * .6);
          g.save(); g.translate(x, y); g.rotate(th + (r() - .5) * .4); g.scale(1, .4);
          const gr = g.createRadialGradient(0, 0, 0, 0, 0, rr); gr.addColorStop(0, 'rgba(4,5,18,.5)'); gr.addColorStop(1, 'rgba(4,5,18,0)');
          g.fillStyle = gr; g.fillRect(-rr, -rr, rr * 2, rr * 2); g.restore();
        }
        // le cœur de la galaxie au point de fuite, là où la route se perd
        g.globalCompositeOperation = add;
        const cg = g.createRadialGradient(vp.x, vp.y, 0, vp.x, vp.y, G.rG * 1.4);
        cg.addColorStop(0, D ? 'rgba(255,240,218,.5)' : 'rgba(255,255,255,.85)'); cg.addColorStop(.2, D ? 'rgba(255,214,190,.16)' : 'rgba(255,246,250,.45)'); cg.addColorStop(1, 'rgba(255,214,190,0)');
        g.save(); g.translate(vp.x, vp.y); g.scale(1, .6); g.translate(-vp.x, -vp.y); g.fillStyle = cg; g.fillRect(vp.x - G.rG * 1.4, vp.y - G.rG * 1.4, G.rG * 2.8, G.rG * 2.8); g.restore();
        // la route : un ruban lumineux (trois épaisseurs, la plus fine au milieu), ses deux bords, sa poussière d'étoiles
        const lin = (a0, a1, rgb0, rgb1) => { const gr = g.createLinearGradient(cx(1), cy(1), vp.x, vp.y); gr.addColorStop(0, `rgba(${rgb0},${a0})`); gr.addColorStop(1, `rgba(${rgb1},${a1})`); return gr; };
        // le ruban : huit épaisseurs de plus en plus fines, peintes à basse définition puis agrandies (une lueur douce ;
        // trois épaisseurs nettes faisaient des bandes de dessin vectoriel)
        {
          const q = .3, rc = sprite(W * q, H * q), rg = rc.getContext('2d');
          rg.scale(q, q); rg.globalCompositeOperation = add;
          const lin2 = (a0, a1, rgb0, rgb1) => { const gr = rg.createLinearGradient(cx(1), cy(1), vp.x, vp.y); gr.addColorStop(0, `rgba(${rgb0},${a0})`); gr.addColorStop(1, `rgba(${rgb1},${a1})`); return gr; };
          for (let i = 0; i < 8; i++) { const k = 1 - i / 8.5; ribbon(rg, 0, 1, k); rg.fillStyle = D ? lin2(.025, .085, i < 4 ? '110,140,255' : '200,220,255', '255,232,210') : lin2(.08, .14, '255,255,255', '255,252,255'); rg.fill(); }
          g.globalCompositeOperation = 'source-over'; g.drawImage(rc, 0, 0, W, H); g.globalCompositeOperation = add;
        }
        g.lineWidth = Math.max(1, u * .14);
        for (const sd of [-1, 1]) {
          g.beginPath(); for (let i = 0; i <= 40; i++) { const p = pOf(i / 40); i ? g.lineTo(cx(p) + sd * G.hw * p, cy(p)) : g.moveTo(cx(p) + sd * G.hw * p, cy(p)); }
          g.strokeStyle = D ? lin(.5, .25, '170,200,255', '255,230,210') : lin(.6, .35, '104,86,214', '150,110,220'); g.stroke();
        }
        for (let i = 0; i < 420; i++) {
          const s = 1 - Math.pow(r(), 1.6), p = pOf(s), l = (r() * 2 - 1) * .95, x = cx(p) + G.hw * p * l, y = cy(p) + (r() - .5) * u * .3, sz = r() < .15 ? 1.6 : 1;
          g.fillStyle = D ? `rgba(220,232,255,${(.25 + .55 * r()).toFixed(2)})` : `rgba(96,84,190,${(.2 + .35 * r()).toFixed(2)})`; g.fillRect(x, y, sz, sz);
        }
        g.globalCompositeOperation = 'source-over';
      },
      update(S, dt) {
        hue += dt * 110;
        // le voyage : plus vite pendant un saut en vitesse lumière
        let boost = 0;
        for (const w of warps) { w.t += dt; boost = Math.max(boost, w.t < .2 ? w.t / .2 : w.t < 1.1 ? 1 : Math.max(0, 1 - (w.t - 1.1) / .6)); }
        warps = warps.filter(w => w.t < 1.8);
        travel += dt * (1 + 16 * boost * boost);
        for (const s of sweeps) {
          if (s.frozen) continue;
          s.t += dt;
          if (s.wave && !s.hit && s.t >= s.dip + s.dur) {
            s.hit = true;
            flares.push({ t: 0, rgb: s.rgb, inf: s.inf, glow: s.glow, spr: tinted(G.spiral, s.inf ? (g, c) => { const gr = g.createLinearGradient(0, 0, c.width, c.height); for (let i = 0; i <= 6; i++) gr.addColorStop(i / 6, `rgba(${hslRGB(i * 60, 90, S.dark ? 66 : 45)},.75)`); return gr; } : `rgba(${s.rgb},${S.dark ? .55 : .85})`, 'source-atop') });
            if (s.warp) warps.push(newWarp(s.rgb, s.inf));
          }
        }
        sweeps = sweeps.filter(s => s.frozen || s.t < s.dip + s.dur + 5);
        for (const f of flares) f.t += dt;
        flares = flares.filter(f => f.t < 4.2);
        if (flick && (flick.t += dt) > flick.dur) flick = null;
        if (shoot) { if ((shoot.t += dt) > shoot.life) { shoot = null; nextShoot = S.T + rnd(7, 15); } } else if (S.T > nextShoot) shoot = newShoot(S);
      },
      draw(S, g) {
        const D = S.dark, T = S.T, W = S.W, H = S.H, { u, vp } = G, add = D ? 'lighter' : 'source-over';
        // 1. les couches d'étoiles s'ouvrent depuis le point de fuite (seulement transform et opacity)
        for (const L of G.star) { const f = ((travel / L.per + L.off) % 1 + 1) % 1; setSt(L.el, 'transform', `scale(${(1 + L.amp * f).toFixed(4)})`); setSt(L.el, 'opacity', Math.sin(Math.PI * f).toFixed(3)); }
        // 2. l'étoile filante
        if (shoot) {
          const q = shoot.t / shoot.life, x = shoot.x + shoot.dx * u * 40 * q, y = shoot.y + shoot.dy * u * 40 * q, a = Math.sin(Math.PI * q) * (1 - .7 * quiet(S, x, y)), gr = g.createLinearGradient(x, y, x - shoot.dx * shoot.len, y - shoot.dy * shoot.len);
          gr.addColorStop(0, D ? `rgba(255,255,255,${(a * .9).toFixed(3)})` : `rgba(80,70,170,${(a * .8).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.strokeStyle = gr; g.lineWidth = Math.max(1, u * .16); g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - shoot.dx * shoot.len, y - shoot.dy * shoot.len); g.stroke();
        }
        // 3. l'état de la route : le creux de l'anticipation, le front de lumière de chaque tirage, le clignotement de Trash
        let dim = 0;
        const sw = sweeps.map(s => {
          if (s.frozen) return { s, f: 1, A: s.k };
          const t = s.t - s.dip;
          if (t < 0) { dim = Math.max(dim, s.t / s.dip); return null; }
          if (t < .25) dim = Math.max(dim, 1 - t / .25);
          return { s, f: ease(Math.min(1, t / s.dur)), A: s.k * (t < s.dur ? 1 : Math.exp(-(t - s.dur) / 1.7)), run: t < s.dur };
        }).filter(x => x && x.A > .01);
        const fl = flick ? flick.t / flick.dur : 0;
        if (flick) {
          const da = Math.sin(Math.PI * Math.min(1, fl * 1.3)), rv = G.rG * 1.1, dg = g.createRadialGradient(vp.x, vp.y, 0, vp.x, vp.y, rv);
          dg.addColorStop(0, D ? `rgba(3,4,14,${(.75 * da).toFixed(3)})` : `rgba(120,118,160,${(.5 * da).toFixed(3)})`); dg.addColorStop(1, 'rgba(3,4,14,0)');
          g.fillStyle = dg; g.fillRect(vp.x - rv, vp.y - rv, rv * 2, rv * 2);
          ribbon(g, 0, 1, 1.06); g.fillStyle = D ? `rgba(3,4,14,${(.6 * da).toFixed(3)})` : `rgba(150,148,190,${(.45 * da).toFixed(3)})`; g.fill();
        }
        g.globalCompositeOperation = add;
        // le ruban allumé de près jusqu'au front
        for (const { s, f, A } of sw) {
          if (f < .005) continue;
          // le ruban allumé s'efface en douceur juste après le front (un bord net faisait une dalle) ; le dégradé est
          // vertical, comme la coupe du ruban (en diagonale, il laissait un bord droit visible)
          const fe = Math.min(1, f + .07), pe = pOf(fe), rgb = s.inf ? hslRGB(hue, 90, D ? 62 : 45) : s.rgb, gr = g.createLinearGradient(0, cy(1), 0, cy(pe));
          gr.addColorStop(0, `rgba(${rgb},${(A * (D ? .22 : .14)).toFixed(3)})`); gr.addColorStop(f / fe, `rgba(${rgb},${(A * (D ? .6 : .4)).toFixed(3)})`); gr.addColorStop(1, `rgba(${rgb},0)`);
          ribbon(g, 0, fe, .95, 20); g.fillStyle = gr; g.fill();
        }
        // 4. les lumières des bords (elles viennent vers nous) et la poussière d'étoiles de la route
        const base = (D ? .95 : .85) * (1 - .6 * dim);
        for (let j = 0; j < NL; j++) {
          const z = 1 + ((j / NL * SPAN - travel * V) % SPAN + SPAN) % SPAN, p = 1 / z, sl = sOf(p), far = clamp((ZMAX - z) / 5, 0, 1), s = Math.max(1.4, u * (2.2 * p + .3));
          const fk = flick ? (hash2(j, Math.floor(flick.t * 14)) < .6 * (1 - fl) ? .08 : 1 - .5 * Math.sin(Math.PI * fl)) : 1;
          let lit = 0, top = null;
          for (const x of sw) { const v = x.A * clamp((x.f - sl) / .05, 0, 1) * (x.run ? 1 + 1.2 * clamp(1 - (x.f - sl) / .1, 0, 1) : 1); if (v > lit) { lit = v; top = x.s; } }
          for (const sd of [-1, 1]) {
            const x = cx(p) + sd * G.hw * p, y = cy(p);
            if (y > H + s * 2) continue;
            g.globalAlpha = Math.min(1, base * far * fk); g.drawImage(G.edge, x - s, y - s, s * 2, s * 2);
            if (D) { g.globalAlpha *= .9; g.drawImage(WHITE, x - s * .4, y - s * .4, s * .8, s * .8); }
            if (lit > .02) { g.globalAlpha = Math.min(1, lit * far); const s2 = s * 3; g.drawImage(top.inf ? WHITE : top.glow, x - s2, y - s2, s2 * 2, s2 * 2); }
          }
        }
        for (const m of motes) {
          const z = 1 + ((m.z0 - travel * V) % SPAN + SPAN) % SPAN, p = 1 / z, x = cx(p) + G.hw * p * m.l, y = cy(p), s = Math.max(.8, u * .7 * p * m.s), tw = .5 + .5 * Math.sin(T * m.sp + m.ph);
          if (y > H + s) continue;
          g.globalAlpha = Math.min(1, (D ? .8 : .7) * tw * clamp((ZMAX - z) / 5, 0, 1) * (1 - .6 * dim) * (flick ? 1 - .7 * Math.sin(Math.PI * fl) : 1)); g.drawImage(G.spark, x - s, y - s, s * 2, s * 2);
        }
        g.globalAlpha = 1;
        // le front : une tache de la couleur qui court sur la route ; arrivé au bout, le point de fuite s'allume et retombe
        for (const { s, f, A, run } of sw) {
          if (s.frozen) continue;
          const p = pOf(f), w = Math.max(u * 2, G.hw * p * 1.6), t = s.t - s.dip;
          if (run && !s.wave) { g.globalAlpha = Math.min(1, A * 1.2); g.drawImage(s.inf ? WHITE : s.glow, cx(p) - w, cy(p) - w * .45, w * 2, w * .9); }
          const e = t < s.dur ? 0 : Math.min(1, (t - s.dur) / .15) * Math.exp(-(t - s.dur) / 1.8), rv = G.rG * (.45 + .7 * s.k);
          if (e > .01) { g.globalAlpha = Math.min(1, e * (.55 + .45 * s.k) * (D ? 1 : .85)); g.drawImage(s.inf ? WHITE : s.glow, vp.x - rv, vp.y - rv * .6, rv * 2, rv * 1.2); }
        }
        g.globalAlpha = 1;
        // 5. la vague de lumière (Mythic+) : une barre de la couleur en travers de la route, qui court jusqu'au point de fuite
        for (const { s, f, A, run } of sw) {
          if (!s.wave || !run) continue;
          const p = pOf(f), x = cx(p), y = cy(p), w = G.hw * p * 1.2, rgb = s.inf ? hslRGB(hue, 90, D ? 62 : 45) : s.rgb;
          g.strokeStyle = `rgba(${rgb},${Math.min(1, A).toFixed(3)})`; g.lineWidth = Math.max(1.5, u * 1.1 * p); g.lineCap = 'round';
          g.beginPath(); g.moveTo(x - w, y); g.lineTo(x + w, y); g.stroke();
          g.globalAlpha = Math.min(1, A); g.drawImage(s.inf ? WHITE : s.glow, x - w * 1.5, y - w * .5, w * 3, w); g.globalAlpha = 1;
        }
        // 6. la galaxie spirale au point de fuite (Mythic+) : elle s'ouvre avec un dépassement, tourne, s'efface ; un éclair
        // et une onde de choc au moment où la vague arrive
        for (const f of flares) {
          const t = f.t, sc = .15 + .85 * easeOutBack(Math.min(1, t / .8)), a = (t < .1 ? t / .1 : t < 2.2 ? 1 : Math.max(0, 1 - (t - 2.2) / 2)) * (D ? .95 : .9), rG = G.rG, rgb = f.inf ? hslRGB(hue, 90, D ? 62 : 45) : f.rgb;
          g.save(); g.translate(vp.x, vp.y); g.scale(1, .42); g.rotate(-T * .35 - t * .6); g.scale(sc, sc); g.globalAlpha = a; g.drawImage(f.spr, -rG, -rG, rG * 2, rG * 2); g.restore();
          const fl2 = Math.max(0, 1 - t / .55);
          if (fl2 > 0) { g.globalAlpha = fl2 * (D ? 1 : .8); const s = rG * (.6 + .9 * t); g.drawImage(f.inf ? WHITE : f.glow, vp.x - s, vp.y - s * .6, s * 2, s * 1.2); if (D) { g.globalAlpha = fl2 * .8; g.drawImage(WHITE, vp.x - s * .4, vp.y - s * .3, s * .8, s * .6); } }
          const rq = Math.min(1, t / 1.2), ra = Math.max(0, 1 - rq);
          if (ra > 0) { g.globalAlpha = 1; g.strokeStyle = `rgba(${rgb},${(ra * .8).toFixed(3)})`; g.lineWidth = Math.max(1, u * .5 * ra); const rr = rG * (.25 + 2.6 * easeOut(rq)); ell(g, vp.x, vp.y, rr, rr * .42); g.stroke(); }
          g.globalAlpha = 1;
        }
        // 7. le saut en vitesse lumière (Divine+) : des traînées partent du point de fuite et accélèrent
        for (const w of warps) {
          const t = w.t, env = t < .15 ? t / .15 : t < 1.1 ? 1 : Math.max(0, 1 - (t - 1.1) / .6), Rm = Math.hypot(W, H), rgb = w.inf ? hslRGB(hue, 90, D ? 66 : 45) : w.rgb;
          if (env < .01) continue;
          g.lineCap = 'round';
          for (const [col, wk] of [[`rgba(${rgb},${(env * .75).toFixed(3)})`, 1.6], [D ? `rgba(255,255,255,${(env * .9).toFixed(3)})` : `rgba(60,50,140,${(env * .7).toFixed(3)})`, .55]]) {
            g.strokeStyle = col; g.lineWidth = Math.max(.8, u * .22 * wk); g.beginPath();
            for (const s of w.st) {
              const r0 = s.r + s.v * (.2 * t + 1.1 * t * t), len = (.015 + .3 * Math.min(1, t / .9)) * s.v, ca = Math.cos(s.a), sa = Math.sin(s.a);
              if (r0 * Rm > Rm) continue;
              g.moveTo(vp.x + ca * r0 * Rm, vp.y + sa * r0 * Rm * .8); g.lineTo(vp.x + ca * (r0 + len) * Rm, vp.y + sa * (r0 + len) * Rm * .8);
            }
            g.stroke();
          }
        }
        g.globalCompositeOperation = 'source-over';
      },
      roll(S, tier, n, rank) {
        rank = rank == null ? 1 : rank;
        const D = S.dark, inf = tier === 'infinite', rgb = wrTone(tierRGB(tier, hue), D), k = PULSE_K[Math.max(0, Math.min(10, rank))];
        // image fixe : la route reste allumée de la couleur du dernier tirage, sans animation
        if (S.still) { sweeps = rank >= 1 ? [{ frozen: true, k: k * .6, rgb, glow: halo(rgb), inf: false }] : []; return; }
        if (rank <= 0) { flick = { t: 0, dur: 2.2 }; return; }
        sweeps.push({ t: 0, k, rgb, inf, glow: inf ? WHITE : halo(rgb), wave: rank >= 6, warp: rank >= 8, dur: rank >= 6 ? 1.1 : 1.5, dip: .16 });
        if (sweeps.length > 3) sweeps.shift();
      },
      stop() { for (const e of els) e.remove(); const c = layer.querySelector(':scope > .wcalm'); if (c) c.remove(); },
      debug(S, what) { if (what in TIER_N) st.roll(what, 1, TIER_N[what]); return { sweeps: sweeps.length, flares: flares.length, warps: warps.length, flick: !!flick }; },
    });
    return st;
  };

  /* ===============================================================================================================
   * Fête d'hiver (2026-11-12) : Maple → Snow (idée de Big Sexy, limité Noël) et Aurora Village (récompense de la route
   * d'hiver). Même échafaudage (stage) et mêmes calques composés (putter, setSt) que les fonds de la route d'XP : le décor
   * est peint une fois par mise en page, à chaque image on ne fait que bouger des calques (transform, opacity) et dessiner
   * les petites choses qui tombent sur le canevas du dessus.
   */
  const smooth01 = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  // une feuille d'érable (cinq lobes pointus et la tige), centrée, de rayon 1
  const MAPLE = [[0, -1], [.14, -.62], [.4, -.78], [.34, -.36], [.86, -.5], [.72, -.16], [.94, .04], [.5, .1], [.56, .4], [.12, .24]];
  function mapleLeaf(g, x, y, s, a) {
    g.save(); g.translate(x, y); g.rotate(a || 0); g.scale(s, s);
    g.beginPath(); g.moveTo(0, -1);
    for (const [px, py] of MAPLE) g.lineTo(px, py);
    g.lineTo(0, .3);
    for (let i = MAPLE.length - 1; i >= 0; i--) g.lineTo(-MAPLE[i][0], MAPLE[i][1]);
    g.closePath(); g.fill();
    g.lineWidth = .09; g.strokeStyle = g.fillStyle; g.beginPath(); g.moveTo(0, .2); g.lineTo(.05, .85); g.stroke();
    g.restore();
  }
  // un flocon : un point doux ; en thème clair, avec un fin bord gris (sinon invisible sur un ciel pâle)
  const snowFlakeSpr = light => { const c = sprite(24, 24), g = c.getContext('2d'), gr = g.createRadialGradient(12, 12, 0, 12, 12, 12); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.9)'); gr.addColorStop(light ? .62 : .7, light ? 'rgba(105,120,148,.7)' : 'rgba(235,242,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 24, 24); return c; };
  // Le départ de la saison de Maple → Snow : la première pose du fond dans cette page. Changer de fond puis revenir ne remet
  // pas l'automne ; recharger la page, si (demandé ainsi). mapleSkip : des minutes ajoutées, pour les films de vérification.
  let mapleT0 = 0, mapleSkip = 0;
  // Saison gardée (idée de perry pinkleton, 2026-11-18 : « garder l'automne ou l'hiver pour aller avec mon skin ») :
  // réglage du site (Store.settings.mapleHold), posé par setMapleHold. 'autumn' : l'érable plein, ses feuilles tombent ;
  // 'winter' : branches nues, neige tombée et qui tombe, avant le soleil et la fonte. null : la saison avance.
  let mapleHold = null;
  const MAPLE_HOLD = { autumn: .5, winter: 26 };
  // La saison selon les minutes passées sur la page : a le feuillage (1 plein, 0 nu), w l'hiver (ciel gris, neige qui
  // tombe), d l'épaisseur de neige au sol, s le soleil (le ciel se dégage, la neige se met à fondre un peu). Plafonnée :
  // après ~38 minutes, plus rien ne change.
  function mapleSeason(m) {
    const a = 1 - smooth01((m - 1.5) / 9), w = smooth01((m - 4) / 8), s = smooth01((m - 32) / 6);
    return { m, a, w, s, d: smooth01((m - 6) / 16) * (1 - .25 * s) };
  }

  /* ---------------------------------------------------------------------------------------------------------------
   * 🍁 Maple → Snow (idée de Big Sexy, 2026-11-06 ; Fête d'hiver, 2026-11-12) : un grand érable rouge et or au bord d'un
   * pré, une clôture de bois, des collines au loin. Ses feuilles tombent en tournoyant. Plus on reste sur la page, plus la
   * saison avance : l'arbre se dénude grappe par grappe (chaque grappe qui disparaît lâche ses feuilles), les feuilles
   * mortes couvrent le pré, le ciel se couvre et la neige se met à tomber, blanchit les collines puis monte au sol, sur les
   * branches et la clôture. Enfin le ciel se dégage (le soleil le jour, la lune et les étoiles la nuit) : la neige
   * scintille et commence à fondre (des paquets glissent des branches, des gouttes tombent). Un bon tirage (Rare+) fait
   * passer un coup de vent : des feuilles ou de la poudreuse s'envolent de l'arbre.
   * Sombre : un soir d'automne sous une lune rousse, puis la nuit d'hiver ; clair : un après-midi doré, puis un jour gris.
   * Tout ce qui ne tombe pas est peint une fois (calques) ; à chaque image, seulement les opacités et ce qui tombe.
   */
  SCENES.maplesnow = layer => {
    const R = Math.random;
    if (!mapleT0) mapleT0 = performance.now();
    const minutes = () => (MAPLE_HOLD[mapleHold] !== undefined ? MAPLE_HOLD[mapleHold] : Math.min(45, (performance.now() - mapleT0) / 60000 + mapleSkip));
    let G = {}, P = mapleSeason(minutes()), leaves = [], flakes = [], chunks = [], puffs = [], drops = [], gust = null;
    let shown = -1, shownAt = -9, calmKey = '', nextChunk = 6, nextDrop = 2, wind = 0, timer = 0;
    const els = [], put = putter(layer, 'wmp-fg', els);
    const LEAF_COLS = ['#c0392b', '#e0661c', '#f2a516', '#d35400', '#a93226', '#e8b923'];
    // un calque peint (canevas) de toute la largeur, de top à top + h ; q : sa définition (plafonnée : il ne fait que
    // glisser ou s'effacer, le navigateur le compose tel quel)
    const lay = (S, cls, top, h, q) => {
      const k = q || Math.min(root.devicePixelRatio || 1, 1.25), c = sprite(S.W * k, h * k), g = c.getContext('2d');
      g.scale(k, k); g.translate(0, -top);
      put(c, cls, `left:0;top:${top.toFixed(0)}px;width:${S.W}px;height:${h.toFixed(0)}px;opacity:0;`);
      return { c, g, top, h };
    };
    // les sprites : une feuille par couleur, un flocon (avec un fin bord gris en thème clair, sinon invisible sur un ciel pâle)
    const leafSpr = LEAF_COLS.map(col => { const c = sprite(36, 36), g = c.getContext('2d'); g.fillStyle = col; mapleLeaf(g, 18, 18, 16); g.globalCompositeOperation = 'source-atop'; const gr = g.createLinearGradient(0, 0, 36, 36); gr.addColorStop(0, 'rgba(255,235,170,.35)'); gr.addColorStop(1, 'rgba(60,10,0,.35)'); g.fillStyle = gr; g.fillRect(0, 0, 36, 36); return c; });
    const FLAKE = { d: snowFlakeSpr(false), l: snowFlakeSpr(true) };
    const GLOW = halo('255,255,255');

    // une grappe de feuilles (6 variantes, peintes une fois par mise en page) : une boule de petites feuilles d'érable,
    // plus claires en haut à gauche (le soleil), plus sombres en bas
    // une couleur dominante par grappe (la variété vient d'une grappe à l'autre, comme sur un vrai érable : des plaques
    // rouges, des plaques dorées) ; une première version tirait chaque feuille au hasard et faisait des paillettes
    const PALS = ['#c0392b', '#d9541e', '#e8851c', '#a93226', '#f0a51c', '#b8401c'];
    function clusterSpr(n, D, seed) {
      const k = Math.min(root.devicePixelRatio || 1, 1.25), c = sprite(n * k, n * k), g = c.getContext('2d'), r = seeded(seed * 13 + 1), col = PALS[seed % PALS.length];
      g.scale(k, k);
      const m = n / 2, leavesAt = [];
      for (let i = 0; i < 24; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * m * .58; leavesAt.push([m + Math.cos(a) * d, m + Math.sin(a) * d * .82]); }
      // du fond (en bas à droite, à l'ombre) vers le devant (en haut à gauche, au soleil)
      leavesAt.sort((p, q) => (q[0] + q[1]) - (p[0] + p[1]));
      for (const [x, y] of leavesAt) {
        const lit = clamp(.5 - (x - m + y - m) / n * .9, 0, 1);
        g.fillStyle = D ? mixHex(col, lit > .55 ? '#ff9a5a' : '#140510', lit > .55 ? (lit - .55) * .5 : .45 - lit * .3) : mixHex(col, lit > .5 ? '#ffe6a8' : '#2e0a06', lit > .5 ? (lit - .5) * .7 : (.5 - lit) * .6);
        mapleLeaf(g, x, y, n * (.13 + r() * .05), r() * 6.3);
      }
      return c;
    }
    // une branche d'érable : un arbre de segments (seedé : le même à chaque mise en page), le tronc épais qui s'évase
    function growTree(S) {
      const { th, tx, base } = G, u0 = G.u, r = seeded(11), segs = [], tips = [];
      const grow = (x, y, ang, len, wd, depth) => {
        const bend = (r() - .5) * .3, xm = x + Math.cos(ang + bend) * len * .5, ym = y + Math.sin(ang + bend) * len * .5;
        const x1 = xm + Math.cos(ang) * len * .5, y1 = ym + Math.sin(ang) * len * .5;
        segs.push({ x, y, xm, ym, x1, y1, wd, depth, ang });
        if (depth >= 6 || len < th * .04) { tips.push([x1, y1]); return; }
        const n = depth === 0 ? 3 : 2 + (r() < .4 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const spread = (n > 1 ? i / (n - 1) - .5 : 0) * (depth === 0 ? 1.7 : depth < 3 ? 1.25 : 1) + (r() - .5) * .4;
          // les branches remontent vers la lumière : un érable a une couronne ronde, pas un parapluie
          const up = depth < 2 ? 0 : (-Math.PI / 2 - (ang + spread)) * .15;
          grow(x1, y1, ang + spread + up, len * (.7 + r() * .14), Math.max(wd * .62, u0 * .12), depth + 1);
        }
      };
      grow(tx, base, -Math.PI / 2 + (r() - .5) * .06, th * .3, th * .07, 0);
      return { segs, tips };
    }
    function paintSky(g, S, kind) {
      const { u, gy } = G, W = S.W, H = S.H, D = S.dark, sky = g.createLinearGradient(0, 0, 0, gy);
      const stops = kind === 'a' ? (D ? [[0, '#16132e'], [.45, '#33244d'], [.78, '#7a3b4a'], [1, '#c8683e']] : [[0, '#8cbfe6'], [.5, '#c4dcec'], [.85, '#f3dfba'], [1, '#f6cf98']])
        : kind === 'w' ? (D ? [[0, '#0e1528'], [.55, '#1d2943'], [1, '#33405c']] : [[0, '#a7b1c2'], [.55, '#c7ced9'], [1, '#e2e5ea']])
          : (D ? [[0, '#050b1f'], [.6, '#0f1d3d'], [1, '#22355c']] : [[0, '#4f9fe6'], [.55, '#9fcdf3'], [1, '#e2f1fc']]);
      stops.forEach(([q, c]) => sky.addColorStop(q, c));
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      if (kind === 'a') {
        // l'astre bas : le soleil de l'après-midi (clair) ou une grosse lune rousse qui se lève (sombre), à gauche
        const sx = G.sun.x, sy = G.sun.y, hr = Math.max(W, H) * (D ? .22 : .32), hg = g.createRadialGradient(sx, sy, 0, sx, sy, hr);
        hg.addColorStop(0, D ? 'rgba(255,170,110,.45)' : 'rgba(255,236,190,.85)'); hg.addColorStop(.12, D ? 'rgba(255,140,90,.18)' : 'rgba(255,226,170,.4)'); hg.addColorStop(1, 'rgba(255,200,150,0)');
        g.fillStyle = hg; g.fillRect(0, 0, W, H);
        const dr = u * (D ? 3.4 : 2.6), dg = g.createRadialGradient(sx - dr * .2, sy - dr * .2, 0, sx, sy, dr);
        dg.addColorStop(0, D ? '#ffd7a8' : '#fffdf2'); dg.addColorStop(1, D ? '#e8875a' : '#ffe39a');
        g.fillStyle = dg; ell(g, sx, sy, dr, dr); g.fill();
        if (D) { g.fillStyle = 'rgba(160,80,60,.18)'; ell(g, sx + dr * .3, sy - dr * .2, dr * .28, dr * .22); g.fill(); ell(g, sx - dr * .35, sy + dr * .3, dr * .2, dr * .16); g.fill(); }
      } else if (kind === 'w') {
        // le ciel couvert : de longs bancs de nuages doux (peints à basse définition, le flou est gratuit)
        const r = seeded(31);
        for (let i = 0; i < 16; i++) {
          const x = r() * W, y = gy * (.08 + r() * .7), rx = W * (.18 + r() * .25), ry = rx * (.12 + r() * .08), gr = g.createRadialGradient(x, y, 0, x, y, rx);
          gr.addColorStop(0, D ? 'rgba(70,84,112,.5)' : 'rgba(150,160,176,.4)'); gr.addColorStop(1, 'rgba(120,130,150,0)');
          g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y); g.fillStyle = gr; g.fillRect(x - rx, y - rx, rx * 2, rx * 2); g.restore();
        }
      } else {
        const sx = G.hi.x, sy = G.hi.y, hr = Math.max(W, H) * (D ? .3 : .45), hg = g.createRadialGradient(sx, sy, 0, sx, sy, hr);
        hg.addColorStop(0, D ? 'rgba(200,215,255,.3)' : 'rgba(255,250,225,.9)'); hg.addColorStop(.1, D ? 'rgba(170,190,240,.12)' : 'rgba(255,248,215,.35)'); hg.addColorStop(1, 'rgba(200,220,255,0)');
        g.fillStyle = hg; g.fillRect(0, 0, W, H);
      }
    }
    // les collines et le pré, en automne (wi = false) ou sous la neige (wi = true) : même dessin, autres couleurs
    function paintLand(g, S, wi) {
      const { u, gy, ground, far, mid } = G, W = S.W, H = S.H, D = S.dark, r = seeded(5);
      const C = wi ? (D ? ['#4c5b7e', '#7e90b6', '#5f6f94', '#93a5c9', '#a9b9d8', '#6c7ea3'] : ['#c3cde0', '#eef3fa', '#d3dceb', '#f6f9fd', '#ffffff', '#d5e0ee'])
        : (D ? ['#2a2140', '#4a2f45', '#3a2a35', '#57323a', '#3a2a22', '#1f1712'] : ['#9aa6c4', '#c9b48a', '#b39a5c', '#c8a65a', '#a6984c', '#7b7334']);
      // [0] la crête lointaine (brume), [1] son haut éclairé, [2] la colline du milieu, [3] son haut, [4] le pré, [5] le bas du pré
      const ridge = (f, c0, c1) => { const gr = g.createLinearGradient(0, gy - u * 14, 0, gy + u * 2); gr.addColorStop(0, c1); gr.addColorStop(1, c0); g.fillStyle = gr; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, f(x)); g.lineTo(W, H); g.closePath(); g.fill(); };
      ridge(far, C[0], C[1]);
      // la forêt lointaine sur la crête : des houppiers rouges et or (automne) ou gris poudrés de blanc (hiver)
      const fc = wi ? (D ? ['#3b4766', '#46527a'] : ['#8d97aa', '#a3abbb']) : (D ? ['#5a2a35', '#6b3a30', '#4d2b3e'] : ['#c46a3a', '#d89a3c', '#b8503a', '#9c8a4a']);
      // une silhouette continue de houppiers sur la crête (des disques d'une seule couleur, fondus en une forme), puis des
      // plaques d'autres couleurs en automne, ou un givre clair sur le haut en hiver ; des disques séparés avec chacun sa
      // calotte de neige faisaient une rangée de galets
      const crowns = [];
      // trois rangs de houppiers (le premier, sur la crête, aux tailles très inégales : quelques grands arbres dépassent),
      // et la bande remplie jusqu'à la colline du milieu : une forêt, pas une guirlande
      for (let row = 0; row < 3; row++) for (let x = -u; x < W + u; x += u * (.45 + r() * .55)) {
        const big = row === 0 && r() < .18;
        crowns.push([x, far(x) + u * (.6 + row * 1.3 + r() * .6) - (big ? u * .8 : 0), u * (.55 + r() * .6 + (big ? .6 : 0) + row * .15)]);
      }
      g.fillStyle = fc[0]; g.beginPath(); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, far(x) + u * 1.2); g.lineTo(W, mid(W) + u); g.lineTo(0, mid(0) + u); g.closePath(); g.fill();
      const blob = (list, dy, k) => { g.beginPath(); for (const [x, y, rr] of list) { g.moveTo(x + rr * k, y + dy); g.ellipse(x, y + dy, rr * k, rr * 1.1 * k, 0, 0, Math.PI * 2); } g.fill(); };
      g.fillStyle = fc[0]; blob(crowns, 0, 1);
      if (wi) { g.save(); g.clip(); g.fillStyle = D ? 'rgba(170,186,220,.55)' : 'rgba(255,255,255,.85)'; blob(crowns, -u * .7, .9); g.restore(); }
      else for (let i = 1; i < fc.length; i++) { g.fillStyle = fc[i]; blob(crowns.filter(() => r() < .35), u * .15, .8); }
      ridge(mid, C[2], C[3]);
      ridge(ground, C[5], C[4]);
      // le pré : des touffes d'herbe (automne) ou des creux bleutés dans la neige (hiver)
      for (let i = 0; i < W / u * 2.2; i++) {
        const x = r() * W, y0 = ground(x), y = y0 + (H - y0) * Math.pow(r(), 1.6) + u * .4, s = u * (.4 + (y - y0) / (H - y0 + 1) * .8);
        if (wi) { g.fillStyle = D ? 'rgba(40,52,84,.18)' : 'rgba(150,170,205,.18)'; ell(g, x, y, s * 3, s * .5); g.fill(); continue; }
        g.strokeStyle = D ? 'rgba(20,14,10,.5)' : `rgba(${r() < .5 ? '96,90,36' : '150,130,60'},.6)`; g.lineWidth = Math.max(1, s * .18);
        g.beginPath(); for (let k = -1; k <= 1; k++) { g.moveTo(x + k * s * .3, y); g.lineTo(x + k * s * .7, y - s * (1.2 + r())); } g.stroke();
      }
    }
    // les feuilles mortes au pied de l'arbre (et poussées par le vent vers la gauche) : elles arrivent quand l'arbre se dénude
    function paintLitter(g, S) {
      const { u, ground, tx } = G, W = S.W, H = S.H, r = seeded(9), D = S.dark;
      for (let i = 0; i < 520; i++) {
        const near = r() < .6, x = near ? tx + gauss() * G.th * .4 : r() * W, y0 = ground(x), y = y0 + u * .3 + (H - y0) * Math.pow(r(), 1.3);
        if (x < -u || x > W + u) continue;
        g.globalAlpha = D ? .55 : .9; g.drawImage(leafSpr[Math.floor(r() * leafSpr.length)], x - u * .5, y - u * .35, u * (.8 + r() * .5), u * (.5 + r() * .35));
      }
      g.globalAlpha = 1;
    }
    // le tronc, les branches et la clôture (ce qui ne change pas avec les saisons)
    function paintStruct(g, S) {
      const { u, ground, tree, fence, base, tx } = G, D = S.dark;
      const bark = D ? '#1d1513' : '#4e3a2e', rim = D ? 'rgba(214,120,80,.45)' : 'rgba(190,160,130,.55)';
      g.lineCap = 'round'; g.lineJoin = 'round';
      // les racines qui s'évasent
      g.fillStyle = bark; g.beginPath(); g.moveTo(tx - G.th * .11, base + u * .3); g.quadraticCurveTo(tx - G.th * .04, base - u * .4, tx - G.th * .035, base - G.th * .12); g.lineTo(tx + G.th * .035, base - G.th * .12); g.quadraticCurveTo(tx + G.th * .04, base - u * .4, tx + G.th * .12, base + u * .3); g.closePath(); g.fill();
      for (const s of tree.segs) {
        g.strokeStyle = bark; g.lineWidth = s.wd; g.beginPath(); g.moveTo(s.x, s.y); g.quadraticCurveTo(s.xm, s.ym, s.x1, s.y1); g.stroke();
        if (s.depth < 3) { g.strokeStyle = rim; g.lineWidth = s.wd * .22; g.beginPath(); g.moveTo(s.x - s.wd * .3, s.y); g.quadraticCurveTo(s.xm - s.wd * .3, s.ym, s.x1 - s.wd * .25, s.y1); g.stroke(); }
      }
      // la clôture de bois : des piquets un peu de travers, deux lisses
      const wood = D ? '#241a17' : '#6b5040', woodHi = D ? 'rgba(160,100,80,.35)' : 'rgba(200,170,130,.6)';
      for (const p of fence) { g.fillStyle = wood; g.save(); g.translate(p.x, p.y); g.rotate(p.lean); g.fillRect(-u * .32, -p.h, u * .64, p.h + u * .6); g.fillStyle = woodHi; g.fillRect(-u * .32, -p.h, u * .16, p.h); g.restore(); }
      g.strokeStyle = wood; g.lineWidth = u * .42;
      for (const k of [.38, .72]) { g.beginPath(); fence.forEach((p, i) => (i ? g.lineTo(p.x, p.y - p.h * k) : g.moveTo(p.x, p.y - p.h * k))); g.stroke(); }
    }
    // la neige posée sur les branches presque horizontales, sur la clôture et au pied du tronc
    function paintStructSnow(g, S) {
      const { u, tree, fence } = G, D = S.dark, snow = D ? '#c7d4ec' : '#ffffff', shade = D ? 'rgba(90,110,150,.6)' : 'rgba(160,180,210,.7)';
      g.lineCap = 'round';
      for (const s of tree.segs) {
        const flat = Math.abs(Math.cos(s.ang));
        if (flat < .25 || s.depth > 5) continue;
        const t = Math.min(s.wd * .7, u * .9) * (.5 + flat * .6);
        for (const [col, dy, k] of [[shade, -s.wd * .35, 1.05], [snow, -s.wd * .5 - t * .2, 1]]) {
          g.strokeStyle = col; g.lineWidth = t * k; g.beginPath(); g.moveTo(s.x, s.y + dy); g.quadraticCurveTo(s.xm, s.ym + dy, s.x1, s.y1 + dy); g.stroke();
        }
      }
      for (const p of fence) { g.fillStyle = snow; ell(g, p.x + Math.sin(p.lean) * p.h, p.y - p.h - u * .15, u * .55, u * .38); g.fill(); }
      for (const k of [.38, .72]) { g.strokeStyle = snow; g.lineWidth = u * .3; g.beginPath(); fence.forEach((p, i) => (i ? g.lineTo(p.x, p.y - p.h * k - u * .3) : g.moveTo(p.x, p.y - p.h * k - u * .3))); g.stroke(); }
    }
    // la couche de neige au sol : son bord haut fait des congères (au pied du tronc, contre les piquets) ; elle monte en
    // glissant vers le haut à mesure que la neige s'épaissit
    function paintBlanket(g, S) {
      const { u, ground, tx, fence, snowH } = G, W = S.W, H = S.H, D = S.dark;
      const top = x => {
        let y = ground(x) - snowH * (.85 + .1 * Math.sin(x / W * Math.PI * 3.1 + .7) + .06 * Math.sin(x / W * Math.PI * 8.3 + 2.1));
        y -= snowH * 1.1 * Math.exp(-Math.pow((x - tx) / (G.th * .14), 2));
        // contre la clôture, une congère douce et continue (une bosse par piquet faisait des festons réguliers)
        if (fence.length) { const a = fence[0].x - u * 2, b = fence[fence.length - 1].x + u * 3; y -= snowH * .2 * smooth01((x - a) / (u * 4)) * smooth01((b - x) / (u * 5)); }
        return y;
      };
      G.snowTop = top;
      const gr = g.createLinearGradient(0, G.gy - snowH * 2, 0, H);
      (D ? [[0, '#b8c7e4'], [.35, '#90a3c9'], [1, '#5d6f98']] : [[0, '#ffffff'], [.4, '#eef3fb'], [1, '#d4def0']]).forEach(([q, c]) => gr.addColorStop(q, c));
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, H + 2); for (let x = 0; x <= W + 6; x += 6) g.lineTo(x, top(x)); g.lineTo(W, H + 2); g.closePath(); g.fill();
      // la lèvre éclairée de la congère, puis une ombre bleue juste dessous (l'épaisseur)
      g.strokeStyle = D ? 'rgba(225,235,255,.55)' : 'rgba(255,255,255,1)'; g.lineWidth = u * .35; g.beginPath(); for (let x = 0; x <= W + 6; x += 6) (x ? g.lineTo(x, top(x)) : g.moveTo(x, top(x))); g.stroke();
      g.strokeStyle = D ? 'rgba(60,76,120,.35)' : 'rgba(170,190,220,.45)'; g.lineWidth = u * .5; g.beginPath(); for (let x = 0; x <= W + 6; x += 6) (x ? g.lineTo(x, top(x) + u * .7) : g.moveTo(x, top(x) + u * .7)); g.stroke();
    }
    // le feuillage visible : les grappes dont le seuil est sous a (repeint seulement quand ce nombre change)
    function paintCanopy(n) {
      const cv = G.canopy, g = cv.g;
      g.clearRect(cv.x, cv.y, cv.w, cv.h);
      for (let i = 0; i < G.clusters.length; i++) { const c = G.clusters[i]; if (c.th >= n) continue; g.globalAlpha = c.al; g.drawImage(G.cspr[c.v], c.x - c.s / 2, c.y - c.s / 2, c.s, c.s); }
      g.globalAlpha = 1;
    }
    // une feuille qui se détache (de la grappe donnée, ou d'une grappe encore là)
    function dropLeaf(S, c, burst) {
      if (leaves.length > G.maxLeaves) return;
      if (!c) { const vis = G.clusters.filter(k => k.th < P.a); if (!vis.length) return; c = vis[Math.floor(R() * vis.length)]; }
      const sz = G.u * rnd(.9, 1.4);
      leaves.push({ x: c.x + rnd(-.3, .3) * c.s, y: c.y + rnd(-.3, .3) * c.s, vy: G.u * rnd(3, 5.2), vx: burst ? -G.u * rnd(4, 12) : 0, ph: R() * 7, fs: rnd(1.6, 3.2), sw: G.u * rnd(2.5, 5), rot: R() * 6.3, vr: rnd(-2.5, 2.5), sz, spr: leafSpr[Math.floor(R() * leafSpr.length)], t: 0, land: -1 });
    }
    const newFlake = (S, y) => { const z = Math.pow(R(), 1.6); return { x: R() * (S.W + G.u * 20) - G.u * 4, y: y == null ? -G.u * 2 : y, z, r: G.u * (.16 + .5 * z * z), vy: G.u * (1.5 + 4.2 * z), ph: R() * 7, sw: G.u * (.5 + 1.6 * z), fs: rnd(.4, 1.1) }; };
    // Neige en plaques (Spooky Lukie, 2026-11-25 : « à mi-chemin, la neige légère fait du brouillard ») : la neige des
    // collines, du sol et des branches ne monte plus en opacité (un voile blanc transparent sur tout le décor) ; elle
    // apparaît par plaques nettes, de plus en plus nombreuses, qui finissent par tout couvrir. Chaque calque garde son
    // dessin complet (full) et un masque basse définition : un bruit doux dont chaque case a son rang (0 à 1), si bien
    // qu'une couverture k montre exactement k du calque. Le navigateur agrandit le masque : bords des plaques adoucis.
    // sx, sy : la taille d'une plaque (plus large que haute au sol, petite sur les branches) ; cell : la case du masque.
    function patchy(L, S, cell, sx, sy, seed) {
      const k = Math.min(root.devicePixelRatio || 1, 1.25), W = S.W, r = seeded(seed), N = 48, T = Array.from({ length: N * N }, r);
      const at = (i, j) => T[(((j % N) + N) % N) * N + (((i % N) + N) % N)];
      const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), a = at(i, j) + (at(i + 1, j) - at(i, j)) * ux, b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * ux; return a + (b - a) * uy; };
      const gw = Math.max(2, Math.ceil(W / cell) + 1), gh = Math.max(2, Math.ceil(L.h / cell) + 1), n = gw * gh, v = new Float32Array(n);
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const x = i * cell, y = L.top + j * cell; v[j * gw + i] = .62 * vn(x / sx, y / sy) + .38 * vn(x / sx * 2.7 + 11, y / sy * 2.7 + 7); }
      // les valeurs triées : le seuil d'une couverture k est la valeur au rang k (le bruit brut se tasse autour de 0,5)
      const vs = Float32Array.from(v).sort();
      const full = sprite(L.c.width, L.c.height); full.getContext('2d').drawImage(L.c, 0, 0);
      const m = sprite(gw, gh), mg = m.getContext('2d'), img = mg.createImageData(gw, gh);
      for (let i = 0; i < n; i++) { img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255; }
      Object.assign(L, { full, m, mg, img, v, vs, span: vs[n - 1] - vs[0] || 1, cov: -1, at: -9, gw, gh, cell, dpr: k });
      L.g.save(); L.g.setTransform(1, 0, 0, 1, 0, 0); L.g.clearRect(0, 0, L.c.width, L.c.height); L.g.restore();
    }
    // la couverture d'un calque à plaques : repeint par paliers (1/50), au plus deux fois par seconde (la saison avance en minutes)
    function reveal(L, cov, S) {
      cov = Math.round(clamp(cov, 0, 1) * 50) / 50;
      if (cov === L.cov || (!S.still && L.cov >= 0 && S.T - L.at < .5)) return;
      L.cov = cov; L.at = S.T;
      setSt(L.c, 'opacity', cov > 0 ? '1' : '0');
      const g = L.g, c = L.c, d = L.img.data, v = L.v, n = v.length, t = L.vs[Math.min(n - 1, Math.floor(cov * n))], soft = L.span * .05;
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
      if (cov > 0) {
        for (let i = 0; i < n; i++) d[i * 4 + 3] = Math.round(255 * clamp((t - v[i]) / soft + .5, 0, 1));
        L.mg.putImageData(L.img, 0, 0);
        g.drawImage(L.full, 0, 0);
        if (cov < 1) { g.globalCompositeOperation = 'destination-in'; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.filter = `blur(${(L.cell * L.dpr * .55).toFixed(1)}px)`; g.drawImage(L.m, 0, 0, L.gw * L.cell * L.dpr, L.gh * L.cell * L.dpr); } // le flou arrondit les marches des cases (sans filtre, Safari ancien : bords un peu plus nets)
      }
      g.restore();
    }
    // un paquet de neige qui glisse d'une branche (la fonte au soleil, ou un coup de vent)
    function dropChunk(S) {
      const segs = G.tree.segs.filter(s => s.depth >= 2 && s.depth <= 4 && Math.abs(Math.cos(s.ang)) > .45);
      if (!segs.length) return;
      const s = segs[Math.floor(R() * segs.length)], x = s.xm, y = s.ym - s.wd;
      for (let i = 0; i < 6; i++) chunks.push({ x: x + rnd(-1, 1) * G.u, y, vx: rnd(-1, 1) * G.u * 1.5, vy: rnd(0, 2) * G.u, r: G.u * rnd(.25, .55) });
      puffs.push({ x, y, t: 0 });
    }

    const st = stage(layer, 'wmp', {
      layout(S) {
        const W = S.W, H = S.H, portrait = H > W * 1.1, D = S.dark, u = clamp(Math.min(W, H) / 100, 3.6, 11);
        const gy = H * (portrait ? .85 : .79);
        const ground = x => gy + u * 1.4 * Math.sin(x / W * Math.PI * 1.4 + .5) + u * .5 * Math.sin(x / W * Math.PI * 4.2 + 1.3);
        const far = x => gy - u * (portrait ? 7 : 9) + u * 2.6 * Math.sin(x / W * Math.PI * 2.1 + 1.1) + u * 1.2 * Math.sin(x / W * Math.PI * 5.3 + .3);
        const mid = x => gy - u * (portrait ? 3 : 4) + u * 1.8 * Math.sin(x / W * Math.PI * 1.6 + 2.6) + u * .7 * Math.sin(x / W * Math.PI * 6.1);
        // l'arbre au bord droit : sa couronne doit rester hors de la zone du texte (une première version, plus grande,
        // passait derrière le slogan et les réglages du tirage, illisibles en thème clair)
        // (téléphone : un arbre plus petit, à moitié hors de l'écran, qui encadre la scène sans passer sous les réglages)
        const th = portrait ? Math.min(H * .27, W * .72) : Math.min(H * .58, W * .36), tx = W * (portrait ? .99 : .885);
        G = { portrait, u, gy, ground, far, mid, th, tx, base: ground(tx) + u * .6, snowH: u * (portrait ? 2.6 : 3.2),
          sun: { x: W * (portrait ? .16 : .13), y: portrait ? H * .2 : gy - H * .2 }, hi: { x: W * (portrait ? .18 : .14), y: H * (portrait ? .09 : .14) },
          maxLeaves: portrait ? 18 : 30 };
        G.tree = growTree(S);
        // la clôture, à gauche
        const r = seeded(3), x0 = W * .02, x1 = W * (portrait ? .42 : .3);
        G.fence = [];
        for (let x = x0; x <= x1; x += u * (portrait ? 6 : 7)) G.fence.push({ x, y: ground(x) + u * .5, h: u * (4.6 + r() * .8), lean: (r() - .5) * .08 });
        // les grappes du feuillage : au bout des branches et dans la couronne ; chacune a son seuil (elle tombe quand la
        // saison passe dessous) et une variante de couleurs
        const tips = G.tree.tips, cs = th * .24;
        G.clusters = [];
        const cx = tx, cy = G.base - th * .66, rx = th * .46, ry = th * .36;
        for (const [x, y] of tips) G.clusters.push({ x, y, s: cs * (.75 + r() * .35) });
        for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * .8; G.clusters.push({ x: cx + Math.cos(a) * rx * d, y: cy + Math.sin(a) * ry * d, s: cs * (.9 + r() * .3) }); }
        // chaque grappe : son seuil (elle tombe quand la saison passe dessous), sa variante, et un voile près du texte
        G.clusters.forEach(c => { c.th = r(); c.v = Math.floor(r() * 6); c.al = D ? 1 - .35 * quiet(S, c.x, c.y) : 1 - Math.min(.92, 2 * Math.pow(quiet(S, c.x, c.y), .8)); }); // clair : le gris du site sur l'orange se lisait mal
        // de bas en haut : les grappes du haut (au soleil) passent devant
        G.clusters.sort((a, b) => b.y - a.y);
        G.cspr = Array.from({ length: 6 }, (_, i) => clusterSpr(Math.ceil(cs), D, i));
        // les calques, de l'arrière vers l'avant
        for (const e of els) e.remove();
        els.length = 0;
        let landTop = H; for (let x = 0; x <= W; x += 8) landTop = Math.min(landTop, far(x));
        landTop = Math.max(0, landTop - u * 4);
        G.skyW = lay(S, 'wmp-sky', 0, gy + u * 4, .25); paintSky(G.skyW.g, S, 'w');
        G.skyC = lay(S, 'wmp-sky', 0, gy + u * 4, .25); paintSky(G.skyC.g, S, 'c');
        G.landA = lay(S, 'wmp-land', landTop, H - landTop); paintLand(G.landA.g, S, false); G.landA.c.style.opacity = '1';
        G.litter = lay(S, 'wmp-land', gy - u * 4, H - gy + u * 4); paintLitter(G.litter.g, S);
        G.landW = lay(S, 'wmp-land', landTop, H - landTop); paintLand(G.landW.g, S, true); patchy(G.landW, S, u * .5, u * 10, u * 3.2, 11);
        const treeTop = Math.max(0, Math.min(cy - ry - cs, ...G.clusters.map(c => c.y - c.s * .6), ...G.tree.segs.map(q => q.y1 - q.wd)));
        // les branches aussi s'effacent derrière le texte (sur un téléphone en thème clair, une branche brune passait
        // derrière « Watch the trailer », gris)
        const veil = g => { g.save(); g.globalCompositeOperation = 'destination-out'; calm(g, S, '0,0,0', D ? .3 : .75); g.restore(); };
        G.struct = lay(S, 'wmp-tree', treeTop, H - treeTop); paintStruct(G.struct.g, S); veil(G.struct.g); G.struct.c.style.opacity = '1';
        // le feuillage : seulement le rectangle de la couronne
        // le rectangle des grappes (les bouts de branches dépassent l'ellipse de la couronne : une première version coupait
        // le feuillage net sur la gauche)
        { const k = Math.min(root.devicePixelRatio || 1, 1.25), cl = G.clusters;
          const bx = Math.floor(Math.min(...cl.map(c => c.x - c.s * .6))), by = Math.floor(Math.min(...cl.map(c => c.y - c.s * .6)));
          const bw = Math.ceil(Math.max(...cl.map(c => c.x + c.s * .6)) - bx), bh = Math.ceil(Math.max(...cl.map(c => c.y + c.s * .6)) - by), c = sprite(bw * k, bh * k), g = c.getContext('2d');
          g.scale(k, k); g.translate(-bx, -by);
          put(c, 'wmp-canopy', `left:${bx}px;top:${by}px;width:${bw}px;height:${bh}px;`);
          G.canopy = { c, g, x: bx, y: by, w: bw, h: bh };
          // le feuillage du soir est éclairé par la lune rousse, celui du jour par le soleil (en haut à gauche)
          G.canopyLight = D ? 'rgba(255,140,90,.18)' : 'rgba(255,230,160,.22)'; }
        shown = -1;
        G.snow = lay(S, 'wmp-tree', treeTop, H - treeTop); paintStructSnow(G.snow.g, S); veil(G.snow.g); patchy(G.snow, S, u * .45, u * 2.2, u * 1.6, 23);
        const bTop = gy - G.snowH * 4 - u * 4;
        G.blanket = lay(S, 'wmp-snow', bTop, H - bTop); paintBlanket(G.blanket.g, S); patchy(G.blanket, S, u * .5, u * 9, u * 2.6, 11);
        // quelques étincelles sur la neige au soleil : des points du bord des congères et du pré
        G.glints = Array.from({ length: portrait ? 14 : 26 }, () => { const x = R() * W; return { x, dy: R() * (H - gy) * .9, ph: R() * 7, sp: rnd(.7, 1.6) }; });
        G.stars = twinklers(portrait ? 30 : 46, .55);
        S.fgTop = 0; S.fgH = 0;
        // les flocons et les feuilles survivent à un changement de thème ; au premier montage, on remplit le ciel
        G.flakeMax = Math.round(clamp(W * H / 9000, 30, 130));
        if (!flakes.length) for (let i = 0, n = Math.round(G.flakeMax * P.w * (1 - .85 * P.s)); i < n; i++) flakes.push(newFlake(S, R() * H));
        if (!leaves.length && P.a > .1) for (let i = 0; i < (portrait ? 3 : 5); i++) { dropLeaf(S); const l = leaves[leaves.length - 1]; if (l) { l.y += R() * (gy - l.y) * .8; l.x -= R() * u * 10; } }
        calmKey = '';
      },
      paint(S, g) { paintSky(g, S, 'a'); },
      update(S, dt) {
        P = mapleSeason(minutes());
        const W = S.W, H = S.H, u = G.u;
        if (gust && (gust.t += dt) > 2.6) gust = null;
        const gk = gust ? gust.k * (gust.t < .3 ? gust.t / .3 : Math.exp(-(gust.t - .3) / .8)) : 0;
        wind = -u * (.8 + 1.2 * P.w) - u * 14 * gk;
        // les feuilles : quelques-unes en plein automne, beaucoup pendant que l'arbre se dénude (chaque grappe qui disparaît
        // en lâche plusieurs, dans paint du feuillage), plus aucune quand il est nu
        if (P.a > .02 && R() < dt * (.45 + 1.4 * (1 - P.a))) dropLeaf(S);
        for (const l of leaves) {
          l.t += dt;
          if (l.land >= 0) { l.land += dt; continue; }
          l.vx += (wind * .6 - l.vx) * Math.min(1, dt * 1.5);
          l.x += (l.vx + Math.sin(l.t * l.fs + l.ph) * l.sw) * dt; l.y += l.vy * (.75 + .35 * Math.cos(l.t * l.fs * 2 + l.ph)) * dt; l.rot += l.vr * dt;
          const gyx = G.snowTop && P.d > .15 ? Math.min(G.ground(l.x), G.snowTop(l.x) + G.snowH * (1 - smooth01((P.d - .1) / .9)) * 1.05) : G.ground(l.x);
          if (l.y > gyx + u * .3 + (l.ph % 1) * (H - gyx) * .5) l.land = 0;
        }
        leaves = leaves.filter(l => l.land < 3.5 && l.x > -u * 4 && l.y < H + u * 4);
        // les flocons : autant que l'hiver le veut (le soleil en laisse une poignée qui volette)
        const want = Math.round(G.flakeMax * P.w * (1 - .85 * P.s));
        for (const f of flakes) {
          f.x += (wind * (.4 + .8 * f.z) + Math.sin(S.T * f.fs + f.ph) * f.sw) * dt; f.y += f.vy * dt;
          if (f.x < -u * 6) f.x += W + u * 12;
          if (f.y > (f.z < .35 ? G.gy - u * 2 + f.z * u * 20 : H + u * 2)) f.dead = true;
        }
        flakes = flakes.filter(f => !f.dead);
        while (flakes.length < want && R() < .9) flakes.push(newFlake(S));
        // la fonte au soleil : des paquets glissent des branches, des gouttes tombent des bouts (le jour)
        const branchSnow = smooth01((P.d - .15) / .5);
        if (P.s > .2 && branchSnow > .3 && S.T > nextChunk) { dropChunk(S); nextChunk = S.T + rnd(5, 11) / P.s; }
        if (!S.dark && P.s > .3 && branchSnow > .3 && S.T > nextDrop) { const t = G.tree.tips[Math.floor(R() * G.tree.tips.length)]; drops.push({ x: t[0], y: t[1], vy: 0 }); nextDrop = S.T + rnd(.6, 1.6) / P.s; }
        for (const c of chunks) { c.vy += u * 26 * dt; c.x += c.vx * dt + wind * .2 * dt; c.y += c.vy * dt; if (c.y > (G.snowTop ? G.snowTop(c.x) + G.snowH * .3 : H)) c.dead = true; }
        chunks = chunks.filter(c => !c.dead);
        for (const p of puffs) p.t += dt;
        puffs = puffs.filter(p => p.t < 1.4);
        for (const d of drops) { d.vy += u * 30 * dt; d.y += d.vy * dt; if (d.y > G.ground(d.x)) d.dead = true; }
        drops = drops.filter(d => !d.dead);
      },
      draw(S, g) {
        if (S.still) P = mapleSeason(minutes());
        const D = S.dark, T = S.T, W = S.W, u = G.u, { a, w, s, d } = P;
        // 1. les calques : le ciel gris puis dégagé, l'herbe qui jaunit sous les feuilles, la neige qui blanchit tout,
        // celle des branches, la couche au sol qui monte
        setSt(G.skyW.c, 'opacity', (w * (1 - s)).toFixed(3));
        setSt(G.skyC.c, 'opacity', s.toFixed(3));
        // les feuilles mortes restent nettes entre les plaques de neige, et ne s'effacent que sous la couche pleine
        setSt(G.litter.c, 'opacity', (smooth01((1 - a) * 1.3) * (1 - smooth01((d - .12) / .25))).toFixed(3));
        reveal(G.landW, smooth01(d / .3), S);
        reveal(G.snow, smooth01((d - .15) / .5) * (1 - .3 * s), S);
        const dd = smooth01((d - .1) / .9);
        reveal(G.blanket, smooth01(d / .2), S);
        setSt(G.blanket.c, 'transform', `translateY(${((1 - dd) * G.snowH * 1.05).toFixed(1)}px)`);
        // 2. le feuillage : repeint quand une grappe tombe (au plus deux fois par seconde) ; elle lâche ses feuilles
        const n = Math.round(a * 200) / 200;
        if (n !== shown && (S.still || T - shownAt > .5 || shown < 0)) {
          if (shown > n && !S.still) for (const c of G.clusters) if (c.th < shown && c.th >= n) for (let i = 0; i < 4; i++) dropLeaf(S, c);
          shown = n; shownAt = T; paintCanopy(n);
          // la lumière sur la couronne (le côté éclairé)
          const cv = G.canopy, cg = cv.g;
          cg.globalCompositeOperation = 'source-atop';
          const lg = cg.createLinearGradient(cv.x, cv.y, cv.x + cv.w, cv.y + cv.h);
          lg.addColorStop(0, G.canopyLight); lg.addColorStop(.55, 'rgba(0,0,0,0)'); lg.addColorStop(1, D ? 'rgba(10,4,16,.45)' : 'rgba(60,15,10,.25)');
          cg.fillStyle = lg; cg.fillRect(cv.x, cv.y, cv.w, cv.h); cg.globalCompositeOperation = 'source-over';
        }
        setSt(G.canopy.c, 'opacity', n > 0 ? '1' : '0');
        // la zone calme derrière le texte prend la couleur du ciel du moment (rarement repeinte : par paliers)
        const key = [a > .5, w > .5 ? 1 : 0, s > .5 ? 1 : 0].join('');
        if (key !== calmKey) {
          calmKey = key;
          const rgb = s > .5 ? (D ? '10,22,48' : '214,234,250') : w > .5 ? (D ? '22,32,54' : '214,219,228') : (D ? '30,24,52' : '226,236,240');
          calmEl(layer, S, rgb, D ? .5 : .7);
        }
        // 3. le canevas du dessus : étoiles et lune (ciel dégagé, nuit), soleil (ciel dégagé, jour), flocons, feuilles,
        // paquets de neige, gouttes, étincelles
        if (s > .01) {
          const hx = G.hi.x, hy = G.hi.y;
          if (D) {
            twinkle(g, G.stars, W, G.gy, '230,236,255', .85 * s, T);
            const mr = u * 2.4; g.globalAlpha = s; g.fillStyle = '#eef2ff'; ell(g, hx, hy, mr, mr); g.fill(); g.fillStyle = 'rgba(160,170,200,.35)'; ell(g, hx + mr * .3, hy - mr * .25, mr * .25, mr * .2); g.fill(); ell(g, hx - mr * .3, hy + mr * .3, mr * .18, mr * .15); g.fill(); g.globalAlpha = 1;
          } else {
            const sr = u * 2.4; g.globalAlpha = s; g.drawImage(GLOW, hx - sr * 4, hy - sr * 4, sr * 8, sr * 8); g.fillStyle = '#fffef6'; ell(g, hx, hy, sr, sr); g.fill(); g.globalAlpha = 1;
          }
        }
        const FL = D ? FLAKE.d : FLAKE.l;
        const flakeAt = f => { const q = 1 - .55 * quiet(S, f.x, f.y), sz = f.r * 2.4; g.globalAlpha = (.55 + .45 * f.z) * q; g.drawImage(FL, f.x - sz / 2, f.y - sz / 2, sz, sz); };
        for (const f of flakes) if (f.z < .5) flakeAt(f);
        for (const l of leaves) {
          const q = 1 - .45 * quiet(S, l.x, l.y), fade = l.land >= 0 ? Math.max(0, 1 - l.land / 3.5) : 1, flip = l.land >= 0 ? .55 : Math.cos(l.t * l.fs + l.ph);
          g.globalAlpha = q * fade * (D ? .85 : 1);
          g.save(); g.translate(l.x, l.y); g.rotate(l.rot); g.scale(Math.max(.12, Math.abs(flip)), 1);
          g.drawImage(l.spr, -l.sz, -l.sz, l.sz * 2, l.sz * 2); g.restore();
        }
        for (const f of flakes) if (f.z >= .5) flakeAt(f);
        g.globalAlpha = 1;
        g.fillStyle = D ? '#c7d4ec' : '#ffffff';
        for (const c of chunks) { ell(g, c.x, c.y, c.r, c.r * .85); g.fill(); }
        for (const p of puffs) { const r = u * (1 + p.t * 3), al = (1 - p.t / 1.4) * .5; g.globalAlpha = al; g.drawImage(GLOW, p.x - r, p.y - r * .6, r * 2, r * 1.6); }
        g.globalAlpha = 1;
        g.fillStyle = 'rgba(170,205,240,.85)';
        for (const dr of drops) { ell(g, dr.x, dr.y, u * .12, u * .2); g.fill(); }
        if (s > .05 && d > .3 && G.snowTop) {
          const lift = (1 - dd) * G.snowH * 1.05;
          for (const gl of G.glints) {
            const tw = Math.pow(Math.max(0, Math.sin(T * gl.sp + gl.ph)), 8), y = G.snowTop(gl.x) + lift + u * .5 + gl.dy * .25;
            if (tw < .05) continue;
            const r = u * (.35 + .5 * tw), al = tw * s * (D ? .7 : .95);
            g.strokeStyle = `rgba(255,255,255,${al.toFixed(3)})`; g.lineWidth = Math.max(1, u * .1);
            g.beginPath(); g.moveTo(gl.x - r, y); g.lineTo(gl.x + r, y); g.moveTo(gl.x, y - r); g.lineTo(gl.x, y + r); g.stroke();
          }
        }
      },
      roll(S, tier, n, rank) {
        // un coup de vent sur les bons tirages : des feuilles (ou de la poudreuse) s'envolent de l'arbre
        if (S.still || rank == null || rank < 3) return;
        gust = { t: 0, k: rank >= 6 ? 1 : .55 };
        if (P.a > .05) for (let i = 0; i < 2 + rank; i++) dropLeaf(S, null, true);
        if (smooth01((P.d - .15) / .5) > .3) { dropChunk(S); if (rank >= 6) dropChunk(S); }
      },
      stop() { clearInterval(timer); for (const e of els) e.remove(); const c = layer.querySelector(':scope > .wcalm'); if (c) c.remove(); },
      // pour les films : « m12 » avance la saison à 12 minutes ; un nom de rareté fait un tirage
      debug(S, what) {
        if (/^m\d+$/.test(what)) { mapleSkip += Number(what.slice(1)) - minutes(); P = mapleSeason(minutes()); st.redraw(); return P; }
        if (what in TIER_N) st.roll(what, 1, TIER_N[what]);
        return { P, leaves: leaves.length, flakes: flakes.length };
      },
    });
    // image fixe (mouvement réduit, mode performance) : la saison avance quand même, l'image est redessinée chaque minute
    timer = setInterval(() => { if (st.S.still && st.alive()) st.redraw(); else if (!st.alive()) clearInterval(timer); }, 60000);
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🌌 Aurora Village (Fête d'hiver, 2026-11-12 : la récompense du milieu de la route d'hiver, le plus beau des fonds
   * d'hiver) : un petit village du Grand Nord au bord d'un lac gelé, sous des aurores boréales. Des maisons de bois
   * (rouge, ocre, bleu ardoise) aux toits chargés de neige, fenêtres chaudes et cheminées qui fument, une tour, un sapin
   * décoré sur la place, des réverbères ; des sapins noirs encadrent le premier plan, des montagnes enneigées ferment la
   * vallée. Les aurores : trois rideaux qui ondulent lentement (des plis passent le long du rideau, les rayons
   * frémissent), vert vif au bord bas, violet en haut, et le lac gelé les reflète. Une neige légère tombe.
   * À chaque révélation, l'aurore baisse un instant (anticipation), puis une vague de la couleur de la rareté court le long
   * des rideaux de gauche à droite et retombe. Mythic et mieux : l'aurore s'embrase dans tout le ciel (les rideaux montent
   * avec un dépassement, du milieu vers les bords, sur une lueur de la couleur de la rareté) et le village s'allume fenêtre
   * par fenêtre ; Divine et mieux : deux vagues ;
   * Infinite : l'arc-en-ciel. Trash et pire : l'aurore s'éteint presque un moment.
   * Sombre : la nuit polaire ; clair : l'heure bleue (le ciel reste assez foncé en haut pour que l'aurore se voie).
   * Coût : l'aurore est dessinée dans un tout petit canevas (un quart de la largeur au plus) que le navigateur agrandit
   * (le flou est gratuit) ; tout le reste du décor est peint une fois.
   */
  SCENES.auroravillage = layer => {
    const R = Math.random;
    let G = {}, pulses = [], crowns = [], fades = [], puffs = [], flakes = [], shoot = null, nextShoot = 12, hue = 0;
    const els = [], put = putter(layer, 'wau-fg', els);
    const WARM = halo('255,196,110'), WHITE = halo('255,255,255');
    const FL = { d: snowFlakeSpr(false), l: snowFlakeSpr(true) };
    // un rayon d'aurore : une bande verticale, la plus vive tout en bas (le bord net des vraies aurores), verte, puis
    // sarcelle, puis violette en haut. Les rayons teintés (un tirage) gardent un cœur blanc en bas.
    // light : la version du thème clair, dessinée en mélange normal (en mélange additif, sur un ciel pâle, les rayons
    // tournaient au blanc brûlé) : pas de cœur blanc, des verts plus profonds
    function raySpr(rgb, light) {
      const c = sprite(4, 128), g = c.getContext('2d'), gr = g.createLinearGradient(0, 128, 0, 0);
      // (le bas du sprite : 4 % de fondu sous le bord vif, pour qu'il ne coupe pas le ciel net ; le haut, pâle et court :
      // un voile plus haut et plus fort éclaircissait tout le ciel et faisait passer le dessous des rideaux pour des collines)
      const st = light ? (rgb ? [[0, `rgba(${rgb},0)`], [.04, `rgba(${rgb},.85)`], [.1, `rgba(${rgb},.6)`], [.3, `rgba(${rgb},.25)`], [.6, `rgba(${rgb},.06)`], [1, `rgba(${rgb},0)`]]
        : [[0, 'rgba(30,190,120,0)'], [.04, 'rgba(60,210,140,.8)'], [.1, 'rgba(30,190,120,.55)'], [.26, 'rgba(25,160,140,.22)'], [.5, 'rgba(110,80,200,.08)'], [1, 'rgba(150,70,200,0)']])
        : rgb ? [[0, `rgba(${rgb},0)`], [.04, 'rgba(255,255,255,1)'], [.08, `rgba(${rgb},.95)`], [.26, `rgba(${rgb},.5)`], [.55, `rgba(${rgb},.14)`], [1, `rgba(${rgb},0)`]]
          : [[0, 'rgba(110,255,170,0)'], [.04, 'rgba(200,255,225,1)'], [.08, 'rgba(110,255,170,.92)'], [.22, 'rgba(50,225,140,.5)'], [.42, 'rgba(30,175,150,.15)'], [.68, 'rgba(120,80,215,.06)'], [1, 'rgba(170,70,210,0)']];
      st.forEach(([q, col]) => gr.addColorStop(q, col));
      g.fillStyle = gr; g.fillRect(0, 0, 4, 128); return c;
    }
    let RAY = raySpr(null, !dark());
    const tints = new Map();
    const tintRay = rgb => { const key = rgb + (RAY.light ? 'l' : 'd'); if (!tints.has(key)) { if (tints.size > 14) tints.clear(); tints.set(key, raySpr(rgb, RAY.light)); } return tints.get(key); };
    // les trois rideaux : hauteur du bord bas (fraction de l'écran), amplitude, longueur des rayons, étendue, vitesses
    const CURTAINS = [
      { y: .34, amp: .055, len: .3, x0: -.1, x1: 1.1, f: 1.3, s: .045, f2: 3.1, s2: .07, ph: .4, a: 1 },
      { y: .25, amp: .045, len: .2, x0: .05, x1: .75, f: 1.9, s: -.06, f2: 4.3, s2: .05, ph: 2.1, a: .6 },
      { y: .43, amp: .035, len: .15, x0: .45, x1: 1.15, f: 2.4, s: .05, f2: 3.7, s2: -.08, ph: 4.2, a: .55 },
    ];

    // une maison : murs de planches, toit à deux pans sous une épaisse couche de neige (qui déborde et fait des
    // glaçons), fenêtres chaudes à croisillons, une porte, parfois une cheminée (on garde son sommet pour la fumée)
    function house(g, S, x, by, w, h, col, r, chimney) {
      const { u } = G, D = S.dark, rh = w * (.42 + r() * .16), wall = D ? mixHex(col, '#0a0f22', .55) : col;
      g.fillStyle = wall; g.fillRect(x - w / 2, by - h, w, h);
      g.strokeStyle = D ? 'rgba(0,0,0,.25)' : 'rgba(0,0,0,.12)'; g.lineWidth = Math.max(.6, u * .06);
      for (let yy = by - h + u * .45; yy < by; yy += u * .45) { g.beginPath(); g.moveTo(x - w / 2, yy); g.lineTo(x + w / 2, yy); g.stroke(); }
      // les fenêtres (une ou deux, parfois un étage) et la porte
      const nw = w > u * 6 ? 2 : 1, ww = u * .95, wh = u * 1.2;
      for (let i = 0; i < nw; i++) {
        const wx = x + (nw === 1 ? (r() < .5 ? -1 : 1) * w * .2 : (i ? 1 : -1) * w * .24), wy = by - h * .62;
        G.windows.push({ x: wx, y: wy, s: ww });
        g.fillStyle = D ? '#ffd27a' : '#ffe6a6'; g.fillRect(wx - ww / 2, wy - wh / 2, ww, wh);
        g.strokeStyle = D ? '#3a2412' : '#6b4a2e'; g.lineWidth = Math.max(.7, u * .12); g.strokeRect(wx - ww / 2, wy - wh / 2, ww, wh);
        g.beginPath(); g.moveTo(wx, wy - wh / 2); g.lineTo(wx, wy + wh / 2); g.moveTo(wx - ww / 2, wy); g.lineTo(wx + ww / 2, wy); g.stroke();
        g.fillStyle = D ? '#eef3ff' : '#ffffff'; g.fillRect(wx - ww * .65, wy + wh / 2, ww * 1.3, u * .22); // la neige sur l'appui
      }
      const dx = nw === 1 ? -Math.sign(G.windows[G.windows.length - 1].x - x || 1) * w * .22 : 0;
      g.fillStyle = D ? '#140c08' : '#4a3020'; g.fillRect(x + dx - u * .55, by - u * 2.1, u * 1.1, u * 2.1);
      if (D) { g.fillStyle = 'rgba(255,200,120,.9)'; ell(g, x + dx + u * .9, by - u * 2.3, u * .18, u * .18); g.fill(); }
      // la cheminée (derrière le toit), puis le toit et sa neige
      if (chimney) {
        const cx = x + w * (r() < .5 ? -.22 : .22), ct = by - h - rh * .75;
        g.fillStyle = D ? '#2a1d1d' : '#7a4a3a'; g.fillRect(cx - u * .45, ct, u * .9, rh * .7);
        g.fillStyle = D ? '#dfe8fb' : '#ffffff'; ell(g, cx, ct, u * .62, u * .3); g.fill();
        G.chimneys.push({ x: cx, y: ct - u * .2, t: R() * 2 });
      }
      const ov = u * .6;
      g.fillStyle = D ? '#1c1418' : '#5b3b33';
      g.beginPath(); g.moveTo(x - w / 2 - ov, by - h + u * .2); g.lineTo(x, by - h - rh); g.lineTo(x + w / 2 + ov, by - h + u * .2); g.closePath(); g.fill();
      const sn = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
      sn.addColorStop(0, D ? '#f4f7ff' : '#ffffff'); sn.addColorStop(.5, D ? '#d7e2fa' : '#f6f8ff'); sn.addColorStop(.52, D ? '#9fb0d6' : '#d9def2'); sn.addColorStop(1, D ? '#8496c0' : '#cbd2ea');
      g.fillStyle = sn; const t = u * .55;
      g.beginPath(); g.moveTo(x - w / 2 - ov - u * .2, by - h + u * .1); g.quadraticCurveTo(x - w * .3, by - h - rh * .45 - t, x, by - h - rh - t * 1.1);
      g.quadraticCurveTo(x + w * .3, by - h - rh * .45 - t, x + w / 2 + ov + u * .2, by - h + u * .1);
      g.quadraticCurveTo(x + w / 2 + ov, by - h + u * .7, x + w / 2, by - h + u * .45); g.lineTo(x - w / 2, by - h + u * .45); g.quadraticCurveTo(x - w / 2 - ov, by - h + u * .7, x - w / 2 - ov - u * .2, by - h + u * .1); g.fill();
      // des glaçons sous le bord du toit
      g.fillStyle = D ? 'rgba(210,225,255,.8)' : 'rgba(225,235,250,.95)';
      for (let ix = x - w / 2; ix < x + w / 2; ix += u * (.5 + r() * .5)) { const l = u * (.3 + r() * .7); g.beginPath(); g.moveTo(ix - u * .12, by - h + u * .45); g.lineTo(ix + u * .12, by - h + u * .45); g.lineTo(ix, by - h + u * .45 + l); g.fill(); }
      // la congère au pied
      g.fillStyle = D ? '#c3cfe8' : '#ffffff'; ell(g, x, by + u * .1, w * .62, u * .7); g.fill();
    }
    // un sapin chargé de neige (étages de branches, la neige posée sur chaque étage)
    function pine(g, S, x, by, h, dark, snowA) {
      const D = S.dark, w = h * .42, n = 4;
      for (let i = 0; i < n; i++) {
        const t0 = i / n, yb = by - h * t0 * .85, yt = yb - h * .42, ww = w * (1 - t0 * .72);
        g.fillStyle = dark; g.beginPath(); g.moveTo(x - ww, yb); g.quadraticCurveTo(x - ww * .3, yb - h * .08, x, yt); g.quadraticCurveTo(x + ww * .3, yb - h * .08, x + ww, yb); g.closePath(); g.fill();
        g.fillStyle = D ? `rgba(215,228,255,${snowA})` : `rgba(255,255,255,${snowA})`;
        g.beginPath(); g.moveTo(x - ww * .9, yb - h * .03); g.quadraticCurveTo(x - ww * .2, yb - h * .14, x, yt + h * .02); g.quadraticCurveTo(x + ww * .1, yb - h * .2, x + ww * .5, yb - h * .08); g.quadraticCurveTo(x, yb - h * .1, x - ww * .9, yb - h * .03); g.fill();
      }
      g.fillStyle = dark; g.fillRect(x - h * .03, by - h * .05, h * .06, h * .08);
    }
    // une chaîne de montagnes : des sommets et des cols tirés au hasard, puis une arête dentelée (déplacement du point
    // milieu) ; la roche en dégradé, les versants tournés vers la droite à l'ombre, une calotte de neige au bord bas
    // irrégulier. (Une première version en dents de scie régulières, avec un liseré blanc sur toute l'arête, faisait carton.)
    function range_(g, S, base, hgt, seed, n, C) {
      const W = S.W, r = seeded(seed), anchors = [];
      for (let i = 0; i <= n * 2; i++) { const x = (i / (n * 2)) * (W + 60) - 30, peak = i % 2 === 1; anchors.push([x + (r() - .5) * W / n * .3, base - hgt * (peak ? .55 + r() * .45 : .12 + r() * .25), peak]); }
      let pts = anchors.map(([x, y]) => [x, y]);
      for (let k = 0; k < 4; k++) { const q = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], d = Math.hypot(x1 - x0, y1 - y0); q.push([(x0 + x1) / 2 + (r() - .5) * d * .08, (y0 + y1) / 2 + (r() - .5) * d * .22]); q.push(pts[i]); } pts = q; }
      const path = () => { g.beginPath(); g.moveTo(pts[0][0], base + 2); for (const [x, y] of pts) g.lineTo(x, y); g.lineTo(pts[pts.length - 1][0], base + 2); g.closePath(); };
      const gr = g.createLinearGradient(0, base - hgt, 0, base); gr.addColorStop(0, C[0]); gr.addColorStop(1, C[1]);
      g.fillStyle = gr; path(); g.fill();
      g.save(); path(); g.clip();
      // les versants à l'ombre : du sommet au col suivant
      g.fillStyle = C[3];
      for (let i = 1; i < anchors.length - 1; i += 2) { const [px, py] = anchors[i], [vx] = anchors[i + 1]; g.beginPath(); g.moveTo(px, py); g.lineTo(vx, base); g.lineTo(px + (vx - px) * .15, base); g.closePath(); g.fill(); }
      // la neige : sous l'arête, sur une épaisseur qui dépend de l'altitude, au bord bas dentelé
      g.fillStyle = C[2]; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (const [x, y] of pts) g.lineTo(x, y);
      for (let i = pts.length - 1; i >= 0; i--) { const [x, y] = pts[i], h = base - y; g.lineTo(x, y + Math.max(0, h - hgt * .3) * (.45 + r() * .35)); }
      g.closePath(); g.fill();
      g.fillStyle = C[3]; g.globalAlpha = .55;
      for (let i = 1; i < anchors.length - 1; i += 2) { const [px, py] = anchors[i], [vx] = anchors[i + 1]; g.beginPath(); g.moveTo(px, py); g.lineTo(vx, base); g.lineTo(px + (vx - px) * .15, base); g.closePath(); g.fill(); }
      g.restore(); g.globalAlpha = 1;
    }

    function paintLand(g, S) {
      const { u, hz, lakeB, portrait } = G, W = S.W, H = S.H, D = S.dark, r = seeded(17);
      G.windows = []; G.chimneys = []; G.lamps = [];
      // les montagnes : une chaîne lointaine pâle (éclairée par l'aurore) et une plus proche
      // thème clair : des montagnes pâles (l'air de l'heure bleue), sinon le texte gris posé devant devenait illisible ;
      // sombre : une neige au clair de lune, bleutée, pas blanche (le texte blanc passe devant sur les téléphones)
      range_(g, S, hz - u * 2, H * (portrait ? .13 : .21), 4, portrait ? 3 : 5, D ? ['#33466f', '#1a2544', '#8ea2c9', 'rgba(8,14,34,.35)'] : ['#c6cbe8', '#d6d9ef', '#f3f4fc', 'rgba(120,128,180,.18)']);
      range_(g, S, hz, H * (portrait ? .07 : .11), 8, portrait ? 4 : 7, D ? ['#1f2c52', '#111a33', '#7b8db8', 'rgba(5,10,26,.4)'] : ['#b6bcdf', '#c9cde8', '#f7f8fd', 'rgba(110,118,170,.2)']);
      // la forêt de sapins sur la pente derrière le village
      const fy = x => hz - u * (portrait ? 3.4 : 4.4) - u * 1.2 * Math.sin(x / W * Math.PI * 3 + 1);
      g.fillStyle = D ? '#cfdaf2' : '#f2f4fb'; g.beginPath(); g.moveTo(0, hz + u); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, fy(x) + u * 1.5); g.lineTo(W, hz + u); g.closePath(); g.fill();
      for (let x = -u; x < W + u; x += u * (.9 + r() * .9)) pine(g, S, x, fy(x) + u * 1.6, u * (2.6 + r() * 2), D ? '#0d1a2a' : '#3f5468', .75);
      // le sol enneigé du village, jusqu'au bord du lac (un liseré qui déborde un peu sur la glace)
      const shore = x => hz + u * .6 + u * .5 * Math.sin(x / W * Math.PI * 5 + .7);
      G.shore = shore;
      const sg = g.createLinearGradient(0, hz - u * 4, 0, hz + u);
      sg.addColorStop(0, D ? '#bfcbe6' : '#ffffff'); sg.addColorStop(1, D ? '#8a9ac0' : '#e3e7f6');
      g.fillStyle = sg; g.beginPath(); g.moveTo(0, hz - u * 3); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, fy(x) + u * 2.6); g.lineTo(W, hz - u); for (let x = W; x >= -8; x -= 8) g.lineTo(x, shore(x)); g.closePath(); g.fill();
      // les maisons : deux rangs (le rang du fond plus petit), regroupées à gauche et à droite (le milieu de l'écran est
      // sous les panneaux du site), quelques-unes au milieu ; une tour, le sapin de la place, des réverbères
      const COLS = ['#9a3b32', '#b5852f', '#4f6a86', '#d8c9a8', '#7c4b3a', '#5e7a6a'];
      const spots = portrait ? [[.02, .42, 4], [.58, .98, 4]] : [[.0, .3, 5], [.36, .62, 2], [.68, 1, 5]];
      const back = [], front = [];
      for (const [a, b, n] of spots) for (let i = 0; i < n; i++) { const x = W * (a + (b - a) * (i + .5) / n) + (r() - .5) * u * 2; (i % 2 ? back : front).push(x); }
      for (const x of back) { const s = .72; house(g, S, x, hz - u * 2.4, u * (5.2 + r() * 2) * s, u * (3.4 + r()) * s, COLS[Math.floor(r() * COLS.length)], r, r() < .7); }
      // la tour (à droite, ou au milieu de la moitié droite en portrait) : une flèche pointue, une horloge ronde allumée
      { const x = W * (portrait ? .74 : .8), by = hz - u * 1.6, w = u * 3.4, h = u * 9;
        g.fillStyle = D ? '#2b2a3e' : '#8d7f8f'; g.fillRect(x - w / 2, by - h, w, h);
        g.fillStyle = D ? '#ffd27a' : '#fff0c0'; ell(g, x, by - h * .7, u * .9, u * .9); g.fill();
        G.windows.push({ x, y: by - h * .7, s: u * 1.4 });
        g.strokeStyle = D ? '#3a2412' : '#5a4030'; g.lineWidth = Math.max(.7, u * .1); g.beginPath(); g.moveTo(x, by - h * .7); g.lineTo(x, by - h * .7 - u * .6); g.moveTo(x, by - h * .7); g.lineTo(x + u * .45, by - h * .7); g.stroke();
        g.fillStyle = D ? '#1c1418' : '#5b3b33'; g.beginPath(); g.moveTo(x - w / 2 - u * .4, by - h); g.lineTo(x, by - h - u * 6); g.lineTo(x + w / 2 + u * .4, by - h); g.closePath(); g.fill();
        g.fillStyle = D ? '#e3ebfd' : '#ffffff'; g.beginPath(); g.moveTo(x - w / 2 - u * .5, by - h + u * .1); g.lineTo(x - u * .3, by - h - u * 5); g.lineTo(x, by - h - u * 6); g.lineTo(x - w * .1, by - h + u * .1); g.closePath(); g.fill();
        g.fillStyle = D ? '#ffd27a' : '#fff0c0'; g.fillRect(x - u * .5, by - h * .32, u, u * 1.4); G.windows.push({ x, y: by - h * .32 + u * .7, s: u }); }
      for (const x of front) { house(g, S, x, hz - u * .2, u * (5.6 + r() * 2.6), u * (3.8 + r() * 1.2), COLS[Math.floor(r() * COLS.length)], r, r() < .8); }
      // le sapin de la place, à gauche ; ses guirlandes clignotent sur le canevas du dessus
      { const x = W * (portrait ? .3 : .2), by = hz + u * .2, h = u * 8;
        pine(g, S, x, by, h, D ? '#123222' : '#2f6b4a', .55);
        G.xmas = { x, by, h, lights: Array.from({ length: 16 }, (_, i) => { const t = (i + .5) / 16, yy = by - h * t * .9, ww = h * .42 * (1 - t * .8); return { x: x + (r() * 2 - 1) * ww * .8, y: yy - h * .05, c: ['255,80,80', '255,210,90', '120,200,255', '140,255,160'][i % 4], ph: r() * 7 }; }) }; }
      // les réverbères le long du lac
      for (const fx of portrait ? [.1, .5, .9] : [.08, .28, .45, .56, .72, .93]) {
        const x = W * fx, by = shore(x) - u * .5;
        g.strokeStyle = D ? '#0b0d18' : '#3a3f55'; g.lineWidth = Math.max(1, u * .22); g.beginPath(); g.moveTo(x, by); g.lineTo(x, by - u * 3.6); g.stroke();
        g.fillStyle = D ? '#ffe2a6' : '#fff2cc'; g.fillRect(x - u * .3, by - u * 4.1, u * .6, u * .6);
        G.lamps.push({ x, y: by - u * 3.8 });
        if (D) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = .55; g.drawImage(WARM, x - u * 2.4, by - u * 6.2, u * 4.8, u * 4.8); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      }
      // la lueur des fenêtres (la nuit) : un halo chaud autour de chacune
      if (D) { g.globalCompositeOperation = 'lighter'; for (const w of G.windows) { const s = w.s * 3.4; g.globalAlpha = .4; g.drawImage(WARM, w.x - s / 2, w.y - s / 2, s, s); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      // le premier plan : la berge enneigée devant le lac, et de grands sapins noirs sur les côtés
      const bank = x => lakeB + u * 1.2 * Math.sin(x / W * Math.PI * 2.3 + 2) + u * .6 * Math.sin(x / W * Math.PI * 7);
      const bg2 = g.createLinearGradient(0, lakeB - u * 2, 0, H);
      bg2.addColorStop(0, D ? '#a8b7da' : '#ffffff'); bg2.addColorStop(.4, D ? '#6e7fa8' : '#e7ebf8'); bg2.addColorStop(1, D ? '#3d4a70' : '#c9d1ea');
      g.fillStyle = bg2; g.beginPath(); g.moveTo(0, H + 2); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, bank(x)); g.lineTo(W, H + 2); g.closePath(); g.fill();
      g.strokeStyle = D ? 'rgba(220,232,255,.6)' : 'rgba(255,255,255,1)'; g.lineWidth = u * .3; g.beginPath(); for (let x = 0; x <= W + 8; x += 8) (x ? g.lineTo(x, bank(x)) : g.moveTo(x, bank(x))); g.stroke();
      const big = portrait ? [[-.02, 1.3], [.1, .9], [1.0, 1.25], [.9, .85]] : [[-.01, 1.5], [.06, 1.05], [.99, 1.4], [.93, 1]];
      for (const [fx, k] of big) pine(g, S, W * fx, H + u * 2, Math.min(H * .34, u * 30) * k, D ? '#050b14' : '#22344a', .6);
    }
    // le ciel (dans le canevas du fond) : dégradé, étoiles, une lueur verte basse (l'air qui luit sous l'aurore) ; puis la
    // glace du lac, ses reflets de fenêtres et quelques fissures
    function paintSky(g, S) {
      const { u, hz, lakeB } = G, W = S.W, H = S.H, D = S.dark;
      const sky = g.createLinearGradient(0, 0, 0, hz);
      (D ? [[0, '#02040f'], [.4, '#071433'], [.8, '#0e2244'], [1, '#1b3150']] : [[0, '#2a3a78'], [.3, '#53669f'], [.55, '#b3badf'], [.75, '#e2e3f2'], [1, '#f3e4ec']]).forEach(([q, c]) => sky.addColorStop(q, c));
      // (clair : le bas du ciel presque blanc, là où le site pose ses réglages en gris ; un lavande moyen les rendait illisibles)
      g.fillStyle = sky; g.fillRect(0, 0, W, hz + 2);
      starfield(g, W, hz * .8, Math.round(W * hz / (D ? 3500 : 9000)), 23, '235,240,255', D ? .55 : .35);
      const ag = g.createLinearGradient(0, H * .2, 0, hz);
      ag.addColorStop(0, 'rgba(40,220,140,0)'); ag.addColorStop(.6, D ? 'rgba(40,220,140,.09)' : 'rgba(60,220,160,.1)'); ag.addColorStop(1, 'rgba(40,220,140,0)');
      g.fillStyle = ag; g.fillRect(0, H * .2, W, hz - H * .2);
      const ice = g.createLinearGradient(0, hz, 0, lakeB + u * 2);
      (D ? [[0, '#162a48'], [1, '#0b162c']] : [[0, '#8b97c4'], [1, '#b7c0de']]).forEach(([q, c]) => ice.addColorStop(q, c));
      g.fillStyle = ice; g.fillRect(0, hz, W, lakeB - hz + u * 3);
      // les reflets des fenêtres : des traînées chaudes verticales, floues
      g.globalCompositeOperation = D ? 'lighter' : 'source-over';
      for (const w of G.windows) { if (w.y < hz - G.u * 8) continue; const s = w.s * 1.6, l = (lakeB - hz) * .5; g.globalAlpha = D ? .22 : .25; g.drawImage(WARM, w.x - s / 2, hz + (hz - w.y) * .4, s, l); }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      const r = seeded(41);
      g.strokeStyle = D ? 'rgba(160,190,230,.12)' : 'rgba(255,255,255,.35)'; g.lineWidth = 1;
      for (let i = 0; i < 18; i++) { const y = hz + (lakeB - hz) * (.15 + r() * .8), x = r() * W, l = W * (.05 + r() * .18); g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (r() - .5) * u); g.stroke(); }
    }
    const newFlake = (S, y) => { const z = Math.pow(R(), 1.6); return { x: R() * (S.W + G.u * 10) - G.u * 2, y: y == null ? -G.u * 2 : y, z, r: G.u * (.14 + .42 * z * z), vy: G.u * (1.2 + 3.4 * z), ph: R() * 7, sw: G.u * (.4 + 1.3 * z), fs: rnd(.4, 1.1) }; };

    const st = stage(layer, 'wau', {
      layout(S) {
        const W = S.W, H = S.H, portrait = H > W * 1.1, u = clamp(Math.min(W, H) / 100, 3.6, 11);
        // téléphones courts (320 × 640, 375 × 667) : le texte du site descend plus bas, le village aussi
        const short = portrait && H < 720, hz = H * (short ? .9 : portrait ? .84 : .73), lakeB = H * (short ? .965 : portrait ? .92 : .87);
        G = { portrait, u, hz, lakeB };
        RAY = raySpr(null, !S.dark); RAY.light = !S.dark;
        for (const e of els) e.remove();
        els.length = 0;
        // l'aurore et son reflet : de tout petits canevas, agrandis par le navigateur
        const aw = Math.min(260, Math.ceil(W / 4)), k = aw / W, ah = Math.ceil(hz * k);
        G.k = k;
        G.aur = sprite(aw, ah); G.ag = G.aur.getContext('2d');
        put(G.aur, 'wau-aur', `left:0;top:0;width:${W}px;height:${hz.toFixed(0)}px;`);
        G.glow = put(doc.createElement('div'), 'wau-glow', `left:0;top:0;width:${W}px;height:${hz.toFixed(0)}px;opacity:0;`); G.glowFor = null;
        const rh = Math.max(4, Math.ceil((lakeB - hz + u * 3) * k));
        G.refl = sprite(aw, rh); G.rg = G.refl.getContext('2d');
        put(G.refl, 'wau-refl', `left:0;top:${hz.toFixed(0)}px;width:${W}px;height:${(lakeB - hz + u * 3).toFixed(0)}px;opacity:${S.dark ? .5 : .42};`);
        // le décor (montagnes, village, berge) : peint une fois, transparent au-dessus des montagnes et sur le lac
        const top = Math.floor(hz - H * .27), kk = Math.min(root.devicePixelRatio || 1, 1.5), land = sprite(W * kk, (H - top) * kk), lg = land.getContext('2d');
        lg.scale(kk, kk); lg.translate(0, -top);
        paintLand(lg, S);
        // le lac : on efface la bande entre la rive et la berge (la glace et son reflet sont dessous)
        lg.globalCompositeOperation = 'destination-out'; lg.beginPath(); lg.moveTo(0, hz + u * 3);
        for (let x = 0; x <= W + 8; x += 8) lg.lineTo(x, G.shore(x) + u * .3);
        lg.lineTo(W, lakeB - u * 3); lg.lineTo(0, lakeB - u * 3); lg.closePath(); lg.fill();
        // téléphone : le village passe sous la fin du texte du site (sur 320 × 640, « Watch the trailer » tombait sur les
        // toits) ; on l'efface un peu dans la zone du texte, comme les branches de Maple → Snow
        if (portrait) { lg.globalCompositeOperation = 'destination-out'; const k2 = 1.15, cx = W / 2, cy = H * .38, rx = Math.max(W * .62, 280) * k2, ry = H * .42 * k2;
          lg.save(); lg.translate(cx, cy); lg.scale(1, ry / rx); const gr = lg.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, `rgba(0,0,0,${S.dark ? .45 : .7})`); gr.addColorStop(.7, `rgba(0,0,0,${S.dark ? .3 : .5})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); lg.fillStyle = gr; lg.fillRect(-rx, -rx, rx * 2, rx * 2); lg.restore(); }
        lg.globalCompositeOperation = 'source-over';
        put(land, 'wau-land', `left:0;top:${top}px;width:${W}px;height:${(H - top).toFixed(0)}px;`);
        G.stars = twinklers(portrait ? 24 : 40, .5);
        G.flakeMax = Math.round(clamp(W * H / 16000, 16, 70));
        if (!flakes.length) for (let i = 0; i < G.flakeMax; i++) flakes.push(newFlake(S, R() * H));
        pulses = pulses.filter(p => p.frozen);
        calmEl(layer, S, S.dark ? '4,10,30' : '232,234,248', S.dark ? .55 : .7, portrait ? 1.15 : 1);
        S.fgTop = 0; S.fgH = 0;
      },
      paint(S, g) { paintSky(g, S); },
      update(S, dt) {
        hue += dt * 110;
        for (const p of pulses) p.t += dt;
        pulses = pulses.filter(p => p.frozen || p.t < 6);
        for (const c of crowns) c.t += dt;
        crowns = crowns.filter(c => c.t < 4.5);
        for (const f of fades) f.t += dt;
        fades = fades.filter(f => f.t < 3.4);
        const W = S.W, H = S.H, u = G.u;
        for (const c of G.chimneys) if ((c.t -= dt) < 0) { c.t = rnd(1.1, 2); puffs.push({ x: c.x, y: c.y, t: 0, life: rnd(6, 8), dr: rnd(.5, 1.1) }); }
        for (const p of puffs) p.t += dt;
        puffs = puffs.filter(p => p.t < p.life);
        for (const f of flakes) { f.x += (-u * .6 * (.4 + .8 * f.z) + Math.sin(S.T * f.fs + f.ph) * f.sw) * dt; f.y += f.vy * dt; if (f.x < -u * 4) f.x += W + u * 8; if (f.y > (f.z < .35 ? G.hz + f.z * u * 10 : H + u * 2)) f.dead = true; }
        flakes = flakes.filter(f => !f.dead);
        while (flakes.length < G.flakeMax && R() < .9) flakes.push(newFlake(S));
        if (S.dark) {
          if (shoot) { shoot.t += dt; if (shoot.t > 1.1) { shoot = null; nextShoot = S.T + rnd(25, 55); } }
          else if (S.T > nextShoot) shoot = { x: W * rnd(.1, .9), y: H * rnd(.05, .2), a: rnd(.35, .6) * (R() < .5 ? 1 : -1), t: 0 };
        }
      },
      draw(S, g) {
        const D = S.dark, T = S.T, W = S.W, H = S.H, u = G.u, k = G.k, ag = G.ag, aw = G.aur.width, ah = G.aur.height;
        // 1. l'aurore : chaque colonne du petit canevas reçoit un rayon de chaque rideau, posé sur le bord bas ondulant ;
        // son éclat suit des plis qui glissent le long du rideau et un frémissement par rayon
        let dim = 0, top = null, lit = 0;
        for (const f of fades) { const t = f.t, e = t < .45 ? easeOut(t / .45) : t < 1.5 ? 1 : Math.max(0, 1 - (t - 1.5) / 1.9); dim = Math.max(dim, e * .8); }
        for (const p of pulses) { if (p.frozen) { lit = Math.max(lit, p.k); top = p; continue; } if (p.t < .14) dim = Math.max(dim, .45 * p.t / .14); }
        const base = (1 - dim) * (D ? 1 : 1.1), stepX = 1;
        ag.globalCompositeOperation = 'source-over'; ag.clearRect(0, 0, aw, ah);
        ag.globalCompositeOperation = D ? 'lighter' : 'source-over';
        const tintOf = p => tintRay(p.inf ? wrTone(hslRGB(Math.round(hue / 30) * 30, 90, 62), true) : p.rgb);
        // la flambée (Mythic+) : la plus récente ; elle part du milieu du ciel vers les bords
        let fl = null;
        for (const c of crowns) if (!fl || c.t < fl.t) fl = c;
        const flareAt = fx => { if (!fl) return 0; const t = fl.t - .15 - Math.abs(fx - .5) * .7; return t < 0 ? 0 : t < .5 ? easeOutBack(t / .5) : Math.exp(-(t - .5) / 1.6); };
        for (const c of CURTAINS) {
          const xa = Math.max(0, Math.floor(c.x0 * aw)), xb = Math.min(aw, Math.ceil(c.x1 * aw));
          for (let x = xa; x < xb; x += stepX) {
            const X = x / k, fx = X / W, edge = smooth01((fx - c.x0) / .18) * smooth01((c.x1 - fx) / .18);
            if (edge < .01) continue;
            const yb = H * (c.y + c.amp * Math.sin(fx * Math.PI * 2 * c.f + T * c.s + c.ph) + c.amp * .45 * Math.sin(fx * Math.PI * 2 * c.f2 - T * c.s2 * 1.3 + c.ph * 2));
            const fold = (.55 + .45 * Math.sin(fx * Math.PI * 2 * (c.f * 2.3) + T * .21 + c.ph)) * (.7 + .3 * Math.sin(fx * Math.PI * 2 * 7.1 - T * .37 + c.ph));
            const shimmer = .78 + .22 * Math.sin(x * 1.7 + T * (2.2 + hash2(x, 3) * 2) + c.ph);
            const len = H * c.len * (.75 + .25 * Math.sin(fx * Math.PI * 2 * 1.7 + T * .13 + c.ph));
            // derrière le texte du site, l'aurore baisse nettement (un pli vif qui passait derrière le slogan blanc le rendait
            // illisible) ; on regarde deux hauteurs du rayon : son bord vif et son milieu
            const q = 1 - .8 * Math.max(quiet(S, X, yb), quiet(S, X, yb - len * .4));
            // courbe d'éclat : les plis faibles presque éteints, les forts plus vifs (avec un éclat linéaire, même les plis
            // faibles traçaient un bord bas continu sur toute la largeur, comme une colline sombre dans le ciel)
            let I = Math.min(1.2, Math.pow(fold * shimmer, 1.7) * 1.45) * c.a * edge * q * base;
            // la vague d'un tirage : elle court de gauche à droite (0,8 s pour traverser)
            let wv = 0, wp = null;
            for (const p of pulses) { if (p.frozen) { if (p.k > wv) { wv = p.k * .55; wp = p; } continue; } for (let j = 0; j < p.waves; j++) { const e = pulseEnv(p.t - .14 - fx * .8 - j * .9, .001, .3, p.decay); if (e * p.k > wv) { wv = e * p.k; wp = p; } } }
            const F = flareAt(fx);
            if (F * .9 > wv) { wv = F * .9; wp = fl; }
            ag.globalAlpha = Math.min(1, I * (1 + .5 * wv + .4 * F));
            const L = len * (1 + .3 * wv + .65 * F) * k, yy = yb * k;
            ag.drawImage(RAY, x, yy - L * .96, stepX * 1.6, L);
            if (wv > .02) { ag.globalAlpha = Math.min(1, I * wv * 1.6); ag.drawImage(tintOf(wp), x, yy - L * .96, stepX * 1.6, L); }
          }
        }
        // la lueur du ciel derrière les rideaux pendant la flambée (un calque : seule son opacité change)
        { const t = fl ? fl.t - .15 : -1, o = t < 0 ? 0 : t < .4 ? t / .4 : Math.exp(-(t - .4) / 1.4);
          if (fl && G.glowFor !== fl) { G.glowFor = fl; const rgb = fl.inf ? '200,160,255' : fl.rgb; G.glow.style.background = `radial-gradient(ellipse 60% 70% at 50% 15%,rgba(${rgb},${D ? .42 : .3}),rgba(${rgb},.12) 55%,rgba(${rgb},0) 80%)`; }
          setSt(G.glow, 'opacity', o.toFixed(3)); }
        ag.globalAlpha = 1; ag.globalCompositeOperation = 'source-over';
        // 2. le reflet dans la glace : le ciel retourné et tassé, plus pâle vers la berge
        const rg = G.rg, rw = G.refl.width, rh = G.refl.height;
        rg.globalCompositeOperation = 'source-over'; rg.clearRect(0, 0, rw, rh);
        rg.save(); rg.translate(0, rh); rg.scale(1, -1); rg.drawImage(G.aur, 0, ah * .2, aw, ah * .8, 0, 0, rw, rh * 1.1); rg.restore();
        rg.globalCompositeOperation = 'destination-out';
        const fg2 = rg.createLinearGradient(0, 0, 0, rh); fg2.addColorStop(0, 'rgba(0,0,0,0)'); fg2.addColorStop(1, 'rgba(0,0,0,.9)');
        rg.fillStyle = fg2; rg.fillRect(0, 0, rw, rh);
        // 3. le canevas du dessus : étoiles qui scintillent, étoile filante, fumées, guirlandes, fenêtres qui s'allument, neige
        if (D) twinkle(g, G.stars, W, G.hz, '235,240,255', .8 * (1 - dim * .5), T);
        if (shoot) {
          const p = shoot.t / 1.1, x = shoot.x + Math.cos(shoot.a) * u * 40 * p * Math.sign(shoot.a), y = shoot.y + Math.abs(Math.sin(shoot.a)) * u * 40 * p, al = Math.sin(Math.PI * p) * (1 - .7 * quiet(S, x, y));
          const tx = x - Math.cos(shoot.a) * u * 8 * Math.sign(shoot.a), ty = y - Math.abs(Math.sin(shoot.a)) * u * 8;
          const gr = g.createLinearGradient(tx, ty, x, y); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, `rgba(255,255,255,${(.85 * al).toFixed(3)})`);
          g.strokeStyle = gr; g.lineWidth = Math.max(1, u * .14); g.beginPath(); g.moveTo(tx, ty); g.lineTo(x, y); g.stroke();
        }
        for (const p of puffs) {
          const q = p.t / p.life, r = u * (.5 + q * 2.4), al = (D ? .2 : .32) * Math.min(1, p.t / .6) * (1 - q);
          g.globalAlpha = al; g.drawImage(WHITE, p.x + q * u * 5 * p.dr - r, p.y - q * u * 9 - r, r * 2, r * 2);
        }
        g.globalAlpha = 1;
        { const X = G.xmas; g.globalCompositeOperation = D ? 'lighter' : 'source-over';
          for (const l of X.lights) { const tw = .5 + .5 * Math.sin(T * 2.3 + l.ph); g.fillStyle = `rgba(${l.c},${(.45 + .55 * tw).toFixed(3)})`; ell(g, l.x, l.y, u * .22, u * .22); g.fill(); if (D) { g.globalAlpha = .25 * tw; g.drawImage(WARM, l.x - u, l.y - u, u * 2, u * 2); g.globalAlpha = 1; } }
          const sy = X.by - X.h * 1.02, sr = u * (.55 + .1 * Math.sin(T * 1.7));
          g.globalAlpha = .8; g.drawImage(WARM, X.x - sr * 3, sy - sr * 3, sr * 6, sr * 6); g.globalAlpha = 1;
          g.fillStyle = '#ffe48a'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? sr * .45 : sr; g.lineTo(X.x + Math.cos(a) * rr, sy + Math.sin(a) * rr); } g.closePath(); g.fill();
          g.globalCompositeOperation = 'source-over'; }
        // les fenêtres : deux ou trois qui vacillent comme une bougie ; Mythic+ : elles s'allument une à une de gauche à droite
        let wave = 0, crown = null;
        for (const c of crowns) if (!crown || c.t < crown.t) crown = c;
        g.globalCompositeOperation = D ? 'lighter' : 'source-over';
        G.windows.forEach((w, i) => {
          let e = i % 7 === 3 ? .25 + .25 * Math.sin(T * 5.3 + i) * Math.sin(T * 2.1 + i * 3) : 0;
          if (crown) { const t = crown.t - .3 - (w.x / W) * 1.2; wave = t < 0 ? 0 : t < .15 ? t / .15 : Math.exp(-(t - .15) / 1.2); e = Math.max(e, wave); }
          if (e < .02) return;
          const s = w.s * (3 + 2 * e); g.globalAlpha = Math.min(1, e) * (D ? .9 : .6); g.drawImage(WARM, w.x - s / 2, w.y - s / 2, s, s);
        });
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        const FS = D ? FL.d : FL.l;
        for (const f of flakes) { const q = 1 - .55 * quiet(S, f.x, f.y), sz = f.r * 2.4; g.globalAlpha = (.5 + .5 * f.z) * q; g.drawImage(FS, f.x - sz / 2, f.y - sz / 2, sz, sz); }
        g.globalAlpha = 1;
      },
      roll(S, tier, n, rank) {
        rank = rank == null ? 1 : rank;
        const inf = tier === 'infinite', rgb = wrTone(tierRGB(tier, hue), true), k = PULSE_K[Math.max(0, Math.min(10, rank))];
        // image fixe : l'aurore garde un peu de la couleur du dernier tirage
        if (S.still) { pulses = rank >= 1 ? [{ frozen: true, k: k * .6, rgb, inf: false }] : []; return; }
        if (rank <= 0) { fades.push({ t: 0 }); if (fades.length > 2) fades.shift(); return; }
        pulses.push({ t: 0, k, rgb, inf, waves: rank >= 8 ? 2 : 1, decay: rank >= 6 ? 1.6 : 1.1 });
        if (pulses.length > 3) pulses.shift();
        if (rank >= 6) { crowns.push({ t: 0, rgb, inf }); if (crowns.length > 2) crowns.shift(); }
      },
      stop() { for (const e of els) e.remove(); const c = layer.querySelector(':scope > .wcalm'); if (c) c.remove(); },
      debug(S, what) { if (what in TIER_N) st.roll(what, 1, TIER_N[what]); return { pulses: pulses.length, crowns: crowns.length, fades: fades.length, windows: G.windows.length, chimneys: G.chimneys.length }; },
    });
    return st;
  };

  /* ===============================================================================================================
   * Première vague de skins de joueurs (Sacha, 2026-11-22), trois fonds légendaires : ils réagissent aux tirages.
   *   volcano      Volcano (idée de perry pinkleton, avec BL4Z3ING_alt2)
   *   penguinfloe  Penguin Floe (idée de Jacksonw)
   *   ascent       Ascent (idée de G8_floppa)
   */

  /* ---------------------------------------------------------------------------------------------------------------
   * 🌋 Volcano (idée de perry pinkleton, 2026-11-13 : « a volcano background that explodes more based of the rarity of the
   * roll and have the lava rocks be the colour of the roll » ; BL4Z3ING_alt2, 2026-11-15 : un feu dont l'éclat et la
   * couleur suivent la rareté). Une île volcanique au milieu de la mer, la nuit (au crépuscule en thème clair) : le
   * cratère rougeoie, un panache de fumée part avec le vent, des coulées descendent les flancs et la lueur se reflète dans
   * l'eau. Chaque tirage le réveille : un grondement (le cratère s'allume, la montagne tremble un peu), puis l'éruption,
   * d'autant plus forte que la rareté est haute : des bombes de lave de la couleur de la rareté qui retombent sur les
   * flancs ou dans la mer (vapeur), une colonne de cendres éclairée par en dessous, le ciel qui s'embrase (Mythic+), des
   * éclairs dans les cendres (Divine+). Trash et pire : une bouffée de fumée grise, et le cratère faiblit un moment.
   * Différent d'Avernus (une dimension de lave qui crache au hasard, sans tirage).
   */
  SCENES.volcano = layer => {
    const c01 = v => clamp(v, 0, 1), R = Math.random, LAVA = '255,138,40';
    let G = {}, puffs = [], drops = [], bombs = [], spots = [], bolts = [], embers = [], erupt = null, heat = .55, dim = 0, flash = null, shake = 0, glowRGB = LAVA;
    const SPR = new Map(), spr = rgb => { let s = SPR.get(rgb); if (!s) { s = halo(rgb); SPR.set(rgb, s); } return s; };
    // la surface du cône à l'abscisse x (les bombes s'y écrasent) ; au-delà de sa base, la mer
    const surf = x => { const d = Math.abs(x - G.vx) - G.cw; if (d < 0) return G.top + G.u * .6; const s = d / (G.bw - G.cw); return s >= 1 ? G.hz : G.top + (G.hz - G.top) * Math.pow(s, .55); };
    const smoke = (x, y, o) => puffs.push(Object.assign({ x, y, vx: -G.u * rnd(.6, 1.4), vy: -G.u * rnd(2.2, 3.4), r: G.u * rnd(1.4, 2.2), gr: G.u * rnd(1.1, 1.8), t: 0, life: rnd(6, 9), a: 1, lit: 0, rgb: LAVA }, o));
    // un pas de la simulation (aussi appelé pour préchauffer le panache, et en image fixe)
    function step(S, dt) {
      const u = G.u, T = S.T;
      heat += ((erupt ? 1.4 : .55 + .08 * Math.sin(T * 1.7) + .05 * Math.sin(T * 4.3)) - heat) * Math.min(1, dt * (erupt ? 6 : 1.5));
      dim = Math.max(0, dim - dt * .35);
      shake = Math.max(0, shake - dt * 2.2);
      // le panache au repos : une bouffée toutes les ~0,4 s
      if (R() < dt * 2.6) smoke(G.vx + rnd(-1, 1) * G.cw * .5, G.top, { a: .8 });
      if (R() < dt * 3) embers.push({ x: G.vx + rnd(-1, 1) * G.cw, y: G.top, vx: rnd(-1, 1) * u * 2, vy: -u * rnd(4, 9), t: 0, life: rnd(1, 2.2) });
      if (erupt) {
        const e = erupt; e.t += dt;
        if (e.t < 0) { shake = Math.max(shake, e.k * .9); if (R() < dt * 8) smoke(G.vx + rnd(-1, 1) * G.bw * .4, G.top + (G.hz - G.top) * rnd(.3, .9), { r: u * .8, vy: -u * 1.4, life: 1.6, a: .5 }); }
        else {
          if (!e.blown) { e.blown = true; flash = { t: 0, k: e.k, rgb: e.rgb }; shake = e.k * 2; for (let i = 0; i < 8 + e.rank * 4; i++) smoke(G.vx + rnd(-1, 1) * G.cw, G.top, { vy: -u * rnd(8, 16) * (.5 + e.k), vx: rnd(-1, 1) * u * 3.5, r: u * rnd(2, 3.4) * (.7 + e.k * .5), gr: u * rnd(2.5, 4.5) * (.7 + e.k * .6), life: rnd(3.5, 6), lit: 1, rgb: e.rgb, a: 1 }); }
          if (e.t < e.dur) {
            e.acc += dt * e.n / e.dur;
            for (; e.acc >= 1; e.acc--) {
              const a = -Math.PI / 2 + rnd(-.5, .5) * (.5 + e.k * .5), v = Math.sqrt(2 * G.g * G.hmax * e.k * rnd(.45, 1));
              const rgb = e.inf ? hslRGB(e.hue + rnd(0, 360), 90, 62) : e.rgb;
              bombs.push({ x: G.vx + rnd(-1, 1) * G.cw * .6, y: G.top, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: u * rnd(.45, .9) * (.8 + e.k * .6), rgb, t: 0 });
              for (let j = 0; j < 7; j++) { const b = -Math.PI / 2 + rnd(-.3, .3), w = v * rnd(.3, .8); drops.push({ x: G.vx + rnd(-1, 1) * G.cw * .4, y: G.top, vx: Math.cos(b) * w, vy: Math.sin(b) * w, rgb, t: 0, life: rnd(.6, 1.1) }); }
              if (R() < .35) smoke(G.vx + rnd(-1, 1) * G.cw, G.top, { vy: -u * rnd(7, 11) * (.6 + e.k), vx: rnd(-1, 1) * u * 2.5, r: u * rnd(1.6, 2.6), gr: u * rnd(2, 3.4), life: rnd(3, 5), lit: 1, rgb: e.rgb });
            }
            if (e.rank >= 8 && R() < dt * 2.6) bolts.push({ t: 0, life: rnd(.18, .3), pts: boltPts(G.vx + rnd(-1, 1) * G.cw * 3, G.top - G.hmax * rnd(.4, .9)) });
          } else if (e.t > e.dur + 1.5) erupt = null;
        }
      }
      for (const p of puffs) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy *= Math.exp(-dt * .45); p.vx += -u * .5 * dt; p.r += p.gr * dt * Math.exp(-p.t * .25); p.lit = Math.max(0, p.lit - dt * .3); }
      puffs = puffs.filter(p => p.t < p.life && p.y > -p.r * 2);
      for (const b of bombs) {
        b.t += dt; b.vy += G.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        const y0 = surf(b.x);
        if (b.vy > 0 && b.y >= y0) {
          b.dead = true;
          if (y0 >= G.hz - 1) { for (let j = 0; j < 5; j++) drops.push({ x: b.x, y: G.hz, vx: rnd(-1, 1) * u * 6, vy: -u * rnd(5, 12), rgb: '235,240,255', t: 0, life: rnd(.4, .7), sea: true }); smoke(b.x, G.hz, { r: u * .7, gr: u * .9, vy: -u * 2, vx: -u * .5, life: 2.2, a: .55, steam: true }); }
          else { spots.push({ x: b.x, y: y0, rgb: b.rgb, t: 0, life: rnd(1.6, 2.6), r: b.r * 1.6 }); for (let j = 0; j < 3; j++) drops.push({ x: b.x, y: y0, vx: rnd(-1, 1) * u * 5, vy: -u * rnd(3, 7), rgb: b.rgb, t: 0, life: rnd(.3, .6) }); }
        }
      }
      bombs = bombs.filter(b => !b.dead && b.y < S.H + 20);
      for (const d of drops) { d.t += dt; d.vy += G.g * dt; d.x += d.vx * dt; d.y += d.vy * dt; }
      drops = drops.filter(d => d.t < d.life);
      for (const s of spots) s.t += dt;
      spots = spots.filter(s => s.t < s.life);
      for (const b of bolts) b.t += dt;
      bolts = bolts.filter(b => b.t < b.life);
      for (const e of embers) { e.t += dt; e.x += e.vx * dt; e.y += e.vy * dt; e.vx -= u * .8 * dt; }
      embers = embers.filter(e => e.t < e.life);
      if (flash) { flash.t += dt; if (flash.t > 4) flash = null; }
    }
    // un éclair dans la colonne de cendres : une ligne brisée qui descend en zigzag
    const boltPts = (x, y) => { const pts = [[x, y]]; let px = x, py = y; for (let i = 0; i < 7; i++) { px += rnd(-1, 1) * G.u * 2.2; py += G.u * rnd(1.6, 2.8); pts.push([px, py]); } return pts; };
    const st = stage(layer, 'wvo', {
      layout(S) {
        const { W, H } = S, wide = W > H * 1.1, u = clamp(Math.min(W, H) / 100, 3.6, 11);
        const hz = H * (wide ? .76 : .86);
        G = { u, wide, hz, vx: W * (wide ? .72 : .66), top: wide ? H * .4 : H * .66, bw: wide ? Math.max(W * .26, H * .5) : W * .62, cw: u * (wide ? 4 : 3.4) };
        G.g = H * 1.1; G.hmax = (G.top - H * .04);
        // trois coulées du cratère jusqu'au pied, sur la face du cône (une fraction de sa demi-largeur à chaque hauteur)
        const half = y => G.cw + (G.bw - G.cw) * Math.pow(c01((y - G.top) / (G.hz - G.top)), 1 / .55);
        G.flows = [[-.5, 0], [.12, 2], [.6, 4]].map(([f, ph]) => { const pts = []; for (let k = 0; k <= 18; k++) { const s = k / 18, y = G.top + u * .4 + (G.hz - G.top - u * .8) * s * .92, w = half(y); pts.push([G.vx + (k ? f * w : f * G.cw * .5) + Math.sin(s * 7 + ph) * u * .5 * s, y]); } return pts; });
      },
      paint(S, g) {
        const D = S.dark, { W, H } = S, { u, hz, vx, top, bw, cw } = G, r = seeded(31);
        if (D) starfield(g, W, hz * .8, Math.round(W * hz / 2600), 7, '255,236,220', .7);
        calm(g, S, D ? '12,6,10' : '255,240,228', D ? .45 : .7);
        // les îles lointaines à l'horizon
        g.fillStyle = D ? '#140b10' : '#8f8aa6';
        for (const [x0, w0, h0] of [[.08, .16, .025], [.3, .1, .015], [1.02, .14, .02]]) { g.beginPath(); g.moveTo(W * x0 - W * w0, hz); g.quadraticCurveTo(W * x0, hz - H * h0 * 2, W * x0 + W * w0, hz); g.fill(); }
        // la mer, et le reflet du cône
        const sea = g.createLinearGradient(0, hz, 0, H); sea.addColorStop(0, D ? '#1c0f16' : '#9bb3cb'); sea.addColorStop(1, D ? '#04060c' : '#4c6f8e');
        g.fillStyle = sea; g.fillRect(0, hz, W, H - hz);
        const cone = () => { g.beginPath(); g.moveTo(vx - bw - u * 4, hz); for (let k = 0; k <= 24; k++) { const s = 1 - k / 24, x = vx - cw - (bw - cw) * s; g.lineTo(x, top + (hz - top) * Math.pow(s, .55) + (k % 3 ? 0 : u * .25 * (r() - .5))); } g.lineTo(vx - cw * .55, top - u * .35); g.lineTo(vx - cw * .1, top + u * .3); g.lineTo(vx + cw * .4, top - u * .2); g.lineTo(vx + cw, top); for (let k = 0; k <= 24; k++) { const s = k / 24, x = vx + cw + (bw - cw) * s; g.lineTo(x, top + (hz - top) * Math.pow(s, .55) + (k % 3 ? 0 : u * .25 * (r() - .5))); } g.lineTo(vx + bw + u * 4, hz); g.closePath(); };
        g.save(); g.beginPath(); g.rect(0, hz, W, H - hz); g.clip(); g.translate(0, hz * 2); g.scale(1, -1); g.globalAlpha = D ? .55 : .35; g.fillStyle = D ? '#0a0507' : '#3e4a5e'; cone(); g.fill(); g.restore();
        // le cône : basalte sombre, le flanc droit un peu éclairé par la lune (le soleil couchant en clair)
        const cg = g.createLinearGradient(0, top, 0, hz); cg.addColorStop(0, D ? '#2a1a1c' : '#6e5b57'); cg.addColorStop(1, D ? '#0f0809' : '#463a3a');
        g.fillStyle = cg; cone(); g.fill();
        // le bord du cône, éclairé par le cratère vers le haut (sa silhouette se lit sur le ciel de nuit)
        { const rg = g.createLinearGradient(0, top, 0, hz); rg.addColorStop(0, D ? 'rgba(251,146,60,.75)' : 'rgba(255,220,190,.9)'); rg.addColorStop(.5, D ? 'rgba(190,90,120,.25)' : 'rgba(255,220,190,.35)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.strokeStyle = rg; g.lineWidth = Math.max(1, u * .28); cone(); g.stroke(); }
        // la chaleur du cratère sur le haut du cône
        g.save(); cone(); g.clip(); { const hg = g.createRadialGradient(vx, top, 0, vx, top, (hz - top) * .7); hg.addColorStop(0, D ? 'rgba(234,88,12,.35)' : 'rgba(234,88,12,.25)'); hg.addColorStop(1, 'rgba(234,88,12,0)'); g.fillStyle = hg; g.fillRect(vx - bw, top - u, bw * 2, hz - top + u); } g.restore();
        g.save(); cone(); g.clip();
        g.fillStyle = D ? 'rgba(150,120,150,.07)' : 'rgba(255,214,170,.16)'; g.beginPath(); g.moveTo(vx + cw * .2, top); g.lineTo(vx + bw * 1.1, hz); g.lineTo(vx + bw * .25, hz); g.closePath(); g.fill();
        // les ravines : des traits plus sombres du sommet au pied
        g.strokeStyle = D ? 'rgba(0,0,0,.45)' : 'rgba(40,28,28,.35)'; g.lineWidth = Math.max(1, u * .22); g.lineCap = 'round';
        for (let i = 0; i < 16; i++) { const side = i % 2 ? 1 : -1, s0 = r() * .2, s1 = .45 + r() * .5, k = .15 + r() * .85; g.beginPath(); for (let s = s0; s <= s1 + 1e-6; s += .05) { const x = vx + side * (cw + (bw - cw) * s * k) + Math.sin(s * 9 + i) * u * .3; g[s === s0 ? 'moveTo' : 'lineTo'](x, surf(x) + u * (.3 + 2.5 * s * (1 - k))); } g.stroke(); }
        // la forêt au pied du volcan
        g.fillStyle = D ? '#06090a' : '#3f5a45';
        g.beginPath(); g.moveTo(vx - bw - u * 4, hz + 1); for (let x = vx - bw - u * 4; x <= vx + bw + u * 4; x += u * .9) { const s = Math.abs(x - vx) / bw; g.lineTo(x, hz - u * (.6 + r() * 1.2) * clamp((s - .55) * 3, 0, 1)); } g.lineTo(vx + bw + u * 4, hz + 1); g.closePath(); g.fill();
        g.restore();
        // les lits des coulées (la lave qui coule est dessinée à chaque image)
        g.lineJoin = 'round'; g.strokeStyle = D ? '#3a0f0a' : '#5a2a1e'; g.lineWidth = u * .9;
        for (const f of G.flows) { g.beginPath(); f.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
        // le cratère
        ell(g, vx, top + u * .15, cw * .8, u * .55); g.fillStyle = D ? '#1a0806' : '#3a1a12'; g.fill();
        // la plage et deux palmiers au premier plan, à gauche
        g.fillStyle = D ? '#0b0709' : '#c9a77c'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H - u * 7); g.quadraticCurveTo(W * .2, H - u * 6.5, W * (G.wide ? .34 : .5), H); g.closePath(); g.fill();
        const palm = (x, y, h, lean) => {
          g.strokeStyle = D ? '#050304' : '#3d3226'; g.lineWidth = u * .7; g.lineCap = 'round';
          g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * .4, y - h * .6, x + lean, y - h); g.stroke();
          g.fillStyle = D ? '#050304' : '#2f4a33';
          for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * .5, len = h * rnd(.4, .55); g.beginPath(); g.moveTo(x + lean, y - h); g.quadraticCurveTo(x + lean + Math.cos(a) * len * .6, y - h + Math.sin(a) * len * .6 - u, x + lean + Math.cos(a) * len, y - h + Math.sin(a) * len * .4 + len * .3); g.quadraticCurveTo(x + lean + Math.cos(a) * len * .5, y - h + Math.sin(a) * len * .5 + u * .6, x + lean, y - h); g.fill(); }
        };
        palm(W * .05, H - u * 3, Math.min(H * .3, u * 26), u * 4);
        palm(W * (G.wide ? .14 : .2), H - u * 2, Math.min(H * .22, u * 19), -u * 3);
      },
      update(S, dt) {
        step(S, dt);
        if (shake > .02) { const k = shake, x = (R() - .5) * 2 * k, y = (R() - .5) * 2 * k; for (const c of layer.querySelectorAll(':scope > .wvo-bg, :scope > .wvo-fg')) c.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; G.shook = true; }
        else if (G.shook) { G.shook = false; for (const c of layer.querySelectorAll(':scope > .wvo-bg, :scope > .wvo-fg')) c.style.transform = ''; }
      },
      draw(S, g) {
        const D = S.dark, T = S.T, { u, vx, top, hz } = G, add = D ? 'lighter' : 'source-over';
        const glowK = heat * (1 - .7 * dim), crater = glowRGB;
        // le ciel qui s'embrase (Mythic+ surtout) : un grand halo de la couleur de la rareté
        if (flash) { const k = flash.k * Math.exp(-flash.t * .8) * Math.min(1, flash.t / .12); if (k > .01) { g.globalCompositeOperation = add; g.globalAlpha = Math.min(1, k * (D ? .75 : .42)); const s = Math.max(S.W, S.H) * (.5 + flash.k * .9); g.drawImage(spr(flash.rgb), vx - s, top - s * .8, s * 2, s * 1.6); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } }
        // la fontaine de lave pendant l'éruption : un jet lumineux qui monte du cratère, plus haut selon la rareté
        if (erupt && erupt.t > 0 && erupt.t < erupt.dur + .4) { const e = erupt, k = Math.min(1, e.t / .15) * Math.min(1, (e.dur + .4 - e.t) / .4), h = G.hmax * (.25 + .45 * e.k) * (.85 + .15 * Math.sin(T * 23)), w = G.cw * (.7 + .5 * e.k); g.globalCompositeOperation = add; g.globalAlpha = k * .9; g.drawImage(spr(e.rgb), vx - w, top - h, w * 2, h * 1.15); g.globalAlpha = k * (D ? .5 : .45); g.drawImage(spr(e.rgb), vx - w * .5, top - h * .55, w, h * .62); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
        // la lueur du cratère, dans le ciel
        g.globalCompositeOperation = add; g.globalAlpha = Math.min(1, (D ? .55 : .35) * glowK); const cs = u * (9 + 6 * glowK); g.drawImage(spr(crater), vx - cs, top - cs * .75, cs * 2, cs * 1.3); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        // le panache et la colonne de cendres (éclairée par en dessous pendant l'éruption)
        for (const p of puffs) {
          const k = p.t / p.life, a = p.a * Math.min(1, p.t / .4) * (1 - k) * (1 - (D ? .55 : .85) * quiet(S, p.x, p.y));
          if (a < .01) continue;
          const sm = p.steam ? (D ? '200,205,215' : '245,248,255') : D ? '78,66,70' : '190,184,184';
          g.globalAlpha = Math.min(1, a * (D ? .75 : .6)); g.drawImage(spr(sm), p.x - p.r * 2, p.y - p.r * 2, p.r * 4, p.r * 4);
          const lit = Math.max(p.lit, c01(1 - (top - p.y) / (u * 14)) * .5 * glowK);
          if (lit > .03 && !p.steam) { g.globalCompositeOperation = add; g.globalAlpha = Math.min(1, a * lit * (p.lit > .05 ? (D ? 1.1 : .6) : (D ? .6 : .35))); g.drawImage(spr(p.lit > .05 ? p.rgb : crater), p.x - p.r * 1.8, p.y - p.r * 1.4, p.r * 3.6, p.r * 3.6); g.globalCompositeOperation = 'source-over'; }
        }
        g.globalAlpha = 1;
        // les éclairs dans les cendres (Divine+)
        if (bolts.length) { g.globalCompositeOperation = add; g.lineJoin = 'round'; for (const b of bolts) { const a = 1 - b.t / b.life; for (const [w, c, k] of [[u * .9, D ? '196,181,253' : '124,58,237', .35], [u * .25, '255,255,255', 1]]) { g.globalAlpha = a * k; g.strokeStyle = `rgb(${c})`; g.lineWidth = w; g.beginPath(); b.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
        // les coulées : une rivière de lave continue (lueur large, cœur clair) où des plaques de croûte sombre descendent
        g.lineCap = 'round'; g.lineJoin = 'round';
        const flowA = c01(.22 + .55 * (glowK - .4)), path = (f, i0, i1) => { g.beginPath(); for (let i = i0; i <= i1; i++) (i > i0 ? g.lineTo(...f[i]) : g.moveTo(...f[i])); };
        for (const f of G.flows) for (const [i0, i1, fade] of [[0, 9, 1], [9, 14, .6], [14, 18, .3]]) {
          const A = flowA * fade;
          g.globalCompositeOperation = add;
          g.strokeStyle = `rgba(${crater},${(.3 * A).toFixed(3)})`; g.lineWidth = u * 1.6; path(f, i0, i1); g.stroke();
          g.strokeStyle = `rgba(${crater},${(.75 * A).toFixed(3)})`; g.lineWidth = u * .55; path(f, i0, i1); g.stroke();
          g.strokeStyle = `rgba(255,232,170,${(.45 * A).toFixed(3)})`; g.lineWidth = u * .16; path(f, i0, i1); g.stroke();
          g.globalCompositeOperation = 'source-over';
          g.strokeStyle = D ? 'rgba(30,10,8,.4)' : 'rgba(60,25,15,.3)'; g.lineWidth = u * .6; g.setLineDash([u * 1.1, u * 2.6]); g.lineDashOffset = -T * u * 1.2; path(f, i0, i1); g.stroke(); g.setLineDash([]);
        }
        // le bord du cratère, chauffé
        g.globalCompositeOperation = add; ell(g, vx, top + u * .1, G.cw * .7, u * .32); g.fillStyle = `rgba(${crater},${c01(.5 + .5 * glowK).toFixed(3)})`; g.fill();
        ell(g, vx, top + u * .05, G.cw * .4, u * .14); g.fillStyle = `rgba(255,240,190,${c01(.3 + .6 * (glowK - .5)).toFixed(3)})`; g.fill(); g.globalCompositeOperation = 'source-over';
        // les taches de lave fraîche où les bombes sont tombées
        g.globalCompositeOperation = add;
        for (const s of spots) { const k = 1 - s.t / s.life; g.globalAlpha = k * .9; g.drawImage(spr(s.rgb), s.x - s.r * 2, s.y - s.r * 1.2, s.r * 4, s.r * 2.4); }
        // les gouttes et les bombes de lave (la couleur de la rareté), avec leur traînée
        for (const d of drops) { const k = 1 - d.t / d.life; g.globalAlpha = k; g.fillStyle = `rgb(${d.sea ? d.rgb : d.rgb})`; g.fillRect(d.x - u * .12, d.y - u * .12, u * .24, u * .24); }
        for (const b of bombs) {
          const q = 1 - .45 * quiet(S, b.x, b.y), tl = .07;
          for (let j = 1; j <= 4; j++) { const f = j / 4; g.globalAlpha = .5 * q * (1 - f); g.drawImage(spr(b.rgb), b.x - b.vx * tl * f * 1.6 - b.r * (1.6 - f), b.y - b.vy * tl * f * 1.6 - b.r * (1.6 - f), b.r * (3.2 - 2 * f), b.r * (3.2 - 2 * f)); }
          g.globalAlpha = .85 * q; g.drawImage(spr(b.rgb), b.x - b.r * 3, b.y - b.r * 3, b.r * 6, b.r * 6);
          g.globalAlpha = q; g.fillStyle = D ? '#fff7e0' : `rgb(${b.rgb})`; ell(g, b.x, b.y, b.r * .55, b.r * .55); g.fill();
        }
        // les braises qui montent du cratère
        for (const e of embers) { const k = e.t / e.life; g.globalAlpha = (1 - k) * .9 * (1 - .6 * quiet(S, e.x, e.y)); g.fillStyle = D ? '#ffcf7a' : '#ea580c'; g.fillRect(e.x - .9, e.y - .9, 1.8, 1.8); }
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        // le reflet de la lueur dans la mer : une colonne de lumière douce, et quelques reflets qui ondulent
        g.globalCompositeOperation = add;
        { const h = (S.H - hz), w = u * (6 + 4 * glowK); g.globalAlpha = c01((D ? .45 : .3) * glowK); g.drawImage(spr(crater), vx - w, hz - h * .1, w * 2, h * 1.3); }
        for (let i = 0; i < 7; i++) {
          const y = hz + u * (1.2 + i * 2.2 + i * i * .25), w = u * (2 + i * .9) * (.5 + .5 * Math.sin(T * 1.1 + i * 1.9)), x = vx + Math.sin(T * .7 + i * 2.3) * u * (1 + i * .4);
          if (y > S.H) break;
          g.globalAlpha = c01((D ? .55 : .4) * glowK * (1 - i / 9)); g.fillStyle = 'rgb(255,226,170)'; g.fillRect(x - w / 2, y, w, Math.max(1, u * .14));
        }
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      },
      roll(S, tier, n, rank) {
        rank = rank == null ? 1 : rank;
        const hue = (S.T * 90) % 360, rgb = tierRGB(tier, hue), k = PULSE_K[clamp(rank, 0, 10)];
        // la lueur du cratère et des coulées garde la couleur du dernier bon tirage un moment
        glowRGB = rank >= 2 ? (S.dark ? rgb : wrTone(rgb, false)) : LAVA;
        if (rank <= 0) {
          // un raté : une bouffée de fumée grise, le cratère faiblit
          dim = rank < 0 ? 1 : .8;
          for (let i = 0; i < (rank < 0 ? 3 : 5); i++) smoke(G.vx + rnd(-1, 1) * G.cw * .5, G.top, { vy: -G.u * rnd(3, 5), vx: rnd(-1, 1) * G.u, r: G.u * rnd(1, 1.6), gr: G.u * 1.4, life: rnd(2.5, 3.5), a: .9 });
        } else if (rank === 1) {
          for (let i = 0; i < 6; i++) drops.push({ x: G.vx + rnd(-1, 1) * G.cw * .3, y: G.top, vx: rnd(-1, 1) * G.u * 3, vy: -G.u * rnd(8, 14), rgb: LAVA, t: 0, life: rnd(.5, .9) });
          smoke(G.vx, G.top, { vy: -G.u * 4, r: G.u * 1.6, life: 3, a: .9 });
        } else {
          const nb = [0, 0, 5, 8, 14, 20, 34, 44, 60, 70, 80][rank] * (S.W < 600 ? .7 : 1);
          erupt = { t: -(rank >= 6 ? .6 : .4), rank, k, rgb: S.dark ? rgb : wrTone(rgb, false), inf: tier === 'infinite', hue, n: Math.round(nb), dur: .5 + rank * .2, acc: 0, blown: false };
        }
        if (S.still) {
          // image fixe : on fige l'éruption à son plus fort (quelques pas de simulation), sans tremblement
          for (let i = 0; i < 40; i++) step(S, 1 / 30);
          shake = 0;
        }
      },
      stop() { const c = layer.querySelector(':scope > .wcalm'); if (c) c.remove(); },
      debug(S, what) { if (what in TIER_N) st.roll(what, 1, TIER_N[what]); return { puffs: puffs.length, bombs: bombs.length, drops: drops.length, erupt: !!erupt }; },
    });
    // le panache existe dès l'arrivée (quelques secondes de fumée simulées d'avance)
    for (let i = 0; i < 240; i++) { st.S.T += 1 / 30; step(st.S, 1 / 30); }
    st.redraw();
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🐧 Penguin Floe (idée de Jacksonw, 2026-11-17 : « an arctic themed wallpaper with big icebergs and penguins sliding
   * down them and playing around having fun ; you could also add the northern lights »). Deux grands icebergs de part et
   * d'autre de l'écran (le milieu reste calme pour le texte), une mer froide, une petite banquise qui dérive, l'aurore
   * boréale (pâle au crépuscule en thème clair). Chaque manchot fait sa boucle : il monte la pente douce de l'arrière en
   * se dandinant, s'arrête au sommet, se jette à plat ventre sur la glissade, décolle au bas du tremplin, plonge, nage
   * jusqu'à l'arrière et saute sur le rebord. Tirages : Rare+ lance un manchot sur la glissade à toute vitesse, avec une
   * traînée de la couleur de la rareté ; Mythic+ fait sauter un manchot du sommet en grand plongeon (l'aurore s'embrase
   * de la couleur de la rareté), Divine+ avec une vrille ; un mauvais tirage fait glisser un manchot qui tombe à plat
   * ventre, les pattes en l'air, puis se relève. Différent d'Ice Caps (aucun animal).
   */
  SCENES.penguinfloe = layer => {
    const c01 = v => clamp(v, 0, 1), R = Math.random, TAU = Math.PI * 2;
    let G = {}, pens = [], drops = [], rings = [], sparks = [], flare = null;
    const SPR = new Map(), spr = rgb => { let s = SPR.get(rgb); if (!s) { s = halo(rgb); SPR.set(rgb, s); } return s; };
    // un rayon d'aurore : un trait vertical vert en bas, violet au-dessus, qui s'efface vers le haut (peint une fois)
    const RAY = (() => { const c = sprite(8, 128), g = c.getContext('2d'), gr = g.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, 'rgba(180,255,210,0)'); gr.addColorStop(.06, 'rgba(160,255,200,.95)'); gr.addColorStop(.3, 'rgba(60,230,150,.55)'); gr.addColorStop(.65, 'rgba(130,90,220,.22)'); gr.addColorStop(1, 'rgba(170,80,220,0)'); g.fillStyle = gr; g.fillRect(0, 0, 8, 128); return c; })();
    const quad = (a, c, b, t) => [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];
    // un iceberg : un plateau au sommet, une pente douce à l'arrière (on la monte), une glissade à l'avant (on la descend)
    function berg(xa, w, h, dir) {
      const { hz, u } = G, X = l => (dir > 0 ? xa + l * w : xa + w - l * w);
      const B = { dir, xa, w, h, L0: [X(.1), hz - u * .9], T0: [X(.3), hz - h], T1: [X(.6), hz - h], F: [X(.95), hz - u * 1.6], back: X(.02) };
      B.C = [X(.66), hz - u * 1.2];
      B.X = X;
      return B;
    }
    const add = (S, b, phase) => { const p = { b, st: 'climb', k: 0, x: b.L0[0], y: b.L0[1], ang: 0, flap: 0, wait: 0, v: 0, t: 0, ph: R() * 7, next: null }; pens.push(p); if (phase > .55) { p.st = 'swim'; p.x = b.F[0] + b.dir * G.u * 6 * (phase - .5); p.y = G.hz; } else if (phase > .3) { p.st = 'top'; p.k = (phase - .3) / .25; p.wait = rnd(.5, 3); } else p.k = phase / .3; };
    const splash = (x, k, rgb) => {
      const u = G.u;
      for (let i = 0; i < Math.round(8 + 26 * k); i++) drops.push({ x: x + rnd(-1, 1) * u, y: G.hz, vx: rnd(-1, 1) * u * (4 + 8 * k), vy: -u * rnd(5, 10 + 14 * k), t: 0, life: rnd(.5, .9 + .5 * k), rgb: rgb && R() < .5 ? rgb : null });
      rings.push({ x, t: 0, life: 1.2 + k, r: u * (2 + 5 * k) });
    };
    const st = stage(layer, 'wpf', {
      layout(S) {
        const { W, H } = S, wide = W > H * 1.1, u = clamp(Math.min(W, H) / 100, 3.6, 11);
        G = { u, wide, hz: H * (wide ? .76 : .86), s: u * (wide ? 1.75 : 1.6) };
        G.bergs = wide ? [berg(-W * .04, W * .32, H * .21, 1), berg(W * .75, W * .28, H * .16, -1)] : [berg(-W * .12, W * .52, H * .13, 1), berg(W * .64, W * .46, H * .1, -1)];
        G.floe = { x: W * (wide ? .52 : .5), w: u * (wide ? 9 : 7) };
        // l'aurore : deux voiles, chacun une courbe qui ondule
        G.cur = [{ y: H * (wide ? .3 : .22), a: H * .06, f: 2.2, sp: .13, len: H * (wide ? .26 : .2), ph: 0, k: 1 }, { y: H * (wide ? .2 : .14), a: H * .05, f: 3.1, sp: -.09, len: H * .18, ph: 2, k: .6 }];
        if (!pens.length) G.bergs.forEach((b, i) => { const n = wide ? 3 : 2; for (let j = 0; j < n; j++) add(S, b, (j + .3 * i) / n); });
        else for (const p of pens) { p.b = G.bergs[G.bergs.indexOf(p.b)] || G.bergs[0]; }
        G.floeP = [0, 1].map(i => ({ dx: (i ? .35 : -.3), flap: 0, ph: i * 3 }));
      },
      paint(S, g) {
        const D = S.dark, { W, H } = S, { u, hz } = G;
        if (D) starfield(g, W, hz * .9, Math.round(W * hz / 2400), 19, '235,245,255', .75);
        calm(g, S, D ? '6,12,28' : '236,244,252', D ? .4 : .75);
        // la mer : froide, plus sombre au loin
        const sea = g.createLinearGradient(0, hz, 0, H); sea.addColorStop(0, D ? '#0c2238' : '#6fa3c8'); sea.addColorStop(1, D ? '#020814' : '#2f6690'); g.fillStyle = sea; g.fillRect(0, hz, W, H - hz);
        g.fillStyle = D ? 'rgba(180,220,255,.12)' : 'rgba(255,255,255,.35)'; g.fillRect(0, hz, W, Math.max(1, u * .15));
        // les icebergs : la partie immergée (turquoise pâle), les faces au soleil et à l'ombre, le sommet enneigé
        for (const b of G.bergs) {
          const { L0, T0, T1, F, C, xa, w, dir } = b, X = b.X;
          g.fillStyle = D ? 'rgba(80,170,200,.22)' : 'rgba(170,230,245,.55)';
          g.beginPath(); g.moveTo(X(-.05), hz); g.lineTo(X(1.05), hz); g.lineTo(X(.86), hz + G.u * 9); g.lineTo(X(.12), hz + G.u * 11); g.closePath(); g.fill();
          const body = () => { g.beginPath(); g.moveTo(b.back, hz); g.lineTo(b.back, hz - u * .9); g.lineTo(...L0); g.lineTo(...T0); g.lineTo(...T1); for (let t = .05; t <= 1.001; t += .05) g.lineTo(...quad(T1, C, F, t)); g.lineTo(X(1), hz - u * 1); g.lineTo(X(1), hz); g.closePath(); };
          const gr = g.createLinearGradient(0, T0[1], 0, hz); gr.addColorStop(0, D ? '#cfe3f3' : '#ffffff'); gr.addColorStop(1, D ? '#6f93b3' : '#b9dcf0');
          g.fillStyle = gr; body(); g.fill();
          // les faces à l'ombre (côté glissade), en facettes bleues
          g.save(); body(); g.clip();
          g.fillStyle = D ? 'rgba(30,70,120,.45)' : 'rgba(90,160,210,.35)';
          g.beginPath(); g.moveTo(...T1); g.lineTo(X(.7), hz); g.lineTo(X(1.1), hz); g.lineTo(X(1.1), T1[1]); g.closePath(); g.fill();
          g.fillStyle = D ? 'rgba(20,50,95,.3)' : 'rgba(70,140,200,.22)';
          g.beginPath(); g.moveTo(...T0); g.lineTo(X(.22), hz); g.lineTo(X(.45), hz); g.closePath(); g.fill();
          g.strokeStyle = D ? 'rgba(255,255,255,.25)' : 'rgba(255,255,255,.8)'; g.lineWidth = Math.max(1, u * .15);
          for (let i = 0; i < 5; i++) { const l = .2 + i * .15; g.beginPath(); g.moveTo(X(l), T0[1] + (hz - T0[1]) * (.25 + .1 * i)); g.lineTo(X(l + .06), hz); g.stroke(); }
          g.restore();
          // la glissade : une piste lisse et brillante, le sommet enneigé
          g.strokeStyle = D ? 'rgba(220,240,255,.6)' : 'rgba(255,255,255,.95)'; g.lineWidth = u * .5; g.lineCap = 'round';
          g.beginPath(); g.moveTo(...T1); for (let t = .05; t <= 1.001; t += .05) g.lineTo(...quad(T1, C, F, t)); g.stroke();
          g.fillStyle = D ? '#eef6ff' : '#ffffff'; g.beginPath(); g.moveTo(T0[0] - dir * u * .6, T0[1] + u * .5); g.quadraticCurveTo((T0[0] + T1[0]) / 2, T0[1] - u * .9, T1[0] + dir * u * .6, T1[1] + u * .5); g.closePath(); g.fill();
          void xa; void w;
        }
        // la petite banquise qui dérive (dessinée à chaque image : elle bouge)
      },
      update(S, dt) {
        const u = G.u, T = S.T;
        for (const p of pens) {
          const b = p.b, d = b.dir;
          p.t += dt; p.flap = Math.max(0, p.flap - dt * 2);
          if (p.st === 'climb') {
            const len = Math.hypot(b.T0[0] - b.L0[0], b.T0[1] - b.L0[1]); p.k += dt * u * (p.rush ? 9 : 2.3) / len;
            p.x = b.L0[0] + (b.T0[0] - b.L0[0]) * Math.min(1, p.k); p.y = b.L0[1] + (b.T0[1] - b.L0[1]) * Math.min(1, p.k); p.ang = Math.sin(T * 9 + p.ph) * .14;
            if (p.k >= 1) { p.st = 'top'; p.k = 0; p.wait = p.rush ? 0 : rnd(.6, 3.5); }
          } else if (p.st === 'top') {
            const len = Math.abs(b.T1[0] - b.T0[0]);
            if (p.k < 1) { p.k += dt * u * (p.rush ? 9 : 2) / len; p.ang = Math.sin(T * 9 + p.ph) * .12; } else { p.ang *= .8; p.wait -= dt; if (R() < dt * .6) p.flap = 1; }
            p.x = b.T0[0] + (b.T1[0] - b.T0[0]) * Math.min(1, p.k); p.y = b.T0[1];
            // une autre glisse devant ? on attend son tour
            const busy = pens.some(o => o !== p && o.b === b && o.st === 'slide' && o.k < .35);
            if (p.k >= 1 && (p.wait <= 0 || p.next) && !busy) {
              if (p.next === 'dive') { p.st = 'dive'; p.t = 0; p.x0 = p.x; p.y0 = p.y; }
              else { p.st = 'slide'; p.k = 0; p.v = .25; p.fast = p.next === 'race'; p.rgb = p.nrgb; }
              p.next = null; p.rush = false;
            }
          } else if (p.st === 'slide') {
            p.v += dt * (p.fast ? 2.4 : 1.1); p.k += dt * p.v;
            const [x, y] = quad(b.T1, b.C, b.F, Math.min(1, p.k)), [x2, y2] = quad(b.T1, b.C, b.F, Math.min(1, p.k + .02));
            p.x = x; p.y = y; p.slope = Math.atan2(y2 - y, (x2 - x) || .001 * d);
            if (p.fast && R() < .8) sparks.push({ x, y, vx: -d * u * rnd(1, 4), vy: -u * rnd(1, 4), t: 0, life: rnd(.4, .8), rgb: p.rgb });
            if (p.k >= 1) { p.st = 'fly'; p.vx = d * u * (p.fast ? 24 : 13); p.vy = -u * (p.fast ? 9 : 5); p.t = 0; }
          } else if (p.st === 'fly' || p.st === 'dive') {
            if (p.st === 'dive') {
              // le grand plongeon : un saut en cloche depuis le sommet, la tête bascule vers l'eau (et une vrille dès Divine)
              const D1 = 1.25, k = Math.min(1, p.t / D1), tx = b.F[0] + d * b.w * .45, hgt = G.hz - b.T1[1] + S.H * (.1 + .04 * p.asc);
              p.x = p.x0 + (tx - p.x0) * k; p.y = p.y0 + (G.hz - p.y0) * k * k - hgt * 4 * k * (1 - k) * .55;
              p.spin = d * (Math.PI * .95 * easeOut(c01((k - .25) / .7)) + (p.asc >= 2 ? TAU * easeOut(c01((k - .2) / .6)) : 0));
              if (R() < .9) sparks.push({ x: p.x, y: p.y, vx: rnd(-1, 1) * u * 2, vy: rnd(-1, 1) * u * 2, t: 0, life: rnd(.5, 1), rgb: p.rgb });
              if (k >= 1) { splash(p.x, 1 + .3 * p.asc, p.rgb); p.st = 'swim'; p.y = G.hz; p.spin = 0; for (const o of pens) if (o !== p && o.st !== 'fly' && o.st !== 'dive') o.flap = 1.5; }
            } else {
              p.vy += S.H * .9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.slope = Math.atan2(p.vy, p.vx);
              if (p.y >= G.hz) { splash(p.x, p.fast ? .7 : .35, p.fast ? p.rgb : null); p.st = 'swim'; p.y = G.hz; p.fast = false; }
            }
          } else if (p.st === 'swim') {
            // retour à la nage vers le rebord de l'arrière (en passant sous l'iceberg : on plonge un moment)
            const tx = b.L0[0] - d * u * 2.5, dx = tx - p.x;
            p.x += Math.sign(dx) * Math.min(Math.abs(dx), u * 5 * dt); p.under = Math.abs(p.x - (b.xa + b.w / 2)) < b.w * .42;
            if (Math.abs(dx) < 1) { p.st = 'hop'; p.t = 0; p.x0 = p.x; }
          } else if (p.st === 'hop') {
            const k = Math.min(1, p.t / .45); p.x = p.x0 + (b.L0[0] - p.x0) * k; p.y = G.hz + (b.L0[1] - G.hz) * k - u * 4 * 4 * k * (1 - k);
            if (k >= 1) { p.st = 'climb'; p.k = 0; }
          } else if (p.st === 'slip') {
            // à plat ventre : il glisse un peu, les pattes s'agitent, puis il se relève
            p.k += dt; if (p.k > 2.2) { p.st = p.back; p.k = p.backK; }
          }
        }
        for (const q of drops) { q.t += dt; q.vy += S.H * .9 * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
        drops = drops.filter(q => q.t < q.life && q.y < G.hz + u);
        for (const r of rings) r.t += dt; rings = rings.filter(r => r.t < r.life);
        for (const s of sparks) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; } sparks = sparks.filter(s => s.t < s.life);
        if (flare) { flare.t += dt; if (flare.t > 5) flare = null; }
        for (const f of G.floeP) { f.flap = Math.max(0, f.flap - dt * 2); if (R() < dt * .25) f.flap = 1; }
      },
      draw(S, g) {
        const D = S.dark, T = S.T, { u, hz, s } = G;
        // l'aurore : des rayons le long de deux courbes qui ondulent ; une flambée de la couleur de la rareté sur Mythic+
        const fk = flare ? Math.min(1, flare.t / .3) * Math.exp(-Math.max(0, flare.t - .4) / 1.6) * flare.k : 0;
        g.globalCompositeOperation = D ? 'lighter' : 'source-over';
        const step = Math.max(4, S.W / 120);
        for (const c of G.cur) for (let x = -step; x < S.W + step; x += step) {
          const fx = x / S.W, y = c.y + Math.sin(fx * c.f * Math.PI + T * c.sp * 3 + c.ph) * c.a + Math.sin(fx * 9 + T * .4) * c.a * .25;
          const I = (.55 + .45 * Math.sin(fx * 11 + T * .7 + c.ph)) * (.5 + .5 * Math.sin(fx * 5.3 - T * .3)) * c.k * (1 - .85 * quiet(S, x, y - c.len * .4));
          const L = c.len * (.7 + .3 * Math.sin(fx * 7 + T * .5)) * (1 + .4 * fk);
          g.globalAlpha = Math.min(1, I * (D ? .32 : .16) * (1 + 1.2 * fk)); g.drawImage(RAY, x - step * .6, y - L, step * 2.4, L);
          if (fk > .02) { g.globalAlpha = Math.min(1, I * fk * (D ? .6 : .3)); g.drawImage(spr(flare.rgb), x - step * 2, y - L * .7, step * 5, L * .9); }
        }
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        // la banquise qui dérive, et ses deux manchots
        const fl = G.floe, fx = fl.x + Math.sin(T * .15) * u * 6, fy = hz + u * 1.2 + Math.sin(T * 1.3) * u * .15;
        g.fillStyle = D ? 'rgba(90,170,200,.25)' : 'rgba(180,230,245,.6)'; ell(g, fx, fy + u * .6, fl.w * 1.15, u * 1.2); g.fill();
        g.fillStyle = D ? '#d4e6f5' : '#ffffff'; g.beginPath(); g.moveTo(fx - fl.w, fy); g.lineTo(fx - fl.w * .8, fy - u * .9); g.lineTo(fx + fl.w * .9, fy - u * .8); g.lineTo(fx + fl.w, fy); g.closePath(); g.fill();
        G.floeP.forEach((f, i) => peng(g, fx + fl.w * f.dx, fy - u * .8, s * .85, i ? -1 : 1, Math.sin(T * 2 + f.ph) * .05, f.flap, 'stand', D));
        // les manchots des icebergs
        for (const p of pens) {
          const d = p.b.dir;
          if (p.st === 'swim') { if (p.under) continue; swim(g, p.x, hz, s, -d, T + p.ph, D); continue; }
          if (p.st === 'slide' || p.st === 'fly') { peng(g, p.x, p.y, s, d, (p.slope || 0) - d * 0 , 0, 'belly', D); continue; }
          if (p.st === 'dive') { peng(g, p.x, p.y, s, d, p.spin || 0, 1, 'dive', D); continue; }
          if (p.st === 'slip') { const room = p.back === 'top' ? Math.max(0, Math.abs(p.b.T1[0] - p.x) - s) : u * 1.5; peng(g, p.x + d * Math.min(1, p.k) * Math.min(u * 1.5, room), p.y, s, d, p.back === 'climb' ? Math.atan2(p.b.T0[1] - p.b.L0[1], Math.abs(p.b.T0[0] - p.b.L0[0])) * d : 0, 0, 'flat', D, T * 14); continue; }
          peng(g, p.x, p.y, s, p.st === 'hop' ? -d : d, p.ang, p.flap, 'stand', D);
        }
        // éclaboussures, anneaux sur l'eau, étincelles de la rareté
        for (const r of rings) { const k = r.t / r.life; g.globalAlpha = (1 - k) * .7; g.strokeStyle = D ? '#cfe9ff' : '#ffffff'; g.lineWidth = Math.max(1, u * .2); ell(g, r.x, hz + u * .3, r.r * (.3 + k), r.r * (.3 + k) * .22); g.stroke(); }
        for (const q of drops) { g.globalAlpha = 1 - q.t / q.life; g.fillStyle = q.rgb ? `rgb(${q.rgb})` : D ? '#dff2ff' : '#ffffff'; ell(g, q.x, q.y, u * .22, u * .22); g.fill(); }
        g.globalCompositeOperation = D ? 'lighter' : 'source-over';
        for (const sp of sparks) { g.globalAlpha = (1 - sp.t / sp.life) * .9; const r = u * .9; g.drawImage(spr(sp.rgb || '200,230,255'), sp.x - r, sp.y - r, r * 2, r * 2); }
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        // reflets sur l'eau
        g.fillStyle = D ? 'rgba(190,230,255,.18)' : 'rgba(255,255,255,.45)';
        for (let i = 0; i < 14; i++) { const x = ((i * 137.5 + T * u * (i % 2 ? 1.4 : -1)) % (S.W + 40) + S.W + 40) % (S.W + 40) - 20, y = hz + u * (1.5 + (i * 3.7) % 12); if (y < S.H) g.fillRect(x, y, u * (1.5 + i % 3), Math.max(1, u * .12)); }
      },
      roll(S, tier, n, rank) {
        rank = rank == null ? 1 : rank;
        const rgb = tierRGB(tier, (S.T * 90) % 360), col = S.dark ? rgb : wrTone(rgb, false);
        const onBerg = pens.filter(p => p.st === 'top' || p.st === 'climb');
        const pickTop = () => onBerg.sort((a, b) => (b.st === 'top') - (a.st === 'top') || b.k - a.k)[0];
        if (rank <= 0) {
          // il glisse et tombe à plat ventre, puis se relève
          const p = pickTop(); if (!p) return;
          p.back = p.st; p.backK = p.k; p.st = 'slip'; p.k = 0;
          return;
        }
        if (rank >= 6) {
          const p = pickTop(); if (!p) return;
          p.next = 'dive'; p.rush = true; p.rgb = col; p.asc = rank >= 8 ? 2 : rank >= 7 ? 1 : 0;
          flare = { t: S.still ? .4 : 0, rgb: col, k: rank >= 8 ? 1 : .8 };
          if (p.st === 'top' && p.k >= 1) { p.st = 'dive'; p.t = 0; p.x0 = p.x; p.y0 = p.y; p.next = null; p.rush = false; }
          return;
        }
        if (rank >= 3) { const p = pickTop(); if (p) { p.next = 'race'; p.nrgb = col; p.rush = true; } return; }
        for (const f of G.floeP) f.flap = 1.2;
      },
      debug(S, what) { if (what in TIER_N) st.roll(what, 1, TIER_N[what]); return pens.map(p => p.st).join(','); },
    });
    // Un manchot vu de profil, tourné vers d (1 : vers la droite). pose : stand (debout), belly (à plat ventre, la tête
    // vers l'avant, angle = la pente), dive (tête la première, angle = la rotation), flat (tombé sur le ventre, pattes en l'air).
    function peng(g, x, y, s, d, ang, flap, pose, D, wig) {
      g.save(); g.translate(x, y);
      if (pose === 'belly') { g.rotate(ang); g.scale(d, 1); g.rotate(Math.PI / 2); g.translate(s * .55, 0); }
      else if (pose === 'flat') { g.rotate(ang); g.scale(d, 1); g.rotate(Math.PI / 2); g.translate(s * .55, 0); }
      else if (pose === 'dive') { g.translate(0, -s); g.rotate(ang); g.translate(0, s); g.scale(d, 1); }
      else { g.rotate(ang); g.scale(d, 1); }
      const ink = D ? '#0b0f17' : '#10141c';
      // pattes (en l'air et qui s'agitent quand il est tombé)
      g.fillStyle = '#f59e0b';
      if (pose === 'flat') { const w = Math.sin(wig || 0) * .3; ell(g, -s * .2, -s * .05, s * .22, s * .1, w); g.fill(); ell(g, s * .15, -s * .05, s * .22, s * .1, -w); g.fill(); }
      else { ell(g, -s * .15, 0, s * .24, s * .09); g.fill(); ell(g, s * .2, 0, s * .24, s * .09); g.fill(); }
      // corps, ventre blanc, nageoire
      g.fillStyle = ink; ell(g, 0, -s * .95, s * .55, s * .95); g.fill();
      g.fillStyle = '#f8fafc'; ell(g, s * .16, -s * .86, s * .36, s * .76); g.fill();
      g.fillStyle = ink; g.save(); g.translate(-s * .12, -s * 1.25); g.rotate(-.25 - flap * .9 * (.6 + .4 * Math.sin(flap * 25))); ell(g, 0, s * .4, s * .14, s * .48); g.fill(); g.restore();
      // la tête, l'œil, le bec, la touche de jaune
      g.fillStyle = ink; ell(g, s * .05, -s * 1.78, s * .4, s * .38); g.fill();
      g.fillStyle = '#fbbf24'; ell(g, s * .22, -s * 1.6, s * .14, s * .07, .5); g.fill();
      g.fillStyle = '#ffffff'; ell(g, s * .2, -s * 1.86, s * .1, s * .1); g.fill();
      g.fillStyle = '#0b0f17'; ell(g, s * .23, -s * 1.86, s * .05, s * .05); g.fill();
      g.fillStyle = '#f97316'; g.beginPath(); g.moveTo(s * .38, -s * 1.82); g.lineTo(s * .7, -s * 1.72); g.lineTo(s * .38, -s * 1.66); g.closePath(); g.fill();
      g.restore();
    }
    // un manchot qui nage : le dos et la tête qui dépassent, un sillage en V
    function swim(g, x, y, s, d, T, D) {
      const b = Math.sin(T * 4) * s * .06;
      g.strokeStyle = D ? 'rgba(200,235,255,.45)' : 'rgba(255,255,255,.8)'; g.lineWidth = Math.max(1, s * .1);
      g.beginPath(); g.moveTo(x - d * s * .4, y + s * .05); g.lineTo(x - d * s * 1.5, y - s * .05 + s * .3); g.moveTo(x - d * s * .4, y + s * .05); g.lineTo(x - d * s * 1.5, y + s * .4); g.stroke();
      g.fillStyle = D ? '#0b0f17' : '#10141c'; ell(g, x, y + b, s * .6, s * .2); g.fill(); ell(g, x + d * s * .5, y - s * .2 + b, s * .26, s * .24); g.fill();
      g.fillStyle = '#f97316'; g.beginPath(); g.moveTo(x + d * s * .72, y - s * .24 + b); g.lineTo(x + d * s * .98, y - s * .16 + b); g.lineTo(x + d * s * .72, y - s * .1 + b); g.fill();
    }
    return st;
  };

  /* ---------------------------------------------------------------------------------------------------------------
   * 🚀 Ascent (idée de G8_floppa, 2026-11-13 : « it starts on the ground with some houses and cars ; every roll you go a
   * little higher ; around the 20th roll you see mountains and clouds, then the sky with airplanes or helicopters, then
   * stars, a satellite, and the animation ends with a BIG black hole ; after 3 mins it restarts »). Un voyage en 120 marches :
   * chaque tirage fait monter d'une marche (3 sur Mythic+, 5 sur Divine+, avec un grand coup de vitesse de la couleur de la
   * rareté) ; un tirage raté monte quand même, mais après un petit trou d'air. En bas, une petite ville (les maisons, la
   * route et ses voitures) dont l'horizon descend et rapetisse à mesure qu'on monte, des montagnes derrière, puis des
   * nuages qui passent, des oiseaux, une montgolfière, un hélicoptère, des avions, le ciel qui fonce, la courbe de la Terre,
   * les étoiles, la Lune, un satellite et enfin un grand trou noir. Arrivé en haut, le voyage recommence 3 minutes plus
   * tard. La marche atteinte est gardée dans ce navigateur seulement (localStorage, une commodité : sans lui, on repart du
   * sol). Thème clair : le même voyage de jour, et un espace lavande pâle pour que le texte du site reste lisible.
   * Une jauge très discrète au bord droit montre où on en est.
   */
  SCENES.ascent = layer => {
    const c01 = v => clamp(v, 0, 1), R = Math.random, N = 120, KEY = 'rnginf.ascent', HOLD = 180000;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { saved = null; }
    let target = saved && Number.isFinite(saved.s) ? clamp(Math.round(saved.s), 0, N) : 0, endAt = saved && saved.end || 0;
    if (endAt && Date.now() - endAt > HOLD) { target = 0; endAt = 0; }
    let alt = target, G = {}, lines = [], dipT = 0, dipK = 0, fade = null, flareBH = null, boost = null;
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ s: target, end: endAt })); } catch (e) { /* sans stockage : le voyage repart du sol au prochain chargement */ } };
    const SPR = new Map(), spr = rgb => { let s = SPR.get(rgb); if (!s) { s = halo(rgb); SPR.set(rgb, s); } return s; };
    const sm = (a, b, x) => { const t = c01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
    // la couleur du ciel selon l'altitude (haut, bas) ; deux jeux : la nuit en sombre, le jour en clair
    const SKY = {
      d: [[0, '#0b1636', '#24385f'], [24, '#0a1532', '#1d3566'], [50, '#060d26', '#14275a'], [70, '#03061a', '#0a1236'], [90, '#010208', '#04061a'], [120, '#000004', '#020210']],
      l: [[0, '#6aa6e6', '#d4e9fb'], [24, '#5b97e0', '#bfdcf8'], [50, '#5d7fd2', '#a9c2ee'], [70, '#7a7fcf', '#b9bde9'], [90, '#a7a6e2', '#d2cff1'], [120, '#b9b3ea', '#dcd6f4']],
    };
    const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const skyRGB = (D, a) => skyAt(D, a)[1].slice(4, -1);
    const skyAt = (D, a) => { const k = SKY[D ? 'd' : 'l']; let i = 0; while (i < k.length - 2 && a > k[i + 1][0]) i++; const [a0, t0, b0] = k[i], [a1, t1, b1] = k[i + 1], f = c01((a - a0) / (a1 - a0)); const mix = (x, y) => { const p = hex(x), q = hex(y); return `rgb(${p.map((v, j) => Math.round(v + (q[j] - v) * f)).join(',')})`; }; return [mix(t0, t1), mix(b0, b1)]; };
    // un objet du monde à l'altitude ac (en marches) : où il est à l'écran quand la caméra est à a
    const yOf = (S, ac) => S.H * .45 + (alt - ac) * S.H * .075;
    const st = stage(layer, 'was', {
      layout(S) {
        const { W, H } = S, wide = W > H * 1.1, u = clamp(Math.min(W, H) / 100, 3.6, 11), r = seeded(77);
        G = { u, wide };
        // la ville : des maisons (toits colorés, fenêtres), des arbres ; les voitures roulent sur la route
        G.houses = []; for (let x = -.02; x < 1.02;) { const w = .025 + r() * .035; if (r() < .78) G.houses.push({ x, w, h: .025 + r() * .04, tall: r() < .18, c: ['#c2410c', '#b91c1c', '#1d4ed8', '#047857', '#7c3aed', '#92400e'][Math.floor(r() * 6)], wall: ['#f5e6d3', '#e7d5c0', '#dbe4ee', '#f3e8d0'][Math.floor(r() * 4)], lit: r() }); else G.houses.push({ x, w: w * .5, tree: true }); x += w + .004; }
        if (!G.cars) G.cars = Array.from({ length: wide ? 6 : 4 }, (_, i) => ({ x: r(), v: (.03 + r() * .05) * (i % 2 ? 1 : -1), c: ['#ef4444', '#3b82f6', '#facc15', '#f8fafc', '#22c55e', '#f97316'][i % 6] }));
        G.peaks = Array.from({ length: 9 }, (_, i) => ({ x: (i + r() * .6) / 8 - .08, h: .5 + r() * .5, w: .12 + r() * .1 }));
        G.clouds = Array.from({ length: 30 }, () => ({ ac: 14 + r() * 40, x: r(), w: .12 + r() * .22, sp: (r() - .5) * .006, puffs: 4 + Math.floor(r() * 4), seed: r() * 100 }));
        G.stars = Array.from({ length: Math.round(W * H / 5000) }, () => ({ x: r(), y: r(), r: .5 + r() * 1.3, ph: r() * 7 }));
        G.birds = Array.from({ length: 7 }, (_, i) => ({ ac: 7 + (i % 3) * .8, dx: (i - 3) * .025, dy: Math.abs(i - 3) * .012 }));
        G.bh = wide ? { x: W * .84, y: H * .5 } : { x: W * .5, y: H * .84 };
      },
      paint(S, g) { void g; },
      update(S, dt) {
        const T = S.T;
        dipT = Math.max(0, dipT - dt);
        const want = target - (dipT > 0 ? dipK : 0);
        const prev = alt; alt += (want - alt) * Math.min(1, dt * (boost ? 2.6 : 1.8));
        if (Math.abs(want - alt) < .002) alt = want;
        const v = (alt - prev) / Math.max(dt, .001);
        // le vent de la montée : des traits qui filent vers le bas, plus serrés et colorés sur un grand tirage
        if (v > .2) for (let i = Math.round(Math.min(6, v * (boost ? 2.5 : 1.2)) * dt * 30); i > 0; i--) lines.push({ x: R() * S.W, y: -S.H * .1 * R(), len: S.H * (.05 + .1 * R()) * (boost ? 1.8 : 1), v: S.H * (1.4 + R()) * (boost ? 1.6 : 1), t: 0, rgb: boost && R() < .6 ? boost.rgb : null });
        for (const l of lines) { l.t += dt; l.y += l.v * dt; }
        lines = lines.filter(l => l.y - l.len < S.H && l.t < 2);
        if (boost && alt >= target - .05) boost = null;
        for (const c of G.cars) { c.x += c.v * dt; if (c.x > 1.05) c.x = -.05; if (c.x < -.05) c.x = 1.05; }
        for (const c of G.clouds) c.x = ((c.x + c.sp * dt) % 1.4 + 1.4) % 1.4;
        if (flareBH) { flareBH.t += dt; if (flareBH.t > 4) flareBH = null; }
        // arrivé en haut : 3 minutes devant le trou noir, puis un fondu et on repart du sol
        if (endAt && !fade && Date.now() - endAt > HOLD) fade = { t: 0 };
        if (fade) { fade.t += dt; if (fade.t > 1.2 && !fade.done) { fade.done = true; target = 0; alt = 0; endAt = 0; save(); } if (fade.t > 2.6) fade = null; }
        void T;
      },
      draw(S, g) {
        const D = S.dark, T = S.T, { W, H } = S, { u } = G, a = alt;
        // le ciel
        const [top, bot] = skyAt(D, a), sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, top); sky.addColorStop(1, bot);
        g.fillStyle = sky; g.fillRect(0, 0, W, H);
        // les étoiles (dès le haut de l'atmosphère ; la nuit en bas aussi, un peu)
        const sa = D ? Math.max(.35 * (1 - sm(20, 40, a)), sm(45, 75, a)) : sm(60, 85, a) * .9;
        if (sa > .01) for (const s of G.stars) { const k = .55 + .45 * Math.sin(T * 1.3 + s.ph); g.globalAlpha = sa * k * (1 - .6 * quiet(S, s.x * W, s.y * H)); g.fillStyle = D ? '#ffffff' : '#ffffff'; g.fillRect(s.x * W, s.y * H, s.r, s.r); }
        g.globalAlpha = 1;
        // la Lune, loin, dans l'espace
        const ma = sm(66, 80, a) * (1 - sm(104, 114, a));
        if (ma > .01) { const mx = W * (G.wide ? .16 : .82), my = H * (.2 + .1 * c01((a - 70) / 40)), mr = u * (G.wide ? 5 : 4.2); g.globalAlpha = ma; g.fillStyle = D ? '#e5e7eb' : '#f8fafc'; ell(g, mx, my, mr, mr); g.fill(); g.fillStyle = D ? 'rgba(120,120,140,.45)' : 'rgba(150,150,190,.4)'; for (const [dx, dy, k] of [[-.3, -.2, .25], [.25, .15, .18], [-.05, .4, .14], [.4, -.35, .1]]) { ell(g, mx + dx * mr, my + dy * mr, mr * k, mr * k); g.fill(); } g.globalAlpha = 1; }
        // la courbe de la Terre, en bas, avec sa fine couche d'atmosphère bleue
        const ea = sm(46, 60, a);
        if (ea > .01) {
          const Rr = Math.max(W, H) * 2.2, ey = H * (1.12 - .34 * ea) + Math.max(0, a - 90) * H * .012 + Rr;
          g.globalAlpha = Math.min(1, ea * (1 - sm(100, 118, a) * .6));
          const lg = g.createRadialGradient(W / 2, ey, Rr * .985, W / 2, ey, Rr * 1.03); lg.addColorStop(0, 'rgba(125,211,252,.9)'); lg.addColorStop(.45, 'rgba(96,165,250,.45)'); lg.addColorStop(1, 'rgba(96,165,250,0)');
          g.fillStyle = lg; g.beginPath(); g.arc(W / 2, ey, Rr * 1.03, 0, Math.PI * 2); g.fill();
          const eg = g.createLinearGradient(0, ey - Rr, 0, ey - Rr + H * .4); eg.addColorStop(0, D ? '#1e4f8a' : '#5b9bd8'); eg.addColorStop(.4, D ? '#173d6b' : '#4c86c4'); eg.addColorStop(1, D ? '#0b2342' : '#3b6ea6');
          g.fillStyle = eg; g.beginPath(); g.arc(W / 2, ey, Rr, 0, Math.PI * 2); g.fill();
          // quelques nuages vus d'en haut sur la Terre
          g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 9; i++) { const x = ((i * .137 + T * .002) % 1) * W, y = ey - Rr + H * (.015 + (i % 3) * .02); ell(g, x, y, u * (4 + i % 4 * 2), u * .5); g.fill(); }
          g.globalAlpha = 1;
        }
        // les montagnes, puis la ville : l'horizon descend et tout rapetisse à mesure qu'on monte
        const hz = H * ((G.wide ? .74 : .84) + (G.wide ? .34 : .24) * sm(0, 26, a));
        if (hz < H + u * 2) {
          const sM = 1 / (1 + a * .03), mh = H * (G.wide ? .24 : .12) * sM;
          const mc = D ? ['#1e2a48', '#2c3b60'] : ['#7f93b8', '#a5b6d3'];
          for (const [k, p] of G.peaks.entries()) {
            const x = p.x * W, w = p.w * W * (1.1 + sM * .3), h = mh * p.h;
            g.fillStyle = mc[k % 2]; g.beginPath(); g.moveTo(x - w, hz); g.lineTo(x, hz - h); g.lineTo(x + w, hz); g.closePath(); g.fill();
            g.fillStyle = D ? '#cbd5e1' : '#f8fafc'; g.beginPath(); g.moveTo(x - w * .22, hz - h * .78); g.lineTo(x, hz - h); g.lineTo(x + w * .22, hz - h * .78); g.lineTo(x + w * .08, hz - h * .82); g.lineTo(x - w * .05, hz - h * .74); g.closePath(); g.fill();
          }
          // le sol, la route, les maisons et les arbres (de plus en plus petits)
          const sT = 1 / (1 + a * .22), gh = H * .045 * sT;
          g.fillStyle = D ? '#0f2a1e' : '#6fae6a'; g.fillRect(0, hz, W, H - hz + 2);
          g.fillStyle = D ? '#1f2937' : '#4b5563'; g.fillRect(0, hz + gh * .25, W, gh * .45);
          g.fillStyle = D ? 'rgba(253,224,71,.5)' : 'rgba(255,255,255,.8)'; for (let x = (T * u * 2) % (u * 4) - u * 4; x < W; x += u * 4) g.fillRect(x, hz + gh * .46, u * 2 * sT + 1, Math.max(.5, gh * .04));
          for (const hs of G.houses) {
            const x = W / 2 + (hs.x - .5) * W * (.55 + .45 * sT), w = hs.w * W * sT;
            if (hs.tree) { g.fillStyle = D ? '#0b3d2a' : '#2f7d4a'; ell(g, x + w / 2, hz - w * .8, w * .55, w * .8); g.fill(); continue; }
            const h = hs.h * H * sT * (hs.tall ? 2.2 : 1);
            g.fillStyle = D ? '#3b3f52' : hs.wall; g.fillRect(x, hz - h, w, h);
            g.fillStyle = hs.c; g.beginPath(); g.moveTo(x - w * .08, hz - h); g.lineTo(x + w / 2, hz - h - w * .45); g.lineTo(x + w * 1.08, hz - h); g.closePath(); g.fill();
            if (w > 6) { g.fillStyle = D ? (hs.lit > .4 ? 'rgba(253,224,71,.85)' : 'rgba(30,41,59,.9)') : 'rgba(96,165,250,.8)'; const ww = w * .18; for (let wy = hz - h + h * .2; wy < hz - ww * 1.5; wy += ww * 2.2) { g.fillRect(x + w * .2, wy, ww, ww); g.fillRect(x + w * .62, wy, ww, ww); } }
          }
          for (const c of G.cars) { const x = c.x * W, cw = u * 2.2 * sT + 1, ch = cw * .42, y = hz + gh * (c.v > 0 ? .5 : .32); g.fillStyle = c.c; g.fillRect(x - cw / 2, y - ch, cw, ch); g.fillStyle = D ? '#fde68a' : '#111827'; g.fillRect(x + (c.v > 0 ? cw / 2 - 1.5 : -cw / 2), y - ch * .7, 1.5, ch * .35); }
        }
        // les oiseaux en V, la montgolfière, l'hélicoptère
        for (const b of G.birds) { const y = yOf(S, b.ac) + b.dy * H, x = ((.2 + T * .015) % 1.3 - .15 + b.dx) * W; if (y < -20 || y > H + 20) continue; const f = Math.sin(T * 8 + b.dx * 50) * u * .35; g.strokeStyle = D ? '#cbd5e1' : '#1f2937'; g.lineWidth = Math.max(1, u * .18); g.beginPath(); g.moveTo(x - u * .8, y - f); g.lineTo(x, y); g.lineTo(x + u * .8, y - f); g.stroke(); }
        { const y = yOf(S, 13), x = W * (G.wide ? .14 : .16) + Math.sin(T * .2) * u * 2; if (y > -u * 10 && y < H + u * 10) { const r = u * 2.6; g.fillStyle = '#ef4444'; ell(g, x, y, r, r * 1.15); g.fill(); g.fillStyle = '#facc15'; g.beginPath(); g.moveTo(x - r * .35, y - r * 1.1); g.quadraticCurveTo(x - r * .5, y, x - r * .2, y + r * 1.05); g.lineTo(x + r * .2, y + r * 1.05); g.quadraticCurveTo(x + r * .5, y, x + r * .35, y - r * 1.1); g.closePath(); g.fill(); g.strokeStyle = D ? '#e5e7eb' : '#374151'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - r * .5, y + r * .9); g.lineTo(x - r * .3, y + r * 1.6); g.moveTo(x + r * .5, y + r * .9); g.lineTo(x + r * .3, y + r * 1.6); g.stroke(); g.fillStyle = '#92400e'; g.fillRect(x - r * .32, y + r * 1.55, r * .64, r * .45); } }
        { const y = yOf(S, 22), x = W * (G.wide ? .86 : .8) + Math.sin(T * .3) * u * 4; if (y > -u * 10 && y < H + u * 10) { const s = u * 1.6; g.fillStyle = D ? '#94a3b8' : '#1f2937'; ell(g, x, y, s * 1.3, s * .75); g.fill(); g.fillRect(x + s * .8, y - s * .2, s * 2.2, s * .3); g.fillRect(x + s * 2.8, y - s * .7, s * .25, s * .9); g.fillStyle = D ? '#7dd3fc' : '#93c5fd'; ell(g, x - s * .45, y - s * .1, s * .5, s * .4); g.fill(); g.strokeStyle = D ? '#cbd5e1' : '#111827'; g.lineWidth = Math.max(1, u * .2); const rw = s * 2.2 * Math.abs(Math.cos(T * 30)); g.beginPath(); g.moveTo(x - rw, y - s * .95); g.lineTo(x + rw, y - s * .95); g.moveTo(x, y - s * .95); g.lineTo(x, y - s * .7); g.stroke(); } }
        // les nuages (on les traverse de bas en haut : ils descendent quand on monte)
        g.fillStyle = D ? 'rgb(124,140,172)' : 'rgba(255,255,255,1)';
        for (const c of G.clouds) {
          const y = yOf(S, c.ac); if (y < -H * .2 || y > H * 1.2) continue;
          const x = (c.x - .2) * W, w = c.w * W, al = (D ? .5 : .85) * (1 - .55 * quiet(S, x + w / 2, y));
          g.globalAlpha = al;
          // un seul tracé pour tout le nuage : les bouffées ne se superposent pas en cercles plus foncés
          g.beginPath();
          for (let i = 0; i < c.puffs; i++) { const px = x + w * (i + .5) / c.puffs, py = y - Math.sin(i / (c.puffs - 1 || 1) * Math.PI) * w * .12, pr = w * (.16 + .06 * Math.sin(c.seed + i * 2.1)); g.moveTo(px + pr, py); g.ellipse(px, py, pr, pr * .75, 0, 0, Math.PI * 2); }
          g.moveTo(x + w / 2 + w * .52, y + w * .04); g.ellipse(x + w / 2, y + w * .04, w * .52, w * .1, 0, 0, Math.PI * 2);
          g.fill('nonzero');
        }
        g.globalAlpha = 1;
        // des avions qui traversent, chacun à son altitude (feux clignotants)
        for (let i = 0; i < 4; i++) {
          const ac = 30 + i * 6, y = yOf(S, ac); if (y < -20 || y > H + 20) continue;
          const dir = i % 2 ? -1 : 1, per = 14 + i * 3, k = ((T + i * 5) % per) / per, x = dir > 0 ? -W * .1 + k * W * 1.2 : W * 1.1 - k * W * 1.2, s = u * (1.3 + (i % 2) * .4);
          g.fillStyle = D ? '#cbd5e1' : '#f8fafc'; g.strokeStyle = D ? '#64748b' : '#475569'; g.lineWidth = 1;
          g.beginPath(); g.moveTo(x - dir * s * 2, y); g.lineTo(x + dir * s * 2, y); g.lineTo(x + dir * s * 2.4, y - s * .15); g.lineTo(x - dir * s * 2, y - s * .3); g.closePath(); g.fill(); g.stroke();
          g.beginPath(); g.moveTo(x, y - s * .1); g.lineTo(x - dir * s * .8, y + s * 1); g.lineTo(x - dir * s * .4, y + s * 1); g.lineTo(x + dir * s * .5, y - s * .05); g.closePath(); g.fill(); g.stroke();
          g.beginPath(); g.moveTo(x - dir * s * 1.6, y - s * .2); g.lineTo(x - dir * s * 2.1, y - s * .9); g.lineTo(x - dir * s * 1.85, y - s * .9); g.lineTo(x - dir * s * 1.3, y - s * .2); g.fill();
          if (Math.sin(T * 6 + i) > .6) { g.fillStyle = '#ef4444'; ell(g, x - dir * s * .6, y + s * .9, 1.6, 1.6); g.fill(); }
          if (D) { g.strokeStyle = 'rgba(203,213,225,.25)'; g.lineWidth = Math.max(1, s * .2); g.beginPath(); g.moveTo(x - dir * s * 2.2, y - s * .1); g.lineTo(x - dir * s * 12, y - s * .1); g.stroke(); }
        }
        // le satellite : ses panneaux, son clignotant ; il passe lentement
        { const y = yOf(S, 94) * .6 + H * .12; const vis = sm(84, 92, a) * (1 - sm(104, 110, a)); if (vis > .01) { const k = (T % 26) / 26, x = -W * .1 + k * W * 1.2, s = u * 1.4; g.globalAlpha = vis; g.save(); g.translate(x, y); g.rotate(Math.sin(T * .2) * .2); g.fillStyle = D ? '#cbd5e1' : '#64748b'; g.fillRect(-s * .6, -s * .5, s * 1.2, s); g.fillStyle = D ? '#2563eb' : '#1d4ed8'; g.fillRect(-s * 3.2, -s * .35, s * 2.3, s * .7); g.fillRect(s * .9, -s * .35, s * 2.3, s * .7); g.strokeStyle = D ? '#94a3b8' : '#334155'; g.lineWidth = 1; g.beginPath(); g.moveTo(-s * .9, 0); g.lineTo(s * .9, 0); g.moveTo(0, -s * .5); g.lineTo(0, -s * 1.2); g.stroke(); if (Math.sin(T * 4) > .7) { g.fillStyle = '#ef4444'; ell(g, 0, -s * 1.25, 1.6, 1.6); g.fill(); } g.restore(); g.globalAlpha = 1; } }
        // le trou noir : un disque d'accrétion qui tourne, l'anneau de lumière, le noir absolu au centre
        const bk = sm(100, 120, a);
        if (bk > .01) {
          const { x, y } = G.bh, r = Math.min(W, H) * (G.wide ? .15 : .17) * (.25 + .75 * bk), fl = flareBH ? Math.exp(-flareBH.t * .9) * Math.min(1, flareBH.t / .2) : 0;
          const hot = flareBH ? flareBH.rgb : '253,186,116';
          g.globalCompositeOperation = D ? 'lighter' : 'source-over';
          g.globalAlpha = (D ? .55 : .35) * bk * (1 + fl); g.drawImage(spr(hot), x - r * 3, y - r * 2.2, r * 6, r * 4.4);
          g.globalCompositeOperation = 'source-over';
          // la moitié arrière du disque (déviée au-dessus du trou), puis le trou, puis la moitié avant
          const disk = (front) => {
            for (let i = 0; i < 3; i++) {
              const rx = r * (1.55 + i * .35), ry = rx * .26, w = r * (.22 - i * .05);
              g.strokeStyle = i === 0 ? `rgba(255,240,210,${(.9 * bk).toFixed(3)})` : `rgba(${hot},${((.75 - i * .2) * bk).toFixed(3)})`; g.lineWidth = w;
              g.beginPath(); g.ellipse(x, y, rx, ry, -.12, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); g.stroke();
            }
            g.setLineDash([r * .2, r * .35]); g.lineDashOffset = -T * r * .8; g.strokeStyle = `rgba(255,255,255,${(.35 * bk).toFixed(3)})`; g.lineWidth = r * .06;
            g.beginPath(); g.ellipse(x, y, r * 1.7, r * .44, -.12, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); g.stroke(); g.setLineDash([]);
          };
          disk(false);
          g.strokeStyle = `rgba(${hot},${(.8 * bk).toFixed(3)})`; g.lineWidth = r * .14; g.beginPath(); g.arc(x, y - r * .05, r * 1.05, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
          g.fillStyle = '#000000'; g.globalAlpha = bk; ell(g, x, y, r, r); g.fill();
          g.strokeStyle = `rgba(255,236,200,${(.9 * bk).toFixed(3)})`; g.lineWidth = Math.max(1, r * .03); ell(g, x, y, r * 1.02, r * 1.02); g.stroke();
          g.globalAlpha = 1;
          disk(true);
        }
        // la zone calme derrière le texte du site : un voile de la couleur du ciel par-dessus le décor
        calm(g, S, skyRGB(D, a), D ? .55 : .72);
        // le vent de la montée
        g.lineCap = 'round';
        for (const l of lines) { const al = (D ? .35 : .55) * (1 - .6 * quiet(S, l.x, l.y)); g.strokeStyle = l.rgb ? `rgba(${l.rgb},${al})` : `rgba(255,255,255,${al})`; g.lineWidth = Math.max(1, u * .14); g.beginPath(); g.moveTo(l.x, l.y - l.len); g.lineTo(l.x, l.y); g.stroke(); }
        // la jauge du voyage, très discrète, au bord droit
        { const x = W - Math.max(4, u * .8), y0 = H * .22, y1 = H * .62, p = c01(alt / N); g.strokeStyle = D ? 'rgba(255,255,255,.14)' : 'rgba(30,41,59,.14)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); g.strokeStyle = D ? 'rgba(255,255,255,.4)' : 'rgba(30,41,59,.35)'; g.beginPath(); g.moveTo(x, y1); g.lineTo(x, y1 - (y1 - y0) * p); g.stroke(); g.fillStyle = D ? 'rgba(255,255,255,.7)' : 'rgba(30,41,59,.55)'; ell(g, x, y1 - (y1 - y0) * p, 2.6, 2.6); g.fill(); }
        // le fondu du recommencement
        if (fade) { const k = fade.t < 1.2 ? fade.t / 1.2 : Math.max(0, 1 - (fade.t - 1.2) / 1.4); g.fillStyle = D ? `rgba(0,0,0,${k.toFixed(3)})` : `rgba(255,255,255,${k.toFixed(3)})`; g.fillRect(0, 0, W, H); }
      },
      roll(S, tier, n, rank) {
        rank = rank == null ? 1 : rank;
        const rgb = tierRGB(tier, (S.T * 90) % 360), col = S.dark ? rgb : wrTone(rgb, false);
        if (target >= N) { flareBH = { t: S.still ? .3 : 0, rgb: col }; return; } // tout en haut : le trou noir s'illumine
        const step = rank >= 8 ? 5 : rank >= 6 ? 3 : 1;
        target = Math.min(N, target + step);
        if (target >= N && !endAt) endAt = Date.now();
        save();
        if (rank >= 6) boost = { rgb: col };
        // un raté : un petit trou d'air avant de remonter ; sinon, un léger élan vers le bas (l'anticipation)
        dipT = rank <= 0 ? .55 : .2; dipK = rank <= 0 ? .9 : .25;
        if (S.still) alt = target;
      },
      debug(S, what) { const m = /^alt(\d+)$/.exec(what || ''); if (m) { target = alt = Math.min(N, +m[1]); } else if (what in TIER_N) st.roll(what, 1, TIER_N[what]); return { alt: +alt.toFixed(2), target, endAt }; },
    });
    return st;
  };

  let cur = null;
  // Pose (ou garde) la scène du fond id dans layer. Sans scène pour cet id : arrête l'ancienne.
  function mount(layer, id, ctx) {
    if (cur && cur.layer === layer && cur.id === id && cur.s.alive()) return;
    if (cur) { try { cur.s.stop(); } catch (e) { /* déjà parti */ } cur = null; }
    if (!layer || !SCENES[id]) return;
    try { cur = { layer, id, s: SCENES[id](layer, ctx || {}) }; } catch (e) { cur = null; }
  }
  // Révélation d'un tirage : tier (« mythic »…), n le nombre, rank sa place (TIER_RANK d'app.js, 4 = epic, 6 = mythic).
  function roll(tier, n, rank) {
    if (cur && cur.s.alive() && cur.s.roll) { try { cur.s.roll(tier, n, rank); } catch (e) { /* jamais bloquant */ } }
  }
  root.RNGWallFX = { mount, roll, has: id => !!SCENES[id], _cur: () => cur && cur.s, setMapleHold: v => { mapleHold = MAPLE_HOLD[v] !== undefined ? v : null; } }; // _cur : pour les films de vérification
})(window);
