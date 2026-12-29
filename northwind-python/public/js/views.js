import { bestChart, monthChart } from "./charts.js";
import { api, day, h, money, round, status, table, title } from "./kit.js";

const panel = (heading, ...content) => h("section", { class: "panel" }, heading ? h("h2", {}, heading) : null, ...content);

export async function dashboard() {
  const s = await api("summary");
  const tile = (name, value, note, link) => h("div", { class: "col-6 col-lg" }, h("div", { class: "panel tile" },
    h("div", { class: "soft" }, name), h("div", { class: "figure" }, value), h("a", { class: "small", href: link }, note)));
  return [title("Dashboard"),
    h("div", { class: "row g-3 mb-3" },
      tile("Sales, last 30 days", round(s.sales30), "See the orders", "#orders"),
      tile("Orders to ship", String(s.openOrders), "See open orders", "#orders/Open"),
      tile("Customers", String(s.customers), "See the customers", "#customers"),
      tile("Products to reorder", String(s.toReorder), "See the products", "#products/reorder"),
      tile("Purchase orders open", String(s.openPurchaseOrders), "See purchasing", "#purchasing")),
    h("div", { class: "row g-3" },
      h("div", { class: "col-lg-7" }, panel("Sales by month", monthChart(s.months))),
      h("div", { class: "col-lg-5" }, panel("Best products, last 12 months", bestChart(s.best))))];
}

export async function orders(state = "") {
  const list = h("div", { "aria-live": "polite" });
  const search = h("input", { class: "form-control", type: "search", placeholder: "Customer, country or order number", "aria-label": "Search orders" });
  const filter = h("select", { class: "form-select w-auto", "aria-label": "Status" },
    ["", "Open", "Late", "Shipped"].map((word) => h("option", { value: word, selected: word === state }, word || "All orders")));
  let asked = 0;
  const load = async (page) => {
    const mine = ++asked;
    const found = await api(`orders?${new URLSearchParams({ search: search.value, status: filter.value, page })}`);
    if (mine !== asked) return;
    const step = (text, to) => h("button", { class: "btn btn-line btn-sm", type: "button", disabled: to < 1 || to > found.pages, onclick: () => load(to) }, text);
    list.replaceChildren(found.count === 0 ? h("p", { class: "soft m-0" }, "No orders match.") : table([
      ["Order", (o) => h("a", { href: `#order/${o.orderid}` }, String(o.orderid))],
      ["Customer", (o) => o.companyname], ["Country", (o) => o.country], ["Ordered", (o) => day(o.orderdate)],
      ["Status", (o) => status(o.status)], ["Total", (o) => money(o.total), "num"]], found.rows),
    h("div", { class: "d-flex align-items-center gap-2 mt-3" }, step("Previous", page - 1), step("Next", page + 1),
      h("span", { class: "soft small" }, `Page ${page} of ${found.pages}, ${found.count} orders`)));
  };
  search.addEventListener("input", () => load(1));
  filter.addEventListener("change", () => load(1));
  await load(1);
  return [title("Orders"), panel(null, h("div", { class: "d-flex gap-2 mb-3" }, search, filter), list)];
}

export async function order(id, note) {
  let o = await api(`orders/${id}`);
  const box = h("div");
  const draw = (message) => {
    const ship = async () => {
      try { o = await api(`orders/${id}/ship`, {}); draw("The order is on its way."); }
      catch (error) { alert(error.message); }
    };
    const fact = (name, value) => h("div", { class: "col-6 col-lg-3" }, h("div", { class: "soft small" }, name), value || "–");
    box.replaceChildren(
      title(`Order ${o.orderid}`, o.shippeddate ? "" : h("button", { class: "btn btn-go", type: "button", onclick: ship }, "Ship this order")),
      message ? h("p", { class: "message good", role: "status" }, message) : "",
      h("div", { class: "mb-3" }, panel(null, h("div", { class: "row g-3" },
        fact("Customer", o.companyname), fact("Contact", o.contactname), fact("Ships to", [o.shipcity, o.shipcountry].filter(Boolean).join(", ")), fact("Status", status(o.status)),
        fact("Ordered", day(o.orderdate)), fact("Required", day(o.requireddate)), fact("Shipped", day(o.shippeddate)), fact("Taken by", o.employee)))),
      panel("Products", table([
        ["Product", (l) => l.productname], ["Price", (l) => money(l.unitprice), "num"], ["Quantity", (l) => String(l.quantity), "num"],
        ["Discount", (l) => (l.discount ? `${Math.round(l.discount * 100)}%` : "–"), "num"], ["Amount", (l) => money(l.amount), "num"]], o.lines),
      h("p", { class: "figure text-end mt-3 mb-0" }, money(o.lines.reduce((sum, l) => sum + l.amount, 0)))));
  };
  draw(note === "new" ? "The order is saved, and the stock is updated." : note?.startsWith("new+") ? `The order is saved, and the stock is updated. ${note.slice(4)} purchase order${note === "new+1" ? " was" : "s were"} made for products that ran low.` : null);
  return [box];
}

