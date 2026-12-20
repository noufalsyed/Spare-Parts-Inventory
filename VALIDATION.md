# Validation status

Passed in Linux with Node 24. ESLint, TypeScript and Vite production build passed. Vite warned about bundle size and ignored dependency-level use-client directives. npm test uses isolated PostgreSQL-compatible PGlite databases with simulated Auth identities. No test products are seeded into the application.

Verified baseline without double counting, receipts, D365 write, denial of store receipts and direct balance updates, idempotent issue retry, insufficient and fractional stock rejection, return approval, partial receipt and over-receipt rejection, invalid opening action, atomic failed batch, backup checksum, restoration to a fresh database, refusal to overwrite populated tables, and basic XLS/XLSX text, blank and zero round trips.

## Outstanding acceptance work

- The workbook was unavailable. Actual counts, brand list, missing racks, formulas, dates, field preservation, displayed values, totals and import performance remain unverified. The importer reads displayed values and does not calculate formulas. The original file must be retained.
- Test with two simultaneous clients on hosted PostgreSQL, including overselling, retries, row security, disabled sessions, Realtime, period boundaries, stale screens and network interruptions. The database serializes writes. Token reuse covers a retry with identical pending data on the same browser. Check history before manual resubmissions.
- Test the Windows launcher, Netlify Functions, live logins and resets, HTTPS camera, USB scanner, mobile layout, printing, downloads, navigation and complete recovery with real Auth on staging. Neither cloud deployment nor GitHub connection has occurred.
- Remaining limitations include no integrated MFA challenge, no historical as-of D365 in period reports, no in-browser database restore, no separate persistent notification inbox, and no automated real-workbook reconciliation sign-off. QR labels resolve inside the signed-in scanner. Product images are URL metadata. Totals can mix different units. The client loads accessible records in pages into memory and refreshes on changes. Benchmark long histories before multi-year use. Staff have read access to the full active catalog metadata and balance rows via the API. Review data exposure before adding sensitive notes. This is a staging candidate pending these checks.
