/* Booth Mitra — app logic. Pure vanilla JS, no build step. Data lives in localStorage + Firebase Realtime DB. */
(function () {
  'use strict';

  var FIREBASE_CONFIG = {
    apiKey: 'AIzaSyDg0f8wARuwO_UW8n2pBJsNFozjsUwwwVI',
    authDomain: 'booth-mitra-d5157.firebaseapp.com',
    databaseURL: 'https://booth-mitra-d5157-default-rtdb.firebaseio.com',
    projectId: 'booth-mitra-d5157',
    storageBucket: 'booth-mitra-d5157.firebasestorage.app',
    messagingSenderId: '937366660921',
    appId: '1:937366660921:web:143e7ecac339b2d5b1aae8',
    measurementId: 'G-6DHMHMBCGK'
  };

  var EMAILJS_CONFIG = {
    serviceId: 'service_cqc40wo',
    templateId: 'template_4evf0ck',
    publicKey: 'LoRmuWgk_6_rSWYdm',
    defaultAdminEmail: 'bharatmeena100100@gmail.com'
  };

  var boothDb = null;
  var activeRoomRef = null;
  var activeDevicesRef = null;
  var activeTablesRef = null;
  var adminPinRef = null;
  var agentRequestsRef = null;
  var listeningRoomCode = '';
  var applyingRemote = false;
  var heartbeatTimer = null;
  var otpCountdownTimer = null;
  var remoteDevicesMap = {};
  var remoteTablesMap = {};
  var CLIENT_ID = 'DEV-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  var otpFlow = null;
  var lastSubmittedReg = null;

  var KEY = 'boothMitra.v1';
  var UNDO_MS = 5 * 60 * 1000;
  var PRESENCE_TTL_MS = 45 * 1000;
  var LOCK_TTL_MS = 60 * 1000;
  var OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes validity
  var OTP_RESEND_MS = 60 * 1000;   // 60 seconds resend cooldown
  var MAX_OTP_ATTEMPTS = 5;

  var $ = function (id) { return document.getElementById(id); };
  var qsa = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  };
  var num = function (n) { return (Number(n) || 0).toLocaleString('en-IN'); };
  var pct = function (a, b) { return b > 0 ? Math.round(a / b * 1000) / 10 : 0; };
  var pctS = function (a, b) { return pct(a, b).toFixed(1) + '%'; };
  var timeS = function (ts) {
    if (!ts) return '--:--';
    var d = new Date(ts);
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  };
  var fmtMMSS = function (ms) {
    var totalSec = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(totalSec / 60);
    var s = totalSec % 60;
    return ('0' + m).slice(-2) + ':' + ('0' + s).slice(-2);
  };

  var I18N = {
    appName: ['बूथ मित्र', 'Booth Mitra'],
    tagline: ['चुनाव बूथ प्रबंधन प्रणाली', 'Election Booth Management System'],
    splashCheck: ['लोकल डेटाबेस व लॉगिन जाँच रहे हैं…', 'Checking local database & session…'],
    agentLogin: ['एजेंट लॉगिन', 'Agent Login'],
    loginIdLabel: ['मोबाइल नंबर (10 अंक) या ईमेल आईडी', 'Mobile number (10 digits) or Email ID'],
    passwordLabel: ['पासवर्ड', 'Password'],
    forgotPassword: ['पासवर्ड भूल गए? OTP से रीसेट करें', 'Forgot password? Reset via OTP'],
    login: ['लॉगिन करें', 'Login'],
    demo: ['रजिस्ट्रेशन आवश्यक', 'Registration Required'],
    chooseTheme: ['थीम व रंग शैली', 'Theme & Colour Style'],
    themeModeLabel: ['थीम मोड', 'Theme Mode'],
    colorFamily: ['रंग शैली', 'Colour Style'],
    dark: ['डार्क', 'Dark'],
    light: ['लाइट', 'Light'],
    auto: ['सिस्टम', 'Auto'],
    done: ['हो गया', 'Done'],
    openThemeBtn: ['🎨 थीम', '🎨 Theme'],
    newAgent: ['नया रजिस्ट्रेशन', 'New Registration'],
    regPassLabel: ['पासवर्ड (कम से कम 6)', 'Password (min 6)'],
    regConfirmLabel: ['पासवर्ड कन्फ़र्म करें', 'Confirm Password'],
    deskLabel: ['डेस्क / टेबल (Table के आगे नाम लिखें)', 'Desk / Table (name after Table)'],
    sendOtpRegister: ['OTP भेजें व रजिस्ट्रेशन करें', 'Send OTP & Register'],
    adminLoginBtn: ['🔐 एडमिन पैनल', '🔐 Admin Panel'],
    adminTitle: ['एडमिन पैनल', 'Admin Panel'],
    adminReqCount: ['रजिस्ट्रेशन', 'Registrations'],
    adminSheetTitle: ['1. वोटर डेटा सोर्स व Google Sheet सिंक', '1. Voter Data Source & Google Sheet Sync'],
    adminReloadBtn: ['ताज़ा डेटा लोड करें', 'Load Fresh Data'],
    adminReqTitle: ['2. रजिस्ट्रेशन मंज़ूरी', '2. Registration Approvals'],
    adminNoReq: ['अभी कोई रजिस्ट्रेशन नहीं है', 'No registrations yet'],
    approve: ['स्वीकृत करें', 'Approve'],
    reject: ['अस्वीकार', 'Reject'],
    approved: ['Approved', 'Approved'],
    rejected: ['Rejected', 'Rejected'],
    adminSlipTitle: ['3. उम्मीदवार व पर्ची नियंत्रण', '3. Candidate & Slip Controls'],
    adminSaveSlip: ['पर्ची सेटिंग सेव करें', 'Save Slip Settings'],
    adminSecTitle: ['4. एडमिन कोड / पासवर्ड व सुरक्षा', '4. Admin Code / Password & Security'],
    adminNewPinLabel: ['नया एडमिन कोड / पासवर्ड', 'New Admin Code / Password'],
    adminSavePin: ['OTP भेजें व बदलें', 'Send OTP & Update'],
    adminPinPrompt: ['अपना एडमिन कोड / पासवर्ड दर्ज करें', 'Enter your Admin Code / Password'],
    newAgentTitle: ['नया रजिस्ट्रेशन', 'New Registration'],
    allRequired: ['सभी फील्ड अनिवार्य हैं', 'All fields are required'],
    fullName: ['पूरा नाम', 'Full name'],
    namePh: ['केवल अक्षर', 'Letters only'],
    mobileShort: ['मोबाइल नंबर', 'Mobile number'],
    email: ['ईमेल आईडी', 'Email ID'],
    refBy: ['रेफरेंस / किसके माध्यम से', 'Referred by'],
    refPh: ['प्रभारी का नाम', 'In-charge name'],
    candidate: ['उम्मीदवार', 'Candidate'],
    candPh: ['नाम', 'Name'],
    post: ['पद', 'Post'],
    allotBooth: ['आवंटित बूथ', 'Assigned booth'],
    boothPh: ['बूथ नं.', 'Booth no.'],
    ward: ['वार्ड', 'Ward'],
    wardPh: ['वार्ड नं.', 'Ward no.'],
    desk: ['डेस्क / टेबल', 'Desk / Table'],
    approvalStatus: ['अप्रूवल स्टेटस', 'Approval status'],
    boothSelectTitle: ['बूथ चयन', 'Select Booth'],
    boothWardPick: ['बूथ और वार्ड चुनें', 'Choose booth & ward'],
    boothNameNo: ['बूथ नाम / नंबर', 'Booth name / no.'],
    localDb: ['लोकल डेटा (Room DB)', 'Local data (Room DB)'],
    openSearch: ['स्मार्ट सर्च खोलें', 'Open Smart Search'],
    booth: ['बूथ', 'Booth'],
    boothTitle: ['बूथ', 'Booth'],
    totalVoters: ['कुल वोटर', 'Total voters'],
    voted: ['वोट पड़े', 'Voted'],
    searchPh: ['नाम, EPIC या क्रम संख्या खोजें', 'Search name, EPIC or serial no.'],
    filterTitle: ['किस आधार पर छांटना / खोजना है?', 'Filter voters by'],
    clearFilters: ['साफ़ करें', 'Clear'],
    applyFilters: ['अप्लाई', 'Apply'],
    statusLabel: ['स्थिति', 'Status'],
    ageLabel: ['आयु वर्ग', 'Age group'],
    genderLabel: ['लिंग', 'Gender'],
    all: ['सभी', 'All'],
    pending: ['Pending', 'Pending'],
    noResult: ['कोई वोटर रिकॉर्ड उपलब्ध नहीं है', 'No voter records available'],
    showing: ['दिख रहे', 'Showing'],
    markVoted: ['Mark Voted', 'Mark Voted'],
    votedOn: ['Voted', 'Voted'],
    voterDetails: ['वोटर विवरण', 'Voter Details'],
    father: ['पिता', 'Father'],
    husband: ['पति', 'Husband'],
    serial: ['क्रम', 'Serial'],
    part: ['भाग', 'Part'],
    house: ['मकान', 'House'],
    slipSend: ['पर्ची भेजें / प्रिंट करें', 'Send / print slip'],
    shWa: ['WhatsApp पर भेजें', 'Send on WhatsApp'],
    shSheet: ['अन्य ऐप्स (Share Sheet)', 'Other apps (Share Sheet)'],
    shPrint: ['प्रिंट प्रीव्यू', 'Print preview'],
    undo: ['पूर्ववत करें (Undo)', 'Undo'],
    undoLeft: ['मिनट बचे', 'min left'],
    turnoutTitle: ['लाइव टर्नआउट', 'Live Turnout'],
    syncNow: ['Sync Now', 'Sync Now'],
    tabSummary: ['सारांश', 'Summary'],
    tabGender: ['लिंग', 'Gender'],
    tabAge: ['आयु वर्ग', 'Age'],
    tabWard: ['वार्ड-वार', 'Ward-wise'],
    tabAnalytics: ['विश्लेषण', 'Analytics'],
    extraAnalytics: ['अतिरिक्त विश्लेषण', 'Additional Analytics'],
    timeTrend: ['वोटिंग का समय', 'Voting Time Trend'],
    peakTimeText: ['पीक समय: 9–11 बजे', 'Peak hours: 9–11 AM'],
    prevCompare: ['पिछले चुनाव से तुलना', 'Comparison with Last Election'],
    prevLabel: ['पिछला चुनाव', 'Previous Election'],
    currLabel: ['वर्तमान मतदान', 'Current Turnout'],
    totalCast: ['कुल वोट पड़े', 'Total votes cast'],
    voted2: ['मतदान', 'voted'],
    remaining: ['बाकी', 'remaining'],
    byGender: ['लिंग के अनुसार', 'By Gender'],
    byAge: ['आयु वर्ग के अनुसार', 'By Age Group'],
    wardTurnout: ['वार्ड-वार मतदान', 'Ward-wise Turnout'],
    recent: ['हाल की एंट्री', 'Recent entries'],
    male: ['पुरुष', 'Male'],
    female: ['महिला', 'Female'],
    other: ['अन्य', 'Other'],
    young: ['युवा 18–30', 'Young 18–30'],
    middle: ['मध्यम 31–50', 'Middle 31–50'],
    senior: ['वरिष्ठ 51+', 'Senior 51+'],
    wName: ['वार्ड', 'Ward'],
    wTotal: ['कुल', 'Total'],
    wVotes: ['वोट', 'Votes'],
    wPct: ['% मतदान', '% Turnout'],
    total: ['कुल', 'Total'],
    votesWord: ['वोट', 'votes'],
    turnoutWord: ['मतदान', 'turnout'],
    dupMsg: ['पर पहले से टिक', 'already marked on'],
    noEntries: ['अभी कोई एंट्री नहीं', 'No entries yet'],
    settingsTitle: ['सेटिंग', 'Settings'],
    s1: ['1. भाषा व डिस्प्ले', '1. Language & Display'],
    s3: ['2. ऑफलाइन सिंक व डेटा (Multi-Device)', '2. Offline Sync & Data'],
    s5: ['3. सुरक्षा व एडमिन', '3. Security & Admin'],
    s6: ['4. ऐप के बारे में', '4. About'],
    language: ['भाषा', 'Language'],
    largeFont: ['बड़े अक्षर (वरिष्ठ एजेंट)', 'Large text (senior agents)'],
    footer: ['पर्ची का फुटर संदेश', 'Slip footer message'],
    showCand: ['पर्ची पर उम्मीदवार नाम दिखाएँ', 'Show candidate name on slip'],
    helpline: ['हेल्पलाइन नंबर', 'Helpline number'],
    call: ['कॉल करें', 'Call'],
    connMode: ['कनेक्शन मोड', 'Connection mode'],
    roomCode: ['रूम कोड', 'Room code'],
    showCode: ['नया कोड बनाएँ', 'New Room Code'],
    connect: ['कनेक्ट करें', 'Connect'],
    disconnect: ['डिस्कनेक्ट करें', 'Disconnect'],
    isolate: ['बूथ आइसोलेशन (केवल चुने बूथ का डेटा)', 'Booth isolation (selected booth only)'],
    forceOffline: ['ऑफलाइन मोड (टेस्ट)', 'Offline mode (test)'],
    devices: ['सक्रिय जुड़े टेबल', 'Active connected tables'],
    lastSync: ['आख़िरी सिंक', 'Last sync'],
    syncNowFull: ['अभी सिंक करें (Sync Now)', 'Sync Now'],
    exportWa: ['WhatsApp एक्सपोर्ट', 'WhatsApp export'],
    importWa: ['इम्पोर्ट (पेस्ट)', 'Import (paste)'],
    sheetUrl: ['Google Sheet (Publish to web → CSV) लिंक', 'Google Sheet (Publish to web → CSV) link'],
    csvFile: ['CSV फ़ाइल इम्पोर्ट', 'Import CSV file'],
    exportCsv: ['CSV एक्सपोर्ट', 'Export CSV'],
    undoOn: ['5 मिनट में Undo की अनुमति', 'Allow Undo within 5 minutes'],
    logout: ['लॉग आउट', 'Log out'],
    reset: ['सारा लोकल डेटा रीसेट करें', 'Reset all local data'],
    navSearch: ['खोज', 'Search'],
    navTurnout: ['टर्नआउट', 'Turnout'],
    navSettings: ['सेटिंग', 'Settings'],
    close: ['बंद करें', 'Close'],
    online: ['Online', 'Online'],
    offline: ['Offline', 'Offline'],
    synced: ['सिंक हो गया', 'Synced'],
    locked: ['लॉक्ड: केवल बूथ', 'Locked: booth only'],
    voterRecords: ['वोटर रिकॉर्ड', 'voter records'],
    bad: ['गलत इनपुट', 'Invalid input']
  };

  var MSG = {
    loginErr: ['मोबाइल (10 अंक) या ईमेल और पासवर्ड सही डालें', 'Enter valid mobile/email and password'],
    badPassErr: ['गलत पासवर्ड — कृपया दोबारा प्रयास करें', 'Incorrect password — please try again'],
    notRegisteredErr: ['यह ID रजिस्टर्ड नहीं है — पहले नया रजिस्ट्रेशन करें', 'ID not registered — submit New Registration first'],
    notApprovedErr: ['आपकी ID अभी Approved नहीं है — एडमिन स्वीकृति की प्रतीक्षा करें', 'Your ID is not Approved yet — wait for Admin approval'],
    marked: ['वोट मार्क हो गया', 'Marked as voted'],
    undone: ['वोट Undo किया गया', 'Vote undone'],
    regOk: ['OTP सत्यापित! रजिस्ट्रेशन सबमिट व सिंक हो गया — एडमिन मंज़ूरी के बाद लॉगिन करें', 'OTP verified! Registration submitted & synced'],
    regErr: ['सभी फील्ड सही भरें व पासवर्ड कम से कम 6 अक्षरों का रखें', 'Fill all fields & password >= 6 chars'],
    passMismatch: ['पासवर्ड और कन्फ़र्म पासवर्ड मेल नहीं खाते', 'Passwords do not match'],
    synced: ['सिंक पूरा', 'Sync complete'],
    offlineQ: ['ऑफलाइन — कृपया इंटरनेट कनेक्शन जांचें', 'Offline — check internet connection'],
    btNo: ['इस ब्राउज़र में Bluetooth उपलब्ध नहीं (Chrome Android चाहिए)', 'Bluetooth not available in this browser'],
    btOk: ['प्रिंटर जुड़ा:', 'Printer connected:'],
    loaded: ['डेटा लोड हुआ:', 'Data loaded:'],
    loadErr: ['डेटा लोड नहीं हो सका', 'Could not load data'],
    imported: ['इम्पोर्ट पूरा:', 'Import done:'],
    isoBlock: ['दूसरे बूथ का डेटा आइसोलेशन के कारण रोका गया', 'Other-booth data blocked by isolation'],
    connInfo: ['कनेक्टेड! रूम:', 'Connected! Room:'],
    disconnectedMsg: ['रूम से डिस्कनेक्ट हो गया', 'Disconnected from room'],
    newRoomMsg: ['नया रूम कोड तैयार:', 'New room code ready:'],
    enterRoomErr: ['पहले रूम कोड डालें या नया कोड बनाएँ', 'Enter or generate a room code first'],
    tableAddedMsg: ['टेबल तैयार:', 'Table ready:'],
    tableBookedErr: ['यह टेबल पहले से बुक/लॉक है — दूसरी टेबल चुनें', 'This table is already booked/locked — pick another'],
    confirmReset: ['सारा लोकल डेटा मिट जाएगा। जारी रखें?', 'All local data will be erased. Continue?'],
    copied: ['कॉपी हुआ', 'Copied'],
    adminBadPin: ['गलत एडमिन कोड / पासवर्ड', 'Incorrect Admin Code / Password'],
    adminPinSaved: ['नया एडमिन कोड / पासवर्ड सुरक्षित (Hashed) व सिंक हो गया', 'New Admin Code / Password hashed & synced'],
    adminPinFormat: ['कम से कम 4 अक्षर/अंक का कोड या पासवर्ड डालें', 'Enter at least 4 characters'],
    otpSentPro: ['वन-टाइम वेरिफ़िकेशन कोड (OTP) आपके ईमेल पर भेज दिया गया है। यह कोड 10 मिनट तक मान्य रहेगा।', 'A one-time verification code (OTP) has been sent to your email. Valid for 10 minutes.'],
    otpErrDetail: ['OTP डिलीवर नहीं हो सका। Spam फ़ोल्डर जांचें या EmailJS टेम्पलेट/नेटवर्क सत्यापित करें।', 'OTP delivery failed. Check Spam folder or verify EmailJS template/network.'],
    otpInvalid: ['सही 6-अंकों का OTP डालें', 'Enter a valid 6-digit OTP'],
    otpExpired: ['OTP की 10 मिनट की वैधता समाप्त हो गई — कृपया नया OTP भेजें', 'OTP expired after 10 minutes — request a new OTP'],
    otpLocked: ['अधिक गलत प्रयास — 60 सेकंड बाद नया OTP भेजें', 'Too many attempts — resend OTP after cooldown'],
    resetDone: ['पासवर्ड सफलतापूर्वक रीसेट हो गया — अब लॉगिन करें', 'Password reset successful — please login'],
    saved: ['सेटिंग सेव हो गई', 'Settings saved']
  };

  function createInitialAdminSecret() { return 'ADMIN2026'; }

  function defaults() {
    return {
      theme: { family: 'sky', mode: 'light' },
      lang: 'hi',
      large: false,
      session: null,
      adminPinSalt: '',
      adminPinHash: '',
      adminEmail: EMAILJS_CONFIG.defaultAdminEmail,
      voters: [],
      logs: [],
      queue: [],
      requests: [],
      booth: '',
      ward: '',
      desk: 'Table A',
      customTables: ['Table A', 'Table B', 'Table C'],
      roomConnected: false,
      lock: true,
      forceOffline: false,
      conn: 'cloud',
      rooms: {},
      activeRoom: '',
      lastSync: null,
      lastDup: null,
      sheetUrl: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQHbgyL2RALVCgMay4l9fhm36XuRcL3HjA0LKttiDiiGF-XtJQKfTkiI_goyN64X2RFwCKZ0nTM3g92/pub?gid=1316841455&single=true&output=csv',
      undoOn: true,
      agent: '',
      slip: { cand: '', post: '', footer: 'कृपया अपना कीमती वोट अवश्य दें।', showCand: true, helpline: '' }
    };
  }

  var S = defaults();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var o = JSON.parse(raw), d = defaults();
        S = Object.assign(d, o);
        S.theme = Object.assign(d.theme, o.theme || {});
        S.slip = Object.assign(d.slip, o.slip || {});
        if (S.lang !== 'hi' && S.lang !== 'en') S.lang = 'hi';
        if (!String(S.adminEmail || '').trim()) S.adminEmail = EMAILJS_CONFIG.defaultAdminEmail;
        // Migrate legacy plain-text adminPin if present, and never keep raw adminPin in S
        if (o && String(o.adminPin || '').trim() && (!S.adminPinHash || !S.adminPinSalt)) {
          var legacySalt = randomSalt();
          S.adminPinSalt = legacySalt;
          hashPassword(String(o.adminPin).trim(), legacySalt).then(function (h) {
            S.adminPinHash = h;
            save();
          });
        }
        delete S.adminPin;
        ['voters', 'logs', 'queue', 'requests'].forEach(function (k) { if (!Array.isArray(S[k])) S[k] = []; });
        if (!Array.isArray(S.customTables) || !S.customTables.length) S.customTables = ['Table A', 'Table B', 'Table C'];
        if (!String(S.desk || '').trim()) S.desk = S.customTables[0] || 'Table A';
        if (S.customTables.indexOf(S.desk) < 0) S.customTables.push(S.desk);
        if (!S.rooms || typeof S.rooms !== 'object') S.rooms = {};
      }
    } catch (e) { S = defaults(); }
  }

  var cur = 0, turnoutTab = 'summary';
  var ui = { query: '', voterId: null, panelOpen: false, status: 'all', age: 'all', gender: 'all', draftWard: '', draftStatus: 'all', draftAge: 'all', draftGender: 'all' };
  var T = function (k) { var p = I18N[k] || MSG[k]; return p ? (S.lang === 'en' ? p[1] : p[0]) : k; };
  var M = function (k) { var p = MSG[k]; return p ? (S.lang === 'en' ? p[1] : p[0]) : k; };

  /* ---------- Password & PIN Hashing (SHA-256 + Salt) ---------- */
  function randomSalt() {
    var arr = new Uint8Array(8);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(arr);
    else for (var i = 0; i < 8; i++) arr[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(arr, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function hashPassword(password, salt) {
    var data = new TextEncoder().encode(String(salt || '') + ':' + String(password || ''));
    if (window.crypto && crypto.subtle && crypto.subtle.digest) {
      return crypto.subtle.digest('SHA-256', data).then(function (buf) {
        var bytes = new Uint8Array(buf);
        return Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      });
    }
    var h = 0, s = String(salt) + ':' + String(password);
    for (var i = 0; i < s.length; i++) h = ((h << 5) - h) + s.charCodeAt(i) | 0;
    return Promise.resolve('fb_' + (h >>> 0).toString(16));
  }
  function ensureAdminPinInitialized() {
    if (S.adminPinHash && S.adminPinSalt) return Promise.resolve();
    var salt = randomSalt();
    S.adminPinSalt = salt;
    return hashPassword(createInitialAdminSecret(), salt).then(function (h) {
      S.adminPinHash = h;
      save();
    });
  }
  function verifyAdminSecret(inputSecret) {
    var val = String(inputSecret || '').trim();
    if (!val) return Promise.resolve(false);
    return ensureAdminPinInitialized().then(function () {
      return hashPassword(val, S.adminPinSalt).then(function (computed) {
        return computed === S.adminPinHash;
      });
    });
  }

  /* ---------- Duplicate Request Lookup ---------- */
  function findAgentRequest(contact) {
    var c = String(contact || '').trim().toLowerCase();
    for (var i = S.requests.length - 1; i >= 0; i--) {
      var r = S.requests[i];
      if (String(r.mobile || '').trim().toLowerCase() === c || String(r.email || '').trim().toLowerCase() === c) return r;
    }
    return null;
  }
  function findDuplicateRegistration(mobile, email) {
    var m = String(mobile || '').trim().toLowerCase();
    var e = String(email || '').trim().toLowerCase();
    for (var i = S.requests.length - 1; i >= 0; i--) {
      var r = S.requests[i];
      if (!r) continue;
      var rm = String(r.mobile || '').trim().toLowerCase();
      var re = String(r.email || '').trim().toLowerCase();
      var matchMobile = !!(m && rm === m);
      var matchEmail = !!(e && re === e);
      if (matchMobile || matchEmail) {
        return {
          request: r,
          matchedBy: (matchMobile && matchEmail) ? 'मोबाइल और ईमेल दोनों' : (matchMobile ? 'मोबाइल नंबर' : 'ईमेल आईडी')
        };
      }
    }
    return null;
  }
  function hasValidSession() {
    if (!S.session) return false;
    if (S.session.mode === 'admin') return true;
    if (S.session.mode === 'agent' && S.session.contact) {
      var req = findAgentRequest(S.session.contact);
      return !!(req && req.status === 'Approved');
    }
    return false;
  }

  /* ---------- Registration Submitted Card ---------- */
  function renderRegistrationSubmittedView(req) {
    var formEl = $('regForm');
    var boxEl = $('regSubmittedBox');
    var dupEl = $('regDuplicateBanner');
    if (dupEl) dupEl.classList.add('hidden');
    if (formEl) formEl.classList.add('hidden');
    if (!boxEl) return;
    lastSubmittedReg = req;
    var st = req.status || 'Pending';
    var badgeCls = st === 'Approved' ? 'badge-ok' : 'badge-warn';
    boxEl.classList.remove('hidden');
    boxEl.innerHTML =
      '<div class="row-card" style="margin-bottom:8px">' +
        '<b>रजिस्ट्रेशन अनुरोध सबमिट हो गया</b>' +
        '<span class="badge ' + badgeCls + '">' + esc(st) + '</span>' +
      '</div>' +
      '<p class="muted">आपका OTP सत्यापित हो चुका है। एडमिन की मंज़ूरी के बाद आप लॉगिन कर सकेंगे।</p>' +
      '<div class="vmeta"><b>Request ID:</b> ' + esc(req.id) + '</div>' +
      '<div class="vmeta"><b>नाम:</b> ' + esc(req.name) + ' · <b>मोबाइल:</b> ' + esc(req.mobile) + '</div>' +
      '<div class="vmeta"><b>ईमेल:</b> ' + esc(req.email) + '</div>' +
      '<div class="vmeta"><b>बूथ / वार्ड:</b> ' + esc(req.booth) + ' / ' + esc(req.ward) + ' · <b>टेबल:</b> ' + esc(req.desk) + '</div>' +
      '<div class="grid2" style="margin-top:12px">' +
        '<button type="button" class="btn btn-primary" id="regGoLoginBtn">लॉगिन पेज पर जाएँ</button>' +
        '<button type="button" class="btn btn-outline" id="regNewFormBtn">नया अनुरोध भरें</button>' +
      '</div>';
    if ($('regGoLoginBtn')) $('regGoLoginBtn').addEventListener('click', function () { show(1); });
    if ($('regNewFormBtn')) $('regNewFormBtn').addEventListener('click', function () { resetRegistrationView(); });
  }
  function resetRegistrationView() {
    var formEl = $('regForm');
    var boxEl = $('regSubmittedBox');
    var dupEl = $('regDuplicateBanner');
    if (formEl) { formEl.reset(); formEl.classList.remove('hidden'); }
    if (boxEl) boxEl.classList.add('hidden');
    if (dupEl) dupEl.classList.add('hidden');
    if ($('regStatus')) { $('regStatus').textContent = 'Pending'; $('regStatus').className = 'badge badge-warn'; }
  }
  function showDuplicateRegistrationBanner(dupInfo) {
    var dupEl = $('regDuplicateBanner');
    if (!dupEl || !dupInfo || !dupInfo.request) return;
    var r = dupInfo.request;
    var st = r.status || 'Pending';
    dupEl.className = 'banner';
    dupEl.innerHTML =
      '<b>पहले से रजिस्ट्रेशन मौजूद है (' + esc(dupInfo.matchedBy) + ')</b><br>' +
      'स्थिति: <b>' + esc(st) + '</b> · नाम: ' + esc(r.name) + ' · मोबाइल: ' + esc(r.mobile) + ' · ईमेल: ' + esc(r.email || '—') +
      (st === 'Pending' ? '<br>यह अनुरोध अभी <b>Pending</b> है — दोबारा OTP भेजने की आवश्यकता नहीं है।' : '');
    dupEl.classList.remove('hidden');
    dupEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ---------- Firebase Init & Global Sync ---------- */
  function initBoothFirebase() {
    try {
      if (!window.firebase) return null;
      if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
      if (!boothDb && firebase.database) boothDb = firebase.database();
      return boothDb;
    } catch (e) { return null; }
  }
  function pushAdminPinToFirebase(pinSalt, pinHash, emailValue) {
    if (!isOnline()) return;
    var db = initBoothFirebase(); if (!db) return;
    db.ref('boothMitraGlobal/admin').set({
      pinSalt: String(pinSalt || '').trim(),
      pinHash: String(pinHash || '').trim(),
      email: String(emailValue || S.adminEmail || EMAILJS_CONFIG.defaultAdminEmail).trim(),
      updatedAt: Date.now(), updatedBy: CLIENT_ID
    }).catch(function () {});
  }
  function pushAgentRequestsToFirebase() {
    if (!isOnline()) return;
    var db = initBoothFirebase(); if (!db) return;
    db.ref('boothMitraGlobal/agentRequests').set(S.requests || []).catch(function () {});
  }
  function applyRemoteAdminRecord(val) {
    if (!val || typeof val !== 'object') return false;
    var changed = false;
    if (val.pinSalt && val.pinHash) {
      if (val.pinSalt !== S.adminPinSalt || val.pinHash !== S.adminPinHash) {
        S.adminPinSalt = String(val.pinSalt).trim();
        S.adminPinHash = String(val.pinHash).trim();
        changed = true;
      }
    } else if (val.pin && !S.adminPinHash) {
      var salt = randomSalt();
      S.adminPinSalt = salt;
      hashPassword(String(val.pin).trim(), salt).then(function (h) { S.adminPinHash = h; save(); });
      changed = true;
    }
    if (val.email && String(val.email).trim() !== String(S.adminEmail || '').trim()) {
      S.adminEmail = String(val.email).trim();
      changed = true;
    }
    return changed;
  }
  function bindGlobalFirebaseSync() {
    if (!isOnline()) return;
    var db = initBoothFirebase(); if (!db) return;
    if (!adminPinRef) {
      adminPinRef = db.ref('boothMitraGlobal/admin');
      adminPinRef.on('value', function (snap) {
        var val = snap.val();
        if (applyRemoteAdminRecord(val)) { save(); if (cur === 8) renderAdmin(); }
      });
    }
    if (!agentRequestsRef) {
      agentRequestsRef = db.ref('boothMitraGlobal/agentRequests');
      agentRequestsRef.on('value', function (snap) {
        var val = snap.val(); if (!val) return;
        var arr = Array.isArray(val) ? val.filter(Boolean) : Object.keys(val).map(function (k) { return val[k]; }).filter(Boolean);
        if (arr.length && JSON.stringify(arr) !== JSON.stringify(S.requests || [])) {
          S.requests = arr; save(); if (cur === 8) renderAdmin();
        }
      });
    }
  }
  function syncGlobalDataNow() {
    if (!isOnline()) return Promise.resolve();
    var db = initBoothFirebase(); if (!db) return Promise.resolve();
    bindGlobalFirebaseSync();
    return Promise.all([
      db.ref('boothMitraGlobal/admin').once('value').then(function (snap) {
        applyRemoteAdminRecord(snap.val());
      }).catch(function () {}),
      db.ref('boothMitraGlobal/agentRequests').once('value').then(function (snap) {
        var val = snap.val(); if (!val) return;
        var arr = Array.isArray(val) ? val.filter(Boolean) : Object.keys(val).map(function (k) { return val[k]; }).filter(Boolean);
        if (arr.length) S.requests = arr;
        else if (S.requests && S.requests.length) pushAgentRequestsToFirebase();
      }).catch(function () {})
    ]).then(function () { save(); if (cur === 8) renderAdmin(); });
  }

  /* ---------- EmailJS OTP + 10-Min Validity + 60s Resend Countdown ---------- */
  function initEmailJsClient() {
    try {
      if (window.emailjs && typeof window.emailjs.init === 'function') {
        window.emailjs.init(EMAILJS_CONFIG.publicKey);
        return true;
      }
    } catch (e) {}
    return false;
  }
  function sendOtpEmail(toMail, purpose) {
    var code = String(Math.floor(100000 + Math.random() * 900000));
    initEmailJsClient();
    if (!window.emailjs || typeof window.emailjs.send !== 'function') {
      return Promise.reject(new Error('EmailJS SDK not loaded'));
    }
    var params = {
      to_email: toMail,
      email: toMail,
      otp_code: code,
      validity_minutes: '10',
      purpose: purpose,
      app_name: 'Booth Mitra'
    };
    return window.emailjs.send(
      EMAILJS_CONFIG.serviceId,
      EMAILJS_CONFIG.templateId,
      params,
      EMAILJS_CONFIG.publicKey
    ).then(function (res) {
      console.info('[EmailJS OTP OK]', res && res.status, res && res.text);
      return code;
    });
  }
  function stopOtpCountdown() {
    if (otpCountdownTimer) { clearInterval(otpCountdownTimer); otpCountdownTimer = null; }
  }
  function updateOtpCountdownUI() {
    var vBadge = $('otpValidityBadge'), rBadge = $('otpResendBadge'), resendBtn = $('otpResendBtn');
    if (!otpFlow || !vBadge || !rBadge || !resendBtn) return;
    var now = Date.now();
    var validLeft = otpFlow.expiresAt ? Math.max(0, otpFlow.expiresAt - now) : OTP_TTL_MS;
    var resendLeftSec = otpFlow.resendUntil ? Math.max(0, Math.ceil((otpFlow.resendUntil - now) / 1000)) : 0;

    vBadge.textContent = validLeft > 0 ? ('वैध: ' + fmtMMSS(validLeft)) : 'OTP समाप्त';
    vBadge.className = 'badge ' + (validLeft > 0 ? 'badge-ok' : 'badge-warn');

    if (resendLeftSec > 0) {
      rBadge.textContent = 'Resend: ' + resendLeftSec + 's';
      rBadge.className = 'badge badge-warn';
      resendBtn.disabled = true;
      resendBtn.textContent = 'OTP दोबारा भेजें (' + resendLeftSec + 's)';
    } else {
      rBadge.textContent = 'Resend तैयार';
      rBadge.className = 'badge badge-ok';
      resendBtn.disabled = false;
      resendBtn.textContent = 'OTP दोबारा भेजें';
    }
  }
  function startOtpCountdown() {
    stopOtpCountdown();
    updateOtpCountdownUI();
    otpCountdownTimer = setInterval(updateOtpCountdownUI, 1000);
  }
  function openOtpModal(opts) {
    otpFlow = {
      mode: opts.mode,
      payload: opts.payload,
      toEmail: opts.toEmail,
      code: '',
      expiresAt: 0,
      attempts: 0,
      resendUntil: 0
    };
    $('otpModalTitle').textContent = opts.title || 'वन-टाइम पासवर्ड (OTP) सत्यापन';
    $('otpModalDesc').textContent = 'गंतव्य ईमेल: ' + opts.toEmail;
    $('otpModalInput').value = '';
    $('otpModalStatus').textContent = 'सुरक्षित OTP भेजा जा रहा है…';
    $('otpResetPassFields').classList.toggle('hidden', opts.mode !== 'forgot');
    if ($('otpNewPass')) $('otpNewPass').value = '';
    if ($('otpConfirmPass')) $('otpConfirmPass').value = '';
    $('otpModal').classList.remove('hidden');
    startOtpCountdown();
    triggerSendOtpForFlow();
  }
  function closeOtpModal() {
    stopOtpCountdown();
    $('otpModal').classList.add('hidden');
    otpFlow = null;
  }
  function triggerSendOtpForFlow() {
    if (!otpFlow) return;
    if (!isOnline()) {
      $('otpModalStatus').textContent = M('offlineQ');
      toast(M('offlineQ'));
      return;
    }
    var now = Date.now();
    if (now < otpFlow.resendUntil) {
      toast('कृपया ' + Math.ceil((otpFlow.resendUntil - now) / 1000) + ' सेकंड बाद Resend करें');
      return;
    }
    $('otpResendBtn').disabled = true;
    $('otpModalStatus').textContent = 'OTP भेजा जा रहा है… कृपया प्रतीक्षा करें।';
    var purposeLabel = otpFlow.mode === 'forgot' ? 'Password Reset' : (otpFlow.mode === 'adminPin' ? 'Admin PIN Update' : 'New Registration');
    sendOtpEmail(otpFlow.toEmail, purposeLabel).then(function (code) {
      if (!otpFlow) return;
      otpFlow.code = code;
      otpFlow.expiresAt = Date.now() + OTP_TTL_MS;
      otpFlow.resendUntil = Date.now() + OTP_RESEND_MS;
      otpFlow.attempts = 0;
      startOtpCountdown();
      $('otpModalStatus').textContent = M('otpSentPro');
      $('otpModalInput').focus();
      toast('OTP भेज दिया गया है (10 मिनट मान्य)');
    }).catch(function (err) {
      console.error('[EmailJS OTP FAIL]', err);
      if (!otpFlow) return;
      otpFlow.code = '';
      otpFlow.expiresAt = 0;
      otpFlow.resendUntil = Date.now() + OTP_RESEND_MS;
      startOtpCountdown();
      var reason = (err && (err.text || err.message)) ? (' — ' + (err.text || err.message)) : '';
      $('otpModalStatus').textContent = M('otpErrDetail') + reason;
      toast(M('otpErrDetail'));
    });
  }

  /* ---------- Room, Dynamic Table Name & Firebase Seat Lock ---------- */
  function normalizeRoomCode(raw) { return String(raw || '').trim().toUpperCase().replace(/\s+/g, ''); }
  function safeRoomKey(code) { return normalizeRoomCode(code || 'DEFAULT').replace(/[.#$[\]/]/g, '_') || 'DEFAULT'; }
  function safeVoterKey(id) { return String(id || '').trim().replace(/[.#$[\]/]/g, '_'); }
  function safeTableKey(tName) { return String(tName || '').trim().toUpperCase().replace(/[.#$[\]/]/g, '_'); }

  function buildTableName(rawSuffix) {
    var s = String(rawSuffix || '').trim().replace(/\s+/g, ' ');
    s = s.replace(/^table\s+/i, '').trim();
    if (!s) s = 'A';
    if (/^[a-zA-Z]$/.test(s)) s = s.toUpperCase();
    return 'Table ' + s;
  }
  function isTableLockedByOther(tName) {
    var key = safeTableKey(tName);
    var rec = remoteTablesMap && remoteTablesMap[key];
    if (!rec) return false;
    var now = Date.now();
    if ((Number(rec.expiresAt) || 0) < now) return false;
    return rec.lockedByClientId && rec.lockedByClientId !== CLIENT_ID;
  }
  function claimTableLock(tName, callback) {
    var fullName = buildTableName(tName);
    var key = safeTableKey(fullName);
    if (S.customTables.indexOf(fullName) < 0) S.customTables.push(fullName);

    var db = initBoothFirebase();
    var code = currentRoomCode();
    if (!db || !code || !isOnline() || !S.roomConnected) {
      if (isTableLockedByOther(fullName)) { if (callback) callback(false, M('tableBookedErr')); return; }
      S.desk = fullName; save();
      if (callback) callback(true, fullName);
      return;
    }

    var ref = db.ref('rooms/' + safeRoomKey(code) + '/tables/' + key);
    ref.transaction(function (curr) {
      var now = Date.now();
      if (curr && (Number(curr.expiresAt) || 0) > now && curr.lockedByClientId && curr.lockedByClientId !== CLIENT_ID) return;
      return { name: fullName, booth: boothNo(S.booth) || '0', lockedByClientId: CLIENT_ID, agent: S.agent || '', lockedAt: (curr && curr.lockedAt) || now, expiresAt: now + LOCK_TTL_MS };
    }, function (err, committed) {
      if (err || !committed) { if (callback) callback(false, M('tableBookedErr')); return; }
      S.desk = fullName; save(); publishPresence();
      if (callback) callback(true, fullName);
    });
  }
  function releaseMyTableLocks() {
    var db = initBoothFirebase(), code = currentRoomCode();
    if (!db || !code || !isOnline()) return;
    var root = db.ref('rooms/' + safeRoomKey(code) + '/tables');
    root.once('value').then(function (snap) {
      var val = snap.val() || {};
      Object.keys(val).forEach(function (k) { if (val[k] && val[k].lockedByClientId === CLIENT_ID) root.child(k).remove().catch(function () {}); });
    }).catch(function () {});
  }
  function nextAutoTableName() {
    var used = {};
    (S.customTables || []).forEach(function (t) { used[t.toUpperCase()] = 1; });
    Object.keys(remoteTablesMap || {}).forEach(function (k) { used[k.toUpperCase()] = 1; });
    for (var i = 0; i < 26; i++) { var c = 'Table ' + String.fromCharCode(65 + i); if (!used[c.toUpperCase()]) return c; }
    var n = 1; while (used[('TABLE ' + n).toUpperCase()]) n++; return 'Table ' + n;
  }
  function generateRoomCode() {
    var b = boothNo(S.booth) || '0', pin = String(1000 + Math.floor(Math.random() * 9000)), code = 'B' + b + '-' + pin;
    S.rooms[b] = pin; S.activeRoom = code; save(); return code;
  }
  function currentRoomCode() {
    if (S.activeRoom) return normalizeRoomCode(S.activeRoom);
    if (!S.booth) return '';
    var b = boothNo(S.booth);
    if (!S.rooms[b]) S.rooms[b] = String(1000 + Math.floor(Math.random() * 9000));
    S.activeRoom = 'B' + b + '-' + S.rooms[b]; return S.activeRoom;
  }
  function stopHeartbeat() { if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; } }
  function publishPresence() {
    if (!S.roomConnected || !isOnline()) return;
    var db = initBoothFirebase(), code = currentRoomCode(); if (!db || !code) return;
    var rk = safeRoomKey(code), ref = db.ref('rooms/' + rk + '/devices/' + CLIENT_ID);
    ref.set({ id: CLIENT_ID, desk: S.desk || 'Table A', room: code, booth: boothNo(S.booth) || '0', agent: S.agent || '', lastSeen: Date.now() }).catch(function () {});
    try { ref.onDisconnect().remove(); } catch (e) {}
    var tk = safeTableKey(S.desk || 'Table A'), tRef = db.ref('rooms/' + rk + '/tables/' + tk);
    tRef.transaction(function (curr) {
      var now = Date.now();
      if (curr && (Number(curr.expiresAt) || 0) > now && curr.lockedByClientId && curr.lockedByClientId !== CLIENT_ID) return;
      return { name: S.desk || 'Table A', booth: boothNo(S.booth) || '0', lockedByClientId: CLIENT_ID, agent: S.agent || '', lockedAt: (curr && curr.lockedAt) || now, expiresAt: now + LOCK_TTL_MS };
    }, function () {});
  }
  function startHeartbeat() { stopHeartbeat(); publishPresence(); heartbeatTimer = setInterval(function () { if (S.roomConnected && isOnline()) publishPresence(); }, 15000); }
  function disconnectRoom(silent) {
    releaseMyTableLocks(); S.roomConnected = false; listeningRoomCode = ''; remoteDevicesMap = {}; remoteTablesMap = {}; stopHeartbeat();
    var db = initBoothFirebase(), code = currentRoomCode();
    if (db && code && isOnline()) { try { db.ref('rooms/' + safeRoomKey(code) + '/devices/' + CLIENT_ID).remove(); } catch (e) {} }
    [activeRoomRef, activeDevicesRef, activeTablesRef].forEach(function (r) { if (r) try { r.off(); } catch (e) {} });
    activeRoomRef = activeDevicesRef = activeTablesRef = null; save();
    if (!silent) { toast(M('disconnectedMsg')); refresh(); }
  }
  function connectToRoomCode(rawCode, forceRebind) {
    var clean = normalizeRoomCode(rawCode); if (!clean) return '';
    S.activeRoom = clean; S.roomConnected = true;
    var m = clean.match(/^B(\d+)-/i); if (m && m[1]) S.rooms[m[1]] = clean.split('-')[1] || S.rooms[m[1]] || '';
    save(); if (forceRebind) listeningRoomCode = ''; bindRoomListener(); startHeartbeat(); return clean;
  }
  function pushVoteRecord(item) {
    if (!item || !item.id || !isOnline() || !S.roomConnected) return;
    var db = initBoothFirebase(); if (!db) return;
    var rk = safeRoomKey(item.room || currentRoomCode() || ('B' + (item.b || boothNo(S.booth) || '0'))), vk = safeVoterKey(item.id);
    if (!rk || !vk) return;
    db.ref('rooms/' + rk + '/votes/' + vk).set({ id: item.id, status: item.status || 'Voted', desk: item.desk || S.desk || 'Table A', ts: item.ts || Date.now(), agent: item.agent || S.agent || '' })
      .then(function () { S.lastSync = Date.now(); save(); if ($('lastSync')) $('lastSync').textContent = timeS(S.lastSync); }).catch(function () {});
  }
  function applyRemoteVotesMap(remoteVotes) {
    if (!remoteVotes || typeof remoteVotes !== 'object' || !S.voters.length) return;
    var changed = false; applyingRemote = true;
    try {
      Object.keys(remoteVotes).forEach(function (vk) {
        var rec = remoteVotes[vk]; if (!rec || !rec.id) return; var v = byId(rec.id); if (!v) return;
        if (rec.status === 'Voted') {
          var ts = Number(rec.ts) || Date.now(), dk = rec.desk || 'Table A';
          if (S.customTables.indexOf(dk) < 0) S.customTables.push(dk);
          if (v.status !== 'Voted' || v.desk !== dk || (v.votedAt || 0) < ts) { v.status = 'Voted'; v.desk = dk; v.votedAt = ts; changed = true; }
        } else if (rec.status === 'Pending' && v.status === 'Voted' && (Number(rec.ts) || 0) >= (v.votedAt || 0)) {
          v.status = 'Pending'; v.desk = ''; v.votedAt = null; changed = true;
        }
      });
      if (changed) { rebuildLogs(); S.lastSync = Date.now(); save(); refresh(); }
    } finally { applyingRemote = false; }
  }
  function getActiveConnectedTables() {
    var now = Date.now(), active = {};
    if (S.roomConnected) {
      active[S.desk || 'Table A'] = true;
      Object.keys(remoteDevicesMap || {}).forEach(function (k) {
        var dev = remoteDevicesMap[k];
        if (dev && (now - (Number(dev.lastSeen) || 0)) <= PRESENCE_TTL_MS && dev.desk) active[String(dev.desk)] = true;
      });
    }
    return Object.keys(active);
  }
  function getAllTableNames() {
    var set = {}, out = [];
    var add = function (t) { var clean = buildTableName(t), key = clean.toUpperCase(); if (!set[key]) { set[key] = 1; out.push(clean); } };
    (S.customTables || []).forEach(add);
    Object.keys(remoteTablesMap || {}).forEach(function (k) { if (remoteTablesMap[k] && remoteTablesMap[k].name) add(remoteTablesMap[k].name); });
    add(S.desk || 'Table A');
    scoped().forEach(function (v) { if (v.status === 'Voted' && v.desk) add(v.desk); });
    return out;
  }
  function bindRoomListener() {
    if (!S.roomConnected) return;
    var code = currentRoomCode(); if (!code || !isOnline()) return;
    var db = initBoothFirebase(); if (!db) return;
    var rk = safeRoomKey(code); if (listeningRoomCode === rk && activeRoomRef) return;
    [activeRoomRef, activeDevicesRef, activeTablesRef].forEach(function (r) { if (r) try { r.off(); } catch (e) {} });
    listeningRoomCode = rk;
    activeRoomRef = db.ref('rooms/' + rk + '/votes');
    activeRoomRef.on('value', function (snap) { if (snap.val()) applyRemoteVotesMap(snap.val()); });
    activeDevicesRef = db.ref('rooms/' + rk + '/devices');
    activeDevicesRef.on('value', function (snap) { remoteDevicesMap = snap.val() || {}; if (cur === 7) renderSettings(); });
    activeTablesRef = db.ref('rooms/' + rk + '/tables');
    activeTablesRef.on('value', function (snap) {
      remoteTablesMap = snap.val() || {};
      Object.keys(remoteTablesMap).forEach(function (k) { var n = remoteTablesMap[k] && remoteTablesMap[k].name; if (n && S.customTables.indexOf(n) < 0) S.customTables.push(n); });
      if (cur === 4) renderSearch(); else if (cur === 6) renderTurnout(); else if (cur === 7) renderSettings(); else if (cur === 8) renderAdmin();
    });
    startHeartbeat();
  }

  /* ---------- Booth / Ward Matching ---------- */
  function boothNo(b) { var m = String(b || '').match(/\d+/); return m ? m[0] : '0'; }
  function matchesSelectedBooth(v) {
    if (!S.lock || !S.booth) return true;
    if (v.booth === S.booth) return true;
    var selNo = boothNo(S.booth), vNo = boothNo(v.booth);
    return selNo !== '0' && selNo === vNo;
  }
  function normGender(g) { g = String(g || '').trim().toLowerCase(); if (/^(m|male|पुरुष|पु)/.test(g)) return 'M'; if (/^(f|female|स्त्री|महिला|म)/.test(g)) return 'F'; return 'O'; }
  function normStatus(s) { s = String(s || '').trim().toLowerCase(); if (s === 'voted') return 'Voted'; if (s === 'deleted') return 'Deleted'; return 'Pending'; }
  function makeVoter(r) {
    var wNum = parseInt(r.ward, 10);
    var v = {
      booth: String(r.booth || '').trim(), ward: isNaN(wNum) ? 0 : wNum, part: String(r.part || '').trim(),
      serial: parseInt(r.serial, 10) || 0, name: String(r.name || '').trim(), guardian: String(r.guardian || '').trim(),
      relation: String(r.relation || '').trim(), epic: String(r.epic || '').trim(), ref: String(r.ref || '').trim(),
      age: parseInt(r.age, 10) || 0, gender: normGender(r.gender), house: String(r.house || '').trim(),
      status: normStatus(r.status), desk: String(r.desk || '').trim(), votedAt: r.votedAt || null
    };
    v.id = boothNo(v.booth) + '-W' + v.ward + '-' + v.part + '-' + v.serial + '-' + v.epic;
    if (v.status !== 'Voted') v.desk = v.status === 'Pending' ? '' : v.desk;
    return v;
  }
  function rebuildLogs() { S.logs = S.voters.filter(function (v) { return v.status === 'Voted'; }).map(function (v) { return { id: v.id, desk: v.desk || 'Table A', ts: v.votedAt || null, agent: S.agent || '' }; }); }
  function boothList() { var seen = {}, out = []; S.voters.forEach(function (v) { if (v.booth && !seen[v.booth]) { seen[v.booth] = 1; out.push(v.booth); } }); return out; }
  function scoped() { return S.voters.filter(function (v) { return v.status !== 'Deleted' && matchesSelectedBooth(v); }); }
  function wardList() {
    var seen = {}, out = [];
    scoped().forEach(function (v) { var wk = String(v.ward || 0); if (!seen[wk]) { seen[wk] = 1; out.push(wk); } });
    return out.sort(function (a, b) { return Number(a) - Number(b); });
  }
  function ensureSingleWard() {
    var wards = wardList();
    if (!wards.length) { S.ward = ''; ui.draftWard = ''; return; }
    var curW = String(S.ward == null ? '' : S.ward);
    S.ward = wards.indexOf(curW) < 0 ? wards[0] : curW;
    if (wards.indexOf(String(ui.draftWard)) < 0) ui.draftWard = S.ward;
  }
  function syncDraftFromActive() { ui.draftWard = String(S.ward || ''); ui.draftStatus = ui.status; ui.draftAge = ui.age; ui.draftGender = ui.gender; }
  function setVoters(rows, keepLogs) {
    S.voters = rows; S.queue = [];
    var booths = boothList();
    if (booths.indexOf(S.booth) < 0) { var match = booths.find(function (b) { return boothNo(b) === boothNo(S.booth); }); S.booth = match || booths[0] || ''; }
    S.ward = ''; ensureSingleWard(); syncDraftFromActive();
    if (!keepLogs) rebuildLogs();
    save(); bindRoomListener();
  }
  function byId(id) { for (var i = 0; i < S.voters.length; i++) if (S.voters[i].id === id) return S.voters[i]; return null; }
  function isOnline() { return !S.forceOffline && navigator.onLine !== false; }
  function canUndo(v) { return S.undoOn && v && v.status === 'Voted' && v.votedAt && (Date.now() - v.votedAt) < UNDO_MS; }

  /* ---------- CSV ---------- */
  var HEADER_MAP = {
    'booth no & name': 'booth', 'booth no & name (बूथ)': 'booth', 'ward no': 'ward', 'ward no (वार्ड)': 'ward',
    'part no': 'part', 'part no (भाग सं.)': 'part', 'serial no': 'serial', 'serial no (क्रम सं.)': 'serial',
    'voter name': 'name', 'voter name (मतदाता का नाम)': 'name', 'guardian name': 'guardian', 'guardian name (पिता/पति का नाम)': 'guardian',
    'relation': 'relation', 'relation (संबंध)': 'relation', 'epic no': 'epic', 'epic no (वोटर ID)': 'epic',
    'license / ref no': 'ref', 'license / ref no (लाइसेंस सं.)': 'ref', 'age': 'age', 'age (आयु)': 'age',
    'gender': 'gender', 'gender (लिंग)': 'gender', 'house no': 'house', 'house no (मकान सं.)': 'house',
    'voting status': 'status', 'voting status (वोट स्थिति)': 'status', 'marked by desk': 'desk', 'marked by desk (डेस्क)': 'desk'
  };
  var CSV_HEAD = ['Booth No & Name (बूथ)', 'Ward No (वार्ड)', 'Part No (भाग सं.)', 'Serial No (क्रम सं.)', 'Voter Name (मतदाता का नाम)', 'Guardian Name (पिता/पति का नाम)', 'Relation (संबंध)', 'EPIC No (वोटर ID)', 'License / Ref No (लाइसेंस सं.)', 'Age (आयु)', 'Gender (लिंग)', 'House No (मकान सं.)', 'Voting Status (वोट स्थिति)', 'Marked By Desk (डेस्क)'];
  var CSV_KEYS = ['booth', 'ward', 'part', 'serial', 'name', 'guardian', 'relation', 'epic', 'ref', 'age', 'gender', 'house', 'status', 'desk'];

  function parseCSV(text) {
    var rows = [], row = [], field = '', inQuotes = false, i = 0, s = String(text || '').replace(/^\uFEFF/, '');
    while (i < s.length) {
      var ch = s[i], next = s[i + 1];
      if (inQuotes) { if (ch === '"' && next === '"') { field += '"'; i += 2; continue; } if (ch === '"') { inQuotes = false; i++; continue; } field += ch; i++; continue; }
      if (ch === '"') { inQuotes = true; i++; continue; } if (ch === ',') { row.push(field); field = ''; i++; continue; }
      if (ch === '\r' && next === '\n') { row.push(field); rows.push(row); row = []; field = ''; i += 2; continue; }
      if (ch === '\n' || ch === '\r') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
  }
  function votersFromCSV(text) {
    var grid = parseCSV(text); if (!grid.length) return [];
    var headers = grid[0].map(function (h) { return String(h || '').trim().toLowerCase(); }), mapIdx = {};
    headers.forEach(function (h, idx) { if (HEADER_MAP[h]) mapIdx[HEADER_MAP[h]] = idx; else { var base = h.replace(/\([^)]*\)/g, '').trim(); if (HEADER_MAP[base]) mapIdx[HEADER_MAP[base]] = idx; } });
    var out = [];
    for (var r = 1; r < grid.length; r++) {
      var cells = grid[r], rec = {};
      CSV_KEYS.forEach(function (k, fallbackIdx) { var idx = mapIdx[k] !== undefined ? mapIdx[k] : fallbackIdx; rec[k] = cells[idx] !== undefined ? cells[idx] : ''; });
      if (rec.name || rec.epic || rec.serial) out.push(makeVoter(rec));
    }
    return out;
  }
  function exportVotersCSV() {
    var escCell = function (val) { var str = String(val == null ? '' : val); return /[",\n\r]/.test(str) ? '"' + str.replace(/"/g, '""') + '"' : str; };
    var lines = [CSV_HEAD.map(escCell).join(',')];
    S.voters.forEach(function (v) { lines.push(CSV_KEYS.map(function (k) { return escCell(v[k]); }).join(',')); });
    var blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'booth-mitra-voters.csv'; document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ---------- Voting ---------- */
  function pushTick(type, v) {
    if (applyingRemote) return;
    var entry = { type: type, status: type === 'mark' ? 'Voted' : 'Pending', id: v.id, desk: type === 'mark' ? (v.desk || S.desk) : '', ts: type === 'mark' ? (v.votedAt || Date.now()) : Date.now(), b: boothNo(v.booth), room: currentRoomCode() };
    if (isOnline() && S.roomConnected) { S.lastSync = Date.now(); pushVoteRecord(entry); return; }
    S.queue.push(entry);
  }
  function mark(id) {
    var v = byId(id); if (!v) return;
    if (v.status === 'Voted') {
      S.lastDup = { name: v.name, serial: v.serial, desk: v.desk || '—' }; save();
      openModal({ title: 'ALREADY_VOTED', body: '<p><b>' + esc(v.name) + '</b> (W' + esc(v.ward) + ' • #' + esc(v.serial) + ')<br>' + esc(v.desk) + ' · ' + timeS(v.votedAt) + '</p>', ok: null });
      refresh(); return;
    }
    v.status = 'Voted'; v.desk = S.desk; v.votedAt = Date.now();
    S.logs.push({ id: v.id, desk: v.desk, ts: v.votedAt, agent: S.agent || '' });
    pushTick('mark', v); save(); toast(M('marked')); refresh();
  }
  function undo(id) {
    var v = byId(id); if (!canUndo(v)) return;
    v.status = 'Pending'; v.desk = ''; v.votedAt = null;
    S.logs = S.logs.filter(function (l) { return l.id !== id; });
    pushTick('undo', v); save(); toast(M('undone')); refresh();
  }

  /* ---------- UI Helpers ---------- */
  function toast(msg) {
    var t = $('toast'); if (!t) return;
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.add('hidden'); }, 2600);
  }
  var modalOk = null;
  function openModal(o) {
    $('modalTitle').textContent = o.title || ''; $('modalBody').innerHTML = o.body || '';
    var ta = $('modalText');
    if (o.text !== undefined) { ta.classList.remove('hidden'); ta.value = o.text; ta.readOnly = !!o.readonly; } else ta.classList.add('hidden');
    var ok = $('modalOk');
    if (o.ok) { ok.classList.remove('hidden'); ok.textContent = o.ok; } else ok.classList.add('hidden');
    modalOk = o.onOk || null; $('modal').classList.remove('hidden');
  }
  function closeModal() { $('modal').classList.add('hidden'); modalOk = null; }
  function openThemeModal() { if ($('themeModal')) $('themeModal').classList.remove('hidden'); }
  function closeThemeModal() { if ($('themeModal')) $('themeModal').classList.add('hidden'); }
  function resolvedMode() { var m = S.theme.mode; return m === 'auto' ? ((window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light') : m; }
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', S.theme.family + '-' + resolvedMode());
    document.documentElement.classList.toggle('large', !!S.large);
    qsa('#modeRow [data-mode]').forEach(function (b) { b.classList.toggle('active', b.dataset.mode === S.theme.mode); });
    qsa('#familyRow [data-family]').forEach(function (b) { b.classList.toggle('active', b.dataset.family === S.theme.family); });
    var mt = document.querySelector('meta[name="theme-color"]');
    if (mt) mt.content = getComputedStyle(document.documentElement).getPropertyValue('--bar-bg').trim() || '#0284C7';
  }
  function applyI18n() {
    document.documentElement.lang = S.lang === 'en' ? 'en' : 'hi';
    qsa('[data-i18n]').forEach(function (el) { el.textContent = T(el.getAttribute('data-i18n')); });
    qsa('[data-i18n-ph]').forEach(function (el) { el.placeholder = T(el.getAttribute('data-i18n-ph')); });
    qsa('#homeLangSwitch .lang-btn, #setLang [data-lang]').forEach(function (b) { b.classList.toggle('active', b.dataset.lang === S.lang); });
    if ($('splashName')) $('splashName').textContent = T('appName');
  }
  function setBadge() {
    var b = $('barBadge'), on = isOnline(); if (!b) return;
    b.textContent = on ? T('online') : T('offline');
    b.className = 'badge ' + (on ? 'badge-ok' : 'badge-warn');
    b.classList.toggle('hidden', [3, 4, 6, 7, 8].indexOf(cur) < 0);
    if (on) { bindGlobalFirebaseSync(); if (S.roomConnected) bindRoomListener(); }
  }
  function collapseAllAccordions() { qsa('#screen7 details.acc').forEach(function (d) { d.open = false; }); }
  function show(n) {
    if ([3, 4, 5, 6, 7].indexOf(n) >= 0 && !hasValidSession()) n = 1;
    if (n === 8 && (!S.session || S.session.mode !== 'admin')) n = hasValidSession() ? 7 : 1;
    cur = n; if (n !== 4) ui.panelOpen = false; if (n === 7) collapseAllAccordions();
    if (n === 2) {
      if (lastSubmittedReg) renderRegistrationSubmittedView(lastSubmittedReg);
      else resetRegistrationView();
      if (isOnline()) syncGlobalDataNow();
    }
    qsa('.screen').forEach(function (s) { s.classList.toggle('active', s.id === 'screen' + n); });
    $('appbar').classList.toggle('hidden', n === 0 || n === 1);
    $('backBtn').classList.toggle('hidden', [2, 5, 6, 7, 8].indexOf(n) < 0);
    $('bottomNav').classList.toggle('hidden', [4, 6, 7].indexOf(n) < 0);
    qsa('#bottomNav [data-go]').forEach(function (b) { b.classList.toggle('active', Number(b.dataset.go) === n); });
    refresh(); window.scrollTo(0, 0);
  }
  function barTitle() {
    var el = document.getElementById('screen' + cur), key = el ? el.getAttribute('data-title') : '';
    if (cur === 4) { var bn = boothNo(S.booth), wt = (S.ward !== '' && S.ward != null) ? ' · ' + T('ward') + ' ' + S.ward : ''; return T('booth') + (bn !== '0' ? ' ' + bn : '') + wt; }
    return key ? T(key) : T('appName');
  }
  function refresh() {
    $('barTitle').textContent = barTitle(); setBadge();
    if (cur === 3) renderBooth(); else if (cur === 4) renderSearch(); else if (cur === 5) renderVoter();
    else if (cur === 6) renderTurnout(); else if (cur === 7) renderSettings(); else if (cur === 8) renderAdmin();
  }

  /* ---------- Renderers ---------- */
  function renderBooth() {
    var sel = $('boothSelect'), booths = boothList();
    sel.innerHTML = booths.length ? booths.map(function (b) { return '<option value="' + esc(b) + '"' + (b === S.booth ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') : '<option value="">—</option>';
    ensureSingleWard();
    var wards = wardList();
    $('wardChips').innerHTML = wards.map(function (w) { return '<button type="button" class="chip' + (String(S.ward) === String(w) ? ' active' : '') + '" data-ward="' + esc(w) + '">' + esc(T('ward')) + ' ' + esc(w) + '</button>'; }).join('');
    $('syncState').textContent = T('synced'); $('syncState').className = 'badge badge-ok';
    $('boothInfo').textContent = num(scoped().length) + ' / ' + num(S.voters.length) + ' ' + T('voterRecords');
  }
  function ageGroup(a) { return a <= 30 ? 'young' : a <= 50 ? 'middle' : 'senior'; }
  function hasActiveFilters() { return ui.status !== 'all' || ui.age !== 'all' || ui.gender !== 'all'; }
  function renderFilterPanel() {
    var panel = $('searchFilterPanel'), btn = $('filterToggleBtn');
    if (panel) panel.classList.toggle('hidden', !ui.panelOpen);
    if (btn) btn.classList.toggle('has-filter', hasActiveFilters());
    var statusOpts = [['all', T('all')], ['pending', 'Pending'], ['voted', 'Voted']];
    if ($('statusChips')) $('statusChips').innerHTML = statusOpts.map(function (c) { return '<button type="button" class="chip' + (ui.draftStatus === c[0] ? ' active' : '') + '" data-st="' + esc(c[0]) + '">' + esc(c[1]) + '</button>'; }).join('');
    var wards = wardList();
    if ($('wardFilterChips')) $('wardFilterChips').innerHTML = wards.map(function (w) { return '<button type="button" class="chip' + (String(ui.draftWard) === String(w) ? ' active' : '') + '" data-wf="' + esc(w) + '">' + esc(T('ward') + ' ' + w) + '</button>'; }).join('');
    var ageOpts = [['all', T('all')], ['young', '18–30'], ['middle', '31–50'], ['senior', '51+']];
    if ($('ageFilterChips')) $('ageFilterChips').innerHTML = ageOpts.map(function (c) { return '<button type="button" class="chip' + (ui.draftAge === c[0] ? ' active' : '') + '" data-af="' + esc(c[0]) + '">' + esc(c[1]) + '</button>'; }).join('');
    var genderOpts = [['all', T('all')], ['M', T('male')], ['F', T('female')], ['O', T('other')]];
    if ($('genderFilterChips')) $('genderFilterChips').innerHTML = genderOpts.map(function (c) { return '<button type="button" class="chip' + (ui.draftGender === c[0] ? ' active' : '') + '" data-gf="' + esc(c[0]) + '">' + esc(c[1]) + '</button>'; }).join('');
  }
  function renderQuickWardBar() { var bar = $('quickWardBar'); if (!bar) return; bar.innerHTML = wardList().map(function (w) { return '<button type="button" class="chip' + (String(S.ward) === String(w) ? ' active' : '') + '" data-qw="' + esc(w) + '">' + esc(T('ward') + ' ' + w) + '</button>'; }).join(''); }
  function countByTables(votersArr) {
    var tables = getAllTableNames(), counts = {};
    tables.forEach(function (t) { counts[t] = 0; });
    votersArr.forEach(function (v) { if (v.status === 'Voted' && v.desk) counts[v.desk] = (counts[v.desk] || 0) + 1; });
    return { tables: Object.keys(counts), counts: counts };
  }
  function renderSearch() {
    ensureSingleWard(); renderQuickWardBar(); renderFilterPanel();
    var all = scoped(), activeWard = String(S.ward);
    var wardVoters = (activeWard !== '') ? all.filter(function (v) { return String(v.ward || 0) === activeWard; }) : all;
    var voted = wardVoters.filter(function (v) { return v.status === 'Voted'; }), tb = countByTables(wardVoters);
    $('stTotal').textContent = num(wardVoters.length);
    $('stVoted').textContent = num(voted.length) + ' (' + pctS(voted.length, wardVoters.length) + ')';
    $('stABC').textContent = tb.tables.map(function (t) { return tb.counts[t] || 0; }).join('/');
    if ($('stTablesLabel')) $('stTablesLabel').textContent = tb.tables.map(function (t) { return t.replace(/^Table\s+/i, ''); }).join('/');
    var q = ui.query.trim().toLowerCase();
    var list = wardVoters.filter(function (v) {
      if (ui.status === 'pending' && v.status !== 'Pending') return false;
      if (ui.status === 'voted' && v.status !== 'Voted') return false;
      if (ui.age !== 'all' && ageGroup(v.age) !== ui.age) return false;
      if (ui.gender !== 'all' && v.gender !== ui.gender) return false;
      if (q) { var hay = (v.name + ' ' + v.guardian + ' ' + v.epic + ' ' + v.serial + ' ' + v.house).toLowerCase(); if (hay.indexOf(q) < 0) return false; }
      return true;
    }).sort(function (a, b) { return a.serial - b.serial; });
    $('listCount').textContent = T('showing') + ' ' + Math.min(list.length, 60) + ' / ' + list.length + (activeWard !== '' ? ' (' + T('ward') + ' ' + activeWard + ')' : '');
    $('voterList').innerHTML = list.length ? list.slice(0, 60).map(voterCard).join('') : '<p class="muted center">' + esc(T('noResult')) + '</p>';
  }
  function genderLabel(g) { return g === 'M' ? T('male') : g === 'F' ? T('female') : T('other'); }
  function voterCard(v) {
    var rel = v.relation === 'पति' ? T('husband') : T('father');
    var right = v.status === 'Voted' ? '<span class="badge badge-ok">' + esc(T('votedOn')) + ' • ' + esc(v.desk) + '</span>' : '<button type="button" class="btn btn-primary" data-mark="' + esc(v.id) + '">' + esc(T('markVoted')) + '</button>';
    return '<div class="voter" data-open="' + esc(v.id) + '"><div><div class="vname"><span class="sno">W' + esc(v.ward) + ' • #' + esc(v.serial) + '</span>' + esc(v.name) + '</div><div class="vmeta">' + esc(rel) + ': ' + esc(v.guardian) + '</div><div class="vmeta">EPIC: ' + esc(v.epic) + ' • ' + esc(v.age) + '/' + esc(genderLabel(v.gender)) + '</div></div>' + right + '</div>';
  }
  function slipText(v) {
    var rel = v.relation === 'पति' ? T('husband') : T('father'), L = [];
    if (S.slip.showCand && (S.slip.cand || S.slip.post)) L.push([S.slip.cand, S.slip.post].filter(Boolean).join(' — '));
    L.push(T('booth') + ': ' + v.booth, T('ward') + ' ' + v.ward + ' • ' + T('part') + ' ' + v.part + ' • ' + T('serial') + ' ' + v.serial, v.name, rel + ': ' + v.guardian, v.age + ' / ' + genderLabel(v.gender) + ' • ' + T('house') + ' ' + v.house, 'EPIC: ' + v.epic);
    if (S.slip.footer) L.push(S.slip.footer);
    return L.join('\n');
  }
  function renderVoter() {
    var v = byId(ui.voterId); if (!v) { $('vdCard').innerHTML = '<p class="muted">—</p>'; $('slipCard').innerHTML = ''; return; }
    var rel = v.relation === 'पति' ? T('husband') : T('father');
    $('vdCard').innerHTML = '<p class="vd-name">' + esc(v.name) + '</p><div class="vmeta">' + esc(rel) + ': ' + esc(v.guardian) + ' • ' + esc(v.age) + ' / ' + esc(genderLabel(v.gender)) + '</div><div class="vmeta">' + esc(T('ward')) + ' ' + esc(v.ward) + ' • ' + esc(T('serial')) + ' ' + esc(v.serial) + ' • ' + esc(T('part')) + ' ' + esc(v.part) + ' • ' + esc(T('house')) + ' ' + esc(v.house) + ' • EPIC ' + esc(v.epic) + '</div>';
    var candLine = (S.slip.showCand && (S.slip.cand || S.slip.post)) ? '<h4>' + esc([S.slip.cand, S.slip.post].filter(Boolean).join(' — ')) + '</h4>' : '';
    $('slipCard').innerHTML = candLine + '<div>' + esc(T('booth')) + ': ' + esc(v.booth) + '</div><div>' + esc(T('ward')) + ' ' + esc(v.ward) + ' • ' + esc(T('part')) + ' ' + esc(v.part) + ' • ' + esc(T('serial')) + ' ' + esc(v.serial) + '</div><div class="sl-name">' + esc(v.name) + '</div><div>' + esc(rel) + ': ' + esc(v.guardian) + '</div><div>' + esc(v.age) + ' / ' + esc(genderLabel(v.gender)) + '</div><div>EPIC: ' + esc(v.epic) + '</div>' + (S.slip.footer ? '<div class="sl-foot">' + esc(S.slip.footer) + '</div>' : '');
    var mk = $('vdMark'), un = $('vdUndo');
    if (v.status === 'Voted') { mk.textContent = T('votedOn') + ' • ' + v.desk; mk.disabled = true; } else { mk.textContent = T('markVoted'); mk.disabled = false; }
    if (canUndo(v)) { var left = Math.max(1, Math.ceil((UNDO_MS - (Date.now() - v.votedAt)) / 60000)); un.textContent = T('undo') + ' (' + left + ' ' + T('undoLeft') + ')'; un.classList.remove('hidden'); } else un.classList.add('hidden');
  }
  function shareCurrent(kind) {
    var v = byId(ui.voterId); if (!v) return;
    var txt = slipText(v), enc = encodeURIComponent(txt);
    if (kind === 'wa') window.open('https://wa.me/?text=' + enc, '_blank');
    else if (kind === 'sms') location.href = 'sms:?&body=' + enc;
    else if (kind === 'email') location.href = 'mailto:?subject=' + encodeURIComponent(T('appName') + ' — ' + v.name) + '&body=' + enc;
    else if (kind === 'sheet') { if (navigator.share) navigator.share({ title: T('appName'), text: txt }).catch(function () {}); else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast(M('copied')); }); }
    else if (kind === 'print') window.print();
    else if (kind === 'bt') { if (!navigator.bluetooth) { toast(M('btNo')); return; } navigator.bluetooth.requestDevice({ acceptAllDevices: true }).then(function (d) { toast(M('btOk') + ' ' + (d.name || '')); }).catch(function () {}); }
  }
  function barRow(label, a, b, extra) { return '<div class="hrow"><span>' + esc(label) + '</span><div class="bar"><i style="width:' + Math.min(100, pct(a, b)) + '%"></i></div><span>' + esc(extra) + '</span></div>'; }
  function applyTurnoutTab() {
    qsa('#turnoutSubTabs [data-ttab]').forEach(function (b) { b.classList.toggle('active', b.dataset.ttab === turnoutTab); });
    var map = { summary: 'ttabSummary', gender: 'ttabGender', age: 'ttabAge', ward: 'ttabWard', analytics: 'ttabAnalytics' };
    Object.keys(map).forEach(function (k) { var el = $(map[k]); if (el) el.classList.toggle('hidden', k !== turnoutTab); });
  }
  function renderTurnout() {
    applyTurnoutTab();
    var all = scoped(), voted = all.filter(function (v) { return v.status === 'Voted'; }), total = all.length, nv = voted.length, rem = Math.max(0, total - nv);
    $('tvVoted').textContent = num(nv); $('tvTotal').textContent = num(total); $('tvBar').style.width = Math.min(100, pct(nv, total)) + '%';
    $('tvPct').textContent = pctS(nv, total) + ' ' + T('voted2'); $('tvRemain').textContent = num(rem) + ' ' + T('remaining');
    $('tvCardTotal').textContent = num(total); $('tvCardVoted').textContent = num(nv); $('tvCardRemain').textContent = num(rem);
    var tb = countByTables(all);
    if ($('turnoutTableGrid')) $('turnoutTableGrid').innerHTML = tb.tables.map(function (tName) { var locked = isTableLockedByOther(tName); return '<div class="card center"><small>' + esc(tName) + (locked ? ' • Booked' : '') + '</small><b>' + num(tb.counts[tName] || 0) + '</b></div>'; }).join('');
    var db = $('dupBanner'); if (S.lastDup) { db.textContent = 'ALREADY_VOTED: ' + S.lastDup.desk + ' ' + T('dupMsg') + ' — ' + S.lastDup.name; db.classList.remove('hidden'); } else db.classList.add('hidden');
    $('pendingSync').textContent = S.queue.length;
    var g = { M: [0, 0], F: [0, 0], O: [0, 0] }; all.forEach(function (v) { g[v.gender][0]++; if (v.status === 'Voted') g[v.gender][1]++; });
    $('genderChart').innerHTML = ['M', 'F', 'O'].filter(function (k) { return g[k][0] > 0 || k !== 'O'; }).map(function (k) { return barRow(genderLabel(k), g[k][0], total, num(g[k][0]) + ' (' + Math.round(pct(g[k][0], total)) + '%)'); }).join('');
    $('genderTurnout').innerHTML = ['M', 'F'].map(function (k) { return '<div class="card center"><small>' + esc(genderLabel(k)) + ' ' + esc(T('turnoutWord')) + '</small><b>' + num(g[k][1]) + '</b><small>' + pctS(g[k][1], g[k][0]) + '</small></div>'; }).join('');
    var a = { young: [0, 0], middle: [0, 0], senior: [0, 0] }; all.forEach(function (v) { var k = ageGroup(v.age); a[k][0]++; if (v.status === 'Voted') a[k][1]++; });
    $('ageChart').innerHTML = ['young', 'middle', 'senior'].map(function (k) { return barRow(T(k), a[k][1], a[k][0], pctS(a[k][1], a[k][0])); }).join('');
    $('ageCards').innerHTML = ['young', 'middle', 'senior'].map(function (k) { return '<div class="card center"><small>' + esc(T(k)) + '</small><b>' + num(a[k][0]) + '</b><small>' + num(a[k][1]) + ' ' + esc(T('votesWord')) + ' · ' + pctS(a[k][1], a[k][0]) + '</small></div>'; }).join('');
    var w = {}; all.forEach(function (v) { var k = v.ward || 0; w[k] = w[k] || [0, 0]; w[k][0]++; if (v.status === 'Voted') w[k][1]++; });
    var keys = Object.keys(w).sort(function (x, y) { return x - y; });
    $('wardTable').innerHTML = '<tr><th>' + esc(T('wName')) + '</th><th>' + esc(T('wTotal')) + '</th><th>' + esc(T('wVotes')) + '</th><th>' + esc(T('wPct')) + '</th></tr>' + keys.map(function (k) { return '<tr><td>' + esc(T('ward')) + ' ' + (k === '0' ? '—' : k) + '</td><td>' + num(w[k][0]) + '</td><td>' + num(w[k][1]) + '</td><td>' + pctS(w[k][1], w[k][0]) + '</td></tr>'; }).join('') + '<tr><th>' + esc(T('total')) + '</th><th>' + num(total) + '</th><th>' + num(nv) + '</th><th>' + pctS(nv, total) + '</th></tr>';
    var scopeIds = {}; all.forEach(function (v) { scopeIds[v.id] = v; });
    var rec = S.logs.filter(function (l) { return scopeIds[l.id]; }).sort(function (x, y) { return (y.ts || 0) - (x.ts || 0); }).slice(0, 8);
    $('recentList').innerHTML = rec.length ? rec.map(function (l) { var v = scopeIds[l.id]; return '<div class="recent"><div><b>' + esc(v.name) + '</b><div class="vmeta">W' + esc(v.ward) + ' • ' + esc(T('serial')) + ' ' + esc(v.serial) + ' • ' + esc(l.desk) + '</div></div><div>' + timeS(l.ts) + (canUndo(v) ? '<br><button type="button" data-undo="' + esc(v.id) + '">Undo</button>' : '') + '</div></div>'; }).join('') : '<p class="muted center">' + esc(T('noEntries')) + '</p>';
    var slots = [['07–09', 0], ['09–11', 0], ['11–13', 0], ['13–15', 0], ['15–18', 0]];
    S.logs.forEach(function (l) { if (!scopeIds[l.id] || !l.ts) return; var hr = new Date(l.ts).getHours(); if (hr < 9) slots[0][1]++; else if (hr < 11) slots[1][1]++; else if (hr < 13) slots[2][1]++; else if (hr < 15) slots[3][1]++; else slots[4][1]++; });
    var maxSlot = Math.max(1, Math.max.apply(null, slots.map(function (s) { return s[1]; })));
    $('timeTrendBars').innerHTML = slots.map(function (s) { return barRow(s[0], s[1], maxSlot, num(s[1]) + ' ' + T('votesWord')); }).join('');
    $('peakTimeBanner').textContent = T('peakTimeText') + ' · ' + num(slots[1][1]) + ' ' + T('votesWord');
    $('prevCompareBox').innerHTML = barRow(T('currLabel'), nv, total, pctS(nv, total)) + '<p class="muted">' + esc(T('prevLabel')) + ': ' + esc(T('noResult')) + '</p>';
  }

  function ensureRoomControlsInSettings() {
    var roomEl = $('roomCode'); if (!roomEl || $('roomCodeInput')) return;
    var wrap = document.createElement('div'); wrap.className = 'card'; wrap.style.marginTop = '8px';
    wrap.innerHTML = '<div class="row-card" style="margin-bottom:8px"><span>Live Status</span><span id="roomConnStatusBadge" class="badge badge-warn">Disconnected</span></div>' +
      '<label for="roomCodeInput">' + esc(T('roomCode')) + '</label><div class="grid2"><input id="roomCodeInput" type="text" placeholder="जैसे B1-4829" style="text-transform:uppercase"><button id="copyRoomCodeBtn" type="button" class="btn btn-outline">Copy</button></div>' +
      '<label style="margin-top:8px">' + esc(T('desk')) + ' (Booked सीट लॉक रहेगी)</label><div class="chips" id="deskChips"></div>' +
      '<div class="table-prefix-row" style="margin-top:6px"><span class="table-prefix">Table</span><input id="customDeskInput" type="text" placeholder="नया नाम (जैसे शर्मा जी या Gate-1)"><button id="addCustomDeskBtn" type="button" class="btn btn-outline btn-small">Lock & Use</button></div>' +
      '<button id="autoNextDeskBtn" type="button" class="btn btn-outline" style="margin-top:6px">Auto-Create Next Table</button><p class="muted" id="roomLiveStatus" style="margin-top:6px"></p>';
    roomEl.parentNode.parentNode.insertBefore(wrap, roomEl.parentNode.nextSibling);
    $('copyRoomCodeBtn').addEventListener('click', function () { var c = ($('roomCodeInput') && $('roomCodeInput').value) || currentRoomCode() || ''; if (!c) { toast(M('enterRoomErr')); return; } if (navigator.clipboard) navigator.clipboard.writeText(c).then(function () { toast(M('copied') + ': ' + c); }); });
    $('deskChips').addEventListener('click', function (e) { var btn = e.target.closest('[data-desk]'); if (!btn) return; var tName = btn.dataset.desk; if (isTableLockedByOther(tName)) { toast(M('tableBookedErr')); return; } claimTableLock(tName, function (ok, msg) { if (!ok) { toast(msg); return; } renderSettings(); toast(S.desk); }); });
    $('addCustomDeskBtn').addEventListener('click', function () { var raw = ($('customDeskInput') && $('customDeskInput').value || '').trim(); if (!raw) { toast(T('bad')); return; } var candidate = buildTableName(raw); if (isTableLockedByOther(candidate)) { toast(M('tableBookedErr')); return; } claimTableLock(candidate, function (ok, msg) { if (!ok) { toast(msg); return; } $('customDeskInput').value = ''; renderSettings(); toast(M('tableAddedMsg') + ' ' + msg); }); });
    $('autoNextDeskBtn').addEventListener('click', function () { claimTableLock(nextAutoTableName(), function (ok, msg) { if (!ok) { toast(msg); return; } renderSettings(); toast(M('tableAddedMsg') + ' ' + msg); }); });
  }
  function renderSettings() {
    ensureRoomControlsInSettings();
    $('setLarge').checked = !!S.large; $('setLock').checked = !!S.lock; $('setOffline').checked = !!S.forceOffline; $('setUndo').checked = !!S.undoOn;
    qsa('#setConn [data-conn]').forEach(function (b) { b.classList.toggle('active', b.dataset.conn === S.conn); });
    var allTables = getAllTableNames();
    if ($('deskChips')) $('deskChips').innerHTML = allTables.map(function (tName) { var locked = isTableLockedByOther(tName); return '<button type="button" class="chip' + (tName === S.desk ? ' active' : '') + '" data-desk="' + esc(tName) + '"' + (locked ? ' disabled' : '') + '>' + esc(tName) + (locked ? ' (Booked)' : '') + '</button>'; }).join('');
    var bn = boothNo(S.booth); $('isoBanner').textContent = S.lock ? T('locked') + ' ' + bn + ' • ' + T('isolate').split('(')[0] : T('isolate');
    var code = currentRoomCode(); $('roomCode').textContent = code || '—'; if ($('roomCodeInput') && document.activeElement !== $('roomCodeInput')) $('roomCodeInput').value = code || '';
    var connBtn = $('connectRoomBtn'); if (connBtn) { connBtn.textContent = S.roomConnected ? T('disconnect') : T('connect'); connBtn.className = S.roomConnected ? 'btn btn-danger' : 'btn btn-primary'; }
    var badge = $('roomConnStatusBadge'); if (badge) { badge.textContent = S.roomConnected ? (isOnline() ? 'Connected (' + S.desk + ')' : 'Offline Queue') : 'Disconnected'; badge.className = 'badge ' + (S.roomConnected && isOnline() ? 'badge-ok' : 'badge-warn'); }
    var activeTables = getActiveConnectedTables(); if ($('devices')) $('devices').textContent = activeTables.length ? activeTables.join(', ') : 'None';
    if ($('roomLiveStatus')) $('roomLiveStatus').textContent = S.roomConnected ? ('Connected to ' + (code || '—') + ' · Desk: ' + S.desk) : ('Disconnected · Desk: ' + S.desk);
    var tb = countByTables(scoped()); $('queueCount').textContent = S.queue.length + ' pending'; $('lastSync').textContent = S.lastSync ? timeS(S.lastSync) : '—';
    if ($('syncDeskStats')) $('syncDeskStats').textContent = S.desk + ' — ' + tb.tables.map(function (tName) { return tName + ': ' + (tb.counts[tName] || 0); }).join(' | ');
  }
  function renderAdmin() {
    var total = S.voters.filter(function (v) { return v.status !== 'Deleted'; }).length, voted = S.voters.filter(function (v) { return v.status === 'Voted'; }).length;
    $('admTotal').textContent = num(total); $('admVoted').textContent = num(voted); $('admReqCount').textContent = num(S.requests.length);
    $('admSheetUrl').value = S.sheetUrl || ''; $('admDataMeta').textContent = num(total) + ' ' + T('voterRecords') + ' · ' + T('lastSync') + ': ' + (S.lastSync ? timeS(S.lastSync) : '—');
    $('admCand').value = S.slip.cand || ''; $('admPost').value = S.slip.post || ''; $('admFooter').value = S.slip.footer || '';
    if ($('setShowCand')) $('setShowCand').checked = !!S.slip.showCand;
    if ($('setHelpline')) { $('setHelpline').value = S.slip.helpline || ''; $('callHelpline').href = S.slip.helpline ? 'tel:' + S.slip.helpline.replace(/[^\d+]/g, '') : '#'; }
    var listEl = $('admReqList');
    listEl.innerHTML = !S.requests.length ? '<p class="muted">' + esc(T('adminNoReq')) + '</p>' : S.requests.map(function (r, idx) {
      var stClass = r.status === 'Approved' ? 'badge-ok' : 'badge-warn';
      return '<div class="req-item"><div class="req-head"><b>' + esc(r.name) + '</b><span class="badge ' + stClass + '">' + esc(r.status) + '</span></div><div class="vmeta">' + esc(r.mobile) + ' · ' + esc(r.email || '') + ' · Booth ' + esc(r.booth) + ' · Ward ' + esc(r.ward) + ' · ' + esc(r.desk) + '</div><div class="req-actions"><button type="button" class="btn btn-primary" data-req-act="Approved" data-req-idx="' + idx + '">' + esc(T('approve')) + '</button><button type="button" class="btn btn-warn" data-req-act="Rejected" data-req-idx="' + idx + '">' + esc(T('reject')) + '</button></div></div>';
    }).join('');
    var locksEl = $('admTableLocksList');
    if (locksEl) {
      var keys = Object.keys(remoteTablesMap || {});
      locksEl.innerHTML = !keys.length ? '<p class="muted">कोई सक्रिय टेबल लॉक नहीं है</p>' : keys.map(function (k) { var rec = remoteTablesMap[k]; if (!rec) return ''; return '<div class="row-card"><div><b>' + esc(rec.name || k) + '</b><div class="vmeta">' + esc(rec.agent || rec.lockedByClientId || '') + '</div></div><button type="button" class="btn btn-warn btn-small" data-unlock-key="' + esc(k) + '">Unlock</button></div>'; }).join('');
    }
  }

  /* ---------- Sync / Sheet ---------- */
  function syncNow() {
    if (!isOnline()) { toast(M('offlineQ')); return; }
    syncGlobalDataNow();
    var db = initBoothFirebase(), code = currentRoomCode();
    if (S.roomConnected && db && code) {
      var rk = safeRoomKey(code); publishPresence();
      if (S.queue.length) { S.queue.forEach(function (item) { pushVoteRecord(item); }); S.queue = []; }
      db.ref('rooms/' + rk + '/votes').once('value').then(function (snap) { if (snap.val()) applyRemoteVotesMap(snap.val()); S.lastSync = Date.now(); save(); toast(M('synced')); refresh(); }).catch(function () { S.lastSync = Date.now(); save(); toast(M('synced')); refresh(); });
      return;
    }
    S.queue = []; S.lastSync = Date.now(); save(); toast(M('synced')); refresh();
  }
  function exportTicks() { var b = boothNo(S.booth); var ticks = S.logs.map(function (l) { var v = byId(l.id); return v && boothNo(v.booth) === b ? [l.id, l.desk, l.ts] : null; }).filter(Boolean); return 'BOOTHMITRA:' + JSON.stringify({ b: b, d: S.desk, t: ticks }); }
  function importTicks(text) {
    var m = String(text).match(/BOOTHMITRA:(\{[\s\S]*\})/), added = 0, dup = 0; if (!m) { toast(M('loadErr')); return; }
    var o; try { o = JSON.parse(m[1]); } catch (e) { toast(M('loadErr')); return; }
    if (S.lock && String(o.b) !== boothNo(S.booth)) { toast(M('isoBlock')); return; }
    (o.t || []).forEach(function (t) { var v = byId(t[0]); if (!v) return; if (v.status === 'Voted') { dup++; return; } var dk = buildTableName(t[1] || o.d || 'A'); if (S.customTables.indexOf(dk) < 0) S.customTables.push(dk); v.status = 'Voted'; v.desk = dk; v.votedAt = t[2] || Date.now(); S.logs.push({ id: v.id, desk: v.desk, ts: v.votedAt, agent: '' }); pushVoteRecord({ id: v.id, status: 'Voted', desk: v.desk, ts: v.votedAt, b: boothNo(v.booth) }); added++; });
    save(); toast(M('imported') + ' +' + added + ' · ' + dup + ' dup'); refresh();
  }
  function loadFromSheetUrl(url) {
    var clean = String(url || '').trim(); if (!clean) { toast(T('bad')); return; }
    S.sheetUrl = clean; save();
    fetch(clean + (clean.indexOf('?') >= 0 ? '&' : '?') + '_cb=' + Date.now(), { cache: 'no-store' })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
      .then(function (csvText) { var rows = votersFromCSV(csvText); if (!rows.length) { toast(M('loadErr')); return; } setVoters(rows); S.lastSync = Date.now(); save(); toast(M('loaded') + ' ' + rows.length); refresh(); }).catch(function () { toast(M('loadErr')); });
  }

  /* ---------- Events ---------- */
  function bindEvents() {
    if ($('backBtn')) $('backBtn').addEventListener('click', function () { if (cur === 5) show(4); else if (cur === 2) show(1); else if (cur === 8) show(hasValidSession() ? 7 : 1); else show(4); });
    qsa('#bottomNav [data-go]').forEach(function (b) { b.addEventListener('click', function () { show(Number(b.dataset.go)); }); });
    qsa('#turnoutSubTabs [data-ttab]').forEach(function (b) { b.addEventListener('click', function () { turnoutTab = b.dataset.ttab; renderTurnout(); }); });
    qsa('#homeLangSwitch .lang-btn, #setLang [data-lang]').forEach(function (b) { b.addEventListener('click', function () { S.lang = b.dataset.lang; save(); applyI18n(); refresh(); }); });

    if ($('homeThemeBtn')) $('homeThemeBtn').addEventListener('click', openThemeModal);
    if ($('openThemeFromSettingsBtn')) $('openThemeFromSettingsBtn').addEventListener('click', openThemeModal);
    if ($('themeModalCloseTop')) $('themeModalCloseTop').addEventListener('click', closeThemeModal);
    if ($('themeModalDone')) $('themeModalDone').addEventListener('click', closeThemeModal);
    if ($('themeModal')) $('themeModal').addEventListener('click', function (e) { if (e.target === $('themeModal')) closeThemeModal(); });
    qsa('#modeRow [data-mode]').forEach(function (b) { b.addEventListener('click', function () { S.theme.mode = b.dataset.mode; save(); applyTheme(); }); });
    qsa('#familyRow [data-family]').forEach(function (b) { b.addEventListener('click', function () { S.theme.family = b.dataset.family; save(); applyTheme(); }); });

    if ($('loginForm')) $('loginForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var idVal = ($('loginId').value || '').trim(), passVal = ($('loginPassword').value || '');
      var okMob = /^\d{10}$/.test(idVal), okEm = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(idVal);
      if ((!okMob && !okEm) || !passVal) { toast(M('loginErr')); return; }
      var runLogin = function () {
        var req = findAgentRequest(idVal);
        if (!req) { toast(M('notRegisteredErr')); return; }
        if (req.status !== 'Approved') { toast(M('notApprovedErr')); return; }
        if (!req.passHash || !req.passSalt) { toast(M('badPassErr')); return; }
        hashPassword(passVal, req.passSalt).then(function (computed) {
          if (computed !== req.passHash) { toast(M('badPassErr')); return; }
          S.session = { mode: 'agent', contact: idVal, at: Date.now() }; S.agent = req.name || idVal;
          if (req.booth) S.booth = req.booth; if (req.ward) S.ward = String(req.ward);
          if (req.desk) { var dk = buildTableName(req.desk); if (S.customTables.indexOf(dk) < 0) S.customTables.push(dk); S.desk = dk; }
          save(); show(3);
        });
      };
      if (isOnline()) syncGlobalDataNow().then(runLogin); else runLogin();
    });

    if ($('forgotPassBtn')) $('forgotPassBtn').addEventListener('click', function () {
      var idVal = ($('loginId').value || '').trim();
      var runForgot = function () {
        var req = findAgentRequest(idVal);
        if (!req || !req.email) { toast(M('notRegisteredErr')); return; }
        if (req.status !== 'Approved') { toast(M('notApprovedErr')); return; }
        openOtpModal({ mode: 'forgot', title: 'पासवर्ड रीसेट (OTP सत्यापन)', toEmail: req.email, payload: { contact: idVal, reqId: req.id } });
      };
      if (isOnline()) syncGlobalDataNow().then(runForgot); else runForgot();
    });

    if ($('goReg')) $('goReg').addEventListener('click', function (e) { e.preventDefault(); lastSubmittedReg = null; show(2); });
    if ($('openAdminLoginBtn')) $('openAdminLoginBtn').addEventListener('click', promptAdminAccess);
    if ($('openAdminSettingsBtn')) $('openAdminSettingsBtn').addEventListener('click', promptAdminAccess);

    if ($('regForm')) $('regForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = ($('regName').value || '').trim(), mob = ($('regMobile').value || '').trim(), em = ($('regEmail').value || '').trim();
      var pass = ($('regPassword').value || ''), conf = ($('regConfirmPassword').value || '');
      var ref = ($('regRef').value || '').trim(), cand = ($('regCand').value || '').trim(), post = ($('regPost').value || '').trim();
      var booth = ($('regBooth').value || '').trim(), ward = ($('regWard').value || '').trim();
      var desk = buildTableName(($('regDeskName').value || 'A').trim());
      if (!name || !/^\d{10}$/.test(mob) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) || pass.length < 6 || !ref || !cand || !post || !booth || !ward) { toast(M('regErr')); return; }
      if (pass !== conf) { toast(M('passMismatch')); return; }

      var proceedCheck = function () {
        var dup = findDuplicateRegistration(mob, em);
        if (dup) {
          showDuplicateRegistrationBanner(dup);
          toast('यह ' + dup.matchedBy + ' पहले से रजिस्टर्ड है (' + (dup.request.status || 'Pending') + ')');
          return;
        }
        if ($('regDuplicateBanner')) $('regDuplicateBanner').classList.add('hidden');
        var salt = randomSalt();
        hashPassword(pass, salt).then(function (passHash) {
          openOtpModal({
            mode: 'register', title: 'रजिस्ट्रेशन OTP सत्यापन', toEmail: em,
            payload: { id: 'REQ-' + Date.now(), date: new Date().toISOString().slice(0, 10), name: name, mobile: mob, email: em, passSalt: salt, passHash: passHash, ref: ref, cand: cand, post: post, booth: booth, ward: ward, desk: desk, status: 'Pending' }
          });
        });
      };
      if (isOnline()) syncGlobalDataNow().then(proceedCheck); else proceedCheck();
    });

    if ($('otpModalClose')) $('otpModalClose').addEventListener('click', closeOtpModal);
    if ($('otpResendBtn')) $('otpResendBtn').addEventListener('click', triggerSendOtpForFlow);
    if ($('otpSubmitBtn')) $('otpSubmitBtn').addEventListener('click', function () {
      if (!otpFlow) return;
      var entered = String($('otpModalInput').value || '').trim();
      if (!otpFlow.code || Date.now() > otpFlow.expiresAt) { toast(M('otpExpired')); $('otpModalStatus').textContent = M('otpExpired'); return; }
      if (otpFlow.attempts >= MAX_OTP_ATTEMPTS) { toast(M('otpLocked')); $('otpModalStatus').textContent = M('otpLocked'); return; }
      if (entered !== otpFlow.code) { otpFlow.attempts++; toast(M('otpInvalid')); $('otpModalStatus').textContent = M('otpInvalid') + ' (' + otpFlow.attempts + '/' + MAX_OTP_ATTEMPTS + ')'; return; }

      if (otpFlow.mode === 'register') {
        var newReq = otpFlow.payload;
        var dup = findDuplicateRegistration(newReq.mobile, newReq.email);
        closeOtpModal();
        if (dup) {
          showDuplicateRegistrationBanner(dup);
          toast('यह अनुरोध पहले से मौजूद है (' + (dup.request.status || 'Pending') + ')');
          return;
        }
        S.requests.push(newReq);
        if (S.customTables.indexOf(newReq.desk) < 0) S.customTables.push(newReq.desk);
        S.desk = newReq.desk; S.agent = newReq.name;
        save(); pushAgentRequestsToFirebase();
        renderRegistrationSubmittedView(newReq);
        toast(M('regOk'));
      } else if (otpFlow.mode === 'forgot') {
        var np = ($('otpNewPass').value || ''), cp = ($('otpConfirmPass').value || '');
        if (np.length < 6) { toast(M('regErr')); return; }
        if (np !== cp) { toast(M('passMismatch')); return; }
        var target = findAgentRequest(otpFlow.payload.contact); if (!target) { toast(M('notRegisteredErr')); return; }
        var newSalt = randomSalt();
        hashPassword(np, newSalt).then(function (newHash) { target.passSalt = newSalt; target.passHash = newHash; save(); pushAgentRequestsToFirebase(); closeOtpModal(); toast(M('resetDone')); });
      } else if (otpFlow.mode === 'adminPin') {
        var pinData = otpFlow.payload || {};
        S.adminPinSalt = pinData.pinSalt;
        S.adminPinHash = pinData.pinHash;
        delete S.adminPin;
        if ($('admNewPin')) $('admNewPin').value = '';
        save();
        pushAdminPinToFirebase(S.adminPinSalt, S.adminPinHash, S.adminEmail);
        closeOtpModal();
        renderAdmin();
        toast(M('adminPinSaved'));
      }
    });

    if ($('boothSelect')) $('boothSelect').addEventListener('change', function () { S.booth = this.value; S.ward = ''; ensureSingleWard(); syncDraftFromActive(); save(); if (S.roomConnected) { listeningRoomCode = ''; bindRoomListener(); } renderBooth(); });
    if ($('wardChips')) $('wardChips').addEventListener('click', function (e) { var btn = e.target.closest('[data-ward]'); if (!btn) return; S.ward = String(btn.dataset.ward); syncDraftFromActive(); save(); renderBooth(); });
    if ($('quickWardBar')) $('quickWardBar').addEventListener('click', function (e) { var btn = e.target.closest('[data-qw]'); if (!btn) return; S.ward = String(btn.dataset.qw); syncDraftFromActive(); save(); $('barTitle').textContent = barTitle(); renderSearch(); });
    if ($('openSearchBtn')) $('openSearchBtn').addEventListener('click', function () { show(4); });
    if ($('searchInput')) $('searchInput').addEventListener('input', function () { ui.query = this.value || ''; renderSearch(); });
    if ($('filterToggleBtn')) $('filterToggleBtn').addEventListener('click', function (e) { e.stopPropagation(); ui.panelOpen = !ui.panelOpen; if (ui.panelOpen) syncDraftFromActive(); renderFilterPanel(); });
    if ($('searchFilterPanel')) $('searchFilterPanel').addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', function () { if (ui.panelOpen) { ui.panelOpen = false; renderFilterPanel(); } });
    if ($('clearFiltersBtn')) $('clearFiltersBtn').addEventListener('click', function () { ui.draftStatus = 'all'; ui.draftAge = 'all'; ui.draftGender = 'all'; renderFilterPanel(); });
    if ($('applyFiltersBtn')) $('applyFiltersBtn').addEventListener('click', function () { if (ui.draftWard !== '') { S.ward = String(ui.draftWard); save(); } ui.status = ui.draftStatus; ui.age = ui.draftAge; ui.gender = ui.draftGender; ui.panelOpen = false; $('barTitle').textContent = barTitle(); renderSearch(); });
    if ($('statusChips')) $('statusChips').addEventListener('click', function (e) { var btn = e.target.closest('[data-st]'); if (!btn) return; ui.draftStatus = btn.dataset.st; renderFilterPanel(); });
    if ($('wardFilterChips')) $('wardFilterChips').addEventListener('click', function (e) { var btn = e.target.closest('[data-wf]'); if (!btn) return; ui.draftWard = String(btn.dataset.wf); renderFilterPanel(); });
    if ($('ageFilterChips')) $('ageFilterChips').addEventListener('click', function (e) { var btn = e.target.closest('[data-af]'); if (!btn) return; ui.draftAge = btn.dataset.af; renderFilterPanel(); });
    if ($('genderFilterChips')) $('genderFilterChips').addEventListener('click', function (e) { var btn = e.target.closest('[data-gf]'); if (!btn) return; ui.draftGender = btn.dataset.gf; renderFilterPanel(); });
    if ($('voterList')) $('voterList').addEventListener('click', function (e) { var mk = e.target.closest('[data-mark]'); if (mk) { e.stopPropagation(); mark(mk.dataset.mark); return; } var card = e.target.closest('[data-open]'); if (card) { ui.voterId = card.dataset.open; show(5); } });
    if ($('vdMark')) $('vdMark').addEventListener('click', function () { if (ui.voterId) mark(ui.voterId); });
    if ($('vdUndo')) $('vdUndo').addEventListener('click', function () { if (ui.voterId) undo(ui.voterId); });
    qsa('[data-share]').forEach(function (b) { b.addEventListener('click', function () { shareCurrent(b.dataset.share); }); });
    if ($('syncTurnoutBtn')) $('syncTurnoutBtn').addEventListener('click', syncNow);
    if ($('syncNowBtn')) $('syncNowBtn').addEventListener('click', syncNow);
    if ($('recentList')) $('recentList').addEventListener('click', function (e) { var ub = e.target.closest('[data-undo]'); if (!ub) return; undo(ub.dataset.undo); });

    if ($('setLarge')) $('setLarge').addEventListener('change', function () { S.large = this.checked; save(); applyTheme(); });
    if ($('setShowCand')) $('setShowCand').addEventListener('change', function () { S.slip.showCand = this.checked; save(); });
    if ($('setHelpline')) $('setHelpline').addEventListener('input', function () { S.slip.helpline = this.value; save(); $('callHelpline').href = S.slip.helpline ? 'tel:' + S.slip.helpline.replace(/[^\d+]/g, '') : '#'; });
    qsa('#setConn [data-conn]').forEach(function (b) { b.addEventListener('click', function () { S.conn = b.dataset.conn; save(); renderSettings(); }); });
    if ($('showRoomBtn')) $('showRoomBtn').addEventListener('click', function () { var code = generateRoomCode(); connectToRoomCode(code, true); S.lastSync = Date.now(); save(); renderSettings(); toast(M('newRoomMsg') + ' ' + code); });
    if ($('connectRoomBtn')) $('connectRoomBtn').addEventListener('click', function () { if (S.roomConnected) { disconnectRoom(false); return; } var code = connectToRoomCode(($('roomCodeInput') && $('roomCodeInput').value) || currentRoomCode(), true); if (!code) { toast(M('enterRoomErr')); return; } syncNow(); renderSettings(); toast(M('connInfo') + ' ' + code + ' (' + S.desk + ')'); });
    if ($('setLock')) $('setLock').addEventListener('change', function () { S.lock = this.checked; save(); renderSettings(); });
    if ($('setOffline')) $('setOffline').addEventListener('change', function () { S.forceOffline = this.checked; save(); setBadge(); renderSettings(); if (!S.forceOffline) { bindGlobalFirebaseSync(); if (S.roomConnected) bindRoomListener(); if (S.queue.length) syncNow(); } });
    if ($('setUndo')) $('setUndo').addEventListener('change', function () { S.undoOn = this.checked; save(); });
    if ($('exportWaBtn')) $('exportWaBtn').addEventListener('click', function () { openModal({ title: T('exportWa'), text: exportTicks(), readonly: true, ok: null }); });
    if ($('importWaBtn')) $('importWaBtn').addEventListener('click', function () { openModal({ title: T('importWa'), body: '<p>' + esc(T('importWa')) + '</p>', text: '', readonly: false, ok: T('connect'), onOk: function (val) { importTicks(val); } }); });

    if ($('admReloadSheetBtn')) $('admReloadSheetBtn').addEventListener('click', function () { loadFromSheetUrl($('admSheetUrl').value); });
    if ($('admExportCsvBtn')) $('admExportCsvBtn').addEventListener('click', exportVotersCSV);
    if ($('csvInput')) $('csvInput').addEventListener('change', function () { var file = this.files && this.files[0]; if (!file) return; var reader = new FileReader(); reader.onload = function () { var rows = votersFromCSV(reader.result); if (!rows.length) { toast(M('loadErr')); return; } setVoters(rows); toast(M('loaded') + ' ' + rows.length); refresh(); }; reader.readAsText(file, 'UTF-8'); this.value = ''; });
    if ($('admReqList')) $('admReqList').addEventListener('click', function (e) { var btn = e.target.closest('[data-req-act]'); if (!btn) return; var idx = Number(btn.dataset.reqIdx); if (S.requests[idx]) { S.requests[idx].status = btn.dataset.reqAct; save(); pushAgentRequestsToFirebase(); renderAdmin(); toast(M('saved')); } });
    if ($('admTableLocksList')) $('admTableLocksList').addEventListener('click', function (e) { var btn = e.target.closest('[data-unlock-key]'); if (!btn) return; var db = initBoothFirebase(), code = currentRoomCode(); if (db && code && isOnline()) db.ref('rooms/' + safeRoomKey(code) + '/tables/' + btn.dataset.unlockKey).remove().catch(function () {}); toast('Unlocked'); });
    if ($('admSaveSlipBtn')) $('admSaveSlipBtn').addEventListener('click', function () { S.slip.cand = ($('admCand').value || '').trim(); S.slip.post = ($('admPost').value || '').trim(); S.slip.footer = ($('admFooter').value || '').trim(); save(); toast(M('saved')); });
    if ($('admSavePinBtn')) $('admSavePinBtn').addEventListener('click', function () {
      var p = ($('admNewPin').value || '').trim(); if (p.length < 4) { toast(M('adminPinFormat')); return; }
      if (!isOnline()) { toast(M('offlineQ')); return; }
      var salt = randomSalt();
      hashPassword(p, salt).then(function (pinHash) {
        openOtpModal({
          mode: 'adminPin',
          title: 'Admin PIN OTP सत्यापन',
          toEmail: S.adminEmail || EMAILJS_CONFIG.defaultAdminEmail,
          payload: { pinSalt: salt, pinHash: pinHash }
        });
      });
    });
    if ($('admOpenSearchBtn')) $('admOpenSearchBtn').addEventListener('click', function () { S.session = { mode: 'admin', at: Date.now() }; save(); show(4); });
    if ($('admResetBtn')) $('admResetBtn').addEventListener('click', function () { $('resetBtn').click(); });

    if ($('logoutBtn')) $('logoutBtn').addEventListener('click', function () { disconnectRoom(true); S.session = null; save(); show(1); });
    if ($('resetBtn')) $('resetBtn').addEventListener('click', function () { openModal({ title: T('reset'), body: '<p>' + esc(M('confirmReset')) + '</p>', ok: T('reset'), onOk: function () { disconnectRoom(true); localStorage.removeItem(KEY); S = defaults(); lastSubmittedReg = null; ensureAdminPinInitialized().then(function () { save(); applyTheme(); applyI18n(); show(1); }); } }); });
    if ($('modalClose')) $('modalClose').addEventListener('click', closeModal);
    if ($('modalOk')) $('modalOk').addEventListener('click', function () { var fn = modalOk, val = $('modalText').value; closeModal(); if (fn) fn(val); });
    window.addEventListener('online', setBadge);
    window.addEventListener('offline', setBadge);
    window.addEventListener('beforeunload', function () { if (S.roomConnected) disconnectRoom(true); });
  }

  function promptAdminAccess() {
    syncGlobalDataNow();
    openModal({
      title: T('adminTitle'), body: '<p>' + esc(T('adminPinPrompt')) + '</p>', text: '', readonly: false, ok: T('login'),
      onOk: function (val) {
        verifyAdminSecret(val).then(function (ok) {
          if (ok) { S.session = { mode: 'admin', at: Date.now() }; save(); show(8); }
          else toast(M('adminBadPin'));
        });
      }
    });
  }

  /* ---------- Init ---------- */
  load(); applyTheme(); applyI18n(); bindEvents(); initBoothFirebase(); initEmailJsClient();
  ensureAdminPinInitialized();
  if (isOnline()) { bindGlobalFirebaseSync(); syncGlobalDataNow(); if (S.roomConnected) bindRoomListener(); }
  show(0);
  if (!S.voters.length && S.sheetUrl && isOnline()) loadFromSheetUrl(S.sheetUrl);
  setTimeout(function () {
    if (S.session && S.session.mode === 'admin') show(4);
    else if (hasValidSession()) show(3);
    else { S.session = null; save(); show(1); }
  }, 900);
})();
