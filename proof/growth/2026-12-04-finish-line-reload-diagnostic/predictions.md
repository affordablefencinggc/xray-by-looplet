# Current-source development reload diagnostic

On the locally checked-out integration source, a new Chromium profile should reach the Studio hydration marker on first navigation and after two real document reloads. Each observed document must have a new time origin and an appropriate navigation type. An isolated phone and tablet context should each reach the same marker. The device overlays share storage with their desktop host, so the app may instead render its concurrent-workspace notice in the frame. That outcome is recorded separately.

At each deadline the diagnostic samples the DOM hydration marker, document readiness, incomplete script requests and failed script responses. A timeout, browser error or unavailable view remains visible in the run report. The test uses a blank synthetic workspace on loopback. The historical populated-project journey and installed native shutdown require their own runs.
