(() => {
  'use strict';

  const tracks = { yard: 'music-yard', rain: 'music-rain' };
  const levels = { ui: .47, pick: .58, turn: .58, water: .64, win: .56, undo: .5, blocked: .48, drop: .57 };
  const emphasisMs = { pick: 155, turn: 170, water: 450, win: 500, undo: 190, blocked: 150, drop: 260 };
  const musicLevel = .75, effectLevel = .43, scoringLevel = .19;
  const pitches = [392, 493.88, 587.33];
  const samples = new Map();
  const scheduled = new Set();
  const notes = new Set();
  let music, context, resuming;
  let mode = 'yard', muted = false, activated = false;
  let focused = document.hasFocus(), parked = false, ducked = false, noteRevision = 0;
  let emphasisUntil = 0, emphasisTimer = 0, volumeFrame = 0;

  function audible() {
    return activated && !muted && focused && !parked && !document.hidden;
  }

  function file(name) {
    return `assets/audio/${name}.wav`;
  }

  function media(name, volume, loop = false) {
    const element = new Audio();
    element.preload = 'auto';
    element.loop = loop;
    element.volume = volume;
    element.src = file(name);
    return element;
  }

  function syncMusic() {
    if (!audible()) {
      music?.pause();
      return;
    }
    try {
      music ||= media(tracks[mode], ducked ? scoringLevel : musicLevel, true);
      // Some mobile players ignore the volume setter. Leave room for the melody there as well.
      if (ducked && music.volume > scoringLevel + .01) music.pause();
      else if (music.paused) music.play()?.catch(() => {});
    } catch { /* Audio is optional. */ }
  }

  function mixTo(target, duration = 0) {
    cancelAnimationFrame(volumeFrame);
    if (!music) return;
    const from = music.volume;
    if (!duration || from === target) {
      music.volume = target;
      return;
    }
    const started = performance.now();
    const step = now => {
      const portion = Math.min(1, Math.max(0, (now - started) / duration));
      const weight = portion * portion * (3 - 2 * portion);
      music.volume = from + (target - from) * weight;
      if (portion < 1) volumeFrame = requestAnimationFrame(step);
    };
    volumeFrame = requestAnimationFrame(step);
  }

  function emphasize(name) {
    const duration = emphasisMs[name];
    if (!music || ducked || !duration) return;
    const now = performance.now();
    if (emphasisUntil <= now) mixTo(effectLevel, 45);
    emphasisUntil = Math.max(emphasisUntil, now + duration);
    clearTimeout(emphasisTimer);
    emphasisTimer = setTimeout(() => {
      emphasisUntil = 0;
      mixTo(musicLevel, 210);
    }, emphasisUntil - now);
  }

  function clearEmphasis() {
    clearTimeout(emphasisTimer);
    emphasisUntil = 0;
    mixTo(ducked ? scoringLevel : musicLevel);
  }

  function play(name, delay = 0) {
    if (!audible() || !Object.hasOwn(levels, name)) return;
    if (delay > 0) {
      const timer = setTimeout(() => { scheduled.delete(timer); play(name); }, delay);
      scheduled.add(timer);
      return;
    }
    try {
      let sample = samples.get(name);
      if (!sample) {
        sample = media(name, levels[name]);
        samples.set(name, sample);
      }
      sample.currentTime = 0;
      sample.play()?.catch(() => {});
      emphasize(name);
    } catch { /* Audio is optional. */ }
  }

  function stopEffects() {
    for (const timer of scheduled) clearTimeout(timer);
    scheduled.clear();
    for (const sample of samples.values()) sample.pause();
    clearEmphasis();
  }

  function stopNotes() {
    noteRevision++;
    for (const tone of notes) {
      try { tone.stop(); } catch { /* The note has ended. */ }
    }
    notes.clear();
  }

  function unlockNotes() {
    const Engine = window.AudioContext || window.webkitAudioContext;
    if (!Engine || !audible()) return;
    try {
      context ||= new Engine();
      if (context.state !== 'running' && !resuming) {
        resuming = context.resume().catch(() => {}).finally(() => { resuming = null; });
      }
    } catch { /* The WAV cues are still available without Web Audio. */ }
  }

  function playNotes(events, beatTime) {
    stopNotes();
    if (!audible() || !context) return;
    const revision = noteRevision;
    const schedule = () => {
      if (revision !== noteRevision || !audible() || context.state !== 'running') return;
      try {
        events.forEach((event, i) => {
          const start = context.currentTime + (i + .44) * beatTime / 1000;
          const tone = context.createOscillator();
          const volume = context.createGain();
          const hold = event.kind === 'hold';
          const frequency = pitches[event.node] * (hold ? .5 : 1);
          tone.type = hold ? 'sine' : 'triangle';
          tone.frequency.setValueAtTime(frequency * 1.06, start);
          tone.frequency.exponentialRampToValueAtTime(frequency, start + .04);
          volume.gain.setValueAtTime(.0001, start);
          volume.gain.exponentialRampToValueAtTime(.10, start + .013);
          volume.gain.exponentialRampToValueAtTime(.0001, start + .25);
          tone.connect(volume);
          volume.connect(context.destination);
          tone.onended = () => {
            notes.delete(tone);
            tone.disconnect();
            volume.disconnect();
          };
          notes.add(tone);
          tone.start(start);
          tone.stop(start + .27);
        });
      } catch { /* Visual and textual notation still describe the sequence. */ }
    };
    if (context.state === 'running') schedule();
    else resuming?.then(schedule);
  }

  function quiet() {
    music?.pause();
    stopEffects();
    stopNotes();
    document.dispatchEvent(new Event('garden:audioquiet'));
  }

  function setMuted(value) {
    if (muted === value) return;
    muted = value;
    if (muted) quiet();
    else {
      unlockNotes();
      syncMusic();
    }
  }

  function setMode(next) {
    if (mode === next) return;
    mode = next;
    stopEffects();
    stopNotes();
    ducked = false;
    clearEmphasis();
    if (music) {
      // Reuse a single element so pending play requests cannot leave two loops running.
      music.pause();
      music.src = file(tracks[mode]);
    }
    syncMusic();
  }

  function duck(value) {
    if (ducked === value) return;
    ducked = value;
    clearEmphasis();
    syncMusic();
  }

  function activate(event) {
    if (!event.isTrusted || document.hidden || parked || !focused) return;
    activated = true;
    unlockNotes();
    syncMusic();
  }

  document.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.isPrimary && event.button === 0 && event.target.closest?.('button, summary')) activate(event);
  }, true);
  document.addEventListener('pointerup', event => {
    if (event.pointerType !== 'mouse' && event.isPrimary && event.button === 0 && event.target.closest?.('button, summary, #board')) activate(event);
  }, true);
  document.addEventListener('click', event => {
    if (event.target.closest?.('button, summary')) activate(event);
  }, true);
  document.addEventListener('keydown', event => {
    if (!event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey &&
        (['Enter', ' '].includes(event.key) && event.target.closest?.('button, summary') ||
        ['ArrowLeft', 'ArrowRight'].includes(event.key) && document.getElementById('bamboo-dialog')?.open)) activate(event);
  }, true);
  window.addEventListener('blur', () => { focused = false; quiet(); });
  window.addEventListener('focus', () => { focused = true; syncMusic(); });
  window.addEventListener('pagehide', () => { parked = true; quiet(); });
  window.addEventListener('pageshow', () => { parked = false; focused = document.hasFocus(); syncMusic(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) quiet();
    else syncMusic();
  });

  window.GardenAudio = { play, playNotes, stopEffects, stopNotes, setMuted, setMode, duck };
})();
