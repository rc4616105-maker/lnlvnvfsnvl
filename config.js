// Configuration for Ramanujan Talent Test Portal
// Supports:
// 1. "firebase" -> Cloud Firestore (recommended for production)
// 2. "apps_script" -> Google Apps Script Web App URL (Code.gs)
// 3. "demo" -> Local browser storage (fallback for offline preview/testing)

window.APP_CONFIG = {
  // Change to "firebase" once your Firebase project config is filled below,
  // or "apps_script" if using your deployed Google Apps Script URL.
  backendMode: 'firebase',

  // Optional: Paste your deployed Google Apps Script Web App URL here
  appsScriptUrl: '',

  // Firebase Web App Config
  firebaseConfig: {
    apiKey: 'AIzaSyAyNRbTLneCgVkYuNr_Qn5ZPT_rHAt01i4',
    authDomain: 'talent-test-7e11f.firebaseapp.com',
    projectId: 'talent-test-7e11f',
    storageBucket: 'talent-test-7e11f.firebasestorage.app',
    messagingSenderId: '70103906154',
    appId: '1:70103906154:web:506b6697fa4f3b9ce0d713',
    measurementId: 'G-28J7FRYLTK'
  },

  // Exam Settings
  rollTotalDigits: 6,
  assignRollOnSubmit: true,
  examCenter: 'Vasista Degree College, Kamareddy',
  examDate: '20-12-2026',

  // Admin Panel Passcode (change before deploying to production)
  adminPasscode: 'SPR2026'
};
