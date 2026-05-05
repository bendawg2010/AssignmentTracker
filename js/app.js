/* ============================================================
   AssignmentTracker — app shell, router, helpers
============================================================ */

(function (global) {
  "use strict";

  // ---------- DOM helpers ----------

  function el(tag, attrs) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        if (k === "class") e.className = attrs[k];
        else if (k === "text") e.textContent = attrs[k];
        else if (k.startsWith("on")) e.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        else if (k === "style" && typeof attrs[k] === "object") {
          for (const s in attrs[k]) e.style[s] = attrs[k][s];
        }
        else e.setAttribute(k, attrs[k]);
      }
    }
    for (let i = 2; i < arguments.length; i++) {
      const c = arguments[i];
      if (c == null || c === false) continue;
      if (Array.isArray(c)) {
        c.forEach(function (cc) {
          if (cc == null || cc === false) return;
          e.appendChild(cc instanceof Node ? cc : document.createTextNode(String(cc)));
        });
      } else {
        e.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
      }
    }
    return e;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function svg(viewBox, ...paths) {
    const ns = "http://www.w3.org/2000/svg";
    const s = document.createElementNS(ns, "svg");
    s.setAttribute("viewBox", viewBox);
    s.setAttribute("fill", "none");
    paths.forEach(function (p) {
      const path = document.createElementNS(ns, "path");
      for (const k in p) path.setAttribute(k, p[k]);
      s.appendChild(path);
    });
    return s;
  }

  // ---------- Toast ----------

  function toast(msg, kind) {
    const root = document.getElementById("toast-root");
    const t = el("div", { class: "at-toast" + (kind === "error" ? " error" : "") }, msg);
    root.appendChild(t);
    setTimeout(function () {
      t.style.transition = "opacity 0.2s, transform 0.2s";
      t.style.opacity = "0";
      t.style.transform = "translate(-50%, 16px)";
      setTimeout(function () { t.remove(); }, 220);
    }, 2200);
  }

  // ---------- Modal ----------

  function openModal(opts) {
    const root = document.getElementById("modal-root");
    clear(root);

    const backdrop = el("div", {
      class: "at-modal-backdrop",
      onclick: function (e) { if (e.target === backdrop) close(); },
    });
    const modal = el("div", { class: "at-modal" });

    const head = el("div", { class: "at-modal-head" });
    head.appendChild(el("div", { class: "at-modal-title", text: opts.title || "" }));
    const closeBtn = el("button", { class: "at-icon-btn", title: "Close", "aria-label": "Close" }, "×");
    closeBtn.style.fontSize = "22px";
    closeBtn.addEventListener("click", close);
    head.appendChild(closeBtn);
    modal.appendChild(head);

    const body = el("div");
    if (opts.body instanceof Node) body.appendChild(opts.body);
    else if (opts.body) body.textContent = opts.body;
    modal.appendChild(body);

    if (opts.actions && opts.actions.length) {
      const actions = el("div", { class: "at-modal-actions" });
      opts.actions.forEach(function (a) {
        const cls = "at-btn" + (a.kind === "primary" ? " primary" : "") + (a.kind === "danger" ? " danger" : "");
        const b = el("button", { class: cls, text: a.label });
        b.addEventListener("click", async function () {
          if (typeof a.onClick === "function") {
            const r = await a.onClick();
            if (r === false) return;
          }
          close();
        });
        actions.appendChild(b);
      });
      modal.appendChild(actions);
    }

    backdrop.appendChild(modal);
    root.appendChild(backdrop);

    const escHandler = function (e) { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", escHandler);

    function close() {
      document.removeEventListener("keydown", escHandler);
      backdrop.style.transition = "opacity 0.16s";
      backdrop.style.opacity = "0";
      setTimeout(function () { clear(root); }, 160);
    }

    return { close };
  }

  function confirmDialog(question, onYes) {
    openModal({
      title: "Are you sure?",
      body: el("p", { style: { color: "var(--text-muted)", margin: "0 0 8px", lineHeight: "1.5" } }, question),
      actions: [
        { label: "Cancel" },
        { label: "Delete", kind: "danger", onClick: onYes },
      ],
    });
  }

  // ---------- Date helpers ----------

  function todayISO() {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  }
  function isoToDate(iso) {
    if (!iso) return null;
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  function dateToISO(d) {
    return d.toISOString().slice(0, 10);
  }
  function daysBetween(a, b) {
    const ms = isoToDate(b) - isoToDate(a);
    return Math.round(ms / (1000 * 60 * 60 * 24));
  }
  function formatDate(iso) {
    const d = isoToDate(iso);
    if (!d) return "—";
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  function formatDateLong(iso) {
    const d = isoToDate(iso);
    if (!d) return "—";
    return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  }
  function relativeDue(iso) {
    if (!iso) return { label: "No date", className: "" };
    const t = todayISO();
    const diff = daysBetween(t, iso);
    if (diff < 0) return { label: `${-diff}d late`, className: "late" };
    if (diff === 0) return { label: "Today", className: "today" };
    if (diff === 1) return { label: "Tomorrow", className: "soon" };
    if (diff <= 7) return { label: `In ${diff}d`, className: "soon" };
    return { label: formatDate(iso), className: "" };
  }

  // ---------- Sort helpers ----------

  const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };
  function smartSort(a, b) {
    // Done last
    if (a.status === "done" && b.status !== "done") return 1;
    if (a.status !== "done" && b.status === "done") return -1;
    // Then by due date (no date last)
    if (!a.dueDate && b.dueDate) return 1;
    if (a.dueDate && !b.dueDate) return -1;
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
      return a.dueDate < b.dueDate ? -1 : 1;
    }
    // Then by priority
    return (PRIORITY_RANK[a.priority] || 1) - (PRIORITY_RANK[b.priority] || 1);
  }

  // ---------- Routing ----------

  const routes = [];
  function route(path, render) { routes.push({ path, render }); }

  function parseHash() {
    let h = location.hash || "#/";
    if (h[0] === "#") h = h.slice(1);
    if (!h.startsWith("/")) h = "/" + h;
    const q = h.indexOf("?");
    const path = q >= 0 ? h.slice(0, q) : h;
    const query = {};
    if (q >= 0) {
      h.slice(q + 1).split("&").forEach(function (kv) {
        const i = kv.indexOf("=");
        const k = decodeURIComponent(i < 0 ? kv : kv.slice(0, i));
        const v = decodeURIComponent(i < 0 ? "" : kv.slice(i + 1));
        query[k] = v;
      });
    }
    return { path, query };
  }

  function navigate(hash) {
    location.hash = hash;
  }

  async function render() {
    const { path } = parseHash();
    for (const r of routes) {
      const m = matchPath(r.path, path);
      if (m) {
        const root = document.getElementById("root");
        clear(root);
        try {
          await r.render(root, m, parseHash().query);
        } catch (err) {
          console.error(err);
          toast("Something broke", "error");
        }
        return;
      }
    }
    // 404 fallback
    const root = document.getElementById("root");
    clear(root);
    root.appendChild(makeShell({
      activeTab: "",
      content: el("div", { class: "at-page" },
        el("div", { class: "at-empty" },
          el("h3", null, "Page not found"),
          el("p", null, "Couldn’t find that route."),
          el("a", { class: "at-btn primary", href: "#/" }, "← Back to dashboard"),
        ),
      ),
    }));
  }

  function matchPath(template, actual) {
    const t = template.split("/").filter(Boolean);
    const a = actual.split("/").filter(Boolean);
    if (t.length !== a.length) return null;
    const params = {};
    for (let i = 0; i < t.length; i++) {
      if (t[i].startsWith(":")) params[t[i].slice(1)] = decodeURIComponent(a[i]);
      else if (t[i] !== a[i]) return null;
    }
    return params;
  }

  // ---------- Shell ----------

  const TABS = [
    { id: "dashboard", label: "Dashboard", path: "#/" },
    { id: "list",      label: "All",       path: "#/all" },
    { id: "calendar",  label: "Calendar",  path: "#/calendar" },
    { id: "classes",   label: "Classes",   path: "#/classes" },
  ];

  function makeShell(opts) {
    const wrapper = el("div");
    wrapper.appendChild(makeHeader(opts.activeTab));
    wrapper.appendChild(opts.content);
    wrapper.appendChild(makeFooter());
    return wrapper;
  }

  function makeHeader(activeTab) {
    const logoIcon = el("div", { class: "at-logo-icon" });
    const ns = "http://www.w3.org/2000/svg";
    const s = document.createElementNS(ns, "svg");
    s.setAttribute("width", "20"); s.setAttribute("height", "20");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none");
    const lines = document.createElementNS(ns, "path");
    lines.setAttribute("d", "M5 8h12M5 12h10M5 16h8");
    lines.setAttribute("stroke", "white"); lines.setAttribute("stroke-width", "2.4");
    lines.setAttribute("stroke-linecap", "round");
    s.appendChild(lines);
    const dot = document.createElementNS(ns, "circle");
    dot.setAttribute("cx", "20"); dot.setAttribute("cy", "8");
    dot.setAttribute("r", "1.6"); dot.setAttribute("fill", "#FFD166");
    s.appendChild(dot);
    logoIcon.appendChild(s);

    const logo = el("a", { class: "at-logo", href: "#/" }, logoIcon, "AssignmentTracker");

    const tabs = el("div", { class: "at-tabs" });
    TABS.forEach(function (t) {
      const cls = "at-tab" + (t.id === activeTab ? " active" : "");
      tabs.appendChild(el("a", { class: cls, href: t.path, text: t.label }));
    });

    const actions = el("div", { class: "at-actions" });
    const addBtn = el("button", { class: "at-btn primary" }, "+ New assignment");
    addBtn.addEventListener("click", function () { navigate("#/new"); });
    actions.appendChild(addBtn);

    return el("header", { class: "at-header" }, logo, tabs, actions);
  }

  function makeFooter() {
    return el("footer", { class: "at-footer" },
      el("div", null, "© AssignmentTracker · MIT licensed · ",
        el("a", { href: "https://github.com/bendawg2010/AssignmentTracker", target: "_blank", rel: "noopener" }, "open source")),
      el("div", null,
        el("a", { href: "https://github.com/sponsors/bendawg2010", target: "_blank", rel: "noopener" }, "Sponsor"),
        " · ",
        el("a", { href: "https://cash.app/$Dryeetsolutions", target: "_blank", rel: "noopener" }, "Tip $1"),
        " · ",
        el("a", { href: "#/", onclick: async function (e) {
          e.preventDefault();
          const data = await atDb.exportAll();
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = el("a", { href: url, download: "assignment-tracker-backup.json" });
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          toast("Backup downloaded");
        }}, "Export backup"),
      ),
    );
  }

  // ---------- Boot ----------

  async function boot() {
    await atDb.seedIfEmpty();
    window.addEventListener("hashchange", render);
    document.addEventListener("keydown", function (e) {
      const tag = (e.target && e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        navigate("#/new");
      }
    });
    await render();
  }

  global.app = {
    el, clear, svg,
    toast, openModal, confirmDialog,
    navigate, route, render,
    parseHash,
    todayISO, isoToDate, dateToISO, daysBetween, formatDate, formatDateLong, relativeDue,
    smartSort, PRIORITY_RANK,
    makeShell,
    boot,
  };
})(window);
