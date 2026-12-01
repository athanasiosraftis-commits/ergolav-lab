# Templates των email του Auth (Supabase)

Το κείμενο των email που στέλνει η Supabase (εγγραφή, νέος κωδικός, αλλαγή email, ειδοποιήσεις ασφαλείας). Η πηγή είναι
**αυτός ο φάκελος**. Η Supabase δεν τα διαβάζει από το repo: τα επικολλάς στο dashboard, **πρώτα στο dev και μετά στο prod**,
όποτε αλλάζουν. Έλεγχος: `test/email-templates.test.js`.

| Αρχείο | Supabase → Authentication → Emails | Θέμα (Subject) |
|---|---|---|
| `confirmation.html` | Templates → **Confirm signup** | από το `subjects.json` |
| `recovery.html` | Templates → **Reset password** | » |
| `email_change.html` | Templates → **Change email address** | » |
| `password_changed_notification.html` | Security notifications → **Password changed** (ενεργό) | » |
| `email_changed_notification.html` | Security notifications → **Email address changed** (ενεργό) | » |

Για κάθε γραμμή: άνοιγμα του template → **Subject** από το `subjects.json` → **Source**: όλο το περιεχόμενο του αρχείου → **Save**.

Κανόνες (τους ελέγχει το test):
- **Κωδικός 6 ψηφίων (`{{ .Token }}`), κανένα link.** Στο iPhone ένα link ανοίγει στο Safari και όχι στην εφαρμογή της αρχικής
  οθόνης (`docs/AUTH_SETUP.md`, βήμα 5). Επίσης, ένα email χωρίς link είναι πολύ πιο δύσκολο να μοιάζει με phishing.
- Ελληνικά, απλό HTML, χωρίς εικόνες, χωρίς κεφαλαία σε ολόκληρες λέξεις, χωρίς «!» και χωρίς λέξεις που πιάνουν τα φίλτρα
  spam (δωρεάν, επείγον, κέρδισε, προσφορά, κλικ εδώ κ.λπ.).
- Μεταβλητές μόνο αυτές της Supabase: `{{ .Token }}`, `{{ .Email }}`, `{{ .NewEmail }}`, `{{ .OldEmail }}`.
- Η λήξη (10 λεπτά) ίδια με το `OTP_TTL_S` του `src/account.js` και το «Email OTP Expiration: 600» της Supabase.
