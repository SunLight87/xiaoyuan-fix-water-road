(function (global) {
  'use strict';

  var PETAL_PATH = 'M50 0 C80 14 96 39 85 65 C76 84 60 96 50 100 C40 96 24 84 15 65 C4 39 20 14 50 0 Z';
  var PALETTE = ['#E9B54F', '#7D9A76', '#EFC3C8'];
  var cannon = null;
  var motionQuery = null;
  var presses = new WeakMap();

  function press(element) {
    if (!element?.animate || isPageHidden()) return;
    presses.get(element)?.cancel();
    var frames = watchMotionPreference()
      ? [{ filter: 'brightness(1.18)' }, { filter: 'brightness(1.18)', offset: .65 }, { filter: 'brightness(1)' }]
      : [{ scale: '.96', filter: 'brightness(1.14)' }, { scale: '1', filter: 'brightness(1)' }];
    presses.set(element, element.animate(frames, { duration: 180, easing: 'ease-out' }));
  }

  function reset() {
    if (cannon && cannon.fire && typeof cannon.fire.reset === 'function') {
      cannon.fire.reset();
    }
  }

  function watchMotionPreference() {
    if (!motionQuery && typeof global.matchMedia === 'function') {
      motionQuery = global.matchMedia('(prefers-reduced-motion: reduce)');
      if (motionQuery.addEventListener) {
        motionQuery.addEventListener('change', onMotionChange);
      } else if (motionQuery.addListener) {
        motionQuery.addListener(onMotionChange);
      }
    }

    return !!(motionQuery && motionQuery.matches);
  }

  function onMotionChange(event) {
    if (event.matches) {
      reset();
    }
  }

  function isPageHidden() {
    return !!(global.document && (
      global.document.hidden || global.document.visibilityState === 'hidden'
    ));
  }

  function getCannon() {
    var confetti = global.confetti;

    if (cannon || typeof confetti !== 'function') {
      return cannon;
    }

    var shape = null;
    try {
      if (typeof confetti.shapeFromPath === 'function') {
        shape = confetti.shapeFromPath({
          path: PETAL_PATH,
          matrix: [0.1, 0, 0, 0.1, -5, -5]
        });
      }
    } catch (error) {
      // Older browsers without Path2D can still show the library's simple shapes.
    }

    cannon = {
      fire: typeof confetti.create === 'function'
        ? confetti.create(null, { resize: true, disableForReducedMotion: true })
        : confetti,
      shape: shape
    };

    return cannon;
  }

  function bloom(point, win) {
    if (isPageHidden() || watchMotionPreference()) {
      reset();
      return;
    }

    var width = global.innerWidth || (global.document && global.document.documentElement.clientWidth);
    var height = global.innerHeight || (global.document && global.document.documentElement.clientHeight);
    var x = point && point.x;
    var y = point && point.y;

    if (!width || !height || typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y)) {
      return;
    }

    var fx = getCannon();
    if (!fx || typeof fx.fire !== 'function') {
      return;
    }

    fx.fire({
      particleCount: win ? 14 : 8,
      angle: 90,
      spread: 58,
      startVelocity: 10,
      gravity: 0.48,
      decay: 0.92,
      ticks: 100,
      scalar: 0.68,
      colors: PALETTE,
      shapes: fx.shape ? [fx.shape] : ['circle'],
      origin: {
        x: Math.max(0, Math.min(1, x / width)),
        y: Math.max(0, Math.min(1, y / height))
      },
      disableForReducedMotion: true
    });
  }

  if (global.document && global.document.addEventListener) {
    global.document.addEventListener('visibilitychange', function () {
      if (isPageHidden()) {
        reset();
      }
    });
  }
  if (global.addEventListener) {
    global.addEventListener('pagehide', reset);
  }

  global.GardenFX = global.GardenFX || {};
  global.GardenFX.bloom = bloom;
  global.GardenFX.press = press;
}(window));
