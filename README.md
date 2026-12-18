# Flight Booking — Microservices Backend

A flight search and booking backend made of three Node.js services behind an API gateway, each with its own MySQL database.

It handles the hard parts of booking: two people racing for the last seat, duplicate payment requests, unpaid bookings holding seats, and services that must not trust each other blindly.

```mermaid
flowchart LR
    C[Client] --> G["API Gateway :3000<br/>auth · roles · rate limit"]
    G -- /flightsService --> F["Flights Service :3001<br/>flights · airports · cities · airplanes"]
    G -- /bookingsService --> B["Booking Service :3002<br/>bookings · payments · expiry job"]
    B -- "HTTP + short-lived service JWT<br/>(update seats)" --> F
    G --- GDB[(gateway_db)]
    F --- FDB[(flights_db)]
    B --- BDB[(booking_db)]
```

| Service | Folder | Responsibility |
|---|---|---|
| API Gateway | [`api-gateway/`](api-gateway) | Sign up / sign in (bcrypt + JWT), role-based access (`admin`, `customer`, `flight_company`), rate limiting, proxies requests and forwards the user's id and roles to the services |
| Flights Service | [`flights-service/`](flights-service) | Airplanes, cities, airports, flights; flight search with filters; seat count updates under a row lock |
| Booking Service | [`booking-service/`](booking-service) | Create booking, payment with idempotency key, automatic cancellation of unpaid bookings |

**Stack:** Node.js, Express, MySQL, Sequelize (migrations + seeders), JWT, bcrypt, node-cron, express-rate-limit, http-proxy-middleware.

## What's interesting in the code

### No overselling under concurrent bookings
[`flights-service/src/repositories/flight-repository.js`](flights-service/src/repositories/flight-repository.js)

Seats are updated inside one transaction that first takes a row lock (`SELECT ... FOR UPDATE`) on the flight. Availability is checked again *while holding the lock*, then the seats are decremented. A second request for the same flight waits for the lock and then sees the updated count.

Load test: 20 concurrent bookings on a flight with 5 seats (`./demo.sh`, last step):

| | Bookings created | Seats left |
|---|---|---|
| Lock outside the transaction (earlier version) | 7 | **-2** |
| Lock inside the transaction (current) | 5 | 0 |

Pessimistic locking is used because contention on a popular flight's last seats is high, so optimistic retries would keep failing.

### Payments are idempotent
[`booking-service/src/services/booking-service.js`](booking-service/src/services/booking-service.js)

`POST /bookings/payment` requires an `x_idempotent_key` header. Retrying the same payment (a double click, a client retry after a timeout) is rejected instead of charging twice. The amount and user are verified against the booking.

### Unpaid bookings release their seats
A node-cron job cancels bookings that were not paid in time and gives the seats back to the flight.

### Services don't trust each other by default
Only the booking service can change a flight's seat count. It signs a short-lived JWT with a secret shared with the flights service, and the flights service rejects seat updates without a valid one. User-facing auth (JWT, roles) is enforced once at the gateway, which forwards the user's id and roles to the services.

## Run it locally

**Needs:** Node.js 18+, MySQL 8 running locally (`root` with no password by default; otherwise edit `src/config/config.json` in each service after setup), plus `curl` and `jq` for the demo script.

```bash
./setup.sh       # .env files with random secrets, npm install, create DBs, migrate, seed demo data
./start-all.sh   # starts the 3 services, logs in ./logs
./demo.sh        # step-by-step walkthrough, ends with the concurrency test
./stop-all.sh
```

Demo data: flights between Kolkata (CCU), Delhi (DEL) and Mumbai (BOM), and an admin user `admin.postman@demo.com` / `admin12345`.

### API collection
[`postman/Flight-Booking.postman_collection.json`](postman) has 26 requests with tests, covering auth, search, booking, payment, admin and security cases. Tokens and ids are passed between requests automatically. Import it into Postman or Bruno, or run it from the terminal:

```bash
npx newman run postman/Flight-Booking.postman_collection.json
```

## API overview
All requests go through the gateway at `http://localhost:3000`. Protected routes need the `x-access-token` header.

| Method | Path | Access |
|---|---|---|
| POST | `/api/v1/user/signup`, `/api/v1/user/signin` | public |
| POST | `/api/v1/user/addroles` | admin |
| GET | `/flightsService/api/v1/flights?trips=CCU-DEL&price=5000-6000&travellers=2&tripDate=2027-01-10T00:00:00.000Z&sort=price_ASC` | public |
| GET | `/flightsService/api/v1/flights/:id` | public |
| POST / PATCH | `/flightsService/api/v1/flights`, `/airplanes`, `/airports` | admin, flight_company |
| CRUD | `/flightsService/api/v1/cities` | admin |
| POST | `/bookingsService/api/v1/bookings` | logged in |
| POST | `/bookingsService/api/v1/bookings/payment` (+ `x_idempotent_key` header) | logged in |
| GET | `/bookingsService/api/v1/bookings` | admin, flight_company |

## Known limitations / next steps
- Creating a booking spans two databases; if the booking commit fails after seats were reserved, seats are only returned by the expiry job. A saga with explicit compensation (or an outbox) would make this robust.
- Idempotency keys are kept in memory; they should live in Redis or a unique DB column so they survive restarts and work across instances.
- `userId` is taken from the request body; it should come from the verified token.
- Response objects are shared module-level objects; they should be created per request.
- No automated test suite yet beyond the API collection; Docker Compose for one-command setup.

## Background
I started this project from the project structure taught in Sanket Singh's backend development course. On top of it I built the booking flow, payment idempotency, booking expiry, seat locking, gateway authentication and role-based access, and the service-to-service authorization.

It was originally developed as separate repositories ([Flights_Services](https://github.com/Priyabrata139/Flights_Services), [My_Flight_Booking_Service](https://github.com/Priyabrata139/My_Flight_Booking_Service), [My_Api_Gateway_Flights](https://github.com/Priyabrata139/My_Api_Gateway_Flights)) and merged here with full commit history. A notification service from the course is not included.
