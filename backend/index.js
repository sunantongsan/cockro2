import { rules, replayPotDuck } from './rules.js';

const bot = '9292030832';
const keyBytes = Uint8Array.from('e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d'.match(/../g), hex => parseInt(hex,16));
const key = crypto.subtle.importKey('raw',keyBytes,'Ed25519',false,['verify']);
const encoder = new TextEncoder();
async function authenticate(raw) {
  if (typeof raw !== 'string' || raw.length > 12000) return null;
  const fields = new URLSearchParams(raw);
  if (new Set(fields.keys()).size !== fields.size) return null;
  const signature = fields.get('signature');
  const date = Number(fields.get('auth_date'));
  const age = Date.now()/1000 - date;
  if (!signature || !Number.isSafeInteger(date) || age < -60 || age > 86400) return null;
  fields.delete('signature'); fields.delete('hash'); fields.sort();
  const msg = bot + ':WebAppData\n' + Array.from(fields, ([k,v]) => k+'='+v).join('\n');
  try {
    const bytes = Uint8Array.from(atob(signature.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
    if (!await crypto.subtle.verify('Ed25519',await key,bytes,encoder.encode(msg))) return null;
    const id = JSON.parse(fields.get('user')).id;
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  } catch { return null; }
}
const headers = {
  'Content-Type':'application/json','Cache-Control':'no-store',
  'Access-Control-Allow-Origin':'https://pot-duck-telegram.vercel.app',
  'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'
};
const respond = (status, obj) => new Response(JSON.stringify(obj),{status,headers});
async function rpc(args, name = 'potduck_tg_sync') {
  const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const res = await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/'+name, {
    method:'POST', headers:{'Content-Type':'application/json',apikey:secret,Authorization:'Bearer '+secret},
    body:JSON.stringify(args)
  });
  if (!res.ok) throw Error('Storage unavailable');
  return res.json();
}
// Only the digest of the random Monetag callback credential is stored here.
const callbackDigest = '23bc82fc0303a037b6cab6c7d5d97017936fc6b02ea10a70a4ec553e9312d066';
async function adNotification(req) {
  const q = new URL(req.url).searchParams;
  const digest = await crypto.subtle.digest('SHA-256',encoder.encode(q.get('key') || ''));
  const hex = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
  if (hex !== callbackDigest) return respond(403,{error:'Unauthorized'});
  if (q.get('zone') !== '12510947' || q.get('sub') !== '12510947' || q.get('event') !== 'impression' ||
      q.get('reward') !== 'valued' || q.get('placement') !== 'potduck_hearts') return respond(200,{ok:true});
  const player = Number(q.get('player')), id = q.get('id');
  if (!Number.isSafeInteger(player) || player <= 0 || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id || ''))
    return respond(200,{ok:true});
  try { await rpc({p_user:player,p_id:id},'potduck_tg_ad_confirm'); return respond(200,{ok:true}); }
  catch { return respond(503,{error:'Try again'}); }
}
Deno.serve(async req => {
  if (req.method === 'GET') return adNotification(req);
  if (req.method === 'OPTIONS') return new Response(null,{headers});
  if (req.method !== 'POST') return respond(405,{error:'Method'});
  let data;
  try {
    const raw = await req.text();
    if (raw.length > 16000) return respond(413,{error:'Size'});
    data = JSON.parse(raw);
  } catch { return respond(400,{error:'Payload'}); }
  const user = await authenticate(data?.auth);
  if (!user) return respond(401,{error:'Reopen in Telegram'});
  try {
    const state = await rpc({p_user:user});
    if (data.action === 'beginAd') {
      if (data.revision !== state.revision || state.moves.length >= 245 ||
          replayPotDuck(rules,state.level,state.moves).nest.hearts !== 0)
        return respond(200,{...state,attempt:null});
      const attempt = await rpc({p_user:user,p_revision:state.revision},'potduck_tg_ad_begin');
      return respond(200,{...state,attempt});
    }
    if (data.action === 'load') return respond(200,state);
    if (data.action !== 'save' || !Number.isSafeInteger(data.level) || !Number.isSafeInteger(data.revision))
      return respond(400,{error:'Request'});
    if (state.level !== data.level) return respond(200,{...state,conflict:true});
    // Revives can only be introduced by the provider on the saved checkpoint.
    const lastGrant = Array.isArray(data.moves) ? data.moves.lastIndexOf(-1) : -1;
    if (lastGrant >= 0 && (state.revision !== data.revision ||
        !data.moves.slice(0,lastGrant+1).every((id,i)=>id===state.moves[i])))
      return respond(200,{...state,conflict:true});
    let replay;
    try { replay = replayPotDuck(rules,state.level,data.moves); }
    catch { return respond(422,{error:'Invalid play history'}); }
    return respond(200,await rpc({p_user:user,p_level:data.level,p_revision:data.revision,p_moves:data.moves,p_win:replay.won}));
  } catch { return respond(503,{error:'Try again'}); }
});
