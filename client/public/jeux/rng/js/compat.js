/* RNG∞ — vieux navigateurs (signalé par IAmNotLucky, 2026-11-25 : « on some phones, you can't leave a duel, and can't
 * cash out in poker … could you say which ones aren't supported? »). Le site n'a pas d'étape de construction : le
 * JavaScript et le CSS récents arrivent tels quels sur les vieux téléphones. Ce fichier est chargé AVANT tous les autres
 * et écrit en JavaScript ancien (var, function, pas de flèche) pour se lire partout, même là où le jeu ne démarre pas :
 *   1. de petits ajouts (polyfills) pour des fonctions récentes, seulement s'il leur manquent ;
 *   2. un échantillon des erreurs JavaScript du site (message court, fichier:ligne ; le navigateur est lu par le
 *      serveur), pour savoir lesquels cassent (api/_jserr.js, liste du jour sur la page Owner) ;
 *   1 bis. un stockage en mémoire quand celui du navigateur est coupé (2026-12-10) ;
 *   3. un bandeau, une fois par appareil, quand le navigateur est plus vieux que le minimum (MIN, aussi dans la FAQ).
 * Le message « RNG∞ n'a pas pu démarrer » (jeu qui ne démarre pas du tout) est un script en ligne de index.html : il doit
 * marcher même si ce fichier ne se charge pas.
 * Minimum décidé le 2026-11-26 d'après l'audit : iOS 15 (Safari 15), Chrome / Edge 88, Samsung Internet 15, Firefox 89.
 * En dessous, la mise en page casse (aspect-ratio, inset…) et des fonctions manquent ; au-dessus, tout marche, avec
 * parfois des couleurs plus simples (color-mix() demande Safari 16.2 / Chrome 111).
 */
