# QuickChart graphs for Simplesaurus

A [Simplesaurus](https://github.com/simplesaurus/simplesaurus) add-on that turns a table into a graph. The graph goes in the document as an ordinary image link, so any Markdown app that loads web images shows it.

- **Tools → Graphs**: paste from a spreadsheet, or pick a table already in the document. Check the preview, then choose the section it goes in. Pick a graph made here to change it later.
- **`/` menu → Graph the last table**: a bar chart of the document's last table, put after it.
- **Types**: bar, horizontal bar, stacked bar, line, area, scatter, pie and doughnut.

## Your data

Graphs are drawn by [quickchart.io](https://quickchart.io), a separate service with its own terms and rate limits. A graph's data is sent there, and anyone with the document can read it in the image's link. Don't use it for confidential numbers.

The graphs need an internet connection to show.

## Install

In Simplesaurus, go to **Settings → Add-ons → Find add-ons** and install **QuickChart graphs**. Or download the zip from [the latest release](https://github.com/simplesaurus/simplesaurus-quickchart/releases/latest) and use **Install from a file…**.

## Command line

```
simplesaurus addon quickchart add --doc <doc> type=line title="Yield by week" x=Week y="Yield (mg)" data="Week,Control,Treated\n1,12,14\n2,15,21" section="Results"
```

[skill.md](skill.md) lists every option.

## Limits

250 rows and 7 columns of numbers (one column and 7 rows for pie and doughnut), in a link of at most 8,000 characters.

## Working on it

It has no dependencies and no build step. Run the tests with `node --test`.

| File | What it is |
|---|---|
| `chart.mjs` | Reads tables, and makes links and reads them back |
| `main.mjs` | The program Simplesaurus runs |
| `panel.html` | The Graphs panel |
| `sdk.mjs` | Simplesaurus's add-on library, copied unchanged |

To make a release, set the version in `addon.json`, commit, tag it, and build the zip from the tag:

```
git archive --format=zip -o quickchart-0.1.0.zip v0.1.0 addon.json main.mjs chart.mjs sdk.mjs panel.html skill.md README.md LICENSE
```

Attach it to a GitHub release, then update its entry in [simplesaurus/addons](https://github.com/simplesaurus/addons).

## Licence

[GPL 3.0 or later](LICENSE), as Simplesaurus is.
