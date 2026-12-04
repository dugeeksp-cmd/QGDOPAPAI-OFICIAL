// MÓDULO DE CHAT ISOLADO — NÃO ALTERAR EM PROMPTS DE OUTRAS ÁREAS DO HUB SEM AUTORIZAÇÃO EXPRESSA

/**
 * Controlador Autônomo da Sala de Chat (./modulos/chat/chat.html).
 * Consome exclusivamente:
 * - window.QGChatPermissions (contrato simples de sessão, sem depender de patentes do Hub)
 * - window.QGChatRepository (Firestore em tempo real nas coleções exclusivas ou localStorage)
 */

(function (global) {
  'use strict';

  let toastTimer = null;

  function showToast(message, variant) {
    const toast = document.getElementById('toast-banner');
    if (!toast) return;
    toast.textContent = message;
    toast.className = 'toast-banner is-visible';
    if (variant === 'success') toast.classList.add('toast-banner--success');
    if (variant === 'error') toast.classList.add('toast-banner--error');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove('is-visible');
    }, 3400);
  }

  function sanitizeSafeUrl(url) {
    const str = String(url || '').trim();
    if (!str) return '';
    if (
      (/^(?:\.\/|\.\.\/(?:\.\.\/)?)/.test(str) && str.replace(/^(?:\.\.\/){1,2}|\.\//, '').indexOf('..') === -1) ||
      (/^(?:uploads|assets)\//i.test(str) && str.indexOf('..') === -1) ||
      /^[a-z0-9_-]+(?:\.[a-z0-9]+)+(?:[?#][a-z0-9_=&%-]*)?$/i.test(str) ||
      /^\/(?!\/)/.test(str) ||
      /^https?:\/\//i.test(str) ||
      /^data:(image\/(jpeg|png|webp|gif)|audio\/[a-z0-9.+-]+|video\/[a-z0-9.+-]+);base64,/i.test(str) ||
      /^blob:/i.test(str)
    ) {
      return str;
    }
    return '';
  }

  function resolveAvatarSrc(rawUrl, repo, hubService) {
    if (!rawUrl) return '';
    let resolved = rawUrl;
    if (repo && typeof repo.resolveDisplaySrc === 'function') {
      resolved = repo.resolveDisplaySrc(rawUrl);
    }
    if (resolved === rawUrl && hubService && typeof hubService.resolvePhotoDisplaySrc === 'function') {
      resolved = hubService.resolvePhotoDisplaySrc(rawUrl);
    }
    const pathname = String((global.location && global.location.pathname) || '');
    const prefix = pathname.indexOf('/modulos/chat/') !== -1
      ? '../../'
      : pathname.indexOf('/modulo-chat/') !== -1
      ? '../'
      : '';
    if (prefix && typeof resolved === 'string') {
      if (resolved.indexOf('./') === 0) {
        resolved = prefix + resolved.slice(2);
      } else if (/^(?:uploads|assets)\//i.test(resolved)) {
        resolved = prefix + resolved;
      }
    }
    return sanitizeSafeUrl(resolved);
  }

  function getDefaultEmoji(sender) {
    if (!sender) return '👤';
    if (sender.profileKind === 'papai') return '🧔';
    if (sender.senderSex === 'Feminino' || sender.sexo === 'Feminino') return '👧';
    return '👦';
  }

  function renderAvatar(container, sender, repo, hubService) {
    if (!container) return;
    container.innerHTML = '';
    const safeSrc = resolveAvatarSrc(sender && sender.avatarUrl, repo, hubService);
    if (safeSrc) {
      const img = document.createElement('img');
      img.src = safeSrc;
      img.alt = 'Foto de ' + ((sender && sender.nome) || 'usuário');
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', function () {
        container.textContent = getDefaultEmoji(sender);
      });
      container.appendChild(img);
    } else {
      container.textContent = getDefaultEmoji(sender);
    }
  }

  function formatClockTime(iso) {
    const dt = iso ? new Date(iso) : new Date();
    return dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  function formatMmSs(totalSec) {
    const sec = Math.max(0, Math.floor(totalSec || 0));
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return m + ':' + s;
  }

  async function initIsolatedChat() {
    const perms = global.QGChatPermissions;
    const repo = global.QGChatRepository;
    const hubService = global.QGDataService || null;
    if (!perms || !repo) return;

    const roomTitleEl = document.getElementById('chat-room-title');
    const roomParticipantsEl = document.getElementById('chat-room-participants');
    const noSessionEl = document.getElementById('chat-no-session');
    const workspaceEl = document.getElementById('chat-workspace');
    const roomSwitcherEl = document.getElementById('chat-room-switcher');
    const privacyBadgeEl = document.getElementById('chat-room-privacy-badge');
    const simulate6hBtn = document.getElementById('btn-chat-simulate-6h');

    const creatorRequestsBar = document.getElementById('chat-creator-requests-bar');
    const creatorRequestsList = document.getElementById('chat-creator-requests-list');
    const accessGateEl = document.getElementById('chat-access-gate');
    const gateTitleEl = document.getElementById('chat-gate-title');
    const gateDescEl = document.getElementById('chat-gate-desc');
    const requestJoinBtn = document.getElementById('btn-chat-request-join');

    const conversationBoxEl = document.getElementById('chat-conversation-box');
    const messagesAreaEl = document.getElementById('chat-messages-area');

    const pickerDrawerEl = document.getElementById('chat-picker-drawer');
    const closePickerBtn = document.getElementById('btn-chat-close-picker');
    const stickersPanelEl = document.getElementById('chat-stickers-panel');
    const stickersGridEl = document.getElementById('chat-stickers-grid');
    const emojisPanelEl = document.getElementById('chat-emojis-panel');
    const customEmojisWrapEl = document.getElementById('chat-custom-emojis-wrap');
    const customEmojisGridEl = document.getElementById('chat-custom-emojis-grid');
    const nativeEmojisGridEl = document.getElementById('chat-native-emojis-grid');

    const mediaSheetEl = document.getElementById('chat-media-sheet');
    const closeMediaBtn = document.getElementById('btn-chat-close-media');
    const galleryFileInput = document.getElementById('chat-gallery-file');
    const cameraFileInput = document.getElementById('chat-camera-file');

    const recordingBarEl = document.getElementById('chat-recording-bar');
    const recordingStatusEl = document.getElementById('chat-recording-status');
    const recordingTimerEl = document.getElementById('chat-recording-timer');
    const cancelAudioBtn = document.getElementById('btn-chat-cancel-audio');
    const sendAudioBtn = document.getElementById('btn-chat-send-audio');

    const composerForm = document.getElementById('chat-composer-form');
    const togglePickerBtn = document.getElementById('btn-chat-toggle-picker');
    const textInput = document.getElementById('chat-text-input');
    const toggleMediaBtn = document.getElementById('btn-chat-toggle-media');
    const recordAudioBtn = document.getElementById('btn-chat-record-audio');

    const NATIVE_EMOJIS = [
      '😀', '😂', '🥳', '😍', '🤩', '😎', '🤗',
      '🙌', '👍', '❤️', '🔥', '⭐', '🚀', '🎮',
      '🏆', '🎉', '🦄', '👑', '⚽', '🍕', '🍦',
    ];

    const urlParams = new URLSearchParams(global.location.search);
    let selectedRoomId = urlParams.get('room') || '';

    let contract = await perms.resolveSessionContract(hubService);
    let allRooms = [];
    let allMessages = [];
    let allStickers = [];
    let enteredRoomId = '';
    let activePickerTab = 'stickers';
    let lastRenderedCount = -1;
    let lastRenderedRoomId = '';

    let recTimerId = null;
    let recStartTs = 0;
    let recElapsedSec = 0;
    let mediaRecorder = null;
    let mediaStream = null;
    let audioChunks = [];
    let activeSimAudioTimer = null;

    function getRoomDisplayTitle(room) {
      if (!room) return 'Sala de Chat';
      const kind = contract && contract.profileKind ? contract.profileKind : '';
      return (room.nameByProfile && kind && room.nameByProfile[kind]) || room.defaultName || 'Sala';
    }

    function getCurrentRoom() {
      if (!contract || !allRooms.length) return null;
      const filtered = repo.filterRoomsForContract(allRooms, contract);
      const accessible = [];
      const seen = new Set();
      filtered.fixedRooms.concat(filtered.activeRooms).forEach(function (r) {
        if (!seen.has(r.id)) {
          seen.add(r.id);
          accessible.push(r);
        }
      });

      const explicit = selectedRoomId
        ? allRooms.find(function (r) { return r.id === selectedRoomId; })
        : null;
      if (explicit) return explicit;
      return accessible[0] || allRooms[0] || null;
    }

    function syncRoomPresence(room, hasAccess) {
      if (!contract) return;
      const targetId = room && hasAccess && room.status !== 'expired' ? room.id : '';
      if (enteredRoomId && enteredRoomId !== targetId) {
        repo.leaveRoom(enteredRoomId, contract.id);
        enteredRoomId = '';
      }
      if (targetId && enteredRoomId !== targetId) {
        enteredRoomId = targetId;
        repo.enterRoom(targetId, contract);
      }
    }

    global.addEventListener('beforeunload', function () {
      if (enteredRoomId && contract) {
        repo.leaveRoom(enteredRoomId, contract.id);
      }
    });

    function playSimChime() {
      try {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(760, ctx.currentTime + 0.14);
        gain.gain.setValueAtTime(0.06, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.23);
      } catch (err) {
        // Ignora se áudio estiver bloqueado
      }
    }

    function renderPickerDrawer() {
      if (!contract) return;
      const allowedLayers = perms.getVisibleStickerLayers(contract);
      const allowedItems = (allStickers || []).filter(function (item) {
        return allowedLayers.indexOf(item.layer || 'neutro') !== -1;
      });
      const stickers = allowedItems.filter(function (i) { return i.kind !== 'emoji'; });
      const customEmojis = allowedItems.filter(function (i) { return i.kind === 'emoji'; });

      if (stickersPanelEl) stickersPanelEl.hidden = activePickerTab !== 'stickers';
      if (emojisPanelEl) emojisPanelEl.hidden = activePickerTab !== 'emojis';
      if (pickerDrawerEl) {
        pickerDrawerEl.querySelectorAll('[data-picker-tab]').forEach(function (tabBtn) {
          tabBtn.classList.toggle('is-active', tabBtn.dataset.pickerTab === activePickerTab);
        });
      }

      if (stickersGridEl) {
        stickersGridEl.innerHTML = '';
        if (stickers.length === 0) {
          stickersGridEl.innerHTML =
            '<p style="grid-column:1/-1;margin:0;font-size:12px;color:var(--text-muted);">Nenhuma figurinha disponível.</p>';
        } else {
          stickers.forEach(function (stk) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'chat-sticker-pick-btn tactile';
            btn.style.background = stk.bgColor || '#eff6ff';

            const safeImg = resolveAvatarSrc(stk.imageUrl, repo, hubService);
            if (safeImg) {
              const img = document.createElement('img');
              img.src = safeImg;
              img.alt = stk.label || 'Figurinha';
              btn.appendChild(img);
            } else {
              const sym = document.createElement('span');
              sym.textContent = stk.symbol || '⭐';
              btn.appendChild(sym);
            }

            const small = document.createElement('small');
            small.textContent = stk.label || 'Figurinha';
            btn.appendChild(small);

            btn.addEventListener('click', async function () {
              const room = getCurrentRoom();
              if (!room || !contract) return;
              await repo.sendMessage(room.id, {
                senderId: contract.id,
                senderName: contract.nome,
                senderSex: contract.sexo,
                senderAvatarUrl: contract.avatarUrl || '',
                type: 'sticker',
                sticker: stk,
              });
              if (pickerDrawerEl) pickerDrawerEl.hidden = true;
            });

            stickersGridEl.appendChild(btn);
          });
        }
      }

      if (customEmojisWrapEl && customEmojisGridEl) {
        customEmojisWrapEl.hidden = customEmojis.length === 0;
        customEmojisGridEl.innerHTML = '';
        customEmojis.forEach(function (em) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'chat-emoji-pick-btn tactile';
          btn.title = em.label || 'Emoji';
          btn.textContent = em.symbol || '⭐';
          btn.addEventListener('click', function () {
            if (!textInput) return;
            textInput.value = (textInput.value || '') + (em.symbol || '⭐');
            textInput.focus();
          });
          customEmojisGridEl.appendChild(btn);
        });
      }

      if (nativeEmojisGridEl && nativeEmojisGridEl.children.length === 0) {
        NATIVE_EMOJIS.forEach(function (sym) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'chat-emoji-pick-btn tactile';
          btn.textContent = sym;
          btn.addEventListener('click', function () {
            if (!textInput) return;
            textInput.value = (textInput.value || '') + sym;
            textInput.focus();
          });
          nativeEmojisGridEl.appendChild(btn);
        });
      }
    }

    function renderMessages(room) {
      if (!messagesAreaEl || !room || !contract) return;
      const roomMessages = (allMessages || []).filter(function (m) {
        if (m.roomId !== room.id) return false;
        const hidden = Array.isArray(m.hiddenForUserIds) ? m.hiddenForUserIds : [];
        return hidden.indexOf(contract.id) === -1;
      });

      const shouldAutoScroll =
        lastRenderedRoomId !== room.id || roomMessages.length !== lastRenderedCount;
      lastRenderedRoomId = room.id;
      lastRenderedCount = roomMessages.length;

      messagesAreaEl.innerHTML = '';
      if (roomMessages.length === 0) {
        messagesAreaEl.innerHTML =
          '<p class="chat-empty-state">Nenhuma mensagem ainda. Diga um oi para a família! 👋</p>';
        return;
      }

      roomMessages.forEach(function (msg) {
        const isMine = msg.senderId === contract.id;
        const row = document.createElement('div');
        row.className = 'chat-msg-row ' + (isMine ? 'chat-msg-row--mine' : 'chat-msg-row--other');

        const av = document.createElement('div');
        av.className = 'chat-msg-avatar';
        renderAvatar(
          av,
          {
            nome: msg.senderName,
            senderSex: msg.senderSex,
            avatarUrl: msg.senderAvatarUrl,
            profileKind: isMine ? contract.profileKind : '',
          },
          repo,
          hubService
        );
        row.appendChild(av);

        if (msg.type === 'sticker' && msg.sticker) {
          const stkWrap = document.createElement('div');
          stkWrap.className = 'chat-sticker-bubble';
          stkWrap.style.background = msg.sticker.bgColor || '#eff6ff';

          if (!isMine) {
            const who = document.createElement('span');
            who.className = 'chat-bubble__sender';
            who.textContent = msg.senderName || 'Integrante';
            stkWrap.appendChild(who);
          }

          const visual = document.createElement('div');
          const anim = msg.sticker.anim || 'pulse';
          visual.className = 'chat-sticker-visual chat-sticker-visual--' + anim;
          const safeImg = resolveAvatarSrc(msg.sticker.imageUrl, repo, hubService);
          if (safeImg) {
            const img = document.createElement('img');
            img.src = safeImg;
            img.alt = msg.sticker.label || 'Figurinha';
            visual.appendChild(img);
          } else {
            visual.textContent = msg.sticker.symbol || '⭐';
          }
          stkWrap.appendChild(visual);

          const lbl = document.createElement('span');
          lbl.className = 'chat-sticker-label';
          lbl.textContent = msg.sticker.label || 'Figurinha';
          stkWrap.appendChild(lbl);

          const tm = document.createElement('span');
          tm.className = 'chat-bubble__time';
          tm.style.color = 'var(--text-muted)';
          tm.textContent = formatClockTime(msg.createdAt);
          stkWrap.appendChild(tm);

          row.appendChild(stkWrap);
          messagesAreaEl.appendChild(row);
          return;
        }

        const bubble = document.createElement('div');
        bubble.className = 'chat-bubble';

        if (!isMine) {
          const senderSpan = document.createElement('span');
          senderSpan.className = 'chat-bubble__sender';
          senderSpan.textContent = msg.senderName || 'Integrante';
          bubble.appendChild(senderSpan);
        }

        if (msg.type === 'image') {
          const safeImg = resolveAvatarSrc(msg.mediaUrl, repo, hubService);
          if (safeImg) {
            const img = document.createElement('img');
            img.className = 'chat-media-thumb';
            img.src = safeImg;
            img.alt = msg.mediaLabel || 'Foto enviada';
            bubble.appendChild(img);
          }
        } else if (msg.type === 'video') {
          const safeVid = resolveAvatarSrc(msg.mediaUrl, repo, hubService);
          if (safeVid) {
            const vid = document.createElement('video');
            vid.className = 'chat-media-video';
            vid.controls = true;
            vid.playsInline = true;
            vid.src = safeVid;
            bubble.appendChild(vid);
          } else {
            const note = document.createElement('p');
            note.className = 'chat-bubble__text';
            note.textContent = '🎬 Vídeo local (' + (msg.mediaLabel || 'arquivo') + ')';
            bubble.appendChild(note);
          }
        } else if (msg.type === 'audio') {
          const safeAudio = resolveAvatarSrc(msg.audioUrl, repo, hubService);
          if (safeAudio && !msg.isSimulatedAudio) {
            const audioEl = document.createElement('audio');
            audioEl.className = 'chat-audio-native';
            audioEl.controls = true;
            audioEl.src = safeAudio;
            bubble.appendChild(audioEl);
          } else {
            const durSec = Math.max(1, Number(msg.audioDurationSec) || 3);
            const player = document.createElement('div');
            player.className = 'chat-audio-sim';

            const playBtn = document.createElement('button');
            playBtn.type = 'button';
            playBtn.className = 'chat-audio-play-btn tactile';
            playBtn.textContent = '▶';
            playBtn.setAttribute('aria-label', 'Ouvir mensagem de áudio');

            const wave = document.createElement('div');
            wave.className = 'chat-audio-wave';
            const fill = document.createElement('div');
            fill.className = 'chat-audio-wave__fill';
            wave.appendChild(fill);

            const durSpan = document.createElement('span');
            durSpan.className = 'chat-audio-dur';
            durSpan.textContent = formatMmSs(durSec);

            let playing = false;
            playBtn.addEventListener('click', function () {
              if (activeSimAudioTimer) {
                clearInterval(activeSimAudioTimer);
                activeSimAudioTimer = null;
              }
              if (playing) {
                playing = false;
                playBtn.textContent = '▶';
                fill.style.width = '0%';
                return;
              }
              playing = true;
              playBtn.textContent = '⏸';
              playSimChime();
              const started = Date.now();
              const totalMs = durSec * 1000;
              activeSimAudioTimer = setInterval(function () {
                const pct = Math.min(100, ((Date.now() - started) / totalMs) * 100);
                fill.style.width = pct + '%';
                if (pct >= 100) {
                  clearInterval(activeSimAudioTimer);
                  activeSimAudioTimer = null;
                  playing = false;
                  playBtn.textContent = '▶';
                  setTimeout(function () { fill.style.width = '0%'; }, 250);
                }
              }, 80);
            });

            player.appendChild(playBtn);
            player.appendChild(wave);
            player.appendChild(durSpan);
            bubble.appendChild(player);
          }
        } else {
          const textP = document.createElement('p');
          textP.className = 'chat-bubble__text';
          textP.textContent = msg.text || '';
          bubble.appendChild(textP);
        }

        const timeSpan = document.createElement('span');
        timeSpan.className = 'chat-bubble__time';
        timeSpan.textContent = formatClockTime(msg.createdAt);
        bubble.appendChild(timeSpan);

        row.appendChild(bubble);
        messagesAreaEl.appendChild(row);
      });

      if (shouldAutoScroll) {
        messagesAreaEl.scrollTop = messagesAreaEl.scrollHeight;
      }
    }

    function renderChatWorkspace() {
      if (!contract) {
        if (noSessionEl) noSessionEl.hidden = false;
        if (workspaceEl) workspaceEl.hidden = true;
        return;
      }

      if (noSessionEl) noSessionEl.hidden = true;
      if (workspaceEl) workspaceEl.hidden = false;

      if (!perms.canAccessChat(contract)) {
        if (conversationBoxEl) conversationBoxEl.hidden = true;
        if (accessGateEl) accessGateEl.hidden = false;
        if (gateTitleEl) gateTitleEl.textContent = 'Chat bloqueado para este perfil';
        if (gateDescEl) gateDescEl.textContent = 'Peça ao administrador para liberar o acesso ao Chat.';
        if (requestJoinBtn) requestJoinBtn.hidden = true;
        return;
      }

      const filtered = repo.filterRoomsForContract(allRooms, contract);
      const switcherRooms = [];
      const seen = new Set();
      filtered.fixedRooms.concat(filtered.activeRooms).forEach(function (r) {
        if (!seen.has(r.id)) {
          seen.add(r.id);
          switcherRooms.push(r);
        }
      });

      const currentRoom = getCurrentRoom();
      if (currentRoom && !selectedRoomId) {
        selectedRoomId = currentRoom.id;
      }

      if (roomSwitcherEl) {
        roomSwitcherEl.innerHTML = '';
        switcherRooms.forEach(function (r) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'chat-room-pill tactile' + (currentRoom && r.id === currentRoom.id ? ' is-active' : '');
          btn.textContent = (r.isPrivate ? '🔒 ' : r.isFixed ? '💬 ' : '🟢 ') + getRoomDisplayTitle(r);
          btn.addEventListener('click', function () {
            selectedRoomId = r.id;
            renderChatWorkspace();
          });
          roomSwitcherEl.appendChild(btn);
        });
      }

      if (!currentRoom) {
        if (roomTitleEl) roomTitleEl.textContent = 'Nenhuma sala disponível';
        if (roomParticipantsEl) roomParticipantsEl.textContent = 'Volte ao Lobby para criar uma sala';
        if (conversationBoxEl) conversationBoxEl.hidden = true;
        return;
      }

      if (roomTitleEl) roomTitleEl.textContent = getRoomDisplayTitle(currentRoom);
      if (roomParticipantsEl) {
        roomParticipantsEl.textContent = currentRoom.participantsLabel || 'Família no QG';
      }
      if (privacyBadgeEl) {
        if (currentRoom.status === 'expired') privacyBadgeEl.textContent = '⏱️ Expirada (6h)';
        else if (currentRoom.isFixed) privacyBadgeEl.textContent = '📌 Fixa';
        else if (currentRoom.isPrivate) privacyBadgeEl.textContent = '🔒 Privada';
        else privacyBadgeEl.textContent = '🟢 Pública';
      }

      const hasDirectAccess = perms.canAccessRoomDirectly(currentRoom, contract);
      if (simulate6hBtn) {
        simulate6hBtn.hidden =
          Boolean(currentRoom.isFixed) || currentRoom.status === 'expired' || !hasDirectAccess;
      }

      const canApproveHere = perms.canApproveEntry(contract, currentRoom);
      const pendingReqs = (Array.isArray(currentRoom.joinRequests) ? currentRoom.joinRequests : []).filter(
        function (rq) { return rq.status === 'pending'; }
      );
      if (creatorRequestsBar && creatorRequestsList) {
        const showReqBar =
          canApproveHere &&
          !currentRoom.isFixed &&
          !currentRoom.isPrivate &&
          currentRoom.status !== 'expired' &&
          pendingReqs.length > 0;
        creatorRequestsBar.hidden = !showReqBar;
        creatorRequestsList.innerHTML = '';
        if (showReqBar) {
          pendingReqs.forEach(function (rq) {
            const row = document.createElement('div');
            row.className = 'chat-request-item';

            const nameSpan = document.createElement('strong');
            nameSpan.textContent = (rq.displayName || 'Integrante') + ' pediu para entrar';

            const btns = document.createElement('div');
            btns.style.display = 'flex';
            btns.style.gap = '6px';

            const accBtn = document.createElement('button');
            accBtn.type = 'button';
            accBtn.className = 'btn btn--success btn--sm tactile';
            accBtn.textContent = 'Aceitar';
            accBtn.addEventListener('click', async function () {
              await repo.respondJoinRequest(currentRoom.id, rq.userId, true);
              showToast((rq.displayName || 'Integrante') + ' entrou na sala!', 'success');
            });

            const rejBtn = document.createElement('button');
            rejBtn.type = 'button';
            rejBtn.className = 'btn btn--danger-outline btn--sm tactile';
            rejBtn.textContent = 'Recusar';
            rejBtn.addEventListener('click', async function () {
              await repo.respondJoinRequest(currentRoom.id, rq.userId, false);
              showToast('Pedido recusado.', 'success');
            });

            btns.appendChild(accBtn);
            btns.appendChild(rejBtn);
            row.appendChild(nameSpan);
            row.appendChild(btns);
            creatorRequestsList.appendChild(row);
          });
        }
      }

      if (currentRoom.status === 'expired' && !perms.canViewExpiredHistory(contract)) {
        syncRoomPresence(currentRoom, false);
        if (conversationBoxEl) conversationBoxEl.hidden = true;
        if (accessGateEl) accessGateEl.hidden = false;
        if (gateTitleEl) gateTitleEl.textContent = '⏱️ Sala encerrada após 6h vazia';
        if (gateDescEl) {
          gateDescEl.textContent =
            'Esta sala ficou 6 horas sem participantes e foi arquivada no Histórico exclusivo do Admin.';
        }
        if (requestJoinBtn) requestJoinBtn.hidden = true;
        return;
      }

      if (!hasDirectAccess) {
        syncRoomPresence(currentRoom, false);
        if (conversationBoxEl) conversationBoxEl.hidden = true;
        if (accessGateEl) accessGateEl.hidden = false;

        if (currentRoom.isPrivate) {
          if (gateTitleEl) gateTitleEl.textContent = '🔒 Sala Privada';
          if (gateDescEl) {
            gateDescEl.textContent = 'Apenas os participantes convidados podem acessar esta sala.';
          }
          if (requestJoinBtn) requestJoinBtn.hidden = true;
        } else {
          const myReq = (currentRoom.joinRequests || []).find(function (rq) {
            return rq.userId === contract.id;
          });
          if (myReq && myReq.status === 'pending') {
            if (gateTitleEl) gateTitleEl.textContent = '⏳ Aguardando aprovação';
            if (gateDescEl) {
              gateDescEl.textContent =
                'Seu pedido foi enviado para ' + (currentRoom.createdByName || 'quem criou a sala') + '.';
            }
            if (requestJoinBtn) requestJoinBtn.hidden = true;
          } else if (myReq && myReq.status === 'rejected') {
            if (gateTitleEl) gateTitleEl.textContent = 'Entrada não autorizada';
            if (gateDescEl) {
              gateDescEl.textContent = 'O criador da sala não autorizou sua entrada desta vez.';
            }
            if (requestJoinBtn) requestJoinBtn.hidden = true;
          } else {
            if (gateTitleEl) gateTitleEl.textContent = '🟢 Sala Pública';
            if (gateDescEl) {
              gateDescEl.textContent =
                'Peça permissão para ' +
                (currentRoom.createdByName || 'quem criou a sala') +
                ' aceitar você.';
            }
            if (requestJoinBtn) requestJoinBtn.hidden = false;
          }
        }
        return;
      }

      if (accessGateEl) accessGateEl.hidden = true;
      if (conversationBoxEl) conversationBoxEl.hidden = false;
      syncRoomPresence(currentRoom, true);
      renderPickerDrawer();
      renderMessages(currentRoom);
    }

    if (requestJoinBtn) {
      requestJoinBtn.addEventListener('click', async function () {
        const room = getCurrentRoom();
        if (!room || !contract) return;
        await repo.requestJoinPublicRoom(room.id, contract);
        showToast('Pedido de entrada enviado!', 'success');
      });
    }

    if (simulate6hBtn) {
      simulate6hBtn.addEventListener('click', async function () {
        const room = getCurrentRoom();
        if (!room || room.isFixed) return;
        try {
          await repo.simulateRoomEmpty6Hours(room.id);
          showToast('Sala expirada (6h vazia) e arquivada em chat_historico!', 'success');
        } catch (err) {
          showToast(err.message || 'Erro ao simular 6h.', 'error');
        }
      });
    }

    if (togglePickerBtn && pickerDrawerEl) {
      togglePickerBtn.addEventListener('click', function () {
        const nextOpen = pickerDrawerEl.hidden;
        pickerDrawerEl.hidden = !nextOpen;
        if (mediaSheetEl) mediaSheetEl.hidden = true;
        if (nextOpen) renderPickerDrawer();
      });
    }

    if (closePickerBtn && pickerDrawerEl) {
      closePickerBtn.addEventListener('click', function () {
        pickerDrawerEl.hidden = true;
      });
    }

    if (pickerDrawerEl) {
      pickerDrawerEl.addEventListener('click', function (event) {
        const tabBtn = event.target.closest('[data-picker-tab]');
        if (!tabBtn) return;
        activePickerTab = tabBtn.dataset.pickerTab || 'stickers';
        renderPickerDrawer();
      });
    }

    if (toggleMediaBtn && mediaSheetEl) {
      toggleMediaBtn.addEventListener('click', function () {
        const nextOpen = mediaSheetEl.hidden;
        mediaSheetEl.hidden = !nextOpen;
        if (pickerDrawerEl) pickerDrawerEl.hidden = true;
      });
    }

    if (closeMediaBtn && mediaSheetEl) {
      closeMediaBtn.addEventListener('click', function () {
        mediaSheetEl.hidden = true;
      });
    }

    async function handleChatMediaUpload(inputEl) {
      const file = inputEl && inputEl.files && inputEl.files[0];
      if (!file) return;
      const room = getCurrentRoom();
      if (!room || !contract) {
        inputEl.value = '';
        return;
      }
      try {
        const media = await repo.saveChatMediaPreview(file, contract.id);
        await repo.sendMessage(room.id, {
          senderId: contract.id,
          senderName: contract.nome,
          senderSex: contract.sexo,
          senderAvatarUrl: contract.avatarUrl || '',
          type: media.type,
          mediaUrl: media.url,
          mediaLabel: media.label,
          isLocalVideoFallback: media.isLocalVideoFallback,
        });
        if (mediaSheetEl) mediaSheetEl.hidden = true;
        showToast(media.type === 'video' ? 'Vídeo enviado no chat!' : 'Foto enviada no chat!', 'success');
      } catch (err) {
        showToast(err.message || 'Erro ao enviar mídia.', 'error');
      } finally {
        inputEl.value = '';
      }
    }

    if (galleryFileInput) {
      galleryFileInput.addEventListener('change', function () {
        handleChatMediaUpload(galleryFileInput);
      });
    }

    if (cameraFileInput) {
      cameraFileInput.addEventListener('change', function () {
        handleChatMediaUpload(cameraFileInput);
      });
    }

    function stopRecordingResources() {
      if (recTimerId) {
        clearInterval(recTimerId);
        recTimerId = null;
      }
      if (mediaStream) {
        try {
          mediaStream.getTracks().forEach(function (t) { t.stop(); });
        } catch (err) {}
        mediaStream = null;
      }
      mediaRecorder = null;
      if (recordingBarEl) recordingBarEl.hidden = true;
    }

    async function startAudioRecording() {
      if (!recordingBarEl || !recordingBarEl.hidden) return;
      recElapsedSec = 0;
      recStartTs = Date.now();
      audioChunks = [];
      if (recordingTimerEl) recordingTimerEl.textContent = '00:00';
      if (recordingStatusEl) recordingStatusEl.textContent = 'Gravando áudio...';
      recordingBarEl.hidden = false;

      recTimerId = setInterval(function () {
        recElapsedSec = Math.max(0, Math.floor((Date.now() - recStartTs) / 1000));
        if (recordingTimerEl) recordingTimerEl.textContent = formatMmSs(recElapsedSec);
      }, 250);

      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && global.MediaRecorder) {
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          mediaRecorder = new global.MediaRecorder(mediaStream);
          mediaRecorder.ondataavailable = function (ev) {
            if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
          };
          mediaRecorder.start();
          return;
        } catch (err) {}
      }
      if (recordingStatusEl) recordingStatusEl.textContent = 'Gravando áudio (modo local)...';
    }

    if (recordAudioBtn) {
      recordAudioBtn.addEventListener('click', startAudioRecording);
    }

    if (cancelAudioBtn) {
      cancelAudioBtn.addEventListener('click', function () {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
          try { mediaRecorder.stop(); } catch (err) {}
        }
        stopRecordingResources();
      });
    }

    if (sendAudioBtn) {
      sendAudioBtn.addEventListener('click', async function () {
        const room = getCurrentRoom();
        if (!room || !contract) {
          stopRecordingResources();
          return;
        }
        const durationSec = Math.max(1, recElapsedSec || Math.round((Date.now() - recStartTs) / 1000) || 2);

        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
          const recorderRef = mediaRecorder;
          await new Promise(function (resolve) {
            recorderRef.onstop = function () { resolve(); };
            try { recorderRef.stop(); } catch (err) { resolve(); }
          });

          if (audioChunks.length > 0 && !repo.isFirestoreActive()) {
            try {
              const blob = new Blob(audioChunks, { type: recorderRef.mimeType || 'audio/webm' });
              const audioDataUrl = await new Promise(function (resolve, reject) {
                const reader = new FileReader();
                reader.onload = function () { resolve(String(reader.result || '')); };
                reader.onerror = function () { reject(new Error('Erro áudio')); };
                reader.readAsDataURL(blob);
              });
              stopRecordingResources();
              await repo.sendMessage(room.id, {
                senderId: contract.id,
                senderName: contract.nome,
                senderSex: contract.sexo,
                senderAvatarUrl: contract.avatarUrl || '',
                type: 'audio',
                audioUrl: audioDataUrl,
                audioDurationSec: durationSec,
                isSimulatedAudio: false,
              });
              return;
            } catch (err) {}
          }
        }

        stopRecordingResources();
        await repo.sendMessage(room.id, {
          senderId: contract.id,
          senderName: contract.nome,
          senderSex: contract.sexo,
          senderAvatarUrl: contract.avatarUrl || '',
          type: 'audio',
          audioUrl: '',
          audioDurationSec: durationSec,
          isSimulatedAudio: true,
        });
      });
    }

    if (composerForm) {
      composerForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const room = getCurrentRoom();
        if (!room || !contract || !textInput) return;
        const txt = textInput.value.trim();
        if (!txt) return;
        textInput.value = '';
        await repo.sendMessage(room.id, {
          senderId: contract.id,
          senderName: contract.nome,
          senderSex: contract.sexo,
          senderAvatarUrl: contract.avatarUrl || '',
          type: 'text',
          text: txt,
        });
      });
    }

    repo.subscribeRooms(function (rooms) {
      allRooms = rooms || [];
      renderChatWorkspace();
    });

    repo.subscribeMessages(function (msgs) {
      allMessages = msgs || [];
      renderChatWorkspace();
    });

    repo.subscribeStickers(function (items) {
      allStickers = items || [];
      renderPickerDrawer();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (document.body.getAttribute('data-page') === 'chat') {
      initIsolatedChat();
    }
  });
})(window);
