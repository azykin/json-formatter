try {
  document.documentElement.dataset.theme = localStorage.getItem("bracekit-theme") === "dark" ? "dark" : "light";
} catch (_) { document.documentElement.dataset.theme = "light"; }
