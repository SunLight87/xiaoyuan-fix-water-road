(() => {
  'use strict';
  const cache = new Map();
  function bitmap(key, width, height, paint) {
    if (!cache.has(key)) {
      const canvas = document.createElement('canvas');
      canvas.width = width * 3;
      canvas.height = height * 3;
      const g = canvas.getContext('2d');
      g.scale(3, 3);
      paint(g);
      cache.set(key, canvas.toDataURL());
    }
    return cache.get(key);
  }
  function img(url) { return '<img src="' + url + '" aria-hidden="true" alt="" draggable="false">'; }
  function tile(type,rotation=0) {
    if(type==='S') return img('assets/spring.webp');
    if(type==='F') return img('assets/flowerbed.webp');
    if(type==='J') return img('assets/cross.webp');
    if(type==='K') return '<img src="assets/bend.webp" style="transform:rotate('+((rotation%4)*90)+'deg)" aria-hidden="true" alt="" draggable="false">';
    return '';
  }
  function bloom(index) {
    const palettes=[['#eb9a48','#bb6335'],['#dd917b','#ac5e54'],['#dfb84e','#b98e39'],['#cd8fba','#a16a92'],['#ecb582','#bd865f'],['#b4a5d8','#8776a1'],['#ebaa77','#c17b58'],['#f3c36e','#b88b3c']];
    return bitmap('flower'+index,42,42,g=>{
      const [light,dark]=palettes[index%palettes.length],n=5+index%3;
      g.translate(21,20);
      for(let p=0;p<n;p++){
        g.rotate(2*Math.PI/n);g.beginPath();g.moveTo(0,4);g.bezierCurveTo(-12,-3,-9,-16,0,-17);g.bezierCurveTo(9,-13,9,-2,0,4);
        g.fillStyle=light;g.strokeStyle=dark;g.lineWidth=1.15;g.fill();g.stroke();
        g.beginPath();g.moveTo(0,-13);g.quadraticCurveTo(-1,-8,0,-3);g.stroke();
      }
      g.beginPath();g.arc(0,0,4.5,0,2*Math.PI);g.fillStyle='#99713b';g.fill();
      g.beginPath();g.arc(-1,-1,2,0,2*Math.PI);g.fillStyle='#f7d677';g.fill();
    });
  }
  const plantedFlowers = [
    { src: 'assets/bloom-daylily.webp', name: '萱草' },
    { src: 'assets/bloom-gardenia.webp', name: '栀子' },
    { src: 'assets/bloom-peony.webp', name: '牡丹' },
    { src: 'assets/bloom-iris.webp', name: '鸢尾' },
  ];
  function species(index) {
    return Number.isInteger(index) && index >= 0 ? plantedFlowers[index % plantedFlowers.length] : null;
  }
  function planted(index) {
    const plant = species(index);
    return plant ? img(plant.src) : '';
  }
  function flower(opened, index = 0) {
    if (opened) return img(bloom(Number.isInteger(index) ? index : 0));
    return img(bitmap('unopened-bud', 42, 42, g => {
      g.fillStyle = '#78895d';
      g.fill(new Path2D('M19 37 Q22 25 21 17 L23 17 Q25 26 21 37 Z M21 32 Q10 31 8 21 Q20 21 22 30 Z M22 28 Q28 16 35 17 Q34 26 22 29 Z'));
      g.fillStyle = '#d49975';
      g.fill(new Path2D('M22 22 C13 19 15 10 21 4 C29 8 31 18 22 22 Z'));
      g.strokeStyle = '#866647';
      g.lineWidth = 1.5;
      g.stroke(new Path2D('M21 6 Q26 15 22 21'));
    }));
  }
  window.GardenArt = {tile, flower, planted, species};
  document.querySelectorAll('[data-tile]').forEach(el=>el.innerHTML=tile(el.dataset.tile));
  const symbols={
    map:'M3 5 L9 3 L15 6 L21 4 L21 19 L15 21 L9 18 L3 20 Z M9 3 L9 18 M15 6 L15 21',
    book:'M12 6 Q7 2 3 4 L3 19 Q7 17 12 20 Q17 17 21 19 L21 4 Q16 2 12 6 L12 20',
    leaf:'M4 17 Q2 5 21 3 Q20 18 10 19 Q6 19 4 17 M4 21 Q7 14 16 8',
    flower:'M12 9 C5 -2 1 9 8 12 C-2 17 7 23 12 16 C17 25 25 17 17 12 C24 5 15 0 12 9 Z M14 12 A2 2 0 1 1 10 12 A2 2 0 1 1 14 12',
    bulb:'M8 16 Q8 14 6 12 A7 7 0 1 1 18 12 Q16 14 16 16 Z M9 19 L15 19 M10 22 L14 22',
    undo:'M8 4 L3 9 L8 14 M4 9 L14 9 Q21 9 21 15 Q21 20 15 20 L12 20',
    sound:'M3 9 L7 9 L12 5 L12 19 L7 15 L3 15 Z M16 9 Q20 12 16 15 M18 6 Q24 12 18 18'
  };
  document.querySelectorAll('[data-symbol]').forEach(el=>{
    const key=el.dataset.symbol, path=symbols[key];if(!path)return;
    el.innerHTML=img(bitmap('sym-'+key,24,24,g=>{
      g.strokeStyle=el.closest('.primary')?'#ffffec':'#55715a';g.lineWidth=1.65;g.lineCap='round';g.lineJoin='round';g.stroke(new Path2D(path));
    }));
  });
  const help=document.getElementById('help-dialog');
  document.getElementById('help').onclick=()=>help.showModal();
  for (const id of ['help-close','help-done']) document.getElementById(id).onclick=()=>help.close();
})();
