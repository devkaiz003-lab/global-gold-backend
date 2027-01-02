-- Enforce the product boundary at the database layer: XAU (gold) only.
-- Existing legacy rows are retained for controlled review; the NOT VALID
-- constraint rejects new/changed non-XAU values without silently deleting data.
alter table public.market_prices
  add constraint market_prices_xau_only
  check (asset_code = 'XAU') not valid;

create index if not exists market_prices_published_xau_latest_idx
  on public.market_prices (currency_code, observed_at desc, id desc)
  where is_published = true and asset_code = 'XAU';

comment on constraint market_prices_xau_only on public.market_prices
  is 'Global Gold Market accepts XAU market prices only; legacy rows require owner-approved cleanup before validation.';
