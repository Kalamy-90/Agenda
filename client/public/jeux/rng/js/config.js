/* RNG∞ — réglages publics partagés par le site (window.RNG_CONFIG) et les fonctions /api (require). */
(function (root) {
  'use strict';

  const env = typeof process !== 'undefined' && process.env ? process.env : {};

  const config = {
    // Identifiant OAuth "Web" de Google : public par nature, il part dans chaque page qui affiche le bouton.
    // Vide = connexion Google désactivée. Les tests le remplacent par GOOGLE_CLIENT_ID.
    // Créé le 2026-09-21 dans le projet Google Cloud « rng-infinite » (Google Auth Platform > Clients).
    googleClientId: env.GOOGLE_CLIENT_ID || '646300525529-ab8l5rqhnurlj8q7tv6bhf0c98nronn6.apps.googleusercontent.com',
    // Où tourne l'API : notre serveur (deploy/ovh). Caddy sert le site et /api au même endroit, derrière Cloudflare.
    // Avant le 2026-11-16, la page appelait db.rng-infinite.com : ce nom n'était pas protégé par Cloudflare et donnait
    // l'adresse du serveur à tout le monde (attaque DDoS du 2026-11-16). Même domaine = rien à cacher, pas de requête de
    // contrôle CORS, et le mode « Under Attack » de Cloudflare ne bloque pas l'API. db.rng-infinite.com reste en
    // service (derrière Cloudflare) pour les pages encore ouvertes avec l'ancienne adresse et pour les outils.
    apiBase: 'https://rng-infinite.com',
    // Copie de secours (les fonctions hébergées avec le site), utilisée si apiBase ne répond pas.
    apiFallback: 'https://rng-infinite.com',
    // Clé de site Cloudflare Turnstile (Sacha, 2026-11-24 : « people are making more bots ») : publique par nature, comme
    // googleClientId. Vérification anti-bot à la création d'un nouveau joueur seulement (api/_turnstile.js, BotCheck dans
    // js/app.js). Vide = rien n'est chargé ; le serveur ne vérifie rien tant que son secret (/etc/rng-relay/turnstile) est absent.
    // Les deux vont ensemble : un secret posé sans clé ici refuserait tous les nouveaux joueurs.
    turnstileSiteKey: '',
  };

  if (typeof module === 'object' && module.exports) module.exports = config;
  else root.RNG_CONFIG = config;
})(typeof window !== 'undefined' ? window : globalThis);
