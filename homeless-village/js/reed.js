/* Reed names a chore that is already on the list and already allowed.
   She does not start it. Easy names the thinnest, hard the next richest,
   normal one in between. A single open chore is the one she cannot leave. */
(function (root) {
  var WORTH = {
    mark: 96, walk: 92, fifth: 88, can: 84, ballad: 80, story: 76, bench: 72,
    guestbook: 68, anniv: 64, snapshot: 60, reunion: 58, marisol: 54, thermos: 50,
    wall: 12, fridge: 46, borrow: 22, garage: 48, rainbet: 20, trade: 40,
    rest: 10, panhandle: 18, forage: 32, scavenge: 28,
    oddjob: 55, mural: 52, meeting: 62, deposit: 70, busk: 44,
    newcomer: 80, ticket: 90, dry: 66,
    dress: 36, june: 42, ledger: 14, spare: 34, salvage: 38
  };

  function pick(actions, tier) {
    var open = (actions || []).filter(function (a) {
      return a && a.ok && Object.prototype.hasOwnProperty.call(WORTH, a.id);
    });
    if (!open.length) return null;
    var ranked = open.slice().sort(function (a, b) {
      return WORTH[b.id] - WORTH[a.id] || String(a.id).localeCompare(String(b.id));
    });
    var best = ranked[0];
    var worse = ranked.filter(function (a) { return WORTH[a.id] < WORTH[best.id]; });
    var choice = best;
    if (worse.length) {
      if (tier === 'easy') choice = worse[worse.length - 1];
      else if (tier === 'hard') choice = worse[0];
      else choice = worse[Math.floor((worse.length - 1) / 2)];
    }
    return { id: choice.id, worth: WORTH[choice.id], bestWorth: WORTH[best.id] };
  }

  root.Reed = { pick: pick, worth: WORTH };
})(typeof globalThis !== 'undefined' ? globalThis : this);
