create table if not exists public.loyalty_settings (
  id smallint primary key default 1 check (id = 1),
  star_unit_amount numeric(12,2) not null default 200 check (star_unit_amount > 0),
  expiration_months integer not null default 12 check (expiration_months between 1 and 120),
  mug_required_stars integer not null default 350 check (mug_required_stars > 0),
  mug_production_cost numeric(12,2) not null default 350 check (mug_production_cost >= 0),
  rewards jsonb not null default '[]'::jsonb check (jsonb_typeof(rewards) = 'array'),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by text
);

insert into public.loyalty_settings (id, rewards)
values (1, '[
  {"id":"discount-20","type":"discount","stars":20,"amount":20,"name":"₱20 Discount","description":"Save ₱20 on an eligible purchase.","imageUrl":"","available":true},
  {"id":"discount-50","type":"discount","stars":50,"amount":50,"name":"₱50 Discount","description":"Save ₱50 on an eligible purchase.","imageUrl":"","available":true},
  {"id":"discount-100","type":"discount","stars":100,"amount":100,"name":"₱100 Discount","description":"Save ₱100 on an eligible purchase.","imageUrl":"","available":true},
  {"id":"personalized-mug","type":"mug","stars":350,"amount":0,"name":"Personalized Suarez Farms Mug","description":"One personalized Suarez Farms mug.","imageUrl":"","available":true}
]')
on conflict (id) do nothing;

