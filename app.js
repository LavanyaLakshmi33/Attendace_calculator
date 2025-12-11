
// app.js — Day · Calendar · Overview UI (FULL UPDATED)
// This is the complete app.js with the new 2-week plan integrated into Overview.
const LS_TT = "tt_v3";
const LS_DATA = "att_v3";
let timetable = JSON.parse(localStorage.getItem(LS_TT) || "null");
let records = JSON.parse(localStorage.getItem(LS_DATA) || "[]"); // {date, subj, status, slot}
const days = ["Mon","Tue","Wed","Thu","Fri"];
const el = id => document.getElementById(id);

// date window
const MIN_DATE = "2025-12-01";
const MAX_DATE = "2026-04-30";

function saveTT(){ localStorage.setItem(LS_TT, JSON.stringify(timetable)); }
function saveData(){ localStorage.setItem(LS_DATA, JSON.stringify(records)); }

/* ---------- TWO-WEEK PLAN helper ---------- */
/**
 * Compute 2-week plan for a subject.
 * att: attended so far
 * tot: total so far (cancelled excluded)
 * perWeek: classes per week for subject
 * targetPercent: integer e.g. 70
 * returns: { U, x_needed, max_skips, feasible }
 */
function computeTwoWeekPlan(att, tot, perWeek, targetPercent){
  const T = targetPercent / 100.0;
  const U = Number(perWeek || 0) * 2; // classes scheduled in next 2 weeks

  // minimal attendances needed to reach target after 2 weeks
  const rawNeeded = (T * (tot + U)) - att;
  const x_needed = rawNeeded <= 0 ? 0 : Math.ceil(rawNeeded);

  // maximum skips possible while staying >= target
  const rawMaxSkips = (att + U) - (T * (tot + U));
  let max_skips = rawMaxSkips <= 0 ? 0 : Math.floor(rawMaxSkips);

  const feasible = x_needed <= U;

  // clamp to valid range
  const clamp = n => Math.max(0, Math.min(U, n));

  return {
    U,
    x_needed: clamp(x_needed),
    max_skips: clamp(max_skips),
    feasible
  };
}

/* ---------- Tabs wiring ---------- */
document.querySelectorAll('.tab-btn').forEach(btn=>{
  btn.addEventListener('click', (e)=>{
    document.querySelectorAll('.tab-btn').forEach(b=> b.classList.remove('active'));
    btn.classList.add('active');
    const tab = btn.dataset.tab;
    showPanel(tab);
  });
});
function showPanel(tab){
  el('dayPanel').style.display = tab === 'day' ? 'block' : 'none';
  el('calendarPanel').style.display = tab === 'calendar' ? 'block' : 'none';
  el('overviewPanel').style.display = tab === 'overview' ? 'block' : 'none';
  if(tab === 'overview') renderOverview();
  if(tab === 'day') renderDayView(el('selectedDate').value);
  if(tab === 'calendar') openCalendarModal(true);
}

/* ---------- UI wiring ---------- */
document.getElementById('editTimetableBtn').addEventListener('click', ()=> openTimetable(true));
document.getElementById('showAllSubjects').addEventListener('change', (e)=> {
  el('subjectsContainer').style.display = e.target.checked ? 'block' : 'none';
});
document.getElementById('todayBtn').addEventListener('click', ()=> {
  const today = new Date();
  const iso = today.toISOString().slice(0,10);
  if(iso < MIN_DATE || iso > MAX_DATE) alert("Today's date is outside allowed range (Dec 2025 — Apr 2026). Pick a date from the selector.");
  else { el('selectedDate').value = iso; renderDayView(iso); }
});
const dateInput = el('selectedDate');
dateInput.min = MIN_DATE; dateInput.max = MAX_DATE;
dateInput.addEventListener('change', ()=> {
  if(dateInput.value) renderDayView(dateInput.value);
});

// Calendar button opens calendar tab/panel
document.getElementById('calendarBtn').addEventListener('click', ()=> {
  document.querySelector('.tab-btn[data-tab="calendar"]').click();
});

