// Graphs drawn by quickchart.io, with nothing of Simplesaurus or the network
// in it, so it can be tested on its own.
//
// A graph is a `spec`: { type, title, x, y, data, size, values, zero, table },
// where `data` is the table as CSV and `table` the header row of the
// document's table it was made from, if any. In the document it is a
// ```quickchart block (blockOf, specOfBlock): its settings, a blank line,
// then its data, so the file reads well as plain text, and a caption under it
// makes it a numbered figure. Version 0.1 put graphs in as image links
// (urlOf, specOf, graphsIn): those are read so they can be converted.

export const HOST = "https://quickchart.io/chart";

export const TYPES = {
  bar: "Bar chart",
  horizontal: "Horizontal bar chart",
  stacked: "Stacked bar chart",
  line: "Line graph",
  area: "Area graph",
  scatter: "Scatter plot",
  pie: "Pie chart",
  doughnut: "Doughnut chart",
};
export const SIZES = { normal: [600, 340], wide: [800, 340], square: [450, 450] };

/** Okabe and Ito's colours, which stay apart for colour-blind readers; used in this order. */
export const COLORS = ["#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7", "#56B4E9", "#666666"];
/** The text that reads on each of them. */
const INKS = ["#fff", "#111", "#111", "#111", "#111", "#111", "#fff"];

/** QuickChart's own limit for free requests. */
const MAX_LABELS = 250;
/** Longer links get cut or refused by some apps and servers. */
export const MAX_URL = 8000;

const isRound = (type) => type === "pie" || type === "doughnut";

// ------------------------------------------------------------- the table

/** One line of CSV-like text, with "quoted, cells". */
function cells(line, sep) {
  const out = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (line[i + 1] === '"') (cell += '"'), i++;
      else quoted = false;
    } else if (c === '"' && !cell.trim()) (quoted = true), (cell = "");
    else if (c === sep) out.push(cell.trim()), (cell = "");
    else cell += c;
  }
  out.push(cell.trim());
  return out;
}

const pipeCells = (line) =>
  line
    .trim()
    .replace(/^\||(?<!\\)\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, "|").replace(/\*\*|__|`/g, ""));

const isRule = (line) => /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(line) && line.includes("-");

/** The rows of a table pasted from a spreadsheet (tabs), CSV, or Markdown. */
export function rowsOf(text) {
  const lines = String(text ?? "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  if (lines[0].includes("\t")) return lines.map((l) => cells(l, "\t"));
  if (lines[0].trim().startsWith("|") || (lines[1] && lines[1].includes("|") && isRule(lines[1]))) return lines.filter((l) => !isRule(l)).map(pipeCells);
  return lines.map((l) => cells(l, !lines[0].includes(",") && lines[0].includes(";") ? ";" : ","));
}

/** "1,234", "45%", "$3.50", "−2" as a number; null for an empty cell; NaN if it isn't one. */
export function numberOf(cell) {
  let s = cell.trim().replace(/^[−–]/, "-");
  if (!s || /^(-|–|—|n\/?a)$/i.test(s)) return null;
  s = s.replace(/^(-?)\s*[$£€]/, "$1").replace(/\s*%$/, "");
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  return /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? Number(s) : NaN;
}

/** The table read: { corner, labels, series: [{ name, values }] }. Throws what to fix. */
export function readTable(text, type = "bar") {
  const rows = rowsOf(text);
  if (rows.length < 2) throw new Error("Add a table: names in the first row, then a row for each label and its numbers.");
  const [head, ...body] = rows;
  if (head.length < 2) throw new Error("The table needs at least two columns: labels, then numbers.");
  if (body.length > MAX_LABELS) throw new Error(`That's ${body.length} rows. QuickChart draws ${MAX_LABELS} at most.`);
  const read = (row, r, c) => {
    const v = numberOf(row[c] ?? "");
    if (Number.isNaN(v)) throw new Error(`“${row[c]}” in row ${r + 2}, column ${c + 1} isn't a number.`);
    return v;
  };
  for (const [r, row] of body.entries()) if (row.length > head.length) throw new Error(`Row ${r + 2} has ${row.length} cells, but the first row has ${head.length}.`);
  const series = head.slice(1).map((name, i) => ({ name: name || `Series ${i + 1}`, values: body.map((row, r) => read(row, r, i + 1)) }));
  const labels = type === "scatter" ? body.map((row, r) => read(row, r, 0)) : body.map((row) => row[0] ?? "");
  if (type === "scatter" && labels.includes(null)) throw new Error("A scatter plot needs a number in every row of the first column (x).");
  if (isRound(type)) {
    if (series.length > 1) throw new Error("A pie or doughnut chart shows one column of numbers. Remove the others, or pick a bar chart.");
    if (labels.length > COLORS.length) throw new Error(`That's ${labels.length} slices. Use ${COLORS.length} at most (group the small ones as “Other”), or pick a bar chart.`);
    if (series[0].values.some((v) => v < 0)) throw new Error("A pie or doughnut chart can't show negative numbers.");
  } else if (series.length > COLORS.length) throw new Error(`That's ${series.length} columns of numbers. Use ${COLORS.length} at most, so their colours can be told apart.`);
  return { corner: head[0], labels, series };
}

