// The theme is set before the page is drawn, and remembered in this browser.
(() => {
  const saved = localStorage.getItem("northwind-theme") || "base";
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const use = (theme) => {
    document.documentElement.dataset.theme = theme;
    // Bootstrap's own parts (arrows of the lists, for example) follow
    document.documentElement.dataset.bsTheme = theme === "dark" || (theme === "base" && dark.matches) ? "dark" : "light";
  };
  use(saved);
  addEventListener("DOMContentLoaded", () => {
    const choice = document.getElementById("theme");
    choice.value = saved;
    choice.addEventListener("change", () => {
      use(choice.value);
      localStorage.setItem("northwind-theme", choice.value);
    });
  });
})();
