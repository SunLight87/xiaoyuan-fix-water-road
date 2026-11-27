(function () {
  "use strict";

  // Directions run clockwise from north. An elbow opens at rotation and rotation + 1.
  function neighbor(level, index, direction) {
    switch (direction) {
      case 0: return index >= level.cols ? index - level.cols : -1;
      case 1: return index % level.cols < level.cols - 1 ? index + 1 : -1;
      case 2: return index + level.cols < level.board.length ? index + level.cols : -1;
      case 3: return index % level.cols > 0 ? index - 1 : -1;
      default: return -1;
    }
  }

  function directionTo(level, from, to) {
    for (let direction = 0; direction < 4; direction += 1) {
      if (neighbor(level, from, direction) === to) return direction;
    }
    return -1;
  }

  function isChannel(tile) {
    return tile?.type === "J" || tile?.type === "K";
  }

  function openAt(tile, direction) {
    return tile.type === "J" || direction === tile.rotation || direction === (tile.rotation + 1) % 4;
  }

  function tideAllows(level, channel, waterings) {
    const requiredTide = level.tides?.[channel.id];
    return requiredTide === undefined || requiredTide === waterings % 2;
  }

  function gateAllows(level, flower, wateredIds) {
    const prerequisite = level.gates?.[flower.id];
    return prerequisite === undefined || wateredIds.includes(prerequisite);
  }

  function checkPath(state, path, { partial = false } = {}) {
    if (!Array.isArray(path) || path.length < 1 || path.length > 3 || (!partial && path.length !== 3)) {
      return { ok: false, reason: "wrongLength" };
    }
    for (const index of path) {
      if (!Number.isInteger(index) || index < 0 || index >= state.board.length) {
        return { ok: false, reason: "outOfBounds" };
      }
    }
    if (new Set(path).size !== path.length) return { ok: false, reason: "repeatedCell" };

    const [sourceIndex, channelIndex, flowerIndex] = path;
    if (state.board[sourceIndex][0]?.type !== "S") return { ok: false, reason: "wrongTile" };
    if (path.length === 1) return { ok: true, reason: null };
    const channel = state.board[channelIndex][0];
    if (!isChannel(channel) || (path.length === 3 && state.board[flowerIndex][0]?.type !== "F")) {
      return { ok: false, reason: "wrongTile" };
    }
    const from = directionTo(state.level, channelIndex, sourceIndex);
    const to = path.length === 3 ? directionTo(state.level, channelIndex, flowerIndex) : null;
    if (from < 0 || to === -1) return { ok: false, reason: "notAdjacent" };
    if (!openAt(channel, from) || (to !== null && !openAt(channel, to))) {
      return { ok: false, reason: "wrongPort" };
    }
    if (!tideAllows(state.level, channel, state.waterings)) return { ok: false, reason: "lowTide" };
    if (to !== null && !gateAllows(state.level, state.board[flowerIndex][0], state.wateredIds)) {
      return { ok: false, reason: "lockedFlower" };
    }
    return { ok: true, reason: null };
  }

  function canAppend(state, path, index) {
    return Array.isArray(path) && checkPath(state, [...path, index], { partial: true }).ok;
  }

  function orientationForBend(from, to) {
    if ((from + 1) % 4 === to) return from;
    if ((to + 1) % 4 === from) return to;
    return -1;
  }

  // Omitting progress includes all geometrically possible routes for blockage diagnosis.
  function candidateRoutes(level, board, progress) {
    const routes = [];
    for (let index = 0; index < board.length; index += 1) {
      const channel = board[index][0];
      if (!isChannel(channel) || (progress && !tideAllows(level, channel, progress.waterings))) continue;

      const neighbors = [0, 1, 2, 3].map((direction) => neighbor(level, index, direction));
      for (let from = 0; from < 4; from += 1) {
        const sourceIndex = neighbors[from];
        if (board[sourceIndex]?.[0]?.type !== "S") continue;
        for (let to = 0; to < 4; to += 1) {
          const flowerIndex = neighbors[to];
          const flower = board[flowerIndex]?.[0];
          if (flower?.type !== "F" || (progress && !gateAllows(level, flower, progress.wateredIds))) continue;
          const rotation = channel.type === "K" ? orientationForBend(from, to) : channel.rotation;
          if (rotation === -1) continue;
          routes.push({ path: [sourceIndex, index, flowerIndex], turns: (rotation - channel.rotation + 4) % 4 });
        }
      }
    }
    return routes;
  }

  function create(level) {
    return {
      level,
      board: level.board.map((stack) => stack.map((tile) => ({ ...tile }))),
      flowerIds: level.board.flat().filter((tile) => tile.type === "F").map((tile) => tile.id).sort(),
      wateredIds: [],
      waterings: 0,
      rotations: 0,
      moves: 0,
      history: [],
      lastPath: null
    };
  }

  function record(state, changes) {
    const { board, wateredIds, waterings, rotations, moves, lastPath } = state;
    return {
      ...state,
      ...changes,
      moves: moves + 1,
      history: [...state.history, { board, wateredIds, waterings, rotations, moves, lastPath }]
    };
  }

  function removed(board, path) {
    const next = board.slice();
    for (const index of path) next[index] = board[index].slice(1);
    return next;
  }

  function commit(state, path) {
    if (state.waterings === state.flowerIds.length || !checkPath(state, path).ok) return state;
    const flower = state.board[path[2]][0];
    return record(state, {
      board: removed(state.board, path),
      wateredIds: [...state.wateredIds, flower.id],
      waterings: state.waterings + 1,
      lastPath: path.slice()
    });
  }

  function rotate(state, index) {
    if (!Number.isInteger(index) || state.waterings === state.flowerIds.length) return state;
    const tile = state.board[index]?.[0];
    if (tile?.type !== "K" || !candidateRoutes(state.level, state.board, state).length) return state;
    const board = state.board.slice();
    board[index] = [{ ...tile, rotation: (tile.rotation + 1) % 4 }, ...board[index].slice(1)];
    return record(state, { board, rotations: state.rotations + 1 });
  }

  function undo(state) {
    if (!state.history.length) return state;
    return {
      ...state,
      ...state.history[state.history.length - 1],
      history: state.history.slice(0, -1)
    };
  }

  function flowerBlockage(state, id, index, depth) {
    if (depth > 0) return { cause: "covered", message: "这块花床还压在施工牌下面。" };

    const currentPaths = candidateRoutes(state.level, state.board).filter(({ path }) => path[2] === index);
    if (currentPaths.length) {
      if (!gateAllows(state.level, state.board[index][0], state.wateredIds)) {
        return { cause: "lockedFlower", message: "前置花床还没开，这块花床的闸门关着。" };
      }
      if (currentPaths.every(({ path }) => !tideAllows(state.level, state.board[path[1]][0], state.waterings))) {
        return { cause: "lowTide", message: "通往这块花床的潮渠都在等下一次换潮。" };
      }
    }

    let next = state;
    for (let step = state.history.length - 1; step >= 0; step -= 1) {
      const previous = state.history[step];
      const usedPath = next.lastPath;
      next = previous;
      // Rotations cannot remove a route that permits turning, so only check past commits.
      if (usedPath === previous.lastPath) continue;
      const formerPaths = candidateRoutes(state.level, previous.board)
        .filter(({ path }) => previous.board[path[2]][0].id === id);
      if (!formerPaths.length) continue;

      const when = usedPath === state.lastPath ? "刚才" : "之前";
      if (formerPaths.every(({ path }) => path[1] === usedPath[1])) {
        return { cause: "channel", message: `这块花床还需要${when}用掉的水渠。` };
      }
      if (formerPaths.every(({ path }) => path[0] === usedPath[0])) {
        return { cause: "source", message: `这块花床还需要${when}用掉的泉眼。` };
      }
      return { cause: "shared", message: "原来的供水路线分别失去了泉眼或水渠。" };
    }

    const nearby = [0, 1, 2, 3].map((direction) => state.board[neighbor(state.level, index, direction)]);
    if (nearby.some((stack) => isChannel(stack?.[0]))) {
      return { cause: "disconnected", message: "花床旁的水渠接不到可用泉眼。" };
    }
    if (nearby.some((stack) => stack?.slice(1).some(isChannel))) {
      return { cause: "coveredChannel", message: "花床旁的水渠还压在施工牌下面。" };
    }
    return { cause: "disconnected", message: "这块花床旁没有可用的水渠。" };
  }

  function blockedFlowers(state) {
    const blocked = [];
    state.board.forEach((stack, index) => {
      stack.forEach((tile, depth) => {
        if (tile.type !== "F") return;
        blocked.push({ id: tile.id, index, depth, ...flowerBlockage(state, tile.id, index, depth) });
      });
    });
    return blocked;
  }

  function inspect(state) {
    const won = state.waterings === state.flowerIds.length;
    const candidates = won ? [] : candidateRoutes(state.level, state.board, state);
    const routes = candidates.filter(({ turns }) => turns === 0).map(({ path }) => path);
    const status = won ? "won" : candidates.length ? "playing" : "stuck";
    const blocked = status === "stuck" ? blockedFlowers(state) : [];
    const target = state.level.wishTarget;
    let wishStatus = "none";
    if (target) {
      if (won) wishStatus = state.wateredIds.at(-1) === target ? "met" : "missed";
      else wishStatus = wishHint(state) ? "active" : "missed";
    }
    return {
      status,
      wishStatus,
      needsRotation: Boolean(candidates.length) && routes.length === 0,
      routes,
      blockedFlowers: blocked,
      stuckReason: blocked.find(({ depth }) => depth === 0)?.message ?? blocked[0]?.message ?? ""
    };
  }

  function hint(state, finalFlower = null) {
    const remaining = state.flowerIds.length - state.waterings;
    if (remaining === 0 || state.wateredIds.includes(finalFlower)) return null;

    const memo = new Map();
    function search(board, wateredIds) {
      const waterings = wateredIds.length;
      const left = state.flowerIds.length - waterings;
      if (left === 0) return { moves: 0 };
      // Each stack depth fixes the remaining tiles and which flower beds have been watered.
      // Search turns only the elbow it consumes, so unused elbows keep their current rotation.
      const key = board.map((stack) => stack.length).join(",");
      if (memo.has(key)) return memo.get(key);

      let best = null;
      for (const { path, turns } of candidateRoutes(state.level, board, { wateredIds, waterings })) {
        const flowerId = board[path[2]][0].id;
        if (finalFlower && (flowerId === finalFlower) !== (left === 1)) continue;
        const rest = search(removed(board, path), [...wateredIds, flowerId]);
        if (!rest) continue;
        const moves = 1 + turns + rest.moves;
        if (!best || moves < best.moves || (moves === best.moves && turns < best.turns)) {
          best = { path, turns, moves };
        }
      }
      memo.set(key, best);
      return best;
    }

    const next = search(state.board, state.wateredIds);
    if (!next) return null;
    return next.turns
      ? { type: "rotate", index: next.path[1], path: next.path, turns: next.turns }
      : { type: "commit", path: next.path };
  }

  function wishHint(state) {
    return state.level.wishTarget ? hint(state, state.level.wishTarget) : null;
  }

  globalThis.GardenRules = Object.freeze({ create, checkPath, canAppend, commit, rotate, undo, inspect, hint, wishHint });
})();
