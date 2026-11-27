(() => {
  'use strict';
  const levels = window.BambooLevels, rules = window.BambooRules, scene = window.BambooScene;
  const audio = window.GardenAudio, fx = window.GardenFX;
  const el = id => document.getElementById('bamboo-' + id);
  const dialog = el('dialog'), progressKey = 'courtyard-water.bamboo.v1';
  const titleNumbers = ['一','二','三','四','五','六'];
  const dryNotes = ['雨歇了。', '两床花还没一起开齐。', '再给翻过身的筒留些雨。', '看看哪根筒的尾水能再翻一筒。', '把尾筒的一滴留给山茶与鸢尾同时开放的那一拍。', '让三只筒都留着一滴，再试从上游落雨。'];
  let replayTimer = null, currentRecord = null;
  let reversed = false, storageProtected = false;
  function stored(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }
  const saved = stored(progressKey);
  if (saved?.version > 1) storageProtected = true;
  const data = saved?.version === 1 ? saved : {};
  const validIndex = i => Number.isInteger(i) && i >= 0 && i < levels.length;
  let index = validIndex(data.index) ? data.index : 0;
  let level = levels[index];
  function restore(item, log) {
    let game = rules.create(item);
    if (!Array.isArray(log) || log.length > game.beats) return game;
    for (const side of log) {
      const next = rules.drop(item, game, side);
      if (next === game) return rules.create(item);
      game = next;
    }
    return game;
  }
  const records = {};
  function importRecords(book) {
    for (const item of levels) {
      const log = book?.[item.id];
      if (Array.isArray(log) && rules.status(item, restore(item,log)) === 'won') records[item.id] = log.slice();
    }
  }
  importRecords(data.records);
  let state = restore(level, data.log), seen = data.seen === true;
  let notice = '';
  function save() {
    if (storageProtected) return;
    try {
      const latest = stored(progressKey);
      if (latest?.version > 1) { storageProtected = true; return; }
      importRecords(latest?.records);
      if (currentRecord) records[currentRecord.id] = currentRecord.log;
      localStorage.setItem(progressKey, JSON.stringify({ version:1, seen, active:false, index, log:state.log, records }));
      currentRecord = null;
    } catch { /* Session remains playable when the host disables local storage. */ }
  }

  const tips = s => s.last.filter(e=>e.kind==='tip');
  const notation = log => log.map(side=>side===0?'左':'右').join(' · ');
  function describe(s) {
    return s.last.map(event => {
      const node=level.nodes[event.node];
      return event.kind==='hold' ? node.name+'存下一滴' : node.name+'翻响，浇开'+level.flowers[node.flowers[event.dir]];
    }).join('；') + '。';
  }
  function bloomsText(s) {
    return level.flowers.flatMap((name,i) => s.blooms[i] ? [name+'×'+s.blooms[i]] : []).join('、');
  }
  function story(s) {
    let cursor=rules.create(level), longest=0;
    for(const side of s.log){cursor=rules.drop(level,cursor,side);longest=Math.max(longest,tips(cursor).length);}
    return notation(s.log) + '　/　' + bloomsText(s) + '　/　最多' + longest + '响';
  }
  function textNode(tag, value) {
    const node=document.createElement(tag);node.textContent=value;return node;
  }
  function render(before = null, side = 0) {
    const status=rules.status(level,state);
    dialog.dataset.chapter=level.id;dialog.dataset.status=status;
    el('part').textContent='听雨竹庭　/　第'+titleNumbers[index]+'折';
    el('title').textContent=level.title;
    el('budget').textContent='还可接 '+state.beats+' 滴';
    el('chord').textContent=level.chord ? (state.chordMet?'已合响 · ':'同滴合响 · ')+level.chord.map(i=>level.flowers[i]).join('、') : '';
    el('targets').replaceChildren(...level.flowers.map((name,i)=>{
      const value = state.blooms[i], goal = level.goals[i];
      const mark=textNode('span',name+' '+value+(goal===undefined?' 朵':' / '+goal));
      mark.classList.toggle('in-bloom',value>0);return mark;
    }));
    el('reverse').hidden = index===0;
    el('reverse').setAttribute('aria-pressed',String(reversed));
    el('reverse').textContent=reversed?'看现在的去向':'看翻后的去向';
    el('pipes').style.setProperty('--nodes',level.nodes.length);
    el('pipes').replaceChildren(...level.nodes.map((node,i)=>{
      const face=reversed?1-state.dirs[i]:state.dirs[i], tail=node.tails[face], tile=document.createElement('div');
      tile.append(textNode('b',node.name+(state.fills[i]?' · 有水':' · 空筒')),
        textNode('span',(reversed?'翻后浇':'将浇')+level.flowers[node.flowers[face]]),
        textNode('span',tail===-1?'尾水归池':'尾水入'+level.nodes[tail].name));
      return tile;
    }));
    const base = state.log.length ? describe(state) : level.intro;
    el('note').textContent=notice || (status==='dry' ? '雨歇了。'+dryNotes[index]+'可退一滴再接。' : base);
    for(const [i,key] of ['left','right'].entries()){
      const btn=el(key); btn.disabled=status!=='playing' || state.rain[i]===0;
      btn.querySelector('span').textContent=level.nodes[level.inlets[i]].name+' · 檐余'+state.rain[i]+'滴';
      const roof=el('eave-'+key);roof.hidden=status!=='playing';roof.disabled=btn.disabled;
    }
    dialog.querySelector('.rain-inlets').hidden=status!=='playing';
    el('outcome').hidden=status!=='won';
    if(status==='won'){
      el('letter').textContent=index===0?'檐下初花 · '+bloomsText(state).split('×')[0]:'听雨花笺 · '+level.title;
      el('score').textContent=story(state);
      el('next').textContent=index===levels.length-1?'翻看六折':'听下一折';
    }
    el('exit').textContent='回修水路';
    el('undo').disabled=!state.log.length; el('reset').disabled=!state.log.length;
    el('hint').disabled=status!=='playing';
    scene.display(level,state,before,side);
    const book=records[level.id];
    el('archive').textContent=book?'本折花笺　'+story(restore(level,book)):'本折花笺等你落款。';
    el('archive-play').hidden=!book;
    [...el('index').children].forEach((btn,i)=>{
      btn.textContent=titleNumbers[i]+' · '+levels[i].title+(records[levels[i].id]?' ✓':'');
      btn.setAttribute('aria-current',String(i===index));
    });
    document.dispatchEvent(new CustomEvent('bamboo:update',{detail:{id:level.id,status,log:[...state.log],blooms:[...state.blooms],beats:state.beats,chordMet:state.chordMet,last:state.last.map(e=>({...e}))}}));
  }

  function stopReplay() {
    if (replayTimer !== null) {
      clearTimeout(replayTimer);
      replayTimer = null;
      audio.stopEffects();
      audio.duck(false);
    }
    audio.stopNotes();
    scene.stop();
  }
  function pages(open) {
    el('pages').hidden=!open;el('chapters').setAttribute('aria-expanded',String(open));
  }
  function choose(i) {
    stopReplay();pages(false);
    audio.stopEffects();
    index=i;level=levels[i];state=rules.create(level);reversed=false;notice='';
    save();render();dialog.scrollTop=0;
  }
  function open() {
    if(dialog.open)return;
    seen=true;notice='';pages(false);dialog.showModal();
    audio.setMode('rain');
    save();render();dialog.scrollTop=0;
  }
  function close() {
    if (!dialog.open) return;
    stopReplay();
    dialog.close();
    audio.setMode('yard');
  }
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close',()=>{
    if (dialog.open) return;
    stopReplay();audio.setMode('yard');notice='';save();el('entry').focus({preventScroll:true});
  });
  function drop(side, control = el(side ? 'right' : 'left')) {
    const next=rules.drop(level,state,side);
    if(next===state){fx.press(control);audio.play('blocked');return;}
    stopReplay();
    audio.stopEffects();
    const old=state;state=next;reversed=false;notice='';pages(false);
    const status = rules.status(level,state);
    if(status==='won'){
      currentRecord={id:level.id,log:state.log.slice()}; records[level.id]=currentRecord.log;
    }
    save();render(old,side);
    fx.press(status === 'won' ? el('outcome') : status === 'dry' ? el('note') : control);
    audio.play('drop');
    audio.playNotes(state.last, scene.beatTime);
    if (status !== 'playing') audio.play(status === 'won' ? 'win' : 'blocked', state.last.length * scene.beatTime + 40);
  }
  function playLetter(log, control) {
    if(!log?.length)return;
    stopReplay();pages(false);
    fx.press(control.hidden || !el('pages').contains(control) ? control : el('chapters'));
    audio.duck(true);
    let cursor=rules.create(level), i=0;
    function play() {
      if(!dialog.open || document.hidden){stopReplay();return;}
      if(i===log.length){stopReplay();notice='花笺重放完毕。'+bloomsText(cursor)+'。';render();return;}
      const side=log[i++], next=rules.drop(level,cursor,side);
      scene.display(level,next,cursor,side);
      audio.play('drop');audio.playNotes(next.last,scene.beatTime);
      el('note').textContent='花笺第'+i+'滴 · '+(side?'右檐':'左檐')+'。'+describe(next);
      cursor=next;replayTimer=setTimeout(play,Math.max(720,next.last.length*scene.beatTime+170));
    }
    play();
  }
  levels.forEach((_,i)=>{
    const btn=textNode('button','');btn.type='button';btn.dataset.index=String(i);
    btn.addEventListener('click',()=>choose(i));el('index').append(btn);
  });
  el('entry').addEventListener('click',open);
  el('rest-entry').addEventListener('click',()=>{endMelody();rest.close();open();});
  el('exit').addEventListener('click',close);
  el('left').addEventListener('click',event=>drop(0,event.currentTarget));el('right').addEventListener('click',event=>drop(1,event.currentTarget));
  el('eave-left').addEventListener('click',event=>drop(0,event.currentTarget));el('eave-right').addEventListener('click',event=>drop(1,event.currentTarget));
  el('reset').addEventListener('click',()=>choose(index));
  el('undo').addEventListener('click',()=>{
    if (!state.log.length) return;
    stopReplay();audio.stopEffects();state=restore(level,state.log.slice(0,-1));
    notice='已收回上一滴。';reversed=false;save();render();fx.press(el('undo'));audio.play('undo');
  });
  el('hint').addEventListener('click',()=>{stopReplay();const side=rules.hint(level,state);
    notice=side===null?'余下的雨已经接不齐目标。退一滴，换一边试试。':'下一滴可接'+(side?'右檐':'左檐')+'，落入'+level.nodes[level.inlets[side]].name+'。';render();});
  el('reverse').addEventListener('click',()=>{stopReplay();reversed=!reversed;render();});
  el('chapters').addEventListener('click',()=>{stopReplay();pages(el('pages').hidden);render();});
  el('next').addEventListener('click',()=>{if(index+1<levels.length)choose(index+1);else{pages(true);dialog.scrollTop=0;}});
  el('listen').addEventListener('click',event=>playLetter(state.log,event.currentTarget));
  el('archive-play').addEventListener('click',event=>playLetter(records[level.id],event.currentTarget));
  let melody = [], musicTimer = null;
  const notes = document.getElementById('water-notes');
  const play = document.getElementById('water-play'), rest = document.getElementById('rest-dialog');
  function endMelody() {
    if (musicTimer !== null) {
      clearTimeout(musicTimer);musicTimer=null;audio.stopNotes();audio.duck(false);
    }
    for(const chip of notes.children)chip.removeAttribute('aria-current');
    play.textContent='听本局水路';
  }
  document.addEventListener('garden:score',event=>{
    endMelody();melody=event.detail;
    notes.replaceChildren(...melody.map(note=>textNode('li',['直行','右折','左折'][note])));
  });
  play.addEventListener('click',()=>{
    fx.press(play);
    if(musicTimer!==null){endMelody();return;}
    if(!melody.length)return;
    audio.duck(true);
    let n=0;
    function beat(){
      if(n>=melody.length || !rest.open){endMelody();return;}
      for(const chip of notes.children)chip.removeAttribute('aria-current');
      notes.children[n].setAttribute('aria-current','step');
      play.textContent='停止演奏';audio.playNotes([{node:melody[n++],kind:'tip'}],scene.beatTime);
      musicTimer=setTimeout(beat,480);
    }
    beat();
  });
  rest.addEventListener('close',()=>{if (!rest.open) endMelody();});
  document.addEventListener('keydown',event=>{
    if(!dialog.open||event.altKey||event.ctrlKey||event.metaKey||event.repeat||!el('pages').hidden)return;
    if((event.key==='ArrowLeft'||event.key==='ArrowRight') && rules.status(level,state)==='playing'){
      event.preventDefault();drop(event.key==='ArrowLeft'?0:1);
    }
  });
  document.addEventListener('garden:audioquiet',()=>{
    endMelody();
    if (dialog.open && replayTimer !== null) { stopReplay();notice='';render(); }
  });
})();
