# QuickChart graphs for Simplesaurus

A [Simplesaurus](https://github.com/simplesaurus/simplesaurus) add-on that graphs your tables. A graph is a numbered figure, like Simplesaurus's own diagrams: refer to it in the text, and credit where its data comes from in its caption.

- **Tools → Graphs**: pick a table from the document, or paste one from a spreadsheet. Give it a caption and its data's source, check the preview, and choose where it goes. Pick a graph later to change it, update it from its table, or remove it.
- **`/` menu → Graph the last table**: a bar chart of the document's last table, captioned like the table.
- **`/` menu → Update graphs from their tables**: redraws graphs whose table changed.
- **Types**: bar, horizontal bar, stacked bar, line, area, scatter, pie and doughnut.

In the file, a graph is a code block that reads as plain text: its settings, then its data.

````
```quickchart
type: line
x: Week
y: Yield (mg)
table: Week, Control, Treated

Week,Control,Treated
1,12,14
2,15,21
```

*Figure 1.* Yield by week. Data from [^trial].
````

It needs a Simplesaurus newer than 0.3.3 (one that lets add-ons put in their own blocks as figures); an older one says so when a graph is added. Graphs made by version 0.1 (image links) are turned into blocks by **Update graphs from their tables**, or the button the Graphs panel shows.

## Your data

Graphs are drawn by [quickchart.io](https://quickchart.io), a separate service with its own terms and rate limits. Each graph's data is sent there to draw it. Don't use it for confidential numbers.

A graph is drawn once and kept, so it shows offline after that.

**Exports.** HTML, PDF and Word exports have the graph as a picture. A Markdown export (for GitHub, GitLab, Obsidian or Confluence) has it as a quickchart.io image link, which those sites show: the link carries the graph's data, so anyone with the file can read it. Untick **Add-ons' pictures as web links** in the Export window, or pass `--no-addon-links` to `simplesaurus export`, to have the graph's text description instead.

## Install

In Simplesaurus, go to **Settings → Add-ons → Find add-ons** and install **QuickChart graphs**. Or download the zip from [the latest release](https://github.com/simplesaurus/simplesaurus-quickchart/releases/latest) and use **Install from a file…**.

## Command line

```
simplesaurus addon quickchart add --doc <doc> type=line title="Yield by week" x=Week y="Yield (mg)" data="Week,Control,Treated\n1,12,14\n2,15,21" section="Results"
```

[skill.md](skill.md) lists every option.

## Limits

250 rows and 7 columns of numbers (one column and 7 rows for pie and doughnut).

## Working on it

It has no dependencies and no build step. Run the tests with `node --test`.

| File | What it is |
|---|---|
| `chart.mjs` | Reads tables, writes and reads graph blocks, finds captions and references (and reads 0.1's links) |
| `main.mjs` | The program Simplesaurus runs |
| `panel.html` | The Graphs panel |
| `sdk.mjs` | Simplesaurus's add-on library, copied unchanged |

To make a release, set the version in `addon.json`, commit, tag it, and build the zip from the tag:

```
git archive --format=zip -o quickchart-0.2.0.zip v0.2.0 addon.json main.mjs chart.mjs sdk.mjs panel.html skill.md README.md LICENSE
```

Attach it to a GitHub release, then update its entry in [simplesaurus/addons](https://github.com/simplesaurus/addons).

## Licence

[GPL 3.0 or later](LICENSE), as Simplesaurus is.
