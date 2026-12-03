const GRADE_MAP = {
  A: { label: "A", point: 5 },
  B: { label: "B", point: 4 },
  C: { label: "C", point: 3 },
  D: { label: "D", point: 2 },
  E: { label: "E", point: 1 },
  F: { label: "F", point: 0 }
};

function readCookie(name) {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(encodeURIComponent(name) + "="));
  return match ? decodeURIComponent(match.split("=").slice(1).join("=")) : null;
}

function writeCookie(name, value, days = 14) {
  const maxAge = days * 86400;
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; max-age=${maxAge}; path=/; SameSite=Lax`;
}

function clearCookie(name) {
  document.cookie = `${encodeURIComponent(name)}=; max-age=0; path=/; SameSite=Lax`;
}

const activeSessionRaw = localStorage.getItem("gradpulse_session") || readCookie("gradpulse_session");
if (!activeSessionRaw) {
  window.location.href = "login.html";
}

let sessionUser = { username: "demo_student", fullName: "Demo Student", matricNo: "CIS/CSC/22/0000" };
try {
  if (activeSessionRaw) {
    sessionUser = JSON.parse(activeSessionRaw);
  }
} catch (_) {
  sessionUser = { username: activeSessionRaw, fullName: activeSessionRaw, matricNo: "" };
}

const STORAGE_KEY = `gradpulse_data_${sessionUser.username}`;
const NOTES_KEY = `gradpulse_notes_${sessionUser.username}`;

let semesters = [];
let notes = [];
let undoStack = [];
let filterSemester = "ALL";
let searchQuery = "";

function showToast(message) {
  const region = document.getElementById("toastRegion");
  if (!region) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  region.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.25s ease";
    setTimeout(() => el.remove(), 260);
  }, 2400);
}

function pushUndoSnapshot() {
  undoStack.push(JSON.stringify(semesters));
  if (undoStack.length > 20) undoStack.shift();
  updateUndoButtonState();
}

function undoLastChange() {
  if (!undoStack.length) return;
  const prev = undoStack.pop();
  semesters = JSON.parse(prev);
  persistData(false);
  renderAll();
  updateUndoButtonState();
  showToast("Undid last change");
}

function updateUndoButtonState() {
  const btn = document.getElementById("undoActionBtn");
  if (btn) btn.disabled = undoStack.length === 0;
}

function persistData(notify = true) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(semesters));
  writeCookie("gradpulse_last_user", sessionUser.username, 14);
  const dot = document.getElementById("saveDot");
  const status = document.getElementById("saveStatusText");
  const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (dot) dot.style.background = "#10b981";
  if (status) status.textContent = `Saved locally at ${timeStr}`;
  if (notify) showToast("Academic records saved");
}

function loadInitialData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    semesters = raw ? JSON.parse(raw) : [];
  } catch (_) {
    semesters = [];
  }
  try {
    const rawNotes = localStorage.getItem(NOTES_KEY);
    notes = rawNotes ? JSON.parse(rawNotes) : [];
  } catch (_) {
    notes = [];
  }
}

function computeTotals() {
  let totalCredits = 0;
  let totalPoints = 0;
  let courseCount = 0;

  const semSummaries = semesters.map((sem) => {
    let sCredits = 0;
    let sPoints = 0;
    sem.courses.forEach((c) => {
      sCredits += Number(c.credit);
      sPoints += Number(c.credit) * Number(c.point);
      courseCount += 1;
    });
    totalCredits += sCredits;
    totalPoints += sPoints;
    const gpa = sCredits > 0 ? sPoints / sCredits : 0;
    return {
      id: sem.id,
      name: sem.name,
      credits: sCredits,
      points: sPoints,
      gpa,
      courseCount: sem.courses.length
    };
  });

  const cgpa = totalCredits > 0 ? totalPoints / totalCredits : 0;
  return { totalCredits, totalPoints, courseCount, cgpa, semSummaries };
}

function getStandingLabel(cgpa, hasCourses) {
  if (!hasCourses) return { text: "No Records Yet", good: false };
  if (cgpa >= 4.5) return { text: "First Class Honours", good: true };
  if (cgpa >= 3.5) return { text: "Second Class Upper", good: true };
  if (cgpa >= 2.4) return { text: "Second Class Lower", good: false };
  if (cgpa >= 1.5) return { text: "Third Class", good: false };
  return { text: "Probation / Pass", good: false };
}

function renderKpis(stats) {
  document.getElementById("kpiCgpa").textContent = stats.cgpa.toFixed(2);
  document.getElementById("kpiCredits").textContent = String(stats.totalCredits);
  document.getElementById("kpiPoints").textContent = String(stats.totalPoints);
  document.getElementById("kpiSemesters").textContent = String(semesters.length);
  document.getElementById("kpiCourseCount").textContent = `${stats.courseCount} Courses Logged`;

  const badge = document.getElementById("kpiClassBadge");
  const standing = getStandingLabel(stats.cgpa, stats.courseCount > 0);
  badge.textContent = standing.text;
  badge.className = standing.good ? "badge good" : "badge";
}

function renderSemesterFilter() {
  const select = document.getElementById("semesterFilter");
  if (!select) return;
  const current = select.value;
  select.innerHTML = `<option value="ALL">All Semesters (${semesters.length})</option>`;
  semesters.forEach((sem) => {
    const opt = document.createElement("option");
    opt.value = sem.id;
    opt.textContent = sem.name;
    select.appendChild(opt);
  });
  if ([...select.options].some((o) => o.value === current)) {
    select.value = current;
  } else {
    select.value = "ALL";
    filterSemester = "ALL";
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderSemesters(stats) {
  const container = document.getElementById("semestersContainer");
  const emptyState = document.getElementById("emptyState");
  container.innerHTML = "";

  if (!semesters.length) {
    emptyState.style.display = "block";
    return;
  }
  emptyState.style.display = "none";

  const q = searchQuery.trim().toLowerCase();

  semesters.forEach((sem, semIdx) => {
    if (filterSemester !== "ALL" && sem.id !== filterSemester) return;
    const summary = stats.semSummaries[semIdx];

    const filteredCourses = sem.courses
      .map((c, cIdx) => ({ ...c, originalIndex: cIdx }))
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.grade.toLowerCase().includes(q));

    const card = document.createElement("article");
    card.className = "semester-card";
    card.innerHTML = `
      <div class="semester-top">
        <h3 class="semester-title">${escapeHtml(sem.name)}</h3>
        <div class="semester-stats">
          <span>${summary.credits} Units</span>
          <span class="gpa-pill">GPA ${summary.gpa.toFixed(2)}</span>
          <button type="button" class="btn-del-sem" data-sem-id="${sem.id}" aria-label="Remove semester ${escapeHtml(sem.name)}">Remove Semester</button>
        </div>
      </div>

      <form class="course-entry-grid" data-sem-id="${sem.id}">
        <div>
          <label for="cname_${sem.id}">Course Title / Code</label>
          <input id="cname_${sem.id}" type="text" placeholder="e.g., CSC 421 - HCI" maxlength="50" required />
        </div>
        <div>
          <label for="ccred_${sem.id}">Credit Units</label>
          <input id="ccred_${sem.id}" type="number" min="1" max="12" placeholder="3" required />
        </div>
        <div>
          <label for="cgrade_${sem.id}">Grade</label>
          <select id="cgrade_${sem.id}">
            <option value="A">A (5 pts)</option>
            <option value="B">B (4 pts)</option>
            <option value="C">C (3 pts)</option>
            <option value="D">D (2 pts)</option>
            <option value="E">E (1 pt)</option>
            <option value="F">F (0 pts)</option>
          </select>
        </div>
        <button type="submit" class="btn-primary">Add Course</button>
      </form>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Course</th>
              <th scope="col">Credits</th>
              <th scope="col">Grade</th>
              <th scope="col">Point</th>
              <th scope="col">Quality Pts</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            ${
              filteredCourses.length
                ? filteredCourses
                    .map(
                      (c) => `
                  <tr>
                    <td>${escapeHtml(c.name)}</td>
                    <td class="mono">${c.credit}</td>
                    <td><strong>${c.grade}</strong></td>
                    <td class="mono">${c.point}</td>
                    <td class="mono">${c.credit * c.point}</td>
                    <td>
                      <button type="button" class="btn-remove" data-sem-id="${sem.id}" data-course-idx="${c.originalIndex}" aria-label="Delete ${escapeHtml(c.name)}">
                        Delete
                      </button>
                    </td>
                  </tr>
                `
                    )
                    .join("")
                : `<tr><td colspan="6" class="muted" style="text-align:center;">No matching courses in this semester.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    `;

    card.querySelector(".course-entry-grid").addEventListener("submit", (e) => {
      e.preventDefault();
      const nameEl = card.querySelector(`#cname_${sem.id}`);
      const credEl = card.querySelector(`#ccred_${sem.id}`);
      const gradeEl = card.querySelector(`#cgrade_${sem.id}`);
      const courseName = nameEl.value.trim();
      const credit = parseInt(credEl.value, 10);
      const grade = gradeEl.value;

      if (!courseName || Number.isNaN(credit) || credit < 1 || credit > 12) {
        showToast("Enter a valid course name and credit unit (1–12).");
        return;
      }
      if (sem.courses.length >= 15) {
        showToast("Maximum of 15 courses per semester reached.");
        return;
      }

      pushUndoSnapshot();
      sem.courses.push({
        name: courseName,
        credit,
        grade,
        point: GRADE_MAP[grade].point
      });
      persistData(false);
      renderAll();
      showToast(`Added ${courseName}`);
    });

    card.querySelectorAll(".btn-remove").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cIdx = Number(btn.dataset.courseIdx);
        pushUndoSnapshot();
        sem.courses.splice(cIdx, 1);
        persistData(false);
        renderAll();
        showToast("Course removed");
      });
    });

    card.querySelector(".btn-del-sem").addEventListener("click", () => {
      pushUndoSnapshot();
      semesters = semesters.filter((item) => item.id !== sem.id);
      persistData(false);
      renderAll();
      showToast(`Removed ${sem.name}`);
    });

    container.appendChild(card);
  });
}

