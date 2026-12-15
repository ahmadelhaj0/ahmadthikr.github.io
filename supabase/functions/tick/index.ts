// المنبّه: بيشتغل كل دقيقة (من pg_cron) وبيبعت إشعارات الصلاة وتذكير الأذكار
// إعداد: Enforce JWT verification = OFF، والحماية بالـ CRON_SECRET
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'npm:adhan@4.4.3';

const PRAYER_AR: Record<string, string> = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
const MORNING_FIRST = [
  'صباح النور ☀️ أذكار الصباح جاهزة — خمس دقايق بيحموا نهارك كلّو',
  'بلّش نهارك بذكر الله 🌅 أذكار الصباح بتستناك',
  'قبل ما تنشغل… اذكر ربّك بيذكرك 🤍 «فاذكروني أذكركم»',
];
const MORNING_LATE = [
  'لليوم ما قريت أذكار الصباح 🌤️ لسّا في وقت، ولا تخلّي الشيطان يربح هالجولة 💪',
  'نهارك ناقصو شي صغير… أذكار الصباح! دقايق وبتحسّ بالفرق 🤍',
  'يا بطل، أذكار الصباح لسّا ما انقرت 🌿 قوم هلّق قبل ما يروح الوقت',
  'ما في أحلى من بداية مع الله — أذكار الصباح بتستناك ☀️',
];
const EVENING_FIRST = [
  'مسا الخير 🌇 دخل وقت أذكار المساء، حصّن ليلتك',
  'أذكار المساء جاهزة 🌙 خمس دقايق لراحة البال',
  'الشمس عم تغيب… ختام نهارك بذكر الله أحلى 🤍',
];
const EVENING_LATE = [
  'لليوم ما قريت أذكار المساء 🌙 لا تنام قبل ما تحصّن حالك',
  'ليلتك بتستاهل حماية — أذكار المساء بتاخد دقايق بس 🤍',
  'يا غالي، أذكار المساء لسّا ما انقرت ✨ «ألا بذكر الله تطمئن القلوب»',
  'خلّيك ثابت! ما تكسر السلسلة اليوم 🔥 أذكار المساء بتستناك',
];
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];
const WINDOW = 30 * 60e3; // إذا تأخّر المنبّه، منبعت خلال نص ساعة

type Profile = { id: string; lat: number; lng: number; tz: string; method: string; madhab: string; notify_prayers: boolean; notify_adhkar: boolean };
export type Push = { userId: string; key: string; payload: { title: string; body: string; tag?: string; url?: string } };

export function localDay(date: Date, tz: string) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(date); }
  catch { return date.toISOString().slice(0, 10); }
}
export function prayerTimes(p: Profile, date: Date) {
  const [y, m, d] = localDay(date, p.tz).split('-').map(Number);
  const methods = CalculationMethod as unknown as Record<string, () => ReturnType<typeof CalculationMethod.MuslimWorldLeague>>;
  const params = (methods[p.method] ?? CalculationMethod.MuslimWorldLeague)();
  params.madhab = p.madhab === 'Hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  const pt = new PrayerTimes(new Coordinates(p.lat, p.lng), new Date(Date.UTC(y, m - 1, d, 12)), params);
  return { fajr: pt.fajr, sunrise: pt.sunrise, dhuhr: pt.dhuhr, asr: pt.asr, maghrib: pt.maghrib, isha: pt.isha };
}

