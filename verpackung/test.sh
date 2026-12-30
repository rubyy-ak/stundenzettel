#!/usr/bin/env bash
# Startet das fertige Programm mit leerer Datenbank, legt ein Konto an und erstellt ein PDF.
set -euo pipefail
PORT=18098
export _JAVA_OPTIONS="-Dstundenzettel.port=$PORT"
export STUNDENZETTEL_DATABASE=jdbc:h2:mem:test STUNDENZETTEL_OPENFILES=false

if [ "$RUNNER_OS" = Windows ]; then
  build/programm/Stundenzettel/Stundenzettel.exe > build/programm.log 2>&1 &
else
  hdiutil attach -nobrowse -readonly -mountpoint build/dmg build/programm/*.dmg
  build/dmg/Stundenzettel.app/Contents/MacOS/Stundenzettel > build/programm.log 2>&1 &
fi
trap 'kill $! || true; cat build/programm.log' EXIT

for _ in $(seq 30); do
  curl -sf -o /dev/null "http://127.0.0.1:$PORT/" && break
  sleep 1
done

COOKIES=build/cookies.txt
rm -f "$COOKIES"
curl -s -o /dev/null -c "$COOKIES" "http://127.0.0.1:$PORT/"
api() {
  curl -sf -b "$COOKIES" -c "$COOKIES" -H 'Content-Type: application/json' \
    -H "X-XSRF-TOKEN: $(awk '$6 == "XSRF-TOKEN" { print $7 }' "$COOKIES")" "$@"
}
api -d '{"email":"test@example.com","password":"nur-ein-test"}' "http://127.0.0.1:$PORT/api/account/register" | grep -q recoveryCode
api -d '{"month":"2026-12","company":{"name":"Test","signature":false},"sheets":[{"employeeId":"a","name":"Test","rows":[]}]}' "http://127.0.0.1:$PORT/api/pdf"
api "http://127.0.0.1:$PORT/api/pdf" | grep -o '"month":"2026-12"'
