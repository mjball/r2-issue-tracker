# R2IT, the R2 issue tracker

A plain website for exploring problems reported on Rivian R2s. Unofficial. No AI runs in any refresh.

- `site/` is the website: the explorer, the report form, and `data/reports.json`.
- `scripts/refresh.mjs` is the daily job. It downloads NHTSA's complaint file and rebuilds the data.
- `data/starting-reports.json` is the one-time starting set, written from news articles and Reddit posts that describe single cars. The daily job checks each row.
- `data/corrections.json` adds facts read in full NHTSA complaints that keywords miss, such as when a problem showed up.
- `scripts/feeds.mjs` holds the forum and Reddit feeds, which are off.
- `reddit-app/` is the separate Reddit app.
- `sheet/` is the script for the private Google Sheet that stores owner reports.
- `art/` holds the 3D model and scripts behind the drawings. The finished pictures are in `site/art/`.
- `site/plates.js` holds the field guide: the callouts, the description and the checking tip for each issue. A new issue in `rules.js` needs an entry there too, and the tests check for it.
- `site/rules.js` holds the issue list, the keyword sorting and the duplicate rules. After editing it, copy it to `sheet/Rules.gs`.

Try it: `node scripts/refresh.mjs`, then `npx serve site`. Test it: `node --test tests/*.test.mjs`.

## Put it online

1. Make the repository public. GitHub Pages is free only for public repositories.
2. In Settings > Pages, set the source to **GitHub Actions**.
3. In Actions, open **Refresh and publish** and choose **Run workflow**. It then runs daily by itself.

The site now works with NHTSA data. The report form stays closed until the next part is done.

## Open the report form

1. Create a Google Sheet. Keep it private: it will hold emails and VIN digits.
2. In the sheet, open Extensions > Apps Script. Paste in `sheet/Code.gs`, and add a second file named `Rules` with `sheet/Rules.gs`.
3. Run `setup` once and allow access. The log shows your `SHEET_TOKEN`. Treat it like a password.
4. Choose Deploy > New deployment > Web app. Run as **Me**, access **Anyone**. Copy the web address.
5. In the GitHub repository, open Settings > Secrets and variables > Actions. Add the secret `SHEET_TOKEN` and the variable `SHEET_URL`.
6. Put the same web address in `site/config.js` as `SHEET_URL`.

"Anyone" lets people send reports. They can read back only approved rows, without emails or VIN digits.

## Review reports

New reports have the status **New**. Set it to **Approved** or **Rejected**. Changes show on the site after the next daily run, or run the workflow by hand.

- **Merge two rows:** copy the `entry` value of one into the other.
- **`maybe_same_as`** is filled in when a report looks like an existing one. Merge it, or clear the cell if it is a different car.
- **Before approving,** check `note` for names or plates. Emails, phone numbers and full VINs are taken out automatically, but rules miss things.
- **Check `why`.** NHTSA numbers are public, so anyone can type one in. If a report joined a complaint but tells a different story, put the report's own `id` in `entry`.
- **`car`** is the same for every problem on one car. The site counts cars. If two rows are the same car, copy the `car` value of one into the other.
- **Spam:** the form takes 300 reports a day, then closes until the next day (UTC). Nothing shows on the site unless you approve it.

If the daily job fails, GitHub emails you and the site keeps its last good data. After three days the page says the update has stopped.

## Update the Roamer totals

"R2s on Roamer" shows two totals from [Roamer's R2 tracker](https://evroamer.com/r2), with Roamer's permission: deliveries by week, and a count for each service center. Roamer's conditions:

- Credit Roamer with a direct link to that page.
- Call the numbers "R2s on Roamer" wherever they appear.
- Never use them to work out a problem rate, overall or for a service center. `site/roamer.js` keeps them apart from the reports, and the tests check it.

They are a dated copy in `site/data/roamer.json`. Roamer's terms bar reading its site with scripts, so the daily job doesn't. To update them, open the page, copy the two lists into the file by hand and change `taken`.

## Turn on the automatic feeds

Both are off, and nothing is requested from either site, until you add these under Settings > Secrets and variables > Actions.

- **Rivian Forums, only after a written yes:** add the variable `FORUM_FEED_URL` with the feed address they agree to. Keep their reply. If they set limits, such as how often to read it, check them against the daily schedule first.
- **Reddit, only after the app is approved and installed:** add the variable `REDDIT_FEED_URL` and the secret `REDDIT_FEED_TOKEN`.

Posts from the feeds show as **mentions**, apart from the reports, and are in no count or chart. Only the link, date, issue and state are kept. To take a post off for good, add its link on its own line in `site/data/removed.txt`.
