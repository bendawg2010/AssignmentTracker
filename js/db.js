/* ============================================================
   AssignmentTracker — IndexedDB layer
   Stores classes + assignments locally. No backend.
============================================================ */

(function (global) {
  "use strict";

  const DB_NAME = "AssignmentTracker";
  const DB_VERSION = 1;

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains("classes")) {
          const s = db.createObjectStore("classes", { keyPath: "id" });
          s.createIndex("name", "name", { unique: false });
        }
        if (!db.objectStoreNames.contains("assignments")) {
          const s = db.createObjectStore("assignments", { keyPath: "id" });
          s.createIndex("classId", "classId", { unique: false });
          s.createIndex("dueDate", "dueDate", { unique: false });
          s.createIndex("status", "status", { unique: false });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbPromise;
  }

  function tx(stores, mode) {
    return openDb().then(function (db) {
      return db.transaction(stores, mode);
    });
  }

  function awaitReq(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function uid() {
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);
  }

  // ---------- Classes ----------

  async function listClasses() {
    const t = await tx(["classes"], "readonly");
    return await awaitReq(t.objectStore("classes").getAll());
  }

  async function getClass(id) {
    const t = await tx(["classes"], "readonly");
    return await awaitReq(t.objectStore("classes").get(id));
  }

  async function upsertClass(klass) {
    const c = Object.assign({
      id: klass.id || uid(),
      name: "Untitled class",
      color: "#06D6A0",
      weight: null,        // optional GPA weighting
      teacher: "",
      createdAt: Date.now(),
    }, klass);
    const t = await tx(["classes"], "readwrite");
    await awaitReq(t.objectStore("classes").put(c));
    return c;
  }

  async function deleteClass(id) {
    // Delete class AND cascade-delete its assignments
    const t = await tx(["classes", "assignments"], "readwrite");
    await awaitReq(t.objectStore("classes").delete(id));
    const idx = t.objectStore("assignments").index("classId");
    const req = idx.openCursor(IDBKeyRange.only(id));
    await new Promise(function (resolve, reject) {
      req.onsuccess = function () {
        const cur = req.result;
        if (cur) { cur.delete(); cur.continue(); } else { resolve(); }
      };
      req.onerror = function () { reject(req.error); };
    });
  }

  // ---------- Assignments ----------

  async function listAssignments() {
    const t = await tx(["assignments"], "readonly");
    return await awaitReq(t.objectStore("assignments").getAll());
  }

  async function getAssignment(id) {
    const t = await tx(["assignments"], "readonly");
    return await awaitReq(t.objectStore("assignments").get(id));
  }

  async function upsertAssignment(a) {
    const out = Object.assign({
      id: a.id || uid(),
      classId: null,
      title: "",
      description: "",
      dueDate: null,             // ISO date string YYYY-MM-DD
      dueTime: "23:59",
      pointsTotal: null,
      pointsEarned: null,
      weightInClass: null,        // % of class grade
      priority: "medium",         // low | medium | high
      status: "notStarted",       // notStarted | inProgress | done
      estimatedHours: null,
      actualHours: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }, a, { updatedAt: Date.now() });
    const t = await tx(["assignments"], "readwrite");
    await awaitReq(t.objectStore("assignments").put(out));
    return out;
  }

  async function deleteAssignment(id) {
    const t = await tx(["assignments"], "readwrite");
    await awaitReq(t.objectStore("assignments").delete(id));
  }

  async function setStatus(id, status) {
    const a = await getAssignment(id);
    if (!a) return;
    a.status = status;
    a.updatedAt = Date.now();
    return upsertAssignment(a);
  }

  // ---------- Bulk ops ----------

  async function exportAll() {
    const [classes, assignments] = await Promise.all([listClasses(), listAssignments()]);
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      classes: classes,
      assignments: assignments,
    };
  }

  async function importAll(payload) {
    if (!payload || !Array.isArray(payload.classes) || !Array.isArray(payload.assignments)) {
      throw new Error("Invalid backup file");
    }
    const t = await tx(["classes", "assignments"], "readwrite");
    const cs = t.objectStore("classes");
    const as = t.objectStore("assignments");
    await Promise.all(payload.classes.map(function (c) { return awaitReq(cs.put(c)); }));
    await Promise.all(payload.assignments.map(function (a) { return awaitReq(as.put(a)); }));
  }

  async function clearAll() {
    const t = await tx(["classes", "assignments"], "readwrite");
    await awaitReq(t.objectStore("classes").clear());
    await awaitReq(t.objectStore("assignments").clear());
  }

  // ---------- Seed (if empty) ----------

  async function seedIfEmpty() {
    const classes = await listClasses();
    if (classes.length > 0) return;

    const sampleClasses = [
      { name: "AP Biology",   color: "#06D6A0", teacher: "Mr. Smith" },
      { name: "AP US History", color: "#FFD166", teacher: "Ms. Lee" },
      { name: "Calculus BC",  color: "#118AB2", teacher: "Mr. Patel" },
      { name: "English Lit",  color: "#EF476F", teacher: "Mrs. Reyes" },
    ];
    const created = [];
    for (const c of sampleClasses) {
      created.push(await upsertClass(c));
    }
    const today = new Date();
    function offsetDate(days) {
      const d = new Date(today);
      d.setDate(d.getDate() + days);
      return d.toISOString().slice(0, 10);
    }
    const sampleAssignments = [
      { classId: created[0].id, title: "Cell organelle quiz",   dueDate: offsetDate(1),  priority: "high",   pointsTotal: 25,  weightInClass: 5,  status: "notStarted" },
      { classId: created[0].id, title: "Lab report: photosynthesis", dueDate: offsetDate(5), priority: "medium", pointsTotal: 100, weightInClass: 15, status: "inProgress", estimatedHours: 3 },
      { classId: created[1].id, title: "Read Ch. 12 (Civil War)", dueDate: offsetDate(2), priority: "low", status: "notStarted" },
      { classId: created[1].id, title: "Essay: causes of WWII", dueDate: offsetDate(8), priority: "high", pointsTotal: 100, weightInClass: 20, status: "notStarted", estimatedHours: 5 },
      { classId: created[2].id, title: "Problem set #14",       dueDate: offsetDate(0), priority: "high",   pointsTotal: 50,  weightInClass: 5, status: "inProgress" },
      { classId: created[2].id, title: "Practice midterm",      dueDate: offsetDate(7), priority: "medium", pointsTotal: 100, weightInClass: 10, status: "notStarted" },
      { classId: created[3].id, title: "Hamlet act 3 close read", dueDate: offsetDate(3), priority: "medium", status: "notStarted" },
      { classId: created[3].id, title: "Final paper outline",   dueDate: offsetDate(14), priority: "low", status: "notStarted", estimatedHours: 2 },
      { classId: created[1].id, title: "Map quiz: Europe",      dueDate: offsetDate(-2), priority: "high",   pointsTotal: 30, status: "done", pointsEarned: 28 },
      { classId: created[2].id, title: "Quiz: derivatives",     dueDate: offsetDate(-5), priority: "medium", pointsTotal: 20, status: "done", pointsEarned: 18 },
    ];
    for (const a of sampleAssignments) {
      await upsertAssignment(a);
    }
  }

  global.atDb = {
    listClasses, getClass, upsertClass, deleteClass,
    listAssignments, getAssignment, upsertAssignment, deleteAssignment,
    setStatus, exportAll, importAll, clearAll, seedIfEmpty,
    uid,
  };
})(window);
