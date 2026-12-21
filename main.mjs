import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { addon } from "./sdk.mjs";
import { HOST, LANGUAGE, SIZES, TYPES, blockOf, blocksOf, clean, configOf, graphsIn, readTable, referencesIn, rowsOf, sectionsIn, specOfBlock, tablesIn, textOf, urlOf } from "./chart.mjs";

let storage = null;

/** Ask quickchart.io for a drawing (SVG or PNG); what went wrong in plain words if it can't. */
async function fetchDrawing(body) {
  let r;
  try {
    r = await fetch(HOST, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(8_000) });
  } catch {
    throw new Error("quickchart.io can't be reached, so the graph can't be drawn. Check your internet connection.");
  }
  const bytes = Buffer.from(await r.arrayBuffer());
  if (r.status === 429) throw new Error("quickchart.io is limiting how often it draws for you. Wait a minute and try again.");
  const why = r.headers.get("x-quickchart-error");
  if (why || !r.ok || !r.headers.get("content-type")?.startsWith(`image/${body.format === "svg" ? "svg" : "png"}`)) throw new Error(`quickchart.io couldn't draw it: ${why ?? `error ${r.status}`}`);
  return bytes;
}

/** The graph as SVG (text) or PNG (bytes, twice its size, for print), sized
 *  as its spec says. Kept in the add-on's folder, so a graph drawn once
 *  still shows offline and isn't sent again. */
async function drawingOf(spec, theme, format = "svg") {
  const s = clean(spec);
  const [width, height] = SIZES[s.size];
  const body = { version: "4", format, backgroundColor: format === "svg" ? "transparent" : "white", width, height, devicePixelRatio: 2, chart: configOf(s, theme) };
  const key = createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 32);
  const file = storage ? path.join(storage, "drawn", `${key}.${format}`) : null;
  if (file) {
    const kept = await readFile(file).catch(() => null);
    if (kept) return format === "svg" ? kept.toString("utf8") : kept;
  }
  let out = await fetchDrawing(body);
  if (format === "svg") out = out.toString("utf8").replace(/(<svg\b[^>]*?)\swidth="[^"]*"\s+height="[^"]*"/, `$1 width="${width}" height="${height}"`);
  if (file) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, out);
  }
  return out;
}

const svgOf = (spec, theme) => drawingOf(spec, theme, "svg");

/** Drawing a ```quickchart block. The text form is drawn here; the picture
 *  by quickchart.io. For an export (`want`): a link anyone can open, for
 *  Markdown on GitHub and the like, and a PNG, for Word. */
async function draw({ source, theme, want = [] }) {
  let spec;
  try {
    spec = specOfBlock(source);
  } catch (e) {
    return { error: e.message };
  }
  const text = textOf(spec);
  const extra = {};
  if (want.includes("link")) {
    try {
      extra.link = urlOf(spec);
    } catch {
      // Too much data for a link: the export shows the text instead.
    }
  }
  try {
    if (want.includes("png")) extra.png = (await drawingOf(spec, "light", "png")).toString("base64");
    return { svg: await svgOf(spec, theme), text, ...extra };
  } catch (e) {
    return { error: e.message, text, ...(extra.link ? { link: extra.link } : {}) };
  }
}

// ------------------------------------------------------------ the document

const same = (a, b) => JSON.stringify(rowsOf(a)) === JSON.stringify(rowsOf(b));

/** Each graph's state against the table it was made from. */
function linkOf(spec, tables) {
  if (!spec?.table) return null;
  const t = tables.find((x) => x.head === spec.table);
  if (!t) return { state: "gone", table: spec.table };
  return { state: same(t.data, spec.data) ? "same" : "changed", table: t.name };
}

async function look(ctx) {
  if (!ctx.document) return { document: null, graphs: [], tables: [], sections: [], references: [], old: 0 };
  const { text } = await ctx.read();
  const tables = tablesIn(text);
  return {
    document: ctx.document,
    graphs: blocksOf(text).map((g) => ({ source: g.source, spec: g.spec, error: g.error, caption: g.caption, link: linkOf(g.spec, tables) })),
    tables: tables.map(({ name, caption, head, data, heading }) => ({ name, caption, head, data, heading })),
    sections: sectionsIn(text).map(({ level, text }) => ({ level, text })),
    references: referencesIn(text),
    old: graphsIn(text).filter((g) => g.spec).length,
  };
}

const MOVED = "The document changed while you were working. The list has been read again: try once more.";

