-- Meta Pixel kimliği (yalnızca "Marketing" çerez onayıyla yüklenir).
alter table public.site_settings add column if not exists meta_pixel_id text;
