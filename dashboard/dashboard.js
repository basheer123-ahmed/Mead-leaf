// MedLeaf AI — Dedicated Dashboard Controller

const API_BASE = (window.location.port === '4000' || window.location.port === '5173')
  ? ''
  : ((window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:4000' : '');

let activeTab = 'tab-overview';

// Universal Image Compression + 64-d Visual Feature Extraction
window.extractImageFeaturesAndCompress = function(file, maxWidth = 1024, maxHeight = 1024, quality = 0.85) {
  return new Promise((resolve) => {
    if (!file) return resolve({ dataUrl: null, visualStats: null, visualFeatures: null });
    const processLoadedImg = (img, cleanupUrl) => {
      try {
        let w = img.width || 640;
        let h = img.height || 480;
        if (w > maxWidth || h > maxHeight) {
          if (w > h) {
            h = Math.round((h * maxWidth) / w);
            w = maxWidth;
          } else {
            w = Math.round((w * maxHeight) / h);
            h = maxHeight;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        let visualStats = null;
        let visualFeatures = null;
        try {
          const S = 48;
          const sCanvas = document.createElement('canvas');
          sCanvas.width = S;
          sCanvas.height = S;
          const sCtx = sCanvas.getContext('2d');
          sCtx.drawImage(canvas, 0, 0, S, S);
          const px = sCtx.getImageData(0, 0, S, S).data;

          const lum = new Float64Array(S * S);
          for (let i = 0; i < S * S; i++) {
            const p = i * 4;
            lum[i] = (0.299 * px[p] + 0.587 * px[p + 1] + 0.114 * px[p + 2]) / 255;
          }

          const vec = new Array(64).fill(0);
          const hueBins = new Array(12).fill(0);
          const svBins = new Array(8).fill(0);
          const grayHist = new Array(8).fill(0);
          let hueTotal = 0, cR = 0, cG = 0, cB = 0, cR2 = 0, cG2 = 0, cB2 = 0;
          let mR = 0, mG = 0, mB = 0, inR = 0, inG = 0, inB = 0;
          let innerN = 0, ringN = 0, borderLum = 0, borderSat = 0, borderN = 0;
          let greenC = 0, deepGreenC = 0, yellowGreenC = 0;
          let warmBrownC = 0, russetC = 0, creamC = 0, darkC = 0;
          let satSum = 0, hueCos = 0, hueSin = 0;
          const roiN = 1296;

          for (let y = 0; y < S; y++) {
            for (let x = 0; x < S; x++) {
              const i = y * S + x;
              const p = i * 4;
              const r = px[p], g = px[p + 1], b = px[p + 2];
              const rf = r / 255, gf = g / 255, bf = b / 255;
              const mx = Math.max(rf, gf, bf);
              const mn = Math.min(rf, gf, bf);
              const dl = mx - mn;
              const sat = mx <= 0.0001 ? 0 : dl / mx;
              const val = mx;

              if (y < 6 || y >= 42 || x < 6 || x >= 42) {
                borderLum += lum[i];
                borderSat += sat;
                borderN++;
                continue;
              }

              cR += rf; cG += gf; cB += bf;
              cR2 += rf * rf; cG2 += gf * gf; cB2 += bf * bf;

              if (y >= 16 && y < 32 && x >= 16 && x < 32) {
                inR += rf; inG += gf; inB += bf;
                innerN++;
              } else {
                mR += rf; mG += gf; mB += bf;
                ringN++;
              }

              satSum += sat;
              grayHist[Math.min(7, Math.max(0, Math.floor(lum[i] * 8)))]++;
              const satGrp = sat > 0.30 ? 1 : 0;
              const valGrp = Math.min(3, Math.max(0, Math.floor(val * 4)));
              svBins[satGrp * 4 + valGrp]++;

              if (g > r * 1.04 && g > b * 1.06 && g > 35) {
                greenC++;
                if (g < 110 && r < 95) deepGreenC++;
                if (r > g * 0.72) yellowGreenC++;
              }
              if (r >= g && g >= b && r > 65 && (r - b) > 15) {
                warmBrownC++;
                if (r > 130 && g < 105 && b < 75) russetC++;
              }
              if (r > 165 && g > 140 && b > 90 && Math.abs(r - g) < 48) creamC++;
              if ((r + g + b) < 195) darkC++;

              if (sat > 0.12 && val > 0.08 && dl > 0.0001) {
                let hue = 0;
                if (mx === rf) hue = 60 * (((gf - bf) / dl) % 6);
                else if (mx === gf) hue = 60 * (((bf - rf) / dl) + 2);
                else hue = 60 * (((rf - gf) / dl) + 4);
                if (hue < 0) hue += 360;
                const hBin = Math.min(11, Math.max(0, Math.floor(hue / 30)));
                hueBins[hBin]++;
                hueTotal++;
                const rad = (hue * Math.PI) / 180;
                hueCos += sat * Math.cos(rad);
                hueSin += sat * Math.sin(rad);
              }
            }
          }

          for (let i = 0; i < 12; i++) vec[i] = Number((hueTotal > 0 ? hueBins[i] / hueTotal : 0).toFixed(4));
          for (let i = 0; i < 8; i++) vec[12 + i] = Number((svBins[i] / roiN).toFixed(4));
          vec[20] = Number((inR / Math.max(1, innerN)).toFixed(4));
          vec[21] = Number((inG / Math.max(1, innerN)).toFixed(4));
          vec[22] = Number((inB / Math.max(1, innerN)).toFixed(4));
          vec[23] = Number((mR / Math.max(1, ringN)).toFixed(4));
          vec[24] = Number((mG / Math.max(1, ringN)).toFixed(4));
          vec[25] = Number((mB / Math.max(1, ringN)).toFixed(4));
          const meanR = cR / roiN, meanG = cG / roiN, meanB = cB / roiN;
          vec[26] = Number(Math.sqrt(Math.max(0, cR2 / roiN - meanR * meanR)).toFixed(4));
          vec[27] = Number(Math.sqrt(Math.max(0, cG2 / roiN - meanG * meanG)).toFixed(4));
          vec[28] = Number(Math.sqrt(Math.max(0, cB2 / roiN - meanB * meanB)).toFixed(4));
          for (let i = 0; i < 8; i++) vec[29 + i] = Number((grayHist[i] / roiN).toFixed(4));

          const gradHist = new Array(8).fill(0);
          const dirHist = new Array(4).fill(0);
          let lapSum = 0, fgVsBorder = 0, edgeCount = 0, gN = 0;
          const meanBorderLum = borderLum / Math.max(1, borderN);
          const meanBorderSat = borderSat / Math.max(1, borderN);
          const meanRoiLum = 0.299 * meanR + 0.587 * meanG + 0.114 * meanB;

          for (let y = 7; y < 41; y++) {
            for (let x = 7; x < 41; x++) {
              const l = (yy, xx) => lum[yy * S + xx];
              const gx = (-l(y - 1, x - 1) - 2 * l(y, x - 1) - l(y + 1, x - 1)) + (l(y - 1, x + 1) + 2 * l(y, x + 1) + l(y + 1, x + 1));
              const gy = (-l(y - 1, x - 1) - 2 * l(y - 1, x) - l(y - 1, x + 1)) + (l(y + 1, x - 1) + 2 * l(y + 1, x) + l(y + 1, x + 1));
              const mag = Math.min(1.5, Math.sqrt(gx * gx + gy * gy)) / 1.5;
              const lap = Math.abs(4 * l(y, x) - l(y - 1, x) - l(y + 1, x) - l(y, x - 1) - l(y, x + 1));
              lapSum += lap;
              if (Math.abs(l(y, x) - meanBorderLum) > 0.12) fgVsBorder++;
              gradHist[Math.min(7, Math.max(0, Math.floor(mag * 8)))]++;
              if (mag > 0.12) {
                edgeCount++;
                let ang = (Math.atan2(gy, gx) * 180) / Math.PI;
                if (ang < 0) ang += 180;
                dirHist[Math.min(3, Math.max(0, Math.floor(ang / 45)))]++;
              }
              gN++;
            }
          }

          for (let i = 0; i < 8; i++) vec[37 + i] = Number((gradHist[i] / gN).toFixed(4));
          for (let i = 0; i < 4; i++) vec[45 + i] = Number((dirHist[i] / Math.max(1, edgeCount)).toFixed(4));
          vec[49] = Number(Math.abs(meanRoiLum - meanBorderLum).toFixed(4));
          vec[50] = Number(Math.abs((satSum / roiN) - meanBorderSat).toFixed(4));
          vec[51] = Number((fgVsBorder / gN).toFixed(4));
          vec[52] = Number((satSum / roiN).toFixed(4));
          vec[53] = Number((greenC / roiN).toFixed(4));
          vec[54] = Number((deepGreenC / roiN).toFixed(4));
          vec[55] = Number((yellowGreenC / roiN).toFixed(4));
          vec[56] = Number((warmBrownC / roiN).toFixed(4));
          vec[57] = Number((russetC / roiN).toFixed(4));
          vec[58] = Number((creamC / roiN).toFixed(4));
          vec[59] = Number((darkC / roiN).toFixed(4));
          vec[60] = Number((edgeCount / gN).toFixed(4));
          vec[61] = Number(Math.min(1, (lapSum / gN) * 3).toFixed(4));
          vec[62] = Number((hueTotal > 0 ? (hueCos / roiN) * 0.5 + 0.5 : 0.5).toFixed(4));
          vec[63] = Number((hueTotal > 0 ? (hueSin / roiN) * 0.5 + 0.5 : 0.5).toFixed(4));

          visualFeatures = vec;
          visualStats = {
            greenRatio: vec[53],
            warmBrownRatio: vec[56],
            darkSeedRatio: vec[59],
            creamIvoryRatio: vec[58]
          };
        } catch (err) {}

        const outUrl = canvas.toDataURL('image/jpeg', quality);
        if (cleanupUrl) {
          try { URL.revokeObjectURL(cleanupUrl); } catch (e) {}
        }
        resolve({ dataUrl: outUrl, visualStats, visualFeatures });
      } catch (outerErr) {
        if (cleanupUrl) {
          try { URL.revokeObjectURL(cleanupUrl); } catch (e) {}
        }
        resolve({ dataUrl: null, visualStats: null, visualFeatures: null });
      }
    };

    if (typeof URL !== 'undefined' && URL.createObjectURL) {
      const objUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => processLoadedImg(img, objUrl);
      img.onerror = () => {
        try { URL.revokeObjectURL(objUrl); } catch (e) {}
        const r = new FileReader();
        r.onload = (ev) => resolve({ dataUrl: ev.target.result, visualStats: null, visualFeatures: null });
        r.onerror = () => resolve({ dataUrl: null, visualStats: null, visualFeatures: null });
        r.readAsDataURL(file);
      };
      img.src = objUrl;
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => processLoadedImg(img, null);
      img.onerror = () => resolve({ dataUrl: e.target.result, visualStats: null, visualFeatures: null });
      img.src = e.target.result;
    };
    reader.onerror = () => resolve({ dataUrl: null, visualStats: null, visualFeatures: null });
    reader.readAsDataURL(file);
  });
};

window.compressImageForInference = async function(file, maxWidth = 1024, maxHeight = 1024, quality = 0.85) {
  const res = await window.extractImageFeaturesAndCompress(file, maxWidth, maxHeight, quality);
  return res ? res.dataUrl : null;
};

// --- Authenticated User Context & Role-Based Access Control ---
let rawUser = localStorage.getItem('medleaf_user');
let isAuthenticatedSession = Boolean(rawUser);
let currentUser = { id: 'usr-demo', name: 'Guest User', email: '', role: 'user' };
if (rawUser) {
  try {
    currentUser = JSON.parse(rawUser);
    isAuthenticatedSession = Boolean(currentUser && currentUser.email);
  } catch (e) {
    isAuthenticatedSession = false;
  }
}
if (!currentUser.id) currentUser.id = 'usr-demo';
if (!currentUser.role) currentUser.role = 'user';

let lastIdentifiedPlantResult = null;

function getUserStorageKey(suffix) {
  return `medleaf_${suffix}_${currentUser.id}`;
}

function loadUserHistory() {
  const stored = localStorage.getItem(getUserStorageKey('history'));
  if (stored) {
    try { return JSON.parse(stored); } catch (e) {}
  }
  // Default sample scans only for pre-configured demo IDs, never for newly registered users
  if (currentUser.id === 'usr-demo' || currentUser.id === 'usr-1') {
    return [
      { id: 1, name: 'Tulsi (Holy Basil)', sci: 'Ocimum sanctum', type: 'Medicinal Leaf', conf: '98.4%', time: 'Today, 12:35 PM' },
      { id: 2, name: 'Almond (Tree Nut)', sci: 'Prunus dulcis', type: 'Tree Nut', conf: '99.1%', time: 'Yesterday, 04:15 PM' }
    ];
  }
  if (currentUser.id === 'usr-botanist') {
    return [
      { id: 3, name: 'Neem', sci: 'Azadirachta indica', type: 'Medicinal Leaf', conf: '99.2%', time: 'Today, 09:20 AM' }
    ];
  }
  if (currentUser.id === 'usr-practitioner') {
    return [
      { id: 4, name: 'Ashwagandha', sci: 'Withania somnifera', type: 'Medicinal Herb', conf: '97.6%', time: 'Yesterday, 02:45 PM' }
    ];
  }
  if (currentUser.id === 'usr-admin') {
    return [
      { id: 5, name: 'Brahmi', sci: 'Bacopa monnieri', type: 'Medicinal Leaf', conf: '98.8%', time: 'Today, 08:10 AM' }
    ];
  }
  return []; // Clean slate for new registered user accounts
}

function saveUserHistory(history) {
  localStorage.setItem(getUserStorageKey('history'), JSON.stringify(history));
}

function loadUserFavorites() {
  const stored = localStorage.getItem(getUserStorageKey('favorites'));
  if (stored) {
    try { return JSON.parse(stored); } catch (e) {}
  }
  if (currentUser.id === 'usr-demo' || currentUser.id === 'usr-1') {
    return [
      { name: 'Tulsi (Holy Basil)', sci: 'Ocimum sanctum', type: 'Medicinal Herb' }
    ];
  }
  if (currentUser.id === 'usr-botanist') {
    return [
      { name: 'Neem', sci: 'Azadirachta indica', type: 'Medicinal Herb' }
    ];
  }
  if (currentUser.id === 'usr-practitioner') {
    return [
      { name: 'Ashwagandha', sci: 'Withania somnifera', type: 'Medicinal Herb' }
    ];
  }
  return [];
}

function saveUserFavorites(favs) {
  localStorage.setItem(getUserStorageKey('favorites'), JSON.stringify(favs));
}

let plantList = [];
let nutList = [];
let scanHistory = loadUserHistory();
let savedFavorites = loadUserFavorites();

const ROLE_CONFIGS = {
  admin: {
    title: '👑 System Administrator',
    tag: 'Full Governance Access',
    color: '#6B21A8',
    bg: '#F3E8FF',
    icon: '👑',
    desc: 'Platform administration, cross-user scan audit feed, user role management, and global AI telemetry.'
  },
  botanist: {
    title: '🔬 Botanical Researcher',
    tag: 'Research Tier',
    color: '#047857',
    bg: '#ECFDF5',
    icon: '🔬',
    desc: 'Deep taxonomic morphology diagnostics, phytochemical profiles, and research specimen dossier export.'
  },
  practitioner: {
    title: '⚕️ Clinical Herbalist',
    tag: 'Clinical Practitioner',
    color: '#0369A1',
    bg: '#E0F2FE',
    icon: '⚕️',
    desc: 'Ayurvedic Pharmacopoeia (API) therapeutic formulations, Swarasa/Kwath dosage protocols, and contraindication alerts.'
  },
  user: {
    title: '🌱 Plant Explorer',
    tag: 'Explorer Tier',
    color: '#15803D',
    bg: '#DCFCE7',
    icon: '🌱',
    desc: 'Personal leaf identification, isolated scan history, traditional household preparations, and favorite bookmarks.'
  }
};

function syncUserProfileFields() {
  const initial = (currentUser.name || 'B').charAt(0).toUpperCase();
  const avatarEl = document.getElementById('user-avatar-initial');
  if (avatarEl) avatarEl.textContent = initial;
  const profInit = document.getElementById('profile-initial');
  if (profInit) profInit.textContent = initial;
  const dashName = document.getElementById('dash-user-name');
  if (dashName) dashName.textContent = currentUser.name || 'Botanist';
  const welcomeName = document.getElementById('welcome-user-name');
  if (welcomeName) welcomeName.textContent = (currentUser.name || 'Botanist').split(' ')[0];
  const profName = document.getElementById('profile-name');
  if (profName) profName.textContent = currentUser.name || 'Botanist';
  const profEmail = document.getElementById('profile-email');
  if (profEmail) profEmail.textContent = currentUser.email || 'user@medleaf.com';
  const profNameInp = document.getElementById('profile-name-input');
  if (profNameInp) profNameInp.value = currentUser.name || '';
  const profEmailInp = document.getElementById('profile-email-input');
  if (profEmailInp) profEmailInp.value = currentUser.email || '';
}

function applyUserRoleUI() {
  const role = currentUser.role || 'user';
  const cfg = ROLE_CONFIGS[role] || ROLE_CONFIGS.user;

  // Header & profile badges
  const roleBadge = document.getElementById('dash-user-role-badge');
  if (roleBadge) {
    roleBadge.textContent = cfg.title;
    roleBadge.style.color = cfg.color;
    roleBadge.style.background = cfg.bg;
  }

  const profileRolePill = document.getElementById('profile-role-pill');
  if (profileRolePill) {
    profileRolePill.textContent = cfg.title;
    profileRolePill.style.color = cfg.color;
    profileRolePill.style.background = cfg.bg;
  }

  const roleReadonly = document.getElementById('profile-role-readonly');
  if (roleReadonly) {
    roleReadonly.value = `${cfg.title} (${cfg.tag})`;
  }

  const profileUserId = document.getElementById('profile-user-id');
  if (profileUserId) {
    profileUserId.value = currentUser.id;
  }

  // Overview banner
  const bannerTitle = document.getElementById('role-banner-title');
  if (bannerTitle) bannerTitle.textContent = `${cfg.title} Privileges`;

  const bannerTag = document.getElementById('role-banner-tag');
  if (bannerTag) {
    bannerTag.textContent = cfg.tag;
    bannerTag.style.color = cfg.color;
    bannerTag.style.background = cfg.bg;
  }

  const bannerDesc = document.getElementById('role-banner-desc');
  if (bannerDesc) bannerDesc.textContent = cfg.desc;

  const roleUserIdBadge = document.getElementById('role-user-id-badge');
  if (roleUserIdBadge) roleUserIdBadge.textContent = currentUser.id;

  const roleAvatarIcon = document.getElementById('role-avatar-icon');
  if (roleAvatarIcon) {
    roleAvatarIcon.textContent = cfg.icon;
    roleAvatarIcon.style.background = cfg.bg;
    roleAvatarIcon.style.color = cfg.color;
  }

  // Role Permission Matrix Pills
  const permPills = document.getElementById('role-permissions-pills');
  if (permPills) {
    const rolePermLabels = {
      admin: ['Plants & Nuts Scan', 'Clinical Dosages', 'Research Export', 'Admin Governance'],
      botanist: ['Plants & Nuts Scan', 'Phytochemicals', 'Research Export'],
      practitioner: ['Plants & Nuts Scan', 'API Clinical Dosages', 'Contraindications'],
      user: ['Plants & Nuts Scan', 'Private History', 'Saved Favorites']
    };
    const items = rolePermLabels[role] || rolePermLabels.user;
    permPills.innerHTML = items.map(p =>
      `<span style="font-size: 0.72rem; font-weight: 700; padding: 0.2rem 0.55rem; border-radius: 999px; background: ${cfg.bg}; color: ${cfg.color}; border: 1px solid rgba(15,23,42,0.08);">✓ ${p}</span>`
    ).join('');
  }

  // Export Research Dossier button gated to botanist & admin
  const exportBtn = document.getElementById('btn-export-dossier');
  if (exportBtn) {
    exportBtn.style.display = (role === 'admin' || role === 'botanist') ? 'inline-flex' : 'none';
  }

  // Admin Navigation Visibility
  const navSectionAdmin = document.getElementById('nav-section-admin');
  const navItemAdmin = document.getElementById('nav-item-admin');
  if (role === 'admin') {
    if (navSectionAdmin) navSectionAdmin.style.display = 'block';
    if (navItemAdmin) navItemAdmin.style.display = 'flex';
  } else {
    if (navSectionAdmin) navSectionAdmin.style.display = 'none';
    if (navItemAdmin) navItemAdmin.style.display = 'none';
    if (activeTab === 'tab-admin') {
      window.switchTab('tab-overview');
    }
  }
}

window.exportCurrentPlantDossier = function() {
  if (!lastIdentifiedPlantResult) {
    alert('Please scan a plant specimen first to export its research dossier.');
    return;
  }
  const blob = new Blob([JSON.stringify(lastIdentifiedPlantResult, null, 2)], { type: 'application/json' });
  const urlObj = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = urlObj;
  a.download = `${(lastIdentifiedPlantResult.prediction?.commonName || 'specimen').toLowerCase().replace(/[^a-z0-9]/g, '_')}_dossier.json`;
  a.click();
  URL.revokeObjectURL(urlObj);
};

window.openDashAuthGate = function() {
  const gate = document.getElementById('dash-auth-gate');
  const closeBtn = document.getElementById('dash-auth-close-btn');
  if (gate) gate.style.display = 'flex';
  if (closeBtn) closeBtn.style.display = isAuthenticatedSession ? 'flex' : 'none';
  if (window.lucide) window.lucide.createIcons();
};

window.closeDashAuthGate = function() {
  if (!isAuthenticatedSession) return;
  const gate = document.getElementById('dash-auth-gate');
  if (gate) gate.style.display = 'none';
};

async function applyAuthenticatedSession(user, token) {
  currentUser = {
    id: user.id || `usr-${user.role || 'user'}`,
    name: user.name || 'Botanist User',
    email: user.email || '',
    role: user.role || 'user',
    permissions: user.permissions || []
  };
  isAuthenticatedSession = true;
  localStorage.setItem('medleaf_user', JSON.stringify(currentUser));
  if (token) localStorage.setItem('medleaf_token', token);

  scanHistory = loadUserHistory();
  savedFavorites = loadUserFavorites();
  syncUserProfileFields();
  applyUserRoleUI();
  renderHistoryTable();
  renderFavoritesGrid();
  updateCounters();
  await syncUserScansFromApi();
  await syncUserFavoritesFromApi();
  if (plantList.length) renderPlantsGrid(plantList);
  if (nutList.length) renderNutsGrid(nutList);
  if (currentUser.role === 'admin') {
    window.loadAdminData();
  }
  const gate = document.getElementById('dash-auth-gate');
  if (gate) gate.style.display = 'none';
  if (window.lucide) window.lucide.createIcons();
}

async function syncUserFavoritesFromApi() {
  try {
    const token = localStorage.getItem('medleaf_token') || '';
    const res = await fetch(`${API_BASE}/api/favorites?userId=${encodeURIComponent(currentUser.id)}`, {
      headers: {
        'x-user-id': currentUser.id,
        'x-user-role': currentUser.role,
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      }
    });
    if (res.ok) {
      const json = await res.json();
      if (json && Array.isArray(json.data)) {
        if (json.data.length > 0) {
          savedFavorites = json.data.map(f => ({
            id: f.id,
            plantId: f.plantId,
            name: f.commonName || f.plantId,
            sci: f.scientificName || 'Botanical Specimen',
            type: f.category || 'Verified Specimen'
          }));
          saveUserFavorites(savedFavorites);
          renderFavoritesGrid();
          updateCounters();
          if (plantList.length) renderPlantsGrid(plantList);
          if (nutList.length) renderNutsGrid(nutList);
        }
      }
    }
  } catch (e) {
    console.warn('Favorites sync notice:', e.message);
  }
}

async function syncUserScansFromApi() {
  try {
    const token = localStorage.getItem('medleaf_token') || '';
    const res = await fetch(`${API_BASE}/api/scans?userId=${currentUser.id}`, {
      headers: {
        'x-user-id': currentUser.id,
        'x-user-role': currentUser.role,
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      }
    });
    if (res.ok) {
      const json = await res.json();
      if (json && json.data && Array.isArray(json.data)) {
        if (json.data.length > 0) {
          scanHistory = json.data.map(s => ({
            id: s.id,
            name: s.plantName,
            sci: s.scientificName || '',
            type: s.category || 'Medicinal Leaf',
            conf: typeof s.confidence === 'number' ? `${(s.confidence * (s.confidence <= 1 ? 100 : 1)).toFixed(1)}%` : String(s.confidence),
            time: s.timestamp ? new Date(s.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent'
          }));
          saveUserHistory(scanHistory);
          renderHistoryTable();
          updateCounters();
        }
      }
    }
  } catch (e) {
    console.warn('Scan sync notice:', e.message);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (window.lucide) window.lucide.createIcons();

  syncUserProfileFields();
  applyUserRoleUI();

  if (!isAuthenticatedSession) {
    window.openDashAuthGate();
  }

  // Wire Dashboard Auth Gate Modal (Login / Register with Role)
  const tabLogin = document.getElementById('dash-tab-login');
  const tabReg = document.getElementById('dash-tab-register');
  const nameGrp = document.getElementById('dash-reg-name-group');
  const roleGrp = document.getElementById('dash-reg-role-group');
  const submitBtn = document.getElementById('dash-auth-submit-btn');
  const authForm = document.getElementById('dash-auth-form');
  const alertEl = document.getElementById('dash-auth-alert');
  let dashAuthMode = 'login';

  if (tabLogin && tabReg) {
    tabLogin.addEventListener('click', () => {
      dashAuthMode = 'login';
      tabLogin.style.background = '#FFFFFF';
      tabLogin.style.color = '#0F172A';
      tabReg.style.background = 'transparent';
      tabReg.style.color = '#475569';
      if (nameGrp) nameGrp.style.display = 'none';
      if (roleGrp) roleGrp.style.display = 'none';
      if (submitBtn) submitBtn.textContent = 'Sign In to Dashboard';
      if (alertEl) alertEl.style.display = 'none';
    });
    tabReg.addEventListener('click', () => {
      dashAuthMode = 'register';
      tabReg.style.background = '#FFFFFF';
      tabReg.style.color = '#0F172A';
      tabLogin.style.background = 'transparent';
      tabLogin.style.color = '#475569';
      if (nameGrp) nameGrp.style.display = 'block';
      if (roleGrp) roleGrp.style.display = 'block';
      if (submitBtn) submitBtn.textContent = 'Create Role Account';
      if (alertEl) alertEl.style.display = 'none';
    });
  }

  if (authForm) {
    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('dash-auth-email')?.value?.trim();
      const password = document.getElementById('dash-auth-password')?.value;
      const name = document.getElementById('dash-auth-name')?.value?.trim();
      const role = document.getElementById('dash-auth-role')?.value || 'user';
      if (!email || !password) return;

      const endpoint = dashAuthMode === 'login' ? `${API_BASE}/api/auth/login` : `${API_BASE}/api/auth/register`;
      const payload = dashAuthMode === 'login' ? { email, password } : { name, email, password, role };

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!data.success) {
          if (alertEl) {
            alertEl.style.display = 'block';
            alertEl.style.background = '#FEE2E2';
            alertEl.style.color = '#B91C1C';
            alertEl.textContent = data.message || 'Authentication failed.';
          }
          return;
        }
        if (dashAuthMode === 'login') {
          await applyAuthenticatedSession(data.user, data.token);
          if (alertEl) alertEl.style.display = 'none';
        } else {
          await applyAuthenticatedSession(data.user, data.token);
          if (alertEl) alertEl.style.display = 'none';
        }
      } catch (err) {
        if (alertEl) {
          alertEl.style.display = 'block';
          alertEl.style.background = '#FEE2E2';
          alertEl.style.color = '#B91C1C';
          alertEl.textContent = 'Could not reach authentication server.';
        }
      }
    });
  }

  // Universal Sidebar & Mobile Drawer Controller
  const sidebarToggleBtn = document.getElementById('sidebar-toggle-btn');
  const sidebarCloseBtn = document.getElementById('sidebar-close-btn');
  const sidebar = document.getElementById('dash-sidebar');
  const backdrop = document.getElementById('dash-sidebar-backdrop');
  const mainContent = document.querySelector('.dash-main');

  function isMobileViewport() {
    return window.innerWidth <= 1180 || ('ontouchstart' in window && window.innerWidth <= 1280);
  }

  function toggleSidebar() {
    if (isMobileViewport()) {
      if (sidebar && sidebar.classList.contains('mobile-open')) {
        closeSidebar();
      } else {
        openSidebar();
      }
    } else {
      if (sidebar) sidebar.classList.toggle('collapsed');
      if (mainContent) mainContent.classList.toggle('full-width');
    }
  }

  function openSidebar() {
    if (sidebar) sidebar.classList.add('mobile-open');
    if (backdrop) backdrop.classList.add('active');
  }

  function closeSidebar() {
    if (sidebar) {
      sidebar.classList.remove('mobile-open');
      sidebar.classList.remove('collapsed');
    }
    if (backdrop) backdrop.classList.remove('active');
    if (mainContent) mainContent.classList.remove('full-width');
  }

  if (sidebarToggleBtn) sidebarToggleBtn.addEventListener('click', toggleSidebar);
  if (sidebarCloseBtn) sidebarCloseBtn.addEventListener('click', closeSidebar);
  if (backdrop) backdrop.addEventListener('click', closeSidebar);

  // Auto-close drawer on mobile when clicking any navigation link
  document.querySelectorAll('.dash-nav-item').forEach(item => {
    item.addEventListener('click', () => {
      if (isMobileViewport()) closeSidebar();
    });
  });

  // Ensure closed on mobile touch screen initialization
  if (isMobileViewport()) {
    closeSidebar();
  }

  // Setup Sidebar Tab Navigation
  const navItems = document.querySelectorAll('.dash-nav-item[data-tab]');
  navItems.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-tab');
      switchTab(targetTab);
    });
  });

  // Logout button
  document.getElementById('dash-logout-btn').addEventListener('click', () => {
    localStorage.removeItem('medleaf_user');
    localStorage.removeItem('medleaf_token');
    window.location.href = '/';
  });

  // Fetch real dataset lists from Port 4000
  loadPlantsData();
  loadNutsData();

  // Render initial history and favorites
  renderHistoryTable();
  renderFavoritesGrid();
  updateCounters();

  // Sync latest scans & favorites from server if authenticated
  if (isAuthenticatedSession) {
    syncUserScansFromApi();
    syncUserFavoritesFromApi();
  }

  // Setup plant scan file upload
  setupPlantScanner();
  setupNutScanner();
});

