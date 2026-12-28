# Budget math lives only in a shared core package

There are two separate apps: the Expo phone app, and a Vite + React web app with extra views and analysis. The web app is not a react-native-web build of the phone app. Both are in one repo as npm workspaces. The budget, dates, rewards and savings functions, along with the `BudgetData` shape, live in one shared package that both apps import, so the phone and the computer can never show different numbers for the same data. The apps share no UI code. "Very similar" means the same numbers from the core package and the same words from `GLOSSARY.md`.

## Consequences

- The core package must stay plain TypeScript, with no React Native or DOM imports, and it remains the only place budget math is tested.
- A change to the data shape is a change to the core package, and both apps must be updated in step.

## Update, 2026-12-27

The web app was dropped, so `packages/core` has only one consumer. It stays as a separate workspace package anyway: the boundary keeps budget math free of React Native (enforced by `purity.test.ts`), so Vitest runs it without mocks, and a second app could still be added without moving code again.
