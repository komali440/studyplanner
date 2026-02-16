/* ===========================
   AI Study Planner – Logic
   =========================== */

// ---------- Gemini API Key ----------
const GEMINI_API_KEY = 'AIzaSyC9Hlj803JK5pt0nYX3BxVAIq-rseeE278';

// ---------- DOM refs ----------
const form = document.getElementById('planner-form');
const subjectInput = document.getElementById('subject');
const topicsInput = document.getElementById('topics');
const examDateInput = document.getElementById('exam-date');
const hoursInput = document.getElementById('hours');
const errorMsg = document.getElementById('error-msg');
const outputSection = document.getElementById('output-section');
const scheduleBody = document.getElementById('schedule-body');
const subjectBadge = document.getElementById('subject-badge');
const statsRow = document.getElementById('stats-row');
const progressPct = document.getElementById('progress-pct');
const progressFill = document.getElementById('progress-fill');
const resetBtn = document.getElementById('reset-btn');
const darkToggle = document.getElementById('dark-mode-toggle');
const aiTipsBtn = document.getElementById('ai-tips-btn');
const aiSection = document.getElementById('ai-section');
const aiLoading = document.getElementById('ai-loading');
const aiTipsContent = document.getElementById('ai-tips-content');

// ---------- Helpers ----------

