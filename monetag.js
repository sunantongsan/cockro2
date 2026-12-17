(() => {
  const app = window.Telegram?.WebApp;
  if (!app?.initData) return;
  const zone = '12510947';
  const name = 'show_' + zone;
  let loading;
  function sdk() {
    if (typeof window[name] === 'function') return Promise.resolve(window[name]);
    if (!loading) {
      loading = new Promise((resolve,reject) => {
        const script = document.createElement('script');
        script.src = 'https://libtl.com/sdk.js';
        script.dataset.zone = zone;
        script.dataset.sdk = name;
        const timer = setTimeout(()=>fail(),8000);
        function fail() { clearTimeout(timer); script.remove(); reject(Error('Ad unavailable')); }
        script.onerror = fail;
        script.onload = () => {
          clearTimeout(timer);
          if (typeof window[name] === 'function') resolve(window[name]); else fail();
        };
        document.head.append(script);
      }).catch(err=>{ loading = null; throw err; });
    }
    return loading;
  }
  const inBreak = /^\/between(?:\.html)?\/?$/.test(location.pathname);
  if (inBreak) {
    window.startBreakAd = async () => {
      const show = await sdk();
      return show({type:'inApp',inAppSettings:{frequency:1,capping:1/60,interval:60,timeout:1,everyPage:false}});
    };
    return;
  }
  window.PotDuckAds = {
    async showRewarded(request) {
      let outcome = 0;
      try {
        const account = window.PotDuckAccount;
        await account.flush();
        const show = await sdk();
        const begin = await account.beginAd();
        if (!begin.attempt) {
          if (begin.moves.at(-1) === -1) outcome = 2;
        } else {
          let result;
          try { result = await show({ymid:begin.attempt,requestVar:'potduck_hearts'}); }
          finally {
            const tries = result?.reward_event_type === 'valued' ? 8 : 2;
            for (let i=0; i<tries; i++) {
              if (i) await new Promise(r=>setTimeout(r,1100));
              const current = await account.refresh();
              if (current.level !== begin.level) { location.reload(); return; }
              if (current.revision > begin.revision && current.moves.at(-1) === -1) { outcome = 2; break; }
              if (current.revision !== begin.revision) { location.reload(); return; }
            }
          }
          if (outcome !== 2 && result?.reward_event_type === 'non_valued') outcome = 1;
        }
      } catch { /* The account can still restore a confirmed postback on reopen. */ }
      finally { window.__potduckRewardDone(request,outcome); }
    },
    prepareBreak() {
      if (document.getElementById('ad-script-preload')) return;
      const link = document.createElement('link');
      link.id = 'ad-script-preload';
      link.rel = 'preload';
      link.as = 'script';
      link.href = 'https://libtl.com/sdk.js';
      document.head.append(link);
    },
    betweenLevels() {
      try { sessionStorage.setItem('potduck.break.return','1'); } catch {}
      const url = new URL(location.href);
      url.pathname = '/between.html';
      location.replace(url);
    }
  };
})();
