(() => {
  const params = new URLSearchParams(location.search);
  const locale = params.get('lang') || window.Telegram?.WebApp?.initDataUnsafe?.user?.language_code || navigator.language;
  const thai = /^th(?:-|$)/i.test(locale);
  const lang = thai ? 'th' : 'en';
  document.documentElement.lang = lang;
  window.potDuckText = (th, en) => thai ? th : en;

  const byId = id => document.getElementById(id);
  const launchLink = byId('telegramLink');
  const gameURL = launchLink.href;
  launchLink.textContent = thai ? 'เล่นใน Telegram' : 'Play in Telegram';
  const language = byId('language');
  language.textContent = thai ? 'English' : 'ไทย';
  language.onclick = () => {
    const url = new URL(location.href);
    url.searchParams.set('lang', thai ? 'en' : 'th');
    location.replace(url);
  };
  if (!thai) {
    document.title = 'Pot Duck';
    byId('welcomeName').lastChild.textContent = '';
    byId('enterNest').textContent = 'Play';
    document.querySelector('.title').firstChild.textContent = 'Level ';
    document.querySelector('.count span:nth-child(2)').textContent = 'Ducklings';
    byId('tip').textContent = 'Tap a duck with a clear path.';
    byId('pointsCaption').textContent = 'Test points';
    byId('menu').setAttribute('aria-label','Menu');
    byId('restart').setAttribute('aria-label','Restart this level');
    byId('board').setAttribute('aria-label','Duck pen');
    byId('shopBtn').textContent = 'Pot shop';
    byId('rules').textContent = 'How to play';
    byId('credits').textContent = 'Sound credits';
    document.querySelector('.closet-heading strong').textContent = 'Wardrobe';
    byId('outfitChoices').setAttribute('aria-label','Try an outfit');
    byId('waiPortrait').alt = 'Pot Duck bowing';
    byId('waiSkit').setAttribute('aria-label','Pot Duck takes a bow');
    document.querySelector('#ad small').textContent = 'Opening ad…';
  }

  function initTelegram() {
    const app = window.Telegram?.WebApp;
    if (!app?.initData) return;
    launchLink.textContent = thai ? 'แชร์เกมให้เพื่อน' : 'Share game';
    launchLink.href = 'https://t.me/share/url?' + new URLSearchParams({url:gameURL,text:thai ? 'มาเล่น Pot Duck เป็ดหัวหม้อด้วยกัน' : 'Play Pot Duck with me!'});
    launchLink.onclick = e => { e.preventDefault(); app.openTelegramLink(launchLink.href); };
    app.ready();
    app.expand();
    if (app.isVersionAtLeast('6.1')) app.setBackgroundColor('#3fa7c9');
  }
  if (window.Telegram?.WebApp) initTelegram();
  else document.querySelector('script[src*="telegram-web-app.js"]').addEventListener('load', initTelegram, {once:true});
})();
