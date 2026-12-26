(() => {
  'use strict';

  const TEASER_PUZZLES = window.TEASER_PUZZLES || [];
  const ZHUYIN_CHARS = window.ZHUYIN_CHARS || [];
  const DEMO_PLAYERS = window.DEMO_PLAYERS || [];
  const MASCOT_QUOTES = window.MASCOT_QUOTES || [];
  const createRealtimeEngine = window.createRealtimeEngine;

  const HOST_STORAGE_PREFIX = 'bopomofo_host_room_v2_';
  const LAST_HOST_ROOM_KEY = 'bopomofo_last_host_code';
  const CLIENT_ID_KEY = 'bopomofo_client_pid';
  const CLIENT_NAME_KEY = 'bopomofo_client_name';
  const CLIENT_GIFT_KEY = 'bopomofo_client_gift';

  // 判斷執行角色：無 ?host= 為大屏主控端，有 ?host= 為手機參與者端
  const urlParams = new URLSearchParams(window.location.search);
  const hostRoomParam = urlParams.get('host')?.trim() || '';
  const isParticipantMode = Boolean(hostRoomParam);

  const state = {
    teaserIndex: 0,
    teaserFlipped: false,
    currentRoom: null,
    activePhase: 'wishes',
    antiPeek: true,
    showWishDetails: false,
    qrLarge: false,
    qrCustomBaseUrl: '',
    realtime: null,
    peerCount: 0,
    processedMsgIds: new Set(),

    // 參與者端狀態
    participantId: '',
    participantName: '',
    clientVersion: 0,
    clientRoomState: null
  };

  // --------------------------------------------------------------------------
  // DOM 元素快取
  // --------------------------------------------------------------------------
  const els = {
    viewHome: document.getElementById('view-home'),
    viewRoom: document.getElementById('view-room'),
    viewParticipant: document.getElementById('view-participant'),
    hostHeaderActions: document.getElementById('host-header-actions'),
    brandHomeLink: document.getElementById('brand-home-link'),
    backHomeBtn: document.getElementById('back-home-btn'),

    // 頂部與彈窗
    helpBtn: document.getElementById('help-btn'),
    openCreateRoomBtn: document.getElementById('open-create-room-btn'),
    heroJoinRoomBtn: document.getElementById('hero-join-room-btn'),
    heroImportJsonInput: document.getElementById('hero-import-json-input'),
    createRoomForm: document.getElementById('create-room-form'),
    createRoomName: document.getElementById('create-room-name'),
    createRoomBudget: document.getElementById('create-room-budget'),
    editRoomMetaBtn: document.getElementById('edit-room-meta-btn'),
    editRoomForm: document.getElementById('edit-room-form'),
    editRoomName: document.getElementById('edit-room-name'),
    editRoomBudget: document.getElementById('edit-room-budget'),
    joinRoomForm: document.getElementById('join-room-form'),
    joinRoomCode: document.getElementById('join-room-code'),
    joinPlayerName: document.getElementById('join-player-name'),
    joinFormError: document.getElementById('join-form-error'),

    // 首頁熱身題卡
    teaserQuestion: document.getElementById('teaser-question'),
    teaserAnswer: document.getElementById('teaser-answer'),
    teaserAnswerText: document.getElementById('teaser-answer-text'),
    flipTeaserBtn: document.getElementById('flip-teaser-btn'),
    nextTeaserBtn: document.getElementById('next-teaser-btn'),

    // 主控端房間
    roomDisplayName: document.getElementById('room-display-name'),
    hostConnBadge: document.getElementById('host-conn-badge'),
    hostConnText: document.getElementById('host-conn-text'),
    hostPeerCount: document.getElementById('host-peer-count'),
    roomCodeDisplay: document.getElementById('room-code-display'),
    roomBudgetDisplay: document.getElementById('room-budget-display'),
    copyRoomCodeBtn: document.getElementById('copy-room-code-btn'),
    phaseSteps: document.querySelectorAll('.phase-step'),
    phasePanels: document.querySelectorAll('.phase-panel'),
    toggleLockWishesBtn: document.getElementById('toggle-lock-wishes-btn'),
    toggleAntipeekBtn: document.getElementById('toggle-antipeek-btn'),
    togglePrivacyNamesBtn: document.getElementById('toggle-privacy-names-btn'),
    copyHostResumeBtn: document.getElementById('copy-host-resume-btn'),
    exportJsonBtn: document.getElementById('export-json-btn'),
    importJsonInput: document.getElementById('import-json-input'),
    resetRoomBtn: document.getElementById('reset-room-btn'),

    // 主控端階段一：寫願望 + 注音鍵盤
    wishForm: document.getElementById('wish-form'),
    playerNameInput: document.getElementById('player-name-input'),
    wishGiftInput: document.getElementById('wish-gift-input'),
    wishZhuyinInput: document.getElementById('wish-zhuyin-input'),
    toggleKeyboardBtn: document.getElementById('toggle-keyboard-btn'),
    zhuyinKeyboard: document.getElementById('zhuyin-keyboard'),
    kbKeysGrid: document.getElementById('kb-keys-grid'),
    kbSpaceBtn: document.getElementById('kb-space-btn'),
    kbBackspaceBtn: document.getElementById('kb-backspace-btn'),
    kbClearBtn: document.getElementById('kb-clear-btn'),
    fillDemoPlayersBtn: document.getElementById('fill-demo-players-btn'),
    wishCount: document.getElementById('wish-count'),
    wishListGrid: document.getElementById('wish-list-grid'),
    goPhaseDrawBtn: document.getElementById('go-phase-draw-btn'),

    // 主控端階段二 & 三
    runPairingBtn: document.getElementById('run-pairing-btn'),
    insertLatecomersBtn: document.getElementById('insert-latecomers-btn'),
    copyAllTasksBtn: document.getElementById('copy-all-tasks-btn'),
    pairingCardsGrid: document.getElementById('pairing-cards-grid'),
    revealAllGiftsBtn: document.getElementById('reveal-all-gifts-btn'),
    unboxGrid: document.getElementById('unbox-grid'),

    // 掃碼懸浮球 & 浮動 QR 小卡
    scanFab: document.getElementById('scan-fab'),
    fabPeerBadge: document.getElementById('fab-peer-badge'),
    qrFloatCard: document.getElementById('qr-float-card'),
    qrCardDragHandle: document.getElementById('qr-card-drag-handle'),
    qrSizeBtn: document.getElementById('qr-size-btn'),
    qrCloseBtn: document.getElementById('qr-close-btn'),
    qrCodeBox: document.getElementById('qr-code-box'),
    qrRoomCode: document.getElementById('qr-room-code'),
    qrPeerCount: document.getElementById('qr-peer-count'),
    qrWishCount: document.getElementById('qr-wish-count'),
    qrFileUrlWrap: document.getElementById('qr-file-url-wrap'),
    qrCustomUrlInput: document.getElementById('qr-custom-url-input'),
    qrCopyLinkBtn: document.getElementById('qr-copy-link-btn'),
    qrNewCodeBtn: document.getElementById('qr-new-code-btn'),

    // 參與者端元件
    pConnBadge: document.getElementById('p-conn-badge'),
    pConnText: document.getElementById('p-conn-text'),
    pRoomCode: document.getElementById('p-room-code'),
    pNameInput: document.getElementById('p-name-input'),
    pReconnectBtn: document.getElementById('p-reconnect-btn'),
    pSwitchUserBtn: document.getElementById('p-switch-user-btn'),
    pLoadingCard: document.getElementById('p-loading-card'),
    pWishCard: document.getElementById('p-wish-card'),
    pRoomBudget: document.getElementById('p-room-budget'),
    pSubmittedBanner: document.getElementById('p-submitted-banner'),
    pSubmittedSummary: document.getElementById('p-submitted-summary'),
    pSubmittedActions: document.getElementById('p-submitted-actions'),
    pEditWishBtn: document.getElementById('p-edit-wish-btn'),
    pDeleteWishBtn: document.getElementById('p-delete-wish-btn'),
    pLockedBanner: document.getElementById('p-locked-banner'),
    pWishForm: document.getElementById('p-wish-form'),
    pGiftInput: document.getElementById('p-gift-input'),
    pZhuyinInput: document.getElementById('p-zhuyin-input'),
    pToggleKbBtn: document.getElementById('p-toggle-kb-btn'),
    pZhuyinKeyboard: document.getElementById('p-zhuyin-keyboard'),
    pKbKeysGrid: document.getElementById('p-kb-keys-grid'),
    pKbSpaceBtn: document.getElementById('p-kb-space-btn'),
    pKbBackspaceBtn: document.getElementById('p-kb-backspace-btn'),
    pKbClearBtn: document.getElementById('p-kb-clear-btn'),
    pTaskCard: document.getElementById('p-task-card'),
    pTaskContent: document.getElementById('p-task-content'),
    pMyWishRecap: document.getElementById('p-my-wish-recap'),
    pCopyTaskLinkBtn: document.getElementById('p-copy-task-link-btn'),
    pUnboxCard: document.getElementById('p-unbox-card'),
    pUnboxList: document.getElementById('p-unbox-list'),

    // 吉祥物與通知
    mascotContainer: document.getElementById('mascot-container'),
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toast-message'),
    confettiCanvas: document.getElementById('confetti-canvas')
  };

  // --------------------------------------------------------------------------
  // 工具函式
  // --------------------------------------------------------------------------
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let toastTimer = null;
  function showToast(msg) {
    els.toastMessage.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add('hidden');
    }, 2600);
  }

  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  function generateParticipantId() {
    return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function openModal(id) {
    document.getElementById(id)?.classList.remove('hidden');
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.add('hidden');
  }

  // 兩段式確認按鈕輔助（3 秒後自動復原，禁用原生 confirm）
  function handleTwoStepConfirm(btn, confirmHtml, onConfirmed) {
    if (btn.dataset.confirming === 'true') {
      clearTimeout(Number(btn.dataset.confirmTimer));
      btn.dataset.confirming = 'false';
      btn.classList.remove('confirming');
      if (btn.dataset.origHtml) btn.innerHTML = btn.dataset.origHtml;
      onConfirmed();
      return;
    }

    btn.dataset.origHtml = btn.innerHTML;
    btn.dataset.confirming = 'true';
    btn.classList.add('confirming');
    btn.innerHTML = confirmHtml;

    const timer = setTimeout(() => {
      btn.dataset.confirming = 'false';
      btn.classList.remove('confirming');
      if (btn.dataset.origHtml) btn.innerHTML = btn.dataset.origHtml;
    }, 3000);
    btn.dataset.confirmTimer = String(timer);
  }

  function saveHostRoom(room) {
    if (!room) return;
    try {
      localStorage.setItem(HOST_STORAGE_PREFIX + room.code, JSON.stringify(room));
    } catch {
      // 忽略本機儲存配額限制
    }
  }

  function loadHostRoom(code) {
    try {
      const raw = localStorage.getItem(HOST_STORAGE_PREFIX + code);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function encodeJsonToBase64Url(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeJsonFromBase64Url(str) {
    const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
    const binary = atob(base64 + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  // --------------------------------------------------------------------------
  // 彩帶特效
  // --------------------------------------------------------------------------
  let confettiParticles = [];
  let confettiRaf = null;

  function launchConfetti() {
    const canvas = els.confettiCanvas;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#a93226', '#1c1c1e', '#c99e32', '#2a635d', '#b86b35'];
    confettiParticles = Array.from({ length: 70 }, () => ({
      x: canvas.width * (0.25 + Math.random() * 0.5),
      y: canvas.height * 0.35,
      vx: (Math.random() - 0.5) * 14,
      vy: Math.random() * -11 - 4,
      size: Math.random() * 7 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      rotation: Math.random() * 360,
      vr: (Math.random() - 0.5) * 14,
      alpha: 1
    }));

    if (confettiRaf) cancelAnimationFrame(confettiRaf);
    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      confettiParticles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.35;
        p.rotation += p.vr;
        p.alpha -= 0.013;
        if (p.alpha <= 0) return;

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
        ctx.restore();
      });

      confettiParticles = confettiParticles.filter((p) => p.alpha > 0);
      if (confettiParticles.length > 0) {
        confettiRaf = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };
    confettiRaf = requestAnimationFrame(render);
  }

  // --------------------------------------------------------------------------
  // 虛擬注音小鍵盤通用建構器（主控端與參與者端共用）
  // --------------------------------------------------------------------------
  function setupZhuyinKeyboard(config) {
    const {
      gridEl,
      keyboardEl,
      toggleBtn,
      inputEl,
      giftInputEl,
      spaceBtn,
      backspaceBtn,
      clearBtn
    } = config;

    let manualEdited = false;

    gridEl.innerHTML = ZHUYIN_CHARS.map((ch, idx) => {
      const isFinal = idx >= 21;
      return `<button type="button" class="kb-key ${isFinal ? 'is-final' : ''}" data-key="${escapeHtml(ch)}">${escapeHtml(ch)}</button>`;
    }).join('');

    toggleBtn.addEventListener('click', () => {
      keyboardEl.classList.toggle('hidden');
    });

    gridEl.addEventListener('click', (e) => {
      const keyBtn = e.target.closest('.kb-key');
      if (!keyBtn) return;
      const ch = keyBtn.dataset.key;
      const current = inputEl.value.trim();
      inputEl.value = current ? `${current} ${ch}` : ch;
      manualEdited = true;
    });

    spaceBtn.addEventListener('click', () => {
      const val = inputEl.value;
      if (val && !val.endsWith(' ')) {
        inputEl.value = `${val} `;
      }
      manualEdited = true;
    });

    backspaceBtn.addEventListener('click', () => {
      const val = inputEl.value.trimEnd();
      if (!val) {
        inputEl.value = '';
        manualEdited = false;
        return;
      }
      const chars = Array.from(val);
      chars.pop();
      const next = chars.join('').trimEnd();
      inputEl.value = next;
      manualEdited = next.length > 0;
    });

    clearBtn.addEventListener('click', () => {
      inputEl.value = '';
      manualEdited = false;
    });

    inputEl.addEventListener('input', () => {
      manualEdited = inputEl.value.trim().length > 0;
    });

    giftInputEl.addEventListener('input', () => {
      const text = giftInputEl.value;
      if (!text.trim()) {
        manualEdited = false;
        inputEl.value = '';
        return;
      }
      if (!manualEdited && typeof window.convertGiftToZhuyin === 'function') {
        inputEl.value = window.convertGiftToZhuyin(text);
      }
    });

    return {
      resetManualFlag() {
        manualEdited = false;
      }
    };
  }

  // --------------------------------------------------------------------------
  // 視圖切換與連線狀態顯示
  // --------------------------------------------------------------------------
  function switchView(viewName) {
    els.viewHome.classList.toggle('active', viewName === 'home');
    els.viewRoom.classList.toggle('active', viewName === 'room');
    els.viewParticipant.classList.toggle('active', viewName === 'participant');

    const showFab = viewName === 'room' && !isParticipantMode;
    els.scanFab.classList.toggle('hidden', !showFab);
    if (!showFab) {
      els.qrFloatCard.classList.add('hidden');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function switchPhase(phaseName) {
    state.activePhase = phaseName;
    els.phaseSteps.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.phase === phaseName);
    });
    els.phasePanels.forEach((panel) => {
      panel.classList.toggle('active', panel.id === `phase-${phaseName}`);
    });
  }

  function updateConnBadge(badgeEl, textEl, status) {
    badgeEl.classList.remove('conn-connected', 'conn-connecting', 'conn-disconnected');
    const iconEl = badgeEl.querySelector('i');
    if (status === 'connected') {
      badgeEl.classList.add('conn-connected');
      if (iconEl) iconEl.className = 'fa-solid fa-circle-check';
      textEl.textContent = '已即時連線';
    } else if (status === 'disconnected') {
      badgeEl.classList.add('conn-disconnected');
      if (iconEl) iconEl.className = 'fa-solid fa-triangle-exclamation';
      textEl.textContent = '已斷線';
    } else {
      badgeEl.classList.add('conn-connecting');
      if (iconEl) iconEl.className = 'fa-solid fa-spinner fa-spin';
      textEl.textContent = '連線中';
    }
  }

  // --------------------------------------------------------------------------
  // 主控端：同步狀態封包與 QR Code 浮動小卡
  // --------------------------------------------------------------------------
  function buildPublicSyncPayload(room) {
    return {
      version: room.version,
      state: {
        code: room.code,
        name: room.name,
        budget: room.budget,
        phase: room.phase || 'wishes',
        wishesLocked: Boolean(room.wishesLocked),
        wishes: room.wishes.map((w) => ({
          participantId: w.participantId || '',
          name: w.name,
          zhuyin: w.zhuyin
        })),
        pairings: (room.pairings || []).map((p) => ({
          giverId: p.giverId || '',
          giver: p.giver,
          receiver: p.receiver,
          zhuyin: p.zhuyin,
          unboxed: Boolean(p.unboxed),
          gift: p.unboxed ? p.gift : ''
        }))
      }
    };
  }

  function commitHostStateAndBroadcast() {
    const room = state.currentRoom;
    if (!room) return;
    room.version = (room.version || 0) + 1;
    saveHostRoom(room);
    updateQrStats();
    if (state.realtime) {
      state.realtime.broadcastSync(buildPublicSyncPayload(room));
    }
  }

  function getJoinUrl() {
    const room = state.currentRoom;
    if (!room) return '';
    if (window.location.protocol === 'file:') {
      const custom = state.qrCustomBaseUrl.trim();
      if (custom) {
        const sep = custom.includes('?') ? '&' : '?';
        return `${custom}${sep}host=${encodeURIComponent(room.code)}`;
      }
    }
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?host=${encodeURIComponent(room.code)}`;
  }

  function renderQrCode() {
    if (!els.qrCodeBox || typeof window.QRCode !== 'function') return;
    const url = getJoinUrl();
    els.qrCodeBox.innerHTML = '';
    const size = state.qrLarge ? 236 : 156;
    new window.QRCode(els.qrCodeBox, {
      text: url,
      width: size,
      height: size,
      colorDark: '#0b0f1e',
      colorLight: '#ffffff',
      correctLevel: window.QRCode.CorrectLevel.M
    });
  }

  function updateQrStats() {
    const room = state.currentRoom;
    if (!room) return;
    els.qrRoomCode.textContent = room.code;
    els.qrPeerCount.textContent = String(state.peerCount);
    els.hostPeerCount.textContent = String(state.peerCount);
    els.fabPeerBadge.textContent = String(room.wishes.length);
    els.qrWishCount.textContent = String(room.wishes.length);
  }

  function initQrFloatingCard() {
    if (window.location.protocol === 'file:') {
      els.qrFileUrlWrap.classList.remove('hidden');
      els.qrCustomUrlInput.addEventListener('input', () => {
        state.qrCustomBaseUrl = els.qrCustomUrlInput.value;
        renderQrCode();
      });
    }

    els.scanFab.addEventListener('click', () => {
      const opening = els.qrFloatCard.classList.contains('hidden');
      els.qrFloatCard.classList.toggle('hidden');
      if (opening) renderQrCode();
    });

    els.qrCloseBtn.addEventListener('click', () => {
      els.qrFloatCard.classList.add('hidden');
    });

    const toggleQrSize = () => {
      state.qrLarge = !state.qrLarge;
      els.qrFloatCard.classList.toggle('is-large', state.qrLarge);
      els.qrSizeBtn.innerHTML = state.qrLarge
        ? '<i class="fa-solid fa-compress"></i>'
        : '<i class="fa-solid fa-expand"></i>';
      renderQrCode();
    };

    els.qrSizeBtn.addEventListener('click', toggleQrSize);
    els.qrCodeBox.addEventListener('click', toggleQrSize);

    els.qrCopyLinkBtn.addEventListener('click', () => {
      const url = getJoinUrl();
      navigator.clipboard?.writeText(url).then(
        () => showToast('已複製掃碼加入連結！'),
        () => showToast('複製失敗，請手動複製房號')
      );
    });

    els.qrNewCodeBtn.addEventListener('click', async () => {
      if (!state.currentRoom) return;
      const newCode = generateRoomCode();
      state.currentRoom.code = newCode;
      els.roomCodeDisplay.textContent = newCode;
      saveHostRoom(state.currentRoom);
      renderQrCode();
      updateQrStats();
      await startHostRealtime(newCode);
      showToast(`已更換為新房號 ${newCode}！`);
    });

    // 無遮罩浮動 QR 小卡標題列可自由拖曳
    const card = els.qrFloatCard;
    const handle = els.qrCardDragHandle;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let originLeft = 0;
    let originTop = 0;

    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      const rect = card.getBoundingClientRect();
      originLeft = rect.left;
      originTop = rect.top;
      startX = e.clientX;
      startY = e.clientY;
      card.style.left = `${originLeft}px`;
      card.style.top = `${originTop}px`;
      card.style.right = 'auto';
      card.style.bottom = 'auto';
      handle.setPointerCapture(e.pointerId);
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const rect = card.getBoundingClientRect();
      const maxLeft = Math.max(0, window.innerWidth - rect.width);
      const maxTop = Math.max(0, window.innerHeight - rect.height);
      const nextLeft = Math.min(Math.max(0, originLeft + (e.clientX - startX)), maxLeft);
      const nextTop = Math.min(Math.max(0, originTop + (e.clientY - startY)), maxTop);
      card.style.left = `${nextLeft}px`;
      card.style.top = `${nextTop}px`;
    });

    const stopDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      if (handle.hasPointerCapture(e.pointerId)) {
        handle.releasePointerCapture(e.pointerId);
      }
    };
    handle.addEventListener('pointerup', stopDrag);
    handle.addEventListener('pointercancel', stopDrag);
  }

  // --------------------------------------------------------------------------
  // 主控端：即時連線啟動與渲染
  // --------------------------------------------------------------------------
  async function startHostRealtime(roomId) {
    if (state.realtime) {
      await state.realtime.destroy();
      state.realtime = null;
    }
    if (typeof createRealtimeEngine !== 'function') return;

    state.realtime = createRealtimeEngine({
      isHost: true,
      roomId,
      onStatusChange: (status) => {
        updateConnBadge(els.hostConnBadge, els.hostConnText, status);
      },
      onPeersChange: (count) => {
        state.peerCount = count;
        updateQrStats();
      },
      onHostHello: () => {
        const room = state.currentRoom;
        return room ? buildPublicSyncPayload(room) : null;
      },
      onHostPing: (data) => {
        const room = state.currentRoom;
        if (!room) return null;
        const needState = data?.clientVersion !== room.version;
        return needState
          ? { version: room.version, state: buildPublicSyncPayload(room).state }
          : { version: room.version };
      },
      onHostWish: (data) => {
        const room = state.currentRoom;
        if (!room || !data?.msgId) return null;
        if (state.processedMsgIds.has(data.msgId)) {
          return { msgId: data.msgId, version: room.version };
        }
        state.processedMsgIds.add(data.msgId);
        if (state.processedMsgIds.size > 500) {
          const first = state.processedMsgIds.values().next().value;
          state.processedMsgIds.delete(first);
        }

        if (room.wishesLocked) {
          return { msgId: data.msgId, version: room.version, locked: true };
        }

        const cleanName = String(data.name || '').trim().slice(0, 20);
        const cleanGift = String(data.gift || '').trim().slice(0, 30);
        const cleanZhuyin = String(data.zhuyin || '').trim().slice(0, 30);
        const pid = String(data.participantId || '');

        if (cleanName && cleanGift && cleanZhuyin) {
          const existIdx = room.wishes.findIndex(
            (w) => (pid && w.participantId === pid) || w.name === cleanName
          );
          if (existIdx >= 0) {
            room.wishes[existIdx] = { participantId: pid, name: cleanName, gift: cleanGift, zhuyin: cleanZhuyin };
            showToast(`「${cleanName}」已更新心願盲盒！`);
          } else if (room.wishes.length < 30) {
            room.wishes.push({ participantId: pid, name: cleanName, gift: cleanGift, zhuyin: cleanZhuyin });
            showToast(`收到「${cleanName}」傳來的心願盲盒！`);
          }
          commitHostStateAndBroadcast();
          renderWishes();
        }
        return { msgId: data.msgId, version: room.version };
      },
      onHostWdel: (data) => {
        const room = state.currentRoom;
        if (!room || !data?.msgId) return null;
        if (room.wishesLocked) {
          return { msgId: data.msgId, version: room.version, locked: true };
        }
        if (!state.processedMsgIds.has(data.msgId)) {
          state.processedMsgIds.add(data.msgId);
          const pid = String(data.participantId || '');
          const before = room.wishes.length;
          room.wishes = room.wishes.filter((w) => w.participantId !== pid);
          if (room.wishes.length !== before) {
            commitHostStateAndBroadcast();
            renderWishes();
            showToast('一位玩家已刪除自己的心願');
          }
        }
        return { msgId: data.msgId, version: room.version };
      }
    });

    await state.realtime.connect();
  }

  function updateLockWishesUI() {
    const locked = Boolean(state.currentRoom?.wishesLocked);
    els.toggleLockWishesBtn.innerHTML = locked
      ? '<i class="fa-solid fa-lock"></i><span>已鎖定（點此解鎖）</span>'
      : '<i class="fa-solid fa-lock-open"></i><span>鎖定心願</span>';
    els.toggleLockWishesBtn.classList.toggle('btn-danger-outline', locked);
    els.toggleLockWishesBtn.classList.toggle('btn-neon-outline', !locked);
  }

  async function enterHostRoom(room) {
    state.currentRoom = room;
    saveHostRoom(room);
    try { localStorage.setItem(LAST_HOST_ROOM_KEY, room.code); } catch {}

    els.roomDisplayName.textContent = room.name;
    els.roomCodeDisplay.textContent = room.code;
    els.roomBudgetDisplay.textContent = room.budget;

    updateLockWishesUI();
    updateAntiPeekUI();
    renderWishes();
    renderPairings();
    renderUnboxCards();
    updateQrStats();
    switchPhase(room.phase || 'wishes');
    switchView('room');
    await startHostRealtime(room.code);
  }

  function renderWishes() {
    const room = state.currentRoom;
    if (!room) return;
    els.wishCount.textContent = String(room.wishes.length);
    updateQrStats();
    updateLatecomersBtn();

    if (room.wishes.length === 0) {
      els.wishListGrid.innerHTML = `
        <div class="empty-box">
          <i class="fa-solid fa-box-open"></i>
          <p>目前還沒有人登記心願盲盒，請點擊右下角懸浮球讓大家掃碼加入！</p>
        </div>
      `;
      return;
    }

    els.wishListGrid.innerHTML = room.wishes
      .map(
        (w, idx) => `
        <article class="envelope-card">
          <div class="envelope-top">
            <span class="envelope-sender">
              <i class="fa-solid fa-cube"></i>
              ${escapeHtml(w.name)}
            </span>
            <button
              type="button"
              class="icon-delete-btn"
              data-wish-index="${idx}"
              aria-label="移除 ${escapeHtml(w.name)} 的盲盒"
            >
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
          <div>
            <span class="envelope-zhuyin">${escapeHtml(w.zhuyin)}</span>
          </div>
          <div class="envelope-gift-masked">
            ${
              state.showWishDetails
                ? `<i class="fa-solid fa-heart"></i> ${escapeHtml(w.gift)}`
                : '<i class="fa-solid fa-lock"></i> 心願內容已隱私封存'
            }
          </div>
        </article>
      `
      )
      .join('');
  }

  function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function createDerangement(items) {
    if (items.length < 2) return [];
    let receivers = shuffleArray(items);
    let tries = 0;
    while (receivers.some((r, idx) => r.name === items[idx].name) && tries < 200) {
      receivers = shuffleArray(items);
      tries += 1;
    }
    if (receivers.some((r, idx) => r.name === items[idx].name)) {
      receivers = items.map((_, idx) => items[(idx + 1) % items.length]);
    }
    return receivers;
  }

  function updateAntiPeekUI() {
    els.toggleAntipeekBtn.innerHTML = state.antiPeek
      ? '<i class="fa-solid fa-user-shield"></i><span>防偷窺：開啟</span>'
      : '<i class="fa-solid fa-eye"></i><span>防偷窺：關閉</span>';
    els.toggleAntipeekBtn.classList.toggle('btn-neon-outline', state.antiPeek);
    els.toggleAntipeekBtn.classList.toggle('btn-danger-outline', !state.antiPeek);
    els.togglePrivacyNamesBtn.classList.toggle('hidden', state.antiPeek);
    els.copyAllTasksBtn.classList.toggle('hidden', state.antiPeek);
    if (state.antiPeek) {
      state.showWishDetails = false;
    }
  }

  function updateLatecomersBtn() {
    const room = state.currentRoom;
    if (!room || !room.pairings || room.pairings.length === 0) {
      els.insertLatecomersBtn.classList.add('hidden');
      return;
    }
    const pairedNames = new Set(room.pairings.map((p) => p.giver));
    const hasLatecomer = room.wishes.some((w) => !pairedNames.has(w.name));
    els.insertLatecomersBtn.classList.toggle('hidden', !hasLatecomer);
  }

  function renderPairings() {
    const room = state.currentRoom;
    updateLatecomersBtn();
    if (!room || !room.pairings || room.pairings.length === 0) {
      els.pairingCardsGrid.innerHTML = `
        <div class="empty-box">
          <i class="fa-solid fa-ticket"></i>
          <p>至少需要 2 位玩家加入後，點擊上方「開始配對抽籤」！</p>
        </div>
      `;
      return;
    }

    els.pairingCardsGrid.innerHTML = room.pairings
      .map(
        (p, idx) => `
        <article class="task-card">
          <div class="envelope-top">
            <span class="envelope-sender">
              <i class="fa-solid fa-user-tag"></i>
              ${escapeHtml(p.giver)} 的任務
            </span>
            ${
              state.antiPeek
                ? '<span class="count-pill"><i class="fa-solid fa-shield-halved"></i> 已加密</span>'
                : `<button
                    type="button"
                    class="btn btn-glass btn-sm toggle-task-btn"
                    data-task-index="${idx}"
                  >
                    <i class="fa-regular ${p.revealedTask ? 'fa-eye-slash' : 'fa-eye'}"></i>
                    <span>${p.revealedTask ? '隱藏' : '查看任務'}</span>
                  </button>`
            }
          </div>
          <div class="task-secret-box ${(state.antiPeek || !p.revealedTask) ? 'hidden-secret' : ''}">
            <div>送禮對象：<span class="secret-blur">${escapeHtml(p.receiver)}</span></div>
            <div>對方注音密碼：<span class="secret-blur envelope-zhuyin">${escapeHtml(p.zhuyin)}</span></div>
          </div>
        </article>
      `
      )
      .join('');
  }

  function renderUnboxCards() {
    const room = state.currentRoom;
    if (!room || !room.pairings || room.pairings.length === 0) {
      els.unboxGrid.innerHTML = `
        <div class="empty-box">
          <i class="fa-solid fa-cube"></i>
          <p>完成第 2 步配對抽籤後，即可在這裡進行現場猜謎開箱！</p>
        </div>
      `;
      return;
    }

    els.unboxGrid.innerHTML = room.pairings
      .map(
        (p, idx) => `
        <article class="unbox-card">
          <div class="envelope-top">
            <span class="envelope-sender">
              <i class="fa-solid fa-gift"></i>
              由 ${escapeHtml(p.giver)} 準備
            </span>
          </div>
          <div class="unbox-clue">${escapeHtml(p.zhuyin)}</div>
          ${
            p.unboxed
              ? `
              <div class="unbox-reveal-box">
                <div><strong>許願者：</strong>${escapeHtml(p.receiver)}</div>
                <div><strong>謎底禮物：</strong>${escapeHtml(p.gift)}</div>
              </div>
            `
              : `
              <button
                type="button"
                class="btn btn-aurora btn-sm unbox-btn"
                data-unbox-index="${idx}"
              >
                <i class="fa-solid fa-box-open"></i>
                <span>開箱揭曉</span>
              </button>
            `
          }
        </article>
      `
      )
      .join('');
  }

  // --------------------------------------------------------------------------
  // 參與者端邏輯（?host=<roomId>）
  // --------------------------------------------------------------------------
  function getClientHelloPayload() {
    return {
      participantId: state.participantId,
      name: state.participantName,
      clientVersion: state.clientVersion
    };
  }

  function getClientPingPayload() {
    return {
      participantId: state.participantId,
      clientVersion: state.clientVersion
    };
  }

  function renderParticipantState() {
    const remote = state.clientRoomState;
    if (!remote) {
      els.pLoadingCard.classList.remove('hidden');
      els.pWishCard.classList.add('hidden');
      els.pTaskCard.classList.add('hidden');
      els.pUnboxCard.classList.add('hidden');
      return;
    }

    els.pLoadingCard.classList.add('hidden');
    els.pRoomBudget.textContent = remote.budget || '300 ~ 500 元';

    // 檢查自己是否已送出過心願
    const myWish = (remote.wishes || []).find(
      (w) => w.participantId === state.participantId || (state.participantName && w.name === state.participantName)
    );
    const isLocked = Boolean(remote.wishesLocked);
    els.pNameInput.disabled = false;
    els.pLockedBanner.classList.toggle('hidden', !isLocked);

    if (myWish) {
      els.pSubmittedBanner.classList.remove('hidden');
      els.pSubmittedSummary.textContent = `${myWish.name}：注音密碼「${myWish.zhuyin}」`;
      els.pSubmittedActions.classList.toggle('hidden', isLocked);
    } else {
      els.pSubmittedBanner.classList.add('hidden');
    }

    // 檢查是否有配對任務
    const myTask = (remote.pairings || []).find(
      (p) => p.giverId === state.participantId || (state.participantName && p.giver === state.participantName)
    );

    // 防止正在輸入時重繪輸入表單
    const activeTag = document.activeElement?.tagName;
    const isTypingInForm = (activeTag === 'INPUT' || activeTag === 'TEXTAREA') && els.pWishCard.contains(document.activeElement);

    if (remote.phase === 'unbox' && remote.pairings?.length > 0) {
      els.pWishCard.classList.add('hidden');
      els.pTaskCard.classList.toggle('hidden', !myTask);
      els.pUnboxCard.classList.remove('hidden');
      els.pUnboxList.innerHTML = remote.pairings
        .map(
          (p) => `
          <article class="unbox-card">
            <div class="envelope-top">
              <span class="envelope-sender"><i class="fa-solid fa-gift"></i> 由 ${escapeHtml(p.giver)} 準備</span>
            </div>
            <div class="unbox-clue">${escapeHtml(p.zhuyin)}</div>
            ${
              p.unboxed
                ? `<div class="unbox-reveal-box"><div><strong>許願者：</strong>${escapeHtml(p.receiver)}</div><div><strong>謎底禮物：</strong>${escapeHtml(p.gift)}</div></div>`
                : '<div class="envelope-gift-masked"><i class="fa-solid fa-hourglass-half"></i> 等待大屏現場開箱...</div>'
            }
          </article>
        `
        )
        .join('');
    } else if (myTask) {
      if (!isTypingInForm) els.pWishCard.classList.add('hidden');
      els.pTaskCard.classList.remove('hidden');
      els.pUnboxCard.classList.add('hidden');
      els.pTaskContent.innerHTML = `
        <p>你要為這位朋友準備交換禮物：</p>
        <div class="p-task-target">${escapeHtml(myTask.receiver)}</div>
        <p>對方的願望注音密碼是：</p>
        <div class="p-task-clue">${escapeHtml(myTask.zhuyin)}</div>
      `;

      if (myWish) {
        let localGift = '';
        try { localGift = sessionStorage.getItem(CLIENT_GIFT_KEY) || ''; } catch {}
        els.pMyWishRecap.classList.remove('hidden');
        els.pMyWishRecap.innerHTML = `
          <i class="fa-solid fa-clock-rotate-left"></i>
          我當初許的願望：<strong>${escapeHtml(myWish.zhuyin)}</strong>
          ${localGift ? `（${escapeHtml(localGift)}）` : ''}
        `;
      } else {
        els.pMyWishRecap.classList.add('hidden');
      }

      // 將個人任務備份至本機 localStorage，以便日後離線查看
      try {
        let localGift = sessionStorage.getItem(CLIENT_GIFT_KEY) || '';
        localStorage.setItem(
          `bopomofo_client_backup_${hostRoomParam}`,
          JSON.stringify({
            giver: myTask.giver,
            receiver: myTask.receiver,
            zhuyin: myTask.zhuyin,
            myZhuyin: myWish?.zhuyin || '',
            myGift: localGift
          })
        );
      } catch {}
    } else {
      if (!isTypingInForm) {
        els.pWishCard.classList.remove('hidden');
        els.pWishForm.classList.toggle('hidden', isLocked);
      }
      els.pTaskCard.classList.add('hidden');
      els.pUnboxCard.classList.add('hidden');
    }
  }

  async function initParticipantMode() {
    els.hostHeaderActions.classList.add('hidden');
    els.pRoomCode.textContent = hostRoomParam;
    switchView('participant');

    // 使用 sessionStorage 記憶本分頁身分
    let savedPid = '';
    let savedName = '';
    try {
      savedPid = sessionStorage.getItem(CLIENT_ID_KEY) || '';
      savedName = sessionStorage.getItem(CLIENT_NAME_KEY) || '';
    } catch {}

    if (!savedPid) {
      savedPid = generateParticipantId();
      try { sessionStorage.setItem(CLIENT_ID_KEY, savedPid); } catch {}
    }
    state.participantId = savedPid;
    state.participantName = savedName;
    els.pNameInput.value = savedName;

    // 檢查網址 #task=... 或本機離線備份，即使主持人電腦尚未上線也能立即顯示上次領到的任務
    const renderOfflineTask = (backup) => {
      if (!backup || !backup.receiver) return;
      if (backup.giver && !state.participantName) {
        state.participantName = backup.giver;
        els.pNameInput.value = backup.giver;
        try { sessionStorage.setItem(CLIENT_NAME_KEY, backup.giver); } catch {}
      }
      if (backup.myGift) {
        try { sessionStorage.setItem(CLIENT_GIFT_KEY, backup.myGift); } catch {}
      }
      els.pLoadingCard.classList.add('hidden');
      els.pTaskCard.classList.remove('hidden');
      els.pTaskContent.innerHTML = `
        <p>你要為這位朋友準備交換禮物：</p>
        <div class="p-task-target">${escapeHtml(backup.receiver)}</div>
        <p>對方的願望注音密碼是：</p>
        <div class="p-task-clue">${escapeHtml(backup.zhuyin)}</div>
      `;
      if (backup.myZhuyin || backup.myGift) {
        els.pMyWishRecap.classList.remove('hidden');
        els.pMyWishRecap.innerHTML = `
          <i class="fa-solid fa-clock-rotate-left"></i>
          我當初許的願望：<strong>${escapeHtml(backup.myZhuyin || '')}</strong>
          ${backup.myGift ? `（${escapeHtml(backup.myGift)}）` : ''}
        `;
      }
    };

    if (window.location.hash.startsWith('#task=')) {
      try {
        const decodedTask = decodeJsonFromBase64Url(window.location.hash.slice(6));
        renderOfflineTask(decodedTask);
      } catch {}
    } else {
      try {
        const savedBackup = localStorage.getItem(`bopomofo_client_backup_${hostRoomParam}`);
        if (savedBackup) renderOfflineTask(JSON.parse(savedBackup));
      } catch {}
    }

    // 複製專屬任務連結（含離線編碼，貼到 LINE 防忘記）
    els.pCopyTaskLinkBtn.addEventListener('click', () => {
      let payload = null;
      const remote = state.clientRoomState;
      const myTask = (remote?.pairings || []).find(
        (p) => p.giverId === state.participantId || (state.participantName && p.giver === state.participantName)
      );
      const myWish = (remote?.wishes || []).find(
        (w) => w.participantId === state.participantId || (state.participantName && w.name === state.participantName)
      );
      if (myTask) {
        let localGift = '';
        try { localGift = sessionStorage.getItem(CLIENT_GIFT_KEY) || ''; } catch {}
        payload = {
          giver: myTask.giver,
          receiver: myTask.receiver,
          zhuyin: myTask.zhuyin,
          myZhuyin: myWish?.zhuyin || '',
          myGift: localGift
        };
      } else {
        try {
          const saved = localStorage.getItem(`bopomofo_client_backup_${hostRoomParam}`);
          if (saved) payload = JSON.parse(saved);
        } catch {}
      }
      if (!payload) {
        showToast('目前尚無可保存的專屬任務');
        return;
      }
      const encoded = encodeJsonToBase64Url(payload);
      const taskUrl = `${window.location.origin}${window.location.pathname}?host=${encodeURIComponent(hostRoomParam)}#task=${encoded}`;
      navigator.clipboard?.writeText(taskUrl).then(
        () => showToast('已複製專屬任務連結！快貼到 LINE Keep 保存'),
        () => showToast('複製失敗，請手動截圖保存')
      );
    });

    els.pNameInput.addEventListener('input', () => {
      state.participantName = els.pNameInput.value.trim();
      try { sessionStorage.setItem(CLIENT_NAME_KEY, state.participantName); } catch {}
      if (state.clientRoomState) {
        renderParticipantState();
      }
    });

    const kbCtrl = setupZhuyinKeyboard({
      gridEl: els.pKbKeysGrid,
      keyboardEl: els.pZhuyinKeyboard,
      toggleBtn: els.pToggleKbBtn,
      inputEl: els.pZhuyinInput,
      giftInputEl: els.pGiftInput,
      spaceBtn: els.pKbSpaceBtn,
      backspaceBtn: els.pKbBackspaceBtn,
      clearBtn: els.pKbClearBtn
    });

    if (typeof createRealtimeEngine === 'function') {
      state.realtime = createRealtimeEngine({
        isHost: false,
        roomId: hostRoomParam,
        getClientHelloPayload,
        getClientPingPayload,
        onStatusChange: (status) => updateConnBadge(els.pConnBadge, els.pConnText, status),
        onClientSync: (data) => {
          if (data?.state) {
            state.clientVersion = data.version || 0;
            state.clientRoomState = data.state;
            renderParticipantState();
          }
        },
        onClientPong: (data) => {
          if (data?.state && (data.version || 0) !== state.clientVersion) {
            state.clientVersion = data.version;
            state.clientRoomState = data.state;
            renderParticipantState();
          }
        },
        onClientAck: (data) => {
          if (data?.version) state.clientVersion = data.version;
          if (data?.locked) {
            showToast('主辦者已鎖定心願，無法再修改或刪除');
          } else {
            showToast('已同步至主控端大屏！');
          }
        }
      });

      await state.realtime.connect(getClientHelloPayload());
    }

    // 參與者送出願望（可靠傳送佇列）
    els.pWishForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = els.pNameInput.value.trim();
      const gift = els.pGiftInput.value.trim();
      const zhuyin = els.pZhuyinInput.value.trim();

      if (!name) {
        showToast('請先在上方輸入你的暱稱！');
        els.pNameInput.focus();
        return;
      }
      if (!gift || !zhuyin) return;

      state.participantName = name;
      try {
        sessionStorage.setItem(CLIENT_NAME_KEY, name);
        sessionStorage.setItem(CLIENT_GIFT_KEY, gift);
      } catch {}

      state.realtime?.sendReliable('sendWish', {
        participantId: state.participantId,
        name,
        gift,
        zhuyin
      });
      showToast('正在傳送至大屏...');
    });

    // 修改自己已送出的心願（鎖定前）
    els.pEditWishBtn.addEventListener('click', () => {
      if (state.clientRoomState?.wishesLocked) {
        showToast('主辦者已鎖定心願，無法再修改');
        return;
      }
      const myWish = (state.clientRoomState?.wishes || []).find(
        (w) => w.participantId === state.participantId || (state.participantName && w.name === state.participantName)
      );
      let savedGift = '';
      try { savedGift = sessionStorage.getItem(CLIENT_GIFT_KEY) || ''; } catch {}
      if (savedGift) els.pGiftInput.value = savedGift;
      if (myWish?.zhuyin) els.pZhuyinInput.value = myWish.zhuyin;
      els.pGiftInput.focus();
      showToast('已帶入先前心願，修改後再點「送出心願給大屏」即可覆蓋更新');
    });

    // 刪除自己已送出的心願（鎖定前，兩段式確認）
    els.pDeleteWishBtn.addEventListener('click', () => {
      if (state.clientRoomState?.wishesLocked) {
        showToast('主辦者已鎖定心願，無法再刪除');
        return;
      }
      handleTwoStepConfirm(
        els.pDeleteWishBtn,
        '<i class="fa-solid fa-triangle-exclamation"></i><span>確認刪除</span>',
        () => {
          try { sessionStorage.removeItem(CLIENT_GIFT_KEY); } catch {}
          els.pGiftInput.value = '';
          els.pZhuyinInput.value = '';
          kbCtrl.resetManualFlag();
          state.realtime?.sendReliable('sendWdel', {
            participantId: state.participantId
          });
          showToast('正在通知大屏刪除心願...');
        }
      );
    });

    // 重連按鈕
    els.pReconnectBtn.addEventListener('click', () => {
      state.realtime?.connect(getClientHelloPayload());
      showToast('正在重新連線...');
    });

    // 換下一位按鈕
    els.pSwitchUserBtn.addEventListener('click', () => {
      state.participantId = generateParticipantId();
      state.participantName = '';
      try {
        sessionStorage.setItem(CLIENT_ID_KEY, state.participantId);
        sessionStorage.removeItem(CLIENT_NAME_KEY);
        sessionStorage.removeItem(CLIENT_GIFT_KEY);
      } catch {}
      els.pNameInput.value = '';
      els.pGiftInput.value = '';
      els.pZhuyinInput.value = '';
      kbCtrl.resetManualFlag();
      renderParticipantState();
      showToast('已切換為下一位玩家，請輸入新暱稱！');
    });

    // 喚醒與恢復網路補同步
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.realtime) {
        state.realtime.sendClientHello(getClientHelloPayload());
      }
    });
    window.addEventListener('online', () => {
      if (state.realtime) {
        state.realtime.connect(getClientHelloPayload());
      }
    });
  }

  // --------------------------------------------------------------------------
  // 主控端互動初始化
  // --------------------------------------------------------------------------
  function initTeaser() {
    const renderTeaser = () => {
      const puzzle = TEASER_PUZZLES[state.teaserIndex];
      if (!puzzle) return;
      els.teaserQuestion.textContent = `猜猜看「${puzzle.zhuyin}」可能是什麼交換禮物？`;
      els.teaserAnswerText.textContent = puzzle.answer;
      els.teaserAnswer.classList.toggle('hidden', !state.teaserFlipped);
      els.flipTeaserBtn.innerHTML = state.teaserFlipped
        ? '<span>隱藏答案</span><i class="fa-regular fa-eye-slash"></i>'
        : '<span>看答案</span><i class="fa-regular fa-eye"></i>';
    };

    renderTeaser();
    els.flipTeaserBtn.addEventListener('click', () => {
      state.teaserFlipped = !state.teaserFlipped;
      renderTeaser();
    });
    els.nextTeaserBtn.addEventListener('click', () => {
      state.teaserIndex = (state.teaserIndex + 1) % TEASER_PUZZLES.length;
      state.teaserFlipped = false;
      renderTeaser();
    });
  }

  function initHostApp() {
    initTeaser();
    initQrFloatingCard();

    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => closeModal(el.dataset.closeModal));
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        ['modal-create-room', 'modal-edit-room', 'modal-join-room', 'modal-help'].forEach(closeModal);
      }
    });

    els.helpBtn.addEventListener('click', () => openModal('modal-help'));
    els.openCreateRoomBtn.addEventListener('click', () => openModal('modal-create-room'));
    els.heroJoinRoomBtn.addEventListener('click', () => openModal('modal-join-room'));

    // 首頁直接匯入房間 JSON 檔
    els.heroImportJsonInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed || !Array.isArray(parsed.wishes) || typeof parsed.code !== 'string') {
            showToast('JSON 格式不正確，匯入失敗');
            return;
          }
          parsed.pairings = Array.isArray(parsed.pairings) ? parsed.pairings : [];
          parsed.wishesLocked = Boolean(parsed.wishesLocked);
          enterHostRoom(parsed);
          showToast('已成功匯入房間進度！');
        } catch {
          showToast('無法解析 JSON 檔案');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    els.brandHomeLink.addEventListener('click', (e) => {
      e.preventDefault();
      try { localStorage.removeItem(LAST_HOST_ROOM_KEY); } catch {}
      switchView('home');
    });
    els.backHomeBtn.addEventListener('click', () => {
      try { localStorage.removeItem(LAST_HOST_ROOM_KEY); } catch {}
      switchView('home');
    });

    // 開啟大屏派對房
    els.createRoomForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const room = {
        code: generateRoomCode(),
        name: els.createRoomName.value.trim() || '快樂鯉魚秋老虎交換禮物趴',
        budget: els.createRoomBudget.value.trim() || '300 ~ 500 元',
        phase: 'wishes',
        version: 1,
        wishes: [],
        pairings: []
      };
      closeModal('modal-create-room');
      enterHostRoom(room);
      els.qrFloatCard.classList.remove('hidden');
      renderQrCode();
      showToast(`已開啟大屏派對房 ${room.code}！`);
    });

    // 主辦人修改房間標題與預算
    els.editRoomMetaBtn.addEventListener('click', () => {
      if (!state.currentRoom) return;
      els.editRoomName.value = state.currentRoom.name || '';
      els.editRoomBudget.value = state.currentRoom.budget || '';
      openModal('modal-edit-room');
      els.editRoomName.focus();
    });

    els.editRoomForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!state.currentRoom) return;
      const newName = els.editRoomName.value.trim();
      const newBudget = els.editRoomBudget.value.trim();
      if (!newName || !newBudget) return;

      state.currentRoom.name = newName;
      state.currentRoom.budget = newBudget;
      els.roomDisplayName.textContent = newName;
      els.roomBudgetDisplay.textContent = newBudget;
      closeModal('modal-edit-room');
      commitHostStateAndBroadcast();
      showToast('已更新房間標題與預算，並同步至所有連線裝置！');
    });

    // 輸入房號加入：導向 ?host=<roomId> 進入參與者模式
    els.joinRoomForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = els.joinRoomCode.value.trim().toUpperCase();
      const nickname = els.joinPlayerName.value.trim();
      if (!/^[A-Z0-9]{4,8}$/.test(code)) {
        els.joinFormError.textContent = '請輸入正確的房間代碼（4~8 碼英數字）';
        els.joinFormError.classList.remove('hidden');
        return;
      }
      els.joinFormError.classList.add('hidden');
      if (nickname) {
        try { sessionStorage.setItem(CLIENT_NAME_KEY, nickname); } catch {}
      }
      const nextUrl = `${window.location.pathname}?host=${encodeURIComponent(code)}`;
      window.location.href = nextUrl;
    });

    // 階段切換並同步
    els.phaseSteps.forEach((btn) => {
      btn.addEventListener('click', () => {
        const phase = btn.dataset.phase;
        switchPhase(phase);
        if (state.currentRoom) {
          state.currentRoom.phase = phase;
          commitHostStateAndBroadcast();
        }
      });
    });

    els.goPhaseDrawBtn.addEventListener('click', () => {
      switchPhase('draw');
      if (state.currentRoom) {
        state.currentRoom.phase = 'draw';
        commitHostStateAndBroadcast();
      }
    });

    els.copyRoomCodeBtn.addEventListener('click', () => {
      if (!state.currentRoom) return;
      navigator.clipboard?.writeText(state.currentRoom.code).then(
        () => showToast(`已複製房號 ${state.currentRoom.code}！`),
        () => showToast('複製失敗，請手動記下房號')
      );
    });

    // 防偷窺保護切換（關閉時需兩段式確認）
    els.toggleAntipeekBtn.addEventListener('click', () => {
      if (state.antiPeek) {
        handleTwoStepConfirm(
          els.toggleAntipeekBtn,
          '<i class="fa-solid fa-triangle-exclamation"></i><span>確定關閉防偷窺</span>',
          () => {
            state.antiPeek = false;
            updateAntiPeekUI();
            renderWishes();
            renderPairings();
            showToast('已關閉防偷窺（同桌輪流查看模式）');
          }
        );
      } else {
        state.antiPeek = true;
        updateAntiPeekUI();
        renderWishes();
        renderPairings();
        showToast('已開啟防偷窺保護，大屏將隱藏所有秘密明細');
      }
    });

    // 鎖定 / 解鎖心願切換
    els.toggleLockWishesBtn.addEventListener('click', () => {
      if (!state.currentRoom) return;
      state.currentRoom.wishesLocked = !state.currentRoom.wishesLocked;
      updateLockWishesUI();
      commitHostStateAndBroadcast();
      showToast(state.currentRoom.wishesLocked ? '已鎖定心願，參與者無法再修改或刪除' : '已解鎖心願，參與者可自由修改');
    });

    // 隱私明細切換
    els.togglePrivacyNamesBtn.addEventListener('click', () => {
      state.showWishDetails = !state.showWishDetails;
      els.togglePrivacyNamesBtn.innerHTML = state.showWishDetails
        ? '<i class="fa-solid fa-eye-slash"></i><span>隱藏心願明細</span>'
        : '<i class="fa-solid fa-eye"></i><span>顯示心願明細</span>';
      renderWishes();
    });

    // 複製換機接續連結（將房間狀態編碼至網址 #room=...）
    els.copyHostResumeBtn.addEventListener('click', () => {
      if (!state.currentRoom) return;
      const encoded = encodeJsonToBase64Url(state.currentRoom);
      const resumeUrl = `${window.location.origin}${window.location.pathname}#room=${encoded}`;
      navigator.clipboard?.writeText(resumeUrl).then(
        () => showToast('已複製派對備份連結！貼到 LINE Keep，換電腦打開即可繼續'),
        () => showToast('複製失敗，請改用「匯出 JSON」備份')
      );
    });

    // 匯出 JSON
    els.exportJsonBtn.addEventListener('click', () => {
      if (!state.currentRoom) return;
      const blob = new Blob([JSON.stringify(state.currentRoom, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bopomofo-party-${state.currentRoom.code}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('已匯出房間 JSON 備份！');
    });

    // 匯入 JSON（若目前已在房間中，保留目前房號以免已掃碼手機斷線）
    els.importJsonInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed || !Array.isArray(parsed.wishes) || typeof parsed.code !== 'string') {
            showToast('JSON 格式不正確，匯入失敗');
            return;
          }
          parsed.pairings = Array.isArray(parsed.pairings) ? parsed.pairings : [];
          parsed.wishesLocked = Boolean(parsed.wishesLocked);
          if (state.currentRoom?.code) {
            parsed.code = state.currentRoom.code;
          }
          enterHostRoom(parsed);
          commitHostStateAndBroadcast();
          showToast('已成功匯入並同步至所有連線裝置！');
        } catch {
          showToast('無法解析 JSON 檔案');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // 兩段式確認一鍵清除重設
    els.resetRoomBtn.addEventListener('click', () => {
      handleTwoStepConfirm(
        els.resetRoomBtn,
        '<i class="fa-solid fa-triangle-exclamation"></i><span>再點確認清除</span>',
        () => {
          if (!state.currentRoom) return;
          state.currentRoom.wishes = [];
          state.currentRoom.pairings = [];
          state.currentRoom.wishesLocked = false;
          state.currentRoom.phase = 'wishes';
          updateLockWishesUI();
          switchPhase('wishes');
          commitHostStateAndBroadcast();
          renderWishes();
          renderPairings();
          renderUnboxCards();
          showToast('已一鍵清除並重設房間！');
        }
      );
    });

    const hostKbCtrl = setupZhuyinKeyboard({
      gridEl: els.kbKeysGrid,
      keyboardEl: els.zhuyinKeyboard,
      toggleBtn: els.toggleKeyboardBtn,
      inputEl: els.wishZhuyinInput,
      giftInputEl: els.wishGiftInput,
      spaceBtn: els.kbSpaceBtn,
      backspaceBtn: els.kbBackspaceBtn,
      clearBtn: els.kbClearBtn
    });

    // 本臺鎖定心願並加入抽籤
    els.wishForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const room = state.currentRoom;
      if (!room) return;

      const name = els.playerNameInput.value.trim();
      const gift = els.wishGiftInput.value.trim();
      const zhuyin = els.wishZhuyinInput.value.trim();
      if (!name || !gift || !zhuyin) return;

      if (room.wishes.length >= 30) {
        showToast('房間人數已達 30 人上限囉！');
        return;
      }

      if (room.wishes.some((w) => w.name === name)) {
        showToast('這個暱稱已經登記過囉，請換一個名字！');
        return;
      }

      room.wishes.push({ participantId: generateParticipantId(), name, gift, zhuyin });
      commitHostStateAndBroadcast();
      renderWishes();

      els.playerNameInput.value = '';
      els.wishGiftInput.value = '';
      els.wishZhuyinInput.value = '';
      hostKbCtrl.resetManualFlag();
      showToast(`${name} 的心願盲盒已加入待抽清單！`);
    });

    els.fillDemoPlayersBtn.addEventListener('click', () => {
      const room = state.currentRoom;
      if (!room) return;
      let added = 0;
      DEMO_PLAYERS.forEach((p) => {
        if (!room.wishes.some((w) => w.name === p.name) && room.wishes.length < 30) {
          room.wishes.push({ participantId: generateParticipantId(), ...p });
          added += 1;
        }
      });
      commitHostStateAndBroadcast();
      renderWishes();
      showToast(added > 0 ? `已加入 ${added} 位範例玩家！` : '範例玩家都已經在名單中囉');
    });

    // 兩段式刪除單筆心願（若已配對，自動為剩餘玩家遞補接軌 A->B, B->C => A->C）
    els.wishListGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.icon-delete-btn');
      if (!btn || !state.currentRoom) return;
      handleTwoStepConfirm(
        btn,
        '<i class="fa-solid fa-trash"></i>',
        () => {
          const room = state.currentRoom;
          const idx = Number(btn.dataset.wishIndex);
          const removed = room.wishes[idx];
          if (!removed) return;
          room.wishes.splice(idx, 1);

          if (room.pairings && room.pairings.length > 0) {
            if (room.wishes.length < 2) {
              room.pairings = [];
              showToast(`「${removed.name}」已退出，因不足 2 人已清空配對`);
            } else {
              const giverOfRemoved = room.pairings.find((p) => p.receiver === removed.name);
              const taskOfRemoved = room.pairings.find((p) => p.giver === removed.name);
              if (giverOfRemoved && taskOfRemoved && giverOfRemoved.giver !== taskOfRemoved.receiver) {
                giverOfRemoved.receiver = taskOfRemoved.receiver;
                giverOfRemoved.gift = taskOfRemoved.gift;
                giverOfRemoved.zhuyin = taskOfRemoved.zhuyin;
                giverOfRemoved.unboxed = taskOfRemoved.unboxed;
              }
              room.pairings = room.pairings.filter((p) => p.giver !== removed.name);
              showToast(`「${removed.name}」已退出，系統已自動為相關玩家遞補接軌！`);
            }
          }

          commitHostStateAndBroadcast();
          renderWishes();
          renderPairings();
          renderUnboxCards();
        }
      );
    });

    // 中途加入無痛安插新玩家（A->B 拆成 A->X, X->B，不打亂其他人的禮物）
    els.insertLatecomersBtn.addEventListener('click', () => {
      const room = state.currentRoom;
      if (!room || !room.pairings || room.pairings.length === 0) return;
      const pairedNames = new Set(room.pairings.map((p) => p.giver));
      const latecomers = room.wishes.filter((w) => !pairedNames.has(w.name));
      if (latecomers.length === 0) return;

      let inserted = 0;
      latecomers.forEach((x) => {
        const candidates = room.pairings.filter((p) => !p.unboxed);
        const pool = candidates.length > 0 ? candidates : room.pairings;
        const target = pool[Math.floor(Math.random() * pool.length)];
        if (!target) return;

        const newTaskForX = {
          giverId: x.participantId || '',
          giver: x.name,
          receiver: target.receiver,
          gift: target.gift,
          zhuyin: target.zhuyin,
          revealedTask: false,
          unboxed: false
        };

        target.receiver = x.name;
        target.gift = x.gift;
        target.zhuyin = x.zhuyin;
        target.unboxed = false;
        room.pairings.push(newTaskForX);
        inserted += 1;
      });

      commitHostStateAndBroadcast();
      renderPairings();
      renderUnboxCards();
      showToast(`已無痛安插 ${inserted} 位新玩家，其餘人配對不受影響！`);
    });

    // 配對抽籤
    els.runPairingBtn.addEventListener('click', () => {
      const room = state.currentRoom;
      if (!room) return;
      if (room.wishes.length < 2) {
        showToast('至少需要 2 位玩家加入才能配對喔！');
        return;
      }

      const receivers = createDerangement(room.wishes);
      room.pairings = room.wishes.map((giverWish, idx) => ({
        giverId: giverWish.participantId || '',
        giver: giverWish.name,
        receiver: receivers[idx].name,
        gift: receivers[idx].gift,
        zhuyin: receivers[idx].zhuyin,
        revealedTask: false,
        unboxed: false
      }));
      room.phase = 'draw';
      room.wishesLocked = true;
      updateLockWishesUI();

      commitHostStateAndBroadcast();
      renderPairings();
      renderUnboxCards();
      launchConfetti();
      showToast('配對抽籤完成！已即時同步專屬任務卡給所有連線手機');
    });

    els.pairingCardsGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.toggle-task-btn');
      if (!btn || !state.currentRoom) return;
      const idx = Number(btn.dataset.taskIndex);
      const item = state.currentRoom.pairings[idx];
      if (item) {
        item.revealedTask = !item.revealedTask;
        renderPairings();
      }
    });

    els.copyAllTasksBtn.addEventListener('click', () => {
      if (state.antiPeek) {
        showToast('防偷窺開啟中，為保護公平性請勿複製他人配對明細');
        return;
      }
      const room = state.currentRoom;
      if (!room || room.pairings.length === 0) {
        showToast('尚未完成配對抽籤');
        return;
      }
      const text = room.pairings
        .map((p) => `${p.giver} → 準備「${p.zhuyin}」送給 ${p.receiver}`)
        .join('\n');
      navigator.clipboard?.writeText(text).then(
        () => showToast('已複製任務清單到剪貼簿！'),
        () => showToast('複製失敗，請手動選取')
      );
    });

    // 開箱揭曉並廣播
    els.unboxGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.unbox-btn');
      if (!btn || !state.currentRoom) return;
      const idx = Number(btn.dataset.unboxIndex);
      const item = state.currentRoom.pairings[idx];
      if (item) {
        item.unboxed = true;
        state.currentRoom.phase = 'unbox';
        commitHostStateAndBroadcast();
        renderUnboxCards();
        launchConfetti();
      }
    });

    els.revealAllGiftsBtn.addEventListener('click', () => {
      const room = state.currentRoom;
      if (!room || room.pairings.length === 0) return;
      room.pairings.forEach((p) => { p.unboxed = true; });
      room.phase = 'unbox';
      commitHostStateAndBroadcast();
      renderUnboxCards();
      launchConfetti();
      showToast('全部盲盒開箱揭曉！');
    });

    // 優先檢查網址 #room=... 換機接續連結，其次檢查上次未退出房間
    if (window.location.hash.startsWith('#room=')) {
      try {
        const decodedRoom = decodeJsonFromBase64Url(window.location.hash.slice(6));
        if (decodedRoom && typeof decodedRoom.code === 'string' && Array.isArray(decodedRoom.wishes)) {
          decodedRoom.pairings = Array.isArray(decodedRoom.pairings) ? decodedRoom.pairings : [];
          decodedRoom.wishesLocked = Boolean(decodedRoom.wishesLocked);
          history.replaceState(null, '', window.location.pathname + window.location.search);
          enterHostRoom(decodedRoom);
          showToast(`已從接續連結還原房間 ${decodedRoom.code}！`);
          return;
        }
      } catch {
        showToast('接續連結格式無效，請改用匯入 JSON');
      }
    }

    // 若之前未退出房間就重新整理網頁（F5），自動恢復上次大屏房間
    try {
      const lastCode = localStorage.getItem(LAST_HOST_ROOM_KEY);
      if (lastCode) {
        const savedRoom = loadHostRoom(lastCode);
        if (savedRoom) {
          enterHostRoom(savedRoom);
        }
      }
    } catch {}
  }

  // --------------------------------------------------------------------------
  // 左下角吉祥物：自由拖曳到任何地方
  // --------------------------------------------------------------------------
  function initMascot() {
    const mascot = els.mascotContainer;
    let isPointerDown = false;
    let startX = 0;
    let startY = 0;
    let originLeft = 0;
    let originTop = 0;

    function clampPosition(left, top) {
      const rect = mascot.getBoundingClientRect();
      const maxLeft = Math.max(0, window.innerWidth - rect.width);
      const maxTop = Math.max(0, window.innerHeight - rect.height);
      return {
        left: Math.min(Math.max(0, left), maxLeft),
        top: Math.min(Math.max(0, top), maxTop)
      };
    }

    mascot.addEventListener('pointerdown', (e) => {
      isPointerDown = true;
      const rect = mascot.getBoundingClientRect();
      originLeft = rect.left;
      originTop = rect.top;
      startX = e.clientX;
      startY = e.clientY;

      mascot.style.left = `${originLeft}px`;
      mascot.style.top = `${originTop}px`;
      mascot.style.bottom = 'auto';
      mascot.style.right = 'auto';
      mascot.classList.add('dragging');
      mascot.setPointerCapture(e.pointerId);
    });

    mascot.addEventListener('pointermove', (e) => {
      if (!isPointerDown) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const clamped = clampPosition(originLeft + dx, originTop + dy);
      mascot.style.left = `${clamped.left}px`;
      mascot.style.top = `${clamped.top}px`;
    });

    const endDrag = (e) => {
      if (!isPointerDown) return;
      isPointerDown = false;
      mascot.classList.remove('dragging');
      if (mascot.hasPointerCapture(e.pointerId)) {
        mascot.releasePointerCapture(e.pointerId);
      }
    };

    mascot.addEventListener('pointerup', endDrag);
    mascot.addEventListener('pointercancel', endDrag);

    window.addEventListener('resize', () => {
      if (mascot.style.top && mascot.style.top !== 'auto') {
        const clamped = clampPosition(
          parseFloat(mascot.style.left) || 20,
          parseFloat(mascot.style.top) || 20
        );
        mascot.style.left = `${clamped.left}px`;
        mascot.style.top = `${clamped.top}px`;
      }
    });
  }

  // 啟動對應模式
  initMascot();
  if (isParticipantMode) {
    initParticipantMode();
  } else {
    initHostApp();
  }
})();
