// Admin Dashboard for Ramanujan Talent Test (SPR High School x Learniz)

const CONFIG = window.APP_CONFIG || {};
const SESSION_KEY = 'rtt_admin_unlocked_v1';
const DEMO_KEY = 'ramanujan_talent_test_demo_v2';
localStorage.removeItem('ramanujan_talent_test_demo_v1');

let firebaseDb = null;
let allRecords = [];

const authGate = document.getElementById('authGate');
const authForm = document.getElementById('authForm');
const passcodeInput = document.getElementById('passcodeInput');
const dashboardSection = document.getElementById('dashboardSection');
const logoutBtn = document.getElementById('logoutBtn');
const adminBanner = document.getElementById('adminBanner');
const modeNote = document.getElementById('modeNote');

const searchInput = document.getElementById('searchInput');
const classFilter = document.getElementById('classFilter');
const roomFilter = document.getElementById('roomFilter');
const studentsTableBody = document.getElementById('studentsTableBody');
const classBreakdown = document.getElementById('classBreakdown');
const refreshBtn = document.getElementById('refreshBtn');
const printTableBtn = document.getElementById('printTableBtn');
const exportCsvBtn = document.getElementById('exportCsvBtn');

const editModal = document.getElementById('editModal');
const editStudentForm = document.getElementById('editStudentForm');
const closeEditModal = document.getElementById('closeEditModal');
const cancelEditBtn = document.getElementById('cancelEditBtn');

document.getElementById('yearNow').textContent = new Date().getFullYear();

function showBanner(msg, type = 'success') {
  adminBanner.textContent = msg;
  adminBanner.className = `status-banner ${type}`;
}

function hideBanner() {
  adminBanner.className = 'status-banner hidden';
}

async function initFirebaseIfConfigured() {
  if (CONFIG.backendMode === 'firebase' && CONFIG.firebaseConfig?.projectId) {
    const [{ initializeApp }, { getFirestore }] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js')
    ]);
    const app = initializeApp(CONFIG.firebaseConfig);
    firebaseDb = getFirestore(app);
    modeNote.textContent = 'Connected to Firebase Firestore';
  } else if (CONFIG.backendMode === 'apps_script' && CONFIG.appsScriptUrl) {
    modeNote.textContent = 'Connected to Google Apps Script';
  } else {
    modeNote.textContent = 'Reading local browser storage (Demo Mode)';
  }
}

// --- Auth Gate ---
authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideBanner();
  const expected = CONFIG.adminPasscode || 'SPR2026';
  if (passcodeInput.value === expected) {
    sessionStorage.setItem(SESSION_KEY, '1');
    passcodeInput.value = '';
    await openDashboard();
  } else {
    showBanner('Incorrect passcode. Please try again.', 'error');
  }
});

logoutBtn.addEventListener('click', () => {
  sessionStorage.removeItem(SESSION_KEY);
  dashboardSection.classList.add('hidden');
  logoutBtn.classList.add('hidden');
  authGate.classList.remove('hidden');
  hideBanner();
});

async function openDashboard() {
  authGate.classList.add('hidden');
  dashboardSection.classList.remove('hidden');
  logoutBtn.classList.remove('hidden');
  await loadRegistrations();
}

// --- Data Loading ---
async function loadRegistrations() {
  hideBanner();
  studentsTableBody.innerHTML = '<tr><td colspan="10" class="empty-cell">Loading registrations...</td></tr>';

  try {
    if (CONFIG.backendMode === 'firebase' && firebaseDb) {
      const { collection, getDocs, orderBy, query } = await import(
        'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js'
      );
      const q = query(collection(firebaseDb, 'registrations'), orderBy('createdAt', 'asc'));
      const snap = await getDocs(q);
      allRecords = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } else {
      allRecords = JSON.parse(localStorage.getItem(DEMO_KEY) || '[]');
    }

    updateStatsAndFilters();
    renderTable();
  } catch (err) {
    console.error(err);
    showBanner('Failed to load registrations: ' + err.message, 'error');
    studentsTableBody.innerHTML = '<tr><td colspan="10" class="empty-cell">Error loading data.</td></tr>';
  }
}

