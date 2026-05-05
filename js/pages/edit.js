/* ============================================================
   AssignmentTracker — Create / edit assignment view
============================================================ */

(function (global) {
  "use strict";

  app.route("/new",       function (root) { return renderEdit(root, null); });
  app.route("/edit/:id",  function (root, params) { return renderEdit(root, params.id); });

  async function renderEdit(root, id) {
    const [classes] = await Promise.all([atDb.listClasses()]);

    if (!classes.length) {
      // No classes yet — force the user to create one first
      const root2 = app.el("div", { class: "at-page" },
        app.el("div", { class: "at-empty" },
          app.el("h3", null, "Add a class first"),
          app.el("p", null, "Assignments belong to classes. Create at least one class to get started."),
          app.el("a", { class: "at-btn primary large", href: "#/classes" }, "Go to classes →"),
        ),
      );
      root.appendChild(app.makeShell({ activeTab: "list", content: root2 }));
      return;
    }

    let assignment = null;
    if (id) {
      assignment = await atDb.getAssignment(id);
      if (!assignment) {
        app.toast("Assignment not found", "error");
        app.navigate("#/all");
        return;
      }
    }

    const content = app.el("div", { class: "at-page" });
    content.appendChild(app.el("div", { class: "at-page-head" },
      app.el("div", null,
        app.el("h1", null, id ? "Edit " : "New ", app.el("span", { class: "accent" }, "assignment.")),
        app.el("div", { class: "sub", text: id ? "Update details below." : "Track every detail — class, due, weight." }),
      ),
    ));

    // Form state
    const a = assignment || {
      classId: classes[0].id,
      title: "",
      description: "",
      dueDate: app.todayISO(),
      dueTime: "23:59",
      pointsTotal: null,
      weightInClass: null,
      priority: "medium",
      status: "notStarted",
      estimatedHours: null,
    };

    // Build the form
    const form = app.el("div", { class: "at-detail-card" });

    function field(labelText, control, helpText) {
      const f = app.el("div", { class: "at-field" });
      f.appendChild(app.el("label", { class: "at-field-label", text: labelText }));
      f.appendChild(control);
      if (helpText) f.appendChild(app.el("div", { class: "at-field-help", text: helpText }));
      return f;
    }

    // Title
    const titleInput = app.el("input", {
      class: "at-input", type: "text",
      value: a.title || "", placeholder: "Lab report: photosynthesis",
    });
    form.appendChild(field("Title", titleInput));

    // Class + Priority + Status
    const classSel = app.el("select", { class: "at-select" });
    classes.forEach(function (c) {
      const opt = app.el("option", { value: c.id, text: c.name });
      if (c.id === a.classId) opt.selected = true;
      classSel.appendChild(opt);
    });
    const prioritySel = app.el("select", { class: "at-select" });
    [["high", "High priority"], ["medium", "Medium priority"], ["low", "Low priority"]].forEach(function (p) {
      const opt = app.el("option", { value: p[0], text: p[1] });
      if (p[0] === a.priority) opt.selected = true;
      prioritySel.appendChild(opt);
    });
    const statusSel = app.el("select", { class: "at-select" });
    [["notStarted", "Not started"], ["inProgress", "In progress"], ["done", "Done"]].forEach(function (s) {
      const opt = app.el("option", { value: s[0], text: s[1] });
      if (s[0] === a.status) opt.selected = true;
      statusSel.appendChild(opt);
    });

    const row1 = app.el("div", { class: "at-row three" },
      field("Class", classSel),
      field("Priority", prioritySel),
      field("Status", statusSel),
    );
    form.appendChild(row1);

    // Due date + time
    const dueInput = app.el("input", { class: "at-input", type: "date", value: a.dueDate || "" });
    const timeInput = app.el("input", { class: "at-input", type: "time", value: a.dueTime || "23:59" });
    form.appendChild(app.el("div", { class: "at-row" },
      field("Due date", dueInput),
      field("Due time", timeInput),
    ));

    // Weight + total points + estimated hours
    const weightInput = app.el("input", {
      class: "at-input", type: "number", min: "0", max: "100", step: "0.1",
      value: a.weightInClass == null ? "" : a.weightInClass,
      placeholder: "e.g. 15",
    });
    const pointsInput = app.el("input", {
      class: "at-input", type: "number", min: "0", step: "1",
      value: a.pointsTotal == null ? "" : a.pointsTotal,
      placeholder: "e.g. 100",
    });
    const hoursInput = app.el("input", {
      class: "at-input", type: "number", min: "0", step: "0.5",
      value: a.estimatedHours == null ? "" : a.estimatedHours,
      placeholder: "e.g. 3",
    });
    form.appendChild(app.el("div", { class: "at-row three" },
      field("Weight in class (%)", weightInput, "% of overall grade"),
      field("Total points", pointsInput, "Optional"),
      field("Est. hours", hoursInput, "How long do you think?"),
    ));

    // Description
    const descInput = app.el("textarea", {
      class: "at-textarea",
      placeholder: "Notes, links, requirements…",
    });
    descInput.value = a.description || "";
    form.appendChild(field("Description / notes", descInput));

    // If editing & status is done, show points earned
    let pointsEarnedInput = null;
    if (a.status === "done" || statusSel.value === "done") {
      pointsEarnedInput = app.el("input", {
        class: "at-input", type: "number", min: "0", step: "0.1",
        value: a.pointsEarned == null ? "" : a.pointsEarned,
        placeholder: a.pointsTotal ? "Out of " + a.pointsTotal : "",
      });
      form.appendChild(field("Points earned", pointsEarnedInput, "Enter your grade once you get it back"));
    }

    statusSel.addEventListener("change", function () {
      // Re-render to show/hide the pointsEarned field
      app.render();
    });

    // Actions
    const actions = app.el("div", { style: { display: "flex", gap: "10px", justifyContent: "space-between", marginTop: "20px" } });

    const cancelBtn = app.el("a", { class: "at-btn", href: id ? "#/all" : "#/" }, "Cancel");

    const rightActions = app.el("div", { style: { display: "flex", gap: "10px" } });

    if (id) {
      const deleteBtn = app.el("button", { class: "at-btn danger" }, "Delete");
      deleteBtn.addEventListener("click", function () {
        app.confirmDialog(
          "Delete this assignment? This can't be undone.",
          async function () {
            await atDb.deleteAssignment(id);
            app.toast("Assignment deleted");
            app.navigate("#/all");
          },
        );
      });
      rightActions.appendChild(deleteBtn);
    }

    const saveBtn = app.el("button", { class: "at-btn primary" }, id ? "Save changes" : "Create assignment");
    saveBtn.addEventListener("click", async function () {
      const title = titleInput.value.trim();
      if (!title) { app.toast("Title is required", "error"); return; }
      if (!dueInput.value) { app.toast("Due date is required", "error"); return; }

      const payload = Object.assign({}, a, {
        title: title,
        classId: classSel.value,
        priority: prioritySel.value,
        status: statusSel.value,
        dueDate: dueInput.value,
        dueTime: timeInput.value,
        weightInClass: weightInput.value.trim() ? parseFloat(weightInput.value) : null,
        pointsTotal: pointsInput.value.trim() ? parseFloat(pointsInput.value) : null,
        estimatedHours: hoursInput.value.trim() ? parseFloat(hoursInput.value) : null,
        description: descInput.value.trim(),
      });
      if (pointsEarnedInput) {
        payload.pointsEarned = pointsEarnedInput.value.trim() ? parseFloat(pointsEarnedInput.value) : null;
      }

      await atDb.upsertAssignment(payload);
      app.toast(id ? "Saved" : "Created");
      app.navigate("#/all");
    });
    rightActions.appendChild(saveBtn);

    actions.appendChild(cancelBtn);
    actions.appendChild(rightActions);
    form.appendChild(actions);

    content.appendChild(form);

    root.appendChild(app.makeShell({ activeTab: id ? "list" : "list", content: content }));
  }
})(window);
