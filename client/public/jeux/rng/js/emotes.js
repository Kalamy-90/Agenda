/* RNG∞ — émotes spéciales (celles qu'on achète dans la boutique : catalogue et prix dans js/shop.js, EMOTES).
 * Comme les six émotes de base depuis le 2026-11-18 (avant : des images dans img/emotes/), elles sont dessinées en SVG et animées : la même
 * mascotte, un dé crème aux gros contours dans un écusson à huit pans. Les parties qui bougent portent la classe
 * « em » et une classe d'animation (css/premium.css : elles ne tournent que dans une bulle de réaction, au survol du
 * bouton, ou dans la boutique).
 *   RNGEmotes.svg('gg')   → le dessin, à poser dans un élément .emote.emote-svg
 */
(function (root) {
  'use strict';

  const INK = '#231a14';
  const S = `stroke="${INK}" stroke-linejoin="round" stroke-linecap="round"`;
  // L'écusson : huit pans, un liseré plus clair, le bas assombri pour le volume.
  const badge = (base, rim) => `
    <polygon points="30,5 70,5 95,30 95,70 70,95 30,95 5,70 5,30" fill="${base}" ${S} stroke-width="4"/>
    <polygon points="33,12 67,12 88,33 88,67 67,88 33,88 12,67 12,33" fill="none" stroke="${rim}" stroke-width="3" stroke-linejoin="round"/>
    <polygon points="5,58 95,58 95,70 70,95 30,95 5,70" fill="#000" opacity=".16"/>`;
  // Le dé : face crème, ombre en bas, reflet en haut à gauche.
  const cube = (face = '#fff6e6', shade = '#ead9bd') => `
    <ellipse cx="50" cy="78" rx="21" ry="4.5" fill="#000" opacity=".2"/>
    <rect x="24" y="24" width="52" height="50" rx="14" fill="${face}" ${S} stroke-width="3.5"/>
    <path d="M27 60 Q50 71 73 60 V61 A11 11 0 0 1 62 72 H38 A11 11 0 0 1 27 61 Z" fill="${shade}"/>
    <ellipse cx="38" cy="33" rx="9" ry="3.6" fill="#fff" opacity=".85" transform="rotate(-18 38 33)"/>`;
  const arcEyes = (y, up) => [36, 56].map(x => `<path d="M${x} ${y} q5 ${up ? -7 : 6} 10 0" fill="none" ${S} stroke-width="3.5"/>`).join('');
  const roundEyes = (r, pr, dx = 0, dy = 0) => [40, 60].map(x => `<circle cx="${x}" cy="46" r="${r}" fill="#fff" ${S} stroke-width="3"/><circle cx="${x + dx}" cy="${46 + dy}" r="${pr}" fill="${INK}"/>`).join('');
  const smile = (open = 14) => `<path d="M38 56 Q50 ${56 + open} 62 56 Z" fill="#7a1f2b" ${S} stroke-width="3"/><path d="M44 ${59 + open * .25} Q50 ${61 + open * .5} 56 ${59 + open * .25} Q50 ${57 + open * .2} 44 ${59 + open * .25}Z" fill="#ff7b8a"/>`;
  const heart = (x, y, s, cls = '', style = '') => `<path class="em ${cls}" style="${style}" d="M${x} ${y + s * .9} C${x - s * 1.5} ${y - s * .2} ${x - s * .6} ${y - s * 1.1} ${x} ${y - s * .3} C${x + s * .6} ${y - s * 1.1} ${x + s * 1.5} ${y - s * .2} ${x} ${y + s * .9}Z" fill="#ff3b6b" ${S} stroke-width="2.4"/>`;
  const coin = (x, y, r, cls = '', style = '') => `<g class="em ${cls}" style="${style}"><circle cx="${x}" cy="${y}" r="${r}" fill="#fbbf24" ${S} stroke-width="2.6"/><text x="${x}" y="${y + r * .42}" text-anchor="middle" font-size="${r * 1.25}" font-weight="900" font-family="Inter, system-ui, sans-serif" fill="#7a4a00">$</text></g>`;
  const puff = (x, y, cls, style) => `<g class="em ${cls}" style="${style}"><circle cx="${x}" cy="${y}" r="6" fill="#fff" ${S} stroke-width="2.4"/><circle cx="${x + 6}" cy="${y - 3}" r="4.5" fill="#fff" ${S} stroke-width="2.4"/><circle cx="${x + 2}" cy="${y - 1}" r="4.2" fill="#fff"/></g>`;
  // Un billet vertical, pivot en bas au milieu (pour l'éventail) : vert, cadre clair, « $ » au centre.
  const bill = (x, y, cls = '', style = '', k = 1) => `<g class="em ${cls}" style="${style}"><rect x="${x - 9 * k}" y="${y - 30 * k}" width="${18 * k}" height="${30 * k}" rx="${2.6 * k}" fill="#22c55e" ${S} stroke-width="2.6"/><rect x="${x - 6 * k}" y="${y - 27 * k}" width="${12 * k}" height="${24 * k}" rx="${1.6 * k}" fill="none" stroke="#bbf7d0" stroke-width="1.5"/><text x="${x}" y="${y - 10.5 * k}" text-anchor="middle" font-size="${12 * k}" font-weight="900" font-family="Inter, system-ui, sans-serif" fill="#14532d">$</text></g>`;
  // Chaussure de randonnée vue de côté, pointe vers la droite, talon vers x = 52 (Let's Go) : semelle crantée sombre,
  // semelle intermédiaire claire, tige en cuir, col rembourré, pare-pierres au bout et lacets rouges.
  const boot = leather => `
    <path d="M55 92 v2.2 h3.4 v-2.2 M61.5 92 v2.2 h3.4 v-2.2 M68 92 v2.2 h3.4 v-2.2 M74.5 92 v2.2 h3.4 v-2.2 M81 92 v1.6 h3 v-1.6" fill="${INK}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M50 86 H84 Q87.5 86 87.5 89 Q87.5 92 84 92 H53 Q50 92 50 89 Z" fill="#2b211b" ${S} stroke-width="2.6"/>
    <path d="M50.5 82.5 H84.5 Q87 82.5 87 86 H50.5 Z" fill="#f1dfbd" ${S} stroke-width="2.4"/>
    <path d="M52 82.5 V55 Q52 50.5 56.5 50.5 H64 Q68.5 50.5 68.5 55 L69 63 Q80.5 64 85 73.5 Q86.6 77.5 85.6 82.5 Z" fill="${leather}" ${S} stroke-width="2.8"/>
    <path d="M75.5 66.5 Q83 69 85 73.5 Q86.6 77.5 85.6 82.5 H75.5 Z" fill="#5c3412" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M51.5 56 Q51.5 49.5 56.5 49.5 H64 Q69 49.5 69 56 Z" fill="#c2410c" ${S} stroke-width="2.6"/>
    <path d="M62.5 58.5 l6.5 1.4 M63 62.5 l6.5 1.6 M65 66.2 l6.2 2.4 M68.5 69.6 l5.5 3" stroke="#ef4444" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M56 59 V79" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".3"/>`;
  // Nuage de poussière de chemin (Let's Go) : trois boules beiges.
  const dust = (x, y, cls) => `<g class="em ${cls}"><circle cx="${x}" cy="${y}" r="5.6" fill="#ecd9b4" ${S} stroke-width="2.4"/><circle cx="${x - 6}" cy="${y + 2}" r="4.2" fill="#ecd9b4" ${S} stroke-width="2.4"/><circle cx="${x + 5.5}" cy="${y + 2.2}" r="3.6" fill="#ecd9b4" ${S} stroke-width="2.4"/><circle cx="${x - 1}" cy="${y + 1.5}" r="4.4" fill="#ecd9b4"/><circle cx="${x + 3}" cy="${y + 1.8}" r="3" fill="#ecd9b4"/></g>`;
  // Bouffée de neige (Summit Flag) : trois boules blanches, un peu bleutées dessous.
  const snowPuff = (x, y, cls) => `<g class="em ${cls}"><circle cx="${x}" cy="${y}" r="4.6" fill="#fff" ${S} stroke-width="2.2"/><circle cx="${x - 5}" cy="${y + 1.8}" r="3.4" fill="#fff" ${S} stroke-width="2.2"/><circle cx="${x + 4.6}" cy="${y + 2}" r="3" fill="#fff" ${S} stroke-width="2.2"/><circle cx="${x - .5}" cy="${y + 1.4}" r="3.6" fill="#fff"/><circle cx="${x + 2.6}" cy="${y + 1.8}" r="2.4" fill="#e0f2fe"/></g>`;
  const wrap = body =>`<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${body}</svg>`;

  const DRAW = {
    // Supporter (cadeau aux joueurs qui ont contribué à la cagnotte, 2026-11-08) : écusson or rose comme le skin, le dé
    // ferme les yeux de bonheur, joues roses, et tient devant lui un grand cœur qui bat (deux coups puis un temps) ;
    // de petits cœurs or rose montent autour.
    supporter: () => wrap(`${badge('#d48a7e', '#ffe1d6')}
      ${heart(17, 30, 3.6, 'em-float', 'animation-delay:.2s')}${heart(83, 26, 4.2, 'em-float', 'animation-delay:.9s')}${heart(80, 60, 3, 'em-float', 'animation-delay:1.5s')}
      <g class="em em-bounce">${cube()}${arcEyes(42, true)}
        <ellipse cx="33" cy="51" rx="5" ry="3" fill="#ff8fa3" opacity=".75"/><ellipse cx="67" cy="51" rx="5" ry="3" fill="#ff8fa3" opacity=".75"/>
        <path d="M45 51 Q50 55 55 51" fill="none" ${S} stroke-width="3"/></g>
      <g class="em em-beat">
        <path d="M50 86 C31 74 30 59 40 56 C45 54.5 49 57 50 61 C51 57 55 54.5 60 56 C70 59 69 74 50 86Z" fill="#fb7185" ${S} stroke-width="3.2"/>
        <path d="M41 61 C43 59 46 59.5 47 62" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".85"/>
        <circle cx="34" cy="68" r="5.2" fill="#fff6e6" ${S} stroke-width="2.8"/><circle cx="66" cy="68" r="5.2" fill="#fff6e6" ${S} stroke-width="2.8"/></g>`),
    // GG : yeux rieurs, pouce levé qui se balance, pastille « GG » qui saute.
    gg: () => wrap(`${badge('#2563eb', '#93c5fd')}
      <g class="em em-bounce">${cube()}${arcEyes(47, true)}${smile(13)}
        <g class="em em-thumb"><rect x="77" y="38" width="9" height="17" rx="4.5" fill="#fff6e6" ${S} stroke-width="3"/><rect x="72" y="50" width="18" height="16" rx="6" fill="#fff6e6" ${S} stroke-width="3"/></g></g>
      <g class="em em-pop"><rect x="6" y="6" width="34" height="20" rx="7" fill="#fde047" ${S} stroke-width="3"/><text x="23" y="21.5" text-anchor="middle" font-size="14" font-weight="900" font-family="Inter, system-ui, sans-serif" fill="${INK}">GG</text></g>`),
    // EZ (idée de G8_floppa, 2026-11-12, « same as GG with another text ») : le dessin de GG, mais l'air content de lui
    // (paupières mi-closes, un sourcil levé, sourire en coin), écusson orange et pastille verte « EZ » qui saute.
    ez: () => wrap(`${badge('#ea580c', '#fdba74')}
      <g class="em em-bounce">${cube()}
        ${[40, 60].map(x => `<circle cx="${x}" cy="45" r="6" fill="#fff" ${S} stroke-width="3"/><circle cx="${x + 1.5}" cy="46.5" r="2.4" fill="${INK}"/><path d="M${x - 6.5} 44.5 Q${x} 38.5 ${x + 6.5} 44.5 Z" fill="#fff6e6" ${S} stroke-width="3"/>`).join('')}
        <path d="M34 36 Q40 33 46 35" fill="none" ${S} stroke-width="3.2"/><path d="M54 33 Q60 28 66 32" fill="none" ${S} stroke-width="3.2"/>
        <path d="M42 57 Q52 61 60 53" fill="none" ${S} stroke-width="3.4"/>
        <g class="em em-thumb"><rect x="77" y="38" width="9" height="17" rx="4.5" fill="#fff6e6" ${S} stroke-width="3"/><rect x="72" y="50" width="18" height="16" rx="6" fill="#fff6e6" ${S} stroke-width="3"/></g></g>
      <g class="em em-pop"><rect x="6" y="6" width="34" height="20" rx="7" fill="#a3e635" ${S} stroke-width="3"/><text x="23" y="21.5" text-anchor="middle" font-size="14" font-weight="900" font-family="Inter, system-ui, sans-serif" fill="${INK}">EZ</text></g>`),
    // Zzz : il dort, respire doucement, les Z montent.
    sleep: () => wrap(`${badge('#4338ca', '#a5b4fc')}
      <g class="em em-breathe">${cube()}${arcEyes(46, false)}<ellipse cx="50" cy="61" rx="4" ry="5" fill="#7a1f2b" ${S} stroke-width="2.6"/>
        <path d="M30 26 Q50 6 70 26 Z" fill="#60a5fa" ${S} stroke-width="3"/><circle cx="72" cy="27" r="5" fill="#fff" ${S} stroke-width="2.6"/></g>
      ${[[74, 30, 15, 0], [82, 20, 12, .5], [89, 12, 9, 1]].map(([x, y, s, d]) => `<text class="em em-z" style="animation-delay:${d}s" x="${x}" y="${y}" text-anchor="middle" font-size="${s}" font-weight="900" font-family="Inter, system-ui, sans-serif" fill="#fff" ${S} stroke-width="1.2" paint-order="stroke">Z</text>`).join('')}`),
    // Ouf : regard inquiet, bouche qui tremble, une grosse goutte de sueur qui glisse.
    sweat: () => wrap(`${badge('#0d9488', '#5eead4')}
      <g class="em em-tremble">${cube()}${roundEyes(6.2, 2.2, -1.6, 1)}
        <path d="M33 37 L45 40" fill="none" ${S} stroke-width="3"/><path d="M67 37 L55 40" fill="none" ${S} stroke-width="3"/>
        <path d="M40 62 q3 -5 6.5 0 t6.5 0 t6.5 0" fill="none" ${S} stroke-width="3.2"/></g>
      <path class="em em-drop" d="M76 26 C82 36 84 40 76 44 C68 40 70 36 76 26Z" fill="#7dd3fc" ${S} stroke-width="2.6"/>`),
    // Love : des cœurs à la place des yeux, et d'autres qui s'envolent.
    love: () => wrap(`${badge('#db2777', '#f9a8d4')}
      <g class="em em-bounce">${cube()}${heart(40, 46, 6.2, 'em-pulse')}${heart(60, 46, 6.2, 'em-pulse', 'animation-delay:.15s')}${smile(15)}</g>
      ${heart(16, 34, 4.4, 'em-float')}${heart(84, 28, 5, 'em-float', 'animation-delay:.7s')}${heart(78, 62, 3.6, 'em-float', 'animation-delay:1.3s')}`),
    // Rage : tout rouge, sourcils froncés, dents serrées, il tremble et fume.
    rage: () => wrap(`${badge('#b91c1c', '#fca5a5')}
      ${puff(22, 24, 'em-steam', '')}${puff(70, 22, 'em-steam', 'animation-delay:.45s')}
      <g class="em em-shake">${cube('#ff7a66', '#e2523f')}${roundEyes(5, 2.3, 0, 1.2)}
        <path d="M31 35 L47 42" fill="none" ${S} stroke-width="4.2"/><path d="M69 35 L53 42" fill="none" ${S} stroke-width="4.2"/>
        <rect x="37" y="56" width="26" height="11" rx="3.5" fill="#fff" ${S} stroke-width="3"/><path d="M43.5 56 V67 M50 56 V67 M56.5 56 V67" fill="none" stroke="${INK}" stroke-width="2"/></g>
      <path class="em em-pulse" d="M80 40 l6 3 M86 40 l-6 3 M83 37 v9" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`),
    // Clown : perruque aux deux couleurs, nez rouge qui pouette, grand sourire maquillé.
    clown: () => wrap(`${badge('#f59e0b', '#fde68a')}
      <g class="em em-wobble">${[[22, 30, '#ef4444'], [17, 43, '#f97316'], [24, 55, '#ef4444'], [78, 30, '#3b82f6'], [83, 43, '#8b5cf6'], [76, 55, '#3b82f6']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="9" fill="${c}" ${S} stroke-width="3"/>`).join('')}</g>
      ${cube()}
      ${[40, 60].map(x => `<path d="M${x} 36 L${x + 4} 46 L${x} 56 L${x - 4} 46Z" fill="#60a5fa"/><circle cx="${x}" cy="46" r="3.2" fill="${INK}"/>`).join('')}
      <path d="M33 57 Q50 79 67 57 Q50 64 33 57Z" fill="#fff" ${S} stroke-width="3"/><path d="M38 60 Q50 73 62 60 Q50 65 38 60Z" fill="#ef4444"/>
      <g class="em em-honk"><circle cx="50" cy="52" r="6.5" fill="#ef4444" ${S} stroke-width="3"/><circle cx="48" cy="50" r="1.8" fill="#fff" opacity=".9"/></g>`),
    // Rich : des pièces à la place des yeux, qui tournent ; la langue tirée ; il pleut des pièces.
    money: () => wrap(`${badge('#15803d', '#86efac')}
      ${coin(16, 22, 6, 'em-fall', '')}${coin(86, 30, 5, 'em-fall', 'animation-delay:.6s')}${coin(80, 12, 4.4, 'em-fall', 'animation-delay:1.1s')}
      <g class="em em-bounce">${cube()}${coin(40, 46, 7.4, 'em-spinx')}${coin(60, 46, 7.4, 'em-spinx', 'animation-delay:.2s')}
        <path d="M37 57 Q50 71 63 57 Z" fill="#7a1f2b" ${S} stroke-width="3"/><path d="M45 62 Q50 76 55 62 Z" fill="#ff7b8a" ${S} stroke-width="2.4"/></g>`),
    // Money Spread (idée de finnnnn, 2026-10-24) : l'air content de lui (paupières mi-closes, sourire en coin), il étale
    // un éventail de cinq billets qui s'ouvre et se referme, et deux billets s'envolent sur les côtés, derrière lui (jamais devant les yeux). Au repos, l'éventail est ouvert.
    spread: () => wrap(`${badge('#ca8a04', '#fde68a')}
      ${bill(50, 88, 'em-toss', 'animation-delay:.3s', .7)}${bill(50, 88, 'em-toss em-toss-r', 'animation-delay:1s', .7)}
      <g class="em em-bounce">${cube()}
        ${[40, 60].map(x => `<circle cx="${x}" cy="43" r="6" fill="#fff" ${S} stroke-width="3"/><circle cx="${x + 1.5}" cy="44.5" r="2.4" fill="${INK}"/><path d="M${x - 6.5} 42.5 Q${x} 36.5 ${x + 6.5} 42.5 Z" fill="#fff6e6" ${S} stroke-width="3"/>`).join('')}
        <path d="M34 33 Q40 29 46 32" fill="none" ${S} stroke-width="3.2"/><path d="M54 32 Q60 27 66 31" fill="none" ${S} stroke-width="3.2"/>
        <path d="M42 54 Q51 58 59 51" fill="none" ${S} stroke-width="3.4"/></g>
      ${[-48, -24, 0, 24, 48].map((a, i) => bill(50, 94, 'em-fan', `--fan:${a}deg;animation-delay:${i * .04}s`)).join('')}`),
    // Mind blown : les yeux ronds, la bouche ouverte, et le dessus de la tête qui explose.
    mindblown: () => wrap(`${badge('#7c3aed', '#c4b5fd')}
      ${cube()}<path d="M26 31 l7 -5 l6 6 l7 -7 l6 7 l7 -6 l7 6 l8 -4 V20 H26 Z" fill="#7c3aed" stroke="none"/><path d="M26 31 l7 -5 l6 6 l7 -7 l6 7 l7 -6 l7 6 l8 -4" fill="none" ${S} stroke-width="3"/>
      ${roundEyes(7, 1.7)}<ellipse cx="50" cy="63" rx="5" ry="6.5" fill="#7a1f2b" ${S} stroke-width="3"/>
      <g class="em em-burst">${[[50, 14, 10, '#fde047'], [37, 18, 7.5, '#fb923c'], [63, 18, 7.5, '#fb923c'], [44, 8, 6, '#fff'], [57, 9, 6, '#fff']].map(([x, y, r, c]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" ${S} stroke-width="2.6"/>`).join('')}</g>
      ${[[14, 16, -30], [86, 16, 30], [10, 34, -70], [90, 34, 70]].map(([x, y, a], i) => `<g transform="rotate(${a} ${x} ${y})"><path class="em em-ray" style="animation-delay:${i * .12}s" d="M${x} ${y} l0 -8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>`).join('')}`),
    // Super confused (idée de finnnnn, 2026-10-22) : la tête penchée qui oscille, un œil grand et l'autre petit, la
    // bouche en zigzag, et trois points d'interrogation qui montent l'un après l'autre.
    confused: () => wrap(`${badge('#0d9488', '#99f6e4')}
      <g class="em em-tilt">${cube()}
        <circle cx="40" cy="45" r="7.5" fill="#fff" ${S} stroke-width="3"/><circle cx="42" cy="44" r="2.6" fill="${INK}"/>
        <circle cx="61" cy="47" r="4.2" fill="#fff" ${S} stroke-width="3"/><circle cx="60" cy="48" r="1.7" fill="${INK}"/>
        <path d="M34 36 L46 34" fill="none" ${S} stroke-width="3.6"/><path d="M55 40 Q61 34 67 39" fill="none" ${S} stroke-width="3.6"/>
        <path d="M38 62 l4 -3 l4 3 l4 -3 l4 3 l4 -3 l4 3" fill="none" ${S} stroke-width="3.2"/></g>
      ${[[17, 30, 22, 0], [84, 26, 19, .5], [80, 50, 14, 1]].map(([x, y, f, d]) => `<text class="em em-float" style="animation-delay:${d}s" x="${x}" y="${y}" text-anchor="middle" font-size="${f}" font-weight="900" font-family="system-ui, sans-serif" fill="#fde047" stroke="${INK}" stroke-width="1.8" paint-order="stroke">?</text>`).join('')}`),
    // Hungry (idée de Monokromati, 2026-11-01) : les yeux brillants levés vers le repas, la bouche ouverte, la langue
    // qui pend, un filet de bave qui s'allonge et une goutte qui tombe ; il tient une fourchette et un couteau qu'il
    // tape à tour de rôle sur la table (en avant, devant le dé : on les voit en entier).
    hungry: () => wrap(`${badge('#ea580c', '#fed7aa')}
      <g class="em em-bounce">${cube()}
        ${[40, 60].map(x => `<circle cx="${x}" cy="44" r="7" fill="#fff" ${S} stroke-width="3"/><circle cx="${x + .6}" cy="41.5" r="3.4" fill="${INK}"/><circle cx="${x + 1.8}" cy="40" r="1.3" fill="#fff"/><circle cx="${x - .6}" cy="43.6" r=".7" fill="#fff"/>`).join('')}
        <path d="M33 33 Q39 29 45 33" fill="none" ${S} stroke-width="3"/><path d="M55 33 Q61 29 67 33" fill="none" ${S} stroke-width="3"/>
        <path d="M38 55 Q50 72 62 55 Z" fill="#7a1f2b" ${S} stroke-width="3"/>
        <path d="M44 60 Q50 74 56 60 Q50 63 44 60 Z" fill="#ff7b8a" ${S} stroke-width="2.4"/>
        <path class="em em-drool" d="M59 59 C61 64 60.5 69 59.6 73 C58.6 69 58 64 59 59 Z" fill="#bae6fd" stroke="#38bdf8" stroke-width="1.4"/></g>
      <path class="em em-drip" d="M59.6 74 C62 78 62.4 80.5 59.6 82 C56.8 80.5 57.2 78 59.6 74 Z" fill="#7dd3fc" ${S} stroke-width="2"/>
      <g class="em em-chop">
        <rect x="13" y="50" width="6" height="32" rx="3" fill="#cbd5e1" ${S} stroke-width="2.6"/>
        <path d="M9 22 V36 Q9 44 16 44 Q23 44 23 36 V22" fill="none" ${S} stroke-width="2.6"/>
        <path d="M9 22 V36 Q9 44 16 44 Q23 44 23 36 V22 M13.7 22 V34 M18.3 22 V34" fill="none" stroke="#e2e8f0" stroke-width="1.6" stroke-linecap="round"/>
        <rect x="14" y="42" width="4" height="10" fill="#cbd5e1" ${S} stroke-width="2.2"/></g>
      <g class="em em-chop" style="animation-delay:.6s">
        <rect x="81" y="54" width="6" height="28" rx="3" fill="#92400e" ${S} stroke-width="2.6"/>
        <path d="M81 55 V26 Q81 20 87 18 Q91 28 89 40 Q88 50 87 55 Z" fill="#e2e8f0" ${S} stroke-width="2.6"/>
        <path d="M84 24 V50" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".8"/></g>`),
    // Disappointed (idée d'Arlo, 2026-11-11) : écusson gris-bleu, paupières tombantes et regard vers le bas, sourcils
    // relevés au milieu, petite moue ; il s'affaisse en soupirant et un petit nuage de soupir s'échappe.
    disappointed: () => wrap(`${badge('#64748b', '#cbd5e1')}
      <g class="em em-sigh">${cube()}
        ${[40, 60].map(x => `<circle cx="${x}" cy="46" r="6.2" fill="#fff" ${S} stroke-width="3"/><circle cx="${x}" cy="49" r="2.4" fill="${INK}"/><path d="M${x + 6.6} 46 A6.6 6.6 0 0 0 ${x - 6.6} 46 Z" fill="#fff6e6" ${S} stroke-width="3"/>`).join('')}
        <path d="M33 37 L45 33" fill="none" ${S} stroke-width="3.2"/><path d="M67 37 L55 33" fill="none" ${S} stroke-width="3.2"/>
        <path d="M42 64 Q50 58 58 64" fill="none" ${S} stroke-width="3.4"/></g>
      ${puff(68, 66, 'em-steam', 'animation-duration:2.4s !important;animation-delay:.9s')}`),
    // Let's Go (récompense exclusive de la route XP, niveau 3, Sacha, 2026-11-11) : le dé, l'air décidé, se tient sur
    // deux chaussures de randonnée ; la droite se lève (la pointe d'abord), frappe le sol, un petit nuage de poussière
    // part des deux côtés, le dé rebondit et la pancarte en bois « GO! » sursaute. Au repos : les deux pieds posés.
    letsgo: () => wrap(`${badge('#4d7c0f', '#d9f99d')}
      <ellipse cx="50" cy="92" rx="36" ry="3.6" fill="#000" opacity=".25"/>
      <g transform="translate(100 0) scale(-1 1)">${boot('#9a5b1f')}</g>
      <g class="em em-go-boot">${boot('#b4691f')}</g>
      <g class="em em-go-body"><g transform="translate(10 -9.5) scale(.8)">${cube()}${arcEyes(45, true)}${smile(15)}
        <path d="M33 34 L45 37" fill="none" ${S} stroke-width="3.2"/><path d="M67 34 L55 37" fill="none" ${S} stroke-width="3.2"/></g></g>
      ${dust(46, 88, 'em-go-dust em-go-dust-l')}${dust(91, 87, 'em-go-dust')}
      <g class="em em-go-sign">
        <path d="M3 5 H29 L37.5 13.5 L29 22 H3 Z" fill="#d6a35c" ${S} stroke-width="3"/>
        <path d="M6 9 Q17 7.5 27 9.5 M6 18 Q16 19.5 26 17.5" fill="none" stroke="#9a6a32" stroke-width="1.2" stroke-linecap="round"/>
        <text x="18" y="18" text-anchor="middle" font-size="12" font-weight="900" font-family="Inter, system-ui, sans-serif" fill="#4a2a10">GO!</text></g>`),
    // Summit Flag (récompense exclusive de la route XP, niveau 40, Sacha, 2026-11-11, phase 2) : écusson bleu ciel, un pic
    // enneigé devant une montagne lointaine ; le dé, bonnet de laine et joues rougies par le froid, se tient au sommet.
    // Le drapeau se lève (replié), se plante dans la neige d'un coup sec (bouffée de neige des deux côtés, le dé
    // s'écrase puis saute de joie), puis se déroule et claque au vent avant de se poser. Au repos : planté et déployé.
    summitflag: () => wrap(`${badge('#0284c7', '#bae6fd')}
      <path d="M62 76 L79 47 L92 66 L87 76 Z" fill="#bfdbfe" ${S} stroke-width="2.4"/><path d="M79 47 L84.6 55.4 L81.5 54 L78.6 57 L75.6 53.6 Z" fill="#fff" ${S} stroke-width="2"/>
      <path d="M26 89 L43 60 Q52 50 64 57 L84 79 L76 89 Z" fill="#94a3b8" ${S} stroke-width="3"/>
      <path d="M64 57 L84 79 L76 89 H64 Q69 72 61 60 Z" fill="#475569" opacity=".35"/>
      <path d="M43 60 Q52 50 64 57 L71 64.5 L67 67.4 L63 63.6 L58.4 68 L54 63.6 L48.6 67.6 L44.6 63 L39 65.5 Z" fill="#f8fafc" ${S} stroke-width="2.6"/>
      <path d="M24 89 Q32 82 41 86.5 Q51 80.5 61 85.5 Q70 81 78 88 L71 95 H29 Z" fill="#f8fafc" ${S} stroke-width="2.6"/>
      ${[[20, 30, 0], [33, 22, .5], [86, 44, 1]].map(([x, y, d]) => `<circle class="em em-fall" style="animation-delay:${d}s;animation-duration:2.2s !important" cx="${x}" cy="${y}" r="1.8" fill="#fff" stroke="${INK}" stroke-width="1"/>`).join('')}
      <g class="em em-sf-body"><g transform="translate(20 10.5) scale(.6)">${cube()}${arcEyes(48, true)}${smile(13)}
        <ellipse cx="32" cy="55" rx="5" ry="3" fill="#ff8fa3" opacity=".8"/><ellipse cx="68" cy="55" rx="5" ry="3" fill="#ff8fa3" opacity=".8"/>
        <path d="M27 33 Q50 2 73 33 Z" fill="#ef4444" ${S} stroke-width="3.4"/><rect x="25" y="28" width="50" height="10" rx="4.5" fill="#fca5a5" ${S} stroke-width="3.2"/>
        <path d="M33 29 v8 M41 29 v8 M50 29 v8 M59 29 v8 M67 29 v8" stroke="#ef4444" stroke-width="2" opacity=".6"/><circle cx="50" cy="12" r="6" fill="#fff" ${S} stroke-width="3"/></g></g>
      <g class="em em-sf-pole">
        <rect x="67" y="18" width="3" height="45" rx="1.2" fill="#e5e7eb" ${S} stroke-width="2"/>
        <g class="em em-sf-flag"><path d="M69.5 20.5 Q74 18 78.5 20.5 T87.5 20.5 V33.5 Q83 36 78.5 33.5 T69.5 33.5 Z" fill="#f97316" ${S} stroke-width="2.4"/>
          <path d="M78.5 22.6 l1.2 2.6 2.8 .3 -2.1 1.9 .6 2.8 -2.5 -1.4 -2.5 1.4 .6 -2.8 -2.1 -1.9 2.8 -.3 Z" fill="#fff" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/></g>
        <circle cx="68.5" cy="17" r="2.6" fill="#fbbf24" ${S} stroke-width="1.8"/></g>
      ${snowPuff(63, 65, 'em-sf-puff em-sf-puff-l')}${snowPuff(76, 63, 'em-sf-puff')}`),
    // Snowman (Winter Festival, étape 2 de la Winter Road, Sacha, 2026-11-12) : écusson bleu glacier, nuit de neige. Le
    // bonhomme de neige a pour tête le dé de la mascotte (bonnet vert à pompon, nez carotte, joues rougies), une grosse
    // boule de neige pour corps, des boutons de charbon et une écharpe rouge. Il fait coucou de son bras en branche
    // (anticipation : le bras recule ; impact : grand salut ; repos : il retombe), le corps se dandine, le pan de
    // l'écharpe suit, des flocons tombent. Au repos : le bras levé, prêt à saluer.
    snowman: () => wrap(`${badge('#0e7490', '#a5f3fc')}
      ${[[16, 22, 0], [30, 14, .7], [84, 24, 1.3], [72, 12, .35]].map(([x, y, d]) => `<circle class="em em-fall" style="animation-delay:${d}s;animation-duration:2.4s !important" cx="${x}" cy="${y}" r="1.9" fill="#fff" stroke="${INK}" stroke-width="1"/>`).join('')}
      <path d="M8 84 Q28 77 50 81 Q72 77 92 84 L84 93 H16 Z" fill="#f8fafc" ${S} stroke-width="2.6"/>
      <g class="em em-sm-body">
        <path d="M34 66 L19 55 M22.5 57.5 L19 51.5 M22.5 57.5 L16 58" fill="none" stroke="#7c4a1e" stroke-width="3" stroke-linecap="round"/>
        <circle cx="50" cy="73" r="17" fill="#fff" ${S} stroke-width="3.2"/>
        <path d="M35 79 Q50 92 65 79 Q62 88 50 89.5 Q38 88 35 79 Z" fill="#dbeafe"/>
        <circle cx="50" cy="66.5" r="2" fill="${INK}"/><circle cx="50" cy="74" r="2" fill="${INK}"/><circle cx="50" cy="81.5" r="2" fill="${INK}"/>
        <g class="em em-sm-arm"><path d="M66 66 L81 52 M77.5 55.5 L78 48.5 M77.5 55.5 L84.5 55" fill="none" stroke="#7c4a1e" stroke-width="3" stroke-linecap="round"/></g>
        <g transform="translate(20 9) scale(.6)">${cube('#ffffff', '#dbeafe')}${arcEyes(45, true)}
          <ellipse cx="32" cy="55" rx="5" ry="3" fill="#ff8fa3" opacity=".8"/><ellipse cx="68" cy="55" rx="5" ry="3" fill="#ff8fa3" opacity=".8"/>
          <path d="M48 53 L68 57 L48 60 Z" fill="#f97316" ${S} stroke-width="3"/>
          <path d="M40 63 Q50 69 60 63" fill="none" ${S} stroke-width="3.2"/>
          <path d="M27 33 Q50 2 73 33 Z" fill="#16a34a" ${S} stroke-width="3.4"/><rect x="25" y="28" width="50" height="10" rx="4.5" fill="#86efac" ${S} stroke-width="3.2"/>
          <path d="M33 29 v8 M41 29 v8 M50 29 v8 M59 29 v8 M67 29 v8" stroke="#16a34a" stroke-width="2" opacity=".6"/><circle cx="50" cy="12" r="6" fill="#fff" ${S} stroke-width="3"/></g>
        <path d="M36 55.5 Q50 61 64 55.5 L64.5 60.5 Q50 66 35.5 60.5 Z" fill="#ef4444" ${S} stroke-width="2.6"/>
        <g class="em em-sm-scarf"><path d="M56 60 L60 73 L65.5 71 L61.5 59 Z" fill="#dc2626" ${S} stroke-width="2.4"/><path d="M58.5 69 l5 -1.8" stroke="#fecaca" stroke-width="1.6" stroke-linecap="round"/></g>
      </g>`),

    // ---- Les cinq émotes en image de la boutique redessinées (signalé par SpaceMacaw, 2026-12-10 : « the old AI emotes
    // still show up in the shop »). Salty, Hmm, Praying, K.O. et On fire étaient des images 3D faites avec ChatGPT
    // (img/emotes/<id>.png), dans le style des six de base d'avant le 2026-11-18. Même identifiant : ceux qui les ont
    // achetées les gardent. Mêmes animations que les autres (css/premium.css), aucune nouvelle règle.
    // Salty : bras croisés, regard en coin, sourcil froncé, moue ; il souffle et du sel tombe à côté de lui.
    salty: () => wrap(`${badge('#475569', '#cbd5e1')}
      ${puff(14, 46, 'em-steam', 'animation-delay:.2s')}
      ${[[80, 22, 0], [86, 30, .5], [76, 34, 1]].map(([x, y, d]) => `<rect class="em em-fall" style="animation-delay:${d}s" x="${x}" y="${y}" width="3.6" height="3.6" rx=".8" fill="#fff" stroke="${INK}" stroke-width="1.2"/>`).join('')}
      <path d="M72 86 Q79 75 86 86 Z" fill="#f8fafc" ${S} stroke-width="2.4"/><path d="M76 83 h2 M80.5 84 h2 M78 80 h2" stroke="#cbd5e1" stroke-width="1.4" stroke-linecap="round"/>
      <g class="em em-tremble">${cube()}
        ${[40, 60].map(x => `<circle cx="${x}" cy="45" r="6" fill="#fff" ${S} stroke-width="3"/><circle cx="${x - 2}" cy="46.5" r="2.4" fill="${INK}"/><path d="M${x - 6.5} 44.5 Q${x} 40.5 ${x + 6.5} 44.5 Z" fill="#fff6e6" ${S} stroke-width="3"/>`).join('')}
        <path d="M33 35 L46 39" fill="none" ${S} stroke-width="3.6"/><path d="M54 34 Q61 30 67 34" fill="none" ${S} stroke-width="3.4"/>
        <path d="M44 58.5 Q50 55 56 58.5" fill="none" ${S} stroke-width="3.2"/>
        <rect x="27" y="65" width="34" height="11" rx="5.5" fill="#fff6e6" ${S} stroke-width="3" transform="rotate(-9 44 70.5)"/>
        <rect x="39" y="65" width="34" height="11" rx="5.5" fill="#fff6e6" ${S} stroke-width="3" transform="rotate(9 56 70.5)"/></g>`),
    // Hmm : la main au menton, les yeux levés vers le coin, un sourcil haut ; trois bulles de pensée montent.
    think: () => wrap(`${badge('#0e7490', '#67e8f9')}
      ${[[72, 24, 2.6, .05], [80, 16, 3.4, .45], [89, 8, 4.4, .85]].map(([x, y, r, d]) => `<circle class="em em-float" style="animation-delay:${d}s" cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="1.8"/>`).join('')}
      <g class="em em-breathe">${cube()}${roundEyes(6.4, 2.6, 2, -2.4)}
        <path d="M34 36 L45 36" fill="none" ${S} stroke-width="3.2"/><path d="M55 33 Q61 27 67 32" fill="none" ${S} stroke-width="3.2"/>
        <path d="M43 63 Q49 60.5 56 63.5" fill="none" ${S} stroke-width="3.2"/>
        <rect x="45" y="57" width="6" height="12" rx="3" fill="#fff6e6" ${S} stroke-width="2.6" transform="rotate(-18 48 66)"/>
        <rect x="36" y="64" width="16" height="13" rx="6" fill="#fff6e6" ${S} stroke-width="3"/></g>`),
    // Praying : les yeux fermés, l'air paisible, les joues roses, les mains jointes ; des étoiles dorées scintillent.
    pray: () => wrap(`${badge('#b45309', '#fde68a')}
      ${[[16, 26, 0], [84, 24, .4], [14, 62, .8], [86, 60, 1.2]].map(([x, y, d]) => `<path class="em em-pop" style="animation-delay:${d}s" d="M${x} ${y - 6} L${x + 1.8} ${y - 1.8} L${x + 6} ${y} L${x + 1.8} ${y + 1.8} L${x} ${y + 6} L${x - 1.8} ${y + 1.8} L${x - 6} ${y} L${x - 1.8} ${y - 1.8} Z" fill="#fde047" ${S} stroke-width="1.6"/>`).join('')}
      <g class="em em-breathe">${cube()}${arcEyes(44, false)}
        <path d="M34 37 Q40 34 45 37" fill="none" ${S} stroke-width="3"/><path d="M55 37 Q60 34 66 37" fill="none" ${S} stroke-width="3"/>
        <ellipse cx="33" cy="52" rx="4.6" ry="2.8" fill="#ff8fa3" opacity=".7"/><ellipse cx="67" cy="52" rx="4.6" ry="2.8" fill="#ff8fa3" opacity=".7"/>
        <path d="M45 56 Q50 60 55 56" fill="none" ${S} stroke-width="3"/>
        <path d="M50 85 L41 84 Q39 72 44 62 Q47 57 50 59 Z" fill="#fff6e6" ${S} stroke-width="3"/>
        <path d="M50 85 L59 84 Q61 72 56 62 Q53 57 50 59 Z" fill="#fff6e6" ${S} stroke-width="3"/>
        <path d="M44.5 73 h3.5 M44 78 h4 M52 73 h3.5 M52 78 h4" stroke="#ead9bd" stroke-width="1.8" stroke-linecap="round"/></g>`),
    // K.O. : les yeux en croix, la langue qui pend, la tête qui tangue ; son fantôme s'envole et des étoiles tournent.
    ko: () => wrap(`${badge('#6d28d9', '#c4b5fd')}
      ${[[18, 22, 0], [26, 12, .35], [13, 38, .7]].map(([x, y, d]) => `<path class="em em-pop" style="animation-delay:${d}s" d="M${x} ${y - 5} L${x + 1.5} ${y - 1.5} L${x + 5} ${y} L${x + 1.5} ${y + 1.5} L${x} ${y + 5} L${x - 1.5} ${y + 1.5} L${x - 5} ${y} L${x - 1.5} ${y - 1.5} Z" fill="#fde047" ${S} stroke-width="1.4"/>`).join('')}
      <g class="em em-wobble">${cube()}
        <path d="M35 40 l10 10 M45 40 l-10 10 M55 40 l10 10 M65 40 l-10 10" fill="none" ${S} stroke-width="3.8"/>
        <path d="M40 59 Q50 64 60 59" fill="none" ${S} stroke-width="3.2"/>
        <path d="M46 60.5 Q46 71 50.5 71 Q55 71 54.5 61" fill="#ff7b8a" ${S} stroke-width="2.6"/><path d="M50.4 63 V67.5" stroke="#e2556a" stroke-width="1.6" stroke-linecap="round"/></g>
      <g class="em em-float" style="animation-delay:.3s">
        <path d="M71 34 V22 Q71 13 79 13 Q87 13 87 22 V34 l-2.7 -3 l-2.6 3 l-2.7 -3 l-2.7 3 l-2.6 -3 Z" fill="#fff" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <circle cx="76" cy="22" r="1.6" fill="${INK}"/><circle cx="82" cy="22" r="1.6" fill="${INK}"/><ellipse cx="79" cy="27" rx="1.6" ry="2" fill="${INK}"/></g>`),
    // On fire : des flammes dans le dos, le regard décidé, un grand sourire plein de dents ; il serre les poings.
    onfire: () => wrap(`${badge('#c2410c', '#fdba74')}
      <g class="em em-wobble">${[[26, 40, 9, 26], [40, 30, 9, 26], [50, 28, 10, 26], [60, 30, 9, 26], [74, 40, 9, 26]].map(([x, y, w, h]) => `<path d="M${x} ${y} C${x - w} ${y - h * .3} ${x - w * .3} ${y - h * .7} ${x} ${y - h} C${x + w * .3} ${y - h * .7} ${x + w} ${y - h * .3} ${x} ${y} Z" fill="#f97316" ${S} stroke-width="2.4"/>`).join('')}</g>
      <g class="em em-pulse">${[[40, 30, 5, 15], [50, 28, 6, 17], [60, 30, 5, 15]].map(([x, y, w, h]) => `<path d="M${x} ${y} C${x - w} ${y - h * .3} ${x - w * .3} ${y - h * .7} ${x} ${y - h} C${x + w * .3} ${y - h * .7} ${x + w} ${y - h * .3} ${x} ${y} Z" fill="#fde047"/>`).join('')}</g>
      <g class="em em-bounce">${cube()}
        ${[40, 60].map(x => `<circle cx="${x}" cy="45" r="6" fill="#fff" ${S} stroke-width="3"/><circle cx="${x + (x < 50 ? 1.4 : -1.4)}" cy="46" r="2.6" fill="${INK}"/>`).join('')}
        <path d="M32 35 L46 40" fill="none" ${S} stroke-width="4"/><path d="M68 35 L54 40" fill="none" ${S} stroke-width="4"/>
        <path d="M37 55 Q50 71 63 55 Z" fill="#fff" ${S} stroke-width="3"/><path d="M39 58.5 Q50 61.5 61 58.5 M44 57 V64.5 M50 57.5 V66 M56 57 V64.5" fill="none" stroke="${INK}" stroke-width="1.6"/></g>
      <g class="em em-thumb"><rect x="9" y="60" width="17" height="15" rx="6" fill="#fff6e6" ${S} stroke-width="3"/><path d="M13 64 v4 M17.5 64 v4 M22 64 v4" stroke="#ead9bd" stroke-width="1.6" stroke-linecap="round"/></g>
      <g class="em em-thumb" style="animation-delay:.6s"><rect x="74" y="60" width="17" height="15" rx="6" fill="#fff6e6" ${S} stroke-width="3"/><path d="M78 64 v4 M82.5 64 v4 M87 64 v4" stroke="#ead9bd" stroke-width="1.6" stroke-linecap="round"/></g>`),

    // Ice cold (idée de Lord Stalmaster, 2026-11-19 : « an "ice cold" emote to contrast with the "on fire" one ») : le
    // pendant d'On fire. Écusson bleu glace, des cristaux de glace dans le dos à la place des flammes, une calotte de givre
    // et ses glaçons sur la tête ; lunettes noires, sourire en coin, il respire calmement (rien ne le touche) et son
    // souffle fait de la buée ; des flocons tombent et une étincelle de givre brille.
    icecold: () => wrap(`${badge('#0369a1', '#bae6fd')}
      <g>${[[27, 38, 5.5, 17], [38.5, 30, 6, 22], [50, 27, 7, 25], [61.5, 30, 6, 22], [73, 38, 5.5, 17]].map(([x, y, w, h]) => `<path d="M${x - w} ${y} L${x} ${y - h} L${x + w} ${y} Z" fill="#e0f2fe" ${S} stroke-width="2.4"/><path d="M${x - w * .35} ${y - 2} L${x} ${y - h * .72}" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`).join('')}</g>
      ${[[15, 30, 0], [85, 44, .5], [18, 64, 1]].map(([x, y, d]) => `<g class="em em-fall" style="animation-delay:${d}s"><path d="M${x} ${y - 4.4} V${y + 4.4} M${x - 3.8} ${y - 2.2} L${x + 3.8} ${y + 2.2} M${x - 3.8} ${y + 2.2} L${x + 3.8} ${y - 2.2}" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/><path d="M${x} ${y - 4.4} V${y + 4.4} M${x - 3.8} ${y - 2.2} L${x + 3.8} ${y + 2.2} M${x - 3.8} ${y + 2.2} L${x + 3.8} ${y - 2.2}" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></g>`).join('')}
      <path class="em em-pop" style="animation-delay:.3s" d="M84 13 L85.8 17.2 L90 19 L85.8 20.8 L84 25 L82.2 20.8 L78 19 L82.2 17.2 Z" fill="#e0f2fe" ${S} stroke-width="1.8"/>
      <g class="em em-breathe">${cube()}
        <path d="M25 33 Q24.5 24 38 24 H62 Q75.5 24 75 33 Q71 35.5 68 33 L66 37.5 L63.5 33 Q59 35.5 55 33 L52.5 38 L50 33 Q46 35.5 42 33 L39.5 37 L37 33 Q33 35.5 29 33 L27 36.5 Z" fill="#e0f2fe" ${S} stroke-width="2.6"/>
        <path d="M33 28 Q40 26 46 27" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
        <path d="M27 42 H73" fill="none" ${S} stroke-width="3.4"/>
        <path d="M29.5 41 H47 Q47 54 38.2 54 Q29.5 54 29.5 41 Z" fill="#0c4a6e" ${S} stroke-width="3"/>
        <path d="M53 41 H70.5 Q70.5 54 61.8 54 Q53 54 53 41 Z" fill="#0c4a6e" ${S} stroke-width="3"/>
        <path d="M33.5 48 l4.5 -4 M57 48 l4.5 -4" stroke="#bae6fd" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M42 62 Q51 65 59 58" fill="none" ${S} stroke-width="3.4"/></g>
      ${puff(79, 63, 'em-steam', 'animation-delay:.5s')}`),

    // ---- Les six émotes de base redessinées (idée de Spaceman910, 2026-11-18 : « same style as the shop emotes »). Avant,
    // des images 3D (img/emotes/*.png, gardées pour les anciennes pages en cache) ; maintenant la même mascotte que les
    // émotes de la boutique, chacune avec son écusson et son geste, pour qu'on les reconnaisse d'un coup d'œil en duel.
    // Laugh : yeux plissés en > <, grand rire, larmes de joie qui sautent des deux côtés (délai de .05 s : au repos, animation
    // en pause, les deux larmes restent visibles au lieu de l'image 0 % où elles sont transparentes ; même chose pour Cry).
    laugh: () => wrap(`${badge('#d97706', '#fde68a')}
      <g class="em em-bounce">${cube()}
        <path d="M35 38 L44 43 L35 48" fill="none" ${S} stroke-width="3.6"/><path d="M65 38 L56 43 L65 48" fill="none" ${S} stroke-width="3.6"/>
        <path d="M36 53 Q50 55 64 53 Q63 71 50 71 Q37 71 36 53 Z" fill="#7a1f2b" ${S} stroke-width="3"/>
        <path d="M38.5 54.2 Q50 55.8 61.5 54.2 L61 58 Q50 59.5 39 58 Z" fill="#fff"/>
        <path d="M43 66 Q50 61 57 66 Q50 70.5 43 66 Z" fill="#ff7b8a"/></g>
      <path class="em em-drop" style="animation-delay:.05s" d="M18 34 C24 44 26 48 18 52 C10 48 12 44 18 34Z" fill="#7dd3fc" ${S} stroke-width="2.6"/>
      <path class="em em-drop" style="animation-delay:.5s" d="M82 34 C88 44 90 48 82 52 C74 48 76 44 82 34Z" fill="#7dd3fc" ${S} stroke-width="2.6"/>`),
    // Cry : sourcils tristes, yeux fermés, deux ruisseaux de larmes et des gouttes qui tombent ; il sanglote.
    cry: () => wrap(`${badge('#0369a1', '#7dd3fc')}
      <g class="em em-tremble">${cube()}
        <path d="M33 38 L45 34" fill="none" ${S} stroke-width="3.4"/><path d="M67 38 L55 34" fill="none" ${S} stroke-width="3.4"/>
        ${arcEyes(45, false)}
        <path d="M38.5 50 V70" stroke="#60a5fa" stroke-width="5.5" stroke-linecap="round"/><path d="M61.5 50 V70" stroke="#60a5fa" stroke-width="5.5" stroke-linecap="round"/>
        <path d="M42 65 Q50 57 58 65" fill="none" ${S} stroke-width="3.4"/></g>
      <path class="em em-drop" style="animation-delay:.05s" d="M38.5 70 C42 76 43 79 38.5 81 C34 79 35 76 38.5 70Z" fill="#7dd3fc" ${S} stroke-width="2.2"/>
      <path class="em em-drop" style="animation-delay:.55s" d="M61.5 70 C65 76 66 79 61.5 81 C57 79 58 76 61.5 70Z" fill="#7dd3fc" ${S} stroke-width="2.2"/>`),
    // Angry : sourcils en V, regard noir, bouche tordue ; la veine de colère rouge bat au-dessus de lui.
    angry: () => wrap(`${badge('#c2410c', '#fdba74')}
      <g class="em em-tremble">${cube()}${roundEyes(5, 2.4, 0, 1.2)}
        <path d="M31 35 L46 41" fill="none" ${S} stroke-width="4.4"/><path d="M69 35 L54 41" fill="none" ${S} stroke-width="4.4"/>
        <path d="M39 64 Q45 58 50 61 Q55 58 61 64" fill="none" ${S} stroke-width="3.6"/></g>
      <path class="em em-pulse" d="M72 21 Q77 21 77 16 M84 16 Q84 21 89 21 M89 28 Q84 28 84 33 M77 33 Q77 28 72 28" fill="none" stroke="#ef4444" stroke-width="3.6" stroke-linecap="round"/>`),
    // Cool : lunettes noires avec un reflet, sourire en coin ; une étoile brille à côté.
    cool: () => wrap(`${badge('#1e3a8a', '#93c5fd')}
      <g class="em em-bounce">${cube()}
        <path d="M27 41 H73" fill="none" ${S} stroke-width="3.4"/>
        <path d="M29.5 40 H47 Q47 53 38.2 53 Q29.5 53 29.5 40 Z" fill="#111827" ${S} stroke-width="3"/>
        <path d="M53 40 H70.5 Q70.5 53 61.8 53 Q53 53 53 40 Z" fill="#111827" ${S} stroke-width="3"/>
        <path d="M33.5 47 l4.5 -4 M57 47 l4.5 -4" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".9"/>
        <path d="M41 61 Q51 65 60 57" fill="none" ${S} stroke-width="3.4"/></g>
      <path class="em em-pop" d="M84 16 L86.4 21.6 L92 24 L86.4 26.4 L84 32 L81.6 26.4 L76 24 L81.6 21.6 Z" fill="#fde047" ${S} stroke-width="2"/>`),
    // Shocked : grands yeux ronds, sourcils tout en haut, bouche en O ; deux « ! » sautent autour.
    shock: () => wrap(`${badge('#be185d', '#fbcfe8')}
      <g class="em em-tremble">${cube()}${roundEyes(7.6, 2, 0, 0)}
        <path d="M32 33 Q38 28 45 31" fill="none" ${S} stroke-width="3.2"/><path d="M55 31 Q62 28 68 33" fill="none" ${S} stroke-width="3.2"/>
        <ellipse cx="50" cy="63.5" rx="5.2" ry="6.8" fill="#7a1f2b" ${S} stroke-width="3"/></g>
      ${[[15, 34, 0], [85, 30, .3]].map(([x, y, d]) => `<text class="em em-pop" style="animation-delay:${d}s" x="${x}" y="${y}" text-anchor="middle" font-size="20" font-weight="900" font-family="Inter, system-ui, sans-serif" fill="#fde047" ${S} stroke-width="1.6" paint-order="stroke">!</text>`).join('')}`),
    // King : une couronne d'or à trois pierres sur la tête, l'air content ; des étincelles dorées.
    king: () => wrap(`${badge('#9f1239', '#fecdd3')}
      <g class="em em-bounce">${cube()}${arcEyes(47, true)}${smile(12)}
        <path d="M30 31 L33 12 L41.5 22 L50 7 L58.5 22 L67 12 L70 31 Z" fill="#fbbf24" ${S} stroke-width="3"/>
        <rect x="29" y="26.5" width="42" height="6.5" rx="2.4" fill="#f59e0b" ${S} stroke-width="2.6"/>
        <circle cx="50" cy="19" r="3" fill="#ef4444" ${S} stroke-width="1.8"/><circle cx="38" cy="29.7" r="2.2" fill="#3b82f6" ${S} stroke-width="1.6"/><circle cx="62" cy="29.7" r="2.2" fill="#22c55e" ${S} stroke-width="1.6"/></g>
      ${[[15, 26, 0], [86, 40, .45], [18, 62, .9]].map(([x, y, d]) => `<path class="em em-pop" style="animation-delay:${d}s" d="M${x} ${y - 6} L${x + 1.8} ${y - 1.8} L${x + 6} ${y} L${x + 1.8} ${y + 1.8} L${x} ${y + 6} L${x - 1.8} ${y + 1.8} L${x - 6} ${y} L${x - 1.8} ${y - 1.8} Z" fill="#fde047" ${S} stroke-width="1.6"/>`).join('')}`),
    // Émotes de succès (liste E, idée de G8_floppa, 2026-11-18) : jamais vendues, données par un succès. Elles reprennent
    // les animations déjà écrites (css/premium.css) : aucune nouvelle règle.
    // Trash Can (Garbage Collector) : une poubelle en métal, le couvercle soulevé par le dé qui en sort, l'air ravi ;
    // une arête de poisson et deux mouches tournent autour.
    trashcan: () => wrap(`${badge('#4b5563', '#d1d5db')}
      ${[[22, 30, 0], [80, 34, .8]].map(([x, y, d]) => `<g class="em em-float" style="animation-delay:${d}s"><circle cx="${x}" cy="${y}" r="2.4" fill="${INK}"/><ellipse cx="${x - 2.4}" cy="${y - 2.6}" rx="2.2" ry="1.3" fill="#fff" stroke="${INK}" stroke-width="1"/><ellipse cx="${x + 2.4}" cy="${y - 2.6}" rx="2.2" ry="1.3" fill="#fff" stroke="${INK}" stroke-width="1"/></g>`).join('')}
      <g class="em em-bounce"><g transform="translate(22 6) scale(.56)">${cube()}${arcEyes(45, true)}${smile(14)}</g></g>
      <path d="M27 54 H73 L69 90 Q50 95 31 90 Z" fill="#9ca3af" ${S} stroke-width="3.2"/>
      <path d="M37 60 L39 86 M50 60 V88 M63 60 L61 86" stroke="#6b7280" stroke-width="3" stroke-linecap="round"/>
      <path d="M58 54 H73 L69 90 Q63 92 57 92 Q64 72 58 54 Z" fill="#000" opacity=".12"/>
      <g class="em em-tilt" style="transform-origin:28% 50% !important"><rect x="22" y="44" width="56" height="8" rx="3.5" fill="#d1d5db" ${S} stroke-width="3"/><rect x="44" y="39" width="12" height="6" rx="2.5" fill="#9ca3af" ${S} stroke-width="2.4"/></g>
      <g class="em em-wobble" style="transform-origin:80% 70% !important"><path d="M70 72 h14 M73 68 v8 M77 68 v8 M81 68 v8" stroke="#f8fafc" stroke-width="2.2" stroke-linecap="round"/><circle cx="68" cy="72" r="3" fill="#f8fafc" stroke="${INK}" stroke-width="1.4"/><path d="M84 72 l4 -3 v6 Z" fill="#f8fafc" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/></g>`),
    // Hazard (Land Waster) : un baril de déchets verts qui bouillonne, le dé posé dessus avec un masque à gaz ; des bulles
    // vertes montent, une goutte coule le long du baril.
    hazard: () => wrap(`${badge('#3f6212', '#d9f99d')}
      ${[[24, 40, 0], [76, 36, .6], [30, 24, 1.1]].map(([x, y, d]) => `<circle class="em em-float" style="animation-delay:${d}s" cx="${x}" cy="${y}" r="3.4" fill="#a3e635" stroke="${INK}" stroke-width="1.8"/>`).join('')}
      <path d="M29 56 H71 V88 Q50 94 29 88 Z" fill="#facc15" ${S} stroke-width="3.2"/>
      <path d="M29 63 H71 M29 81 H71" stroke="${INK}" stroke-width="2.6"/>
      <circle cx="50" cy="72" r="6.4" fill="${INK}"/><circle cx="50" cy="72" r="2.2" fill="#facc15"/>
      ${[0, 120, 240].map(r => `<path d="M50 72 L46 63.5 A9 9 0 0 1 54 63.5 Z" fill="${INK}" transform="rotate(${r} 50 72)"/>`).join('')}
      <path d="M29 56 Q34 50 40 55 Q45 49 51 55 Q57 49 62 55 Q67 50 71 56 Z" fill="#84cc16" ${S} stroke-width="2.6"/>
      <path class="em em-drip" d="M67 58 q2.4 5 0 7 q-2.4 -2 0 -7 Z" fill="#84cc16" stroke="${INK}" stroke-width="1.6"/>
      <g class="em em-bounce"><g transform="translate(25 8) scale(.5)">${cube()}${roundEyes(5.5, 2.6)}
        <rect x="34" y="54" width="32" height="16" rx="7" fill="#374151" ${S} stroke-width="3"/><circle cx="50" cy="62" r="5" fill="#9ca3af" ${S} stroke-width="2.6"/>
        <path d="M30 46 Q50 36 70 46" fill="none" ${S} stroke-width="3"/></g></g>`),
    // Arena Crown (Gladiator) : deux épées croisées derrière le dé couronné de lauriers d'or, qui sautille ; des étincelles.
    arenacrown: () => wrap(`${badge('#7c2d12', '#fed7aa')}
      <g opacity=".95"><path d="M18 84 L70 28" stroke="#e5e7eb" stroke-width="5" stroke-linecap="round"/><path d="M18 84 L70 28" stroke="${INK}" stroke-width="1.4" stroke-linecap="round" opacity=".6"/>
        <path d="M82 84 L30 28" stroke="#e5e7eb" stroke-width="5" stroke-linecap="round"/><path d="M82 84 L30 28" stroke="${INK}" stroke-width="1.4" stroke-linecap="round" opacity=".6"/>
        <path d="M14 76 l12 12 M86 76 l-12 12" stroke="#b45309" stroke-width="4.4" stroke-linecap="round"/></g>
      ${[[20, 22, 0], [82, 20, .5], [86, 52, 1]].map(([x, y, d]) => `<path class="em em-pop" style="animation-delay:${d}s" d="M${x} ${y - 5} L${x + 1.5} ${y - 1.5} L${x + 5} ${y} L${x + 1.5} ${y + 1.5} L${x} ${y + 5} L${x - 1.5} ${y + 1.5} L${x - 5} ${y} L${x - 1.5} ${y - 1.5} Z" fill="#fde68a" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`).join('')}
      <g class="em em-bounce"><g transform="translate(16 18) scale(.68)">${cube()}${arcEyes(46, true)}${smile(14)}
        <path d="M24 30 Q30 18 40 22 Q44 12 50 20 Q56 12 60 22 Q70 18 76 30 Z" fill="#fbbf24" ${S} stroke-width="3"/>
        <path d="M30 28 Q32 23 36 25 M64 25 Q68 23 70 28" fill="none" stroke="#fff7d6" stroke-width="2" stroke-linecap="round"/></g></g>`),
  };

  const cache = new Map();
  const svg = id => { if (!cache.has(id)) cache.set(id, DRAW[id] ? DRAW[id]() : ''); return cache.get(id); };
  root.RNGEmotes = { svg, has: id => !!DRAW[id], ids: Object.keys(DRAW) };
})(typeof window !== 'undefined' ? window : globalThis);
