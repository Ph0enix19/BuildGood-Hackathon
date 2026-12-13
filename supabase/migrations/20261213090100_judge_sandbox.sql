-- Handwritten demonstrations only. No public rows, signed cards or Auth changes.
-- If a sandbox identity already exists, fail the whole seed without replacing it.
set local lock_timeout = '3s';

do $$
declare
  sample record;
  pack_id uuid;
  job_id uuid;
  passage text;
begin
  for sample in select * from (values
    ('20000011', 'Moon pear tea', '12 sachets', 'Orchard A'),
    ('20000028', 'Cloud apple tea', '24 sachets', 'Orchard B')
  ) as samples(barcode, product, size, orchard) loop
    insert into buildgood.packs(catalog_scope, normalized_barcode, market, brand, name, variant, size)
      values ('sandbox', sample.barcode, 'MY', 'Fictional judge sandbox', sample.product, 'Demo', sample.size)
      returning id into pack_id;
    insert into buildgood.research_jobs(catalog_scope, pack_id, normalized_barcode, market, status)
      values ('sandbox', pack_id, sample.barcode, 'MY', 'awaiting_review') returning id into job_id;
    passage := 'We pack ' || sample.product || ' at ' || sample.orchard || '.';
    insert into buildgood.research_drafts(catalog_scope, pack_id, job_id, draft)
      values ('sandbox', pack_id, job_id, jsonb_build_object(
        'draftOrigin', 'manual',
        'sources', jsonb_build_array(jsonb_build_object(
          'id', 'demo', 'title', 'Fictional listing for ' || sample.product,
          'publisher', 'Fictional judge sandbox', 'domain', 'example.invalid',
          'url', 'https://example.invalid/' || sample.barcode, 'sourceRole', 'manufacturer',
          'retrievedOn', '2026-12-13', 'query', 'Simulated search for ' || sample.product,
          'fetchedText', 'Fictional demonstration only. ' || sample.size || '. ' || passage || ' No actual evidence.')),
        'rows', jsonb_build_array(
          jsonb_build_object('topic', 'certification', 'proposedStatus', 'Not checked',
            'reason', 'The sample certificate names a different pack.', 'mismatchFlags', array['wrong_pack']),
          jsonb_build_object('topic', 'sourcing', 'proposedStatus', 'Manufacturer claim',
            'statement', 'The fictional supplier reports packing at ' || sample.orchard || '.',
            'sourceId', 'demo', 'passage', passage, 'scope', 'Fictional packing location only',
            'checkedOn', '2026-12-13', 'mismatchFlags', '[]'::jsonb),
          jsonb_build_object('topic', 'wages', 'proposedStatus', 'Not checked',
            'reason', 'The sample has no wage records.', 'mismatchFlags', '[]'::jsonb),
          jsonb_build_object('topic', 'financing', 'proposedStatus', 'Not checked',
            'reason', 'The sample has no company accounts.', 'mismatchFlags', '[]'::jsonb),
          jsonb_build_object('topic', 'campaign', 'proposedStatus', 'Not checked',
            'reason', 'The demonstration omits campaign checks.', 'mismatchFlags', '[]'::jsonb)
        )));
  end loop;
end $$;
