-- The single account serializes admission and settlement across server processes.
-- Accounted credits are confirmed charges plus nominal holds for unresolved requests.
create table if not exists public.pricing_research_budget_account (
  provider text primary key check (provider = 'firecrawl'),
  accounted_credits numeric not null check (accounted_credits >= 0 and accounted_credits < 'Infinity'::numeric)
);
insert into public.pricing_research_budget_account (provider, accounted_credits)
values ('firecrawl', 0) on conflict (provider) do nothing;

create table if not exists public.pricing_research_budget_requests (
  request_key text primary key check (octet_length(request_key) = 64 and request_key ~ '^[0-9a-f]{64}$'),
  reserved_credits numeric not null check (reserved_credits > 0 and reserved_credits < 'Infinity'::numeric),
  actual_credits numeric check (actual_credits >= 0 and actual_credits < 'Infinity'::numeric)
);

create or replace function public.pricing_research_reserve(p_key text, p_estimate numeric, p_limit numeric)
returns text language plpgsql volatile as $$
declare
  accounted numeric;
begin
  if p_key is null or octet_length(p_key) <> 64 or p_key !~ '^[0-9a-f]{64}$'
     or p_estimate is null or p_estimate <= 0 or p_estimate >= 'Infinity'::numeric
     or p_limit is null or p_limit < 0 or p_limit >= 'Infinity'::numeric then
    raise exception 'Invalid pricing research reservation';
  end if;

  select accounted_credits into strict accounted from public.pricing_research_budget_account
    where provider = 'firecrawl' for update;
  if exists (select 1 from public.pricing_research_budget_requests where request_key = p_key) then
    return 'duplicate';
  end if;
  if accounted + p_estimate > p_limit then
    return 'exhausted';
  end if;

  insert into public.pricing_research_budget_requests (request_key, reserved_credits) values (p_key, p_estimate);
  update public.pricing_research_budget_account set accounted_credits = accounted + p_estimate where provider = 'firecrawl';
  return 'reserved';
end;
$$;

create or replace function public.pricing_research_settle(p_key text, p_actual numeric)
returns void language plpgsql volatile as $$
declare
  reserved numeric;
  previous_actual numeric;
begin
  if p_key is null or octet_length(p_key) <> 64 or p_key !~ '^[0-9a-f]{64}$'
     or p_actual < 0 or p_actual >= 'Infinity'::numeric then
    raise exception 'Invalid pricing research settlement';
  end if;

  perform 1 from public.pricing_research_budget_account where provider = 'firecrawl' for update;
  if not found then raise exception 'Pricing research account is missing'; end if;
  select reserved_credits, actual_credits into reserved, previous_actual
    from public.pricing_research_budget_requests where request_key = p_key;
  if not found then raise exception 'Pricing research reservation is missing'; end if;
  if p_actual is null then return; end if;
  if previous_actual is not null then
    if previous_actual <> p_actual then raise exception 'Pricing research charge already settled at another amount'; end if;
    return;
  end if;

  update public.pricing_research_budget_requests set actual_credits = p_actual where request_key = p_key;
  update public.pricing_research_budget_account set accounted_credits = accounted_credits - reserved + p_actual
    where provider = 'firecrawl';
end;
$$;