/** The axis titles a table's columns suggest, where none are given. */
function suggested(spec) {
  const s = clean(spec);
  if (s.type === "pie" || s.type === "doughnut") return s;
  const t = readTable(s.data, s.type);
  return { ...s, x: s.x || (s.type === "scatter" ? "" : t.corner), y: s.y || (t.series.length === 1 && s.type !== "horizontal" ? t.series[0].name : "") };
}

/** Put a graph in: a numbered figure if it has a caption, citing `cite` (a reference's address). */
async function insertGraph(ctx, spec, { caption = "", cite = null, where = {} } = {}) {
  const source = blockOf(spec);
  await svgOf(spec, "light"); // says now if quickchart.io can't draw it
  let cap = caption.replace(/\s+/g, " ").trim().replace(/\.$/, "");
  const sources = {};
  if (cite) {
    if (!cap) cap = clean(spec).title || "Graph";
    cap += `. Data from [^data]`;
    sources.data = { url: cite };
  }
  const diagram = { kind: LANGUAGE, source, ...(cap ? { caption: cap } : {}) };
  try {
    return await ctx.insert("[[diagram:graph]]", { diagrams: { graph: diagram }, sources, ...where });
  } catch (e) {
    if (/kind must be one of/.test(e.message)) throw new Error("This version of QuickChart graphs needs a newer Simplesaurus. Update Simplesaurus, then try again.");
    throw e;
  }
}

/** Change graph `index`, if it is still the one the panel showed. */
async function changeGraph(ctx, index, was, next) {
  const n = await ctx.updateBlocks(LANGUAGE, (source, i) => (i === index && source.trim() === was.trim() ? next : undefined));
  if (!n && !(await ctx.blocks(LANGUAGE)).some((b, i) => i === index && b.source.trim() === was.trim())) throw new Error(MOVED);
}

async function removeGraph(ctx, index, was) {
  const d = await ctx.read();
  const g = blocksOf(d.text)[index];
  if (!g || g.source.trim() !== was.trim()) throw new Error(MOVED);
  // The block, and its caption paragraph if it has one.
  let to = g.to;
  if (g.caption) {
    const end = d.text.indexOf("\n\n", g.to + 2);
    to = end < 0 ? d.text.length : end;
  }
  const from = d.text.slice(0, g.from).replace(/\n+$/, "").length;
  await ctx.edit(d.version, [{ from, to, insert: "" }]);
}

/** Version 0.1's image links, as graphs: each one's title becomes its
 *  caption, so it is a numbered figure. One at a time, as each insert moves
 *  what comes after it. */
async function convert(ctx) {
  let n = 0;
  for (;;) {
    const d = await ctx.read();
    const g = graphsIn(d.text).find((x) => x.spec);
    if (!g) return n;
    const { title, ...spec } = g.spec;
    // The link's own paragraph goes; the graph is put in where it was.
    const from = d.text.slice(0, g.from).replace(/\n+$/, "").length;
    const alone = /^\n*$/.test(d.text.slice(g.to, d.text.indexOf("\n\n", g.to) < 0 ? d.text.length : d.text.indexOf("\n\n", g.to)));
    const edit = alone && /(^|\n\n)$/.test(d.text.slice(0, g.from)) ? { from, to: g.to } : { from: g.from, to: g.to };
    await ctx.edit(d.version, [{ ...edit, insert: "" }]);
    await insertGraph(ctx, spec, { caption: title, where: { at: edit.from } });
    n++;
  }
}

/** Graphs whose table changed, drawn again from it. */
async function refresh(ctx, only = null) {
  const { text } = await ctx.read();
  const tables = tablesIn(text);
  return ctx.updateBlocks(LANGUAGE, (source, i) => {
    if (only !== null && i !== only) return undefined;
    let spec;
    try {
      spec = specOfBlock(source);
    } catch {
      return undefined;
    }
    const t = spec.table && tables.find((x) => x.head === spec.table);
    return t && !same(t.data, spec.data) ? blockOf({ ...spec, data: t.data }) : undefined;
  });
}

