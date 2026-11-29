# WCA Competitor Viewer

A static site that follows Austrian competitors at WCA competitions:

- **Today**: live results (WCA Live, or the WCA website's own live results) for every competition running today, grouped by competition and competitor, with WR/ER/NR/PR tags and the rounds still to come.
- **Upcoming**: Austrians registered for future competitions, with their events.
- **Profile** (`#/person/<WCA ID>`): one competitor's results today and upcoming competitions.

## Run

```sh
npm install
npm run data   # scan WCA registrations → public/data/upcoming.json
npm run dev    
npm test
npm run build  
```

The Today tab needs no build step: it queries WCA Live and the WCA website from the browser. The Upcoming tab reads
`public/data/upcoming.json`, which is committed to the repo.

## Deploy

`.github/workflows/deploy.yml` deploys to GitHub Pages:

- **Daily at 12:00 CET**: scans registrations, commits the new
  `upcoming.json`, builds and deploys.
- **Push to `main`**: builds and deploys with the committed `upcoming.json` (no scan).
