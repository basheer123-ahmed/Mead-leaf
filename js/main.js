
function compressImageForInference(file, maxWidth = 1024, maxHeight = 1024, quality = 0.85) {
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
}

/**
 * MEADLEAF - Modern AI Medicinal Plant Identification Platform
 * Interactive Landing Page JavaScript
 */

const API_BASE = (window.location.port === '4000' || window.location.port === '5173')
  ? ''
  : ((window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:4000' : '');

document.addEventListener('DOMContentLoaded', () => {
  // Initialize Lucide icons if available
  if (window.lucide) {
    window.lucide.createIcons();
  }

  // --- 1. Sticky Navigation Header ---
  const header = document.querySelector('.site-header');
  window.addEventListener('scroll', () => {
    if (window.scrollY > 20) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  });

  // --- 2. Mobile Navigation Toggle ---
  const mobileToggle = document.getElementById('mobile-menu-btn');
  const mobileDrawer = document.getElementById('mobile-drawer');

  if (mobileToggle && mobileDrawer) {
    mobileToggle.addEventListener('click', () => {
      mobileDrawer.classList.toggle('open');
      const isOpen = mobileDrawer.classList.contains('open');
      mobileToggle.innerHTML = isOpen ? '<i data-lucide="x"></i>' : '<i data-lucide="menu"></i>';
      if (window.lucide) window.lucide.createIcons();
    });

    // Close mobile drawer when clicking link
    mobileDrawer.querySelectorAll('.nav-link, .btn').forEach(link => {
      link.addEventListener('click', () => {
        mobileDrawer.classList.remove('open');
        mobileToggle.innerHTML = '<i data-lucide="menu"></i>';
        if (window.lucide) window.lucide.createIcons();
      });
    });
  }

  // --- 3. Image Upload & Drag-and-Drop Handler ---
  const fileInput = document.getElementById('plant-file-input');
  const cameraInput = document.getElementById('plant-camera-input');
  const dropzone = document.getElementById('upload-dropzone');
  const chooseBtn = document.getElementById('choose-file-btn');
  const openCameraBtn = document.getElementById('open-camera-btn');
  
  const uploadIdleState = dropzone;
  const uploadPreviewState = document.getElementById('upload-preview-state');
  const previewImg = document.getElementById('preview-img');
  const fileNameDisplay = document.getElementById('file-name-display');
  const fileSizeDisplay = document.getElementById('file-size-display');
  const changeImgBtn = document.getElementById('change-image-btn');
  const analyzeBtn = document.getElementById('analyze-plant-btn');
  
  const analysisProgressCard = document.getElementById('analysis-progress-card');
  const analysisStepText = document.getElementById('analysis-step-text');
  const progressBarFill = document.getElementById('progress-bar-fill');
  const placeholderResult = document.getElementById('analysis-placeholder-result');
  const reanalyzeBtn = document.getElementById('reanalyze-btn');

  let currentFile = null;
  let landingScanMode = 'auto';

  // Scan Category Mode Switcher (Auto / Plant / Nut)
  document.querySelectorAll('.landing-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      landingScanMode = btn.getAttribute('data-mode') || 'auto';
      document.querySelectorAll('.landing-mode-btn').forEach(b => {
        b.classList.remove('active');
        b.style.background = 'transparent';
        b.style.color = '#475569';
        b.style.fontWeight = '600';
        b.style.boxShadow = 'none';
      });
      btn.classList.add('active');
      btn.style.background = '#FFFFFF';
      btn.style.color = '#15803D';
      btn.style.fontWeight = '700';
      btn.style.boxShadow = '0 2px 6px rgba(0,0,0,0.06)';
    });
  });

  // Trigger file input
  if (chooseBtn && fileInput) {
    chooseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput.click();
    });
  }

  if (dropzone && fileInput) {
    dropzone.addEventListener('click', () => {
      fileInput.click();
    });
  }

  // Drag and Drop Events
  if (dropzone) {
    ['dragenter', 'dragover'].forEach(eventName => {
      dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach(eventName => {
      dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove('dragover');
      });
    });

    dropzone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      const files = dt.files;
      if (files && files.length > 0) {
        handleSelectedFile(files[0]);
      }
    });
  }

  // File Input Change
  if (fileInput) {
    fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleSelectedFile(e.target.files[0]);
      }
    });
  }

  // Camera Input Change (for mobile devices fallback)
  if (cameraInput) {
    cameraInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleSelectedFile(e.target.files[0]);
      }
    });
  }

  let currentBase64Image = null;

  // Handle selected file validation & render preview
  function handleSelectedFile(file) {
    const fileType = (file.type || '').toLowerCase();
    if (!fileType.startsWith('image/') && !file.name.match(/\.(jpe?g|png|webp|heic|heif|bmp|jfif|gif)$/i)) {
      alert('Please upload a valid image file (JPG, PNG, WEBP, or camera photo).');
      return;
    }

    currentFile = file;

    if (fileInput) fileInput.value = '';
    if (cameraInput) cameraInput.value = '';

    const showPreview = (srcUrl) => {
      currentBase64Image = srcUrl;
      if (previewImg) previewImg.src = srcUrl;
      if (fileNameDisplay) fileNameDisplay.textContent = file.name || 'mobile_camera_photo.jpg';
      if (fileSizeDisplay) {
        const sizeInMb = (file.size / (1024 * 1024)).toFixed(2);
        fileSizeDisplay.textContent = `${sizeInMb} MB • Ready for MedLeaf AI Recognition`;
      }

      // Switch views
      const invalidBanner = document.getElementById('landing-invalid-banner');
      if (invalidBanner) invalidBanner.style.display = 'none';
      if (uploadIdleState) uploadIdleState.style.display = 'none';
      if (analysisProgressCard) analysisProgressCard.style.display = 'none';
      if (placeholderResult) placeholderResult.style.display = 'none';
      if (uploadPreviewState) uploadPreviewState.style.display = 'block';

      if (window.lucide) window.lucide.createIcons();
    };

    if (typeof URL !== 'undefined' && URL.createObjectURL) {
      showPreview(URL.createObjectURL(file));
    } else {
      const reader = new FileReader();
      reader.onload = (e) => showPreview(e.target.result);
      reader.readAsDataURL(file);
    }
  }

  // Reset to Upload Idle State
  if (changeImgBtn) {
    changeImgBtn.addEventListener('click', () => {
      resetUploadState();
    });
  }

  if (reanalyzeBtn) {
    reanalyzeBtn.addEventListener('click', () => {
      resetUploadState();
    });
  }

  function resetUploadState() {
    currentFile = null;
    currentBase64Image = null;
    if (fileInput) fileInput.value = '';
    if (cameraInput) cameraInput.value = '';
    if (uploadIdleState) uploadIdleState.style.display = 'flex';
    if (uploadPreviewState) uploadPreviewState.style.display = 'none';
    if (analysisProgressCard) analysisProgressCard.style.display = 'none';
    if (placeholderResult) placeholderResult.style.display = 'none';
  }

      // --- 4. Real AI Analysis & Botanical Knowledgebase Flow ---
    if (analyzeBtn) {
      analyzeBtn.addEventListener('click', () => {
        executePlantRecognition();
      });
    }

    async function executePlantRecognition() {
      if (!uploadPreviewState || !analysisProgressCard) return;

      uploadPreviewState.style.display = 'none';
      analysisProgressCard.style.display = 'block';
      if (placeholderResult) placeholderResult.style.display = 'none';
      if (progressBarFill) progressBarFill.style.width = '15%';

      const steps = [
        { text: '01/04: Optimizing image resolution & visual color channels...', progress: '30%' },
        { text: '02/04: Extracting leaf venation, margins & kernel texture features...', progress: '60%' },
        { text: '03/04: Querying MedLeaf Vision AI across medicinal plants & tree nuts...', progress: '85%' },
        { text: '04/04: Preparing verified summary & specimen report...', progress: '100%' }
      ];

      let currentStep = 0;
      if (analysisStepText) analysisStepText.textContent = steps[0].text;
      if (progressBarFill) progressBarFill.style.width = steps[0].progress;

      const progressInterval = setInterval(() => {
        currentStep++;
        if (currentStep < steps.length) {
          if (analysisStepText) analysisStepText.textContent = steps[currentStep].text;
          if (progressBarFill) progressBarFill.style.width = steps[currentStep].progress;
        }
      }, 450);

      try {
        // Compress image before upload so high-res phone photos upload rapidly over mobile data
        const compressed = await compressImageForInference(currentFile, 960, 960, 0.82);
        const compressedBase64 = compressed && compressed.dataUrl ? compressed.dataUrl : compressed;
        const visualStats = compressed && compressed.visualStats ? compressed.visualStats : null;
        const visualFeatures = compressed && compressed.visualFeatures ? compressed.visualFeatures : null;

        // Query the live MedLeaf API Server with User Attribution
        let loggedUser = {};
        try { loggedUser = JSON.parse(localStorage.getItem('medleaf_user') || '{}'); } catch (e) {}
        const userToken = localStorage.getItem('medleaf_token') || '';

        const res = await fetch(`${API_BASE}/api/plants/predict`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(loggedUser.id ? { 'x-user-id': loggedUser.id, 'x-user-role': loggedUser.role || 'user' } : {}),
            ...(userToken ? { 'Authorization': `Bearer ${userToken}` } : {})
          },
          body: JSON.stringify({
            userId: loggedUser.id || 'usr-demo',
            scanMode: landingScanMode,
            visualStats,
            visualFeatures,
            fileName: currentFile ? currentFile.name : 'captured_specimen.jpg',
            image: compressedBase64 || currentBase64Image
          })
        });
        const data = await res.json();

        clearInterval(progressInterval);
        if (progressBarFill) progressBarFill.style.width = '100%';
        if (analysisStepText) analysisStepText.textContent = steps[3].text;

        setTimeout(() => {
          analysisProgressCard.style.display = 'none';

          if (data && data.success && data.prediction) {
            displayPredictionResults(data);
          } else {
            resetUploadState();
            const invalidBanner = document.getElementById('landing-invalid-banner');
            const invalidMsg = document.getElementById('landing-invalid-msg');
            const errText = (data && data.message)
              ? `${data.message}${data.detectedSubject ? ` (Detected: ${data.detectedSubject})` : ''}`
              : 'Please upload a correct image (Medicinal Plant, Tree Nut, or Plant Seed only).';
            if (invalidMsg) invalidMsg.textContent = errText;
            if (invalidBanner) {
              invalidBanner.style.display = 'block';
              invalidBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            } else {
              alert(errText);
            }
          }
        }, 350);
      } catch (err) {
        console.error('Inference error:', err);
        clearInterval(progressInterval);
        analysisProgressCard.style.display = 'none';
        alert('Could not reach the MedLeaf AI inference service. Please check your connection or try again.');
        resetUploadState();
      }
    }

    function displayPredictionResults(apiResponse) {
      if (!placeholderResult) return;
      const plant = apiResponse.prediction;
      const confScore = apiResponse.confidenceScore || 0.95;

      const isLoggedIn = Boolean(localStorage.getItem('medleaf_user'));
      const typeStr = (plant.specimenType || apiResponse.specimenType || '').toLowerCase();
      const isSeed = typeStr.includes('seed');
      const isNut = !isSeed && typeStr.includes('nut');

      const nameEl = document.getElementById('result-plant-name');
      const sciEl = document.getElementById('result-plant-sci');
      const typeEl = document.getElementById('result-specimen-type');
      const confEl = document.getElementById('result-confidence-val');
      const familyEl = document.getElementById('result-plant-family');
      const summaryEl = document.getElementById('result-short-summary');
      const engineNoticeEl = document.getElementById('landing-engine-notice');

      if (typeEl) typeEl.textContent = isSeed ? 'Plant Seed / Botanical Kernel' : (isNut ? 'Tree Nut / Superfood' : 'Medicinal Leaf / Herb');
      if (nameEl) nameEl.textContent = plant.commonName;
      if (sciEl) sciEl.textContent = plant.scientificName;
      if (familyEl) familyEl.textContent = plant.botanicalFamily || 'Botanical Specimen';
      if (confEl) confEl.textContent = `${(confScore * 100).toFixed(1)}%`;

      const briefSummary = plant.shortSummary || plant.traditionalUses || plant.potentialHealthBenefits || 'Verified specimen identified.';
      if (summaryEl) {
        summaryEl.textContent = briefSummary.length > 180 ? briefSummary.slice(0, 177).trim() + '...' : briefSummary;
      }

      if (engineNoticeEl) {
        if (apiResponse.geminiStatus === 'auth_error') {
          engineNoticeEl.style.display = 'block';
          engineNoticeEl.textContent = 'Notice: Live Google Gemini Vision API key returned 401 (disabled service account), so offline matching is active. Login as Admin to update the Gemini API key.';
        } else {
          engineNoticeEl.style.display = 'none';
        }
      }

      const loginGateEl = document.getElementById('landing-login-gate');
      const fullDetailsEl = document.getElementById('landing-full-clinical-details');
      const favBtn = document.getElementById('save-favorite-btn');
      const dashLinkBtn = document.getElementById('landing-dashboard-link');

      if (!isLoggedIn) {
        // Guest user: show ONLY partial details + clear "If you need total information, please login." message
        if (loginGateEl) loginGateEl.style.display = 'block';
        if (fullDetailsEl) fullDetailsEl.style.display = 'none';
        if (favBtn) favBtn.style.display = 'none';
        if (dashLinkBtn) dashLinkBtn.style.display = 'none';
      } else {
        // Logged in user: unlock full details + dashboard shortcut
        if (loginGateEl) loginGateEl.style.display = 'none';
        if (fullDetailsEl) fullDetailsEl.style.display = 'block';
        if (favBtn) favBtn.style.display = 'inline-flex';
        if (dashLinkBtn) dashLinkBtn.style.display = 'inline-flex';

        const localEl = document.getElementById('result-plant-local');
        const partsEl = document.getElementById('result-parts-used');
        const propsEl = document.getElementById('result-properties-badges');
        const usesEl = document.getElementById('result-traditional-uses');
        const prepEl = document.getElementById('result-preparation');
        const precEl = document.getElementById('result-precautions');
        const toxEl = document.getElementById('result-toxicity');
        const nutMetricsEl = document.getElementById('landing-nut-metrics');

        if (localEl) localEl.textContent = `Local / Regional Names: ${plant.localNames || 'None verified'}`;
        if (partsEl) partsEl.textContent = Array.isArray(plant.partsUsed) ? plant.partsUsed.join(', ') : (plant.partsUsed || 'Leaves / Kernel');
        if (usesEl) usesEl.textContent = plant.traditionalUses || plant.potentialHealthBenefits || '';
        if (prepEl) prepEl.textContent = plant.preparationMethods || '';
        if (precEl) precEl.textContent = plant.precautions || plant.allergenWarning || 'Consult a qualified practitioner before therapeutic use.';
        if (toxEl) toxEl.textContent = plant.knownToxicity ? `Safety Note: ${plant.knownToxicity}` : '';

        if (nutMetricsEl) {
          if (isNut && (plant.calories || plant.protein)) {
            nutMetricsEl.style.display = 'grid';
            const cal = document.getElementById('landing-nut-cal');
            const pro = document.getElementById('landing-nut-protein');
            const fat = document.getElementById('landing-nut-fat');
            const fib = document.getElementById('landing-nut-fiber');
            if (cal) cal.textContent = plant.calories || '579 kcal';
            if (pro) pro.textContent = plant.protein || '18.2 g';
            if (fat) fat.textContent = plant.healthyFats || '45.0 g';
            if (fib) fib.textContent = plant.dietaryFiber || '8.5 g';
          } else {
            nutMetricsEl.style.display = 'none';
          }
        }

        if (propsEl && plant.medicinalProperties) {
          propsEl.innerHTML = plant.medicinalProperties.map(p =>
            `<span style="background: #DCFCE7; color: #15803D; padding: 0.3rem 0.65rem; border-radius: 8px; font-size: 0.8rem; font-weight: 600;">${p}</span>`
          ).join('');
        }

        const favLabel = document.getElementById('fav-btn-label');
        if (favBtn && favLabel) {
          favBtn.onclick = async () => {
            try {
              const user = JSON.parse(localStorage.getItem('medleaf_user') || '{}');
              await fetch(`${API_BASE}/api/favorites`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(user.id ? { 'x-user-id': user.id } : {})
                },
                body: JSON.stringify({
                  plantId: plant.plantId,
                  commonName: plant.commonName,
                  scientificName: plant.scientificName
                })
              });
              favLabel.textContent = 'Saved to Favorites!';
              favBtn.style.background = '#EBF7F0';
              favBtn.style.color = '#15803D';
            } catch (e) {
              console.error('Error saving favorite:', e);
            }
          };
        }
      }

      placeholderResult.style.display = 'block';
      if (window.lucide) window.lucide.createIcons();
      placeholderResult.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    // --- 5. Camera Modal / Stream Support ---
  const cameraModal = document.getElementById('camera-modal');
  const closeCameraBtn = document.getElementById('close-camera-modal-btn');
  const snapPhotoBtn = document.getElementById('snap-photo-btn');
  const nativeCamFallbackBtn = document.getElementById('native-camera-fallback-btn');
  const videoStream = document.getElementById('camera-stream');
  let mediaStream = null;

  if (openCameraBtn) {
    openCameraBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false
          });
          if (videoStream) {
            videoStream.srcObject = mediaStream;
            try { await videoStream.play(); } catch (playErr) {}
            cameraModal.classList.add('active');
          }
        } catch (err) {
          console.warn('Camera access denied or unavailable, falling back to native camera:', err);
          if (cameraInput) cameraInput.click();
        }
      } else if (cameraInput) {
        cameraInput.click();
      }
    });
  }

  if (nativeCamFallbackBtn) {
    nativeCamFallbackBtn.addEventListener('click', () => {
      stopCameraStream();
      if (cameraInput) cameraInput.click();
    });
  }

  function stopCameraStream() {
    if (mediaStream) {
      mediaStream.getTracks().forEach(track => track.stop());
      mediaStream = null;
    }
    if (cameraModal) {
      cameraModal.classList.remove('active');
    }
  }

  if (closeCameraBtn) {
    closeCameraBtn.addEventListener('click', stopCameraStream);
  }

  if (cameraModal) {
    cameraModal.addEventListener('click', (e) => {
      if (e.target === cameraModal) {
        stopCameraStream();
      }
    });
  }

  if (snapPhotoBtn && videoStream) {
    snapPhotoBtn.addEventListener('click', () => {
      let w = videoStream.videoWidth || 640;
      let h = videoStream.videoHeight || 480;
      if (w > 1024 || h > 1024) {
        if (w > h) { h = Math.round((h * 1024) / w); w = 1024; }
        else { w = Math.round((w * 1024) / h); h = 1024; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(videoStream, 0, 0, w, h);

      canvas.toBlob((blob) => {
        if (!blob) return;
        const file = new File([blob], `camera_scan_${Date.now()}.jpg`, { type: 'image/jpeg' });
        stopCameraStream();
        handleSelectedFile(file);
      }, 'image/jpeg', 0.85);
    });
  }

  // --- 6. Featured Plants "View Plant" Modal ---
  const plantModal = document.getElementById('plant-modal');
  const plantModalClose = document.getElementById('plant-modal-close');
  const plantModalTitle = document.getElementById('plant-modal-title');
  const plantModalSci = document.getElementById('plant-modal-sci');
  const plantModalDesc = document.getElementById('plant-modal-desc');
  const plantModalImg = document.getElementById('plant-modal-img');

  const plantData = {
    tulsi: {
      name: 'Tulsi (Holy Basil)',
      sci: 'Ocimum sanctum',
      img: 'assets/images/tulsi_real.jpg',
      desc: 'Known as the "Queen of Herbs", Tulsi is an adaptogenic herb revered in traditional Ayurvedic medicine for its potent respiratory, antimicrobial, and stress-relieving properties.'
    },
    neem: {
      name: 'Neem',
      sci: 'Azadirachta indica',
      img: 'assets/images/neem_real.jpg',
      desc: 'Celebrated for its broad-spectrum antimicrobial, antifungal, and anti-inflammatory attributes. Its leaves and bark have been utilized for millennia in skin and dental wellness.'
    },
    aloe: {
      name: 'Aloe Vera',
      sci: 'Aloe barbadensis Miller',
      img: 'https://images.unsplash.com/photo-1596547609652-9cf5d8d76921?auto=format&fit=crop&w=800&q=80',
      desc: 'A succulent rich in acemannan, vitamins, and antioxidants. Widely used for thermal soothing, dermal barrier regeneration, and metabolic support.'
    },
    ashwagandha: {
      name: 'Ashwagandha',
      sci: 'Withania somnifera',
      img: 'https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?auto=format&fit=crop&w=800&q=80',
      desc: 'A revered restorative Rasayana herb in Ayurveda, known for modulating cortisol, supporting cognitive clarity, and boosting cellular vitality.'
    },
    moringa: {
      name: 'Moringa (Drumstick Tree)',
      sci: 'Moringa oleifera',
      img: 'https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?auto=format&fit=crop&w=800&q=80',
      desc: 'A nutrient-dense superfood herb containing 7x more Vitamin C than oranges and dense polyphenol antioxidants that combat oxidative stress.'
    },
    mint: {
      name: 'Mint (Peppermint)',
      sci: 'Mentha piperita',
      img: 'https://images.unsplash.com/photo-1628556270448-4d4e4148e1b1?auto=format&fit=crop&w=800&q=80',
      desc: 'A cooling therapeutic aromatic herb high in menthol, widely recognized for digestive easing, respiratory decongestion, and antispasmodic effects.'
    }
  };

  document.querySelectorAll('.view-plant-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const plantKey = e.currentTarget.getAttribute('data-plant');
      const plant = plantData[plantKey];
      if (plant && plantModal) {
        if (plantModalTitle) plantModalTitle.textContent = plant.name;
        if (plantModalSci) plantModalSci.textContent = plant.sci;
        if (plantModalDesc) plantModalDesc.textContent = plant.desc;
        if (plantModalImg) plantModalImg.src = plant.img;
        plantModal.classList.add('active');
        if (window.lucide) window.lucide.createIcons();
      }
    });
  });

  if (plantModalClose) {
    plantModalClose.addEventListener('click', () => {
      plantModal.classList.remove('active');
    });
  }

  if (plantModal) {
    plantModal.addEventListener('click', (e) => {
      if (e.target === plantModal) {
        plantModal.classList.remove('active');
      }
    });
  }

  // --- 7. Smooth Scroll for Internal Anchor Links ---
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
      const targetId = this.getAttribute('href');
      if (targetId && targetId !== '#') {
        const targetElement = document.querySelector(targetId);
        if (targetElement) {
          e.preventDefault();
          const headerHeight = header ? header.offsetHeight : 70;
          const elementPosition = targetElement.getBoundingClientRect().top;
          const offsetPosition = elementPosition + window.pageYOffset - headerHeight - 16;

          window.scrollTo({
            top: offsetPosition,
            behavior: 'smooth'
          });
        }
      }
    });
  });

  // --- 8. Authentication (Login & Register) Modal Controller ---
  const authModal = document.getElementById('auth-modal');
  const authModalClose = document.getElementById('auth-modal-close');
  const navLoginBtn = document.getElementById('nav-login-btn');
  const navRegisterBtn = document.getElementById('nav-register-btn');
  const mobileLoginBtn = document.getElementById('mobile-login-btn');
  const mobileRegisterBtn = document.getElementById('mobile-register-btn');
  const tabLogin = document.getElementById('tab-login');
  const tabRegister = document.getElementById('tab-register');
  const authTitle = document.getElementById('auth-modal-title');
  const authSubtitle = document.getElementById('auth-modal-subtitle');
  const authNameGroup = document.getElementById('auth-name-group');
  const authRoleGroup = document.getElementById('auth-role-group');
  const authRoleSelect = document.getElementById('auth-role');
  const authSubmitBtn = document.getElementById('auth-submit-btn');
  const authAlert = document.getElementById('auth-alert');
  const authForm = document.getElementById('auth-form');
  const userProfileBadge = document.getElementById('user-profile-badge');
  const userDisplayName = document.getElementById('user-display-name');
  const logoutBtn = document.getElementById('logout-btn');

  let currentAuthMode = 'login'; // 'login' or 'register'

  function openAuthModal(mode) {
    currentAuthMode = mode;
    authAlert.style.display = 'none';
    if (mode === 'login') {
      tabLogin.style.background = '#FFFFFF';
      tabLogin.style.color = '#2C1A0E';
      tabLogin.style.boxShadow = '0 2px 4px rgba(0,0,0,0.05)';
      tabRegister.style.background = 'transparent';
      tabRegister.style.color = '#6B3F1F';
      tabRegister.style.boxShadow = 'none';

      authTitle.textContent = 'Welcome Back';
      authSubtitle.textContent = 'Sign in to your botanical research account';
      if (authNameGroup) authNameGroup.style.display = 'none';
      if (authRoleGroup) authRoleGroup.style.display = 'none';
      authSubmitBtn.innerHTML = '<span>Sign In</span>';
    } else {
      tabRegister.style.background = '#FFFFFF';
      tabRegister.style.color = '#2C1A0E';
      tabRegister.style.boxShadow = '0 2px 4px rgba(0,0,0,0.05)';
      tabLogin.style.background = 'transparent';
      tabLogin.style.color = '#6B3F1F';
      tabLogin.style.boxShadow = 'none';

      authTitle.textContent = 'Create Account';
      authSubtitle.textContent = 'Join the MedLeaf AI botanical platform with customized role access';
      if (authNameGroup) authNameGroup.style.display = 'block';
      if (authRoleGroup) authRoleGroup.style.display = 'block';
      authSubmitBtn.innerHTML = '<span>Create Account</span>';
    }
    authModal.style.display = 'flex';
    authModal.classList.add('active');
    if (window.lucide) window.lucide.createIcons();
  }

  function closeAuthModal() {
    authModal.style.display = 'none';
    authModal.classList.remove('active');
  }

  if (navLoginBtn) navLoginBtn.addEventListener('click', () => openAuthModal('login'));
  if (navRegisterBtn) navRegisterBtn.addEventListener('click', () => openAuthModal('register'));
  if (mobileLoginBtn) mobileLoginBtn.addEventListener('click', () => openAuthModal('login'));
  if (mobileRegisterBtn) mobileRegisterBtn.addEventListener('click', () => openAuthModal('register'));
  if (tabLogin) tabLogin.addEventListener('click', () => openAuthModal('login'));
  if (tabRegister) tabRegister.addEventListener('click', () => openAuthModal('register'));
  if (authModalClose) authModalClose.addEventListener('click', closeAuthModal);

  if (authModal) {
    authModal.addEventListener('click', (e) => {
      if (e.target === authModal) closeAuthModal();
    });
  }

  // Restore authenticated session from localStorage
  const storedUser = localStorage.getItem('medleaf_user');
  if (storedUser) {
    try {
      const u = JSON.parse(storedUser);
      setAuthenticatedUser(u);
    } catch (e) {}
  }

  function setAuthenticatedUser(user) {
    if (navLoginBtn) navLoginBtn.style.display = 'none';
    if (navRegisterBtn) navRegisterBtn.style.display = 'none';
    if (userProfileBadge) {
      userProfileBadge.style.display = 'inline-flex';
      userDisplayName.textContent = user.name || user.email;
    }
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      localStorage.removeItem('medleaf_user');
      localStorage.removeItem('medleaf_token');
      if (userProfileBadge) userProfileBadge.style.display = 'none';
      if (navLoginBtn) navLoginBtn.style.display = 'inline-flex';
      if (navRegisterBtn) navRegisterBtn.style.display = 'inline-flex';
    });
  }

  // Handle Auth Form Submission
  if (authForm) {
    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      authAlert.style.display = 'none';
      const email = document.getElementById('auth-email').value;
      const password = document.getElementById('auth-password').value;
      const name = document.getElementById('auth-name').value;
      const role = (authRoleSelect && authRoleSelect.value) ? authRoleSelect.value : 'user';

      authSubmitBtn.disabled = true;
      authSubmitBtn.innerHTML = '<span>Processing...</span>';

      const endpoint = currentAuthMode === 'login' ? `${API_BASE}/api/auth/login` : `${API_BASE}/api/auth/register`;
      const payload = currentAuthMode === 'login' ? { email, password } : { name, email, password, role };

      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        const data = await response.json();
        authSubmitBtn.disabled = false;
        authSubmitBtn.innerHTML = currentAuthMode === 'login' ? '<span>Sign In</span>' : '<span>Create Account</span>';

        if (!data.success) {
          authAlert.style.display = 'block';
          authAlert.style.background = 'rgba(239, 68, 68, 0.12)';
          authAlert.style.color = '#B91C1C';
          authAlert.style.border = '1px solid rgba(239, 68, 68, 0.3)';
          authAlert.textContent = data.message || 'Authentication error.';
          return;
        }

        authAlert.style.display = 'block';
        authAlert.style.background = 'rgba(46, 179, 105, 0.15)';
        authAlert.style.color = '#15803D';
        authAlert.style.border = '1px solid rgba(46, 179, 105, 0.3)';
        authAlert.textContent = data.message || 'Success!';

        if (currentAuthMode === 'login') {
          localStorage.setItem('medleaf_user', JSON.stringify(data.user));
          if (data.token) localStorage.setItem('medleaf_token', data.token);
          setAuthenticatedUser(data.user);
          
          setTimeout(() => {
            closeAuthModal();
            // Directly navigate to full dedicated User Dashboard
            window.location.href = '/dashboard/';
          }, 400);
        } else {
          // If registered successfully, automatically switch to login tab
          setTimeout(() => { openAuthModal('login'); }, 1000);
        }
      } catch (err) {
        authSubmitBtn.disabled = false;
        authSubmitBtn.innerHTML = currentAuthMode === 'login' ? '<span>Sign In</span>' : '<span>Create Account</span>';
        authAlert.style.display = 'block';
        authAlert.style.background = 'rgba(239, 68, 68, 0.12)';
        authAlert.style.color = '#B91C1C';
        authAlert.textContent = 'Server connection failed. Please verify your connection or try again.';
      }
    });
  }

  // --- 9. Dashboard Dynamic Data & Actions ---
  const dashRefreshBtn = document.getElementById('dash-refresh-btn');
  const dashPlantsCount = document.getElementById('kpi-plants-count');
  const dashNutsCount = document.getElementById('kpi-nuts-count');
  const dashQuickNutBtn = document.getElementById('dash-quick-nut-btn');
  const clearHistoryBtn = document.getElementById('clear-history-btn');
  const dashHistoryList = document.getElementById('dash-history-list');

  async function fetchDashboardMetrics() {
    try {
      const res = await fetch(`${API_BASE}/api/health`);
      const data = await res.json();
      if (dashPlantsCount && data.plantClassesCount) dashPlantsCount.textContent = data.plantClassesCount;
      if (dashNutsCount && data.nutClassesCount) dashNutsCount.textContent = data.nutClassesCount;
    } catch (e) {
      console.log('Using cached dashboard counters');
    }
  }

  fetchDashboardMetrics();
  if (dashRefreshBtn) dashRefreshBtn.addEventListener('click', fetchDashboardMetrics);

  if (clearHistoryBtn && dashHistoryList) {
    clearHistoryBtn.addEventListener('click', () => {
      dashHistoryList.innerHTML = '<div style="padding: 1.5rem; text-align: center; color: #9C7A5A; font-size: 0.9rem;">No scans recorded yet. Perform a scan above!</div>';
    });
  }

  if (dashQuickNutBtn) {
    dashQuickNutBtn.addEventListener('click', () => {
      const uploadSec = document.getElementById('upload-section');
      if (uploadSec) uploadSec.scrollIntoView({ behavior: 'smooth' });
    });
  }
});


