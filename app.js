/* Booth Mitra — app logic. Pure vanilla JS, no build step. Data lives in localStorage + Firebase Realtime DB. */
(function () {
  'use strict';

  /* ---------- Firebase Realtime Sync Config ---------- */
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

  /* ---------- EmailJS OTP Config ---------- */
  var EMAILJS_CONFIG = {
    serviceId: 'service_cqc40wo',
    templateId: 'template_4evf0ck',
    publicKey: 'LoRmuWgk_6_rSWYdm',
    defaultAdminEmail: 'bharatmeena100100@gmail.com',
    logoUrl: 'https://YOUR-USERNAME.github.io/booth-mitra/logo.png'
  };

  var boothDb = null;
  var activeRoomRef = null;
  var activeDevicesRef = null;
  var adminPinRef = null;
  var agentRequestsRef = null;
  var listeningRoomCode = '';
  var applyingRemote = false;
  var syncingGlobal = false;
  var heartbeatTimer = null;
  var remoteDevicesMap = {};
  var CLIENT_ID = 'DEV-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  var pendingOtpState = null;

  var forgotOtpState = null;
  var otpExpiryTimer = null;

  var KEY = 'boothMitra.v1';
  var UNDO_MS = 5 * 60 * 1000;
  var PRESENCE_TTL_MS = 45 * 1000;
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

  var I18N = {
    appName: ['बूथ मित्र', 'Booth Mitra'],
    tagline: ['चुनाव बूथ प्रबंधन प्रणाली', 'Election Booth Management System'],
    splashCheck: ['लोकल डेटाबेस व लॉगिन जाँच रहे हैं…', 'Checking local database & session…'],
    agentLogin: ['एजेंट लॉगिन', 'Agent Login'],
    loginIdLabel: ['मोबाइल नंबर (10 अंक) या ईमेल आईडी', 'Mobile (10 digits) or Email ID'],
    passwordLabel: ['पासवर्ड', 'Password'],
    forgotPassword: ['पासवर्ड भूल गए? OTP से रीसेट करें', 'Forgot password? Reset via OTP'],
    regPassLabel: ['पासवर्ड (कम से कम 6)', 'Password (min 6)'],
    regConfirmLabel: ['पासवर्ड कन्फ़र्म करें', 'Confirm password'],
    deskLabel: ['डेस्क / टेबल (Table के आगे नाम लिखें)', 'Desk / Table (name after Table)'],
    sendOtpRegister: ['रजिस्ट्रेशन सबमिट करें', 'Submit Registration'],
    mobile: ['मोबाइल नंबर (+91)', 'Mobile number (+91)'],
    mobilePh: ['10 अंकों का नंबर', '10-digit number'],
    or: ['या', 'or'],
    email: ['ईमेल आईडी', 'Email ID'],
    login: ['लॉगिन करें', 'Login'],
    demo: ['रजिस्ट्रेशन आवश्यक', 'Registration Required'],
    chooseTheme: ['थीम व रंग शैली', 'Theme & Colour Style'],
    themeModeLabel: ['थीम मोड', 'Theme Mode'],
    colorFamily: ['रंग शैली', 'Colour Style'],
    dark: ['डार्क', 'Dark'],
    light: ['लाइट', 'Light'],
    auto: ['सिस्टम', 'Auto'],
    done: ['हो गया', 'Done'],
    openThemeBtn: ['🎨 थीम व रंग शैली बदलें', '🎨 Change Theme & Colours'],
    newAgent: ['नया एजेंट रजिस्ट्रेशन? फॉर्म भरें', 'New agent? Register (New Request)'],
    adminLoginBtn: ['🔐 एडमिन पैनल (Admin Section)', '🔐 Admin Panel'],
    adminTitle: ['एडमिन पैनल', 'Admin Panel'],
    adminReqCount: ['एजेंट रिक्वेस्ट', 'Agent Requests'],
    adminSheetTitle: ['1. वोटर डेटा सोर्स व Google Sheet सिंक', '1. Voter Data Source & Google Sheet Sync'],
    adminReloadBtn: ['ताज़ा डेटा लोड करें', 'Load Fresh Data'],
    adminReqTitle: ['2. एजेंट अप्रूवल रिक्वेस्ट', '2. Agent Approval Requests'],
    adminNoReq: ['अभी कोई एजेंट रिक्वेस्ट नहीं है', 'No agent requests yet'],
    approve: ['स्वीकृत करें', 'Approve'],
    reject: ['अस्वीकार', 'Reject'],
    approved: ['Approved', 'Approved'],
    rejected: ['Rejected', 'Rejected'],
    adminSlipTitle: ['3. उम्मीदवार व पर्ची नियंत्रण', '3. Candidate & Slip Controls'],
    adminSaveSlip: ['पर्ची सेटिंग सेव करें', 'Save Slip Settings'],
    adminSecTitle: ['4. एडमिन कोड / पासवर्ड व सुरक्षा', '4. Admin Code / Password & Security'],
    adminNewPinLabel: ['नया एडमिन कोड / पासवर्ड', 'New Admin Code / Password'],
    adminSavePin: ['OTP भेजें व पासवर्ड बदलें', 'Send OTP & Update Password'],
    adminPinPrompt: ['अपना एडमिन कोड / पासवर्ड दर्ज करें', 'Enter your Admin Code / Password'],
    newAgentTitle: ['नया एजेंट', 'New Agent'],
    allRequired: ['सभी फील्ड अनिवार्य हैं', 'All fields are required'],
    fullName: ['पूरा नाम', 'Full name'],
    namePh: ['केवल अक्षर', 'Letters only'],
    mobileShort: ['मोबाइल नंबर', 'Mobile number'],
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
    submitReq: ['रिक्वेस्ट सबमिट करें', 'Submit request'],
    approvalStatus: ['अप्रूवल स्टेटस', 'Approval status'],
    boothSelectTitle: ['बूथ चयन', 'Select Booth'],
    boothWardPick: ['बूथ और वार्ड चुनें', 'Choose booth & ward'],
    boothNameNo: ['बूथ नाम / नंबर', 'Booth name / no.'],
    allWards: ['सभी वार्ड', 'All wards'],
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
    forceOffline: ['ऑफ़लाइन मोड', 'Offline mode'],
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
    loginErr: ['सही 10 अंकों का मोबाइल या ईमेल डालें', 'Enter a valid 10-digit mobile or email'],
    badPassErr: ['गलत पासवर्ड! सही पासवर्ड डालें या OTP से रीसेट करें', 'Wrong password! Try again or reset via OTP'],
    notRegisteredErr: ['यह ID रजिस्टर्ड नहीं है — पहले नया एजेंट रजिस्ट्रेशन भरें', 'ID not registered — submit New Agent registration first'],
    notApprovedErr: ['आपकी ID अभी Approved नहीं है — एडमिन स्वीकृति की प्रतीक्षा करें', 'Your ID is not Approved yet — wait for Admin approval'],
    marked: ['वोट मार्क हो गया', 'Marked as voted'],
    undone: ['वोट Undo किया गया', 'Vote undone'],
    regOk: ['रिक्वेस्ट सबमिट व सिंक हो गई — एडमिन अप्रूवल के बाद लॉगिन करें', 'Request submitted & synced — login after Admin approval'],
    regErr: ['सभी फील्ड सही भरें (नाम, मोबाइल, ईमेल, पासवर्ड…)', 'Fill all fields correctly (name, mobile, email, password…)'],
    passMismatch: ['दोनों पासवर्ड एक जैसे होने चाहिए (कम से कम 6 अक्षर)', 'Both passwords must match (min 6 characters)'],
    passUpdated: ['पासवर्ड सफलतापूर्वक बदल गया! अब नए पासवर्ड से लॉगिन करें', 'Password updated! Login with your new password'],
    synced: ['सिंक पूरा', 'Sync complete'],
    offlineQ: ['ऑफलाइन — टिक कतार में सेव हैं', 'Offline — ticks queued locally'],
    btNo: ['इस ब्राउज़र में Bluetooth उपलब्ध नहीं (Chrome Android चाहिए)', 'Bluetooth not available in this browser (needs Chrome on Android)'],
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
    confirmReset: ['सारा लोकल डेटा मिट जाएगा। जारी रखें?', 'All local data will be erased. Continue?'],
    copied: ['कॉपी हुआ', 'Copied'],
    adminBadPin: ['गलत एडमिन कोड / पासवर्ड', 'Incorrect Admin Code / Password'],
    adminPinSaved: ['नया एडमिन कोड / पासवर्ड सेव व सिंक हो गया', 'New Admin Code / Password saved & synced'],
    adminCodeGen: ['नया एडमिन कोड जनरेट हुआ:', 'New Admin Code generated:'],
    adminPinFormat: ['कम से कम 4 अक्षर/अंक का कोड या पासवर्ड डालें', 'Enter a code or password of at least 4 characters'],
    otpSent: ['वेरिफ़िकेशन कोड (OTP) ईमेल पर भेज दिया गया है', 'Verification code (OTP) sent to email'],
    otpErr: ['OTP भेजने में समस्या आई — इंटरनेट या EmailJS जांचें', 'Failed to send OTP — check internet or EmailJS'],
    otpInvalid: ['सही 6-अंकों का OTP डालें', 'Enter the valid 6-digit OTP'],
    otpExpired: ['OTP समाप्त हो गया — कृपया नया OTP भेजें', 'OTP expired — please send a new OTP'],
    saved: ['सेटिंग सेव हो गई', 'Settings saved']
  };

  function createInitialAdminSecret() { return 'ADMIN2026'; }
  function createGeneratedAdminCode() { return 'ADM-' + String(1000 + Math.floor(Math.random() * 9000)); }
  function defaults() {
    return {
      theme: { family: 'sky', mode: 'light' },
      lang: 'hi',
      large: false,
      session: null,
      adminPin: createInitialAdminSecret(),
      adminEmail: EMAILJS_CONFIG.defaultAdminEmail,
      logoUrl: EMAILJS_CONFIG.logoUrl,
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
      slip: {
        cand: '',
        post: '',
        footer: 'कृपया अपना कीमती वोट अवश्य दें।',
        showCand: true,
        helpline: ''
      }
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
        if (!String(S.adminPin || '').trim()) S.adminPin = createInitialAdminSecret();
        if (!String(S.adminEmail || '').trim()) S.adminEmail = EMAILJS_CONFIG.defaultAdminEmail;
        if (!String(S.logoUrl || '').trim()) S.logoUrl = EMAILJS_CONFIG.logoUrl;
        ['voters', 'logs', 'queue', 'requests'].forEach(function (k) { if (!Array.isArray(S[k])) S[k] = []; });
        if (!Array.isArray(S.customTables) || !S.customTables.length) S.customTables = ['Table A', 'Table B', 'Table C'];
        if (!String(S.desk || '').trim()) S.desk = S.customTables[0] || 'Table A';
        if (S.customTables.indexOf(S.desk) < 0) S.customTables.push(S.desk);
        if (!S.rooms || typeof S.rooms !== 'object') S.rooms = {};
      }
    } catch (e) { S = defaults(); }
  }

  var cur = 0;
  var turnoutTab = 'summary';
  var ui = { query: '', voterId: null, panelOpen: false, status: 'all', age: 'all', gender: 'all', draftWard: '', draftStatus: 'all', draftAge: 'all', draftGender: 'all' };

  var T = function (k) { var p = I18N[k] || MSG[k]; return !p ? k : (S.lang === 'en' ? p[1] : p[0]); };
  var M = function (k) { var p = MSG[k]; return !p ? k : (S.lang === 'en' ? p[1] : p[0]); };

  function findAgentRequest(contact) {
    var c = String(contact || '').trim().toLowerCase();
    for (var i = S.requests.length - 1; i >= 0; i--) {
      var r = S.requests[i];
      if (String(r.mobile || '').trim().toLowerCase() === c || String(r.email || '').trim().toLowerCase() === c) return r;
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

  function initBoothFirebase() {
    try {
      if (!window.firebase) return null;
      if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
      if (!boothDb && firebase.database) boothDb = firebase.database();
      return boothDb;
    } catch (e) { return null; }
  }
  function pushAdminPinToFirebase(pinValue, emailValue) {
    if (!isOnline()) return;
    var db = initBoothFirebase(); if (!db) return;
    db.ref('boothMitraGlobal/admin').set({
      pin: String(pinValue || '').trim(),
      email: String(emailValue || S.adminEmail || EMAILJS_CONFIG.defaultAdminEmail).trim(),
      updatedAt: Date.now(),
      updatedBy: CLIENT_ID
    }).catch(function () {});
  }
  function pushAgentRequestsToFirebase() {
    if (!isOnline()) return;
    var db = initBoothFirebase(); if (!db) return;
    db.ref('boothMitraGlobal/agentRequests').set(S.requests || []).catch(function () {});
  }
  function bindGlobalFirebaseSync() {
    if (!isOnline()) return;
    var db = initBoothFirebase(); if (!db) return;
    if (!adminPinRef) {
      adminPinRef = db.ref('boothMitraGlobal/admin');
      adminPinRef.on('value', function (snap) {
        var val = snap.val(); if (!val || typeof val !== 'object') return;
        var changed = false;
        if (val.pin && String(val.pin).trim() && String(val.pin).trim() !== String(S.adminPin || '').trim()) { S.adminPin = String(val.pin).trim(); changed = true; }
        if (val.email && String(val.email).trim() && String(val.email).trim() !== String(S.adminEmail || '').trim()) { S.adminEmail = String(val.email).trim(); changed = true; }
        if (changed) { save(); if (cur === 8) renderAdmin(); }
      });
    }
    if (!agentRequestsRef) {
      agentRequestsRef = db.ref('boothMitraGlobal/agentRequests');
      agentRequestsRef.on('value', function (snap) {
        var val = snap.val(); if (!val) return;
        var arr = Array.isArray(val) ? val.filter(Boolean) : Object.keys(val).map(function (k) { return val[k]; }).filter(Boolean);
        if (JSON.stringify(arr) !== JSON.stringify(S.requests || []) && arr.length) {
          syncingGlobal = true;
          try { S.requests = arr; save(); if (cur === 8) renderAdmin(); } finally { syncingGlobal = false; }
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
        var val = snap.val();
        if (val && val.pin && String(val.pin).trim()) S.adminPin = String(val.pin).trim();
        if (val && val.email && String(val.email).trim()) S.adminEmail = String(val.email).trim();
      }).catch(function () {}),
      db.ref('boothMitraGlobal/agentRequests').once('value').then(function (snap) {
        var val = snap.val(); if (!val) return;
        var arr = Array.isArray(val) ? val.filter(Boolean) : Object.keys(val).map(function (k) { return val[k]; }).filter(Boolean);
        if (arr.length) S.requests = arr;
        else if (S.requests && S.requests.length) pushAgentRequestsToFirebase();
      }).catch(function () {})
    ]).then(function () { save(); if (cur === 8) renderAdmin(); });
  }

  function initEmailJsClient() {
    try {
      if (window.emailjs && typeof window.emailjs.init === 'function') {
        window.emailjs.init(EMAILJS_CONFIG.publicKey);
        return true;
      }
      return false;
    } catch (e) { return false; }
  }
  function formatEmailJsError(err) {
    if (!err) return 'Unknown error';
    var parts = [];
    if (err.status) parts.push('HTTP ' + err.status);
    if (err.text) parts.push(String(err.text));
    else if (err.message) parts.push(String(err.message));
    return parts.length ? parts.join(' — ') : String(err);
  }
  function getLogoUrl() {
    var u = String((S && S.logoUrl) || EMAILJS_CONFIG.logoUrl || '').trim();
    return /^https?:\/\//i.test(u) ? u : '';
  }
  function sendAdminPasswordOtp(newPinValue, targetEmail) {
    var toMail = String(targetEmail || S.adminEmail || EMAILJS_CONFIG.defaultAdminEmail).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toMail)) toMail = EMAILJS_CONFIG.defaultAdminEmail;
    var otpCode = String(Math.floor(100000 + Math.random() * 900000));
    var recipientName = (S.agent && String(S.agent).trim()) || 'एडमिन';
    var logoUrl = getLogoUrl();
    initEmailJsClient();
    if (!window.emailjs || typeof window.emailjs.send !== 'function') {
      return Promise.reject(new Error('EmailJS SDK not loaded (check index.html)'));
    }
    return window.emailjs.send(
      EMAILJS_CONFIG.serviceId,
      EMAILJS_CONFIG.templateId,
      {
        to_email: toMail,
        email: toMail,
        recipient_name: recipientName,
        otp_code: otpCode,
        validity_minutes: '10',
        purpose: 'Admin PIN Update',
        app_name: 'Booth Mitra',
        logo_url: logoUrl
      },
      EMAILJS_CONFIG.publicKey
    ).then(function () {
      pendingOtpState = { code: otpCode, newPin: newPinValue, toEmail: toMail, expiresAt: Date.now() + 10 * 60 * 1000 };
      return { code: otpCode, toEmail: toMail };
    });
  }

  function setLoginError(msg) {
    var el = $('loginError'); if (!el) return;
    if (!msg) { el.textContent = ''; el.classList.add('hidden'); return; }
    el.textContent = msg; el.classList.remove('hidden');
  }
  function stopOtpTimers() {
    if (otpExpiryTimer) { clearInterval(otpExpiryTimer); otpExpiryTimer = null; }
  }
  function closeOtpModal() {
    stopOtpTimers();
    if ($('otpModal')) $('otpModal').classList.add('hidden');
    if ($('otpModalInput')) $('otpModalInput').value = '';
    if ($('otpNewPass')) $('otpNewPass').value = '';
    if ($('otpConfirmPass')) $('otpConfirmPass').value = '';
    if ($('otpResetPassFields')) $('otpResetPassFields').classList.add('hidden');
  }
  function updateOtpBadges() {
    if (!forgotOtpState) return;
    var leftSec = Math.max(0, Math.floor((forgotOtpState.expiresAt - Date.now()) / 1000));
    var mm = String(Math.floor(leftSec / 60)).padStart(2, '0');
    var ss = String(leftSec % 60).padStart(2, '0');
    if ($('otpValidityBadge')) $('otpValidityBadge').textContent = 'वैध: ' + mm + ':' + ss;
    var resendLeft = Math.max(0, Math.ceil((forgotOtpState.resendAt - Date.now()) / 1000));
    if ($('otpResendBadge')) $('otpResendBadge').textContent = 'Resend: ' + resendLeft + 's';
    if ($('otpResendBtn')) {
      $('otpResendBtn').disabled = resendLeft > 0;
      $('otpResendBtn').textContent = resendLeft > 0 ? ('OTP दोबारा भेजें (' + resendLeft + 's)') : 'OTP दोबारा भेजें';
    }
    if (leftSec <= 0 && $('otpModalStatus') && !forgotOtpState.verified) {
      $('otpModalStatus').textContent = M('otpExpired');
    }
  }
  function sendForgotPasswordOtp(reqRecord) {
    var toMail = String((reqRecord && reqRecord.email) || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toMail)) {
      return Promise.reject(new Error('Registered email not found'));
    }
    var otpCode = String(Math.floor(100000 + Math.random() * 900000));
    var logoUrl = getLogoUrl();
    initEmailJsClient();
    if (!window.emailjs || typeof window.emailjs.send !== 'function') {
      return Promise.reject(new Error('EmailJS SDK not loaded'));
    }
    return window.emailjs.send(
      EMAILJS_CONFIG.serviceId,
      EMAILJS_CONFIG.templateId,
      {
        to_email: toMail,
        email: toMail,
        recipient_name: reqRecord.name || 'Agent',
        otp_code: otpCode,
        validity_minutes: '10',
        purpose: 'Forgot Password Reset',
        app_name: 'Booth Mitra',
        logo_url: logoUrl
      },
      EMAILJS_CONFIG.publicKey
    ).then(function () {
      forgotOtpState = {
        code: otpCode,
        contact: reqRecord.mobile || reqRecord.email,
        toEmail: toMail,
        expiresAt: Date.now() + 10 * 60 * 1000,
        resendAt: Date.now() + 60 * 1000,
        verified: false
      };
      stopOtpTimers();
      updateOtpBadges();
      otpExpiryTimer = setInterval(updateOtpBadges, 1000);
      return toMail;
    });
  }
  function openForgotPasswordModal() {
    var rawId = String(($('loginId') && $('loginId').value) || '').trim();
    var req = findAgentRequest(rawId);
    if (!rawId || !req) {
      setLoginError('पहले रजिस्टर्ड मोबाइल नंबर या ईमेल दर्ज करें');
      toast('पहले रजिस्टर्ड मोबाइल नंबर या ईमेल दर्ज करें');
      return;
    }
    if (!isOnline()) { toast(M('offlineQ')); return; }
    setLoginError('');
    if ($('otpModal')) $('otpModal').classList.remove('hidden');
    if ($('otpModalTitle')) $('otpModalTitle').textContent = 'पासवर्ड रीसेट (OTP)';
    if ($('otpModalDesc')) $('otpModalDesc').textContent = req.email + ' पर OTP भेजा जा रहा है…';
    if ($('otpModalStatus')) $('otpModalStatus').textContent = 'कृपया प्रतीक्षा करें…';
    if ($('otpResetPassFields')) $('otpResetPassFields').classList.add('hidden');
    if ($('otpSubmitBtn')) $('otpSubmitBtn').textContent = 'सत्यापित करें';

    sendForgotPasswordOtp(req).then(function (sentTo) {
      if ($('otpModalDesc')) $('otpModalDesc').textContent = sentTo + ' पर 6-अंकों का OTP भेजा गया है।';
      if ($('otpModalStatus')) $('otpModalStatus').textContent = M('otpSent');
      toast(M('otpSent'));
    }).catch(function (err) {
      if ($('otpModalStatus')) $('otpModalStatus').textContent = M('otpErr') + ' (' + formatEmailJsError(err) + ')';
      toast(M('otpErr'));
    });
  }

  function showConfirmationBanner(hostEl, message, isSuccess) {
    if (!hostEl) return;
    var box = hostEl.querySelector('.bm-confirm-box');
    if (!box) {
      box = document.createElement('div');
      box.className = 'bm-confirm-box';
      box.style.marginTop = '8px';
      box.style.padding = '10px 12px';
      box.style.borderRadius = '8px';
      box.style.fontSize = '14px';
      box.style.fontWeight = '600';
      hostEl.appendChild(box);
    }
    box.style.background = isSuccess ? 'rgba(22, 163, 74, 0.14)' : 'rgba(217, 119, 6, 0.16)';
    box.style.border = isSuccess ? '1px solid rgba(22, 163, 74, 0.45)' : '1px solid rgba(217, 119, 6, 0.45)';
    box.textContent = message;
  }

  function normalizeRoomCode(raw) { return String(raw || '').trim().toUpperCase().replace(/\s+/g, ''); }
  function safeRoomKey(code) { return normalizeRoomCode(code || 'DEFAULT').replace(/[.#$[\]/]/g, '_') || 'DEFAULT'; }
  function safeVoterKey(id) { return String(id || '').trim().replace(/[.#$[\]/]/g, '_'); }
  function normalizeTableName(raw) {
    var cleaned = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!cleaned) return '';
    if (/^[a-zA-Z]$/.test(cleaned)) return 'Table ' + cleaned.toUpperCase();
    return cleaned;
  }
  function registerTableName(rawName) {
    var tName = normalizeTableName(rawName);
    if (!tName) return S.desk || 'Table A';
    if (!Array.isArray(S.customTables)) S.customTables = ['Table A', 'Table B', 'Table C'];
    if (S.customTables.indexOf(tName) < 0) S.customTables.push(tName);
    S.desk = tName; save();
    if (S.roomConnected) publishPresence();
    return tName;
  }
  function nextAutoTableName() {
    var used = {};
    (S.customTables || []).forEach(function (t) { used[t.toUpperCase()] = 1; });
    Object.keys(remoteDevicesMap || {}).forEach(function (k) {
      var dev = remoteDevicesMap[k]; if (dev && dev.desk) used[String(dev.desk).toUpperCase()] = 1;
    });
    for (var i = 0; i < 26; i++) {
      var candidate = 'Table ' + String.fromCharCode(65 + i);
      if (!used[candidate.toUpperCase()]) return candidate;
    }
    var n = 1; while (used[('TABLE ' + n).toUpperCase()]) n++;
    return 'Table ' + n;
  }
  function generateRoomCode() {
    var b = boothNo(S.booth) || '0';
    var pin = String(1000 + Math.floor(Math.random() * 9000));
    var code = 'B' + b + '-' + pin;
    S.rooms[b] = pin; S.activeRoom = code; save();
    return code;
  }
  function currentRoomCode() {
    if (S.activeRoom) return normalizeRoomCode(S.activeRoom);
    if (!S.booth) return '';
    var b = boothNo(S.booth);
    if (!S.rooms[b]) S.rooms[b] = String(1000 + Math.floor(Math.random() * 9000));
    S.activeRoom = 'B' + b + '-' + S.rooms[b];
    return S.activeRoom;
  }
  function stopHeartbeat() { if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; } }
  function publishPresence() {
    if (!S.roomConnected || !isOnline()) return;
    var db = initBoothFirebase(), code = currentRoomCode();
    if (!db || !code) return;
    var ref = db.ref('rooms/' + safeRoomKey(code) + '/devices/' + CLIENT_ID);
    ref.set({ id: CLIENT_ID, desk: S.desk || 'Table A', room: code, booth: boothNo(S.booth) || '0', agent: S.agent || '', lastSeen: Date.now() }).catch(function () {});
    try { ref.onDisconnect().remove(); } catch (e) {}
  }
  function startHeartbeat() {
    stopHeartbeat(); publishPresence();
    heartbeatTimer = setInterval(function () { if (S.roomConnected && isOnline()) publishPresence(); }, 15000);
  }
  function disconnectRoom(silent) {
    S.roomConnected = false; listeningRoomCode = ''; remoteDevicesMap = {}; stopHeartbeat();
    var db = initBoothFirebase(), code = currentRoomCode();
    if (db && code && isOnline()) { try { db.ref('rooms/' + safeRoomKey(code) + '/devices/' + CLIENT_ID).remove(); } catch (e) {} }
    if (activeRoomRef) { try { activeRoomRef.off(); } catch (e) {} activeRoomRef = null; }
    if (activeDevicesRef) { try { activeDevicesRef.off(); } catch (e) {} activeDevicesRef = null; }
    save(); if (!silent) { toast(M('disconnectedMsg')); refresh(); }
  }
  function connectToRoomCode(rawCode, forceRebind) {
    var clean = normalizeRoomCode(rawCode); if (!clean) return '';
    S.activeRoom = clean; S.roomConnected = true;
    var m = clean.match(/^B(\d+)-/i);
    if (m && m[1]) S.rooms[m[1]] = clean.split('-')[1] || S.rooms[m[1]] || '';
    save(); if (forceRebind) listeningRoomCode = '';
    bindRoomListener(); startHeartbeat();
    return clean;
  }
  function queueVoteFallback(entry) {
    if (!entry || !entry.id) return;
    S.queue = S.queue.filter(function (q) { return q.id !== entry.id; });
    S.queue.push(entry);
    save();
    if ($('pendingSync')) $('pendingSync').textContent = S.queue.length;
    if ($('queueCount')) $('queueCount').textContent = S.queue.length + ' pending';
  }
  function pushVoteRecord(item) {
    if (!item || !item.id) return;
    var rk = safeRoomKey(item.room || currentRoomCode() || ('B' + (item.b || boothNo(S.booth) || '0')));
    var vk = safeVoterKey(item.id);
    var payload = {
      id: item.id, status: item.status || 'Voted', desk: item.desk || S.desk || 'Table A', ts: item.ts || Date.now(), agent: item.agent || S.agent || ''
    };
    if (!isOnline() || !S.roomConnected || !rk || !vk) {
      queueVoteFallback(Object.assign({ type: item.status === 'Pending' ? 'undo' : 'mark', b: item.b || boothNo(S.booth), room: rk }, item));
      return;
    }
    var db = initBoothFirebase();
    if (!db) {
      queueVoteFallback(Object.assign({ type: item.status === 'Pending' ? 'undo' : 'mark', b: item.b || boothNo(S.booth), room: rk }, item));
      return;
    }
    db.ref('rooms/' + rk + '/votes/' + vk).set(payload).then(function () {
      S.lastSync = Date.now(); save(); if ($('lastSync')) $('lastSync').textContent = timeS(S.lastSync);
    }).catch(function () {
      queueVoteFallback(Object.assign({ type: item.status === 'Pending' ? 'undo' : 'mark', b: item.b || boothNo(S.booth), room: rk }, item));
      toast(M('offlineQ'));
    });
  }
  function applyRemoteVotesMap(remoteVotes) {
    if (!remoteVotes || typeof remoteVotes !== 'object' || !S.voters.length) return;
    var changed = false; applyingRemote = true;
    try {
      Object.keys(remoteVotes).forEach(function (vk) {
        var rec = remoteVotes[vk]; if (!rec || !rec.id) return;
        var v = byId(rec.id); if (!v) return;
        if (rec.status === 'Voted') {
          var ts = Number(rec.ts) || Date.now(), dk = rec.desk || 'Table A';
          if (dk && S.customTables.indexOf(dk) < 0) S.customTables.push(dk);
          if (v.status !== 'Voted' || v.desk !== dk || (v.votedAt || 0) < ts) {
            v.status = 'Voted'; v.desk = dk; v.votedAt = ts; changed = true;
          }
        } else if (rec.status === 'Pending') {
          var pendingTs = Number(rec.ts) || 0;
          if (v.status === 'Voted' && pendingTs >= (v.votedAt || 0)) {
            v.status = 'Pending'; v.desk = ''; v.votedAt = null; changed = true;
          }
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
        var dev = remoteDevicesMap[k]; if (!dev) return;
        if (now - (Number(dev.lastSeen) || 0) <= PRESENCE_TTL_MS && dev.desk) active[String(dev.desk)] = true;
      });
    }
    return Object.keys(active);
  }
  function getAllTableNames() {
    var set = {}, out = [];
    var add = function (t) {
      var clean = normalizeTableName(t); if (!clean) return;
      var key = clean.toUpperCase(); if (!set[key]) { set[key] = 1; out.push(clean); }
    };
    (S.customTables || []).forEach(add); add(S.desk || 'Table A'); getActiveConnectedTables().forEach(add);
    scoped().forEach(function (v) { if (v.status === 'Voted' && v.desk) add(v.desk); });
    return out;
  }
  function bindRoomListener() {
    if (!S.roomConnected) return;
    var code = currentRoomCode(); if (!code || !isOnline()) return;
    var db = initBoothFirebase(); if (!db) return;
    var rk = safeRoomKey(code);
    if (listeningRoomCode === rk && activeRoomRef) return;
    if (activeRoomRef) { try { activeRoomRef.off(); } catch (e) {} activeRoomRef = null; }
    if (activeDevicesRef) { try { activeDevicesRef.off(); } catch (e) {} activeDevicesRef = null; }
    listeningRoomCode = rk;
    activeRoomRef = db.ref('rooms/' + rk + '/votes');
    activeRoomRef.on('value', function (snap) { if (snap.val()) applyRemoteVotesMap(snap.val()); });
    activeDevicesRef = db.ref('rooms/' + rk + '/devices');
    activeDevicesRef.on('value', function (snap) { remoteDevicesMap = snap.val() || {}; if (cur === 7) renderSettings(); });
    db.ref('rooms/' + rk + '/votes').once('value').then(function (snap) { if (snap.val()) applyRemoteVotesMap(snap.val()); }).catch(function () {});
    startHeartbeat();
  }

  var HEADER_MAP = {
    'booth no & name': 'booth', 'booth no & name (बूथ)': 'booth',
    'ward no': 'ward', 'ward no (वार्ड)': 'ward',
    'part no': 'part', 'part no (भाग सं.)': 'part',
    'serial no': 'serial', 'serial no (क्रम सं.)': 'serial',
    'voter name': 'name', 'voter name (मतदाता का नाम)': 'name',
    'guardian name': 'guardian', 'guardian name (पिता/पति का नाम)': 'guardian',
    'relation': 'relation', 'relation (संबंध)': 'relation',
    'epic no': 'epic', 'epic no (वोटर ID)': 'epic',
    'license / ref no': 'ref', 'license / ref no (लाइसेंस सं.)': 'ref',
    'age': 'age', 'age (आयु)': 'age',
    'gender': 'gender', 'gender (लिंग)': 'gender',
    'house no': 'house', 'house no (मकान सं.)': 'house',
    'voting status': 'status', 'voting status (वोट स्थिति)': 'status',
    'marked by desk': 'desk', 'marked by desk (डेस्क)': 'desk'
  };
  var CSV_HEAD = [
    'Booth No & Name (बूथ)', 'Ward No (वार्ड)', 'Part No (भाग सं.)', 'Serial No (क्रम सं.)',
    'Voter Name (मतदाता का नाम)', 'Guardian Name (पिता/पति का नाम)', 'Relation (संबंध)',
    'EPIC No (वोटर ID)', 'License / Ref No (लाइसेंस सं.)', 'Age (आयु)', 'Gender (लिंग)',
    'House No (मकान सं.)', 'Voting Status (वोट स्थिति)', 'Marked By Desk (डेस्क)'
  ];
  var CSV_KEYS = ['booth', 'ward', 'part', 'serial', 'name', 'guardian', 'relation', 'epic', 'ref', 'age', 'gender', 'house', 'status', 'desk'];

  function boothNo(b) { var m = String(b || '').match(/\d+/); return m ? m[0] : '0'; }
  function normGender(g) {
    g = String(g || '').trim().toLowerCase();
    if (/^(m|male|पुरुष|पु)/.test(g)) return 'M';
    if (/^(f|female|स्त्री|महिला|म)/.test(g)) return 'F';
    return 'O';
  }
  function normStatus(s) {
    s = String(s || '').trim().toLowerCase();
    if (s === 'voted') return 'Voted';
    if (s === 'deleted') return 'Deleted';
    return 'Pending';
  }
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
  function rebuildLogs() {
    S.logs = S.voters.filter(function (v) { return v.status === 'Voted'; }).map(function (v) {
      return { id: v.id, desk: v.desk || 'Table A', ts: v.votedAt || null, agent: S.agent || '' };
    });
  }
  function wardList() {
    var seen = {}, out = [];
    S.voters.forEach(function (v) {
      if (v.status !== 'Deleted' && (!S.lock || !S.booth || v.booth === S.booth)) {
        var wk = String(v.ward || 0); if (!seen[wk]) { seen[wk] = 1; out.push(wk); }
      }
    });
    return out.sort(function (a, b) { return Number(a) - Number(b); });
  }
  function ensureSingleWard() {
    var wards = wardList(); if (!wards.length) { S.ward = ''; ui.draftWard = ''; return; }
    var curW = String(S.ward == null ? '' : S.ward);
    S.ward = wards.indexOf(curW) < 0 ? wards[0] : curW;
    if (wards.indexOf(String(ui.draftWard)) < 0) ui.draftWard = S.ward;
  }
  function syncDraftFromActive() { ui.draftWard = String(S.ward == null ? '' : S.ward); ui.draftStatus = ui.status; ui.draftAge = ui.age; ui.draftGender = ui.gender; }
  function setVoters(rows, keepLogs) {
    var savedQueue = Array.isArray(S.queue) ? S.queue.slice() : [];
    S.voters = rows; S.queue = savedQueue;
    var booths = boothList(); if (booths.indexOf(S.booth) < 0) S.booth = booths[0] || '';
    S.ward = ''; ensureSingleWard(); syncDraftFromActive();
    if (!keepLogs) rebuildLogs(); save(); bindRoomListener();
  }
  function boothList() {
    var seen = {}, out = [];
    S.voters.forEach(function (v) { if (v.booth && !seen[v.booth]) { seen[v.booth] = 1; out.push(v.booth); } });
    return out;
  }
  function scoped() { return S.voters.filter(function (v) { return v.status !== 'Deleted' && (!S.lock || !S.booth || v.booth === S.booth); }); }
  function byId(id) { for (var i = 0; i < S.voters.length; i++) if (S.voters[i].id === id) return S.voters[i]; return null; }
  function isOnline() { return !S.forceOffline && navigator.onLine !== false; }
  function canUndo(v) { return S.undoOn && v && v.status === 'Voted' && v.votedAt && (Date.now() - v.votedAt) < UNDO_MS; }

  function parseCSV(text) {
    var rows = [], row = [], field = '', inQuotes = false, i = 0, s = String(text || '').replace(/^\uFEFF/, '');
    while (i < s.length) {
      var ch = s[i], next = s[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') { field += '"'; i += 2; continue; }
        if (ch === '"') { inQuotes = false; i++; continue; }
        field += ch; i++; continue;
      }
      if (ch === '"') { inQuotes = true; i++; continue; }
      if (ch === ',') { row.push(field); field = ''; i++; continue; }
      if (ch === '\r' && next === '\n') { row.push(field); rows.push(row); row = []; field = ''; i += 2; continue; }
      if (ch === '\n' || ch === '\r') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
  }
  function votersFromCSV(text) {
    var grid = parseCSV(text); if (!grid.length) return [];
    var headers = grid[0].map(function (h) { return String(h || '').trim().toLowerCase(); });
    var mapIdx = {};
    headers.forEach(function (h, idx) {
      if (HEADER_MAP[h]) mapIdx[HEADER_MAP[h]] = idx;
      else { var base = h.replace(/\([^)]*\)/g, '').trim(); if (HEADER_MAP[base]) mapIdx[HEADER_MAP[base]] = idx; }
    });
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
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = 'booth-mitra-voters.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function pushTick(type, v) {
    if (applyingRemote) return;
    var entry = { type: type, status: type === 'mark' ? 'Voted' : 'Pending', id: v.id, desk: type === 'mark' ? (v.desk || S.desk) : '', ts: type === 'mark' ? (v.votedAt || Date.now()) : Date.now(), b: boothNo(v.booth), room: currentRoomCode() };
    if (isOnline() && S.roomConnected) { S.lastSync = Date.now(); pushVoteRecord(entry); return; }
    queueVoteFallback(entry);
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

  function toast(msg) {
    var t = $('toast'); if (!t) return;
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.add('hidden'); }, 2600);
  }
  var modalOk = null;
  function openModal(o) {
    $('modalTitle').textContent = o.title || ''; $('modalBody').innerHTML = o.body || '';
    var ta = $('modalText');
    if (o.text !== undefined) { ta.classList.remove('hidden'); ta.value = o.text; ta.readOnly = !!o.readonly; } else { ta.classList.add('hidden'); }
    var ok = $('modalOk');
    if (o.ok) { ok.classList.remove('hidden'); ok.textContent = o.ok; } else { ok.classList.add('hidden'); }
    modalOk = o.onOk || null; $('modal').classList.remove('hidden');
  }
  function closeModal() { $('modal').classList.add('hidden'); modalOk = null; }
  function openThemeModal() { if ($('themeModal')) $('themeModal').classList.remove('hidden'); }
  function closeThemeModal() { if ($('themeModal')) $('themeModal').classList.add('hidden'); }

  function resolvedMode() {
    var m = S.theme.mode;
    if (m === 'auto') return (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    return m;
  }
  function applyTheme() {
    var name = S.theme.family + '-' + resolvedMode();
    document.documentElement.setAttribute('data-theme', name);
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
    qsa('.lang-btn, #setLang [data-lang]').forEach(function (b) { b.classList.toggle('active', b.dataset.lang === S.lang); });
    if ($('splashName')) $('splashName').textContent = T('appName');
    if ($('demoBtn')) $('demoBtn').classList.add('hidden');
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
    qsa('.screen').forEach(function (s) { s.classList.toggle('active', s.id === 'screen' + n); });
    $('appbar').classList.toggle('hidden', n === 0);
    $('backBtn').classList.toggle('hidden', [2, 5, 6, 7, 8].indexOf(n) < 0);
    $('bottomNav').classList.toggle('hidden', [4, 6, 7].indexOf(n) < 0);
    qsa('#bottomNav [data-go]').forEach(function (b) { b.classList.toggle('active', Number(b.dataset.go) === n); });
    refresh(); window.scrollTo(0, 0);
  }
  function barTitle() {
    var el = document.getElementById('screen' + cur), key = el ? el.getAttribute('data-title') : '';
    if (cur === 4) {
      var bn = boothNo(S.booth), wt = (S.ward !== '' && S.ward != null) ? ' · ' + T('ward') + ' ' + S.ward : '';
      return T('booth') + (bn !== '0' ? ' ' + bn : '') + wt;
    }
    return key ? T(key) : T('appName');
  }
  function refresh() {
    $('barTitle').textContent = barTitle(); setBadge();
    if (cur === 3) renderBooth(); else if (cur === 4) renderSearch(); else if (cur === 5) renderVoter();
    else if (cur === 6) renderTurnout(); else if (cur === 7) renderSettings(); else if (cur === 8) renderAdmin();
  }

  function renderBooth() {
    var sel = $('boothSelect'), booths = boothList();
    sel.innerHTML = booths.length ? booths.map(function (b) { return '<option value="' + esc(b) + '"' + (b === S.booth ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') : '<option value="">—</option>';
    ensureSingleWard();
    $('wardChips').innerHTML = wardList().map(function (w) {
      return '<button type="button" class="chip' + (String(S.ward) === String(w) ? ' active' : '') + '" data-ward="' + esc(w) + '">' + esc(T('ward')) + ' ' + esc(w) + '</button>';
    }).join('');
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
    if ($('wardFilterChips')) $('wardFilterChips').innerHTML = wardList().map(function (w) { return '<button type="button" class="chip' + (String(ui.draftWard) === String(w) ? ' active' : '') + '" data-wf="' + esc(w) + '">' + esc(T('ward') + ' ' + w) + '</button>'; }).join('');
    var ageOpts = [['all', T('all')], ['young', '18–30'], ['middle', '31–50'], ['senior', '51+']];
    if ($('ageFilterChips')) $('ageFilterChips').innerHTML = ageOpts.map(function (c) { return '<button type="button" class="chip' + (ui.draftAge === c[0] ? ' active' : '') + '" data-af="' + esc(c[0]) + '">' + esc(c[1]) + '</button>'; }).join('');
    var genderOpts = [['all', T('all')], ['M', T('male')], ['F', T('female')], ['O', T('other')]];
    if ($('genderFilterChips')) $('genderFilterChips').innerHTML = genderOpts.map(function (c) { return '<button type="button" class="chip' + (ui.draftGender === c[0] ? ' active' : '') + '" data-gf="' + esc(c[0]) + '">' + esc(c[1]) + '</button>'; }).join('');
  }
  function renderQuickWardBar() {
    var bar = $('quickWardBar'); if (!bar) return;
    bar.innerHTML = wardList().map(function (w) { return '<button type="button" class="chip' + (String(S.ward) === String(w) ? ' active' : '') + '" data-qw="' + esc(w) + '">' + esc(T('ward') + ' ' + w) + '</button>'; }).join('');
  }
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
      if (q && (v.name + ' ' + v.guardian + ' ' + v.epic + ' ' + v.serial + ' ' + v.house).toLowerCase().indexOf(q) < 0) return false;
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
    if (canUndo(v)) { un.textContent = T('undo') + ' (' + Math.max(1, Math.ceil((UNDO_MS - (Date.now() - v.votedAt)) / 60000)) + ' ' + T('undoLeft') + ')'; un.classList.remove('hidden'); } else { un.classList.add('hidden'); }
  }
  function shareCurrent(kind) {
    var v = byId(ui.voterId); if (!v) return;
    var txt = slipText(v), enc = encodeURIComponent(txt);
    if (kind === 'wa') window.open('https://wa.me/?text=' + enc, '_blank');
    else if (kind === 'sms') location.href = 'sms:?&body=' + enc;
    else if (kind === 'email') location.href = 'mailto:?subject=' + encodeURIComponent(T('appName') + ' — ' + v.name) + '&body=' + enc;
    else if (kind === 'sheet') {
      if (navigator.share) navigator.share({ title: T('appName'), text: txt }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast(M('copied')); });
      else openModal({ title: T('appName'), text: txt, readonly: true, ok: null });
    } else if (kind === 'print') window.print();
    else if (kind === 'bt') {
      if (!navigator.bluetooth) { toast(M('btNo')); return; }
      navigator.bluetooth.requestDevice({ acceptAllDevices: true }).then(function (d) { toast(M('btOk') + ' ' + (d.name || '')); }).catch(function () {});
    }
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
    $('tvVoted').textContent = num(nv); $('tvTotal').textContent = num(total);
    $('tvBar').style.width = Math.min(100, pct(nv, total)) + '%';
    $('tvPct').textContent = pctS(nv, total) + ' ' + T('voted2'); $('tvRemain').textContent = num(rem) + ' ' + T('remaining');
    $('tvCardTotal').textContent = num(total); $('tvCardVoted').textContent = num(nv); $('tvCardRemain').textContent = num(rem);
    var tb = countByTables(all);
    if ($('turnoutTableGrid')) {
      $('turnoutTableGrid').innerHTML = tb.tables.map(function (tName) { return '<div class="card center"><small>' + esc(tName) + '</small><b>' + num(tb.counts[tName] || 0) + '</b></div>'; }).join('');
    }
    var db = $('dupBanner');
    if (S.lastDup) { db.textContent = 'ALREADY_VOTED: ' + S.lastDup.desk + ' ' + T('dupMsg') + ' — ' + S.lastDup.name; db.classList.remove('hidden'); } else { db.classList.add('hidden'); }
    $('pendingSync').textContent = S.queue.length;
    var g = { M: [0, 0], F: [0, 0], O: [0, 0] };
    all.forEach(function (v) { g[v.gender][0]++; if (v.status === 'Voted') g[v.gender][1]++; });
    $('genderChart').innerHTML = ['M', 'F', 'O'].filter(function (k) { return g[k][0] > 0 || k !== 'O'; }).map(function (k) { return barRow(genderLabel(k), g[k][0], total, num(g[k][0]) + ' (' + Math.round(pct(g[k][0], total)) + '%)'); }).join('');
    $('genderTurnout').innerHTML = ['M', 'F'].map(function (k) { return '<div class="card center"><small>' + esc(genderLabel(k)) + ' ' + esc(T('turnoutWord')) + '</small><b>' + num(g[k][1]) + '</b><small>' + pctS(g[k][1], g[k][0]) + '</small></div>'; }).join('');
    var a = { young: [0, 0], middle: [0, 0], senior: [0, 0] };
    all.forEach(function (v) { var k = ageGroup(v.age); a[k][0]++; if (v.status === 'Voted') a[k][1]++; });
    $('ageChart').innerHTML = ['young', 'middle', 'senior'].map(function (k) { return barRow(T(k), a[k][1], a[k][0], pctS(a[k][1], a[k][0])); }).join('');
    $('ageCards').innerHTML = ['young', 'middle', 'senior'].map(function (k) { return '<div class="card center"><small>' + esc(T(k)) + '</small><b>' + num(a[k][0]) + '</b><small>' + num(a[k][1]) + ' ' + esc(T('votesWord')) + ' · ' + pctS(a[k][1], a[k][0]) + '</small></div>'; }).join('');
    var w = {}; all.forEach(function (v) { var k = v.ward || 0; w[k] = w[k] || [0, 0]; w[k][0]++; if (v.status === 'Voted') w[k][1]++; });
    var keys = Object.keys(w).sort(function (x, y) { return x - y; });
    $('wardTable').innerHTML = '<tr><th>' + esc(T('wName')) + '</th><th>' + esc(T('wTotal')) + '</th><th>' + esc(T('wVotes')) + '</th><th>' + esc(T('wPct')) + '</th></tr>' + keys.map(function (k) { return '<tr><td>' + esc(T('ward')) + ' ' + (k === '0' ? '—' : k) + '</td><td>' + num(w[k][0]) + '</td><td>' + num(w[k][1]) + '</td><td>' + pctS(w[k][1], w[k][0]) + '</td></tr>'; }).join('') + '<tr><th>' + esc(T('total')) + '</th><th>' + num(total) + '</th><th>' + num(nv) + '</th><th>' + pctS(nv, total) + '</th></tr>';
    var scopeIds = {}; all.forEach(function (v) { scopeIds[v.id] = v; });
    var rec = S.logs.filter(function (l) { return scopeIds[l.id]; }).sort(function (x, y) { return (y.ts || 0) - (x.ts || 0); }).slice(0, 8);
    $('recentList').innerHTML = rec.length ? rec.map(function (l) {
      var v = scopeIds[l.id];
      return '<div class="recent"><div><b>' + esc(v.name) + '</b><div class="vmeta">W' + esc(v.ward) + ' • ' + esc(T('serial')) + ' ' + esc(v.serial) + ' • ' + esc(l.desk) + '</div></div><div>' + timeS(l.ts) + (canUndo(v) ? '<br><button type="button" data-undo="' + esc(v.id) + '">Undo</button>' : '') + '</div></div>';
    }).join('') : '<p class="muted center">' + esc(T('noEntries')) + '</p>';
    var slots = [['07–09', 0], ['09–11', 0], ['11–13', 0], ['13–15', 0], ['15–18', 0]];
    S.logs.forEach(function (l) {
      if (!scopeIds[l.id] || !l.ts) return;
      var hr = new Date(l.ts).getHours();
      if (hr < 9) slots[0][1]++; else if (hr < 11) slots[1][1]++; else if (hr < 13) slots[2][1]++; else if (hr < 15) slots[3][1]++; else slots[4][1]++;
    });
    var maxSlot = Math.max(1, Math.max.apply(null, slots.map(function (s) { return s[1]; })));
    $('timeTrendBars').innerHTML = slots.map(function (s) { return barRow(s[0], s[1], maxSlot, num(s[1]) + ' ' + T('votesWord')); }).join('');
    $('peakTimeBanner').textContent = T('peakTimeText') + ' · ' + num(slots[1][1]) + ' ' + T('votesWord');
    $('prevCompareBox').innerHTML = barRow(T('currLabel'), nv, total, pctS(nv, total)) + '<p class="muted">' + esc(T('prevLabel')) + ': ' + esc(T('noResult')) + '</p>';
  }

  function syncNow() {
    if (!isOnline()) { toast(M('offlineQ')); return; }
    syncGlobalDataNow();
    var db = initBoothFirebase(), code = currentRoomCode();
    if (S.roomConnected && db && code) {
      var rk = safeRoomKey(code); publishPresence();
      if (S.queue.length) {
        var pending = S.queue.slice();
        S.queue = [];
        pending.forEach(function (item) { pushVoteRecord(item); });
      }
      db.ref('rooms/' + rk + '/votes').once('value').then(function (snap) {
        if (snap.val()) applyRemoteVotesMap(snap.val());
        S.lastSync = Date.now(); save(); toast(M('synced')); refresh();
      }).catch(function () { S.lastSync = Date.now(); save(); toast(M('synced')); refresh(); });
      return;
    }
    S.lastSync = Date.now(); save(); toast(M('synced')); refresh();
  }
  function exportTicks() {
    var b = boothNo(S.booth);
    var ticks = S.logs.map(function (l) { var v = byId(l.id); return v && boothNo(v.booth) === b ? [l.id, l.desk, l.ts] : null; }).filter(Boolean);
    return 'BOOTHMITRA:' + JSON.stringify({ b: b, d: S.desk, t: ticks });
  }
  function importTicks(text) {
    var m = String(text).match(/BOOTHMITRA:(\{[\s\S]*\})/), added = 0, dup = 0, byDesk = {};
    if (!m) { toast(M('loadErr')); return; }
    var o; try { o = JSON.parse(m[1]); } catch (e) { toast(M('loadErr')); return; }
    if (S.lock && String(o.b) !== boothNo(S.booth)) { toast(M('isoBlock')); return; }
    (o.t || []).forEach(function (t) {
      var v = byId(t[0]); if (!v) return;
      if (v.status === 'Voted') { dup++; return; }
      var dk = t[1] || o.d || 'Table A';
      if (dk && S.customTables.indexOf(dk) < 0) S.customTables.push(dk);
      v.status = 'Voted'; v.desk = dk; v.votedAt = t[2] || Date.now();
      S.logs.push({ id: v.id, desk: v.desk, ts: v.votedAt, agent: '' });
      pushVoteRecord({ id: v.id, status: 'Voted', desk: v.desk, ts: v.votedAt, b: boothNo(v.booth) });
      byDesk[dk] = (byDesk[dk] || 0) + 1; added++;
    });
    save();
    var deskSummary = Object.keys(byDesk).map(function (k) { return k + ': +' + byDesk[k]; }).join(', ');
    toast(M('imported') + ' +' + added + (deskSummary ? ' (' + deskSummary + ')' : '') + ' · ' + dup + ' dup'); refresh();
  }
  function mergeSheetVoters(freshRows, existingVoters) {
    var prevById = {};
    (existingVoters || []).forEach(function (v) {
      if (v && v.id) prevById[v.id] = v;
    });
    return freshRows.map(function (row) {
      var old = prevById[row.id];
      if (old && old.status === 'Voted') {
        row.status = 'Voted';
        row.desk = old.desk || row.desk || 'Table A';
        row.votedAt = old.votedAt || Date.now();
      }
      return row;
    });
  }
  function loadFromSheetUrl(url) {
    var clean = String(url || '').trim(); if (!clean) { toast(T('bad')); return; }
    S.sheetUrl = clean; save();
    fetch(clean + (clean.indexOf('?') >= 0 ? '&' : '?') + '_cb=' + Date.now(), { cache: 'no-store' })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
      .then(function (csvText) {
        var rows = votersFromCSV(csvText); if (!rows.length) { toast(M('loadErr')); return; }
        var merged = mergeSheetVoters(rows, S.voters);
        setVoters(merged); S.lastSync = Date.now(); save(); toast(M('loaded') + ' ' + merged.length); refresh();
      }).catch(function () { toast(M('loadErr')); });
  }

  /* ---------- Friendly UI helpers (Switch + Clean Table Toolbar) ---------- */
  function ensureToggleSwitchStyles() {
    if ($('bmSwitchStyle')) return;
    var st = document.createElement('style');
    st.id = 'bmSwitchStyle';
    st.textContent =
      '.bm-switch-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0}' +
      '.bm-switch{position:relative;display:inline-block;width:52px;height:28px;flex:0 0 auto}' +
      '.bm-switch input{opacity:0;width:0;height:0}' +
      '.bm-slider{position:absolute;cursor:pointer;inset:0;background:#94a3b8;transition:.25s;border-radius:999px}' +
      '.bm-slider:before{position:absolute;content:"";height:22px;width:22px;left:3px;bottom:3px;background:#fff;transition:.25s;border-radius:50%}' +
      '.bm-switch input:checked + .bm-slider{background:#d97706}' +
      '.bm-switch input:checked + .bm-slider:before{transform:translateX(24px)}' +
      '.bm-table-toolbar{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}' +
      '.bm-alert{padding:10px 12px;border-radius:8px;background:rgba(2,132,199,.12);border:1px solid rgba(2,132,199,.35);font-size:13px}';
    document.head.appendChild(st);
  }
  function upgradeOfflineCheckboxToSwitch() {
    ensureToggleSwitchStyles();
    var cb = $('setOffline');
    if (!cb || cb.dataset.upgraded === '1') return;
    cb.dataset.upgraded = '1';
    var label = cb.closest('label');
    var row = document.createElement('div');
    row.className = 'bm-switch-row';
    var textWrap = document.createElement('div');
    textWrap.innerHTML = '<b>ऑफ़लाइन मोड</b><div class="muted" id="offlineSwitchHint">इंटरनेट बंद होने जैसा टेस्ट (वोट Queue में सेव होंगे)</div>';
    var sw = document.createElement('label');
    sw.className = 'bm-switch';
    var slider = document.createElement('span');
    slider.className = 'bm-slider';
    sw.appendChild(cb);
    sw.appendChild(slider);
    row.appendChild(textWrap);
    row.appendChild(sw);
    if (label && label.parentNode) label.parentNode.replaceChild(row, label);
  }

  function ensureRoomControlsInSettings() {
    upgradeOfflineCheckboxToSwitch();
    var roomEl = $('roomCode'); if (!roomEl || $('roomCodeInput')) return;
    var host = roomEl.parentNode; if (!host) return;
    var wrap = document.createElement('div'); wrap.className = 'card'; wrap.style.marginTop = '8px';
    wrap.innerHTML =
      '<div class="row-card" style="margin-bottom:8px"><b>लाइव सिंक स्थिति</b><span id="roomConnStatusBadge" class="badge badge-warn">Disconnected</span></div>' +
      '<label for="roomCodeInput">रूम कोड (अन्य डिवाइस जोड़ने के लिए)</label>' +
      '<div class="grid2"><input id="roomCodeInput" type="text" placeholder="जैसे B50-4829" style="text-transform:uppercase"><button id="copyRoomCodeBtn" type="button" class="btn btn-outline">Copy</button></div>' +
      '<label style="margin-top:10px">काउंटर / टेबल चुनें</label>' +
      '<div class="muted" style="margin-bottom:6px">जिस टेबल पर क्लिक करेंगे, वोट उसी नाम से सेव होंगे।</div>' +
      '<div class="chips" id="deskChips"></div>' +
      '<div class="bm-table-toolbar">' +
      '<input id="customDeskInput" type="text" placeholder="नया नाम (जैसे Table 1 या Gate-1)" style="flex:1;min-width:170px">' +
      '<button id="addCustomDeskBtn" type="button" class="btn btn-primary">Create a New Table</button>' +
      '<button id="autoNextDeskBtn" type="button" class="btn btn-outline">Auto Next</button>' +
      '</div>' +
      '<p class="muted" id="roomLiveStatus" style="margin-top:8px"></p>';
    host.parentNode.insertBefore(wrap, host.nextSibling);

    $('copyRoomCodeBtn').addEventListener('click', function () {
      var c = ($('roomCodeInput') && $('roomCodeInput').value) || currentRoomCode() || '';
      if (!c) { toast(M('enterRoomErr')); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(c).then(function () { toast(M('copied') + ': ' + c); }).catch(function () { toast(c); });
      else toast(c);
    });
    $('deskChips').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-desk]'); if (!btn) return;
      registerTableName(btn.dataset.desk); renderSettings(); toast('सक्रिय टेबल: ' + S.desk);
    });
    $('addCustomDeskBtn').addEventListener('click', function () {
      var raw = $('customDeskInput') ? $('customDeskInput').value : '';
      if (!raw || !raw.trim()) { toast(T('bad')); return; }
      var created = registerTableName(raw);
      if ($('customDeskInput')) $('customDeskInput').value = '';
      renderSettings(); toast(M('tableAddedMsg') + ' ' + created);
    });
    $('autoNextDeskBtn').addEventListener('click', function () {
      var nextName = nextAutoTableName(); registerTableName(nextName); renderSettings(); toast(M('tableAddedMsg') + ' ' + nextName);
    });
  }
  function renderSettings() {
    ensureRoomControlsInSettings();
    $('setLarge').checked = !!S.large; $('setLock').checked = !!S.lock; $('setOffline').checked = !!S.forceOffline; $('setUndo').checked = !!S.undoOn;
    if ($('offlineSwitchHint')) {
      $('offlineSwitchHint').textContent = S.forceOffline
        ? 'चालू (ON): अभी वोट ऑफ़लाइन Queue में सेव हो रहे हैं'
        : 'बंद (OFF): इंटरनेट उपलब्ध होने पर सीधे सिंक हो रहे हैं';
    }
    qsa('#setConn [data-conn]').forEach(function (b) { b.classList.toggle('active', b.dataset.conn === S.conn); });
    var allTables = getAllTableNames();
    if ($('deskChips')) $('deskChips').innerHTML = allTables.map(function (tName) {
      var activeTag = tName === S.desk ? ' ✓' : '';
      return '<button type="button" class="chip' + (tName === S.desk ? ' active' : '') + '" data-desk="' + esc(tName) + '">' + esc(tName + activeTag) + '</button>';
    }).join('');
    $('isoBanner').textContent = S.lock ? T('locked') + ' ' + boothNo(S.booth) + ' • ' + T('isolate').split('(')[0] : T('isolate');
    var code = currentRoomCode(); $('roomCode').textContent = code || '—';
    if ($('roomCodeInput') && document.activeElement !== $('roomCodeInput')) $('roomCodeInput').value = code || '';
    var connBtn = $('connectRoomBtn');
    if (connBtn) { connBtn.textContent = S.roomConnected ? T('disconnect') : T('connect'); connBtn.className = S.roomConnected ? 'btn btn-danger' : 'btn btn-primary'; }
    var badge = $('roomConnStatusBadge');
    if (badge) {
      if (S.roomConnected && isOnline()) { badge.textContent = 'Connected (' + S.desk + ')'; badge.className = 'badge badge-ok'; }
      else if (S.roomConnected && !isOnline()) { badge.textContent = 'Offline Queue (' + S.desk + ')'; badge.className = 'badge badge-warn'; }
      else { badge.textContent = 'Disconnected'; badge.className = 'badge badge-warn'; }
    }
    var activeTables = getActiveConnectedTables();
    if ($('devices')) $('devices').textContent = activeTables.length ? activeTables.join(', ') : 'None (Disconnected)';
    if ($('roomLiveStatus')) $('roomLiveStatus').textContent = S.roomConnected ? ('Connected to ' + (code || '—') + ' · Desk: ' + S.desk + ' · Active: ' + (activeTables.join(', ') || S.desk)) : ('Disconnected · Selected Desk: ' + S.desk + ' · Code: ' + (code || '—'));
    var tb = countByTables(scoped());
    $('queueCount').textContent = S.queue.length + ' pending'; $('lastSync').textContent = S.lastSync ? timeS(S.lastSync) : '—';
    if ($('syncDeskStats')) $('syncDeskStats').textContent = S.desk + ' — ' + tb.tables.map(function (tName) { return tName + ': ' + (tb.counts[tName] || 0); }).join(' | ');
  }

  function ensureAdminOtpAndCodeControls() {
    var pinInput = $('admNewPin'), savePinBtn = $('admSavePinBtn');
    if (!pinInput || !savePinBtn || $('admOtpSection')) return;
    pinInput.type = 'text'; pinInput.removeAttribute('maxlength'); pinInput.placeholder = 'नया कोड या पासवर्ड लिखें';
    var host = savePinBtn.parentNode, otpSection = document.createElement('div');
    otpSection.id = 'admOtpSection'; otpSection.style.marginTop = '10px';
    otpSection.innerHTML =
      '<div id="admOtpVerifyBox" class="hidden" style="margin-bottom:10px;padding:10px;border-radius:8px;border:1px solid rgba(2,132,199,0.35)">' +
      '<label for="admOtpInput">ईमेल पर आया 6-अंकों का OTP दर्ज करें</label>' +
      '<div class="grid2" style="margin-top:6px"><input id="admOtpInput" type="text" maxlength="6" inputmode="numeric" placeholder="6-digit OTP"><button id="admVerifyOtpBtn" type="button" class="btn btn-primary">OTP सत्यापित करें व सेव करें</button></div>' +
      '<p class="muted" id="admOtpHint" style="margin-top:6px"></p></div>' +
      '<div class="grid2"><button id="admGenCodeBtn" type="button" class="btn btn-outline">नया एडमिन कोड जनरेट करें</button><button id="admShowCurrentCodeBtn" type="button" class="btn btn-outline">वर्तमान कोड देखें</button></div>' +
      '<p class="muted" id="admCodeInfo" style="margin-top:6px"></p>';
    host.appendChild(otpSection);
    $('admGenCodeBtn').addEventListener('click', function () {
      var gen = createGeneratedAdminCode(); S.adminPin = gen; save(); pushAdminPinToFirebase(S.adminPin, S.adminEmail);
      if ($('admNewPin')) $('admNewPin').value = gen; renderAdmin();
      showConfirmationBanner(otpSection, 'नया एडमिन कोड जनरेट और Firebase पर सिंक हो गया: ' + gen, true); toast(M('adminCodeGen') + ' ' + gen);
    });
    $('admShowCurrentCodeBtn').addEventListener('click', function () {
      openModal({ title: T('adminTitle'), body: '<p><b>Active Admin Code / Password:</b> <code>' + esc(S.adminPin) + '</code><br><b>OTP Email:</b> ' + esc(S.adminEmail || EMAILJS_CONFIG.defaultAdminEmail) + '</p>', ok: null });
    });
    $('admVerifyOtpBtn').addEventListener('click', function () {
      var entered = String(($('admOtpInput') && $('admOtpInput').value) || '').trim();
      if (!pendingOtpState) { toast(M('otpInvalid')); return; }
      if (Date.now() > pendingOtpState.expiresAt) {
        pendingOtpState = null; if ($('admOtpVerifyBox')) $('admOtpVerifyBox').classList.add('hidden');
        showConfirmationBanner(otpSection, M('otpExpired'), false); toast(M('otpExpired')); return;
      }
      if (entered !== pendingOtpState.code) { showConfirmationBanner(otpSection, M('otpInvalid'), false); toast(M('otpInvalid')); return; }
      S.adminPin = pendingOtpState.newPin; pendingOtpState = null;
      if ($('admNewPin')) $('admNewPin').value = ''; if ($('admOtpInput')) $('admOtpInput').value = '';
      if ($('admOtpVerifyBox')) $('admOtpVerifyBox').classList.add('hidden');
      save(); pushAdminPinToFirebase(S.adminPin, S.adminEmail); renderAdmin();
      showConfirmationBanner(otpSection, 'OTP सत्यापित! नया एडमिन पासवर्ड सेव और सभी डिवाइस के लिए सिंक हो गया है।', true); toast(M('adminPinSaved'));
    });
  }
  function promptAdminAccess() {
    syncGlobalDataNow();
    openModal({
      title: T('adminTitle'), body: '<p>' + esc(T('adminPinPrompt')) + '</p>', text: '', readonly: false, ok: T('login'),
      onOk: function (val) {
        if (String(val || '').trim() === String(S.adminPin || '').trim()) { S.session = { mode: 'admin', at: Date.now() }; save(); show(8); }
        else toast(M('adminBadPin'));
      }
    });
  }
  function renderAdmin() {
    ensureAdminOtpAndCodeControls();
    var total = S.voters.filter(function (v) { return v.status !== 'Deleted'; }).length;
    var voted = S.voters.filter(function (v) { return v.status === 'Voted'; }).length;
    $('admTotal').textContent = num(total); $('admVoted').textContent = num(voted); $('admReqCount').textContent = num(S.requests.length);
    $('admSheetUrl').value = S.sheetUrl || '';
    $('admDataMeta').textContent = num(total) + ' ' + T('voterRecords') + ' · ' + T('lastSync') + ': ' + (S.lastSync ? timeS(S.lastSync) : '—');
    $('admCand').value = S.slip.cand || ''; $('admPost').value = S.slip.post || ''; $('admFooter').value = S.slip.footer || '';
    if ($('admCodeInfo')) $('admCodeInfo').textContent = 'Current Admin Code: ' + S.adminPin + ' · OTP Email: ' + (S.adminEmail || EMAILJS_CONFIG.defaultAdminEmail);
    if ($('setShowCand')) $('setShowCand').checked = !!S.slip.showCand;
    if ($('setHelpline')) { $('setHelpline').value = S.slip.helpline || ''; $('callHelpline').href = S.slip.helpline ? 'tel:' + S.slip.helpline.replace(/[^\d+]/g, '') : '#'; }
    var listEl = $('admReqList');
    if (!S.requests.length) listEl.innerHTML = '<p class="muted">' + esc(T('adminNoReq')) + '</p>';
    else listEl.innerHTML = S.requests.map(function (r, idx) {
      var stClass = r.status === 'Approved' ? 'badge-ok' : 'badge-warn';
      var stLabel = r.status === 'Approved' ? T('approved') : r.status === 'Rejected' ? T('rejected') : T('pending');
      return '<div class="req-item"><div class="req-head"><b>' + esc(r.name) + '</b><span class="badge ' + stClass + '">' + esc(stLabel) + '</span></div><div class="vmeta">' + esc(r.mobile) + ' · ' + esc(r.email || '') + ' · ' + esc(T('booth')) + ' ' + esc(r.booth) + ' · ' + esc(T('ward')) + ' ' + esc(r.ward) + ' · ' + esc(r.desk) + '</div><div class="req-actions"><button type="button" class="btn btn-primary" data-req-act="Approved" data-req-idx="' + idx + '">' + esc(T('approve')) + '</button><button type="button" class="btn btn-warn" data-req-act="Rejected" data-req-idx="' + idx + '">' + esc(T('reject')) + '</button></div></div>';
    }).join('');
  }

  function bindEvents() {
    if ($('backBtn')) $('backBtn').addEventListener('click', function () {
      if (cur === 5) show(4); else if (cur === 2) show(1); else if (cur === 8) show(hasValidSession() ? 7 : 1); else show(4);
    });
    qsa('#bottomNav [data-go]').forEach(function (b) { b.addEventListener('click', function () { show(Number(b.dataset.go)); }); });
    qsa('#turnoutSubTabs [data-ttab]').forEach(function (b) { b.addEventListener('click', function () { turnoutTab = b.dataset.ttab; renderTurnout(); }); });
    qsa('.lang-btn, #setLang [data-lang]').forEach(function (b) { b.addEventListener('click', function () { S.lang = b.dataset.lang; save(); applyI18n(); refresh(); }); });
    if ($('homeThemeBtn')) $('homeThemeBtn').addEventListener('click', openThemeModal);
    if ($('openThemeFromSettingsBtn')) $('openThemeFromSettingsBtn').addEventListener('click', openThemeModal);
    if ($('themeModalCloseTop')) $('themeModalCloseTop').addEventListener('click', closeThemeModal);
    if ($('themeModalDone')) $('themeModalDone').addEventListener('click', closeThemeModal);
    if ($('themeModal')) $('themeModal').addEventListener('click', function (e) { if (e.target === $('themeModal')) closeThemeModal(); });
    qsa('#modeRow [data-mode]').forEach(function (b) { b.addEventListener('click', function () { S.theme.mode = b.dataset.mode; save(); applyTheme(); }); });
    qsa('#familyRow [data-family]').forEach(function (b) { b.addEventListener('click', function () { S.theme.family = b.dataset.family; save(); applyTheme(); }); });

    if ($('loginForm')) $('loginForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var contact = String(($('loginId') && $('loginId').value) || '').trim();
      var pass = String(($('loginPassword') && $('loginPassword').value) || '').trim();
      var okMob = /^\d{10}$/.test(contact), okEm = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
      if (!okMob && !okEm) { setLoginError(M('loginErr')); toast(M('loginErr')); return; }
      var runLoginCheck = function () {
        var req = findAgentRequest(contact);
        if (!req) { setLoginError(M('notRegisteredErr')); toast(M('notRegisteredErr')); return; }
        if (req.status !== 'Approved') { setLoginError(M('notApprovedErr')); toast(M('notApprovedErr')); return; }
        if (req.password && pass !== String(req.password)) { setLoginError(M('badPassErr')); toast(M('badPassErr')); return; }
        setLoginError('');
        S.session = { mode: 'agent', contact: contact, at: Date.now() };
        S.agent = req.name || contact;
        if (req.booth) S.booth = req.booth;
        if (req.ward) S.ward = String(req.ward);
        if (req.desk) registerTableName(req.desk);
        save(); show(3);
      };
      if (isOnline()) syncGlobalDataNow().then(runLoginCheck); else runLoginCheck();
    });

    if ($('forgotPassBtn')) $('forgotPassBtn').addEventListener('click', openForgotPasswordModal);
    if ($('otpModalClose')) $('otpModalClose').addEventListener('click', closeOtpModal);
    if ($('otpResendBtn')) $('otpResendBtn').addEventListener('click', openForgotPasswordModal);
    if ($('otpSubmitBtn')) $('otpSubmitBtn').addEventListener('click', function () {
      if (!forgotOtpState) { toast(M('otpInvalid')); return; }
      if (!forgotOtpState.verified) {
        if (Date.now() > forgotOtpState.expiresAt) {
          if ($('otpModalStatus')) $('otpModalStatus').textContent = M('otpExpired');
          toast(M('otpExpired')); return;
        }
        var entered = String(($('otpModalInput') && $('otpModalInput').value) || '').trim();
        if (entered !== forgotOtpState.code) {
          if ($('otpModalStatus')) $('otpModalStatus').textContent = M('otpInvalid');
          toast(M('otpInvalid')); return;
        }
        forgotOtpState.verified = true;
        if ($('otpResetPassFields')) $('otpResetPassFields').classList.remove('hidden');
        if ($('otpModalStatus')) $('otpModalStatus').textContent = 'OTP सत्यापित! अब नीचे नया पासवर्ड डालें।';
        if ($('otpSubmitBtn')) $('otpSubmitBtn').textContent = 'नया पासवर्ड सेव करें';
        return;
      }
      var p1 = String(($('otpNewPass') && $('otpNewPass').value) || '').trim();
      var p2 = String(($('otpConfirmPass') && $('otpConfirmPass').value) || '').trim();
      if (p1.length < 6 || p1 !== p2) {
        if ($('otpModalStatus')) $('otpModalStatus').textContent = M('passMismatch');
        toast(M('passMismatch')); return;
      }
      var req = findAgentRequest(forgotOtpState.contact);
      if (req) {
        req.password = p1; save(); pushAgentRequestsToFirebase();
      }
      forgotOtpState = null; closeOtpModal();
      setLoginError(''); toast(M('passUpdated'));
    });

    if ($('demoBtn')) {
      $('demoBtn').classList.add('hidden');
      $('demoBtn').addEventListener('click', function (e) { e.preventDefault(); toast(M('notRegisteredErr')); });
    }
    if ($('goReg')) $('goReg').addEventListener('click', function (e) { e.preventDefault(); show(2); });
    if ($('openAdminLoginBtn')) $('openAdminLoginBtn').addEventListener('click', promptAdminAccess);
    if ($('openAdminSettingsBtn')) $('openAdminSettingsBtn').addEventListener('click', promptAdminAccess);

    if ($('regForm')) $('regForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = ($('regName').value || '').trim(), mob = ($('regMobile').value || '').trim(), em = ($('regEmail').value || '').trim();
      var p1 = ($('regPassword') ? $('regPassword').value : '').trim(), p2 = ($('regConfirmPassword') ? $('regConfirmPassword').value : '').trim();
      var ref = ($('regRef').value || '').trim(), cand = ($('regCand').value || '').trim(), post = ($('regPost').value || '').trim();
      var booth = ($('regBooth').value || '').trim(), ward = ($('regWard').value || '').trim();
      var rawDesk = ($('regDeskName') ? $('regDeskName').value : 'A').trim();
      var desk = /^table\s+/i.test(rawDesk) ? rawDesk : ('Table ' + rawDesk);
      if (!name || !/^\d{10}$/.test(mob) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) || !ref || !cand || !post || !booth || !ward) { toast(M('regErr')); return; }
      if (p1.length < 6 || p1 !== p2) { toast(M('passMismatch')); return; }
      var newReq = { id: 'REQ-' + Date.now(), date: new Date().toISOString().slice(0, 10), name: name, mobile: mob, email: em, password: p1, ref: ref, cand: cand, post: post, booth: booth, ward: ward, desk: desk, status: 'Pending' };
      S.requests.push(newReq); registerTableName(desk); S.agent = name; save(); pushAgentRequestsToFirebase();
      $('regStatus').textContent = 'Pending'; $('regStatus').className = 'badge badge-warn';
      showConfirmationBanner($('regStatus') && $('regStatus').parentNode ? $('regStatus').parentNode : $('regForm'), 'धन्यवाद ' + name + '! आपकी रजिस्ट्रेशन रिक्वेस्ट सबमिट हो गई है और सिंक कर दी गई है। स्थिति: Pending।', true);
      toast(M('regOk'));
    });

    if ($('boothSelect')) $('boothSelect').addEventListener('change', function () {
      S.booth = this.value; S.ward = ''; ensureSingleWard(); syncDraftFromActive(); save();
      if (S.roomConnected) { listeningRoomCode = ''; bindRoomListener(); } renderBooth();
    });
    if ($('wardChips')) $('wardChips').addEventListener('click', function (e) { var btn = e.target.closest('[data-ward]'); if (!btn) return; S.ward = String(btn.dataset.ward); syncDraftFromActive(); save(); renderBooth(); });
    if ($('quickWardBar')) $('quickWardBar').addEventListener('click', function (e) { var btn = e.target.closest('[data-qw]'); if (!btn) return; S.ward = String(btn.dataset.qw); syncDraftFromActive(); save(); $('barTitle').textContent = barTitle(); renderSearch(); });
    if ($('openSearchBtn')) $('openSearchBtn').addEventListener('click', function () { show(4); });
    if ($('searchInput')) $('searchInput').addEventListener('input', function () { ui.query = this.value || ''; renderSearch(); });
    if ($('filterToggleBtn')) $('filterToggleBtn').addEventListener('click', function (e) { e.stopPropagation(); ui.panelOpen = !ui.panelOpen; if (ui.panelOpen) syncDraftFromActive(); renderFilterPanel(); });
    if ($('searchFilterPanel')) $('searchFilterPanel').addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', function () { if (ui.panelOpen) { ui.panelOpen = false; renderFilterPanel(); } });
    if ($('clearFiltersBtn')) $('clearFiltersBtn').addEventListener('click', function () { ui.draftStatus = 'all'; ui.draftAge = 'all'; ui.draftGender = 'all'; renderFilterPanel(); });
    if ($('applyFiltersBtn')) $('applyFiltersBtn').addEventListener('click', function () {
      if (ui.draftWard !== '') { S.ward = String(ui.draftWard); save(); }
      ui.status = ui.draftStatus; ui.age = ui.draftAge; ui.gender = ui.draftGender; ui.panelOpen = false; $('barTitle').textContent = barTitle(); renderSearch();
    });
    if ($('statusChips')) $('statusChips').addEventListener('click', function (e) { var btn = e.target.closest('[data-st]'); if (!btn) return; ui.draftStatus = btn.dataset.st; renderFilterPanel(); });
    if ($('wardFilterChips')) $('wardFilterChips').addEventListener('click', function (e) { var btn = e.target.closest('[data-wf]'); if (!btn) return; ui.draftWard = String(btn.dataset.wf); renderFilterPanel(); });
    if ($('ageFilterChips')) $('ageFilterChips').addEventListener('click', function (e) { var btn = e.target.closest('[data-af]'); if (!btn) return; ui.draftAge = btn.dataset.af; renderFilterPanel(); });
    if ($('genderFilterChips')) $('genderFilterChips').addEventListener('click', function (e) { var btn = e.target.closest('[data-gf]'); if (!btn) return; ui.draftGender = btn.dataset.gf; renderFilterPanel(); });

    if ($('voterList')) $('voterList').addEventListener('click', function (e) {
      var mk = e.target.closest('[data-mark]'); if (mk) { e.stopPropagation(); mark(mk.dataset.mark); return; }
      var card = e.target.closest('[data-open]'); if (card) { ui.voterId = card.dataset.open; show(5); }
    });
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
    if ($('showRoomBtn')) $('showRoomBtn').addEventListener('click', function () {
      var code = generateRoomCode(); connectToRoomCode(code, true); S.lastSync = Date.now(); save(); renderSettings(); toast(M('newRoomMsg') + ' ' + code);
    });
    if ($('connectRoomBtn')) $('connectRoomBtn').addEventListener('click', function () {
      if (S.roomConnected) { disconnectRoom(false); return; }
      var inp = $('roomCodeInput'), typed = inp ? inp.value : '', code = connectToRoomCode(typed || currentRoomCode(), true);
      if (!code) { toast(M('enterRoomErr')); return; } syncNow(); renderSettings(); toast(M('connInfo') + ' ' + code + ' (' + S.desk + ')');
    });
    if ($('setLock')) $('setLock').addEventListener('change', function () { S.lock = this.checked; save(); renderSettings(); });
    if ($('setOffline')) $('setOffline').addEventListener('change', function () {
      S.forceOffline = this.checked; save(); setBadge(); renderSettings();
      if (!S.forceOffline) { bindGlobalFirebaseSync(); if (S.roomConnected) bindRoomListener(); if (S.queue.length) syncNow(); }
    });
    if ($('setUndo')) $('setUndo').addEventListener('change', function () { S.undoOn = this.checked; save(); });
    if ($('exportWaBtn')) $('exportWaBtn').addEventListener('click', function () { openModal({ title: T('exportWa'), text: exportTicks(), readonly: true, ok: null }); });
    if ($('importWaBtn')) $('importWaBtn').addEventListener('click', function () { openModal({ title: T('importWa'), body: '<p>' + esc(T('importWa')) + '</p>', text: '', readonly: false, ok: T('connect'), onOk: function (val) { importTicks(val); } }); });

    if ($('admReloadSheetBtn')) $('admReloadSheetBtn').addEventListener('click', function () { loadFromSheetUrl($('admSheetUrl').value); });
    if ($('admExportCsvBtn')) $('admExportCsvBtn').addEventListener('click', exportVotersCSV);
    if ($('csvInput')) $('csvInput').addEventListener('change', function () {
      var file = this.files && this.files[0]; if (!file) return;
      var reader = new FileReader();
      reader.onload = function () { var rows = votersFromCSV(reader.result); if (!rows.length) { toast(M('loadErr')); return; } setVoters(mergeSheetVoters(rows, S.voters)); toast(M('loaded') + ' ' + rows.length); refresh(); };
      reader.readAsText(file, 'UTF-8'); this.value = '';
    });
    if ($('admReqList')) $('admReqList').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-req-act]'); if (!btn) return;
      var idx = Number(btn.dataset.reqIdx);
      if (S.requests[idx]) {
        S.requests[idx].status = btn.dataset.reqAct; save(); pushAgentRequestsToFirebase(); renderAdmin();
        showConfirmationBanner($('admReqList').parentNode || $('admReqList'), 'रिक्वेस्ट (' + S.requests[idx].name + ') का स्टेटस "' + S.requests[idx].status + '" अपडेट व सिंक कर दिया गया है।', true); toast(M('saved'));
      }
    });
    if ($('admSaveSlipBtn')) $('admSaveSlipBtn').addEventListener('click', function () {
      S.slip.cand = ($('admCand').value || '').trim(); S.slip.post = ($('admPost').value || '').trim(); S.slip.footer = ($('admFooter').value || '').trim(); save();
      showConfirmationBanner($('admSaveSlipBtn').parentNode || $('admSaveSlipBtn'), 'उम्मीदवार व पर्ची सेटिंग सफलतापूर्वक सेव हो गई है।', true); toast(M('saved'));
    });
    if ($('admSavePinBtn')) $('admSavePinBtn').addEventListener('click', function () {
      ensureAdminOtpAndCodeControls();
      var p = ($('admNewPin').value || '').trim(), secHost = $('admOtpSection') ? $('admOtpSection').parentNode : $('admSavePinBtn').parentNode;
      if (p.length < 4) { showConfirmationBanner(secHost, M('adminPinFormat'), false); toast(M('adminPinFormat')); return; }
      if (!isOnline()) { showConfirmationBanner(secHost, 'OTP भेजने के लिए इंटरनेट कनेक्शन आवश्यक है।', false); toast(M('offlineQ')); return; }
      $('admSavePinBtn').disabled = true; showConfirmationBanner(secHost, 'ईमेल पर OTP भेजा जा रहा है… कृपया प्रतीक्षा करें।', true);
      sendAdminPasswordOtp(p, S.adminEmail).then(function (info) {
        $('admSavePinBtn').disabled = false;
        if ($('admOtpVerifyBox')) $('admOtpVerifyBox').classList.remove('hidden');
        if ($('admOtpHint')) $('admOtpHint').textContent = 'OTP ' + info.toEmail + ' पर भेजा गया है (10 मिनट तक मान्य)।';
        if ($('admOtpInput')) $('admOtpInput').focus();
        showConfirmationBanner(secHost, M('otpSent') + ' (' + info.toEmail + ') — नीचे OTP डालकर कन्फ़र्म करें।', true); toast(M('otpSent'));
      }).catch(function (err) {
        $('admSavePinBtn').disabled = false;
        showConfirmationBanner(secHost, M('otpErr') + ' [' + formatEmailJsError(err) + ']', false); toast(M('otpErr'));
      });
    });

    if ($('admOpenSearchBtn')) $('admOpenSearchBtn').addEventListener('click', function () { S.session = { mode: 'admin', at: Date.now() }; save(); show(4); });
    if ($('admResetBtn')) $('admResetBtn').addEventListener('click', function () { $('resetBtn').click(); });
    if ($('logoutBtn')) $('logoutBtn').addEventListener('click', function () { disconnectRoom(true); S.session = null; save(); show(1); });
    if ($('resetBtn')) $('resetBtn').addEventListener('click', function () {
      openModal({ title: T('reset'), body: '<p>' + esc(M('confirmReset')) + '</p>', ok: T('reset'), onOk: function () { disconnectRoom(true); localStorage.removeItem(KEY); S = defaults(); save(); applyTheme(); applyI18n(); show(1); } });
    });
    if ($('modalClose')) $('modalClose').addEventListener('click', closeModal);
    if ($('modalOk')) $('modalOk').addEventListener('click', function () { var fn = modalOk, val = $('modalText').value; closeModal(); if (fn) fn(val); });
    window.addEventListener('online', function () { setBadge(); if (S.queue.length) syncNow(); });
    window.addEventListener('offline', setBadge);
    window.addEventListener('beforeunload', function () { if (S.roomConnected) disconnectRoom(true); });
  }

  load(); applyTheme(); applyI18n(); bindEvents(); initBoothFirebase(); initEmailJsClient();
  if (isOnline()) { bindGlobalFirebaseSync(); syncGlobalDataNow(); if (S.roomConnected) bindRoomListener(); }
  show(0);
  if (!S.voters.length && S.sheetUrl && isOnline()) loadFromSheetUrl(S.sheetUrl);
  setTimeout(function () {
    if (S.session && S.session.mode === 'admin') show(4);
    else if (hasValidSession()) show(3);
    else { S.session = null; save(); show(1); }
  }, 900);
})();
