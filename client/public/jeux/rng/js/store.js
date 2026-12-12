/* RNG∞ — persistance locale (localStorage, et IndexedDB pour l'historique entier depuis le 2026-11-14).
 * Un tirage est stocké en tableau compact [nombre, XP, timestamp] ; les badges se recalculent à la demande.
 * Le champ player.id sert d'identifiant stable pour le futur leaderboard en ligne.
 */
(function (root) {
  'use strict';

  const KEY = 'rnginf.v1';
  const MAX_ROLL = 1000000;
  // Mode difficile (Sacha, 2026-11-02) : ses tirages (0 à 9 999 999 999) ont leur propre historique, rangé à part sous
  // KEY_HARD avec le même format compact. Store.rolls est toujours l'historique du mode choisi (settings.mode) : les pages
  // (History, Stats, Badges…) montrent ainsi le mode en cours sans rien changer.
  const KEY_HARD = 'rnginf.hard';
  const HARD_MAX = 9999999999;
  const maxOf = mode => (mode === 'hard' ? HARD_MAX : MAX_ROLL);

  // Un même tirage peut porter l'heure du serveur ou, enregistré par une ancienne version du site, celle de l'appareil
  // (quelques dixièmes de seconde d'écart) : même nombre à moins d'une minute = même tirage.
  const SAME_ROLL_MS = 60000;
  function rollSet(pairs = []) {
    const byN = new Map();
    const has = (n, t) => (byN.get(n) || []).some(x => Math.abs(x - t) <= SAME_ROLL_MS);
    const set = {
      has,
      add(n, t) {
        if (has(n, t)) return false;
        if (!byN.has(n)) byN.set(n, []);
        byN.get(n).push(t);
        return true;
      },
    };
    for (const [n, t] of pairs) set.add(n, t);
    return set;
  }

  // Historique compact (2026-10-30, signalé par jonahfr : « storage is full » vers 170 000 tirages, le navigateur garde
  // ~5 millions de caractères). Au lieu de [123456,4321,1793238134225] (~29 caractères), chaque tirage s'écrit en base 36
  // « nombre.XP.écart » avec l'écart en ms depuis le tirage précédent, « ! » à la fin s'il est hors ligne : ~13 caractères.
  // Rangé dans « rz » ; « rolls » reste lu pour les anciennes sauvegardes (et par un vieil onglet encore ouvert).
  const pack1 = (r, prev) => r[0].toString(36) + '.' + Math.round(r[1]).toString(36) + '.' + (r[2] - prev).toString(36) + (r[3] ? '!' : '');
  function packRolls(rolls) {
    const out = new Array(rolls.length);
    let prev = 0;
    for (let i = 0; i < rolls.length; i++) { out[i] = pack1(rolls[i], prev); prev = rolls[i][2]; }
    return out.join(',');
  }
  function unpackRolls(s) {
    const rolls = [];
    if (!s) return rolls;
    let prev = 0;
    for (const part of s.split(',')) {
      const off = part.endsWith('!');
      const [a, b, c] = (off ? part.slice(0, -1) : part).split('.');
      const t = prev + parseInt(c, 36);
      prev = t;
      const r = [parseInt(a, 36), parseInt(b, 36), t];
      if (off) r.push(1);
      rolls.push(r);
    }
    return rolls;
  }

  function uid() {
    const bytes = new Uint8Array(8);
    try { crypto.getRandomValues(bytes); } catch (e) { for (let i = 0; i < 8; i++) bytes[i] = Math.floor(Math.random() * 256); }
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  }

  function defaults() {
    return {
      version: 1,
      // secret : prouve au serveur que c'est bien ce navigateur qui tire sous cet identifiant.
      player: { id: uid(), secret: uid() + uid(), name: '' },
      // sound : 'on' ou 'off'. Les anciennes sauvegardes contiennent false (réglage jamais proposé) : il vaut 'on'.
      settings: { speed: 'normal', theme: 'system', sound: 'on' },
      scoreVersion: null,
      rolls: [],
    };
  }

  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      const data = JSON.parse(raw);
      const base = defaults();
      return {
        version: 1,
        player: Object.assign(base.player, data.player),
        settings: Object.assign(base.settings, data.settings),
        scoreVersion: data.scoreVersion || null,
        rolls: (typeof data.rz === 'string' ? unpackRolls(data.rz) : Array.isArray(data.rolls) ? data.rolls : []).filter(r => isValidRoll(r)),
      };
    } catch (e) {
      return defaults();
    }
  }
  function readHard() {
    try {
      const data = JSON.parse(localStorage.getItem(KEY_HARD) || 'null') || {};
      return { scoreVersion: data.scoreVersion || null, rolls: (typeof data.rz === 'string' ? unpackRolls(data.rz) : []).filter(r => isValidRoll(r, HARD_MAX)), packed: null };
    } catch (e) {
      return { scoreVersion: null, rolls: [], packed: null };
    }
  }

  function isValidRoll(r, max = MAX_ROLL) {
    return Array.isArray(r) && Number.isInteger(r[0]) && r[0] >= 0 && r[0] <= max &&
      Number.isFinite(r[1]) && Number.isFinite(r[2]);
  }

  // ---- Historique dans IndexedDB (signalé par jonahfr, 2026-11-14 : 20 761 tirages du 8 novembre et 20 870 du 9 sur le
  // serveur, 0 et ~1 500 sur son téléphone). localStorage tient ~5 millions de caractères par site ; à ~480 000 tirages
  // (6 millions), chaque enregistrement échouait sans bruit, mais syncHistory avançait quand même ses repères (histTo,
  // histArch, histFull) : au rechargement les tirages non enregistrés avaient disparu et le site les croyait reçus.
  // Maintenant, quand IndexedDB marche (presque partout, sans limite réaliste) :
  //   - l'historique entier y est rangé par morceaux, un par mode et par jour UTC (format pack1) : un nouveau tirage ne
  //     réécrit que le morceau du jour, au plus une fois par seconde, et tout part quand la page se cache ou se ferme ;
  //   - localStorage garde le joueur, les réglages et les WIN tirages les plus récents (premier affichage immédiat). Si
  //     même ça ne rentre plus, la fenêtre rétrécit jusqu'à zéro : joueur et réglages s'enregistrent toujours ;
  //   - au chargement, la fenêtre s'affiche tout de suite, puis le reste arrive d'IndexedDB par petites tranches ;
  //   - durable() dit quand ce qui est en mémoire est vraiment écrit : syncHistory n'avance ses repères qu'après.
  // Sans IndexedDB (navigation privée de vieux navigateurs, base qui refuse de s'ouvrir) : tout reste comme avant.
  //
  // Chaque historique a un identifiant (hid, dans settings.hz avec l'id du joueur) : le vider (déconnexion, autre joueur,
  // « Clear history ») en prend un nouveau, et les morceaux de l'ancien sont effacés. L'historique d'un autre joueur ne
  // peut donc jamais revenir, même si l'effacement n'a pas eu le temps de finir.
  const DAY = 86400000;
  const dayOf = t => Math.floor(t / DAY);
  const chunkKey = (hid, day) => `${hid}|${String(day + 1000000).padStart(8, '0')}`;
  const WIN = 60000;
  const IDB_NAME = 'rnginf', IDB_STORE = 'hist';
  const MODES = ['normal', 'hard'];
  const byTime = (a, b) => a[2] - b[2];
  const isSorted = rolls => { for (let i = 1; i < rolls.length; i++) if (rolls[i][2] < rolls[i - 1][2]) return false; return true; };
  const perfNow = () => (root.performance && root.performance.now ? root.performance.now() : Date.now());
  // Rend la main au navigateur entre deux tranches. MessageChannel plutôt que setTimeout : un onglet en arrière-plan
  // n'a droit qu'à un setTimeout par seconde (voire par minute), et le chargement y durerait des heures.
  const yieldNow = () => new Promise(resolve => {
    if (typeof root.MessageChannel !== 'function') { setTimeout(resolve, 0); return; }
    const c = new root.MessageChannel();
    c.port1.onmessage = () => { c.port1.close(); resolve(); };
    c.port2.postMessage(0);
  });
  // Fait tourner step(fin) par tranches de « ms » millisecondes (step renvoie true quand il a fini).
  async function sliced(step, ms = 8) { while (!step(perfNow() + ms)) await yieldNow(); }

  // Rapproche deux listes triées par heure, avec la règle de rollSet (même nombre à moins d'une minute = même tirage),
  // en une seule passe : 850 000 tirages en quelques dizaines de ms, au lieu d'un Map de rollSet qui figeait la page.
  // hit[j] = 1 si base[j] est aussi dans extra ; fresh = les tirages d'extra absents de base, sans doublon entre eux.
  function matcher(base, bl, extra) {
    const hit = new Uint8Array(bl), fresh = [];
    let i = 0, j0 = 0, f0 = 0;
    return {
      hit, fresh,
      step(end) {
        for (; i < extra.length; i++) {
          if ((i & 1023) === 0 && perfNow() > end) return false;
          const e = extra[i], n = e[0], t = e[2];
          while (j0 < bl && base[j0][2] < t - SAME_ROLL_MS) j0++;
          let found = false;
          for (let j = j0; j < bl && base[j][2] <= t + SAME_ROLL_MS; j++) if (base[j][0] === n) { hit[j] = 1; found = true; }
          if (found) continue;
          while (f0 < fresh.length && fresh[f0][2] < t - SAME_ROLL_MS) f0++;
          for (let k = f0; k < fresh.length; k++) if (fresh[k][0] === n) { found = true; break; }
          if (!found) fresh.push(e);
        }
        return true;
      },
    };
  }
  // Fusion de deux listes triées par heure (les « al » premiers tirages de a, et b).
  function mergeSorted(a, al, b) {
    const out = new Array(al + b.length);
    let i = 0, j = 0, k = 0;
    while (i < al && j < b.length) out[k++] = a[i][2] <= b[j][2] ? a[i++] : b[j++];
    while (i < al) out[k++] = a[i++];
    while (j < b.length) out[k++] = b[j++];
    return out;
  }
  // Morceau du jour réécrit par un autre onglet depuis notre dernière lecture : on garde ses tirages en plus des nôtres
  // (les nôtres gagnent pour un même tirage). Un onglet n'efface ainsi jamais ce qu'un autre vient d'écrire.
  function mergeChunk(old, val) {
    if (!old || typeof old.rz !== 'string') return val;
    const ours = unpackRolls(val.rz), theirs = unpackRolls(old.rz);
    if (!isSorted(theirs)) theirs.sort(byTime);
    const m = matcher(ours, ours.length, theirs);
    m.step(Infinity);
    if (!m.fresh.length) return val;
    const rolls = mergeSorted(ours, ours.length, m.fresh);
    return { d: val.d, rz: packRolls(rolls), n: rolls.length, v: val.v, w: val.w };
  }

  // Chaîne compacte des tirages gardés dans localStorage : tous (cap = Infinity) ou les « cap » plus récents, recalculée
  // seulement si l'historique a changé. how : 'append' (un tirage ajouté à la fin : la chaîne ne fait que s'allonger, sinon
  // 200 000 tirages à réécrire à chaque tirage du tirage auto), 'meta' (tirages inchangés), sinon tout est recalculé.
  // La fenêtre ne glisse que par paquets (marge cap / 8) pour que 'append' reste la règle.
  function rzFor(c, cap, how) {
    const rolls = c.rolls, len = rolls.length, pk = c.packed;
    const fits = pk && pk.rolls === rolls && pk.cap === cap && pk.start <= len &&
      (cap === Infinity ? pk.start === 0 : len - pk.start <= cap + Math.max(500, cap >> 3));
    if (fits && how === 'meta' && pk.len === len) return pk.s;
    if (fits && how === 'append' && pk.len === len - 1) {
      pk.s = pk.len > pk.start ? pk.s + ',' + pack1(rolls[len - 1], rolls[len - 2][2]) : pack1(rolls[len - 1], 0);
      pk.len = len;
      return pk.s;
    }
    const start = cap === Infinity ? 0 : Math.max(0, len - cap);
    c.packed = { s: packRolls(start ? rolls.slice(start) : rolls), len, rolls, start, cap };
    return c.packed.s;
  }

  // Petites aides IndexedDB (une base « rnginf », une table « hist » : clé « hid|jour », valeur { d, rz, n, v, w }).
  // d : jour, rz : tirages (pack1), n : nombre, v : version des scores de leur XP, w : écriture (onglet + numéro).
  const hidRange = hid => root.IDBKeyRange.bound(hid + '|', hid + '|~');
  function idbOpen() {
    return new Promise((resolve, reject) => {
      const req = root.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB'));
      req.onblocked = () => reject(new Error('IndexedDB blocked'));
    });
  }
  const txDone = tx => new Promise(resolve => { tx.oncomplete = () => resolve(true); tx.onerror = tx.onabort = () => resolve(false); });
  function idbRead(db, hid) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly'), req = tx.objectStore(IDB_STORE).getAll(hidRange(hid));
      req.onsuccess = () => resolve(req.result || []);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('IndexedDB read'));
    });
  }
  // Écrit des morceaux ; seen : dernière écriture connue de chaque jour (lue au chargement ou faite par cet onglet).
  function idbWrite(db, hid, puts, seen) {
    let tx;
    try { tx = db.transaction(IDB_STORE, 'readwrite'); } catch (e) { return Promise.resolve(false); }
    const st = tx.objectStore(IDB_STORE), done = txDone(tx);
    for (const p of puts) {
      const key = chunkKey(hid, p.day), req = st.get(key);
      req.onsuccess = () => {
        const old = req.result;
        if (old && old.w !== seen.get(p.day)) p.val = mergeChunk(old, p.val);
        st.put(p.val, key);
      };
    }
    return done.then(ok => { if (ok) for (const p of puts) seen.set(p.day, p.val.w); return ok; });
  }
  function idbDelete(db, hid) {
    try { const tx = db.transaction(IDB_STORE, 'readwrite'); tx.objectStore(IDB_STORE).delete(hidRange(hid)); return txDone(tx); } catch (e) { return Promise.resolve(false); }
  }
  // Ménage : les morceaux d'historiques qui ne sont plus ceux de l'appareil (effacement interrompu, ancien joueur).
  function idbGc(db, keep) {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite'), st = tx.objectStore(IDB_STORE);
      if (typeof st.getAllKeys !== 'function') return Promise.resolve(false);
      const req = st.getAllKeys();
      req.onsuccess = () => { for (const k of req.result || []) if (!keep.has(String(k).split('|')[0])) st.delete(k); };
      return txDone(tx);
    } catch (e) { return Promise.resolve(false); }
  }

  const TAB = uid(); // jeton de cet onglet dans « w »
  let wseq = 0;
  const newHz = hid => ({ hid, dirty: new Set(), seen: new Map(), loaded: false, ready: false, loading: null, writing: Promise.resolve(true), waiters: [], fails: 0 });
  // Identifiants d'historique de l'appareil, liés au joueur : un ancien onglet qui change de joueur sans les connaître
  // (site d'avant cette version) en fait prendre de nouveaux au chargement suivant.
  // Aussi rangés dans leur propre clé (relecture du 2026-11-15) : un onglet resté sur la version d'avant pendant la mise à
  // jour réécrit « rnginf.v1 » avec ses réglages, sans hz. Sans cette copie, le chargement suivant aurait pris de nouveaux
  // identifiants et le ménage (idbGc) aurait effacé tout l'historique de l'appareil, y compris des tirages que le serveur
  // n'a plus (au-delà de ses 350 000 par joueur, jonahfr). L'ancienne version ne touche jamais à cette clé.
  const HZ_KEY = 'rnginf.hz';
  const validHz = (z, id) => !!z && z.id === id && typeof z.normal === 'string' && typeof z.hard === 'string';
  function readHz() { try { return JSON.parse(root.localStorage.getItem(HZ_KEY) || 'null'); } catch (e) { return null; } }
  function saveHz(z) { try { root.localStorage.setItem(HZ_KEY, JSON.stringify(z)); } catch (e) { /* stockage bloqué : les réglages en gardent une copie */ } }
  function initHz(state) {
    const own = readHz(), z = state.settings.hz;
    if (validHz(own, state.player.id)) state.settings.hz = own;
    else if (!validHz(z, state.player.id)) state.settings.hz = { id: state.player.id, normal: uid(), hard: uid() };
    saveHz(state.settings.hz);
    return { normal: newHz(state.settings.hz.normal), hard: newHz(state.settings.hz.hard) };
  }

  const listeners = new Set();
  const loadListeners = new Set();

  const Store = {
    state: read(),

    // Chaîne compacte déjà calculée de l'historique en cours (voir rzFor).
    packed: null,
    // Historique de l'autre mode, gardé en mémoire (modes : 'normal' | 'hard').
    other: null, hardDirty: false,
    // IndexedDB : 'pending' (ouverture en cours), 'on', 'off' (indisponible : tout dans localStorage, comme avant).
    idbState: 'pending', db: null, dbP: null, hz: null, gcDone: false, flushTimer: 0,
    // Taille de la fenêtre gardée dans localStorage ; persisted : le dernier enregistrement localStorage a réussi.
    winCap: WIN, persisted: true,
    // Calcul de l'XP de chaque mode (donné par rescore) : pour les tirages d'IndexedDB d'une ancienne version des scores.
    scorers: {},

    get mode() { return this.state.mode || 'normal'; },
    maxRoll() { return maxOf(this.mode); },
    get idbOn() { return this.idbState === 'on'; },
    // Sans IndexedDB : l'ancien fonctionnement, et l'ancien message « stockage plein » (js/app.js).
    get fallback() { return this.idbState === 'off'; },
    // L'historique du mode en cours arrive encore d'IndexedDB (seule la fenêtre de localStorage est là).
    get loading() { return this.idbState !== 'off' && !this.hz[this.mode].loaded; },
    whenLoaded(mode = this.mode) {
      const h = this.hz[mode];
      return h.loaded || this.idbState === 'off' ? Promise.resolve() : new Promise(resolve => h.waiters.push(resolve));
    },
    markLoaded(h) { h.loaded = true; h.waiters.splice(0).forEach(fn => fn()); },
    // Historique d'IndexedDB ajouté (fn(mode, nombre ajouté)) : l'interface recompte la collection et se redessine.
    onLoad(fn) { loadListeners.add(fn); return () => loadListeners.delete(fn); },

    rollsOf(mode) { return mode === this.mode ? this.state.rolls : this.other ? this.other.rolls : null; },
    versionOf(mode) { return mode === this.mode ? this.state.scoreVersion : this.other ? this.other.scoreVersion : null; },
    setRolls(mode, rolls) {
      if (mode === this.mode) { this.state.rolls = rolls; this.packed = null; }
      else if (this.other) { this.other.rolls = rolls; this.other.packed = null; if (mode === 'hard') this.hardDirty = true; }
    },
    // Tirages modifiés sur place : chaînes compactes à refaire.
    touch(mode) {
      if (mode === this.mode) this.packed = null;
      else if (this.other) { this.other.packed = null; if (mode === 'hard') this.hardDirty = true; }
    },
    // Jour à réécrire dans IndexedDB.
    dirty(mode, t) { this.hz[mode].dirty.add(dayOf(t)); this.schedule(); },

    save(how) {
      const hard = this.mode === 'hard', o = this.other;
      const capOf = m => (this.idbState === 'on' && this.hz[m].ready ? this.winCap : Infinity);
      for (;;) {
        const cur = { rolls: this.state.rolls, packed: this.packed };
        const rz = rzFor(cur, capOf(this.mode), how);
        this.packed = cur.packed;
        const orz = () => (o ? rzFor(o, capOf(hard ? 'normal' : 'hard'), 'meta') : '');
        // Le mode normal reste dans KEY (anciennes versions du site comprises) ; le mode difficile va dans KEY_HARD.
        const normal = hard ? { rz: orz(), scoreVersion: o ? o.scoreVersion : null } : { rz, scoreVersion: this.state.scoreVersion };
        try {
          localStorage.setItem(KEY, JSON.stringify({ version: this.state.version, player: this.state.player, settings: this.state.settings, scoreVersion: normal.scoreVersion, rz: normal.rz }));
          if (hard) localStorage.setItem(KEY_HARD, JSON.stringify({ scoreVersion: this.state.scoreVersion, rz }));
          else if (this.hardDirty) localStorage.setItem(KEY_HARD, JSON.stringify({ scoreVersion: o ? o.scoreVersion : null, rz: orz() }));
          this.hardDirty = false;
          this.persisted = true;
          return true;
        } catch (e) {
          // Historique déjà à l'abri dans IndexedDB : la fenêtre rétrécit (jusqu'à zéro) plutôt que de perdre le joueur et
          // les réglages. Sinon (sans IndexedDB, ou copie pas encore finie), comme avant : rien n'est écrit.
          if (this.idbState === 'on' && this.winCap > 0 && (this.hz.normal.ready || this.hz.hard.ready)) { this.winCap = this.winCap > 2000 ? this.winCap >> 2 : 0; continue; }
          this.persisted = false;
          return false;
        }
      }
    },

    // ---- IndexedDB
    initIdb() {
      // Navigateur au stockage bloqué (2026-12-10, « Lucide ») : lire indexedDB peut lever une SecurityError, qui
      // arrêtait tout le chargement du jeu. js/compat.js la neutralise déjà ; ceci reste le filet.
      let idb = null; try { idb = root.indexedDB && root.IDBKeyRange ? root.indexedDB : null; } catch (e) { idb = null; }
      if (!idb) { this.idbState = 'off'; this.dbP = Promise.resolve(null); return; }
      let timer = 0;
      // Base qui ne répond pas (vu sur de vieux Safari) : au bout de 8 s, on reste à localStorage pour cette visite.
      const late = new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('IndexedDB timeout')), 8000); });
      this.dbP = Promise.race([idbOpen(), late]).then(db => {
        clearTimeout(timer);
        if (this.idbState !== 'pending') { db.close(); return null; }
        this.db = db; this.idbState = 'on';
        db.onversionchange = () => db.close();
        db.onclose = () => this.goOff();
        return db;
      }).catch(() => { clearTimeout(timer); this.goOff(); return null; });
      this.load(this.mode);
    },
    // IndexedDB inutilisable : retour au fonctionnement d'avant (tout l'historique en mémoire part dans localStorage).
    goOff() {
      if (this.idbState === 'off') return;
      this.idbState = 'off';
      for (const m of MODES) this.hz[m].waiters.splice(0).forEach(fn => fn());
      this.save();
    },
    load(mode) {
      const h = this.hz[mode];
      if (h.loaded || h.loading || this.idbState === 'off') return;
      h.loading = this.loadNow(mode).catch(() => this.goOff()).then(() => { h.loading = null; });
    },
    async loadNow(mode) {
      const db = await this.dbP, h = this.hz[mode];
      if (!db || this.idbState !== 'on') return;
      for (let tries = 0; tries < 3; tries++) {
        const hid = h.hid;
        if (h.loaded) return;
        const recs = await idbRead(db, hid);
        if (h.hid !== hid || h.loaded) return; // historique vidé entre-temps : le nouveau est vide et déjà prêt
        const ver = this.versionOf(mode), scorer = this.scorers[mode], max = maxOf(mode), extra = [], stale = [];
        const seen = new Map();
        let k = 0;
        await sliced(end => {
          for (; k < recs.length; k++) {
            if (perfNow() > end) return false;
            const rec = recs[k];
            if (!rec || typeof rec.rz !== 'string') continue;
            seen.set(rec.d, rec.w);
            // XP calculée avec une ancienne version des scores : recalculée (par tranches, dans union) et réécrite.
            const redo = !!scorer && rec.v !== ver;
            if (redo) stale.push(rec.d);
            for (const r of unpackRolls(rec.rz)) if (isValidRoll(r, max)) { if (redo) r[1] = NaN; extra.push(r); }
          }
          return true;
        });
        if (h.hid !== hid) return;
        const res = await this.union(mode, extra, scorer);
        if (h.hid !== hid) return;
        if (!res) continue; // historique remplacé pendant le calcul : on recommence
        h.seen = seen;
        // Tirages d'ici absents d'IndexedDB (copie de localStorage la première fois, écriture coupée) : à écrire.
        for (let j = 0; j < res.bl; j++) if (!res.hit[j]) h.dirty.add(dayOf(res.base[j][2]));
        for (const d of stale) h.dirty.add(d);
        this.markLoaded(h);
        if (res.fresh.length || res.changed) this.emit();
        // Main rendue au navigateur entre les étapes : la page redessinée (onLoad) et l'écriture ne s'enchaînent pas
        // dans une seule longue tâche sur un téléphone.
        await yieldNow();
        loadListeners.forEach(fn => { try { fn(mode, res.fresh.length, res.changed); } catch (e) { /* page partie */ } });
        await yieldNow();
        if (!this.gcDone && mode === 'normal') { this.gcDone = true; idbGc(db, new Set([this.hz.normal.hid, this.hz.hard.hid])); }
        await this.flush(mode);
        return;
      }
      throw new Error('history kept changing during load');
    },
    // Ajoute à l'historique du mode les tirages d'extra ([nombre, XP ou NaN, heure, hors ligne ?]) qu'il n'a pas encore,
    // par tranches de quelques ms (850 000 tirages à rapprocher sur un téléphone). L'XP manquante est calculée par
    // scoreOf. null si l'historique a été remplacé entre-temps (vidé, autre joueur) ; sinon base (l'historique d'avant),
    // bl (sa longueur), hit (tirages de base aussi dans extra), fresh (tirages ajoutés), changed.
    // expect : l'historique vu par l'appelant au départ (s'il a été remplacé depuis, rien n'est fusionné).
    async union(mode, extra, scoreOf, expect) {
      let base = this.rollsOf(mode);
      if (!base || (expect && base !== expect)) return null;
      let changed = false;
      // Trié dans un nouveau tableau, jamais sur place (haarrison, 2026-11-24) : la collection du site garde des index
      // dans l'historique et se recompte quand le tableau change (Collection.arr dans js/app.js).
      if (!isSorted(base)) { base = base.slice().sort(byTime); this.setRolls(mode, base); changed = true; }
      if (!isSorted(extra)) extra = extra.slice().sort(byTime);
      const bl = base.length, m = matcher(base, bl, extra);
      await sliced(end => m.step(end));
      let add = m.fresh, k = 0;
      await sliced(end => {
        for (; k < add.length; k++) {
          if ((k & 31) === 0 && perfNow() > end) return false;
          if (!Number.isFinite(add[k][1])) add[k][1] = scoreOf ? scoreOf(add[k][0]) : 0;
        }
        return true;
      });
      if (this.rollsOf(mode) !== base) return null;
      if (add.length) {
        // Tirés pendant le calcul : gardés à la fin, et jamais en double.
        const tail = base.length > bl ? base.slice(bl) : null;
        if (tail) { const known = rollSet(tail.map(r => [r[0], r[2]])); add = add.filter(r => !known.has(r[0], r[2])); }
        const rolls = mergeSorted(base, bl, add);
        if (tail) { for (const r of tail) rolls.push(r); if (!isSorted(rolls)) rolls.sort(byTime); }
        this.setRolls(mode, rolls);
        changed = true;
      }
      return { base, bl, hit: m.hit, fresh: add, changed };
    },
    schedule() {
      if (this.idbState === 'off' || this.flushTimer) return;
      this.flushTimer = setTimeout(() => { this.flushTimer = 0; this.flushAll(); }, 1000);
    },
    // urgent : page cachée ou fermée, tout est préparé tout de suite pour que l'écriture parte avant la fin.
    flushAll(urgent = false) {
      clearTimeout(this.flushTimer); this.flushTimer = 0;
      return Promise.all(MODES.map(m => this.flush(m, urgent)));
    },
    flush(mode, urgent = false) {
      const h = this.hz[mode];
      if (this.idbState !== 'on' || !h.loaded) return Promise.resolve(false);
      return (h.writing = h.writing.then(() => this.writeDirty(mode, urgent), () => this.writeDirty(mode, urgent)));
    },
    async writeDirty(mode, urgent) {
      const h = this.hz[mode], hid = h.hid, rolls = this.rollsOf(mode);
      if (!h.dirty.size || !rolls) { h.dirty.clear(); return this.nowReady(h); }
      const days = h.dirty;
      h.dirty = new Set();
      let min = Infinity;
      for (const d of days) if (d < min) min = d;
      // Les jours à réécrire sont presque toujours à la fin (tirages du jour) : on remonte depuis la fin seulement jusque-là
      // (une heure de marge pour les tirages hors ligne, datés par l'horloge de l'appareil).
      const from = min * DAY - 3600000, byDay = new Map();
      for (let i = rolls.length - 1; i >= 0; i--) {
        const r = rolls[i];
        if (r[2] < from) break;
        const d = dayOf(r[2]);
        if (!days.has(d)) continue;
        const l = byDay.get(d);
        if (l) l.push(r); else byDay.set(d, [r]);
      }
      const ver = this.versionOf(mode), list = [...byDay.keys()], puts = [];
      let k = 0;
      await sliced(end => {
        for (; k < list.length; k++) {
          if (perfNow() > end) return false;
          const l = byDay.get(list[k]).reverse();
          if (!isSorted(l)) l.sort(byTime);
          puts.push({ day: list[k], val: { d: list[k], rz: packRolls(l), n: l.length, v: ver, w: TAB + ':' + (++wseq) } });
        }
        return true;
      }, urgent ? Infinity : 8);
      if (h.hid !== hid || this.idbState !== 'on') return true; // vidé entre-temps : rien à garder
      const ok = puts.length ? await idbWrite(this.db, hid, puts, h.seen) : true;
      if (h.hid !== hid) return true;
      if (!ok) {
        for (const d of days) h.dirty.add(d);
        // IndexedDB refuse d'écrire (disque plein…) : après trois échecs de suite, retour au fonctionnement d'avant.
        if (++h.fails >= 3) this.goOff(); else setTimeout(() => this.flush(mode), 5000 * h.fails);
        return false;
      }
      h.fails = 0;
      return this.nowReady(h);
    },
    // Tout l'historique du mode est dans IndexedDB : localStorage peut ne garder que la fenêtre (la copie est finie).
    nowReady(h) {
      if (!h.ready) { h.ready = true; this.save('meta'); }
      return true;
    },
    // Promesse : true quand l'historique en mémoire du mode est vraiment enregistré (morceaux écrits dans IndexedDB ; sans
    // IndexedDB, dernier enregistrement localStorage réussi). syncHistory n'avance ses repères qu'après.
    async durable(mode = this.mode) {
      if (this.idbState === 'pending') await this.dbP;
      if (this.idbState === 'on') await this.whenLoaded(mode);
      if (this.idbState !== 'on') return this.persisted;
      const all = await this.flushAll();
      return all[MODES.indexOf(mode)] === true;
    },
    // Nouvel historique vide pour ce mode (voir hid plus haut) ; les morceaux de l'ancien sont effacés.
    newHistory(mode) {
      const h = this.hz[mode], old = h.hid;
      h.hid = uid(); h.dirty = new Set(); h.seen = new Map(); h.ready = true; h.fails = 0;
      this.markLoaded(h);
      this.state.settings.hz = Object.assign({}, this.state.settings.hz, { [mode]: h.hid }); saveHz(this.state.settings.hz);
      if (this.dbP) this.dbP.then(db => db && idbDelete(db, old));
    },
    // Lecture de l'historique du compte (syncHistory) en une passe par tranches : ajoute les tirages du serveur absents
    // d'ici, et marque « hors ligne » ceux d'ici absents du serveur (règles de markOffline). entries : [nombre, heure,
    // XP ?] ; after : seuls les tirages plus récents sont jugés. Renvoie null si l'historique a changé entre-temps, sinon
    // { added, localOnly (tirages d'ici à proposer au serveur, [nombre, heure]), marked, changed }.
    async syncWith(mode, entries, { after = -Infinity, scoreOf, graceMs = 120000, now = Date.now() } = {}) {
      // Historique fixé dès l'appel : vidé ou remplacé (autre joueur) pendant la préparation, il ne reçoit rien.
      const start = this.rollsOf(mode), extra = new Array(entries.length);
      let i = 0;
      await sliced(end => {
        for (; i < entries.length; i++) {
          if ((i & 4095) === 0 && perfNow() > end) return false;
          const e = entries[i];
          extra[i] = [e[0], Number.isFinite(e[2]) ? e[2] : NaN, e[1]];
        }
        return true;
      });
      const res = start ? await this.union(mode, extra, scoreOf, start) : null;
      if (!res) return null;
      const { base, bl, hit } = res, localOnly = [], h = this.hz[mode];
      let marked = 0;
      for (let j = 0; j < bl; j++) {
        const r = base[j];
        if (r[2] <= after) continue;
        if (!r[3] && !hit[j]) localOnly.push([r[0], r[2]]);
        if (hit[j] && r[3]) { r.length = 3; marked++; h.dirty.add(dayOf(r[2])); }
        else if (!hit[j] && !r[3] && now - r[2] > graceMs) { r[3] = 1; marked++; h.dirty.add(dayOf(r[2])); }
      }
      for (const r of res.fresh) h.dirty.add(dayOf(r[2]));
      if (marked) this.touch(mode);
      if (res.fresh.length || marked || res.changed) { this.save(); this.emit(); }
      this.schedule();
      return { added: res.fresh.length, localOnly, marked, changed: res.changed };
    },

    // Passe au mode normal ou difficile : Store.rolls devient l'historique de ce mode. Renvoie true s'il a changé.
    useMode(mode) {
      mode = mode === 'hard' ? 'hard' : 'normal';
      if (mode === this.mode && this.state.settings.mode === mode) return false;
      const cur = { rolls: this.state.rolls, scoreVersion: this.state.scoreVersion, packed: this.packed };
      const fresh = !this.other;
      const next = this.other || (mode === 'hard' ? readHard() : { rolls: [], scoreVersion: null, packed: null });
      this.other = cur;
      this.state.rolls = next.rolls; this.state.scoreVersion = next.scoreVersion; this.packed = next.packed;
      this.state.mode = mode; this.state.settings.mode = mode;
      if (fresh) this.load(mode); // le reste de cet historique arrive d'IndexedDB
      this.save();
      this.emit();
      return true;
    },
    // Vide les deux historiques (autre joueur sur l'appareil, déconnexion).
    clearBoth() {
      this.state.rolls = []; this.packed = null;
      this.other = { rolls: [], scoreVersion: null, packed: null }; this.hardDirty = true;
      for (const m of MODES) this.newHistory(m);
    },

    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    emit() { listeners.forEach(fn => fn(this.state)); },

    get rolls() { return this.state.rolls; },
    get player() { return this.state.player; },
    get settings() { return this.state.settings; },

    // t = heure du serveur pour un tirage en ligne : c'est la même clé que dans l'historique du compte.
    // offline : tiré sur l'appareil faute de réponse du serveur. Il reste dans l'historique mais ne compte ni au
    // classement ni dans l'XP affiché (4e case à 1 ; un tirage compté n'en a que trois).
    addRoll(n, ep, t = Date.now(), offline = false) {
      const roll = offline ? [n, ep, t, 1] : [n, ep, t];
      this.state.rolls.push(roll);
      this.dirty(this.mode, t);
      const ok = this.save('append');
      this.emit();
      return { roll, saved: ok };
    },

    setPlayerName(name) {
      this.state.player.name = String(name || '').trim().slice(0, 20);
      this.save('meta');
      this.emit();
    },

    setSetting(key, value) {
      this.state.settings[key] = value;
      this.save('meta');
      this.emit();
    },

    // Nouvel identifiant si l'ancien est réservé sur le serveur par un autre secret (ex. données effacées).
    resetIdentity() {
      this.state.player.id = uid();
      this.state.player.secret = uid() + uid();
      this.state.settings.hz = Object.assign({}, this.state.settings.hz, { id: this.state.player.id }); saveHz(this.state.settings.hz); // historique gardé
      this.save('meta');
    },

    // Adopte le joueur renvoyé par la connexion Google (le même sur tous les appareils).
    setIdentity({ id, secret, google }) {
      // Autre joueur sur cet appareil (signalé par costoroll, 2026-10-30) : un ami se connecte sur mon ordinateur (Google
      // ou mot de passe), puis je me reconnecte ; ses tirages restaient mêlés aux miens (total, meilleurs tirages,
      // Divines), car seul l'identifiant changeait. L'historique de l'appareil est celui du joueur actif : on le vide, et
      // syncHistory recharge celui du compte depuis le serveur. Même joueur (premier lien Google) : rien n'est retiré.
      // hardOpen aussi (Omlet_om, 2026-12-04) : le verrou du mode difficile vu ici était celui de l'autre joueur, et
      // repasser de « fermé » à « ouvert » annonçait « Hard mode unlocked » à chaque reconnexion.
      // speedLv et skipOpen aussi (ContaminatedSludge, 2026-12-09) : la vitesse achetée et le déblocage de « Skip known
      // badges » sont ceux du compte ; l'appareil les relit du serveur après la connexion (afterSignIn, js/app.js).
      if (id !== this.state.player.id) { this.clearBoth(); delete this.state.settings.coins; delete this.state.settings.hardOpen; delete this.state.settings.speedLv; delete this.state.settings.skipOpen; }
      Object.assign(this.state.player, { id, secret, google });
      this.state.settings.hz = Object.assign({}, this.state.settings.hz, { id }); saveHz(this.state.settings.hz);
      this.save();
      this.emit();
    },

    // Déconnexion : l'appareil repart avec un nouveau joueur anonyme ; le compte Google garde le sien.
    signOut() {
      this.state.player = { id: uid(), secret: uid() + uid(), name: '' };
      // Les tirages et le solde du compte restent sur le serveur, pas sur l'appareil (costoroll, 2026-10-30).
      this.clearBoth(); delete this.state.settings.coins; delete this.state.settings.hardOpen; delete this.state.settings.speedLv; delete this.state.settings.skipOpen;
      this.state.settings.hz = Object.assign({}, this.state.settings.hz, { id: this.state.player.id }); saveHz(this.state.settings.hz);
      this.save();
      this.emit();
    },

    // Ajoute les tirages du compte ([nombre, timestamp]) que cet appareil n'a pas encore ; renvoie le nombre ajouté.
    // (syncHistory passe par syncWith, qui fait la même chose par tranches.)
    mergeRolls(entries, scoreOf) {
      const known = rollSet(this.state.rolls.map(r => [r[0], r[2]]));
      let added = 0;
      for (const [n, t, s] of entries) { // s : XP envoyée par le serveur (mode difficile), sinon recalculée
        if (!known.add(n, t)) continue;
        this.state.rolls.push([n, Number.isFinite(s) ? s : scoreOf(n), t]);
        this.hz[this.mode].dirty.add(dayOf(t));
        added++;
      }
      if (added) {
        this.state.rolls.sort((a, b) => a[2] - b[2]);
        this.save();
        this.schedule();
        this.emit();
      }
      return added;
    },

    // Après lecture de l'historique du compte : un tirage absent du serveur est « hors ligne » (non compté), un tirage
    // présent ne l'est pas. Les tout récents sont laissés tels quels : le serveur n'enregistre un tirage de duel qu'à
    // la fin de sa révélation. Renvoie le nombre de tirages dont la marque a changé.
    // after : seuls les tirages plus récents sont jugés (lecture partielle de l'historique, 2026-11-01).
    markOffline(onServer, graceMs = 120000, now = Date.now(), after = -Infinity) {
      let changed = 0;
      for (const r of this.state.rolls) {
        if (r[2] <= after) continue;
        const counted = onServer.has(r[0], r[2]);
        if (counted && r[3]) { r.length = 3; changed++; this.hz[this.mode].dirty.add(dayOf(r[2])); }
        else if (!counted && !r[3] && now - r[2] > graceMs) { r[3] = 1; changed++; this.hz[this.mode].dirty.add(dayOf(r[2])); }
      }
      if (changed) { this.save(); this.schedule(); this.emit(); }
      return changed;
    },

    // Retire les doublons d'un même tirage (voir rollSet) : la synchronisation du 21/09/2026 en a copié quelques-uns.
    dedupeRolls() {
      const known = rollSet();
      const h = this.hz[this.mode];
      const kept = this.state.rolls.filter(r => {
        if (known.add(r[0], r[2])) return true;
        h.dirty.add(dayOf(r[2])); // jour à réécrire sans le doublon
        return false;
      });
      const removed = this.state.rolls.length - kept.length;
      if (removed) {
        this.state.rolls = kept;
        this.save();
        this.schedule();
        this.emit();
      }
      return removed;
    },

    rollSet,

    // Recalcule l'XP stocké de chaque tirage quand la version des scores change. scoreOf est gardé pour les tirages de
    // ce mode qui arrivent plus tard d'IndexedDB avec une XP d'une ancienne version.
    rescore(scoreOf, version) {
      this.scorers[this.mode] = scoreOf;
      if (this.state.scoreVersion === version) return 0;
      let changed = 0;
      for (const r of this.state.rolls) {
        const s = scoreOf(r[0]);
        if (s !== r[1]) { r[1] = s; changed++; this.hz[this.mode].dirty.add(dayOf(r[2])); }
      }
      this.state.scoreVersion = version;
      this.save();
      this.schedule();
      return changed;
    },

    clearRolls() {
      this.state.rolls = [];
      this.packed = null;
      this.newHistory(this.mode);
      this.save();
      this.emit();
    },

    // Sécurité (signalé avec l'export de coopa, 2026-11-18) : le fichier contenait player.secret, et quiconque l'avait
    // pouvait prendre le compte. On ne garde que le pseudo (ni secret, ni identifiant) ; importJSON ne lit que les tirages.
    exportJSON() {
      return JSON.stringify({
        app: 'rng-infinite',
        exportedAt: new Date().toISOString(),
        player: { name: this.state.player.name || '' },
        rolls: this.state.rolls,
      });
    },

    // Fusionne un export : les XP sont recalculés par l'appelant (rescore) pour ne jamais faire confiance au fichier.
    importJSON(text, rescore) {
      const data = JSON.parse(text);
      const incoming = Array.isArray(data.rolls) ? data.rolls : [];
      const seen = new Set(this.state.rolls.map(r => r[2] + ':' + r[0]));
      let added = 0;
      for (const r of incoming) {
        if (!Array.isArray(r) || !Number.isInteger(r[0]) || r[0] < 0 || r[0] > this.maxRoll() || !Number.isFinite(r[2])) continue;
        const key = r[2] + ':' + r[0];
        if (seen.has(key)) continue;
        seen.add(key);
        this.state.rolls.push([r[0], rescore(r[0]), r[2]]);
        this.hz[this.mode].dirty.add(dayOf(r[2]));
        added++;
      }
      this.state.rolls.sort((a, b) => a[2] - b[2]);
      this.save();
      this.schedule();
      this.emit();
      return added;
    },
  };

  // Toujours ouvert en mode normal ; le site repasse en mode difficile (useMode) une fois ses données chargées.
  Store.state.mode = 'normal';
  Store.hz = initHz(Store.state);
  // Fonctions pures, pour les tests (tools/test-store.mjs).
  Store._t = { packRolls, unpackRolls, pack1, rzFor, matcher, mergeSorted, mergeChunk, chunkKey, dayOf, WIN, sliced };
  Store.initIdb();
  // Page cachée ou fermée : les tirages pas encore écrits partent tout de suite.
  try {
    root.addEventListener('pagehide', () => Store.flushAll(true));
    if (root.document) root.document.addEventListener('visibilitychange', () => { if (root.document.visibilityState === 'hidden') Store.flushAll(true); });
  } catch (e) { /* hors navigateur */ }

  root.Store = Store;
})(window);
