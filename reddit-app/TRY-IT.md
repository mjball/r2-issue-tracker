# Try the app in your own test subreddit

You need a computer with [Node.js 24.18 or newer](https://nodejs.org) and your Reddit account. Nothing here is public, and none of it submits the app for review.

## 1. Put it on Reddit

```
git clone https://github.com/mjball/r2-issue-tracker
cd r2-issue-tracker/reddit-app
npm install
npx devvit login
npx devvit upload
npm run dev
```

`upload` creates the app under your account and a private test subreddit for it. If the name `r2it` is taken, it asks for another; the app's Reddit account gets that name. `npm run dev` prints the subreddit's address. Leave it running, because it also shows the app's log.

## 2. Turn on inviting

Open the test subreddit's Mod Tools, find the installed app, and turn on **Invite authors automatically**.

## 3. Walk through it

| Do this | You should see |
| --- | --- |
| Post "My R2 window fell off its track" with the text "Took delivery in Denver, CO. The window detached." | One comment from the app, listing Window separation, CO and Denver |
| Reply `yes` to that comment | The same comment now says the post is listed |
| Open the subreddit's ⋯ menu, **R2IT: see what is stored** | One line with the link and facts |
| Open the post's ⋯ menu, **Add my post to R2IT** | A filled-in form where you can correct or remove it |
| Delete the post | The app's comment disappears and the stored list is empty |
| Post "My R2 in the mountains" | No comment |

Test builds skip the limit of one invitation per author every 30 days, so you can post as often as you like.

## What only this test can prove

The automated tests use Reddit's own test kit for storage and settings, with stand-ins for posts and comments. Check these on real Reddit:

- The ⋯ menu item and form work for an ordinary member, on the phone app as well as the website.
- Deleting a post reaches the app.
- The app can read its own test posts straight after they are made.

## Later: connect it to the website

1. The moderators agree, and Reddit approves the app. Submitting is `npx devvit publish`.
2. Request access to external endpoints with [Reddit's form](https://docs.google.com/forms/d/e/1FAIpQLScLU2m-IH9xtt4hqFBNy5AlrswY0pvfvoyTiQREbq_9xDQJkQ/viewform).
3. Once approved, add this inside `"server"` in `devvit.json`, and publish again:

   ```json
   "externalEndpoints": { "reports": { "endpoint": "/external/reports", "scopes": ["global"] } }
   ```

4. Create an app token in the app's Developer Settings. Put it in the GitHub secret `REDDIT_FEED_TOKEN`, and the address in `REDDIT_FEED_URL`:
   `https://<app name>-<subreddit id>-external.devvit.net/external/reports`

The app answers with `{"posts": [...]}`, always the full list, so a post missing from it has been removed.

## Changing things

- Name, issue list, states and delivery centers come from `../site/`. After changing them there, run `npm run sync`. If the name changes, also change the menu labels in `devvit.json`.
- Everything the app says is in `src/words.ts`. The rules for reading posts are in `src/rules.ts`.
- `npm test` checks types, runs the tests and builds. `npm run unit -- -u` also rewrites `PREVIEW.md`.
