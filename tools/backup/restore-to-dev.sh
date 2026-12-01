#!/usr/bin/env bash
# Επαναφορά αντιγράφου (tools/backup/backup.sh) ΜΟΝΟ στο dev (ergolav-dev, xykffuqjeruljtwpbrdf), με χρονομέτρηση.
# Σβήνει τα δεδομένα του dev (public, χρήστες, storage μεταδεδομένα) και φορτώνει το αντίγραφο σε ΜΙΑ συναλλαγή:
# αν κάτι αποτύχει, το dev μένει όπως ήταν. Μετά συγκρίνει τις γραμμές ανά πίνακα με το .counts του αντιγράφου.
# Χρήση: bash tools/backup/restore-to-dev.sh <αρχείο .sql.gz.enc>
set -euo pipefail
DEV_REF=xykffuqjeruljtwpbrdf; PROD_REF=myyecdraxrkkwojppglb
file="${1:?δώσε το αρχείο .sql.gz.enc}"; [ -f "$file" ] && [ -f "$file.counts" ] || { echo "Λείπει το $file ή το $file.counts"; exit 1; }
command -v psql >/dev/null || { echo "Λείπει το psql (brew install libpq)"; exit 1; }
read -r -s -p "Connection string του DEV (Session pooler): " DB; echo
grep -q "$PROD_REF" <<<"$DB" && { echo "ΑΡΝΗΣΗ: αυτή είναι η ΠΑΡΑΓΩΓΗ. Η επαναφορά γίνεται μόνο στο dev."; exit 1; }
grep -q "$DEV_REF" <<<"$DB" || { echo "ΑΡΝΗΣΗ: η διεύθυνση δεν είναι του ergolav-dev ($DEV_REF)."; exit 1; }
read -r -p "Θα σβηστούν τα δεδομένα του ergolav-dev. Γράψε ergolav-dev για να συνεχίσεις: " ok; [ "$ok" = ergolav-dev ] || exit 1
read -r -s -p "Κωδικός κρυπτογράφησης του αντιγράφου: " PASS; echo
t0=$(date +%s); echo "$(date +%H:%M:%S) έναρξη επαναφοράς"
sql=$(mktemp); trap 'rm -f "$sql"' EXIT
PASS="$PASS" openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:PASS -in "$file" | gunzip > "$sql"
t1=$(date +%s); echo "$(date +%H:%M:%S) αποκρυπτογράφηση: $((t1 - t0))″"
publics=$(psql "$DB" -X -q -t -A -c "select coalesce(string_agg(format('%I.%I', schemaname, tablename), ', '), '') from pg_tables where schemaname = 'public'")
psql "$DB" -X -q -v ON_ERROR_STOP=1 --single-transaction \
  -c "set session_replication_role = replica" \
  ${publics:+-c "truncate $publics cascade"} \
  -c "delete from storage.objects" -c "delete from auth.identities" -c "delete from auth.users" -c "delete from storage.buckets" \
  -f "$sql"
t2=$(date +%s); echo "$(date +%H:%M:%S) φόρτωση: $((t2 - t1))″"
# Έλεγχος: ίδιες γραμμές ανά πίνακα με την παραγωγή τη στιγμή του αντιγράφου.
bad=0
while read -r t n; do
  m=$(psql "$DB" -X -q -t -A -c "select count(*) from $t" 2>/dev/null || echo "?")
  if [ "$m" = "$n" ]; then echo "  ✓ $t $n"; else echo "  ✗ $t: αντίγραφο $n, dev $m"; bad=1; fi
done < "$file.counts"
t3=$(date +%s)
echo "$(date +%H:%M:%S) ΣΥΝΟΛΟ: $((t3 - t0))″ $( [ $bad = 0 ] && echo '— όλοι οι πίνακες ίδιοι ✓' || echo '— ΔΙΑΦΟΡΕΣ ✗')"
echo "Μετά την άσκηση: τα δεδομένα της παραγωγής είναι στο dev. Σβήσ' τα (docs/backup.md, «Μετά την άσκηση»)."
exit $bad