function renderBreakdown(stats) {
  const box = document.getElementById("breakdownChart");
  if (!box) return;
  if (!stats.semSummaries.length) {
    box.innerHTML = `<p class="muted">No semester data available yet.</p>`;
    return;
  }

  box.innerHTML = stats.semSummaries
    .map((s) => {
      const pct = Math.max(0, Math.min(100, (s.gpa / 5) * 100));
      return `
        <div class="breakdown-item">
          <div class="breakdown-head">
            <span>${escapeHtml(s.name)} (${s.credits} cr)</span>
            <span class="mono">${s.gpa.toFixed(2)} / 5.00</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderNotes() {
  const list = document.getElementById("savedCommentsList");
  if (!list) return;
  if (!notes.length) {
    list.innerHTML = `<p class="muted">No notes saved yet.</p>`;
    return;
  }
  list.innerHTML = notes
    .map(
      (n) => `
      <div class="note-item">
        <div>${escapeHtml(n.text)}</div>
        <span class="note-time">${escapeHtml(n.time)}</span>
      </div>
    `
    )
    .join("");
}

function renderAll() {
  const stats = computeTotals();
  renderKpis(stats);
  renderSemesterFilter();
  renderSemesters(stats);
  renderBreakdown(stats);
  renderNotes();
}

function loadSampleDataset() {
  if (semesters.length && !confirm("Load sample data? This replaces your current semesters. You can undo afterward.")) return;
  pushUndoSnapshot();
  semesters = [
    {
      id: "sem_sample_1",
      name: "100L First Semester",
      courses: [
        { name: "CSC 101 - Intro to Computing", credit: 3, grade: "A", point: 5 },
        { name: "MTH 101 - Elementary Maths", credit: 3, grade: "B", point: 4 },
        { name: "PHY 101 - Mechanics", credit: 2, grade: "A", point: 5 }
      ]
    },
    {
      id: "sem_sample_2",
      name: "200L Second Semester",
      courses: [
        { name: "CSC 202 - Data Structures", credit: 3, grade: "A", point: 5 },
        { name: "SEN 201 - Software Eng", credit: 2, grade: "B", point: 4 }
      ]
    }
  ];
  persistData(false);
  renderAll();
  showToast("Loaded sample semester records");
}

function calculateTargetGpa() {
  const target = parseFloat(document.getElementById("targetCgpaInput").value);
  const futureCredits = parseInt(document.getElementById("upcomingCreditsInput").value, 10);
  const box = document.getElementById("targetResultBox");

  if (Number.isNaN(target) || target < 0 || target > 5 || Number.isNaN(futureCredits) || futureCredits < 1) {
    box.textContent = "Please enter a valid target CGPA (0.00–5.00) and upcoming credits (at least 1).";
    return;
  }

  const { totalCredits, totalPoints } = computeTotals();
  const combinedCredits = totalCredits + futureCredits;
  const requiredTotalPoints = target * combinedCredits;
  const neededPoints = requiredTotalPoints - totalPoints;
  const requiredGpa = neededPoints / futureCredits;

  if (requiredGpa > 5) {
    box.innerHTML = `To hit <strong>${target.toFixed(2)}</strong> across <strong>${futureCredits}</strong> new credits, you would need a <strong>${requiredGpa.toFixed(2)}</strong> GPA—above the 5.00 maximum scale.`;
  } else if (requiredGpa <= 0) {
    box.innerHTML = `Your current quality points already exceed what is needed for <strong>${target.toFixed(2)}</strong> CGPA even with <strong>0.00</strong> in the next ${futureCredits} credits.`;
  } else {
    box.innerHTML = `To achieve a <strong>${target.toFixed(2)}</strong> CGPA after ${futureCredits} credits, you need an average GPA of <strong class="mono">${requiredGpa.toFixed(2)}</strong> in upcoming courses.`;
  }
}

function simulateHypotheticalCourse() {
  const name = document.getElementById("simCourseName").value.trim() || "Simulated Course";
  const credits = parseInt(document.getElementById("simCredits").value, 10);
  const point = parseInt(document.getElementById("simGrade").value, 10);
  const box = document.getElementById("simResultBox");

  if (Number.isNaN(credits) || credits < 1) {
    box.textContent = "Enter valid credit units to run a simulation.";
    return;
  }

  const current = computeTotals();
  const newCredits = current.totalCredits + credits;
  const newPoints = current.totalPoints + credits * point;
  const projected = newCredits > 0 ? newPoints / newCredits : 0;

  box.innerHTML = `Adding <strong>${escapeHtml(name)}</strong> (${credits} cr, ${point} pts) moves CGPA from <span class="mono">${current.cgpa.toFixed(2)}</span> to <strong class="mono">${projected.toFixed(2)}</strong>.`;
}

function exportToCsv() {
  const rows = [["Student Name", "Matric No", "Semester", "Course", "Credits", "Grade", "Point", "Quality Points"]];
  semesters.forEach((sem) => {
    sem.courses.forEach((c) => {
      rows.push([
        sessionUser.fullName || sessionUser.username,
        sessionUser.matricNo || "",
        sem.name,
        c.name,
        c.credit,
        c.grade,
        c.point,
        c.credit * c.point
      ]);
    });
  });

  const csvContent = rows
    .map((r) => r.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${sessionUser.username}_cgpa_report.csv`;
  link.click();
  URL.revokeObjectURL(url);
  showToast("Exported CSV report");
}

function exportToExcel() {
  if (typeof XLSX === "undefined") {
    showToast("Excel library not loaded yet");
    return;
  }
  const rows = [["Semester", "Course", "Credits", "Grade", "Point", "Quality Points"]];
  semesters.forEach((sem) => {
    sem.courses.forEach((c) => {
      rows.push([sem.name, c.name, c.credit, c.grade, c.point, c.credit * c.point]);
    });
  });
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "CGPA Report");
  XLSX.writeFile(wb, `${sessionUser.username}_cgpa_report.xlsx`);
  showToast("Exported Excel workbook");
}

function exportToPdf() {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    showToast("PDF library not loaded yet");
    return;
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const stats = computeTotals();
  let y = 16;

  doc.setFontSize(15);
  doc.text("Academic GPA & CGPA Statement", 14, y);
  y += 8;

  doc.setFontSize(10);
  doc.text(`Student: ${sessionUser.fullName || sessionUser.username} (${sessionUser.matricNo || "Demo Profile"})`, 14, y);
  y += 6;
  doc.text(`Cumulative CGPA: ${stats.cgpa.toFixed(2)} | Total Credits: ${stats.totalCredits}`, 14, y);
  y += 10;

  semesters.forEach((sem) => {
    if (y > 265) {
      doc.addPage();
      y = 16;
    }
    doc.setFontSize(12);
    doc.text(sem.name, 14, y);
    y += 6;
    doc.setFontSize(10);
    sem.courses.forEach((c) => {
      if (y > 275) {
        doc.addPage();
        y = 16;
      }
      doc.text(`• ${c.name} — ${c.credit} cr | Grade: ${c.grade} (${c.point} pts)`, 18, y);
      y += 5.5;
    });
    y += 5;
  });

  doc.save(`${sessionUser.username}_cgpa_statement.pdf`);
  showToast("Exported PDF statement");
}

function applyTheme(theme) {
  const isSlate = theme === "slate";
  document.body.classList.toggle("theme-slate", isSlate);
  const label = document.getElementById("themeLabel");
  if (label) label.textContent = isSlate ? "Slate" : "Light";
  localStorage.setItem("gradpulse_theme", theme);
  writeCookie("gradpulse_theme", theme, 30);
}

function setupTabs() {
  const tabButtons = [...document.querySelectorAll(".tab-btn")];
  const panels = [...document.querySelectorAll(".tab-panel")];

  function activateTab(tabName, moveFocus = false) {
    tabButtons.forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
      btn.tabIndex = active ? 0 : -1;
    });
    panels.forEach((panel) => {
      const active = panel.id === `tab-${tabName}`;
      panel.classList.toggle("active", active);
      panel.hidden = !active;
    });
    if (moveFocus) {
      tabButtons.find((btn) => btn.dataset.tab === tabName).focus();
    }
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => activateTab(btn.dataset.tab));
    btn.addEventListener("keydown", (e) => {
      const currentIndex = tabButtons.indexOf(btn);
      let nextIndex = currentIndex;
      if (e.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabButtons.length;
      else if (e.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabButtons.length) % tabButtons.length;
      else if (e.key === "Home") nextIndex = 0;
      else if (e.key === "End") nextIndex = tabButtons.length - 1;
      else return;
      e.preventDefault();
      activateTab(tabButtons[nextIndex].dataset.tab, true);
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.altKey && ["1", "2", "3"].includes(e.key)) {
      const map = { "1": "planner", "2": "simulator", "3": "analytics" };
      activateTab(map[e.key]);
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
      e.preventDefault();
      undoLastChange();
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("activeStudentName").textContent = sessionUser.fullName || sessionUser.username;
  document.getElementById("activeStudentId").textContent = sessionUser.matricNo ? `· ${sessionUser.matricNo}` : "";

  const savedTheme = localStorage.getItem("gradpulse_theme") || readCookie("gradpulse_theme") || "light";
  applyTheme(savedTheme);

  document.getElementById("themeToggleBtn").addEventListener("click", () => {
    const next = document.body.classList.contains("theme-slate") ? "light" : "slate";
    applyTheme(next);
  });

  document.getElementById("logoutBtn").addEventListener("click", () => {
    localStorage.removeItem("gradpulse_session");
    clearCookie("gradpulse_session");
    window.location.href = "login.html";
  });

  document.getElementById("createSemesterForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("semesterNameInput");
    const name = input.value.trim();
    if (!name) return;
    pushUndoSnapshot();
    semesters.push({
      id: `sem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      courses: []
    });
    input.value = "";
    persistData(false);
    renderAll();
    showToast(`Created ${name}`);
  });

  document.getElementById("semesterFilter").addEventListener("change", (e) => {
    filterSemester = e.target.value;
    renderSemesters(computeTotals());
  });

  document.getElementById("courseSearchInput").addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderSemesters(computeTotals());
  });

  document.getElementById("loadSampleBtn").addEventListener("click", loadSampleDataset);
  document.getElementById("undoActionBtn").addEventListener("click", undoLastChange);
  document.getElementById("saveNowBtn").addEventListener("click", () => persistData(true));
  document.getElementById("exportCsvBtn").addEventListener("click", exportToCsv);
  document.getElementById("exportExcelBtn").addEventListener("click", exportToExcel);
  document.getElementById("exportPdfBtn").addEventListener("click", exportToPdf);

  document.getElementById("clearAllSemestersBtn").addEventListener("click", () => {
    if (!semesters.length) return;
    if (!confirm("Clear all semesters for this demo profile?")) return;
    pushUndoSnapshot();
    semesters = [];
    persistData(false);
    renderAll();
    showToast("Cleared all semesters");
  });

  document.getElementById("calcTargetBtn").addEventListener("click", calculateTargetGpa);
  document.getElementById("runSimBtn").addEventListener("click", simulateHypotheticalCourse);

  document.getElementById("commentForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const area = document.getElementById("userComment");
    const text = area.value.trim();
    if (!text) return;
    notes.unshift({
      text,
      time: new Date().toLocaleString()
    });
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
    area.value = "";
    renderNotes();
    showToast("Saved note locally");
  });

  setupTabs();
  loadInitialData();
  renderAll();
});