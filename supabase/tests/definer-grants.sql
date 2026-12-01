-- ergolav — έλεγχος των δικαιωμάτων των SECURITY DEFINER functions (migration 20261201000000_definer_grants.sql).
-- Τρέχει στο SQL Editor (dev, prod) και στο supabase/tests/run-local.sh. ΜΟΝΟ ανάγνωση. Επιτυχία = «DEFINER GRANTS OK».
do $$
declare r record;
begin
  -- 1. Ο trigger του auth.users: κανείς από το API.
  if has_function_privilege('anon', 'public.handle_new_user()', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.handle_new_user()', 'EXECUTE') then
    raise exception 'FAIL: το handle_new_user() εκτελείται από anon/authenticated';
  end if;
  -- 2. has_password / bump_missing_item: μόνο authenticated, ποτέ anon.
  if has_function_privilege('anon', 'public.has_password()', 'EXECUTE') then raise exception 'FAIL: anon → has_password()'; end if;
  if not has_function_privilege('authenticated', 'public.has_password()', 'EXECUTE') then raise exception 'FAIL: η εφαρμογή δεν καλεί has_password()'; end if;
  if has_function_privilege('anon', 'public.bump_missing_item(text, text)', 'EXECUTE') then raise exception 'FAIL: anon → bump_missing_item()'; end if;
  if not has_function_privilege('authenticated', 'public.bump_missing_item(text, text)', 'EXECUTE') then raise exception 'FAIL: η εφαρμογή δεν καλεί bump_missing_item()'; end if;
  -- 3. Κάθε SECURITY DEFINER του public: άδειο search_path και ΚΑΜΙΑ εκτέλεση από anon.
  for r in select p.oid::regprocedure as f, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef loop
    if not coalesce('search_path=""' = any(r.proconfig) or 'search_path=' = any(r.proconfig), false) then
      raise exception 'FAIL: % χωρίς search_path = ''''  (%)', r.f, r.proconfig;
    end if;
    if has_function_privilege('anon', r.f, 'EXECUTE') then raise exception 'FAIL: anon εκτελεί το %', r.f; end if;
  end loop;
  -- 4. Πίνακες μόνο για service_role: RLS ενεργό, καμία policy, κανένα δικαίωμα για anon/authenticated, το σχόλιο.
  for r in select unnest(array['missing_items', 'price_reference_history', 'price_runs', 'supplier_price_history']) as t loop
    if not (select relrowsecurity from pg_class where oid = format('public.%I', r.t)::regclass) then raise exception 'FAIL: % χωρίς RLS', r.t; end if;
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = r.t) then raise exception 'FAIL: % έχει policy', r.t; end if;
    if has_table_privilege('anon', format('public.%I', r.t), 'SELECT,INSERT,UPDATE,DELETE')
       or has_table_privilege('authenticated', format('public.%I', r.t), 'SELECT,INSERT,UPDATE,DELETE') then
      raise exception 'FAIL: anon/authenticated έχουν δικαίωμα στο %', r.t;
    end if;
    if obj_description(format('public.%I', r.t)::regclass, 'pg_class') is distinct from 'RLS χωρίς policies σκόπιμα: μόνο service_role' then
      raise exception 'FAIL: % χωρίς το σχόλιο', r.t;
    end if;
  end loop;
end $$;
select 'DEFINER GRANTS OK' as result;