/* ---------- Timetable modal ---------- */
function openTimetable(open=true){ el('ttModal').style.display = open ? 'flex' : 'none'; if(open) renderTimetableGrid(); }
function renderTimetableGrid(){
  const grid = el('ttGrid'); grid.innerHTML = '';
  grid.appendChild(makeHeader('')); days.forEach(d=> grid.appendChild(makeHeader(d)));
  const slots = (timetable && timetable.slots) ? timetable.slots : Number(el('slotsCount').value || 6);
  el('slotsCount').value = slots;
  for(let r=1;r<=slots;r++){
    grid.appendChild(makeHeader('Slot ' + r));
    for(let c=0;c<days.length;c++){
      const div = document.createElement('div'); div.className='tt-cell';
      const input = document.createElement('input'); input.className='tt-input';
      input.placeholder = 'subject (e.g. Maths or Physics|lab)';
      input.dataset.r = r-1; input.dataset.c = c;
      input.value = (timetable && timetable.grid && timetable.grid[r-1] && timetable.grid[r-1][c]) ? timetable.grid[r-1][c] : '';
      div.appendChild(input);
      grid.appendChild(div);
    }
  }
}
function makeHeader(text){ const d = document.createElement('div'); d.className='tt-header'; d.textContent=text; return d; }
document.getElementById('rebuildGrid').addEventListener('click', ()=> renderTimetableGrid());
document.getElementById('fillSample').addEventListener('click', ()=>{
  timetable = { slots:6, grid: [
    ["Maths","DS","Physics|lab","OS","Maths"],
    ["Eng","DS","Chem","OS","Maths"],
    ["Maths","DS","","OS","PE|lab"],
    ["Eng","Chem","DS","OS","Maths"],
    ["PE|lab","DS","Chem","OS","Maths"],
    ["LabA|lab","","LabB|lab","",""]
  ]};
  saveTT(); renderTimetableGrid();
});
document.getElementById('saveTimetable').addEventListener('click', ()=>{
  const slots = Number(el('slotsCount').value) || 6;
  const grid = [];
  for(let r=0;r<slots;r++){
    grid[r]=[];
    for(let c=0;c<days.length;c++){
      const input = document.querySelector(`input[data-r='${r}'][data-c='${c}']`);
      grid[r][c] = input ? input.value.trim() : '';
    }
  }
  timetable = { slots, grid, savedAt: new Date().toISOString() };
  saveTT();
  generateSubjectsFromTimetable();
  openTimetable(false);
  // refresh panels
  renderDayView(el('selectedDate').value);
  renderOverview();
});
document.getElementById('cancelTimetable').addEventListener('click', ()=>{
  if(!timetable) { alert("Please save a timetable first."); return; }
  openTimetable(false);
});

/* ---------- Subjects generation ---------- */
function generateSubjectsFromTimetable(){
  if(!timetable || !timetable.grid) return;
  const counts = {};
  for(let r=0;r<timetable.slots;r++){
    for(let c=0;c<days.length;c++){
      let raw = (timetable.grid[r] && timetable.grid[r][c]) ? timetable.grid[r][c].trim() : '';
      if(!raw) continue;
      let isLab = false; let name = raw;
      if(raw.includes('|')){ const parts = raw.split('|'); name = parts[0].trim(); if(parts[1] && parts[1].toLowerCase().includes('lab')) isLab=true; }
      counts[name] = counts[name] || { name, perWeek: 0, type: isLab ? 'lab' : 'theory' };
      counts[name].perWeek += 1;
      if(isLab) counts[name].type = 'lab';
    }
  }
  const existing = getSubjectsFromRecords();
  const subjects = [];
  Object.values(counts).forEach(c=>{
    const prev = existing[c.name] || {};
    let perWeek = c.perWeek || (c.type==='lab' ? 1 : 4);
    if(prev.perWeek) perWeek = prev.perWeek;
    subjects.push({ name: c.name, type: c.type || (perWeek===1?'lab':'theory'), perWeek, attended: prev.attended||0, total: prev.total||0 });
  });
  timetable.subjects = subjects;
  saveTT();
}

/* ---------- derive subject stats from logs ---------- */
function getSubjectsFromRecords(){
  const map = {};
  if(timetable && timetable.subjects){
    timetable.subjects.forEach(s => map[s.name] = { attended:0, total:0, perWeek: s.perWeek || (s.type==='lab'?1:4), type: s.type || 'theory' });
  }
  records.forEach(r => {
    if(!r.subj) return;
    map[r.subj] = map[r.subj] || { attended:0, total:0, perWeek:4, type:'theory' };
    if(r.status === 'present') { map[r.subj].attended += 1; map[r.subj].total += 1; }
    if(r.status === 'absent') { map[r.subj].total += 1; }
  });
  return map;
}

