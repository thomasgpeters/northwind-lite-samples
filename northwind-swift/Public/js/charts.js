import { compact, h, round, table } from "./kit.js";

const tip = document.getElementById("tip");
function hint(text) {
  const show = (event) => {
    const box = event.currentTarget.querySelector("i").getBoundingClientRect();
    tip.textContent = text;
    tip.style.left = `${box.left + box.width / 2}px`;
    tip.style.top = `${box.top}px`;
    tip.hidden = false;
  };
  const hide = () => { tip.hidden = true; };
  return { onmouseenter: show, onfocus: show, onmouseleave: hide, onblur: hide };
}

const month = (value, style) =>
  new Date(`${value}-01T00:00:00Z`).toLocaleDateString("en-US", { month: style, year: style === "long" ? "numeric" : undefined, timeZone: "UTC" });

/** Sales of the last twelve months. The highest and the current month carry their number. */
export function monthChart(rows) {
  const top = Math.max(...rows.map((row) => row.sales), 1);
  const named = new Set([rows.findIndex((row) => row.sales === top), rows.length - 1]);
  const bars = rows.map((row, at) => {
    const text = `${month(row.month, "long")}: ${round(row.sales)}`;
    return h("button", { type: "button", "aria-label": text, ...hint(text) },
      named.has(at) ? h("b", {}, compact(row.sales)) : null,
      h("i", { style: `height:${(row.sales / top) * 85}%` }));
  });
  return h("div", {}, h("div", { class: "columns" }, bars),
    h("div", { class: "months", "aria-hidden": "true" }, rows.map((row) => h("span", {}, month(row.month, "short")))),
    h("details", { class: "mt-3 small" }, h("summary", { class: "soft" }, "Show as a table"),
      table([["Month", (row) => month(row.month, "long")], ["Sales", (row) => round(row.sales), "num"]], rows)));
}

export function bestChart(rows) {
  const top = Math.max(...rows.map((row) => row.sales), 1);
  return h("div", {}, rows.map((row) => h("div", { class: "bar" }, h("div", {}, row.name),
    h("span", {}, h("i", { style: `width:${(row.sales / top) * 72}%` }), compact(row.sales)))));
}
