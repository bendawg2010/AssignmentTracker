/* ============================================================
   AssignmentTracker — Classes management view
============================================================ */

(function (global) {
  "use strict";

  app.route("/classes", renderClasses);

  const COLORS = [
    "#06D6A0", "#118AB2", "#FFD166", "#EF476F",
    "#A78BFA", "#FB7185", "#34C759", "#0EA5E9",
    "#F59E0B", "#EC4899", "#8B5CF6", "#10B981",
  ];

  async function renderClasses(root) {
    const [classes, assignments] = await Promise.all([
      atDb.listClasses(), atDb.listAssignments(),
    ]);

    const content = app.el("div", { class: "at-page" });

    content.appendChild(app.el("div", { class: "at-page-head" },
      app.el("div", null,
        app.el("h1", null, "Your ", app.el("span", { class: "accent" }, "classes.")),
        app.el("div", { class: "sub", text: classes.length + " classes · " + assignments.length + " assignments tracked" }),
      ),
      app.el("button", { class: "at-btn primary", onclick: function () { openClassEditor(null); } }, "+ New class"),
    ));

    if (!classes.length) {
      content.appendChild(app.el("div", { class: "at-empty" },
        app.el("h3", null, "No classes yet"),
        app.el("p", null, "Add your classes first — pick a color, give it a name. You can attach assignments after."),
        app.el("button", { class: "at-btn primary large", onclick: function () { openClassEditor(null); } }, "+ Add a class"),
      ));
    } else {
      const grid = app.el("div", { class: "at-classes-grid" });
      classes.forEach(function (c) {
        const total = assignments.filter(function (a) { return a.classId === c.id; }).length;
        const done = assignments.filter(function (a) { return a.classId === c.id && a.status === "done"; }).length;
        const open = total - done;
        const late = assignments.filter(function (a) {
          return a.classId === c.id && a.status !== "done" && a.dueDate && app.daysBetween(app.todayISO(), a.dueDate) < 0;
        }).length;

        const card = app.el("div", { class: "at-class-card" });
        card.appendChild(app.el("div", { class: "at-class-card-bar", style: { background: c.color } }));
        card.appendChild(app.el("div", { class: "at-class-card-name", text: c.name }));
        card.appendChild(app.el("div", { class: "at-class-card-meta", text: c.teacher || "—" }));

        const stats = app.el("div", { class: "at-class-card-stats" });
        stats.appendChild(app.el("div", null, "Open", app.el("strong", null, open)));
        stats.appendChild(app.el("div", null, "Done", app.el("strong", null, done)));
        if (late > 0) stats.appendChild(app.el("div", null, "Late", app.el("strong", { style: { color: "var(--rose)" } }, late)));
        card.appendChild(stats);

        const actions = app.el("div", { style: { display: "flex", gap: "8px", marginTop: "16px" } });
        actions.appendChild(app.el("button", { class: "at-btn small", onclick: function () { openClassEditor(c); } }, "Edit"));
        actions.appendChild(app.el("button", { class: "at-btn small danger", onclick: function () {
          app.confirmDialog(
            "Delete class \"" + c.name + "\"? All " + total + " assignments under this class will also be deleted.",
            async function () {
              await atDb.deleteClass(c.id);
              app.toast("Class deleted");
              app.render();
            },
          );
        } }, "Delete"));
        card.appendChild(actions);

        grid.appendChild(card);
      });
      content.appendChild(grid);
    }

    root.appendChild(app.makeShell({ activeTab: "classes", content: content }));
  }

  function openClassEditor(existing) {
    const c = existing || { name: "", teacher: "", color: COLORS[0], weight: null };
    const body = app.el("div");

    function field(labelText, control, helpText) {
      const f = app.el("div", { class: "at-field" });
      f.appendChild(app.el("label", { class: "at-field-label", text: labelText }));
      f.appendChild(control);
      if (helpText) f.appendChild(app.el("div", { class: "at-field-help", text: helpText }));
      return f;
    }

    const nameInput = app.el("input", { class: "at-input", type: "text", value: c.name, placeholder: "AP Biology" });
    const teacherInput = app.el("input", { class: "at-input", type: "text", value: c.teacher, placeholder: "Mr. Smith" });
    const weightInput = app.el("input", {
      class: "at-input", type: "number",
      value: c.weight == null ? "" : c.weight,
      placeholder: "e.g. 4.0",
      step: "0.1", min: "0", max: "10",
    });

    const colorRow = app.el("div", { class: "at-color-row" });
    let chosenColor = c.color;
    COLORS.forEach(function (col) {
      const sw = app.el("button", {
        class: "at-color-swatch" + (col === chosenColor ? " selected" : ""),
        style: { background: col },
        "aria-label": "Color " + col,
      });
      sw.addEventListener("click", function () {
        chosenColor = col;
        colorRow.querySelectorAll(".at-color-swatch").forEach(function (e) { e.classList.remove("selected"); });
        sw.classList.add("selected");
      });
      colorRow.appendChild(sw);
    });

    body.appendChild(field("Class name", nameInput));
    body.appendChild(field("Teacher (optional)", teacherInput));
    body.appendChild(field("Class weight / GPA (optional)", weightInput, "Used for weighted GPA calculations later. Leave blank to skip."));
    body.appendChild(field("Color", colorRow));

    app.openModal({
      title: existing ? "Edit class" : "New class",
      body: body,
      actions: [
        { label: "Cancel" },
        {
          label: existing ? "Save changes" : "Create class",
          kind: "primary",
          onClick: async function () {
            const name = nameInput.value.trim();
            if (!name) { app.toast("Name is required", "error"); return false; }
            const updated = Object.assign({}, c, {
              name: name,
              teacher: teacherInput.value.trim(),
              color: chosenColor,
              weight: weightInput.value.trim() ? parseFloat(weightInput.value) : null,
            });
            await atDb.upsertClass(updated);
            app.toast(existing ? "Class updated" : "Class created");
            app.render();
          },
        },
      ],
    });
  }

  global.atColors = COLORS;
})(window);