/* ---------- Day view (home) ---------- */
function renderDayView(dateStr){
  const container = el('dayPanel');
  container.innerHTML = '';
  if(!dateStr) { container.innerHTML = `<div class="card note">Pick a date to see classes.</div>`; return; }
  if(dateStr < MIN_DATE || dateStr > MAX_DATE){
    container.innerHTML = `<div class="card note">Selected date outside allowed range (Dec 2025 — Apr 2026).</div>`; return;
  }
  const dObj = new Date(dateStr);
  const dow = dObj.getDay();
  if(dow < 1 || dow > 5){ container.innerHTML = `<div class="card note">No classes on weekends.</div>`; return; }
  const col = dow - 1;
  const slots = (timetable && timetable.slots) ? timetable.slots : 6;
  const classes = [];
  for(let r=0;r<slots;r++){
    const raw = (timetable && timetable.grid && timetable.grid[r] && timetable.grid[r][col]) ? timetable.grid[r][col].trim() : '';
    if(!raw) continue;
    let name = raw; let isLab = false;
    if(raw.includes('|')){ const parts = raw.split('|'); name = parts[0].trim(); if(parts[1] && parts[1].toLowerCase().includes('lab')) isLab=true; }
    classes.push({ name, slot: r, isLab });
  }

  const card = document.createElement('section'); card.className='card day-card';
  card.innerHTML = `<h2 style="margin:0">Classes for ${new Date(dateStr).toDateString()}</h2><div class="note">Click a status button to mark attendance for that class on this date.</div>`;
  if(classes.length === 0){
    card.innerHTML += `<div class="note" style="margin-top:8px">No classes scheduled for this day.</div>`;
    container.appendChild(card); return;
  }

  classes.forEach(cls => {
    const row = document.createElement('div'); row.className='class-row';
    const info = document.createElement('div'); info.className='class-info';
    info.innerHTML = `<div style="font-weight:700">${cls.name} ${cls.isLab ? '<span class="small">| lab</span>' : ''}</div><div class="note">Slot ${cls.slot+1}</div>`;
    const actions = document.createElement('div'); actions.className='class-actions';
    const presentBtn = document.createElement('button'); presentBtn.textContent = 'Present'; presentBtn.className='secondary';
    const absentBtn = document.createElement('button'); absentBtn.textContent = 'Absent'; absentBtn.className='danger';
    const cancelBtn = document.createElement('button'); cancelBtn.textContent = 'Cancelled'; cancelBtn.className='secondary';
    [presentBtn, absentBtn, cancelBtn].forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const status = btn.textContent.toLowerCase() === 'present' ? 'present' : (btn.textContent.toLowerCase() === 'absent' ? 'absent' : 'cancel');
        records = records.filter(r => !(r.date === dateStr && r.subj === cls.name && r.slot === String(cls.slot)));
        records.push({ date: dateStr, subj: cls.name, status, slot: String(cls.slot) });
        saveData(); renderDayView(dateStr); if(el('showAllSubjects').checked) renderOverview();
      });
    });
    const existing = records.find(r => r.date === dateStr && r.subj === cls.name && r.slot === String(cls.slot));
    const statusLabel = document.createElement('div'); statusLabel.className='note';
    statusLabel.textContent = existing ? `Marked: ${existing.status}` : 'Not marked';
    actions.appendChild(presentBtn); actions.appendChild(absentBtn); actions.appendChild(cancelBtn); actions.appendChild(statusLabel);
    row.appendChild(info); row.appendChild(actions);
    card.appendChild(row);
  });

  const summaryRow = document.createElement('div'); summaryRow.className='row'; summaryRow.style.marginTop='8px';
  const viewLogsBtn = document.createElement('button'); viewLogsBtn.textContent = 'View Logs for Day'; viewLogsBtn.className='secondary';
  viewLogsBtn.addEventListener('click', ()=> openLogsForDate(dateStr));
  summaryRow.appendChild(viewLogsBtn);
  card.appendChild(summaryRow);

  el('dayPanel').innerHTML = '';
  el('dayPanel').appendChild(card);

  // also update overview if visible
  if(document.querySelector('.tab-btn[data-tab="overview"]').classList.contains('active')) renderOverview();
}

