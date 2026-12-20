// node --test
import test from "node:test";
import assert from "node:assert/strict";
import { TYPES, altOf, blockOf, blocksOf, configOf, graphsIn, markdownOf, numberOf, readTable, referencesIn, rowsOf, sectionsIn, specOf, specOfBlock, tablesIn, urlOf } from "./chart.mjs";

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

test("every graph reads back from its block, which reads as plain text", () => {
  for (const type of Object.keys(TYPES)) {
    const round = type === "pie" || type === "doughnut";
    const d = type === "scatter" ? "t,A,B\n1,2,3\n1,5,\n2.5,-4,6" : round ? "Part,Share\nOne (1),60\nTwo,40" : data;
    const spec = { type, title: "Costs: 50% off", x: round ? "" : "Time", y: round ? "" : "£", data: d, size: "wide", values: true, zero: type === "line", table: "Quarter, North" };
    const source = blockOf(spec);
    assert.match(source, new RegExp(`^type: ${type}\\n`));
    assert.ok(!/^```/m.test(source), type);
    assert.deepEqual(blockOf(specOfBlock(source)), source, type);
  }
  // Data alone is a bar chart; settings are checked.
  assert.equal(specOfBlock("A,B\nx,1").type, "bar");
  assert.throws(() => specOfBlock("type: bubble\n\nA,B\nx,1"), /no type “bubble”/);
  assert.throws(() => specOfBlock("type: bar\ncolour: red\n\nA,B\nx,1"), /Line 2, “colour: red”, isn't a setting/);
  assert.throws(() => specOfBlock("type: bar\n\nA,B\nx,lots"), /isn't a number/);
});

test("finds its blocks with their captions", () => {
  const doc = "# R\n\n```quickchart\nLine graph (A)\n── source ──\ntype: line\n\nW,A\n1,2\n```\n\n*Figure 3.* Yield. Data from [^d].\n\n```quickchart\noops: 1\n```\n";
  const b = blocksOf(doc);
  assert.equal(b.length, 2);
  assert.equal(b[0].spec.type, "line");
  assert.deepEqual(b[0].caption, { number: "3", text: "Yield. Data from [^d]." });
  assert.equal(b[1].spec, null);
  assert.match(b[1].error, /isn't a number|Add a table/);
});

test("dark graphs have light text", () => {
  const c = configOf({ type: "bar", title: "T", x: "X", data: "A,B\nx,1" }, "dark");
  assert.equal(c.options.plugins.title.color, "#d1d7e0");
  assert.equal(c.options.scales.x.ticks.color, "#d1d7e0");
  assert.equal(configOf({ type: "bar", data: "A,B\nx,1" }).options.scales.x.ticks.color, undefined);
});

test("tables give their caption and header; references their address", () => {
  const doc = "# R\n\n*Table 2.* Yield[^d] by week.\n\n| W | A |\n|---|---|\n| 1 | 2 |\n\n[^d]: Org (2026). *Trial data*. <https://example.com/t>\n\n[^ai-1]: Anthropic. <https://x.example>\n\n[^n]: A note with no address.\n";
  const [t] = tablesIn(doc);
  assert.equal(t.name, "Table 2. Yield by week.");
  assert.equal(t.caption, "Yield by week.");
  assert.equal(t.head, "W, A");
  assert.deepEqual(referencesIn(doc), [{ key: "d", label: "Trial data", url: "https://example.com/t" }]);
});
