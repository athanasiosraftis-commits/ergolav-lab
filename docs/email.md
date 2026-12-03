# Email του Auth με Resend (2/12/2026)

Τα email της Supabase (επιβεβαίωση εγγραφής, νέος κωδικός, αλλαγή email, ειδοποιήσεις ασφαλείας) φεύγουν από το
**Resend** αντί για το Gmail SMTP. Το Gmail έχει όριο 30 email την ώρα στη Supabase και περίπου 500 τη μέρα. Είμαστε live
από 30/11, οπότε ένα κόλλημα στα email χάνει εγγραφές. Η αλλαγή στην παραγωγή εγκρίθηκε από τον Άγγελο (2/12).

**Κανόνες:** το API key του Resend δεν γράφεται ποτέ σε chat, κώδικα ή repo. Πηγαίνει απευθείας στη Supabase και ένα
αντίγραφο στο Bitwarden. **Πρώτα dev, μετά prod.** Το dashboard της Supabase το αλλάζει ο Φίλιππος ή ο Άγγελος.

| | Τιμή |
|---|---|
| Domain αποστολής | `mail.ergolav.app` (subdomain: η φήμη του δεν επηρεάζει το `ergolav.app`) |
| Αποστολέας | `ergolav <no-reply@mail.ergolav.app>` |
| DNS | Cloudflare, ζώνη `ergolav.app` (2/12: καμία εγγραφή email ακόμα, άρα καμία σύγκρουση) |
| Περιοχή Resend | EU (Ireland, `eu-west-1`) |
| Templates | `supabase/templates/` (οδηγίες στο `README.md` του φακέλου) |

## 0. Πριν ξεκινήσεις: Free ή Pro (απόφαση Άγγελου)

| Πλάνο Resend | Όριο | Κόστος |
|---|---|---|
| Free | 3.000 τον μήνα, **100 τη μέρα** | 0 |
| Pro | 50.000 τον μήνα, χωρίς ημερήσιο όριο | 20 $/μήνα |

Το Free έχει **μικρότερο ημερήσιο όριο από το Gmail** (100 έναντι περίπου 500). Κάθε εγγραφή χρειάζεται τουλάχιστον 1 email,
και κάθε «Ξέχασα τον κωδικό» ή «Στείλε ξανά» ακόμα ένα. **Πρόταση:** Free για τη δοκιμή στο dev, και **Pro πριν την αλλαγή
στο prod**. Αν μείνουμε στο Free, μια μέρα με πάνω από ~60 εγγραφές θα κόψει email, χειρότερα από το Gmail.

## 1. Resend

1. **resend.com → Sign up** με το `myergolav@gmail.com`. Ενεργοποίησε 2FA (Settings → Security).
2. **Domains → Add Domain** → `mail.ergolav.app` → Region **EU (Ireland)** → Add.
3. Η σελίδα **Records** του Resend δείχνει τις εγγραφές DNS. **Αντιγράφεις ακριβώς ό,τι δείχνει το Resend.** Ο πίνακας εδώ είναι
   για να ξέρεις τι περιμένεις. Αν το Resend δείξει άλλο όνομα ή τιμή, ισχύει το Resend.

   Cloudflare → `ergolav.app` → **DNS → Records → Add record**. Στο **Name** γράφεις μόνο το πρώτο κομμάτι, γιατί το
   `ergolav.app` το προσθέτει το Cloudflare. TTL: Auto.

   | Τύπος | Name (Cloudflare) | Πλήρες όνομα | Τιμή (2/12) | Proxy | Για |
   |---|---|---|---|---|---|
   | TXT | `resend._domainkey.mail` | `resend._domainkey.mail.ergolav.app` | `p=MIGfMA0GCSq…` (μεγάλο κλειδί, από το Resend) | — | **DKIM** |
   | CNAME | `rsend.mail` | `rsend.mail.ergolav.app` | `rsend-euw1.forge.rmta.net` | **DNS only** | **SPF** (Resend Forge) |
   | CNAME | `send.mail` | `send.mail.ergolav.app` | `send.forge.rmta.net` | **DNS only** | **SPF** / Return-Path |
   | TXT | `_dmarc` | `_dmarc.ergolav.app` | `v=DMARC1; p=none;` | — | **DMARC** |

   Οι CNAME **πρέπει** να είναι «DNS only» (γκρι σύννεφο): με το πορτοκαλί η επαλήθευση αποτυγχάνει. Στο Resend: **Manual
   setup**, όχι «Auto configure» (θα έδινε στο Resend δικαίωμα αλλαγής σε όλο το DNS του `ergolav.app`).

