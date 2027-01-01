#!/bin/bash
# Du klientai TUO PAČIU METU bando užsakyti vienintelį laisvą staliuką (restoranas D, 19:00). Tikimasi: pavyksta lygiai vienam.
DB=${1:-st}
S=$(su postgres -c "psql -X -At -d $DB -c \"select ((now() at time zone 'Europe/Vilnius')::date + 3 + time '19:00') at time zone 'Europe/Vilnius'\"")
one() { su postgres -c "psql -X -At -d $DB" <<SQL 2>&1 | grep -E "^OK|ERROR" | head -1
select set_config('request.jwt.claim.sub','$1',false) is null;
set role authenticated;
select 'OK '||reservation_id from hold_reservation('10000000-0000-0000-0000-00000000000d','$S'::timestamptz,2);
SQL
}
for i in 1 2 3; do
  su postgres -c "psql -X -q -d $DB -c \"update reservations set status='cancelled' where restaurant_id='10000000-0000-0000-0000-00000000000d' and during @> '$S'::timestamptz\""
  one 00000000-0000-0000-0000-0000000000c2 > /tmp/r1 & one 00000000-0000-0000-0000-0000000000c3 > /tmp/r2 & wait
  ok=$(cat /tmp/r1 /tmp/r2 | grep -c '^OK'); echo "Bandymas $i: sėkmingi $ok iš 2 | $(cat /tmp/r1 | cut -c1-40) | $(cat /tmp/r2 | cut -c1-40)"
  [ "$ok" = 1 ] || { echo "FAIL: turėjo pavykti lygiai vienam"; exit 1; }
done
echo "PASS: vienu metu užsakant vienintelį staliuką, jį gauna tik vienas klientas"