window.switchTab = function(tabId) {
  if (typeof window.stopLiveCamera === 'function') {
    window.stopLiveCamera();
  }
  activeTab = tabId;

  // Guard admin tab
  if (tabId === 'tab-admin' && currentUser.role !== 'admin') {
    alert('Access Restricted: Administrator privileges required to access the Admin Console.');
    return;
  }

  // Update sidebar active state
  document.querySelectorAll('.dash-nav-item').forEach(b => {
    if (b.getAttribute('data-tab') === tabId) {
      b.classList.add('active');
    } else {
      b.classList.remove('active');
    }
  });

  // Update view panes
  document.querySelectorAll('.tab-pane').forEach(pane => {
    if (pane.id === tabId) {
      pane.classList.add('active');
    } else {
      pane.classList.remove('active');
    }
  });

  // Update Breadcrumb & Title
  const titles = {
    'tab-overview': 'Dashboard Overview',
    'tab-plant-scan': 'Identify Medicinal Plants',
    'tab-nut-scan': 'Identify Nuts & Dry Fruits',
    'tab-explore-plants': 'Medicinal Plant Explorer',
    'tab-explore-nuts': 'Tree Nuts Explorer',
    'tab-history': 'Scan History',
    'tab-favorites': 'Saved Favorites',
    'tab-profile': 'User Profile & Roles',
    'tab-admin': 'Admin Console & Role Management'
  };

  document.getElementById('dash-page-title').textContent = titles[tabId] || 'Dashboard';
  document.getElementById('dash-breadcrumb').textContent = `MedLeaf AI / ${titles[tabId] || 'Dashboard'}`;
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (tabId === 'tab-admin') {
    window.loadAdminData();
  }
};

