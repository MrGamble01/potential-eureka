/* Engineer pay and firing.
   A week in this office is one minute, so weekly pay is also $/min.
   Pay is about half a feature per minute. A desk ships about two
   features a minute, so letting someone go saves less than their output.
   Severance is two weeks, paid once, and never takes cash below zero.
   A layoff drops the remaining team's morale; most of that comes back. */
(function (root) {
  var WEEK_SECONDS = 60;
  var NAMES = [
    'Avery', 'Blair', 'Casey', 'Devon', 'Ellis', 'Finley', 'Gray', 'Harper',
    'Indigo', 'Jordan', 'Kai', 'Logan', 'Morgan', 'Noel', 'Parker', 'Quinn',
    'Reese', 'Sloan', 'Taylor', 'Val'
  ];
  var BEAGLE_NAMES = [
    'Biscuit', 'Comet', 'Daisy', 'Echo', 'Fig', 'Ginger', 'Hopper', 'Indie',
    'Juno', 'Maple', 'Noodle', 'Pepper', 'Rudy', 'Scout', 'Waffles'
  ];
  var FIRE = { moraleDrop: 8, moraleRecover: 5, recoverSeconds: 45 };

  function weeklyPayFor(featurePrice, external) {
    var price = Number(featurePrice);
    if (!(price > 0)) price = 8;
    var base = Math.max(2, Math.round(price * 0.5));
    return external ? Math.max(base + 1, Math.round(base * 1.5)) : base;
  }

  function severance(weeklyPay) {
    var pay = Math.round(Number(weeklyPay) || 0);
    return pay > 0 ? pay * 2 : 0;
  }

  function shippingPerMin(featurePrice, externalMult, workRate) {
    var price = Number(featurePrice);
    if (!(price > 0)) price = 8;
    var rate = Number(workRate);
    if (!(rate > 0)) rate = 0.032;
    var mult = Number(externalMult);
    if (!(mult > 0)) mult = 1;
    return Math.round(price * rate * 60 * mult);
  }

  function payrollPerSecond(pays) {
    var sum = 0;
    var list = pays || [];
    for (var i = 0; i < list.length; i++) {
      var n = Number(list[i]);
      if (n > 0) sum += n / WEEK_SECONDS;
    }
    return sum;
  }

  function chargePayroll(cash, accrued, dt, perSec) {
    var start = Number(cash);
    var safeCash = Number.isFinite(start) ? start : 0;
    if (safeCash < 0) safeCash = 0;
    var pot = Number(accrued);
    if (!Number.isFinite(pot) || pot < 0) pot = 0;
    var rate = Number(perSec);
    var step = Number(dt);
    if (Number.isFinite(rate) && rate > 0 && Number.isFinite(step) && step > 0) pot += rate * step;
    if (safeCash <= 0) return { cash: safeCash, accrued: pot - Math.floor(pot), paid: 0 };
    var whole = Math.floor(pot);
    if (whole <= 0) return { cash: safeCash, accrued: pot, paid: 0 };
    var paid = Math.min(whole, safeCash);
    return { cash: safeCash - paid, accrued: pot - paid, paid: paid };
  }

  function applySeverance(cash, due) {
    var have = Number(cash);
    if (!Number.isFinite(have) || have < 0) have = 0;
    var bill = Math.max(0, Math.round(Number(due) || 0));
    var paid = Math.min(have, bill);
    return { cash: have - paid, paid: paid, short: bill - paid, due: bill };
  }

  function canFire(headcount) {
    return Math.floor(Number(headcount) || 0) > 0;
  }

  function pickName(used, salt, kind) {
    var list = kind === 'beagle' ? BEAGLE_NAMES : NAMES;
    var taken = {};
    var have = used && typeof used.length === 'number' ? used : [];
    for (var i = 0; i < have.length; i++) taken[have[i]] = 1;
    var start = Math.abs(Math.floor(Number(salt) || 0)) % list.length;
    for (var n = 0; n < list.length; n++) {
      var name = list[(start + n) % list.length];
      if (!taken[name]) return name;
    }
    return list[start] + ' ' + (have.length + 1);
  }

  function quote(weeklyPay, featurePrice, externalMult) {
    var pay = Math.max(0, Math.round(Number(weeklyPay) || 0));
    return {
      payPerMin: pay,
      severance: severance(pay),
      shippingPerMin: shippingPerMin(featurePrice, externalMult),
      moraleDrop: FIRE.moraleDrop,
      moraleRecover: FIRE.moraleRecover,
      recoverSeconds: FIRE.recoverSeconds
    };
  }

  var api = {
    WEEK_SECONDS: WEEK_SECONDS,
    NAMES: NAMES,
    BEAGLE_NAMES: BEAGLE_NAMES,
    FIRE: FIRE,
    weeklyPayFor: weeklyPayFor,
    severance: severance,
    shippingPerMin: shippingPerMin,
    payrollPerSecond: payrollPerSecond,
    chargePayroll: chargePayroll,
    applySeverance: applySeverance,
    canFire: canFire,
    pickName: pickName,
    quote: quote
  };
  root.TycoonStaff = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