4. Resend → **Verify DNS Records**. Συνήθως παίρνει έως 15′, και σπάνια έως 72 ώρες. Έλεγχος από το Terminal:
   ```sh
   dig @braden.ns.cloudflare.com CNAME send.mail.ergolav.app
   dig @braden.ns.cloudflare.com CNAME rsend.mail.ergolav.app
   dig @braden.ns.cloudflare.com TXT resend._domainkey.mail.ergolav.app
   ```
   **2/12 01:30: Verified** (Ireland, eu-west-1). Καρτέλα **Configuration** του domain: το tracking (opens/clicks) μένει
   **κλειστό**, γιατί ανοίγει μόνο με «Configure» και ειδικό subdomain, που δεν το κάνουμε. Η αόρατη εικόνα του open
   tracking ρίχνει τη φήμη και παρακολουθεί τον χρήστη χωρίς λόγο. TLS: **Opportunistic** (το Enforced θα έκοβε email προς
   servers χωρίς TLS).
5. Προαιρετικά, αργότερα: TXT `@` με `v=spf1 -all`, γιατί το ίδιο το `ergolav.app` δεν στέλνει email. Το DMARC ξεκινά με
   `p=none` (μόνο παρακολούθηση). Μετά από 2 εβδομάδες χωρίς προβλήματα γίνεται `p=quarantine`, με ξεχωριστή απόφαση.
6. **API Keys → Create API Key**, δύο κλειδιά, ένα για κάθε project, ώστε να ανακαλείται το καθένα χωριστά:
   - Name `supabase-dev-smtp`, και αργότερα `supabase-prod-smtp`
   - Permission **Sending access** (όχι Full access)
   - Domain **`mail.ergolav.app`**

   Το κλειδί φαίνεται **μία φορά**. Το επικολλάς κατευθείαν στη Supabase (βήμα 2) και στο Bitwarden (οργανισμός «ergolav»,
   συλλογή «Κλειδιά», με το ίδιο όνομα). Ποτέ σε chat ή email.

## 2. Supabase: πρώτα dev, μετά prod

Για κάθε project (πρώτα **ergolav-dev**, και μόνο αφού περάσει ο έλεγχος του dev, το **prod** `myyecdraxrkkwojppglb`):

1. **Authentication → Emails → SMTP Settings** → Enable custom SMTP:
   - **Sender email:** `no-reply@mail.ergolav.app`
   - **Sender name:** `ergolav`
   - **Host:** `smtp.resend.com`
   - **Port:** `465` (κρυπτογράφηση από την αρχή, SMTPS)
   - **Username:** `resend`
   - **Password:** το API key του project (`supabase-dev-smtp` ή `supabase-prod-smtp`)
   - **Minimum interval between emails:** `60` δευτερόλεπτα (όπως είναι)
   - **Save**
2. **Authentication → Rate Limits → Rate limit for sending emails:**
   - Pro: **100 την ώρα**
   - Free: **30 την ώρα** (όπως σήμερα· το πραγματικό όριο είναι τα 100 τη μέρα του Resend)
3. **Authentication → Emails → Templates** και **Security notifications:** τα 5 templates και τα θέματά τους από το
   `supabase/templates/` (πίνακας στο `README.md` του φακέλου).

## 3. Έλεγχος

Χρειάζεσαι μία διεύθυνση **Gmail** και μία **Outlook/Hotmail** δοκιμής, όχι το `myergolav@gmail.com`. Χρόνος:
χρονόμετρο από το πάτημα του κουμπιού μέχρι να έρθει η ειδοποίηση. Στόχος < 30″.

**Πού φαίνονται τα headers:**
- **Gmail:** άνοιγμα του email → ⋮ → **Show original** (Εμφάνιση πρωτοτύπου). Επάνω γράφει SPF, DKIM, DMARC: πρέπει να
  είναι **PASS**, και το DKIM με domain `mail.ergolav.app`.
- **Outlook.com:** άνοιγμα του email → ⋯ → **View → View message source**. Στη γραμμή `Authentication-Results:`
  πρέπει να υπάρχουν `spf=pass`, `dkim=pass`, `dmarc=pass`.

### Dev (μέσα από το dashboard, γιατί η εφαρμογή μιλά μόνο με το prod)

ergolav-dev → **Authentication → Users → Add user → Create new user** με τη Gmail δοκιμής (Auto Confirm) → στον χρήστη
⋯ → **Send password recovery**. Το ίδιο και για την Outlook δοκιμής. Το email πρέπει να έρθει με το ελληνικό template του
«Reset password».

| Πάροχος (dev) | Εισερχόμενα | SPF | DKIM | DMARC | Χρόνος (″) | Ημερομηνία |
|---|---|---|---|---|---|---|
| dev Gmail | ✓ Κύρια | PASS | PASS (`mail.ergolav.app`) | PASS (p=none) | 8 (Gmail: «0 δευτ. από την παραλαβή») | 2/12 01:47 |
| dev Outlook | ✗ Ανεπιθύμητα (SCL 5, `SpamFilterAuthJ`) | pass | pass (`mail.ergolav.app`) | pass, compauth pass | 8 | 3/12 17:24 UTC |

Dev Gmail 2/12: TLS 1.3 μέχρι το Gmail. Το Resend προσθέτει μόνο του και απλό κείμενο (`multipart/alternative`), κάτι που
βοηθά στα φίλτρα spam. Return-Path `…@rsend.mail.ergolav.app`.