/* ---------- Logs for a date ---------- */
function openLogsForDate(dateStr){
  el('todayModalTitle').textContent = `Logs — ${new Date(dateStr).toDateString()}`;
  const list = document.createElement('div'); list.className='log-list';
  const filtered = records.filter(r=> r.date === dateStr).sort((a,b)=> a.subj.localeCompare(b.subj));
  if(!filtered.length) list.innerHTML = `<div class="note">No logs for this date.</div>`;
  filtered.forEach(r=>{
    const row = document.createElement('div'); row.style.display='flex'; row.style.justifyContent='space-between'; row.style.alignItems='center'; row.style.padding='6px 4px';
    row.innerHTML = `<div><strong>${r.subj}</strong> • slot ${Number(r.slot)+1}</div><div style="display:flex; gap:8px; align-items:center"><div class="note">${r.status}</div><button class="secondary">Delete</button></div>`;
    row.querySelector('button').addEventListener('click', ()=>{
      if(confirm(`Delete ${r.subj} ${r.date} ${r.status}?`)){ records = records.filter(x=> x !== r); saveData(); openLogsForDate(dateStr); renderDayView(el('selectedDate').value); }
    });
    list.appendChild(row);
  });
  el('todayList').innerHTML = ''; el('todayList').appendChild(list);
  el('todayModal').style.display = 'flex';
}
document.getElementById('closeToday').addEventListener('click', ()=> el('todayModal').style.display = 'none');

/* ---------- Overview panel (with 2-week plan integrated) ---------- */
function renderOverview(){
  const panel = el('overviewPanel');
  panel.innerHTML = '';
  if(!timetable || !timetable.subjects || !timetable.subjects.length){
    panel.innerHTML = `<div class="card note">No subjects detected. Click "Edit Timetable" and save your weekly slots.</div>`; return;
  }
  const subjMap = getSubjectsFromRecords();
  // top summary: subjects below target
  const target = Number(el('targetPercent').value || 70);
  const below = [];
  Object.keys(subjMap).forEach(name => {
    const st = subjMap[name];
    const pct = st.total === 0 ? 0 : (st.attended / st.total * 100);
    if(pct < target) below.push({ name, pct: Number(pct.toFixed(2)), st });
  });
  const topCard = document.createElement('section'); topCard.className='card';
  topCard.innerHTML = `<h2 style="margin:0">Overview</h2><div class="note" style="margin-top:6px">Target: ${target}% — ${below.length} subject(s) below target.</div>`;
  if(below.length){
    const list = document.createElement('div'); list.className='note'; list.style.marginTop='8px';
    below.forEach(b => list.innerHTML += `<div>• ${b.name} — ${b.pct}%</div>`);
    topCard.appendChild(list);
  } else {
    topCard.innerHTML += `<div class="note" style="margin-top:8px; color:var(--success)">All subjects are at or above ${target}% ✅</div>`;
  }
  panel.appendChild(topCard);

  // grid of subject cards
  const grid = document.createElement('div'); grid.className='overview-grid';
  (timetable.subjects || []).forEach(s=>{
    const stats = subjMap[s.name] || { attended:0, total:0, perWeek: s.perWeek || (s.type==='lab'?1:4), type: s.type || 'theory' };
    const pct = stats.total === 0 ? 0 : (stats.attended / stats.total * 100);
    const percentStr = pct.toFixed(2) + '%';
    const maxSkips = calculateMaxSkips(stats.attended, stats.total, target);
    const need = calculateNeedToReach(stats.attended, stats.total, target);
    const weeks = stats.perWeek > 0 ? Math.ceil(need / stats.perWeek) : '—';

    // new 2-week plan computation
    const twoWeek = computeTwoWeekPlan(stats.attended, stats.total, stats.perWeek || (s.type==='lab'?1:4), target);
    const currentPct = stats.total === 0 ? 0 : (stats.attended / stats.total * 100);

    // build two-week HTML block
    const twoWeekHtml = (() => {
      if(!twoWeek.feasible){
        return `<div class="sub-row"><div class="note">2-week plan</div><div><strong style="color:#e11d48">Impossible to reach ${target}% in 2 weeks (need ${twoWeek.x_needed} &gt; ${twoWeek.U})</strong></div></div>`;
      }
      if(currentPct < target){
        return `<div class="sub-row"><div class="note">Must attend (next 2 weeks)</div><div><strong>${twoWeek.x_needed} / ${twoWeek.U}</strong></div></div>`;
      } else {
        return `<div class="sub-row"><div class="note">Can skip (next 2 weeks)</div><div><strong>${twoWeek.max_skips} / ${twoWeek.U}</strong></div></div>`;
      }
    })();

    const card = document.createElement('div'); card.className='sub-card';
    card.innerHTML = `
      <div class="title">${s.name} <span class="small">(${s.type || stats.type})</span></div>
      <div class="sub-row"><div class="note">Attended</div><div><strong>${stats.attended}</strong></div></div>
      <div class="sub-row"><div class="note">Total (excl. cancelled)</div><div><strong>${stats.total}</strong></div></div>
      <div class="sub-row"><div class="note">Percent</div><div><strong>${percentStr}</strong></div></div>
      <div class="sub-row"><div class="note">Can skip now</div><div><strong>${Math.max(0, maxSkips)}</strong></div></div>
      <div class="sub-row"><div class="note">Must attend</div><div><strong>${need}</strong></div></div>
      <div class="sub-row"><div class="note">Estimated weeks</div><div><strong>${weeks}</strong></div></div>

      <div style="margin-top:6px; border-top:1px dashed #eef3ff; padding-top:6px">
        <div class="sub-row"><div class="note">2-week scheduled classes</div><div><strong>${twoWeek.U}</strong></div></div>
        ${twoWeekHtml}
      </div>

      <div style="margin-top:8px" class="row">
        <button data-action="focus" data-name="${s.name}" class="secondary">Focus on this subject (show upcoming dates)</button>
        <button data-action="logs" data-name="${s.name}" class="secondary">View Logs</button>
      </div>
    `;
    // handlers
    card.querySelectorAll('button').forEach(b=>{
      if(b.dataset.action === 'focus'){
        b.addEventListener('click', ()=> highlightUpcomingDates(s.name, stats.perWeek || (s.type==='lab'?1:4), need));
      } else if(b.dataset.action === 'logs'){
        b.addEventListener('click', ()=> viewLogsForSubject(s.name));
      }
    });
    grid.appendChild(card);
  });
  panel.appendChild(grid);
}

