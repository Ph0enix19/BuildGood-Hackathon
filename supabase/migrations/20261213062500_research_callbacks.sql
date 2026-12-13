-- A web callback owns one pending public receipt. Only the local queue runner
-- passes NULL to select the oldest job or recover an expired lease.
create function buildgood.claim_job(p_receipt text)
returns jsonb language sql security definer set search_path = '' as $$
  with candidate as (
    select j.id
    from buildgood.research_jobs j
    join buildgood.packs p on (p.catalog_scope, p.id) = (j.catalog_scope, j.pack_id)
    where j.catalog_scope = 'public' and p.latest_revision_id is null
      and (p_receipt is null or j.receipt = p_receipt)
      and (j.status = 'pending' or
           (p_receipt is null and j.status = 'researching' and j.lease_expires_at <= clock_timestamp()))
    order by j.created_at, j.id limit 1 for update of j skip locked
  )
  update buildgood.research_jobs j set status = 'researching', attempt_token = gen_random_uuid(),
    lease_expires_at = clock_timestamp() + interval '90 seconds', failure = null
  from candidate c, buildgood.packs p
  where j.id = c.id and (p.catalog_scope, p.id) = (j.catalog_scope, j.pack_id)
  returning jsonb_build_object('jobId', j.id, 'attemptToken', j.attempt_token, 'pack',
    jsonb_build_object('brand', p.brand, 'name', p.name, 'size', p.size, 'variant', p.variant,
                      'unitType', p.unit_type, 'barcode', p.normalized_barcode, 'market', p.market));
$$;

create or replace function buildgood.claim_job()
returns jsonb language sql security definer set search_path = '' as $$
  select buildgood.claim_job(null::text);
$$;

-- The server verifies a public reviewer before calling this function.
-- Lock the pack before the job, in the same order as submission and review.
create function buildgood.retry_job(p_pack_id uuid, p_job_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_receipt text;
begin
  perform 1 from buildgood.packs
    where id = p_pack_id and catalog_scope = 'public' and latest_revision_id is null
    for update;
  if not found then return null; end if;

  update buildgood.research_jobs set status = 'pending', failure = null
    where id = p_job_id and pack_id = p_pack_id and catalog_scope = 'public'
      and status = 'needs_attention'
    returning receipt into v_receipt;
  return v_receipt;
end $$;

revoke execute on function buildgood.claim_job(text), buildgood.retry_job(uuid, uuid)
  from public, anon, authenticated;
grant execute on function buildgood.claim_job(text), buildgood.retry_job(uuid, uuid) to service_role;
