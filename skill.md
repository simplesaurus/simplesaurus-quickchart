# QuickChart graphs

Graphs a table in a Simplesaurus document. The graph is a ```` ```quickchart ```` block: its settings, a blank line, then its data as CSV. With a caption it is a numbered figure, which the text refers to as `[[fig:<id>]]` and whose caption can credit the data's source.

**The data leaves the computer**: quickchart.io is sent each graph's data to draw it. Don't use it for confidential or personal data unless the user agrees. Simplesaurus's own `bar` and `line` diagrams stay on the computer.

```
simplesaurus addon quickchart add --doc <doc> type=line table=1 caption="Yield by week" y="Yield (mg)" cite=trial
```

- `table`: which of the document's tables to graph, by number (1 is the first table with numbers) or words from its caption. None: the last one. The graph goes just after that table and remembers the table, so `update` can redraw it when the table changes.
- `data`: CSV instead of a table, rows split by `\n`. First row: names. First column: labels (x numbers for `scatter`). An empty cell is a gap. At most 250 rows and 7 columns of numbers; pie and doughnut take one column and 7 rows.
- `caption`: makes the graph a numbered figure. None: the table's caption, if it has one. The command prints the figure's id, for `[[fig:<id>]]` in the text.
- `cite`: the key of a reference already in the document (`trial` for `[^trial]`): the caption ends "Data from [^trial]". Add the source first with `simplesaurus source add`, and cite it in the text as usual.
- `type`: `bar` (default), `horizontal`, `stacked`, `line`, `area`, `scatter`, `pie`, `doughnut`.
- `x`, `y`: axis titles, with their units. `x` defaults to the table's first column name, `y` to the only series' name.
- `title`: a title drawn on the graph. A figure's caption usually does this instead.
- `section`: a heading, to put the graph at the end of its section instead; or `after`: words from a paragraph, to put it after that paragraph.
- `size`: `normal`, `wide`, `square`. `values=yes` writes the numbers on the graph. `zero=yes` starts a line or scatter graph at zero.

`simplesaurus addon quickchart update --doc <doc>` redraws every graph whose table changed, and turns version 0.1's image-link graphs into blocks (their titles become captions).

To change a graph, change its block's settings or data like any diagram source, or the user picks it in Tools → Graphs. Change a caption like any figure caption.