Dev Outlook 3/12: όλα pass, αλλά **Ανεπιθύμητα** (SCL 5). Αιτία: η ηλικία, όχι οι ρυθμίσεις. Το `ergolav.app`
καταχωρίστηκε 25/11/2026 και το `mail.ergolav.app` στέλνει από 2/12, ενώ το Outlook.com δεν εμπιστεύεται νέους αποστολείς.
Στο prod, 26′ αργότερα, το Outlook έβαλε τα email στα Εισερχόμενα (SCL 1). Παρακολουθούμε τις πρώτες εβδομάδες.

### Prod (μέσα από την εφαρμογή, σε ιδιωτικό παράθυρο)

1. https://ergolav.github.io/ergolav-lab/ → **Εγγραφή** με τη Gmail δοκιμής → ο κωδικός φτάνει στα **εισερχόμενα** → τον
   γράφεις και η εγγραφή ολοκληρώνεται.
2. Αποσύνδεση → **Ξέχασα τον κωδικό** με την ίδια διεύθυνση → κωδικός στα εισερχόμενα → νέος κωδικός πρόσβασης. Έρχεται και
   το «Ο κωδικός πρόσβασης στο ergolav άλλαξε».
3. Τα ίδια με την Outlook δοκιμής.
4. Headers όπως πάνω, και ο χρόνος.
5. Καθάρισμα: **Διαγραφή λογαριασμού** από την εφαρμογή, και για τους δύο λογαριασμούς δοκιμής.

Διευθύνσεις δοκιμής: το Gmail και το Outlook δέχονται `όνομα+κάτι@…`. Το email φτάνει στο ίδιο γραμματοκιβώτιο, αλλά για
την εφαρμογή είναι νέος λογαριασμός (3/12: `…+prod1@gmail.com`, `ergolavtest+prod1@outlook.com`).

| Πάροχος | Εγγραφή: εισερχόμενα | Reset: εισερχόμενα | SPF | DKIM | DMARC | Χρόνος (″) | Ημερομηνία |
|---|---|---|---|---|---|---|---|
| Gmail | ✓ Κύρια | ✓ Κύρια | PASS | PASS (`mail.ergolav.app`) | PASS (p=none) | 7–10 | 3/12 17:49 UTC |
| Outlook | ✓ Εισερχόμενα (SCL 1, `dest:I`) | ✓ Εισερχόμενα | pass | pass (`mail.ergolav.app`) | pass, compauth pass | 7–10 | 3/12 17:50 UTC |

**Αν πάει στα spam:** «Δεν είναι ανεπιθύμητο» και έλεγχος των headers. Αν κάποιο από τα τρία δεν είναι PASS, το πρόβλημα
είναι στο DNS (βήμα 1). Αν είναι και τα τρία PASS, φταίει η φήμη του νέου domain, που χτίζεται τις πρώτες μέρες με λίγο και
κανονικό όγκο. Το `docs/launch.md` (Email) γίνεται ✓ **μόνο** όταν ο πίνακας του prod είναι συμπληρωμένος χωρίς ✗.
Το ελέγχει το `test/email-templates.test.js`.

## Επιστροφή στο Gmail (≈ 3′)

Αν τα email δεν φτάνουν ή το Resend έχει πρόβλημα: Supabase (prod) → **Authentication → Emails → SMTP Settings**:
- Host `smtp.gmail.com`, port `465`
- Username και sender email `myergolav@gmail.com`, sender name `ergolav`
- Password: ο **κωδικός εφαρμογής** του Gmail (Bitwarden). Αν δεν υπάρχει, νέος από το
  https://myaccount.google.com/apppasswords
- **Save**, και μετά Rate Limits → «Rate limit for sending emails» ξανά στο **30**.

Τα templates μένουν ίδια: δουλεύουν και με το Gmail. Ο κωδικός εφαρμογής του Gmail **δεν ανακαλείται** για 2 εβδομάδες
μετά την αλλαγή, ώστε η επιστροφή να είναι έτοιμη.

## Αν το domain δεν είναι έτοιμο

Το `ergolav.app` υπάρχει και είναι στο Cloudflare (2/12: name servers `braden`/`rachel.ns.cloudflare.com`). Μένει μόνο να
μπουν οι εγγραφές και να γίνει η επαλήθευση. Μέχρι τότε **μένουμε στο Gmail SMTP όπως είναι**, χωρίς καμία αλλαγή στη
Supabase. **Όχι** το `onboarding@resend.dev` του Resend: στέλνει μόνο στο email του κατόχου του λογαριασμού, όχι σε χρήστες.

Κίνδυνος όσο μένουμε στο Gmail: 30 email την ώρα (μια ώρα με πολλές εγγραφές κόβει κωδικούς), περίπου 500 τη μέρα, και η
Google μπορεί να μπλοκάρει προσωρινά τον λογαριασμό για «ασυνήθιστη δραστηριότητα». Τότε σταματούν **όλα** τα email μέχρι να
ξεμπλοκαριστεί. Η σύνδεση με Google δεν επηρεάζεται.