/** Format a Date object as "Mon, 16 Feb 2026" */
function fmtDate(d) {
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Add `n` days to a Date and return a new Date */
function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

/** Get a localStorage key scoped to the current schedule */
function storageKey(subject) {
  return `study_planner_${subject.toLowerCase().replace(/\s+/g, '_')}`;
}

// ---------- Core Scheduling Algorithm ----------

/**
 * Distributes topics across available study days.
 *
 * Algorithm:
 * 1. Calculate total days between today and exam date.
 * 2. Reserve the last day for revision of ALL topics.
 * 3. Spread topics evenly across the remaining days.
 * 4. Allocate hours proportionally (total daily hours / topics-on-that-day).
 *
 * @param {string[]} topics  – list of topic names
 * @param {Date}     startDate
 * @param {number}   totalDays – number of days including today
 * @param {number}   hoursPerDay
 * @returns {Array<{date: Date, topics: string[], hours: number, isRevision: boolean}>}
 */
function generateSchedule(topics, startDate, totalDays, hoursPerDay) {
  const schedule = [];

  // If only 1 day, put everything on that day as revision
  if (totalDays <= 1) {
    schedule.push({
      date: new Date(startDate),
      topics: [...topics],
      hours: hoursPerDay,
      isRevision: true,
    });
    return schedule;
  }

  const studyDays = totalDays - 1; // last day = revision
  const topicCount = topics.length;

  // If more study days than topics, cycle topics
  // If fewer study days, pack multiple topics per day
  for (let d = 0; d < studyDays; d++) {
    const dayTopics = [];

    if (topicCount <= studyDays) {
      // Few topics → spread: each topic gets ~ studyDays/topicCount days
      // Simple mapping: topic index for this day
      const idx = Math.floor((d * topicCount) / studyDays);
      dayTopics.push(topics[idx]);
    } else {
      // Many topics → pack: assign ceil(topicCount/studyDays) topics per day
      const perDay = Math.ceil(topicCount / studyDays);
      const startIdx = d * perDay;
      const endIdx = Math.min(startIdx + perDay, topicCount);
      for (let i = startIdx; i < endIdx; i++) {
        dayTopics.push(topics[i]);
      }
    }

    if (dayTopics.length === 0) continue;

    const hoursEach = +(hoursPerDay / dayTopics.length).toFixed(1);

    schedule.push({
      date: addDays(startDate, d),
      topics: dayTopics,
      hours: hoursPerDay,
      hoursEach,
      isRevision: false,
    });
  }

  // Revision day
  schedule.push({
    date: addDays(startDate, studyDays),
    topics: [...topics],
    hours: hoursPerDay,
    hoursEach: +(hoursPerDay / topics.length).toFixed(1),
    isRevision: true,
  });

  return schedule;
}

// ---------- Rendering ----------

function renderSchedule(subject, schedule) {
  // Badge
  subjectBadge.textContent = subject;

  // Stats
  const totalTopics = new Set(schedule.flatMap((s) => s.topics)).size;
  const totalDays = schedule.length;
  const totalHours = schedule.reduce((s, r) => s + r.hours, 0);

  statsRow.innerHTML = `
    <div class="stat-chip">📘 Topics: <span class="stat-value">${totalTopics}</span></div>
    <div class="stat-chip">📅 Days: <span class="stat-value">${totalDays}</span></div>
    <div class="stat-chip">⏰ Total Hours: <span class="stat-value">${totalHours}</span></div>
  `;

  // Load saved progress
  const saved = JSON.parse(localStorage.getItem(storageKey(subject)) || '{}');

  // Table rows
  scheduleBody.innerHTML = '';

  schedule.forEach((row, dayIdx) => {
    const tr = document.createElement('tr');
    if (row.isRevision) tr.classList.add('revision-row');

    // Day #
    const tdDay = document.createElement('td');
    tdDay.textContent = row.isRevision ? '🔁' : `Day ${dayIdx + 1}`;
    tr.appendChild(tdDay);

    // Date
    const tdDate = document.createElement('td');
    tdDate.textContent = fmtDate(row.date);
    tr.appendChild(tdDate);

    // Topics with checkboxes
    const tdTopics = document.createElement('td');
    row.topics.forEach((topic, tIdx) => {
      const id = `chk-${dayIdx}-${tIdx}`;
      const wrap = document.createElement('div');
      wrap.className = 'topic-check';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.id = id;
      cb.checked = !!(saved[id]);
      cb.addEventListener('change', () => onCheckChange(subject));

      const lbl = document.createElement('label');
      lbl.htmlFor = id;
      lbl.textContent = topic + (row.hoursEach ? ` (${row.hoursEach}h)` : '');

      wrap.appendChild(cb);
      wrap.appendChild(lbl);
      tdTopics.appendChild(wrap);
    });
    tr.appendChild(tdTopics);

    // Hours
    const tdHours = document.createElement('td');
    tdHours.textContent = `${row.hours}h`;
    tr.appendChild(tdHours);

    // Day-level progress checkbox
    const tdProg = document.createElement('td');
    const dayId = `day-${dayIdx}`;
    const dayCb = document.createElement('input');
    dayCb.type = 'checkbox';
    dayCb.className = 'day-check';
    dayCb.id = dayId;
    dayCb.checked = !!(saved[dayId]);
    dayCb.title = 'Mark entire day as done';
    dayCb.addEventListener('change', () => {
      // Also check all topic checkboxes in this row
      const topicCbs = tr.querySelectorAll('.topic-check input[type="checkbox"]');
      topicCbs.forEach((c) => (c.checked = dayCb.checked));
      onCheckChange(subject);
    });
    tdProg.appendChild(dayCb);
    tr.appendChild(tdProg);

    scheduleBody.appendChild(tr);
  });

  // Show output
  outputSection.classList.remove('hidden');
  outputSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

  updateProgress(subject);
}

// ---------- Progress ----------

function onCheckChange(subject) {
  saveProgress(subject);
  updateProgress(subject);
}

function saveProgress(subject) {
  const checks = outputSection.querySelectorAll('input[type="checkbox"]');
  const state = {};
  checks.forEach((cb) => {
    if (cb.checked) state[cb.id] = true;
  });
  localStorage.setItem(storageKey(subject), JSON.stringify(state));
}

function updateProgress(subject) {
  const all = outputSection.querySelectorAll('.topic-check input[type="checkbox"]');
  if (all.length === 0) return;
  const done = [...all].filter((c) => c.checked).length;
  const pct = Math.round((done / all.length) * 100);
  progressPct.textContent = `${pct}%`;
  progressFill.style.width = `${pct}%`;
}

// ---------- Form Handling ----------

form.addEventListener('submit', (e) => {
  e.preventDefault();
  errorMsg.textContent = '';

  const subject = subjectInput.value.trim();
  const topicsRaw = topicsInput.value.trim();
  const examDateVal = examDateInput.value;
  const hoursPerDay = parseInt(hoursInput.value, 10);

  // Validation
  if (!subject) return showError('Please enter a subject name.');
  if (!topicsRaw) return showError('Please enter at least one topic.');
  if (!examDateVal) return showError('Please select your exam date.');
  if (!hoursPerDay || hoursPerDay < 1) return showError('Study hours must be at least 1.');
  if (hoursPerDay > 16) return showError('Study hours cannot exceed 16 per day.');

  const topics = topicsRaw
    .split(',')
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  if (topics.length === 0) return showError('Please enter valid topic names.');

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const examDate = new Date(examDateVal + 'T00:00:00');

  const diffMs = examDate - today;
  const totalDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24)) + 1; // inclusive of today

  if (totalDays <= 0) return showError('Exam date must be today or in the future.');

  // Generate & render
  const schedule = generateSchedule(topics, today, totalDays, hoursPerDay);
  renderSchedule(subject, schedule);
});

function showError(msg) {
  errorMsg.textContent = msg;
}

// ---------- Reset ----------

resetBtn.addEventListener('click', () => {
  form.reset();
  errorMsg.textContent = '';
  outputSection.classList.add('hidden');
  scheduleBody.innerHTML = '';
});

// ---------- Dark Mode ----------

function applyDarkMode(isDark) {
  document.body.classList.toggle('dark', isDark);
  darkToggle.querySelector('.toggle-icon').textContent = isDark ? '☀️' : '🌙';
  localStorage.setItem('study_planner_dark', isDark ? '1' : '0');
}

darkToggle.addEventListener('click', () => {
  const isDark = !document.body.classList.contains('dark');
  applyDarkMode(isDark);
});

// Init dark mode from preference
(function initDarkMode() {
  const pref = localStorage.getItem('study_planner_dark');
  if (pref === '1') {
    applyDarkMode(true);
  } else if (pref === null && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    applyDarkMode(true);
  }
})();

// ---------- Set min date for exam date input ----------
(function setMinDate() {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  examDateInput.min = `${yyyy}-${mm}-${dd}`;
})();