/* helper: highlightUpcomingDates — simple UI that opens calendar and highlights dates where this subject occurs next */
function highlightUpcomingDates(subjName, perWeek, need){
  // open calendar tab
  document.querySelector('.tab-btn[data-tab="calendar"]').click();
  // compute next N dates where subj occurs
  const startDate = new Date(el('selectedDate').value || MIN_DATE);
  const found = [];
  let d = new Date(startDate);
  for(let i=0;i<150 && (found.length < Math.max(need,2)); i++){
    const day = d.getDay(); // 0..6
    if(day >=1 && day <=5 && timetable && timetable.grid){
      const col = day -1;
      for(let r=0;r<(timetable.slots||6); r++){
        const raw = timetable.grid[r] && timetable.grid[r][col] ? timetable.grid[r][col].trim() : '';
        if(!raw) continue;
        const name = raw.includes('|') ? raw.split('|')[0].trim() : raw;
        if(name === subjName){
          found.push(new Date(d));
          break;
        }
      }
    }
    d.setDate(d.getDate() + 1);
  }
  if(found.length === 0) return alert(`No upcoming scheduled dates found for ${subjName} in timetable.`);
  const pretty = found.slice(0, Math.min(found.length, 12)).map(x => x.toISOString().slice(0,10) + ' (' + x.toDateString().slice(0,10) + ')').join('\n');
  alert(`Upcoming scheduled dates for ${subjName} (first matches):\n\n${pretty}\n\nOpen Calendar tab and click those dates to mark attendance.`);
}

