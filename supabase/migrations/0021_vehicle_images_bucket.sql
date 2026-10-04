-- M21 (Phase 2): public bucket for copies of photos an editor has checked (00 D-91).
--   Cards and hubs served many photos straight from Commons (Special:FilePath ?width=…), which rate-limits bursts (429).
--   After a person checks a photo, the server copies two resized versions (1600 / 800 px) here and sets
--   vehicle_images.storage_path; attribution (author, license, source page) still comes from the row.
--   Public read (only checked, rights-cleared photos are copied); no write policies => service role only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vehicle-images', 'vehicle-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