function updateStatsAndFilters() {
  const total = allRecords.length;
  const assigned = allRecords.filter((r) => r.rollNumber && r.rollNumber !== 'PENDING').length;
  const pending = total - assigned;
  const rooms = [...new Set(allRecords.map((r) => r.room).filter(Boolean))].sort();

  document.getElementById('statTotal').textContent = total;
  document.getElementById('statAssigned').textContent = assigned;
  document.getElementById('statPending').textContent = pending;
  document.getElementById('statRooms').textContent = rooms.length;

  // Class-wise counts
  const classes = ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
  classBreakdown.innerHTML = classes
    .map((cls) => {
      const count = allRecords.filter((r) => r.studentClass === cls).length;
      return `<span class="class-chip">${cls}: <strong>${count}</strong></span>`;
    })
    .join('');

  // Populate room filter
  const currentRoom = roomFilter.value;
  roomFilter.innerHTML = '<option value="">All Rooms</option>' +
    rooms.map((rm) => `<option value="${escapeHtml(rm)}">${escapeHtml(rm)}</option>`).join('');
  if (rooms.includes(currentRoom)) roomFilter.value = currentRoom;
}

function getFilteredRecords() {
  const q = searchInput.value.trim().toLowerCase();
  const cls = classFilter.value;
  const rm = roomFilter.value;

  return allRecords.filter((r) => {
    if (cls && r.studentClass !== cls) return false;
    if (rm && r.room !== rm) return false;
    if (!q) return true;
    return (
      (r.name || '').toLowerCase().includes(q) ||
      (r.rollNumber || '').toLowerCase().includes(q) ||
      (r.aadhar || '').toLowerCase().includes(q) ||
      (r.phone || '').toLowerCase().includes(q) ||
      (r.schoolName || '').toLowerCase().includes(q) ||
      (r.fatherName || '').toLowerCase().includes(q)
    );
  });
}

function renderTable() {
  const rows = getFilteredRecords();
  if (rows.length === 0) {
    studentsTableBody.innerHTML = '<tr><td colspan="12" class="empty-cell">No matching registrations found.</td></tr>';
    return;
  }

  studentsTableBody.innerHTML = rows
    .map((r, idx) => {
      const globalIdx = allRecords.indexOf(r);
      const photoHtml = r.photoData
        ? `<img src="${escapeHtml(r.photoData)}" alt="Photo" class="table-photo" />`
        : '<span class="muted">—</span>';
      const rollClass = r.rollNumber && r.rollNumber !== 'PENDING' ? 'badge-assigned' : 'badge-pending';
      const lookupVal = r.rollNumber && r.rollNumber !== 'PENDING' ? r.rollNumber : r.aadhar;
      return `
        <tr>
          <td>${idx + 1}</td>
          <td>${photoHtml}</td>
          <td><span class="roll-badge ${rollClass}">${escapeHtml(r.rollNumber || 'PENDING')}</span></td>
          <td><strong>${escapeHtml(r.name)}</strong><br><small class="muted">${escapeHtml(r.gender)}</small></td>
          <td>${escapeHtml(r.dob || '—')}</td>
          <td>${escapeHtml(r.studentClass)}</td>
          <td>${escapeHtml(r.fatherName)}</td>
          <td>${escapeHtml(r.schoolName)}</td>
          <td>${escapeHtml(r.phone)}</td>
          <td><code>${escapeHtml(r.aadhar)}</code></td>
          <td>${escapeHtml(r.room || '—')}</td>
          <td class="no-print" style="white-space:nowrap;">
            <button type="button" class="btn btn-ghost btn-sm edit-row-btn" data-idx="${globalIdx}">Edit</button>
            <a href="index.html?lookup=${encodeURIComponent(lookupVal || '')}" target="_blank" class="btn btn-primary btn-sm" style="text-decoration:none;">Print Ticket</a>
            <button type="button" class="btn btn-danger btn-sm delete-row-btn" data-idx="${globalIdx}">Delete</button>
          </td>
        </tr>
      `;
    })
    .join('');
}

