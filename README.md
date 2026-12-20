# Policy Assessment – Node.js / MongoDB Atlas

Node.js (JavaScript) backend for the technical assessment.

**Task 1** – upload CSV/XLSX into MongoDB using worker threads, search policies by username, aggregate policies per user.
**Task 2** – real-time CPU monitor that restarts the server at 70% CPU, and an API that inserts a message into the DB at a given day and time.

## Tech stack
Node.js 18+, Express, Mongoose (MongoDB Atlas), `worker_threads`, multer, csv-parse + SheetJS (xlsx), luxon, node-schedule.

## Setup
```bash
npm install
cp .env.example .env        # Windows: copy .env.example .env
# put your Atlas connection string in MONGO_URI
npm start                   # or: npm run dev (nodemon)
```
In MongoDB Atlas, allow your IP under **Network Access** and use a database user with read/write access.

> Always start with `npm start` / `npm run dev`. Both run `src/supervisor.js`, which restarts the server when the CPU monitor asks for it. Running `node src/server.js` directly works, but the server will stop instead of restarting.

## Project structure
```
src/
  config/        db connection, constants
  models/        Agent, User, UserAccount, LOB, Carrier, Policy, Message, ScheduledMessage
  routes/        upload, policies, cpu, messages
  controllers/   request handling
  services/      uploadService (starts the worker), cpuMonitor, messageScheduler
  workers/       uploadWorker.js (parses file + writes to DB inside a worker thread)
  utils/         parseFile.js, scheduleTime.js
  supervisor.js  restarts server.js on exit code 75
  server.js
```

## Collections
| Collection | Fields |
|---|---|
| `agents` | agentName |
| `users` | firstName, dob, address, phone, state, zip, email, gender, userType |
| `useraccounts` | accountName, userId |
| `lobs` | categoryName (policy category) |
| `carriers` | companyName |
| `policies` | policyNumber, policyStartDate, policyEndDate, policyCategory (→ lobs), company (→ carriers), userId (→ users), agentId (→ agents) |
| `messages` | message, scheduledFor, scheduleId (Task 2.2 output) |
| `scheduledmessages` | message, day, time, timezone, runAt, status (Task 2.2 schedule requests) |

## API

### Task 1
**Upload** – `POST /api/upload`  (form-data, key `file`, type File; `.csv` / `.xlsx` / `.xls`)
Parsing and DB writes run in a worker thread, so the Express event loop is never blocked. Records get deterministic ids (hash of their natural key, e.g. policy number), so uploading the same file again updates records instead of creating duplicates. Returns per-collection counts (`upserted` / `modified`).

**Search** – `GET /api/policies/search?username=lura[&limit=20]`
Case-insensitive partial match on the user's name; returns each matching user with their policies (category, carrier, agent).

**Aggregate** – `GET /api/policies/aggregate?page=1&limit=50`
MongoDB aggregation pipeline (`$lookup`, `$group`, `$facet`). One row per user: total policies, earliest start, latest end, categories, carriers, policy list.

### Task 2
**CPU monitor** – starts with the server.
- Samples the Node process CPU (including worker threads, as % of one core) every second. `CPU_MODE=system` measures the whole machine instead.
- At `CPU_THRESHOLD` (70%) or more for `CPU_CONSECUTIVE_SAMPLES` (3) samples in a row, the server shuts down gracefully and exits with code 75; the supervisor starts it again.
- A start-up grace period (`CPU_GRACE_MS`, 10 s) avoids restart loops caused by boot-time CPU.
- `GET /api/cpu` – current usage, restart count, last 60 samples
- `GET /api/cpu/stream` – live updates (Server-Sent Events)
- `POST /api/cpu/stress` `{"seconds": 10, "threads": 1}` – burns CPU in worker threads to demo the restart (disable with `ENABLE_STRESS_TEST=false`)

**Schedule a message** – `POST /api/messages/schedule`
```json
{ "message": "Standup reminder", "day": "Friday", "time": "6:00 PM", "timezone": "Asia/Kolkata" }
```
- `day`: weekday name (`Monday`, `mon`) = next occurrence, or a date `YYYY-MM-DD`
- `time`: `14:30` or `2:30 PM`; `timezone` optional (default `TIMEZONE` env, else server timezone)
- At that moment the message is inserted into `messages`.
- Schedules are stored in `scheduledmessages` and reloaded on startup, so they survive restarts (including the CPU restart). Schedules whose time passed while the server was down run immediately. An atomic status change guarantees a message is inserted only once.
- `GET /api/messages/scheduled` – schedule requests and status; `GET /api/messages` – inserted messages

## Design notes / assumptions
- Each CSV row is treated as its own user (every `firstname` in the sample is unique); the user key is name + email + DOB.
- `zip` is stored as a string (values like `27101-3843`); blank `gender` is stored as `null`.
- Models are registered once in `src/models/index.js` so `populate()` works in any process.
- "Day" in Task 2.2 supports both weekday names and calendar dates; weekdays are one-time (next occurrence), not recurring.

## Testing
Import `postman_collection.json` into Postman (variable `baseUrl` = `http://localhost:3000`) and run the requests in order: upload → search → aggregate → cpu → schedule.
To see the CPU restart: call `POST /api/cpu/stress` with `{"seconds": 15}` after the 10 s grace period and watch the terminal for the restart.
