# Karate lineage

Teachers and students from the "Karateka Keizu" chart (W. M. Hawley, research by John Sells, 2000).

## Run the app

```bash
cd app
npm install
npm run dev
```

`npm test` runs the tests and `npm run build` writes a static site to `app/dist`.

## Correct the data

1. Edit `data/source/chart.txt` (names, dates, links) or `data/source/aliases.txt` (who is the same person). The comments at the top of each file explain the format.
2. Remove the `!` or `##` note once you are sure of a reading.
3. Run `python3 data/build.py`. The app picks up the new `data/karate_tree.json`.

Never guess an unclear reading. Record what is visible and leave a note, which the app shows as something to review. `data/REVIEW.md` lists every open item.
