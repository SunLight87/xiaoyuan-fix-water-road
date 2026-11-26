(() => {
  'use strict';

  const names = ['初泉', '石下新渠', '分水', '回澜', '双弯', '石隙', '转溪', '满庭'];
  const sideNames = [
    ['twins-a', '双泉小院'],
    ['twins-b', '花床搬家了'],
    ['stone-bridge', '石桥花圃'],
    ['return-stream', '回水廊'],
    ['turning-sluice', '转角石闸'],
  ];
  const drawer = document.getElementById('journal-dialog');
  const stamps = document.getElementById('stamps');
  const sideStamps = document.getElementById('side-stamps');
  const wishStamps = document.getElementById('wish-stamps');
  const wishCount = document.getElementById('wish-collection-count');
  const special = document.getElementById('special-stamp');
  const sluiceSpecial = document.getElementById('turning-sluice-stamp');
  const viewer = document.getElementById('journal-open');
  const gardenArt = document.querySelector('.bloom-art');
  const gardenImage = gardenArt.querySelector('img');
  const gardenName = gardenArt.querySelector('figcaption strong');
  const originalGarden = {
    src: gardenImage.getAttribute('src'),
    alt: gardenImage.alt,
    name: gardenName.textContent,
  };
  let previousBoard = null;

  function syncGardenPortrait(data) {
    const plant = GardenArt.species(data.lastFlowerIndex);
    const imagePath = plant?.src ?? originalGarden.src;
    if (gardenImage.getAttribute('src') !== imagePath) gardenImage.setAttribute('src', imagePath);
    gardenImage.alt = plant ? `庭院里新开的${plant.name}` : originalGarden.alt;
    gardenName.textContent = plant?.name ?? originalGarden.name;
    gardenArt.classList.toggle('is-variety', Boolean(plant));
  }

  function animateBoard(data) {
    const board = [...document.querySelectorAll('#board .cell')];
    const now = board.map(cell => ({
      type: cell.dataset.type,
      angle: parseInt(cell.style.getPropertyValue('--rotation')) || 0,
      stacked: !!cell.querySelector('.under'),
    }));
    const old = previousBoard;
    previousBoard = { id: data.levelId, watered: data.watered, cells: now };
    if (!old || old.id !== data.levelId || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    now.forEach((item, index) => {
      const was = old.cells[index];
      const icon = board[index].querySelector('.tile-icon');
      if (!was || !icon || !icon.animate) return;
      if (was.stacked && data.watered > old.watered && item.type !== 'empty' && (!item.stacked || item.type !== was.type)) {
        icon.animate([
          { opacity: 0, transform: 'translateY(8px) scale(.83)' },
          { opacity: 1, transform: 'translateY(-2px) scale(1.04)' },
          { transform: 'none' },
        ], { duration: 330, easing: 'ease-out' });
      } else if (was.type === 'K' && item.type === 'K' && item.angle !== was.angle) {
        const from = (item.angle - was.angle + 360) % 360 === 90 ? -90 : 90;
        icon.animate([{ transform: `rotate(${from}deg)` }, { transform: 'rotate(0deg)' }], {
          duration: 240,
          easing: 'cubic-bezier(.15,.75,.3,1)',
        });
      }
    });

    if (data.watered > old.watered) {
      const flowers = document.querySelectorAll('#flower-marks .flower-mark');
      flowers[data.lastFlowerIndex]?.animate?.([
        { transform: 'scale(.6)' },
        { transform: 'scale(1.22)' },
        { transform: 'none' },
      ], { duration: 360 });
    }
  }

  let completed = [];
  let sideCompleted = [];
  let daylilyStamp = false;
  let oneTurn = false;
  let cleverSluice = false;
  try {
    oneTurn = localStorage.getItem('garden-book-oneturn-v1') === 'yes';
    cleverSluice = localStorage.getItem('garden-book-sluice-zero-v1') === 'yes';
  } catch {
    // The marks still work for this page session when storage is unavailable.
  }

  function renderMainStamps() {
    stamps.replaceChildren(...names.map((name, index) => {
      const earned = completed.includes(index + 1);
      const stamp = document.createElement('li');
      stamp.classList.toggle('earned', earned);
      const art = document.createElement('i');
      art.innerHTML = GardenArt.flower(earned, index);
      const title = document.createElement('b');
      title.textContent = name;
      const info = document.createElement('small');
      info.textContent = earned ? '已收录' : `第 ${index + 1} 关`;
      stamp.append(art, title, info);
      return stamp;
    }));
  }

  function renderSideStamps() {
    sideStamps.replaceChildren(...sideNames.map(([id, name], index) => {
      const earned = sideCompleted.includes(id);
      const stamp = document.createElement('li');
      stamp.classList.toggle('earned', earned);
      const art = document.createElement('i');
      art.innerHTML = GardenArt.flower(earned, index + names.length);
      const title = document.createElement('b');
      title.textContent = name;
      const info = document.createElement('small');
      info.textContent = earned ? '已收录' : '番外';
      stamp.append(art, title, info);
      return stamp;
    }));
    const count = document.getElementById('side-collection-count');
    count.textContent = `${sideCompleted.length} / ${sideNames.length}`;
  }

  function renderWishStamp() {
    if (wishCount) wishCount.textContent = `${daylilyStamp ? 1 : 0} / 1`;
    if (!wishStamps) return;
    const stamp = document.createElement('li');
    stamp.classList.toggle('earned', daylilyStamp);
    stamp.dataset.stampId = 'daylily-last';
    const icon = document.createElement('i');
    icon.innerHTML = GardenArt.flower(daylilyStamp, 0);
    const title = document.createElement('b');
    title.textContent = '萱草收尾';
    const info = document.createElement('small');
    info.textContent = daylilyStamp ? '已收录' : '让萱草最后开';
    stamp.append(icon, title, info);
    wishStamps.replaceChildren(stamp);
  }

  function render() {
    renderMainStamps();
    renderSideStamps();
    renderWishStamp();
    special.textContent = oneTurn
      ? '一转双花 · 已收录'
      : '一转双花 · 第 4 关只转一次弯管并通关';
    special.classList.toggle('earned', oneTurn);
    sluiceSpecial.textContent = cleverSluice
      ? '巧借石闸 · 已收录'
      : '巧借石闸 · 转角石闸不转弯管，浇开两床花';
    sluiceSpecial.classList.toggle('earned', cleverSluice);
  }

  document.addEventListener('garden:update', event => {
    const data = event.detail || {};
    animateBoard(data);
    syncGardenPortrait(data);

    const ids = Array.isArray(data.completed) ? data.completed.map(Number) : [];
    const nextSideIds = Array.isArray(data.sideCompleted) ? data.sideCompleted.filter(id => typeof id === 'string') : [];
    const addedMain = ids.some(id => !completed.includes(id));
    const addedSide = nextSideIds.some(id => !sideCompleted.includes(id));
    const hasWishStamp = Array.isArray(data.wishStamps) && data.wishStamps.includes('daylily-last');
    const addedWish = hasWishStamp && !daylilyStamp;
    completed = ids;
    sideCompleted = sideNames.map(([id]) => id).filter(id => nextSideIds.includes(id));
    daylilyStamp = hasWishStamp;

    if (data.status === 'won' && Number(data.levelId) === 4 && data.rotations === 1) {
      oneTurn = true;
      try { localStorage.setItem('garden-book-oneturn-v1', 'yes'); } catch { /* Session mark remains active. */ }
    }
    if (data.status === 'won' && data.levelId === 'turning-sluice' && data.rotations === 0) {
      cleverSluice = true;
      try { localStorage.setItem('garden-book-sluice-zero-v1', 'yes'); } catch { /* Session mark remains active. */ }
    }

    if ((addedMain || addedSide || addedWish) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.querySelector('.bloom-art').animate?.([
        { filter: 'brightness(1)' },
        { filter: 'brightness(1.12) saturate(1.2)' },
        { filter: 'brightness(1)' },
      ], { duration: 650 });
    }
    if (drawer.open) render();
  });

  viewer.addEventListener('click', () => {
    if (drawer.open) return;
    render();
    if (typeof drawer.showModal === 'function') drawer.showModal();
    else drawer.setAttribute('open', '');
  });
  document.getElementById('journal-close').addEventListener('click', () => {
    if (typeof drawer.close === 'function') drawer.close();
    else drawer.removeAttribute('open');
  });
})();
