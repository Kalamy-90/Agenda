/* RNG∞ — succès et titres.
 * Pur JS, chargeable dans le navigateur (window.RNGAchievements) et dans Node (module.exports).
 * Chaque succès se lit sur les stats du joueur tenues par le serveur (stats:<id>) : un titre ne s'équipe que débloqué.
 * stats = { rolls, 't:<rareté>', best, badges (nombre de badges différents), drastix, first (heure du premier tirage), dayTop, duelWins, flawless, bigWin, xpWin, uniq (nombres différents tirés, lu à part) }
 */
(function (root) {
  'use strict';

  const TIERS = ['landwaste', 'garbage', 'trash', 'common', 'uncommon', 'rare', 'epic', 'anomaly', 'mythic', 'celestial', 'divine', 'godlike', 'infinite'];
  const num = v => Number(v) || 0;
  // Crédits du journal des mises à jour (Sacha, 2026-11-25 : « did everyone get their title? ») : bugsLog / ideasLog,
  // posés par tools/credit-titles.js d'après les « (reported by X) » / « (idea by X) » de UPDATES. Le titre suit le plus
  // grand des deux compteurs, pour qu'un signalement crédité dans le journal sans être passé à « Fixed » compte aussi.
  const bugsDone = st => Math.max(num(st.bugsFixed), num(st.bugsLog)), ideasDone = st => Math.max(num(st.ideasAdded), num(st.ideasLog));
  // Victoires de duel qui comptent pour les succès : sans celles « sans enjeu » (anti-farm, champ duelUnpaid).
  const ranked = st => Math.max(0, num(st.duelWins) - num(st.duelUnpaid));
  // Mode difficile (Sacha, 2026-11-02 : succès partagés entre les deux modes) : ses tirages comptent aussi, rangés à part
  // dans les stats (h:rolls, h:t:<rareté>, h:best). Badges, collections, doublons et nombres différents restent au mode normal.
  const rollsOf = st => num(st.rolls) + num(st['h:rolls']);
  const tierOf = (st, t) => num(st[`t:${t}`]) + num(st[`h:t:${t}`]);
  // Les 10 nombres Infinite du mode normal (les raretés ne changent jamais ; tools/test-api.mjs vérifie la liste).
  const INFINITES = [0, 1, 2, 4, 5, 7, 24, 666666, 777777, 1000000];
  const atLeast = (st, tier) => TIERS.slice(TIERS.indexOf(tier)).reduce((x, t) => x + tierOf(st, t), 0);
  // Titres du mode difficile seul (idées de PRISMA123 et Liam123456, 2026-11-02/03) : ses tirages et ses raretés à lui.
  const hardRolls = st => num(st['h:rolls']);
  const droughtOf = st => Math.max(num(st.dryBest), num(st.dryHist)); // plus longue suite sans Rare ou mieux (Dhm, 2026-12-01)
  const hardAtLeast = (st, tier) => TIERS.slice(TIERS.indexOf(tier)).reduce((x, t) => x + num(st[`h:t:${t}`]), 0);
  // Pièces gagnées en jouant (idée de logannn, 2026-10-27) : tirages (après rendements décroissants) + victoires de duel
  // (Shop.earned) + Weekend Rush. Ni cadeaux, ni casino, ni crypto, ni pots de mise : ils ne font que déplacer des pièces,
  // et le serveur ne garde pas le détail de tous (vente de crypto, pot reçu) ; ce total-là est exact pour tous les joueurs,
  // anciens compris, et impossible à gonfler.
  const shop = () => (typeof module === 'object' && module.exports ? require('./shop.js') : root.RNGShop);
  const coinsEarned = st => Math.max(0, shop().earned(st) + num(st.rushBonus));
  // Niveau (XP à vie), calculé comme la route des niveaux (js/quests.js levelOf).
  const quests = () => (typeof module === 'object' && module.exports ? require('./quests.js') : root.RNGQuests);
  // Titres de niveau (idée de shadow2 Jr, 2026-11-01 : « more level rewards ») : affichés aussi sur la route des niveaux.
  const LEVEL_TITLES = [[10, '⭐'], [25, '🌟'], [50, '💫'], [100, '🏵️'], [250, '🎇']];
  // Série de jours du bonus quotidien (idée de lnbBUChuoi_vn, 2026-11-01) : stats.streak est la série en cours (remise à 1
  // au bonus suivant si elle a cassé), stats.streakBest la meilleure, tenue depuis le 2026-11-01 (api/quests.js). Le
  // max des deux garde le titre une fois la série cassée, et compte la série en cours de ceux d'avant streakBest.
  const bestStreak = st => Math.max(num(st.streak), num(st.streakBest));
  // Full Spectrum (idée de Pube puller, 2026-11-01) : au moins un tirage de chaque rareté de Trash à Celestial
  // (Divine et au-dessus : trop rares, 140 nombres en tout).
  const SPECTRUM = TIERS.slice(TIERS.indexOf('trash'), TIERS.indexOf('celestial') + 1);
  // True Spectrum (idée de hazelfox, 2026-11-12) : toutes les raretés, de Land waste à Infinite. Infinite reste exigé : 1
  // tirage sur ~100 000 en mode normal (comme le titre Infinite, que de gros joueurs ont déjà) ; le plus long reste
  // ensuite Divine (~1 sur 20 000), Godlike (~1 sur 25 000) et Land waste (~1 sur 13 700). Les deux modes comptent.
  const TRUE_SPECTRUM = TIERS.slice();
  // Succès à palier (idée de Ratlord65 et Paulindustry, 2026-11-12 : « 62 / 100 » sur chaque carte) : have(st) est ce que
  // le joueur a déjà, goal le palier ; le test est le même qu'avant (have(st) >= goal), lu sur les mêmes stats.
  const step = (have, goal) => ({ have, goal, test: st => have(st) >= goal });

  // Titres de collection par rareté de badge (idée de kaz, 2026-10-27). Le serveur pose "col:<rareté>" une fois que
  // badges:<id> contient tous les badges de cette rareté (api/_lib.js syncCollections) ; jamais retiré ensuite.
  // Mythic et Celestial (idée de rnfinitg, 2026-11-15 : « what about Mythic and Celestial badges ») : très longs, ~1,2
  // million de tirages en moyenne pour tous les Mythic, ~4,8 millions pour tous les Celestial (un nombre exact chacun),
  // mais possibles, comme True Spectrum ou 100%. « all » (même idée) : tous les badges du mode normal, toutes raretés.
  const COLLECT = [
    ['common', 'colcommon', '🧺', 'Common Collector'], ['uncommon', 'coluncommon', '🌿', 'Uncommon Admirer'],
    ['rare', 'colrare', '🔷', 'Rare Enthusiast'], ['epic', 'colepic', '🟣', 'Epic Obtainer'], ['anomaly', 'colanomaly', '🌋', 'Anomaly Hunter'],
    ['mythic', 'colmythic', '🏺', 'Mythic Curator'], ['celestial', 'colcelestial', '🔭', 'Stargazer'], ['all', 'colall', '📖', 'Living Encyclopedia'],
  ];
  const cap = s => s[0].toUpperCase() + s.slice(1);
  // Rareté qui compte pour la collection : la plus rare entre la couleur du badge et sa fréquence réelle (counts[id] =
  // nombre de tirages de 0 à 1 000 000 qui l'obtiennent, data/badge-odds.json). Seuls quelques vieux badges perso valent
  // moins que leur rareté (ex. Important Birthday, Rare mais un seul nombre) : ils comptent dans la rareté de leur fréquence.
  function collectionSets(meta, counts, badgeTier) {
    const sets = Object.fromEntries(COLLECT.map(([t]) => [t, []]));
    for (const b of meta) {
      const n = num(counts[b.id]);
      const tier = badgeTier(n ? Math.max(b.score, (100 * 1000001) / n) : Infinity);
      if (sets[tier] && tier !== 'all') sets[tier].push(b.id);
      sets.all.push(b.id);
    }
    return sets;
  }
  // Raretés complètes pour une collection de badges (Set ou tableau d'identifiants).
  const completeCollections = (sets, owned) => {
    const has = owned instanceof Set ? owned : new Set(owned || []);
    return COLLECT.map(([t]) => t).filter(t => sets[t].length && sets[t].every(id => has.has(id)));
  };

  const LIST = [
    { id: 'rookie', emoji: '🎲', title: 'Rookie', desc: 'Make your first roll', ...step(st => rollsOf(st), 1) },
    { id: 'regular', emoji: '🔁', title: 'Regular', desc: 'Make 100 rolls', ...step(st => rollsOf(st), 100) },
    { id: 'addict', emoji: '🌀', title: 'Addict', desc: 'Make 1,000 rolls', ...step(st => rollsOf(st), 1000) },
    { id: 'nolife', emoji: '🧟', title: 'No Life', desc: 'Make 10,000 rolls', ...step(st => rollsOf(st), 10000) },
    { id: 'connoisseur', emoji: '🖼️', title: 'Collectible Connoisseur', desc: 'Own every skin (limited ones excepted)', ...step(st => num(st.connoisseur), 1) }, // idée de kaz (2026-10-20)
    { id: 'allbuttons', emoji: '🔘', title: 'Button Masher', desc: 'Own every Generate button (limited ones excepted)', ...step(st => num(st.allButtons), 1) }, // idée de PRISMA123 (2026-10-22)
    { id: 'allemotes', emoji: '😎', title: 'Emote Lord', desc: 'Own every special emote', ...step(st => num(st.allEmotes), 1) },
    { id: 'allwalls', emoji: '🖼️', title: 'Interior Designer', desc: 'Own every wallpaper (limited ones excepted)', ...step(st => num(st.allWalls), 1) },
    { id: 'coinmillionaire', emoji: '🤑', title: 'Coin Millionaire', desc: 'Hold 1,000,000 coins at once', ...step(st => num(st.millionaire), 1) }, // idée d'A Dude (2026-10-21)
    { id: 'legend', emoji: '🗿', title: 'Legend', desc: 'Make 100,000 rolls', ...step(st => rollsOf(st), 100000) }, // idée de PRISMA123 (2026-10-20)
    // idée de boskar (2026-12-10) : « Unemployed » à 500 000 tirages, entre Legend (100 000) et le Roi (1 000 000).
    { id: 'unemployed', emoji: '📺', title: 'Unemployed', desc: 'Make 500,000 rolls', ...step(st => rollsOf(st), 500000) },
    { id: 'unemployking', emoji: '🛋️', title: 'The King Of Unemployment', desc: 'Make 1,000,000 rolls', ...step(st => rollsOf(st), 1000000) }, // idée d'A Dude (2026-10-22)
    { id: 'unemploygod', emoji: '🛐', title: 'The God Of Unemployment', desc: 'Make 10,000,000 rolls', ...step(st => rollsOf(st), 10000000) },
    // Idées de PRISMA123 (2026-11-03) : un titre pour un Mythic ou mieux en mode difficile (top 0,02 %, 1 sur ~5 500), et
    // pour 5 000, 10 000, 50 000 et 100 000 tirages en mode difficile ; Liam123456 (2026-11-02) demandait un titre du mode.
    { id: 'hardmythic', emoji: '🔥', title: 'Forged in Fire', desc: 'Roll a Mythic or better in Hard mode (top 0.02%)', ...step(st => hardAtLeast(st, 'mythic'), 1) },
    { id: 'hard5k', emoji: '🍪', title: 'Tough Cookie', desc: 'Make 5,000 rolls in Hard mode', ...step(st => hardRolls(st), 5000) },
    { id: 'hard10k', emoji: '⛓️', title: 'Hardened', desc: 'Make 10,000 rolls in Hard mode', ...step(st => hardRolls(st), 10000) },
    { id: 'hard50k', emoji: '⛏️', title: 'Hardcore', desc: 'Make 50,000 rolls in Hard mode', ...step(st => hardRolls(st), 50000) },
    { id: 'hard100k', emoji: '🗻', title: 'Unbreakable', desc: 'Make 100,000 rolls in Hard mode', ...step(st => hardRolls(st), 100000) },
    // Idée de Big Sexy (2026-11-07 : « for the hard infinite, give it its own title like 'Absolute Infinite' ») : un Infinite
    // tiré en mode difficile (h:t:infinite). Visible verrouillé, comme l'Infinite du mode normal (qui compte les deux modes).
    { id: 'hardinfinite', emoji: '🌌', title: 'Absolute Infinite', desc: 'Roll an Infinite in Hard mode, the rarest roll in the game', ...step(st => hardAtLeast(st, 'infinite'), 1) },
    // Doublon du mode difficile (idées de Tim the turt et Kag, 2026-11-18) : stats.h:dups (api/_lib.js recordHardRoll,
    // recompté une fois depuis l'historique difficile). Avec 10 milliards de nombres, c'est de la pure chance : ~1 chance
    // sur 2 à 100 000 tirages difficiles, d'où 1 et 3 (Kag proposait 100, 500, 2 000 : impossible en mode difficile).
    { id: 'harddup', emoji: '⚡', title: 'Lightning Strikes Twice', desc: 'Roll a Hard mode number you had already rolled', ...step(st => num(st['h:dups']), 1) },
    { id: 'harddup3', emoji: '🌩️', title: 'Impossible Echo', desc: 'Roll 3 Hard mode numbers you had already rolled', ...step(st => num(st['h:dups']), 3) },
    { id: 'cardshark', emoji: '🃏', title: 'Card Shark', desc: 'Get 100 blackjacks in the casino', ...step(st => num(st.gNaturals), 100) }, // idée de Dylanrulez123 (2026-10-20)
    // Temps de jeu (Sacha, 2026-11-10 : « avec quelques succès ») : minutes actives (tAct) et AFK (tAfk) comptées par le
    // serveur depuis le 2026-11-10 (api/_staff.js). Des titres seulement : la page dit elle-même si le joueur est actif.
    { id: 'time1', emoji: '⏱️', title: 'Warmed Up', desc: 'Play 1 hour while active', ...step(st => num(st.tAct) / 60, 1) },
    // « Hooked » et non « Regular », déjà pris par le titre des 100 tirages (même nom en double, trouvé le 2026-11-11).
    { id: 'time10', emoji: '🕹️', title: 'Hooked', desc: 'Play 10 hours while active', ...step(st => num(st.tAct) / 60, 10) },
    { id: 'time50', emoji: '🏃', title: 'Marathoner', desc: 'Play 50 hours while active', ...step(st => num(st.tAct) / 60, 50) },
    // Jusqu'à 1 000 heures (Sacha, 2026-11-10 : « you should go like to 1,000 hour »).
    { id: 'time100', emoji: '🔥', title: 'Devoted', desc: 'Play 100 hours while active', ...step(st => num(st.tAct) / 60, 100) },
    // « Tireless » et non « Unstoppable », déjà pris par streak100 (signalé par HayesLovesGames, 2026-11-10).
    { id: 'time250', emoji: '⚙️', title: 'Tireless', desc: 'Play 250 hours while active', ...step(st => num(st.tAct) / 60, 250) },
    { id: 'time500', emoji: '🏛️', title: 'Veteran', desc: 'Play 500 hours while active', ...step(st => num(st.tAct) / 60, 500) },
    { id: 'time1000', emoji: '👑', title: 'Thousand Hours', desc: 'Play 1,000 hours while active', ...step(st => num(st.tAct) / 60, 1000) },
    // Chat global (Sacha, 2026-11-11 : « people can flex being active in chat ») : messages envoyés (stats.gcMsgs,
    // api/_global.js), jamais les messages privés. Un message toutes les 5 s au plus ; le spam est masqué et rend muet.
    // Le texte dit la règle anti-farm (Sacha, 2026-11-11 ; demandé par G8_floppa, 2026-11-14) : seuls comptent les messages
    // d'au moins 10 lettres ou chiffres, à 20 s d'écart (api/_global.js counts).
    { id: 'chat10', emoji: '💬', title: 'Chatty', desc: 'Send 10 counted messages in the global chat (10+ letters or digits, 20 s apart)', ...step(st => num(st.gcMsgs), 10) },
    { id: 'chat100', emoji: '🗨️', title: 'Chatterbox', desc: 'Send 100 counted messages in the global chat (10+ letters or digits, 20 s apart)', ...step(st => num(st.gcMsgs), 100) },
    { id: 'chat500', emoji: '🦋', title: 'Social Butterfly', desc: 'Send 500 counted messages in the global chat (10+ letters or digits, 20 s apart)', ...step(st => num(st.gcMsgs), 500) },
    { id: 'chat1000', emoji: '📣', title: 'Town Crier', desc: 'Send 1,000 counted messages in the global chat (10+ letters or digits, 20 s apart)', ...step(st => num(st.gcMsgs), 1000) },
    { id: 'chat5000', emoji: '🎙️', title: 'Voice of the Server', desc: 'Send 5,000 counted messages in the global chat (10+ letters or digits, 20 s apart)', ...step(st => num(st.gcMsgs), 5000) },
    { id: 'afk10', emoji: '💤', title: 'Daydreamer', desc: 'Spend 10 hours AFK with the game open', ...step(st => num(st.tAfk) / 60, 10) },
    { id: 'afk100', emoji: '🛌', title: 'Sleepwalker', desc: 'Spend 100 hours AFK with the game open', ...step(st => num(st.tAfk) / 60, 100) },
    { id: 'afk250', emoji: '🌙', title: 'Night Shift', desc: 'Spend 250 hours AFK with the game open', ...step(st => num(st.tAfk) / 60, 250) },
    { id: 'afk500', emoji: '🗿', title: 'Statue', desc: 'Spend 500 hours AFK with the game open', ...step(st => num(st.tAfk) / 60, 500) },
    { id: 'afk1000', emoji: '♾️', title: 'Eternal Sleeper', desc: 'Spend 1,000 hours AFK with the game open', ...step(st => num(st.tAfk) / 60, 1000) },
    { id: 'cursed', emoji: '🪦', title: 'Cursed', desc: 'Roll a Trash number (bottom 1%)', ...step(st => tierOf(st, 'trash'), 1) },
    // Paliers suivants de Cursed (idée d'Ezi500, 2026-11-29), les deux modes comptent comme pour Cursed.
    { id: 'jinxed', emoji: '🐈‍⬛', title: 'Jinxed', desc: 'Roll 10 Trash numbers', ...step(st => tierOf(st, 'trash'), 10) },
    { id: 'hexed', emoji: '🧿', title: 'Hexed', desc: 'Roll 20 Trash numbers', ...step(st => tierOf(st, 'trash'), 20) },
    { id: 'lucky', emoji: '🍀', title: 'Lucky', desc: 'Roll a Rare or better', ...step(st => atLeast(st, 'rare'), 1) },
    { id: 'blessed', emoji: '✨', title: 'Blessed', desc: 'Roll an Epic or better', ...step(st => atLeast(st, 'epic'), 1) },
    { id: 'anomaly', emoji: '🌋', title: 'Anomaly', desc: 'Roll an Anomaly or better', ...step(st => atLeast(st, 'anomaly'), 1) },
    { id: 'mythic', emoji: '🔮', title: 'Mythic', desc: 'Roll a Mythic or better (top 1%)', ...step(st => atLeast(st, 'mythic'), 1) },
    { id: 'chosen', emoji: '👁️', title: 'Chosen One', desc: 'Roll 10 Mythics or better', ...step(st => atLeast(st, 'mythic'), 10) },
    { id: 'celestial', emoji: '🌠', title: 'Celestial', desc: 'Roll a Celestial or better (top 0.1%)', ...step(st => atLeast(st, 'celestial'), 1) },
    { id: 'godlike', emoji: '⚜️', title: 'Godlike', desc: 'Roll a Godlike or better (top 0.005%)', ...step(st => atLeast(st, 'godlike'), 1) },
    { id: 'divine', emoji: '👼', title: 'Divine', desc: 'Roll a Divine or better (top 0.01%)', ...step(st => atLeast(st, 'divine'), 1) },
    { id: 'spectrum', emoji: '🌈', title: 'Full Spectrum', desc: 'Roll at least one number of every rarity from Trash to Celestial', ...step(st => SPECTRUM.filter(t => tierOf(st, t) >= 1).length, SPECTRUM.length) },
    { id: 'truespectrum', emoji: '🔆', title: 'True Spectrum', desc: 'Roll at least one number of every rarity, from Land waste to Infinite', ...step(st => TRUE_SPECTRUM.filter(t => tierOf(st, t) >= 1).length, TRUE_SPECTRUM.length) },
    // signalé par GDZichron (2026-12-07) : « ~10 » laissait croire à un arrondi ; il y a exactement 10 Infinite en mode
    // normal (compté avec le moteur sur les 1 000 001 nombres, barème du 2026-12-07).
    { id: 'infinite', emoji: '♾️', title: 'Infinite', desc: 'Roll an Infinite (top 0.001%: one of the 10 best numbers in the game)', ...step(st => tierOf(st, 'infinite'), 1) },
    // XP à vie (idée d'Avaneesh_17, 2026-10-16) : stats.xpLife, tenue à chaque tirage et recalculée avec le classement.
    { id: 'centimillionaire', emoji: '💎', title: 'Centimillionaire', desc: 'Reach 100,000,000 lifetime XP', ...step(st => num(st.xpLife), 1e8) },
    { id: 'billionaire', emoji: '🏦', title: 'Billionaire', desc: 'Reach 1,000,000,000 lifetime XP', ...step(st => num(st.xpLife), 1e9) },
    // Palier suivant (demandé par Big Sexy, 2026-10-27, qui a passé le milliard).
    { id: 'decabillionaire', emoji: '🪐', title: 'Decabillionaire', desc: 'Reach 10,000,000,000 lifetime XP', ...step(st => num(st.xpLife), 1e10) },
    // Palier suivant (idée de jsand, 2026-11-12) : 100 milliards. xpLife ne baisse jamais (la renaissance garde l'XP à vie).
    { id: 'centibillionaire', emoji: '🛸', title: 'Centibillionaire', desc: 'Reach 100,000,000,000 lifetime XP', ...step(st => num(st.xpLife), 1e11) },
    ...LEVEL_TITLES.map(([L, emoji]) => ({ id: `lvl${L}`, emoji, title: `Level ${L}`, desc: `Reach level ${L}`, ...step(st => quests().levelOf(st.xpLife), L) })),
    ...COLLECT.map(([tier, id, emoji, title]) => ({ id, emoji, title, desc: tier === 'all' ? 'Find every badge of Normal mode' : `Find every ${cap(tier)} badge`, ...step(st => num(st[`col:${tier}`]), 1) })),
    // Pièces gagnées en jouant (idée de logannn, 2026-10-27) ; Coin Millionaire, lui, compte le solde détenu d'un coup.
    { id: 'piggybank', emoji: '🐷', title: 'Piggy Bank', desc: 'Earn 10,000 coins from rolls and duels', ...step(st => coinsEarned(st), 1e4) },
    { id: 'moneymaker', emoji: '💸', title: 'Money Maker', desc: 'Earn 100,000 coins from rolls and duels', ...step(st => coinsEarned(st), 1e5) },
    { id: 'coinmachine', emoji: '🏧', title: 'Coin Machine', desc: 'Earn 1,000,000 coins from rolls and duels', ...step(st => coinsEarned(st), 1e6) },
    // Idées de dailycb (Discord #ideas, 2026-10-27) : tous les packs de sons, et tout ce qui s'achète en pièces.
    { id: 'allsounds', emoji: '🎧', title: 'Sound Collector', desc: 'Own every sound pack', ...step(st => num(st.allSounds), 1) },
    // Style du profil (idée de LoN, 2026-11-18 : « like Sound Collector ») : posés par api/shop.js (state) d'après pf:<id>,
    // une fois ; une couleur ou une bannière ajoutée plus tard ne les retire pas. nc5 : au moins 5 couleurs de pseudo.
    { id: 'names5', emoji: '🖍️', title: 'Colour Picker', desc: 'Own 5 name colours', ...step(st => num(st.nc5), 1) },
    { id: 'allnames', emoji: '🎨', title: 'Full Palette', desc: 'Own every name colour', ...step(st => num(st.allNames), 1) },
    { id: 'allbanners', emoji: '🎏', title: 'Banner Collector', desc: 'Own every profile banner', ...step(st => num(st.allBanners), 1) },
    { id: 'shopaholic', emoji: '🛍️', title: 'Shopaholic', desc: 'Own every skin, button, emote, wallpaper, sound pack and upgrade sold for coins (limited ones excepted)', ...step(st => num(st.allShop), 1) },
    { id: 'millionaire', emoji: '💰', title: 'Million XP Roll', desc: 'Roll a number worth 1,000,000 XP or more', ...step(st => Math.max(num(st.best), num(st['h:best'])), 1000000) },
    { id: 'drastix', emoji: '💥', title: 'Drastix Fan', desc: 'Earn the Drastix badge (a number containing 235)', ...step(st => num(st.drastix), 1) },
    // Titre d'ancien : pour qui a joué en 2026 (premier tirage avant le 1er janvier 2027). Les joueurs d'avant le champ
    // « first » ont forcément commencé en 2026 (le jeu date de 2026).
    { id: 'year2026', emoji: '📅', title: '2026', desc: 'Play in 2026', test: st => rollsOf(st) >= 1 && num(st.first) < Date.UTC(2027, 0, 1) },
    { id: 'collector', emoji: '📦', title: 'Collector', desc: 'Find 50 different badges', ...step(st => num(st.badges), 50) },
    { id: 'hoarder', emoji: '🗄️', title: 'Hoarder', desc: 'Find 100 different badges', ...step(st => num(st.badges), 100) },
    { id: 'completionist', emoji: '🏛️', title: 'Completionist', desc: 'Find 150 different badges', ...step(st => num(st.badges), 150) },
    { id: 'daily', emoji: '👑', title: 'Daily King', desc: 'Hold the best roll of the day on the leaderboard', ...step(st => num(st.dayTop), 1) },
    { id: 'duelist', emoji: '⚔️', title: 'Duelist', desc: 'Win a duel', ...step(st => ranked(st), 1) },
    { id: 'gladiator', emoji: '🛡️', title: 'Gladiator', desc: 'Win 10 duels', ...step(st => ranked(st), 10) },
    // idée de LoN (2026-11-18) : 25 et 50 victoires, ses noms. Même compteur que Gladiator (victoires avec enjeu) :
    // les victoires passées comptent déjà.
    { id: 'gladiator25', emoji: '🏛️', title: 'Gladiator Champion', desc: 'Win 25 duels', ...step(st => ranked(st), 25) },
    { id: 'arenaking', emoji: '🤴', title: 'Arena King', desc: 'Win 50 duels', ...step(st => ranked(st), 50) },
    // idée de R77 (2026-12-02) : le palier suivant, 100 victoires, même compteur.
    { id: 'arenalegend', emoji: '🦁', title: 'Arena Legend', desc: 'Win 100 duels', ...step(st => ranked(st), 100) },
    // idée de Lord Stalmaster (2026-12-02) : gagner un duel en manches « first to 50 » (le maximum), champ longWin posé par
    // api/room.js à la victoire payée. Compté depuis ce jour-là.
    { id: 'survivor', emoji: '🧗', title: 'Survivor', desc: 'Win a rounds duel of first to 50', ...step(st => num(st.longWin), 1) },
    { id: 'flawless', emoji: '💎', title: 'Flawless', desc: 'Win a rounds duel (first to 2 or more) without anyone else winning a round', ...step(st => num(st.flawless), 1) },
    { id: 'warlord', emoji: '🏰', title: 'Warlord', desc: 'Win a duel with 5 players or more', ...step(st => num(st.bigWin), 1) },
    { id: 'champion', emoji: '🏆', title: 'Champion', desc: 'Win a daily tournament', ...step(st => num(st.tourneyWins), 1) }, // idée de PRISMA123 (2026-10-20)
    // idée d'Alt (2026-11-11) : 5 et 10 tournois gagnés. stats.tourneyWins existe depuis le premier tournoi (2026-10-20,
    // api/_tournament.js payout) : toutes les victoires passées comptent déjà, sans rattrapage.
    { id: 'champion5', emoji: '🎖️', title: 'Bracket Master', desc: 'Win 5 daily tournaments', ...step(st => num(st.tourneyWins), 5) },
    { id: 'champion10', emoji: '🏟️', title: 'Undisputed', desc: 'Win 10 daily tournaments', ...step(st => num(st.tourneyWins), 10) },
    // idée de Liconc (2026-11-18) : un titre pour les tournois du mode difficile, comptés à part (stats « h:tourneyWins »,
    // api/_tournament.js payout) depuis ce jour-là.
    { id: 'hardchamp', emoji: '👺', title: 'Hard Champion', desc: 'Win a Hard mode tournament', ...step(st => num(st['h:tourneyWins']), 1) },
    { id: 'speedrunner', emoji: '⚡', title: 'Speedrunner', desc: 'Win an XP race duel', ...step(st => num(st.xpWin), 1) },
    // idée de VOIDECIDE (2026-11-15) : une égalité en duel. stats.duelTies = manches de duel où le joueur a partagé le
    // meilleur tirage (même XP) avec un autre, comptées par le serveur à la fin du duel (api/room.js tieWrites). Rare :
    // ~1 manche sur 13 000 en tête-à-tête. Ce n'est ni une victoire ni un face-à-face : les duels avec bots comptent aussi.
    { id: 'perfecttie', emoji: '⚖️', title: 'Perfect Tie', desc: 'Tie for the best roll of a duel round (same XP as another player)', ...step(st => num(st.duelTies), 1) },
    // Remerciement : contribution à la cagnotte du serveur (aucun avantage en jeu).
    { id: 'supporter', emoji: '💗', title: 'Supporter', desc: 'Contribute to the server fund', ...step(st => num(st.supporter), 1) },
    // Réservé au créateur du site (marqué à sa connexion Google) ; caché aux autres, même verrouillé.
    // Code SPOOKYMONTH (Halloween 2026) : caché à ceux qui ne l'ont pas, pour ne pas dévoiler le code.
    // signalé par Left (2026-12-11) : « Redeemed the BC code » se lisait dans l'onglet Special du profil des autres, qui
    // ont ainsi le code. Le texte ne nomme plus le code (ce fichier est public : le cacher seulement à l'affichage ne
    // suffisait pas) ; l'API ne renvoie que les identifiants des succès.
    { id: 'gatekeep', emoji: '🚧', title: 'Gatekeep', desc: 'Redeemed a secret code', hidden: true, ...step(st => num(st.gatekeep), 1) },
    { id: 'epitech', emoji: '🖥️', title: 'Epitech > 42', desc: 'Redeemed a secret code', hidden: true, ...step(st => num(st.epitech), 1) },
    { id: 'spooky', emoji: '🎃', title: 'Spooky', desc: 'Redeemed the Halloween 2026 code', hidden: true, ...step(st => num(st.spooky), 1) },
    // Visible verrouillé (2026-10-16) : les joueurs savent qu'il y a 3 codes à chercher.
    { id: 'bughunter', emoji: '🐛', title: 'Bug Hunter', desc: 'Report a bug that gets fixed', ...step(bugsDone, 1) },
    // idée de We luv u bee, Jacksonw et NeospartanOnYT (2026-11-14) : 5 et 10 bugs corrigés, comme les paliers d'idées.
    // Même compteur (stats.bugsFixed, posé quand le signalement passe à « Fixed ») : les bugs déjà corrigés comptent.
    // « Exterminator » est le nom de Jacksonw ; « Bug God » (We luv u bee) laissé de côté pour rester sobre.
    { id: 'bugs5', emoji: '🪲', title: 'Bug Squasher', desc: 'Report 5 bugs that get fixed', ...step(bugsDone, 5) },
    { id: 'bugs10', emoji: '🪤', title: 'Exterminator', desc: 'Report 10 bugs that get fixed', ...step(bugsDone, 10) },
    // idée d'EnderCat (2026-12-10) : 25 bugs corrigés, comme les 25 idées d'Absolute Genius ; même compteur.
    { id: 'bugs25', emoji: '🐞', title: 'Bug Slayer', desc: 'Report 25 bugs that get fixed', ...step(bugsDone, 25) },
    { id: 'contributor', emoji: '💡', title: 'Contributor', desc: 'Send an idea that gets added to the game', ...step(ideasDone, 1) },
    // Idée de Jacksonw (2026-11-11) : 5 et 10 idées ajoutées, même compteur (stats.ideasAdded, posé quand l'idée passe à
    // « Added »). Il proposait « Einstein » : pas de nom de vraie personne, donc des titres dans le même esprit.
    { id: 'ideas5', emoji: '⚙️', title: 'Idea Machine', desc: 'Send 5 ideas that get added to the game', ...step(ideasDone, 5) },
    { id: 'ideas10', emoji: '🧠', title: 'Mastermind', desc: 'Send 10 ideas that get added to the game', ...step(ideasDone, 10) },
    // idée de R77 (2026-12-03) : « Absolute Genius: get 25 ideas added to the game ». Bonus : pas demandé pour Community Hero
    // (MASTERY_SKIP). Ses titres « Suggester » pour des idées seulement envoyées : non, ils pousseraient à en envoyer en masse.
    { id: 'ideas25', emoji: '🌌', title: 'Absolute Genius', desc: 'Send 25 ideas that get added to the game', ...step(ideasDone, 25) },
    // Idée d'Angelicide9 (2026-10-18) : des titres pour les pires raretés, et le pire tirage du mois.
    { id: 'garbageman', emoji: '🗑️', title: 'Garbage Collector', desc: 'Roll a Garbage (bottom 0.05%)', ...step(st => tierOf(st, 'garbage'), 1) },
    { id: 'landwaster', emoji: '☣️', title: 'Land Waster', desc: 'Roll a Land waste, the worst score there is', ...step(st => tierOf(st, 'landwaste'), 1) },
    // idée de PenguinX08 (2026-11-15) : « if you get 5 land waste you should get … land waste worker ». Un titre (pas un
    // badge : les badges sont des motifs de nombres), sur le même compteur de rareté que Land Waster, les deux modes.
    { id: 'landworker', emoji: '🦺', title: 'Land Waste Worker', desc: 'Roll 5 Land wastes', ...step(st => tierOf(st, 'landwaste'), 5) },
    // Paliers suivants (2026-11-18), même compteur (les deux modes) : Land Waste Manager à 10 (idée de PenguinX08), puis
    // les noms de lachopped frfr. Il proposait The Toxic à 10 : la place était prise, d'où 15, 20 et 30 (~1 Land waste
    // sur 13 700 tirages : 30 ≈ 400 000 tirages, un vrai but pour les plus gros joueurs).
    { id: 'landmanager', emoji: '📋', title: 'Land Waste Manager', desc: 'Roll 10 Land wastes', ...step(st => tierOf(st, 'landwaste'), 10) },
    { id: 'landtoxic', emoji: '🛢️', title: 'The Toxic', desc: 'Roll 15 Land wastes', ...step(st => tierOf(st, 'landwaste'), 15) },
    { id: 'landlucky', emoji: '🎰', title: 'Lucky?', desc: 'Roll 20 Land wastes', ...step(st => tierOf(st, 'landwaste'), 20) },
    { id: 'landking', emoji: '🚛', title: 'King of the Dumps', desc: 'Roll 30 Land wastes', ...step(st => tierOf(st, 'landwaste'), 30) },
    // Sécheresse (idée de Dhm, 2026-12-01) : la plus longue suite de tirages du mode normal sans Rare ou mieux. dryBest est
    // tenu à chaque tirage (api/_lib.js recordRoll, compteur dry) ; dryHist est la plus longue suite trouvée dans
    // l'historique du serveur (api/profile.js, au calcul complet du profil), pour les suites d'avant ce succès. Seul le
    // profil écrit dryHist, seul le tirage écrit dryBest : aucun des deux n'efface l'autre. Rare ou mieux = 249 994
    // nombres sur 1 000 001 (p ≈ 0,25) ; une suite de k tirages sans eux arrive en moyenne au bout de (1 − q^k) / (p q^k)
    // tirages (q = 1 − p) : ~5 300 pour 25, ~94 000 pour 35, ~1,7 million pour 45 (50 en voudrait ~7 millions).
    { id: 'dry25', emoji: '🏜️', title: 'Dry Spell', desc: 'Make 25 rolls in a row without a Rare or better (Normal mode)', ...step(st => droughtOf(st), 25) },
    { id: 'dry35', emoji: '🌵', title: 'Bone Dry', desc: 'Make 35 rolls in a row without a Rare or better (Normal mode)', ...step(st => droughtOf(st), 35) },
    { id: 'dry45', emoji: '☀️', title: 'The Great Drought', desc: 'Make 45 rolls in a row without a Rare or better (Normal mode)', ...step(st => droughtOf(st), 45) },
    // Clans (idée de BIGBOIJONER69 et KMC, 2026-10-25) : membre du clan n°1 d'une semaine (XP gagnée cette semaine-là).
    { id: 'clanchamp', emoji: '🏯', title: 'Clan Champion', desc: 'Earn XP for the #1 clan of a week', ...step(st => num(st.clanWeekWins), 1) },
    // Donateur de clan (idée de PRISMA123, 2026-10-26) : 10 000 pièces versées au coffre d'un clan, au total (stats.clanDonated).
    { id: 'clanpatron', emoji: '🪙', title: 'Clan Patron', desc: 'Donate 10,000 coins in total to a clan vault', ...step(st => num(st.clanDonated), 10000) },
    // Idée de sodacan (2026-11-11), ses noms : 5 000, 10 000 et 25 000 pièces versées, même compteur. « Clan Supporter »
    // et non « Supporter », déjà le titre de la cagnotte du serveur.
    { id: 'clan5k', emoji: '🫶', title: 'Clan Supporter', desc: 'Donate 5,000 coins in total to a clan vault', ...step(st => num(st.clanDonated), 5000) },
    { id: 'clan15k', emoji: '🤲', title: 'Loyal Donator', desc: 'Donate 15,000 coins in total to a clan vault', ...step(st => num(st.clanDonated), 15000) }, // 15 000 et pas 10 000 : Clan Patron est déjà à 10 000 (Sacha, 2026-11-11)
    { id: 'clan25k', emoji: '🏺', title: 'Coin Patron', desc: 'Donate 25,000 coins in total to a clan vault', ...step(st => num(st.clanDonated), 25000) },
    // Paliers suivants (idée de Yentizx, 2026-10-27), même compteur.
    { id: 'clanbenefactor', emoji: '🤝', title: 'Clan Benefactor', desc: 'Donate 100,000 coins in total to a clan vault', ...step(st => num(st.clanDonated), 100000) },
    { id: 'clanpillar', emoji: '💠', title: 'Clan Pillar', desc: 'Donate 1,000,000 coins in total to a clan vault', ...step(st => num(st.clanDonated), 1000000) },
    // Clan MVP (idée de PRISMA123, 2026-10-27) : le membre du clan n°1 qui a gagné le plus d'XP pour lui cette semaine-là
    // (stats.clanMvp = nombre de fois, posé par settleWeek dans api/_clan.js).
    // Généreux (idée de PRISMA123, 2026-11-01) : 50 000 pièces données à des amis au total (stats.giftOut, tenu à chaque
    // cadeau depuis leur arrivée le 2026-10-13 ; 1 000 par jour au plus, donc 50 jours au minimum).
    { id: 'generous', emoji: '🎁', title: 'Generous', desc: 'Give 50,000 coins to friends in total', ...step(st => num(st.giftOut), 50000) },
    // idée de PenguinX08 (2026-11-18) : des paliers plus proches, même compteur (giftOut, tenu depuis le 2026-10-13 : les
    // cadeaux passés comptent déjà). Rien pour les pièces reçues : ce serait récompenser la mendicité.
    { id: 'gift2500', emoji: '💝', title: 'Kind Heart', desc: 'Give 2,500 coins to friends in total', ...step(st => num(st.giftOut), 2500) },
    { id: 'gift5000', emoji: '🎀', title: 'Big Giver', desc: 'Give 5,000 coins to friends in total', ...step(st => num(st.giftOut), 5000) },
    { id: 'clanmvp', emoji: '🎖️', title: 'Clan MVP', desc: 'Earn the most XP in the #1 clan of a week', ...step(st => num(st.clanMvp), 1) },
    // Quête du jour et saison du mois des clans (idée de Kilou, 2026-11-15) : posés par api/_clan.js (dqFinish : clanDq,
    // une fois par quête finie où le joueur a contribué ; settleSeason : clanSeasonTop pour un clan du podium du mois,
    // clanSeasonWins pour le n°1, à ceux qui ont roulé pour lui ce mois-là).
    { id: 'clanteam', emoji: '🤜', title: 'Team Player', desc: 'Help your clan finish 10 daily clan quests', ...step(st => num(st.clanDq), 10) },
    { id: 'seasonpodium', emoji: '🏅', title: 'Season Medalist', desc: 'Earn XP for a top 3 clan of a monthly clan season', ...step(st => num(st.clanSeasonTop), 1) },
    { id: 'seasonchamp', emoji: '🥇', title: 'Season Champion', desc: 'Earn XP for the #1 clan of a monthly clan season', ...step(st => num(st.clanSeasonWins), 1) },
    { id: 'trashking', emoji: '👑', title: 'Trash King', desc: 'Finish a month with the worst roll on the Trash leaderboard', ...step(st => num(st.trashKing), 1) },
    { id: 'dejavu', emoji: '🔁', title: 'Déjà Vu', desc: 'Roll 5 numbers you had already rolled', ...step(st => num(st.dups), 5) },
    { id: 'brokenrecord', emoji: '📀', title: 'Broken Record', desc: 'Roll 25 numbers you had already rolled', ...step(st => num(st.dups), 25) },
    // Paliers suivants (idée de Kag, 2026-11-18), même compteur (stats.dups, mode normal, tenu depuis le 2026-10-18 et
    // recompté une fois depuis l'historique) : les doublons passés comptent déjà.
    { id: 'dups100', emoji: '🔂', title: 'Echo', desc: 'Roll 100 numbers you had already rolled', ...step(st => num(st.dups), 100) },
    { id: 'dups500', emoji: '🎞️', title: 'Stuck on Repeat', desc: 'Roll 500 numbers you had already rolled', ...step(st => num(st.dups), 500) },
    { id: 'dups2000', emoji: '⏳', title: 'Time Loop', desc: 'Roll 2,000 numbers you had already rolled', ...step(st => num(st.dups), 2000) },
    // Le même nombre 3, 5 et 10 fois (idée de hazelfox, 2026-11-18) : stats.same = le plus de fois qu'un même nombre est
    // sorti chez ce joueur (mode normal, api/_lib.js : hash nmul:<id>, recompté une fois depuis l'historique). Différent de
    // Déjà Vu, qui compte tous les doublons. 10 fois est très dur (~1 joueur sur 10 à un million de tirages).
    { id: 'same3', emoji: '🎩', title: 'Hat Trick', desc: 'Roll the same number 3 times', ...step(st => num(st.same), 3) },
    { id: 'same5', emoji: '💘', title: 'Favourite Number', desc: 'Roll the same number 5 times', ...step(st => num(st.same), 5) },
    { id: 'same10', emoji: '🌀', title: 'Obsessed', desc: 'Roll the same number 10 times', ...step(st => num(st.same), 10) },
    // Nombres différents tirés (idée de jsand, 2026-10-28) : stats.uniq = SCARD nums:<id>, ajouté par readStats et
    // recordRoll (api/_lib.js). Il y a 1 000 001 nombres : ~1 000 tirages pour 1 000 nombres différents, ~10 500 pour
    // 10 000, ~105 000 pour 100 000 (les doublons ralentissent la fin) ; les plus gros joueurs (~160 000 tirages)
    // en ont ~150 000.
    { id: 'uniq100', emoji: '🔍', title: 'Number Spotter', desc: 'Roll 100 different numbers', ...step(st => num(st.uniq), 100) },
    { id: 'uniq500', emoji: '🧭', title: 'Explorer', desc: 'Roll 500 different numbers', ...step(st => num(st.uniq), 500) },
    { id: 'uniq1k', emoji: '🗺️', title: 'Cartographer', desc: 'Roll 1,000 different numbers', ...step(st => num(st.uniq), 1000) },
    { id: 'uniq5k', emoji: '🔭', title: 'Pathfinder', desc: 'Roll 5,000 different numbers', ...step(st => num(st.uniq), 5000) },
    { id: 'uniq10k', emoji: '🌍', title: 'Globetrotter', desc: 'Roll 10,000 different numbers (1% of them all)', ...step(st => num(st.uniq), 10000) },
    { id: 'uniq50k', emoji: '🛰️', title: 'Number Atlas', desc: 'Roll 50,000 different numbers (5% of them all)', ...step(st => num(st.uniq), 50000) },
    { id: 'uniq100k', emoji: '🌌', title: 'One Tenth of Everything', desc: 'Roll 100,000 different numbers (10% of them all)', ...step(st => num(st.uniq), 100000) },
    // Numberdex (idée de We luv u bee, 2026-11-15 : « an index of all the numbers in the game ») : titres des grands paliers
    // (DEX_STEPS plus bas). Mêmes stats (uniq) que les titres de jsand : 100% (uniqall) les implique tous, donc Master
    // Collector, qui exige toute la catégorie, n'est retiré à personne.
    { id: 'uniq250k', emoji: '📗', title: 'Dex Hunter', desc: 'Roll 250,000 different numbers (25% of the Numberdex)', ...step(st => num(st.uniq), 250000) },
    { id: 'uniq500k', emoji: '📘', title: 'Dex Master', desc: 'Roll 500,000 different numbers (half of the Numberdex)', ...step(st => num(st.uniq), 500000) },
    { id: 'uniq632k', emoji: '📙', title: 'Dex Legend', desc: 'Roll 632,000 different numbers (63.2% of the Numberdex)', ...step(st => num(st.uniq), 632000) },
    // Idée de casmictechthing (2026-11-01) : tous les nombres, de 0 à 1 000 000 (~14,4 millions de tirages en moyenne).
    { id: 'uniqall', emoji: '💯', title: '100%', desc: 'Roll all 1,000,001 different numbers', ...step(st => num(st.uniq), 1000001) },
    // Infinites différents (idée de jsand, 2026-11-05 : « 3, 5, or all 10 », un Infinite déjà tiré ne compte pas deux
    // fois) : stats.infs = combien de nombres de INFINITES sont dans nums:<id> (api/_lib.js, withUniq). Mode normal seul.
    { id: 'inf3', emoji: '♾️', title: 'Infinite Collector', desc: 'Roll 3 different Infinite numbers', ...step(st => num(st.infs), 3) },
    { id: 'inf5', emoji: '🌀', title: 'Infinity Hoarder', desc: 'Roll 5 different Infinite numbers', ...step(st => num(st.infs), 5) },
    { id: 'infall', emoji: '🌠', title: 'Every Infinity', desc: 'Roll all 10 Infinite numbers', ...step(st => num(st.infs), INFINITES.length) },
    // Renaissance (idée de JUAN SEBASTIAN, 2026-11-07 : un succès « ange » pour la première, « l'ange gardien » au bout) :
    // stats.rb = nombre de renaissances (js/quests.js REBIRTHS, api/quests.js action « rebirth »).
    { id: 'reborn1', emoji: '🪽', title: 'Angel', desc: 'Rebirth for the first time (1 billion lifetime XP)', ...step(st => num(st.rb), 1) },
    { id: 'reborn3', emoji: '🔥', title: 'Phoenix', desc: 'Rebirth 3 times', ...step(st => num(st.rb), 3) },
    { id: 'reborn5', emoji: '😇', title: 'Guardian Angel', desc: 'Reach the 5th and last rebirth', ...step(st => num(st.rb), 5) },
    { id: 'streak30', emoji: '🔥', title: 'On Fire', desc: 'Claim the daily bonus 30 days in a row', ...step(st => bestStreak(st), 30) },
    { id: 'streak100', emoji: '☄️', title: 'Unstoppable', desc: 'Claim the daily bonus 100 days in a row', ...step(st => bestStreak(st), 100) },
    { id: 'streak365', emoji: '🗓️', title: 'Whole Year', desc: 'Claim the daily bonus 365 days in a row', ...step(st => bestStreak(st), 365) },
    // Winter Festival (Sacha, 2026-11-12) : titres des étapes 4, 10 et 13 de la Winter Road partagée (api/_winter.js),
    // réclamés par chaque participant (stats wt:<titre>). Gagnés une fois, gardés pour toujours.
    { id: 'snowbound', emoji: '❄️', title: 'Snowbound', desc: 'Claim it on the Winter Road (Winter Festival 2026)', ...step(st => num(st['wt:snowbound']), 1) },
    { id: 'festive', emoji: '🎄', title: 'Festive Spirit', desc: 'Claim it on the Winter Road with the community (Winter Festival 2026)', ...step(st => num(st['wt:festive']), 1) },
    { id: 'winterlegend', emoji: '⛄', title: 'Winter Legend', desc: 'Reach the end of the Winter Road with the community (Winter Festival 2026)', ...step(st => num(st['wt:winterlegend']), 1) },
    { id: 'eventhunter', emoji: '🎯', title: 'Event Hunter', desc: 'Complete 3 weekly events', ...step(st => num(st.events), 3) },
    // Progression « 1 / 3 » (idée de JJJelly, 2026-11-15 : « add a progress bar for the code hunter badge ») : stats.hunt
    // = codes cachés trouvés (api/shop.js le pose à chaque code de la chasse ; api/profile.js le relit de codes:<id> pour
    // ceux d'avant). codehunter (posé au 3e code) vaut toujours les trois.
    // Chasse aux œufs de Pâques (idée de conner32345, 2026-11-18, api/_seasonal.js) : stats.eggs = œufs trouvés,
    // egghunter posé au dernier. Seulement pendant la chasse : jamais vendu.
    { id: 'egghunter', emoji: '🥚', title: 'Egg Hunter', desc: 'Find every egg hidden on the site during the Easter egg hunt', ...step(st => (num(st.egghunter) ? 8 : Math.min(8, num(st.eggs))), 8) },
    { id: 'codehunter', emoji: '🔑', title: 'Code Hunter', desc: 'Find the 3 secret codes hidden on the site', ...step(st => (num(st.codehunter) ? 3 : Math.min(3, num(st.hunt))), 3) },
    // À l'impératif comme les autres descriptions (signalé par Bejs, 2026-11-26 : « Made RNG∞ » détonnait).
    { id: 'owner', emoji: '🛠️', title: 'Owner', desc: 'Make RNG∞', hidden: true, ...step(st => num(st.owner), 1) },
    // Réservé aux comptes que le créateur a invités à suivre le jeu avec lui (marqués à leur connexion Google : le
    // marqueur d'invité suffit, pour ceux qui se sont connectés avant que ce titre existe).
    // Donné à la main par le créateur à un joueur qui l'aide à trier les idées de la boîte à idées (2026-10-14).
    { id: 'ideas', emoji: '💡', title: 'Idea Manager', desc: 'Helps sort the ideas box', hidden: true, ...step(st => num(st.ideaManager), 1) },
    // Modérateurs du chat (demandé par les modérateurs, 2026-11-07) : le titre suit le rôle (gcMod, donné et retiré par le
    // créateur sur sa page Owner), comme Idea Manager.
    { id: 'mod', emoji: '🛡️', title: 'Moderator', desc: 'Helps keep the chat friendly', hidden: true, ...step(st => num(st.gcMod), 1) },
    { id: 'manager', emoji: '🖥️', title: 'Manager', desc: 'Helps run RNG∞', hidden: true, test: st => num(st.manager) >= 1 || /^[0-9a-f]{64}$/.test(String(st.viewer || '')) },
    // Donné à la main par le créateur à dvdv (Sacha, 2026-11-16) : il a fait tomber le site deux fois puis a expliqué
    // comment le protéger (Cloudflare devant db, pare-feu). Champ pentester de stats:<id>, écrit à la main sur le serveur :
    // aucune action du jeu ne le pose. La description ne dit pas comment l'obtenir, pour ne donner l'idée à personne.
    { id: 'pentester', emoji: '🖥️', title: 'Pentester', desc: 'Helped make RNG∞ safer', hidden: true, ...step(st => num(st.pentester), 1) },
    // Titres de prestige (Sacha, 2026-10-25) : achetés dans la boutique (js/shop.js PRESTIGE), en quantité limitée.
    { id: 'tycoon', emoji: '🎩', title: 'Tycoon', desc: 'Bought in the Prestige shop', hidden: true, ...step(st => num(st['pr:tycoon']), 1) },
    { id: 'magnate', emoji: '💼', title: 'Magnate', desc: 'Bought in the Prestige shop', hidden: true, ...step(st => num(st['pr:magnate']), 1) },
    { id: 'emperor', emoji: '👑', title: 'Coin Emperor', desc: 'Bought in the Prestige shop', hidden: true, ...step(st => num(st['pr:emperor']), 1) },
  ];
  // Catégories (Sacha, 2026-11-11 : « a rework on achievement and title, it's kind of a mess… put them in category »).
  // Chaque succès est dans une seule catégorie, du plus facile au plus dur ; tools/test-api.mjs vérifie qu'aucun ne
  // manque et qu'aucun n'est en double. L'ordre de LIST ne compte plus pour l'affichage.
  const CATEGORIES = [
    { id: 'rolls', emoji: '🎲', name: 'Rolling', desc: 'How many rolls you make', ids: ['rookie', 'regular', 'addict', 'nolife', 'legend', 'unemployed', 'unemployking', 'unemploygod', 'year2026', 'dejavu', 'brokenrecord', 'dups100', 'dups500', 'dups2000', 'same3', 'same5', 'same10'] },
    { id: 'luck', emoji: '🍀', name: 'Luck', desc: 'The rarest (and worst) numbers you roll', ids: ['lucky', 'blessed', 'anomaly', 'mythic', 'chosen', 'celestial', 'divine', 'godlike', 'infinite', 'inf3', 'inf5', 'infall', 'spectrum', 'truespectrum', 'millionaire', 'drastix', 'cursed', 'jinxed', 'hexed', 'garbageman', 'landwaster', 'landworker', 'landmanager', 'landtoxic', 'landlucky', 'landking', 'dry25', 'dry35', 'dry45'] },
    { id: 'hard', emoji: '🔥', name: 'Hard mode', desc: 'Rolls and rarities in Hard mode', ids: ['hard5k', 'hard10k', 'hard50k', 'hard100k', 'hardmythic', 'hardinfinite', 'harddup', 'harddup3'] },
    { id: 'collection', emoji: '📚', name: 'Collection', desc: 'Badges and different numbers you find', ids: ['collector', 'hoarder', 'completionist', 'colcommon', 'coluncommon', 'colrare', 'colepic', 'colanomaly', 'colmythic', 'colcelestial', 'colall', 'uniq100', 'uniq500', 'uniq1k', 'uniq5k', 'uniq10k', 'uniq50k', 'uniq100k', 'uniq250k', 'uniq500k', 'uniq632k', 'uniqall'] },
    { id: 'level', emoji: '⭐', name: 'Level & XP', desc: 'Your level, lifetime XP and rebirths', ids: ['lvl10', 'lvl25', 'lvl50', 'lvl100', 'lvl250', 'centimillionaire', 'billionaire', 'decabillionaire', 'centibillionaire', 'reborn1', 'reborn3', 'reborn5'] },
    { id: 'compete', emoji: '⚔️', name: 'Duels & competition', desc: 'Duels, tournaments and leaderboards', ids: ['duelist', 'gladiator', 'gladiator25', 'arenaking', 'arenalegend', 'survivor', 'speedrunner', 'flawless', 'warlord', 'champion', 'champion5', 'champion10', 'hardchamp', 'daily', 'trashking', 'perfecttie'] },
    { id: 'coins', emoji: '🪙', name: 'Coins & shop', desc: 'Coins you earn and what you collect in the shop', ids: ['piggybank', 'moneymaker', 'coinmachine', 'coinmillionaire', 'cardshark', 'connoisseur', 'allbuttons', 'allemotes', 'allwalls', 'allsounds', 'shopaholic', 'names5', 'allnames', 'allbanners'] },
    { id: 'clan', emoji: '🏯', name: 'Clans', desc: 'Helping your clan', ids: ['clan5k', 'clanpatron', 'clan15k', 'clan25k', 'clanbenefactor', 'clanpillar', 'clanchamp', 'clanmvp', 'clanteam', 'seasonpodium', 'seasonchamp'] },
    { id: 'time', emoji: '⏱️', name: 'Dedication', desc: 'Time played and daily bonus streaks', ids: ['time1', 'time10', 'time50', 'time100', 'time250', 'time500', 'time1000', 'afk10', 'afk100', 'afk250', 'afk500', 'afk1000', 'streak30', 'streak100', 'streak365'] },
    { id: 'community', emoji: '💬', name: 'Community', desc: 'Chat, gifts, ideas, bug reports and events', ids: ['chat10', 'chat100', 'chat500', 'chat1000', 'chat5000', 'gift2500', 'gift5000', 'generous', 'contributor', 'ideas5', 'ideas10', 'ideas25', 'bughunter', 'bugs5', 'bugs10', 'bugs25', 'supporter', 'eventhunter', 'codehunter', 'egghunter'] },
    // Titres d'un événement limité dans le temps (Winter Festival 2026) : pas de titre de maîtrise pour cette catégorie.
    { id: 'season', emoji: '❄️', name: 'Seasonal', desc: 'Titles from limited-time events', ids: ['snowbound', 'festive', 'winterlegend'] },
    { id: 'special', emoji: '🔑', name: 'Special', desc: 'Secret codes, staff roles and Prestige shop titles', ids: ['gatekeep', 'epitech', 'spooky', 'owner', 'manager', 'mod', 'ideas', 'pentester', 'tycoon', 'magnate', 'emperor'] },
  ];
  // Un titre par catégorie finie (idée de R77, 2026-11-12) : tous les succès visibles de la catégorie. Les succès cachés
  // (codes, rôles, Prestige) ne comptent pas ; ni « 2026 » (seulement pour qui a joué en 2026), ni Supporter (une
  // contribution en argent à la cagnotte : jamais exigée pour un titre). Pas de titre pour Special (tout y est caché).
  // Le serveur en décide comme pour les autres titres (unlocked, lu sur stats:<id>).
  // Perfect Tie (2026-11-15) : ajouté après les titres de maîtrise ; l'exiger retirerait « Grand Champion » à ceux qui
  // l'ont déjà (rien de gagné n'est repris), et il ne dépend que de la chance.
  // Titres de clan du 2026-11-15 (Team Player, saisons) : ajoutés après Clan Hero, même raison.
  // Titres du 2026-11-18 (liste E) : ajoutés après les titres de maîtrise, même raison (rien de gagné n'est repris).
  const MASTERY_SKIP = new Set(['year2026', 'supporter', 'perfecttie', 'clanteam', 'seasonpodium', 'seasonchamp',
    'gladiator25', 'arenaking', 'landmanager', 'landtoxic', 'landlucky', 'landking', 'gift2500', 'gift5000', 'dups100', 'dups500', 'dups2000',
    'same3', 'same5', 'same10', 'harddup', 'harddup3', 'names5', 'allnames', 'allbanners',
    'dry25', 'dry35', 'dry45', // sécheresses (Dhm, 2026-12-01) : ajoutées après Fortune Master, même raison
    'jinxed', 'hexed', 'arenalegend', 'survivor', // Ezi500 (2026-11-29), R77 et Lord Stalmaster (2026-12-02) : même raison
    'ideas25', // R77 (2026-12-03) : même raison
    'bugs25', // EnderCat (2026-12-10) : même raison
    // Unemployed (500 000 tirages, boskar, 2026-12-10) n'est plus en bonus (signalé par Westisdabest, jimjimjim et
    // Electroproton, 2026-12-11) : Master Roller exige déjà 1 000 000 et 10 000 000 tirages (même compteur rollsOf), donc
    // tout joueur qui a le titre a aussi Unemployed. L'exiger ne retire le titre à personne.
    // Egg Hunter : seulement pendant la chasse aux œufs du printemps ; l'exiger bloquait Community Hero le reste de l'année
    // (signalé par lennarttrannel et CococoChezborgor, 2026-12-03).
    'egghunter']);
  const MASTERY = [['rolls', '🎲', 'Master Roller'], ['luck', '🍀', 'Fortune Master'], ['hard', '🔥', 'Hard Mode Master'], ['collection', '📚', 'Master Collector'], ['level', '⭐', 'XP Master'], ['compete', '⚔️', 'Grand Champion'], ['coins', '🪙', 'Coin Baron'], ['clan', '🏯', 'Clan Hero'], ['time', '⏱️', 'Ever Present'], ['community', '💬', 'Community Hero']];
  // Signalé par Electroproton (2026-11-21) : « the achievement amount requirements for some mastery achievements are
  // inaccurate ». La règle n'a pas changé (les succès ajoutés après le titre ne sont pas exigés : sinon le titre serait
  // retiré à qui l'a déjà) ; c'est le texte « Unlock every achievement » qui mentait (Master Roller : 9 sur 16). Le texte
  // donne le nombre exigé, et MASTERY_NEED dit lesquels : la page des succès marque les autres « Bonus ».
  const MASTERY_NEED = {};
  {
    const base = new Map(LIST.map(a => [a.id, a]));
    for (const [cid, emoji, title] of MASTERY) {
      const c = CATEGORIES.find(x => x.id === cid), need = c.ids.filter(id => base.has(id) && !base.get(id).hidden && !MASTERY_SKIP.has(id)).map(id => base.get(id));
      const all = c.ids.filter(id => base.has(id) && !base.get(id).hidden).length;
      MASTERY_NEED[cid] = new Set(need.map(a => a.id));
      LIST.push({ id: `cat${cid}`, emoji, title, desc: need.length === all ? `Unlock every achievement in ${c.name}` : `Unlock the ${need.length} achievements in ${c.name} not marked Bonus`, ...step(st => need.filter(a => a.test(st)).length, need.length) });
    }
    CATEGORIES.push({ id: 'mastery', emoji: '🏅', name: 'Mastery', desc: 'One title for each category you complete', ids: MASTERY.map(([cid]) => `cat${cid}`) });
  }
  const categoryOf = new Map(CATEGORIES.flatMap(c => c.ids.map(id => [id, c.id])));
  const byId = new Map(LIST.map(a => [a.id, a]));
  // Progression des succès à palier pas encore débloqués (Ratlord65, Paulindustry) : { id: [have, goal] }, seulement
  // pour un palier plus grand que 1 (« 0 / 1 » n'apprend rien) et les succès visibles. have arrondi en dessous, au plus goal.
  const progress = stats => {
    const st = stats || {}, out = {};
    for (const a of LIST) if (a.goal > 1 && !a.hidden && !a.test(st)) out[a.id] = [Math.max(0, Math.min(a.goal, Math.floor(a.have(st)))), a.goal];
    return out;
  };

  // Identifiants des succès débloqués, dans l'ordre de la liste.
  const unlocked = stats => LIST.filter(a => a.test(stats || {})).map(a => a.id);

  // Paliers du Numberdex (idée de We luv u bee, 2026-11-15) : nombres différents du mode normal (stats.uniq = SCARD
  // nums:<id>, tenu par le serveur à chaque tirage), pièces réclamées une fois chacun (api/_dex.js), titre à certains.
  // Avec R tirages on attend 1 000 001 × (1 − e^(−R / 1 000 001)) nombres différents : 10 000 ≈ 10 050 tirages, 100 000
  // ≈ 105 000, 250 000 ≈ 288 000, 500 000 ≈ 693 000, 632 000 ≈ 1 000 000 (63,2 % = 1 − 1/e). Les plus gros joueurs
  // (350 000 à 500 000 tirages mi-novembre) sont entre 300 000 et 400 000 : les derniers paliers restent un vrai but.
  // Pièces : ~4,7 par tirage au plein tarif, 1 à 2 au-delà de 500 par jour ; un palier vaut quelques jours de tirage.
  const DEX_TOTAL = 1000001;
  const DEX_STEPS = [
    { at: 10000, coins: 500 }, { at: 25000, coins: 1000 }, { at: 50000, coins: 2000 }, { at: 100000, coins: 4000 },
    { at: 250000, coins: 8000, title: 'uniq250k' }, { at: 400000, coins: 12000 }, { at: 500000, coins: 16000, title: 'uniq500k' },
    { at: 632000, coins: 25000, title: 'uniq632k' },
  ];
  // Tirages attendus pour u nombres différents (inverse de la formule ci-dessus) ; Infinity pour tous.
  const dexRolls = u => (u >= DEX_TOTAL ? Infinity : -DEX_TOTAL * Math.log(1 - u / DEX_TOTAL));

  const api = { DEX_TOTAL, DEX_STEPS, dexRolls, LIST, byId, unlocked, progress, CATEGORIES, categoryOf, COLLECT, collectionSets, completeCollections, coinsEarned, LEVEL_TITLES, SPECTRUM, TRUE_SPECTRUM, INFINITES, MASTERY, MASTERY_NEED };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RNGAchievements = api;
})(typeof window !== 'undefined' ? window : globalThis);
