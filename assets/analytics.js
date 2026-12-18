// 서진나루 GA4: 방문 및 공개 기능 이용 횟수만 집계하며 광고용 신호는 끈다.
'use strict';
(() => {
  const ID = 'G-PYM4YJFF8S';
  const KEY = 'sj.analytics.disabled';
  let disabled = false;
  try { disabled = localStorage.getItem(KEY) === '1'; } catch {}
  window['ga-disable-' + ID] = disabled;
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };

  if (!disabled) {
    window.gtag('consent', 'default', {
      ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted'
    });
    window.gtag('js', new Date());
    window.gtag('config', ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
    document.head.appendChild(script);
  }

  // 동적으로 그리는 버튼도 분류한다. 제목·검색어·사용자 입력·개별 식별값은 보내지 않는다.
  const rules = [
    ['#share-site', 'site_share_click'],
    ['.archive-row', 'performance_open'],
    ['.home-performance', 'performance_open'],
    ['#clips .vid', 'performance_video_click'],
    ['#vid-list .vid', 'video_click'],
    ['.con-card', 'concert_open'],
    ['.sch-row', 'schedule_open'],
    ['.news-btn', 'news_open'],
    ['.art-link', 'article_source_click'],
    ['.btn-vote, .btn-vote-more, .vote-app-btns a', 'vote_click'],
    ['a[href="/performances/"]', 'performance_page_click']
  ];
  document.addEventListener('click', (event) => {
    if (disabled || !event.target || typeof event.target.closest !== 'function') return;
    const rule = rules.find(([selector]) => event.target.closest(selector));
    if (rule) window.gtag('event', rule[1], {
      page_type: ['performances', 'schedule', 'concerts', 'vote', 'karaoke', 'news', 'videos'].includes(location.pathname.split('/')[1]) ? location.pathname.split('/')[1] : 'home'
    });
  }, true);

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('[data-analytics-toggle]');
    if (!button) return;
    button.hidden = false;
    button.textContent = disabled ? 'GA4 통계 수집 켜기' : 'GA4 통계 수집 끄기';
    button.addEventListener('click', () => {
      try {
        localStorage.setItem(KEY, disabled ? '0' : '1');
      } catch {
        button.textContent = '이 브라우저에서는 설정을 저장할 수 없습니다.';
        return;
      }
      if (!disabled) window['ga-disable-' + ID] = true;
      location.reload();
    });
  });
})();
