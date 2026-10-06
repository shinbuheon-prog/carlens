-- M29 (track G · G0-4, 00 D-119 MAPPING_BULK_CONFIRM, 2026-10-06): a review whose trim the reviewer did not name can be
-- mapped as UNKNOWN ("트림 확인 안 됨") instead of claiming a relation (SAME / CLOSE / ...) nobody checked.
-- The new enum value is used from 0030 on (a value added in a transaction cannot be used in the same transaction).
alter type trim_equivalence add value if not exists 'UNKNOWN';
