-- ergolav — Security Advisor της παραγωγής (1/12/2026): δικαιώματα των SECURITY DEFINER functions και σχόλια στους
-- πίνακες που έχουν σκόπιμα RLS χωρίς policies. Ξανατρέξιμο. ΠΡΩΤΑ στο dev (docs/migrations.md), μετά στο prod.
-- Έλεγχος: supabase/tests/definer-grants.sql → «DEFINER GRANTS OK».

-- 1. handle_new_user(): trigger του auth.users (νέος χρήστης → γραμμή στο profiles). Δεν το καλεί ποτέ το API· ο trigger
--    τρέχει χωρίς έλεγχο EXECUTE του χρήστη, άρα κανείς δεν χρειάζεται δικαίωμα εκτέλεσης.
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- 2. has_password() και bump_missing_item(): τις καλεί η εφαρμογή (src/account.js, src/allaxe-sync.js) ως συνδεδεμένος
--    χρήστης. Μένουν ΜΟΝΟ για authenticated (ποτέ public/anon) και με άδειο search_path.
--    - has_password(): διαβάζει ΜΟΝΟ τη γραμμή του auth.uid() στο auth.users και επιστρέφει μόνο boolean, χωρίς
--      παράμετρο (δεν ρωτά για άλλον χρήστη). Χρειάζεται SECURITY DEFINER γιατί ο authenticated δεν διαβάζει auth.users.
--    - bump_missing_item(): δεν αγγίζει δεδομένα χρήστη· αυξάνει έναν ανώνυμο μετρητή (χωρίς user_id) για υλικά που
--      λείπουν από τον κατάλογο. Όριο μήκους και χαρακτήρων: όνομα ^[a-zα-ω ]{2,40}$ (αλλιώς σφάλμα), κατηγορία
--      ^[a-z-]{2,30}$ (αλλιώς αγνοείται). Χρειάζεται SECURITY DEFINER γιατί κανείς χρήστης δεν γράφει στο missing_items.
--    Οι δύο αυτές προειδοποιήσεις του Advisor («authenticated can execute») μένουν ΣΚΟΠΙΜΑ: η εφαρμογή τις χρειάζεται.
alter function public.has_password() set search_path = '';
revoke all on function public.has_password() from public, anon;
grant execute on function public.has_password() to authenticated;

alter function public.bump_missing_item(text, text) set search_path = '';
revoke all on function public.bump_missing_item(text, text) from public, anon;
grant execute on function public.bump_missing_item(text, text) to authenticated;

-- 3. RLS χωρίς policies σκόπιμα (ο Advisor το δείχνει ως «RLS enabled, no policy»): κανείς από την εφαρμογή.
comment on table public.missing_items is 'RLS χωρίς policies σκόπιμα: μόνο service_role';
comment on table public.price_reference_history is 'RLS χωρίς policies σκόπιμα: μόνο service_role';
comment on table public.price_runs is 'RLS χωρίς policies σκόπιμα: μόνο service_role';
comment on table public.supplier_price_history is 'RLS χωρίς policies σκόπιμα: μόνο service_role';
