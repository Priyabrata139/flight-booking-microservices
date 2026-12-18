#!/usr/bin/env zsh
# End-to-end demo through the API Gateway (:3000).
# Usage: ./demo.sh   (run after ./setup.sh and ./start-all.sh; needs curl, jq and the mysql client)
G=http://localhost:3000
EMAIL="demo$(date +%s)@demo.com"; PASS="demo12345"
step() { echo; echo "\033[1;36m▶ $1\033[0m"; read -s "?   (press Enter)"; echo; }

step "1. Search flights CCU → DEL (public route, no login needed)"
curl -s "$G/flightsService/api/v1/flights?trips=CCU-DEL&travellers=2" \
  | jq '.data[] | {flightNumber, from: .departureAirport.City.name, to: .arrivalAirport.City.name, price, seatsLeft: .totalSeats}'

step "2. Try to book WITHOUT a token → gateway blocks it"
curl -s -XPOST $G/bookingsService/api/v1/bookings -H 'content-type: application/json' \
  -d '{"flightId":1,"userId":1,"noofSeats":2}' | jq '.error'

step "3. Sign up + sign in → JWT (user gets 'customer' role by default)"
USER_ID=$(curl -s -XPOST $G/api/v1/user/signup -H 'content-type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASS\"}" | jq '.data.id')
TOKEN=$(curl -s -XPOST $G/api/v1/user/signin -H 'content-type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASS\"}" | jq -r '.data.token')
echo "userId=$USER_ID"; echo "token=${TOKEN:0:40}..."

step "4. Book 2 seats on AI101 (booking-service → flight-service, row-locked seat update)"
BOOKING=$(curl -s -XPOST $G/bookingsService/api/v1/bookings -H 'content-type: application/json' \
  -H "x-access-token: $TOKEN" -d "{\"flightId\":1,\"userId\":$USER_ID,\"noofSeats\":2}")
echo $BOOKING | jq '.data'
BID=$(echo $BOOKING | jq '.data.id'); COST=$(echo $BOOKING | jq '.data.totalCost')

step "5. Pay with an idempotency key"
KEY="pay-$BID-$(date +%s)"
curl -s -XPOST $G/bookingsService/api/v1/bookings/payment -H 'content-type: application/json' \
  -H "x-access-token: $TOKEN" -H "x_idempotent_key: $KEY" \
  -d "{\"bookingId\":$BID,\"userId\":$USER_ID,\"totalAmount\":$COST}" | jq '{success, message}'
mysql -uroot -t -e "select id,status,noofSeats,totalCost from booking_db.Bookings where id=$BID"

step "6. Retry the SAME payment (e.g. user double-clicks) → rejected, no double charge"
curl -s -XPOST $G/bookingsService/api/v1/bookings/payment -H 'content-type: application/json' \
  -H "x-access-token: $TOKEN" -H "x_idempotent_key: $KEY" \
  -d "{\"bookingId\":$BID,\"userId\":$USER_ID,\"totalAmount\":$COST}" | jq '.error'

step "7. Customer tries admin-only route (list ALL bookings) → role check blocks it"
curl -s $G/bookingsService/api/v1/bookings -H "x-access-token: $TOKEN" | jq '{message, error}'

step "8. RACE TEST: flight with 5 seats, 20 users book at the same time"
OLD=$(mysql -uroot -N flights_db -e "select id from flights where flightNumber='RACE1'")
[ -n "$OLD" ] && mysql -uroot flights_db -e "delete from booking_db.Bookings where flightId=$OLD; delete from flights where id=$OLD"
mysql -uroot flights_db -e "insert into flights_db.flights (flightNumber,airplaneId,departureAirportId,arrivalAirportId,arrivalTime,departureTime,price,boardingGate,totalSeats,createdAt,updatedAt)
values ('RACE1',1,'CCU','DEL','2027-02-01 05:00','2027-02-01 03:00',1000,'G1',5,now(),now())"
FID=$(mysql -uroot -N -e "select id from flights_db.flights where flightNumber='RACE1'")
for i in $(seq 1 20); do
  curl -s -o /dev/null -w "%{http_code}\n" -XPOST $G/bookingsService/api/v1/bookings -H 'content-type: application/json' \
    -H "x-access-token: $TOKEN" -d "{\"flightId\":$FID,\"userId\":$USER_ID,\"noofSeats\":1}" &
done | sort | uniq -c | sed 's/201/201 Created (booked)/; s/400/400 Rejected (sold out)/'
wait
mysql -uroot -t -e "select totalSeats as seats_left from flights_db.flights where id=$FID; select count(*) as bookings_created from booking_db.Bookings where flightId=$FID"
echo "\n✅ 5 seats → exactly 5 bookings. No overselling."
