// Telegram signs the launch data. Only the server decides the player's identity and score.
(() => {
  const app = window.Telegram?.WebApp;
  const launch = new URLSearchParams(location.hash.slice(1));
  const auth = app?.initData || launch.get('tgWebAppData');
  if (!auth && !launch.has('tgWebAppPlatform') && (!app || app.platform === 'unknown')) return;
  const t = window.potDuckText;
  const tr = (th,en) => t(th,en);
  const endpoint = '/api/telegram-progress';
  const localId = app?.initDataUnsafe?.user?.id || (() => {
    try { return JSON.parse(new URLSearchParams(auth).get('user')).id; } catch { return 'launch'; }
  })();
  const storageKey = 'potduck.telegram.account.' + localId;
  const pendingKey = storageKey + '.pending';
  let inviteCode;
  let state, pending, sending, retry, failedAuth = false;
  const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  const status = msg => { document.getElementById('syncState').textContent = msg; };
  function persist() {
    try {
      if (pending) localStorage.setItem(pendingKey,JSON.stringify(pending));
      else localStorage.removeItem(pendingKey);
    } catch {}
  }
  async function request(data) {
    const res = await fetch(endpoint, {method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...data,auth}),signal:AbortSignal.timeout(14000)});
    if (!res.ok) {
      failedAuth = res.status === 401;
      throw Error(failedAuth ? tr('เปิดเกมใหม่จาก Telegram','Reopen the game in Telegram') :
        tr('ยังไม่บันทึก · กำลังลองอีกครั้ง','Save pending · retrying'));
    }
    return res.json();
  }
  async function call(data) {
    const out = await request(data);
    if (!Number.isSafeInteger(out.level) || !Number.isSafeInteger(out.points) || !Array.isArray(out.moves))
      throw Error(tr('เชื่อมต่ออีกครั้ง','Reconnect to sync'));
    if (out.inviteCode) inviteCode = out.inviteCode;
    return out;
  }
  function reflect() {
    document.getElementById('points').textContent = state.points.toLocaleString(document.documentElement.lang);
    status(tr('บันทึกแล้ว','Saved'));
  }
  async function drain() {
    while (pending) {
      const op = pending;
      const moves = op.moves.slice();
      op.sent = moves;
      persist();
      const next = await call({action:'save',level:op.level,revision:op.revision,moves});
      state = next;
      if (next.level !== op.level || !same(next.moves,moves)) {
        pending = null; persist();
        if (next.conflict) { location.reload(); throw Error('Syncing'); }
        reflect(); break;
      }
      if (same(moves,op.moves)) pending = null;
      else { op.revision = next.revision; op.sent = null; }
      persist();
    }
    reflect();
  }
  function flush() {
    clearTimeout(retry);
    if (!sending && pending) {
      sending = drain().catch(e => {
        status(failedAuth ? tr('เปิดเกมใหม่ใน Telegram','Reopen in Telegram') : tr('รอบันทึก','Save pending'));
        if (!failedAuth && pending) retry = setTimeout(() => flush().catch(()=>{}),4000);
        throw e;
      }).finally(() => { sending = null; });
    }
    return sending || Promise.resolve();
  }
  async function load() {
    state = await call({action:'load'});
    try { pending = JSON.parse(localStorage.getItem(pendingKey)); } catch { pending = null; }
    if (pending?.level !== state.level || !Array.isArray(pending?.moves)) pending = null;
    if (pending && pending.revision !== state.revision) {
      if (same(pending.sent,state.moves)) pending.revision = state.revision;
      else pending = null;
    }
    persist();
    if (pending) await flush();
    reflect();
    return state;
  }
  function record(level,moves) {
    if (!state || state.level !== level) return;
    if (!pending) pending = {level,revision:state.revision,sent:null};
    pending.moves = moves.slice(); persist();
    status(tr('กำลังบันทึก','Saving…'));
    flush().catch(()=>{});
  }
  window.addEventListener('online',()=>flush().catch(()=>{}));
  async function refresh() {
    await flush();
    state = await call({action:'load'}); reflect(); return state;
  }
  async function beginAd() {
    state = await call({action:'beginAd',revision:state.revision});
    reflect(); return state;
  }
  async function referralSummary() {
    const latest = await call({action:'load'});
    if (state && latest.revision === state.revision) {
      state.points = Math.max(state.points,latest.points);
      document.getElementById('points').textContent = state.points.toLocaleString(document.documentElement.lang);
    }
    return latest;
  }
  async function channelReward(claim) {
    if (claim) await flush();
    const result = await request({action:claim ? 'claimChannel' : 'channelStatus'});
    if (!['unavailable','available','not_member','claimed'].includes(result.status) ||
        !Number.isSafeInteger(result.points)) throw Error('Invalid reward response');
    if (state) {
      state.points = Math.max(state.points,result.points);
      document.getElementById('points').textContent = state.points.toLocaleString(document.documentElement.lang);
    }
    return result;
  }
  window.PotDuckAccount = {storageKey, channelReward, referralSummary, get inviteCode() {return inviteCode;}, load, record, flush, refresh, beginAd, get state() {return state;}};
})();