export async function customers() {
  const rows = await api("customers");
  return [title("Customers"), panel(null, table([
    ["Customer", (c) => c.companyname], ["Contact", (c) => c.contactname], ["City", (c) => c.city], ["Country", (c) => c.country],
    ["Orders", (c) => String(c.orders), "num"], ["Sales", (c) => round(c.sales), "num"]], rows))];
}

export async function products(only) {
  const all = await api("products");
  const rows = only === "reorder" ? all.filter((p) => p.reorder) : all;
  const state = (p) => status(p.discontinued ? "Ended" : p.reorder ? "Reorder" : "Fine");
  return [title(only ? "Products to reorder" : "Products", only ? h("a", { href: "#products" }, "Show all products") : ""), panel(null, table([
    ["Product", (p) => p.productname], ["Category", (p) => p.categoryname], ["Sold as", (p) => p.quantityperunit],
    ["Price", (p) => money(p.unitprice), "num"], ["In stock", (p) => String(p.unitsinstock), "num"], ["Status", state]], rows))];
}

export async function create() {
  const [who, what] = await Promise.all([api("customers"), api("products")]);
  const goods = what.filter((p) => !p.discontinued && p.unitsinstock > 0);
  const customer = h("select", { class: "form-select", id: "customer" }, h("option", { value: "" }, "Choose a customer"),
    who.map((c) => h("option", { value: c.customerid }, c.companyname)));
  const lines = h("div"), total = h("div", { class: "figure" }), problem = h("p", { class: "message", role: "alert", hidden: true });
  const chosen = () => [...lines.children].map((row) => ({
    productId: row.querySelector("select").value, quantity: Number(row.querySelector("input").value) }));
  const count = () => {
    total.textContent = money(chosen().reduce((sum, l) => sum + (goods.find((p) => p.productid === Number(l.productId))?.unitprice ?? 0) * l.quantity, 0));
  };
  const add = () => {
    const row = h("div", { class: "row g-2 mb-2" },
      h("div", { class: "col" }, h("select", { class: "form-select", "aria-label": "Product", onchange: count }, h("option", { value: "" }, "Choose a product"),
        goods.map((p) => h("option", { value: p.productid }, `${p.productname}, ${money(p.unitprice)}, ${p.unitsinstock} in stock`)))),
      h("div", { class: "col-3 col-md-2" }, h("input", { class: "form-control", type: "number", min: 1, value: 1, "aria-label": "Quantity", oninput: count })),
      h("div", { class: "col-auto" }, h("button", { class: "btn btn-line", type: "button", onclick: () => { row.remove(); count(); } }, "Remove")));
    lines.append(row);
  };
  const save = async (event) => {
    event.preventDefault();
    try {
      const made = await api("orders", { customerId: customer.value, lines: chosen() });
      location.hash = `#order/${made.orderid}/${made.refills ? `new+${made.refills}` : "new"}`;
    } catch (error) { problem.textContent = error.message; problem.hidden = false; }
  };
  add(); count();
  return [title("New order"), h("form", { onsubmit: save, novalidate: true }, panel(null, problem,
    h("label", { class: "form-label", for: "customer" }, "Customer"), customer,
    h("div", { class: "form-label mt-3" }, "Products"), lines,
    h("button", { class: "btn btn-line btn-sm", type: "button", onclick: add }, "Add another product"),
    h("div", { class: "d-flex justify-content-between align-items-end mt-4" }, h("div", {}, h("div", { class: "soft" }, "Total"), total),
      h("button", { class: "btn btn-go", type: "submit" }, "Save order"))))];
}

export async function purchasing() {
  const list = h("div");
  const draw = async (note) => {
    const rows = await api("purchase-orders");
    const receive = async (id) => {
      try { await api(`purchase-orders/${id}/receive`, {}); await draw("The goods are in stock."); }
      catch (error) { alert(error.message); }
    };
    list.replaceChildren(
      note ? h("p", { class: "message good", role: "status" }, note) : "",
      panel(null, rows.length === 0 ? h("p", { class: "soft m-0" }, "No purchase orders.") : table([
        ["Order", (po) => String(po.poid)], ["Supplier", (po) => po.supplier], ["Made", (po) => day(po.orderdate)],
        ["Buys", (po) => po.items], ["Why", (po) => po.reason], ["Status", (po) => status(po.status)],
        ["", (po) => (po.receiveddate ? day(po.receiveddate) : h("button", { class: "btn btn-go btn-sm", type: "button", onclick: () => receive(po.poid) }, "Receive"))]], rows)));
  };
  await draw();
  return [title("Purchasing"), h("p", { class: "soft" }, "A purchase order is made by itself when an order takes a product to its reorder level. Receive it when the goods arrive."), list];
}
