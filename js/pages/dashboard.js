/* ============================================================
   AssignmentTracker — Dashboard view
============================================================ */

(function (global) {
  "use strict";

  app.route("/", renderDashboard);

  async function renderDashboard(root) {
    const [classes, assignments] = await Promise.all([
      atDb.listClasses(), atDb.listAssignments(),
    ]);
    const classMap = new Map(classes.map(function (c) { return [c.id, c]; }));

    // ---- Compute stats ----
    const today = app.todayISO();
    const todayCount = assignments.filter(function (a) {
      return a.dueDate === today && a.status !== "done";
    }).length;
    const weekCount = assignments.filter(function (a) {
      if (a.status === "done" || !a.dueDate) return false;
      const d = app.daysBetween(today, a.dueDate);
      return d >= 0 && d <= 7;
    }).length;
    const lateCount = assignments.filter(function (a) {
      if (a.status === "done" || !a.dueDate) return false;
      return app.daysBetween(today, a.dueDate) < 0;
    }).length;
    const doneCount = assignments.filter(function (a) { return a.status === "done"; }).length;

    const content = app.el("div", { class: "at-page" });

    // Page head
    content.appendChild(app.el("div", { class: "at-page-head" },
      app.el("div", null,
        app.el("h1", null, "Stay ", app.el("span", { class: "accent" }, "ahead.")),
        app.el("div", { class: "sub" }, sayHello() + " — here's what's on deck."),
      ),
    ));

    // Stats grid
    const stats = app.el("div", { class: "at-stats" });
    stats.appendChild(makeStat("Due today", todayCount, todayCount === 0 ? "All clear ☕" : "Knock these out", todayCount > 0 ? "warning" : "success"));
    stats.appendChild(makeStat("This week", weekCount, weekCount === 1 ? "1 assignment" : `${weekCount} assignments`, ""));
    stats.appendChild(makeStat("Late", lateCount, lateCount === 0 ? "Spotless" : "Get caught up", lateCount > 0 ? "danger" : "success"));
    stats.appendChild(makeStat("Done", doneCount, totalText(assignments.length, doneCount), "success"));
    content.appendChild(stats);

    // ---- Due today section ----
    const dueToday = assignments
      .filter(function (a) { return a.dueDate === today && a.status !== "done"; })
      .sort(app.smartSort);
    if (dueToday.length > 0) {
      content.appendChild(makeSection(
        "Due today",
        dueToday.length + (dueToday.length === 1 ? " thing" : " things"),
        dueToday, classMap,
      ));
    }

    // ---- Late section ----
    const late = assignments
      .filter(function (a) {
        if (a.status === "done" || !a.dueDate) return false;
        return app.daysBetween(today, a.dueDate) < 0;
      })
      .sort(app.smartSort);
    if (late.length > 0) {
      content.appendChild(makeSection(
        "Late",
        late.length + " overdue",
        late, classMap,
      ));
    }

    // ---- Upcoming this week ----
    const upcoming = assignments
      .filter(function (a) {
        if (a.status === "done" || !a.dueDate) return false;
        const d = app.daysBetween(today, a.dueDate);
        return d >= 1 && d <= 7;
      })
      .sort(app.smartSort);
    if (upcoming.length > 0) {
      content.appendChild(makeSection(
        "Coming up this week",
        upcoming.length + (upcoming.length === 1 ? " assignment" : " assignments"),
        upcoming, classMap,
      ));
    }

    // ---- Beyond this week ----
    const beyond = assignments
      .filter(function (a) {
        if (a.status === "done" || !a.dueDate) return false;
        return app.daysBetween(today, a.dueDate) > 7;
      })
      .sort(app.smartSort)
      .slice(0, 6);
    if (beyond.length > 0) {
      content.appendChild(makeSection(
        "Later",
        "next " + beyond.length,
        beyond, classMap,
      ));
    }

    // Empty state
    if (!assignments.length || (dueToday.length + late.length + upcoming.length + beyond.length) === 0) {
      content.appendChild(app.el("div", { class: "at-empty" },
        app.el("h3", null, assignments.length === 0 ? "Nothing tracked yet." : "All caught up."),
        app.el("p", null,
          assignments.length === 0
            ? "Add your first assignment — class, due date, weight. Track everything in one spot."
            : "No upcoming work and no overdue items. Take a break or knock out a future assignment early."),
        app.el("a", { class: "at-btn primary large", href: "#/new" }, "+ Add an assignment"),
      ));
    }

    root.appendChild(app.makeShell({ activeTab: "dashboard", content: content }));
  }

  function makeStat(label, value, meta, kind) {
    return app.el("div", { class: "at-stat" + (kind ? " " + kind : "") },
      app.el("div", { class: "at-stat-label", text: label }),
      app.el("div", { class: "at-stat-value", text: String(value) }),
      app.el("div", { class: "at-stat-meta", text: meta }),
    );
  }

  function makeSection(title, meta, assignments, classMap) {
    const section = app.el("div", { class: "at-section" });
    section.appendChild(app.el("div", { class: "at-section-head" },
      app.el("div", { class: "at-section-title", text: title }),
      app.el("div", { class: "at-section-meta", text: meta }),
    ));
    const list = app.el("div", { class: "at-assignment-list" });
    assignments.forEach(function (a) {
      list.appendChild(makeAssignmentRow(a, classMap.get(a.classId)));
    });
    section.appendChild(list);
    return section;
  }

  function makeAssignmentRow(a, klass) {
    const isLate = a.dueDate && a.status !== "done" && app.daysBetween(app.todayISO(), a.dueDate) < 0;
    const row = app.el("div", {
      class: "at-assignment" + (a.status === "done" ? " done" : "") + (isLate ? " late" : ""),
      onclick: function (e) {
        if (e.target.classList.contains("at-checkbox")) return;
        app.navigate("#/edit/" + a.id);
      },
    });

    // Color stripe
    row.appendChild(app.el("div", {
      class: "at-class-stripe",
      style: { background: (klass && klass.color) || "#777" },
    }));

    // Checkbox
    const cb = app.el("button", {
      class: "at-checkbox" + (a.status === "done" ? " checked" : ""),
      "aria-label": "Toggle done",
    });
    cb.addEventListener("click", async function (e) {
      e.stopPropagation();
      const newStatus = a.status === "done" ? "notStarted" : "done";
      await atDb.setStatus(a.id, newStatus);
      app.toast(newStatus === "done" ? "Marked done ✓" : "Marked not done");
      app.render();
    });
    row.appendChild(cb);

    // Body
    const body = app.el("div", { class: "at-a-body" });
    body.appendChild(app.el("div", { class: "at-a-title", text: a.title || "(no title)" }));

    const meta = app.el("div", { class: "at-a-meta" });
    if (klass) {
      meta.appendChild(app.el("span", {
        class: "at-class-chip",
        style: {
          background: klass.color + "26",   // hex + alpha "26" ≈ 15%
          color: klass.color,
        },
        text: klass.name,
      }));
    }
    if (a.priority && a.priority !== "low") {
      meta.appendChild(app.el("span", { class: "at-priority-chip " + a.priority, text: a.priority }));
    }
    if (a.estimatedHours) {
      meta.appendChild(app.el("span", { text: "~" + a.estimatedHours + "h" }));
    }
    body.appendChild(meta);
    row.appendChild(body);

    // Weight
    if (a.weightInClass || a.pointsTotal) {
      const w = app.el("div", { class: "at-a-weight" });
      if (a.weightInClass) {
        w.appendChild(app.el("strong", null, a.weightInClass + "%"));
        w.appendChild(app.el("span", { text: "of grade" }));
      } else if (a.pointsTotal) {
        w.appendChild(app.el("strong", null, a.pointsTotal + " pts"));
      }
      row.appendChild(w);
    } else {
      row.appendChild(app.el("div"));
    }

    // Due
    const rel = app.relativeDue(a.dueDate);
    const due = app.el("div", { class: "at-a-weight" },
      app.el("strong", { class: "at-a-due", text: rel.label }),
      a.dueDate ? app.el("span", { class: "at-a-due-meta", text: app.formatDateLong(a.dueDate) }) : null,
    );
    row.appendChild(due);

    // Edit hint
    row.appendChild(app.el("div", { class: "at-icon-btn", "aria-hidden": "true" }, "›"));

    return row;
  }

  function sayHello() {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  }

  function totalText(total, done) {
    if (total === 0) return "Nothing yet";
    return done + " of " + total + " complete";
  }

  // Expose for other pages to reuse
  global.makeAssignmentRow = makeAssignmentRow;
})(window);
