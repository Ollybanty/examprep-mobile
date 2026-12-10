# ExamPrep NG

A web and mobile app for Nigerian students preparing for JAMB and WAEC exams.

## Tech Stack

- **Frontend (Web):** React + Vite + Tailwind CSS
- **Mobile:** React Native (Expo SDK 58)
- **Backend:** Node.js + Express
- **Database:** MongoDB
- **Auth:** JWT in Expo SecureStore (mobile), email OTP verification on registration

## Project Structure

```
examprep-ng/
├── backend/          # Node.js + Express API (/api/v1)
│   └── src/
│       ├── controllers/
│       ├── models/
│       ├── routes/
│       ├── services/
│       └── server.js
├── frontend/         # React + Vite + Tailwind
├── mobile/           # Expo SDK 58 app (student, teacher and admin flows)
│   ├── screens/
│   └── services/     # API, server usage limits, focus mode, notifications
├── product-design-report.html
└── README.md
```

## Getting Started

Prerequisites: Node.js 18+, MongoDB on port 27017.

### Backend

```bash
cd backend
npm install
npm start
```

Live health check: `GET https://examprep-ng-api.onrender.com/api/v1/health`

The mobile app points at Render by default. To override it for local development, set `EXPO_PUBLIC_API_URL` before starting Expo.

If MongoDB stops on this sandbox (FTDC write failures when disk is tight), restart it with diagnostic capture disabled:

```bash
/data/mongodb/bin/mongod --dbpath /data/mongodb/data --port 27017 --fork \
  --logpath /data/mongodb/logs/mongod.log \
  --setParameter diagnosticDataCollectionEnabled=false
```

Seed dev questions if the database is fresh:

```bash
npm run seed:dev-questions
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

### Mobile (Expo Go)

```bash
cd mobile
npm install
npx expo start --tunnel ngrok --port 8081
```

Scan the QR code in Expo Go. The app talks to the URL in `mobile/services/api.js`.
A signed Expo tunnel needs an Expo login, so use the ngrok tunnel for local testing.
Navigation uses React Navigation 7 (v6's stack card reads the `InteractionManager` API removed in React Native 0.88); `react-native-worklets@0.13.0` is required by Reanimated 4.

Students who verified their email but did not finish the exam/subject setup are routed back to that form on their next login (`onboarding_complete: false` on auth responses). The dev account `incomplete@test.local` / `Password123!` is left in that state for testing.

## API Endpoints

All routes are prefixed with `/api/v1`.

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/register` | Register (email OTP required) |
| POST | `/auth/verify-otp` | Verify email code |
| POST | `/auth/login` | Login, returns token + user |
| GET | `/users/me` | Current user with exam and subjects |
| PATCH | `/users/me/onboarding` | Save exam + selected subjects |
| GET | `/exams` | Active exams |
| GET | `/subjects?exam=:id` | Subjects for an exam |
| GET | `/topics?subject=:id` | Topics for a subject |
| POST | `/sessions` | Start practice or CBT (optional `assignment_id`) |
| PATCH | `/sessions/:id/answer` | Save answer / flag (CBT) |
| POST | `/sessions/:id/submit` | Submit and get result |
| GET | `/sessions/:id/review` | Answer review with explanations |
| GET | `/sessions/history` | Session history |
| GET | `/analytics/mastery` | Topic mastery + recommended topics |
| POST | `/classes` | Create class (approved teacher) |
| POST | `/classes/join` | Join class by code (student) |
| GET | `/classes` | My classes |
| POST | `/classes/:id/assignments` | Create assignment (teacher) |
| GET | `/classes/:id/assignments` | Assignments + completion |
| GET | `/classes/:id/results` | Class results (teacher) |

Responses are wrapped as `{ message?, data: {...} }`.

## Features

- **Practice Mode:** untimed questions with instant feedback and explanations
- **CBT Mock:** server-timed mock with countdown, flag/review, auto-submit, results and answer review
- **Server usage limits:** free-plan quotas are read from the API (`GET /users/me/usage`); Pro accounts (`plan_tier: pro`) are unlimited. Logout revokes the token on the server, and the app warns before idle logout
- **Focus Mode:** contacts allow-list (Phone/WhatsApp/Telegram sources), priority apps, and native Android Do Not Disturb priority mode; the enabled flag syncs to the account so it follows you across devices
- **Analytics:** weak/developing/strong topic mastery with recommendations
- **Teacher classes:** join by code, assignments (exam/subject/topic/deadline), class results with top performer and CSV export
- **Admin:** user management (Free/Pro plans, activation), teacher approvals and admin invites, question bank (create/edit, AI explanation drafts, CSV bulk import, review/publish flow), error-report queue, payments overview and analytics
- **Daily reminders:** local notification at a chosen time

## Development

Branches: `main` (stable), `dev` (integration). Work lands via pull requests into `dev`.

```bash
cd examprep-ng/mobile
npm ci
npm test            # unit tests (auth gate, plan helpers)
npx expo export --platform web   # smoke-build the app for web
```

GitHub Actions runs the same tests and web export on every push and pull request.

## Scoring

- 1 point per correct answer, 0 for wrong/skipped
- Weak topics: last 30 attempts, weighted by recency
- Below 60% = Weak, 60-79% = Developing, 80%+ = Strong

Note: `GET /questions` intentionally does not expose answers. Offline packs use bundled answer-inclusive study questions and are device-only study records, never submitted as server sessions.

Cloud push tokens require `extra.eas.projectId` (run `eas init` when an Expo account is available). Expo Go builds without that project show local assignment alerts when a class is opened, and daily reminders use SDK 58 typed triggers.

## Updating the Android app

The APK gets code changes over the air with EAS Update, so most changes don't need a new APK.

1. Push your changes as usual.
2. Run `npm run update:preview -- --message "what changed"`.
3. Phones download it in the background and use it the next time the app is opened.

A new APK (`npx eas-cli build -p android --profile preview`) is still needed when native code changes: a new package with native code, a new permission, changes in `android/`, or an Expo SDK upgrade. When that happens, bump `android.runtimeVersion` in `app.json` (and `expo_runtime_version` in `android/app/src/main/res/values/strings.xml`) first, so the old APKs don't get an update they can't run.
