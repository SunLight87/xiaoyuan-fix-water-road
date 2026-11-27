(function () {
  "use strict";

  function create(level) {
    return {
      rain: [...level.rain],
      beats: level.beats ?? level.rain[0] + level.rain[1],
      fills: level.nodes.map((node) => node.fill),
      dirs: level.nodes.map((node) => node.dir),
      blooms: level.flowers.map(() => 0),
      chordMet: false,
      log: [],
      last: []
    };
  }

  function status(level, state) {
    const flowersReady = level.anyBloom
      ? state.blooms.some((count) => count > 0)
      : level.goals.every((count, flower) => state.blooms[flower] >= count);
    if (flowersReady && (!level.chord?.length || state.chordMet)) return "won";
    if (state.beats === 0 || state.rain.every((count) => count === 0)) return "dry";
    return "playing";
  }

  function drop(level, state, side) {
    if ((side !== 0 && side !== 1) || state.rain[side] === 0 || status(level, state) !== "playing") {
      return state;
    }

    const next = {
      rain: [...state.rain],
      beats: state.beats - 1,
      fills: [...state.fills],
      dirs: [...state.dirs],
      blooms: [...state.blooms],
      chordMet: state.chordMet,
      log: [...state.log, side],
      last: []
    };
    next.rain[side] -= 1;

    const watered = new Set();
    let index = level.inlets[side];
    while (index !== -1) {
      const node = level.nodes[index];
      const dir = next.dirs[index];
      if (next.fills[index] === 0) {
        next.fills[index] = 1;
        next.last.push({ node: index, kind: "hold", dir });
        break;
      }

      next.fills[index] = 0;
      next.dirs[index] = 1 - dir;
      const flower = node.flowers[dir];
      next.blooms[flower] += 1;
      watered.add(flower);
      // Replay uses the orientation that routed this drop, before the tube flipped.
      next.last.push({ node: index, kind: "tip", dir });
      index = node.tails[dir];
    }
    if (level.chord?.length && level.chord.every((flower) => watered.has(flower))) {
      next.chordMet = true;
    }
    return next;
  }

  function futureKey(state) {
    return [state.rain, state.beats, state.fills, state.dirs, state.blooms, state.chordMet].join("|");
  }

  function hint(level, state) {
    if (status(level, state) !== "playing") return null;

    const queue = [{ state, firstSide: null }];
    const seen = new Set([futureKey(state)]);
    for (let index = 0; index < queue.length; index += 1) {
      const current = queue[index];
      for (const side of [0, 1]) {
        const next = drop(level, current.state, side);
        if (next === current.state) continue;
        const firstSide = current.firstSide ?? side;
        const outcome = status(level, next);
        if (outcome === "won") return firstSide;
        if (outcome === "dry") continue;

        const key = futureKey(next);
        if (seen.has(key)) continue;
        seen.add(key);
        queue.push({ state: next, firstSide });
      }
    }
    return null;
  }

  globalThis.BambooRules = { create, drop, status, hint };
})();
