-- Optional publication of a driver's full name (off unless the driver opts in).
-- Kept separate from consent_version: bumping the version would expire every
-- consent already collected, social publication included.
alter table consents
  add column if not exists full_name_consent    boolean not null default false,
  add column if not exists full_name_consent_at timestamptz;

comment on column consents.full_name_consent is
  'Driver opted in to show drivers.real_name on public pages. Honoured only together with site_consent and is_minor = false.';
