# Chore tracker

Say what each room needs, then clean against a running clock that records a split for every chore.

The app is plain HTML, CSS and JavaScript. There is no build step, account or server, and data stays in your browser.

## Run it locally

```bash
npm start
```

Open http://localhost:8137. Opening `index.html` directly from disk does not work, because browsers block JavaScript modules there.

Run the tests with `npm test`. There is nothing to install first.

## Deploy with GitHub Pages

1. Push this folder to a GitHub repository, with `index.html` at the top level.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save.

The site appears at `https://<username>.github.io/<repository>/`. On a free GitHub plan the repository must be public.

## Voice commands

Tap **Speak** and allow the microphone. To name a room by voice without saying "new room", tap **Add** with the room box empty. Say "cancel" to back out.

| Screen | Say | Result |
| --- | --- | --- |
| Plan | "kitchen", "go to kitchen", "add room sun room" | Selects the room, adding it if needed |
| Plan | "vacuum the rug, wipe the counters and mop" | Adds three chores to the selected room |
| Plan | "in the bathroom, scrub the tub" | Adds the chore to that room |
| Plan | "new room" | Asks for a name; your next words name the room |
| Plan | "new room sun room, sweep and mop" | Adds the room with its chores |
| Plan | "undo" | Removes the chores or room just added |
| Plan | "start cleaning" | Starts the clock |
| Cleaning | "done", "next" or "split" | Saves the split and moves on |
| Cleaning | "skip", "pause", "resume", "undo" | Does what it says |
| Cleaning | "how long", "what's next" | Answers aloud |
| Cleaning | "finish session" | Ends and saves the session |
| Either | "stop listening" | Turns the microphone off |

Voice needs a browser with speech recognition, such as Chrome, Edge or Safari. Some browsers send the audio to their vendor's speech service. Everywhere else, buttons and typing do the same jobs.

## Files

- `js/parser.js`: turns speech into chores and commands
- `js/session.js`: clock, splits and best times
- `js/speech.js`: microphone and spoken replies
- `js/store.js`: saving to localStorage
- `js/app.js`: screens and actions