async function panel(q, ctx) {
  if (q.do === "look") return look(ctx);
  if (q.do === "suggest") return { spec: suggested(q.spec) };
  if (q.do === "preview") {
    const svg = await svgOf(q.spec, q.theme === "dark" ? "dark" : "light");
    return { image: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}` };
  }
  if (q.do === "insert") {
    const sections = sectionsIn((await ctx.read()).text);
    let where = {};
    if (q.section) {
      const s = sections[q.section.index];
      if (!s || s.text !== q.section.text) throw new Error(MOVED);
      where = { section: s.text, nth: sections.slice(0, q.section.index + 1).filter((x) => x.text === s.text).length };
    }
    const r = await insertGraph(ctx, q.spec, { caption: q.caption ?? "", cite: q.cite ?? null, where });
    return { ...(await look(ctx)), added: Object.keys(r.figures ?? {}).length > 0 };
  }
  if (q.do === "update") {
    await changeGraph(ctx, q.index, q.source, blockOf(q.spec));
    return look(ctx);
  }
  if (q.do === "remove") {
    await removeGraph(ctx, q.index, q.source);
    return look(ctx);
  }
  if (q.do === "refresh") {
    await refresh(ctx, q.index ?? null);
    return look(ctx);
  }
  if (q.do === "convert") {
    await convert(ctx);
    return look(ctx);
  }
  throw new Error(`The panel asked for something unknown: ${q.do}`);
}

// ------------------------------------------------------------- commands

const KEYS = ["type", "title", "x", "y", "data", "table", "section", "after", "size", "values", "zero", "caption", "cite"];

async function add(ctx) {
  const a = {};
  for (const word of ctx.args) {
    const m = /^([a-z]+)=([\s\S]*)$/.exec(word);
    if (!m || !KEYS.includes(m[1])) throw new Error(`“${word}” isn't understood. Give key=value, with keys ${KEYS.join(", ")}.`);
    a[m[1]] = m[2];
  }
  if (a.type && !Object.hasOwn(TYPES, a.type)) throw new Error(`There's no type “${a.type}”. Use one of ${Object.keys(TYPES).join(", ")}.`);
  if (a.size && !Object.hasOwn(SIZES, a.size)) throw new Error(`There's no size “${a.size}”. Use one of ${Object.keys(SIZES).join(", ")}.`);
  for (const k of ["values", "zero"]) a[k] = /^(yes|true|1)$/i.test(a[k] ?? "");

  const { text } = await ctx.read();
  const tables = tablesIn(text);
  let where = a.section ? { section: a.section } : a.after ? { after: a.after } : {};
  let tableCaption = "";
  const { section, after, caption, cite, table, ...spec } = a;
  if (spec.data) spec.data = spec.data.replace(/\\n/g, "\n");
  else {
    let t;
    if (table) {
      const n = Number(table);
      t = Number.isInteger(n) ? tables[n - 1] : tables.find((x) => x.name.toLowerCase().includes(table.toLowerCase()) || x.head.toLowerCase() === table.toLowerCase());
      if (!t) throw new Error(`No table matches “${table}”. The tables with numbers are: ${tables.map((x, i) => `${i + 1}. ${x.name}`).join("; ") || "none"}.`);
    } else t = tables.at(-1);
    if (!t) return { message: "There's no table with numbers in this document. Give data=…, or open Tools → Graphs to paste some." };
    spec.data = t.data;
    spec.table = t.head;
    tableCaption = t.caption;
    // Just after its table, unless told where.
    if (!section && !after) where = { at: t.to };
  }
  let url = null;
  if (cite) {
    const r = referencesIn(text).find((x) => x.key === cite || x.key === cite.replace(/^\[\^|\]$/g, ""));
    if (!r) throw new Error(`There's no reference [^${cite}] with an address in this document. References: ${referencesIn(text).map((x) => x.key).join(", ") || "none"}.`);
    url = r.url;
  }
  // A figure's caption names it, so its title isn't drawn on it as well.
  const named = caption ?? (spec.title || tableCaption);
  if (named && spec.title === named) delete spec.title;
  const r = await insertGraph(ctx, suggested(spec), { caption: named, cite: url, where });
  const fig = Object.values(r.figures ?? {})[0];
  return { message: `${TYPES[clean(spec).type]} added${fig ? ` as a figure: refer to it with [[fig:${fig}]]` : ""}.` };
}

async function update(ctx) {
  const n = await refresh(ctx);
  const c = await convert(ctx);
  const parts = [n && `${n} graph${n === 1 ? "" : "s"} updated from ${n === 1 ? "its table" : "their tables"}`, c && `${c} old image link${c === 1 ? "" : "s"} made into graphs you can edit`].filter(Boolean);
  return { message: parts.length ? `${parts.join("; ")}.` : "Every graph is up to date with its table." };
}

addon({
  init: (p) => {
    storage = p.storage ?? null;
  },
  blocks: { [LANGUAGE]: draw },
  commands: { add, update },
  panel,
});

