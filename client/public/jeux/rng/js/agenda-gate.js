/* Adaptation Agenda: un rechargement d’un mini-jeu revient au calendrier. */
(function () {
  'use strict';
  var agendaGame = location.pathname.indexOf('/rng') === 0 || location.pathname.indexOf('/jeux/rng') === 0;
  var entries = typeof performance !== 'undefined' && performance.getEntriesByType
    ? performance.getEntriesByType('navigation') : [];
  var navigationEntry = entries && entries[0];
  var reloaded = navigationEntry && navigationEntry.type === 'reload';
  var legacyReload = typeof performance !== 'undefined' && performance.navigation && performance.navigation.type === 1;
  if (agendaGame && (reloaded || legacyReload)) location.replace('/');
}());
