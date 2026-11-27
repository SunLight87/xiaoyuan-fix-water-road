(() => {
  'use strict';

  const {
    GardenLevels: levels, GardenSideLevels: sideLevels = [], GardenWishLevels: wishLevels = [],
    GardenRules: rules, GardenArt: art, GardenAudio: audio, GardenFX: fx,
  } = window;
  const ids = [
    'board', 'board-wrap', 'flow', 'level-counter', 'level-title', 'tip',
    'flower-count', 'flower-marks', 'steps', 'hint', 'undo', 'reset', 'sound',
    'next', 'map', 'map-dialog', 'map-close', 'level-list', 'status',
    'collection-count', 'progress-fill', 'side-entry', 'side-list', 'rest',
    'rest-dialog', 'rest-summary', 'rest-close', 'rest-x',
    'wish-entry', 'wish-list', 'wish-panel', 'wish-goal', 'wish-order',
    'help', 'help-dialog', 'journal-open', 'journal-dialog', 'layers', 'layers-dialog', 'layers-close',
  ];
  const ui = Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));
  const labels = { S: '泉眼', J: '水渠', K: '弯管', F: '花床' };
  const underLabels = { S: '泉', J: '渠', K: '弯', F: '花' };
  const directions = [
    { name: '上和右', arrows: '↑→' },
    { name: '右和下', arrows: '→↓' },
    { name: '下和左', arrows: '↓←' },
    { name: '左和上', arrows: '←↑' },
  ];
  const strategyClues = {
    'twins-a': '看看这一步会露出什么，再想想该留哪些泉眼给下层。',
    'twins-b': '留意花床露出的位置，再找找哪眼泉还能接到它。',
    'stone-bridge': '沿着桥边的渠看一圈，看看哪眼泉还得留给别处。',
    'return-stream': '想想双用渠用过一次后，哪块花床还能借它接到泉眼。',
    'turning-sluice': '对照下层弯管的开口，看看浇完眼前的花以后还要留下什么。',
    'wish-a': '先想想花床下的泉露出来后，还能借哪段渠。',
    'wish-b': '想留萱草到最后，最后一手准备用哪段渠？',
  };
  const storageKey = 'courtyard-water.progress.v2';
  const legacyKey = 'courtyard-water.progress.v1';
  const daylilyStamp = 'daylily-last';
  const wishFlowerNames = { F1: '萱草', F2: '栀子', F3: '牡丹' };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const progress = readProgress() || {
    passed: new Set(), sidePassed: new Set(), wishPassed: new Set(), wishStamps: new Set(), muted: false,
  };
  const mainTrack = { id: 'main', label: '主线', levels, passed: progress.passed };
  const sideTrack = { id: 'side', label: '番外', levels: sideLevels, passed: progress.sidePassed };
  const wishTrack = { id: 'wish', label: '花愿', levels: wishLevels, passed: progress.wishPassed };
  const context = ui.flow.getContext('2d');
  const levelNumber = index => String(index + 1).padStart(2, '0');
  const dialogIds = ['map-dialog', 'rest-dialog', 'help-dialog', 'journal-dialog', 'layers-dialog'];

  let track;
  let levelIndex;
  let state;
  let result;
  let cells = [];
  let focusIndex = 0;
  let path = [];
  let closedChannel = null;
  let suggestion = null;
  let hintsUsed = 0;
  let introSourceChosen = false;
  let revealedSource = -1;
  let notice = '';
  let pointer = null;
  let actionTouch = null;
  let handledTouch = null;
  let watering = null;

  function readProgress() {
    try {
      const current = window.localStorage.getItem(storageKey);
      const saved = JSON.parse(current ?? window.localStorage.getItem(legacyKey));
      if (!saved || saved.version !== (current === null ? 1 : 2)) return null;
      const wishPassed = completedIds(wishLevels, saved.wishPassed);
      const earnedWishStamps = wishPassed.has('wish-b') && Array.isArray(saved.wishStamps) && saved.wishStamps.includes(daylilyStamp);
      const loaded = {
        passed: completedIds(current === null ? levels.slice(0, 2) : levels, saved.passed),
        sidePassed: completedIds(sideLevels, saved.sidePassed),
        wishPassed,
        wishStamps: new Set(earnedWishStamps ? [daylilyStamp] : []),
        muted: saved.muted !== false,
      };
      if (current === null) writeProgress(loaded);
      return loaded;
    } catch {
      return null;
    }
  }

  function completedIds(trackLevels, savedIds) {
    const ids = new Set(Array.isArray(savedIds) ? savedIds : []);
    return new Set(trackLevels.filter(level => ids.has(level.id)).map(level => level.id));
  }

  function saveProgress({ toggleSound = false } = {}) {
    const stored = readProgress();
    if (stored) {
      for (const id of stored.passed) progress.passed.add(id);
      for (const id of stored.sidePassed) progress.sidePassed.add(id);
      for (const id of stored.wishPassed) progress.wishPassed.add(id);
      for (const id of stored.wishStamps) progress.wishStamps.add(id);
      if (!toggleSound) progress.muted = stored.muted;
    }
    if (toggleSound) progress.muted = !progress.muted;
    writeProgress(progress);
  }

  function writeProgress(value) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({
        version: 2,
        passed: [...value.passed],
        sidePassed: [...value.sidePassed],
        wishPassed: [...value.wishPassed],
        wishStamps: [...value.wishStamps],
        muted: value.muted,
      }));
    } catch {
      // The current session still uses the in-memory progress.
    }
  }

  function trackUnlocked(targetTrack) {
    return targetTrack === mainTrack || (targetTrack.levels.length > 0 && progress.passed.has(levels[1]?.id));
  }

  function unlocked(targetTrack, index) {
    return trackUnlocked(targetTrack) && (index === 0 || targetTrack.passed.has(targetTrack.levels[index - 1].id));
  }

  function loadLevel(targetTrack, index) {
    const level = targetTrack.levels[index];
    if (watering || !level || !unlocked(targetTrack, index)) return false;
    audio.stopEffects();
    stopPointer();
    dialogIds.forEach(id => closeDialog(ui[id]));
    track = targetTrack;
    levelIndex = index;
    state = rules.create(level);
    result = rules.inspect(state);
    focusIndex = Math.max(0, state.board.findIndex(stack => stack[0]?.type === 'S'));
    path = [];
    resetHint();
    introSourceChosen = false;
    revealedSource = -1;
    notice = '';
    render();
    const position = track === mainTrack ? `第 ${index + 1} 关` : `${track.label}第 ${index + 1} 题`;
    announce(`${position}，${state.level.title}。${ui.tip.textContent}`);
    return true;
  }

  function announce(message) {
    ui.status.textContent = message;
  }

  function tileMarkup(type, rotation = 0) {
    return art?.tile(type, rotation) || '';
  }

  function isChannel(tile) {
    return tile?.type === 'J' || tile?.type === 'K';
  }

  function channelUses(stack, original) {
    const [tile, below] = stack;
    if (tile?.type === 'J' && isChannel(below)) return 2;
    if (stack.length === 1 && isChannel(tile) && original.at(-2)?.type === 'J') return 1;
    return 0;
  }

  const tideNames = ['涨潮', '落潮'];
  const flowerNumber = id => id.slice(1);

  function flowerLabel(tile) {
    return tile?.type === 'F' && state.level.gates ? flowerNumber(tile.id) + '号花' : null;
  }

  function renderMechanics() {
    ui.layers.hidden = !state.level.board.some(stack => stack.length > 2);
    ui.layers.disabled = Boolean(watering);
    const phase = document.getElementById('tide-phase');
    phase.hidden = !state.level.tides;
    if (!phase.hidden) phase.textContent = '此刻 · ' + tideNames[state.waterings % 2];
    const plan = document.getElementById('gate-order');
    plan.hidden = !state.level.gates;
    if (plan.hidden) return;
    plan.replaceChildren();
    for (const [target, key] of Object.entries(state.level.gates)) {
      const clause = document.createElement('span');
      const opened = state.wateredIds.includes(key);
      clause.className = opened ? 'open-gate' : '';
      clause.textContent = opened ? flowerNumber(target) + '号闸已开' :
        '浇' + flowerNumber(key) + '号 → 开' + flowerNumber(target) + '号闸';
      plan.append(clause);
    }
  }

  function openLayers() {
    if (watering || ui.layers.hidden) return;
    stopPointer();
    clearDraft();
    const grid = document.getElementById('layer-grid');
    grid.style.setProperty('--cols', state.level.cols);
    grid.replaceChildren(...state.board.map(stack => {
      const square = document.createElement('div');
      for (const tile of stack) {
        const line = document.createElement('span');
        let label = flowerLabel(tile) || labels[tile.type];
        if (tile.type === 'K') label = '弯' + directions[tile.rotation].arrows;
        const key = state.level.gates?.[tile.id];
        if (key && !state.wateredIds.includes(key)) label += '·等' + flowerNumber(key);
        const tide = state.level.tides?.[tile.id];
        if (tide !== undefined) label += '·' + tideNames[tide];
        line.textContent = label;
        square.append(line);
      }
      if (!stack.length) square.textContent = '空地';
      return square;
    }));
    showDialog(ui['layers-dialog'], ui['layers-close']);
  }

  function renderBoard() {
    const hadFocus = ui.board.contains(document.activeElement);
    const blocked = new Set(result.blockedFlowers?.map(flower => flower.index));
    const watered = new Set(state.wateredIds);
    ui.board.style.setProperty('--cols', state.level.cols);
    ui.board.style.setProperty('--rows', state.level.rows);
    ui['board-wrap'].classList.toggle('tall-board', state.level.rows > state.level.cols);
    ui.board.dataset.track = track.id;
    ui.board.dataset.levelId = String(state.level.id);
    cells = state.board.map((stack, index) => {
      const tile = stack[0];
      const below = stack[1];
      const original = state.level.board[index];
      const bloom = !tile && original.find(tile => tile.type === 'F' && watered.has(tile.id));
      const uses = channelUses(stack, original);
      const remaining = uses ? `还可用${uses}次` : '';
      const namedFlower = track === wishTrack ? wishFlowerNames[tile?.id] : flowerLabel(tile);
      const key = state.level.gates?.[tile?.id];
      const tide = state.level.tides?.[tile?.id];
      const isTarget = tile?.id === state.level.wishTarget;
      const label = uses === 2 ? '双用渠' : namedFlower || labels[tile?.type] || (bloom ? '已开花的空地' : '空地');
      const tileLabel = uses ? `${label} ×${uses}` : label;
      const cell = document.createElement('button');
      const row = Math.floor(index / state.level.cols) + 1;
      const col = (index % state.level.cols) + 1;
      cell.type = 'button';
      cell.className = 'cell';
      cell.dataset.i = String(index);
      cell.dataset.type = tile?.type || 'empty';
      cell.tabIndex = index === focusIndex ? 0 : -1;
      cell.style.setProperty('--rotation', `${(tile?.rotation || 0) * 90}deg`);
      cell.classList.toggle('blocked', result.status === 'stuck' && blocked.has(index));
      cell.classList.toggle('return-channel', uses === 2);
      cell.classList.toggle('bloomed-plot', Boolean(bloom));
      cell.classList.toggle('wish-target', isTarget);
      const description = [`第 ${row} 行第 ${col} 列`, label];
      if (isTarget) description.push('花愿目标，留到最后开');
      if (tile?.type === 'K') description.push(`开口朝${directions[tile.rotation].name}`);
      if (remaining) description.push(remaining);
      if (tile) {
        cell.innerHTML = `<span class="tile-icon" aria-hidden="true">${tileMarkup(tile.type, tile.rotation)}</span><span class="tile-label" aria-hidden="true">${tileLabel}</span>`;
      } else if (bloom) {
        const flower = art?.planted?.(state.flowerIds.indexOf(bloom.id)) || tileMarkup('F');
        cell.innerHTML = `<span class="planted-bloom" aria-hidden="true">${flower}</span>`;
      }
      if (namedFlower) cell.dataset.flowerId = tile.id;
      if (key || tide !== undefined) {
        const tag = document.createElement('span');
        tag.className = 'mechanic-tag';
        tag.setAttribute('aria-hidden', 'true');
        if (key) {
          const open = watered.has(key);
          cell.dataset.gate = key;
          cell.dataset.gateState = open ? 'open' : 'locked';
          tag.textContent = open ? '闸已开' : '等' + flowerNumber(key) + '号';
          description.push(open ? '花闸已开' : '先浇' + flowerNumber(key) + '号花开闸');
        } else {
          const open = state.waterings % 2 === tide;
          cell.dataset.tide = String(tide);
          cell.dataset.tideState = open ? 'open' : 'closed';
          tag.textContent = tideNames[tide] + (open ? '·通' : '·闭');
          description.push(tideNames[tide] + '时通水，当前' + (open ? '可用' : '关闭'));
        }
        cell.append(tag);
      }
      if (isTarget) {
        const mark = document.createElement('span');
        mark.className = 'wish-target-mark';
        mark.setAttribute('aria-hidden', 'true');
        mark.textContent = '末';
        cell.append(mark);
      }
      if (below) {
        const ports = below.type === 'K' ? directions[below.rotation] : null;
        const belowTide = state.level.tides?.[below.id];
        const belowLabel = flowerLabel(below) || (belowTide !== undefined ? tideNames[belowTide] + underLabels[below.type] : underLabels[below.type]);
        const belowDescription = `下层是${belowLabel}${ports ? `，开口朝${ports.name}` : ''}`;
        description.push(belowDescription);
        const under = document.createElement('span');
        under.className = 'under';
        under.dataset.type = below.type;
        under.title = remaining ? `${remaining}，${belowDescription}` : belowDescription;
        under.setAttribute('aria-hidden', 'true');
        under.textContent = ports ? `${belowLabel} ${ports.arrows}` : `下层·${belowLabel}`;
        cell.append(under);
      }
      if (cell.classList.contains('blocked')) description.push('这格有未浇到的花床');
      cell.setAttribute('aria-label', description.join('，'));
      return cell;
    });
    ui.board.replaceChildren(...cells);
    if (hadFocus) cells[focusIndex]?.focus({ preventScroll: true });
  }

  function renderFlowers() {
    const watered = new Set(state.wateredIds);
    const flowers = [...state.flowerIds].map((id, index) => {
      const mark = document.createElement('span');
      const opened = watered.has(id);
      mark.className = `flower-mark ${opened ? 'is-open' : 'is-closed'}`;
      mark.setAttribute('role', 'img');
      const name = track === wishTrack ? wishFlowerNames[id] : `花床 ${index + 1}`;
      mark.setAttribute('aria-label', `${name}，${opened ? '已开花' : '待浇水'}`);
      mark.innerHTML = art?.flower?.(opened, index) || tileMarkup('F');
      return mark;
    });
    ui['flower-marks'].replaceChildren(...flowers);
    ui['flower-count'].textContent = `${watered.size} / ${flowers.length}`;
  }

  function wishFeedback() {
    if (result.status === 'won' || result.wishStatus !== 'missed') return '';
    if (result.status === 'stuck') return '';
    if (state.wateredIds.includes(state.level.wishTarget)) {
      return '萱草已经开了。可以继续浇花，或退一步重排花序。';
    }
    return '这条水路已无法达愿。可以继续浇花，或退一步换条路。';
  }

  function renderWish() {
    if (!ui['wish-panel']) return;
    ui['wish-panel'].hidden = track !== wishTrack;
    if (track !== wishTrack) return;
    ui['wish-panel'].dataset.wishStatus = result.wishStatus;
    const won = result.status === 'won';
    let objective = state.level.wishTarget ? '让萱草最后开（可选）' : '让三床花都开';
    if (won) objective = result.wishStatus === 'met' ? '全院花开 · 花愿达成' : '全院花开';
    if (won && result.wishStatus === 'missed') objective += ' · 可再试萱草收尾';
    if (ui['wish-goal']) ui['wish-goal'].textContent = objective;

    ui['wish-order']?.replaceChildren(...state.flowerIds.map((_, index) => {
      const opened = state.wateredIds[index];
      const name = wishFlowerNames[opened];
      const item = document.createElement('li');
      item.className = `wish-flower ${opened ? 'opened' : 'pending'}`;
      if (opened) item.dataset.flowerId = opened;
      item.textContent = name || '待开';
      item.setAttribute('aria-label', `第 ${index + 1} 朵，${name || '待开'}`);
      return item;
    }));
  }

  function renderSound() {
    audio.setMuted(progress.muted);
    const title = progress.muted ? '开启声音' : '关闭声音';
    for (const control of document.querySelectorAll('[data-sound-toggle]')) {
      control.dataset.muted = String(progress.muted);
      control.setAttribute('aria-pressed', String(!progress.muted));
      control.title = title;
      if (control === ui.sound) control.setAttribute('aria-label', title);
      else control.textContent = progress.muted ? '声音关' : '声音开';
    }
  }

  function renderProgress() {
    ui['collection-count'].textContent = `${progress.passed.size} / ${levels.length}`;
    ui['progress-fill'].style.width = `${100 * progress.passed.size / levels.length}%`;
    const bar = ui['progress-fill'].closest('[role="progressbar"]');
    if (bar) {
      bar.setAttribute('aria-valuenow', String(progress.passed.size));
      bar.setAttribute('aria-valuemax', String(levels.length));
    }
  }

  function renderControls() {
    const won = result.status === 'won';
    const busy = Boolean(watering);
    ui['board-wrap'].classList.toggle('stuck', result.status === 'stuck');
    ui['board-wrap'].classList.toggle('won', won);
    ui['board-wrap'].classList.toggle('wish-board', track === wishTrack);
    ui['board-wrap'].classList.toggle('watering', busy);
    ui.board.setAttribute('aria-busy', String(busy));
    renderAvailability();
    ui.steps.textContent = String(state.moves);
    ui.undo.disabled = !state.history.length || !!watering;
    ui.hint.disabled = result.status !== 'playing' || !!watering;
    ui.reset.textContent = won ? (result.wishStatus === 'missed' ? '再试花愿' : '再玩本关') : '重来';
    ui.next.hidden = !won;
    if (won) ui.next.textContent = nextLabel();
    ui.rest.hidden = !won;
  }

  function renderAvailability() {
    const busy = Boolean(watering);
    for (const id of ['map', 'rest', 'next', 'reset', 'help', 'journal-open', 'layers', 'bamboo-entry']) {
      const control = document.getElementById(id);
      if (control) control.disabled = busy;
    }
    for (const targetTrack of [sideTrack, wishTrack]) {
      const entry = ui[`${targetTrack.id}-entry`];
      if (!entry) continue;
      const available = trackUnlocked(targetTrack);
      entry.disabled = busy || !available;
      entry.title = available ? `进入${targetTrack.label}` : '修通第二院后开放';
    }
  }

  function nextLabel() {
    const following = track.levels[levelIndex + 1];
    if (track === mainTrack) return following ? '下一关' : '查看关卡';
    if (!following) return '返回地图';
    if (track === wishTrack) return '试试萱草收尾';
    return state.level.id === 'twins-a' ? '再玩一题' : `去${following.title}`;
  }

  function defaultTip() {
    if (result.status === 'won') {
      if (track === wishTrack) {
        if (result.wishStatus === 'met') return '三床花都开了，萱草最后开放。“萱草收尾”花愿印已收录。';
        if (result.wishStatus === 'missed') return '三床花都开了。想让萱草最后开，可以再试一次。';
        return '三床花都开了。下一题能把萱草留到最后吗？';
      }
      if (state.level.id === 'twins-a') return '花开齐了。如果地下的花换个位置呢？';
      if (state.level.id === 'turning-sluice') {
        return state.rotations === 0 ? '一回都没转，两朵花都开了。收录“巧借石闸”花印。' : '试试一回都不转，让两朵花开。';
      }
      if (levelIndex === track.levels.length - 1) {
        return track === mainTrack ? '主线花床都浇齐了！' : '番外花床都浇齐了！';
      }
      return '本关花开齐了。';
    }
    if (result.status === 'stuck') return `${result.stuckReason || '花床还没有浇完。'}点“退一步”，换条水路试试。`;
    if (result.wishStatus === 'missed') return wishFeedback();
    if (result.needsRotation) return '点弯管转向，让两个管口分别对准泉眼和花床。';
    return state.level.hint || '从泉眼经过水渠，连到花床。';
  }

  function renderDraft() {
    const suggested = suggestion?.path || [];
    const firstLevel = track === mainTrack && levelIndex === 0 && result.status === 'playing' && !watering;
    const firstRoute = firstLevel ? result.routes[0] : null;
    const coachIndex = firstRoute?.[path.length];
    const coachLabels = ['先点泉眼', '接水渠', '浇花'];
    cells.forEach((cell, index) => {
      const selected = path.includes(index);
      const coaching = index === coachIndex;
      cell.classList.toggle('selected', selected);
      cell.classList.toggle('suggested', suggested.includes(index));
      cell.classList.toggle('first-source-guide', index === firstRoute?.[0] && !introSourceChosen);
      cell.classList.toggle('coach-next', coaching);
      cell.classList.toggle('revealed-source-guide', !watering && index === revealedSource);
      if (coaching) cell.dataset.coach = coachLabels[path.length];
      else delete cell.dataset.coach;
      cell.setAttribute('aria-pressed', String(selected));
    });
    const guidance = ['点相邻的水渠。', '接到相邻的花床。', '松手通水。'];
    ui.tip.textContent = watering ? '水流过去了。' : notice || guidance[path.length - 1] || defaultTip();
    paintFlow();
  }

  function render() {
    const counter = `${levelNumber(levelIndex)} / ${levelNumber(track.levels.length - 1)}`;
    ui['level-counter'].textContent = track === mainTrack ? counter : `${track.label} ${counter}`;
    ui['level-title'].textContent = state.level.title;
    renderBoard();
    renderMechanics();
    renderFlowers();
    renderWish();
    renderSound();
    renderProgress();
    renderControls();
    renderDraft();
    document.dispatchEvent(new CustomEvent('garden:update', {
      detail: {
        levelId: state.level.id,
        status: result.status,
        completed: [...progress.passed],
        sideCompleted: [...progress.sidePassed],
        wishCompleted: [...progress.wishPassed],
        wishStamps: [...progress.wishStamps],
        wishStatus: result.wishStatus,
        flowerOrder: [...state.wateredIds],
        rotations: state.rotations,
        watered: state.wateredIds.length,
        lastFlowerIndex: state.flowerIds.indexOf(state.wateredIds.at(-1)),
      },
    }));
  }

  function clearDraft() {
    path = [];
    closedChannel = null;
    suggestion = null;
    notice = '';
    renderDraft();
  }

  function resetHint() {
    suggestion = null;
    hintsUsed = 0;
  }

  function center(rect, relative = { left: 0, top: 0 }) {
    return { x: rect.left - relative.left + rect.width / 2, y: rect.top - relative.top + rect.height / 2 };
  }

  function trace(points, fraction) {
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    const lengths = points.slice(1).map((point, index) => Math.hypot(point.x - points[index].x, point.y - points[index].y));
    let remaining = lengths.reduce((sum, length) => sum + length, 0) * fraction;
    lengths.some((length, index) => {
      const from = points[index];
      const to = points[index + 1];
      const share = length ? Math.min(1, remaining / length) : 1;
      context.lineTo(from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share);
      remaining -= length;
      return remaining <= 0;
    });
    context.stroke();
  }

  function paintFlow(timestamp = performance.now()) {
    if (!context) return;
    const area = ui.flow.getBoundingClientRect();
    if (!area.width || !area.height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(area.width * ratio);
    const height = Math.round(area.height * ratio);
    if (ui.flow.width !== width) ui.flow.width = width;
    if (ui.flow.height !== height) ui.flow.height = height;
    context.setTransform(width / area.width, 0, 0, height / area.height, 0, 0);
    context.clearRect(0, 0, area.width, area.height);
    const stuck = result.status === 'stuck';
    const route = watering?.path || (stuck ? state.lastPath : path);
    if (!route || route.length < 2) return;
    const points = route.map(index => center(cells[index].getBoundingClientRect(), area));
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.setLineDash(stuck && !watering ? [6, 9] : []);
    context.strokeStyle = stuck && !watering ? '#875d43' : 'rgba(236, 255, 250, 0.90)';
    context.lineWidth = stuck && !watering ? 3 : 13;
    trace(points, 1);
    if (stuck && !watering) return;
    context.strokeStyle = watering ? '#158fba' : '#1685a1';
    context.lineWidth = watering ? 8 : 5;
    const fraction = watering ? Math.min(1, Math.max(0.02, (timestamp - watering.started) / 300)) : 1;
    trace(points, fraction);
    if (watering) {
      context.strokeStyle = '#8be8ef';
      context.lineWidth = 2;
      trace(points, fraction);
      return;
    }
    const end = points.at(-1);
    const from = points.at(-2);
    const angle = Math.atan2(end.y - from.y, end.x - from.x);
    context.save();
    context.translate(end.x, end.y);
    context.rotate(angle);
    context.fillStyle = '#1685a1';
    context.beginPath();
    context.moveTo(5, 0);
    context.lineTo(-8, -6);
    context.lineTo(-8, 6);
    context.closePath();
    context.fill();
    context.restore();
  }

  function finishWatering(effect, feedback = true) {
    if (watering !== effect) return;
    cancelAnimationFrame(effect.frame);
    watering = null;
    if (result.status === 'won') {
      track.passed.add(state.level.id);
      if (result.wishStatus === 'met') progress.wishStamps.add(daylilyStamp);
      saveProgress();
    }
    render();
    if (feedback) {
      const delay = Math.max(0, 360 - (performance.now() - effect.started));
      if (result.status === 'won') audio.play('win', delay);
      else if (result.status === 'stuck') audio.play('blocked', delay);
      fx.press(cells[effect.path[2]]);
      if (!reducedMotion.matches) {
        const target = center(cells[effect.path[2]].getBoundingClientRect());
        fx.bloom(target, result.status === 'won');
      }
    }
    const name = track === wishTrack ? wishFlowerNames[state.wateredIds.at(-1)] : '花';
    const message = result.status === 'playing'
      ? `${name}开了，已浇 ${ui['flower-count'].textContent}。${notice || wishFeedback()}`
      : ui.tip.textContent;
    announce(message);
  }

  function submit(route) {
    if (watering || result.status !== 'playing') return;
    const next = rules.commit(state, route);
    if (next === state) {
      audio.play('blocked');
      clearDraft();
      return;
    }
    state = next;
    result = rules.inspect(state);
    path = [];
    resetHint();
    notice = '';
    if (result.status !== 'won') {
      const revealed = [...new Set(route.map(index => labels[state.board[index][0]?.type]).filter(Boolean))];
      if (revealed.length) {
        notice = `下层露出了${revealed.join('、')}。`;
        if (result.status === 'stuck') notice += defaultTip();
      }
      if (result.status === 'playing') notice += wishFeedback();
    }
    if (track === mainTrack && levelIndex === 1 && result.status === 'playing') {
      revealedSource = route.find(index => state.board[index][0]?.type === 'S') ?? -1;
      if (revealedSource >= 0) notice += '从新露出的泉眼找下一条水路。';
    }
    const effect = { path: [...route], started: performance.now(), frame: 0 };
    watering = effect;
    audio.play('water');
    if (reducedMotion.matches) {
      finishWatering(effect);
      return;
    }
    fx.press(cells[route[2]]);
    ui['board-wrap'].classList.add('watering');
    ui.board.setAttribute('aria-busy', 'true');
    ui.hint.disabled = true;
    ui.undo.disabled = true;
    renderAvailability();
    renderDraft();
    const frame = timestamp => {
      if (watering !== effect) return;
      if (timestamp - effect.started >= 360) {
        finishWatering(effect);
        return;
      }
      paintFlow(timestamp);
      effect.frame = requestAnimationFrame(frame);
    };
    effect.frame = requestAnimationFrame(frame);
  }

  function chooseSource(index) {
    path = [index];
    closedChannel = null;
    introSourceChosen = true;
    revealedSource = -1;
    fx.press(cells[index]);
    audio.play('pick');
  }

  function tapTile(index) {
    if (watering || result.status !== 'playing') return;
    const tile = state.board[index][0];
    const previousChannel = closedChannel;
    closedChannel = null;
    notice = '';
    if (!tile || index === path[0]) {
      if (path.length) {
        fx.press(cells[index]);
        audio.play('undo');
      }
      clearDraft();
      return;
    }
    if (tile.type === 'S') {
      chooseSource(index);
    } else if (!path.length && tile.type === 'K') {
      const next = rules.rotate(state, index);
      if (next === state) return;
      state = next;
      result = rules.inspect(state);
      resetHint();
      notice = `管口现在朝${directions[state.board[index][0].rotation].name}。`;
      render();
      announce(notice);
      fx.press(cells[index]);
      audio.play('turn');
      return;
    } else if (path.length === 2 && index === path[1]) {
      path = [path[0]];
      fx.press(cells[index]);
      audio.play('undo');
    } else if (path.length && rules.canAppend(state, path, index)) {
      path.push(index);
      if (path.length === 3) {
        submit(path);
        return;
      }
      fx.press(cells[index]);
      audio.play('ui');
    } else {
      const triedClosedRoute = previousChannel !== null && path.length === 1 && tile.type === 'F' &&
        rules.checkPath(state, [path[0], previousChannel, index]).reason === 'lowTide';
      notice = invalidTip(triedClosedRoute ? previousChannel : index);
      fx.press(cells[index]);
      audio.play('blocked');
      if (path.length === 1 && isChannel(tile) &&
          rules.checkPath(state, [path[0], index], { partial: true }).reason === 'lowTide') {
        closedChannel = index;
      }
    }
    renderDraft();
    announce(ui.tip.textContent);
  }

  function invalidTip(index) {
    const tile = state.board[index][0];
    const key = state.level.gates?.[tile?.id];
    if (key && !state.wateredIds.includes(key)) return '先浇' + flowerNumber(key) + '号花，才能打开' + flowerNumber(tile.id) + '号花闸。';
    const tide = state.level.tides?.[tile?.id];
    if (tide !== undefined && tide !== state.waterings % 2) return '这段渠等' + tideNames[tide] + '才通。先从别处浇一床花，就会换潮。';
    if (!path.length) return '先选一个泉眼。';
    if (rules.checkPath(state, [...path, index], { partial: true }).reason === 'wrongPort') {
      return '管口没有接上。先取消连线，再点弯管转向。';
    }
    return path.length === 1 ? '泉眼要接到上下左右相邻的水渠。' : '水渠要接到上下左右相邻的花床。';
  }

  function pointerCell(event) {
    const target = event.target.closest?.('.cell');
    return target && ui.board.contains(target) ? Number(target.dataset.i) : -1;
  }

  function startPointer(event) {
    if (watering || result.status !== 'playing' || pointer || !event.isPrimary || event.button !== 0) return;
    const index = pointerCell(event);
    if (index < 0) return;
    // A shorter tracing prompt must not resize the board under a moving finger.
    const messageBox = ui.tip.parentElement;
    messageBox.style.minHeight = messageBox.getBoundingClientRect().height + 'px';
    pointer = {
      id: event.pointerId,
      index,
      x: event.clientX,
      y: event.clientY,
      dragged: false,
      fromSource: state.board[index][0]?.type === 'S',
    };
    try {
      ui.board.setPointerCapture?.(event.pointerId);
    } catch {
      // Document listeners also track pointers when capture is unavailable.
    }
  }

  // Return when the drag segment first enters a cell's interior.
  function segmentEntry(rect, x0, y0, x1, y1) {
    const inset = Math.min(rect.width, rect.height) * 0.11;
    const axes = [
      [x0, x1 - x0, rect.left + inset, rect.right - inset],
      [y0, y1 - y0, rect.top + inset, rect.bottom - inset],
    ];
    let entrance = 0;
    let exit = 1;
    for (const [origin, delta, low, high] of axes) {
      if (delta === 0) {
        if (origin < low || origin > high) return Infinity;
        continue;
      }
      const first = (low - origin) / delta;
      const second = (high - origin) / delta;
      entrance = Math.max(entrance, Math.min(first, second));
      exit = Math.min(exit, Math.max(first, second));
      if (entrance > exit) return Infinity;
    }
    return entrance;
  }

  function trackSample(sample) {
    const x = sample.clientX;
    const y = sample.clientY;
    if (!pointer.dragged) {
      if (Math.hypot(x - pointer.x, y - pointer.y) < 8) return;
      pointer.dragged = true;
      if (pointer.fromSource) chooseSource(pointer.index);
      else path = [];
      notice = '';
    }
    if (!pointer.fromSource) return;
    const crossed = cells.map((cell, index) => ({
      index,
      entry: segmentEntry(cell.getBoundingClientRect(), pointer.x, pointer.y, x, y),
    })).filter(hit => Number.isFinite(hit.entry)).sort((a, b) => a.entry - b.entry);
    crossed.forEach(({ index }) => {
      if (index === path.at(-1)) return;
      if (index === path.at(-2)) {
        path.pop();
        notice = '';
      } else if (path.length < 3 && rules.canAppend(state, path, index)) {
        path.push(index);
        notice = '';
      } else if (path.length < 3 && ['wrongPort', 'lowTide', 'lockedFlower'].includes(rules.checkPath(state, [...path, index], { partial: true }).reason)) {
        notice = invalidTip(index);
      }
    });
    pointer.x = x;
    pointer.y = y;
  }

  function movePointer(event) {
    if (!pointer || pointer.id !== event.pointerId) return;
    for (const sample of event.getCoalescedEvents?.() || []) trackSample(sample);
    trackSample(event);
    if (pointer.dragged) renderDraft();
  }

  function stopPointer() {
    if (!pointer) return;
    const { id } = pointer;
    pointer = null;
    ui.tip.parentElement.style.removeProperty('min-height');
    if (ui.board.hasPointerCapture?.(id)) ui.board.releasePointerCapture(id);
  }

  function releasePointer(event) {
    if (!pointer || pointer.id !== event.pointerId) return;
    movePointer(event);
    const { dragged, index } = pointer;
    const target = cells.findIndex(cell => {
      const box = cell.getBoundingClientRect();
      return event.clientX >= box.left && event.clientX < box.right &&
        event.clientY >= box.top && event.clientY < box.bottom;
    });
    stopPointer();
    if (dragged && path.length === 3 && target === path.at(-1)) {
      submit(path);
    } else if (!dragged && target === index) {
      tapTile(index);
    } else if (dragged && notice) {
      path = [];
      renderDraft();
      announce(notice);
      fx.press(cells[target]);
      audio.play('blocked');
    } else {
      clearDraft();
    }
  }

  function cancelPointer(event) {
    if (!pointer || pointer.id !== event.pointerId) return;
    stopPointer();
    clearDraft();
  }

  function setFocusIndex(index) {
    cells[focusIndex].tabIndex = -1;
    focusIndex = index;
    cells[focusIndex].tabIndex = 0;
  }

  function keyOnBoard(event) {
    const index = pointerCell(event);
    if (index < 0) return;
    const col = index % state.level.cols;
    const offsets = {
      ArrowLeft: col ? -1 : 0,
      ArrowRight: col < state.level.cols - 1 ? 1 : 0,
      ArrowUp: -state.level.cols,
      ArrowDown: state.level.cols,
    };
    if (!Object.hasOwn(offsets, event.key)) return;
    event.preventDefault();
    cells[index + offsets[event.key]]?.focus({ preventScroll: true });
  }

  function showHint() {
    if (watering || result.status !== 'playing') return;
    stopPointer();
    path = [];
    hintsUsed++;
    const needsClue = track !== mainTrack || levelIndex >= 2;
    const wantsWish = Boolean(state.level.wishTarget);
    if (needsClue && hintsUsed === 1) {
      notice = wishFeedback() || strategyClues[state.level.id] || state.level.hint;
    } else {
      const wishRoute = wantsWish ? rules.wishHint(state) : null;
      suggestion = wishRoute || rules.hint(state);
      if (suggestion?.type === 'rotate') {
        const elbow = state.board[suggestion.index][0];
        const orientation = directions[(elbow.rotation + suggestion.turns) % directions.length].name;
        notice = `先把标出的弯管转到开口朝${orientation}，再连起标出的三格。`;
      } else {
        notice = suggestion ? '从标出的泉眼出发，接通标出的三格。' : '试试退一步，给还没浇到的花床留一条路。';
      }
      if (wishRoute) notice += '这一步仍能把萱草留到最后。';
      else if (wantsWish && suggestion) notice += '这一步可帮剩下的花开齐。';
    }
    renderDraft();
    announce(notice);
  }

  function stepBack() {
    if (watering) return;
    stopPointer();
    const next = rules.undo(state);
    if (next === state) return;
    audio.stopEffects();
    state = next;
    result = rules.inspect(state);
    path = [];
    resetHint();
    revealedSource = -1;
    notice = '';
    render();
    announce(`已退一步。${ui.tip.textContent}`);
    fx.press(ui.undo);
    audio.play('undo');
  }

  function closeDialog(dialog) {
    if (!dialog?.open) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  function showDialog(dialog, closeButton) {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    closeButton?.focus({ preventScroll: true });
  }

  function closeMap() {
    closeDialog(ui['map-dialog']);
  }

  function closeRest() {
    closeDialog(ui['rest-dialog']);
  }

  function openRest() {
    const dialog = ui['rest-dialog'];
    if (watering || result.status !== 'won' || dialog.open) return;
    const completed = [
      ...levels.filter(level => progress.passed.has(level.id)),
      ...sideLevels.filter(level => progress.sidePassed.has(level.id)),
      ...wishLevels.filter(level => progress.wishPassed.has(level.id)),
    ];
    const flowerBeds = completed.flatMap(level => level.board.flat()).filter(tile => tile.type === 'F').length;
    const totals = [`${progress.passed.size} 处主线水路`, `${progress.sidePassed.size} 处番外水路`];
    if (progress.wishPassed.size) totals.push(`${progress.wishPassed.size} 处花愿水路`);
    ui['rest-summary'].textContent = `已修好 ${totals.join('、')}，共浇开 ${flowerBeds} 床花。`;
    const score = [];
    for (const step of [...state.history, state]) {
      if (step.waterings <= score.length) continue;
      const [a, b, c] = step.lastPath;
      const cols = state.level.cols;
      const dx = (from, to) => to % cols - from % cols;
      const dy = (from, to) => Math.floor(to / cols) - Math.floor(from / cols);
      const cross = dx(a, b) * dy(b, c) - dy(a, b) * dx(b, c);
      score.push(cross === 0 ? 0 : cross > 0 ? 1 : 2);
    }
    document.dispatchEvent(new CustomEvent('garden:score', { detail: score }));
    showDialog(dialog, ui['rest-close']);
  }

  function openMap() {
    const dialog = ui['map-dialog'];
    if (watering || dialog.open) return;
    stopPointer();
    clearDraft();
    renderMapList(ui['level-list'], mainTrack);
    renderMapList(ui['side-list'], sideTrack);
    renderMapList(ui['wish-list'], wishTrack);
    showDialog(dialog, ui['map-close']);
  }

  function renderMapList(list, targetTrack) {
    if (!list) return;
    list.replaceChildren(...targetTrack.levels.map((level, index) => {
      const option = document.createElement('button');
      const passed = targetTrack.passed.has(level.id);
      const wishMet = targetTrack === wishTrack && level.wishTarget && progress.wishStamps.has(daylilyStamp);
      const isCurrent = targetTrack === track && index === levelIndex;
      option.type = 'button';
      option.className = 'level-option';
      option.dataset.levelId = String(level.id);
      option.disabled = !unlocked(targetTrack, index);
      option.classList.toggle('current', isCurrent);
      option.classList.toggle('passed', passed);
      option.classList.toggle('locked', option.disabled);
      if (isCurrent) option.setAttribute('aria-current', 'true');
      const parts = [
        ['level-number', levelNumber(index)],
        ['level-name', level.title],
        ['level-state', wishMet ? '已达愿' : passed ? '已通关' : option.disabled ? '未解锁' : isCurrent ? '当前' : '可游玩'],
      ];
      parts.forEach(([className, label]) => {
        const span = document.createElement('span');
        span.className = className;
        span.textContent = label;
        option.append(span);
      });
      option.addEventListener('click', () => {
        closeMap();
        if (!isCurrent || result.status === 'won') {
          loadLevel(targetTrack, index);
          cells[focusIndex]?.focus({ preventScroll: true });
        }
      });
      return option;
    }));
  }

  function openTrack(targetTrack) {
    if (watering || !trackUnlocked(targetTrack)) return;
    const index = targetTrack.levels.findIndex((level, position) => unlocked(targetTrack, position) && !targetTrack.passed.has(level.id));
    if (index < 0) {
      openMap();
      ui[`${targetTrack.id}-list`]?.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
      return;
    }
    closeMap();
    if (track !== targetTrack || levelIndex !== index) loadLevel(targetTrack, index);
    cells[focusIndex]?.focus({ preventScroll: true });
  }

  function startActionTouch(event) {
    if (!event.isPrimary) return;
    handledTouch = null;
    if (event.pointerType !== 'touch' || event.button !== 0) return;
    actionTouch = null;
    const button = event.target.closest?.('button');
    if (!button || button.disabled || ui.board.contains(button)) return;
    actionTouch = { id: event.pointerId, button, x: event.clientX, y: event.clientY, cancelled: false };
  }

  function staysOnAction(event, touch) {
    return Math.hypot(event.clientX - touch.x, event.clientY - touch.y) < 10 &&
      document.elementFromPoint(event.clientX, event.clientY)?.closest('button') === touch.button;
  }

  function moveActionTouch(event) {
    if (actionTouch?.id !== event.pointerId || actionTouch.cancelled) return;
    const samples = event.getCoalescedEvents?.() || [];
    actionTouch.cancelled = !staysOnAction(event, actionTouch) || samples.some(sample => !staysOnAction(sample, actionTouch));
  }

  function finishActionTouch(event, cancelled = false) {
    if (!actionTouch || actionTouch.id !== event.pointerId) return;
    const touch = actionTouch;
    actionTouch = null;
    handledTouch = { ...touch, time: performance.now() };
    if (cancelled || touch.cancelled || touch.button.disabled || !staysOnAction(event, touch)) return;
    // A touch after a board drag can reach pointerup without generating a native click.
    touch.button.click();
  }

  function suppressActionTouchMouseEvents(event) {
    if (!event.cancelable || !handledTouch) return;
    const endedOnAction = Array.from(event.changedTouches).some(touch =>
      touch.target.closest?.('button') === handledTouch.button);
    // WebKit can dispatch a mouse click on the new dialog after pointerup opened it.
    if (endedOnAction) event.preventDefault();
  }

  function suppressTouchClick(event) {
    if (!handledTouch || !event.isTrusted || !event.detail || performance.now() - handledTouch.time > 600) return;
    if (event.pointerType && event.pointerType !== 'touch' && !event.sourceCapabilities?.firesTouchEvents) return;
    const samePointer = event.pointerType === 'touch' && event.pointerId === handledTouch.id;
    const sameButton = event.target.closest?.('button') === handledTouch.button;
    const nearStart = Math.hypot(event.clientX - handledTouch.x, event.clientY - handledTouch.y) < 15;
    if (!samePointer && !sameButton && !nearStart) return;
    handledTouch = null;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  ui.board.addEventListener('pointerdown', startPointer);
  document.addEventListener('pointerdown', startActionTouch);
  document.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' && !(event.buttons & 1)) cancelPointer(event);
    else movePointer(event);
    moveActionTouch(event);
  });
  document.addEventListener('pointerup', event => {
    releasePointer(event);
    finishActionTouch(event);
  });
  document.addEventListener('pointercancel', event => {
    cancelPointer(event);
    finishActionTouch(event, true);
  });
  ui.board.addEventListener('lostpointercapture', cancelPointer);
  document.addEventListener('lostpointercapture', event => finishActionTouch(event, true));
  document.addEventListener('touchend', suppressActionTouchMouseEvents, { passive: false });
  document.addEventListener('scroll', () => {
    if (actionTouch) actionTouch.cancelled = true;
  }, { capture: true, passive: true });
  document.addEventListener('click', suppressTouchClick, { capture: true });
  ui.board.addEventListener('click', event => {
    const index = pointerCell(event);
    if (event.detail === 0 && !event.pointerType && !event.sourceCapabilities?.firesTouchEvents && !pointer && index >= 0) tapTile(index);
  });
  ui.board.addEventListener('focusin', event => {
    const index = pointerCell(event);
    if (index >= 0) setFocusIndex(index);
  });
  ui.board.addEventListener('keydown', keyOnBoard);
  ui.board.addEventListener('contextmenu', event => event.preventDefault());
  ui.hint.addEventListener('click', showHint);
  ui.undo.addEventListener('click', stepBack);
  ui.reset.addEventListener('click', () => loadLevel(track, levelIndex));
  ui.map.addEventListener('click', openMap);
  ui.layers.addEventListener('click', openLayers);
  ui['layers-close'].addEventListener('click', () => closeDialog(ui['layers-dialog']));
  ui['map-close'].addEventListener('click', closeMap);
  ui['side-entry'].addEventListener('click', () => openTrack(sideTrack));
  ui['wish-entry']?.addEventListener('click', () => openTrack(wishTrack));
  ui.rest.addEventListener('click', openRest);
  ui['rest-close'].addEventListener('click', closeRest);
  ui['rest-x'].addEventListener('click', closeRest);
  ui.next.addEventListener('click', () => {
    if (watering || result.status !== 'won') return;
    if (track.levels[levelIndex + 1]) {
      loadLevel(track, levelIndex + 1);
      cells[focusIndex]?.focus({ preventScroll: true });
    } else openMap();
  });
  document.addEventListener('click', event => {
    const control = event.target.closest?.('button, summary');
    if (!control || control.matches('.cell, [data-custom-feedback], :disabled')) return;
    fx.press(control);
    if (control.matches('[data-sound-toggle]')) {
      saveProgress({ toggleSound: true });
      renderSound();
    }
    audio.play('ui');
  });
  window.addEventListener('storage', event => {
    if (event.key !== storageKey && event.key !== legacyKey) return;
    const stored = readProgress();
    if (!stored) return;
    progress.muted = stored.muted;
    renderSound();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (document.getElementById('bamboo-dialog')?.open) return;
    if (actionTouch) actionTouch.cancelled = true;
    const open = dialogIds.find(id => ui[id]?.open);
    if (open) {
      event.preventDefault();
      closeDialog(ui[open]);
      return;
    }
    stopPointer();
    if (path.length || suggestion) {
      clearDraft();
      announce('已取消连线。');
    }
  });
  function settleOnLeave() {
    actionTouch = null;
    handledTouch = null;
    stopPointer();
    if (path.length) clearDraft();
    if (watering) finishWatering(watering, false);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) settleOnLeave();
  });
  window.addEventListener('pagehide', settleOnLeave);
  for (const id of ['help', 'journal-open', 'bamboo-entry']) {
    document.getElementById(id)?.addEventListener('click', event => {
      if (watering) {
        event.stopImmediatePropagation();
        return;
      }
      stopPointer();
      clearDraft();
    }, { capture: true });
  }
  window.addEventListener('blur', () => {
    if (actionTouch) actionTouch.cancelled = true;
    if (!pointer) return;
    stopPointer();
    clearDraft();
  });
  window.addEventListener('resize', () => paintFlow());
  if (window.ResizeObserver) new ResizeObserver(() => paintFlow()).observe(ui['board-wrap']);

  const unfinished = levels.findIndex((level, index) => !progress.passed.has(level.id) && unlocked(mainTrack, index));
  loadLevel(mainTrack, unfinished >= 0 ? unfinished : levels.length - 1);
})();
