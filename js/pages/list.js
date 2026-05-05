/* ============================================================
   AssignmentTracker — All-assignments list view
============================================================ */

(function (global) {
  "use strict";

  app.route("/all", renderList);

  let state = {
    classFilter: "all",
    statusFilter: "open",   // open | all | done | late
    sortBy: "smart",        // smart | due | priority | class
  };

  async function renderList(root) {
    const [classes, assignments] = await Promise.all([
      atDb.listClasses(), atDb.listAssignments(),
    ]);
    const classMap = new Map(classes.map(function (c) { return [c.id, c]; }));

    const content = app.el("div", { class: "at-page" });

    content.appendChild(app.el("div", { class: "at-page-head" },
      app.el("div", null,
        app.el("h1", null, "All ", app.el("span", { class: "accent" }, "assignments.")),
        app.el("div", { class: "sub", text: assignments.length + " total · " + classes.length + " classes" }),
      ),
    ));

    // Filters
    const filters = app.el("div", { class: "at-filters" });
    filters.appendChild(makeChip("status", "open",  "Open",     state));
    filters.appendChild(makeChip("status", "late",  "Late",     state));
    filters.appendChild(makeChip("status", "done",  "Done",     state));
    filters.appendChild(makeChip("status", "all",   "All",      state));
    filters.appendChild(spacer());
    filters.appendChild(makeChip("classFilter", "all", "All classes", state));
    classes.forEach(function (c) {
      filters.appendChild(makeChip("classFilter", c.id, c.name, state, c.color));
    });
    filters.appendChild(spacer());
    filters.appendChild(makeChip("sortBy", "smart",    "Smart sort", state));
    filters.appendChild(makeChip("sortBy", "due",      "By due date", state));
    filters.appendChild(makeChip("sortBy", "priority", "By priority", state));
    filters.appendChild(makeChip("sortBy", "class",    "By class", state));
    content.appendChild(filters);

    // Apply filters
    const today = app.todayISO();
    let filtered = assignments.filter(function (a) {
      if (state.classFilter !== "all" && a.classId !== state.classFilter) return false;
      if (state.statusFilter === "done" && a.status !== "done") return false;
      if (state.statusFilter === "open" && a.status === "done") return false;
      if (state.statusFilter === "late") {
        if (a.status === "done" || !a.dueDate) return false;
        if (app.daysBetween(today, a.dueDate) >= 0) return false;
      }
      return true;
    });

    if (state.sortBy === "smart") {
      filtered.sort(app.smartSort);
    } else if (state.sortBy === "due") {
      filtered.sort(function (a, b) {
        if (!a.dueDate && b.dueDate) return 1;
        if (a.dueDate && !b.dueDate) return -1;
        if (!a.dueDate && !b.dueDate) return 0;
        return a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0;
      });
    } else if (state.sortBy === "priority") {
      filtered.sort(function (a, b) {
        return (app.PRIORITY_RANK[a.priority] || 1) - (app.PRIORITY_RANK[b.priority] || 1);
      });
    } else if (state.sortBy === "class") {
      filtered.sort(function (a, b) {
        const ca = (classMap.get(a.classId) || {}).name || "";
        const cb = (classMap.get(b.classId) || {}).name || "";
        if (ca !== cb) return ca < cb ? -1 : 1;
        return app.smartSort(a, b);
      });
    }

    // Render rows
    if (!filtered.length) {
      content.appendChild(app.el("div", { class: "at-empty" },
        app.el("h3", null, "No matches"),
        app.el("p", null, "Adjust your filters or add a new assignment."),
        app.el("a", { class: "at-btn primary", href: "#/new" }, "+ Add an assignment"),
      ));
    } else {
      const list = app.el("div", { class: "at-assignment-list" });
      filtered.forEach(function (a) {
        list.appendChild(global.makeAssignmentRow(a, classMap.get(a.classId)));
      });
      content.appendChild(list);
    }

    root.appendChild(app.makeShell({ activeTab: "list", content: content }));
  }

  function makeChip(key, value, label, state, color) {
    const isActive = state[key] === value;
    const chip = app.el("button", { class: "at-filter-chip" + (isActive ? " active" : "") }, label);
    if (color && isActive) {
      chip.style.borderColor = color;
      chip.style.color = "white";
      chip.style.background = color + "30";
    }
    chip.addEventListener("click", function () {
      state[key] = value;
      app.render();
    });
    return chip;
  }

  function spacer() {
    return app.el("div", { style: { width: "1px", background: "var(--border)", margin: "0 4px" } });
  }
})(window);
