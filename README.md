# Treezer

**Drop in a spreadsheet. Get an AI you can stick on the fridge.**

![Hidden days of Seattle weather drop through a yes/no chart titled "Do I need an umbrella tomorrow?" and it gets 74% right](demo.gif)

Treezer learns from your rows and prints what it learned as one page of yes/no questions. Then it tests the page on rows it never saw and prints that score too. If the chart is no better than always giving the same answer, it gets stamped NOT FRIDGE-WORTHY.

**[Try it](https://ayazai.github.io/treezer/)**. Nothing to install, no account, no API key. Your spreadsheet stays in the browser tab.

## Make one

1. Open a CSV, drop one on the page, or paste cells straight from a spreadsheet. The first row must be column names.
2. Pick the column it should answer.
3. Untick anything you couldn't answer standing at the fridge.
4. Click any words on the sheet to change them, then print. A4 and US Letter, wide or tall.

You need at least 20 rows, and a few hundred is better. "Ask me the questions" walks you through the chart one tap at a time, which is easier on a phone. "Copy link" shares the chart: the link holds the wording, the answers, the counts and the score, but none of your rows.

## How well it does

| Example | Right on hidden rows | Always the same answer | 20 other tries |
|---|---|---|---|
| Umbrella in Seattle | 74% of 1,090 days | 68% | |
| Umbrella in New York | 73% of 1,029 days | 73% (not fridge-worthy) | |
| Titanic | 78% of 267 passengers | 63% | about 76%, from 68% to 87% |
| Penguins | 94% of 103 penguins | 46% | about 95%, from 91% to 99% |
| Candy | 22 of 25 candies | 11 of 25 | about 72%, from 25% to 100% |

Candy is there as a warning. With 85 rows, luck decides much of the score, so for small tables the sheet also prints how other tries went. Believe that line more than the big number.

A weather forecast beats the umbrella chart easily. The chart only knows what you can see from your kitchen.

## How it works

It is a decision tree, one of the oldest kinds of machine learning, kept small enough to read.

- **Hide first.** 3 rows in 10 are set aside before anything else happens. Identical rows stay together, so a hidden row can't have a twin in the learning pile. If your rows are in time order, choose "the last 3 in 10" to test on the newest ones.
- **Ask useful questions.** It tries every column and keeps the question that separates the answers best, then repeats, up to five questions deep. It prefers round numbers: "over 20" instead of "over 19.73".
- **Trim.** It finds the best chart of each size up to eight endings, practises on the learning rows (five-fold cross-validation) and takes the smallest one that does about as well as the best.
- **Test once.** The hidden rows drop through the finished chart. Each dot is a hidden row, crossed out if the chart got it wrong.
- **Stamp.** FRIDGE-WORTHY means it beat "always give the most common answer" by more than luck should allow (sign test, 5% level). For small tables it must also come out ahead in 8 of 10 other tries. In a test with 200 tables of random noise, 3 got the stamp.

If you keep changing settings until the score looks good, the score stops being a fair test. That is true of every tool like this.

## Please don't

Don't use it for health, hiring, lending, policing or anything where a wrong answer hurts someone. A small chart copies whatever is wrong or unfair in its rows. If the column names look like one of those topics, the stamp changes to FOR LEARNING ONLY, but that check only looks at words and will miss things.

## Run it yourself

Download the folder and open `index.html`. To run the checks, use Node 18 or later: `node test.js`.

| File | What it does |
|---|---|
| `brain.js` | reads the table, learns the chart, tests it. Also works on its own in Node |
| `sheet.js` | draws the printed sheet |
| `page.js`, `style.css`, `index.html` | the page |
| `packed.js` | the examples and fonts in one file, made by `tools/pack.js` |
| `tools/weather.py` | makes an umbrella table for another weather station |
| `tools/film.js` | films the demo |

Tested in Chrome, at computer and phone sizes, and printed to PDF. Not yet tried in Safari or Firefox, or on a paper printer.

## Related work

- [Arborist](https://github.com/endarthur/arborist) also grows trees from a CSV in the browser. It is a proper workbench, with regression, many charts and code export.
- [FFTrees](https://github.com/ndphillips/FFTrees) (R) makes "fast and frugal" trees, which people can use from memory.

Treezer is for ending up with a sheet of paper.

## Credits

Code: MIT. Fonts: [Titan One](https://fonts.google.com/specimen/Titan+One) and [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next), SIL Open Font License.

Data, trimmed to the columns used here: weather from [NOAA GHCN-Daily](https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily) (stations USW00024233 and USW00094728). Penguins from [palmerpenguins](https://github.com/allisonhorst/palmerpenguins), CC0, collected by Kristen Gorman and Palmer Station LTER. Candy from [FiveThirtyEight](https://github.com/fivethirtyeight/data/tree/master/candy-power-ranking), CC BY 4.0. Titanic passengers from [seaborn-data](https://github.com/mwaskom/seaborn-data).
