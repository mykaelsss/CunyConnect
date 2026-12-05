alter table public.campuses
  add column primary_color text not null default '#223D82'
    check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  add column secondary_color text not null default '#7A9CFF'
    check (secondary_color ~ '^#[0-9A-Fa-f]{6}$');

-- Hunter Purple and Gold (PMS 267 and 123), and BMCC's Pantone 293 C blue and secondary orange.
update public.campuses
set primary_color = palette.primary_color,
    secondary_color = palette.secondary_color
from (values
  ('HTR', '#5F259F', '#FFC72A'),
  ('BMCC', '#003DA5', '#FF6600')
) as palette(short_code, primary_color, secondary_color)
where campuses.short_code = palette.short_code;

comment on column public.campuses.primary_color is 'Campus brand color for banners and primary actions.';
comment on column public.campuses.secondary_color is 'Campus brand accent color.';
