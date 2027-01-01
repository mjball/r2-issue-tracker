# R2IT for Reddit

R2IT lets Rivian R2 owners add their own posts to an unofficial, non-commercial public list of R2 delivery problems. It is not run by Rivian or Reddit.

**Status: prototype.** It has not been reviewed by Reddit, and it does not send anything outside Reddit yet.

## What it does

1. Someone posts about a problem with their R2.
2. The app replies once, asking whether the author wants the post counted. [PREVIEW.md](PREVIEW.md) shows the exact words.
3. Only if the **author** replies "yes", or fills in the short form, does the app keep a link to the post, its date and a few facts: issue, state, delivery center, dates, and whether it was fixed.
4. If the post is deleted or removed, the app deletes the facts and its own comment.

It reads posts with fixed keyword rules, not AI. It does not keep usernames, titles, post text or photos.

## For moderators

- **Inviting is off when you install it.** Turn on "Invite authors automatically" in the app's settings when you are ready.
- To see how it behaves first, open a post's ⋯ menu and choose **R2IT: test this post**. It tells you whether the app would invite the author, and sends nothing.
- The subreddit's ⋯ menu has **R2IT: see what is stored**, which lists the newest 50 reports.
- It leaves at most one comment per post, 25 invitations a day, and one invitation per author every 30 days.
- "Only posts that mention the R2" is on. Turn it off if every post in your community is about the R2.

## For authors

- Open the ⋯ menu on your own post and choose **Add my post to R2IT** to add it, correct it or remove it.
- Replying **remove** to the app's comment, or deleting the post, also removes it.

See [PRIVACY.md](PRIVACY.md) for what is kept. Developers: see [TRY-IT.md](TRY-IT.md).