async function loadPlantsData() {
  const grid = document.getElementById('dash-plants-grid');
  grid.innerHTML = '<div style="color: #6B7280; font-size: 0.9rem;">Connecting to verified botanical repository...</div>';

  try {
    const res = await fetch(`${API_BASE}/api/plants`);
    const json = await res.json();
    plantList = json.data || [];
    renderPlantsGrid(plantList);
  } catch(e) {
    grid.innerHTML = '<div style="color: #B45309;">Offline mode: using cached botanical species (164 classes available on server).</div>';
  }
}

function renderPlantsGrid(list) {
  const grid = document.getElementById('dash-plants-grid');
  if (!grid) return;
  if (!list.length) {
    grid.innerHTML = '<div style="color: #6B7280;">No species found.</div>';
    return;
  }

  const role = currentUser.role || 'user';
  const showResearchMeta = (role === 'botanist' || role === 'admin');
  const showClinicalMeta = (role === 'practitioner' || role === 'admin');

  grid.innerHTML = list.slice(0, 32).map(p => {
    const isFav = savedFavorites.some(f => f.name === p.commonName);
    const desc = p.traditionalUses || p.potentialHealthBenefits || p.description || 'Verified medicinal plant specimen.';
    const propsHtml = showResearchMeta && Array.isArray(p.medicinalProperties)
      ? `<div style="display:flex;flex-wrap:wrap;gap:0.3rem;margin-bottom:0.65rem;">${p.medicinalProperties.slice(0, 3).map(m => `<span style="font-size:0.7rem;background:#ECFDF5;color:#047857;padding:0.15rem 0.5rem;border-radius:6px;font-weight:700;">${m}</span>`).join('')}</div>`
      : '';
    const clinicalHtml = showClinicalMeta && p.precautions
      ? `<div style="font-size:0.76rem;color:#92400E;background:#FFFBEB;padding:0.45rem 0.65rem;border-radius:8px;margin-bottom:0.75rem;border:1px solid #FDE68A;"><strong>Safety:</strong> ${p.precautions.slice(0, 95)}${p.precautions.length > 95 ? '...' : ''}</div>`
      : '';

    return `
    <div style="background: #FFFFFF; border: 1.5px solid rgba(46,179,105,0.18); border-radius: 14px; padding: 1.25rem; display: flex; flex-direction: column; justify-content: space-between; transition: transform 0.2s ease;">
      <div>
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.5rem;">
          <span style="font-size: 0.72rem; font-weight: 700; color: #15803D; background: #DCFCE7; padding: 0.2rem 0.55rem; border-radius: 9999px;">${p.botanicalFamily || 'Medicinal Specimen'}</span>
          <button onclick="saveScanToFavorites('${(p.commonName || '').replace(/'/g, "\\'")}', '${(p.scientificName || '').replace(/'/g, "\\'")}', '${p.id || ''}', 'Medicinal Leaf')" style="background: none; border: none; cursor: pointer; color: ${isFav ? '#E11D48' : '#9CA3AF'};" title="${isFav ? 'Saved to Favorites' : 'Add to Favorites'}">
            <i data-lucide="heart" style="width: 16px; height: 16px; ${isFav ? 'fill: #E11D48;' : ''}"></i>
          </button>
        </div>
        <div style="font-weight: 800; color: #111827; font-size: 1.05rem; margin-bottom: 0.2rem;">${p.commonName}</div>
        <div style="font-style: italic; color: #15803D; font-size: 0.85rem; margin-bottom: 0.5rem;">${p.scientificName}</div>
        ${propsHtml}
        <p style="font-size: 0.82rem; color: #4B5563; line-height: 1.5; margin: 0 0 0.85rem;">${desc.slice(0, 145)}${desc.length > 145 ? '...' : ''}</p>
        ${clinicalHtml}
      </div>
      <button class="btn btn-secondary" onclick="switchTab('tab-plant-scan')" style="padding: 0.45rem 0.75rem; font-size: 0.8rem; justify-content: center; background: #F9FAFB;">
        <span>Scan Specimen</span>
      </button>
    </div>
    `;
  }).join('');

  if (window.lucide) window.lucide.createIcons();
}

