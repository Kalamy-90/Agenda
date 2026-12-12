/* RNG∞ — pièces et skins.
 * Pur JS, chargeable dans le navigateur (window.RNGShop) et dans Node (module.exports).
 * Les pièces se gagnent en tirant (selon la rareté du tirage) et en gagnant des duels ; elles se lisent sur les stats
 * tenues par le serveur (stats:<id>), moins ce qui a été dépensé (champ "spent"). Pas d'argent réel.
 */
(function (root) {
  'use strict';

  // Pièces par tirage selon la rareté de la carte (Trash rapporte un peu plus que Common : lot de consolation).
  const COINS = { landwaste: 300, garbage: 50, trash: 3, common: 1, uncommon: 2, rare: 5, epic: 10, anomaly: 25, mythic: 100, celestial: 300, divine: 1000, godlike: 2500, infinite: 5000 };
  // Mode difficile (Sacha, 2026-11-02) : d'abord « plus rare, mais qui rapporte plus » (raretés 10 fois plus rares, pièces
  // ~9 fois plus grosses, même moyenne que le mode normal) ; le soir même, raretés 50 fois plus rares avec ces mêmes pièces
  // (« plus dur pour de vrai ») : ~37 % des pièces du mode normal par tirage (tools/test-api.mjs le vérifie).
  // Compteurs à part dans les stats : h:t:<rareté>.
  const HARD_COINS = { landwaste: 300, garbage: 50, trash: 3, common: 1, uncommon: 15, rare: 45, epic: 90, anomaly: 225, mythic: 900, celestial: 2700, divine: 9000, godlike: 22500, infinite: 45000 };
  const DUEL_WIN_COINS = 25;
  // Pièces offertes une seule fois à un joueur qui associe son compte Google (il retrouve alors son joueur partout).
  const GOOGLE_BONUS = 150;

  // Apparence du nombre tiré (carte du résultat et cartes en duel). "classic" est offert.
  const SKINS = [
    { id: 'classic', name: 'Classic', emoji: '🔢', price: 0, desc: 'The original look' },
    { id: 'neon', name: 'Neon', emoji: '💡', price: 200, desc: 'Glowing tubes' },
    { id: 'lcd', name: 'LCD', emoji: '📟', price: 200, desc: 'Old pocket calculator' },
    { id: 'pixel', name: 'Pixel', emoji: '👾', price: 300, desc: '8-bit arcade' },
    { id: 'jersey', name: 'Jersey', emoji: '⚽', price: 500, desc: 'Soccer shirt number' },
    { id: 'slots', name: 'Slots', emoji: '🎰', price: 500, desc: 'Casino reels' },
    { id: 'scoreboard', name: 'Scoreboard', emoji: '🏟️', price: 500, desc: 'Stadium LED board' },
    { id: 'dice', name: 'Dice', emoji: '🎲', price: 600, desc: 'Digits on dice' },
    { id: 'chrome', name: 'Chrome', emoji: '🪞', price: 800, desc: 'Polished metal' },
    { id: 'gold', name: 'Gold', emoji: '🥇', price: 1000, desc: 'Solid gold' },
    { id: 'matrix', name: 'Matrix', emoji: '🟩', price: 1200, desc: 'Falling green code' },
    { id: 'fire', name: 'Fire', emoji: '🔥', price: 1500, desc: 'Burning digits' },
    { id: 'sky', name: 'Sky', emoji: '☁️', price: 1600, desc: 'Cloud digits; roll Anomaly or better and the sky takes its color', idea: 'Deadshot' }, // idée de Deadshot (2026-10-16)
    // Idée de Gunnar (2026-10-16, « heavenly ») : marbre et or, une auréole sur chaque chiffre.
    { id: 'heavenly', name: 'Heavenly', emoji: '😇', price: 2000, desc: 'White marble and gold leaf; every digit gets its halo', idea: 'MUSTARD' },
    { id: 'cards', name: 'Deck', emoji: '🃏', price: 1400, desc: 'Every digit is a card drawn from the deck', idea: 'GamblrGod' }, // idée de GamblrGod (2026-10-16)
    { id: 'galaxy', name: 'Galaxy', emoji: '🌌', price: 2500, desc: 'Written in the stars' },
    { id: 'rainbow', name: 'Rainbow', emoji: '🌈', price: 5000, desc: 'Every color at once' },
    // Ajoutés le 2026-09-28.
    { id: 'candy', name: 'Candy', emoji: '🍬', price: 400, desc: 'Glossy jelly sweets' },
    { id: 'ocean', name: 'Ocean', emoji: '🌊', price: 700, desc: 'Deep sea and bubbles' },
    { id: 'ice', name: 'Ice', emoji: '❄️', price: 900, desc: 'Frozen crystal' },
    { id: 'circuit', name: 'Circuit', emoji: '🔌', price: 1100, desc: 'Live circuit board' },
    { id: 'nixie', name: 'Nixie', emoji: '🔆', price: 1300, desc: 'Glowing vintage tubes' },
    { id: 'vaporwave', name: 'Vaporwave', emoji: '🌴', price: 1800, desc: 'Retro sunset grid' },
    { id: 'blocks', name: 'Blocks', emoji: '⛏️', price: 800, desc: 'Pixel grass blocks to mine' },
    { id: 'diamond', name: 'Diamond', emoji: '💎', price: 3500, desc: 'Cut gemstone' },
    // Skins premium (2026-10-07) : une signature animée complète autour de la carte, comme celle du créateur
    // (js/skinfx.js), leur propre feuille de style (css/premium.css). Hors caisses (trop chers pour leurs fourchettes).
    { id: 'sakura', name: 'Sakura', emoji: '🌸', price: 7500, desc: 'A blade, a branch in bloom, a rising moon', premium: true },
    { id: 'storm', name: 'Storm', emoji: '⚡', price: 10000, desc: 'Lightning strikes every digit', premium: true },
    // Sapphire (Sacha, 2026-11-13) : la version achetable du skin Owner que les joueurs demandaient, en saphir bleu et avec
    // une étoile au lieu de la couronne, pour qu'on ne la confonde pas avec la sienne. idea: 'Sacha' : il touche 5 % de
    // chaque achat, comme les joueurs dont l'idée est devenue un skin (payIdea, api/shop.js).
    { id: 'sapphire', name: 'Sapphire', emoji: '🔷', price: 10000, added: '2026-11-13', desc: 'Digits cut in sapphire on midnight-blue glass: a crystal grows beside your number for every digit, sapphire dust rises around it, and when it lands the gem opens in a fan of light and a star sapphire shines above it', premium: true, idea: 'Sacha' },
    { id: 'dragon', name: 'Dragon', emoji: '🐉', price: 12500, desc: 'A dragon circles your number and forges it', premium: true },
    // Idée de shadow2 Jr (2026-10-26) : légendaire, la Voie lactée tourne autour du nombre ; son cœur s'embrase dès Mythic.
    { id: 'milkyway', name: 'Milky Way', emoji: '🌌', price: 13500, desc: 'The Milky Way spins around your number, every digit ignites like a star, and Mythic rolls set the galaxy core ablaze', premium: true, idea: 'shadow2 Jr' },
    // Idée de kaz (2026-10-25) : légendaire, les chiffres se posent tour à tour en roche, glace, feu et vent, et la carte
    // prend la matière de l'élément en cours.
    { id: 'elemental', name: 'Elemental', emoji: '🌀', price: 14000, desc: 'Every digit lands as a new element, rock, ice, fire then wind, and the card turns into it', premium: true, idea: 'kaz' },
    { id: 'blackhole', name: 'Singularity', emoji: '🕳️', price: 15000, desc: 'Light bends around your number', premium: true },
    // Idée de Gray alt (2026-10-25) : un tribunal céleste, une balance, un pilier de lumière qui frappe chaque chiffre ;
    // le verdict final sur les grandes raretés. Legendary, entre Singularity et Infinity.
    { id: 'divine', name: 'Divine Judgment', emoji: '⚖️', price: 17500, desc: 'A heavenly tribunal weighs every digit, and a pillar of light strikes it into place; rare rolls get the final verdict', premium: true, idea: 'Gray alt' },    // Idée de JBearr12 (2026-10-26) : une planche de BD, une bulle POW!/BAM! par chiffre, KA-BOOM! et des cases qui
    // claquent sur les grandes raretés. Legendary. Identifiant comicbook : « comic » est déjà un bouton (BUTTONS).
    { id: 'comicbook', name: 'Comic Book', emoji: '💥', price: 13000, desc: 'Every digit lands with a POW! in a halftone comic panel, and rare rolls end in a KA-BOOM! with panels slamming around your number', premium: true, idea: 'JBearr12' },

    // Ajoutés le 2026-10-13 (suggestions de joueurs). Bakery : un skin de boutique comme les autres.
    { id: 'bakery', name: 'Bakery', emoji: '🥐', price: 1000, desc: 'Fresh bread and cookies' },
    // Halloween (idée de Deadshot, 2026-10-14) : en vente seulement jusqu'au 1er novembre (until), 666 pièces ; gardé
    // pour toujours par ceux qui l'ont acheté. Jamais dans une caisse.
    { id: 'pumpkin', name: "Jack-o'-Lantern", emoji: '🎃', price: 1031, desc: 'Digits carved in a pumpkin, lit by a flickering candle · until November 1', until: '2026-11-01T00:00:00Z', event: 'halloween' },
    { id: 'brew', name: "Witch's Brew", emoji: '🧪', price: 1313, desc: 'A bubbling green potion in a witch cauldron · until November 1', until: '2026-11-01T00:00:00Z', event: 'halloween' },
    { id: 'haunted', name: 'Haunted', emoji: '👻', price: 666, desc: 'A haunted house, ghostly digits, a graveyard full of ghosts · until November 1', until: '2026-11-01T00:00:00Z', event: 'halloween' },
    // Idée de Deadshot (2026-10-16) : des maisons du quartier, les portes s'ouvrent sur des bonbons en forme de chiffres ;
    // derrière les zéros de tête, la porte s'ouvre sur une maison vide.
    { id: 'trickortreat', name: 'Trick or Treat', emoji: '🍬', price: 1100, desc: 'Doors open on number-shaped candy; zeros are empty houses · until November 1', until: '2026-11-01T00:00:00Z', event: 'halloween', idea: 'Deadshot' },
    // Noël (idées de JBearr12 et Angelicide9, 2026-10-25) : Legendary limité, en vente jusqu'au 26 décembre (until).
    { id: 'christmas', name: 'Christmas Morning', emoji: '🎄', price: 2512, desc: 'Six presents shaken under the tree pop open to reveal your digits, between two trees and twinkling lights · until December 26', until: '2026-12-26T00:00:00Z', event: 'christmas', idea: 'JBearr12' },
    // Noël (événement de Noël, 2026-11-01) : une boule à neige, limitée comme Christmas Morning (jusqu'au 26 décembre,
    // jamais dans une caisse). Les chiffres sont figés dans l'eau sous le verre ; plus la rareté est haute, plus il y a
    // de paillettes dans la neige (js/skinfx.js).
    { id: 'snowglobe', name: 'Snow Globe', emoji: '🔮', price: 1225, idea: 'Gray alt', desc: 'Digits frozen in a glass snow globe: shake it to roll, watch the snow settle; rarer rolls stir up more glitter · until December 26', until: '2026-12-26T00:00:00Z', event: 'christmas' },
    // Noël (événement de Noël, 2026-11-01) : des biscuits en pain d'épices, glace royale pochée à la révélation ; limité,
    // jamais dans une caisse (until), gardé pour toujours par ceux qui l'ont acheté.
    { id: 'gingerbread', name: 'Gingerbread', emoji: '🍪', price: 1100, desc: 'Every digit is a gingerbread cookie: cutters press the dough while you roll, then the icing is piped on with a sparkle of sugar · until December 26', until: '2026-12-26T00:00:00Z', event: 'christmas' },
    // Noël (événement de Noël, 2026-11-01) : un pull de Noël tricoté, chiffres en laine crème ; limité jusqu'au 26 décembre.
    { id: 'sweater', name: 'Ugly Sweater', emoji: '🧶', price: 999, desc: 'Your digits get knitted row by row in cream wool on a festive red sweater with snowflakes, trees and a pom-pom; rare rolls get sequins and tinsel · until December 26', until: '2026-12-26T00:00:00Z', event: 'christmas' },
    // Noël (Winter Festival, 2026-11-12) : trois skins promis aux joueurs, limités comme les autres (jusqu'au 26 décembre,
    // jamais dans une caisse). Idée d'Arlo (2026-11-10) : le sapin s'allume plus selon la rareté, l'étoile dès Epic, et en
    // mode difficile la lune devient pleine dès Epic.
    { id: 'xmastree', name: 'Christmas Tree', emoji: '🎄', price: 1500, added: '2026-11-12', idea: 'Arlo', desc: 'Your digits are golden ornaments hanging on a big tree under the night sky: the better the roll, the more lights come on, the star lights up on Epic or better, and in Hard mode an Epic or better turns the moon full · until December 26', until: '2026-12-26T00:00:00Z', event: 'christmas' },
    // Idée de Jguz01 (2026-11-10) : un sucre d'orge, fond enneigé, chiffres rayés rouge et blanc.
    { id: 'candycane', name: 'Candy Cane', emoji: '🍬', price: 1224, added: '2026-11-12', idea: 'Jguz01', desc: 'Red and white striped candy digits on a snowy evening: each one hides under a spinning peppermint that swirls away to reveal it; great rolls rain peppermints and candy canes · until December 26', until: '2026-12-26T00:00:00Z', event: 'christmas' },
    // Idée d'Idkwhatnamemyself (2026-11-10) : un bonnet de Père Noël soulevé révèle chaque chiffre.
    { id: 'santahat', name: 'Santa Hats', emoji: '🎅', price: 1100, added: '2026-11-12', idea: 'Idkwhatnamemyself', desc: 'Every fluffy digit wears a Santa hat: it wiggles while you roll, then gets lifted off by its pom-pom and lands back on crooked; great rolls get golden fur and a shower of hats, bad ones slip over their eyes · until December 26', until: '2026-12-26T00:00:00Z', event: 'christmas' },
    // Nouvel An (idée de rnfinitg, 2026-11-11 : « un skin boule à facettes » ; Gray alt avait aussi imaginé une boule qui
    // envoie ses faisceaux autour du nombre et grandit avec la rareté) : limité, nouvel événement newyear, jusqu'au
    // 4 janvier 2027 0 h UTC, jamais dans une caisse. 2 027 pièces (l'année). Les chiffres sont des mosaïques de miroirs :
    // css/premium.css (.skin-discoball), js/skinfx.js (SCENES.discoball : la boule, les taches de lumière, la piste).
    { id: 'discoball', name: 'Disco Ball', emoji: '🪩', price: 2027, idea: 'rnfinitg', added: '2026-11-12', desc: 'A mirror ball spins over a glowing dance floor: light spots sweep across your mirror-tiled digits and every digit flashes as it lands; Epic+ rolls fire colored beams, Mythic+ rolls drop a giant ball with lasers and confetti, and bad rolls cut the power · until January 3', until: '2027-01-04T00:00:00Z', event: 'newyear' },
    // Thanksgiving (2026-11-26) : idée d'Idkwhatnamemyself (« une dinde qui se fait rôtir dans le nombre », 2026-11-01, à qui
    // revient la part de 5 %), avec R77 (les plumes, le look de dinde) et Kj13 (feuilles d'automne, limité jusqu'au soir de
    // Thanksgiving). Limité, jamais dans une caisse, jusqu'à la fin du 27 novembre heure du Pacifique (28 novembre 8 h UTC) :
    // le jeudi soir de Thanksgiving est passé partout aux États-Unis. 1 126 pièces (11/26).
    { id: 'turkey', name: 'Turkey Roast', emoji: '🦃', price: 1126, idea: 'Idkwhatnamemyself', desc: 'Your digits roast golden-brown in front of a turkey\'s fanned tail, with autumn leaves falling; rare rolls throw feathers everywhere · until November 27', until: '2026-11-28T08:00:00Z', event: 'thanksgiving' },
    // Hanoukka (idée de Jacksonw, 2026-11-09 ; fête de l'hiver, 2026-11-12) : une toupie par chiffre, qui tourne et
    // s'arrête sur son chiffre ; des pièces en chocolat (gelt) pleuvent dès Mythic. Respectueux : seules les quatre
    // lettres de la toupie (נ ג ה ש) apparaissent, aucun autre texte religieux. Limité jusqu'au lendemain de la fin de
    // Hanoukka 2026 (4–12 décembre), jamais dans une caisse. 1 204 pièces (le 4 décembre, premier soir).
    { id: 'dreidel', name: 'Dreidel', emoji: '🪙', price: 1204, idea: 'Jacksonw', added: '2026-11-12', desc: 'A dreidel spins for every digit and stops on it, on a table set for Hanukkah; Mythic rolls make gold chocolate coins rain like confetti · until December 13', until: '2026-12-14T00:00:00Z', event: 'hanukkah' },
    // Noël (idée de Kj13, 2026-11-06 ; fête de l'hiver, 2026-11-12) : une chaussette pend sur chaque chiffre, accrochée à
    // une corde dans l'atelier des lutins ; un lutin surgit d'en bas et la fait sauter pour révéler le chiffre. Tout
    // l'inverse de Christmas Morning (cadeaux sous le sapin, la nuit) et du fond Cozy Fireplace (cheminée en briques).
    // Charbon pour les mauvais tirages, bonbons puis étoiles d'or selon la rareté. 1 224 pièces (le soir du 24).
    // Noël (idée d'Arlo, 2026-11-17 : « un bonhomme de neige lance des boules de neige sur tes chiffres et fond au
    // dernier » ; première vague de skins de joueurs, 2026-11-22). Limité comme les autres skins de Noël (jusqu'au
    // 26 décembre, jamais dans une caisse). id « snowpal » : « snowman » est une émote de la Winter Road. 1 225 pièces (le 25/12).
    { id: 'snowpal', name: 'Snowman', emoji: '☃️', price: 1225, idea: 'Arlo', added: '2026-11-22', desc: 'A snowman throws a snowball at every digit and it splats to reveal your number in packed snow; great rolls start a snowball fight, Mythic rolls send his top hat flying, and bad rolls make him melt into a puddle · until December 26', until: '2026-12-26T00:00:00Z', event: 'christmas' },
    { id: 'stocking', name: 'Christmas Stocking', emoji: '🧦', price: 1224, idea: 'Kj13', added: '2026-11-12', desc: 'A stocking hangs over every digit in the elves\' workshop, and an elf jumps up to knock each one off; bad rolls get coal, rare rolls candy and gold stars · until December 26', until: '2026-12-26T00:00:00Z', event: 'christmas' },
    // Noël (idée de Spinning Illusion, 2026-12-10 : « the numbers jump out of coffee mugs as marshmallows ») : une tasse de
    // chocolat chaud par chiffre, chaque chiffre est une guimauve qui en jaillit. Limité comme les autres skins de Noël
    // (jusqu'au 26 décembre, jamais dans une caisse), pas dans la Winter Road. 1 210 pièces (ajouté le 10/12).
    { id: 'hotcocoa', name: 'Hot Cocoa', emoji: '☕', price: 1210, idea: 'Spinning Illusion', added: '2026-12-10', desc: 'Every digit is a marshmallow floating in a mug of hot cocoa: it bobs while you roll, then pops out and lands back on the foam; great rolls get whipped cream and sprinkles, Mythic rolls a candy cane · until December 26', until: '2026-12-26T00:00:00Z', event: 'christmas' },
    // Idée d'un joueur (2026-10-14) : un skin pas cher, que de la mayonnaise et des flacons qui en giclent.
    { id: 'mayo', name: 'Mayo', emoji: '🥫', price: 250, desc: 'Squeeze bottles, piped mayonnaise, splat' },
    // Idée de Gunnar (2026-10-16) : les cousins du Mayo.
    // Idée d'un joueur (2026-10-16) : un skin « sang », stylisé, rien de gore.
    { id: 'bloodlust', name: 'Bloodlust', emoji: '🩸', price: 1400, desc: 'Glossy dark red drops that drip and splash' },
    // Idée de JBearr12 (2026-10-17) : un revolver tire sur des bouteilles qui éclatent en chiffres.
    { id: 'western', name: 'Western', emoji: '🤠', price: 1500, desc: 'A revolver shoots the bottles off the fence, and each one bursts into a digit', idea: 'JBearr12' },
    // Idée de costoroll (2026-10-18) : des météorites tombent sur chaque chiffre, la dernière plus fort.
    { id: 'meteor', name: 'Meteor', emoji: '☄️', price: 2200, desc: 'Meteors crash onto every digit over a city at night; the last one hits hardest', idea: 'costoroll' },
    { id: 'dynamite', name: 'Dynamite', emoji: '🧨', price: 2500, desc: 'A crate of dynamite: every fuse burns down and each stick blows up to reveal its digit; Mythic rolls end in a mushroom cloud', idea: 'casmictechthing' }, // idée de casmictechthing et ichi (2026-10-24)
    // Idée de jjcoolcid1 (2026-10-25) : une étoile qui meurt, néon bleu et violet, des ondes de choc à chaque chiffre.
    { id: 'supernova', name: 'Supernova', emoji: '💥', price: 3600, desc: 'A star collapses behind neon blue and violet digits; every digit sends out a shockwave, and the reveal goes supernova', idea: 'jjcoolcid1' },
    { id: 'shinydiamond', name: 'Shiny Diamond', emoji: '💍', price: 3000, desc: 'Every digit is engraved in a brilliant-cut diamond on black velvet: the facets flicker as it turns and each stone locks in with a tink and a star glint', idea: 'finnnnn' }, // idée de finnnnn : un vrai diamant taille brillant par chiffre
    { id: 'ketchup', name: 'Ketchup', emoji: '🍅', price: 250, desc: 'Red squeeze bottles, piped ketchup, splat', idea: 'MUSTARD' },
    { id: 'mustard', name: 'Mustard', emoji: '🌭', price: 250, desc: 'Yellow squeeze bottles, piped mustard, splat', idea: 'MUSTARD' },
    // Idée d'un joueur (2026-10-14) : de la pierre volcanique noire dont les fissures laissent voir la lave (Fire, lui, ce sont des flammes).
    // Idée de JAKECisthebest (2026-10-20) : de la cire ASMR croquante, pressée et craquée ; boutons et sons assortis.
    { id: 'asmr', name: 'ASMR', emoji: '🧈', price: 3000, desc: 'Pastel crunchy wax, kneaded while it rolls, pressed and crunched on every digit', idea: 'JAKECisthebest' },
    // Idée d'Edward (2026-10-20) : une énergie maudite bleu-violet, aura qui crépite et sceaux. Dessin original.
    { id: 'cursed', name: 'Cursed Energy', emoji: '🌀', price: 6000, desc: 'Violet cursed energy flows around every digit, and a seal burns on each one', idea: 'Edward' },
    // Idée de DandoriNinja (2026-10-21) : guimauves pastel qui tombent, canons à confettis de guimauves arc-en-ciel.
    { id: 'marsh', name: 'Marshmallow', emoji: '🍡', price: 2400, desc: 'Puffy pastel marshmallows fall from the sky, and party poppers burst rainbow minis', idea: 'DandoriNinja' },
    // Idée de costoroll (2026-10-21) : six tubes à essai dans un portoir, les chiffres s'allument dans leur liquide, tintent et pétillent.
    { id: 'lab', name: 'Lab', emoji: '🧪', price: 3200, desc: 'Six test tubes of coloured liquid; every digit lights up in its tube with a glassy clink, then fizzes', idea: 'costoroll' },
    // Idée de JBearr12 (2026-10-21) : un vélo en wheelie traverse la carte, les chiffres apparaissent dans son sillage.
    { id: 'wheelie', name: 'Wheelie', emoji: '🚲', price: 1800, desc: 'A rider pulls a wheelie across the street, and every digit pops up in his wake', idea: 'JBearr12' },
    // Première vague de skins de joueurs (Sacha, 2026-11-22). Idée de Tyklar (2026-11-10 : « une moto de cross qui saute
    // plus haut selon le nombre »), avec KMC (2026-11-01 : la chute à la fin, sauf à partir de Mythic). Un cran au-dessus
    // de Wheelie (la rue) : css/style.css (.skin-dirtjump), js/skinfx.js (SCENES.dirtjump).
    { id: 'dirtjump', name: 'Dirt Jump', emoji: '🏍️', price: 1900, idea: 'Tyklar', with: ['KMC'], added: '2026-11-22', desc: 'Your digits are mud-splattered race plates on a dirt track at dusk: a rider jumps a ramp onto every digit and slams it into the dirt; the better the roll, the bigger the final air, with a whip on Epic, a backflip on Mythic and a golden double backflip on Divine, and bad rolls end in a wipeout' },
    // Idée de PongonLOLZFan (2026-10-21) : un donut 3D en polygones (low poly). Identifiant « polydonut » : « donut » est
    // l'ancien skin remplacé par Slots (ALIASES).
    { id: 'polydonut', name: 'Polygon Donut', emoji: '🍩', price: 2600, desc: 'A low-poly frosted donut spins behind faceted digits, and sprinkles bounce out on the reveal', idea: 'PongonLOLZFan' },
    // Idée de Matthew (2026-10-21) : des ondes sonores qui portent les chiffres, un « boum » à chaque chiffre.
    { id: 'sonic', name: 'Sonic Wave', emoji: '🔊', price: 2800, desc: 'Digits ride a glowing sound wave; every one lands with a shockwave, and the last one booms', idea: 'Matthew' },
    { id: 'money', name: 'Money', emoji: '💵', price: 1900, desc: 'A crisp 100 bill with gold-foil digits stamped one by one; coins rain down, and Mythic rolls make the gold melt', idea: 'JBearr12' }, // idée de JBearr12 et finnnnn (2026-10-25)
    // Idée de finnnnn (2026-10-26) : un hot-dog dont les chiffres passent du ketchup à la moutarde, un filet sur deux.
    { id: 'hotdog', name: 'Hot Dog', emoji: '🌭', price: 1700, desc: 'A grilled hot dog dressed digit by digit: every number is a drizzle that switches between ketchup and mustard', idea: 'finnnnn' },
    // Idée de shadow2 (2026-10-26) : des fûts radioactifs, de la gelée verte qui luit, le grésillement d'un compteur Geiger.
    { id: 'radioactive', name: 'Radioactive', emoji: '☢️', price: 2200, desc: 'Glowing green goo in a leaking hazard barrel: digits crackle like a Geiger counter and plop into place', idea: 'shadow2' },
    // Idée de R77 (2026-10-25) : une double hélice d'ADN qui tourne ; chaque chiffre est une paire de bases qui s'emboîte.
    { id: 'dna', name: 'DNA Helix', emoji: '🧬', price: 2400, desc: 'A glowing double helix twists behind the digits; every digit snaps in like a base pair', idea: 'R77' },
    // Idée de R77 (2026-10-25) : de la poussière de fée dorée qui fait apparaître chaque chiffre d'un coup de baguette.
    { id: 'fairydust', name: 'Fairy Dust', emoji: '🧚', price: 2000, desc: 'Sparkling fairy dust swirls into every digit with a tap of the wand; rare rolls rain gold', idea: 'R77' },
    { id: 'waterfall', name: 'Waterfall', emoji: '🏞️', price: 2300, desc: 'A waterfall in a green valley carries every digit down into the pool with a splash; rare rolls make a rainbow in the spray', idea: 'JBearr12' }, // idée de JBearr12 et jjcoolcid1 (2026-10-24)
    // Idée de JBearr12 (2026-10-21) : une soucoupe qui dépose les chiffres sur l'herbe.
    // Idée de costoroll (2026-10-21) : un store vénitien fermé devant chaque chiffre, qui s'ouvre sur un chiffre néon jaune ;
    // la fenêtre donne sur un jardin au soleil, qui se couche (et la lune se lève) dès Mythic.
    { id: 'blinds', name: 'Blinds', emoji: '🪟', price: 2900, desc: 'Venetian blinds snap open on neon-yellow digits in a sunny window; on a Mythic, the sun sets and the moon rises', idea: 'costoroll' },
    { id: 'ufo', name: 'UFO', emoji: '🛸', price: 3400, desc: 'A flying saucer beams every digit down onto the grass, then zips away', idea: 'JBearr12' },
    { id: 'blackjack', name: 'Blackjack', emoji: '🃏', price: 3250, desc: 'The dealer shuffles at the side of a felt table, deals every digit face down and flips it over; great rolls hit BLACKJACK', idea: 'kaz' }, // idée de kaz (2026-10-26)
    { id: 'rocket', name: 'Rocket', emoji: '🚀', price: 1200, desc: 'A rocket blasts off behind every digit and launches it into place; great rolls end in fireworks', idea: 'HSI' }, // idée de HSI (2026-10-26)
    { id: 'sushi', name: 'Sushi', emoji: '🍣', price: 1200, desc: 'Every digit is a sushi roll that spins, then plops onto the board with a splash of soy; on a Mythic a giant roll bursts into rice', idea: 'Gray alt' }, // idée de Gray alt (2026-10-26)
    { id: 'bowling', name: 'Bowling', emoji: '🎳', price: 2000, desc: 'Every digit is a pin on a polished lane: a ball rolls in and knocks it down, and good rolls end in a STRIKE', idea: 'JBearr12' }, // idée de JBearr12 (2026-10-25)
    { id: 'rocksmash', name: 'Rock Smash', emoji: '🪨', price: 1600, desc: 'A fist smashes every boulder open, and a glowing digit shines inside the cracked stone', idea: 'HSI' }, // idée de HSI (2026-10-25)
    { id: 'cracked', name: 'Cracked Screen', emoji: '📱', price: 1500, desc: 'A phone screen that glitches while it rolls; every digit hits the glass and cracks it a little more', idea: 'KMC' }, // idée de KMC (2026-10-25)
    { id: 'castle', name: 'Medieval Castle', emoji: '🏰', price: 2400, desc: 'Royal banners unfurl one by one on a stone castle wall lit by torches; rare rolls end in fireworks over the battlements', idea: 'BIGBOIJONER69' }, // idée de BIGBOIJONER69 (2026-10-25)
    { id: 'chocolate', name: 'Chocolate', emoji: '🍫', price: 1300, desc: 'A milk chocolate bar in gold foil: digits melt while it rolls, then every square snaps into shape; Mythic rolls drip with melted chocolate', idea: 'finnnnn' }, // idée de finnnnn (2026-10-25)
    // Idée de qwertyuiop (2026-11-01, déjà demandée en #168) : la tablette de Chocolate en chocolat blanc, moins chère.
    { id: 'whitechoc', name: 'White Chocolate', emoji: '🤍', price: 1000, desc: 'A white chocolate bar in pink and silver foil: digits melt while it rolls, then every square snaps into shape; Mythic rolls drip with berry sauce', idea: 'qwertyuiop' },
    { id: 'fish', name: 'Floppy Fish', emoji: '🐟', price: 2100, desc: 'A goofy fish flops out of the pond for every digit, and a giant fish leaps over the card on Mythic rolls', idea: 'AnnJoe' }, // idée d'AnnJoe (2026-10-25)
    { id: 'axeman', name: 'Axe Thrower', emoji: '🪓', price: 1900, desc: 'A stick man throws a spinning axe into every wooden target, and celebrates when the roll is good', idea: 'jjcoolcid1' }, // idée de jjcoolcid1 (2026-10-25)
    { id: 'math', name: 'Math', emoji: '➗', price: 1200, desc: 'Chalk digits are written on a blackboard while math symbols float around; great rolls end with Q.E.D.', idea: 'sennybex1' }, // idée de sennybex1 (2026-10-25)
    { id: 'greek', name: 'Greek', emoji: '🏛️', price: 2000, desc: 'Roman numerals spin on a marble column, then the real digit is chiselled into the stone', idea: 'kaz' }, // idée de kaz (2026-10-25)
    { id: 'burger', name: 'Burger', emoji: '🍔', price: 1700, desc: 'Every digit drops a topping on the bun, and the top bun slams down to finish the burger', idea: 'jaxoncool43' }, // idée de jaxoncool43 (2026-10-23)
    // Wood carving : idée de jjcoolcid1 et JBearr12 (2026-10-25) — une lame taille chaque chiffre en creux dans une planche de pin.
    { id: 'woodcarving', name: 'Wood Carving', emoji: '🪵', price: 2000, desc: 'A knife carves every digit into a pine plank and wood shavings fly; rare rolls get a coat of golden varnish', idea: 'jjcoolcid1' },
    // ==== Skins du 2026-10-27, lot A (idées de joueurs ; scènes dans js/skinfx.js) ====
    // Idée de 17black (2026-10-27) : des guirlandes de Noël qui clignotent puis s'allument pour révéler les chiffres.
    { id: 'fairylights', name: 'Fairy Lights', emoji: '✨', price: 1800, desc: 'A string of old-fashioned bulbs hangs over a frosty window: every bulb flickers on to light up its digit, and great rolls set the whole string chasing', idea: '17black' },
    // Idée de costoroll (2026-10-27) : six lutins derrière un tapis roulant de chutes de bois ; le chiffre apparaît au coup de marteau.
    { id: 'workshop', name: "Elves' Workshop", emoji: '🧝', price: 2400, desc: 'Six shadow elves stand behind a conveyor belt of wood scraps: each one smashes its hammer down and the digit appears with the hit', idea: 'costoroll' },
    // Idée de G8_floppa (2026-10-27) : tout est dans la neige et les chiffres en sortent.
    { id: 'snowreveal', name: 'Snow Reveal', emoji: '⛄', price: 1500, desc: 'Every digit is buried in fresh snow until the powder blows away, and Mythic rolls light up the northern lights', idea: 'G8_floppa' },
    // Idée d'IXOLAF2 (2026-10-27) : un chiffre par tombe ; sur un grand tirage, une main sort des tombes (gentil, pas gore).
    { id: 'graves', name: 'Graveyard', emoji: '🪦', price: 2100, desc: 'Every digit is carved on its own tombstone under a full moon; bats fly out, and on great rolls friendly green hands pop out of the graves', idea: 'IXOLAF2' },
    // Idée de 17black (2026-10-27) : un bateau passe et son sillage révèle les chiffres.
    { id: 'shipwake', name: 'Ship Wake', emoji: '🚢', price: 2200, desc: 'A little tugboat sails across the sea and every digit rises in the foam of its wake; great rolls bring dolphins and a whale', idea: '17black' },
    // Idée de 17black (2026-10-27) : du papier déchiré, et les chiffres dessous.
    { id: 'tornpaper', name: 'Torn Paper', emoji: '📜', price: 1200, desc: 'Brown paper covers every digit until it rips away to show a bold number on a yellow poster; great rolls tear the whole wrapping apart', idea: '17black' },
    // Idée de Jguz01 (2026-10-27 ; sur Discord, un bonhomme qui écrit les chiffres) : il passe en courant devant chaque chiffre.
    { id: 'stickman', name: 'Stickman', emoji: '🏃', price: 1600, desc: 'A doodled stick man sprints across a notebook page, and every digit gets written in marker as he runs past', idea: 'Jguz01' },
    { id: 'hellborn', name: 'HellBorn', emoji: '🌋', price: 4000, desc: 'Black volcanic stone with lava burning through the cracks' },
    // Skins du 2026-10-27, lot B : idées de joueurs acceptées par Sacha.
    { id: 'baseball', name: 'Baseball', emoji: '⚾', price: 1800, desc: 'Every digit is pitched in and lands with a thwack; a 0 turns into a baseball and a 1 into a bat, and Mythic rolls are a HOME RUN', idea: 'Kj13' }, // idée de Kj13 (finnnnn l'avait proposé aussi)
    { id: 'racecar', name: 'Race Car', emoji: '🏎️', price: 2400, desc: 'A race car drifts around your number and taps every digit into place; good rolls take a victory lap under the checkered flag', idea: 'whywhywaylon' }, // idée de whywhywaylon, dérive de logannn
    { id: 'domino', name: 'Domino', emoji: '🁫', price: 2200, desc: 'A velvet bag drops, dominoes tumble out and their dots turn into your digits; great rolls set off a domino chain', idea: 'kaz' }, // idée de kaz
    { id: 'lilypad', name: 'Lily Pads', emoji: '🐸', price: 1500, desc: 'Six lily pads on a pond and a frog that hops onto every digit as it appears; Mythic rolls end in a giant leap', idea: 'casmicgraything' }, // idée de casmicgraything
    { id: 'ripple', name: 'Ripple', emoji: '💧', price: 1200, desc: 'A water drop falls on every digit and sends ripples across the water; Mythic rolls make a wave', idea: 'casmicgraything' }, // idée de casmicgraything
    { id: 'bullettrain', name: 'Bullet Train', emoji: '🚄', price: 2500, desc: 'A bullet train speeds by under falling cherry petals and every digit pops up in its wake; Mythic rolls get Japanese compliments', idea: 'yukitsunodaiscool' }, // idée de yukitsunodaiscool
    { id: 'orbital', name: 'Orbital Cannon', emoji: '🛰️', price: 3800, desc: 'A satellite fires a beam on every digit, then a giant beam strikes your number in the color of its rarity', idea: 'LEVIATHAN' }, // idée de LEVIATHAN
    // ==== Skins du 2026-10-28 : idées de costoroll et casmicgraything (scènes dans js/skinfx.js) ====
    // Idée de costoroll (2026-10-28) : l'ombre de chaque chiffre dans une ampoule qui se fêle ; sur un Mythic, tout éclate.
    { id: 'lightbulb', name: 'Lightbulb', emoji: '💡', price: 1800, desc: 'Six glowing bulbs on a wooden desk: every bulb cracks open at the top to show its digit, and Mythic rolls make them all shatter at once', idea: 'costoroll' },
    // Idée de casmicgraything (2026-10-28, avec costoroll et casmictechthing) : une courbe de bourse derrière les chiffres,
    // qui s'effondre ou s'envole selon la rareté ; sur un Mythic, elle sort par le haut et il pleut de l'argent.
    { id: 'stonks', name: 'Stonks', emoji: '📈', price: 1600, desc: 'A live stock chart runs behind your digits: bad rolls crash in red, good rolls rally in green, and Mythic rolls shoot off the chart in a rain of coins and bills', idea: 'casmicgraything' },
    // Idée de casmicgraything (2026-10-28) : un échiquier du noir au blanc, des pièces qui jouent à chaque chiffre ; sur un
    // Mythic, deux dames s'entrechoquent et « Checkmate! ».
    { id: 'chess', name: 'Chess', emoji: '♞', price: 2200, desc: 'Ivory digits on a black-to-white chessboard: a chess piece makes its move every time a digit lands, and on Mythic rolls two queens collide for a Checkmate!', idea: 'casmicgraything' },
    // Idée de casmicgraything (2026-10-28) : six temps, un par chiffre, du pire au meilleur (orage, pluie, vent, nuages,
    // soleil, arc-en-ciel) ; sur un Mythic, tous les temps éclatent à la fois, la carte tremble, puis tout se calme.
    { id: 'weather', name: 'Weather', emoji: '🌦️', price: 2400, desc: 'Six windows of sky, from a thunderstorm to sunshine: each digit brings its weather, the last one a rainbow across the card, and Mythic rolls unleash every weather at once', idea: 'casmicgraything' },
    // ==== Skins du 2026-10-28, lot C (idées de joueurs acceptées par Sacha ; scènes dans js/skinfx.js) ====
    // Idée de casmictechthing (2026-10-28) : une bûche-cible de dojo, un shuriken ou un kunaï se plante à chaque chiffre,
    // et un kaomoji selon la rareté ; Nero avait proposé un bambou tranché au sabre (c'est lui qui découvre le chiffre).
    { id: 'ninja', name: 'Ninja', emoji: '🥷', price: 2200, desc: 'A blade slices the bamboo off every digit on a dojo log while shuriken and kunai thunk in, and a little ninja pulls a face that matches your rarity', idea: 'casmictechthing' },
    // Idée de R77 (2026-10-28) : un parchemin qui se déroule, des runes dorées qui se changent en chiffres sous une loupe ;
    // dès Mythic, les runes flamboient et un sceau de lumière frappe le parchemin.
    { id: 'alchemy', name: 'Scroll of Alchemy', emoji: '📜', price: 2400, desc: 'An old scroll unrolls and glowing golden runes turn into your digits under a moving magnifying glass; Mythic rolls make the runes flare and stamp a seal of light', idea: 'R77' },
    // Idée de Deadshot (2026-10-28) : une vitre sale, un laveur de carreaux de l'autre côté ; un coup de raclette par chiffre.
    { id: 'windowcleaner', name: 'Window Cleaner', emoji: '🧽', price: 1800, desc: 'A window cleaner works behind a grimy window: every squeegee stroke wipes a pane clean to show a gold-leaf digit, and Mythic rolls make the whole window sparkle', idea: 'Deadshot' },
    // Idée de HSI (2026-10-28, il proposait 1 200 pièces) : une fusée de feu d'artifice par chiffre, qui éclate en dessinant
    // le chiffre ; dès Mythic, le bouquet final. Différent de Rocket (une fusée-vaisseau porte chaque chiffre).
    { id: 'firework', name: 'Firework', emoji: '🎆', price: 1200, desc: 'A firework shell shoots up for every digit and bursts into its shape in the night sky; Mythic rolls end with the grand finale', idea: 'HSI' },
    // ==== Skins du 2026-10-28, lot C (idées de joueurs ; scènes dans js/skinfx.js) ====
    // Idée de JBearr12 (2026-10-28) : un mur de briques, chaque chiffre tagué à la bombe (brume, coulures) ; une couronne sur les grands tirages.
    { id: 'graffiti', name: 'Graffiti', emoji: '🎨', price: 2200, desc: 'A spray can tags every digit on a brick wall in fat bubble letters that drip; Mythic rolls end in a burst of colour and a crown tag', idea: 'JBearr12' },
    // Idée de JBearr12 (2026-10-28) : chaque chiffre plié dans une feuille de papier ; les plis s'envolent en grues de papier dès Mythic.
    { id: 'origami', name: 'Origami', emoji: '🕊️', price: 2000, desc: 'Every digit is a sheet of coloured paper that folds open with a crisp snap; Mythic rolls turn the folds into paper cranes that fly away', idea: 'JBearr12' },
    // Idée de sennybex1 (2026-10-28) : une fête des tacos ; chaque chiffre tombe comme une garniture. Il proposait une chance
    // sur 10 et un drapeau : vendu comme un skin normal (prix proche de ses 700 pièces), et aucun drapeau réel (règle du jeu).
    { id: 'taco', name: 'Taco', emoji: '🌮', price: 900, desc: 'A taco party: every digit drops into its own crunchy shell with salsa, cheese and lettuce bits; Mythic rolls make it rain tacos', idea: 'sennybex1' },
    // Idée de furcoat0 (2026-10-28) : une plage assortie au fond Windy Beach ; les vagues révèlent les chiffres écrits dans le sable.
    { id: 'beach', name: 'Beach', emoji: '🏖️', price: 1900, desc: 'A wave washes up the sand and pulls back to show every digit written in it while a little crab watches; Mythic rolls bring a big shimmering wave and a sunset', idea: 'furcoat0' },
    // Skins du 2026-10-28, lot D : idées de 17black et de Gray alt acceptées par Sacha.
    { id: 'fighter', name: 'Arcade Fighter', emoji: '🥊', price: 2400, desc: 'An 80s arcade fighting game: a pixel fighter kicks and punches every digit into place, and Mythic rolls end in a K.O.!', idea: '17black' }, // idée de 17black (2026-10-28)
    { id: 'battleship', name: 'Battleship', emoji: '⚓', price: 2800, desc: 'A battleship on a sea at dusk locks onto every digit and fires; each shell splash reveals a digit, and great rolls end in a huge blast and a smoke ring', idea: '17black' }, // idée de 17black (2026-10-28)
    { id: 'cone', name: 'Cone of Destiny', emoji: '🚧', price: 450, desc: 'A traffic cone spins in the air, then a ridiculously huge explosion… and when the smoke clears, it is just a cone. Mythic rolls give it a tiny crown', idea: 'Gray alt' }, // idée de Gray alt (2026-10-28, prix proposé : 450)
    { id: 'observer', name: 'The Observer', emoji: '👁️', price: 10000, desc: 'A giant cosmic eye opens in the sky, galaxies turn in its pupil and your digits appear in its gaze; Mythic rolls open it wide in a cosmic flare', premium: true, idea: 'Gray alt' }, // idée de Gray alt (2026-10-28, prix proposé : 10 000)
    // ==== Skins du 2026-11-01, lot B2 (idées de joueurs acceptées par Sacha ; scènes dans js/skinfx.js) ====
    // Idée de xenon (2026-11-01) : « Toaster font. the numbers are bread. » Chaque chiffre est une tranche de pain qui
    // jaillit d'un grille-pain chromé, le chiffre grillé dessus ; dès Mythic, les tranches sortent dorées.
    { id: 'toaster', name: 'Toaster', emoji: '🍞', price: 1300, desc: 'Every digit is a slice of bread that pops out of a chrome toaster with the number toasted in; Mythic rolls pop out golden toast', idea: 'xenon' },
    // Idée de Dylanrulez123 (2026-11-01) : un skin de billard. Chaque chiffre est une bille numérotée que la queue envoie
    // à sa place ; dès Mythic, un coup de maître en bandes touche toutes les billes.
    { id: 'billiards', name: 'Billiards', emoji: '🎱', price: 2000, desc: 'Every digit is a numbered pool ball: the cue strikes, the ball rolls in and clicks into place, and Mythic rolls end with a trick shot off every cushion', idea: 'Dylanrulez123' },
    // Idée de casmicgraything (2026-11-01) : un galion sur une mer qui roule ; un boulet de canon vise chaque chiffre (des
    // caisses de bois, jamais des gens) ; dès Mythic, le galion vide coule dans une pluie de pièces d'or. Pas Battleship :
    // un vieux voilier en plein jour, des caisses qui volent en éclats, de l'or.
    { id: 'pirate', name: 'Pirate', emoji: '🏴‍☠️', price: 2400, desc: 'A pirate galleon rocks on a rolling sea and its cannon blasts a floating crate open for every digit; on Mythic rolls the empty ship sinks in a rain of gold coins', idea: 'casmicgraything' },
    // Idée de tmanrex (2026-11-01) : « A T-rex skin, would be soo cool. » Un pied de T-Rex enfonce chaque chiffre de pierre
    // dans le sol (nuage de poussière) ; dès Mythic, il rugit et la carte tremble.
    { id: 'trex', name: 'T-Rex', emoji: '🦖', price: 2200, desc: 'A T-Rex stomps every stone digit into the ground in a puff of dust, and on Mythic rolls it lets out a roar that shakes the card', idea: 'tmanrex' },
    // Idée de sennybex1 (2026-11-01, il proposait 2 000 pièces) : un gâteau d'anniversaire, des chiffres en glaçage de
    // couleur et une bougie par chiffre ; dès Mythic, on souffle les bougies et les confettis volent.
    { id: 'cake', name: 'Birthday Cake', emoji: '🎂', price: 2000, desc: 'Every digit is piped in colourful icing on a layer cake and its candle lights up; on Mythic rolls the candles blow out in a burst of confetti', idea: 'sennybex1' },
    // Idée de jia jun (2026-11-01) : un stand de fête foraine. La version avec un pistolet a été refusée (pas d'armes) ;
    // il a proposé une balle à lancer : une balle renverse la pile de boîtes de conserve devant chaque chiffre.
    { id: 'carnival', name: 'Carnival', emoji: '🎪', price: 1800, desc: 'A carnival ball toss: a ball knocks down the stack of cans in front of every digit, and Mythic rolls light up the booth and win the big prize', idea: 'jia jun' },
    // ==== Skins du 2026-11-01, lot A (idées de joueurs acceptées par Sacha ; scènes dans js/skinfx.js) ====
    // Idée de Kj13 (2026-11-01) : du mini-golf, une balle puttée par chiffre ; fusionnée avec celle de Jguz01 (des
    // chiffres en balles de golf sur un green, un beau parcours derrière). Trou en un et drapeau qui claque dès Mythic.
    { id: 'golf', name: 'Mini Golf', emoji: '⛳', price: 2000, desc: 'Every digit is putted into its hole on a mini golf green, past a little windmill; Mythic rolls are a HOLE IN ONE with confetti and a waving flag', idea: 'Kj13' },
    // Idée de kingston (2026-11-01) : un terrain de foot ; un ballon frappé dans le filet pour chaque chiffre, GOAL! dès Mythic.
    { id: 'soccer', name: 'Soccer', emoji: '⚽', price: 1800, desc: 'Every digit is a shot that bulges the goal net; good rolls are a GOAL! and Mythic rolls bring the confetti', idea: 'kingston' },
    // Idée de jjcoolcid1 (2026-11-01) : un ballon de basket rentre dans le panier à chaque chiffre ; dunk dès Mythic.
    { id: 'basketball', name: 'Basketball', emoji: '🏀', price: 1800, desc: 'A ball swishes through the hoop for every digit on a hardwood court; Mythic rolls are a SLAM DUNK that shakes the rim', idea: 'jjcoolcid1' },
    // Idée de dylanbuckleyisjewish (2026-11-01) : un skin animaux / safari ; une jeep, des animaux qui sortent des herbes, un lion qui rugit.
    { id: 'safari', name: 'Safari', emoji: '🦒', price: 2200, desc: 'Animal-print digits hide in the savanna grass: a giraffe, an elephant or a zebra peeks out for each one, a jeep drives by, and Mythic rolls make the lion ROAR', idea: 'dylanbuckleyisjewish' },
    // Idée de number 1 (2026-11-01, il proposait 3 000 pièces) : une grotte sombre, une lampe qui vacille, une pioche
    // rouillée qui fait sauter un bloc de minerai de chaque chiffre ; le chiffre prend ce minerai. L'éclat final dépend de
    // la rareté (du charbon sur un Common au diamant dès Mythic). Pas de textures en blocs (règle des marques).
    { id: 'mining', name: 'Mining', emoji: '⛏️', price: 3000, desc: 'A rusty pickaxe chips the ore off every digit in a dark cave under one flickering lamp; each digit turns into the ore it was hiding, and the final blast goes from coal to diamonds with your rarity', idea: 'number 1' },
    // Idée de baby boy (2026-11-01, autre compte : Daddy finger) : un pack chat ; un chat sort chaque chiffre d'une pelote
    // de laine. Le pack de sons Meow va avec (SOUNDS) ; il le voulait à 15 000 pièces, vendu au prix normal des packs.
    { id: 'cat', name: 'Cat', emoji: '🐱', price: 1800, desc: 'A cat bats every digit out of a ball of yarn on a cosy cushion; Mythic rolls end with a happy MEOW and a shower of hearts', idea: 'baby boy' },
    // ==== Skins du 2026-11-05, lot 1 (idées de joueurs planifiées par Sacha ; scènes dans js/skinfx.js) ====
    // Promis à 0casmictechthing (2026-10-30) : « Overture background is a piano and as the numbers reveal musical symbols
    // pop up mythic+ hits minor/major chords Infinite is Am7 chord ». Fusionné avec la portée de casmicgraything
    // (2026-11-05) et le juke-box de 17black (2026-10-27, des notes qui passent). Chaque chiffre joue sa note au piano
    // (js/sound.js), la rareté joue un accord.
    { id: 'overture', name: 'Overture', emoji: '🎹', price: 2400, desc: 'Gold-leaf digits on a grand piano: every digit plays its own note and a music note floats off the staff; great rolls end on a full chord, and Infinite on A minor 7', idea: '0casmictechthing' },
    // Idée de casmicgraything (2026-11-05, la première : du fromage fondu partout) et version détaillée de casmictechthing
    // (le même jour : des blocs qui tombent du ciel et s'empilent, une meule différente selon la rareté, tout fond dès Mythic).
    { id: 'cheese', name: 'Cheese', emoji: '🧀', price: 1500, desc: 'Every digit is a block of Swiss cheese that drops onto the board and squishes; a different cheese crowns each rarity, and Mythic rolls melt and flood the card', idea: 'casmicgraything' },
    // Idée de casmicgraything (2026-11-03) : un chantier de fouilles, chaque chiffre est un os qu'on déterre ; dès Mythic les
    // os s'animent. Même idée d'Alt le même jour (des chiffres qu'on déterre). Identifiant « dig ».
    { id: 'dig', name: 'Archaeology', emoji: '🦴', price: 2000, desc: 'Every digit is a fossil bone dug out of the layers of a dig site with a brush; on Mythic rolls the bones come alive and a raptor skeleton runs by', idea: 'casmicgraything' },
    // Idée de qwertyuiop (2026-11-01) : « a legendary angel and demon skin where the angel skin costs 7,777 and the demon skin
    // costs 6,666 » ; Demon est aussi l'ange déchu de Roanono (2026-11-03, « lumière sombre »). Legendary (premium).
    { id: 'angel', name: 'Angel', emoji: '🪽', price: 7777, desc: 'Digits of pure light, each under its own golden halo; great rolls spread a pair of feathered wings, and Divine rolls bring three', premium: true, idea: 'qwertyuiop' },
    { id: 'demon', name: 'Demon', emoji: '😈', price: 6666, desc: 'A fallen angel: digits branded in red on cracked obsidian under broken halos; great rolls unfold torn black wings over a burning circle of runes', premium: true, idea: 'qwertyuiop' },
    // ==== Skins du 2026-11-05, lot 2 (idées de joueurs planifiées par Sacha ; scènes dans js/skinfx.js) ====
    // Idée de finnnnn (2026-10-21) : un océan profond ; fusionnée avec Deadshot (2026-11-02 : poissons, requins, tortues,
    // calmars, algues, une ancre une fois sur 50), YeeHao2 (2026-10-27 : une baleine) et LEVIATHAN (2026-10-29 : un
    // léviathan qui domine le nombre). Le skin Ocean (700 pièces) reste tel quel.
    { id: 'deepsea', name: 'Deep Sea', emoji: '🐋', price: 2600, desc: 'Glowing digits in the dark abyss while fish, turtles and squid swim by; great rolls bring a shark, Mythic rolls a whale, Divine rolls the leviathan, and once in a while an anchor drifts down', idea: 'finnnnn', with: ['Deadshot', 'YeeHao2', 'LEVIATHAN'] },
    // Idée de finnnnn (2026-11-05) : chaque chiffre est une bulle qui éclate pour laisser place au suivant ; dès Mythic, un
    // pistolet à bulles en lance partout.
    { id: 'bubble', name: 'Bubble', emoji: '🫧', price: 1400, desc: 'Every digit floats in a soap bubble that pops into the next one; Mythic rolls fire a bubble gun everywhere', idea: 'finnnnn' },
    // Idée de kaz (2026-10-31, Legendary) : noir et blanc, les couleurs s'inversent à chaque chiffre, des chiffres chinois
    // dans la brume pendant le tirage, des cercles du yin et du yang au fond ; même idée de JBearr12 (2026-11-01).
    { id: 'yinyang', name: 'Yin and Yang', emoji: '☯️', price: 6000, desc: 'Black and white that swap with every digit; Chinese numerals roll in the mist, and great rolls bring a black and a white koi circling your number', premium: true, idea: 'kaz' },
    // Promis à jia jun (2026-10-23) : « Frutiger aero skin ». Le style générique des bureaux des années 2000 (ciel, herbe,
    // verre brillant, bulles), sans aucun logo.
    { id: 'aero', name: 'Frutiger Aero', emoji: '🌐', price: 2200, desc: 'Glossy blue glass over a green hill: gel digits pop like drops, bubbles float up, and Mythic rolls bring ribbons of light and glowing butterflies', idea: 'jia jun' },
    // ==== Skins du 2026-11-05, lot 3 (idées de joueurs planifiées par Sacha ; scènes dans js/skinfx.js) ====
    // Promis à Mace_67 (2026-10-29) : les chiffres s'allument un à un dans le noir, puis le cadre s'allume quand le nombre
    // est complet (il prend la couleur de la rareté quand elle sort).
    { id: 'blackout', name: 'Blackout', emoji: '💡', price: 1700, desc: 'Pitch black: every digit flickers on like a light in the dark, then the border lights up in your rarity color; a bad roll cuts the power', idea: 'Mace_67' },
    // Promis à Idkwhatnamemyself (2026-10-31) : « a skin where ur button and roll skin matches … whatever rarity u got from
    // ur last ». Un cristal (et son bouton) à la couleur de la rareté du dernier tirage (html[data-last-tier], js/app.js).
    { id: 'prism', name: 'Prism', emoji: '💠', price: 2600, desc: 'A cut crystal in the color of your last roll\'s rarity, button included; every digit splits the light into a rainbow, and the crystal turns to your new rarity when it lands', idea: 'Idkwhatnamemyself' },
    // Idée de finnnnn (2026-10-21) : « make a painting skin with the rainbow colors ». De la peinture à l'huile sur une
    // toile, un chiffre par couleur de l'arc-en-ciel (Graffiti, lui, est une bombe sur un mur).
    { id: 'paint', name: 'Rainbow Paint', emoji: '🎨', price: 1800, desc: 'Thick oil paint on a canvas, one rainbow color per digit, each brushed on with a stroke; great rolls paint a rainbow over the card', idea: 'finnnnn' },
    // Idée de finnnnn (2026-10-21) : « make a grass skin for all the no lifes ». Des chiffres tondus dans une pelouse.
    { id: 'grass', name: 'Touch Grass', emoji: '🌱', price: 1500, desc: 'Digits mowed into a fresh striped lawn; clippings fly, daisies pop up on good rolls, and Mythic rolls bring butterflies and a little lawn mower. Go outside after', idea: 'finnnnn' },
    // ==== Skins du 2026-11-05, lot 4 (idées de joueurs planifiées par Sacha ; scènes dans js/skinfx.js) ====
    // Idée de finnnnn (2026-10-22) : « make an obsidian skin or something really strong ». Du verre volcanique taillé.
    { id: 'obsidian', name: 'Obsidian', emoji: '🖤', price: 2200, desc: 'Polished volcanic glass: every digit is knapped out of the black stone with a sharp crack, and Mythic rolls split it with violet energy', idea: 'finnnnn' },
    // Idée de R77 (2026-10-22) : une écurie, de la paille partout, le rouge et le brun d'une grange.
    { id: 'stable', name: 'Horse Stable', emoji: '🐴', price: 1900, desc: 'A red barn door with hay everywhere: every digit lands with a clop and a horseshoe, horses poke their heads over the door on good rolls, and Mythic rolls bring a gallop', idea: 'R77' },
    // Idée de jjcoolcid1 (2026-10-22) : des billes lancées contre des caisses ou des tonneaux qui éclatent et montrent le
    // chiffre (sa propre version, sans oiseaux : la règle des marques).
    { id: 'crates', name: 'Crate Smash', emoji: '📦', price: 1800, desc: 'Every digit hides in a wooden crate or barrel until a thrown ball smashes it open; Mythic rolls bring a barrage of colored balls', idea: 'jjcoolcid1' },
    // Idée de yukitsunodaiscool (2026-10-22) : une grue lâche des briques sur les chiffres ; dès Mythic, une démolition.
    { id: 'crane', name: 'Construction', emoji: '🏗️', price: 2000, desc: 'A crane drops every brick digit onto the site in a cloud of dust; Mythic rolls end in a big demolition', idea: 'yukitsunodaiscool' },
    // ==== Skins du 2026-11-05, lot 5 (idées de joueurs planifiées par Sacha ; scènes dans js/skinfx.js) ====
    // Idée de KMC (2026-10-22) : « a carnival robotic horse that goes across the numbers as you roll ». Un manège.
    { id: 'carousel', name: 'Carousel', emoji: '🎠', price: 1900, desc: 'A fairground carousel: gilded digits bob like horses on their poles, a carousel horse rides across the top, and Mythic rolls set the whole ride spinning', idea: 'KMC' },
    // Idée de Dylanrulez123 (2026-10-23) : « a void reaper ». Une silhouette encapuchonnée du vide, sans faux (pas d'armes).
    { id: 'reaper', name: 'Void Reaper', emoji: '💀', price: 2600, desc: 'A hooded shadow of the void watches your roll: every digit is a soul it sends down, and Mythic rolls spread its cloak while souls circle your number', idea: 'Dylanrulez123' },
    // Idée de leo (2026-10-24) : « also cyber punk ». Néon, pluie et glitch.
    { id: 'cyber', name: 'Cyberpunk', emoji: '🌃', price: 2200, desc: 'Glitching neon digits in a rainy city; every digit snaps in through a glitch, and great rolls light up the skyline and the neon signs', idea: 'leo' },
    // Idées de casmicgraything (2026-10-24 : un projecteur par chiffre, les lumières qui s'affolent dès Mythic ; 2026-10-29 :
    // une scène, un rideau rouge, un grand projecteur final, des fleurs sur Mythic, des choux et un « BOO » sur un raté).
    { id: 'stage', name: 'Stage', emoji: '🎭', price: 2400, desc: 'The curtain opens and a spotlight lands on every digit, then on the whole number; Mythic rolls bring golden light and roses, and bad rolls get cabbages and a BOO', idea: 'casmicgraything' },
    // ==== Skins du 2026-11-05, lot 6 (idées de joueurs planifiées par Sacha ; scènes dans js/skinfx.js) ====
    // Idée de finnnnn (2026-10-24) : des notes autocollantes qui se plaquent sur chaque chiffre.
    { id: 'sticky', name: 'Sticky Notes', emoji: '🗒️', price: 1200, desc: 'Every digit is scribbled on a sticky note that slaps onto a cork board and gets pinned; great rolls cover the wall in notes', idea: 'finnnnn' },
    // Idée de finnnnn (2026-10-25) : une pièce souvenir aplatie, ovale, avec un animal.
    { id: 'souvenir', name: 'Souvenir Coin', emoji: '🪙', price: 1500, desc: 'A pressed souvenir penny: every digit is stamped into the copper oval by the crank press, and a golden dolphin jumps on Mythic rolls', idea: 'finnnnn' },
    // Idée de Gray alt (2026-10-26, il proposait 7 000 pièces) : un canard en caoutchouc doré dans un trou noir miniature ;
    // l'espace se courbe et, à la fin, le canard fait coin-coin et la réalité bugue. Legendary.
    { id: 'ducksing', name: 'Duck Singularity', emoji: '🦆', price: 7000, desc: 'A golden rubber duck orbits a tiny black hole that bends your digits; when the number lands the duck quacks and reality glitches', premium: true, idea: 'Gray alt' },
    // Idée de finnnnn (2026-10-26) : chaque anneau du mille-pattes rampe jusqu'à son chiffre.
    { id: 'centipede', name: 'Centipede', emoji: '🐛', price: 1600, desc: 'Every digit is a body segment that crawls into place while the centipede\'s head leads the way; on Mythic rolls a giant one wraps around the card', idea: 'finnnnn' },
    // ==== Skins du 2026-11-05, lot 7 (idées de joueurs planifiées par Sacha ; scènes dans js/skinfx.js) ====
    // Idée d'IXOLAF2 (2026-10-26) : un crayon couché, les chiffres gravés dessus.
    { id: 'pencil', name: 'Pencil', emoji: '✏️', price: 1200, desc: 'A yellow pencil lying sideways with every digit stamped in gold foil; shavings fly from the sharpener, and great rolls get scribbled around', idea: 'IXOLAF2' },
    // Idées de DandoriNinja (2026-10-27) : « Pomeranian Overload », 19 poméraniens nains, un frisbee par chiffre, ils
    // sautent de joie à la fin, avec des os et des balles de tennis.
    { id: 'pom', name: 'Pomeranians', emoji: '🐶', price: 2000, desc: 'Nineteen teacup Pomeranians chase a frisbee to every digit, then all jump for joy among bones and tennis balls', idea: 'DandoriNinja' },
    // Idée de finnnnn (2026-10-27) : des chiffres rouges et un nuage d'électrons.
    { id: 'atom', name: 'Atom', emoji: '⚛️', price: 2000, desc: 'Every digit is a red nucleus with electrons orbiting it; great rolls wrap the card in a giant atom and Mythic rolls start a chain reaction', idea: 'finnnnn' },
    // Idée de mark (2026-10-27) : une sorcière lance une potion sur chaque chiffre. Il la voulait limitée pour Halloween,
    // passé : skin normal. Witch's Brew (le chaudron) est un autre skin.
    { id: 'witch', name: 'Witch', emoji: '🧙', price: 1800, desc: 'A witch on her broom throws a potion at every digit and it appears in a puff of purple smoke; Mythic rolls swirl green magic around the card', idea: 'mark' },
    // ==== Skins du 2026-11-05, lot 8 (idées de joueurs planifiées par Sacha ; scènes dans js/skinfx.js) ====
    // Idée de Jguz01 (2026-10-27) : la police et la couleur d'un téléviseur noir et blanc.
    { id: 'tv', name: 'Black & White TV', emoji: '📺', price: 1300, desc: 'An old black and white TV: snow, a rolling picture and glowing phosphor digits; great rolls go ON AIR', idea: 'Jguz01' },
    // Idée de sennybex1 (2026-10-30, il proposait 1 800 pièces) : un damier rouge et noir comme Chess.
    { id: 'checkers', name: 'Checkers', emoji: '⛀', price: 1800, desc: 'Every digit is a red or black checker that jumps into place and captures a piece; Mythic rolls crown them all: KING ME!', idea: 'sennybex1' },
    // Idée de G8_floppa (2026-10-28) : « a skin that says (my IQ) and then it shows the number ».
    { id: 'iq', name: 'My IQ', emoji: '🧠', price: 1000, desc: 'Your number, written on a test sheet as MY IQ: the red pen circles it and grades it, and Mythic rolls get the GENIUS stamp', idea: 'G8_floppa' },
    // Idée de Dylanrulez123 (2026-10-28) : un skin cornichon assorti au bouton Pickle. Identifiant « dill » : « pickle »
    // est déjà l'identifiant du bouton (un skin et un bouton ne partagent jamais un identifiant).
    { id: 'dill', name: 'Pickle', emoji: '🥒', price: 1200, desc: 'A bumpy pickle that matches the Pickle button: every digit squishes in with a splash of brine, and Mythic rolls are a BIG DILL', idea: 'Dylanrulez123' },
    // lot 9 du 2026-11-05 (idées de joueurs planifiées)
    { id: 'menagerie', name: 'Menagerie', emoji: '🐇', price: 1600, desc: 'A little map where animals wander around your number; the longer you play, the more of them come, and every digit brings a new one', idea: 'kingston' },
    { id: 'cafe', name: 'Café', emoji: '☕', price: 1500, desc: 'A cup of espresso: a pitcher pours coffee to reveal every digit in milk foam, and Mythic rolls draw a rosetta', idea: '0casmictechthing' },
    { id: 'sentinel', name: 'Robot Sentinel', emoji: '🤖', price: 2400, desc: 'A little robot on Mars traces every digit with its green scanner beam; on Mythic rolls it spins for joy and starts a light show', idea: 'costoroll' },
    { id: 'jigsaw', name: 'Jigsaw', emoji: '🧩', price: 900, desc: 'Every digit is a puzzle piece that snaps into place with a click; great rolls scatter puzzle pieces everywhere', idea: 'number 1' },
    // lot 10 du 2026-11-05 (idées de joueurs planifiées)
    { id: 'lunar', name: 'Night Market', emoji: '🏮', price: 1777, desc: 'A Lunar New Year night market: a red lantern floats up for every digit, steam rises from the stalls, and great rolls fill the sky with lanterns and red envelopes', idea: 'number 1' },
    { id: 'cinema', name: 'Old Cinema', emoji: '🎞️', price: 2000, desc: 'A silent movie on a big black and white screen: the film glitches to reveal every digit, and great rolls blow the projector apart into gears, springs and wires', idea: 'number 1' },
    { id: 'plane', name: 'Plane', emoji: '✈️', price: 1400, desc: 'A little plane flies through a cloud for every digit; Mythic rolls get a loop-the-loop with colored smoke', idea: 'casmicgraything' },
    { id: 'warp', name: 'Lightspeed', emoji: '🚀', price: 2400, desc: 'Every digit takes you faster through space; then you slow down by an alien planet full of UFOs, and Mythic rolls bring you HOME to Earth', idea: 'casmicgraything' },
    // lot 11 du 2026-11-05 (idées de joueurs planifiées)
    { id: 'zodiac', name: 'Zodiac', emoji: '♈', price: 2200, desc: 'Every digit raises two zodiac signs in the colors of their elements, all twelve by the end; Mythic rolls spin a glowing horoscope wheel', idea: 'casmicgraything' },
    { id: 'chronos', name: 'Chronos', emoji: '🕰️', price: 2600, desc: 'Clocks orbit a cosmic galaxy and every digit sits on a spinning dial; then a great eye of numerals opens behind your number, and Mythic rolls turn back time', idea: 'casmicgraything' },
    { id: 'sweeper', name: 'Tile Sweeper', emoji: '🚩', price: 1300, desc: 'A retro tile board: every digit is a tile that clicks open while the little face watches; Mythic rolls clear the whole board', idea: 'costoroll' },
    { id: 'mimic', name: 'Mimic', emoji: '🪙', price: 2000, desc: 'Six treasure chests rattle on a pirate deck at dusk and open on gold digits; the last one has teeth, and on Mythic rolls they are all mimics', idea: 'costoroll' },
    // lot 12 du 2026-11-05 (idées de joueurs planifiées)
    { id: 'egg', name: 'Fried Egg', emoji: '🍳', price: 900, desc: 'Every digit is an egg that cracks into a sizzling pan and lands in the yolk; then the pan explodes into golden sparks', idea: 'Gray alt' },
    { id: 'gridiron', name: 'Gridiron', emoji: '🏈', price: 1800, desc: 'A football field with its yard lines: a ball spirals onto every digit, and Mythic rolls score a TOUCHDOWN in red, white and blue confetti', idea: 'casmicgraything' },
    { id: 'earth', name: 'Earth', emoji: '🌍', price: 2400, desc: 'The Earth spins behind your number while satellites orbit and rockets fly by; Mythic rolls launch every rocket at once', idea: 'casmicgraything' },
    { id: 'amethyst', name: 'Amethyst', emoji: '💎', price: 2200, desc: 'Your digits shine through a purple crystal; when the roll ends, the stone glows in the color of its rarity and cracks', idea: 'JAKECisthebest' },
    // lot 13 du 2026-11-05 (idées de joueurs planifiées, les dernières)
    { id: 'balloon', name: 'Water Balloon', emoji: '🎈', price: 1200, desc: 'Every digit is a water balloon that bursts on the fence and the water forms your number; Mythic rolls start a water fight under a rainbow', idea: 'Niall' },
    { id: 'cube', name: 'Puzzle Cube', emoji: '🟥', price: 1500, desc: 'Every digit is a colored sticker that turns into place while a little puzzle cube twists beside the card; Mythic rolls solve it', idea: 'Matthew' },
    // Compass (Sacha, 2026-11-11) : récompense exclusive de la route d'XP au niveau 30 (thème « The Ascent », étape de
    // l'explorateur). Jamais vendu (road : le niveau qui le donne ; price 0 ne sert qu'au rangement). Une boussole de laiton
    // sous chaque chiffre : css/style.css (.skin-compass) et js/skinfx.js (SCENES.compass, les aiguilles à ressort).
    { id: 'compass', name: 'Compass', emoji: '🧭', price: 0, road: 30, premium: true, added: '2026-11-11', desc: 'XP Road reward at level 30: every digit sits under the glass of an antique brass compass whose needle swings and snaps into place; Epic+ rolls make the needles glow, Mythic+ rolls turn them all north under an aurora, and bad rolls leave them lost' },
    // Atlas et Glacier Peak (Sacha, 2026-11-11, route d'XP phase 2) : récompenses exclusives des niveaux 50 et 100 (thème
    // « The Ascent » : la carte de l'explorateur, puis le sommet). Jamais vendus ; price 0 ne sert qu'au rangement.
    // Le décor fixe : css/style.css (.skin-atlas, .skin-glacierpeak) ; les scènes : js/skinfx.js (SCENES.atlas, SCENES.glacierpeak).
    { id: 'atlas', name: 'Atlas', emoji: '🗺️', price: 0, road: 50, premium: true, added: '2026-11-11', desc: 'XP Road reward at level 50: your digits are inked on an old explorer\'s map; a quill sketches them, every digit locks with a stroke of ink and a dotted route hops from one to the next; Epic+ rolls gild them in gold leaf, Mythic+ rolls stamp a red X as the map unrolls in gold dust, and bad rolls spill the ink' },
    { id: 'glacierpeak', name: 'Glacier Peak', emoji: '🏔️', price: 0, road: 100, premium: true, added: '2026-11-11', desc: 'XP Road reward at level 100: your digits are carved in clear blue glacier ice at the summit, each one struck into place with an ice axe; Epic+ rolls light the ice from inside, Mythic+ rolls plant a flag on the peak as the sun breaks through, Divine+ rolls raise an aurora, and bad rolls start an avalanche' },
    // Infinity : jamais vendu, seulement tiré dans la caisse Premium (caseOnly : identifiant de la caisse), à une chance
    // fixe (chance : 0,5 %) au lieu du poids 1 / prix. Son prix ne sert qu'au rangement et à sa rareté (Legendary) ;
    // premium : signature animée, rangé avec les skins légendaires, jamais porté par un bot.
    { id: 'infinity', name: 'Infinity', emoji: '♾️', price: 20000, desc: 'A galaxy folded into an endless loop', premium: true, caseOnly: 'premium', chance: 0.005 },
    // Les deux récompenses finales de la route XP (Sacha, 2026-11-11, phase 2) : les skins les plus spectaculaires du jeu.
    // Exclusifs (road / rebirth), jamais vendus ; price 0 ne sert qu'au rangement. Carte : css/premium.css ; scènes :
    // js/skinfx.js (SCENES.endlessroad, SCENES.seraph).
    { id: 'endlessroad', name: 'Endless Road', emoji: '♾️', price: 0, road: 300, premium: true, added: '2026-11-11', desc: 'The final XP Road reward at level 300: the road of your whole journey, through meadow, forest, mountains, clouds and stars, loops into a glowing ∞ around your number, and every digit locks when a pulse of light finishes its lap and lands on it; Epic+ rolls make the zones flow, Mythic+ rolls set the ∞ on fire in gold, Divine+ rolls blow it into a cosmic ring, and bad rolls run out of fuel' },
    { id: 'seraph', name: 'Seraph', emoji: '😇', price: 0, rebirth: 5, premium: true, added: '2026-11-11', desc: 'The reward of the 5th and last rebirth: six wings of light fold around your number under a golden halo, and every digit locks with a wing beat and a falling feather of light; Epic+ rolls warm the light, Mythic+ rolls unfold all six wings under god rays, Divine+ rolls burst into a radiant choir, and bad rolls make the wings droop for a moment' },
    // Milestone (Sacha, 2026-11-11) : exclusif, ni vendu ni dans les caisses, gagné sur la Route XP au niveau 10 (road).
    { id: 'milestone', name: 'Milestone', emoji: '🛣️', price: 0, road: 10, premium: true, desc: 'XP Road reward: your digits ride on highway mile markers rushing through the night and lock in the headlights; Epic rolls flash the high beams, Mythic rolls crest the hill into a sunrise, Trash rolls get a flat tire' },
    // Phoenix (Sacha, 2026-11-11, route d'XP phase 2) : récompense de la 3e renaissance (rebirth : le rang qui le donne),
    // comme le titre Phoenix. Jamais vendu. Cendre et or fondu : css/premium.css (.skin-phoenix), js/skinfx.js (SCENES.phoenix).
    { id: 'phoenix', name: 'Phoenix', emoji: '🐦‍🔥', price: 0, rebirth: 3, premium: true, added: '2026-11-11', desc: 'Rebirth 3 reward: your digits smoulder as grey ash while you roll, then ignite one by one into molten gold with a feather of flame; Epic rolls burn brighter, Mythic rolls raise a phoenix of fire behind your number, Divine rolls turn it white-gold, and bad rolls crumble back to ash with one ember still alive' },
    // Aurora Road (Sacha, 2026-11-11, route d'XP phase 2) : exclusif du niveau 150 (étape « les nuages »). Les chiffres sont
    // des rubans d'aurore boréale au-dessus d'une route enneigée : css/premium.css (.skin-auroraroad), js/skinfx.js
    // (SCENES.auroraroad : les voiles, la couronne, les étoiles filantes).
    { id: 'auroraroad', name: 'Aurora Road', emoji: '🌌', price: 0, road: 150, premium: true, added: '2026-11-11', desc: 'XP Road reward at level 150: your digits are woven from ribbons of northern lights above a snowy night road, each one folding into place with a bright crest; Epic+ rolls make the curtains pulse, Mythic+ rolls set the whole sky ablaze in a corona, Divine+ rolls bring shooting stars, and bad rolls fade into grey haze' },
    // Constellation (Sacha, 2026-11-11, route d'XP phase 2) : exclusif du niveau 250 (étape « l'espace »). Chaque chiffre
    // est une constellation sur une vieille carte du ciel : css/premium.css (.skin-constellation), js/skinfx.js
    // (SCENES.constellation : les étoiles, leurs traits, la grande figure, la nébuleuse et la supernova).
    { id: 'constellation', name: 'Constellation', emoji: '✨', price: 0, road: 250, premium: true, added: '2026-11-11', desc: 'XP Road reward at level 250: every digit is a constellation on an old star chart, its stars joined line by line with a soft chime of light; Epic+ rolls make the lines blaze, Mythic+ rolls link them into one great figure over a blooming nebula, Divine+ rolls end in a supernova, and bad rolls make the stars wink out one by one' },
    // Frost Crown (Winter Festival, 2026-11-12) : la dernière récompense de la Winter Road (WINTER-PLAN.md). Des chiffres de
    // glace claire où le givre pousse en fougères, une couronne de glace qui se forme au-dessus, une flèche par chiffre :
    // css/premium.css (.skin-frostcrown), js/skinfx.js (SCENES.frostcrown). price: 0 et hidden : jamais en vente (api/shop.js
    // refuse « not for sale ») ni visible dans la boutique tant que l'agent « event core » n'a pas ajouté winter: <étape>,
    // le gain et le verrou ; il retire alors hidden.
    { id: 'frostcrown', name: 'Frost Crown', emoji: '👑', price: 0, hidden: true, premium: true, added: '2026-11-12', desc: 'The final reward of the Winter Road: your digits are carved in clear ice and frost ferns grow over them as they land, while a crown of ice builds itself above your number, one spire per digit; Epic+ rolls set its gems alight, Mythic+ rolls raise it in a storm of diamond dust between great snowflakes, Divine+ rolls crown it with an aurora, and bad rolls crack it and make it drip' },
    // ==== Vague de skins du 2026-11-22, lot A (idées de joueurs choisies par Sacha ; scènes dans js/skinfx.js) ====
    // Idées de Gray alt (2026-11-02, 8 500 pièces : un soleil doré couvert par une lune, un anneau de lumière, l'éclair
    // blanc puis l'onde de choc dorée quand la lune vole en éclats), d'Idkwhatnamemyself (2026-11-08 : une lune de sang,
    // puis une grande lune) et de casmicgraything (2026-11-08 : les phases de la lune pendant le tirage ; une fusée se pose
    // sur la lune ; la lune qui éclate sur un fromage, « Cheese. »). Legendary : css/premium.css (.skin-solareclipse).
    { id: 'solareclipse', name: 'Solar Eclipse', emoji: '🌑', price: 8500, premium: true, added: '2026-11-22', idea: 'Gray alt', with: ['Idkwhatnamemyself', 'casmicgraything'], desc: 'A dark moon crosses a golden sun one digit at a time while your digits wax like the moon; the number lands in totality with a diamond ring flash, Mythic rolls turn the moon blood red until it shatters in a golden shockwave, and Divine rolls raise a giant moon' },
    // Idée de Niall (2026-11-14) : « a fully lava skin but water flows onto the lava, turning into obsidian and slowly
    // reveals the numbers ». Pas HellBorn (pierre noire fendue) ni Obsidian (verre taillé) : un bain de lave vivante, de
    // l'eau qui tombe, de la vapeur, et chaque chiffre qui fige en obsidienne.
    { id: 'lavaobs', name: 'Lava & Obsidian', emoji: '🌋', price: 2400, added: '2026-11-22', idea: 'Niall', desc: 'Your digits float molten in a pool of lava until water pours onto each one and cools it into black obsidian in a hiss of steam; bad rolls just crust over and smoke, and Mythic rolls bring a crashing wave and rainbow obsidian' },
    // Idées de Yooooooooo (2026-11-06 : une graine qui pousse à chaque tirage ; une rose dès Mythic, un arbre en Godlike ou
    // Infinite) et de Coolbeans (2026-11-06 : une fleur sur chaque chiffre, qui meurt sur un Trash et grandit avec la rareté).
    { id: 'bloom', name: 'Bloom', emoji: '🌷', price: 2000, added: '2026-11-22', idea: 'Yooooooooo', with: ['Coolbeans'], desc: 'A seed sprouts into every digit and a flower opens on top; bad rolls wilt, better rolls grow bigger blooms, Mythic rolls turn them into roses, and Godlike rolls grow a whole tree' },
    // Idées de casmicgraything (2026-11-05 : un cadenas par chiffre, une porte enchaînée ; les chaînes tombent sur un Mythic,
    // la porte s'ouvre sur une clé d'or en Divine) et de casmictechthing (2026-11-05 : un pavé numérique à gauche, une touche
    // par chiffre, « approved » dès Mythic et « denied » en dessous). Son bonus « R U DUM- » n'est pas repris (pas d'insulte).
    { id: 'vault', name: 'Vault', emoji: '🔐', price: 2400, added: '2026-11-22', idea: 'casmicgraything', with: ['casmictechthing'], desc: 'A steel vault door: the keypad beeps and a padlock drops off every digit; below Mythic the vault says DENIED, Mythic rolls get ACCESS GRANTED as the chains fall, and Divine rolls swing it open on a golden key' },
    // Idées de hay (2026-11-05 : six juges qui lèvent leurs notes), de perry pinkleton (2026-11-13 : des pancartes de 0 à 9
    // et un trophée sur un bon tirage) et de costoroll (2026-11-06 : six buzzers rouges qui s'enfoncent à chaque chiffre,
    // tous dorés dès Mythic). Aucun nom d'émission. Pas Stage (rideau, projecteurs) : un jury.
    { id: 'talent', name: 'Talent Show', emoji: '🏆', price: 2200, added: '2026-11-22', idea: 'hay', with: ['perry pinkleton', 'costoroll'], desc: 'Six judges raise their score cards, one digit each, and slam their buzzers; bad rolls get buzzed out, and Mythic rolls hit the golden buzzer for a trophy and a shower of gold' },
    // ==== Vague de skins du 2026-11-22 (idées de joueurs approuvées par Sacha ; scènes dans js/skinfx.js) ====
    // Idée de whywhywaylon (2026-10-29 : une tablette de pierre gravée assortie au fond Pyramids) et de Monokromati
    // (2026-11-09 : un pharaon marche derrière le tirage et fait bâtir une pyramide par ses ouvriers dès Mythic).
    { id: 'pharaoh', name: "Pharaoh's Tablet", emoji: '🏺', price: 2200, added: '2026-11-22', idea: 'whywhywaylon', with: ['Monokromati'], desc: 'Every digit is chiselled into a sandstone tablet inside a royal cartouche while a pharaoh walks along the top; Mythic rolls inlay the digits with gold as his workers raise a pyramid behind your number' },
    // Idées de casmicgraything (2026-11-06 : des engrenages), d'Alt (2026-11-05 : une usine et sa vapeur) et de xenon
    // (2026-11-07 : des presses hydrauliques, des chiffres en feu dès Mythic), fusionnées.
    { id: 'steamworks', name: 'Steamworks', emoji: '⚙️', price: 2400, added: '2026-11-22', idea: 'casmicgraything', with: ['Alt', 'xenon'], desc: 'Brass gears turn to set every digit, then a hydraulic press stamps it into its brass plate in a burst of sparks and steam; Mythic rolls come out red-hot' },
    // Idée de xenon (2026-11-14 : l'écran bleu des plantages, la tête triste sourit dès Mythic) et de Blessed Gambler
    // (2026-11-06 : un skin glitch, tout bugue dès Divine). Notre écran à nous : aucun logo, aucun texte d'un vrai système.
    { id: 'errorscreen', name: 'Error Screen', emoji: '🖥️', price: 1500, added: '2026-11-22', idea: 'xenon', with: ['Blessed Gambler'], desc: 'A blue crash screen where every digit glitches in through torn scanlines; Mythic rolls turn the sad face into a smile with SYSTEM RESTORED, and Divine rolls make the whole screen glitch' },
    // Idée de Ravadvar2 (2026-11-16) : « half fire half ice ».
    { id: 'fireice', name: 'Fire & Ice', emoji: '🔥', price: 2000, added: '2026-11-22', idea: 'Ravadvar2', desc: 'The card is split down the middle: digits drip in as molten fire on one side and freeze solid on the other, with steam on the seam; Mythic rolls crash the two halves together in a burst of steam' },
    // Idée de Idkwhatnamemyself (2026-11-09) : des méduses qui forment le nombre avec leurs tentacules, et qui nagent
    // partout dès Mythic.
    { id: 'jellyfish', name: 'Jellyfish', emoji: '🪼', price: 2200, added: '2026-11-22', idea: 'Idkwhatnamemyself', desc: 'Glowing jellyfish curl their tentacles into every digit in the night sea, pulsing softly as they land; Mythic rolls send a swarm of jellyfish across your number' },
  ];
  SKINS.sort((a, b) => a.price - b.price); // boutique rangée du moins cher au plus cher (tri stable)
  // Skin du créateur : hors boutique, donné par le serveur au seul compte Owner (rubis et signature en béryl rouge).
  const OWNER = { id: 'owner', name: 'Owner', emoji: '♛', price: 0, desc: 'Ruby, for the creator only', hidden: true };
  // Skin de remerciement : pour les joueurs qui ont contribué à la cagnotte du serveur (stats.supporter, posé par le
  // créateur depuis sa page). Ni achetable avec des pièces, ni dans les caisses, ni porté par les bots.
  const SUPPORTER = { id: 'supporter', name: 'Supporter', emoji: '💗', price: 0, desc: 'Rose gold, for those who keep the server alive', hidden: true, supporter: true };
  // Skin de la collab Canne & Dauphins (jeu de Firetail, 2026-10-15) : le pêcheur de son jeu pêche les chiffres. Exclusif :
  // ni en vente, ni dans les caisses ; débloqué en jouant aux deux jeux avec le même compte Google (stats.collabFish).
  // Tuile de la boutique montrée seulement quand le jeu de Firetail envoie ses connexions (son côté du kit publié).
  const COLLAB_LIVE = true; // son côté est en ligne depuis le 2026-10-15
  const FISHER = { id: 'fisher', name: 'Fisherman', emoji: '🎣', price: 0, desc: 'Collab with Canne & Dauphins: a fisherman reels in your digits', hidden: true, collab: true };
  // Cagnotte : objectif par défaut du mois, en centimes (réglable depuis la page Owner). 30 € depuis le 2026-11-17
  // (Sacha : nouveau serveur VPS-4, plus cher que l'ancien ; 20 € avant).
  const FUND_GOAL = 3000;
  const byId = new Map(SKINS.concat(OWNER, SUPPORTER, FISHER).map(s => [s.id, s]));
  // Skins remplacés : qui avait l'ancien a le nouveau (Donut → Slots, 2026-09-23).
  const ALIASES = { donut: 'slots' };
  const resolve = id => (id && ALIASES[id]) || id;

  const num = v => Number(v) || 0;
  // Victoires de duel récompensées = toutes les victoires − celles sans enjeu (même adversaire trop souvent dans la
  // journée, compte adverse trop neuf : champ "duelUnpaid", voir duelOutcome dans api/room.js).
  const rankedWins = st => Math.max(0, num(st.duelWins) - num(st.duelUnpaid));
  // rollCut : les pièces de tirage retenues par les rendements décroissants (voir ROLL_TIERS) ; le solde se calcule sur
  // les compteurs de rareté, la part non versée est donc soustraite ici.
  const earned = st => Object.entries(COINS).reduce((x, [tier, v]) => x + v * num(st[`t:${tier}`]) + HARD_COINS[tier] * num(st[`h:t:${tier}`]), 0) + DUEL_WIN_COINS * rankedWins(st) - num(st.rollCut);
  // Solde = pièces gagnées en jouant + pièces reçues (quêtes, bonus quotidien, pots de duel, remboursements : champ
  // "bonus") − pièces dépensées (skins, caisses, mises de duel : champ "spent").
  const balance = st => earned(st) + num(st.bonus) - num(st.spent);

  // Rendements décroissants des pièces de tirage (Sacha, 2026-10-25 : 9,2 M pièces en jeu, +10 %/jour, 80 % venant des
  // tirages). Par joueur et par jour UTC : tirages 1–500 au plein tarif, 501–2 000 à 50 %, au-delà à 20 % (arrondi en
  // dessous). Seules les pièces changent : l'XP, la chance et les classements restent les mêmes.
  const ROLL_TIERS = [{ upTo: 500, rate: 1 }, { upTo: 2000, rate: 0.5 }, { upTo: Infinity, rate: 0.2 }];
  const rollRate = k => ROLL_TIERS.find(x => k <= x.upTo).rate; // k = numéro du tirage dans la journée (1 = le premier)
  // Adouci le 2026-10-26 (demandé par number 1, kaz et casmictechthing) : un tirage qui rapporte au moins 1 pièce en
  // rapporte toujours au moins 1, et Celestial ou mieux n'est jamais réduit (100 % à tous les paliers).
  const ROLL_FULL = ['celestial', 'divine', 'godlike', 'infinite'];
  const rollPayAt = (coins, rate, tier) => ROLL_FULL.includes(tier) || rate >= 1 ? coins : coins >= 1 ? Math.max(1, Math.floor(coins * rate)) : 0;
  const rollPay = (coins, k, tier) => rollPayAt(coins, rollRate(k), tier);
  // Changer de pseudo coûte des pièces (le premier pseudo reste gratuit).
  const RENAME_PRICE = 5000;
  // Photo de profil (idée de MereTera, décision de Sacha, 2026-11-01) : la première photo acceptée est gratuite, chaque
  // nouvelle photo ensuite coûte AVATAR_PRICE pièces, rendues si elle est refusée ou retirée (moins d'envois à vérifier).
  const AVATAR_PRICE = 500;
  // Prestige (Sacha, 2026-10-25) : trois titres de luxe, en quantité limitée (stock commun à tous les joueurs), un
  // exemplaire par joueur. Le titre est un succès caché (js/achievements.js, champ de stats "pr:<id>").
  const PRESTIGE = [
    { id: 'tycoon', emoji: '🎩', name: 'Tycoon', price: 25000, stock: 200, desc: 'A prestige title for big spenders' },
    { id: 'magnate', emoji: '💼', name: 'Magnate', price: 60000, stock: 100, desc: 'A rarer prestige title' },
    { id: 'emperor', emoji: '👑', name: 'Coin Emperor', price: 150000, stock: 25, desc: 'The rarest title in the game' },
  ];
  const prestigeById = new Map(PRESTIGE.map(x => [x.id, x]));

  // Caisses : un skin tiré au hasard par le serveur dans la liste de la caisse ; plus un skin est cher, plus il est rare
  // (poids = 1 / prix). Déjà possédé : la moitié du prix de la caisse est rendue. Un skin réservé à une caisse
  // (caseOnly) n'y entre pas par son prix mais avec sa chance fixe ; les autres se partagent le reste.
  const CASES = [
    { id: 'starter', name: 'Starter Case', emoji: '📦', price: 250, desc: 'A skin worth 200 to 800 coins', min: 200, max: 800 },
    { id: 'premium', name: 'Premium Case', emoji: '🎁', price: 900, desc: 'A skin worth 800 to 5,000 coins, or the rare Infinity', min: 800, max: 5000 },
    { id: 'elite', name: 'Elite Case', emoji: '💎', price: 1800, desc: 'Only skins worth 1,500 to 5,000 coins', min: 1500, max: 5000 }, // 2026-10-16
    // Idée de CrazyMiner22 (2026-10-21) : une caisse qui donne un fond d'écran (wall: true) au lieu d'un skin. Les fonds
    // normaux seulement (ni limités ni légendaires), poids 1 / prix comme les skins : valeur moyenne d'un tirage ≈ 812, caisse à 600 (0,74 : entre la Starter 0,70 et l'Elite 0,78).
    { id: 'wallpaper', name: 'Wallpaper Case', emoji: '🖼️', price: 600, desc: 'An animated wallpaper worth 500 to 1,200 coins', wall: true },
    // Idée de shadow2 (demandée trois fois, 2026-10-27) : une caisse qui donne un bouton Generate (btn: true, BUTTONS),
    // tous les boutons vendus à part, poids 1 / prix comme les autres caisses. Doublon : même remboursement selon la rareté.
    // Sacha, 2026-10-29 : avec Power Core et Black Hole, la valeur moyenne d'un tirage passe de ≈ 429 à ≈ 469 ; la caisse
    // passe de 320 à 350 pour garder le même rapport prix / valeur (350 / 469 ≈ 0,75, comme la caisse de fonds, 0,74).
    // 2026-11-01 : avec Free Download, Bread, Last Roll et Bubble Wrap (Cardboard Box reste dehors), la valeur moyenne passe
    // de ≈ 469 à ≈ 482 ; le prix reste à 350, fixé par Sacha (350 / 482 ≈ 0,73).
    { id: 'buttons', name: 'Button Case', emoji: '🔘', price: 350, desc: 'A Generate button worth 150 to 2,200 coins', btn: true },
    // Idée de shadow2 Jr (2026-11-01) : une caisse qui donne une émote spéciale (emo: true, EMOTES), toutes les émotes en
    // vente, poids 1 / prix comme les autres caisses : valeur moyenne d'un tirage ≈ 538, caisse à 400 (0,74, comme les
    // caisses de boutons et de sons). Doublon : même remboursement selon la rareté ; une clé Premium l'ouvre aussi.
    // 2026-11-03 : les cinq émotes en image (300 à 450) font tomber la valeur moyenne à ≈ 461 ; caisse à 350 pour rester
    // à 0,76 (à 400, elle serait passée à 0,87, moins avantageuse que les autres caisses).
    { id: 'emotes', name: 'Emote Case', emoji: '🎭', price: 350, desc: 'A special duel emote worth 300 to 1,200 coins', emo: true },
    // Idée de shadow2 Jr (2026-10-28) : une caisse qui donne un pack de sons (snd: true, SOUNDS), tous les packs payants,
    // poids 1 / prix comme les autres caisses : valeur moyenne d'un tirage ≈ 490, caisse à 365 (0,745 : comme la caisse
    // de boutons). Doublon : même remboursement selon la rareté ; une clé Premium l'ouvre aussi (KEY_OPENS).
    { id: 'sounds', name: 'Sound Case', emoji: '🔊', price: 365, desc: 'A roll sound pack worth 300 to 800 coins', snd: true },
  ];
  // Caisses mélangées (liste F3, 2026-11-22) : un lot de plusieurs genres, identifié « <genre>:<id> » (skins, walls,
  // buttons, sounds, emotes, color, banner). Même règle que les autres caisses : tirage par le serveur (crypto), chances
  // affichées, doublon remboursé selon la rareté, des pièces gagnées en jeu seulement. Jamais d'exclusif (route d'XP,
  // Winter Road, succès), jamais d'objet caché. mix : la façon de remplir la caisse (mixPool plus bas).
  //  - holiday (idée de jia jun, 2026-11-01, « limited time cases… holiday skins ») : les objets limités des événements
  //    en cours (champ event + until encore à venir, et pas verrouillés par la Winter Road), poids 1 / prix. Elle n'existe
  //    que pendant un événement ; un objet sort de la caisse le jour où il sort de la boutique. Valeur moyenne ≈ 1 100 à
  //    1 200 selon la date (8 skins et 4 fonds de Noël, Thanksgiving jusqu'au 27, puis Hanoukka et Nouvel An) : 850 (≈ 0,74).
  //  - mystery (idée de Paul, 2026-11-07) : un skin, un fond, un bouton, un pack de sons ou une émote. D'abord le genre
  //    (MYSTERY_KINDS, chances fixes), puis le lot dans la caisse normale de ce genre (poids 1 / prix) : valeur moyenne ≈ 890,
  //    caisse à 650 (≈ 0,73). SANS le « Hard mode
  //    pass » de l'idée : le mode Hard s'ouvre seulement avec un tirage Divine ou mieux (décision de Sacha, 2026-11-22).
  //  - style (idée de shadow2 Jr, 2026-11-16) : une couleur de pseudo ou une bannière de profil. Jamais une teinte du
  //    personnel (NAME_COLOR_LIST est déjà filtrée par staffLike), jamais une bannière « fond d'écran » (gratuite avec le fond).
  //    Valeur moyenne ≈ 8 000 (poids 1 / prix) : caisse à 6 000 (≈ 0,75).
  // Les prix sont fixés par tools/test-api.mjs autour de 0,72 à 0,80 de la valeur moyenne, comme les autres caisses.
  const MIX_CASES = [
    { id: 'holiday', name: 'Holiday Case', emoji: '🎊', price: 850, mix: 'event', desc: 'A limited item of the events on right now: skins, wallpapers and more', idea: 'jia jun' },
    { id: 'mystery', name: 'Mystery Crate', emoji: '❓', price: 650, mix: 'mystery', desc: 'A skin, a wallpaper, a button, a sound pack or an emote', idea: 'Paul' },
    { id: 'style', name: 'Style Case', emoji: '🪪', price: 6000, mix: 'style', desc: 'A name colour or a profile banner worth 5,000 to 45,000 coins', idea: 'shadow2 Jr' },
  ];
  // Mystery Crate : chance de chaque genre (somme = 1) ; dans le genre, les mêmes lots que sa caisse normale.
  const MYSTERY_KINDS = [['skins', 0.4], ['walls', 0.2], ['buttons', 0.15], ['sounds', 0.125], ['emotes', 0.125]];
  const caseById = new Map(CASES.concat(MIX_CASES).map(c => [c.id, c]));
  // Fonds d'écran animés (idée de MAYO, 2026-10-16) : changent tout l'arrière-plan du site, pour soi seul.
  // reacts : réagit aux tirages sans être premium (signalé par Rahhhhh, 2026-12-08 : Keyboard ASMR « types every number
  // you roll » mais n'avait pas la pastille « ✨ Reacts to your rolls », réservée aux premium). Seulement l'affichage :
  // premium, lui, retire aussi le fond des caisses et le range en Legendary ; reacts ne change ni les caisses ni la rareté.
  const WALLPAPERS = [
    // Cadeaux Supporter (Sacha, 2026-11-08 : « plus de goodies pour les supporters, des fonds, des skins, pas d'argent ») :
    // hidden + supporter, comme le skin Supporter : ni en vente, ni dans les caisses, donné par le serveur aux joueurs qui
    // ont contribué à la cagnotte (stats.supporter, api/shop.js state).
    { id: 'rosegold', name: 'Rose Gold', emoji: '💗', price: 0, reacts: true, hidden: true, supporter: true, desc: 'Rose gold dust drifting over a plum night, with a slow heartbeat' },
    { id: 'forest', name: 'Night Forest', emoji: '🌲', price: 500, desc: 'Fireflies over a dark forest' },
    { id: 'stars', name: 'Starry Sky', emoji: '🌌', price: 600, desc: 'A night sky full of twinkling stars' },
    { id: 'abyss', name: 'Abyss', emoji: '🌊', price: 700, desc: 'Deep ocean, swaying light and bubbles' },
    { id: 'sakura', name: 'Sakura', emoji: '🌸', price: 800, desc: 'Cherry blossom petals falling' },
    { id: 'sunset', name: 'Sunset', emoji: '🌅', price: 900, desc: 'A glowing sun sinking into purple skies' },
    { id: 'synthwave', name: 'Synthwave', emoji: '🟣', price: 1200, desc: 'A neon grid rolling to the horizon' },
    // Idée de Me Cojoni (2026-10-20) : un fond galactique qui réagit à chaque tirage selon sa rareté (id « aether » :
    // « infinity » est déjà l'identifiant d'un skin).
    // Idée d'Angelicide9 (2026-10-21, faite le 2026-11-05) : une bille de lumière parcourt le signe sans arrêt, plus vite
    // selon la rareté du dernier tirage, et le signe brille de la couleur de cette rareté (arc-en-ciel pour Infinite).
    { id: 'aether', name: 'Aether', emoji: '♾️', price: 6000, premium: true, desc: 'A galaxy around a glowing infinity sign: a ball of light races along it, faster the rarer your roll, and the sign glows in your roll\'s rarity colour' },
    { id: 'galaxy', name: 'Galaxy', emoji: '🌠', price: 1000, desc: 'A purple nebula with stars rushing past' },
    // Idée de JAKE (2026-10-17) : du code vert qui tombe, façon hacker.
    { id: 'hacker', name: 'Hacker', emoji: '💻', price: 900, desc: 'Green code raining down the screen' },
    // Assorti au skin Western (idée de JBearr12) : désert au coucher du soleil, palissade, virevoltants.
    { id: 'western', name: 'Western', emoji: '🌵', price: 1100, desc: 'A desert sunset, a wooden fence and tumbleweeds rolling by' },
    // Idée de JBearr12 (2026-10-21) : un diner américain des années 50, la nuit.
    { id: 'diner', name: 'Diner', emoji: '🍔', price: 1000, desc: 'A 50s diner at night: neon sign, red stools and fresh coffee' },
    // Idée de JBearr12 (2026-10-24) : une montagne avec le soleil, et la lune qui se lève sur les tirages Mythique et plus.
    { id: 'summit', name: 'Summit', emoji: '🏔️', price: 4000, premium: true, idea: 'JBearr12', desc: 'Snowy mountains under the sun; on a Mythic+ roll night falls and the moon rises behind the peaks' },
    // Idée de kingston (2026-10-24) : des bulles ASMR qu'on éclate en cliquant (sur le fond seulement, jamais sur le jeu).
    { id: 'bubbles', name: 'ASMR Bubbles', emoji: '🫧', price: 1000, idea: 'kingston', desc: 'Shiny bubbles float up behind the game; click the background to pop them' },
    // Idée d'AnnJoe (2026-10-24) : un fond légendaire sous la mer, avec des baleines, des requins et des dauphins qui nagent.
    { id: 'oceanic', name: 'Open Ocean', emoji: '🐋', price: 5000, premium: true, idea: 'AnnJoe', desc: 'Whales, sharks and dolphins swim by; rare rolls light up the water and Mythic+ rolls send a pod of dolphins racing past' },
    // Idée de YU CHUAN 23 (2026-10-24) : un circuit de F1 (livrées inventées, aucune écurie ni marque réelle).
    { id: 'racetrack', name: 'Grand Prix', emoji: '🏎️', price: 1100, idea: 'YU CHUAN 23', desc: 'Race cars scream down the main straight in front of a packed grandstand' },
    // Idée de 17black (2026-10-24) : une plage venteuse avec un parasol.
    { id: 'windybeach', name: 'Windy Beach', emoji: '🏖️', price: 900, idea: '17black', desc: 'A beach on a windy day: the umbrella leans in the gusts and a beach ball rolls by' },
    // Idée d'ichi (2026-10-26) : un paysage japonais, cerisiers, portail torii et grande montagne enneigée (dessin
    // générique, aucun lieu ni logo réel).
    { id: 'japan', name: 'Spring Shrine', emoji: '⛩️', price: 1100, idea: 'ichi', desc: 'Cherry blossoms drift past a red shrine gate and a snowy mountain at dawn' },
    // Idée de finnnnn (2026-10-26) : la façade d'une grande banque, avec des voitures de luxe qui passent devant
    // (voitures inventées, aucune marque).
    { id: 'bank', name: 'Grand Bank', emoji: '🏦', price: 1200, idea: 'finnnnn', desc: 'Fancy cars cruise past the columns of a grand bank at sunset' },
    // Idée de finnnnn (2026-10-26) : une aire de jeux avec une balançoire, par une journée ensoleillée.
    { id: 'playground', name: 'Playground', emoji: '🛝', price: 800, idea: 'finnnnn', desc: 'A sunny playground: a kid swings high next to the slide and the sandbox' },
    // Idée de Sean (2026-10-26) : un ciel violet très sombre et une grille cyan lumineuse qui file vers l'horizon.
    { id: 'cybervoid', name: 'Cyber Void', emoji: '🌐', price: 1100, idea: 'Sean', desc: 'A glowing cyan grid races toward the horizon under a deep purple sky' },
    // Idée de .... (2026-10-26) : le fond de la mer ; sur un très bon tirage (Mythic+), un sous-marin plonge jusqu'au
    // fond et lâche des bulles à la révélation.
    { id: 'submarine', name: 'Deep Dive', emoji: '🔱', price: 4500, premium: true, idea: '....', desc: 'A yellow submarine patrols the deep; it dives during every roll, and a Mythic+ roll sends it crashing to the seabed in a burst of bubbles' },
    // Sept fonds d'idées de joueurs (2026-10-27). Les trois qui réagissent aux tirages sont légendaires (premium).
    // Idée de JBearr12 (demandée deux fois) : une page de BD assortie au skin Comic Book (cases, trame, onomatopées).
    { id: 'comicpage', name: 'Comic Book', emoji: '💥', price: 4500, premium: true, idea: 'JBearr12', desc: 'A comic page of halftone panels and speed lines; good rolls land a POW!, and Mythic+ rolls a giant KA-BOOM!' },
    // Idée de Big Sexy et jjcoolcid1 : assorti au skin Singularity, un disque d'accrétion qui tourne plus vite selon la
    // rareté, et la lumière aspirée dans le trou après chaque tirage (id « accretion » : « blackhole » est le skin).
    { id: 'accretion', name: 'Black Hole', emoji: '🕳️', price: 5500, premium: true, idea: 'Big Sexy', desc: 'A black hole in the Milky Way: its glowing disk spins faster the rarer your roll, and every roll swirls light into it' },
    // Idée d'ichi et JBearr12 : des gratte-ciel vus d'en haut, des lumières, un avion et un hélicoptère qui passent.
    { id: 'city', name: 'City Heights', emoji: '🏙️', price: 1200, idea: 'ichi', desc: 'A skyline seen from the rooftops: windows flicker, beacons blink, a plane and a helicopter fly by' },
    // Idée d'ichi : une jungle, feuilles en couches, lianes, rayons de soleil, un oiseau ou un papillon de temps en temps.
    { id: 'jungle', name: 'Jungle', emoji: '🌴', price: 1000, idea: 'ichi', desc: 'Swaying leaves and vines, sunbeams through the canopy, and now and then a butterfly or a parrot' },
    // Idée de sennybex1 et IXOLAF2 : une pluie calme ; sur un bon tirage le ciel se dégage et un arc-en-ciel apparaît.
    { id: 'rainrainbow', name: 'Rain to Rainbow', emoji: '🌈', price: 4000, premium: true, idea: 'sennybex1', desc: 'Calm rain under grey clouds; a good roll clears the sky and brings out a rainbow, then the rain slowly comes back' },
    // Idée de finnnnn : des cristaux lumineux dans une grotte, une vieille galerie de mine, une chauve-souris parfois.
    { id: 'crystalcave', name: 'Crystal Cave', emoji: '💎', price: 1100, idea: 'finnnnn', desc: 'Glowing crystals deep in a cave by an old mineshaft, with dripping water and the odd bat' },
    // Idée de randomguy : un lac calme où des poissons sautent de temps en temps, et plus rarement un dauphin.
    { id: 'lake', name: 'Lake', emoji: '🏞️', price: 900, idea: 'randomguy', desc: 'A calm lake where fish jump now and then, and once in a while a dolphin' },
    // Quatre fonds d'idées de joueurs (2026-10-28) ; Zombie Moon est plus bas, avec les fonds d'Halloween. Comme avant,
    // ceux qui réagissent à la rareté des tirages sont légendaires (premium) : The Fisher et Condensation. Spinning Bread
    // reste un fond normal (une blague à petit prix) : il tourne seulement un peu plus vite après un tirage.
    // Idée de kingston : un pêcheur sur un ponton qui attrape de temps en temps un poisson au hasard, certains rares
    // (poisson doré, petite baleine, une botte pour rire). Purement visuel : un bon tirage fait mordre plus vite.
    { id: 'fishing', name: 'The Fisher', emoji: '🎣', price: 4500, premium: true, idea: 'kingston', desc: 'A fisherman on a pier at dusk reels in a surprise now and then: a fish, an old boot, a golden fish or even a tiny whale; Epic+ rolls get a bite at once, Mythic+ rolls a golden catch' },
    // Idée de G8_floppa : les 10 derniers nombres du joueur flottent doucement en fond, très pâles ; un nouveau tirage
    // rejoint l'essaim (des nombres au hasard tant qu'il n'y en a pas 10).
    { id: 'lastrolls', name: 'Your Last Rolls', emoji: '🔢', price: 1000, reacts: true, idea: 'G8_floppa', desc: 'Your last 10 numbers drift softly in the background, and every new roll joins them' },
    // Idée de Cincent (« un pain qui tourne en basse qualité, pour les autres ») : le pain est la blague du chat global.
    { id: 'bread', name: 'Spinning Bread', emoji: '🍞', price: 800, reacts: true, idea: 'Cincent', desc: 'A gloriously low-quality loaf of bread spins in the middle of the screen, with tiny breads in orbit; rolls make it spin faster' },
    // Idée d'AnnJoe : de la buée sur une vitre froide, devant une ville la nuit sous la pluie ; les gouttes se forment,
    // grossissent et coulent en laissant des traces claires. Un bon tirage essuie un arc sur la vitre.
    { id: 'condensation', name: 'Condensation', emoji: '💧', price: 4000, premium: true, idea: 'AnnJoe', desc: 'A fogged-up window on a rainy night in the city: drops form, grow and run down in clear streaks; good rolls wipe a clear arc across the glass' },
    // Six fonds d'idées de joueurs (2026-11-01), dessinés en direct (js/wallfx.js). Comme avant, ceux qui réagissent à la
    // rareté des tirages sont légendaires (premium) : Farm, Meteor Shower et Party. Les trois autres sont des fonds normaux
    // (ils entrent dans la caisse de fonds) ; Keyboard ASMR tape le nombre tiré, quel qu'il soit, comme Your Last Rolls.
    // Idée de HSI : une ferme par une journée ensoleillée, des animaux et une grange rouge au fond.
    { id: 'farm', name: 'Farm', emoji: '🐄', price: 4500, premium: true, idea: 'HSI', desc: 'A sunny farm with a red barn: cows graze, sheep and chickens wander and a tractor rolls by; Epic+ rolls make the rooster crow, Mythic+ rolls set every chicken flapping' },
    // Idée de kingston : un fond clavier, thème ASMR (le « thock » au clic ne sonne que si le son est activé).
    { id: 'keyboard', name: 'Keyboard ASMR', emoji: '⌨️', price: 1000, reacts: true, idea: 'kingston', desc: 'A cozy pastel keyboard whose keys press down by themselves; type on your keyboard or click the background and its keys crunch down with you, and it types every number you roll' },
    // Idée de finnnnn, assorti au skin Storm : un ou deux éclairs toutes les 10 s environ, un tonnerre doux, rien de fort.
    { id: 'thunderstorm', name: 'Thunderstorm', emoji: '⛈️', price: 1000, idea: 'finnnnn', desc: 'Rain under heavy clouds, a soft lightning strike far away every ten seconds or so and a low, distant rumble of thunder' },
    // Idée de finnnnn : des astres qui tournent les uns autour des autres, comme le système solaire.
    { id: 'solarsystem', name: 'Solar System', emoji: '🪐', price: 1100, idea: 'finnnnn', desc: 'Eight planets, Pluto and the asteroid belt with Ceres circle the sun on glowing orbits, and now and then a comet sweeps past' },
    // Idée de Ggggssnoop, assorti au skin Meteor : une pluie d'étoiles filantes.
    { id: 'meteorshower', name: 'Meteor Shower', emoji: '☄️', price: 4000, premium: true, idea: 'Ggggssnoop', desc: 'Shooting stars streak over the hills at night; Rare+ rolls bring a meteor shower, bigger the rarer the roll, with fireballs on Mythic+' },
    // Idée de jia jun : une fête d'anniversaire.
    { id: 'party', name: 'Party', emoji: '🎈', price: 4000, premium: true, idea: 'jia jun', desc: 'Balloons float up past bunting, streamers and confetti; good rolls pop a balloon, and Mythic+ rolls pop a bunch in a shower of confetti' },
    // Fonds d'idées de joueurs (tri de Sacha, 2026-11-05), lot « ciel et espace », dessinés en direct (js/wallfx.js). Des
    // fonds normaux (ils entrent dans la caisse de fonds) : aucun ne réagit à la rareté des tirages.
    // Idée d'IXOLAF2 : un ciel avec des avions qui passent de temps en temps (livrées inventées, aucune compagnie).
    { id: 'blueskies', name: 'Blue Skies', emoji: '✈️', price: 1000, idea: 'IXOLAF2', desc: 'Clouds drift across a big blue sky; now and then a jet draws a long contrail or a little plane tows a banner by' },
    // Idée de Ggggssnoop : la Voie lactée (id « milkynight » : « milkyway » est déjà un skin).
    { id: 'milkynight', name: 'Milky Way', emoji: '🔭', price: 1100, idea: 'Ggggssnoop', desc: 'The Milky Way arcs over dark hills and a glowing tent: twinkling stars, a shooting star now and then and a slow satellite' },
    // Idée de Ggggssnoop (« heaven's gate ») : une porte de lumière dans le ciel, sans aucun symbole religieux.
    { id: 'skygate', name: 'Sky Gate', emoji: '✨', price: 1200, idea: 'Ggggssnoop', desc: 'A tall gate of light stands on a sea of clouds; its doors slowly swing open and golden rays pour through' },
    // Lot « lieux » (2026-11-05), toujours des fonds normaux.
    // Idée de qwertyuiop, aussi demandée par Jguz01 (« les 7 continents ») et ichi (« un fond monde »).
    { id: 'worldmap', name: 'World Map', emoji: '🗺️', price: 1100, idea: 'qwertyuiop', desc: 'The seven continents in glowing dots slowly scroll by like a turning globe, with twinkling city lights and flights arcing between them' },
    // Idée de whywhywaylon : les pyramides de Gizeh.
    { id: 'pyramids', name: 'Pyramids', emoji: '🏜️', price: 1000, idea: 'whywhywaylon', desc: 'The three great pyramids and the sphinx at golden hour; a camel caravan crosses the dunes as sand drifts and a falcon circles' },
    // Idée de finnnnn, assortie au bouton et au skin Ice : des pics de glace et une rivière gelée sous des montagnes enneigées.
    { id: 'icecaps', name: 'Ice Caps', emoji: '🧊', price: 1000, idea: 'finnnnn', desc: 'Tall, pointy ice spires beside an icy river under snowy mountains; ice floes drift by, snow falls and the northern lights dance at night' },
    // Idée de sennybex1 : un cirque, des animaux, des fanions, à manger, un obstacle, et la caméra qui tourne.
    { id: 'circus', name: 'Circus', emoji: '🎪', price: 1100, idea: 'sennybex1', desc: 'Look up into a spinning big top: bunting, sweeping spotlights, an elephant rolling a ball, a juggling seal, a hoop and popping popcorn' },
    // Lot « étranges » (2026-11-05). 4th Dimension est légendaire (finnnnn l'a demandé ainsi) : il réagit à la rareté des
    // tirages, donc premium, hors caisse. Les quatre autres sont des fonds normaux.
    // Idée de finnnnn : des formes qui se retournent dans la 4e dimension, des couleurs et des motifs qui changent.
    { id: 'fourthdim', name: '4th Dimension', emoji: '🌀', price: 4500, premium: true, idea: 'finnnnn', desc: 'A glowing tesseract turns inside out through the fourth dimension over shifting patterns; Rare+ rolls send a wave of their colour, and Mythic+ rolls flip it inside out' },
    // Idée de MAYO (2026-11-06) : un fond légendaire assorti au skin Yin and Yang, d'après son image (le taiji qui tourne,
    // le noir et le blanc qui se mélangent). Légendaire : il réagit aux tirages, donc premium, hors caisse. Id « taiji » :
    // « yinyang » est l'identifiant du skin.
    { id: 'taiji', name: 'Yin and Yang', emoji: '☯️', price: 5000, premium: true, idea: 'MAYO', desc: 'A glowing yin and yang turns slowly while black and white smoke swirls and mixes around it; Rare+ rolls send a ring of their colour, and Mythic+ rolls swap black and white' },
    // Idée de Big Sexy (2026-11-06, acceptée par Sacha le 2026-11-11) : « un fond de feux d'artifice, plus la rareté est
    // grande, plus le boum est gros, et la couleur est celle de la rareté ». Légendaire : il réagit à chaque tirage, donc
    // premium, hors caisse, au prix de 4th Dimension. Id « fireworks » : « firework » est le skin de HSI.
    // idée d'IXOLAF2 (2026-11-14) : des fonds unis pas chers (« Red, Yellow, etc. »). Ratlord65 voulait des fonds unis
    // assortis aux skins, gratuits : même look, nommé avec IXOLAF2 (with), mais payants (200 pièces) comme tout le reste.
    // Statiques (aucune animation : rien à dessiner, économes en batterie), une teinte claire en thème clair et foncée en
    // thème sombre (css/style.css, .wp-plain*) pour que le texte reste lisible. noCase : à 200 pièces, ils videraient la
    // caisse de fonds (chances au prorata de 1 / prix), comme le bouton Cardboard Box.
    { id: 'plainred', name: 'Plain Red', emoji: '🟥', price: 200, noCase: true, idea: 'IXOLAF2', with: ['Ratlord65'], added: '2026-11-14', desc: 'A calm, solid red background' },
    { id: 'plainorange', name: 'Plain Orange', emoji: '🟧', price: 200, noCase: true, idea: 'IXOLAF2', with: ['Ratlord65'], added: '2026-11-14', desc: 'A calm, solid orange background' },
    { id: 'plainyellow', name: 'Plain Yellow', emoji: '🟨', price: 200, noCase: true, idea: 'IXOLAF2', with: ['Ratlord65'], added: '2026-11-14', desc: 'A calm, solid yellow background' },
    { id: 'plaingreen', name: 'Plain Green', emoji: '🟩', price: 200, noCase: true, idea: 'IXOLAF2', with: ['Ratlord65'], added: '2026-11-14', desc: 'A calm, solid green background' },
    { id: 'plainblue', name: 'Plain Blue', emoji: '🟦', price: 200, noCase: true, idea: 'IXOLAF2', with: ['Ratlord65'], added: '2026-11-14', desc: 'A calm, solid blue background' },
    { id: 'plainpurple', name: 'Plain Purple', emoji: '🟪', price: 200, noCase: true, idea: 'IXOLAF2', with: ['Ratlord65'], added: '2026-11-14', desc: 'A calm, solid purple background' },
    { id: 'plainpink', name: 'Plain Pink', emoji: '🩷', price: 200, noCase: true, idea: 'IXOLAF2', with: ['Ratlord65'], added: '2026-11-14', desc: 'A calm, solid pink background' },
    { id: 'plaingrey', name: 'Plain Grey', emoji: '🩶', price: 200, noCase: true, idea: 'IXOLAF2', with: ['Ratlord65'], added: '2026-11-14', desc: 'A calm, solid grey background' },
    { id: 'fireworks', name: 'Fireworks Night', emoji: '🎇', price: 4500, premium: true, idea: 'Big Sexy', added: '2026-11-11', desc:'Fireworks over a festival town at night: every roll launches a show in its rarity colour, bigger the rarer it is, up to a grand finale on Divine+, and bad rolls fizzle out like a wet firecracker' },
    // Fonds exclusifs de la route d'XP (Sacha, 2026-11-11) : ni en vente ni dans les caisses (price 0, premium : ils
    // réagissent aux tirages). road : le niveau de la route d'XP qui le donne ; rebirth : la Renaissance (prestige) qui le
    // donne. Le serveur refuse de les vendre (api/shop.js, buywall) : seule la route les range dans walls:<id>.
    { id: 'nighthighway', name: 'Night Highway', emoji: '🌃', price: 0, road: 20, premium: true, added: '2026-11-11', desc: 'A highway at night seen from a hill: light trails flow toward a far city skyline; every roll lights the city in its rarity colour, Mythic+ rolls send a wave of light down the road, and bad rolls make the streetlights flicker' },
    { id: 'seconddawn', name: 'Second Dawn', emoji: '🌅', price: 0, rebirth: 1, premium: true, added: '2026-11-11', desc: 'A golden dawn over a calm sea of clouds, with soft sunrays and feathers of light drifting down; every roll brightens the rays in its rarity colour, and Mythic+ rolls unfold a pair of shining wings' },
    // Route d'XP, phase 2 (Sacha, 2026-11-11) : Above the Clouds (niveau 75) et Starway (niveau 200), scènes dans js/wallfx.js
    { id: 'aboveclouds', name: 'Above the Clouds', emoji: '☁️', price: 0, road: 75, premium: true, added: '2026-11-11', desc: 'Sunrise high above an endless sea of clouds, with snowy peaks breaking through, birds and a far plane gliding by; every roll tints the sky in its rarity colour, Mythic+ rolls make the sun break through with a circular rainbow on the clouds, and bad rolls bring in a grey cloud' },
    { id: 'starway', name: 'Starway', emoji: '🌠', price: 0, road: 200, premium: true, added: '2026-11-11', desc: 'A road of starlight stretching across the galaxy toward deep space, under the Milky Way and soft nebulas; every roll lights the path from near to far in its rarity colour, Mythic+ rolls send a wave of light that makes a galaxy flare at the horizon, Divine+ rolls jump to warp speed, and bad rolls make the path flicker' },
    // Fête d'hiver (Sacha, 2026-11-12) : Aurora Village, le fond exclusif de la route d'hiver (Winter Road), au milieu de
    // la route. price 0, premium (il réagit aux tirages) : jamais en vente ni dans une caisse ; le champ `winter`, le don
    // et le cadenas sont ajoutés par la branche de l'événement. En attendant, le serveur refuse de vendre un fond à 0
    // pièce (api/shop.js, buywall). Scène dans js/wallfx.js (SCENES.auroravillage).
    { id: 'auroravillage', name: 'Aurora Village', emoji: '🌌', price: 0, premium: true, added: '2026-11-12', desc: 'A snowy village by a frozen lake under slow northern lights, with warm windows, chimney smoke and the aurora mirrored in the ice; every roll makes the aurora ripple in its rarity colour, Mythic+ rolls set the whole sky ablaze and light up the village window by window, and bad rolls make the aurora fade for a moment' },
    // Idée de qwertyuiop : une dimension infernale, plutôt orange et rouge clair (un paysage, aucun symbole).
    { id: 'avernus', name: 'Avernus', emoji: '🌋', price: 1100, idea: 'qwertyuiop', desc: 'A volcanic dimension under orange smoke: rivers of lava flow, embers rise, rocks float and a lava geyser erupts now and then' },
    // Première vague de skins de joueurs (Sacha, 2026-11-22) : trois fonds légendaires (premium : ils réagissent aux
    // tirages, hors caisse), dessinés en direct dans js/wallfx.js.
    // Idée de perry pinkleton (2026-11-13 : « un volcan qui explose plus selon la rareté, les pierres de lave de la couleur
    // du tirage »), avec BL4Z3ING_alt2 (2026-11-15 : un feu dont l'éclat et la couleur suivent la rareté). Au prix de Farm.
    { id: 'volcano', name: 'Volcano', emoji: '🌋', price: 4500, premium: true, idea: 'perry pinkleton', with: ['BL4Z3ING_alt2'], added: '2026-11-22', desc: 'A volcano island smoulders over the sea and erupts with every roll: the rarer the roll, the bigger the blast, and the lava bombs and the glow take the colour of its rarity; Mythic+ rolls set the sky ablaze, Divine+ rolls crack the ash cloud with lightning, and bad rolls only puff out a little grey smoke' },
    // Idée de Jacksonw (2026-11-17) : des icebergs, des manchots qui glissent dessus et jouent, une aurore boréale.
    { id: 'penguinfloe', name: 'Penguin Floe', emoji: '🐧', price: 4000, premium: true, idea: 'Jacksonw', added: '2026-11-22', desc: 'Penguins belly-slide down big icebergs and splash into the sea under the northern lights; Rare+ rolls send one racing down the slope, Mythic+ rolls make one leap off the top in a big dive as the aurora flares, and bad rolls make one slip and land flat on its face' },
    // Idée de G8_floppa (2026-11-13) : chaque tirage fait monter un peu plus haut, de la ville aux montagnes, aux nuages,
    // aux avions, aux étoiles, à un satellite, puis un grand trou noir ; le voyage recommence 3 minutes après.
    { id: 'ascent', name: 'Ascent', emoji: '🚀', price: 5000, premium: true, idea: 'G8_floppa', added: '2026-11-22', desc: 'Every roll lifts you a little higher: from a little town with cars driving by, past mountains, clouds, planes and helicopters, up to the stars, a satellite and at last a giant black hole, then the journey starts again; Mythic+ rolls give you a big boost' },
    // Trois idées de jia jun : un pays en bonbons, un écran cassé, des liasses de billets (id « moneystacks » et
    // « crackscreen » : « money » et « cracked » sont des skins).
    { id: 'candyland', name: 'Candy Land', emoji: '🍭', price: 900, idea: 'jia jun', desc: 'Gumdrop hills, a chocolate river and giant spinning lollipops, with cotton candy clouds and falling sprinkles' },
    { id: 'crackscreen', name: 'Cracked Screen', emoji: '📱', price: 800, idea: 'jia jun', desc: 'Your screen looks cracked from a corner, with glints on the broken glass and flickering dead pixels; click the background to crack it some more' },
    { id: 'moneystacks', name: 'Stacks of Money', emoji: '💵', price: 1000, idea: 'jia jun', desc: 'Stacks of bills, piles of gold coins and gold bars in a vault, with bills fluttering down and coins sparkling' },
    // Fonds d'Halloween (idée de Deadshot, 2026-10-16) : dans l'onglet Limités, en vente jusqu'au 1er novembre.
    { id: 'graveyard', name: 'Moonlit Graveyard', emoji: '🪦', price: 666, desc: 'Tombstones under a full moon, bats flying across', until: '2026-11-01T00:00:00Z', event: 'halloween' },
    { id: 'pumpkins', name: 'Pumpkin Patch', emoji: '🎃', price: 777, desc: 'Glowing jack-o\'-lanterns in a foggy field', until: '2026-11-01T00:00:00Z', event: 'halloween' },
    // Idée de 17black (un fond « limité », 2026-10-28) : des zombies rigolos qui rampent et traînent les pieds sous la
    // pleine lune. Limité comme les autres fonds d'Halloween (onglet Limités, hors caisse). Prévu jusqu'au 2 novembre,
    // retiré le 1er novembre avec tout Halloween pour laisser la place à Noël (demandé par Sacha, 2026-11-01). 1 031 pièces.
    { id: 'zombiemoon', name: 'Zombie Moon', emoji: '🧟', price: 1031, idea: '17black', desc: 'Goofy zombies shamble and crawl across a misty graveyard under a full moon · Halloween 2026', until: '2026-11-01T00:00:00Z', event: 'halloween' },
    // Fond de Noël (événement de Noël, 2026-11-01) : un petit village sous la neige, fenêtres allumées et cheminées qui
    // fument. Limité (onglet Limités, hors caisse), jusqu'au 26 décembre comme les skins de Noël. Proche du « Snowy Cabin »
    // d'IXOLAF2 (idée de 3 joueurs), crédité ; part de 5 % comme pour les skins depuis le 2026-11-05 (idée de qwertyuiop).
    // G8_floppa aussi nommé (2026-11-07 : on lui avait répondu que c'était son fond de neige, la page ne citait qu'IXOLAF2).
    { id: 'snowvillage', name: 'Snowy Village', emoji: '🏘️', price: 777, idea: 'IXOLAF2', with: ['G8_floppa'], desc: 'Cozy houses with glowing windows under falling snow · until December 26', until: '2026-12-26T00:00:00Z', event: 'christmas' },
    // Fond de Noël (événement de Noël, 2026-11-01) : un salon, une cheminée qui crépite en bas de l'écran, des chaussettes
    // sur le manteau et la neige derrière la fenêtre. Limité (onglet Limités, hors caisse) jusqu'au 26 décembre.
    { id: 'fireplace', name: 'Cozy Fireplace', emoji: '🔥', price: 1224, desc: 'A crackling fire, stockings on the mantel and snow at the window · until December 26', until: '2026-12-26T00:00:00Z', event: 'christmas' },
    // Fond de Noël (événement de Noël, 2026-11-01) : un traîneau tiré par des rennes traverse le ciel étoilé toutes les
    // ~20 s. Limité comme les fonds d'Halloween (onglet Limités, hors caisse), jusqu'au 26 décembre.
    { id: 'sleighnight', name: 'Sleigh Ride', emoji: '🛷', price: 1031, desc: 'A sleigh pulled by reindeer crosses a starry winter sky · until December 26', until: '2026-12-26T00:00:00Z', event: 'christmas' },
    // Idée de Big Sexy (2026-11-06) : « des feuilles qui tombent d'un érable coloré, puis un pays enneigé aux arbres sans
    // feuilles, et plus tu restes en ligne, plus la neige s'accumule ; puis le soleil revient et la neige fond si tu restes
    // assez longtemps ». Le temps passé sur la page fait avancer la saison (plafonné, repart à l'automne au rechargement) :
    // automne, l'arbre se dénude, la neige tombe et monte, puis le soleil et un début de fonte. Limité (Noël, 2026-11-12).
    { id: 'maplesnow', name: 'Maple → Snow', emoji: '🍁', price: 1225, reacts: true, idea: 'Big Sexy', added: '2026-11-12', desc: 'A big maple tree drops its red and gold leaves, then the longer you stay, the more it turns to winter: bare branches, snow that falls and slowly piles up, and at last the sun comes out and the snow starts to melt · until December 26', until: '2026-12-26T00:00:00Z', event: 'christmas' },
    // Fond de Thanksgiving (2026-11-26) : idée de qwertyuiop (« un dîner de Thanksgiving, la nourriture sur une table »,
    // 2026-11-01), avec les feuilles d'automne de Kj13 derrière les fenêtres. Limité (onglet Limités, hors caisse), jusqu'à
    // la même date que le skin Turkey Roast. Comme pour tous les fonds, pas de part de 5 %.
    { id: 'feast', name: 'Thanksgiving Dinner', emoji: '🥧', price: 1126, idea: 'qwertyuiop', desc: 'A table set for Thanksgiving: a roast turkey, pie, corn and candles, with autumn leaves falling outside the windows · until November 27', until: '2026-11-28T08:00:00Z', event: 'thanksgiving' },
  ];
  const wallById = new Map(WALLPAPERS.map(w => [w.id, w]));
  // Événements limités (demandé par Sacha, 2026-11-05) : l'onglet Limited est rangé par événement, un bloc par événement en
  // cours (sa bannière, ses skins, ses fonds). Un événement fini sort de la boutique, mais ses objets restent ici et chez
  // ceux qui les ont (inventaire du profil). L'an prochain : changer `ends` ici ET le `until` de ses objets (même date,
  // vérifiée par tools/test-api.mjs ; le serveur lit `until`), et les dates écrites dans leurs descriptions.
  const EVENTS = [
    { id: 'halloween', name: 'Halloween', emoji: '🎃', ends: '2026-11-01T00:00:00Z', last: 'October 31' },
    { id: 'thanksgiving', name: 'Thanksgiving', emoji: '🦃', ends: '2026-11-28T08:00:00Z', last: 'November 27' },
    { id: 'christmas', name: 'Christmas event', emoji: '🎄', ends: '2026-12-26T00:00:00Z', last: 'December 25' },
    // Hanoukka 2026 : du 4 au soir du 12 décembre ; en vente jusqu'à la fin du 13 (fête de l'hiver, 2026-11-12).
    { id: 'hanukkah', name: 'Hanukkah', emoji: '🕎', ends: '2026-12-14T00:00:00Z', last: 'December 13' },
    // Nouvel An (Winter Festival, 2026-11-12) : la boule à facettes et le pack de sons Fireworks, jusqu'au 3 janvier inclus.
    { id: 'newyear', name: 'New Year', emoji: '🎉', ends: '2027-01-04T00:00:00Z', last: 'January 3' },
  ];
  const eventById = new Map(EVENTS.map(e => [e.id, e]));
  const caseOnly = c => (c.wall || c.btn || c.snd || c.emo ? [] : SKINS.filter(s => s.caseOnly === c.id));
  // Ce qu'une caisse donne : un skin, ou un fond d'écran pour la caisse de fonds (des identifiants existent dans les deux
  // listes, comme galaxy ou sakura : toujours passer par la caisse), ou un bouton pour la caisse de boutons.
  const caseItem = (c, id) => (c && c.mix ? mixItem(id) : (c && c.emo ? emoteById : c && c.snd ? soundById : c && c.btn ? buttonById : c && c.wall ? wallById : byId).get(id));
  // XP Road (Sacha, 2026-11-11) : les objets de la route et des renaissances (road / rebirth) ne sortent jamais d'une caisse.
  const casePool = c => c.emo ? EMOTES.filter(e => !e.until && !e.hidden && !exclusive(e)).sort((a, b) => a.price - b.price)
    : c.snd ? SOUNDS.filter(p => p.price && !p.until && !p.hidden && !exclusive(p)).sort((a, b) => a.price - b.price)
    : c.btn ? BUTTONS.filter(b => !b.until && !b.hidden && !b.noCase && !exclusive(b)).sort((a, b) => a.price - b.price)
    : c.wall ? WALLPAPERS.filter(w => !w.until && !w.premium && !w.hidden && !w.noCase && !exclusive(w)).sort((a, b) => a.price - b.price) : SKINS.filter(s => !s.caseOnly && !s.until && !exclusive(s) && s.price >= c.min && s.price <= c.max).concat(caseOnly(c));
  // Doublon : une part du prix de la caisse revient, selon la rareté du skin tiré (de la moitié pour un Common à
  // 90 % pour un Legendary). Toujours moins que le prix de la caisse.
  const DUPLICATE_REFUND = { blue: .5, purple: .55, pink: .65, red: .75, gold: .9 };
  // Rareté d'un lot dans sa caisse : skins, fonds d'écran ou boutons, chacun ses paliers.
  const caseRarity = (c, id) => (c && c.mix ? mixRarity(id) : rarityOf(id, c && c.emo ? 'emo' : c && c.snd ? 'snd' : c && c.btn ? 'btn' : !!(c && c.wall)));
  const duplicateRefund = (c, skinId) => Math.round(c.price * (DUPLICATE_REFUND[(caseRarity(c, skinId) || RARITIES[0]).id] || .5));
  // Chances de chaque skin d'une caisse (somme = 1), pour l'affichage et pour le tirage. Les skins réservés à la caisse
  // viennent en dernier (les plus rares).
  // opt (caisses mélangées seulement) : { now, locked } — l'heure du tirage et les objets verrouillés par la Winter Road
  // (« <genre>:<id> » → étape, l'état winterLocked de la boutique).
  function caseOdds(c, opt) {
    if (c.mix) { const pool = mixPool(c, opt), total = pool.reduce((x, e) => x + e.w, 0); return pool.map(e => ({ id: e.key, p: e.w / total })); }
    const fixed = caseOnly(c), pool = casePool(c).filter(s => !s.caseOnly);
    const rest = 1 - fixed.reduce((x, s) => x + s.chance, 0);
    const total = pool.reduce((x, s) => x + 1 / s.price, 0);
    return pool.map(s => ({ id: s.id, p: (rest / s.price) / total })).concat(fixed.map(s => ({ id: s.id, p: s.chance })));
  }
  // Tirage : u uniforme dans [0, 1) fourni par l'appelant (crypto côté serveur).
  function drawCase(c, u, opt) {
    let acc = 0;
    const odds = caseOdds(c, opt);
    if (!odds.length) return null; // caisse mélangée vide (aucun événement en cours)
    for (const o of odds) { acc += o.p; if (u < acc) return o.id; }
    return odds[odds.length - 1].id;
  }

  // Caisses mélangées (liste F3, 2026-11-22). Un lot : « <genre>:<id> » ; genres de la boutique (KIND_MAPS) ou du profil.
  const MIX_KINDS = ['skins', 'walls', 'buttons', 'sounds', 'emotes', 'color', 'banner'];
  const splitKey = key => { const s = String(key || ''), i = s.indexOf(':'); return i > 0 ? [s.slice(0, i), s.slice(i + 1)] : [null, null]; };
  const mixItem = key => { const [kind, id] = splitKey(key); return !MIX_KINDS.includes(kind) ? null : kind === 'color' || kind === 'banner' ? styleItem(kind, id) : kindItem(kind, id); };
  const STYLE_CASE_RAR = { skins: false, walls: true, buttons: 'btn', sounds: 'snd', emotes: 'emo' };
  const mixRarity = key => { const [kind] = splitKey(key), x = mixItem(key); return kind === 'color' || kind === 'banner' ? STYLE_RARITIES.find(r => ((x && x.price) || 0) <= r.max) : rarityOf(splitKey(key)[1], STYLE_CASE_RAR[kind]); };
  // Ce qui peut sortir d'une caisse mélangée maintenant : [{ key, kind, item, w }] (w : poids, pas encore normalisé).
  // Un objet limité ne sort que tant qu'il est en vente (until), et pas avant que la Winter Road l'ait débloqué.
  const limitedLive = (x, now) => !!(x && x.event && x.until && now < Date.parse(x.until) && x.price > 0 && !x.hidden && !exclusive(x));
  function mixPool(c, opt) {
    const o = opt || {}, now = o.now || Date.now(), locked = o.locked || {};
    const entry = (kind, item, w) => ({ key: `${kind}:${item.id}`, kind, item, w });
    if (c.mix === 'event') {
      const lists = { skins: SKINS, walls: WALLPAPERS, buttons: BUTTONS, sounds: SOUNDS, emotes: EMOTES }, out = [];
      for (const kind of Object.keys(lists)) for (const x of lists[kind]) if (limitedLive(x, now) && !locked[`${kind}:${x.id}`]) out.push(entry(kind, x, 1 / x.price));
      return out.sort((a, b) => b.w - a.w);
    }
    if (c.mix === 'mystery') {
      const pools = { skins: casePool(caseById.get('starter')).concat(casePool(caseById.get('premium'))).filter((s, i, l) => !s.caseOnly && l.indexOf(s) === i), walls: casePool(caseById.get('wallpaper')), buttons: casePool(caseById.get('buttons')), sounds: casePool(caseById.get('sounds')), emotes: casePool(caseById.get('emotes')) };
      const out = [];
      for (const [kind, share] of MYSTERY_KINDS) {
        const list = pools[kind], tot = list.reduce((x, s) => x + 1 / s.price, 0);
        for (const x of list) out.push(entry(kind, x, share * (1 / x.price) / tot));
      }
      return out.sort((a, b) => b.w - a.w);
    }
    if (c.mix === 'style') {
      return NAME_COLOR_LIST.filter(x => x.price > 0).map(x => entry('color', x, 1 / x.price))
        .concat(BANNERS.filter(x => x.price > 0 && !x.wall).map(x => entry('banner', x, 1 / x.price))).sort((a, b) => b.w - a.w);
    }
    return [];
  }
  // Une caisse mélangée s'ouvre seulement si elle a des lots (la Holiday Case, pendant un événement).
  const caseOpen = (c, opt) => !c.mix || mixPool(c, opt).length > 0;
  // Événement d'un objet limité (tag « Event », idée d'OliverTr33 au lieu d'un nouveau palier « Mythical », 2026-11-22).
  const eventOf = x => (x && x.event && x.until ? eventById.get(x.event) || null : null);

  // Rareté d'un skin dans une caisse, par son prix, aux couleurs classiques des caisses (du plus courant au plus rare).
  const RARITIES = [
    { id: 'blue', name: 'Common', max: 300, color: '#4b69ff' },
    { id: 'purple', name: 'Uncommon', max: 700, color: '#8847ff' },
    { id: 'pink', name: 'Rare', max: 1200, color: '#d32ce6' },
    { id: 'red', name: 'Epic', max: 2500, color: '#eb4b4b' },
    { id: 'gold', name: 'Legendary', max: Infinity, color: '#ffd700' },
  ];
  // wall : true pour un fond d'écran, 'btn' pour un bouton (caisse de boutons), 'snd' pour un pack de sons, sinon un skin.
  // Les fonds exclusifs de la route d'XP (road, rebirth : prix 0, jamais vendus) sont rangés en Legendary (2026-11-11).
  const rarityOf = (id, wall) => (wall === 'emo' ? EMO_RARITIES : wall === 'snd' ? SND_RARITIES : wall === 'btn' ? BTN_RARITIES : wall ? WALL_RARITIES : RARITIES).find(r => { const x = (wall === 'emo' ? emoteById : wall === 'snd' ? soundById : wall === 'btn' ? buttonById : wall ? wallById : byId).get(id) || { price: 0 }; return (x.road || x.rebirth || x.winter ? Infinity : x.price) <= r.max; });
  // Fonds d'écran : mêmes couleurs, paliers resserrés sur leurs prix (500 à 1 200).
  const WALL_RARITIES = [
    { id: 'blue', name: 'Common', max: 600, color: '#4b69ff' },
    { id: 'purple', name: 'Uncommon', max: 800, color: '#8847ff' },
    { id: 'pink', name: 'Rare', max: 1000, color: '#d32ce6' },
    { id: 'red', name: 'Epic', max: 1500, color: '#eb4b4b' },
    { id: 'gold', name: 'Legendary', max: Infinity, color: '#ffd700' },
  ];
  // Boutons (caisse de boutons, idée de shadow2) : mêmes couleurs, paliers sur leurs prix (150 à 2 200).
  const BTN_RARITIES = [
    { id: 'blue', name: 'Common', max: 250, color: '#4b69ff' },
    { id: 'purple', name: 'Uncommon', max: 500, color: '#8847ff' },
    { id: 'pink', name: 'Rare', max: 900, color: '#d32ce6' },
    { id: 'red', name: 'Epic', max: 1400, color: '#eb4b4b' },
    { id: 'gold', name: 'Legendary', max: Infinity, color: '#ffd700' },
  ];
  // Packs de sons (caisse de sons, idée de shadow2 Jr, 2026-10-28) : mêmes couleurs, paliers sur leurs prix (300 à 800).
  const SND_RARITIES = [
    { id: 'blue', name: 'Common', max: 400, color: '#4b69ff' },
    { id: 'purple', name: 'Uncommon', max: 500, color: '#8847ff' },
    { id: 'pink', name: 'Rare', max: 600, color: '#d32ce6' },
    { id: 'red', name: 'Epic', max: 700, color: '#eb4b4b' },
    { id: 'gold', name: 'Legendary', max: Infinity, color: '#ffd700' },
  ];

  // Émotes (caisse d'émotes, idée de shadow2 Jr, 2026-11-01) : mêmes couleurs, paliers sur leurs prix (300 à 1 200).
  const EMO_RARITIES = [
    { id: 'blue', name: 'Common', max: 300, color: '#4b69ff' },
    { id: 'purple', name: 'Uncommon', max: 500, color: '#8847ff' },
    { id: 'pink', name: 'Rare', max: 700, color: '#d32ce6' },
    { id: 'red', name: 'Epic', max: 900, color: '#eb4b4b' },
    { id: 'gold', name: 'Legendary', max: Infinity, color: '#ffd700' },
  ];
  // Couleurs de pseudo et bannières (Style Case, idée de shadow2 Jr, 2026-11-22) : paliers sur leurs prix (5 000 à 45 000).
  const STYLE_RARITIES = [
    { id: 'blue', name: 'Common', max: 5000, color: '#4b69ff' },
    { id: 'purple', name: 'Uncommon', max: 7000, color: '#8847ff' },
    { id: 'pink', name: 'Rare', max: 12000, color: '#d32ce6' },
    { id: 'red', name: 'Epic', max: 25000, color: '#eb4b4b' },
    { id: 'gold', name: 'Legendary', max: Infinity, color: '#ffd700' },
  ];

  // Apparence du bouton qui lance un tirage (« Generate », « Roll again », « Roll round » en duel). Chaque skin de
  // nombre apporte le bouton assorti (même identifiant) ; ceux-ci se vendent à part et ne changent que le bouton.
  // Personne d'autre ne voit ton bouton : prix plus doux que les skins.
  const BUTTONS = [
    // Idée de MAYO (2026-11-01) : le bouton le moins cher, un carton scotché qui se froisse quand on appuie. Hors de la caisse de boutons
    // (noCase) : il vaut moins que la caisse elle-même, et même moins qu'un remboursement de doublon.
    { id: 'cardboard', name: 'Cardboard Box', emoji: '📦', price: 100, desc: 'A taped-up cardboard box that crumples when you press it', idea: 'MAYO', noCase: true },
    { id: 'keycap', name: 'Keycap', emoji: '⌨️', price: 150, desc: 'A chunky mechanical key' },
    { id: 'terminal', name: 'Terminal', emoji: '💻', price: 250, desc: 'Run the command yourself' },
    { id: 'arcade', name: 'Arcade', emoji: '🕹️', price: 350, desc: 'Big red cabinet button' },
    // Idée d'Edward et de Dylanrulez123 (2026-10-27) : un cornichon bosselé qui s'écrase quand on appuie (son « squish »,
    // js/sound.js). Les boutons ne versent pas de part au créateur (seuls les skins le font) : crédit en commentaire.
    { id: 'pickle', name: 'Pickle', emoji: '🥒', price: 400, desc: 'A bumpy green pickle that squishes when pressed' },
    { id: 'ticket', name: 'Ticket', emoji: '🎟️', price: 450, desc: 'Tear off a raffle ticket' },
    // Pack ASMR (idée de JAKECisthebest, 2026-10-20) : chacun a son propre son de pression (js/sound.js).
    { id: 'thock', name: 'Thock', emoji: '🎹', price: 500, desc: 'A lubed mechanical key with a deep thock' },
    { id: 'comic', name: 'Comic', emoji: '💥', price: 600, desc: 'Halftone and a loud outline' },
    { id: 'wax', name: 'Crunchy Wax', emoji: '🧈', price: 700, desc: 'A block of crunchy wax that crackles when pressed' },
    { id: 'launch', name: 'Launch', emoji: '🚀', price: 900, desc: 'Hazard stripes, handle with care' },
    { id: 'hologram', name: 'Hologram', emoji: '🪩', price: 1400, desc: 'Foil that shifts with the light' },
    { id: 'royal', name: 'Royal', emoji: '👑', price: 2200, desc: 'Velvet with a gold trim' },
    // Idée de Sean (2026-10-28) : un anneau de métal sombre, une lentille rose qui luit, des éclairs bleus au survol, un
    // éclair blanc au clic. Idée de MattyFaux-Lucky (2026-10-28) : un trou noir assorti au fond Black Hole (identifiant
    // « eventhorizon » : « blackhole » est le skin Singularity). Pas de part pour les boutons : crédit en commentaire.
    { id: 'powercore', name: 'Power Core', emoji: '🔮', price: 800, desc: 'A pink glowing lens in a heavy metal ring; blue sparks crackle when you hover' },
    { id: 'eventhorizon', name: 'Black Hole', emoji: '🕳️', price: 1200, desc: 'Light swirls into a dark core, faster when you press' },
    // Idées de joueurs du 2026-11-01 (les boutons ne versent pas de part : idea sert au crédit seulement).
    // Yentizx : la parodie d'un faux bouton de téléchargement de site louche (flèches qui clignotent, pastille « 100% SAFE »).
    // Inoffensif : il ne télécharge rien, il lance un tirage comme les autres.
    { id: 'download', name: 'Free Download', emoji: '⬇️', price: 300, desc: 'A flashy green download button with blinking arrows. 100% safe, trust us', idea: 'Yentizx' },
    // MattyFaux-Lucky (un bouton pain) et MaxABGD (une bouchée à chaque chiffre révélé, assorti au fond Spinning Bread) :
    // la miche perd une bouchée par chiffre posé et redevient entière au tirage suivant (js/app.js, breadBite).
    { id: 'bread', name: 'Bread', emoji: '🍞', price: 500, desc: 'A crusty loaf that loses a bite every time a digit is revealed, and is whole again for the next roll', idea: 'MattyFaux-Lucky' },
    // G8_floppa : un petit écran LCD sur le bouton affiche ton nombre précédent (assorti au fond Your Last Rolls).
    { id: 'lastroll', name: 'Last Roll', emoji: '📟', price: 600, desc: 'A little LCD on the button shows your previous number', idea: 'G8_floppa' },
    // Jguz01 : du papier bulle, une bulle éclate (avec son « pop ») à chaque appui ; une feuille neuve quand tout a éclaté.
    { id: 'bubblewrap', name: 'Bubble Wrap', emoji: '🫧', price: 1700, desc: 'A sheet of bubble wrap: one bubble pops with a satisfying sound every time you press', idea: 'Jguz01' },
    // Route XP (Sacha, 2026-11-11) : exclusif, gagné au niveau 5 (road), jamais vendu. Une pancarte de sentier en bois qui
    // pivote et se retourne quand on appuie (css/buttons.css, son de grincement dans js/sound.js).
    { id: 'signpost', name: 'Signpost', emoji: '🪧', price: 0, road: 5, desc: 'A wooden trail sign that creaks and flips to point the way when you press it' },
    // Route XP, phase 2 (Sacha, 2026-11-11) : Altimeter, gagné au niveau 60 (road) ; Halo, à la 2e renaissance (rebirth,
    // Star Path). Exclusifs, jamais vendus (css/buttons.css ; l'aiguille et l'anneau réagissent à l'appui, js/app.js).
    { id: 'altimeter', name: 'Altimeter', emoji: '⏱️', price: 0, road: 60, desc: 'A brass altimeter: the needle spins up when you press, climbs while you roll, and pegs the top on big rolls' },
    { id: 'halo', name: 'Halo', emoji: '😇', price: 0, rebirth: 2, desc: 'Soft white-gold light under a floating halo that flares when you press and blooms with rays on big rolls' },
  ];
  const buttonById = new Map(BUTTONS.map(b => [b.id, b]));
  const MATCH = 'match'; // choix par défaut : le bouton suit le skin équipé
  // Bouton réellement affiché : le choix du joueur s'il le possède encore, sinon celui du skin équipé.
  // owned = skins possédés, buttons = boutons achetés à part.
  function buttonLook(choice, skin, owned, buttons) {
    const id = resolve(choice);
    if (id && id !== MATCH && ((byId.has(id) && (owned || []).includes(id)) || (buttonById.has(id) && (buttons || []).includes(id)))) return id;
    return resolve(skin) || 'classic';
  }

  // Émotes spéciales : en plus des six réactions de base (gratuites), à acheter une fois pour s'en servir en duel.
  // Dessinées et animées dans js/emotes.js (même identifiant).
  const BASE_EMOTES = ['laugh', 'cry', 'angry', 'cool', 'shock', 'king'];
  const EMOTES = [
    { id: 'gg', name: 'GG', price: 300 },
    { id: 'sleep', name: 'Zzz', price: 300 },
    { id: 'sweat', name: 'Phew', price: 400 },
    { id: 'love', name: 'Love', price: 500 },
    { id: 'rage', name: 'Rage', price: 600 },
    { id: 'clown', name: 'Clown', price: 700 },
    { id: 'money', name: 'Rich', price: 900 },
    { id: 'spread', name: 'Money Spread', price: 1000 }, // idée de finnnnn (2026-10-24)
    { id: 'confused', name: 'Super confused', price: 800 }, // idée de finnnnn (2026-10-22)
    { id: 'mindblown', name: 'Mind blown', price: 1200 },
    { id: 'hungry', name: 'Hungry', price: 500, idea: 'Monokromati' }, // idée de Monokromati (2026-11-01) : le dé bave, fourchette et couteau en main
    // idée d'Arlo (2026-11-10, « A disappointing face emoji ») : le dé déçu soupire ; émote simple, au prix de GG et Zzz.
    { id: 'disappointed', name: 'Disappointed', price: 300, idea: 'Arlo' },
    // idée de G8_floppa (2026-11-12, « same as GG with another text ») : le dessin de GG, l'air content de lui, et une
    // pastille « EZ ». 350 et pas 300 comme GG : une émote de plus à 300 faisait passer la caisse d'émotes au-dessus de
    // 80 % de sa valeur moyenne (350 / 435), la règle de toutes les caisses (tools/test-api.mjs).
    { id: 'ez', name: 'EZ', price: 350, idea: 'G8_floppa' },
    // Émotes en image (Sacha, 2026-11-03) : la mascotte des six de base, dessinée avec ChatGPT d'après elles
    // (img/emotes/<id>.png, 192 px). img: true → le site montre l'image, pas un dessin de js/emotes.js. Fixes, donc moins
    // chères que les animées. Pas de GG, Zzz ni Clown en image : leurs versions animées sont déjà vendues.
    // Redessinées en SVG dans js/emotes.js (signalé par SpaceMacaw, 2026-12-10 : « the old AI emotes still show up in the
    // shop ») : plus d'img: true, même id et même prix, ceux qui les ont les gardent. Les PNG restent pour les pages en cache.
    { id: 'salty', name: 'Salty', price: 300 },
    { id: 'think', name: 'Hmm', price: 300 },
    { id: 'pray', name: 'Praying', price: 350 },
    { id: 'ko', name: 'K.O.', price: 400 },
    { id: 'onfire', name: 'On fire', price: 450 },
    // idée de Lord Stalmaster (2026-11-19, « an "ice cold" emote to contrast with the "on fire" one ») : le pendant d'On
    // fire, dessiné en SVG (js/emotes.js), même prix.
    { id: 'icecold', name: 'Ice cold', price: 450, idea: 'Lord Stalmaster', added: '2026-12-10' },
    // Cadeau Supporter (2026-11-08) : la mascotte fait un cœur avec ses mains (js/emotes.js). Ni en vente ni en caisse.
    { id: 'supporter', name: 'Supporter', price: 0, hidden: true, supporter: true },
    // Route XP (Sacha, 2026-11-11) : exclusive, on la gagne au niveau 3 (road), jamais vendue. Une chaussure de randonnée
    // qui frappe le sol (js/emotes.js).
    { id: 'letsgo', name: "Let's Go", price: 0, road: 3 },
    // Route XP, phase 2 (Sacha, 2026-11-11) : gagnée au niveau 40 (road). Le dé plante un drapeau au sommet d'un pic
    // enneigé (js/emotes.js).
    { id: 'summitflag', name: 'Summit Flag', price: 0, road: 40 },
    // Winter Festival (Sacha, 2026-11-12) : étape 2 de la Winter Road partagée (winter, voir WINTER_ITEMS), jamais vendue. Un
    // bonhomme de neige à tête de dé, bonnet et écharpe, qui fait coucou sous la neige (js/emotes.js).
    { id: 'snowman', name: 'Snowman', emoji: '⛄', price: 0, winter: 2, added: '2026-11-12' },
    // Émotes de succès (idée de G8_floppa, 2026-11-18 : « like the XP Road exclusives », une poubelle pour Garbage
    // Collector) : ach = l'id du succès (js/achievements.js). À soi tant que le succès est débloqué, comme l'émote Supporter
    // (api/shop.js state) ; jamais vendues, jamais dans une caisse, un code ou un cadeau (exclusive).
    { id: 'trashcan', name: 'Trash Can', emoji: '🗑️', price: 0, ach: 'garbageman', added: '2026-11-18' },
    { id: 'hazard', name: 'Hazard', emoji: '☣️', price: 0, ach: 'landwaster', added: '2026-11-18' },
    { id: 'arenacrown', name: 'Arena Crown', emoji: '🏛️', price: 0, ach: 'gladiator', added: '2026-11-18' },
  ];
  const emoteById = new Map(EMOTES.map(e => [e.id, e]));

  // Packs de sons du tirage (idée d'Angelicide9, 2026-10-21) : chacun change la note de chaque chiffre et le son de la
  // rareté révélée, en gardant la montée selon la rareté (js/sound.js, PACKS). Achetés une fois, gardés pour toujours ;
  // le hash "snd" retient celui en service. "classic" (le son d'origine) est offert.
  // Priorité : les skins dont le son est l'identité (ASMR, Lab) gardent leurs chiffres ; le pack joue quand même la rareté.
  const SOUNDS = [
    { id: 'classic', name: 'Classic', emoji: '🎵', price: 0, desc: 'The original wooden notes' },
    { id: 'arcade', name: 'Arcade', emoji: '👾', price: 300, desc: '8-bit chiptune blips' },
    { id: 'coins', name: 'Coins', emoji: '🪙', price: 400, desc: 'Coin clinks and a jackpot' },
    { id: 'drums', name: 'Drums', emoji: '🥁', price: 500, desc: 'Taps, toms and a cymbal crash' },
    { id: 'space', name: 'Space', emoji: '🛸', price: 650, desc: 'Soft synth zaps' },
    { id: 'glass', name: 'Glass', emoji: '🔔', price: 800, desc: 'Crystal chimes' },
    // Idée de 17black (2026-10-27) : deux packs de plus, tout synthétisé (js/sound.js). « Soft Taps » plutôt qu'« ASMR » :
    // le skin ASMR et le fond ASMR Bubbles portent déjà ce nom.
    { id: 'meme', name: 'Meme', emoji: '🤡', price: 600, desc: 'Boings, honks, quacks and slide whistles' },
    { id: 'taps', name: 'Soft Taps', emoji: '🪶', price: 450, desc: 'Soft taps, tiny clicks and gentle chimes' },
    // Idées de Niall (un son de « pop ») et de sennybex1 (un clic de clavier ou de souris), 2026-10-28 : touches
    // mécaniques, clics de souris et pops, tout synthétisé (js/sound.js). Les packs ne versent pas de part : crédit ici.
    { id: 'clicky', name: 'Clicky', emoji: '🖱️', price: 550, desc: 'Mechanical key clacks, mouse clicks and soft pops' },
    // Idées du 2026-11-01, tout synthétisé (js/sound.js) : Slime (Ggggssnoop : de la gelée qu'on écrase, des « splat »
    // mouillés et des rebonds mous) et Boing (sennybex1 : un « boing » de ressort à chaque chiffre, un plus gros rebond
    // pour les tirages rares). Pas de part pour les packs : idea sert au crédit.
    { id: 'slime', name: 'Slime', emoji: '🟢', price: 500, desc: 'Squishy splats and wobbly slime bounces', idea: 'Ggggssnoop' },
    { id: 'boing', name: 'Boing', emoji: '🪀', price: 450, desc: 'A springy boing on every digit, a bigger bounce on rare rolls', idea: 'sennybex1' },
    // Idée de baby boy (2026-11-01) : un miaou à chaque chiffre, assorti au skin Cat. Il le voulait à 15 000 pièces ;
    // vendu au prix normal des packs. Les packs ne versent pas de part : crédit ici.
    { id: 'meow', name: 'Meow', emoji: '🐱', price: 500, desc: 'A little meow on every digit, a big one on the last, and purrs for rare rolls' },
    // Idée d'Arlo (2026-11-12) : le pendant du pack Meow, même structure et même prix. Tout synthétisé (js/sound.js,
    // PACKS.woof) ; les packs ne versent pas de part : idea sert au crédit.
    { id: 'woof', name: 'Woof', emoji: '🐶', price: 500, added: '2026-11-12', idea: 'Arlo', desc: 'A little arf on every digit, a big woof on the last, and howls for the rarest rolls' },
    // Promis à korbinluck (2026-11-12) : un tic-tac pendant que les chiffres tournent et un carillon qui s'enrichit avec
    // la rareté. Il change aussi le cliquetis (comme Gravel), d'où le prix de Space. Tout synthétisé (js/sound.js, PACKS.clock).
    // Liste F3 (2026-11-22), tout synthétisé (js/sound.js) : Creamy (ann joe : des clics « creamy », le thock feutré d'un
    // clavier lubrifié), Roar (67lord : un rugissement de lion) et Singularity (123 : des aspirations qui montent et une
    // explosion après le dernier chiffre, assorti au skin Singularity). Les packs ne versent pas de part : idea sert au crédit.
    { id: 'creamy', name: 'Creamy', emoji: '🍦', price: 450, added: '2026-11-22', idea: 'ann joe', desc: 'Soft, deep keyboard thocks on every digit and creamy round notes for the rarity' },
    { id: 'roar', name: 'Roar', emoji: '🦁', price: 550, added: '2026-11-22', idea: '67lord', desc: 'A lion growls on every digit, roars on the last, and the rarest rolls get a mighty roar' },
    { id: 'singularity', name: 'Singularity', emoji: '🕳️', price: 650, added: '2026-11-22', idea: '123', desc: 'Every digit is sucked into a black hole, louder and louder, and the last one explodes' },
    { id: 'clock', name: 'Clock', emoji: '🕰️', price: 650, added: '2026-11-12', idea: 'korbinluck', desc: 'A ticking clock while the digits spin, a little ting on every digit and a chime that grows richer with rarity' },
    // Nouvel An (idée de rnfinitg, 2026-11-11 : « des feux d'artifice qui éclatent comme son ») : le premier pack limité
    // (until + event, comme les skins : en vente jusqu'au 4 janvier 2027, jamais dans une caisse, gardé pour toujours).
    // Il change aussi le cliquetis (des fusées qui sifflent), comme Clock. Tout synthétisé (js/sound.js, PACKS.fireworks).
    { id: 'fireworks', name: 'Fireworks', emoji: '🎆', price: 700, added: '2026-11-12', idea: 'rnfinitg', desc: 'Rockets whistle up while the digits spin, every digit pops, and the reveal bursts into a firework show that grows with rarity · until January 3', until: '2027-01-04T00:00:00Z', event: 'newyear' },
    // Route XP (Sacha, 2026-11-11) : exclusif, gagné au niveau 15 (road), jamais vendu. Des pas sur le gravier, tout
    // synthétisé (js/sound.js, PACKS.gravel).
    { id: 'gravel', name: 'Gravel', emoji: '🥾', price: 0, road: 15, desc: 'Footsteps crunching on gravel, a stick tap on every digit and hiking-bell chimes' },
    // Route XP, phase 2 (Sacha, 2026-11-11), tout synthétisé (js/sound.js) : Stratosphere au niveau 125 (road ; il change
    // aussi le cliquetis, comme Gravel) et Choir of Stars à la 4e renaissance (rebirth, Star Path).
    { id: 'stratosphere', name: 'Stratosphere', emoji: '🌬️', price: 0, road: 125, desc: 'High-altitude wind while the digits spin, crystal pings on every digit and a wide shimmering chord for the rarity' },
    { id: 'choir', name: 'Choir of Stars', emoji: '🌟', price: 0, rebirth: 4, desc: 'Sung ahs and ohs on every digit and a celestial choir chord that grows richer with rarity' },
  ];
  const soundById = new Map(SOUNDS.map(p => [p.id, p]));
  // Pack réellement joué : le choix s'il est possédé (Classic l'est toujours), sinon Classic.
  const soundPack = (choice, owned) => (soundById.has(choice) && (choice === 'classic' || (owned || []).includes(choice)) ? choice : 'classic');

  // Mises possibles pour un duel (0 = sans mise).
  const STAKES = [0, 50, 100, 250, 500, 1000];

  // Vitesse du tirage : 7 niveaux achetés l'un après l'autre. Chaque niveau raccourcit toute la révélation en solo
  // (chiffres, badges, fin de séquence) et, côté serveur, le délai entre deux tirages (8 s au départ, 3,2 s au niveau 7).
  // Niveaux 6 et 7 (Sacha, 2026-11-17 : « 2 upgrades de speed, mais très cher ») : 3,6 s et 3,2 s, pas plus bas. Les
  // joueurs au maximum sont presque tous en auto-roll toute la journée (+25 % de tirages pour eux, donc de charge), et la
  // révélation doit rester lisible et un peu plus longue que le délai. Les pièces par tirage restent freinées par les
  // rendements décroissants du jour (ROLL_TIERS) : la vitesse donne surtout de l'XP et des tirages.
  // La révélation reste toujours un peu plus longue que ce délai. Les duels gardent leur rythme commun, sauf contre des
  // bots avec un seul humain : ils suivent sa vitesse (idée de Lewis6767, 2026-10-28, voir paceOf dans api/room.js).
  // Finitions de skins (Sacha, 2026-11-09) : une matière posée sur un skin possédé, pour les joueurs qui ont déjà tout.
  // Foil, puis Gold, puis Prismatic, une à la fois et dans l'ordre ; purement visuel (aucune chance, aucune vitesse).
  const FINISHES = [{ lv: 1, id: 'foil', name: 'Foil', price: 10000 }, { lv: 2, id: 'gold', name: 'Gold', price: 50000 }, { lv: 3, id: 'prismatic', name: 'Prismatic', price: 200000 }];
  const SPEED = { factors: [1, .9, .8, .7, .6, .5, .45, .4], prices: [1000, 2500, 6000, 15000, 40000, 150000, 400000] };
  // Shopaholic (« toutes les améliorations ») demande le niveau 5, celui qui existait quand le succès est sorti : les
  // niveaux 6 et 7 l'auraient rendu 550 000 pièces plus dur pour ceux qui ne l'ont pas encore.
  const SHOPAHOLIC_SPEED = 5;
  const speedLevel = v => Math.max(0, Math.min(SPEED.prices.length, Math.floor(Number(v) || 0)));
  const speedFactor = v => SPEED.factors[speedLevel(v)];

  // Collection complète (titre Collectible Connoisseur, idée de kaz, 2026-10-20) : tous les skins sauf les limités.
  // Classic est le skin gratuit de départ : jamais rangé dans skins:<id>, il ne compte pas (PRISMA123 bloqué, 2026-10-22).
  // XP Road (Sacha, 2026-11-11) : les objets exclusifs de la route n'y comptent pas (ils se gagnent au niveau, pas en pièces).
  // Un skin caché (hidden : pas en vente, comme Frost Crown en attendant sa place sur la Winter Road, 2026-11-12) n'y compte pas.
  const collectible = () => SKINS.filter(k => !k.until && !k.hidden && k.id !== 'classic' && !exclusive(k)).map(k => k.id);
  // Badges de collection (idée de PRISMA123, 2026-10-22) : tous les boutons, toutes les émotes, tous les fonds hors limités.
  const collectibleSets = { buttons: () => BUTTONS.filter(b => !b.until && !b.hidden && !exclusive(b)).map(b => b.id), emotes: () => EMOTES.filter(e => !e.until && !e.hidden && !exclusive(e)).map(e => e.id), walls: () => WALLPAPERS.filter(w => !w.until && !w.hidden && w.price && !exclusive(w)).map(w => w.id),
    sounds: () => SOUNDS.filter(p => p.price && !p.until && !p.hidden && !exclusive(p)).map(p => p.id) }; // Sound Collector (idée de dailycb, 2026-10-27)
  // Quelle clé ouvre quelle caisse (idée de keys, 2026-10-22) : une clé Premium ouvre aussi les caisses moins chères
  // (Starter, Fonds d'écran) ; l'Élite ne s'ouvre jamais avec une clé.
  // Part du créateur (idée de Gray alt, acceptée par Sacha à 5 %, 2026-10-22) : à chaque achat d'un skin né d'une idée de
  // joueur (champ idea), son auteur reçoit 5 % du prix en pièces. Créées en plus : l'acheteur paie le prix normal.
  const IDEA_SHARE = 0.05;
  // La caisse de boutons (moins chère que la Premium) s'ouvre aussi avec une clé Premium (2026-10-27), la caisse de sons
  // aussi (2026-10-28).
  const KEY_OPENS = { starter: ['starter'], premium: ['premium', 'starter', 'wallpaper', 'buttons', 'sounds', 'emotes'] }; // + émotes (2026-11-01)
  // XP Road (Sacha, 2026-11-11) : objets exclusifs, gagnés seulement sur la route des niveaux (road: <niveau>) ou aux
  // renaissances (rebirth: <n>), avec price: 0. Jamais vendus, jamais dans une caisse ni un code ni un cadeau : seul
  // api/quests.js (action « level ») les range dans l'inventaire. Une fois à soi, ils s'équipent comme les autres.
  // Genres = ceux du hash « owners » (skins, walls, buttons, sounds, emotes), aussi ceux de ROAD_ITEMS (js/quests.js).
  // Winter Festival (Sacha, 2026-11-12) : récompenses de la Winter Road (api/_winter.js ROAD), winter: <étape>. Posé ici
  // aussi pour les objets faits dans d'autres branches (fond auroravillage, skin frostcrown) : quel que soit le prix
  // écrit dans leur fiche, ils deviennent exclusifs (prix 0, ni vente, ni caisse, ni code, ni cadeau). Un objet absent
  // est simplement ignoré. tools/test-api.mjs vérifie que la liste suit la route.
  const WINTER_ITEMS = [['emotes', 'snowman', 2], ['walls', 'auroravillage', 8], ['skins', 'frostcrown', 13]];
  {
    const lists = { skins: SKINS, walls: WALLPAPERS, emotes: EMOTES };
    // hidden enlevé : frostcrown arrive caché de sa branche (pour rester hors vente) ; exclusif, il se montre verrouillé,
    // et un joueur qui l'a gagné doit pouvoir le voir et le porter (api/shop.js écarte les skins hidden).
    for (const [kind, id, step] of WINTER_ITEMS) { const it = lists[kind].find(x => x.id === id); if (it) Object.assign(it, { winter: step, price: 0, hidden: false }); }
  }
  // ach : émote donnée par un succès (liste E, idée de G8_floppa, 2026-11-18), exclusive comme celles de la route.
  const exclusive = item => !!(item && (item.road || item.rebirth || item.winter || item.ach));

  // Style du profil (2026-11-15) : couleurs de pseudo (idée de LoN : « change the colour of your name in the chat ») et
  // bannières en tête du profil public (idée de conner32345 : « customize what players see on your profile », et
  // Paulindustry : « choose the entire profile »). Purement visuel, acheté une fois avec des pièces, gardé pour toujours.
  // Prix (2026-11-15) : ~4,7 pièces par tirage en moyenne (Shop.COINS × raretés), donc ~2 300 pièces pour 500 tirages
  // par jour, ~5 800 pour 2 000 : une couleur unie = 2 à 3 jours de jeu normal, un dégradé ~1 semaine ; la meilleure
  // bannière ~3 semaines (45 000), comme demandé par Sacha (« a few days », « weeks »).
  // light / dark : les couleurs du pseudo dans chaque thème (1 = unie, 2 ou 3 = dégradé de gauche à droite), lues telles
  // quelles par le site (aucune copie dans le CSS) : le test des teintes du personnel porte sur ce qui s'affiche vraiment.
  // Lisibilité : chaque couleur fait au moins 4,5:1 sur les fonds réels des chats (vérifié dans le navigateur, 2026-11-15).
  // Jamais les couleurs du personnel (STAFF_HUES) : rubis du créateur et des Modérateurs (titre .title-owner, aussi le rose
  // Supporter), ambre et or des Idea Managers (.tt-ideas), bleu des Managers (.title-manager). LoN voulait du bleu : non,
  // c'est la couleur des Managers ; Glacier (cyan) est le plus proche permis.
  const NAME_COLORS = [
    { id: 'mint', name: 'Mint', emoji: '🌿', price: 5000, idea: 'LoN', light: ['#047857'], dark: ['#34d399'], desc: 'A fresh mint green name' },
    { id: 'lime', name: 'Lime', emoji: '🥝', price: 5000, idea: 'LoN', light: ['#3f6212'], dark: ['#a3e635'], desc: 'A zesty lime green name' },
    { id: 'lagoon', name: 'Lagoon', emoji: '🏝️', price: 5000, idea: 'LoN', light: ['#0f766e'], dark: ['#2dd4bf'], desc: 'A tropical teal name' },
    { id: 'glacier', name: 'Glacier', emoji: '🧊', price: 5000, idea: 'LoN', light: ['#0e7490'], dark: ['#22d3ee'], desc: 'An icy cyan name' },
    { id: 'amethyst', name: 'Amethyst', emoji: '🔮', price: 5000, idea: 'LoN', light: ['#6d28d9'], dark: ['#a78bfa'], desc: 'A deep violet name' },
    { id: 'orchid', name: 'Orchid', emoji: '🌺', price: 5000, idea: 'LoN', light: ['#a21caf'], dark: ['#e879f9'], desc: 'A bright orchid purple name' },
    { id: 'silver', name: 'Silver', emoji: '🥈', price: 6500, idea: 'LoN', light: ['#3f3f46', '#71717a', '#3f3f46'], dark: ['#a1a1aa', '#f4f4f5', '#a1a1aa'], desc: 'A brushed silver name with a metal shine' },
    { id: 'toxic', name: 'Toxic', emoji: '🧪', price: 10000, idea: 'LoN', light: ['#4d7c0f', '#15803d'], dark: ['#bef264', '#4ade80'], desc: 'A glowing lime-to-green gradient' },
    { id: 'nebula', name: 'Nebula', emoji: '🌌', price: 12000, idea: 'LoN', light: ['#6d28d9', '#a21caf'], dark: ['#a78bfa', '#e879f9'], desc: 'A violet-to-orchid space gradient' },
    { id: 'aurora', name: 'Aurora', emoji: '🌠', price: 15000, idea: 'LoN', light: ['#047857', '#0e7490', '#6d28d9'], dark: ['#34d399', '#22d3ee', '#a78bfa'], desc: 'Green, cyan and violet, like northern lights' },
    // Idée de RNGods (2026-11-18) : lavande, lavande rosée, mat (gris foncé), polaire (blanc et argent), et des fondus vers
    // le noir ou le blanc. Jamais ses teintes du personnel (rouge, orange, jaune, coucher de soleil, sable, bleu foncé,
    // arc-en-ciel : STAFF_HUES ci-dessous). Un fondu va vers le noir ou le blanc seulement dans le thème où ça reste lisible
    // (4,5:1 sur le fond des chats) : vers le gris le plus proche dans l'autre. Il touche 5 % de chaque achat.
    { id: 'lavender', name: 'Lavender', emoji: '💜', price: 5000, idea: 'RNGods', light: ['#6d4fc4'], dark: ['#c4b5fd'], desc: 'A soft lavender name' },
    { id: 'pinklavender', name: 'Pink Lavender', emoji: '🌸', price: 5000, idea: 'RNGods', light: ['#9d3d8f'], dark: ['#e9a8e0'], desc: 'A dusty pink lavender name' },
    { id: 'matte', name: 'Matte', emoji: '🖤', price: 5000, idea: 'RNGods', light: ['#3f3f46'], dark: ['#9ca3af'], desc: 'A matte dark grey name, no shine' },
    { id: 'polar', name: 'Polar', emoji: '🐻‍❄️', price: 7000, idea: 'RNGods', light: ['#155e75', '#52525b'], dark: ['#e4e4e7', '#ffffff', '#cffafe'], desc: 'Snow white and silver, with a touch of polar ice' },
    { id: 'eclipse', name: 'Eclipse', emoji: '🌑', price: 11000, idea: 'RNGods', light: ['#7c3aed', '#18181b'], dark: ['#c4b5fd', '#a1a1aa'], desc: 'A violet name that fades into the dark' },
    { id: 'frost', name: 'Frostfade', emoji: '🌫️', price: 11000, idea: 'RNGods', light: ['#047857', '#52525b'], dark: ['#6ee7b7', '#ffffff'], desc: 'A mint name that fades into snow white' },
  ];
  // Teintes réservées au personnel (degrés HSL, bornes comprises), avec une marge de ~12° autour des couleurs relevées dans
  // css/style.css : rubis #9f1239/#e11d48/#fb7185 (≈ 347–353°), ambre/or #b45309/#f59e0b/#fde047 (≈ 26–51°), bleu
  // #1d4ed8/#2563eb/#60a5fa (≈ 213–224°, jusqu’à 245° pour l’indigo). Un gris (saturation < 12 %) n'a pas de teinte : permis (Silver).
  const STAFF_HUES = [[328, 360], [0, 63], [200, 245]];
  const hexHsl = hex => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return null;
    const [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    const h = d === 0 ? 0 : max === r ? 60 * (((g - b) / d) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
    return { h: (h + 360) % 360, s, l };
  };
  // Vrai si cette couleur pourrait passer pour celle du personnel (ou n'est pas une couleur valide) : jamais vendue.
  const staffLike = hex => { const c = hexHsl(hex); return !c || (c.s >= 0.12 && STAFF_HUES.some(([a, b]) => c.h >= a && c.h <= b)); };
  // Filet de sécurité : une couleur ajoutée plus tard dans une teinte du personnel n'entre jamais dans le catalogue
  // (ni en vente, ni portable, ni affichée), même si quelqu'un l'écrit dans la liste ci-dessus.
  const NAME_COLOR_LIST = NAME_COLORS.filter(c => !c.light.concat(c.dark).some(staffLike));
  const nameColorById = new Map(NAME_COLOR_LIST.map(c => [c.id, c]));
  // Bannières : tout en CSS (css/style.css, .pfb-<id>), aucune image. anim : animée (un seul calque en transform ou en
  // opacité, donc peu coûteux) ; figée avec prefers-reduced-motion et le mode performance.
  const BANNERS = [
    { id: 'hills', name: 'Rolling Hills', emoji: '⛰️', price: 6000, idea: 'conner32345', desc: 'Green hills under a soft morning sky' },
    { id: 'candy', name: 'Candy Stripes', emoji: '🍬', price: 8000, idea: 'conner32345', anim: true, desc: 'Sweet pastel stripes that slide by' },
    { id: 'circuit', name: 'Circuit Board', emoji: '🔌', price: 10000, idea: 'conner32345', anim: true, desc: 'Glowing traces on a green circuit board' },
    { id: 'dice', name: 'Lucky Dice', emoji: '🎲', price: 12000, idea: 'conner32345', anim: true, desc: 'Dice pips drifting across purple felt' },
    { id: 'ocean', name: 'Deep Sea', emoji: '🌊', price: 15000, idea: 'conner32345', anim: true, desc: 'Slow waves rolling over the deep blue' },
    { id: 'stars', name: 'Starfield', emoji: '✨', price: 18000, idea: 'conner32345', anim: true, desc: 'A night sky full of twinkling stars' },
    { id: 'horizon', name: 'Neon Horizon', emoji: '🌇', price: 25000, idea: 'conner32345', anim: true, desc: 'A neon sun and a grid rolling to the horizon' },
    { id: 'lava', name: 'Lava Lamp', emoji: '🫧', price: 30000, idea: 'conner32345', anim: true, desc: 'Warm blobs rising and falling in slow motion' },
    { id: 'northern', name: 'Northern Lights', emoji: '🌌', price: 40000, idea: 'conner32345', anim: true, desc: 'Ribbons of green and violet light dancing over snowy peaks' },
    { id: 'rift', name: 'Cosmic Rift', emoji: '🌀', price: 45000, idea: 'conner32345', anim: true, desc: 'A galaxy swirling slowly through a field of stars' },
    // Liste F3 (2026-11-22) : deux bannières animées d'idées de joueurs (css/style.css, .pfb-atom et .pfb-garden). Prix
    // de leurs voisines animées ; elles entrent aussi dans la Style Case (poids 1 / prix).
    { id: 'atom', name: 'Atomic Orbit', emoji: '⚛️', price: 12000, idea: 'Electroproton', anim: true, added: '2026-11-22', desc: 'Electrons orbiting a glowing nucleus on three tilted paths' },
    { id: 'garden', name: 'Garden', emoji: '🌷', price: 15000, idea: 'ivanthecreator', anim: true, added: '2026-11-22', desc: 'A peaceful garden: a fountain, flowers, two frogs and little bugs flying around' },
  ];
  // Fonds d'écran en bannière de profil (Sacha, 2026-11-18) : chaque fond possédé (walls:<id>) peut aussi servir de
  // bannière, sans rien payer de plus. Id « wp-<fond> » ; wall : le fond qu'il faut posséder (vérifié par api/_style.js).
  const WALL_BANNERS = WALLPAPERS.filter(w => !w.hidden && !w.supporter).map(w => ({ id: `wp-${w.id}`, wall: w.id, name: w.name, emoji: w.emoji, desc: w.desc, price: 0 }));
  const bannerById = new Map([...BANNERS, ...WALL_BANNERS].map(b => [b.id, b]));
  // Curseurs (idée de MarkusL4VR, 2026-11-18 : « custom cursors for computers ») : seulement sur un ordinateur (souris),
  // pour soi seul. Dessinés en SVG par le site (js/app.js CURSOR_ART), aucun fichier. Une image fixe : un curseur animé
  // gênerait pour viser. Prix d'une couleur de pseudo unie, ou un peu moins (personne d'autre ne le voit).
  const CURSORS = [
    { id: 'neon', name: 'Neon Arrow', emoji: '💡', price: 2500, idea: 'MarkusL4VR', desc: 'A glowing mint neon arrow' },
    { id: 'pixel', name: 'Pixel Arrow', emoji: '👾', price: 2500, idea: 'MarkusL4VR', desc: 'A chunky 8-bit arrow' },
    { id: 'dice', name: 'Lucky Die', emoji: '🎲', price: 3500, idea: 'MarkusL4VR', desc: 'Point with a tiny die' },
    { id: 'comet', name: 'Comet', emoji: '☄️', price: 4000, idea: 'MarkusL4VR', desc: 'A violet arrow with a starry tail' },
    { id: 'wand', name: 'Magic Wand', emoji: '🪄', price: 5000, idea: 'MarkusL4VR', desc: 'A wand with a sparkling star tip' },
  ];
  const cursorById = new Map(CURSORS.map(c => [c.id, c]));
  // Cadres de photo de profil (idée de Stah, 2026-11-18) : un anneau autour de la photo (ou de la lettre) du joueur,
  // partout où elle s'affiche (profil, chats, classements). Tout en CSS (css/style.css, .avf-<id>), animé par un seul
  // calque qui tourne ou pulse, figé avec prefers-reduced-motion. Jamais les teintes du personnel (rubis, or, bleu) :
  // un cadre ne doit pas faire passer quelqu'un pour un modérateur.
  const FRAMES = [
    { id: 'mint', name: 'Mint Ring', emoji: '🌿', price: 4000, idea: 'Stah', desc: 'A clean mint green ring' },
    { id: 'toxic', name: 'Toxic Pulse', emoji: '🧪', price: 7000, idea: 'Stah', anim: true, desc: 'A lime ring that glows and pulses' },
    { id: 'orbit', name: 'Orbit', emoji: '🪐', price: 9000, idea: 'Stah', anim: true, desc: 'A little moon circles your picture' },
    { id: 'galaxy', name: 'Galaxy Swirl', emoji: '🌌', price: 12000, idea: 'Stah', anim: true, desc: 'Violet and teal light swirling around' },
    { id: 'frost', name: 'Frost Sparkle', emoji: '❄️', price: 15000, idea: 'Stah', anim: true, desc: 'An icy ring with twinkling sparkles' },
    // Plus de choix (Sacha, 2026-11-18) : un anneau dont on choisit la couleur, et quatre cadres de plus.
    { id: 'ring', name: 'Color Ring', emoji: '🎨', price: 6000, pick: true, desc: 'A plain ring in the colour you pick, change it any time' },
    { id: 'pixel', name: 'Pixel Ring', emoji: '👾', price: 8000, anim: true, desc: 'A chunky 8-bit ring with lights running around it' },
    { id: 'vine', name: 'Leafy Vine', emoji: '🌱', price: 10000, anim: true, desc: 'A green vine with leaves that sway' },
    { id: 'comet', name: 'Comet', emoji: '☄️', price: 14000, anim: true, desc: 'A violet ring with a comet racing around it' },
    { id: 'neon', name: 'Neon Tube', emoji: '💡', price: 18000, anim: true, desc: 'A cyan and pink neon tube that hums and flickers' },
  ];
  // Couleurs de l'anneau « ring » : jamais les teintes du personnel (staffLike, vérifié au chargement plus bas). Porter
  // « ring-<couleur> » demande seulement d'avoir acheté « ring » (of) ; ces variantes ne sont jamais vendues à part.
  const RING_COLORS = [['lime', 'Lime', '#a3e635'], ['mint', 'Mint', '#34d399'], ['jade', 'Jade', '#059669'], ['teal', 'Teal', '#14b8a6'], ['cyan', 'Cyan', '#22d3ee'], ['sky', 'Sky', '#38bdf8'],
    ['violet', 'Violet', '#8b5cf6'], ['purple', 'Purple', '#a855f7'], ['fuchsia', 'Fuchsia', '#d946ef'], ['white', 'White', '#fafafa'], ['silver', 'Silver', '#a1a1aa'], ['onyx', 'Onyx', '#27272a']]
    .filter(([, , hex]) => !staffLike(hex)).map(([c, name, hex]) => ({ id: `ring-${c}`, of: 'ring', name: `Color Ring (${name})`, color: name, hex, emoji: '🎨', price: 0 }));
  const frameById = new Map([...FRAMES, ...RING_COLORS].map(f => [f.id, f]));
  // Genres pour l'API (action « buystyle » / « style ») : la carte du catalogue et le préfixe du membre dans pf:<id>.
  // list : le nom du champ dans l'état de la boutique (api/_style.js stateView).
  const STYLE_KINDS = { color: { map: nameColorById, tag: 'c', owners: 'ncol', list: 'colors' }, banner: { map: bannerById, tag: 'b', owners: 'banner', list: 'banners' },
    cursor: { map: cursorById, tag: 'u', owners: 'cursor', list: 'cursors' }, frame: { map: frameById, tag: 'f', owners: 'frame', list: 'frames' } };
  const styleItem = (kind, id) => (STYLE_KINDS[kind] && STYLE_KINDS[kind].map.get(String(id || ''))) || null;
  const KIND_MAPS = { skins: byId, walls: wallById, buttons: buttonById, sounds: soundById, emotes: emoteById };
  const kindItem = (kind, id) => (KIND_MAPS[kind] && KIND_MAPS[kind].get(id)) || null;
  // Gain d'un encaissement (audit ponytail du 2026-11-25) : Math.floor(100 * 1.13) donne 112 à cause des virgules
  // flottantes. Arrondi au millionième d'abord, puis vers le bas : le serveur et le bouton « Cash out » disent pareil.
  // Clé d'unicité d'un pseudo, la même pour le serveur (api/_lib.js) et la page (audit ponytail du 2026-11-25 : la page
  // utilisait NFD sans repli, le serveur NFKD avec repli ; « ___ » → « ... » coûtait 5 000 pièces sans confirmation).
  const nameKey = name => { const key = String(name).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); return key || String(name).toLowerCase().replace(/\s+/g, ''); };
  const cashout = (bet, mult) => Math.floor(Math.round(bet * mult * 1e6) / 1e6);
  const api = { nameKey, cashout, CURSORS, cursorById, FRAMES, frameById, RING_COLORS, WALL_BANNERS, NAME_COLORS: NAME_COLOR_LIST, nameColorById, BANNERS, bannerById, STYLE_KINDS, styleItem, STAFF_HUES, staffLike, hexHsl, WINTER_ITEMS, exclusive, kindItem, FINISHES, SHOPAHOLIC_SPEED, EVENTS, eventById, ROLL_TIERS, ROLL_FULL, rollRate, rollPayAt, rollPay, RENAME_PRICE, AVATAR_PRICE, PRESTIGE, prestigeById, IDEA_SHARE, KEY_OPENS, collectible, collectibleSets, WALLPAPERS, wallById, COLLAB_LIVE, FISHER, SUPPORTER, FUND_GOAL, GOOGLE_BONUS, SPEED, speedLevel, speedFactor, COINS, HARD_COINS, DUEL_WIN_COINS, SKINS, OWNER, byId, resolve, earned, balance, rankedWins, CASES, caseById, casePool, caseOdds, caseItem, caseRarity, MIX_CASES, MYSTERY_KINDS, MIX_KINDS, mixPool, mixItem, mixRarity, splitKey, caseOpen, eventOf, STYLE_RARITIES, WALL_RARITIES, BTN_RARITIES, SND_RARITIES, EMO_RARITIES, drawCase, DUPLICATE_REFUND, duplicateRefund, STAKES, RARITIES, rarityOf, BUTTONS, buttonById, MATCH, buttonLook, SOUNDS, soundById, soundPack, BASE_EMOTES, EMOTES, emoteById };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RNGShop = api;
})(typeof window !== 'undefined' ? window : globalThis);
