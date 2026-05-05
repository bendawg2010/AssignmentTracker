/* ============================================================
   AssignmentTracker — Calendar view (monthly grid)
============================================================ */

(function (global) {
  "use strict";

  app.route("/calendar", renderCalendar);

  let viewMonth = null; // {year, month} (month is 0-indexed)

  async function renderCalendar(root) {
    const [classes, assignments] = await Promise.all([
      atDb.listClasses(), atDb.listAssignments(),
    ]);
    const classMap = new Map(classes.map(function (c) { return [c.id, c]; }));

    if (!viewMonth) {
      const now = new Date();
      viewMonth = { year: now.getFullYear(), month: now.getMonth() };
    }

    const content = app.el("div", { class: "at-page" });
    content.appendChild(app.el("div", { class: "at-page-head" },
      app.el("div", null,
        app.el("h1", null, "Month ", app.el("span", { class: "accent" }, "view.")),
        app.el("div", { class: "sub", text: "See every due date at a glance." }),
      ),
    ));

    // Toolbar
    const cal = app.el("div", { class: "at-calendar" });
    const toolbar = app.el("div", { class: "at-cal-toolbar" });

    const prevBtn = app.el("button", { class: "at-btn ghost" }, "‹");
    prevBtn.addEventListener("click", function () {
      let m = viewMonth.month - 1;
      let y = viewMonth.year;
      if (m < 0) { m = 11; y -= 1; }
      viewMonth = { year: y, month: m };
      app.render();
    });

    const nextBtn = app.el("button", { class: "at-btn ghost" }, "›");
    nextBtn.addEventListener("click", function () {
      let m = viewMonth.month + 1;
      let y = viewMonth.year;
      if (m > 11) { m = 0; y += 1; }
      viewMonth = { year: y, month: m };
      app.render();
    });

    const todayBtn = app.el("button", { class: "at-btn small" }, "Today");
    todayBtn.addEventListener("click", function () {
      const n = new Date();
      viewMonth = { year: n.getFullYear(), month: n.getMonth() };
      app.render();
    });

    const monthName = new Date(viewMonth.year, viewMonth.month, 1)
      .toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const title = app.el("div", { class: "at-cal-month", text: monthName });

    const left = app.el("div", { style: { display: "flex", gap: "10px", alignItems: "center" } }, prevBtn, title, nextBtn);
    toolbar.appendChild(left);
    toolbar.appendChild(todayBtn);
    cal.appendChild(toolbar);

    // Grid
    const grid = app.el("div", { class: "at-cal-grid" });
    ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach(function (d) {
      grid.appendChild(app.el("div", { class: "at-cal-dow", text: d }));
    });

    const first = new Date(viewMonth.year, viewMonth.month, 1);
    const startDay = first.getDay(); // 0=Sun
    const daysInMonth = new Date(viewMonth.year, viewMonth.month + 1, 0).getDate();
    const daysInPrev = new Date(viewMonth.year, viewMonth.month, 0).getDate();
    const today = app.todayISO();

    // Bucket assignments by date
    const bucket = new Map();
    assignments.forEach(function (a) {
      if (!a.dueDate) return;
      if (!bucket.has(a.dueDate)) bucket.set(a.dueDate, []);
      bucket.get(a.dueDate).push(a);
    });

    // Calculate total cells (always show 6 weeks for consistent height)
    const totalCells = 42;
    for (let i = 0; i < totalCells; i++) {
      let cellDay, cellMonth, cellYear, isOther = false;
      if (i < startDay) {
        cellDay = daysInPrev - (startDay - 1) + i;
        cellMonth = viewMonth.month - 1;
        cellYear = viewMonth.year;
        if (cellMonth < 0) { cellMonth = 11; cellYear -= 1; }
        isOther = true;
      } else if (i >= startDay + daysInMonth) {
        cellDay = i - (startDay + daysInMonth) + 1;
        cellMonth = viewMonth.month + 1;
        cellYear = viewMonth.year;
        if (cellMonth > 11) { cellMonth = 0; cellYear += 1; }
        isOther = true;
      } else {
        cellDay = i - startDay + 1;
        cellMonth = viewMonth.month;
        cellYear = viewMonth.year;
      }
      const cellDate = new Date(cellYear, cellMonth, cellDay);
      const iso = app.dateToISO(cellDate);
      const dow = cellDate.getDay();
      const isWeekend = dow === 0 || dow === 6;
      const isToday = iso === today;

      const cls = "at-cal-day"
        + (isOther ? " other" : "")
        + (isToday ? " today" : "")
        + (isWeekend ? " weekend" : "");
      const cell = app.el("div", { class: cls });
      cell.appendChild(app.el("div", { class: "at-cal-day-num", text: String(cellDay) }));

      const events = bucket.get(iso) || [];
      events.slice(0, 4).forEach(function (a) {
        const klass = classMap.get(a.classId);
        const color = (klass && klass.color) || "#777";
        const ev = app.el("div", {
          class: "at-cal-event",
          style: {
            background: color + "26",
            color: color,
            opacity: a.status === "done" ? "0.5" : "1",
            textDecoration: a.status === "done" ? "line-through" : "none",
          },
          text: a.title,
          onclick: function () { app.navigate("#/edit/" + a.id); },
        });
        cell.appendChild(ev);
      });
      if (events.length > 4) {
        cell.appendChild(app.el("div", {
          class: "at-cal-event",
          style: { background: "var(--surface-3)", color: "var(--text-muted)", textAlign: "center" },
          text: "+" + (events.length - 4) + " more",
        }));
      }

      grid.appendChild(cell);
    }

    cal.appendChild(grid);
    content.appendChild(cal);

    root.appendChild(app.makeShell({ activeTab: "calendar", content: content }));
  }
})(window);