async function loadNutsData() {
  const grid = document.getElementById('dash-nuts-grid');
  try {
    const res = await fetch(`${API_BASE}/api/nuts`);
    const json = await res.json();
    nutList = json.data || [];
    renderNutsGrid(nutList);
  } catch(e) {
    grid.innerHTML = '<div style="color: #6B7280;">Tree nut model classes ready.</div>';
  }
}

function renderNutsGrid(list) {
  const grid = document.getElementById('dash-nuts-grid');
  if (!grid) return;

  const role = currentUser.role || 'user';
  const showNutrition = (role === 'practitioner' || role === 'botanist' || role === 'admin');

  grid.innerHTML = list.map(n => {
    const isFav = savedFavorites.some(f => f.name === n.name);
    const metaHtml = showNutrition
      ? `<div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.75rem;">
          <span style="font-size:0.72rem;background:#FFFBEB;color:#B45309;padding:0.2rem 0.5rem;border-radius:6px;font-weight:700;">${n.calories || ''}</span>
          <span style="font-size:0.72rem;background:#ECFDF5;color:#047857;padding:0.2rem 0.5rem;border-radius:6px;font-weight:700;">Protein: ${n.protein || ''}</span>
        </div>`
      : '';

    return `
    <div style="background: #FFFFFF; border: 1.5px solid rgba(201,122,58,0.22); border-radius: 14px; padding: 1.25rem; display: flex; flex-direction: column; justify-content: space-between;">
      <div>
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.5rem;">
          <span style="font-size: 0.72rem; font-weight: 700; color: #B45309; background: #FEF3C7; padding: 0.2rem 0.55rem; border-radius: 9999px;">${n.scientificName || 'Trained CNN Class'}</span>
          <button onclick="saveScanToFavorites('${(n.name || '').replace(/'/g, "\\'")}', '${(n.scientificName || 'Tree Nut').replace(/'/g, "\\'")}', '${n.id || ''}', 'Tree Nut')" style="background: none; border: none; cursor: pointer; color: ${isFav ? '#E11D48' : '#9CA3AF'};" title="${isFav ? 'Saved to Favorites' : 'Add to Favorites'}">
            <i data-lucide="heart" style="width: 16px; height: 16px; ${isFav ? 'fill: #E11D48;' : ''}"></i>
          </button>
        </div>
        <div style="font-weight: 800; color: #111827; font-size: 1.15rem; margin-bottom: 0.25rem;">${n.name}</div>
        ${metaHtml}
        <p style="font-size: 0.82rem; color: #6B7280; line-height: 1.5; margin-bottom: 0.85rem;">${n.description}</p>
      </div>
      <button class="btn btn-primary" onclick="switchTab('tab-nut-scan')" style="padding: 0.45rem 0.75rem; font-size: 0.8rem; justify-content: center; width: 100%; background: #C97A3A; border-color: #C97A3A;">
        Test Recognition
      </button>
    </div>
    `;
  }).join('');

  if (window.lucide) window.lucide.createIcons();
}

// Direct File Selection & Instant AI Botanical Analysis
window.handleLeafFileSelected = async function(inputEl) {
  if (!inputEl || !inputEl.files || !inputEl.files[0]) return;
  const file = inputEl.files[0];

  const fileType = (file.type || '').toLowerCase();
  if (!fileType.startsWith('image/') && !file.name.match(/\.(jpg|jpeg|png|webp|heic|heif|bmp|jfif|gif)$/i)) {
    alert('Please upload a valid leaf image file (JPG, PNG, WEBP, or camera photo).');
    inputEl.value = '';
    return;
  }

  const dropZone = document.getElementById('plant-upload-zone');
  const cameraZone = document.getElementById('plant-camera-zone');
  const loadingCard = document.getElementById('plant-loading-card');
  const loadingThumb = document.getElementById('plant-loading-thumb');
  const resultCard = document.getElementById('plant-scan-result-card');
  const finalScanThumb = document.getElementById('plant-preview-img');

  // Instant visual feedback: Place image into thumbnail
  const objectUrl = URL.createObjectURL(file);
  if (loadingThumb) {
    loadingThumb.src = objectUrl;
    loadingThumb.style.display = 'block';
  }
  if (finalScanThumb) finalScanThumb.src = objectUrl;

  // Switch to Loading state
  const plantInvalidBanner = document.getElementById('plant-invalid-banner');
  if (plantInvalidBanner) plantInvalidBanner.style.display = 'none';
  if (dropZone) dropZone.style.display = 'none';
  if (cameraZone) cameraZone.style.display = 'none';
  if (resultCard) resultCard.style.display = 'none';
  if (loadingCard) loadingCard.style.display = 'block';
  if (window.lucide) window.lucide.createIcons();

  // Compress high-res mobile photo cleanly & extract visual descriptor features
  const extracted = await window.extractImageFeaturesAndCompress(file, 960, 960, 0.82);
  const base64Data = extracted && extracted.dataUrl ? extracted.dataUrl : null;
  try { inputEl.value = ''; } catch (e) {}

  try {
    const token = localStorage.getItem('medleaf_token') || '';
    const response = await fetch(`${API_BASE}/api/plants/predict`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': currentUser.id,
        'x-user-role': currentUser.role,
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        userId: currentUser.id,
        scanMode: 'plant',
        visualStats: extracted ? extracted.visualStats : null,
        visualFeatures: extracted ? extracted.visualFeatures : null,
        fileName: file.name,
        image: base64Data
      })
    });

    if (!response.ok) {
      throw new Error(`Inference service returned status ${response.status}`);
    }

    const data = await response.json();

    if (loadingCard) loadingCard.style.display = 'none';

    if (data && data.success && data.prediction) {
      lastIdentifiedPlantResult = data;
      const p = data.prediction;
      if (resultCard) {
        resultCard.style.display = 'block';

        const nameEl = document.getElementById('plant-result-name');
        const sciEl = document.getElementById('plant-result-sci');
        const familyEl = document.getElementById('plant-result-family');
        const localEl = document.getElementById('plant-result-local');
        const confEl = document.getElementById('plant-result-conf');
        const badgeEl = document.getElementById('plant-result-verified-badge');
        const offlineAlertEl = document.getElementById('plant-offline-alert');
        const engineEl = document.getElementById('plant-result-engine');
        const descEl = document.getElementById('plant-result-desc');
        const safetyEl = document.getElementById('plant-result-precautions');
        const conditionsEl = document.getElementById('plant-result-conditions');
        const compoundsEl = document.getElementById('plant-result-compounds');

        if (nameEl) nameEl.textContent = p.commonName;
        if (sciEl) sciEl.textContent = p.scientificName;
        if (familyEl && p.botanicalFamily) familyEl.textContent = `Botanical Family: ${p.botanicalFamily}`;
        if (localEl && p.localNames) localEl.textContent = `Regional Names: ${p.localNames}`;
        if (confEl) confEl.textContent = `${(data.confidenceScore * 100).toFixed(1)}%`;
        const isOfflineFallback = data.geminiStatus === 'missing_key' ||
          data.geminiStatus === 'auth_error' ||
          data.geminiStatus === 'api_error' ||
          data.geminiStatus === 'network_error' ||
          (data.engine || '').toLowerCase().includes('offline') ||
          (data.confidenceScore || 0) < 0.55;
        if (badgeEl) {
          if (isOfflineFallback) {
            badgeEl.textContent = (data.confidenceScore || 0) < 0.55 ? 'Low-Confidence Offline Guess' : 'Offline Dataset Match';
            badgeEl.style.background = '#FEF3C7';
            badgeEl.style.color = '#92400E';
          } else {
            badgeEl.textContent = 'Verified Botanical Match';
            badgeEl.style.background = '#DCFCE7';
            badgeEl.style.color = '#15803D';
          }
        }
        if (offlineAlertEl) {
          offlineAlertEl.style.display = isOfflineFallback ? 'block' : 'none';
          if (data.geminiStatus === 'missing_key') {
            offlineAlertEl.innerHTML = '<strong>Cloud Vision Key Not Configured on Server:</strong> Add <code>GEMINI_API_KEY</code> in Vercel Environment Variables (or Admin Console) for live identification of outdoor plants, seeds, and nuts.';
          }
        }
        if (engineEl) {
          engineEl.textContent = isOfflineFallback
            ? (data.geminiStatus === 'missing_key'
                ? 'Offline Model (Set GEMINI_API_KEY in Vercel/Admin)'
                : (data.geminiStatus === 'auth_error' ? 'Offline Model (Update Key in Admin)' : 'Offline Model (Cloud AI Busy/Quota)'))
            : (data.engine || 'MedLeaf Vision AI');
          engineEl.style.background = isOfflineFallback ? '#FEF3C7' : '#E0E7FF';
          engineEl.style.color = isOfflineFallback ? '#B45309' : '#3730A3';
        }
        if (descEl) {
          const topHint = Array.isArray(data.topCandidates) && data.topCandidates.length > 1
            ? ` (Closest visual candidates: ${data.topCandidates.map(c => `${c.name} ${Math.round((c.confidence || 0) * 100)}%`).join(' · ')})`
            : '';
          descEl.textContent = (p.traditionalUses || p.potentialHealthBenefits || 'Verified botanical specimen.') + topHint;
        }
        if (safetyEl) safetyEl.textContent = p.precautions || 'Consult a healthcare practitioner before medicinal preparation.';

        // Render Medical Conditions & Diseases Treated
        if (conditionsEl) {
          const conditions = p.medicalConditionsTreated || [
            "Respiratory Infections & Bronchial Relief",
            "Digestive Wellness & Acid Reflux",
            "Dermal Disorders & Eczema",
            "Metabolic Regulation & Immune Support"
          ];
          conditionsEl.innerHTML = conditions.map(c => `
            <span style="background: #DCFCE7; color: #15803D; padding: 0.35rem 0.8rem; border-radius: 8px; font-size: 0.82rem; font-weight: 700; border: 1px solid rgba(34,197,94,0.3);">
              ✓ ${c}
            </span>
          `).join('');
        }

        // Render Exact Dosage & Quantities ("How Much Amount")
        const dose = p.dosageAndAmount || {};
        const juiceEl = document.getElementById('dose-juice');
        const teaEl = document.getElementById('dose-tea');
        const powderEl = document.getElementById('dose-powder');
        const topicalEl = document.getElementById('dose-topical');

        if (juiceEl) juiceEl.textContent = dose.freshJuice || "5 - 10 ml once daily in the morning on an empty stomach";
        if (teaEl) teaEl.textContent = dose.herbalTeaDecoction || "30 - 50 ml boiled from 5-8 fresh leaves";
        if (powderEl) powderEl.textContent = dose.powderChurna || "2 - 3 grams with warm water or honey twice daily";
        if (topicalEl) topicalEl.textContent = dose.topicalApplication || "Crush 8-10 fresh leaves into paste; apply onto affected skin for 20 minutes";

        // Render Active Bioactive Compounds
        if (compoundsEl) {
          const compounds = p.activePhytochemicals || p.medicinalProperties || ["Alkaloids", "Flavonoids", "Polyphenols"];
          compoundsEl.innerHTML = compounds.map(cp => `
            <span style="background: #E0F2FE; color: #0369A1; padding: 0.3rem 0.75rem; border-radius: 8px; font-size: 0.8rem; font-weight: 700; border: 1px solid rgba(2,132,199,0.25);">
              ${cp}
            </span>
          `).join('');
        }

        resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      // Sync with User-Specific Scan History
      const newScan = {
        id: data.scanId || Date.now(),
        name: p.commonName,
        sci: p.scientificName,
        type: p.specimenType || data.specimenType || 'Medicinal Leaf',
        conf: `${(data.confidenceScore * 100).toFixed(1)}%`,
        time: 'Just now'
      };
      scanHistory.unshift(newScan);
      saveUserHistory(scanHistory);
      renderHistoryTable();
      updateCounters();
      if (window.lucide) window.lucide.createIcons();
    } else {
      window.resetPlantScanner();
      const errBanner = document.getElementById('plant-invalid-banner');
      const errMsg = document.getElementById('plant-invalid-msg');
      const txt = (data && data.message)
        ? `${data.message}${data.detectedSubject ? ` (Detected: ${data.detectedSubject})` : ''}`
        : 'Please upload a correct image (Medicinal Plant, Tree Nut, or Plant Seed only).';
      if (errMsg) errMsg.textContent = txt;
      if (errBanner) {
        errBanner.style.display = 'block';
        errBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else {
        alert(txt);
      }
    }

  } catch (err) {
    console.error('Inference error:', err);
    if (loadingCard) loadingCard.style.display = 'none';
    alert('Could not reach MedLeaf AI service. Please verify your connection.');
    window.resetPlantScanner();
  }
};

