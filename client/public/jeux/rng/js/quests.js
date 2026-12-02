/* RNG∞ — quêtes du jour et série de connexion.
 * Pur JS, chargeable dans le navigateur (window.RNGQuests) et dans Node (module.exports).
 * Chaque jour (UTC), 5 quêtes identiques pour tout le monde : tirages, XP, rareté, duel, casino (5 depuis le 2026-10-16).
 * Les finir toutes le même jour fait monter la série de quêtes (questStreak), avec un bonus « tout fini » qui grossit.
 * La progression se lit sur les compteurs du jour tenus par le serveur (q:<jour>:<id>) : rolls, xp, t:<rareté>,
 * duels (parties finies, bots compris), duelWins (victoires contre de vrais joueurs).
 */
(function (root) {
  'use strict';

  const TIERS = ['landwaste', 'garbage', 'trash', 'common', 'uncommon', 'rare', 'epic', 'anomaly', 'mythic', 'celestial', 'divine', 'godlike', 'infinite'];
  const num = v => Number(v) || 0;
  const atLeast = (c, tier) => TIERS.slice(TIERS.indexOf(tier)).reduce((x, t) => x + num(c[`t:${t}`]), 0);

  // group : une quête de chaque groupe par jour. value(c) = progression lue sur les compteurs du jour.
  const POOL = [
    { id: 'roll20', group: 'rolls', emoji: '🎲', text: 'Make 20 rolls', target: 20, reward: 30, value: c => num(c.rolls) },
    { id: 'roll40', group: 'rolls', emoji: '🎲', text: 'Make 40 rolls', target: 40, reward: 50, value: c => num(c.rolls) },
    { id: 'roll60', group: 'rolls', emoji: '🎲', text: 'Make 60 rolls', target: 60, reward: 70, value: c => num(c.rolls) },
    { id: 'xp100k', group: 'xp', emoji: '⚡', text: 'Earn 100,000 XP', target: 100000, reward: 40, value: c => num(c.xp) },
    { id: 'xp500k', group: 'xp', emoji: '⚡', text: 'Earn 500,000 XP', target: 500000, reward: 60, value: c => num(c.xp) },
    { id: 'xp1m', group: 'xp', emoji: '⚡', text: 'Earn 1,000,000 XP', target: 1000000, reward: 80, value: c => num(c.xp) },
    { id: 'unc8', group: 'rarity', emoji: '🟩', text: 'Roll 8 Uncommon or better', target: 8, reward: 30, value: c => atLeast(c, 'uncommon') },
    { id: 'rare3', group: 'rarity', emoji: '🟦', text: 'Roll 3 Rare or better', target: 3, reward: 45, value: c => atLeast(c, 'rare') },
    { id: 'epic1', group: 'rarity', emoji: '🟪', text: 'Roll an Epic or better', target: 1, reward: 60, value: c => atLeast(c, 'epic') },
    { id: 'duel1', group: 'duel', emoji: '⚔️', text: 'Finish a duel (bots count)', target: 1, reward: 30, value: c => num(c.duels) },
    { id: 'duel3', group: 'duel', emoji: '⚔️', text: 'Finish 3 duels (bots count)', target: 3, reward: 60, value: c => num(c.duels) },
    { id: 'win1', group: 'duel', emoji: '🏆', text: 'Win a duel against a player', target: 1, reward: 80, value: c => num(c.duelWins) },
    // Casino (compteurs du jour posés par api/_gamble.js) : le casino s'ouvre à 30 tirages.
    { id: 'cas5', group: 'casino', emoji: '🎰', text: 'Play 5 casino rounds', target: 5, reward: 25, value: c => num(c.casino) },
    { id: 'cas15', group: 'casino', emoji: '🎰', text: 'Play 15 casino rounds', target: 15, reward: 40, value: c => num(c.casino) },
    { id: 'bet500', group: 'casino', emoji: '🪙', text: 'Bet 500 coins in the casino', target: 500, reward: 40, value: c => num(c.casinoBet) },
  ];
  const byId = new Map(POOL.map(q => [q.id, q]));
  const GROUPS = ['rolls', 'xp', 'rarity', 'duel', 'casino'];

  // Petit hachage déterministe d'un texte (FNV-1a) : le même jour donne les mêmes quêtes partout.
  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  // Les 5 quêtes d'un jour "AAAA-MM-JJ". counters : les compteurs du jour d'un joueur ; une quête relancée y est notée
  // rr:<groupe> = la quête qui la remplace (toujours du même groupe), sinon c'est celle de tout le monde.
  // Casino coupé (idée de Westisdabest, 2026-11-24 : « if you turned the casino off in settings, don't give me the
  // 'Bet 500 coins in the casino' quest, I'm trying to quit ») : nocas = 1 dans les compteurs du jour, posé par le serveur
  // (api/quests.js, noCasinoDay) quand le casino est caché, verrouillé par le contrôle parental ou en pause. Le jour n'a
  // alors que 4 quêtes, sans celle du casino (rien ne la remplace : pas de quête en plus à finir).
  const noCasino = counters => !!counters && String(counters.nocas) === '1';
  function ofDay(day, counters) {
    return (noCasino(counters) ? GROUPS.filter(g => g !== 'casino') : GROUPS).map(g => {
      const list = POOL.filter(q => q.group === g), swap = counters && byId.get(counters[`rr:${g}`]);
      return swap && swap.group === g ? swap : list[hash(`${day}:${g}`) % list.length];
    });
  }
  // Relance de quête (idée de Mace_67, 2026-11-03 : « 3 rerolls every week bc some times the win duel against a player is
  // hard to accomplish ») : 3 relances par semaine ISO (compteur « rerolls » des compteurs de la semaine, qw:<semaine>:<id>).
  // Une relance remplace une quête du jour pas encore réclamée par une autre du même groupe, tirée au hasard par le serveur.
  // Le groupe garde son compteur du jour (tirages, XP, duels…) : la progression déjà faite compte pour la nouvelle quête.
  // Les récompenses suivent la difficulté du groupe : relancer ne rapporte pas plus, ça évite seulement une quête bloquante.
  const REROLLS_PER_WEEK = 3;
  const rerollsLeft = wcounters => Math.max(0, REROLLS_PER_WEEK - num(wcounters && wcounters.rerolls));
  // Les quêtes qui peuvent remplacer `quest` : les autres du groupe.
  const swapsFor = quest => POOL.filter(q => q.group === quest.group && q.id !== quest.id);
  const progress = (quest, counters) => Math.min(quest.target, quest.value(counters || {}));

  // Bonus quotidien : 20 pièces le 1er jour, +10 par jour de série, plafonné à 80 (7 jours et plus).
  const STREAK_CAP = 7;
  const dailyReward = streak => 20 + 10 * (Math.min(STREAK_CAP, Math.max(1, streak)) - 1);
  const dayBefore = day => new Date(Date.parse(`${day}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
  // Série après une réclamation faite `day`, sachant la dernière (`lastDay`) et la série d'alors.
  const nextStreak = (day, lastDay, streak) => (lastDay === dayBefore(day) ? num(streak) + 1 : 1);

  // Série de quêtes (idée d'un joueur, 2026-10-16) : un jour compte quand ses 5 quêtes sont réclamées. Bonus « tout fini » :
  // 50 pièces le 1er jour, +25 par jour de série, plafonné à 300 (11 jours et plus) ; en plus, 500 au 7e jour et 2 000 au 30e.
  const QUEST_STREAK_CAP = 11;
  // Série de quêtes validée à ALL_DONE_NEED quêtes sur 5 (revue du 2026-11-10) : une des 5 est toujours une quête du
  // casino, et un enfant ne doit pas être obligé de parier chaque jour pour garder sa série. La 5e reste réclamable.
  const ALL_DONE_NEED = 4;
  const allDoneReward = streak => 50 + 25 * (Math.min(QUEST_STREAK_CAP, Math.max(1, streak)) - 1) + (streak === 7 ? 500 : 0) + (streak === 30 ? 2000 : 0);

  // Niveaux (idée de PRISMA123, 2026-10-16) : le niveau monte avec l'XP à vie (stats.xpLife). Niveau L dès L² × 200 000 XP :
  // 1 vers 30 tirages, 10 vers 20 M d'XP, 20 vers 80 M. Chaque niveau donne 25 × L pièces ; tous les 5 niveaux une clé
  // de Starter Case, tous les 25 une clé de Premium Case (à la place). Pas de rattrapage : un joueur d'avant les niveaux
  // part de son niveau du jour (stats.lvlPaid posé à la première lecture).
  const LEVEL_XP = 200000;
  const levelOf = xp => Math.floor(Math.sqrt(Math.max(0, num(xp)) / LEVEL_XP));
  const xpForLevel = L => L * L * LEVEL_XP;
  // 10 × L pièces (25 × L le premier jour : trop généreux, environ 30 % de pièces en plus de celles des tirages).
  const levelReward = L => ({ coins: 10 * L, key: L % 25 === 0 ? 'premium' : L % 5 === 0 ? 'starter' : null });
  // Renaissance (idée de JUAN SEBASTIAN, 2026-10-27 et 2026-11-07 : « après 1 milliard d'XP, débloquer les renaissances,
  // 5 au plus »). Seulement pour le prestige (Sacha, 2026-11-07 : pas de vitesse ni de pièces, la chance et les gains ne
  // changent jamais) : une étoile ⭐ à côté du pseudo, des titres, rien d'autre. Rien n'est remis à zéro ni repris :
  // niveau, XP, pièces et récompenses de niveau restent ; seule la barre de la renaissance repart de 0.
  // REBIRTHS[n] = XP à gagner depuis la renaissance précédente (stats.rbAt = XP à vie au moment de la dernière) pour la
  // suivante. La première compte l'XP à vie depuis 0 ; les suivantes, seulement l'XP gagnée après (pas de rafale
  // d'étoiles d'un coup pour les plus gros joueurs : le but reste devant eux).
  const REBIRTHS = [1e9, 1.5e9, 2.5e9, 4e9, 6e9];
  const rebirthOf = st => {
    const count = Math.min(REBIRTHS.length, Math.max(0, Math.floor(num(st.rb)))), max = count >= REBIRTHS.length;
    const need = max ? 0 : REBIRTHS[count], gained = Math.max(0, num(st.xpLife) - (count ? num(st.rbAt) : 0));
    // at = XP à vie où la prochaine renaissance est prête (idée de SpaceMacaw, 2026-11-27 : « X XP since last rebirth »
    // embrouillait ; la route XP montre maintenant ce total et ce qu'il reste).
    return { count, max: REBIRTHS.length, need, gained: max ? 0 : Math.min(gained, need), ready: !max && gained >= need, at: max ? 0 : (count ? num(st.rbAt) : 0) + need };
  };
  // XP Road (Sacha, 2026-11-11, « The Ascent ») : la route des niveaux donne aussi des objets exclusifs, qu'on ne trouve
  // nulle part ailleurs (ni boutique, ni caisse, ni code, ni cadeau). Les pièces et les clés par niveau ne changent pas.
  // Chaque objet est ajouté dans js/shop.js avec road: <niveau> (ou rebirth: <n>) et price: 0 ; une entrée dont l'objet
  // n'existe pas encore (phase 2, branche pas encore fusionnée) est ignorée partout (roadItems / rebirthItems).
  // kind = genre du hash « owners » : skins, walls, buttons, sounds, emotes.
  const ROAD_ITEMS = [
    { at: 3, kind: 'emotes', id: 'letsgo' }, { at: 5, kind: 'buttons', id: 'signpost' }, { at: 10, kind: 'skins', id: 'milestone' },
    { at: 15, kind: 'sounds', id: 'gravel' }, { at: 20, kind: 'walls', id: 'nighthighway' }, { at: 30, kind: 'skins', id: 'compass' },
    // Phase 2 (Sacha, 2026-11-11 : « Oui, lance la phase 2 ») : comptés dès que l'objet existe dans js/shop.js.
    { at: 40, kind: 'emotes', id: 'summitflag' }, { at: 50, kind: 'skins', id: 'atlas' }, { at: 60, kind: 'buttons', id: 'altimeter' },
    { at: 75, kind: 'walls', id: 'aboveclouds' }, { at: 100, kind: 'skins', id: 'glacierpeak' }, { at: 125, kind: 'sounds', id: 'stratosphere' },
    { at: 150, kind: 'skins', id: 'auroraroad' }, { at: 200, kind: 'walls', id: 'starway' }, { at: 250, kind: 'skins', id: 'constellation' },
    { at: 300, kind: 'skins', id: 'endlessroad' },
  ];
  const REBIRTH_ITEMS = [
    { rb: 1, kind: 'walls', id: 'seconddawn' }, { rb: 2, kind: 'buttons', id: 'halo' }, { rb: 3, kind: 'skins', id: 'phoenix' },
    { rb: 4, kind: 'sounds', id: 'choir' }, { rb: 5, kind: 'skins', id: 'seraph' },
  ];
  // Seulement les objets qui existent dans la boutique (Shop = js/shop.js, passé par l'appelant : ce module n'en dépend pas)
  // et qui y sont bien marqués exclusifs : un objet en vente ne doit jamais devenir gratuit par erreur.
  const live = (Shop, list) => list.filter(r => Shop && Shop.exclusive(Shop.kindItem(r.kind, r.id)));
  const roadItems = Shop => live(Shop, ROAD_ITEMS).sort((a, b) => a.at - b.at);
  const rebirthItems = Shop => live(Shop, REBIRTH_ITEMS).sort((a, b) => a.rb - b.rb);
  // Listé sur la route ou les renaissances (même pas encore construit) : refusé à l'achat, en plus du marquage de js/shop.js.
  const isExclusive = (kind, id) => ROAD_ITEMS.some(r => r.kind === kind && r.id === id) || REBIRTH_ITEMS.some(r => r.kind === kind && r.id === id);
  // Rattrapage, une seule fois, pour les joueurs arrivés avec un niveau (stats.lvlPaid posé à leur niveau d'alors) :
  // les clés de ces niveaux (au plus 4 Starter et 1 Premium) et leurs pièces, plafonnées à 1 000.
  const CATCHUP = { coins: 1000, starter: 4, premium: 1 };
  const catchUp = upTo => {
    let coins = 0, starter = 0, premium = 0;
    for (let l = 1; l <= upTo; l++) { const r = levelReward(l); coins += r.coins; if (r.key === 'starter') starter++; if (r.key === 'premium') premium++; }
    return { coins: Math.min(CATCHUP.coins, coins), keys: [...Array(Math.min(CATCHUP.starter, starter)).fill('starter'), ...Array(Math.min(CATCHUP.premium, premium)).fill('premium')] };
  };

  // Quêtes de la semaine (idée de Tumored, 2026-10-27) : 3 par semaine ISO (reset le lundi 00:00 UTC), une par groupe,
  // les mêmes pour tous, lues sur les compteurs de la semaine (qw:<semaine>:<id>, tenus par le serveur : rolls, t:<rareté>
  // pour Epic et mieux, days = jours où les 5 quêtes du jour ont été finies). Tumored proposait ~2 500 pièces pour
  // « 5 Anomaly » : un Anomaly ou mieux sort 1 fois sur 20, soit ~100 tirages (15 min), plus que les pièces d'une journée
  // de tirages ; on reste donc entre 300 et 700 par quête. Une semaine rapporte 1 000 à 1 800 pièces (~1 350 en moyenne),
  // soit moins de 10 % de ce que gagne en tirages un joueur qui fait 500 tirages par jour (~4,7 pièces par tirage).
  const WEEK_POOL = [
    { id: 'w-roll400', group: 'rolls', emoji: '🎲', text: 'Make 400 rolls this week', target: 400, reward: 300, value: c => num(c.rolls) },
    { id: 'w-roll700', group: 'rolls', emoji: '🎲', text: 'Make 700 rolls this week', target: 700, reward: 450, value: c => num(c.rolls) },
    { id: 'w-roll1000', group: 'rolls', emoji: '🎲', text: 'Make 1,000 rolls this week', target: 1000, reward: 600, value: c => num(c.rolls) },
    { id: 'w-anom5', group: 'rarity', emoji: '🌋', text: 'Roll 5 Anomaly or better', target: 5, reward: 300, value: c => atLeast(c, 'anomaly') },
    { id: 'w-epic15', group: 'rarity', emoji: '🟪', text: 'Roll 15 Epic or better', target: 15, reward: 350, value: c => atLeast(c, 'epic') },
    { id: 'w-myth2', group: 'rarity', emoji: '🔮', text: 'Roll 2 Mythic or better', target: 2, reward: 500, value: c => atLeast(c, 'mythic') },
    // Un jour compte à ALL_DONE_NEED quêtes sur 5 depuis le 2026-11-10 : le texte disait encore « all » (Paulindustry, 2026-11-14).
    { id: 'w-days3', group: 'days', emoji: '📅', text: 'Finish 4 of your 5 daily quests on 3 days', target: 3, reward: 400, value: c => num(c.days) },
    { id: 'w-days4', group: 'days', emoji: '📅', text: 'Finish 4 of your 5 daily quests on 4 days', target: 4, reward: 550, value: c => num(c.days) },
    { id: 'w-days5', group: 'days', emoji: '📅', text: 'Finish 4 of your 5 daily quests on 5 days', target: 5, reward: 700, value: c => num(c.days) },
  ];
  const WEEK_GROUPS = ['rolls', 'rarity', 'days'];
  const ofWeek = week => WEEK_GROUPS.map(g => { const list = WEEK_POOL.filter(q => q.group === g); return list[hash(`${week}:week:${g}`) % list.length]; });

  // Coffre des quêtes (idée de Sean, 2026-10-27) : les jours où les 5 quêtes du jour ont été finies (stats.qdays, à vie,
  // jamais remis à zéro) ouvrent des coffres aux paliers, une fois chacun (stats.qchest = coffres déjà ouverts).
  // Un jour « tout fini » rapporte déjà ~250 pièces de quêtes + 50 à 300 de bonus ; les coffres ajoutent 20 250 pièces
  // sur 365 jours finis, soit ~55 par jour fini (environ +15 %), étalées pour récompenser la régularité.
  const CHESTS = [{ at: 4, coins: 250 }, { at: 10, coins: 500 }, { at: 25, coins: 1000 }, { at: 50, coins: 2000 }, { at: 100, coins: 3500 }, { at: 200, coins: 5000 }, { at: 365, coins: 8000 }];
  // Coffres prêts à ouvrir : ceux d'après les déjà ouverts dont le palier est atteint.
  const chestsReady = (days, opened) => CHESTS.slice(Math.max(0, num(opened))).filter(c => num(days) >= c.at);

  const api = { noCasino, ROAD_ITEMS, REBIRTH_ITEMS, roadItems, rebirthItems, isExclusive, ALL_DONE_NEED, REBIRTHS, rebirthOf, REROLLS_PER_WEEK, rerollsLeft, swapsFor, WEEK_POOL, ofWeek, CHESTS, chestsReady, POOL, byId, ofDay, progress, dailyReward, nextStreak, dayBefore, STREAK_CAP, allDoneReward, QUEST_STREAK_CAP, levelOf, xpForLevel, levelReward, LEVEL_XP, catchUp, CATCHUP };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RNGQuests = api;
})(typeof window !== 'undefined' ? window : globalThis);
