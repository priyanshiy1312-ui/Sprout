# 🌱 Sprout: An Adaptive Study Planner

Built for the **HyperBloom October: UI/UX & Web Design Hackathon**.

Sprout is a browser-based study planner that adapts your daily study plan to your energy level: Low, Okay, or Great. It helps students manage tasks, plan their week, build consistent study habits, and make progress without unnecessary pressure.

## Screenshots

| Energy Check-in | Today Dashboard | Insights |
|---|---|---|
| ![Check-in](sprout/docs/checkin.png) | ![Today](sprout/docs/today.png) | ![Insights](sprout/docs/insights.png) |

| Design Notes | Accessibility Panel |
|---|---|
| ![Design notes](sprout/docs/design-notes.png) | ![Accessibility](sprout/docs/accessibility.png) |

## Features

### Study planning and task management
- Create, edit, delete, reorder, and complete study tasks.
- Add multiple tasks at once using newline-separated input.
- Organize tasks by subject, priority, and optional deadlines.
- Track progress and maintain a record of completed tasks.

### Energy-based daily planning
- Check in with your daily energy level: Low, Okay, or Great.
- Get a task list adapted to your energy level.
- Task ordering considers urgency, priority, deadlines, and energy fit.
- Receive personalized next-task recommendations based on your activity.

### Weekly planning and recurring tasks
- Generate a weekly study plan based on available study time and subject priorities.
- Move, pin, reorder, and regenerate planned tasks.
- Create recurring tasks for daily, weekly, weekday, or custom-day schedules.
- Track recurring task completion without accumulating missed occurrences.

### Focus and productivity
- Use a customizable focus timer and break timer.
- Pause and resume sessions.
- Configure focus duration, break duration, and long-break intervals.
- Set break reminders based on tracked focus time.
- Review focus-session history.

### Progress and insights
- View study activity and energy history.
- Track task completion and progress.
- Unlock achievements through study activity.
- Watch your plant grow as you complete tasks.

### Personalization and accessibility
- Customize subject colors and study preferences.
- Adjust text size, spacing, contrast, and motion settings.
- Choose light, dark, or automatic themes.
- Use keyboard-accessible controls and screen-reader announcements.

### Optional AI-assisted planning
- Generate a suggested study plan using goals, available hours, energy, priorities, and deadlines.
- Review and edit the generated plan before adding tasks.
- A local planner is used by default. An external AI endpoint can be configured using `VITE_AI_PLANNER_ENDPOINT`.

## Tech Stack

- **Frontend:** HTML, CSS, JavaScript
- **Build tool:** Vite
- **Testing:** Vitest
- **Storage:** Browser localStorage
- **PWA:** Web App Manifest and service worker

Sprout does not require a backend for its core functionality. Study data is stored locally in the browser and is not automatically synchronized across devices.

## Getting Started

### Prerequisites

- Node.js (Node 20 is used in the project's CI workflow).
- npm.

### Installation

Clone the repository and enter the application directory:

```bash
git clone https://github.com/priyanshiy1312-ui/Sprout.git
cd Sprout/sprout
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the local URL printed in your terminal, usually:

```text
http://localhost:5173
```

## Available Scripts

Run these commands from the `sprout/` directory.

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite development server. |
| `npm run build` | Build the production application into `dist/`. |
| `npm run preview` | Preview the production build locally. |
| `npm test` | Run the test suite once. |
| `npm run test:watch` | Run tests in watch mode. |
| `npm run verify:pwa` | Verify the production PWA build. |

To test the production build:

```bash
npm run build
npm run preview
```

## Project Structure

```text
Sprout/
├── .github/
│   └── workflows/
│       └── ci.yml
├── README.md
├── LICENSE
└── sprout/
    ├── index.html
    ├── package.json
    ├── vite.config.js
    ├── vitest.config.js
    ├── public/
    │   └── manifest.webmanifest
    ├── src/
    │   ├── main.js
    │   ├── style.css
    │   ├── storage.js
    │   ├── planner.js
    │   ├── prioritization.js
    │   ├── recurrence.js
    │   ├── weekly-planner.js
    │   ├── weekly-view.js
    │   ├── focus-timer.js
    │   ├── break-reminder.js
    │   ├── recommendations.js
    │   ├── achievements.js
    │   ├── ai-planner.js
    │   └── pwa.js
    ├── scripts/
    │   └── verify-pwa.mjs
    ├── tests/
    └── docs/
```

## Architecture and Data Storage

Sprout uses a modular JavaScript structure:

- `main.js` manages application state, navigation, event handling, and rendering.
- `planner.js` and `prioritization.js` contain task-planning and ordering logic.
- `weekly-planner.js` and `weekly-view.js` handle weekly planning.
- `recurrence.js` manages recurring tasks.
- `focus-timer.js` and `break-reminder.js` handle focus sessions and reminders.
- `recommendations.js` and `achievements.js` provide productivity suggestions and achievements.
- `ai-planner.js` handles optional AI-assisted planning.
- `storage.js` manages browser-based persistence.
- `pwa.js` handles progressive web app functionality.

The application stores its data in browser localStorage. Clearing browser data may remove locally stored study information.

## Progressive Web App

Sprout supports installation as a Progressive Web App on compatible browsers.

Its production service worker can cache the static application shell for offline access. Core study data remains stored locally in the browser.

## Contributing

Contributions and improvements are welcome!

A suggested contribution workflow:

1. Fork the repository.
2. Clone your fork.
3. Create a branch for your changes.
4. Enter the `sprout/` directory and install dependencies.
5. Run the tests and build checks.
6. Commit and push your changes.
7. Open a pull request against the original repository.

Before submitting changes, you can run:

```bash
npm test
npm run build
npm run verify:pwa
```

## License

See the [LICENSE](LICENSE) file for license information.