-- M7: static seeds. Canonical values; must equal supabase/seed/*.csv
-- (state_transitions.csv, app_config.csv, markets.csv). Parity is tested.

insert into markets (code, name_ko, locale, currency_code) values
  ('KR', '한국', 'ko-KR', 'KRW'),
  ('US', '미국', 'en-US', 'USD'),
  ('UK', '영국', 'en-GB', 'GBP'),
  ('DE', '독일', 'de-DE', 'EUR');

insert into app_config (key, value) values
  ('MIN_INDEPENDENT_SOURCES', '8'),
  ('MIN_COUNTRIES', '2'),
  ('MIN_FACT_VERIFIED_RATIO', '0.70'),
  ('EVIDENCE_COVERAGE', '1.00'),
  ('MAPPING_COVERAGE', '1.00'),
  ('REQUIRE_KR_DELTA_SECTION', 'true'),
  ('STALE_FACT_DAYS_WARN', '30'),
  ('STALE_FACT_DAYS_UPDATE', '60'),
  ('MIN_REVIEWS_FOR_DISPLAY', '3');

insert into state_transitions (entity_type, from_state, to_state, allowed_actor) values
  ('source', 'NEW', 'RIGHTS_CHECK', 'HUMAN'),
  ('source', 'NEW', 'RIGHTS_CHECK', 'SYSTEM'),
  ('source', 'RIGHTS_CHECK', 'INGESTED', 'SYSTEM'),
  ('source', 'RIGHTS_CHECK', 'INGESTED', 'SERVICE_AGENT'),
  ('source', 'RIGHTS_CHECK', 'ARCHIVED', 'HUMAN'),
  ('source', 'INGESTED', 'EXTRACTED', 'SERVICE_AGENT'),
  ('source', 'EXTRACTED', 'ARCHIVED', 'HUMAN'),
  ('review', 'EXTRACTED', 'MATCHED', 'SERVICE_AGENT'),
  ('review', 'EXTRACTED', 'NEEDS_HUMAN', 'SERVICE_AGENT'),
  ('review', 'EXTRACTED', 'NEEDS_HUMAN', 'SYSTEM'),
  ('review', 'MATCHED', 'MAPPED', 'HUMAN'),
  ('review', 'NEEDS_HUMAN', 'MAPPED', 'HUMAN'),
  ('claim', 'EXTRACTED', 'APPROVED', 'HUMAN'),
  ('claim', 'EXTRACTED', 'REJECTED', 'HUMAN'),
  ('claim', 'APPROVED', 'REJECTED', 'HUMAN'),
  ('content', 'IDEA', 'INGESTED', 'SYSTEM'),
  ('content', 'INGESTED', 'DRAFT', 'SERVICE_AGENT'),
  ('content', 'INGESTED', 'DRAFT', 'HUMAN'),
  ('content', 'DRAFT', 'FACT_CHECK', 'SYSTEM'),
  ('content', 'FACT_CHECK', 'RIGHTS_CHECK', 'HUMAN'),
  ('content', 'FACT_CHECK', 'DRAFT', 'HUMAN'),
  ('content', 'RIGHTS_CHECK', 'REVIEW_REQUIRED', 'HUMAN'),
  ('content', 'RIGHTS_CHECK', 'DRAFT', 'HUMAN'),
  ('content', 'REVIEW_REQUIRED', 'APPROVED', 'HUMAN'),
  ('content', 'REVIEW_REQUIRED', 'DRAFT', 'HUMAN'),
  ('content', 'APPROVED', 'SCHEDULED', 'HUMAN'),
  ('content', 'APPROVED', 'SCHEDULED', 'SYSTEM'),
  ('content', 'SCHEDULED', 'PUBLISHED', 'SYSTEM'),
  ('content', 'PUBLISHED', 'UPDATE_REQUIRED', 'SYSTEM'),
  ('content', 'PUBLISHED', 'UPDATE_REQUIRED', 'HUMAN'),
  ('content', 'UPDATE_REQUIRED', 'DRAFT', 'HUMAN'),
  ('content', 'UPDATE_REQUIRED', 'DRAFT', 'SYSTEM'),
  ('content', 'PUBLISHED', 'ARCHIVED', 'HUMAN'),
  ('content', 'UPDATE_REQUIRED', 'ARCHIVED', 'HUMAN');