function setupPlantScanner() {
  const fileInput = document.getElementById('plant-file-dash');
  const dropZone = document.getElementById('plant-upload-zone');
  if (!fileInput || !dropZone) return;

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.style.borderColor = '#15803D';
    dropZone.style.background = '#EBF7F0';
  });

  dropZone.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dropZone.style.borderColor = 'rgba(46,179,105,0.5)';
    dropZone.style.background = '#FFFFFF';
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.style.borderColor = 'rgba(46,179,105,0.5)';
    dropZone.style.background = '#FFFFFF';
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      fileInput.files = e.dataTransfer.files;
      window.handleLeafFileSelected(fileInput);
    }
  });
}

function setupNutScanner() {
  const fileInput = document.getElementById('nut-file-dash');
  const triggerBtn = document.getElementById('btn-trigger-nut-input');
  const dropZone = document.getElementById('nut-upload-zone');

  const previewCard = document.getElementById('nut-preview-card');
  const previewThumb = document.getElementById('nut-preview-thumb');
  const previewFileName = document.getElementById('nut-preview-filename');
  const previewFileSize = document.getElementById('nut-preview-filesize');
  const analyzeBtn = document.getElementById('btn-execute-nut-analysis');
  const removeBtn = document.getElementById('btn-remove-nut');

  const loadingCard = document.getElementById('nut-loading-card');
  const resultCard = document.getElementById('nut-scan-result-card');

  let currentSelectedFile = null;
  let currentBase64Image = null;

  if (!fileInput || !dropZone) return;

  dropZone.addEventListener('click', () => {
    fileInput.click();
  });

  fileInput.addEventListener('click', (e) => e.stopPropagation());

  ['dragenter', 'dragover'].forEach(name => {
    dropZone.addEventListener(name, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.style.borderColor = '#C97A3A';
      dropZone.style.background = '#FEF3C7';
    });
  });

  ['dragleave', 'drop'].forEach(name => {
    dropZone.addEventListener(name, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.style.borderColor = 'rgba(201,122,58,0.4)';
      dropZone.style.background = '#FFFFFF';
    });
  });

  dropZone.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
      fileInput.value = '';
    }
  });

  window.handleNutFileSelectedDirect = handleFile;

  function handleFile(file) {
    if (!file) return;
    if (typeof window.stopLiveCamera === 'function') {
      window.stopLiveCamera();
    }
    const cameraZone = document.getElementById('nut-camera-zone');
    if (cameraZone) cameraZone.style.display = 'none';

    currentSelectedFile = file;
    const objectUrl = URL.createObjectURL(file);
    if (previewThumb) previewThumb.src = objectUrl;
    if (previewFileName) previewFileName.textContent = file.name || 'mobile_specimen.jpg';
    if (previewFileSize) previewFileSize.textContent = `${(file.size / (1024 * 1024)).toFixed(2)} MB`;

    const finalThumb = document.getElementById('nut-preview-img');
    if (finalThumb) finalThumb.src = objectUrl;
    currentBase64Image = null;

    const nutInvalidBanner = document.getElementById('nut-invalid-banner');
    if (nutInvalidBanner) nutInvalidBanner.style.display = 'none';
    dropZone.style.display = 'none';
    if (previewCard) previewCard.style.display = 'block';
    if (resultCard) resultCard.style.display = 'none';
    if (loadingCard) loadingCard.style.display = 'none';
    if (window.lucide) window.lucide.createIcons();
  }

  if (removeBtn) {
    removeBtn.addEventListener('click', () => {
      currentSelectedFile = null;
      currentBase64Image = null;
      fileInput.value = '';
      if (previewCard) previewCard.style.display = 'none';
      if (resultCard) resultCard.style.display = 'none';
      dropZone.style.display = 'block';
    });
  }

  if (analyzeBtn) {
    analyzeBtn.addEventListener('click', async () => {
      if (!currentSelectedFile) return;

      if (previewCard) previewCard.style.display = 'none';
      if (loadingCard) loadingCard.style.display = 'block';
      if (resultCard) resultCard.style.display = 'none';

      const extractedNut = await window.extractImageFeaturesAndCompress(currentSelectedFile, 960, 960, 0.82);
      if (extractedNut && extractedNut.dataUrl) {
        currentBase64Image = extractedNut.dataUrl;
      } else if (!currentBase64Image) {
        currentBase64Image = await new Promise((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.readAsDataURL(currentSelectedFile);
        });
      }

      try {
        const token = localStorage.getItem('medleaf_token') || '';
        const response = await fetch(`${API_BASE}/api/predictions/nuts`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': currentUser.id,
            'x-user-role': currentUser.role,
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            userId: currentUser.id,
            visualStats: extractedNut ? extractedNut.visualStats : null,
            visualFeatures: extractedNut ? extractedNut.visualFeatures : null,
            fileName: currentSelectedFile.name,
            image: currentBase64Image
          })
        });

        const data = await response.json();
        if (loadingCard) loadingCard.style.display = 'none';

        if (data && data.success && data.prediction) {
          const p = data.prediction;
          if (resultCard) {
            resultCard.style.display = 'block';
            const isSeed = (p.specimenType || p.category || '').toLowerCase().includes('seed');
            const typeBadgeEl = document.getElementById('nut-result-type-badge');
            const engineEl = document.getElementById('nut-result-engine');
            const famEl = document.getElementById('nut-result-family');
            const locEl = document.getElementById('nut-result-local');
            const condEl = document.getElementById('nut-result-conditions');
            const usesEl = document.getElementById('nut-result-medicinal-uses');
            const prepEl = document.getElementById('nut-result-preparation');
            const servEl = document.getElementById('nut-result-serving');
            const compEl = document.getElementById('nut-result-compounds');
            const algTitleEl = document.getElementById('nut-allergen-title');

            if (typeBadgeEl) {
              typeBadgeEl.textContent = isSeed ? 'Plant Seed / Botanical Kernel' : 'Tree Nut / Superfood';
              typeBadgeEl.className = `pill-status ${isSeed ? 'pill-green' : 'pill-amber'}`;
            }
            if (engineEl) engineEl.textContent = data.engine || 'MedLeaf Vision AI';
            if (document.getElementById('nut-result-name')) document.getElementById('nut-result-name').textContent = p.commonName;
            if (document.getElementById('nut-result-sci')) document.getElementById('nut-result-sci').textContent = p.scientificName;
            if (famEl) famEl.textContent = `Botanical Family: ${p.botanicalFamily || 'Verified Classification'}${p.parentPlant ? ` • Parent Plant: ${p.parentPlant}` : ''}`;
            if (locEl) locEl.textContent = `Regional Names: ${p.localNames || 'Verified Specimen'}`;
            if (document.getElementById('nut-result-conf')) document.getElementById('nut-result-conf').textContent = `${(data.confidenceScore * 100).toFixed(1)}%`;
            if (document.getElementById('nut-cal')) document.getElementById('nut-cal').textContent = p.calories || '—';
            if (document.getElementById('nut-protein')) document.getElementById('nut-protein').textContent = p.protein || '—';
            if (document.getElementById('nut-fat')) document.getElementById('nut-fat').textContent = p.healthyFats || '—';
            if (document.getElementById('nut-fiber')) document.getElementById('nut-fiber').textContent = p.dietaryFiber || '—';

            if (condEl) {
              const conds = Array.isArray(p.medicalConditionsTreated) && p.medicalConditionsTreated.length
                ? p.medicalConditionsTreated
                : ['Digestive & Metabolic Support', 'Antioxidant Cellular Defense', 'Cardiovascular Wellness', 'Traditional Botanical Care'];
              condEl.innerHTML = conds.map(c =>
                `<span style="background: #DCFCE7; color: #15803D; padding: 0.35rem 0.8rem; border-radius: 8px; font-size: 0.82rem; font-weight: 700; border: 1px solid rgba(34,197,94,0.3);">✓ ${c}</span>`
              ).join('');
            }
            if (usesEl) usesEl.textContent = p.traditionalUses || p.healthBenefits || p.description || 'Verified medicinal and nutritional benefits.';
            if (prepEl) prepEl.textContent = p.preparationMethods || 'Prepare via soaking, warm herbal infusion, or standardized daily culinary/medicinal dose.';
            if (servEl) servEl.textContent = p.dailyServing || 'Follow traditional or practitioner-recommended daily quantity.';
            if (compEl) {
              const comps = Array.isArray(p.activePhytochemicals) && p.activePhytochemicals.length
                ? p.activePhytochemicals
                : (Array.isArray(p.medicinalProperties) ? p.medicinalProperties : ['Polyphenols', 'Bioactive Lipids', 'Essential Micronutrients']);
              compEl.innerHTML = comps.map(cp =>
                `<span style="background: #E0F2FE; color: #0369A1; padding: 0.3rem 0.75rem; border-radius: 8px; font-size: 0.8rem; font-weight: 700; border: 1px solid rgba(2,132,199,0.25);">${cp}</span>`
              ).join('');
            }
            if (algTitleEl) algTitleEl.textContent = isSeed ? 'Seed Safety & Contraindication Notice' : 'Tree Nut Allergen & Safety Warning';
            if (document.getElementById('nut-allergen-desc')) document.getElementById('nut-allergen-desc').textContent = p.allergenWarning || 'Use recommended culinary/medicinal amounts only.';
            resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }

          const newScan = {
            id: data.scanId || Date.now(),
            name: p.commonName,
            sci: p.scientificName,
            type: p.category || p.specimenType || 'Tree Nut',
            conf: `${(data.confidenceScore * 100).toFixed(1)}%`,
            time: 'Just now'
          };
          scanHistory.unshift(newScan);
          saveUserHistory(scanHistory);
          renderHistoryTable();
          updateCounters();
          if (window.lucide) window.lucide.createIcons();
        } else {
          window.resetNutScanner();
          const errBanner = document.getElementById('nut-invalid-banner');
          const errMsg = document.getElementById('nut-invalid-msg');
          const txt = (data && data.message)
            ? `${data.message}${data.detectedSubject ? ` (Detected: ${data.detectedSubject})` : ''}`
            : 'Please upload a correct image (Medicinal Plant, Tree Nut, or Plant Seed only).';
          if (errMsg) errMsg.textContent = txt;
          if (errBanner) {
            errBanner.style.display = 'block';
            errBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          } else {
            alert(txt);
          }
        }
      } catch (err) {
        console.error('Nut inference error:', err);
        if (loadingCard) loadingCard.style.display = 'none';
        alert('Could not reach MedLeaf API service. Please verify your connection.');
        window.resetNutScanner();
      }
    });
  }
}

