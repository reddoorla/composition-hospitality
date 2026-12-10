import { defineConfig } from "@playwright/test";
import { readFileSync } from "node:fs";
import base from "@reddoorla/maintenance/configs/playwright-a11y";

// Emulate reduced motion in tests: instant scrollIntoView (no long animated
// smooth-scroll that flakes Playwright's actionability checks under parallel
// load) and view transitions fall back to instant. Pairs with the
// prefers-reduced-motion gate on scroll-behavior in src/app.css.
//
// R1.1 (health-gate): the central `smoke` audit (reddoor-maintenance
// src/audits/smoke.ts) allocates a free port and passes it as
// REDDOOR_SMOKE_PORT so a zombie vite already squatting the default 5173 can't
// silently hijack the run and green a stale build. When it's set, bind vite to
// exactly that port with --strictPort (forwarded through `npm run vite:dev` so
// it stays portable across pnpm/npm) and aim Playwright's baseURL + readiness
// probe at it. Unset (local `pnpm test:smoke`) → the shared base's fixed 5173.
const smokePort = process.env.REDDOOR_SMOKE_PORT;
// vite 8.4 refuses a second `vite dev` for one project ("Found another Vite
// dev process ... Pass --bypass-lock"), whatever the port; vite 8.3 rejects
// that flag, so it follows the installed version. Inline rather than imported
// from the shared base, so this file loads with any maintenance version.
// It reads only the site's own node_modules (the base also walks parents).
function viteHasCommandLock(): boolean {
  try {
    const { version } = JSON.parse(readFileSync("node_modules/vite/package.json", "utf8"));
    const [major = 0, minor = 0] = String(version).split(".").map(Number);
    return major > 8 || (major === 8 && minor >= 4);
  } catch {
    return false;
  }
}
const lockBypass = viteHasCommandLock() ? " --bypass-lock" : "";

export default defineConfig({
  ...base,
  use: {
    ...base.use,
    reducedMotion: "reduce",
    ...(smokePort ? { baseURL: `http://localhost:${smokePort}` } : {}),
  },
  ...(smokePort
    ? {
        webServer: {
          command: `npm run vite:dev -- --port ${smokePort} --strictPort${lockBypass}`,
          url: `http://localhost:${smokePort}/dev/a11y-fixtures`,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
      }
    : {}),
});
