-- Remove duplicate access rules. Earlier deploys re-ran the seed files on every start, and the
-- unique constraint never matched because NULL columns are never equal, so each rule was stored
-- over a hundred times. Every rule is loaded at start-up and checked on every admin request.
-- Keep the oldest copy of each rule. A NULL and an empty value count as the same.
DELETE FROM casbin_rule a
USING casbin_rule b
WHERE a.id > b.id
  AND COALESCE(a.ptype, '') = COALESCE(b.ptype, '')
  AND COALESCE(a.v0, '') = COALESCE(b.v0, '')
  AND COALESCE(a.v1, '') = COALESCE(b.v1, '')
  AND COALESCE(a.v2, '') = COALESCE(b.v2, '')
  AND COALESCE(a.v3, '') = COALESCE(b.v3, '')
  AND COALESCE(a.v4, '') = COALESCE(b.v4, '')
  AND COALESCE(a.v5, '') = COALESCE(b.v5, '');

-- Stop duplicates coming back: this index treats NULL and empty as equal, so
-- INSERT ... ON CONFLICT DO NOTHING now really skips a rule that already exists.
CREATE UNIQUE INDEX IF NOT EXISTS uq_casbin_rule_values ON casbin_rule (
    COALESCE(ptype, ''), COALESCE(v0, ''), COALESCE(v1, ''), COALESCE(v2, ''),
    COALESCE(v3, ''), COALESCE(v4, ''), COALESCE(v5, '')
);