// شو لازم ينبعت لهالمستخدم هلّق؟ (بدون ما نعرف إذا انبعت قبل — هيدا بيقرّرو claim_keys)
export function duePushes(p: Profile, done: Set<string>, now = Date.now()): Push[] {
  const t = prayerTimes(p, new Date(now));
  const day = localDay(new Date(now), p.tz);
  const due = (at: number) => now >= at && now - at < WINDOW;
  const out: Push[] = [];
  if (p.notify_prayers) {
    for (const k of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const) {
      if (due(+t[k])) out.push({ userId: p.id, key: `${p.id}:${day}:p:${k}`, payload: { title: `🕌 حان وقت صلاة ${PRAYER_AR[k]}`, body: k === 'fajr' ? 'الصلاة خير من النوم 🤍' : 'أرحنا بها يا بلال 🤍', tag: 'prayer', url: './' } });
    }
  }
  if (p.notify_adhkar) {
    const rules = [
      { kind: 'morning', at: +t.fajr + 20 * 60e3, k: 'm1', title: '🌅 أذكار الصباح', list: MORNING_FIRST },
      { kind: 'morning', at: +t.sunrise + 90 * 60e3, k: 'm2', title: '⏰ لليوم ما قريت أذكار الصباح', list: MORNING_LATE },
      { kind: 'evening', at: +t.asr + 20 * 60e3, k: 'e1', title: '🌇 أذكار المساء', list: EVENING_FIRST },
      { kind: 'evening', at: +t.maghrib + 45 * 60e3, k: 'e2', title: '🌙 لليوم ما قريت أذكار المساء', list: EVENING_LATE },
    ];
    for (const r of rules) {
      if (due(r.at) && !done.has(`${p.id}:${day}:${r.kind}`))
        out.push({ userId: p.id, key: `${p.id}:${day}:${r.k}`, payload: { title: r.title, body: pick(r.list), tag: r.kind, url: `./#read-${r.kind}` } });
    }
  }
  return out;
}

async function all<T>(sb: SupabaseClient, table: string, cols: string, build?: (q: any) => any): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    let q = sb.from(table).select(cols).range(from, from + 999);
    if (build) q = build(q);
    const { data, error } = await q;
    if (error) throw error;
    rows.push(...(data as T[]));
    if (!data || data.length < 1000) return rows;
  }
}

export async function sendPushes(sb: SupabaseClient, subs: { endpoint: string; user_id: string; data: any }[], pushes: Push[]) {
  const byUser = new Map<string, typeof subs>();
  for (const s of subs) (byUser.get(s.user_id) ?? byUser.set(s.user_id, []).get(s.user_id)!).push(s);
  const jobs = pushes.flatMap(p => (byUser.get(p.userId) ?? []).map(s => ({ s, p })));
  const dead: string[] = [];
  let sent = 0;
  for (let i = 0; i < jobs.length; i += 25) {
    await Promise.all(jobs.slice(i, i + 25).map(async ({ s, p }) => {
      try { await webpush.sendNotification(s.data, JSON.stringify(p.payload), { TTL: 3600 }); sent++; }
      catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) dead.push(s.endpoint); else console.error('push', e?.statusCode ?? e?.message); }
    }));
  }
  if (dead.length) await sb.from('push_subscriptions').delete().in('endpoint', dead);
  return sent;
}

async function tick() {
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, (Deno.env.get('SERVICE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'))!, { auth: { persistSession: false } });
  const subs = await all<{ endpoint: string; user_id: string; data: any }>(sb, 'push_subscriptions', 'endpoint,user_id,data');
  if (!subs.length) return { users: 0, sent: 0 };
  const withSubs = new Set(subs.map(s => s.user_id));
  const profiles = (await all<Profile>(sb, 'profiles', 'id,lat,lng,tz,method,madhab,notify_prayers,notify_adhkar', q => q.not('lat', 'is', null)))
    .filter(p => withSubs.has(p.id));
  const since = new Date(Date.now() - 2 * 86400e3).toISOString().slice(0, 10);
  const comps = await all<{ user_id: string; day: string; kind: string }>(sb, 'completions', 'user_id,day,kind', q => q.gte('day', since));
  const done = new Set(comps.map(c => `${c.user_id}:${c.day}:${c.kind}`));

  const candidates = profiles.flatMap(p => { try { return duePushes(p, done); } catch (e) { console.error('user', p.id, e); return []; } });
  if (!candidates.length) return { users: profiles.length, sent: 0 };
  const { data: claimed, error } = await sb.rpc('claim_keys', { keys: candidates.map(c => c.key) });
  if (error) throw error;
  const ok = new Set((claimed as string[]).map(k => typeof k === 'string' ? k : (k as any).claim_keys));
  const sent = await sendPushes(sb, subs, candidates.filter(c => ok.has(c.key)));
  return { users: profiles.length, sent };
}

if (!Deno.env.get('THIKR_TEST')) {
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com', Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);
  Deno.serve(async req => {
    if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return new Response('forbidden', { status: 403 });
    try { return Response.json(await tick()); }
    catch (e) { console.error(e); return Response.json({ error: String((e as Error)?.message ?? e) }, { status: 500 }); }
  });
}
