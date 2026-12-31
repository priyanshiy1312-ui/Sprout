# 🌱 Sprout: an adaptive study planner

Built for the **HyperBloom October: UI/UX & Web Design Hackathon**.

Sprout asks how your energy is today (Low / Okay / Great) and reshapes the day to match, so low-energy days feel doable instead of guilt-inducing.

## Screenshots
| Check-in | Today | Insights |
|---|---|---|
| ![Check-in](docs/checkin.png) | ![Today](docs/today.png) | ![Insights](docs/insights.png) |

| Design notes | Accessibility panel |
|---|---|
| ![Design notes](docs/design-notes.png) | ![Accessibility](docs/accessibility.png) |

_Add your screenshots to a `docs/` folder with these file names._

## Features
- **Landing page** with an animated sprout, a 3-step "how it works" and accessibility highlights
- **Onboarding** (3 steps, skippable): name, subjects, preferred study time
- **Daily energy check-in** with three large cards
- **Today dashboard** that adapts: Low = 2 tiny 10-min steps and a calm layout; Okay = 4 tasks and a 25-min focus block; Great = full list, stretch goal and streak card
- **Your own tasks**: add many tasks at once (one per line, optional `Subject: task | minutes | tiny first step`), then edit, delete and reorder them; the top 2 / 4 tasks are what Low / Okay days show
- **Real weekly history**: Insights updates from the tasks you complete
- **Growing plant** through 5 stages as tasks are completed, plus leaf confetti on completion
- **Focus mode**: full-screen timer with pause/resume and an "I need a break" button; Esc exits
- **Weekly insights**: energy vs tasks chart with a friendly insight sentence
- **Accessibility panel on every page**: dyslexia-friendly text and spacing, text size, high contrast, reduced motion, calm mode, light/dark/auto theme (all saved)
- **Demo mode**: loads sample tasks and a week of history in one click
- **Design decisions page** for judges
- Empty, loading and storage-error states

## Back up and restore

Open **My tasks > Backup & restore** to download a private JSON copy of your tasks, progress, weekly plan and settings. Keep it somewhere safe before clearing browser data. Running timers are excluded.

Choose a Sprout JSON backup (up to 2 MB) to restore it on this device. Check the counts before confirming. Import replaces your data instead of merging it. Cancel to keep your current data.

**Export task history (CSV)** downloads recorded completions for a spreadsheet. Older activity may be unavailable, and missing titles or dates stay blank. Only JSON can be restored.

## Accessibility
Semantic HTML, skip link, visible focus rings, full keyboard navigation, aria-live announcements for timer and task updates, 44px+ touch targets, never relies on colour alone, respects `prefers-reduced-motion` and `prefers-color-scheme`.

## Run it
Requires Node.js 18+.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # outputs to dist/
npm run preview
```

No Node? Open the built `dist/index.html` through any static server, or deploy the `dist/` folder to Netlify or Vercel.

## Tech
Vite + plain HTML, CSS and JavaScript. No backend; state is stored in `localStorage`. Typography: Lexend (Google Fonts).

## Project structure
```
index.html        page shell
src/main.js       views, routing, state, timer, accessibility
src/style.css     design tokens (light/dark/high-contrast) and styles
public/           favicon
```
