// Shows the view that the address asks for: #orders, #order/10248, ...
import { h } from "./kit.js";
import * as views from "./views.js";

const routes = { dashboard: views.dashboard, orders: views.orders, order: views.order, customers: views.customers, products: views.products, purchasing: views.purchasing, new: views.create };
const view = document.getElementById("view");
let shown = 0;

async function show() {
  const mine = ++shown;
  const [name, ...rest] = location.hash.slice(1).split("/").map(decodeURIComponent);
  const page = Object.hasOwn(routes, name) ? name : "dashboard";
  document.getElementById("tip").hidden = true;
  for (const link of document.querySelectorAll("nav a")) {
    if (link.hash === `#${page === "order" ? "orders" : page}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  let content;
  try { content = await routes[page](...rest); }
  catch (error) { content = [h("p", { class: "message", role: "alert" }, error.message || "Northwind does not answer.")]; }
  if (mine !== shown) return;
  view.replaceChildren(...content);
  scrollTo(0, 0);
}

addEventListener("hashchange", show);
show();
