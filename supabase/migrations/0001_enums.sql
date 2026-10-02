-- M1: enums. Source: docs/02_DATA_MODEL.md §2 (1:1 with packages/schemas/src/enums.ts).

create type claim_dimension as enum (
  'RIDE','HANDLING','NVH','POWERTRAIN','EFFICIENCY',
  'INTERIOR_QUALITY','INFOTAINMENT','SECOND_ROW','CARGO','VALUE',
  'AS_NETWORK','RESIDUAL','PROMOTION_VOLATILITY','KR_OPTION_FIT');
create type claim_polarity as enum ('POS','NEU','NEG');
create type claim_type as enum ('FACT','OPINION','COMPARISON');
create type claim_status as enum ('EXTRACTED','APPROVED','REJECTED');
create type rights_status as enum ('UNKNOWN','LINK_ONLY','LICENSED','OWN','RESTRICTED');
create type ingestion_method as enum ('ARTICLE','MANUAL_NOTE','MANUAL_TEXT');
create type source_type as enum ('ARTICLE','VIDEO','OFFICIAL','NEWS','RECALL');
create type source_status as enum ('NEW','RIGHTS_CHECK','INGESTED','EXTRACTED','ARCHIVED');
create type review_status as enum ('EXTRACTED','MATCHED','NEEDS_HUMAN','MAPPED');
create type trim_equivalence as enum ('SAME','CLOSE','DIFFERENT_POWERTRAIN','NOT_SOLD');
create type dimension_applicability as enum ('APPLICABLE','PARTIAL','NOT_APPLICABLE');
create type verification_result as enum ('VERIFIED','CONFLICT','UNVERIFIABLE');
create type verification_method as enum ('OEM_DOC','OFFICIAL_SPEC','HUMAN');
create type consensus_scope as enum ('GLOBAL','KR_APPLICABLE');
create type content_status as enum (
  'IDEA','INGESTED','DRAFT','FACT_CHECK','RIGHTS_CHECK','REVIEW_REQUIRED',
  'APPROVED','SCHEDULED','PUBLISHED','UPDATE_REQUIRED','ARCHIVED');
create type page_type as enum ('VEHICLE_HUB','GLOBAL_REVIEWS','COMPARE');
create type app_role as enum ('ADMIN','EDITOR','SERVICE_AGENT');
create type actor_type as enum ('HUMAN','SERVICE_AGENT','SYSTEM');
create type approval_decision as enum ('APPROVE','REJECT');
create type event_name as enum ('VIEW','WEIGHT_CHANGE','CLAIM_CLICK','SOURCE_CLICK','OUTBOUND_CLICK');
create type publication_channel as enum ('WEB');