/* ---------- Logs viewer for subject ---------- */
function viewLogsForSubject(name){
  const modal = el('todayModal'); el('todayModalTitle').textContent = `Logs — ${name}`;
  const list = document.createElement('div'); list.className='log-list';
  const filtered = records.filter(r=> r.subj === name).sort((a,b)=> b.date.localeCompare(a.date));
  if(!filtered.length) list.innerHTML = `<div class="note">No logs yet for ${name}.</div>`;
  filtered.forEach(r=>{
    const row = document.createElement('div'); row.style.display='flex'; row.style.justifyContent='space-between'; row.style.alignItems='center'; row.style.padding='6px 4px';
    row.innerHTML = `<div><strong>${r.date}</strong> • slot ${Number(r.slot)+1}</div><div style="display:flex; gap:8px; align-items:center"><div class="note">${r.status}</div><button class="secondary">Delete</button></div>`;
    row.querySelector('button').addEventListener('click', ()=>{
      if(confirm(`Delete log ${r.subj} ${r.date} ${r.status}?`)){ records = records.filter(x=> x !== r); saveData(); viewLogsForSubject(name); renderOverview(); renderDayView(el('selectedDate').value); }
    });
    list.appendChild(row);
  });
  el('todayList').innerHTML = ''; el('todayList').appendChild(list);
  modal.style.display = 'flex';
}
document.getElementById('closeToday').addEventListener('click', ()=> el('todayModal').style.display = 'none');

/* ---------- Calendar modal (Dec 2025 -> Apr 2026) ---------- */
const calendarMonths = [
  { year:2025, month:11, label:'Dec 2025' },
  { year:2026, month:0, label:'Jan 2026' },
  { year:2026, month:1, label:'Feb 2026' },
  { year:2026, month:2, label:'Mar 2026' },
  { year:2026, month:3, label:'Apr 2026' }
];

function openCalendarModal(open=true){ el('calendarModal').style.display = open ? 'flex' : 'none'; if(open) { populateMonthSelect(); renderSelectedMonth(0); } }
document.getElementById('closeCalendar').addEventListener('click', ()=> openCalendarModal(false));
function populateMonthSelect(){ const sel = el('monthSelect'); sel.innerHTML = ''; calendarMonths.forEach((m, idx)=> { const opt = document.createElement('option'); opt.value = idx; opt.textContent = m.label; sel.appendChild(opt); }); sel.addEventListener('change', ()=> renderSelectedMonth(Number(sel.value))); }
function renderSelectedMonth(idx){
  const meta = calendarMonths[idx]; if(!meta) return;
  const grid = el('monthGrid'); grid.innerHTML = '';
  const wk = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']; wk.forEach(h => { const d = document.createElement('div'); d.className='weekday-header'; d.textContent=h; grid.appendChild(d); });
  const first = new Date(meta.year, meta.month, 1); const last = new Date(meta.year, meta.month + 1, 0);
  const startWeekday = first.getDay();
  for(let i=0;i<startWeekday;i++){ const blank = document.createElement('div'); blank.className='calendar-day outside'; grid.appendChild(blank); }
  for(let d=1; d<=last.getDate(); d++){
    const dateObj = new Date(meta.year, meta.month, d); const dateStr = dateObj.toISOString().slice(0,10);
    const cell = document.createElement('div'); cell.className='calendar-day';
    const header = document.createElement('div'); header.innerHTML = `<div class="date-num">${d}</div><div class="note">${wk[dateObj.getDay()]}</div>`; cell.appendChild(header);
    const marks = document.createElement('div'); marks.className='marks';
    const weekdayIndex = dateObj.getDay();
    if(weekdayIndex >=1 && weekdayIndex <=5 && timetable && timetable.grid){
      const col = weekdayIndex -1; const subjectsForDay = [];
      for(let r=0;r<timetable.slots;r++){ const raw = timetable.grid[r] && timetable.grid[r][col] ? timetable.grid[r][col].trim() : ''; if(!raw) continue; let name = raw; if(raw.includes('|')) name = raw.split('|')[0].trim(); subjectsForDay.push({ name, slot:r }); }
      if(subjectsForDay.length === 0) marks.innerHTML = `<div class="no-classes">No classes</div>`; else {
        subjectsForDay.forEach(s=>{
          const b = document.createElement('button'); b.textContent = s.name; b.style.width='100%';
          b.addEventListener('click', ()=> { el('selectedDate').value = dateStr; renderDayView(dateStr); openCalendarModal(false); document.querySelector('.tab-btn[data-tab="day"]').click(); });
          marks.appendChild(b);
        });
      }
    } else marks.innerHTML = `<div class="no-classes">No classes</div>`;
    cell.appendChild(marks); grid.appendChild(cell);
  }
}

/* ---------- calculations ---------- */
function calculateMaxSkips(att, tot, targetPercent){
  const T = targetPercent/100; if(T <= 0) return 0; const x = Math.floor((att / T) - tot); return Number.isFinite(x) ? x : 0;
}
function calculateNeedToReach(att, tot, targetPercent){
  const T = targetPercent/100; if(T <= 0) return 0; const numerator = (T * tot) - att; if(numerator <= 0) return 0; const denom = 1 - T; if(denom <= 0) return Infinity; const x = Math.ceil(numerator / denom); return x;
}

