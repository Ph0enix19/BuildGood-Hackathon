-- No Data API grants. The Next.js server and worker use service_role over Postgres.
create schema buildgood;
revoke all on schema buildgood from public, anon, authenticated;
grant usage on schema buildgood to service_role;

create type buildgood.catalog_scope as enum ('public', 'sandbox');
create type buildgood.job_status as enum
  ('pending', 'researching', 'awaiting_review', 'needs_attention', 'published', 'rejected');

create table buildgood.packs (
  id uuid primary key default gen_random_uuid(),
  catalog_scope buildgood.catalog_scope not null,
  normalized_barcode text not null check (normalized_barcode ~ '^([0-9]{8}|[0-9]{12,13})$'),
  market text not null check (market ~ '^[A-Z]{2}$'),
  brand text not null, name text not null, variant text not null, size text not null,
  unit_type text not null default 'retail_pack' check (unit_type = 'retail_pack'),
  latest_revision_id uuid,
  unique (catalog_scope, normalized_barcode, market),
  unique (catalog_scope, id),
  unique (catalog_scope, id, normalized_barcode, market)
);

create table buildgood.reviewers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('reviewer', 'judge_sandbox'))
);

create table buildgood.research_jobs (
  id uuid primary key default gen_random_uuid(),
  catalog_scope buildgood.catalog_scope not null,
  pack_id uuid not null,
  normalized_barcode text not null,
  market text not null,
  foreign key (catalog_scope, pack_id, normalized_barcode, market)
    references buildgood.packs(catalog_scope, id, normalized_barcode, market),
  unique (catalog_scope, pack_id, id),
  receipt text not null unique default left(encode(sha256(
    convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex'), 48),
  status buildgood.job_status not null default 'pending',
  created_at timestamptz not null default clock_timestamp(),
  lease_expires_at timestamptz,
  attempt_token uuid,
  failure jsonb,
  check ((status = 'researching') = (lease_expires_at is not null)),
  check ((status = 'researching') = (attempt_token is not null))
);
create unique index one_open_request on buildgood.research_jobs (catalog_scope, normalized_barcode, market)
  where status in ('pending', 'researching', 'awaiting_review', 'needs_attention');
create index claim_queue on buildgood.research_jobs (created_at)
  where status in ('pending', 'researching');

create table buildgood.research_drafts (
  id uuid primary key default gen_random_uuid(),
  catalog_scope buildgood.catalog_scope not null,
  pack_id uuid not null,
  job_id uuid not null unique,
  foreign key (catalog_scope, pack_id, job_id) references buildgood.research_jobs(catalog_scope, pack_id, id),
  draft jsonb not null check (draft ? 'draftOrigin' and draft->>'draftOrigin' in ('ai_draft', 'manual')),
  created_at timestamptz not null default clock_timestamp()
);

create table buildgood.revisions (
  id uuid primary key,
  catalog_scope buildgood.catalog_scope not null,
  pack_id uuid not null,
  foreign key (catalog_scope, pack_id) references buildgood.packs(catalog_scope, id),
  unique (catalog_scope, pack_id, id),
  canonical_json text not null,
  digest_hex text not null check (digest_hex = encode(sha256(convert_to(canonical_json, 'UTF8')), 'hex')),
  signature bytea not null check (octet_length(signature) = 64),
  check ((canonical_json::jsonb->>'revisionId') is not distinct from id::text),
  check ((canonical_json::jsonb #>> '{pack,id}') is not distinct from pack_id::text)
);
alter table buildgood.packs add foreign key (catalog_scope, id, latest_revision_id)
  references buildgood.revisions(catalog_scope, pack_id, id);

create function buildgood.block_revision_changes() returns trigger language plpgsql
set search_path = '' as $$
begin
  raise exception 'Revisions are immutable';
end $$;
create trigger immutable_revisions before update or delete or truncate on buildgood.revisions
  for each statement execute function buildgood.block_revision_changes();

create table buildgood.request_limits (
  client_hash text primary key,
  window_start timestamptz not null,
  submissions integer not null
);

alter table buildgood.packs enable row level security;
alter table buildgood.reviewers enable row level security;
alter table buildgood.research_jobs enable row level security;
alter table buildgood.research_drafts enable row level security;
alter table buildgood.revisions enable row level security;
alter table buildgood.request_limits enable row level security;
revoke all on all tables in schema buildgood from public, anon, authenticated, service_role;
grant select on buildgood.packs, buildgood.revisions, buildgood.reviewers to service_role;
grant select (receipt, status, pack_id, catalog_scope) on buildgood.research_jobs to service_role;

create function buildgood.submit_request(p_pack jsonb, p_client_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
  v_pack buildgood.packs%rowtype;
  v_job buildgood.research_jobs%rowtype;
begin
  delete from buildgood.request_limits where window_start < now() - interval '2 minutes';
  insert into buildgood.request_limits as lim values (p_client_hash, date_trunc('minute', now()), 1)
  on conflict (client_hash) do update set
    window_start = excluded.window_start,
    submissions = case when lim.window_start = excluded.window_start then lim.submissions + 1 else 1 end
  returning submissions into v_count;
  if v_count > 10 then return jsonb_build_object('status', 'limited'); end if;

  insert into buildgood.packs (catalog_scope, normalized_barcode, market, brand, name, variant, size)
    values ('public', p_pack->>'barcode', p_pack->>'market', p_pack->>'brand',
            p_pack->>'name', p_pack->>'variant', p_pack->>'size')
  on conflict (catalog_scope, normalized_barcode, market) do nothing;

  -- Serialize submissions and future review decisions on the same pack first.
  select * into strict v_pack from buildgood.packs
    where catalog_scope = 'public' and normalized_barcode = p_pack->>'barcode'
    and market = p_pack->>'market' for update;
  if v_pack.latest_revision_id is not null then
    return jsonb_build_object('status', 'published', 'cardUrl', '/api/lookup?packId=' || v_pack.id);
  end if;

  select * into v_job from buildgood.research_jobs where catalog_scope = 'public' and pack_id = v_pack.id
    and status in ('pending', 'researching', 'awaiting_review', 'needs_attention') for update;
  if not found then
    -- After rejection the next shopper can correct the original description.
    update buildgood.packs set brand = p_pack->>'brand', name = p_pack->>'name',
      variant = p_pack->>'variant', size = p_pack->>'size' where id = v_pack.id;
    insert into buildgood.research_jobs (catalog_scope, pack_id, normalized_barcode, market)
      values ('public', v_pack.id, v_pack.normalized_barcode, v_pack.market) returning * into v_job;
  end if;
  return jsonb_build_object('receipt', v_job.receipt, 'status', v_job.status,
                            'statusUrl', '/api/requests/' || v_job.receipt);
end $$;

create function buildgood.claim_job()
returns jsonb language sql security definer set search_path = '' as $$
  with candidate as (
    select j.id from buildgood.research_jobs j
    where j.catalog_scope = 'public' and (j.status = 'pending' or
      (j.status = 'researching' and j.lease_expires_at <= clock_timestamp()))
    order by j.created_at, j.id limit 1 for update skip locked
  )
  update buildgood.research_jobs j set status = 'researching', attempt_token = gen_random_uuid(),
    lease_expires_at = clock_timestamp() + interval '90 seconds', failure = null
  from candidate c, buildgood.packs p where j.id = c.id and p.id = j.pack_id and p.catalog_scope = j.catalog_scope
  returning jsonb_build_object('jobId', j.id, 'attemptToken', j.attempt_token, 'pack',
    jsonb_build_object('brand', p.brand, 'name', p.name, 'size', p.size, 'variant', p.variant,
                      'unitType', p.unit_type, 'barcode', p.normalized_barcode, 'market', p.market));
$$;

create function buildgood.finish_job(p_job uuid, p_token uuid, p_result jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_job buildgood.research_jobs%rowtype;
  v_ok boolean := (p_result->>'ok')::boolean;
begin
  update buildgood.research_jobs set
    status = (case when v_ok then 'awaiting_review' else 'needs_attention' end)::buildgood.job_status,
    failure = case when not v_ok then p_result end, lease_expires_at = null, attempt_token = null
    where catalog_scope = 'public' and id = p_job and status = 'researching'
      and attempt_token = p_token and lease_expires_at > clock_timestamp()
    returning * into v_job;
  if not found then return false; end if;
  if v_ok then
    insert into buildgood.research_drafts (catalog_scope, pack_id, job_id, draft)
      values (v_job.catalog_scope, v_job.pack_id, v_job.id, p_result->'draft');
  end if;
  return true;
end $$;

revoke execute on all functions in schema buildgood from public, anon, authenticated, service_role;
grant execute on function buildgood.submit_request(jsonb, text), buildgood.claim_job(),
  buildgood.finish_job(uuid, uuid, jsonb) to service_role;
