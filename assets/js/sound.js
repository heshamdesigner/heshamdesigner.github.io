/* Hesham Designer — a soft click on everything you press.
   The sound is made in the browser (WebAudio), so there is no audio file to
   download and nothing to wait for. It is on for every visitor, no switch. */
(function () {
  'use strict';

  var ctx = null;

  function audio() {
    if (ctx) return ctx;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    try { ctx = new Ctor(); } catch (e) { ctx = null; }
    return ctx;
  }

  /* one short tick: a quick downward blip with a bright edge, over in ~80ms.
     The context is created inside the click itself, which is what browsers
     require before any sound may play. */
  function tick() {
    var ac = audio();
    if (!ac) return;
    if (ac.state === 'suspended') {
      var resumed = ac.resume();
      if (resumed && resumed.catch) resumed.catch(function () {});
    }
    var t = ac.currentTime;

    var body = ac.createOscillator();
    var bodyGain = ac.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(1080, t);
    body.frequency.exponentialRampToValueAtTime(520, t + 0.055);
    bodyGain.gain.setValueAtTime(0.0001, t);
    bodyGain.gain.exponentialRampToValueAtTime(0.11, t + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
    body.connect(bodyGain);
    bodyGain.connect(ac.destination);
    body.start(t);
    body.stop(t + 0.08);

    var edge = ac.createOscillator();
    var edgeGain = ac.createGain();
    edge.type = 'sine';
    edge.frequency.setValueAtTime(2600, t);
    edgeGain.gain.setValueAtTime(0.0001, t);
    edgeGain.gain.exponentialRampToValueAtTime(0.035, t + 0.002);
    edgeGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
    edge.connect(edgeGain);
    edgeGain.connect(ac.destination);
    edge.start(t);
    edge.stop(t + 0.025);
  }

  var PRESSABLE = 'a,button,[role="button"],summary,label,input[type="button"],input[type="submit"],input[type="checkbox"],input[type="radio"]';

  function pressable(el) {
    while (el && el.nodeType === 1 && el !== document.body) {
      if (el.hasAttribute('data-no-sound')) return null;
      if (el.matches && el.matches(PRESSABLE)) return el;
      el = el.parentElement;
    }
    return null;
  }

  /* one listener, one sound: a click that lands on something pressable ticks,
     and a scroll (which never fires click) stays silent. */
  document.addEventListener('click', function (e) {
    if (pressable(e.target)) tick();
  }, true);
})();
