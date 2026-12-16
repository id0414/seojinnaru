// 행사별 영상 목록. 유튜브 영상 ID만 사용하며 외부 제목은 텍스트로 처리한다.
'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, value) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value !== undefined) node.textContent = value;
    return node;
  };
  const validId = (id) => /^[A-Za-z0-9_-]{11}$/.test(id);
  const weekday = (date) => new Intl.DateTimeFormat('ko-KR', { weekday: 'long', timeZone: 'Asia/Seoul' }).format(new Date(date + 'T00:00:00+09:00'));
  let events = [], event = null, type = 'all', shown = 12;
  function options(select, values, first) {
    select.replaceChildren(new Option(first, ''), ...values.map(([value, label]) => new Option(label, value)));
  }
  function renderEvents() {
    const year = $('year').value, month = $('month').value;
    const chosen = events.filter(e => (!year || e.date.slice(0,4) === year) && (!month || e.date.slice(5,7) === month));
    const target = $('events');
    target.replaceChildren();
    if (!chosen.length) { target.append(el('p','empty','해당 기간에 등록된 공연이 없습니다.')); return; }
    let prev = '', list;
    for (const e of chosen) {
      const key = e.date.slice(0,7);
      if (key !== prev) {
        prev = key;
        target.append(el('h2','month archive-month', key.slice(0,4) + '년 ' + Number(key.slice(5)) + '월'));
        list = el('div','list');
        target.append(list);
      }
      const button = el('button','row-btn sch-row archive-row');
      button.type = 'button';
      const date = el('span','sch-date');
      date.append(el('span','sch-day',e.date.slice(5).replace('-','.')),el('span','sch-wd',weekday(e.date)));
      const info = el('span','sch-main');
      info.append(el('span','sch-title',e.title),el('span','sch-place',e.place),el('span','archive-count','영상 ' + e.videos.length + '개'));
      const arrow = el('span','archive-arrow','›'); arrow.setAttribute('aria-hidden','true');
      button.append(date,info,arrow);
      button.addEventListener('click',()=>{ location.hash = e.id; });
      list.append(button);
    }
  }
  function renderClips() {
    for (const button of $('filters').querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.type === type));
    const videos = event.videos.filter(v => type === 'all' || (type === 'short') === v.isShort)
      .sort((a,b) => Number(a.isShort)-Number(b.isShort));
    const target = $('clips');
    target.replaceChildren();
    if (!videos.length) target.append(el('p','empty','해당 유형의 영상이 없습니다.'));
    for (const v of videos.slice(0,shown)) {
      const button = el('button','vid'); button.type = 'button';
      const thumb = el('span','vid-thumb');
      const img = el('img'); img.src = 'https://i.ytimg.com/vi/' + v.id + '/hqdefault.jpg';
      img.alt = ''; img.loading = 'lazy'; img.addEventListener('error',()=>{ img.hidden = true; });
      thumb.append(img,el('span','vid-kind',v.isShort?'쇼츠':'일반 영상'));
      const body = el('span','vid-body');
      body.append(el('span','vid-title',v.title),el('span','vid-meta',v.channel));
      button.append(thumb,body);
      button.addEventListener('click',()=>openVideo(v));
      target.append(button);
    }
    $('more').hidden = shown >= videos.length;
  }
  function openVideo(v) {
    if (!validId(v.id)) return;
    $('dlg-title').textContent = v.title;
    $('dlg-kicker').textContent = v.channel;
    const player = el('div','vid-player'+(v.isShort?' short':''));
    const frame = el('iframe');
    frame.src = 'https://www.youtube-nocookie.com/embed/' + v.id + '?autoplay=1&playsinline=1&rel=0';
    frame.title = v.title; frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true; frame.referrerPolicy = 'strict-origin-when-cross-origin';
    player.append(frame);
    const link = el('a','', '유튜브에서 보기 ↗'); link.href = 'https://www.youtube.com/watch?v=' + v.id; link.target = '_blank'; link.rel = 'noopener';
    const note = el('p','note','재생이 안 되면 '); note.append(link);
    $('dlg-body').replaceChildren(player,note);
    $('dlg').showModal();
  }
  function route() {
    const requested = location.hash.slice(1);
    event = events.find(e=>e.id === requested) || null;
    $('event-list').hidden = Boolean(event);
    $('event-detail').hidden = !event;
    if (event) {
      type = 'all'; shown = 12;
      $('date').textContent = event.date.replaceAll('-','.') + ' ' + weekday(event.date);
      $('event-title').textContent = event.title;
      $('event-info').textContent = event.place + ' · 영상 ' + event.videos.length + '개';
      renderClips();
      $('event-title').focus({preventScroll:true});
    } else renderEvents();
    window.scrollTo(0,0);
  }
  $('year').addEventListener('change',()=>{ $('month').value='';renderEvents(); });
  $('month').addEventListener('change',renderEvents);
  $('back').addEventListener('click',()=>{ location.hash=''; });
  $('filters').addEventListener('click',e=>{ if (!e.target.dataset.type) return; type=e.target.dataset.type; shown=12; renderClips(); });
  $('more').addEventListener('click',()=>{ shown+=12; renderClips(); });
  $('close').addEventListener('click',()=>$('dlg').close());
  $('dlg').addEventListener('click',e=>{ if(e.target===$('dlg')) { const r=$('dlg').getBoundingClientRect(); if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) $('dlg').close(); } });
  $('dlg').addEventListener('close',()=>$('dlg-body').replaceChildren());
  window.addEventListener('hashchange',route);
  fetch('/data/performances.json').then(r=>{ if(!r.ok) throw Error('data'); return r.json(); }).then(data=>{
    const seen = new Set();
    events = data.items.filter(e=>/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(e.date)).map(e=>({...e,videos:e.videos.filter(v=>{ if(!validId(v.id)||seen.has(v.id)) return false; seen.add(v.id);return true; })})).filter(e=>e.videos.length).sort((a,b)=>b.date.localeCompare(a.date));
    options($('year'),[...new Set(events.map(e=>e.date.slice(0,4)))].map(y=>[y,y+'년']),'전체 연도');
    if(events.length) $('year').value=events[0].date.slice(0,4);
    options($('month'),Array.from({length:12},(_,i)=>[String(i+1).padStart(2,'0'),(i+1)+'월']),'전체 월');
    route();
  }).catch(()=>{$('events').replaceChildren(el('p','empty','공연 목록을 불러오지 못했습니다. 잠시 후 다시 접속해 주세요.'));});
})();
