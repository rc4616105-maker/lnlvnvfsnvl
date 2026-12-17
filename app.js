// Ramanujan Talent Test Portal (SPR High School x Learniz)
// Supports Firebase Firestore, Google Apps Script (Code.gs), and Local Demo mode.

const CONFIG = window.APP_CONFIG || {};
let compressedPhotoDataUrl = '';
let firebaseDb = null;

// --- DOM Elements ---
const navPills = document.querySelectorAll('.nav-pill');
const tabPanels = document.querySelectorAll('.tab-panel');
const statusBanner = document.getElementById('statusBanner');

const regForm = document.getElementById('registrationForm');
const submitBtn = document.getElementById('submitBtn');
const resetBtn = document.getElementById('resetBtn');
const photoInput = document.getElementById('photoInput');
const photoPreviewImg = document.getElementById('photoPreviewImg');
const photoPlaceholder = document.getElementById('photoPlaceholder');
const photoSizeInfo = document.getElementById('photoSizeInfo');
const photoError = document.getElementById('photoError');

const lookupForm = document.getElementById('lookupForm');
const lookupBtn = document.getElementById('lookupBtn');
const lookupQueryInput = document.getElementById('lookupQuery');
const hallTicketWrapper = document.getElementById('hallTicketWrapper');
const printTicketBtn = document.getElementById('printTicketBtn');
const newRegBtn = document.getElementById('newRegBtn');

document.getElementById('yearNow').textContent = new Date().getFullYear();

// --- Initialization ---
async function initBackend() {
  if (CONFIG.backendMode === 'firebase' && CONFIG.firebaseConfig?.projectId) {
    try {
      const [{ initializeApp }, { getFirestore }] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js')
      ]);
      const app = initializeApp(CONFIG.firebaseConfig);
      firebaseDb = getFirestore(app);
    } catch (err) {
      console.error('Firebase init failed:', err);
      showBanner('Firebase failed to initialize. Check config.js.', 'error');
    }
  }
}

initBackend().then(async () => {
  const params = new URLSearchParams(window.location.search);
  const autoLookup = params.get('lookup');
  if (autoLookup) {
    switchTab('lookup');
    lookupQueryInput.value = autoLookup;
    setLoading(lookupBtn, true);
    try {
      const result = await apiLookup(autoLookup);
      if (result.ok) {
        renderHallTicket(result.record);
      } else {
        showBanner(result.error || 'No matching registration found.', 'error');
      }
    } finally {
      setLoading(lookupBtn, false);
    }
  }
});

// --- Navigation Tabs ---
function switchTab(tabName) {
  navPills.forEach((pill) => {
    pill.classList.toggle('active', pill.dataset.tab === tabName);
  });
  tabPanels.forEach((panel) => {
    panel.classList.toggle('active', panel.id === `tab-${tabName}`);
  });
}

navPills.forEach((pill) => {
  pill.addEventListener('click', () => switchTab(pill.dataset.tab));
});

// --- Helpers ---
function showBanner(message, type = 'success') {
  statusBanner.textContent = message;
  statusBanner.className = `status-banner ${type}`;
  statusBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function hideBanner() {
  statusBanner.className = 'status-banner hidden';
}

function setLoading(button, isLoading) {
  button.disabled = isLoading;
  button.querySelector('.spinner').classList.toggle('hidden', !isLoading);
}

function getClassPrefix(studentClass) {
  const match = String(studentClass || '').match(/\d+/);
  return match ? match[0].padStart(2, '0') : '99';
}

function formatRollNumber(studentClass, seqNumber) {
  const totalDigits = CONFIG.rollTotalDigits || 6;
  const prefix = getClassPrefix(studentClass);
  const seqDigits = Math.max(1, totalDigits - prefix.length);
  return prefix + String(seqNumber).padStart(seqDigits, '0');
}

function normalizeAadhar(val) {
  return String(val || '').replace(/\s+/g, '');
}

// Auto-uppercase text inputs
['studentName', 'fatherName', 'schoolName', 'address'].forEach((id) => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('input', () => {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      el.value = el.value.toUpperCase();
      if (start !== null && end !== null) el.setSelectionRange(start, end);
    });
  }
});