window.resetPlantScanner = function() {
  if (typeof window.stopLiveCamera === 'function') {
    window.stopLiveCamera();
  }
  const plantModeUpload = document.getElementById('plant-mode-btn-upload');
  const plantModeCamera = document.getElementById('plant-mode-btn-camera');
  if (plantModeUpload) plantModeUpload.classList.add('active');
  if (plantModeCamera) plantModeCamera.classList.remove('active');

  const cameraZone = document.getElementById('plant-camera-zone');
  const dropZone = document.getElementById('plant-upload-zone');
  const previewCard = document.getElementById('plant-preview-card');
  const resultCard = document.getElementById('plant-scan-result-card');
  const loadingCard = document.getElementById('plant-loading-card');
  const fileInput = document.getElementById('plant-file-dash');

  if (cameraZone) cameraZone.style.display = 'none';
  if (dropZone) dropZone.style.display = 'block';
  if (previewCard) previewCard.style.display = 'none';
  if (resultCard) resultCard.style.display = 'none';
  if (loadingCard) loadingCard.style.display = 'none';
  if (fileInput) fileInput.value = '';
  if (window.lucide) window.lucide.createIcons();
};

window.resetNutScanner = function() {
  if (typeof window.stopLiveCamera === 'function') {
    window.stopLiveCamera();
  }
  const nutModeUpload = document.getElementById('nut-mode-btn-upload');
  const nutModeCamera = document.getElementById('nut-mode-btn-camera');
  if (nutModeUpload) nutModeUpload.classList.add('active');
  if (nutModeCamera) nutModeCamera.classList.remove('active');

  const cameraZone = document.getElementById('nut-camera-zone');
  const dropZone = document.getElementById('nut-upload-zone');
  const previewCard = document.getElementById('nut-preview-card');
  const resultCard = document.getElementById('nut-scan-result-card');
  const loadingCard = document.getElementById('nut-loading-card');
  const fileInput = document.getElementById('nut-file-dash');

  if (cameraZone) cameraZone.style.display = 'none';
  if (dropZone) dropZone.style.display = 'block';
  if (previewCard) previewCard.style.display = 'none';
  if (resultCard) resultCard.style.display = 'none';
  if (loadingCard) loadingCard.style.display = 'none';
  if (fileInput) fileInput.value = '';
  if (window.lucide) window.lucide.createIcons();
};

window.saveScanToFavorites = async function(name, sci, plantId = '', typeLabel = 'Verified Specimen') {
  const slug = plantId || (name || '').toLowerCase().replace(/[^a-z0-9]/g, '_');
  const exists = savedFavorites.find(f => f.name === name);
  if (!exists) {
    savedFavorites.unshift({ id: `fav-${Date.now()}`, plantId: slug, name, sci, type: typeLabel });
    saveUserFavorites(savedFavorites);
    renderFavoritesGrid();
    updateCounters();
    if (plantList.length) renderPlantsGrid(plantList);
    if (nutList.length) renderNutsGrid(nutList);

    try {
      const token = localStorage.getItem('medleaf_token') || '';
      await fetch(`${API_BASE}/api/favorites`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
          'x-user-role': currentUser.role,
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ plantId: slug, commonName: name, scientificName: sci, category: typeLabel })
      });
    } catch (e) {}

    alert(`Added "${name}" to ${currentUser.name}'s Favorites!`);
  } else {
    alert(`"${name}" is already in your Favorites.`);
  }
};

