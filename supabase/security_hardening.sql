-- ============================================================
-- HARDENING ROW LEVEL SECURITY (RLS) ARUNA CAFE
-- Jalankan di Supabase SQL Editor untuk menutup akses tulis/baca
-- langsung dari public anon key pada data sensitif.
-- Operasi admin & checkout melewati API server (service_role).
-- ============================================================

-- 1. Hapus policy lama yang terlalu permisif
DROP POLICY IF EXISTS "Public access tables" ON public.tables;
DROP POLICY IF EXISTS "Public access menu_categories" ON public.menu_categories;
DROP POLICY IF EXISTS "Public access menu_items" ON public.menu_items;
DROP POLICY IF EXISTS "Public access menu_variants" ON public.menu_variants;
DROP POLICY IF EXISTS "Public access raw_materials" ON public.raw_materials;
DROP POLICY IF EXISTS "Public access recipes" ON public.recipes;
DROP POLICY IF EXISTS "Public access orders" ON public.orders;
DROP POLICY IF EXISTS "Public access order_items" ON public.order_items;
DROP POLICY IF EXISTS "Public access stock_mutations" ON public.stock_mutations;
DROP POLICY IF EXISTS "Public access payment_settings" ON public.payment_settings;

-- 2. Katalog publik: hanya boleh dibaca (SELECT) oleh anon
CREATE POLICY "Public read menu_categories" ON public.menu_categories FOR SELECT USING (true);
CREATE POLICY "Public read menu_items" ON public.menu_items FOR SELECT USING (true);
CREATE POLICY "Public read menu_variants" ON public.menu_variants FOR SELECT USING (true);
CREATE POLICY "Public read tables" ON public.tables FOR SELECT USING (true);
CREATE POLICY "Public read payment_settings" ON public.payment_settings FOR SELECT USING (true);

-- 3. Data transaksi & inventaris sensitif: blokir akses langsung anon
-- (service_role pada server API otomatis bypass RLS)
REVOKE ALL ON public.raw_materials FROM anon;
REVOKE ALL ON public.recipes FROM anon;
REVOKE ALL ON public.stock_mutations FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.orders FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.order_items FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.tables FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.menu_items FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.menu_categories FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.menu_variants FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.payment_settings FROM anon;
