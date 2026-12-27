# Jubail Workshop | Stock Inventory

This source package requires a Supabase project. Start with a disposable staging environment. No credentials, production inventory or active deployment are included. See VALIDATION.md before use.

## Windows installation

1. Extract the archive directly to D:\ so Start.cmd is at D:\Stock Inventory\Start.cmd. Avoid overwriting any existing installation. Install Node.js 24 LTS and Git if needed. Internet access is needed for npm and Supabase.
2. Create a Supabase project and save its database password securely. Disable new signups, anonymous login and unused providers under Authentication. Enable email/password, enforce strong passwords, review login rate limits and session expiry, and restrict redirects to approved URLs. Use a dedicated database. For a fresh database run supabase/migrations/001.sql once in SQL Editor as project owner (it already includes the optional site/job/remarks change), then run supabase/migrations/002_optional_issue_details.sql. For an existing database do NOT re-run 001.sql: run only 002_optional_issue_details.sql once. That migration is non-destructive and idempotent: it adds nullable batches.site_name and batches.remarks, backfills site_name from any linked site-master name, and replaces post() so Site Name, Job Ref / SRN# and Remarks are optional free text. It does not delete or reimport inventory or transaction history. Apply it before deploying the updated frontend, then verify one issue with all optional fields empty and one with a manually typed site in Stock out history (View). Verify Realtime publication includes balances, ledger and products. Keep the API row limit at least 500.
3. In Authentication > Users create a confirmed user with email admin@jubail.invalid and a unique strong password. Use the resulting UUID in SQL Editor. Replace the example name and employee ID as needed.

~~~sql
insert into public.profiles(id,username,full_name,employee,role)
values ('REPLACE-WITH-AUTH-UUID','admin','Workshop administrator','ADMIN01','admin');
~~~

4. Double-click Start.cmd. Save the project URL and browser publishable or anon key in .env when prompted. Leave the service key blank for Vite. The launcher installs packages in this folder and runs the local interface. Select Admin and sign in as admin. The /admin route opens that tab directly. Internal @jubail.invalid aliases do not receive mail. For a lost admin password use Supabase's authenticated management tools.
5. User administration requires the Netlify function. For local integration run npm exec --package=netlify-cli -- netlify dev from this folder with SUPABASE_SERVICE_ROLE_KEY set in the private process environment. Open the address printed by Netlify. Never place a privileged key in a VITE variable. For Vite alone use npm ci then npm run dev. Run npm run lint, npm test and npm run build before release.

## Migration and admin manual

Keep the untouched workbook offline in protected storage. Use a local copy inside ignored backups/. Inspect the sheet, merged headers, hidden rows, formulas, cached values and part-number formats in Excel. Recalculate and save a working copy if caches are stale. Run the following before import, then repeat with the downloaded application JSON as the optional second argument.

~~~powershell
node scripts/verify.mjs "backups/JUB - SPARE PARTS PHYSICAL STOCK - 2026.xls"
node scripts/verify.mjs "backups/JUB - SPARE PARTS PHYSICAL STOCK - 2026.xls" "backups/jubail-export.json"
~~~

Use Excel import > Migration. Check the header row and every mapping. Compare all 648 rows, the exact 15 brands in the brief, 83 missing racks and 125 zero balances. Review warnings and resolve failed rows. Check serials, punctuation, amounts, dates and units. Migration assumes whole pieces. Do not approve if fractional units, duplicate numbers, unsupported formatting or unexplained differences remain. Approval posts physical closing as the live opening on the chosen effective date. Historical receipts stay in the snapshot. Use the actual baseline date, which cannot be in the future. Missing closing balances require a counted Increase proposal before use. Download Backup JSON and run the comparison again before allowing staff to work. Original in Reports exports the snapshot.

- Create active sites, brands and racks. Create products with opening counts or edit and deactivate them in Inventory. Enter minimums in product edit or Settings. Alerts shows low and empty items. Use Labels with a part filter for one label or print the full selection. Select A4 or the correct thermal paper and Save as PDF in the print dialog.
- Use Stock requests to track procurement. Use Stock in with a request UUID to allocate deliveries. Enter D365 snapshots manually or by template. D365 differences equal external quantity less physical quantity. There is no Dynamics connection.
- Review proposals against original issues. Return and Reverse issue add stock. Issued damage records disposal without another deduction. Damage and Loss remove on-hand units. Increase or Decrease requires a reason. Approval posts immediately. Use a separate approver where required by workshop policy.
- Filter Reports by date, product and location. Period shows balances for the period and current D365. Export the desired view. Lock a completed month in Period locks. Locks protect that month and earlier dates. Reopen with a reason. Movements dated before a later movement are rejected.
- Admin Stock out history (and Reports > Issues/Ledger) has a View (eye) button per stock-out transaction. It shows transaction ID, date/time, store person name and username, the exact site name, Job ref / SRN# and remarks entered ("Not provided" when empty), and every issued product in that transaction with part number, item name, brand, rack, quantity issued, line remarks, and stock before/after. The same fields are included in Excel exports and printable reports.
- Create store users with lowercase usernames and individual passwords. Review Audit and disable former staff. Check the correct account before resetting passwords. Supply credentials privately.

## Store-person manual

Select Store person. Search Inventory or open Issue stock. Enter a part number, focus the field and scan a USB label, or allow the camera over HTTPS. Check rack, unit and balance. Add distinct parts to the issue list. Only part number/QR and quantity are mandatory. Site name, Job ref / SRN# and Remarks are optional free text: type any site name manually (suggestions may appear, but no predefined site is required) or leave all three empty. Review quantities, confirm once, then print the voucher. Check History before retrying an uncertain submission. Use Returns & corrections with the original batch UUID for unused returns, issued damage or reversals. Choose New site and enter its name only if a site-master record is wanted for suggestions/reports; it is not required to issue stock. Use Password to change your password and sign out on shared equipment.

## Private repository and Netlify

The archive includes local Git history. If the extraction utility drops .git, initialize with git init -b main, git add . and git commit -m "Initial inventory application". Review git status and tracked files for confidential content. Create an empty private GitHub repository, run git remote add origin YOUR_PRIVATE_REPOSITORY_URL and git push -u origin main. Protect main with required validation and review. Restrict workflow editing.

In Netlify import the private repository and select main. Use the root folder and netlify.toml defaults. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for builds and the URL for Functions. Scope SUPABASE_SERVICE_ROLE_KEY exclusively to trusted production Functions. Keep secrets out of public previews. Deploy and test both portals, account creation and direct route reloads. Approved changes merged to main trigger builds when continuous deployment is enabled. Under Domain management add your domain, apply the supplied DNS records, verify TLS issuance and enforce HTTPS. Set the Supabase site URL accordingly. Run the live acceptance checklist before production.