create table if not exists public.loyalty_members (
  id text primary key default pg_catalog.gen_random_uuid()::text,
  membership_id text not null unique,
  user_id text not null unique,
  full_name text not null,
  mobile_number text not null unique,
  email text,
  eligible_spend_remainder numeric(12,2) not null default 0 check (eligible_spend_remainder >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.star_batches (
  id text primary key default pg_catalog.gen_random_uuid()::text,
  member_id text not null references public.loyalty_members(id),
  earned_at timestamptz not null,
  expires_at timestamptz not null,
  expiration_months integer not null,
  program_version integer not null,
  star_unit_amount numeric(12,2) not null,
  initial_stars integer not null check (initial_stars > 0),
  remaining_stars integer not null check (remaining_stars between 0 and initial_stars),
  eligible_spend_amount numeric(12,2) not null default 0,
  remainder_before numeric(12,2) not null default 0,
  remainder_after numeric(12,2) not null default 0,
  order_id text,
  order_type text,
  reference_code text not null unique,
  expired_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists star_batches_member_order_unique
  on public.star_batches (member_id, order_id)
  where order_id is not null;
create index if not exists star_batches_active_expiration_idx
  on public.star_batches (member_id, expires_at)
  where remaining_stars > 0;

create table if not exists public.reward_redemptions (
  id text primary key default pg_catalog.gen_random_uuid()::text,
  member_id text not null references public.loyalty_members(id),
  reward_id text not null,
  reward_type text not null check (reward_type in ('discount', 'mug')),
  reward_name text not null,
  stars_deducted integer not null check (stars_deducted > 0),
  discount_amount numeric(12,2) not null default 0,
  transaction_key text not null unique,
  order_id text,
  status text not null,
  fulfillment_status text not null default 'not_applicable',
  claimed boolean not null default false,
  claimed_at timestamptz,
  reference_code text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists loyalty_one_reward_per_order
  on public.reward_redemptions (member_id, order_id)
  where order_id is not null and status not in ('cancelled', 'reversed');

create table if not exists public.loyalty_transactions (
  id text primary key default pg_catalog.gen_random_uuid()::text,
  member_id text not null references public.loyalty_members(id),
  transaction_type text not null check (
    transaction_type in ('earn', 'redeem', 'manual_adjustment', 'reversal', 'expiration')
  ),
  stars_delta integer not null,
  eligible_spend_amount numeric(12,2),
  order_id text,
  order_type text,
  batch_id text references public.star_batches(id),
  redemption_id text references public.reward_redemptions(id),
  reference_code text not null unique,
  idempotency_key text unique,
  reason text not null default '',
  actor_id text,
  created_at timestamptz not null default now()
);
create index if not exists loyalty_transactions_member_history_idx
  on public.loyalty_transactions (member_id, created_at desc);
create index if not exists loyalty_transactions_order_idx
  on public.loyalty_transactions (order_id);

create table if not exists public.loyalty_order_refunds (
  id text primary key default pg_catalog.gen_random_uuid()::text,
  member_id text not null references public.loyalty_members(id),
  order_id text not null,
  refunded_amount numeric(12,2) not null check (refunded_amount > 0),
  stars_reversed integer not null default 0,
  idempotency_key text not null unique,
  reason text not null,
  actor_id text not null,
  created_at timestamptz not null default now()
);

alter table public.loyalty_members
  alter column id set default pg_catalog.gen_random_uuid()::text;
alter table public.star_batches
  alter column id set default pg_catalog.gen_random_uuid()::text;
alter table public.reward_redemptions
  alter column id set default pg_catalog.gen_random_uuid()::text;
alter table public.loyalty_transactions
  alter column id set default pg_catalog.gen_random_uuid()::text;
alter table public.loyalty_order_refunds
  alter column id set default pg_catalog.gen_random_uuid()::text;

alter table public.loyalty_settings enable row level security;
alter table public.loyalty_members enable row level security;
alter table public.star_batches enable row level security;
alter table public.loyalty_transactions enable row level security;
alter table public.reward_redemptions enable row level security;
alter table public.loyalty_order_refunds enable row level security;
revoke all on public.loyalty_settings, public.loyalty_members, public.star_batches,
  public.loyalty_transactions, public.reward_redemptions, public.loyalty_order_refunds
  from anon, authenticated;
grant all on public.loyalty_settings, public.loyalty_members, public.star_batches,
  public.loyalty_transactions, public.reward_redemptions, public.loyalty_order_refunds
  to service_role;

create or replace function public.loyalty_reference(p_prefix text)
returns text
language sql
volatile
set search_path = public, pg_temp
as $$
  select p_prefix || '-' || upper(replace(pg_catalog.gen_random_uuid()::text, '-', ''))
$$;

create or replace function public.loyalty_register_member(
  p_user_id text,
  p_full_name text,
  p_mobile_number text,
  p_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.loyalty_members;
begin
  if nullif(trim(p_user_id), '') is null or nullif(trim(p_full_name), '') is null
     or trim(p_mobile_number) !~ '^(09[0-9]{9}|\+639[0-9]{9}|639[0-9]{9})$' then
    raise exception 'A valid account, full name, and Philippine mobile number are required';
  end if;
  insert into public.loyalty_members (membership_id, user_id, full_name, mobile_number, email)
  values (
    'SFCS-' || upper(replace(pg_catalog.gen_random_uuid()::text, '-', '')),
    trim(p_user_id),
    trim(p_full_name),
    case when trim(p_mobile_number) like '09%' then '63' || substr(trim(p_mobile_number), 2)
      else regexp_replace(trim(p_mobile_number), '[^0-9]', '', 'g') end,
    nullif(lower(trim(coalesce(p_email, ''))), '')
  )
  returning * into v_member;
  return to_jsonb(v_member);
exception when unique_violation then
  raise exception 'An account or membership already uses this account or mobile number';
end;
$$;

create or replace function public.loyalty_expire_member_batches(
  p_member_id text,
  p_now timestamptz default now()
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_batch public.star_batches;
  v_count integer := 0;
begin
  perform 1 from public.loyalty_members where id = p_member_id for update;
  for v_batch in
    select * from public.star_batches
    where member_id = p_member_id and remaining_stars > 0 and expires_at <= p_now
    for update
  loop
    update public.star_batches
      set remaining_stars = 0, expired_at = p_now
      where id = v_batch.id;
    insert into public.loyalty_transactions (
      member_id, transaction_type, stars_delta, batch_id, reference_code,
      idempotency_key, reason, created_at
    ) values (
      p_member_id, 'expiration', -v_batch.remaining_stars, v_batch.id,
      public.loyalty_reference('CS-EXP'),
      'expiration:' || v_batch.id::text, 'Earned batch expired.', p_now
    ) on conflict (idempotency_key) do nothing;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.loyalty_credit_order(
  p_user_id text,
  p_order_id text,
  p_order_type text,
  p_eligible_spend_amount numeric,
  p_earned_at timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.loyalty_members;
  v_settings public.loyalty_settings;
  v_existing public.loyalty_transactions;
  v_total numeric(12,2);
  v_stars integer;
  v_remainder numeric(12,2);
  v_batch public.star_batches;
  v_transaction public.loyalty_transactions;
  v_reference text := public.loyalty_reference('CS-EARN');
begin
  if p_eligible_spend_amount < 0 or p_eligible_spend_amount > 10000000 then
    raise exception 'Eligible spend is out of range';
  end if;
  select * into v_member from public.loyalty_members where user_id = p_user_id for update;
  if not found then return null; end if;
  select * into v_existing from public.loyalty_transactions
    where idempotency_key = 'order-earn:' || p_order_id;
  if found then return to_jsonb(v_existing); end if;
  perform public.loyalty_expire_member_batches(v_member.id, p_earned_at);
  select * into strict v_settings from public.loyalty_settings where id = 1;
  v_total := v_member.eligible_spend_remainder + p_eligible_spend_amount;
  v_stars := floor(v_total / v_settings.star_unit_amount)::integer;
  v_remainder := mod(v_total, v_settings.star_unit_amount);
  update public.loyalty_members
    set eligible_spend_remainder = v_remainder, updated_at = p_earned_at
    where id = v_member.id;
  if v_stars > 0 then
    insert into public.star_batches (
      member_id, earned_at, expires_at, expiration_months, program_version,
      star_unit_amount, initial_stars, remaining_stars, eligible_spend_amount,
      remainder_before, remainder_after, order_id, order_type, reference_code
    ) values (
      v_member.id, p_earned_at,
      p_earned_at + make_interval(months => v_settings.expiration_months),
      v_settings.expiration_months, v_settings.version, v_settings.star_unit_amount,
      v_stars, v_stars, p_eligible_spend_amount, v_member.eligible_spend_remainder,
      v_remainder, p_order_id, p_order_type, v_reference
    ) returning * into v_batch;
  end if;
  insert into public.loyalty_transactions (
    member_id, transaction_type, stars_delta, eligible_spend_amount, order_id,
    order_type, batch_id, reference_code, idempotency_key, reason, created_at
  ) values (
    v_member.id, 'earn', v_stars, p_eligible_spend_amount, p_order_id,
    p_order_type, v_batch.id, v_reference, 'order-earn:' || p_order_id,
    'Completed order with confirmed payment.', p_earned_at
  ) returning * into v_transaction;
  return to_jsonb(v_transaction);
end;
$$;

create or replace function public.loyalty_redeem_reward(
  p_user_id text,
  p_reward_id text,
  p_transaction_key text,
  p_order_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.loyalty_members;
  v_settings public.loyalty_settings;
  v_reward jsonb;
  v_existing public.reward_redemptions;
  v_redemption public.reward_redemptions;
  v_batch record;
  v_required integer;
  v_remaining integer;
  v_deduct integer;
  v_balance integer;
  v_reference text := public.loyalty_reference('CS-REDEEM');
begin
  select * into v_member from public.loyalty_members where user_id = p_user_id for update;
  if not found then raise exception 'Create a Carabao Stars membership before redeeming'; end if;
  select * into v_existing from public.reward_redemptions where transaction_key = p_transaction_key;
  if found then
    if v_existing.member_id <> v_member.id or v_existing.reward_id <> p_reward_id then
      raise exception 'This redemption request key has already been used';
    end if;
    return to_jsonb(v_existing);
  end if;
  perform public.loyalty_expire_member_batches(v_member.id);
  select * into strict v_settings from public.loyalty_settings where id = 1;
  select value into v_reward from jsonb_array_elements(v_settings.rewards)
    where value->>'id' = p_reward_id and coalesce((value->>'available')::boolean, false);
  if v_reward is null then raise exception 'This reward is unavailable'; end if;
  v_required := (v_reward->>'stars')::integer;
  select coalesce(sum(remaining_stars), 0)::integer into v_balance
    from public.star_batches
    where member_id = v_member.id and remaining_stars > 0 and expires_at > now();
  if v_balance < v_required then raise exception 'Not enough available Carabao Stars'; end if;
  for v_batch in
    select id, remaining_stars from public.star_batches
    where member_id = v_member.id and remaining_stars > 0 and expires_at > now()
    order by expires_at, earned_at
    for update
  loop
    exit when v_required <= 0;
    v_deduct := least(v_required, v_batch.remaining_stars);
    update public.star_batches set remaining_stars = remaining_stars - v_deduct
      where id = v_batch.id;
    v_required := v_required - v_deduct;
  end loop;
  insert into public.reward_redemptions (
    member_id, reward_id, reward_type, reward_name, stars_deducted, discount_amount,
    transaction_key, order_id, status, fulfillment_status, claimed, claimed_at, reference_code
  ) values (
    v_member.id, p_reward_id, v_reward->>'type', v_reward->>'name',
    (v_reward->>'stars')::integer,
    case when v_reward->>'type' = 'discount' then (v_reward->>'amount')::numeric else 0 end,
    p_transaction_key, p_order_id,
    case when v_reward->>'type' = 'mug' then 'claimed' else 'issued' end,
    case when v_reward->>'type' = 'mug' then 'pending' else 'not_applicable' end,
    v_reward->>'type' = 'mug',
    case when v_reward->>'type' = 'mug' then now() else null end,
    v_reference
  ) returning * into v_redemption;
  insert into public.loyalty_transactions (
    member_id, transaction_type, stars_delta, redemption_id, order_id, reference_code,
    idempotency_key, reason
  ) values (
    v_member.id, 'redeem', -v_redemption.stars_deducted, v_redemption.id, p_order_id,
    v_reference, 'redemption:' || p_transaction_key,
    'Redeemed ' || v_redemption.reward_name || '.'
  );
  return to_jsonb(v_redemption);
end;
$$;

create or replace function public.loyalty_adjust_stars(
  p_member_id text,
  p_stars_delta integer,
  p_reason text,
  p_actor_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.loyalty_members;
  v_settings public.loyalty_settings;
  v_batch record;
  v_needed integer;
  v_amount integer;
  v_balance integer;
  v_reference text := public.loyalty_reference('CS-ADJ');
  v_transaction public.loyalty_transactions;
begin
  if p_stars_delta = 0 or abs(p_stars_delta) > 10000 or
     nullif(trim(p_reason), '') is null or length(trim(p_reason)) > 500 then
    raise exception 'A non-zero adjustment and required reason are required';
  end if;
  select * into v_member from public.loyalty_members
    where id = p_member_id or membership_id = p_member_id for update;
  if not found then raise exception 'Loyalty member not found'; end if;
  perform public.loyalty_expire_member_batches(v_member.id);
  if p_stars_delta > 0 then
    select * into strict v_settings from public.loyalty_settings where id = 1;
    insert into public.star_batches (
      member_id, earned_at, expires_at, expiration_months, program_version,
      star_unit_amount, initial_stars, remaining_stars, reference_code
    ) values (
      v_member.id, now(), now() + make_interval(months => v_settings.expiration_months),
      v_settings.expiration_months, v_settings.version, v_settings.star_unit_amount,
      p_stars_delta, p_stars_delta, v_reference
    );
  else
    v_needed := abs(p_stars_delta);
    select coalesce(sum(remaining_stars), 0)::integer into v_balance
      from public.star_batches
      where member_id = v_member.id and remaining_stars > 0 and expires_at > now();
    if v_balance < v_needed then raise exception 'Insufficient available Stars for this deduction'; end if;
    for v_batch in
      select id, remaining_stars from public.star_batches
      where member_id = v_member.id and remaining_stars > 0 and expires_at > now()
      order by expires_at, earned_at
      for update
    loop
      exit when v_needed <= 0;
      v_amount := least(v_needed, v_batch.remaining_stars);
      update public.star_batches set remaining_stars = remaining_stars - v_amount
        where id = v_batch.id;
      v_needed := v_needed - v_amount;
    end loop;
  end if;
  insert into public.loyalty_transactions (
    member_id, transaction_type, stars_delta, reference_code, reason, actor_id
  ) values (
    v_member.id, 'manual_adjustment', p_stars_delta, v_reference, trim(p_reason), p_actor_id
  ) returning * into v_transaction;
  return to_jsonb(v_transaction);
end;
$$;

create or replace function public.loyalty_update_settings(
  p_star_unit_amount numeric,
  p_expiration_months integer,
  p_mug_required_stars integer,
  p_mug_production_cost numeric,
  p_rewards jsonb,
  p_updated_by text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_result public.loyalty_settings;
begin
  if p_star_unit_amount <= 0 or p_expiration_months not between 1 and 120 or
     p_mug_required_stars < 1 or p_mug_production_cost < 0 or
     jsonb_typeof(p_rewards) <> 'array' or jsonb_array_length(p_rewards) < 1 then
    raise exception 'Invalid prospective loyalty settings';
  end if;
  insert into public.loyalty_settings (
    id, star_unit_amount, expiration_months, mug_required_stars,
    mug_production_cost, rewards, version, updated_at, updated_by
  ) values (
    1, p_star_unit_amount, p_expiration_months, p_mug_required_stars,
    p_mug_production_cost, p_rewards, 2, now(), p_updated_by
  )
  on conflict (id) do update set
    star_unit_amount = excluded.star_unit_amount,
    expiration_months = excluded.expiration_months,
    mug_required_stars = excluded.mug_required_stars,
    mug_production_cost = excluded.mug_production_cost,
    rewards = excluded.rewards,
    version = public.loyalty_settings.version + 1,
    updated_at = now(),
    updated_by = excluded.updated_by
  returning * into v_result;
  return to_jsonb(v_result);
end;
$$;

create or replace function public.loyalty_commit_application_state(
  p_revision bigint,
  p_state jsonb
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_loyalty jsonb;
  v_settings jsonb;
begin
  if jsonb_typeof(p_state) <> 'object' then
    raise exception 'Application state must be a JSON object';
  end if;
  update public.suarez_farms_state
    set revision = p_revision + 1, state = p_state, updated_at = now()
    where id = 'main' and revision = p_revision;
  if not found then return false; end if;

  v_loyalty := coalesce(p_state->'loyalty', '{}'::jsonb);
  v_settings := coalesce(v_loyalty->'settings', '{}'::jsonb);
  insert into public.loyalty_settings (
    id, star_unit_amount, expiration_months, mug_required_stars,
    mug_production_cost, rewards, version, updated_at, updated_by
  ) values (
    1,
    coalesce((v_settings->>'starUnitAmount')::numeric, 200),
    coalesce((v_settings->>'expirationMonths')::integer, 12),
    coalesce((v_settings->>'mugRequiredStars')::integer, 350),
    coalesce((v_settings->>'mugProductionCost')::numeric, 350),
    coalesce(v_settings->'rewards', '[]'::jsonb),
    coalesce((v_settings->>'version')::integer, 1),
    coalesce((v_settings->>'updatedAt')::timestamptz, now()),
    v_settings->>'updatedBy'
  )
  on conflict (id) do update set
    star_unit_amount = excluded.star_unit_amount,
    expiration_months = excluded.expiration_months,
    mug_required_stars = excluded.mug_required_stars,
    mug_production_cost = excluded.mug_production_cost,
    rewards = excluded.rewards,
    version = excluded.version,
    updated_at = excluded.updated_at,
    updated_by = excluded.updated_by;

  insert into public.loyalty_members (
    id, membership_id, user_id, full_name, mobile_number, email,
    eligible_spend_remainder, created_at, updated_at
  )
  select value->>'id', value->>'membershipId', value->>'userId',
    value->>'fullName', value->>'mobileNumber', nullif(value->>'email', ''),
    coalesce((value->>'eligibleSpendRemainderCents')::numeric, 0) / 100,
    coalesce((value->>'createdAt')::timestamptz, now()),
    coalesce((value->>'updatedAt')::timestamptz, now())
  from jsonb_array_elements(coalesce(v_loyalty->'members', '[]'::jsonb)) as member(value)
  on conflict (id) do update set
    membership_id = excluded.membership_id,
    user_id = excluded.user_id,
    full_name = excluded.full_name,
    mobile_number = excluded.mobile_number,
    email = excluded.email,
    eligible_spend_remainder = excluded.eligible_spend_remainder,
    updated_at = excluded.updated_at;

  insert into public.star_batches (
    id, member_id, earned_at, expires_at, expiration_months, program_version,
    star_unit_amount, initial_stars, remaining_stars, eligible_spend_amount,
    remainder_before, remainder_after, order_id, order_type, reference_code, expired_at
  )
  select value->>'id', value->>'memberId',
    (value->>'earnedAt')::timestamptz, (value->>'expiresAt')::timestamptz,
    coalesce((value->>'expirationMonths')::integer, 12),
    coalesce((value->>'programSettingsVersion')::integer, 1),
    coalesce((value->>'starUnitAmount')::numeric, 200),
    (value->>'initialStars')::integer, (value->>'remainingStars')::integer,
    coalesce((value->>'eligibleSpendCents')::numeric, 0) / 100,
    coalesce((value->>'remainderBeforeCents')::numeric, 0) / 100,
    coalesce((value->>'remainderAfterCents')::numeric, 0) / 100,
    nullif(value->>'orderId', ''), value->>'orderType', value->>'referenceCode',
    nullif(value->>'expiredAt', '')::timestamptz
  from jsonb_array_elements(coalesce(v_loyalty->'batches', '[]'::jsonb)) as batch(value)
  on conflict (id) do update set
    earned_at = excluded.earned_at,
    expires_at = excluded.expires_at,
    expiration_months = excluded.expiration_months,
    program_version = excluded.program_version,
    star_unit_amount = excluded.star_unit_amount,
    initial_stars = excluded.initial_stars,
    remaining_stars = excluded.remaining_stars,
    eligible_spend_amount = excluded.eligible_spend_amount,
    remainder_before = excluded.remainder_before,
    remainder_after = excluded.remainder_after,
    order_id = excluded.order_id,
    order_type = excluded.order_type,
    reference_code = excluded.reference_code,
    expired_at = excluded.expired_at;

  insert into public.reward_redemptions (
    id, member_id, reward_id, reward_type, reward_name, stars_deducted,
    discount_amount, transaction_key, order_id, status, fulfillment_status,
    claimed, claimed_at, reference_code, created_at, updated_at
  )
  select value->>'id', value->>'memberId', value->>'rewardId', value->>'rewardType',
    value->>'rewardName', (value->>'starsDeducted')::integer,
    coalesce((value->>'discountAmount')::numeric, 0), value->>'transactionKey',
    nullif(value->>'orderId', ''), value->>'status',
    coalesce(value->>'fulfillmentStatus', 'not_applicable'),
    coalesce((value->>'claimed')::boolean, false),
    nullif(value->>'claimedAt', '')::timestamptz, value->>'referenceCode',
    coalesce((value->>'createdAt')::timestamptz, now()),
    coalesce((value->>'fulfillmentUpdatedAt')::timestamptz, now())
  from jsonb_array_elements(coalesce(v_loyalty->'redemptions', '[]'::jsonb)) as redemption(value)
  on conflict (id) do update set
    reward_id = excluded.reward_id,
    reward_type = excluded.reward_type,
    reward_name = excluded.reward_name,
    stars_deducted = excluded.stars_deducted,
    discount_amount = excluded.discount_amount,
    transaction_key = excluded.transaction_key,
    order_id = excluded.order_id,
    status = excluded.status,
    fulfillment_status = excluded.fulfillment_status,
    claimed = excluded.claimed,
    claimed_at = excluded.claimed_at,
    reference_code = excluded.reference_code,
    updated_at = excluded.updated_at;

  insert into public.loyalty_transactions (
    id, member_id, transaction_type, stars_delta, eligible_spend_amount,
    order_id, order_type, batch_id, redemption_id, reference_code,
    idempotency_key, reason, actor_id, created_at
  )
  select value->>'id', value->>'memberId', value->>'type',
    coalesce((value->>'starsDelta')::integer, 0),
    nullif(value->>'eligibleSpendCents', '')::numeric / 100,
    nullif(value->>'orderId', ''), value->>'orderType',
    nullif(value->>'batchId', ''), nullif(value->>'redemptionId', ''),
    value->>'referenceCode', value->>'idempotencyKey',
    coalesce(value->>'reason', ''), value->>'actorId',
    coalesce((value->>'createdAt')::timestamptz, now())
  from jsonb_array_elements(coalesce(v_loyalty->'transactions', '[]'::jsonb)) as transaction(value)
  on conflict (id) do update set
    transaction_type = excluded.transaction_type,
    stars_delta = excluded.stars_delta,
    eligible_spend_amount = excluded.eligible_spend_amount,
    order_id = excluded.order_id,
    order_type = excluded.order_type,
    batch_id = excluded.batch_id,
    redemption_id = excluded.redemption_id,
    reference_code = excluded.reference_code,
    idempotency_key = excluded.idempotency_key,
    reason = excluded.reason,
    actor_id = excluded.actor_id,
    created_at = excluded.created_at;
  return true;
end;
$$;

revoke all on function public.loyalty_reference(text) from public, anon, authenticated;
revoke all on function public.loyalty_register_member(text, text, text, text) from public, anon, authenticated;
revoke all on function public.loyalty_expire_member_batches(text, timestamptz) from public, anon, authenticated;
revoke all on function public.loyalty_credit_order(text, text, text, numeric, timestamptz) from public, anon, authenticated;
revoke all on function public.loyalty_redeem_reward(text, text, text, text) from public, anon, authenticated;
revoke all on function public.loyalty_adjust_stars(text, integer, text, text) from public, anon, authenticated;
revoke all on function public.loyalty_update_settings(numeric, integer, integer, numeric, jsonb, text) from public, anon, authenticated;
revoke all on function public.loyalty_commit_application_state(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.loyalty_register_member(text, text, text, text) to service_role;
grant execute on function public.loyalty_expire_member_batches(text, timestamptz) to service_role;
grant execute on function public.loyalty_credit_order(text, text, text, numeric, timestamptz) to service_role;
grant execute on function public.loyalty_redeem_reward(text, text, text, text) to service_role;
grant execute on function public.loyalty_adjust_stars(text, integer, text, text) to service_role;
grant execute on function public.loyalty_update_settings(numeric, integer, integer, numeric, jsonb, text) to service_role;
grant execute on function public.loyalty_commit_application_state(bigint, jsonb) to service_role;
