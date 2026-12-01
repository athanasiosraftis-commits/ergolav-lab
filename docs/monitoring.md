# Monitoring (στόχος 15)

## 1. Σφάλματα της εφαρμογής: Sentry, χωρίς στοιχεία προσώπων

Το `src/monitor.js` στέλνει στο Sentry τα σφάλματα JavaScript με απλό `fetch`, χωρίς βιβλιοθήκη, **μόνο όταν** υπάρχει
`SENTRY_DSN` στο `src/config.js`. Σήμερα είναι κενό, άρα δεν στέλνεται τίποτα.

**Τι φεύγει:**
- ο τύπος του σφάλματος
- το καθαρισμένο μήνυμα
- τα σημεία του κώδικα (αρχείο:γραμμή, χωρίς query)
- η έκδοση
- έως 10 σφάλματα ανά άνοιγμα

**Τι δεν φεύγει ποτέ:**
- χρήστης, email, IP
- headers, cookies, localStorage
- κείμενο προσφοράς

Το `scrub()` σβήνει από το μήνυμα κείμενα σε εισαγωγικά, ελληνικές λέξεις, ονόματα, email, τηλέφωνα, αριθμούς και
διευθύνσεις. Ότι δεν περνά τίποτα από αυτά το δείχνει το **`test/monitor.test.js`**, με ονόματα, τηλέφωνα και
διευθύνσεις σε ελληνικά και λατινικά.

**Ενεργοποίηση:**
1. sentry.io → λογαριασμός με **EU data region** (Frankfurt) → New Project → Browser JavaScript → «ergolav».
2. Project Settings → **Security & Privacy**: «Data Scrubber» ✓, «Use Default Scrubbers» ✓, «Prevent Storing of IP
   Addresses» ✓. Είναι δεύτερο δίχτυ, πάνω από το δικό μας φίλτρο.
3. Client Keys (DSN) → το DSN (δημόσιο) μου το στέλνεις και ακολουθεί PR:
   - `SENTRY_DSN` στο `src/config.js`
   - το host του, π.χ. `https://o123.ingest.de.sentry.io`, στο `connect-src` του `index.html` και του `_headers`
   - `npm run sw:manifest`

   Το `test/csp.test.js` και το `test/monitor.test.js` αποτυγχάνουν αν λείπει κάτι από αυτά.
4. Alerts → «A new issue is created» → email και στους δύο.
5. Ενημέρωση του Απορρήτου: «τεχνικά σφάλματα, χωρίς στοιχεία σου, στο Sentry (ΕΕ)».

## 2. Uptime κάθε 5′ με ειδοποίηση στο κινητό

Εξωτερική υπηρεσία, ώστε να μην εξαρτάται από εμάς: UptimeRobot ή Better Stack, και τα δύο δωρεάν για 5′.
1. Λογαριασμός (κοινός, με τα στοιχεία στο Bitwarden) → New monitor → **HTTP(s)** →
   `https://ergolav.github.io/ergolav-lab/`, κάθε **5 λεπτά**, keyword «ergolav».
2. Δεύτερος monitor: `https://myyecdraxrkkwojppglb.supabase.co/auth/v1/health`. Αν το ζητά, με header
   `apikey: sb_publishable_…` (δημόσιο). Πιάνει πάγωμα ή πτώση της Supabase.
3. Alert contacts: **εφαρμογή στο κινητό** (push) και email, για Φίλιππο **και** Άγγελο.
4. Δοκιμή: Pause/Resume ή «Test notification» → φτάνει στο κινητό και των δύο.

## 3. Workflow τιμών: κόκκινο όταν αποτυγχάνει, με email

- Το workflow **ήδη** βγαίνει κόκκινο όταν αποτύχει η ενημέρωση (π.χ. το 21000 της 25/11).
- **Email:** ο καθένας στο GitHub → Settings → **Notifications** → **Actions** → ✓ Email, ✓ «Only notify for failed workflows».
  Για scheduled workflows, το GitHub στέλνει σε όποιον άλλαξε τελευταίος το cron του workflow. Αν δεν φτάνει
  σε κάποιον από τους δύο, ο Άγγελος προσθέτει ειδοποίηση μέσα στο workflow. Θέλει αλλαγή στο `.github/workflows/`, που
  κάνει ο ίδιος.
- Ο uptime monitor της §2 **δεν** πιάνει αποτυχίες του workflow, γι' αυτό χρειάζονται και τα email.

> **Έλεγχος:** _— (ημερομηνία: Sentry test event ✓, uptime ειδοποίηση στο κινητό ✓/✓, email αποτυχίας workflow ✓/✓)_
