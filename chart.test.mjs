// node --test
import test from "node:test";
import assert from "node:assert/strict";
import { TYPES, altOf, graphsIn, markdownOf, numberOf, readTable, rowsOf, sectionsIn, specOf, tablesIn, urlOf, suggest } from "./chart.mjs";

const data = 'Quarter,"North, upper",South (b)\nQ1,12,9\nQ2,,11.5\nQ3,-14,16';

test("tables from spreadsheets, CSV and Markdown", () => {
  const want = [["A", "B"], ["x", "1"]];
  for (const t of ["A\tB\nx\t1", "A,B\r\nx,1\n", "A;B\nx;1", "| A | B |\n|---|--:|\n| x | 1 |"]) assert.deepEqual(rowsOf(t), want);
});

test("numbers as people write them", () => {
  assert.deepEqual(["1,234.5", "45%", "$3.50", "−2", "", "n/a", "1e3", "-£4"].map(numberOf), [1234.5, 45, 3.5, -2, null, null, 1000, -4]);
  for (const s of ["12 apples", "1,5", "1.2.3"]) assert.ok(Number.isNaN(numberOf(s)), s);
});

test("says what is wrong with a table", () => {
  assert.throws(() => readTable("A,B\nx,lots"), /“lots” in row 2, column 2/);
  assert.throws(() => readTable("A,B"), /Add a table/);
  assert.throws(() => readTable("A,B\nx,1,2"), /Row 2 has 3 cells/);
  assert.throws(() => readTable("A,B,C\nx,1,2", "pie"), /one column/);
  assert.throws(() => readTable("A,B\nx,1", "scatter"), /isn't a number/);
});

test("every type reads back from its link", () => {
  for (const type of Object.keys(TYPES)) {
    const round = type === "pie" || type === "doughnut";
    const d = type === "scatter" ? "t,A,B\n1,2,3\n1,5,\n2.5,-4,6" : round ? "Part,Share\nOne (1),60\nTwo,40" : data;
    const spec = { type, title: "Costs (50% off) & [more] 'now'", x: round ? "" : "Time", y: round ? "" : "£", data: d, size: "wide", values: true, zero: type === "line" };
    const url = urlOf(spec);
    assert.ok(!/[()\s'"<>]/.test(url), type);
    const back = specOf(url);
    assert.ok(back, type);
    assert.equal(urlOf(back), url, type);
    assert.equal(back.type, type);
    assert.equal(back.title, spec.title);
  }
});

test("finds graphs in a document, and only edits its own", () => {
  const ours = markdownOf({ title: "A [b]", data });
  const other = "![x](https://quickchart.io/chart?c=%7Btype:'bar'%7D)";
  const doc = `# T\n\n${ours}\n\n\`\`\`\n${ours}\n\`\`\`\n\ntext ${other} end`;
  const g = graphsIn(doc);
  assert.equal(g.length, 2);
  assert.equal(doc.slice(g[0].from, g[0].to), ours);
  assert.equal(g[0].spec.title, "A [b]");
  assert.equal(g[0].alt, altOf({ title: "A [b]", data }));
  assert.equal(g[1].spec, null);
  assert.equal(doc.slice(g[1].from, g[1].to), other);
});

test("finds tables with numbers, and where sections end", () => {
  const doc = "# R\n\n## One\n\n| A | B |\n|---|---|\n| x | **1** |\n\n| W | V |\n|---|---|\n| x | word |\n\n## Two\n\nend\n";
  const t = tablesIn(doc);
  assert.equal(t.length, 1);
  assert.equal(t[0].data, "A,B\nx,1");
  assert.ok(doc.slice(0, t[0].to).endsWith("| x | **1** |"));
  const s = sectionsIn(doc);
  assert.deepEqual(s.map((x) => x.text), ["R", "One", "Two"]);
  assert.equal(doc.slice(s[1].to, s[1].to + 6), "## Two");
  assert.equal(s[2].to, null);
});

test("refuses a link that would be too long", () => {
  const rows = Array.from({ length: 250 }, (_, i) => `a long label number ${i},${i},${i}`).join("\n");
  assert.throws(() => urlOf({ data: "L,A,B\n" + rows }), /too much data/);
});

test("suggests the graphs that suit the data, best first", () => {
  const of = (d) => suggest(d).map((x) => x.type);
  assert.deepEqual(of("Quarter,North,South\nQ1,12,9\nQ2,15,11"), ["line", "bar", "area", "stacked"]);
  assert.deepEqual(of("Species,Count\nKiwi,12\nTui,30"), ["bar", "horizontal", "pie"]);
  assert.equal(of("Part,Share\nA,60\nB,40")[0], "pie");
  assert.deepEqual(of("Dose,Growth\n1,2\n5,9\n3,4"), ["scatter"]);
  assert.deepEqual(of("Dose,Growth\n1,2\n3,4\n5,9"), ["scatter", "line"]);
  assert.equal(of("Name,N\nA very long label indeed,3\nB,4")[0], "horizontal");
  // Below zero, nothing that shows parts of a whole.
  assert.deepEqual(of("City,Change\nA,-3\nB,4"), ["bar", "horizontal"]);
  assert.throws(() => suggest(""));
  // Every one it offers can be drawn.
  for (const d of ["Q,N\nQ1,1\nQ2,2", "A,B\n1,2\n2,3\n4,4", "L,A,B\nx,1,2\ny,3,4"]) for (const { type } of suggest(d)) assert.ok(urlOf({ type, data: d }));
});
