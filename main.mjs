import { addon } from "./sdk.mjs";
import { HOST, SIZES, TYPES, clean, configOf, graphsIn, markdownOf, sectionsIn, tablesIn, urlOf, suggest } from "./chart.mjs";

/** Ask quickchart.io for a picture; what went wrong in plain words if it can't. */
async function picture(url, init) {
  let r;
  try {
    r = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new Error("quickchart.io can't be reached. Check your internet connection and try again.");
  }
  const bytes = Buffer.from(await r.arrayBuffer());
  if (r.status === 429) throw new Error("quickchart.io is limiting how often it draws for you. Wait a minute and try again.");
  const why = r.headers.get("x-quickchart-error");
  if (why || !r.ok || !r.headers.get("content-type")?.startsWith("image/")) throw new Error(`quickchart.io couldn't draw it: ${why ?? `error ${r.status}`}`);
  return bytes;
}

/** A preview is sent in the request's body, which quickchart.io doesn't log as it may an address. */
async function preview(spec) {
  urlOf(spec); // says if it is too long to be a link
  const [width, height] = SIZES[clean(spec).size];
  const body = JSON.stringify({ version: "4", format: "png", backgroundColor: "white", width, height, chart: configOf(spec) });
  const png = await picture(HOST, { method: "POST", headers: { "content-type": "application/json" }, body });
  return `data:image/png;base64,${png.toString("base64")}`;
}

/** The Markdown for a graph, once its link is known to work. */
async function checked(spec) {
  const markdown = markdownOf(spec);
  await picture(urlOf(spec));
  return markdown;
}

async function look(ctx) {
  if (!ctx.document) return { document: null, graphs: [], tables: [], sections: [] };
  const { text } = await ctx.read();
  return {
    document: ctx.document,
    graphs: graphsIn(text).map(({ alt, url, spec }) => ({ alt, url, spec })),
    tables: tablesIn(text).map(({ name, data }) => ({ name, data })),
    sections: sectionsIn(text).map(({ level, text }) => ({ level, text })),
  };
}

const MOVED = "The document changed. Look at the list again and retry.";

async function panel(q, ctx) {
  if (q.do === "look") return look(ctx);
  if (q.do === "suggest") return { types: suggest(q.data) };
  if (q.do === "preview") return { image: await preview(q.spec) };
  if (q.do === "insert") {
    const markdown = await checked(q.spec);
    let at = null;
    if (q.section) {
      const s = sectionsIn((await ctx.read()).text)[q.section.index];
      if (!s || s.text !== q.section.text) throw new Error(MOVED);
      at = s.to;
    }
    await ctx.insert(markdown, { at });
    return look(ctx);
  }
  if (q.do === "update") {
    const markdown = await checked(q.spec);
    const d = await ctx.read();
    const g = graphsIn(d.text)[q.index];
    if (!g || g.url !== q.url) throw new Error(MOVED);
    await ctx.edit(d.version, [{ from: g.from, to: g.to, insert: markdown }]);
    return look(ctx);
  }
  throw new Error(`The panel asked for something unknown: ${q.do}`);
}

const KEYS = ["type", "title", "x", "y", "data", "section", "size", "values", "zero"];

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
  let at = null;
  if (a.data) a.data = a.data.replace(/\\n/g, "\n");
  else {
    const t = tablesIn(text).at(-1);
    if (!t) return { message: "There's no table with numbers in this document. To type or paste one, open Tools → Graphs." };
    a.data = t.data;
    at = t.to;
  }
  const { section, ...spec } = a;
  const where = section ? { section } : { at };
  const markdown = await checked(spec);
  // The text was read before the drawing was checked: an offset may have moved.
  if (at !== null && !section && (await ctx.read()).text !== text) throw new Error(MOVED);
  await ctx.insert(markdown, where);
  return { message: `${TYPES[clean(spec).type]} added.` };
}

addon({ commands: { add }, panel });