// --------------------------------------------------------------- the link

/** A spec with its defaults, and nothing unknown in it. */
export function clean(s = {}) {
  const line = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
  return {
    type: Object.hasOwn(TYPES, s.type) ? s.type : "bar",
    title: line(s.title),
    x: line(s.x),
    y: line(s.y),
    data: String(s.data ?? ""),
    size: Object.hasOwn(SIZES, s.size) ? s.size : "normal",
    values: !!s.values,
    zero: !!s.zero,
    table: line(s.table),
  };
}

/** The Chart.js (version 4) settings for a spec: plain JSON, no functions. */
export function configOf(spec, theme = "light") {
  const s = clean(spec);
  const ink = theme === "dark" ? "#d1d7e0" : "#444";
  const grid = theme === "dark" ? "#3d444d" : "#e1e4e8";
  const t = readTable(s.data, s.type);
  const round = isRound(s.type);
  const lines = s.type === "line" || s.type === "area";
  const datasets = t.series.map(({ name, values }, i) => {
    const c = COLORS[i];
    if (round) return { label: name, data: values, backgroundColor: COLORS.slice(0, values.length), borderColor: theme === "dark" ? "#0d1117" : "#fff", borderWidth: 2 };
    if (s.type === "scatter") return { label: name, data: values.flatMap((y, k) => (y === null ? [] : [{ x: t.labels[k], y }])), backgroundColor: c, pointRadius: 4 };
    if (lines) return { label: name, data: values, borderColor: c, backgroundColor: s.type === "area" ? c + "33" : c, borderWidth: 3, pointRadius: values.length > 40 ? 0 : 4, ...(s.type === "area" ? { fill: true } : {}) };
    return { label: name, data: values, backgroundColor: c, ...(s.values && s.type === "stacked" ? { datalabels: { color: INKS[i] } } : {}) };
  });
  // Big enough to read when the graph is shown narrower than it is drawn.
  const font = { size: 15 };
  const plugins = { legend: { display: round || t.series.length > 1, position: "bottom", labels: { font, ...(theme === "dark" ? { color: ink } : {}) } } };
  if (s.title) plugins.title = { display: true, text: s.title, font: { size: 18, weight: "bold" }, ...(theme === "dark" ? { color: ink } : {}) };
  if (s.values) plugins.datalabels = round ? { display: true, color: INKS.slice(0, t.labels.length), font: { weight: "bold" } } : s.type === "stacked" ? { display: true } : { display: true, anchor: "end", align: "end", color: ink };
  const options = { plugins };
  if (!round) {
    const axis = (text) => ({
      ...(text ? { title: { display: true, text, font, ...(theme === "dark" ? { color: ink } : {}) } } : {}),
      ticks: { font, ...(theme === "dark" ? { color: ink } : {}) },
      ...(theme === "dark" ? { grid: { color: grid } } : {}),
    });
    const x = axis(s.x);
    const y = axis(s.y);
    const numbers = s.type === "horizontal" ? x : y;
    // A filled area is read by its height, so it always starts at zero, as bars do.
    if (s.zero || s.type === "area") numbers.beginAtZero = true;
    if (s.values && s.type !== "stacked") numbers.grace = "10%"; // room for the numbers past the ends
    if (s.type === "stacked") x.stacked = y.stacked = true;
    if (s.type === "horizontal") options.indexAxis = "y";
    options.scales = { x, y };
  }
  const type = s.type === "horizontal" || s.type === "stacked" ? "bar" : s.type === "area" ? "line" : s.type;
  return { type, data: s.type === "scatter" ? { datasets } : { labels: t.labels, datasets }, options };
}

