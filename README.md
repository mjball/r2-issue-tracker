# R2 issue tracker (working title)

A plain website for exploring problems reported on Rivian R2s. Unofficial. No AI runs in any refresh.

- `site/` is the website: the explorer, the report form, and `data/reports.json`.
- `scripts/refresh.mjs` is the daily job. It downloads NHTSA's complaint file and rebuilds the data.
- `sheet/` is the script for the private Google Sheet that stores owner reports.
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
- **Before approving,** check `note` for names, phone numbers or plates.
