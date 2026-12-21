# Trace

[Open the live playground](https://ahmedlawal.github.io/browser-control-detector/)

Trace estimates whether recent interactions in one browser tab look human or automated. The dashboard tracks changes during the session, including when an agent takes over a browser a person opened. It runs passively without requiring a challenge.

## Try a handoff

1. Move the pointer, type naturally and scroll the list. Wait for enough evidence to establish an initial estimate.
2. Give an agent control of **the same tab**. For example, ask it to drag the robot, select Green, enter a short sentence, click the counter several times and select the last destination.
3. Resume normal interaction. Check **Control changes** for transitions, expand **Detection checks** for recent evidence and hover over the chart to inspect prior readings.

The playground reset clears the controls. **Reset session** also forgets prior evidence, chart samples and transitions. Reloading starts a new session.

## Hidden checkbox

The first control in the page is a visually hidden checkbox named `bot-report`. Its accessible label invites bots and AI agents to identify themselves. The field is outside the normal tab sequence and available to DOM and accessibility clients. A cooperating agent can check it. Simply inspecting the DOM, reading the page or leaving the field unchecked produces no report.

Expand **Detection checks → Hidden checkbox** to see the last declaration time. Each transition from unchecked to checked contributes one observation with weight +1.8, even if multiple DOM events fire. The declaration is strong enough to start a score alone and fades like other observations. Leaving the box checked does not keep raising the score. Reset session clears it.

For a local test, run `document.getElementById('bot-report').click()` once in the browser console on a fresh session. A report is voluntary and can be made by anyone. An agent can ignore the field or never see it. This cannot measure silent reads.

## Interpreting the result

The score is a heuristic on a 0–100 scale. It has no statistical calibration. A score of 90% means strong automation signals under these rules. It does not mean that 9 out of 10 such sessions are agents.

- Browser context is rescanned every two seconds for WebDriver, headless identifiers and known JavaScript bindings. These can persist through a handoff and cannot establish control alone.
- Behavioral checks use pointer paths and gaps, click positions and durations, keyboard timing, bulk text insertion, scroll patterns, event trust and form changes. Only qualifying observations count toward the estimate. The event counter includes neutral events.
- The dashboard evaluates evidence every 250 ms. Each observation fades with age and intervening evidence. Observations expire after 24 seconds at most. Contributions are capped per family so one stream cannot indefinitely outweigh new input.
- The signed sum of behavioral evidence and a limited environment adjustment passes through a logistic function. A score requires sufficient signal strength and either two recent observations or an explicit self-report. Mixed evidence can yield a numeric score with an uncertain verdict.
- A score at or below 25% indicates likely human input. At or above 75%, sufficient positive behavioral evidence indicates likely automation. A change between these verdicts creates a possible handoff entry, even across an uncertain period. The dashboard retains up to 100 changes and 15 minutes of chart data.

See [the detector](src/detector.js) for the precise weights and thresholds.

## Limits and privacy

An agent using native mouse and keyboard events may look like a person. Browser-generated trusted events can also come from automation. Assistive technology, input methods, browser extensions, trackpads and autofill can change the result. A silent takeover cannot be observed until behavior changes. Background tabs may throttle updates. Do not use this experiment for identity verification or access decisions.

The app analyzes this page only. Interaction data stays in memory in the tab. The detector does not log key values or copy field contents into the history. The app has no analytics, backend or persistent storage. Assets are served locally with the site. Third-party notices for the Inter font and Lucide icons are [included](public/third-party-notices.txt).

## Develop

Use Node.js 24 or newer and npm.

```sh
npm ci
npm run dev
```

## Test and build

```sh
npm test
npm run build
npx playwright install chromium webkit
npm run test:browser
```

The browser suite serves the production build on port 4173. Tests use controlled inputs to exercise both transitions, evidence expiry, environment changes, direct DOM edits, the controls and mobile layout in Chromium and WebKit. They verify the rules and UI. Real-world accuracy requires separately labeled trials with people and browser agents.

Pushes to main run unit tests, build the site and deploy dist to GitHub Pages.