/** Percent-encoded, brackets and quotes too, which would end a Markdown link. */
const encode = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase()).replace(/%3A/g, ":").replace(/%2C/g, ",");

export function urlOf(spec) {
  const [w, h] = SIZES[clean(spec).size];
  const url = `${HOST}?v=4&f=png&bkg=white&w=${w}&h=${h}&c=${encode(JSON.stringify(configOf(spec)))}`;
  if (url.length > MAX_URL) throw new Error(`There's too much data for a link (${url.length} characters; ${MAX_URL} at most). Use fewer rows or columns.`);
  return url;
}

const csvCell = (v) => (v === null || v === undefined ? "" : /[",\n]|^\s|\s$/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const csv = (rows) => rows.map((r) => r.map(csvCell).join(",")).join("\n");

/** The spec a link was made from, or null if it isn't one of ours (made by
 *  hand, or changed since): those would lose something if edited here. */
export function specOf(url) {
  try {
    const p = new URL(url).searchParams;
    const c = JSON.parse(p.get("c"));
    const o = c.options;
    const sets = c.data.datasets;
    const type = c.type === "bar" ? (o.indexAxis === "y" ? "horizontal" : o.scales.x.stacked ? "stacked" : "bar") : c.type === "line" && sets[0].fill ? "area" : c.type;
    const size = Object.keys(SIZES).find((k) => SIZES[k][0] === Number(p.get("w")) && SIZES[k][1] === Number(p.get("h")));
    let rows;
    if (type === "scatter") {
      // Each point on its own row, so two with the same x both stay.
      rows = sets.flatMap((d, i) => d.data.map((pt) => [pt.x, ...sets.map((_, k) => (k === i ? pt.y : null))]));
    } else rows = c.data.labels.map((l, r) => [l, ...sets.map((d) => d.data[r])]);
    const spec = clean({
      type,
      size,
      title: o.plugins.title?.text,
      x: o.scales?.x?.title?.text,
      y: o.scales?.y?.title?.text,
      values: !!o.plugins.datalabels,
      zero: !!(type === "horizontal" ? o.scales?.x : o.scales?.y)?.beginAtZero,
      data: csv([[type === "scatter" ? "x" : (o.scales?.[o.indexAxis === "y" ? "y" : "x"]?.title?.text || "Label"), ...sets.map((d) => d.label)], ...rows]),
    });
    return urlOf(spec) === urlOf_normal(url) ? spec : null;
  } catch {
    return null;
  }
}

/** `url` written the way urlOf writes it, so the two can be compared. */
function urlOf_normal(url) {
  const p = new URL(url).searchParams;
  return `${HOST}?v=${p.get("v")}&f=${p.get("f")}&bkg=${p.get("bkg")}&w=${p.get("w")}&h=${p.get("h")}&c=${encode(p.get("c"))}`;
}

/** What the graph shows, for screen readers and where images don't load. */
export function altOf(spec) {
  const s = clean(spec);
  const t = readTable(s.data, s.type);
  const names = t.series.map((x) => x.name).join(", ");
  const span = s.type === "scatter" ? "" : t.labels.length > 6 ? `, ${t.labels[0]} to ${t.labels.at(-1)}` : ` for ${t.labels.join(", ")}`;
  return `${TYPES[s.type]}${s.title ? `: ${s.title}` : ""} (${names}${span})`.replace(/\s+/g, " ");
}

export const markdownOf = (spec) => `![${altOf(spec).replace(/[\\[\]]/g, "\\$&")}](${urlOf(spec)})`;

// ----------------------------------------------------------- the document

/** Each line outside code blocks, with where it starts. */
function* prose(text) {
  let fence = null;
  let at = 0;
  for (const line of text.split("\n")) {
    const f = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (f && f[0] === fence[0] && f.length >= fence.length) fence = null;
    } else if (f) fence = f;
    else yield { line, at };
    at += line.length + 1;
  }
}

/** The quickchart.io images in a document: [{ from, to, alt, url, spec }]. */
export function graphsIn(text) {
  const out = [];
  for (const { line, at } of prose(text))
    for (const m of line.matchAll(/!\[((?:\\.|[^\]\\])*)\]\(<?(https:\/\/quickchart\.io\/chart\?[^)\s>]+)>?(?:\s+"[^"]*")?\)/g)) {
      const url = m[2].replace(/&amp;/g, "&").replace(/\\([&_~*])/g, "$1");
      out.push({ from: at + m.index, to: at + m.index + m[0].length, alt: m[1].replace(/\\(.)/g, "$1"), url, spec: specOf(url) });
    }
  return out;
}

/** The Markdown tables in a document that could be graphed: [{ name, data, to }]. */
export function tablesIn(text) {
  const out = [];
  let heading = "";
  let run = [];
  const end = () => {
    if (run.length >= 3 && isRule(run[1].line)) {
      const last = run.at(-1);
      const rows = run.filter((_, i) => i !== 1).map((r) => pipeCells(r.line));
      const data = csv(rows);
      try {
        readTable(data);
        const head = headOf(rows[0]);
        const caption = captionAbove(text, run[0].at);
        out.push({ name: caption ?? `${head}${heading ? ` (in ${heading})` : ""}`, caption: caption?.replace(/^Table (?:\d+|\?)\.\s*/, "") ?? "", head, data, to: last.at + last.line.length, heading });
      } catch {
        // A table of words: nothing to graph.
      }
    }
    run = [];
  };
  let next = 0;
  for (const l of prose(text)) {
    if (l.at !== next) end();
    next = l.at + l.line.length + 1;
    const h = /^#{1,6}\s+(.*?)\s*#*$/.exec(l.line);
    if (h) heading = h[1];
    if (l.line.includes("|") && !h) run.push(l);
    else end();
  }
  end();
  return out;
}

/** The headings, with where each one's section ends (its subsections in it). */
export function sectionsIn(text) {
  const found = [];
  for (const { line, at } of prose(text)) {
    const h = /^(#{1,6})\s+(.*?)\s*#*$/.exec(line);
    if (h) found.push({ level: h[1].length, text: h[2], from: at });
  }
  return found.map((h, i) => ({ ...h, to: found.slice(i + 1).find((n) => n.level <= h.level)?.from ?? null }));
}

/** A table's header row, as a graph's `table` setting names it. */
export const headOf = (cells) => cells.map((c) => String(c).trim()).filter(Boolean).join(", ");

/** "Table 1. Made-up weekly yield" from the "*Table 1.* …" paragraph just above `at`. */
function captionAbove(text, at) {
  const before = text.slice(0, at).replace(/\s+$/, "");
  const para = before.slice(before.lastIndexOf("\n\n") + 1).trim();
  const m = /^([*_])(Table (?:\d+|\?)\.)\1\s*(.*)$/s.exec(para);
  return m ? `${m[2]} ${m[3].replace(/\[\^[^\]]+\]/g, "").trim()}`.trim() : null;
}

// ------------------------------------------------------------- the block

export const LANGUAGE = "quickchart";
const KEYS = ["type", "title", "x", "y", "size", "values", "zero", "table"];
const yes = (v) => /^(yes|true|1)$/i.test(String(v).trim());

/** A graph as its block's source: settings, a blank line, then the data. */
export function blockOf(spec) {
  const s = clean(spec);
  readTable(s.data, s.type); // says what is wrong before it is put in
  const lines = [`type: ${s.type}`];
  for (const k of ["title", "x", "y"]) if (s[k]) lines.push(`${k}: ${s[k]}`);
  if (s.size !== "normal") lines.push(`size: ${s.size}`);
  if (s.values) lines.push("values: yes");
  if (s.zero) lines.push("zero: yes");
  if (s.table) lines.push(`table: ${s.table}`);
  const rows = rowsOf(s.data);
  return `${lines.join("\n")}\n\n${csv(rows)}`;
}

/** The graph a block's source describes. Throws what to fix, naming the line. */
export function specOfBlock(source) {
  const lines = String(source ?? "").replace(/\r/g, "").split("\n");
  const spec = {};
  let i = 0;
  for (; i < lines.length && lines[i].trim(); i++) {
    const m = /^\s*([a-z]+)\s*:\s*(.*)$/i.exec(lines[i]);
    if (!m || !KEYS.includes(m[1].toLowerCase())) {
      if (i === 0) break; // no settings: the block is all data
      throw new Error(`Line ${i + 1}, “${lines[i]}”, isn't a setting. Settings are ${KEYS.join(", ")}, then a blank line, then the data.`);
    }
    const k = m[1].toLowerCase();
    const v = m[2].trim();
    if (k === "type" && !Object.hasOwn(TYPES, v)) throw new Error(`There's no type “${v}”. Use one of ${Object.keys(TYPES).join(", ")}.`);
    if (k === "size" && !Object.hasOwn(SIZES, v)) throw new Error(`There's no size “${v}”. Use one of ${Object.keys(SIZES).join(", ")}.`);
    spec[k] = k === "values" || k === "zero" ? yes(v) : v;
  }
  spec.data = lines.slice(i).join("\n").trim();
  const s = clean(spec);
  readTable(s.data, s.type);
  return s;
}

/** The graphs in a document: [{ from, to, source, spec, error, caption }],
 *  where `caption` is the "*Figure N.* …" paragraph just after the block. */
export function blocksOf(text) {
  const re = /^```quickchart[ \t]*\n([\s\S]*?)^```[ \t]*$/gm;
  return [...text.matchAll(re)].map((m) => {
    const body = m[1].replace(/\n$/, "").split("\n");
    const at = body.indexOf(SOURCE_LINE);
    const source = (at < 0 ? body : body.slice(at + 1)).join("\n").trim();
    const to = m.index + m[0].length;
    let spec = null;
    let error = null;
    try {
      spec = specOfBlock(source);
    } catch (e) {
      error = e.message;
    }
    const after = /^\n\n([*_])Figure (\d+|\?)\.\1[ \t]*([^\n]*(?:\n(?!\n)[^\n]*)*)/.exec(text.slice(to));
    const caption = after ? { number: after[2], text: after[3].trim() } : null;
    return { from: m.index, to, source, spec, error, caption };
  });
}
export const SOURCE_LINE = "── source ──";

/** The text drawing kept in the file above the source: what the graph shows. */
export const textOf = (spec) => altOf(spec);

// ------------------------------------------------------------ references

/** The document's reference entries that have an address, for a caption to
 *  cite: [{ key, label, url }]. */
export function referencesIn(text) {
  const out = [];
  for (const m of text.matchAll(/^\[\^([^\]\s]+)\]:[ \t]*(.*)$/gm)) {
    const entry = m[2];
    if (/^ai-/.test(m[1])) continue; // the AI-use note, not a source
    const url = /<(https?:\/\/[^>\s]+)>/.exec(entry)?.[1] ?? /\((https?:\/\/[^)\s]+)\)/.exec(entry)?.[1] ?? /(https?:\/\/[^\s>)]+)/.exec(entry)?.[1];
    if (!url) continue;
    const title = /\*([^*]+)\*/.exec(entry)?.[1]?.trim();
    const plain = entry.replace(/<[^>]*>|\[([^\]]*)\]\([^)]*\)|[*_]/g, "$1").trim();
    out.push({ key: m[1], label: title ?? (plain.length > 70 ? plain.slice(0, 69) + "…" : plain), url });
  }
  return out;
}
