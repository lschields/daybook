(function () {
  "use strict";

  var STORAGE_KEY = "daybook.v2";
  var DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  var SWATCHES = ["#c4622d", "#4c7a52", "#3e6e8e", "#8b4a6b", "#b08927", "#6b5b95"];
  var WEEKS_SHOWN = 18;
  var CHECK_SVG = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8.5L6.2 12L13 4" stroke="var(--accent-ink)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var CHECK_SVG_SM = '<svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M3 8.5L6.2 12L13 4" stroke="var(--accent-ink)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function toISO(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function fromISO(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function todayISO() { return toISO(new Date()); }
  function midnight(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n) { var r = new Date(d); r.setDate(r.getDate() + n); return r; }
  function dow(d) { return (d.getDay() + 6) % 7; } // Mon=0 .. Sun=6
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function escapeHtml(s) { var d = document.createElement("div"); d.textContent = s; return d.innerHTML; }

  function isWeekly(habit) { return habit.frequency !== "daily" && habit.frequency.type === "weekly"; }

  function isScheduled(habit, date) {
    var f = habit.frequency;
    if (f === "daily") return true;
    if (f.type === "days") return f.days.indexOf(dow(date)) !== -1;
    return true; // weekly: any day is eligible
  }

  function scheduleLabel(habit) {
    var f = habit.frequency;
    if (f === "daily") return "Every day";
    if (f.type === "days") {
      var days = f.days.slice().sort(function (a, b) { return a - b; });
      return days.map(function (i) { return DAY_NAMES[i]; }).join(" · ");
    }
    return f.target + "×/week";
  }

  function weekMonday(d) { var nd = midnight(d); return addDays(nd, -dow(nd)); }

  function countInWeek(habitId, monday) {
    var today = midnight(new Date());
    var count = 0;
    for (var k = 0; k < 7; k++) {
      var d = addDays(monday, k);
      if (d > today) break;
      if (isDone(habitId, toISO(d))) count++;
    }
    return count;
  }

  // ---------- state ----------
  var state = load();

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return seed();
  }

  function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }

  function seed() {
    var categories = [
      { id: "health", name: "Health" },
      { id: "mind", name: "Mind" },
      { id: "focus", name: "Focus" },
      { id: "relationships", name: "Relationships" }
    ];
    var createdAt = toISO(addDays(new Date(), -140));
    var habits = [
      { id: uid(), name: "Morning run", color: SWATCHES[0], frequency: { type: "weekly", target: 3 }, categoryId: "health", createdAt: createdAt },
      { id: uid(), name: "Read 20 pages", color: SWATCHES[1], frequency: "daily", categoryId: "mind", createdAt: createdAt },
      { id: uid(), name: "No phone after 10pm", color: SWATCHES[2], frequency: "daily", categoryId: "focus", createdAt: createdAt },
      { id: uid(), name: "Drink water", color: SWATCHES[4], frequency: "daily", categoryId: "health", createdAt: createdAt },
      { id: uid(), name: "Call parents", color: SWATCHES[3], frequency: { type: "weekly", target: 1 }, categoryId: "relationships", createdAt: createdAt }
    ];
    var completions = {};
    habits.forEach(function (h, hi) {
      completions[h.id] = {};
      var baseP = isWeekly(h) ? 0.4 : 0.55 + hi * 0.07;
      for (var i = 130; i >= 1; i--) {
        var d = addDays(new Date(), -i);
        if (!isScheduled(h, d)) continue;
        if (Math.random() < baseP) completions[h.id][toISO(d)] = true;
      }
    });
    var s = { categories: categories, habits: habits, completions: completions, todos: [] };

    // force a healthy recent streak so the demo reads well
    habits.forEach(function (h) {
      if (isWeekly(h)) {
        var target = h.frequency.target;
        [0, 7, 14].forEach(function (offset) {
          var monday = addDays(weekMonday(new Date()), -offset);
          var eligible = [];
          for (var k = 0; k < 7; k++) { var d = addDays(monday, k); if (d <= new Date()) eligible.push(d); }
          eligible.slice(-target).forEach(function (d) { s.completions[h.id][toISO(d)] = true; });
        });
      } else {
        var streakLen = 4 + Math.floor(Math.random() * 5);
        for (var i = 0; i < streakLen; i++) {
          var d = addDays(new Date(), -i);
          if (isScheduled(h, d)) s.completions[h.id][toISO(d)] = true;
        }
      }
    });

    s.todos = [
      { id: uid(), text: "Refill prescription", done: false },
      { id: uid(), text: "Book dentist appointment", done: false },
      { id: uid(), text: "Email landlord about lease renewal", done: true }
    ];

    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    return s;
  }

  function isDone(habitId, iso) { return !!(state.completions[habitId] && state.completions[habitId][iso]); }

  function toggleDone(habitId, iso) {
    if (!state.completions[habitId]) state.completions[habitId] = {};
    if (state.completions[habitId][iso]) delete state.completions[habitId][iso];
    else state.completions[habitId][iso] = true;
    save();
  }

  function computeStreak(habit) {
    if (isWeekly(habit)) {
      var target = habit.frequency.target;
      var monday = weekMonday(new Date());
      var streak = 0;
      if (countInWeek(habit.id, monday) >= target) { streak++; }
      monday = addDays(monday, -7);
      for (var guard = 0; guard < 500; guard++) {
        if (countInWeek(habit.id, monday) >= target) { streak++; monday = addDays(monday, -7); }
        else break;
      }
      return streak;
    }
    var d = new Date();
    var iso = toISO(d);
    if (isScheduled(habit, d) && !isDone(habit.id, iso)) d = addDays(d, -1);
    var streak2 = 0;
    for (var g2 = 0; g2 < 3650; g2++) {
      if (isScheduled(habit, d)) {
        if (isDone(habit.id, toISO(d))) streak2++;
        else break;
      }
      d = addDays(d, -1);
    }
    return streak2;
  }

  function bestStreak(habit) {
    var today = midnight(new Date());
    if (isWeekly(habit)) {
      var target = habit.frequency.target;
      var monday = weekMonday(fromISO(habit.createdAt));
      var run = 0, best = 0;
      for (var g = 0; g < 500 && monday <= today; g++) {
        if (countInWeek(habit.id, monday) >= target) { run++; best = Math.max(best, run); }
        else run = 0;
        monday = addDays(monday, 7);
      }
      return best;
    }
    var d = fromISO(habit.createdAt);
    var run2 = 0, best2 = 0;
    for (var g2 = 0; g2 < 3650 && d <= today; g2++) {
      if (isScheduled(habit, d)) {
        if (isDone(habit.id, toISO(d))) { run2++; best2 = Math.max(best2, run2); }
        else run2 = 0;
      }
      d = addDays(d, 1);
    }
    return best2;
  }

  function completionRate30(habit) {
    var created = fromISO(habit.createdAt);
    if (isWeekly(habit)) {
      var target = habit.frequency.target;
      var done = 0, elapsed = 0;
      for (var i = 0; i < 30; i++) {
        var d = addDays(new Date(), -i);
        if (d < created) continue;
        elapsed++;
        if (isDone(habit.id, toISO(d))) done++;
      }
      var expected = (target / 7) * elapsed;
      return expected > 0 ? Math.round(Math.min(100, (done / expected) * 100)) : null;
    }
    var doneN = 0, schedN = 0;
    for (var j = 0; j < 30; j++) {
      var dd = addDays(new Date(), -j);
      if (dd < created) continue;
      if (isScheduled(habit, dd)) { schedN++; if (isDone(habit.id, toISO(dd))) doneN++; }
    }
    return schedN > 0 ? Math.round((doneN / schedN) * 100) : null;
  }

  function weeklyProgressLabel(habit) {
    var monday = weekMonday(new Date());
    var count = countInWeek(habit.id, monday);
    return count + "/" + habit.frequency.target + " this week";
  }

  // ---------- categories ----------
  function categoryColor(catId) {
    if (!catId) return "var(--ink-faint)";
    var idx = state.categories.findIndex(function (c) { return c.id === catId; });
    return idx === -1 ? "var(--ink-faint)" : SWATCHES[idx % SWATCHES.length];
  }
  function categoryName(catId) {
    if (!catId) return "General";
    var c = state.categories.find(function (c) { return c.id === catId; });
    return c ? c.name : "General";
  }
  function shouldGroup() {
    var used = {};
    state.habits.forEach(function (h) { used[h.categoryId || ""] = true; });
    return Object.keys(used).length > 1;
  }
  function habitsGrouped() {
    var byId = {};
    state.habits.forEach(function (h) {
      var key = h.categoryId || "";
      (byId[key] = byId[key] || []).push(h);
    });
    var groups = state.categories
      .filter(function (c) { return byId[c.id]; })
      .map(function (c) { return { id: c.id, habits: byId[c.id] }; });
    if (byId[""]) groups.push({ id: "", habits: byId[""] });
    return groups;
  }

  // ---------- view helpers ----------
  function activeView() {
    if (!document.getElementById("view-today").hidden) return "today";
    if (!document.getElementById("view-overview").hidden) return "overview";
    return "todo";
  }

  function refreshChip() {
    var chip = document.getElementById("summaryChip");
    var view = activeView();
    if (view === "today") {
      var iso = todayISO(), done = 0, sched = 0;
      state.habits.forEach(function (h) { if (isScheduled(h, new Date())) { sched++; if (isDone(h.id, iso)) done++; } });
      chip.innerHTML = state.habits.length ? ('<span class="mono">' + done + " / " + sched + "</span> done today") : "";
    } else if (view === "overview") {
      chip.textContent = state.habits.length ? (state.habits.length + " habit" + (state.habits.length === 1 ? "" : "s") + " tracked") : "";
    } else {
      var open = state.todos.filter(function (t) { return !t.done; }).length;
      chip.innerHTML = '<span class="mono">' + open + "</span> open";
    }
  }

  function renderRailFoot() {
    var foot = document.getElementById("railFoot");
    if (state.habits.length === 0) { foot.textContent = ""; return; }
    var best = 0, bestHabit = null;
    state.habits.forEach(function (h) { var s = computeStreak(h); if (s > best) { best = s; bestHabit = h; } });
    var unit = bestHabit && isWeekly(bestHabit) ? (best === 1 ? "week" : "weeks") : (best === 1 ? "day" : "days");
    foot.innerHTML = "Longest current streak<br><span class=\"num mono\">" + best + "</span> " + unit;
  }

  function categoryHeaderNode(catId) {
    var head = document.createElement("div");
    head.className = "category-header";
    head.innerHTML =
      '<span class="dot" style="background:' + categoryColor(catId) + '"></span>' +
      '<span class="cat-name">' + escapeHtml(categoryName(catId)) + "</span>" +
      '<span class="rule"></span>';
    return head;
  }

  // ---------- rendering: today ----------
  function renderHeader() {
    var now = new Date();
    document.getElementById("weekdayLabel").textContent = now.toLocaleDateString(undefined, { weekday: "long" });
    document.getElementById("fulldateLabel").textContent = now.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  }

  function buildHabitRow(habit) {
    var iso = todayISO();
    var scheduledToday = isScheduled(habit, new Date());
    var done = isDone(habit.id, iso);

    var row = document.createElement("div");
    row.className = "habit-row";

    var stamp = document.createElement("button");
    stamp.type = "button";
    stamp.className = "stamp" + (done ? " done" : "");
    stamp.style.setProperty("--stamp-color", habit.color);
    stamp.innerHTML = CHECK_SVG;
    stamp.style.opacity = scheduledToday ? "1" : "0.4";
    stamp.title = scheduledToday ? (done ? "Mark not done" : "Mark done") : "Not scheduled today";
    stamp.addEventListener("click", function () { toggleDone(habit.id, iso); renderAll(); });

    var schedText = scheduleLabel(habit);
    if (isWeekly(habit)) schedText += " · " + weeklyProgressLabel(habit);

    var nameWrap = document.createElement("div");
    nameWrap.className = "habit-name-wrap";
    nameWrap.innerHTML = '<div class="habit-name">' + escapeHtml(habit.name) + "</div>" +
      '<div class="habit-schedule">' + schedText + "</div>";

    var strip = document.createElement("div");
    strip.className = "strip";
    for (var i = 13; i >= 0; i--) {
      var d = addDays(new Date(), -i);
      var dot = document.createElement("span");
      var cls = "dot";
      if (isDone(habit.id, toISO(d))) cls += " done";
      if (i === 0) cls += " today";
      dot.className = cls;
      dot.style.setProperty("--stamp-color", habit.color);
      strip.appendChild(dot);
    }

    var streak = computeStreak(habit);
    var best = bestStreak(habit);
    var rate = completionRate30(habit);
    var unit = isWeekly(habit) ? (streak === 1 ? "week" : "weeks") : (streak === 1 ? "day" : "days");
    var badge = document.createElement("div");
    badge.className = "streak-badge";
    badge.innerHTML =
      '<div class="n mono' + (streak === 0 ? " zero" : "") + '">' + (streak === 0 ? "–" : streak) + "</div>" +
      '<div class="label">' + unit + "</div>" +
      '<div class="sub mono">best ' + best + (rate !== null ? " · " + rate + "%" : "") + "</div>";

    var del = document.createElement("button");
    del.type = "button";
    del.className = "row-delete";
    del.textContent = "×";
    del.title = "Delete habit";
    del.addEventListener("click", function () {
      if (del.classList.contains("confirming")) {
        state.habits = state.habits.filter(function (h) { return h.id !== habit.id; });
        delete state.completions[habit.id];
        save();
        renderAll();
        return;
      }
      del.classList.add("confirming");
      del.textContent = "Delete?";
      setTimeout(function () { del.classList.remove("confirming"); del.textContent = "×"; }, 2600);
    });

    row.appendChild(stamp);
    row.appendChild(nameWrap);
    row.appendChild(strip);
    row.appendChild(badge);
    row.appendChild(del);
    return row;
  }

  function renderToday() {
    var list = document.getElementById("habitList");
    var empty = document.getElementById("emptyState");
    list.innerHTML = "";

    if (state.habits.length === 0) {
      empty.hidden = false;
      refreshChip();
      renderRailFoot();
      return;
    }
    empty.hidden = true;

    if (shouldGroup()) {
      habitsGrouped().forEach(function (group) {
        list.appendChild(categoryHeaderNode(group.id));
        group.habits.forEach(function (h) { list.appendChild(buildHabitRow(h)); });
      });
    } else {
      state.habits.forEach(function (h) { list.appendChild(buildHabitRow(h)); });
    }

    refreshChip();
    renderRailFoot();
  }

  // ---------- rendering: overview / ledger ----------
  function buildLedgerBlock(habit) {
    var today = new Date();
    var totalDays = WEEKS_SHOWN * 7;
    var start = addDays(today, -(totalDays - 1));
    start = addDays(start, -dow(start));

    var block = document.createElement("div");
    block.className = "ledger-block";

    var streak = computeStreak(habit);
    var best = bestStreak(habit);
    var unit = isWeekly(habit) ? (streak === 1 ? "week" : "weeks") : (streak === 1 ? "day" : "days");

    var head = document.createElement("div");
    head.className = "ledger-block-head";
    head.innerHTML =
      '<span class="swatch" style="background:' + habit.color + '"></span>' +
      '<span class="name">' + escapeHtml(habit.name) + "</span>" +
      '<span class="meta mono">' + streak + " " + unit + " streak · best " + best + " · " + scheduleLabel(habit) + "</span>";

    var scroll = document.createElement("div");
    scroll.className = "grid-scroll";
    var numWeeks = WEEKS_SHOWN;

    var monthRow = document.createElement("div");
    monthRow.className = "month-row";
    monthRow.style.gridTemplateColumns = "repeat(" + numWeeks + ", 11px)";
    for (var w = 0; w < numWeeks; w++) {
      var weekStart = addDays(start, w * 7);
      var label = document.createElement("div");
      label.className = "month-label";
      if (weekStart.getDate() <= 7) label.textContent = weekStart.toLocaleDateString(undefined, { month: "short" });
      monthRow.appendChild(label);
    }

    var cellGrid = document.createElement("div");
    cellGrid.className = "cell-grid";
    cellGrid.style.gridTemplateColumns = "repeat(" + numWeeks + ", 11px)";
    cellGrid.style.gridAutoFlow = "column";

    for (var day = 0; day < 7; day++) {
      for (var week = 0; week < numWeeks; week++) {
        var date = addDays(start, week * 7 + day);
        var iso = toISO(date);
        var cell = document.createElement("button");
        cell.type = "button";
        cell.className = "cell";
        cell.style.setProperty("--cell-color", habit.color);

        if (date > today) {
          cell.className += " future";
          cell.disabled = true;
        } else {
          var sched = isScheduled(habit, date);
          var done = isDone(habit.id, iso);
          if (done) cell.className += " done";
          else if (sched) cell.className += " scheduled";
          else cell.className += " off";
          cell.title = date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) +
            (done ? " — done" : sched ? " — not done" : " — not scheduled");
          (function (hid, dateIso) {
            cell.addEventListener("click", function () { toggleDone(hid, dateIso); renderAll(); });
          })(habit.id, iso);
        }
        cellGrid.appendChild(cell);
      }
    }

    scroll.appendChild(monthRow);
    scroll.appendChild(cellGrid);
    block.appendChild(head);
    block.appendChild(scroll);
    return block;
  }

  function renderOverview() {
    var wrap = document.getElementById("ledgerList");
    wrap.innerHTML = "";

    if (state.habits.length === 0) {
      wrap.innerHTML = '<div class="empty-state"><span class="serif">Nothing to show yet</span>Add a habit to start filling in the ledger.</div>';
      refreshChip();
      return;
    }

    if (shouldGroup()) {
      habitsGrouped().forEach(function (group) {
        wrap.appendChild(categoryHeaderNode(group.id));
        group.habits.forEach(function (h) { wrap.appendChild(buildLedgerBlock(h)); });
      });
    } else {
      state.habits.forEach(function (h) { wrap.appendChild(buildLedgerBlock(h)); });
    }
    refreshChip();
  }

  // ---------- rendering: to-do ----------
  function buildTodoRow(todo) {
    var row = document.createElement("div");
    row.className = "todo-row";

    var check = document.createElement("button");
    check.type = "button";
    check.className = "todo-check" + (todo.done ? " done" : "");
    check.innerHTML = CHECK_SVG_SM;
    check.addEventListener("click", function () { todo.done = !todo.done; save(); renderTodo(); });

    var text = document.createElement("div");
    text.className = "todo-text" + (todo.done ? " done" : "");
    text.textContent = todo.text;

    var del = document.createElement("button");
    del.type = "button";
    del.className = "row-delete";
    del.textContent = "×";
    del.title = "Delete task";
    del.addEventListener("click", function () {
      state.todos = state.todos.filter(function (t) { return t.id !== todo.id; });
      save(); renderTodo();
    });

    row.appendChild(check);
    row.appendChild(text);
    row.appendChild(del);
    return row;
  }

  function renderTodo() {
    var list = document.getElementById("todoList");
    list.innerHTML = "";

    if (state.todos.length === 0) {
      list.innerHTML = '<div class="empty-state"><span class="serif">Nothing on the list</span>Add a task above to start tracking it.</div>';
      refreshChip();
      return;
    }

    var open = state.todos.filter(function (t) { return !t.done; });
    var done = state.todos.filter(function (t) { return t.done; });

    open.forEach(function (t) { list.appendChild(buildTodoRow(t)); });

    if (done.length) {
      var label = document.createElement("div");
      label.className = "todo-section-label";
      label.innerHTML = "<span>Completed · " + done.length + '</span><button class="clear-completed" type="button" id="clearCompletedBtn">Clear completed</button>';
      list.appendChild(label);
      done.forEach(function (t) { list.appendChild(buildTodoRow(t)); });
      document.getElementById("clearCompletedBtn").addEventListener("click", function () {
        state.todos = state.todos.filter(function (t) { return !t.done; });
        save(); renderTodo();
      });
    }
    refreshChip();
  }

  function renderAll() { renderToday(); renderOverview(); renderTodo(); }

  // ---------- nav ----------
  document.querySelectorAll(".nav-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".nav-btn").forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      var view = btn.getAttribute("data-view");
      document.getElementById("view-today").hidden = view !== "today";
      document.getElementById("view-overview").hidden = view !== "overview";
      document.getElementById("view-todo").hidden = view !== "todo";
      if (view === "overview") renderOverview();
      if (view === "todo") renderTodo();
      refreshChip();
    });
  });

  // ---------- to-do input ----------
  function addTodo() {
    var input = document.getElementById("todoInput");
    var text = input.value.trim();
    if (!text) return;
    state.todos.push({ id: uid(), text: text, done: false });
    save();
    input.value = "";
    renderTodo();
  }
  document.getElementById("todoAdd").addEventListener("click", addTodo);
  document.getElementById("todoInput").addEventListener("keydown", function (e) { if (e.key === "Enter") addTodo(); });

  // ---------- modal ----------
  var modal = document.getElementById("modalBackdrop");
  var nameInput = document.getElementById("habitName");
  var categoryInput = document.getElementById("habitCategory");
  var saveBtn = document.getElementById("saveHabit");
  var swatchesWrap = document.getElementById("swatches");
  var dayChipsWrap = document.getElementById("dayChips");
  var modeChipsWrap = document.getElementById("modeChips");
  var weeklyPicker = document.getElementById("weeklyPicker");
  var weeklyCountEl = document.getElementById("weeklyCount");

  var pendingColor = SWATCHES[0];
  var pendingMode = "daily"; // "daily" | "days" | "weekly"
  var pendingDays = [];
  var pendingWeeklyTarget = 3;

  SWATCHES.forEach(function (color, i) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "swatch-btn" + (i === 0 ? " selected" : "");
    b.style.background = color;
    b.addEventListener("click", function () {
      pendingColor = color;
      swatchesWrap.querySelectorAll(".swatch-btn").forEach(function (el) { el.classList.remove("selected"); });
      b.classList.add("selected");
    });
    swatchesWrap.appendChild(b);
  });

  DAY_NAMES.forEach(function (name, i) {
    var chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.textContent = name;
    chip.addEventListener("click", function () {
      var idx = pendingDays.indexOf(i);
      if (idx === -1) { pendingDays.push(i); chip.classList.add("on"); }
      else { pendingDays.splice(idx, 1); chip.classList.remove("on"); }
      updateSaveEnabled();
    });
    dayChipsWrap.appendChild(chip);
  });

  modeChipsWrap.querySelectorAll(".chip").forEach(function (btn) {
    btn.addEventListener("click", function () {
      pendingMode = btn.getAttribute("data-mode");
      modeChipsWrap.querySelectorAll(".chip").forEach(function (b) { b.classList.toggle("on", b === btn); });
      dayChipsWrap.hidden = pendingMode !== "days";
      weeklyPicker.hidden = pendingMode !== "weekly";
      updateSaveEnabled();
    });
  });

  document.getElementById("weeklyMinus").addEventListener("click", function () {
    pendingWeeklyTarget = Math.max(1, pendingWeeklyTarget - 1);
    weeklyCountEl.textContent = pendingWeeklyTarget;
  });
  document.getElementById("weeklyPlus").addEventListener("click", function () {
    pendingWeeklyTarget = Math.min(7, pendingWeeklyTarget + 1);
    weeklyCountEl.textContent = pendingWeeklyTarget;
  });

  function updateSaveEnabled() {
    var nameOk = nameInput.value.trim().length > 0;
    var freqOk = pendingMode === "daily" || pendingMode === "weekly" || (pendingMode === "days" && pendingDays.length > 0);
    saveBtn.disabled = !(nameOk && freqOk);
  }
  nameInput.addEventListener("input", updateSaveEnabled);

  function refreshCategoryDatalist() {
    var dl = document.getElementById("categoryOptions");
    dl.innerHTML = state.categories.map(function (c) { return '<option value="' + escapeHtml(c.name) + '">'; }).join("");
  }

  function openModal() {
    nameInput.value = "";
    categoryInput.value = "";
    pendingColor = SWATCHES[0];
    pendingMode = "daily";
    pendingDays = [];
    pendingWeeklyTarget = 3;
    weeklyCountEl.textContent = "3";
    swatchesWrap.querySelectorAll(".swatch-btn").forEach(function (el, i) { el.classList.toggle("selected", i === 0); });
    modeChipsWrap.querySelectorAll(".chip").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-mode") === "daily"); });
    dayChipsWrap.querySelectorAll(".chip").forEach(function (c) { c.classList.remove("on"); });
    dayChipsWrap.hidden = true;
    weeklyPicker.hidden = true;
    refreshCategoryDatalist();
    updateSaveEnabled();
    modal.hidden = false;
    setTimeout(function () { nameInput.focus(); }, 0);
  }
  function closeModal() { modal.hidden = true; }

  document.getElementById("openAdd").addEventListener("click", openModal);
  document.getElementById("cancelAdd").addEventListener("click", closeModal);
  modal.addEventListener("click", function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !modal.hidden) closeModal(); });

  saveBtn.addEventListener("click", function () {
    if (saveBtn.disabled) return;

    var catInput = categoryInput.value.trim();
    var categoryId = "";
    if (catInput) {
      var existing = state.categories.find(function (c) { return c.name.toLowerCase() === catInput.toLowerCase(); });
      if (existing) categoryId = existing.id;
      else { var newCat = { id: uid(), name: catInput }; state.categories.push(newCat); categoryId = newCat.id; }
    }

    var frequency;
    if (pendingMode === "daily") frequency = "daily";
    else if (pendingMode === "days") frequency = { type: "days", days: pendingDays.slice() };
    else frequency = { type: "weekly", target: pendingWeeklyTarget };

    var habit = {
      id: uid(),
      name: nameInput.value.trim(),
      color: pendingColor,
      frequency: frequency,
      categoryId: categoryId,
      createdAt: todayISO()
    };
    state.habits.push(habit);
    state.completions[habit.id] = {};
    save();
    closeModal();
    renderAll();
  });

  // ---------- init ----------
  renderHeader();
  renderAll();
})();
