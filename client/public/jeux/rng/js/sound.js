/* RNG∞ — sons du tirage, joués en direct par le navigateur (Web Audio). Aucun fichier audio : chaque son est calculé
 * par js/synth.js, avec les instruments et les niveaux de la bande-son du trailer (tools/trailer-audio.mjs).
 *   Sound.play(type, options)    un évènement du jeu (voir RECIPES)
 *   Sound.tick(), Sound.badge()  les deux qui reviennent en rafale
 *   Sound.stop()                 fait taire ce qui sonne (tirage annulé)
 *   Sound.enable(oui)            le réglage du joueur
 *   Sound.unlock()               à appeler pendant un geste du joueur : certains navigateurs n'ouvrent le son qu'à ce moment-là
 *   Sound.warm(liste)            fabrique des sons à l'avance, quand le navigateur n'a rien à faire
 * La chaîne est celle du trailer : chaque son est d'abord adouci (finish), puis part vers la sortie à son niveau, et une
 * part va dans la réverbération. Celle-ci est la réponse impulsionnelle de reverb(), rejouée par un ConvolverNode : le
 * résultat est le même que le mixage hors ligne du film.
 * Le son ne doit jamais casser le jeu : tout ce qui peut échouer ici échoue en silence.
 */
(function (root) {
  'use strict';

  if (!root.RNGSynth) return; // js/synth.js n'est pas arrivé : pas de Sound, le jeu reste muet
  const AC = root.AudioContext || root.webkitAudioContext;
  const RATE = 48000; // débit auquel les sons sont calculés, comme pour le trailer
  const LEVEL = .7;   // niveau général : le son le plus fort (un Mythic) culmine à −1 dB, sans limiteur
  const REVERB = 2.4; // retour de la réverbération, comme dans le trailer
  const TAIL = 2.5;   // secondes de réverbération gardées (ce qui reste après est 100 dB plus bas)
  const RISER = .83;  // durée de la montée avant le dernier chiffre
  const S = root.RNGSynth.create(RATE);

  // ---------------------------------------------------------------- ce que joue chaque évènement
  // Une voix : [son, retard en secondes, niveau, gauche/droite (−1 à 1), part envoyée en réverbération].
  const thud = () => S.gain(S.boom(.6, 100, 50), .6);
  const ring = (n, g) => S.gain(S.bell(S.note(n), .5), g);
  const arpeggio = (level, dt = 0) => [5, 7, 8].map((n, i) => [S.bell(S.note(n), .7, .8), dt + i * .07, level, 0, .45]);
  // ---- Pêche (collab Canne & Dauphins) : des sons 8-bit, comme une vieille console. Ondes carrées (le rapport cyclique
  // donne le grain), bruit « échantillonné-bloqué » pour les éclaboussures, et des glissés de hauteur. Courts et secs.
  const chip = (f0, f1, dur, duty = .5, curve = 3) => {
    const n = Math.round(dur * RATE), o = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const u = i / n, f = f0 * Math.pow(f1 / f0, u); // glissé exponentiel
      ph += f / RATE; ph -= Math.floor(ph);
      const env = Math.min(1, i / (.004 * RATE)) * Math.pow(1 - u, curve);
      o[i] = (ph < duty ? 1 : -1) * env;
    }
    return o;
  };
  // Bruit à la manière des consoles : une valeur au hasard tenue pendant quelques échantillons (plus elle est tenue, plus
  // le bruit est grave). La tenue s'allonge au fil du son : l'éclaboussure part aiguë et retombe.
  const crunch = (dur, hold0, hold1, curve = 2) => {
    const n = Math.round(dur * RATE), o = new Float32Array(n);
    let v = 0, left = 0;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      if (left-- <= 0) { v = Math.random() * 2 - 1; left = Math.round(hold0 + (hold1 - hold0) * u); }
      o[i] = v * Math.min(1, i / (.003 * RATE)) * Math.pow(1 - u, curve);
    }
    return o;
  };
  const tune = (notes, step, duty = .25) => notes.map((f, i) => [chip(f, f, step * 1.6, duty, 1.5), i * step]);
  // ---- Pack ASMR (idée de JAKECisthebest, 2026-10-20). Craquement de cire : une rafale de petits grains de bruit filtré,
  // serrés au début puis espacés (la croûte cède, puis quelques miettes), sur un « pouf » grave et mou.
  const wax = (seed, n = 14, len = .14, f = 1800) => {
    let r = seed;
    const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const grains = [];
    for (let g = 0; g < n; g++) {
      const at = len * Math.pow(g / n, 1.7), lvl = .5 + .5 * rand();
      grains.push(S.delayed(S.gain(S.shape(S.filter(S.noise(.02, seed + g), 'bp', f * (.7 + .6 * rand()), 1.4), S.expo(.003 + .004 * rand(), .0004)), lvl), at));
    }
    const squish = S.osc(.16, t => 130 - 60 * t / .16, S.expo(.045, .006));
    return S.sum(...grains, S.gain(squish, .5));
  };
  // Craquement plus naturel pour le skin ASMR (JAKECisthebest, 2026-10-22 : « plus naturel, comme dans les vidéos ASMR »).
  // Un vrai craquement n'a pas de note : ce sont des dizaines de micro-cassures de hauteur et de force très variées, à des
  // instants irréguliers (serrées quand la croûte cède, puis des miettes), plus le froissement sourd de la matière pressée.
  // Plus croquant (demandé par cat, 2026-10-28 : « make the crunch more crunchy ») : la croûte cède d'abord en une salve
  // serrée de cassures franches (attaque quasi instantanée, extinction en moins d'une milliseconde : c'est ce qui sonne
  // « sec »), puis les miettes s'espacent ; dessous, un coup de dent bref et le craquement sourd de la matière, au lieu
  // du long froissement mou. Mesuré : +0,5 dB seulement sur le chiffre entier (note comprise), toujours sous les autres skins.
  const crackle = (seed, n = 30, len = .2) => {
    let r = seed * 7919 + 13;
    const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const grains = [], bite = Math.round(n * .4);
    let at = 0;
    for (let g = 0; g < n && at < len; g++) {
      const early = g < bite, snap = rand() < (early ? .6 : .2);
      const d = snap ? .0025 + .002 * rand() : .0015 + .002 * rand(), f = snap ? 1800 + 2600 * rand() : 3000 + 2800 * rand();
      const tau = snap ? .0005 + .0006 * rand() : .0003 + .0004 * rand();
      grains.push(S.delayed(S.gain(S.shape(S.filter(S.noise(d + .003, seed * 31 + g), 'bp', f, 1.1 + .8 * rand()), S.expo(tau, .00004)), snap ? .9 + .4 * rand() : .25 + .4 * rand()), at));
      at += early ? .0015 + .004 * rand() : (.004 + .018 * rand()) * (1 + 2 * at / len); // serrées, puis de plus en plus espacées
    }
    const press = S.shape(S.filter(S.noise(.06, seed + 500), 'lp', 700), S.expo(.012, .002));
    const body = S.shape(S.filter(S.noise(.1, seed + 501), 'bp', 1100, .9), S.expo(.02, .001));
    return S.sum(...grains, S.gain(press, .4), S.gain(body, .3));
  };
  // Tintement de verre (skin Lab) : un tube à essai heurte le portoir. Trois partiels aigus inharmoniques qui s'éteignent
  // vite (un tube de verre sonne comme une petite barre libre) et un « tic » de contact très court. k fait varier la hauteur.
  const clink = (k, big = 0) => {
    const f = 1900 * Math.pow(2, ((k * 5) % 7) / 12) * (big ? .9 : 1);
    const parts = [[1, 1, .09 + .05 * big], [2.76, .5, .045 + .02 * big], [5.4, .22, .022]].map(([m, a, d]) => S.gain(S.osc(d * 5, () => f * m, S.expo(d, .0008)), a));
    const tap = S.shape(S.filter(S.noise(.015, 70 + k), 'hp', 3500), S.expo(.0018, .0002));
    return S.sum(...parts, S.gain(tap, .45));
  };
  // Piano (skin Overture, promis à 0casmictechthing, 2026-10-30) : une corde frappée. Six partiels légèrement étirés vers
  // l'aigu (l'inharmonicité d'une vraie corde), les aigus s'éteignent plus vite que la fondamentale, et le petit choc
  // feutré du marteau au début. vel : la force de frappe (plus de marteau et d'aigus).
  const piano = (f, dur = 1.4, vel = 1) => {
    const parts = [[1, 1], [2, .42 * vel], [3, .2 * vel], [4, .1], [5, .05], [6, .03]].map(([m, a]) => {
      const fm = f * m * Math.sqrt(1 + .0004 * m * m), tau = (dur * .32) / Math.pow(m, .65);
      return S.gain(S.osc(Math.min(dur, tau * 5 + .05), () => fm, t => Math.min(1, t / .002) * (.6 * Math.exp(-t / (tau * .25)) + .4 * Math.exp(-t / tau))), a);
    });
    const hammer = S.shape(S.filter(S.noise(.03, Math.round(f)), 'bp', Math.min(3800, f * 4), .8), S.expo(.005, .0004));
    return S.gain(S.sum(...parts, S.gain(hammer, .3 * vel)), .55);
  };
  // La note d'un chiffre (0 à 9) : la gamme de do majeur, do4 à mi5 ; un nombre se joue comme une petite mélodie.
  const PIANO_KEY = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
  const pianoNote = semis => 261.63 * Math.pow(2, semis / 12);
  // Un accord égrené (les notes en demi-tons depuis do4), du grave à l'aigu, un peu plus lent pour les grands.
  const pianoChord = (semis, level, gap = .028, dur = 2.2) => semis.map((n, k) => [piano(pianoNote(n), dur, .8 + .2 * (k / semis.length)), k * gap, level / Math.sqrt(semis.length) * 1.6, ((k / Math.max(1, semis.length - 1)) - .5) * .5, .35]);
  // L'accord de chaque rareté (majeurs et mineurs, comme demandé) ; Infinite : la mineur 7 (la, do, mi, sol).
  // Niveau de chaque accord, mesuré contre le son de rareté d'origine (un Common reste discret, aucune crête au-dessus
  // de l'impact Mythic d'origine).
  const OVERTURE_LEVEL = { common: .3, uncommon: .44, rare: .62, epic: .7, anomaly: .72, mythic: .62, celestial: .75, divine: .85, godlike: .9, infinite: .95 };
  const OVERTURE_CHORDS = {
    trash: [-12, -11, -10], garbage: [-12, -11, -10], landwaste: [-13, -12, -11], // une grappe grave qui sonne faux
    common: [0, 7], uncommon: [0, 4, 7], rare: [-7, -3, 0, 5], epic: [0, 4, 7, 11], anomaly: [-8, -5, -1, 4, 7],
    mythic: [-12, -5, 0, 4, 7, 12], celestial: [-7, 0, 4, 7, 9, 14], divine: [-10, -3, 2, 6, 9, 14, 18],
    godlike: [-15, -8, -3, 1, 4, 9, 13, 16], infinite: [-15, -3, 0, 4, 7, 9, 12, 16, 19],
  };
  // Thock : touche lubrifiée, un coup grave et mat (le bas de course) suivi du retour, plus discret.
  const thock = () => {
    const body = S.sum(S.osc(.12, t => 180 - 70 * Math.exp(-t / .02), S.expo(.03, .001)), S.gain(S.shape(S.filter(S.noise(.03, 7), 'bp', 700, 1.6), S.expo(.006, .0005)), .7));
    const back = S.gain(S.shape(S.filter(S.noise(.02, 8), 'bp', 1100, 1.6), S.expo(.004, .0005)), .35);
    return S.sum(body, S.delayed(back, .07));
  };
  // ---- Fond Keyboard ASMR (idée de kingston, 2026-11-01) : la touche qu'on enfonce en cliquant sur le fond. Un « thock »
  // feutré et grave (une touche épaisse sur un clavier rembourré), un peu différent selon k (0 à 5) pour ne pas sonner
  // en boucle ; big : la barre d'espace ou une grande touche, plus grave et plus longue. Le relâchement suit, plus léger.
  // Plus croquant et plus fort (dog, 2026-11-01 : « isnt crunchy and barely makes a sound. Please make it like a wax crunch
  // asmr » ; LEVIATHAN, 2026-11-02 : pas de son). Mesuré : l'ancien « thock » n'avait presque rien au-dessus de 1 kHz (énergie
  // des aigus 18 dB sous le bouton Wax), inaudible sur un haut-parleur de téléphone ou de portable. Le coup grave reste,
  // mais la touche écrase maintenant une croûte de cire (crackle, la salve de micro-cassures sèches du skin ASMR), avec le
  // clic bref du bas de course ; le relâchement claque un peu plus haut. Normalisé, puis joué plus fort (recette wallKey).
  const keyThock = (k, big) => {
    const f = big ? 118 : 150 + k * 9, bp = big ? 520 : 640 + k * 55;
    const body = S.sum(S.osc(big ? .16 : .11, t => f - 55 * Math.exp(-t / .018), S.expo(big ? .04 : .028, .0012)), S.gain(S.shape(S.filter(S.noise(.03, 60 + k), 'bp', bp, 1.4), S.expo(.007, .0006)), .6));
    const crunch = crackle(300 + k * 11 + big * 70, big ? 30 : 22, big ? .13 : .09);
    const click = S.shape(S.filter(S.noise(.012, 80 + k), 'bp', 3200 + k * 260, 1.2), S.expo(.0018, .0002));
    const lift = S.sum(S.gain(S.shape(S.filter(S.noise(.02, 70 + k), 'bp', bp * 2.2, 1.6), S.expo(.004, .0005)), .35), S.gain(crackle(400 + k * 13 + big * 70, 6, .02), .5));
    const x = S.sum(S.gain(body, .75), S.gain(crunch, 1.1), S.gain(click, .6), S.delayed(lift, (big ? .085 : .07) + k * .004));
    let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
    return S.gain(x, m ? .95 / m : 1);
  };
  // ---- Fond Thunderstorm (idée de finnnnn, 2026-11-01) : un tonnerre lointain, « pas fort, plutôt calme ». Du bruit
  // filtré très grave qui monte doucement, roule (deux ondulations lentes) et s'éteint en trois secondes ; une bande un peu
  // plus haute (vers 380 Hz) pour qu'on l'entende aussi sur un téléphone. Normalisé : son niveau est celui de la recette.
  const rumble = k => {
    const dur = 3.4, low = S.filter(S.filter(S.noise(dur, 300 + k), 'lp', 170 + k * 25, .7), 'lp', 230, .7);
    const mid = S.gain(S.filter(S.noise(dur, 310 + k), 'bp', 380 + k * 40, .9), .25);
    const x = S.shape(S.sum(low, mid), t => Math.min(1, t / .35) * Math.exp(-t / 1.05) * (.72 + .28 * Math.sin(t * 5.3 + k) * Math.sin(t * 2.1 + 1)));
    let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
    return S.gain(x, m ? .8 / m : 1);
  };
  // ---- Packs de sons du tirage (idée d'Angelicide9, 2026-10-21 ; achetés dans la boutique, js/shop.js SOUNDS).
  // Chaque pack donne sa note à chaque chiffre (même place dans la gamme : la montée reste) et son propre son de rareté.
  // La rareté garde son escalade : un coup sec pour un raté, puis une, deux, trois notes ; à partir d'Epic, le coup du
  // dernier chiffre du pack (jusqu'à quatre) puis sa gerbe. Plus rien du son d'origine dessous (TunaGaming, 2026-12-07).
  // Cymbale (pack Drums) : bruit très aigu adouci par finish, long et clair, avec un « ping » métallique inharmonique.
  const cymbal = (len, seed) => S.sum(
    S.shape(S.filter(S.noise(len, seed), 'hp', 5200, .6), S.expo(len * .28, .002)),
    S.gain(S.shape(S.filter(S.noise(len * .6, seed + 1), 'bp', 3300, 3), S.expo(len * .12, .002)), .6),
    ...[[587, .25], [829, .18], [1243, .12]].map(([f, a]) => S.gain(S.osc(len * .5, () => f, S.expo(len * .15, .002)), a)));
  // Tom (pack Drums) : la note qui s'écrase un peu vers le bas, et la peau frappée.
  const tom = f => S.sum(S.osc(.4, t => f * (1 + .5 * Math.exp(-t / .025)), S.expo(.11, .001)),
    S.gain(S.shape(S.filter(S.noise(.04, Math.round(f)), 'bp', 1800, 1), S.expo(.008, .0005)), .5));
  // Pièce (pack Coins) : deux partiels aigus inharmoniques, un tintement court ; deux rebonds sur le comptoir.
  const coin = (k, big = 0) => {
    const f = 2350 * Math.pow(2, ((k * 2) % 5) / 12);
    const ding = d => S.sum(...[[1, 1], [1.47, .55], [2.1, .25]].map(([m, a]) => S.gain(S.osc(d * 5, () => f * m, S.expo(d * (1.3 - m * .25), .0006)), a)));
    return S.sum(ding(.08 + .08 * big), S.delayed(S.gain(ding(.03), .35), .055), S.delayed(S.gain(ding(.02), .15), .095));
  };
  // Zap doux (pack Space) : une note qui glisse depuis l'octave du dessus, triangle filtrée, avec un léger vibrato.
  const zap = (f, len = .32) => S.filter(S.osc(len, t => f * (1 + Math.exp(-t / .035)) * (1 + .012 * Math.sin(t * 38)), S.expo(len * .3, .004), ph => (2 / Math.PI) * Math.asin(Math.sin(ph))), 'lp', 2400);
  // Carillon (pack Glass) : cloche de cristal, la note deux octaves plus haut, partiels clairs et longs.
  const crystal = (f, d = .6) => S.sum(S.bell(f, d, 2.2), S.gain(S.osc(d * 3, () => f * 4.2, S.expo(d * .18, .001)), .12));
  // ---- Coin-coin (Duck Race, idée de Deadshot, 2026-10-27 ; aussi dans le pack Meme) : une dent de scie nasale qui
  // retombe, passée par deux formants (le « a » d'un canard). k décale la hauteur d'un demi-ton par cran.
  const saw = ph => ((ph / Math.PI) % 2) - 1;
  const quack = (k = 0, len = .17) => {
    const f0 = 470 * Math.pow(2, k / 12);
    const v = S.osc(len, t => f0 * (1.08 - .38 * t / len), t => Math.min(1, t / .012) * Math.pow(Math.max(0, 1 - t / len), 1.3), saw);
    return S.sum(S.gain(S.filter(v, 'bp', 1250, 2.4), 1.3), S.gain(S.filter(v, 'bp', 700, 3), .9), S.gain(S.filter(v, 'lp', 400), .25));
  };
  // ---- Bouton Pickle (idée d'Edward et de Dylanrulez123, 2026-10-27) : un « squish » mouillé. Un bruit dont la bande
  // descend très vite (la matière qui s'écrase), un « bloup » grave et une petite bulle qui éclate juste après.
  const squish = (seed = 5) => {
    const wet = S.shape(S.filter(S.noise(.17, seed), 'bp', t => 1900 * Math.exp(-t / .045) + 240, 3.2), t => Math.min(1, t / .006) * Math.exp(-t / .05));
    const blub = S.osc(.15, t => 85 + 150 * Math.exp(-t / .03), S.expo(.04, .004));
    const pop = S.delayed(S.shape(S.filter(S.noise(.03, seed + 1), 'bp', 2400, 2), S.expo(.005, .0005)), .085);
    return S.sum(S.gain(wet, 1.7), S.gain(blub, .6), S.gain(pop, .3));
  };
  // ---- Pack Meme (idée de 17black, 2026-10-27) : des bruits de dessin animé, tous calculés ici (aucun échantillon,
  // aucune mélodie connue) : « boing » de ressort, klaxon de clown, sifflet à coulisse et coin-coin.
  // Boing : la note part haut, retombe, et tremblote comme un ressort qui vibre de moins en moins.
  const boing = (f, len = .34) => S.osc(len, t => f * (1 + .6 * Math.exp(-t / .025)) * (1 + .12 * Math.sin(2 * Math.PI * 24 * t) * Math.exp(-t / .18)), S.expo(len * .35, .002), ph => Math.sin(ph) + .25 * Math.sin(2 * ph));
  // Klaxon à poire : deux ondes saturées à peine désaccordées, qui montent en place, puis un filtre nasal.
  const honk = (f, len = .2) => {
    const sh = ph => Math.tanh(4 * Math.sin(ph)), amp = t => Math.min(1, t / .01) * Math.max(0, Math.min(1, (len - t) / .04));
    const fr = d => t => f * d * (.9 + .1 * Math.min(1, t / .03));
    return S.filter(S.filter(S.sum(S.osc(len, fr(1), amp, sh), S.osc(len, fr(1.007), amp, sh)), 'bp', 1100, 1.2), 'lp', 2500);
  };
  // Sifflet à coulisse : une note pure qui glisse de f0 à f1, un léger vibrato et un peu de souffle.
  const slide = (f0, f1, len = .3) => {
    const amp = t => Math.min(1, t / .02) * Math.max(0, Math.min(1, (len - t) / .06));
    const tone = S.osc(len, t => (f0 + (f1 - f0) * Math.pow(Math.min(1, t / (len * .8)), .7)) * (1 + .015 * Math.sin(2 * Math.PI * 7 * t)), amp);
    return S.sum(tone, S.gain(S.shape(S.filter(S.noise(len, 77), 'bp', f1, 6), amp), .12));
  };
  // ---- Pack Soft Taps (idée de 17black, 2026-10-27 ; nom choisi pour ne pas se confondre avec le skin ASMR ni le fond
  // ASMR Bubbles) : des petits tapotements du bout des doigts sur du bois, des clics très doux et des carillons feutrés.
  const tap = (f, seed) => S.sum(
    S.shape(S.filter(S.noise(.06, seed), 'lp', 1300), S.expo(.012, .001)),
    S.gain(S.osc(.2, () => f, S.expo(.045, .002)), .45),
    S.gain(S.shape(S.filter(S.noise(.01, seed + 9), 'hp', 3000), S.expo(.0015, .0002)), .12));
  const softChime = (f, d = .7) => S.filter(S.bell(f, d, .4), 'lp', 2800);
  // ---- Pack Clicky (idées de Niall : « un son de pop », et de sennybex1 : « un clic de clavier ou de souris »,
  // 2026-10-28). Tout est calculé ici, aucun enregistrement.
  // Touche mécanique : le « tic » très bref du ressort, le claquement de la touche en bas de course (bruit court), la
  // coque en plastique qui résonne une fraction de seconde (accordée sur la note du chiffre : la montée reste), le coup
  // sourd du boîtier, puis la touche qui remonte, plus discrète. up = 0 : touche morte, sans retour.
  const clack = (f, seed, up = 1) => {
    const tic = S.shape(S.filter(S.noise(.006, seed), 'bp', 4200, 2.2), S.expo(.0007, .0001));
    const hit = S.shape(S.filter(S.noise(.03, seed + 1), 'bp', 2300, 1.3), S.expo(.004, .0002));
    const shell = S.osc(.05, () => f, S.expo(.009, .0003));
    const body = S.osc(.06, t => 150 + 90 * Math.exp(-t / .006), S.expo(.012, .0004));
    const back = S.shape(S.filter(S.noise(.02, seed + 2), 'bp', 3000, 1.6), S.expo(.003, .0002));
    return S.sum(S.gain(tic, .55), hit, S.gain(shell, .5), S.gain(body, .45), S.delayed(S.gain(back, .35 * up), .055 + .008 * (seed % 3)));
  };
  // Clic de souris : deux claquements secs, l'appui puis le relâchement (plus léger et un peu plus haut).
  const mouseClick = (seed, f = 3400) => {
    const snap = (s, ff, d) => S.sum(S.shape(S.filter(S.noise(.012, s), 'bp', ff, 3), S.expo(d, .0001)), S.gain(S.osc(.02, () => ff * .5, S.expo(d * 1.4, .0002)), .3));
    return S.sum(snap(seed, f, .0012), S.delayed(S.gain(snap(seed + 1, f * 1.18, .0009), .55), .075));
  };
  // Pop doux : une bulle de bouche ; la note remonte vite jusqu'à sa hauteur (comme un petit bouchon) puis s'éteint,
  // avec un souffle à peine audible à l'attaque.
  const pop = (f, len = .1) => S.sum(S.osc(len, t => f * (.55 + .5 * Math.min(1, t / .022)), S.expo(len * .26, .0015)),
    S.gain(S.shape(S.filter(S.noise(.01, Math.round(f)), 'bp', 1800, 1), S.expo(.002, .0002)), .25));
  // ---- Pack Slime (idée de Ggggssnoop, 2026-11-01) : de la gelée qu'on écrase. Splat : un bruit mouillé dont la bande
  // retombe très vite (la matière qui s'étale) ; blorp : une note ronde qui glisse en place et tremble comme une gelée
  // (vibrato rapide qui s'amortit), accordée sur le chiffre (la montée reste). Rien d'enregistré, rien d'emprunté.
  const blorp = (f, len = .26) => S.osc(len, t => f * (1 + .35 * Math.exp(-t / .03)) * (1 + .06 * Math.sin(2 * Math.PI * 17 * t) * Math.exp(-t / .12)), S.expo(len * .3, .003), ph => Math.sin(ph) + .18 * Math.sin(3 * ph));
  const splat = (seed, big = 0) => S.shape(S.filter(S.noise(.14 + .08 * big, seed), 'bp', t => 1500 * Math.exp(-t / (.035 + .02 * big)) + 220, 2.6), t => Math.min(1, t / .004) * Math.exp(-t / (.04 + .03 * big)));
  // ---- Bouton Cardboard Box (idée de MAYO, 2026-11-01) : un « pof » sourd de carton écrasé et le froissement du carton.
  const cardboard = () => S.sum(S.gain(S.osc(.12, t => 115 + 90 * Math.exp(-t / .012), S.expo(.028, .002)), .9), S.gain(wax(77, 9, .11, 1100), .7));
  // ---- Bouton Bubble Wrap (idée de Jguz01, 2026-11-01) : une bulle de papier bulle qui éclate. Le claquement très sec
  // (attaque instantanée, éteint en une milliseconde), l'air qui s'échappe, et le petit coup sourd du plastique. k : la
  // bulle (de 0 à 4), pour que deux pressions de suite ne sonnent pas pareil.
  const wrapPop = (k = 0) => {
    const f = 1900 + (k % 5) * 170;
    return S.sum(S.shape(S.filter(S.noise(.008, 50 + k), 'bp', f * 1.5, 1.2), S.expo(.0012, .0001)),
      S.gain(S.shape(S.filter(S.noise(.05, 70 + k), 'bp', f * .6, 1.6), S.expo(.011, .001)), .55),
      S.gain(S.osc(.05, t => 240 * (1 + Math.exp(-t / .004)), S.expo(.01, .001)), .45));
  };
  // ---- Pack Meow (idée de baby boy, 2026-11-01, assorti au skin Cat). Un miaulement synthétisé, aucun enregistrement :
  // une voix en dent de scie (les cordes vocales) dont la hauteur monte puis retombe (« mi-aou »), passée par deux
  // formants qui glissent du « i » au « a » puis au « ou » (la gueule qui s'ouvre et se referme), avec un léger vibrato
  // et un souffle. f : la hauteur du chiffre (la montée de la gamme reste) ; len : court pour un « mew », long pour un « meow ».
  const meow = (f, len = .2, seed = 3) => {
    const amp = t => Math.min(1, t / .025) * Math.pow(Math.max(0, 1 - t / len), .7) * (.6 + .4 * Math.min(1, t / (len * .3)));
    const pitch = t => { const u = t / len; return f * (.86 + .3 * Math.sin(Math.PI * Math.min(1, u * 1.25)) - .12 * u) * (1 + .018 * Math.sin(2 * Math.PI * 6 * t)); };
    const v = S.osc(len, pitch, amp, saw);
    const f1 = t => { const u = t / len; return 420 + 520 * Math.sin(Math.PI * Math.min(1, u * 1.1)); };
    const f2 = t => { const u = t / len; return 2500 - 1500 * Math.pow(u, .8); };
    const breath = S.shape(S.filter(S.noise(len, seed), 'bp', f2, 2), t => amp(t) * .5);
    return S.sum(S.gain(S.filter(v, 'bp', f1, 2.2), 1.2), S.gain(S.filter(v, 'bp', f2, 3), .9), S.gain(S.filter(v, 'lp', 600), .15), S.gain(breath, .12));
  };
  // Ronron : un souffle grave qui bat 26 fois par seconde (le chat inspire et expire), pour les raretés et le raté.
  const purr = (len = .7, seed = 8) => S.shape(S.filter(S.noise(len, seed), 'lp', 320), t => Math.min(1, t / .05) * Math.min(1, (len - t) / .15) * (.35 + .65 * Math.pow(Math.max(0, Math.sin(Math.PI * 26 * t)), 2)));
  // ---- Pack Gravel (route XP, niveau 15, Sacha, 2026-11-11) : une randonnée, tout calculé ici. Les cailloux : des
  // dizaines de chocs minuscules (bruit filtré très bref, plus aigu et plus sec que la cire), serrés quand le pied se pose
  // puis de plus en plus espacés (les derniers cailloux qui roulent). lo / hi : la bande des chocs.
  const pebbles = (seed, n, len, lo, hi) => {
    let r = seed * 7919 + 17;
    const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const out = [];
    let at = 0;
    for (let g = 0; g < n && at < len; g++) {
      const d = .003 + .004 * rand();
      out.push(S.delayed(S.gain(S.shape(S.filter(S.noise(d + .004, seed * 53 + g), 'bp', lo + (hi - lo) * rand(), 1.4 + rand()), S.expo(.0007 + .0013 * rand(), .0001)), .3 + .7 * rand()), at));
      at += (.0012 + .005 * rand()) * (1 + 3 * at / len);
    }
    return S.sum(...out);
  };
  // Un pas sur le gravier : le coup sourd du talon, le gravier qui s'écrase dessous (bruit grave et court), puis la salve
  // de cailloux. heavy : un pas appuyé (le bâton planté au dernier chiffre, un raté).
  const gravelStep = (seed, heavy = 0) => S.sum(
    pebbles(seed, 30 + 14 * heavy, .11 + .05 * heavy, 1300, 4200),
    S.gain(S.osc(.1, t => 92 - 30 * t / .1, S.expo(.02 + .01 * heavy, .002)), .5 + .3 * heavy),
    S.gain(S.shape(S.filter(S.noise(.1, seed + 900), 'bp', 850, .7), t => Math.min(1, t / .004) * Math.exp(-t / .028)), .45));
  // Bâton de marche qui tape une pierre : un « toc » boisé accordé sur le chiffre (la montée de la gamme reste) et, juste
  // après, le clic sec et aigu d'un caillou (deux partiels inharmoniques très courts). final : le bâton se plante dans le gravier.
  const stickTap = (f, k, final = 0) => S.sum(
    S.gain(S.osc(.16, () => f, S.expo(.032, .0008)), .85), S.gain(S.osc(.08, () => f * 2.71, S.expo(.01, .0005)), .3),
    S.gain(S.shape(S.filter(S.noise(.03, 500 + k), 'bp', 1700, 2), S.expo(.004, .0003)), .55),
    S.delayed(S.sum(...[[3150, .32], [4630, .16]].map(([m, a]) => S.gain(S.osc(.04, () => m * (1 + .03 * (k % 4)), S.expo(.005, .0002)), a))), .014),
    ...(final ? [S.delayed(S.gain(gravelStep(700 + k, 1), .7), .02)] : []));
  // Cloche de randonnée : une petite cloche de laiton accrochée au sac, frappée trois fois par son battant (le pas qui la
  // secoue), de plus en plus doucement. Partiels de cloche (inharmoniques) ; bright, de 0 à 1 : plus de partiels aigus
  // pour les raretés hautes, sans jamais dépasser la note (douce, comme le reste du jeu).
  const trailBell = (f, len = .8, bright = 0) => {
    const strike = g => S.sum(...[[1, 1, 1], [2.32, .3 + .25 * bright, .45], [4.25, .08 + .18 * bright, .25], [6.6, .03 + .08 * bright, .14]]
      .map(([m, a, d]) => S.gain(S.osc(len * d * 4, () => f * m, S.expo(len * d, .0015)), a * g)));
    return S.filter(S.sum(strike(1), S.delayed(strike(.32), .12), S.delayed(strike(.14), .21)), 'lp', 3600 + 2400 * bright);
  };
  // ---- Bouton Signpost (route XP, niveau 5, Sacha, 2026-11-11) : la pancarte qui pivote sur son clou. Un grincement de
  // bois (frottement « accroche-glisse » : des impulsions irrégulières dont la cadence monte puis retombe, passées par
  // trois résonances de planche), puis le petit coup sourd quand elle s'arrête. Normalisé : son niveau est celui de la recette.
  const creak = () => {
    const len = .3, n = Math.round(len * RATE), x = new Float32Array(n);
    for (let i = 0, next = 0, k = 0; i < n; i++) {
      if (i < next) continue;
      x[i] = 1 - .4 * (((k * 7) % 5) / 5);
      k++;
      next = i + Math.round((RATE / (60 + 110 * Math.sin(Math.PI * Math.min(1, (i / n) * .95)))) * (.85 + .3 * (((k * 13) % 7) / 7)));
    }
    const body = S.shape(S.sum(S.filter(x, 'bp', 520, 6), S.gain(S.filter(x, 'bp', 1150, 7), .7), S.gain(S.filter(x, 'bp', 2300, 8), .3)), t => Math.min(1, t / .03) * Math.pow(Math.max(0, 1 - t / len), .6));
    const knock = S.sum(S.osc(.12, t => 210 - 60 * t / .12, S.expo(.025, .001)), S.gain(S.shape(S.filter(S.noise(.03, 77), 'bp', 1300, 1.5), S.expo(.004, .0004)), .6));
    const y = S.sum(body, S.delayed(S.gain(knock, .5), len - .03));
    let m = 0; for (let i = 0; i < y.length; i++) m = Math.max(m, Math.abs(y[i]));
    return S.gain(y, m ? .95 / m : 1);
  };
  const norm = (x, to = .9) => { let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); return S.gain(x, m ? to / m : 1); };
  // ---- Pack Stratosphere (route XP, niveau 125, Sacha, 2026-11-11, phase 2) : la haute altitude, tout calculé ici.
  // Le vent : un souffle de bruit dans un passe-bande dont le centre glisse (up : de combien il monte, ou descend si
  // négatif), en cloche (sin²) : les souffles des cliquetis se chevauchent en un vent continu qui va et vient.
  const gust = (seed, len, f, up = 0, q = 1.6) => norm(S.shape(S.filter(S.noise(len, seed), 'bp', t => f * (1 + up * t / len), q), t => Math.pow(Math.sin(Math.PI * t / len), 2)));
  // Ping de givre : une note pure, attaque instantanée, deux partiels inharmoniques très aigus qui s'éteignent vite (le
  // « tink » d'un cristal de glace).
  const icePing = (f, d = .5) => S.sum(S.osc(d * 5, () => f, S.expo(d, .0015)),
    S.gain(S.osc(d * 2.5, () => f * 2.76, S.expo(d * .25, .001)), .28), S.gain(S.osc(d * 1.2, () => f * 5.18, S.expo(d * .08, .0008)), .14));
  // Un chiffre : le ping, son écho une octave au-dessus (l'air est vide là-haut, le son porte), un souffle très bref ;
  // final : une quinte en plus, plus longue.
  const skyPing = (f, k, final = 0) => S.sum(icePing(f, final ? .75 : .4), S.delayed(S.gain(icePing(f * 2, .22), .2), .09),
    S.gain(S.shape(S.filter(S.noise(.12, 860 + k), 'bp', 5200, 1.2), S.expo(.03, .002)), .1),
    ...(final ? [S.delayed(S.gain(icePing(f * 1.5, .6), .42), .055), S.delayed(S.gain(icePing(f * 3, .3), .12), .16)] : []));
  // Nappe : deux voix en triangle désaccordées de ± 7 cents sur f (elles battent lentement : la largeur) et deux plus
  // douces sur f2 (l'autre note de l'accord), attaque lente, longue tenue ; au-dessus, l'octave qui scintille (trémolo
  // rapide) et un souffle aigu, d'autant plus présents que bright (0 à 1) est grand. La rareté joue ces nappes l'une
  // après l'autre : un accord qui s'ouvre. (Triangle calculé sur la phase, sans asin, et enveloppe lue dans une table :
  // les nappes sont longues et la rareté se calcule pendant le tirage.)
  const tri = ph => { const u = (ph / (2 * Math.PI)) % 1; return 4 * Math.abs(u - .5) - 1; };
  const skyPad = (f, f2, len, bright = 0) => {
    const n = Math.ceil(len * RATE), tab = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) { const t = i / RATE; tab[i] = Math.min(1, t / .11) * Math.exp(-t / (len * .4)); }
    const env = t => tab[Math.min(n, (t * RATE) | 0)];
    const body = S.sum(...[[f, -7, 1], [f, 7, 1], [f2, -4, .5], [f2, 5, .5]].map(([ff, c, g]) => { const fc = ff * Math.pow(2, c / 1200); return S.gain(S.osc(len, () => fc, env, tri), g); }));
    const shimmer = S.osc(len, () => f * 2.004, t => env(t) * (.55 + .45 * Math.sin(2 * Math.PI * 7.5 * t)));
    const air = S.shape(S.filter(S.noise(len, Math.round(f)), 'bp', Math.min(7000, f * 5), 3), env);
    return S.sum(S.gain(body, .33), S.gain(shimmer, .1 + .25 * bright), S.gain(norm(air), .05 + .1 * bright));
  };
  // ---- Pack Choir of Stars (Star Path, 4e renaissance, Sacha, 2026-11-11, phase 2) : des « voix » calculées, aucun
  // enregistrement. Une voix : une dent de scie (les cordes vocales) avec un vibrato qui n'arrive qu'après l'attaque et
  // un peu de souffle, passée par trois formants (les résonances de la bouche) qui font la voyelle : « a », « o », « ou ».
  // glide : la note qui glisse (un « oooh » déçu pour un raté).
  const VOWELS = { a: [[800, 1, 6], [1150, .55, 8], [2900, .14, 10]], o: [[450, 1, 5], [800, .5, 7], [2830, .1, 10]], u: [[325, 1, 5], [700, .3, 7], [2530, .06, 10]] };
  const cords = (f, len, seed, att, glide) => {
    const rate = 5 + (seed % 5) * .18;
    const amp = t => Math.min(1, t / att) * Math.min(1, Math.max(0, (len - t) / (len * .5)));
    return S.osc(len, t => f * (1 + glide * t / len) * (1 + .012 * Math.min(1, t / .3) * Math.sin(2 * Math.PI * rate * t + seed)), amp, saw);
  };
  // Un chœur : n voix sur la même note, désaccordées et décalées de quelques millisecondes (on n'est jamais tous
  // ensemble), un souffle commun, puis la voyelle (les formants, une seule fois pour tout le chœur), normalisé.
  const DETUNE = [0, -9, 8, -16, 14, 4];
  const choir = (f, len, vowel, n, seed, att = .05, glide = 0) => {
    const src = S.sum(...Array.from({ length: n }, (_, k) => S.delayed(cords(f * Math.pow(2, DETUNE[k] / 1200), len, seed * 7 + k, att, glide), k * .011)),
      S.gain(S.shape(S.noise(len, 970 + seed), t => Math.min(1, t / att) * Math.max(0, 1 - t / len)), .05 * n));
    return norm(S.sum(...VOWELS[vowel].map(([ff, g, q]) => S.gain(S.filter(src, 'bp', ff, q), g))));
  };
  // Étincelles : de petites cloches très aiguës qui tintent au hasard (graine fixe) autour de la voix.
  const sparkle = (seed, n, f) => {
    let r = seed * 7919 + 3;
    const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    return S.sum(...Array.from({ length: n }, (_, k) => S.delayed(S.gain(S.bell(f * [1, 1.5, 2, 1.25][k % 4], .22 + .2 * rand(), 1.5), .4 + .6 * rand()), k * .07 + .05 * rand())));
  };
  // ---- Pack Woof (idée d'Arlo, 2026-11-12, assorti au pack Meow) : un aboiement synthétisé, aucun enregistrement.
  // Une voix en dent de scie dont la hauteur saute puis retombe vite, rendue rugueuse par une modulation à la moitié de
  // sa fréquence (le grain d'une gorge de chien), une attaque râpeuse (souffle filtré) et deux formants qui s'ouvrent du
  // « ou » au « a » puis se referment (« wouf »). f : la hauteur du chiffre (la montée de la gamme reste) ; len : court
  // pour un « arf », long pour un « WOUF » ; big : plus de corps et de souffle.
  const bark = (f, len = .15, seed = 5, big = 0) => {
    const amp = t => Math.min(1, t / .005) * Math.pow(Math.max(0, 1 - t / len), 1.5 - .5 * big);
    const v = S.shape(S.osc(len, t => { const u = t / len; return f * (.8 + .5 * Math.sin(Math.PI * Math.min(1, u * 2.4)) * Math.exp(-u * 1.4) - .12 * u); }, amp, saw), t => .62 + .38 * Math.sin(Math.PI * f * t));
    const open = t => Math.sin(Math.PI * Math.min(1, (t / len) * 1.3));
    const rasp = S.shape(S.filter(S.noise(len, seed), 'bp', t => 1100 + 900 * open(t), 1.3), t => amp(t) * (.25 + .75 * Math.exp(-t / .025)));
    return S.sum(S.gain(S.filter(v, 'bp', t => 380 + 420 * open(t), 2), 1.2), S.gain(S.filter(v, 'bp', t => 950 + 650 * open(t), 3), .75),
      S.gain(S.filter(v, 'lp', 450), .3 + .2 * big), S.gain(rasp, .22 + .12 * big));
  };
  // Hurlement (les raretés les plus hautes) : la même gorge, mais la note monte doucement, tient en tremblant et retombe ;
  // les formants glissent du « a » au « ou » (« aouuu »).
  const howl = (f, len = .9, seed = 7) => {
    const amp = t => Math.min(1, t / .09) * Math.min(1, Math.max(0, (len - t) / (len * .4)));
    const v = S.osc(len, t => { const u = t / len; return f * (.85 + .2 * Math.min(1, u * 3) - .18 * Math.max(0, u - .65)) * (1 + .02 * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1, t / .3)); }, amp, saw);
    const vow = t => Math.min(1, t / len * 1.4);
    return S.sum(S.gain(S.filter(v, 'bp', t => 750 - 380 * vow(t), 2.4), 1.1), S.gain(S.filter(v, 'bp', t => 1250 - 520 * vow(t), 3.5), .55), S.gain(S.shape(S.filter(S.noise(len, seed), 'bp', 1400, 2), amp), .05));
  };
  // Gémissement (un raté) : un petit couinement aigu qui retombe en tremblant, puis un soupir grave par le nez.
  const whine = (f, len = .55) => S.sum(
    S.filter(S.osc(len, t => f * (1.06 - .3 * t / len) * (1 + .03 * Math.sin(2 * Math.PI * 8 * t)), t => Math.min(1, t / .04) * Math.pow(Math.max(0, 1 - t / len), .8), ph => Math.sin(ph) + .2 * Math.sin(2 * ph)), 'lp', 2200),
    S.delayed(S.gain(S.shape(S.filter(S.noise(.35, 91), 'lp', 600), t => Math.min(1, t / .03) * Math.exp(-t / .1)), .5), len + .05));
  // ---- Pack Clock (promis à korbinluck, 2026-11-12) : une horloge, tout calculé ici. L'échappement : deux petits chocs
  // métalliques à quelques millisecondes (la roue frappe l'ancre, puis la dent retombe) et la caisse en bois qui résonne
  // un instant. tock : plus grave et plus mat que tick ; low (0 à 1) : plus grave encore (le remontoir, un raté).
  const escapement = (seed, tock = 0, low = 0) => {
    const f = (tock ? 1900 : 2700) * (1 - .4 * low);
    const hit = d => S.shape(S.filter(S.noise(.012, seed * 3 + d), 'bp', f * (1 + .18 * d), 3.5), S.expo(.0011, .0001));
    const box = S.osc(.05, () => (tock ? 480 : 700) * (1 - .35 * low), S.expo(.009 + .006 * low, .0005));
    return S.sum(hit(0), S.delayed(S.gain(hit(1), .45), .006 + .002 * tock), S.gain(box, .3 + .2 * low));
  };
  // Timbre d'horloge : une cloche de laiton frappée (partiels inharmoniques qui s'éteignent plus vite que la note).
  // bright, de 0 à 1 : plus de partiels aigus et, au-dessus de .5, le bourdon grave d'un gong de comtoise qui bat
  // lentement sous la note : le carillon s'enrichit avec la rareté. Chaque partiel s'arrête 30 dB sous son attaque, et
  // ceux qui dépasseraient 5 kHz sont baissés plutôt que filtrés : le calcul reste court (la rareté se calcule pendant
  // le tirage).
  const clockBell = (f, len = .9, bright = 0) => {
    const parts = [[1, 1, 1], [2, .3 + .2 * bright, .55], [2.76, .1 + .22 * bright, .4], [4.07, .03 + .15 * bright, .25], [5.4, .015 + .08 * bright, .15]]
      .map(([m, a, d]) => S.gain(S.osc(len * d * 3.5, () => f * m, S.expo(len * d, .002)), f * m > 5000 ? a * .3 : a));
    const hum = bright > .5 ? [S.gain(S.osc(len * 2.2, t => f / 2 * (1 + .002 * Math.sin(2 * Math.PI * 1.3 * t)), S.expo(len * .7, .01)), .5 * (bright - .3))] : [];
    return S.sum(...parts, ...hum);
  };
  // Un chiffre : l'aiguille avance d'un cran (l'échappement, plus appuyé) et un petit « ting » accordé sur le chiffre ;
  // final : le timbre sonne vraiment, un peu plus grave et plus long.
  const clockLock = (f, k, final = 0) => S.sum(S.gain(escapement(40 + k, k % 2, .2), .8), S.delayed(final ? S.gain(clockBell(f * .5, .9, .35), .5) : S.gain(clockBell(f, .22, 0), .7), .012));
  // Un raté : l'horloge se dérègle. Quatre tic-tac de plus en plus lents et graves, le ressort qui saute (une note qui
  // dégringole en vibrant) et le balancier qui cogne la caisse.
  const windDown = () => S.sum(...[0, .16, .36, .62].map((at, j) => S.delayed(escapement(70 + j, j % 2, .25 * j), at)),
    S.delayed(S.gain(S.osc(.55, t => 900 * Math.exp(-t / .2) * (1 + .18 * Math.sin(2 * Math.PI * 22 * t) * Math.exp(-t / .3)), S.expo(.16, .002), ph => Math.sin(ph) + .3 * Math.sin(3 * ph)), .55), .82),
    S.delayed(S.gain(thud(), .9), 1.05));
  // ---- Son de raté « dessin animé » (idée de Windows10/2010, Discord, 2026-11-11 ; réglage « Bad roll sound »). Une
  // trompette bouchée qui se plaint : une dent de scie (le cuivre) passée par un filtre « wah » qui s'ouvre et se referme
  // (la sourdine qu'on écarte du pavillon). Deux « womp » qui descendent d'un ton, puis un long qui s'affaisse en
  // tremblant (« womp womp wommmp ») : intervalles, durées et timbre calculés ici, rien d'emprunté. low : Garbage et
  // Land Waste, plus grave et plus lent.
  const wah = (f, len, wahs = 1, sag = 0, wobble = 0) => {
    const amp = t => Math.min(1, t / .02) * Math.min(1, Math.max(0, (len - t) / .07));
    const v = S.osc(len, t => f * (1 - sag * Math.pow(t / len, 1.6)) * (1 + wobble * Math.sin(2 * Math.PI * 6 * t) * Math.min(1, t / .3)), amp, saw);
    const open = t => 380 + 1000 * Math.pow(Math.sin(Math.PI * wahs * Math.min(1, t / len)), 2);
    return S.sum(S.gain(S.filter(v, 'bp', open, 2.4), 1.3), S.gain(S.filter(v, 'lp', 700), .3));
  };
  const failSting = (low = 0) => {
    const f = low ? 185 : 220, k = low ? 1.2 : 1, tone = Math.pow(2, -2 / 12);
    return S.sum(wah(f, .24 * k, 1), S.delayed(wah(f * tone, .24 * k, 1), .32 * k),
      S.delayed(wah(f * tone * tone, 1.05 * k, 2.5, .1, .03), .64 * k),
      ...(low ? [S.delayed(S.gain(thud(), .8), .64 * k + 1.05 * k - .05)] : []));
  };
  // ---- Pack Fireworks (idée de rnfinitg, 2026-11-11, pour le Nouvel An) : un feu d'artifice, tout calculé ici.
  // Le crépitement des étoiles qui retombent : des dizaines de micro-claquements écrits dans un seul tampon puis filtrés
  // une fois (un filtre par grain coûtait trop : la rareté se calcule pendant le tirage). n : le nombre de grains,
  // len : la durée de la pluie, at : son départ.
  const fwCrackle = (seed, n, len, at = 0, f = 2600) => {
    let r = seed * 7919 + 17;
    const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647), SR = S.SR, out = new Float32Array(Math.ceil((at + len + .02) * SR));
    for (let g = 0; g < n; g++) {
      const i0 = Math.round((at + len * Math.pow(rand(), 1.3)) * SR), tau = (.0004 + .0012 * rand()) * SR, a = .35 + .65 * rand(), m = Math.min(out.length - i0, Math.round(tau * 5));
      for (let j = 0; j < m; j++) out[i0 + j] += (rand() * 2 - 1) * a * Math.exp(-j / tau);
    }
    return S.filter(out, 'bp', f, .8);
  };
  // La détonation : un coup grave qui tombe (la charge), un claquement de bruit dont le filtre se referme vite et un
  // souffle. big, de 0 à 1 : plus de corps et une traîne plus longue.
  const fwBang = (seed, big = 0) => S.sum(
    S.gain(S.osc(.35 + .4 * big, t => 48 + (70 + 40 * big) * Math.exp(-t / .035), S.expo(.07 + .1 * big, .0015)), .9),
    S.gain(S.shape(S.filter(S.noise(.18 + .25 * big, seed), 'lp', t => 280 + 3200 * Math.exp(-t / (.012 + .01 * big))), S.expo(.025 + .035 * big, .0006)), .85),
    S.gain(S.shape(S.filter(S.noise(.5 + .4 * big, seed + 1), 'bp', 900, .7), S.expo(.08 + .12 * big, .004)), .12 + .1 * big));
  // Une étincelle accordée : une petite note claire qui s'éteint vite (la gamme monte toujours avec les chiffres).
  const fwGlint = (f, len = .3) => S.osc(len * 2.5, () => f, S.expo(len * .45, .002), ph => Math.sin(ph) + .2 * Math.sin(3 * ph));
  // La fusée qui monte : un sifflement dont la note grimpe, et le souffle de la poudre. f : sa hauteur de départ.
  const fwWhistle = (seed, f = 700, len = .42) => {
    const amp = t => Math.min(1, t / .05) * Math.pow(Math.max(0, 1 - t / len), .7);
    return S.sum(S.gain(S.osc(len, t => f * (1 + 1.2 * Math.pow(t / len, 1.3)) * (1 + .008 * Math.sin(2 * Math.PI * 23 * t)), amp), .55),
      S.gain(S.shape(S.filter(S.noise(len, seed), 'bp', t => 1500 + 1300 * t / len, 1.2), amp), .45));
  };
  // Un chiffre : un « pop » de petite fusée, une étincelle accordée et quelques grésillements ; final : une vraie
  // détonation et sa pluie d'étoiles.
  const fwPop = (f, k, final = 0) => final
    ? S.sum(S.gain(fwBang(80 + k, .45), .7), S.delayed(S.gain(fwCrackle(90 + k, 70, .55, 0, 2900), .4), .07), S.delayed(S.gain(fwGlint(f, .45), .2), .02))
    : S.sum(S.gain(fwBang(60 + k, 0), .75), S.delayed(S.gain(fwCrackle(70 + k, 12, .16, 0, 3200), .4), .05), S.delayed(S.gain(fwGlint(f, .22), .2), .01));
  // Une gerbe de la rareté : chaque bombe éclate plus fort et pleut plus longtemps que la précédente (n monte).
  const fwBurst = (n, seed) => { const b = Math.min(1, Math.max(0, (n - 3) / 12)); return S.sum(fwBang(seed, .35 + .65 * b), S.delayed(S.gain(fwCrackle(seed + 7, Math.round(40 + 110 * b), .5 + .7 * b, 0, 2400 + 600 * b), .45 + .15 * b), .09), S.delayed(S.gain(fwGlint(S.note(n + 5), .5), .14), .03)); };
  // Un raté : la fusée monte, s'étouffe à mi-course (« pfff ») et retombe en trois grésillements.
  const fwDud = () => S.sum(S.gain(fwWhistle(300, 520, .34), .9),
    S.delayed(S.gain(S.shape(S.filter(S.noise(.3, 301), 'lp', 900), t => Math.min(1, t / .01) * Math.exp(-t / .07)), .6), .3),
    S.delayed(S.gain(fwCrackle(302, 5, .5, 0, 1500), .35), .45));
  // ---- Liste F3 du 2026-11-22 : trois packs de joueurs, tout calculé ici (aucun enregistrement).
  // Creamy (idée d'ann joe, 2026-10-29 : « creamy clicks… it sounds better than normal clicks ») : le « thock » feutré
  // d'un clavier lubrifié, l'opposé de Clicky. Pas de « tic » de ressort ni d'aigu : un choc grave et rond de la touche en
  // fond de course (la coque résonne bas, accordée sur le chiffre), un souffle de plastique très filtré, et la remontée,
  // plus douce encore. up = 0 : la touche reste enfoncée (un raté).
  const creamThock = (f, seed, up = 1) => {
    const body = S.osc(.09, t => f * (1 + .25 * Math.exp(-t / .004)), S.expo(.022, .0012), ph => Math.sin(ph) + .15 * Math.sin(2 * ph));
    const knock = S.osc(.07, t => 120 + 70 * Math.exp(-t / .005), S.expo(.016, .0008));
    const felt = S.shape(S.filter(S.filter(S.noise(.04, seed), 'lp', 1300), 'lp', 1300), S.expo(.006, .0006));
    const back = S.sum(S.gain(S.osc(.05, () => f * 1.5, S.expo(.01, .001)), .35), S.gain(S.shape(S.filter(S.noise(.02, seed + 1), 'lp', 1600), S.expo(.004, .0005)), .5));
    return S.sum(S.gain(body, .7), S.gain(knock, .55), S.gain(felt, .9), S.delayed(S.gain(back, .4 * up), .07 + .006 * (seed % 3)));
  };
  // Une note crémeuse pour la rareté : ronde comme une goutte de marimba feutrée, sans attaque dure.
  const cream = (f, len = .4) => S.filter(S.osc(len, () => f, t => Math.min(1, t / .006) * Math.exp(-t / (len * .28)), ph => Math.sin(ph) + .12 * Math.sin(2 * ph) + .05 * Math.sin(3 * ph)), 'lp', 1800);
  // Roar (idée de 67lord, 2026-11-15 : « add a lion sound ») : une gorge de grand félin. Une voix en dent de scie très
  // grave, rendue rauque par une modulation lente et irrégulière (le râle), passée dans deux formants qui s'ouvrent du
  // « o » au « a » puis se referment, et un souffle rugueux. f : la hauteur (la montée de la gamme reste) ; len : un
  // grognement court ou un vrai rugissement ; big : plus de souffle et de corps.
  const roarV = (f, len = .3, seed = 3, big = 0) => {
    const amp = t => Math.min(1, t / (.02 + .06 * big)) * Math.pow(Math.max(0, 1 - t / len), 1.2);
    const u = t => t / len, swell = t => Math.sin(Math.PI * Math.min(1, u(t) * 1.6)) * Math.exp(-u(t) * .8);
    const v = S.shape(S.osc(len, t => f * (.75 + .45 * swell(t) - .2 * u(t)), amp, saw), t => .5 + .5 * Math.abs(Math.sin(2 * Math.PI * (22 + 9 * Math.sin(t * 11 + seed)) * t)));
    const breath = S.shape(S.filter(S.noise(len, seed), 'bp', t => 500 + 700 * swell(t), 1.1), t => amp(t) * (.5 + .5 * swell(t)));
    return S.sum(S.gain(S.filter(v, 'bp', t => 300 + 420 * swell(t), 1.8), 1.3), S.gain(S.filter(v, 'bp', t => 800 + 600 * swell(t), 2.6), .5),
      S.gain(S.filter(v, 'lp', 260), .5 + .3 * big), S.gain(breath, .35 + .25 * big));
  };
  // Singularity (idée de 123, 2026-11-05 : « whooshing or sucking sound that increases in volume for every number and
  // an explosion sound after the last number », assorti au skin Singularity) : chaque chiffre est aspiré (un souffle
  // dont la bande descend, comme une chose avalée) de plus en plus fort ; le dernier tombe dans le trou, et après un
  // silence d'un battement, l'explosion (un coup sourd très grave, un souffle large qui se referme).
  const suck = (seed, len = .32, big = 0) => S.sum(
    S.gain(S.shape(S.filter(S.noise(len, seed), 'bp', t => 2600 * Math.pow(.18, t / len) + 260, 1.6 + big), t => Math.pow(Math.min(1, t / (len * .8)), 2) * Math.min(1, (len - t) / .03)), 1),
    S.gain(S.osc(len, t => 90 + 160 * Math.pow(1 - t / len, 2), t => Math.pow(t / len, 2) * Math.min(1, (len - t) / .03)), .35 + .3 * big));
  const blast = (seed, big = 0) => S.sum(
    S.gain(S.osc(.9 + .6 * big, t => 34 + 70 * Math.exp(-t / (.05 + .04 * big)), S.expo(.22 + .2 * big, .003)), 1),
    S.gain(S.shape(S.filter(S.noise(.8 + .6 * big, seed), 'lp', t => 260 + 2600 * Math.exp(-t / (.05 + .05 * big))), S.expo(.12 + .14 * big, .002)), .9),
    S.gain(S.shape(S.filter(S.noise(1.2 + .8 * big, seed + 1), 'bp', 700, .6), t => Math.min(1, t / .05) * Math.exp(-t / (.3 + .3 * big))), .18));
  const PACKS = {
    // Meow : un petit « mew » par chiffre, un vrai « meow » au dernier ; la rareté monte en miaous ; un raté, un « mrrrow »
    // grognon qui descend et un ronron vexé.
    meow: {
      lock: (i, final) => final ? meow(S.note(i + 6), .46, 30 + i) : meow(S.note(i + 7), .17, 20 + i),
      level: .28, tierGain: .7,
      note: (n, len) => meow(S.note(n + 6), Math.max(.18, len * 2.6), 40 + n),
      miss: () => S.sum(meow(S.note(3), .55, 9), S.delayed(S.gain(purr(.6), 1.4), .35)), missLevel: .3,
    },
    // Woof (idée d'Arlo, 2026-11-12, assorti à Meow) : un petit « arf » par chiffre, un gros « WOUF » au dernier ; la
    // rareté monte en aboiements, et les plus hautes finissent en hurlements ; un raté, un gémissement et un soupir.
    woof: {
      lock: (i, final) => final ? S.sum(bark(S.note(i + 1), .3, 30 + i, 1), S.delayed(S.gain(bark(S.note(i + 3), .13, 40 + i), .5), .26)) : bark(S.note(i + 3), .13, 20 + i),
      level: .62, tierGain: .7, // aboiements très brefs (peu d'énergie) : mesurés contre Meow (énergie par chiffre)
      note: (n, len) => n >= 12 ? howl(S.note(n - 5), Math.max(.8, len * 11), 60 + n) : bark(S.note(n + 1), Math.max(.14, len * 2.2), 50 + n),
      miss: () => whine(S.note(9)), missLevel: .15,
    },
    arcade: {
      lock: (i, final) => final ? S.sum(chip(S.note(i + 5), S.note(i + 5), .07, .25, 1.2), S.delayed(chip(S.note(i + 10), S.note(i + 10), .12, .25, 1.5), .07)) : chip(S.note(i + 5), S.note(i + 5), .09, .25, 1.6),
      level: .25,
      note: (n, len) => chip(S.note(n + 5), S.note(n + 5), len, .25, 1.4),
      miss: () => S.sum(chip(330, 82, .35, .5, 1.2), S.gain(crunch(.12, 8, 30, 2), .5)), missLevel: .13,
    },
    glass: {
      lock: (i, final) => crystal(S.note(i + 10), final ? 1 : .5),
      level: .3,
      note: (n, len) => crystal(S.note(n + 10), Math.max(.6, len * 6)),
      miss: () => S.sum(S.gain(thud(), .9), S.gain(crystal(S.note(7), .35), .5)), missLevel: .2,
    },
    drums: {
      lock: (i, final) => final ? S.sum(tom(S.note(i) * .5), S.gain(cymbal(.5, 40 + i), .35)) : tom(S.note(i) * .5),
      level: .42, tierGain: .5, // la cymbale porte loin : la gerbe plus bas
      note: (n, len) => S.sum(tom(S.note(n) * .5), S.gain(cymbal(Math.max(.8, len * 8), 50 + n), .5)),
      miss: () => S.sum(S.gain(S.boom(.5, 90, 45), .8), S.gain(S.shape(S.filter(S.noise(.15, 9), 'bp', 400, .8), S.expo(.04, .001)), .5)), missLevel: .22,
    },
    space: {
      lock: (i, final) => zap(S.note(i + 5), final ? .5 : .3),
      level: .4,
      note: (n, len) => zap(S.note(n + 5), Math.max(.45, len * 4)),
      miss: () => S.osc(.6, t => 220 * Math.exp(-t / .25), S.expo(.18, .004), ph => (2 / Math.PI) * Math.asin(Math.sin(ph))), missLevel: .2,
    },
    coins: {
      lock: (i, final) => coin(i, final ? 1 : 0),
      level: .22,
      note: (n) => coin(n + 2, 1),
      miss: () => S.sum(S.gain(thud(), .8), S.delayed(S.gain(coin(0), .4), .02)), missLevel: .2,
    },
    // Meme : chaque chiffre a son bruit (boing, coin-coin, petit coup de sifflet), le dernier un coup de klaxon ; la
    // rareté monte en coups de sifflet ; un raté, le sifflet qui dégringole et un klaxon grave.
    meme: {
      lock: (i, final) => final ? S.sum(S.gain(honk(S.note(i + 5)), .45), S.delayed(S.gain(boing(S.note(i + 7)), .4), .12))
        : [() => boing(S.note(i + 5)), () => S.gain(quack(i * 2), .8), () => slide(S.note(i + 2), S.note(i + 7), .2)][i % 3](),
      level: .3, tierGain: .6, // les coups de sifflet portent : la gerbe plus bas
      note: (n, len) => slide(S.note(n + 3), S.note(n + 8), Math.max(.22, len * 4)),
      miss: () => S.sum(slide(S.note(10), S.note(-2), .6), S.delayed(S.gain(honk(S.note(-3), .22), .7), .55)), missLevel: .12,
    },
    // Soft Taps : un tapotement par chiffre, un carillon feutré en plus sur le dernier ; la rareté en carillons doux.
    taps: {
      lock: (i, final) => final ? S.sum(tap(S.note(i + 5), 300 + i), S.delayed(S.gain(softChime(S.note(i + 10), .9), .55), .05)) : tap(S.note(i + 5), 300 + i),
      level: .6, tierGain: .42, // tapotements discrets, carillons plus présents : la gerbe plus bas
      note: (n, len) => softChime(S.note(n + 10), Math.max(.5, len * 5)),
      miss: () => S.sum(S.shape(S.filter(S.noise(.12, 9), 'lp', 500), S.expo(.03, .003)), S.gain(S.osc(.2, t => 110 * (1 + .3 * Math.exp(-t / .02)), S.expo(.05, .003)), .5)), missLevel: .5,
    },
    // Clicky : une touche de clavier mécanique par chiffre ; au dernier, un clic de souris puis un pop ; la rareté monte
    // en pops ; un raté, deux touches mortes qui retombent dans le grave.
    clicky: {
      lock: (i, final) => final ? S.sum(mouseClick(400 + i), S.delayed(S.gain(pop(S.note(i + 5)), .9), .13)) : clack(S.note(i + 10), 400 + i * 7),
      level: .5, tierGain: .75, // des clics très brefs (crête haute, peu d'énergie) : niveaux mesurés contre Soft Taps et Coins
      note: n => pop(S.note(n + 2)),
      miss: () => S.sum(clack(S.note(2), 9, 0), S.delayed(S.gain(clack(S.note(-2), 19, 0), .8), .12)), missLevel: .22,
    },
    // Slime (idée de Ggggssnoop, 2026-11-01) : un splat et un blorp par chiffre ; au dernier, un gros splat et deux blorps
    // qui rebondissent ; la rareté monte en blorps ; un raté, un gros splat qui retombe dans le grave.
    slime: {
      lock: (i, final) => final ? S.sum(S.gain(splat(60 + i, 1), 1.2), S.gain(blorp(S.note(i + 5), .4), .9), S.delayed(S.gain(blorp(S.note(i + 7), .3), .5), .14)) : S.sum(S.gain(splat(60 + i), .9), blorp(S.note(i + 5))),
      level: .35,
      note: (n, len) => blorp(S.note(n + 5), Math.max(.25, len * 4)),
      miss: () => S.sum(S.gain(splat(91, 1), 1.4), S.gain(blorp(S.note(-5), .5), .8)), missLevel: .25,
    },
    // Boing (idée de sennybex1, 2026-11-01) : un « boing » de ressort par chiffre ; au dernier, il rebondit une deuxième
    // fois, plus haut ; la rareté monte en boings de plus en plus hauts (la gerbe) ; un raté, un ressort qui s'affaisse.
    boing: {
      lock: (i, final) => final ? S.sum(boing(S.note(i + 5), .4), S.delayed(S.gain(boing(S.note(i + 10), .32), .65), .16)) : boing(S.note(i + 5)),
      level: .29, tierGain: .7, // mesuré contre Meme et Coins (énergie par chiffre)
      note: (n, len) => boing(S.note(n + 5), Math.max(.3, len * 4)),
      miss: () => S.osc(.6, t => 330 * Math.exp(-t / .3) * (1 + .15 * Math.sin(2 * Math.PI * 14 * t) * Math.exp(-t / .3)), S.expo(.2, .004), ph => Math.sin(ph) + .25 * Math.sin(2 * ph)), missLevel: .22,
    },
    // Gravel (route XP, niveau 15, Sacha, 2026-11-11) : le seul pack qui change aussi le cliquetis des rouleaux (tick).
    // Pendant le tirage on marche : un pas sur le gravier tous les quatre cliquetis (~220 ms, gauche puis droite), quelques
    // cailloux qui roulent entre deux ; sur le dernier rouleau, le gravier glisse sous la semelle, de plus en plus grave
    // et fort. Chaque chiffre : le bâton tape une pierre ; au dernier, il se plante dans le gravier. La rareté : la cloche
    // de randonnée, de plus en plus haute et claire ; un raté, une glissade dans le gravier et un coup sourd.
    gravel: {
      tick: (k, soft, last) => {
        const lvl = soft ? .55 : 1;
        if (last) return [[S.sum(pebbles(800 + last, 14 + 2 * last, .055, 700 + 900 * (1 - last / 8), 2600), S.gain(S.shape(S.filter(S.noise(.06, 830 + last), 'lp', 380), S.expo(.02, .003)), .4 + .4 * last / 8)), 0, (.3 + .5 * last / 8) * lvl, ((last % 2) - .5) * .3, .06]];
        if (k % 4 === 0) return [[gravelStep(600 + k), 0, .11 * lvl, (k % 8 ? .22 : -.22), .07]];
        return [[pebbles(640 + k, 3, .02, 2400, 5000), 0, .05 * lvl, ((k * 37) % 9) / 9 - .5, .05]];
      },
      lock: (i, final) => stickTap(S.note(i + 5), i, final),
      level: .4, tierGain: .6, // mesuré contre Soft Taps, Coins et Glass (énergie par chiffre, crête des raretés sous −1 dB)
      note: (n, len) => trailBell(S.note(n + 5), Math.max(.6, len * 7), Math.min(1, Math.max(0, (n - 3) / 12))),
      miss: () => S.sum(pebbles(901, 70, .5, 600, 2600), S.gain(S.shape(S.filter(S.noise(.5, 902), 'bp', t => 900 - 1000 * t, .8), t => Math.min(1, t / .02) * Math.exp(-t / .18)), .6), S.delayed(S.gain(thud(), 1.1), .32)), missLevel: .3,
    },
    // Stratosphere (route XP, niveau 125, Sacha, 2026-11-11, phase 2) : le deuxième pack qui change le cliquetis. Pendant
    // le tirage, le vent des hauteurs : un souffle par cliquetis, dont la couleur suit un cycle de douze (une rafale qui
    // va et vient), et de temps en temps un cristal de givre ; sur le dernier rouleau, le vent monte et siffle de plus
    // en plus haut. Chaque chiffre : un ping de givre et son écho. La rareté : un accord de nappes qui s'ouvre, plus haut
    // et plus scintillant pour les grandes raretés ; un raté, le vent qui retombe et une note qui s'effondre.
    stratosphere: {
      tick: (k, soft, last) => {
        const lvl = soft ? .55 : 1;
        if (last) return [[S.sum(gust(860 + last, .2, 700 + 240 * last, .35, 2.4), S.gain(S.osc(.2, t => (520 + 110 * last) * (1 + .25 * t / .2), t => Math.pow(Math.sin(Math.PI * t / .2), 2)), .06 + .03 * last)), 0, (.035 + .05 * last / 8) * lvl, ((last % 2) - .5) * .5, .3]];
        return [[S.sum(gust(820 + k, .24, 1150 + 600 * Math.sin(k * .52), .15, 1.3), ...(k % 6 === 3 ? [S.delayed(S.gain(icePing(S.note(17 + (k % 4)), .05), .18), .07)] : [])), 0, .025 * lvl, Math.sin(k * .9) * .5, .3]];
      },
      lock: (i, final) => skyPing(S.note(i + 10), i, final),
      level: .26, tierGain: 1.5, // nappes à attaque lente (crête basse) : la gerbe plus haut que les autres packs
      note: (n, len) => { const b = Math.min(1, Math.max(0, (n - 3) / 12)); return skyPad(S.note(n + 2), S.note(n + 4), Math.max(1.4, len * 20) + .5 * b, b); },
      miss: () => S.sum(S.gain(gust(950, 1, 1500, -.8, 1.2), .5), S.gain(S.osc(1, t => 294 * Math.pow(.5, t / .8), S.expo(.3, .03), tri), .7)), missLevel: .3,
    },
    // Choir of Stars (Star Path, 4e renaissance, Sacha, 2026-11-11, phase 2) : un « a » ou un « o » chanté par chiffre
    // (deux voix), au dernier tout le chœur sur la note et son octave, avec des étincelles ; la rareté monte en accord
    // choral, de plus en plus de voix (et d'étincelles) avec la rareté ; un raté, un « ooooh » déçu qui descend.
    // Le cliquetis reste celui d'origine (discret).
    choir: {
      lock: (i, final) => final ? S.sum(choir(S.note(i + 5), .95, 'a', 4, 30 + i, .04), S.gain(choir(S.note(i + 10), .9, 'a', 2, 40 + i, .06), .45), S.delayed(S.gain(sparkle(50 + i, 4, S.note(i + 15)), .14), .1))
        : choir(S.note(i + 5), .36, i % 2 ? 'o' : 'a', 2, 20 + i, .03),
      level: .3, tierGain: 1, // mesuré contre Glass, Soft Taps et Gravel (énergie par chiffre, crête des raretés)
      note: (n, len) => { const v = 2 + Math.min(3, Math.floor(n / 4)), d = Math.max(1.4, len * 20); return S.sum(choir(S.note(n + 2), d, n % 3 === 1 ? 'o' : 'a', v, 60 + n, .12), ...(n >= 7 ? [S.delayed(S.gain(sparkle(70 + n, Math.min(6, n - 5), S.note(Math.min(19, n + 9))), .1 + .02 * Math.min(6, n - 7)), .15)] : [])); },
      miss: () => S.sum(choir(S.note(4), 1.1, 'o', 3, 90, .08, -.32), S.gain(choir(S.note(-1), 1.1, 'u', 2, 91, .1, -.3), .6)), missLevel: .16,
    },
    // Clock (promis à korbinluck, 2026-11-12) : il change aussi le cliquetis (comme Gravel). Pendant le tirage, un
    // tic-tac (un cliquetis sur trois, ~165 ms : tic, puis tac) ; sur le dernier rouleau, le remontoir cliquette à chaque
    // cran, de plus en plus grave et fort. Chaque chiffre : l'aiguille avance et un petit « ting » ; le dernier sonne le
    // timbre. La rareté : un carillon de plus en plus riche (plus de partiels, puis le gong grave de la comtoise) ; un
    // raté, l'horloge qui se dérègle.
    clock: {
      tick: (k, soft, last) => {
        const lvl = soft ? .55 : 1;
        if (last) return [[escapement(200 + last, last % 2, .35 + .4 * last / 8), 0, (.11 + .14 * last / 8) * lvl, ((last % 2) - .5) * .3, .06]];
        if (k % 3) return [];
        return [[escapement(100 + k, k % 6 ? 1 : 0), 0, .2 * lvl, k % 6 ? .15 : -.15, .08]];
      },
      lock: (i, final) => clockLock(S.note(i + 7), i, final),
      level: .34, tierGain: .5, // le carillon porte (partiels longs) : la gerbe plus bas
      note: (n, len) => { const b = Math.min(1, Math.max(0, (n - 3) / 12)); return clockBell(S.note(n + 2), Math.max(.5, len * 6) + .45 * b, b); },
      miss: windDown, missLevel: .3,
    },
    // Fireworks (idée de rnfinitg, 2026-11-11, Nouvel An, limité) : il change aussi le cliquetis. Pendant le tirage, une
    // fusée part en sifflant un cliquetis sur quatre (~220 ms, trois hauteurs) ; sur le dernier rouleau, la mèche
    // grésille de plus en plus fort. Chaque chiffre : un « pop » ; le dernier, une détonation et sa pluie d'étoiles. La
    // rareté : un bouquet de bombes, de plus en plus grosses et nombreuses ; un raté, une fusée qui fait « pfff ».
    fireworks: {
      tick: (k, soft, last) => {
        const lvl = soft ? .5 : 1;
        if (last) return [[S.filter(S.filter(fwCrackle(400 + last, 6 + 2 * last, .07, 0, 1100 + 90 * last), 'lp', 2200), 'lp', 2200), 0, (.2 + .35 * last / 8) * lvl, ((last % 2) - .5) * .4, .08]];
        if (k % 4) return [];
        return [[fwWhistle(410 + k, 620 + 60 * (k % 3), .4 + .03 * (k % 3)), 0, .035 * lvl, (k / 4 - 1) * .5, .25]];
      },
      lock: (i, final) => fwPop(S.note(i + 10), i, final),
      level: .55, tierGain: .9, gapK: 1.9, // des bombes plus espacées qu'une gerbe de notes : on entend chacune éclater
      note: n => fwBurst(n, 500 + n),
      miss: fwDud, missLevel: .3,
    },
    // Creamy (ann joe) : un thock par chiffre ; au dernier, deux touches ensemble (la barre d'espace) ; la rareté en notes
    // crémeuses qui montent ; un raté, une touche qui reste enfoncée, plus grave.
    creamy: {
      lock: (i, final) => final ? S.sum(creamThock(S.note(i + 3), 500 + i), S.delayed(S.gain(creamThock(S.note(i + 1), 520 + i), .8), .018)) : creamThock(S.note(i + 4), 500 + i * 7),
      level: .38, tierGain: .6, // mesuré contre Clicky et Soft Taps (énergie par chiffre, crête)
      note: (n, len) => cream(S.note(n + 5), Math.max(.3, len * 4)),
      miss: () => S.sum(creamThock(S.note(-1), 9, 0), S.delayed(S.gain(creamThock(S.note(-3), 19, 0), .8), .16)), missLevel: .3,
    },
    // Roar (67lord) : un grognement par chiffre, de plus en plus haut ; au dernier, un vrai rugissement ; la rareté en
    // grognements qui montent, et les plus hautes en un grand rugissement ; un raté, un bâillement qui retombe.
    roar: {
      lock: (i, final) => final ? roarV(S.note(i - 6), .75, 30 + i, 1) : roarV(S.note(i - 4), .2, 20 + i),
      level: .5, tierGain: .8, // mesuré contre Woof et Meow
      note: (n, len) => n >= 12 ? roarV(S.note(n - 12), Math.max(1, len * 14), 60 + n, 1) : roarV(S.note(n - 3), Math.max(.18, len * 2.4), 50 + n),
      miss: () => S.sum(roarV(S.note(-6), .9, 91, .3), S.delayed(S.gain(S.shape(S.filter(S.noise(.5, 92), 'lp', 500), t => Math.min(1, t / .05) * Math.exp(-t / .15)), .4), .8)), missLevel: .3,
    },
    // Singularity (123) : un souffle aspiré par chiffre, de plus en plus fort ; au dernier, l'aspiration longue puis
    // l'explosion ; la rareté : des aspirations qui montent, l'explosion d'autant plus grosse que la rareté est haute ;
    // un raté, une aspiration qui s'essouffle sans rien avaler.
    singularity: {
      lock: (i, final) => final ? S.sum(S.gain(suck(40 + i, .55, 1), 1), S.delayed(S.gain(blast(50 + i, 0), .8), .62)) : S.gain(suck(20 + i, .28), .35 + .1 * i),
      level: .6, tierGain: 1.1, gapK: 1.6, // les premiers souffles sont doux exprès (ils montent) ; la gerbe plus haut
      note: (n, len) => n >= 10 ? S.sum(S.gain(suck(70 + n, .3, .5), .6), S.delayed(S.gain(blast(80 + n, Math.min(1, (n - 10) / 6)), .7), .32)) : S.gain(suck(60 + n, Math.max(.2, len * 3)), .8),
      miss: () => S.gain(S.shape(S.filter(S.noise(.7, 95), 'bp', t => 1800 * Math.pow(.4, t / .7) + 200, 1.2), t => Math.min(1, t / .2) * Math.pow(Math.max(0, 1 - t / .7), 2)), .8), missLevel: .6,
    },
  };
  // Une gerbe de notes du pack, en montant (steps : leurs places dans la gamme). gapK : un pack peut espacer ses notes
  // (Fireworks : une bombe par note, 2026-11-12).
  const flourish = (P, steps, level, dt = 0, gap = .08) => steps.map((n, k) => [P.note(n, gap), dt + k * gap * (P.gapK || 1), level * (P.tierGain || 1), ((k * 37) % 9) / 18 - .25, .4]);
  // Le son de rareté d'un pack, avec la même escalade que le son d'origine, fait des seuls sons du pack.
  function packTier(P, tier) {
    if (tier === 'trash' || tier === 'garbage' || tier === 'landwaste') return [[P.miss(), 0, P.missLevel * (tier === 'trash' ? 1 : 1.3), 0, .2]];
    if (tier === 'common') return flourish(P, [3], P.level * 1.2);
    if (tier === 'uncommon') return flourish(P, [3, 5], P.level * 1.2);
    if (tier === 'rare') return flourish(P, [3, 5, 7, 8], P.level * 1.25);
    // Epic et au-dessus : le coup du dernier chiffre du pack (un, deux, trois ou quatre selon la rareté, aux mêmes instants
    // que les impacts d'origine), puis la gerbe du pack, plus longue avec la rareté. Signalé par TunaGaming (2026-12-07) :
    // « the custom and the original sound play at the same time ». L'impact d'origine (et, dès Celestial, ses cloches)
    // jouait sous la gerbe : on l'entendait surtout en revoyant ses meilleurs tirages, tous Epic ou mieux. Le pack seul.
    const big = { epic: [5, 7, 8, 10], anomaly: [5, 7, 8, 10, 12], mythic: [5, 7, 8, 10, 12, 13] }[tier] || [5, 7, 8, 10, 12, 13, 15];
    const hits = { celestial: 2, divine: 3, godlike: 4, infinite: 4 }[tier] || 1, pans = [0, -.3, .3, 0];
    // Niveaux mesurés (mixage sans réverbération, tous les packs) : aucune crête au-dessus de celles d'avant (Glass reste
    // le plus fort, sous son Infinite d'avant).
    const out = Array.from({ length: hits }, (_, h) => [P.lock(5 + h, true), h * .42, P.level * (h ? .95 : 1.15), pans[h], .4]);
    return out.concat(flourish(P, big, P.level, (hits - 1) * .42 + .2, .07));
  }
  const FAIL_LEVEL = .19; // mesuré contre le raté du pack Meme, le plus fort des packs (énergie et crête)
  const FISH = { cast: .14, splash: .2, reel: .05, mark: .07, catch: .13, bite: .26, snap: .16 };
  const RECIPES = {
    // Pêche. Lancer : la canne fouette (glissé qui descend) et le fil siffle.
    fishCast: () => [[chip(1400, 260, .22, .125, 2), 0, FISH.cast, .2, .05], [crunch(.18, 2, 6, 3), .02, FISH.cast * .5, .2, .05]],
    // Plouf : bruit qui retombe et petit « bloup » grave.
    fishSplash: () => [[crunch(.32, 3, 26, 2), 0, FISH.splash, .3, .08], [chip(420, 110, .16, .5, 2), 0, FISH.splash * .6, .3, .05]],
    // Un cran du moulinet (joué en rafale pendant la remontée) ; k varie la hauteur.
    fishReel: ({ k }) => [[chip(900 + (k % 3) * 120, 700, .025, .25, 1), 0, FISH.reel, -.1, 0]],
    // Le leurre passe un multiplicateur rond (2×, 3×, 5×, 10×…) : un « bip » qui monte avec la profondeur (step 0 à 7).
    fishMark: ({ step }) => [[chip(523 * Math.pow(2, step / 6), 523 * Math.pow(2, step / 6), .07, .5, 1.2), 0, FISH.mark, .2, .1]],
    // Prise : la petite fanfare, plus longue et plus aiguë pour un dauphin rose, encore plus pour un rouge.
    fishCatch: ({ kind }) => {
      const notes = kind === 'red' ? [523, 659, 784, 1047, 1319, 1568] : kind === 'pink' ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 1047];
      return tune(notes, .075).map(([b, dt]) => [b, dt, FISH.catch, 0, .12]);
    },
    // Le requin croque : un grave qui s'écrase et un craquement.
    fishBite: () => [[chip(190, 45, .38, .5, 1.5), 0, FISH.bite, 0, .1], [crunch(.22, 6, 40, 1.5), 0, FISH.bite * .8, 0, .08]],
    // Le fil casse : un « twang » aigu qui retombe.
    fishSnap: () => [[chip(1800, 220, .2, .125, 2.5), 0, FISH.snap, -.2, .06], [chip(3600, 3600, .012, .5, 1), 0, FISH.snap * .7, -.2, 0]],
    // ---- Plinko « vitrine aux billes » (Sacha, 2026-11-14). pkPin : une bille de verre touche un clou de laiton, un
    // « tink » très court et bas ; k (0 à 7) : la hauteur, sur la gamme pentatonique (le haut du plateau plus aigu, la
    // chute descend la gamme : jamais deux fois la même note de suite), p (−2 à 2) : à gauche ou à droite.
    pkPin: ({ k = 4, p = 0 }) => [[S.sum(icePing(S.note(10 + k), .07), S.gain(S.shape(S.filter(S.noise(.015, 300 + k), 'bp', 4200, 2), S.expo(.003, .0003)), .25)), 0, .04, p * .3, .12]],
    // pkCup : la bille tombe dans son godet. tier 0 (moins que la mise) : un « toc » feutré, court et calme ; 1 (×1,1) :
    // une note de verre douce ; 2 (×2 à ×5) : deux notes ; 3 (×11 à ×33) : trois notes ; 4 (×130, ×1000) : un coup sourd
    // et cinq notes qui montent. Jamais plus fort pour un petit gain que pour un gros.
    pkCup: ({ tier = 0 }) => {
      const felt = S.sum(S.osc(.12, t => 150 + 110 * Math.exp(-t / .012), S.expo(.03, .002)), S.gain(S.shape(S.filter(S.noise(.05, 77), 'lp', 900), S.expo(.012, .001)), .5));
      // des « pings » de verre courts plutôt que des cloches longues : chaque son se calcule en quelques ms, sans à-coup
      const pings = (notes, level, d, gap = .075) => notes.map((n, i) => [icePing(S.note(n), d), .02 + i * gap, level, notes.length > 1 ? (i / (notes.length - 1) - .5) * .5 : 0, .4]);
      if (!tier) return [[felt, 0, .11, 0, .08]];
      if (tier === 1) return [[felt, 0, .07, 0, .08], ...pings([10], .09, .2)];
      if (tier === 2) return [[felt, 0, .09, 0, .08], ...pings([10, 12], .12, .22)];
      if (tier === 3) return [[felt, 0, .1, 0, .08], ...pings([10, 12, 14], .17, .26)];
      return [[S.sum(thud(), felt), 0, .4, 0, .3], ...pings([10, 12, 14, 15, 17], .2, .26, .08)];
    },
    // Une bulle du fond Bulles ASMR éclate (idée de kingston) : un « pop » court qui monte, k : la variante (0 à 5).
    // Duck Race : un canard choisi, le départ et le vainqueur (k : la hauteur).
    quack: ({ k = 0 } = {}) => [[quack(k), 0, .3, 0, .12]],
    // Skin Mimic (idée de costoroll, 2026-10-30 : les coffres tremblent « avec un bruit de pièces ») : trois petites pièces
    // qui s'entrechoquent, k : la variante (la hauteur change d'un coffre à l'autre).
    coins: ({ k = 0 } = {}) => [0, 1, 2].map(i => [S.bell(2300 + ((k + i * 3) % 5) * 240, .16, .4), i * .05 + (i ? .012 * ((k + i) % 3) : 0), .06, (i - 1) * .3, .05]),
    // Mines, la grotte de cristal (2026-11-14) : tout reste doux, aucun son d'explosion.
    // La pioche touche la dalle : un « toc » de pierre sec (bruit filtré très court et un petit coup grave). k : variante.
    mineTap: ({ k = 0 } = {}) => [[S.sum(S.shape(S.filter(S.noise(.06, 610 + k), 'bp', 1500 + k * 180, 1.6), S.expo(.012, .0005)), S.gain(S.osc(.08, t => 210 - 500 * t, S.expo(.018, .001)), .5)), 0, .14, ((k % 3) - 1) * .2, .06]],
    // Un cristal sort : un tintement de verre qui monte d'une note par case trouvée (plafonné : jamais strident).
    mineGem: ({ i = 0 } = {}) => [[crystal(S.note(10 + Math.min(i, 9)), .5), 0, .1, 0, .4]], // i : 0 à 9 (js/app.js plafonne)
    // L'éboulement : un coup sourd et un peu de gravier, bas. Pas de détonation.
    mineFall: () => [[S.gain(S.boom(.55, 95, 40), .7), 0, .2, 0, .2], [crackle(77, 26, .35), .04, .12, .15, .15]],
    // L'encaissement : un arpège de cristal, une note de plus par palier de gain (lvl 0 à 2 ; au-delà, js/app.js joue le son de rareté).
    mineCash: ({ lvl = 0 } = {}) => [10, 12, 14, 15].slice(0, 2 + lvl).map((n, k) => [crystal(S.note(n), .7), k * .075, .09 + lvl * .02, (k - 1) * .2, .45]),
    // Un ami t'écrit (idée de Sean, 2026-11-01) : « ding-ding » feutré, deux carillons doux qui montent (si5 puis mi6),
    // bas et courts, pour prévenir sans faire sursauter.
    ping: () => [[softChime(S.note(12), .45), 0, .15, -.1, .3], [softChime(S.note(14), .6), .1, .12, .1, .35]],
    // Keno, carte du ciel (2026-11-14, Sacha : un casino « plus joli, avec de l'animation ») : une étoile filante se pose
    // sur une étoile qu'on n'avait pas cochée (k : la variante ; très bas, il en tombe jusqu'à 10 par manche), et une
    // étoile cochée s'allume (i : combien sont trouvées, la note monte d'un cran à chaque fois, comme les chiffres).
    knStar: ({ k = 0 } = {}) => [[softChime(S.note(15 + (k % 3) * 2), .22), 0, .045, ((k * 37) % 9) / 18 - .25, .3]],
    knHit: ({ i = 0 } = {}) => [[crystal(S.note(Math.min(19, i + 7)), .5), 0, .14, ((i * 37) % 9) / 18 - .25, .4]],
    // Fond Keyboard ASMR : une touche enfoncée au clic (k : la variante, big : barre d'espace). Fond Thunderstorm : le
    // tonnerre lointain après un éclair (k : la variante, de 0 à 2), bas et un peu à gauche ou à droite.
    wallKey: ({ k = 0, big = 0 }) => [[keyThock(k, big), 0, big ? .32 : .3, ((k % 5) / 5 - .4) * .5, .06]],
    thunder: ({ k = 0 }) => [[rumble(k), 0, .17, (k - 1) * .35, .45]],
    bubblePop: ({ k }) => [[S.osc(.07, t => (520 + k * 70) * (1 + 14 * t), S.expo(.03, .001)), 0, .3, (k % 5) / 5 - .4, .18]],
    // Le bouton Generate.
    // look : le bouton affiché ; les boutons du pack ASMR ont leur propre son, au même niveau que le clic habituel.
    click: ({ look, k = 0 } = {}) => {
      if (look === 'thock') return [[thock(), 0, .18, 0, .08]];
      if (look === 'wax' || look === 'asmr') return [[wax(41), 0, .24, 0, .1]];
      if (look === 'pickle') return [[squish(), 0, .22, 0, .1]];
      if (look === 'cardboard') return [[cardboard(), 0, .24, 0, .08]]; // MAYO, 2026-11-01
      if (look === 'bubblewrap') return [[wrapPop(k), 0, .38, 0, .06]]; // Jguz01, 2026-11-01
      if (look === 'signpost') return [[creak(), 0, .2, 0, .12]]; // route XP, 2026-11-11
      return [[S.tick(3, .6), 0, .25, 0, .1], [S.tick(4, .2), .05, .18, 0, .1]];
    },
    // Cliquetis des rouleaux (k : la variante). soft : en duel. last, de 1 à 8 : le dernier rouleau, de plus en plus grave et fort.
    // pack : un pack qui a son propre cliquetis (Gravel : des pas), sinon celui d'origine.
    tick: ({ k, soft, last, pack }) => PACKS[pack] && PACKS[pack].tick ? PACKS[pack].tick(k, soft, last) : [[S.tick(100 + k, last ? .3 + .7 * last / 8 : 0), 0, soft ? .045 : last ? .08 + .09 * last / 8 : .07, ((k * 37) % 9) / 9 - .5, .08]],
    // Un chiffre se pose : une note par rouleau, en montant la gamme. soft : zéro de tête, ou duel. final : le dernier chiffre.
    // skin 'asmr' : la note garde sa place dans la gamme, plus douce, et la cire craque dessous (plus fort au dernier).
    // skin 'lab' : la note, plus douce, et le tube tinte contre le portoir (deux tintements au dernier, comme un « tchin »).
    // pack : le pack de sons acheté (PACKS) ; les skins ASMR et Lab gardent leur son, c'est leur identité (js/app.js).
    lock: ({ i, d, soft, final, skin, pack }) => PACKS[pack] && !skin
      ? [[PACKS[pack].lock(i, final), 0, PACKS[pack].level * (soft ? .5 : final ? 1.15 : 1), ((i * 37) % 9) / 18 - .25, .25]]
      : skin === 'overture'
        ? [[piano(pianoNote(PIANO_KEY[d === undefined ? i % 10 : d]), final ? 1.8 : 1.3, final ? 1 : .85), 0, soft ? .2 : final ? .62 : .52, ((i * 37) % 9) / 18 - .25, .3]] // niveaux mesurés contre la note habituelle
      : skin === 'asmr'
      ? [[S.lock(S.note(i), .3), 0, soft ? .08 : final ? .16 : .12, 0, .25], [crackle(90 + i, final ? 46 : 30, final ? .32 : .2), 0, soft ? .32 : final ? .8 : .65, ((i * 37) % 9) / 18 - .25, .12]]
      : skin === 'lab'
        ? [[S.lock(S.note(i), .35), 0, soft ? .16 : final ? .32 : .28, 0, .22], [clink(i, final ? 1 : 0), 0, soft ? .1 : final ? .26 : .2, ((i * 37) % 9) / 18 - .25, .35]].concat(final ? [[clink(i + 3, 1), .07, .16, .2, .4]] : [])
        : [[S.lock(S.note(i), soft ? .5 : final ? 1.2 : 1), 0, soft ? .2 : final ? .4 : .36, 0, .25]],
    // Montée de tension avant le dernier chiffre (plus discrète que dans le film : ici elle revient à chaque tirage).
    riser: () => [[S.riser(RISER), 0, .4, 0, .2]],
    // Un badge arrive : la note monte avec sa place dans la liste (step, de 0 à 3) ; le dernier, le plus rare, reçoit un grave en plus.
    badge: ({ step, last }) => {
      const f = S.note([3, 5, 7, 8][step]);
      const voices = [[S.bell(f, .55), 0, last ? .4 : .3, 0, .35], [S.shape(S.filter(S.noise(.06, 60 + step), 'lp', 900), S.expo(.012, .001)), 0, .5, 0, .1]];
      if (last) voices.push([S.sum(S.boom(.9, 90, 45), S.gain(S.bell(f * 1.5, .9), .3)), 0, .22, 0, .4]);
      return voices;
    },
    // La rareté se révèle : d'un coup sourd pour un tirage raté à l'impact du trailer pour un Mythic.
    // fail : le réglage « Bad roll sound: Cartoon » (Windows10/2010, 2026-11-11) remplace le son d'un raté, quel que soit le pack.
    tier: ({ tier, pack, skin, fail }) => {
      if (fail && (tier === 'trash' || tier === 'garbage' || tier === 'landwaste')) return [[failSting(tier === 'trash' ? 0 : 1), 0, FAIL_LEVEL * (tier === 'trash' ? 1 : 1.2), 0, .2]];
      if (PACKS[pack]) return packTier(PACKS[pack], tier);
      // Overture : la rareté joue son accord au piano (un raté, une grappe qui sonne faux) ; dès Mythic, un grave dessous.
      if (skin === 'overture' && OVERTURE_CHORDS[tier]) {
        const p = ['mythic', 'celestial', 'divine', 'godlike', 'infinite'].indexOf(tier), ch = OVERTURE_CHORDS[tier];
        return pianoChord(ch, OVERTURE_LEVEL[tier] || .3, p >= 0 ? .04 + .01 * p : .03, p >= 0 ? 3 : 2).concat(p >= 0 ? [[S.gain(S.boom(1.6, 90, 40), .7), .02, .3, 0, .4]] : []); // crêtes mesurées : pas plus haut que l'impact Mythic d'origine
      }
      // Au-dessus de Mythic : le même impact, suivi d'un, deux ou trois autres et d'une gerbe de cloches de plus en plus longue.
      if (tier === 'celestial') return [[S.impact('mythic'), 0, 1.1, 0, .5], [S.impact('gold'), .42, .7, .3, .6], ...arpeggio(.3, .8)];
      if (tier === 'divine') return [[S.impact('mythic'), 0, 1.1, 0, .5], [S.impact('gold'), .42, .75, -.3, .6], [S.impact('logo'), .9, .8, 0, .65], ...arpeggio(.3, 1.3), ...arpeggio(.22, 1.6)];
      if (tier === 'godlike') return [[S.impact('mythic'), 0, 1.1, 0, .5], [S.impact('gold'), .42, .75, -.3, .6], [S.impact('mythic'), .84, .8, .3, .6], [S.impact('logo'), 1.2, .85, 0, .68], ...arpeggio(.3, 1.5), ...arpeggio(.24, 1.85)];
      if (tier === 'infinite') return [[S.impact('mythic'), 0, 1.1, 0, .5], [S.impact('gold'), .42, .75, -.35, .6], [S.impact('mythic'), .84, .8, .35, .6], [S.impact('logo'), 1.3, .9, 0, .7], ...arpeggio(.3, 1.8), ...arpeggio(.26, 2.1), ...arpeggio(.2, 2.4)];
      if (tier === 'mythic') return [[S.impact('mythic'), 0, 1.1, 0, .5]];
      if (tier === 'anomaly') return [[S.impact('gold'), 0, .9, 0, .5]];
      if (tier === 'epic') return [[S.impact('epic'), 0, .75, 0, .45]];
      if (tier === 'trash' || tier === 'garbage' || tier === 'landwaste') return [[thud(), 0, tier === 'trash' ? .3 : .42, 0, .2]];
      if (tier === 'common') return [[S.sum(thud(), ring(3, .5)), 0, .3, 0, .35]];
      const both = [[S.sum(thud(), ring(3, .5), ring(5, .4)), 0, tier === 'rare' ? .5 : .4, 0, .35]];
      return tier === 'rare' ? both.concat(arpeggio(.2, .1)) : both;
    },
    // Duel : les raretés se révèlent, puis le gagnant. small : à trois joueurs ou plus.
    reveal: ({ small }) => [[S.sum(thud(), ring(3, .5), ring(5, .4)), 0, small ? .3 : .5, 0, .35]],
    win: ({ small }) => arpeggio(small ? .14 : .2),
  };

  // ---------------------------------------------------------------- fabrication
  const made = new Map(); // sons déjà fabriqués : clé → voix
  let impulse48 = null;   // réponse impulsionnelle de la réverbération à RATE, gauche et droite
  const padded = x => { const o = new Float32Array(x.length + Math.round(.04 * RATE)); o.set(x); return o; }; // la place de la traîne des filtres
  function voicesOf(type, o) {
    const key = type + JSON.stringify(o);
    let voices = made.get(key);
    if (!voices) {
      voices = RECIPES[type](o).map(([x, dt, level, pan, wet]) => ({ data: S.finish(padded(x)), buffer: null, dt, level, pan, wet }));
      made.set(key, voices);
    }
    return voices;
  }
  function impulseOf(synth) {
    const click = new Float32Array(Math.round(TAIL * synth.SR));
    click[0] = 1;
    return [synth.reverb(click, 0), synth.reverb(click, 23)]; // la droite est légèrement décalée de la gauche
  }

  // Ce dont un tirage ordinaire a besoin. Les trois raretés les plus hautes, longues à calculer, sont préparées quand elles sortent.
  const USUAL = [['click', {}]];
  for (let k = 0; k < 12; k++) USUAL.push(['tick', { k }]);
  for (let i = 0; i < 6; i++) USUAL.push(['lock', i < 5 ? { i } : { i, final: 1 }], ['lock', { i, soft: 1 }]);
  for (let last = 1; last <= 8; last++) USUAL.push(['tick', { k: 0, last }]);
  USUAL.push(['riser', {}]);
  for (let step = 0; step < 4; step++) USUAL.push(['badge', { step, last: false }]);
  USUAL.push(['badge', { step: 3, last: true }]);
  for (const tier of ['common', 'uncommon', 'rare', 'trash']) USUAL.push(['tier', { tier }]);

  let enabled = true;
  const queue = [];
  let warming = false;
  function warm(list = USUAL) {
    if (!enabled) return;
    queue.push(...list);
    if (warming) return;
    warming = true;
    const idle = root.requestIdleCallback ? root.requestIdleCallback.bind(root) : fn => setTimeout(() => fn({ timeRemaining: () => 0 }), 40);
    const step = deadline => {
      try {
        if (!impulse48) impulse48 = impulseOf(S);
        do {
          const next = queue.shift();
          if (next) voicesOf(next[0], next[1]);
        } while (queue.length && deadline.timeRemaining() > 6);
      } catch (e) { queue.length = 0; }
      if (queue.length) idle(step); else warming = false;
    };
    idle(step);
  }

  // ---------------------------------------------------------------- lecture
  let ctx = null, out = null, send = null, turn = 0, comp = null, loud = false, vol = 1;
  // Volume « Loud » (demandé par Kag, 2026-11-06 : « mon volume est à 100 % mais ça sonne comme 30 % d'une autre app »).
  // Le mixage culmine à −1 dB sans limiteur : pour monter, on remonte le gain de LOUD fois et un compresseur rabat les
  // crêtes sous 0 dB. En Normal, son seuil est à 0 dB : rien ne l'atteint, le son est celui d'avant.
  const LOUD = 2.4;
  const applyLoud = () => {
    if (!out || !comp) return;
    out.gain.value = LEVEL * (loud ? LOUD : 1) * vol; // vol : curseur « Sounds volume » (idée de CococoCUsingHardMode, 2026-11-18)
    comp.threshold.value = loud ? -14 : 0; comp.knee.value = loud ? 8 : 0; comp.ratio.value = loud ? 12 : 1;
  };
  const live = new Set(); // ce qui sonne, ou va sonner

  function boot() {
    if (ctx) return true;
    if (!AC) return false;
    try {
      try { ctx = new AC({ sampleRate: RATE, latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); }
      out = ctx.createGain();
      out.gain.value = LEVEL;
      comp = ctx.createDynamicsCompressor();
      comp.attack.value = .003; comp.release.value = .2;
      out.connect(comp); comp.connect(ctx.destination);
      applyLoud();
      // Le ConvolverNode exige une réponse au débit de la sortie : si le navigateur a imposé le sien, on la recalcule à ce débit.
      const same = ctx.sampleRate === RATE, rate = ctx.sampleRate;
      const sides = same ? impulse48 || (impulse48 = impulseOf(S)) : impulseOf(root.RNGSynth.create(rate));
      const response = ctx.createBuffer(2, sides[0].length, rate);
      sides.forEach((x, ch) => response.getChannelData(ch).set(x));
      const room = ctx.createConvolver(), back = ctx.createGain();
      room.normalize = false; // avant de donner la réponse : sinon le navigateur change son niveau
      room.buffer = response;
      back.gain.value = REVERB;
      send = ctx.createGain();
      send.connect(room);
      room.connect(back);
      back.connect(out);
      return true;
    } catch (e) {
      ctx = null;
      enabled = false;
      return false;
    }
  }

  function fire(type, o, delay) {
    const t0 = ctx.currentTime + delay;
    for (const v of voicesOf(type, o)) {
      if (!v.buffer) {
        v.buffer = ctx.createBuffer(1, v.data.length, RATE);
        v.buffer.getChannelData(0).set(v.data);
        v.data = null;
      }
      const src = ctx.createBufferSource(), dry = ctx.createGain(), wet = ctx.createGain(), nodes = [src, dry, wet];
      src.buffer = v.buffer;
      dry.gain.value = v.level;
      wet.gain.value = v.level * v.wet;
      src.connect(dry);
      src.connect(wet);
      wet.connect(send);
      if (v.pan && ctx.createStereoPanner) { // même loi que le trailer : puissance constante, relevée de 3 dB
        const pan = ctx.createStereoPanner();
        pan.pan.value = v.pan;
        dry.gain.value = v.level * 1.414;
        dry.connect(pan);
        pan.connect(out);
        nodes.push(pan);
      } else dry.connect(out);
      const voice = { src, dry, wet };
      src.onended = () => { nodes.forEach(n => n.disconnect()); live.delete(voice); };
      live.add(voice);
      src.start(t0 + v.dt);
    }
  }

  function play(type, o = {}, delay = 0) {
    try {
      if (!enabled || document.hidden || !boot()) return;
      if (ctx.state === 'running') { fire(type, o, delay); return; }
      // Sortie pas encore ouverte (premier geste du joueur, ou onglet revenu au premier plan) : le son part dès qu'elle
      // l'est, mais seulement si c'est tout de suite. Sinon tous les sons en attente partiraient d'un coup plus tard.
      const asked = performance.now(), opening = ctx.resume();
      if (opening && opening.then) opening.then(() => { try { if (enabled && performance.now() - asked < 250) fire(type, o, delay); } catch (e) { /* silence */ } }, () => {});
    } catch (e) { /* silence */ }
  }

  function stop() {
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const v of live) {
      try {
        v.dry.gain.setTargetAtTime(0, now, .03);
        v.wet.gain.setTargetAtTime(0, now, .03);
        v.src.stop(now + .2);
      } catch (e) { /* silence */ }
    }
  }

  function unlock() {
    try {
      if (!enabled || !boot() || ctx.state === 'running') return;
      const opening = ctx.resume();
      if (opening && opening.catch) opening.catch(() => {});
    } catch (e) { /* silence */ }
  }

  function enable(on) {
    enabled = !!on && !!AC;
    if (enabled) warm();
    else stop();
  }

  root.Sound = {
    play, stop, unlock, enable, warm,
    setLoud(on) { loud = !!on; applyLoud(); },
    setVolume(v) { vol = Math.max(0, Math.min(1, Number(v))); if (!(vol >= 0)) vol = 1; applyLoud(); }, // 0 à 1, appliqué au gain de sortie
    LOUD, // gain de « Loud », que la musique de fond (js/app.js Music) suit aussi (idée de Kag, 2026-11-12)
    // Douze cliquetis différents tournent, pour ne pas sonner comme une mitraillette.
    // pack : gardé seulement s'il a son propre cliquetis (Gravel) ; sinon le même son serait refabriqué pour chaque pack.
    tick(o = {}) { const p = PACKS[o.pack] && PACKS[o.pack].tick ? o.pack : undefined; play('tick', Object.assign({ k: o.last ? 0 : turn++ % 12 }, o, { pack: p })); },
    badge(i, of) { play('badge', { step: Math.round((i * 3) / Math.max(1, of - 1)), last: i === of - 1 }); },
    PACKS: Object.keys(PACKS), // packs de sons qui ont leur recette (js/shop.js SOUNDS)
    TICKS: Object.keys(PACKS).filter(p => PACKS[p].tick), // ceux qui changent aussi le cliquetis des rouleaux (Gravel)
    LEAD: Math.round((RISER + .07) * 1000), // la montée se lance ce nombre de ms avant le dernier chiffre, et se coupe juste avant lui
    recipes: RECIPES, // pour le banc d'essai (tools/sound-check.mjs), qui compare ce qui sort du navigateur au mixage du trailer
  };
})(window);
