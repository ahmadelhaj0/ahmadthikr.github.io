-- =====================================================================
-- تطبيق ذِكر — قاعدة البيانات على Supabase
-- انسخ هالملف كلّو والصقو بـ SQL Editor واكبس Run (مرّة وحدة).
-- =====================================================================

-- ---------- الجداول ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  invite_code text unique not null,
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  city text check (char_length(city) <= 60),
  tz text not null default 'Asia/Beirut',
  method text not null default 'MuslimWorldLeague',
  madhab text not null default 'Shafi' check (madhab in ('Shafi', 'Hanafi')),
  notify_prayers boolean not null default true,
  notify_adhkar boolean not null default true,
  best_streak int not null default 0,
  archived_total int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.completions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('morning', 'evening')),
  done_at timestamptz not null default now(),
  primary key (user_id, day, kind)
);

create table if not exists public.friendships (
  user_id uuid not null references public.profiles (id) on delete cascade,
  friend_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id)
);

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);

create table if not exists public.sent_log (
  key text primary key,
  at timestamptz not null default now()
);

create table if not exists public.nudges (
  id bigserial primary key,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now(),
  text text
);
create index if not exists nudges_pair on public.nudges (from_id, to_id, at desc);

-- ---------- الحماية (Row Level Security) ----------
-- كل الجداول مقفولة. المستخدم بيقرا ويعدّل بروفايلو بس، والباقي بيمرق من الدوال تحت.
alter table public.profiles enable row level security;
alter table public.completions enable row level security;
alter table public.friendships enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.sent_log enable row level security;
alter table public.nudges enable row level security;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- بيقدر يعدّل هالخانات بس (مش السلسلة ولا الكود)
revoke update on public.profiles from authenticated, anon;
grant update (name, lat, lng, city, tz, method, madhab, notify_prayers, notify_adhkar) on public.profiles to authenticated;

-- ---------- إنشاء البروفايل أوتوماتيك عند التسجيل ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  code text;
  inviter uuid;
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  loop
    code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from profiles where invite_code = code);
  end loop;
  insert into profiles (id, name, invite_code, tz)
  values (new.id,
          coalesce(nullif(left(trim(meta->>'name'), 40), ''), 'مستخدم'),
          code,
          coalesce(nullif(meta->>'tz', ''), 'Asia/Beirut'));
  -- إذا سجّل من رابط دعوة: بيصيروا أصحاب
  select id into inviter from profiles where invite_code = upper(trim(meta->>'invite'));
  if inviter is not null and inviter <> new.id then
    insert into friendships (user_id, friend_id) values (new.id, inviter), (inviter, new.id) on conflict do nothing;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- الإحصائيات ----------
-- يوم «كامل» = قرا الصباح والمسا. السلسلة = أيام كاملة متتالية لليوم أو لمبارح.
create or replace function public.user_stats(uid uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  p profiles;
  today date;
  v_best int;
  v_cur int;
begin
  select * into p from profiles where id = uid;
  if p.id is null then return null; end if;
  today := (now() at time zone p.tz)::date;

  with full_days as (
    select day from completions where user_id = uid group by day having count(distinct kind) = 2
  ), g as (
    select day, day - (row_number() over (order by day))::int as grp from full_days
  ), isl as (
    select count(*)::int as n, max(day) as last_day from g group by grp
  )
  select coalesce(max(n), 0), coalesce(max(n) filter (where last_day >= today - 1), 0)
    into v_best, v_cur from isl;

  return jsonb_build_object(
    'today', jsonb_build_object(
      'morning', exists (select 1 from completions where user_id = uid and day = today and kind = 'morning'),
      'evening', exists (select 1 from completions where user_id = uid and day = today and kind = 'evening')),
    'streak', v_cur,
    'best', greatest(v_best, v_cur, p.best_streak),
    'pct30', round((select count(*) from completions where user_id = uid and day > today - 30)::numeric * 100 / 60),
    'total', (select count(*) from completions where user_id = uid) + p.archived_total,
    'week', (
      select jsonb_agg(jsonb_build_object(
        'day', d,
        'morning', exists (select 1 from completions c where c.user_id = uid and c.day = d and c.kind = 'morning'),
        'evening', exists (select 1 from completions c where c.user_id = uid and c.day = d and c.kind = 'evening')
      ) order by d)
      from (select (today - i) as d from generate_series(0, 6) i) days)
  );
end $$;

-- ---------- دوال التطبيق ----------
create or replace function public.me()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('user', to_jsonb(p) - 'best_streak' - 'archived_total', 'stats', user_stats(p.id))
  from profiles p where p.id = auth.uid();
$$;

create or replace function public.complete(kind text, d date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare today date; v_day date;
begin
  if auth.uid() is null then raise exception 'لازم تسجّل دخول'; end if;
  if kind not in ('morning', 'evening') then raise exception 'نوع غلط'; end if;
  select (now() at time zone tz)::date into today from profiles where id = auth.uid();
  -- إذا انقرت بلا نت ووصلت متأخرة: منقبل اليوم أو مبارح بس
  v_day := case when d in (today, today - 1) then d else today end;
  insert into completions (user_id, day, kind) values (auth.uid(), v_day, kind) on conflict do nothing;
  return user_stats(auth.uid());
end $$;

create or replace function public.dashboard()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->'stats'->>'streak')::int desc, (x->'stats'->>'pct30')::int desc), '[]'::jsonb)
  from (
    select jsonb_build_object('id', p.id, 'name', p.name, 'me', p.id = auth.uid(), 'stats', user_stats(p.id)) as x
    from profiles p
    where p.id = auth.uid()
       or p.id in (select friend_id from friendships where user_id = auth.uid())
  ) s;
