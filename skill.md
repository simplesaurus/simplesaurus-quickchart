# QuickChart graphs

Puts a graph in a Simplesaurus document as an image link drawn by quickchart.io. Any Markdown app shows it.

**The data leaves the computer**: it is sent to quickchart.io and is readable in the link. Don't use it for confidential or personal data unless the user agrees. Simplesaurus's own `bar` and `line` diagrams stay on the computer.

```
simplesaurus addon quickchart add --doc <doc> type=line title="Yield by week" x=Week y="Yield (mg)" data="Week,Control,Treated\n1,12,14\n2,15,21" section="Results"
```

- `type`: `bar` (default), `horizontal`, `stacked`, `line`, `area`, `scatter`, `pie`, `doughnut`.
- `data`: CSV, rows split by `\n`. First row: names. First column: labels (x numbers for `scatter`). An empty cell is a gap. At most 250 rows and 7 columns of numbers; pie and doughnut take one column and 7 rows.
- No `data`: the document's last table with numbers is graphed, and the graph goes after it.
- `section`: a heading; the graph goes at the end of its section. Without it (and with `data`), at the end of the document.
- `title`, `x`, `y`: give axis titles with their units.
- `size`: `normal`, `wide`, `square`. `values=yes` writes the numbers on the graph. `zero=yes` starts a line or scatter graph at zero.

To change a graph, the user picks it in Tools → Graphs. Don't edit the link by hand: a graph whose link was changed can't be edited there.