window.clearUserHistory = async function() {
  if (confirm('Are you sure you want to clear your private scan history?')) {
    scanHistory = [];
    saveUserHistory(scanHistory);
    renderHistoryTable();
    updateCounters();
    try {
      const token = localStorage.getItem('medleaf_token') || '';
      await fetch(`${API_BASE}/api/scans`, {
        method: 'DELETE',
        headers: {
          'x-user-id': currentUser.id,
          'x-user-role': currentUser.role,
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      });
    } catch (e) {}
  }
};

function renderHistoryTable() {
  const tbody = document.getElementById('full-history-table-body');
  if (!tbody) return;

  if (!scanHistory.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="padding: 2rem; text-align: center; color: #9CA3AF;">No scans yet. Start by identifying a leaf or nut!</td></tr>';
  } else {
    tbody.innerHTML = scanHistory.map(item => `
      <tr style="border-bottom: 1px solid #F3F4F6;">
        <td style="padding: 1rem 1.25rem;">
          <div style="font-weight: 700; color: #111827;">${item.name}</div>
          <div style="font-size: 0.78rem; font-style: italic; color: #6B7280;">${item.sci}</div>
        </td>
        <td style="padding: 1rem 1.25rem;">
          <span class="pill-status ${item.type === 'Tree Nut' ? 'pill-amber' : 'pill-green'}">${item.type}</span>
        </td>
        <td style="padding: 1rem 1.25rem; font-weight: 700; color: #15803D;">${item.conf}</td>
        <td style="padding: 1rem 1.25rem; color: #6B7280; font-size: 0.82rem;">${item.time}</td>
        <td style="padding: 1rem 1.25rem; text-align: right; display: flex; gap: 0.5rem; justify-content: flex-end;">
          <button onclick="saveScanToFavorites('${(item.name || '').replace(/'/g, "\\'")}', '${(item.sci || '').replace(/'/g, "\\'")}', '', '${item.type || 'Verified Specimen'}')" style="background: none; border: none; cursor: pointer; color: #E11D48;" title="Add to Favorites">
            <i data-lucide="heart" style="width: 16px; height: 16px;"></i>
          </button>
          <button onclick="deleteHistoryItem('${String(item.id).replace(/'/g, "\\'")}')" style="background: none; border: none; cursor: pointer; color: #9CA3AF;" title="Delete Record">
            <i data-lucide="trash-2" style="width: 16px; height: 16px;"></i>
          </button>
        </td>
      </tr>
    `).join('');
  }

  // Also sync Overview recent table
  const overviewTbody = document.getElementById('overview-recent-table');
  if (overviewTbody) {
    if (!scanHistory.length) {
      overviewTbody.innerHTML = '<tr><td colspan="6" style="padding: 1.5rem; text-align: center; color: #9CA3AF; font-size: 0.88rem;">No personal scans recorded yet for this user. Tap "New Scan" to identify your first plant or nut!</td></tr>';
    } else {
      overviewTbody.innerHTML = scanHistory.slice(0, 5).map(item => `
        <tr style="border-bottom: 1px solid #F3F4F6;">
          <td style="padding: 0.75rem 0.5rem;">
            <div style="width: 38px; height: 38px; border-radius: 8px; background: ${item.type === 'Tree Nut' ? '#FEF3C7' : '#DCFCE7'}; display: flex; align-items: center; justify-content: center; color: ${item.type === 'Tree Nut' ? '#B45309' : '#15803D'};">
              <i data-lucide="${item.type === 'Tree Nut' ? 'layers' : 'leaf'}" style="width: 18px; height: 18px;"></i>
            </div>
          </td>
          <td style="padding: 0.75rem 0.5rem; font-weight: 700; color: #111827;">${item.name}</td>
          <td style="padding: 0.75rem 0.5rem;"><span class="pill-status ${item.type === 'Tree Nut' ? 'pill-amber' : 'pill-green'}">${item.type}</span></td>
          <td style="padding: 0.75rem 0.5rem; font-weight: 700; color: #15803D;">${item.conf}</td>
          <td style="padding: 0.75rem 0.5rem; color: #6B7280; font-size: 0.82rem;">${item.time}</td>
          <td style="padding: 0.75rem 0.5rem; text-align: right;">
            <button class="btn btn-secondary" onclick="switchTab('${item.type === 'Tree Nut' ? 'tab-nut-scan' : 'tab-plant-scan'}')" style="padding: 0.35rem 0.75rem; font-size: 0.8rem; background: #F9FAFB;">Scan</button>
          </td>
        </tr>
      `).join('');
    }
  }

  if (window.lucide) window.lucide.createIcons();
}

window.deleteHistoryItem = async function(id) {
  scanHistory = scanHistory.filter(item => String(item.id) !== String(id));
  saveUserHistory(scanHistory);
  renderHistoryTable();
  updateCounters();
  try {
    const token = localStorage.getItem('medleaf_token') || '';
    await fetch(`${API_BASE}/api/scans/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        'x-user-id': currentUser.id,
        'x-user-role': currentUser.role,
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      }
    });
  } catch (e) {}
};

window.removeFavorite = async function(name) {
  const target = savedFavorites.find(f => f.name === name);
  savedFavorites = savedFavorites.filter(f => f.name !== name);
  saveUserFavorites(savedFavorites);
  renderFavoritesGrid();
  updateCounters();
  if (plantList.length) renderPlantsGrid(plantList);
  if (nutList.length) renderNutsGrid(nutList);
  try {
    const token = localStorage.getItem('medleaf_token') || '';
    const delKey = (target && (target.plantId || target.id)) || name;
    await fetch(`${API_BASE}/api/favorites/${encodeURIComponent(delKey)}`, {
      method: 'DELETE',
      headers: {
        'x-user-id': currentUser.id,
        'x-user-role': currentUser.role,
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      }
    });
  } catch (e) {}
};

function renderFavoritesGrid() {
  const grid = document.getElementById('dash-favorites-grid');
  if (!grid) return;

  if (!savedFavorites.length) {
    grid.innerHTML = '<div style="grid-column: 1 / -1; padding: 3rem 1.5rem; text-align: center; color: #64748B; background: #FFFFFF; border-radius: 16px; border: 1px dashed #CBD5E1;"><i data-lucide="heart" style="width: 36px; height: 36px; color: #CBD5E1; margin: 0 auto 0.75rem; display: block;"></i><div style="font-weight: 700; font-size: 1.1rem; color: #0F172A; margin-bottom: 0.25rem;">No saved favorites yet</div><p style="font-size: 0.88rem; color: #64748B; margin: 0;">Bookmark plants or nuts during identification to access them quickly here.</p></div>';
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  grid.innerHTML = savedFavorites.map(fav => `
    <div style="background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 14px; padding: 1.25rem; display: flex; flex-direction: column; justify-content: space-between; box-shadow: 0 2px 6px rgba(0,0,0,0.02); transition: all 0.2s ease;">
      <div>
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.5rem;">
          <span style="font-size: 0.72rem; font-weight: 700; color: #E11D48; background: #FFE4E6; padding: 0.2rem 0.55rem; border-radius: 9999px;">★ Saved Favorite</span>
          <button onclick="removeFavorite('${fav.name}')" style="background: none; border: none; cursor: pointer; color: #94A3B8;" title="Remove Favorite">
            <i data-lucide="trash-2" style="width: 16px; height: 16px;"></i>
          </button>
        </div>
        <div style="font-weight: 800; color: #0F172A; font-size: 1.1rem; margin-bottom: 0.2rem;">${fav.name}</div>
        <div style="font-style: italic; color: #15803D; font-size: 0.85rem; margin-bottom: 0.75rem;">${fav.sci || 'Botanical Specimen'}</div>
        <div style="font-size: 0.8rem; color: #64748B;">${fav.type || 'Verified Specimen'}</div>
      </div>
      <button class="btn btn-secondary" onclick="switchTab('tab-plant-scan')" style="margin-top: 1rem; padding: 0.45rem 0.85rem; font-size: 0.82rem; justify-content: center; width: 100%;">
        <span>Open Scanner</span>
      </button>
    </div>
  `).join('');

  if (window.lucide) window.lucide.createIcons();
}

function updateCounters() {
  const totalScans = document.getElementById('dash-total-scans');
  const totalFavs = document.getElementById('dash-favs-count');
  if (totalScans) totalScans.textContent = scanHistory.length;
  if (totalFavs) totalFavs.textContent = savedFavorites.length;
}

// Live Search Filter for 164 Species
const searchInput = document.getElementById('dash-plants-search');
if (searchInput) {
  searchInput.addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase();
    const filtered = plantList.filter(p =>
      p.commonName.toLowerCase().includes(query) ||
      p.scientificName.toLowerCase().includes(query)
    );
    renderPlantsGrid(filtered);
  });
}




window.saveCurrentIdentifiedPlant = function() {
  const nameEl = document.getElementById('plant-result-name');
  const sciEl = document.getElementById('plant-result-sci');
  const name = nameEl ? nameEl.textContent : 'Medicinal Specimen';
  const sci = sciEl ? sciEl.textContent : 'Botanical Herb';
  saveScanToFavorites(name, sci);
  const btn = document.getElementById('dash-save-fav-btn');
  if (btn) {
    btn.innerHTML = '<i data-lucide="check" style="width: 16px; height: 16px; color: #15803D;"></i><span style="color: #15803D;">Saved!</span>';
    if (window.lucide) window.lucide.createIcons();
  }
};



window.saveCurrentIdentifiedNut = function() {
  const nameEl = document.getElementById('nut-result-name');
  const sciEl = document.getElementById('nut-result-sci');
  const name = nameEl ? nameEl.textContent : 'Nut / Dry Fruit';
  const sci = sciEl ? sciEl.textContent : 'Tree Nut Specimen';
  saveScanToFavorites(name, sci);
  const btn = document.getElementById('dash-save-nut-btn');
  if (btn) {
    btn.innerHTML = '<i data-lucide="check" style="width: 16px; height: 16px; color: #15803D;"></i><span style="color: #15803D;">Saved!</span>';
    if (window.lucide) window.lucide.createIcons();
  }
};




window.processLeafUpload = function(inputEl) {
  if (typeof window.handleLeafFileSelected === 'function') {
    return window.handleLeafFileSelected(inputEl);
  }
};




// ===================================================================
// MEDLEAF LIVE CAMERA CONTROLLER
// Real-time WebRTC Viewfinder, Frame Capture, Lens Switching & Native Fallbacks
// ===================================================================

let activeCameraStream = null;
let currentFacingMode = 'environment'; // 'environment' (back) or 'user' (front)
let activeCameraTarget = null; // 'plant' or 'nut'

window.switchPlantScanMode = function(mode) {
  const uploadBtn = document.getElementById('plant-mode-btn-upload');
  const cameraBtn = document.getElementById('plant-mode-btn-camera');
  const uploadZone = document.getElementById('plant-upload-zone');
  const cameraZone = document.getElementById('plant-camera-zone');
  const resultCard = document.getElementById('plant-scan-result-card');
  const loadingCard = document.getElementById('plant-loading-card');

  if (resultCard) resultCard.style.display = 'none';
  if (loadingCard) loadingCard.style.display = 'none';

  if (mode === 'camera') {
    if (uploadBtn) uploadBtn.classList.remove('active');
    if (cameraBtn) cameraBtn.classList.add('active');
    if (uploadZone) uploadZone.style.display = 'none';
    if (cameraZone) cameraZone.style.display = 'block';
    window.startLiveCamera('plant');
  } else {
    if (cameraBtn) cameraBtn.classList.remove('active');
    if (uploadBtn) uploadBtn.classList.add('active');
    if (cameraZone) cameraZone.style.display = 'none';
    if (uploadZone) uploadZone.style.display = 'block';
    window.stopLiveCamera();
  }
  if (window.lucide) window.lucide.createIcons();
};

window.switchNutScanMode = function(mode) {
  const uploadBtn = document.getElementById('nut-mode-btn-upload');
  const cameraBtn = document.getElementById('nut-mode-btn-camera');
  const uploadZone = document.getElementById('nut-upload-zone');
  const cameraZone = document.getElementById('nut-camera-zone');
  const previewCard = document.getElementById('nut-preview-card');
  const resultCard = document.getElementById('nut-scan-result-card');
  const loadingCard = document.getElementById('nut-loading-card');

  if (previewCard) previewCard.style.display = 'none';
  if (resultCard) resultCard.style.display = 'none';
  if (loadingCard) loadingCard.style.display = 'none';

  if (mode === 'camera') {
    if (uploadBtn) uploadBtn.classList.remove('active');
    if (cameraBtn) cameraBtn.classList.add('active');
    if (uploadZone) uploadZone.style.display = 'none';
    if (cameraZone) cameraZone.style.display = 'block';
    window.startLiveCamera('nut');
  } else {
    if (cameraBtn) cameraBtn.classList.remove('active');
    if (uploadBtn) uploadBtn.classList.add('active');
    if (cameraZone) cameraZone.style.display = 'none';
    if (uploadZone) uploadZone.style.display = 'block';
    window.stopLiveCamera();
  }
  if (window.lucide) window.lucide.createIcons();
};

window.startLiveCamera = async function(target) {
  window.stopLiveCamera();
  activeCameraTarget = target;

  const videoEl = target === 'plant' 
    ? document.getElementById('plant-live-video') 
    : document.getElementById('nut-live-video');

  if (!videoEl) return;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    // On mobile non-HTTPS LAN origins, WebRTC getUserMedia is restricted — trigger Native Phone Camera automatically
    if (target === 'plant') {
      window.switchPlantScanMode('upload');
      const nativePlantCam = document.getElementById('plant-camera-native-dash');
      if (nativePlantCam) { nativePlantCam.click(); return; }
    } else {
      window.switchNutScanMode('upload');
      const nativeNutCam = document.getElementById('nut-camera-native-dash');
      if (nativeNutCam) { nativeNutCam.click(); return; }
    }
    alert('Live camera stream is unavailable here; please choose an image or use Native Camera.');
    return;
  }

  const constraints = {
    video: {
      facingMode: { ideal: currentFacingMode },
      width: { ideal: 1280 },
      height: { ideal: 720 }
    },
    audio: false
  };

  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    activeCameraStream = stream;
    videoEl.srcObject = stream;
    await videoEl.play();
  } catch (err) {
    console.warn('Camera facingMode request failed, attempting default constraint:', err);
    try {
      const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      activeCameraStream = fallbackStream;
      videoEl.srcObject = fallbackStream;
      await videoEl.play();
    } catch (fallbackErr) {
      console.error('Camera permission or device error:', fallbackErr);
      alert('Could not open camera stream. Please ensure camera permissions are granted, or tap "Open Native Phone Camera".');
    }
  }
};

window.stopLiveCamera = function() {
  if (activeCameraStream) {
    activeCameraStream.getTracks().forEach(track => {
      try { track.stop(); } catch(e) {}
    });
    activeCameraStream = null;
  }
  const plantVideo = document.getElementById('plant-live-video');
  const nutVideo = document.getElementById('nut-live-video');
  if (plantVideo) plantVideo.srcObject = null;
  if (nutVideo) nutVideo.srcObject = null;
};

window.flipCameraFacing = function(target) {
  currentFacingMode = (currentFacingMode === 'environment') ? 'user' : 'environment';
  window.startLiveCamera(target || activeCameraTarget || 'plant');
};

window.capturePlantLiveFrame = function() {
  const videoEl = document.getElementById('plant-live-video');
  if (!videoEl || !activeCameraStream) {
    alert('Live camera is not active. Please click "Live Camera Scanner" first.');
    return;
  }

  const canvas = document.createElement('canvas');
  let w = videoEl.videoWidth || 640;
  let h = videoEl.videoHeight || 480;
  if (w > 1024 || h > 1024) {
    if (w > h) {
      h = Math.round((h * 1024) / w);
      w = 1024;
    } else {
      w = Math.round((w * 1024) / h);
      h = 1024;
    }
  }
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');
  ctx.drawImage(videoEl, 0, 0, w, h);

  canvas.toBlob(blob => {
    if (!blob) {
      alert('Could not capture frame from camera stream.');
      return;
    }
    const capturedFile = new File([blob], `live_leaf_scan_${Date.now()}.jpg`, { type: 'image/jpeg' });
    
    window.stopLiveCamera();
    const cameraZone = document.getElementById('plant-camera-zone');
    if (cameraZone) cameraZone.style.display = 'none';

    const mockInput = {
      files: [capturedFile],
      value: ''
    };
    window.handleLeafFileSelected(mockInput);
  }, 'image/jpeg', 0.85);
};

window.captureNutLiveFrame = function() {
  const videoEl = document.getElementById('nut-live-video');
  if (!videoEl || !activeCameraStream) {
    alert('Live camera is not active. Please click "Live Camera Scanner" first.');
    return;
  }

  const canvas = document.createElement('canvas');
  let w = videoEl.videoWidth || 640;
  let h = videoEl.videoHeight || 480;
  if (w > 1024 || h > 1024) {
    if (w > h) {
      h = Math.round((h * 1024) / w);
      w = 1024;
    } else {
      w = Math.round((w * 1024) / h);
      h = 1024;
    }
  }
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');
  ctx.drawImage(videoEl, 0, 0, w, h);

  canvas.toBlob(blob => {
    if (!blob) {
      alert('Could not capture frame from camera stream.');
      return;
    }
    const capturedFile = new File([blob], `live_nut_scan_${Date.now()}.jpg`, { type: 'image/jpeg' });
    
    // Stop live stream and close camera zone
    window.stopLiveCamera();
    const cameraZone = document.getElementById('nut-camera-zone');
    if (cameraZone) cameraZone.style.display = 'none';

    if (typeof window.handleNutFileSelectedDirect === 'function') {
      window.handleNutFileSelectedDirect(capturedFile);
    }
  }, 'image/jpeg', 0.88);
};

// ===================================================================
// ROLE-BASED ACCESS CONTROL: ADMIN CONSOLE & PROFILE HANDLERS
// ===================================================================

window.loadAdminData = async function() {
  if (currentUser.role !== 'admin') return;

  const usersBody = document.getElementById('admin-users-table-body');
  const scansBody = document.getElementById('admin-global-scans-body');
  const token = localStorage.getItem('medleaf_token') || '';
  const headers = {
    'x-user-id': currentUser.id,
    'x-user-role': currentUser.role,
    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
  };

  try {
    const [statsRes, usersRes, scansRes] = await Promise.all([
      fetch(`${API_BASE}/api/admin/stats`, { headers }),
      fetch(`${API_BASE}/api/users`, { headers }),
      fetch(`${API_BASE}/api/scans?all=true`, { headers })
    ]);

    if (statsRes.ok) {
      const statsJson = await statsRes.json();
      if (statsJson.success && statsJson.stats) {
        const s = statsJson.stats;
        const uEl = document.getElementById('admin-kpi-users');
        const scEl = document.getElementById('admin-kpi-scans');
        const acEl = document.getElementById('admin-kpi-accuracy');
        if (uEl) uEl.textContent = s.totalUsers;
        if (scEl) scEl.textContent = s.totalScansAllUsers;
        if (acEl) acEl.textContent = s.modelAccuracy || '98.4%';
      }
    }

    if (usersRes.ok && usersBody) {
      const usersJson = await usersRes.json();
      const list = usersJson.data || [];
      usersBody.innerHTML = list.map(u => {
        const cfg = ROLE_CONFIGS[u.role] || ROLE_CONFIGS.user;
        return `
          <tr style="border-bottom: 1px solid #F1F5F9;">
            <td style="padding: 0.85rem 1rem; font-weight: 700; color: #0F172A;">
              ${u.name}
              <div style="font-size: 0.72rem; color: #64748B; font-family: monospace;">${u.id}</div>
            </td>
            <td style="padding: 0.85rem 1rem; color: #475569;">${u.email}</td>
            <td style="padding: 0.85rem 1rem;">
              <span style="font-size: 0.75rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 999px; background: ${cfg.bg}; color: ${cfg.color};">${cfg.title}</span>
            </td>
            <td style="padding: 0.85rem 1rem; font-weight: 700; color: #15803D;">${u.scansCount || 0}</td>
            <td style="padding: 0.85rem 1rem;">
              <select onchange="updateOtherUserRole('${u.id}', this.value)" style="padding: 0.35rem 0.6rem; border-radius: 8px; border: 1px solid #CBD5E1; font-size: 0.8rem; background: #FFFFFF;">
                <option value="user" ${u.role === 'user' ? 'selected' : ''}>Plant Explorer</option>
                <option value="botanist" ${u.role === 'botanist' ? 'selected' : ''}>Botanical Researcher</option>
                <option value="practitioner" ${u.role === 'practitioner' ? 'selected' : ''}>Clinical Herbalist</option>
                <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Administrator</option>
              </select>
            </td>
          </tr>
        `;
      }).join('');
    }

    if (scansRes.ok && scansBody) {
      const scansJson = await scansRes.json();
      const scans = scansJson.data || [];
      scansBody.innerHTML = scans.map(s => `
        <tr style="border-bottom: 1px solid #F1F5F9;">
          <td style="padding: 0.75rem 1rem; font-family: monospace; font-size: 0.8rem; color: #475569;">${s.userId}</td>
          <td style="padding: 0.75rem 1rem;">
            <div style="font-weight: 700; color: #0F172A;">${s.plantName}</div>
            <div style="font-size: 0.75rem; font-style: italic; color: #64748B;">${s.scientificName || ''}</div>
          </td>
          <td style="padding: 0.75rem 1rem;"><span class="pill-status ${s.category === 'Tree Nut' ? 'pill-amber' : 'pill-green'}">${s.category || 'Medicinal Leaf'}</span></td>
          <td style="padding: 0.75rem 1rem; font-weight: 700; color: #15803D;">${typeof s.confidence === 'number' ? (s.confidence * (s.confidence <= 1 ? 100 : 1)).toFixed(1) + '%' : s.confidence}</td>
          <td style="padding: 0.75rem 1rem; color: #64748B; font-size: 0.8rem;">${s.timestamp ? new Date(s.timestamp).toLocaleString() : 'Recent'}</td>
        </tr>
      `).join('');
    }
  } catch (e) {
    console.warn('Admin telemetry fetch failed:', e.message);
  }
  if (window.lucide) window.lucide.createIcons();
};

window.updateOtherUserRole = async function(targetUserId, newRole) {
  try {
    const token = localStorage.getItem('medleaf_token') || '';
    const res = await fetch(`${API_BASE}/api/users/${targetUserId}/role`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': currentUser.id,
        'x-user-role': currentUser.role,
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ role: newRole })
    });
    const data = await res.json();
    if (data.success) {
      if (targetUserId === currentUser.id) {
        currentUser.role = newRole;
        localStorage.setItem('medleaf_user', JSON.stringify(currentUser));
        applyUserRoleUI();
      }
      window.loadAdminData();
    } else {
      alert(data.message || 'Could not update role.');
    }
  } catch (e) {
    alert('Failed to update user role.');
  }
};

async function checkAiEngineHealth() {
  try {
    const res = await fetch(`${API_BASE}/api/health`);
    if (!res.ok) return;
    const h = await res.json();
    const chipText = document.getElementById('topbar-ai-status-text');
    const dot = document.getElementById('topbar-ai-dot');
    const adminMsg = document.getElementById('admin-gemini-status-msg');
    if (h.geminiStatus === 'auth_error') {
      if (chipText) chipText.textContent = 'Offline Fallback (Key 401)';
      if (dot) dot.style.background = '#F59E0B';
      if (adminMsg) {
        adminMsg.innerHTML = `<span style="color:#B45309;font-weight:700;">Gemini API Key Invalid / Disabled (${h.geminiError || 'HTTP 401'}). Paste a valid Google AI Studio key below to enable live vision across all scans.</span>`;
      }
    } else if (h.geminiStatus === 'online') {
      if (chipText) chipText.textContent = 'MedLeaf AI Online';
      if (dot) dot.style.background = '#22C55E';
      if (adminMsg) {
        adminMsg.innerHTML = `<span style="color:#15803D;font-weight:700;">Live Google Gemini Vision AI is Active & Connected.</span>`;
      }
    } else {
      if (chipText) chipText.textContent = 'MedLeaf AI Ready';
      if (adminMsg) {
        adminMsg.textContent = 'Status: Gemini Vision AI Ready (will verify key on first image inference).';
      }
    }
  } catch (e) {}
}

document.addEventListener('DOMContentLoaded', () => {
  checkAiEngineHealth();

  const geminiForm = document.getElementById('admin-gemini-key-form');
  if (geminiForm) {
    geminiForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('admin-gemini-key-input');
      const apiKey = input?.value?.trim();
      if (!apiKey) return;
      const msgEl = document.getElementById('admin-gemini-status-msg');
      if (msgEl) msgEl.textContent = 'Validating Gemini API Key...';
      try {
        const token = localStorage.getItem('medleaf_token') || '';
        const res = await fetch(`${API_BASE}/api/admin/gemini-key`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': currentUser.id,
            'x-user-role': currentUser.role,
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          },
          body: JSON.stringify({ apiKey })
        });
        const data = await res.json();
        if (data.success) {
          if (input) input.value = '';
          alert(data.message);
          checkAiEngineHealth();
        } else {
          if (msgEl) msgEl.innerHTML = `<span style="color:#DC2626;font-weight:700;">${data.message}</span>`;
          alert(data.message);
        }
      } catch (err) {
        alert('Could not reach backend API to update Gemini key.');
      }
    });
  }

  const profileForm = document.getElementById('profile-form');
  if (profileForm) {
    profileForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const newName = document.getElementById('profile-name-input')?.value?.trim();
      if (newName) {
        currentUser.name = newName;
        localStorage.setItem('medleaf_user', JSON.stringify(currentUser));
        const initial = newName.charAt(0).toUpperCase();
        if (document.getElementById('user-avatar-initial')) document.getElementById('user-avatar-initial').textContent = initial;
        if (document.getElementById('profile-initial')) document.getElementById('profile-initial').textContent = initial;
        if (document.getElementById('dash-user-name')) document.getElementById('dash-user-name').textContent = newName;
        if (document.getElementById('welcome-user-name')) document.getElementById('welcome-user-name').textContent = newName.split(' ')[0];
        if (document.getElementById('profile-name')) document.getElementById('profile-name').textContent = newName;
        alert('Profile updated successfully!');
      }
    });
  }
});