$$;

create or replace function public.add_friend(code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare f profiles;
begin
  if auth.uid() is null then raise exception 'لازم تسجّل دخول'; end if;
  select * into f from profiles where invite_code = upper(trim(code));
  if f.id is null then raise exception 'ما في حدا بهالكود'; end if;
  if f.id = auth.uid() then raise exception 'هيدا كودك إنت 😄'; end if;
  insert into friendships (user_id, friend_id) values (auth.uid(), f.id), (f.id, auth.uid()) on conflict do nothing;
  return jsonb_build_object('id', f.id, 'name', f.name);
end $$;

create or replace function public.remove_friend(fid uuid)
returns void language sql security definer set search_path = public as $$
  delete from friendships
  where (user_id = auth.uid() and friend_id = fid) or (user_id = fid and friend_id = auth.uid());
$$;

create or replace function public.save_subscription(sub jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'لازم تسجّل دخول'; end if;
  if coalesce(sub->>'endpoint', '') !~ '^https://' then raise exception 'اشتراك غير صالح'; end if;
  insert into push_subscriptions (endpoint, user_id, data) values (sub->>'endpoint', auth.uid(), sub)
  on conflict (endpoint) do update set user_id = excluded.user_id, data = excluded.data;
end $$;

-- بيستعملها المنبّه (Edge Function): بترجّع بس المفاتيح يلّي ما انبعتت قبل
create or replace function public.claim_keys(keys text[])
returns setof text language sql security definer set search_path = public as $$
  insert into sent_log (key) select unnest(keys) on conflict do nothing returning key;
$$;

-- ---------- الصيانة اليومية ----------
-- منحتفظ بآخر ٤٠٠ يوم بس. قبل الحذف منحفظ أطول سلسلة والمجموع.
create or replace function public.maintenance(keep_days int default 400)
returns text language plpgsql security definer set search_path = public as $$
declare removed int := 0; n int; r record;
begin
  for r in select distinct user_id from completions where day < current_date - keep_days loop
    update profiles set best_streak = greatest(best_streak, (user_stats(r.user_id)->>'best')::int) where id = r.user_id;
    with del as (delete from completions where user_id = r.user_id and day < current_date - keep_days returning 1)
    select count(*) into n from del;
    update profiles set archived_total = archived_total + n where id = r.user_id;
    removed := removed + n;
  end loop;
  delete from sent_log where at < now() - interval '3 days';
  delete from nudges where at < now() - interval '30 days';
  return 'removed ' || removed;
end $$;

-- ---------- الصلاحيات ----------
revoke execute on function public.user_stats(uuid), public.claim_keys(text[]), public.maintenance(int), public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.me(), public.complete(text, date), public.dashboard(), public.add_friend(text), public.remove_friend(uuid), public.save_subscription(jsonb) from public, anon;
grant execute on function public.me(), public.complete(text, date), public.dashboard(), public.add_friend(text), public.remove_friend(uuid), public.save_subscription(jsonb) to authenticated;
grant execute on function public.claim_keys(text[]), public.maintenance(int) to service_role;
