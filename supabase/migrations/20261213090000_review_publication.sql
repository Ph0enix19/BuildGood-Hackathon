-- Apply after research_callbacks. Keep private notes separate from worker failures.
-- Abort and retry during a quieter window if active requests hold the table locks.
set local lock_timeout = '3s';

alter table buildgood.research_jobs add column rejection_reason text;
create index review_jobs on buildgood.research_jobs (catalog_scope, pack_id, created_at desc, id desc);
-- A signed parent can have at most one immediate successor in the same pack.
create unique index revision_successor on buildgood.revisions
  (catalog_scope, pack_id, ((canonical_json::jsonb)->>'priorDigest'));

create function buildgood.pack_identity(p buildgood.packs)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'barcode', p.normalized_barcode, 'market', p.market,
    'brand', p.brand, 'name', p.name, 'variant', p.variant, 'size', p.size, 'unitType', p.unit_type);
$$;

-- The queue omits evidence. Detail defaults to the active or most recent job.
-- A reviewer can reopen a particular job after a resubmission.
create function buildgood.review_records(p_user uuid, p_scope buildgood.catalog_scope,
  p_pack uuid, p_job uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pack', buildgood.pack_identity(p), 'expectedRevision', p.latest_revision_id,
    'job', case when j.id is not null then jsonb_build_object(
      'jobId', j.id, 'status', j.status, 'draftId', d.id,
      'createdAt', to_char(j.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) end
  ) || case when p_pack is null then '{}'::jsonb else jsonb_build_object(
    'scope', p.catalog_scope, 'draft', d.draft,
    'failure', case when j.status = 'needs_attention' then j.failure end,
    'rejectionReason', j.rejection_reason, 'currentRevision', r.canonical_json::jsonb
  ) end
  from buildgood.packs p
  left join lateral (
    select * from buildgood.research_jobs job
    where (job.catalog_scope, job.pack_id) = (p.catalog_scope, p.id)
      and (p_job is null or job.id = p_job)
    order by job.status in ('published','rejected'), job.created_at desc, job.id desc limit 1
  ) j on true
  left join buildgood.research_drafts d on (d.catalog_scope, d.pack_id, d.job_id) = (p.catalog_scope, p.id, j.id)
  left join buildgood.revisions r on p_pack is not null
    and (r.catalog_scope, r.pack_id, r.id) = (p.catalog_scope, p.id, p.latest_revision_id)
  where p.catalog_scope = p_scope and exists (
    select 1 from buildgood.reviewers where user_id = p_user
      and role = case p_scope when 'public' then 'reviewer' else 'judge_sandbox' end)
    and (p_job is null or j.id is not null)
    and (p.id = p_pack or (p_pack is null and
      (j.status not in ('published','rejected') or p.latest_revision_id is not null)))
  order by p.latest_revision_id is not null, j.created_at, p.id;
$$;

-- Prepare and publish run on the same connection in one transaction. Prepare
-- returns only the locked signing inputs. Publish independently enforces all checks.
create function buildgood.decide_review(p_user uuid, p_scope buildgood.catalog_scope,
  p_pack uuid, p_draft uuid, expected_revision uuid, p_action text, p_reason text, p_signed jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_pack buildgood.packs%rowtype;
  v_job buildgood.research_jobs%rowtype;
  v_prior text;
  v_body jsonb;
  v_revision uuid;
begin
  -- A judge request must not wait on or hold a public pack's row lock.
  select * into v_pack from buildgood.packs where id = p_pack and catalog_scope = p_scope for update;
  if not found then
    if exists (select 1 from buildgood.packs where id = p_pack) then
      return jsonb_build_object('status', 'forbidden');
    end if;
    return jsonb_build_object('status', 'not_found');
  end if;

  if p_draft is not null then
    select j.* into v_job from buildgood.research_jobs j
    join buildgood.research_drafts d on (d.catalog_scope, d.pack_id, d.job_id) = (j.catalog_scope, j.pack_id, j.id)
    where j.pack_id = p_pack and j.catalog_scope = v_pack.catalog_scope and d.id = p_draft
    for update of j;
  end if;

  perform 1 from buildgood.reviewers where user_id = p_user and v_pack.catalog_scope = p_scope
    and role = case p_scope when 'public' then 'reviewer' else 'judge_sandbox' end for share;
  if not found then return jsonb_build_object('status', 'forbidden'); end if;

  if (p_draft is not null and v_job.status is distinct from 'awaiting_review')
     or (p_draft is null and (p_action = 'reject' or v_pack.latest_revision_id is null))
     or not (v_pack.latest_revision_id is not distinct from expected_revision) then
    return jsonb_build_object('status', 'conflict', 'currentRevision', v_pack.latest_revision_id);
  end if;

  if (p_action = 'reject' or expected_revision is not null) and
      (p_reason is null or p_reason !~ '[^[:space:]]' or length(p_reason) > 2000) then
    raise exception 'Missing or invalid decision reason';
  end if;
  if p_action = 'reject' then
    update buildgood.research_jobs set status = 'rejected', rejection_reason = p_reason where id = v_job.id;
    return jsonb_build_object('status', 'rejected');
  end if;

  if expected_revision is not null then
    select digest_hex into strict v_prior from buildgood.revisions
      where (catalog_scope, pack_id, id) = (p_scope, p_pack, expected_revision);
  end if;
  if p_action = 'prepare' then
    return jsonb_build_object('status', 'ready', 'pack', buildgood.pack_identity(v_pack), 'priorDigest', v_prior);
  end if;

  v_body := (p_signed->>'canonicalJson')::jsonb;
  if p_action is distinct from 'publish'
    or v_body->'pack' is distinct from buildgood.pack_identity(v_pack)
    or v_body->>'publisher' is distinct from (case p_scope when 'public' then 'BuildGood' else 'Fictional judge sandbox' end)
    or v_body->'priorDigest' is distinct from coalesce(to_jsonb(v_prior), 'null'::jsonb)
    or v_body->'correctionReason' is distinct from
      (case when expected_revision is null then 'null'::jsonb else to_jsonb(p_reason) end) then
    raise exception 'Signed revision does not match locked review';
  end if;
  v_revision := (v_body->>'revisionId')::uuid;
  insert into buildgood.revisions(id, catalog_scope, pack_id, canonical_json, digest_hex, signature)
    values (v_revision, p_scope, p_pack, p_signed->>'canonicalJson', p_signed->>'digestHex',
      decode(p_signed->>'signatureBase64', 'base64'));
  update buildgood.packs set latest_revision_id = v_revision where id = p_pack;
  if v_job.id is not null then
    update buildgood.research_jobs set status = 'published' where id = v_job.id;
  end if;
  return jsonb_build_object('status', 'published', 'revisionId', v_revision);
end $$;

revoke execute on function buildgood.pack_identity(buildgood.packs),
  buildgood.review_records(uuid,buildgood.catalog_scope,uuid,uuid),
  buildgood.decide_review(uuid,buildgood.catalog_scope,uuid,uuid,uuid,text,text,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function buildgood.review_records(uuid,buildgood.catalog_scope,uuid,uuid),
  buildgood.decide_review(uuid,buildgood.catalog_scope,uuid,uuid,uuid,text,text,jsonb) to service_role;
