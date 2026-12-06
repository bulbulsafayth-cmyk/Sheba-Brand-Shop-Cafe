-- Sheba Brand Shop Cafe — unblock deleting the Vivo Y05e product.
-- Why: deleting that product fails with
--   "violates foreign key constraint purchases_product_id_fkey"
-- because a VOID purchase from 2026-11-23 still references it. A voided
-- purchase does not count in any report; removing it lets the product go.
-- Run ONCE in Supabase Dashboard → SQL Editor (project mzmzpijqxxqkfwkthopt).
--
-- Step 1 — look first (shows the blocking purchase; expect 1 row):
select pu.id, p.name as product, pu.created_at, pu.voided
from public.purchases pu
join public.products p on p.id = pu.product_id
where p.branch_id = (select id from public.branches where name = 'Sheba Bs Cafe Vivo');
--
-- Step 2 — delete ONLY voided purchases for Y05e products in the Vivo branch:
delete from public.purchases
where voided = true
  and product_id in (
    select id from public.products
    where branch_id = (select id from public.branches where name = 'Sheba Bs Cafe Vivo')
      and name ilike '%Y05e%'
  );
-- After this, delete the product in the app (Products & Stock → Delete).
-- If Step 2 deletes 0 rows, the blocking product is a different one —
-- tell Muse its name and a matching delete will be written.
