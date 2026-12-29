// Small helpers that every view uses.

/** An element. Text goes in as text, never as HTML. */
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (value === true) node.setAttribute(name, "");
    else if (value !== false && value != null) node.setAttribute(name, value);
  }
  node.append(...children.flat().filter((child) => child != null));
  return node;
}

export async function api(path, body) {
  const answer = await fetch(`/api/${path}`, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await answer.json();
  if (!answer.ok) throw new Error(data.error);
  return data;
}

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const short = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 0 });
export const money = (value) => dollars.format(value);
export const round = (value) => whole.format(value);
export const compact = (value) => short.format(value);
export const day = (value) => value
  ? new Date(`${value}T00:00:00Z`).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";

export const status = (word) => h("span", { class: `status ${word.toLowerCase().split(" ")[0]}` }, word);
export const title = (text, ...right) =>
  h("div", { class: "d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3" }, h("h1", {}, text), ...right);

/** columns: [heading, row => text or element, class] */
export function table(columns, rows) {
  return h("div", { class: "table-responsive" }, h("table", { class: "table" },
    h("thead", {}, h("tr", {}, columns.map(([name, , kind]) => h("th", { scope: "col", class: kind }, name)))),
    h("tbody", {}, rows.map((row) => h("tr", {}, columns.map(([, cell, kind]) => h("td", { class: kind }, cell(row))))))));
}