// Auto-format DOB as DD-MM-YYYY
document.getElementById('dob').addEventListener('input', (e) => {
  const digits = e.target.value.replace(/\D/g, '').slice(0, 8);
  let formatted = digits;
  if (digits.length > 4) {
    formatted = `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
  } else if (digits.length > 2) {
    formatted = `${digits.slice(0, 2)}-${digits.slice(2)}`;
  }
  e.target.value = formatted;
});

// Format Aadhar input with spaces (1234 5678 9012)
document.getElementById('aadhar').addEventListener('input', (e) => {
  const digits = e.target.value.replace(/\D/g, '').slice(0, 12);
  e.target.value = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
});

document.getElementById('phone').addEventListener('input', (e) => {
  e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
});

// --- Client-Side Photo Compression (< 45 KB for Apps Script & Firestore) ---
photoInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  photoError.textContent = '';
  if (!file) {
    resetPhotoPreview();
    return;
  }
  const isJpg = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name);
  if (!isJpg) {
    photoError.textContent = 'Passport photo must be in .jpg format.';
    photoInput.value = '';
    resetPhotoPreview();
    return;
  }
  if (file.size > 600 * 1024) {
    photoError.textContent = 'Passport photo size must be less than 600 KB.';
    photoInput.value = '';
    resetPhotoPreview();
    return;
  }

  try {
    compressedPhotoDataUrl = await compressImage(file, 220, 270, 44000);
    photoPreviewImg.src = compressedPhotoDataUrl;
    photoPreviewImg.classList.remove('hidden');
    photoPlaceholder.classList.add('hidden');
    const kb = Math.round((compressedPhotoDataUrl.length * 0.75) / 1024);
    photoSizeInfo.textContent = `Ready (${kb} KB compressed)`;
  } catch (err) {
    photoError.textContent = 'Could not process image. Try another photo.';
    resetPhotoPreview();
  }
});

function resetPhotoPreview() {
  compressedPhotoDataUrl = '';
  photoPreviewImg.src = '';
  photoPreviewImg.classList.add('hidden');
  photoPlaceholder.classList.remove('hidden');
  photoSizeInfo.textContent = '';
}

function compressImage(file, maxW, maxH, maxChars) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
        canvas.width = Math.round(img.width * ratio);
        canvas.height = Math.round(img.height * ratio);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > maxChars && quality > 0.3) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// --- Validation ---
function validateRegistrationForm() {
  let valid = true;
  const fields = [
    { id: 'studentName', check: (v) => v.trim().length >= 2, msg: 'Enter student full name.' },
    { id: 'gender', check: (v) => v !== '', msg: 'Select gender.' },
    { id: 'fatherName', check: (v) => v.trim().length >= 2, msg: "Enter father's/guardian's name." },
    { id: 'dob', check: (v) => /^(0[1-9]|[12][0-9]|3[01])-(0[1-9]|1[0-2])-\d{4}$/.test(v.trim()), msg: 'Enter Date of Birth in DD-MM-YYYY format.' },
    { id: 'studentClass', check: (v) => v !== '', msg: 'Select studying class.' },
    { id: 'schoolName', check: (v) => v.trim().length >= 2, msg: 'Enter current school name.' },
    { id: 'phone', check: (v) => /^[6-9]\d{9}$/.test(v.trim()), msg: 'Enter valid 10-digit mobile number.' },
    { id: 'aadhar', check: (v) => /^\d{12}$/.test(normalizeAadhar(v)), msg: 'Enter valid 12-digit Aadhar number.' },
    { id: 'address', check: (v) => v.trim().length >= 5, msg: 'Enter residential address.' }
  ];

  fields.forEach(({ id, check, msg }) => {
    const el = document.getElementById(id);
    const errEl = el.closest('.form-group').querySelector('.field-error');
    if (!check(el.value)) {
      el.classList.add('invalid');
      errEl.textContent = msg;
      valid = false;
    } else {
      el.classList.remove('invalid');
      errEl.textContent = '';
    }
  });

  if (!compressedPhotoDataUrl) {
    photoError.textContent = 'Please upload a student passport photo.';
    valid = false;
  } else {
    photoError.textContent = '';
  }

  return valid;
}

// --- Submit Registration ---
regForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideBanner();
  if (!validateRegistrationForm()) return;

  const payload = {
    action: 'register',
    name: document.getElementById('studentName').value.trim().toUpperCase(),
    gender: document.getElementById('gender').value,
    fatherName: document.getElementById('fatherName').value.trim().toUpperCase(),
    dob: document.getElementById('dob').value.trim(),
    studentClass: document.getElementById('studentClass').value,
    schoolName: document.getElementById('schoolName').value.trim().toUpperCase(),
    phone: document.getElementById('phone').value.trim(),
    address: document.getElementById('address').value.trim().toUpperCase(),
    aadhar: normalizeAadhar(document.getElementById('aadhar').value),
    photoData: compressedPhotoDataUrl
  };

  setLoading(submitBtn, true);
  try {
    const result = await apiRegister(payload);
    if (!result.ok) {
      showBanner(result.error || 'Registration failed. Please try again.', 'error');
      return;
    }

    renderHallTicket(result.record);
    switchTab('lookup');

    if (result.duplicate) {
      showBanner('Already registered! Showing your existing Hall Ticket.', 'warning');
    } else {
      showBanner(`Registration successful! Your Roll Number is ${result.record.rollNumber}.`, 'success');
      regForm.reset();
      resetPhotoPreview();
    }
  } catch (err) {
    console.error(err);
    showBanner(`Submission error: ${err?.message || 'Please try again.'}`, 'error');
  } finally {
    setLoading(submitBtn, false);
  }
});

resetBtn.addEventListener('click', () => {
  resetPhotoPreview();
  document.querySelectorAll('.invalid').forEach((el) => el.classList.remove('invalid'));
  document.querySelectorAll('.field-error').forEach((el) => (el.textContent = ''));
});

// --- Lookup Hall Ticket ---
lookupForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideBanner();
  const query = lookupQueryInput.value.trim();
  if (!query) return;

  setLoading(lookupBtn, true);
  try {
    const result = await apiLookup(query);
    if (!result.ok) {
      hallTicketWrapper.classList.add('hidden');
      showBanner(result.error || 'No matching registration found.', 'error');
      return;
    }
    renderHallTicket(result.record);
  } catch (err) {
    console.error(err);
    showBanner(`Lookup error: ${err?.message || 'Please try again.'}`, 'error');
  } finally {
    setLoading(lookupBtn, false);
  }
});

function renderHallTicket(record) {
  document.getElementById('tkRollNumber').textContent = record.rollNumber || 'PENDING';
  document.getElementById('tkName').textContent = record.name || '—';
  document.getElementById('tkFatherName').textContent = record.fatherName || '—';
  document.getElementById('tkGender').textContent = record.gender || '—';
  const tkDobEl = document.getElementById('tkDob');
  if (tkDobEl) tkDobEl.textContent = record.dob || '—';
  document.getElementById('tkClass').textContent = record.studentClass || '—';
  document.getElementById('tkSchool').textContent = record.schoolName || '—';
  const tkAddressEl = document.getElementById('tkAddress');
  if (tkAddressEl) tkAddressEl.textContent = record.address || '—';
  document.getElementById('tkRoom').textContent = record.room || '';

  const tkPhoto = document.getElementById('tkPhoto');
  if (record.photoData) {
    tkPhoto.src = record.photoData;
  } else {
    tkPhoto.removeAttribute('src');
  }
  hallTicketWrapper.classList.remove('hidden');
}

printTicketBtn.addEventListener('click', () => window.print());
newRegBtn.addEventListener('click', () => {
  hideBanner();
  switchTab('register');
});

// --- Backend Adapters (Firebase / Apps Script / Demo) ---
async function apiRegister(payload) {
  if (CONFIG.backendMode === 'firebase' && firebaseDb) {
    return firebaseRegister(payload);
  }
  if (CONFIG.backendMode === 'apps_script' && CONFIG.appsScriptUrl) {
    const res = await fetch(CONFIG.appsScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    return res.json();
  }
  return demoRegister(payload);
}

async function apiLookup(query) {
  if (CONFIG.backendMode === 'firebase' && firebaseDb) {
    return firebaseLookup(query);
  }
  if (CONFIG.backendMode === 'apps_script' && CONFIG.appsScriptUrl) {
    const url = `${CONFIG.appsScriptUrl}?action=lookup&query=${encodeURIComponent(query)}`;
    const res = await fetch(url);
    return res.json();
  }
  return demoLookup(query);
}

// --- Firebase Firestore Implementation ---
async function firebaseRegister(payload) {
  const {
    collection, doc, query, where, getDocs, runTransaction, serverTimestamp
  } = await import('https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js');

  const regsRef = collection(firebaseDb, 'registrations');
  const cleanAadhar = normalizeAadhar(payload.aadhar);
  const cleanPhone = payload.phone.trim();
  const cleanNameLower = payload.name.trim().toLowerCase();

  // Duplicate check by Aadhar
  if (cleanAadhar) {
    const qAadhar = query(regsRef, where('aadhar', '==', cleanAadhar));
    const snapAadhar = await getDocs(qAadhar);
    if (!snapAadhar.empty) {
      return { ok: true, duplicate: true, record: snapAadhar.docs[0].data() };
    }
  }

  // Duplicate check by Phone + Name
  const qPhone = query(regsRef, where('phone', '==', cleanPhone));
  const snapPhone = await getDocs(qPhone);
  const matchingPhoneDoc = snapPhone.docs.find(
    (d) => (d.data().nameLower || '') === cleanNameLower
  );
  if (matchingPhoneDoc) {
    return { ok: true, duplicate: true, record: matchingPhoneDoc.data() };
  }

  // Atomic room & roll counter transaction
  const counterRef = doc(firebaseDb, 'meta', 'counters');
  const newDocRef = doc(regsRef);

  const record = await runTransaction(firebaseDb, async (tx) => {
    const counterSnap = await tx.get(counterRef);
    const counters = counterSnap.exists() ? counterSnap.data() : { total: 0, classSeq: {} };
    const nextTotal = (counters.total || 0) + 1;
    const room = '';

    const classSeq = { ...(counters.classSeq || {}) };
    const nextClassSeq = (classSeq[payload.studentClass] || 0) + 1;
    classSeq[payload.studentClass] = nextClassSeq;
    const rollNumber = formatRollNumber(payload.studentClass, nextClassSeq);

    const docData = {
      rollNumber,
      rollNumberLower: rollNumber.toLowerCase(),
      name: payload.name,
      nameLower: cleanNameLower,
      gender: payload.gender,
      fatherName: payload.fatherName,
      dob: payload.dob,
      studentClass: payload.studentClass,
      schoolName: payload.schoolName,
      phone: cleanPhone,
      address: payload.address,
      aadhar: cleanAadhar,
      photoData: payload.photoData,
      room,
      createdAt: serverTimestamp()
    };

    tx.set(counterRef, { total: nextTotal, classSeq }, { merge: true });
    tx.set(newDocRef, docData);
    return docData;
  });

  return { ok: true, record };
}

async function firebaseLookup(rawQuery) {
  const {
    collection, query, where, getDocs
  } = await import('https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js');

  const q = rawQuery.replace(/\s+/g, '').toLowerCase();
  const regsRef = collection(firebaseDb, 'registrations');

  // Check Roll Number (if not pending), Aadhar, or Phone
  if (q !== 'pending') {
    const rollSnap = await getDocs(query(regsRef, where('rollNumberLower', '==', q)));
    if (!rollSnap.empty) return { ok: true, record: rollSnap.docs[0].data() };
  }

  const aadharSnap = await getDocs(query(regsRef, where('aadhar', '==', q)));
  if (!aadharSnap.empty) return { ok: true, record: aadharSnap.docs[0].data() };

  const phoneSnap = await getDocs(query(regsRef, where('phone', '==', q)));
  if (!phoneSnap.empty) return { ok: true, record: phoneSnap.docs[0].data() };

  return { ok: false, error: 'No registration found for that Roll Number, Aadhar, or Mobile Number.' };
}

// --- Local Demo Mode (Fallback) ---
const DEMO_KEY = 'ramanujan_talent_test_demo_v2';
localStorage.removeItem('ramanujan_talent_test_demo_v1');

function demoGetAll() {
  try {
    return JSON.parse(localStorage.getItem(DEMO_KEY) || '[]');
  } catch {
    return [];
  }
}

function demoRegister(payload) {
  const rows = demoGetAll();
  const cleanAadhar = normalizeAadhar(payload.aadhar);
  const cleanPhone = payload.phone.trim();
  const cleanName = payload.name.trim().toLowerCase();

  const dup = rows.find(
    (r) =>
      (cleanAadhar && r.aadhar === cleanAadhar) ||
      (cleanPhone && r.phone === cleanPhone && r.name.trim().toLowerCase() === cleanName)
  );
  if (dup) return { ok: true, duplicate: true, record: dup };

  const countInClass = rows.filter((r) => r.studentClass === payload.studentClass).length;
  const rollNumber = formatRollNumber(payload.studentClass, countInClass + 1);
  const room = '';
  const record = {
    rollNumber,
    name: payload.name,
    gender: payload.gender,
    fatherName: payload.fatherName,
    dob: payload.dob,
    studentClass: payload.studentClass,
    schoolName: payload.schoolName,
    phone: cleanPhone,
    address: payload.address,
    aadhar: cleanAadhar,
    photoData: payload.photoData,
    room
  };
  rows.push(record);
  localStorage.setItem(DEMO_KEY, JSON.stringify(rows));
  return { ok: true, record };
}

function demoLookup(rawQuery) {
  const q = rawQuery.replace(/\s+/g, '').toLowerCase();
  const rows = demoGetAll();
  const found = rows.find(
    (r) =>
      (r.rollNumber && r.rollNumber.toLowerCase() !== 'pending' && r.rollNumber.toLowerCase() === q) ||
      r.phone.toLowerCase() === q ||
      r.aadhar.toLowerCase() === q
  );
  if (found) return { ok: true, record: found };
  return { ok: false, error: 'No registration found for that Roll Number, Aadhar, or Mobile Number.' };
}
