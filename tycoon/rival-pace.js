/* The rival's season pace. Easy takes the long way, hard presses,
   and a steady 18-minute office still beats hard's fastest lean.
   The step is never negative and never reads the save. */
(function (root) {
  var MINUTES = { easy: 40, normal: 28, hard: 22 };
  var ORDER = ['easy', 'normal', 'hard'];

  function step(tier, gap, target, dt) {
    var minutes = MINUTES[tier] || MINUTES.normal;
    var goal = Number(target);
    var t = Number(dt);
    if (!(goal > 0) || !(t > 0)) return 0;
    var base = goal / (minutes * 60);
    var lean = Math.max(-0.12, Math.min(0.12, (Number(gap) || 0) * 0.4));
    var gain = base * (1 + lean) * t;
    return gain > 0 ? gain : 0;
  }

  function playerRate(target) {
    var goal = Number(target);
    return goal > 0 ? goal / (18 * 60) : 0;
  }

  root.RivalPace = { step: step, minutes: MINUTES, order: ORDER, playerRate: playerRate };
})(typeof globalThis !== 'undefined' ? globalThis : this);
