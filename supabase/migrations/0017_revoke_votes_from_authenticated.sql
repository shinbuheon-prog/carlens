-- S10 fix (found in the pre-push audit, DOC_CONFLICT DC-07 of the discovery report): review_dimension_votes is a
-- plain view, so it runs with its owner's rights and ignores RLS on claims/reviews. 0010 revoked it from anon only,
-- so any signed-in user — even one without a users row (no ADMIN/EDITOR role) — could read every vote, including
-- unpublished generations. Only server code on the service role reads it (consensus recompute, admin preview).
revoke all on review_dimension_votes from authenticated;
-- published_generations is internal to the v_* views; keep it closed to both roles explicitly.
revoke all on published_generations from anon, authenticated;
