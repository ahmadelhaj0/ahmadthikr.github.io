// تذكير الأصحاب + إشعار تجربة + «صاحب جديد»
// إعداد: Enforce JWT verification = ON (افتراضي)
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });
const NUDGES = [
  '{n} عم يذكّرك بالأذكار 🤍 «الدالّ على الخير كفاعله»',
  '{n} بيقلّك: يلا عالأذكار! ما تخلّينا نسبقك 😄',
  '{n} مشتاقلك بالدعاء 🤲 اقرا أذكارك وادعيلو',
  '{n} عم يشجّعك: دقايق قليلة وأجر كبير ✨',
];
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];

webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com', Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);
const sb = createClient(Deno.env.get('SUPABASE_URL')!, (Deno.env.get('SERVICE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'))!, { auth: { persistSession: false } });

async function pushTo(userId: string, payload: Record<string, string>) {
  const { data: subs } = await sb.from('push_subscriptions').select('endpoint,data').eq('user_id', userId);
  let sent = 0; const dead: string[] = [];
  await Promise.all((subs ?? []).map(async s => {
    try { await webpush.sendNotification(s.data, JSON.stringify(payload), { TTL: 3600 }); sent++; }
    catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) dead.push(s.endpoint); }
  }));
  if (dead.length) await sb.from('push_subscriptions').delete().in('endpoint', dead);
  return sent;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const { data: { user } } = await sb.auth.getUser(jwt);
    if (!user) return json({ error: 'لازم تسجّل دخول' }, 401);
    const { data: me } = await sb.from('profiles').select('id,name').eq('id', user.id).single();
    const body = await req.json().catch(() => ({}));

    if (body.action === 'test') {
      const sent = await pushTo(user.id, { title: '✅ الإشعارات شغّالة', body: 'رح نذكّرك بالصلاة والأذكار إن شاء الله 🤍', url: './' });
      return json({ sent });
    }

    const fid = String(body.friend_id ?? '');
    const { data: fr } = await sb.from('friendships').select('friend_id').eq('user_id', user.id).eq('friend_id', fid).maybeSingle();
    if (!fr) return json({ error: 'مش صاحبك' }, 403);

    if (body.action === 'friend-added') {
      const sent = await pushTo(fid, { title: '🤝 صاحب جديد', body: `${me?.name} انضمّ لمجموعتك — صرتوا تذكّروا بعض بالأذكار`, url: './#friends' });
      return json({ sent });
    }

    // تذكير: مرّة بالساعة كحدّ أقصى
    const { data: last } = await sb.from('nudges').select('at').eq('from_id', user.id).eq('to_id', fid).order('at', { ascending: false }).limit(1).maybeSingle();
    if (last && Date.now() - new Date(last.at).getTime() < 3600e3) return json({ error: 'ذكّرتو من شوي، جرّب بعد ساعة 🙂' }, 429);
    const custom = String(body.text ?? '').trim().slice(0, 120);
    const text = custom ? `${me?.name}: ${custom}` : pick(NUDGES).replace('{n}', me?.name ?? 'صاحبك');
    await sb.from('nudges').insert({ from_id: user.id, to_id: fid, text });
    const sent = await pushTo(fid, { title: '💌 تذكير من صاحبك', body: text, tag: 'nudge', url: './' });
    return json({ ok: true, delivered: sent > 0 });
  } catch (e) {
    console.error(e);
    return json({ error: 'صار في مشكلة' }, 500);
  }
});