/* ---------- Export / Clear ---------- */
document.getElementById('exportCsv').addEventListener('click', ()=>{
  const subjMap = getSubjectsFromRecords(); const header = ['Subject','Attended','Total','PerWeek','Type','Percent']; const rows = [header];
  (timetable.subjects || []).forEach(s=>{ const st = subjMap[s.name] || {attended:0,total:0,perWeek:s.perWeek||4,type:s.type||'theory'}; const pct = st.total ? ((st.attended/st.total)*100).toFixed(2) : '0.00'; rows.push([s.name, st.attended, st.total, st.perWeek||4, st.type||'theory', pct]); });
  rows.push([]); rows.push(['Date','Subject','Slot','Status']); records.forEach(r=> rows.push([r.date, r.subj, (Number(r.slot)+1), r.status]));
  const csv = rows.map(r=> r.map(c=> `"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n'); const blob = new Blob([csv], {type:'text/csv'}); const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href=url; a.download='attendance_export.csv'; a.click(); URL.revokeObjectURL(url);
});
document.getElementById('clearAll').addEventListener('click', ()=>{
  if(confirm("Clear all attendance logs and timetable?")){ localStorage.removeItem(LS_DATA); localStorage.removeItem(LS_TT); records=[]; timetable=null; saveData(); el('selectedDate').value = MIN_DATE; renderDayView(el('selectedDate').value); openTimetable(true); }
});

/* ---------- helpers & init ---------- */
function renderInitial(){
  if(!timetable) openTimetable(true); else generateSubjectsFromTimetable();
  const todayIso = new Date().toISOString().slice(0,10);
  el('selectedDate').value = (todayIso >= MIN_DATE && todayIso <= MAX_DATE) ? todayIso : MIN_DATE;
  // default to Day view
  document.querySelector('.tab-btn[data-tab="day"]').click();
  renderDayView(el('selectedDate').value);
}
renderInitial();
el('targetPercent').addEventListener('change', ()=> {
  if(document.querySelector('.tab-btn[data-tab="overview"]').classList.contains('active')) renderOverview();
});

/* small helpers copied from previous file scope */
function renderSubjects(){
  // keep legacy subject container behavior - show full subject summary if toggled
  const container = el('subjectsContainer'); container.innerHTML = '';
  if(!timetable || !timetable.subjects || !timetable.subjects.length){
    const card = document.createElement('section'); card.className='card'; card.innerHTML = `<div class="note">No subjects detected.</div>`; container.appendChild(card); return;
  }
  const subjMap = getSubjectsFromRecords();
  timetable.subjects.forEach(s=>{
    const stats = subjMap[s.name] || { attended:0, total:0, perWeek: s.perWeek || (s.type==='lab'?1:4), type: s.type || 'theory' };
    const pct = stats.total === 0 ? 0 : (stats.attended / stats.total * 100);
    const percentStr = pct.toFixed(2) + '%';
    const maxSkips = calculateMaxSkips(stats.attended, stats.total, Number(el('targetPercent').value || 70));
    const need = calculateNeedToReach(stats.attended, stats.total, Number(el('targetPercent').value || 70));
    const card = document.createElement('section'); card.className='card subject-card';
    card.innerHTML = `<h3>${s.name}</h3><div class="note">Attended: ${stats.attended} • Total: ${stats.total} • ${percentStr} • Can skip: ${Math.max(0, maxSkips)} • Need: ${need}</div>`;
    container.appendChild(card);
  });
}

function getSubjectsFromRecords(){
  const map = {};
  if(timetable && timetable.subjects){
    timetable.subjects.forEach(s => map[s.name] = { attended:0, total:0, perWeek: s.perWeek || (s.type==='lab'?1:4), type: s.type || 'theory' });
  }
  records.forEach(r => {
    if(!r.subj) return;
    map[r.subj] = map[r.subj] || { attended:0, total:0, perWeek:4, type:'theory' };
    if(r.status === 'present') { map[r.subj].attended += 1; map[r.subj].total += 1; }
    if(r.status === 'absent') { map[r.subj].total += 1; }
  });
  return map;
}