(function () {
  'use strict';
  var W = window;

  // ---------------------------------------------------------------- 1. polyfills (rien n'est remplacé s'il existe déjà)
  function def(obj, name, fn) {
    if (!obj || obj[name]) return;
    try { Object.defineProperty(obj, name, { value: fn, configurable: true, writable: true }); } catch (e) { /* objet figé */ }
  }
  function toInt(i) { var k = Number(i) || 0; return k < 0 ? Math.ceil(k) : Math.floor(k); }
  function at(i) { var n = this.length >>> 0, k = toInt(i); if (k < 0) k += n; return k < 0 || k >= n ? undefined : this[k]; }
  var typed = W.Int8Array ? Object.getPrototypeOf(Int8Array.prototype) : null;
  def(Array.prototype, 'at', at); def(String.prototype, 'at', at); def(typed, 'at', at); // Safari 15.4, Chrome 92
  function findLastIndex(fn, self) { for (var i = (this.length >>> 0) - 1; i >= 0; i--) if (fn.call(self, this[i], i, this)) return i; return -1; }
  def(Array.prototype, 'findLastIndex', findLastIndex); // Safari 15.4, Chrome 97
  def(Array.prototype, 'findLast', function (fn, self) { var i = findLastIndex.call(this, fn, self); return i < 0 ? undefined : this[i]; });
  def(Array.prototype, 'toSorted', function (cmp) { return Array.prototype.slice.call(this).sort(cmp); }); // Safari 16, Chrome 110
  def(Array.prototype, 'toReversed', function () { return Array.prototype.slice.call(this).reverse(); });
  def(Object, 'hasOwn', function (o, k) { return Object.prototype.hasOwnProperty.call(Object(o), k); }); // Safari 15.4, Chrome 93
  def(String.prototype, 'replaceAll', function (find, rep) { // Safari 13.1, Chrome 85
    if (find instanceof RegExp) { if (!find.global) throw new TypeError('replaceAll must be called with a global RegExp'); return this.replace(find, rep); }
    return this.replace(new RegExp(String(find).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), rep);
  });
  // Copie par JSON : perd les dates, Map et Set, mais suffit pour des objets simples (Safari 15.4, Chrome 98).
  def(W, 'structuredClone', function (v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); });
  if (W.Promise) def(Promise, 'allSettled', function (list) { // Safari 13, Chrome 76
    return Promise.all(Array.prototype.map.call(list, function (p) {
      return Promise.resolve(p).then(function (value) { return { status: 'fulfilled', value: value }; }, function (reason) { return { status: 'rejected', reason: reason }; });
    }));
  });
  if (W.crypto && W.crypto.getRandomValues) def(W.crypto, 'randomUUID', function () { // Safari 15.4, Chrome 92 (et pages non https)
    var b = new Uint8Array(16); W.crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = []; for (var i = 0; i < 16; i++) h.push((b[i] + 256).toString(16).slice(1));
    return h.slice(0, 4).join('') + '-' + h.slice(4, 6).join('') + '-' + h.slice(6, 8).join('') + '-' + h.slice(8, 10).join('') + '-' + h.slice(10).join('');
  });
  if (W.AbortSignal && W.AbortController) def(W.AbortSignal, 'timeout', function (ms) { // Safari 16, Chrome 103
    var c = new AbortController(); setTimeout(function () { c.abort(); }, ms); return c.signal;
  });
  // ctx.roundRect (Chrome 99, Safari 16, Firefox 112) : quelques skins l'appellent sans repli ; un rayon seul suffit ici.
  if (W.CanvasRenderingContext2D) def(CanvasRenderingContext2D.prototype, 'roundRect', function (x, y, w, h, r) {
    var k = typeof r === 'number' ? r : r && r.length ? (typeof r[0] === 'number' ? r[0] : (r[0] && r[0].x) || 0) : 0;
    k = Math.max(0, Math.min(k, Math.abs(w) / 2, Math.abs(h) / 2));
    this.moveTo(x + k, y); this.arcTo(x + w, y, x + w, y + h, k); this.arcTo(x + w, y + h, x, y + h, k);
    this.arcTo(x, y + h, x, y, k); this.arcTo(x, y, x + w, y, k); this.closePath();
  });

  // ---------------------------------------------------------------- 1 bis. stockage bloqué
  // Signalé sur « Lucide » (2026-12-10 : « ça ne marche pas », sans plus) : sans doute Lucid Browser, un petit navigateur
  // Android bâti sur la WebView du téléphone. Son mode privé coupe le stockage du site (setDomStorageEnabled(false) :
  // localStorage vaut null), et d'autres navigateurs (cookies bloqués) lèvent une SecurityError dès qu'on y touche, même
  // sur indexedDB : store.js plantait alors au chargement et le jeu ne démarrait pas du tout. Ici, un stockage illisible
  // est remplacé par un stockage en mémoire : le jeu marche, mais tout est perdu au rechargement (js/app.js le dit au
  // joueur, et ne recharge plus la page de lui-même). Seule une LECTURE est essayée : un localStorage plein (quota) refuse
  // les écritures mais garde le joueur, il ne doit surtout pas être remplacé.
  function memStorage() {
    var d = {};
    var has = function (k) { return Object.prototype.hasOwnProperty.call(d, k); };
    var s = {
      getItem: function (k) { k = String(k); return has(k) ? d[k] : null; },
      setItem: function (k, v) { d[String(k)] = String(v); },
      removeItem: function (k) { delete d[String(k)]; },
      clear: function () { d = {}; },
      key: function (i) { var a = Object.keys(d); return i >= 0 && i < a.length ? a[i] : null; },
    };
    Object.defineProperty(s, 'length', { get: function () { return Object.keys(d).length; } });
    return s;
  }
  function storageBroken(name) {
    try { var s = W[name]; if (!s) return true; s.getItem('rng-probe'); return false; } catch (e) { return true; }
  }
  var memStore = false;
  ['localStorage', 'sessionStorage'].forEach(function (name) {
    if (!storageBroken(name)) return;
    try {
      Object.defineProperty(W, name, { value: memStorage(), configurable: true, enumerable: true, writable: false });
      if (name === 'localStorage' && !storageBroken(name)) memStore = true;
    } catch (e) { /* propriété figée : le code du jeu a ses propres try/catch */ }
  });
  try { void W.indexedDB; } catch (e) {
    try { Object.defineProperty(W, 'indexedDB', { value: undefined, configurable: true, enumerable: true }); } catch (e2) { /* store.js se protège aussi */ }
  }

  // ---------------------------------------------------------------- 2. échantillon des erreurs
  // Seulement les fichiers du site (js/*.js de cette adresse), 3 par visite au plus, chacune une fois. Pas d'identifiant :
  // le corps ne porte que le message et fichier:ligne (le serveur nettoie et coupe encore, et lit le navigateur).
  var sent = {}, count = 0;
  function where(file, line) {
    var f = String(file || '');
    if (f.indexOf(location.origin + '/') !== 0) return '';
    var m = /\/js\/([\w-]+\.js)(?:[?#]|$)/.exec(f);
    return m ? m[1] + ':' + (Number(line) || 0) : '';
  }
  function sample(msg, file, line) {
    var w = where(file, line), key = String(msg) + '|' + w;
    if (!w || count >= 3 || sent[key]) return;
    sent[key] = 1; count++;
    try {
      var body = JSON.stringify({ action: 'jserr', m: String(msg || '').slice(0, 200), f: w });
      if (W.fetch) W.fetch('/api/site', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true })['catch'](function () {});
      else { var x = new XMLHttpRequest(); x.open('POST', '/api/site'); x.setRequestHeader('Content-Type', 'application/json'); x.send(body); }
    } catch (e) { /* tant pis : ce n'est qu'un échantillon */ }
  }
  var started = Date.now();
  W.addEventListener('error', function (e) {
    if (!e || !e.filename) return;
    sample(e.message, e.filename, e.lineno);
    // Un fichier du jeu qui ne se lit même pas (erreur de syntaxe au chargement) : le jeu ne marchera pas ici.
    if (where(e.filename) && Date.now() - started < 15000 && /SyntaxError|Unexpected|Invalid regular expression|invalid group|Unexpected token/i.test(String(e.message))) banner();
  });
  // Promesse rejetée (async) : le fichier et la ligne viennent de la première ligne de la pile qui est à nous.
  W.addEventListener('unhandledrejection', function (e) {
    var r = e && e.reason, st = String((r && r.stack) || ''), m = /(https?:\/\/[^\s)]+\/js\/[\w-]+\.js[^\s):]*):(\d+)/.exec(st);
    if (m) sample((r && r.message) || String(r), m[1], m[2]);
  });

  // ---------------------------------------------------------------- 3. navigateur trop vieux
  var MIN = { en: 'iOS 15 (Safari 15), Chrome 88, Samsung Internet 15, Firefox 89 or Edge 88', fr: 'iOS 15 (Safari 15), Chrome 88, Samsung Internet 15, Firefox 89 ou Edge 88' };
  W.RNG_MIN_BROWSERS = MIN;
  function tooOld() {
    if (!W.Promise || !Promise.allSettled || !W.fetch || !W.IntersectionObserver) return true;
    // Syntaxe du jeu (?. et ??, Chrome 80, Safari 13.1, Firefox 74) : couverte par le test d'aspect-ratio ci-dessous, plus
    // récent dans chaque navigateur. L'ancien essai par new Function était refusé par la politique de sécurité de
    // index.html (2026-12-04, pas d'eval) et laissait une erreur dans la console de Firefox.
    // Mise en page (aspect-ratio : Safari 15, Chrome 88, Firefox 89)
    try { return !(W.CSS && CSS.supports && CSS.supports('aspect-ratio', '1 / 1')); } catch (e) { return true; }
  }
  var shown = false;
  function banner() {
    if (shown) return;
    try { if (localStorage.getItem('rng-oldb') === '1') return; } catch (e) { /* stockage bloqué : montré à chaque visite */ }
    if (!document.body) { document.addEventListener('DOMContentLoaded', banner); return; }
    shown = true;
    var fr = false;
    try { fr = (localStorage.getItem('rng-lang') || navigator.language || '').toLowerCase().indexOf('fr') === 0; } catch (e) { fr = /^fr/i.test(navigator.language || ''); }
    var box = document.createElement('div');
    box.className = 'oldb';
    box.setAttribute('role', 'alert');
    box.setAttribute('data-no-i18n', '');
    // Styles écrits ici : sur un navigateur trop vieux, la feuille de style elle-même peut mal s'appliquer.
    box.style.cssText = 'position:relative;z-index:2147483000;margin:0;padding:10px 44px 10px 14px;background:#fde68a;color:#1f2937;font:14px/1.4 system-ui,-apple-system,sans-serif;text-align:center;border-bottom:1px solid #d97706';
    var p = document.createElement('span');
    p.textContent = fr
      ? '⚠️ Ton navigateur est trop ancien pour RNG∞ : certains boutons peuvent ne rien faire. Mets-le à jour, ou joue avec ' + MIN.fr + ' ou plus récent.'
      : '⚠️ Your browser is too old for RNG∞: some buttons may not work. Please update it, or play on ' + MIN.en + ' or newer.';
    var ok = document.createElement('button');
    ok.type = 'button';
    ok.textContent = '✕';
    ok.setAttribute('aria-label', fr ? 'Fermer' : 'Close');
    ok.style.cssText = 'position:absolute;top:6px;right:8px;width:32px;height:32px;border:0;border-radius:6px;background:rgba(0,0,0,.08);color:#1f2937;font-size:16px;cursor:pointer';
    ok.onclick = function () { try { localStorage.setItem('rng-oldb', '1'); } catch (e) { /* rien */ } if (box.parentNode) box.parentNode.removeChild(box); };
    box.appendChild(p); box.appendChild(ok);
    document.body.insertBefore(box, document.body.firstChild);
  }
  if (tooOld()) banner();
  // memStorage : localStorage remplacé par la mémoire (rien n'est gardé au rechargement), lu par js/app.js.
  W.RNGCompat = { tooOld: tooOld, banner: banner, memStorage: memStore };
})();