// --- Edit & Delete Student Details ---
studentsTableBody.addEventListener('click', async (e) => {
  const deleteBtn = e.target.closest('.delete-row-btn');
  if (deleteBtn) {
    const idx = Number(deleteBtn.dataset.idx);
    const rec = allRecords[idx];
    if (!rec) return;
    if (!confirm(`Delete registration for ${rec.name} (${rec.rollNumber || 'N/A'})? This will also remove it from the student portal.`)) {
      return;
    }
    try {
      if (CONFIG.backendMode === 'firebase' && firebaseDb && rec.id) {
        const { doc, deleteDoc } = await import(
          'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js'
        );
        await deleteDoc(doc(firebaseDb, 'registrations', rec.id));
      } else {
        allRecords.splice(idx, 1);
        localStorage.setItem(DEMO_KEY, JSON.stringify(allRecords));
      }
      if (CONFIG.backendMode === 'firebase') {
        allRecords.splice(idx, 1);
      }
      updateStatsAndFilters();
      renderTable();
      showBanner(`Deleted registration for ${rec.name}.`, 'success');
    } catch (err) {
      console.error(err);
      showBanner('Failed to delete record: ' + err.message, 'error');
    }
    return;
  }

  const btn = e.target.closest('.edit-row-btn');
  if (!btn) return;
  const idx = Number(btn.dataset.idx);
  const rec = allRecords[idx];
  if (!rec) return;

  document.getElementById('editRecordIndex').value = idx;
  document.getElementById('editRollNumber').value = rec.rollNumber || '';
  document.getElementById('editRoom').value = rec.room || '';
  document.getElementById('editName').value = rec.name || '';
  document.getElementById('editGender').value = rec.gender || 'Male';
  document.getElementById('editFatherName').value = rec.fatherName || '';
  document.getElementById('editDob').value = rec.dob || '';
  document.getElementById('editClass').value = rec.studentClass || 'Class 6';
  document.getElementById('editSchool').value = rec.schoolName || '';
  document.getElementById('editPhone').value = rec.phone || '';
  document.getElementById('editAadhar').value = rec.aadhar || '';
  document.getElementById('editAddress').value = rec.address || '';
  editModal.classList.remove('hidden');
});

function hideEditModal() {
  editModal.classList.add('hidden');
}

closeEditModal.addEventListener('click', hideEditModal);
cancelEditBtn.addEventListener('click', hideEditModal);

editStudentForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const idx = Number(document.getElementById('editRecordIndex').value);
  const rec = allRecords[idx];
  if (!rec) return;

  const updatedFields = {
    rollNumber: document.getElementById('editRollNumber').value.trim(),
    rollNumberLower: document.getElementById('editRollNumber').value.trim().toLowerCase(),
    room: document.getElementById('editRoom').value.trim(),
    name: document.getElementById('editName').value.trim().toUpperCase(),
    nameLower: document.getElementById('editName').value.trim().toLowerCase(),
    gender: document.getElementById('editGender').value,
    fatherName: document.getElementById('editFatherName').value.trim().toUpperCase(),
    dob: document.getElementById('editDob').value.trim(),
    studentClass: document.getElementById('editClass').value,
    schoolName: document.getElementById('editSchool').value.trim().toUpperCase(),
    phone: document.getElementById('editPhone').value.trim(),
    aadhar: document.getElementById('editAadhar').value.replace(/\s+/g, ''),
    address: document.getElementById('editAddress').value.trim().toUpperCase()
  };

  try {
    if (CONFIG.backendMode === 'firebase' && firebaseDb && rec.id) {
      const { doc, updateDoc } = await import(
        'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js'
      );
      await updateDoc(doc(firebaseDb, 'registrations', rec.id), updatedFields);
    } else {
      allRecords[idx] = { ...rec, ...updatedFields };
      localStorage.setItem(DEMO_KEY, JSON.stringify(allRecords));
    }

    allRecords[idx] = { ...rec, ...updatedFields };
    updateStatsAndFilters();
    renderTable();
    hideEditModal();
    showBanner(`Updated details for ${updatedFields.name}.`, 'success');
  } catch (err) {
    console.error(err);
    showBanner('Failed to update record: ' + err.message, 'error');
  }
});

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// --- CSV Export ---
exportCsvBtn.addEventListener('click', () => {
  const rows = getFilteredRecords();
  if (rows.length === 0) {
    showBanner('No records to export.', 'warning');
    return;
  }

  const headers = [
    'Roll Number', 'Student Name', 'Gender', 'Date of Birth', "Father's Name",
    'Class Studying', 'School with Address', 'Parent Mobile',
    'Address', 'Aadhar Number', 'Assigned Room'
  ];

  const csvLines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        r.rollNumber || 'PENDING',
        r.name,
        r.gender,
        r.dob || '',
        r.fatherName,
        r.studentClass,
        r.schoolName,
        r.phone,
        r.address,
        r.aadhar,
        r.room
      ]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    )
  ];

  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ramanujan-talent-test-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

searchInput.addEventListener('input', renderTable);
classFilter.addEventListener('change', renderTable);
roomFilter.addEventListener('change', renderTable);
refreshBtn.addEventListener('click', loadRegistrations);
printTableBtn.addEventListener('click', () => window.print());

// Boot
(async () => {
  await initFirebaseIfConfigured();
  if (sessionStorage.getItem(SESSION_KEY) === '1') {
    await openDashboard();
  }
})();
