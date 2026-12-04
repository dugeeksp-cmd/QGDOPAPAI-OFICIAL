/**
 * QG do Papai — Controladores de Interface (versao_v1.2 · Vanilla JS)
 *
 * Toda persistência, presença em tempo real e upload passam exclusivamente
 * por window.QGDataService (definido em firebase-service.js).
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

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeSafeUrl(url) {
    const str = String(url || '').trim();
    if (!str) return '';
    if (str.indexOf('/') === 0 || /^https?:\/\//i.test(str) || /^data:image\/(jpeg|png|webp);base64,/i.test(str)) {
      return str;
    }
    return '';
  }

  function getRankClass(rank) {
    const map = {
      General: 'rank-tag--general',
      Tenente: 'rank-tag--tenente',
      'Capitão': 'rank-tag--capitao',
      Soldado: 'rank-tag--soldado',
      Recruta: 'rank-tag--recruta',
    };
    return map[rank] || 'rank-tag--recruta';
  }

  function getDefaultEmojiForUser(user) {
    if (!user) return '👤';
    if (user.profileKind === 'papai' || user.rank === 'General') return '🧔';
    if (user.sex === 'Feminino' || user.profileKind === 'sophia') return '👧';
    if (user.sex === 'Masculino' || user.profileKind === 'miguel') return '👦';
    return '⭐';
  }

  function renderAvatarContent(container, user, service) {
    if (!container) return;
    const resolved = user && user.avatarUrl ? sanitizeSafeUrl(service.resolvePhotoDisplaySrc(user.avatarUrl)) : '';
    container.innerHTML = '';
    if (resolved) {
      const img = document.createElement('img');
      img.src = resolved;
      img.alt = 'Foto de ' + (user.displayName || 'usuário');
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', function () {
        container.textContent = getDefaultEmojiForUser(user);
      });
      container.appendChild(img);
    } else {
      container.textContent = getDefaultEmojiForUser(user);
    }
  }

  function formatPapaiStatusText(status) {
    if (status === 'ocupado') return '🟡 Ocupado no momento';
    if (status === 'ausente') return '⚪ Ausente no momento';
    return '🟢 Online no QG';
  }

  function formatChildLabel(kind) {
    if (kind === 'miguel') return 'Miguel';
    if (kind === 'sophia') return 'Sophia';
    return 'Papai';
  }

  function formatInviteStatus(status) {
    if (status === 'pending_approval') return { text: 'Pendente de aprovação', cls: 'invite-status-text--pending' };
    if (status === 'approved') return { text: 'Aprovado', cls: 'invite-status-text--approved' };
    if (status === 'rejected') return { text: 'Recusado', cls: '' };
    return { text: 'Aguardando convidado', cls: '' };
  }

  // =========================================================================
  // Helper Global: Barra "Quem está online" em tempo real
  // =========================================================================
  function bindOnlinePresenceBar(service, getActiveUser) {
    const container = document.getElementById('online-presence-content');
    if (!container) return;

    service.subscribeToPresence(function (onlineList) {
      const list = Array.isArray(onlineList) ? onlineList : [];
      if (list.length === 0) {
        container.innerHTML =
          '<p class="online-presence-bar__empty">Que pena, todos estão offline no momento.</p>';
        return;
      }

      const wrap = document.createElement('div');
      wrap.className = 'online-presence-list';

      list.forEach(function (entry) {
        const chip = document.createElement('div');
        chip.className = 'online-user-chip';

        const av = document.createElement('div');
        av.className = 'online-user-chip__avatar';
        renderAvatarContent(av, entry, service);

        const dot = document.createElement('span');
        dot.className = 'online-dot';
        dot.setAttribute('aria-hidden', 'true');

        const name = document.createElement('span');
        name.textContent = entry.displayName || 'Integrante';

        chip.appendChild(av);
        chip.appendChild(dot);
        chip.appendChild(name);
        wrap.appendChild(chip);
      });

      container.innerHTML = '';
      container.appendChild(wrap);
    });

    // Mantém presença ativa enquanto o usuário estiver na página
    const heartbeat = setInterval(function () {
      const activeUser = typeof getActiveUser === 'function' ? getActiveUser() : null;
      if (activeUser && activeUser.id) {
        service.setUserOnline(activeUser);
      }
    }, 15000);

    global.addEventListener('beforeunload', function () {
      clearInterval(heartbeat);
    });
  }

  // =========================================================================
  // Helper Global: Controle Direto do Google Meet (Papai / Admin)
  // =========================================================================
  function bindDirectMeetAdminBlock(service, els) {
    if (!els || !els.blockEl) return { sync: function () {} };

    function sync(config) {
      const isOn = Boolean(config && config.meetActive);
      const rawUrl = config && config.meetUrl ? String(config.meetUrl).trim() : '';
      const safeUrl = sanitizeSafeUrl(rawUrl);

      els.blockEl.classList.toggle('is-off', !isOn);

      if (els.toggleBtn) {
        els.toggleBtn.classList.toggle('is-on', isOn);
        els.toggleBtn.classList.toggle('is-off', !isOn);
        els.toggleBtn.textContent = isOn ? 'Ligado' : 'Desligado';
        els.toggleBtn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
      }

      if (els.subtitleEl) {
        els.subtitleEl.textContent = isOn
          ? 'Ligado · Visível para os filhos entrarem agora'
          : 'Desligado · Oculto nas páginas dos usuários';
      }

      if (els.enterLink) {
        els.enterLink.href = safeUrl || '#';
        els.enterLink.dataset.hasUrl = safeUrl ? '1' : '0';
      }

      if (els.urlInput && document.activeElement !== els.urlInput) {
        els.urlInput.value = rawUrl;
      }
    }

    if (els.toggleBtn) {
      els.toggleBtn.addEventListener('click', async function () {
        const cfg = await service.getGlobalConfig();
        const nextActive = !Boolean(cfg && cfg.meetActive);
        await service.saveGlobalConfig({ meetActive: nextActive });
        showToast(
          nextActive ? 'Google Meet ligado para a família!' : 'Google Meet desligado e oculto para os usuários.',
          'success'
        );
      });
    }

    if (els.enterLink) {
      els.enterLink.addEventListener('click', function (event) {
        if (els.enterLink.dataset.hasUrl !== '1') {
          event.preventDefault();
          showToast('Digite e salve o link do Google Meet primeiro.', 'error');
          if (els.urlInput) els.urlInput.focus();
        }
      });
    }

    if (els.form && els.urlInput) {
      els.form.addEventListener('submit', async function (event) {
        event.preventDefault();
        const safeUrl = sanitizeSafeUrl(els.urlInput.value);
        if (!safeUrl) {
          showToast('Informe um link válido (ex: https://meet.google.com/...).', 'error');
          return;
        }
        await service.saveGlobalConfig({ meetUrl: safeUrl });
        showToast('Link do Google Meet salvo!', 'success');
      });
    }

    return { sync: sync };
  }

  // =========================================================================
  // Helper Global: Camada Organizada "Editar Perfil / Foto"
  // =========================================================================
  function bindProfileEditLayer(service, els, getUser, getDefaultGallery) {
    if (!els || !els.layerEl) return { refresh: function () {} };

    function setOpen(open) {
      els.layerEl.hidden = !open;
      if (els.toggleBtn) {
        els.toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      if (open) {
        els.layerEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    if (els.toggleBtn) {
      els.toggleBtn.addEventListener('click', function () {
        setOpen(els.layerEl.hidden);
      });
    }

    if (els.closeBtn) {
      els.closeBtn.addEventListener('click', function () {
        setOpen(false);
      });
    }

    if (els.displayNameForm && els.displayNameInput) {
      els.displayNameForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const user = getUser();
        if (!user) return;
        const nextName = els.displayNameInput.value.trim();
        if (!nextName) return;
        await service.updateUser(user.id, { displayName: nextName });
        showToast('Nome de exibição atualizado para ' + nextName + '!', 'success');
      });
    }

    if (els.privateFileInput) {
      els.privateFileInput.addEventListener('change', async function () {
        const user = getUser();
        if (!user) return;
        const file = els.privateFileInput.files && els.privateFileInput.files[0];
        if (!file) return;

        try {
          const uploaded = await service.uploadPhotoFile(file, 'usuarios', user.id);
          const photoEntry = {
            id: 'priv_' + Date.now().toString(36),
            url: uploaded.url,
            createdAt: new Date().toISOString(),
          };
          const nextHistory = (user.personalPhotos || []).concat([photoEntry]);
          await service.updateUser(user.id, {
            personalPhotos: nextHistory,
            avatarUrl: uploaded.url,
          });
          els.privateFileInput.value = '';
          showToast('Foto salva e aplicada ao seu perfil!', 'success');
        } catch (err) {
          showToast(err.message || 'Falha ao enviar foto.', 'error');
          els.privateFileInput.value = '';
        }
      });
    }

    function renderDefaultPhotos(user, defaultGallery) {
      if (!els.defaultGalleryGrid || !user) return;
      const isPapai = user.profileKind === 'papai' || user.rank === 'General';
      const isBoy = user.sex === 'Masculino';
      const filtered = (defaultGallery || []).filter(function (photo) {
        if (isPapai) return true;
        return isBoy ? photo.forBoy : photo.forGirl;
      });

      els.defaultGalleryGrid.innerHTML = '';
      if (filtered.length === 0) {
        els.defaultGalleryGrid.innerHTML =
          '<p style="grid-column:1/-1;margin:4px 0 0;font-size:13px;color:var(--text-muted);">' +
          (isPapai
            ? 'Nenhuma foto padrão enviada ainda.'
            : 'O Papai ainda não enviou fotos padrão para o seu perfil.') +
          '</p>';
        return;
      }

      filtered.forEach(function (photo) {
        const tile = document.createElement('div');
        tile.className = 'photo-tile' + (user.avatarUrl === photo.url ? ' is-selected' : '');

        const img = document.createElement('img');
        img.className = 'photo-tile__thumb';
        img.src = sanitizeSafeUrl(service.resolvePhotoDisplaySrc(photo.url));
        img.alt = photo.label || 'Avatar padrão';
        img.referrerPolicy = 'no-referrer';

        const meta = document.createElement('div');
        meta.className = 'photo-tile__meta';
        const lbl = document.createElement('span');
        lbl.textContent = photo.label || 'Padrão';

        const useBtn = document.createElement('button');
        useBtn.type = 'button';
        useBtn.className = 'photo-tile__btn photo-tile__btn--use tactile';
        useBtn.textContent = user.avatarUrl === photo.url ? 'Em uso' : 'Usar foto';
        useBtn.addEventListener('click', async function () {
          await service.updateUser(user.id, { avatarUrl: photo.url });
          showToast('Foto de perfil atualizada!', 'success');
        });

        meta.appendChild(lbl);
        meta.appendChild(useBtn);
        tile.appendChild(img);
        tile.appendChild(meta);
        els.defaultGalleryGrid.appendChild(tile);
      });
    }

    function renderPrivatePhotos(user) {
      if (!els.privateGalleryGrid || !user) return;
      const list = Array.isArray(user.personalPhotos) ? user.personalPhotos : [];
      els.privateGalleryGrid.innerHTML = '';

      if (list.length === 0) {
        els.privateGalleryGrid.innerHTML =
          '<p style="grid-column:1/-1;margin:8px 0 0;font-size:13px;color:var(--text-muted);">Suas fotos pessoais aparecerão só aqui.</p>';
        return;
      }

      list
        .slice()
        .reverse()
        .forEach(function (photo) {
          const tile = document.createElement('div');
          tile.className = 'photo-tile' + (user.avatarUrl === photo.url ? ' is-selected' : '');

          const img = document.createElement('img');
          img.className = 'photo-tile__thumb';
          img.src = sanitizeSafeUrl(service.resolvePhotoDisplaySrc(photo.url));
          img.alt = 'Minha foto pessoal';
          img.referrerPolicy = 'no-referrer';

          const meta = document.createElement('div');
          meta.className = 'photo-tile__meta';
          const actions = document.createElement('div');
          actions.className = 'photo-tile__actions';

          const useBtn = document.createElement('button');
          useBtn.type = 'button';
          useBtn.className = 'photo-tile__btn photo-tile__btn--use tactile';
          useBtn.textContent = user.avatarUrl === photo.url ? 'Em uso' : 'Usar';
          useBtn.addEventListener('click', async function () {
            await service.updateUser(user.id, { avatarUrl: photo.url });
            showToast('Foto pessoal selecionada!', 'success');
          });

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'photo-tile__btn photo-tile__btn--del tactile';
          delBtn.textContent = 'Apagar';
          delBtn.addEventListener('click', async function () {
            const nextPersonal = (user.personalPhotos || []).filter(function (p) {
              return p.id !== photo.id;
            });
            const nextAvatar = user.avatarUrl === photo.url ? '' : user.avatarUrl;
            await service.updateUser(user.id, {
              personalPhotos: nextPersonal,
              avatarUrl: nextAvatar,
            });
            showToast('Foto removida do seu histórico.', 'success');
          });

          actions.appendChild(useBtn);
          actions.appendChild(delBtn);
          meta.appendChild(actions);
          tile.appendChild(img);
          tile.appendChild(meta);
          els.privateGalleryGrid.appendChild(tile);
        });
    }

    function refresh() {
      const user = getUser();
      if (!user) return;
      if (els.displayNameInput && document.activeElement !== els.displayNameInput) {
        els.displayNameInput.value = user.displayName || '';
      }
      renderDefaultPhotos(user, typeof getDefaultGallery === 'function' ? getDefaultGallery() : []);
      renderPrivatePhotos(user);
    }

    return { refresh: refresh, setOpen: setOpen };
  }

  // =========================================================================
  // Helper Global: Salas de Chat Ativas & 3 Salas Fixas Padrão
  // =========================================================================
  function bindChatRoomsSection(service, els) {
    if (!els || !els.cardEl) return { render: function () {} };
    let selectedRoomId = '';
    let latestRooms = [];
    let latestUser = null;

    function buildRoomUrl(room, user) {
      return (
        'https://chat.qgdopapai.com.br?room=' +
        encodeURIComponent(room.slug || room.id) +
        '&uid=' +
        encodeURIComponent(user ? user.id : '') +
        '&label=' +
        encodeURIComponent(room.displayTitle || room.defaultName || '')
      );
    }

    function renderPreview(room, user) {
      if (!els.previewEl) return;
      if (!room || !user) {
        els.previewEl.hidden = true;
        els.previewEl.innerHTML = '';
        return;
      }

      els.previewEl.hidden = false;
      els.previewEl.innerHTML = '';

      const info = document.createElement('div');
      const title = document.createElement('strong');
      title.style.display = 'block';
      title.style.fontFamily = 'var(--font-display)';
      title.style.fontSize = '15px';
      title.textContent = 'Sala selecionada: ' + room.displayTitle;

      const meta = document.createElement('span');
      meta.style.display = 'block';
      meta.style.fontSize = '13px';
      meta.style.color = 'var(--text-secondary)';
      meta.textContent =
        'Participantes: ' +
        (room.participantsLabel || '') +
        ' · Navegação estruturada (chat em breve)';

      info.appendChild(title);
      info.appendChild(meta);

      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '8px';
      actions.style.flexWrap = 'wrap';

      const openLink = document.createElement('a');
      openLink.href = buildRoomUrl(room, user);
      openLink.className = 'btn btn--primary btn--sm tactile';
      openLink.textContent = 'Ir para sala';

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'btn btn--secondary btn--sm tactile';
      closeBtn.textContent = 'Fechar';
      closeBtn.addEventListener('click', function () {
        selectedRoomId = '';
        render(latestRooms, latestUser);
      });

      actions.appendChild(openLink);
      actions.appendChild(closeBtn);
      els.previewEl.appendChild(info);
      els.previewEl.appendChild(actions);
    }

    function render(rooms, user) {
      latestRooms = rooms || latestRooms;
      latestUser = user || null;
      if (!latestUser) return;

      const isPapai = latestUser.rank === 'General' || latestUser.profileKind === 'papai';
      const perms = latestUser.permissions || {};
      const allowChat = isPapai || perms.chat !== false;

      els.cardEl.hidden = !allowChat;
      if (!allowChat) return;

      const filtered = service.filterChatRoomsForUser(latestRooms, latestUser);
      const activeRooms = filtered.activeRooms || [];
      const fixedRooms = filtered.fixedRooms || [];

      if (els.activeContainer) {
        if (activeRooms.length === 0) {
          els.activeContainer.innerHTML =
            '<p class="chat-active-empty">Nenhum chat online no momento</p>';
        } else {
          els.activeContainer.innerHTML = '';
          const grid = document.createElement('div');
          grid.className = 'chat-rooms-grid';
          activeRooms.forEach(function (room) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'chat-room-btn tactile';
            btn.innerHTML =
              '<span class="chat-room-btn__left">' +
              '  <span class="chat-room-btn__icon" aria-hidden="true">🟢</span>' +
              '  <span>' +
              '    <span class="chat-room-btn__title">' + escapeHtml(room.displayTitle) + '</span>' +
              '    <span class="chat-room-btn__meta">' + escapeHtml(room.participantsLabel || 'Sala ativa') + '</span>' +
              '  </span>' +
              '</span>' +
              '<span class="chat-room-btn__badge">Online</span>';
            btn.addEventListener('click', function () {
              selectedRoomId = room.id;
              render(latestRooms, latestUser);
            });
            grid.appendChild(btn);
          });
          els.activeContainer.appendChild(grid);
        }
      }

      if (els.fixedContainer) {
        els.fixedContainer.innerHTML = '';
        if (fixedRooms.length === 0) {
          els.fixedContainer.innerHTML =
            '<p class="chat-active-empty" style="grid-column:1/-1;">As salas fixas da família são exclusivas para Papai, Miguel e Sophia.</p>';
          renderPreview(null, latestUser);
          return;
        }

        let selectedRoomObj = null;
        fixedRooms.forEach(function (room) {
          if (room.id === selectedRoomId) selectedRoomObj = room;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className =
            'chat-room-btn tactile' + (room.id === selectedRoomId ? ' is-selected' : '');

          const icon = room.slug === 'familia' ? '👨‍👩‍👧‍👦' : '💬';
          btn.innerHTML =
            '<span class="chat-room-btn__left">' +
            '  <span class="chat-room-btn__icon" aria-hidden="true">' + icon + '</span>' +
            '  <span>' +
            '    <span class="chat-room-btn__title">' + escapeHtml(room.displayTitle) + '</span>' +
            '    <span class="chat-room-btn__meta">' + escapeHtml(room.participantsLabel || '') + '</span>' +
            '  </span>' +
            '</span>' +
            '<span class="chat-room-btn__badge">Fixa</span>';

          btn.addEventListener('click', function () {
            selectedRoomId = selectedRoomId === room.id ? '' : room.id;
            render(latestRooms, latestUser);
          });

          els.fixedContainer.appendChild(btn);
        });

        renderPreview(selectedRoomObj, latestUser);
      }
    }

    return { render: render };
  }

  // =========================================================================
  // 1. Controlador da Home Dinâmica (index.html)
  // =========================================================================
  function initHomePage(service) {
    const viewInitial = document.getElementById('entry-view-initial');
    const viewVisitor = document.getElementById('entry-view-visitor');
    const viewMember = document.getElementById('entry-view-member');
    const viewInvite = document.getElementById('entry-view-invite');
    const viewBrawlCode = document.getElementById('entry-view-brawl-code');
    const viewBrawlSignup = document.getElementById('entry-view-brawl-signup');

    const btnMember = document.getElementById('btn-choose-member');
    const btnVisitor = document.getElementById('btn-choose-visitor');
    const btnBrawl = document.getElementById('btn-choose-brawl');
    const btnVisitorBack = document.getElementById('btn-visitor-back');
    const btnMemberBack = document.getElementById('btn-member-back');
    const btnInviteBack = document.getElementById('btn-invite-back');
    const btnBrawlCodeBack = document.getElementById('btn-brawl-code-back');
    const btnBrawlSignupBack = document.getElementById('btn-brawl-signup-back');
    const btnOpenInviteFromVisitor = document.getElementById('btn-open-invite-from-visitor');

    const btnGoogleSlot = document.getElementById('btn-google-placeholder');
    const googleFeedback = document.getElementById('google-slot-feedback');

    const passwordForm = document.getElementById('member-password-form');
    const passwordInput = document.getElementById('member-password-input');
    const loginFeedback = document.getElementById('member-login-feedback');
    const chooserBox = document.getElementById('member-chooser-box');
    const chooserGrid = document.getElementById('member-chooser-grid');

    const inviteForm = document.getElementById('invite-signup-form');
    const inviteCodeInput = document.getElementById('invite-code-input');
    const inviteOriginHint = document.getElementById('invite-origin-hint');
    const inviteUsernameInput = document.getElementById('invite-username-input');
    const inviteDisplayNameInput = document.getElementById('invite-displayname-input');
    const inviteSexSelect = document.getElementById('invite-sex-select');
    const invitePasswordInput = document.getElementById('invite-password-input');
    const inviteFeedback = document.getElementById('invite-signup-feedback');

    const brawlCodeForm = document.getElementById('brawl-code-form');
    const brawlCodeInput = document.getElementById('brawl-code-input');
    const brawlCodeFeedback = document.getElementById('brawl-code-feedback');

    const brawlOwnerHint = document.getElementById('brawl-owner-hint');
    const brawlSignupForm = document.getElementById('brawl-signup-form');
    const brawlNameInput = document.getElementById('brawl-name-input');
    const brawlUsernameInput = document.getElementById('brawl-username-input');
    const brawlPasswordInput = document.getElementById('brawl-password-input');
    const brawlSexSelect = document.getElementById('brawl-sex-select');
    const brawlInviterSelect = document.getElementById('brawl-inviter-select');
    const brawlSignupFeedback = document.getElementById('brawl-signup-feedback');

    const sealEl = document.getElementById('home-family-seal');
    const messageEl = document.getElementById('home-family-message');
    const photoSlotEl = document.getElementById('home-family-photo-slot');
    const photoFallbackEl = document.getElementById('home-family-photo-fallback');

    let inviteDisplayManuallyEdited = false;
    let brawlUsernameManuallyEdited = false;
    let verifiedBrawlCode = '';

    function setActiveView(mode) {
      if (viewInitial) viewInitial.hidden = mode !== 'initial';
      if (viewVisitor) viewVisitor.hidden = mode !== 'visitor';
      if (viewMember) viewMember.hidden = mode !== 'member';
      if (viewInvite) viewInvite.hidden = mode !== 'invite';
      if (viewBrawlCode) viewBrawlCode.hidden = mode !== 'brawl_code';
      if (viewBrawlSignup) viewBrawlSignup.hidden = mode !== 'brawl_signup';

      if (mode !== 'member') {
        if (loginFeedback) loginFeedback.hidden = true;
        if (googleFeedback) googleFeedback.hidden = true;
        if (chooserBox) chooserBox.hidden = true;
        if (passwordInput) passwordInput.value = '';
      } else if (passwordInput) {
        setTimeout(function () { passwordInput.focus(); }, 60);
      }

      if (mode === 'brawl_code') {
        if (brawlCodeFeedback) brawlCodeFeedback.hidden = true;
        if (brawlCodeInput) {
          brawlCodeInput.value = '';
          setTimeout(function () { brawlCodeInput.focus(); }, 60);
        }
      }

      if (mode === 'brawl_signup') {
        if (brawlSignupFeedback) brawlSignupFeedback.hidden = true;
        if (brawlNameInput) {
          setTimeout(function () { brawlNameInput.focus(); }, 60);
        }
      }
    }

    async function inspectInviteCode(rawCode) {
      if (!inviteOriginHint) return;
      const inv = await service.getInviteByCode(rawCode);
      if (!inv) {
        inviteOriginHint.textContent = rawCode ? 'Digite um código válido enviado por Miguel ou Sophia.' : '';
        return;
      }
      if (inv.status !== 'open') {
        inviteOriginHint.textContent = 'Este convite já foi utilizado.';
        return;
      }
      inviteOriginHint.textContent =
        'Convite enviado por ' +
        inv.createdByName +
        (inv.guestHintName ? ' para ' + inv.guestHintName : '') +
        '.';
    }

    if (btnMember) btnMember.addEventListener('click', function () { setActiveView('member'); });
    if (btnVisitor) btnVisitor.addEventListener('click', function () { setActiveView('visitor'); });
    if (btnBrawl) {
      btnBrawl.addEventListener('click', function () {
        verifiedBrawlCode = '';
        setActiveView('brawl_code');
      });
    }
    if (btnVisitorBack) btnVisitorBack.addEventListener('click', function () { setActiveView('initial'); });
    if (btnMemberBack) btnMemberBack.addEventListener('click', function () { setActiveView('initial'); });
    if (btnInviteBack) btnInviteBack.addEventListener('click', function () { setActiveView('initial'); });
    if (btnBrawlCodeBack) btnBrawlCodeBack.addEventListener('click', function () { setActiveView('initial'); });
    if (btnBrawlSignupBack) btnBrawlSignupBack.addEventListener('click', function () { setActiveView('brawl_code'); });

    if (btnOpenInviteFromVisitor) {
      btnOpenInviteFromVisitor.addEventListener('click', function () {
        setActiveView('invite');
      });
    }

    if (btnGoogleSlot && googleFeedback) {
      btnGoogleSlot.addEventListener('click', function () {
        googleFeedback.hidden = !googleFeedback.hidden;
      });
    }

    if (inviteCodeInput) {
      inviteCodeInput.addEventListener('input', function () {
        inspectInviteCode(inviteCodeInput.value);
      });
    }

    if (inviteUsernameInput && inviteDisplayNameInput) {
      inviteUsernameInput.addEventListener('input', function () {
        if (inviteDisplayManuallyEdited) return;
        const raw = inviteUsernameInput.value.trim();
        inviteDisplayNameInput.value = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : '';
      });
      inviteDisplayNameInput.addEventListener('input', function () {
        inviteDisplayManuallyEdited = inviteDisplayNameInput.value.trim().length > 0;
      });
    }

    if (brawlNameInput && brawlUsernameInput) {
      brawlNameInput.addEventListener('input', function () {
        if (brawlUsernameManuallyEdited) return;
        const slug = String(brawlNameInput.value || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]/g, '')
          .slice(0, 20);
        brawlUsernameInput.value = slug;
      });
      brawlUsernameInput.addEventListener('input', function () {
        brawlUsernameManuallyEdited = brawlUsernameInput.value.trim().length > 0;
      });
    }

    if (brawlCodeInput) {
      brawlCodeInput.addEventListener('input', function () {
        brawlCodeInput.value = brawlCodeInput.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
      });
    }

    if (brawlCodeForm) {
      brawlCodeForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (brawlCodeFeedback) brawlCodeFeedback.hidden = true;

        const code = String(brawlCodeInput ? brawlCodeInput.value : '')
          .trim()
          .toUpperCase();

        if (!/^[A-Z0-9]{4}$/.test(code)) {
          if (brawlCodeFeedback) {
            brawlCodeFeedback.className = 'inline-feedback inline-feedback--error';
            brawlCodeFeedback.textContent = 'A senha Brawl Stars deve ter exatamente 4 letras ou números.';
            brawlCodeFeedback.hidden = false;
          }
          return;
        }

        const owner = await service.findUserByBrawlPassword(code);
        if (!owner) {
          if (brawlCodeFeedback) {
            brawlCodeFeedback.className = 'inline-feedback inline-feedback--error';
            brawlCodeFeedback.textContent =
              'Senha Brawl Stars inválida! Confira os 4 caracteres com quem convidou você.';
            brawlCodeFeedback.hidden = false;
          }
          return;
        }

        verifiedBrawlCode = code;
        brawlUsernameManuallyEdited = false;
        if (brawlSignupForm) brawlSignupForm.reset();
        if (brawlOwnerHint) {
          brawlOwnerHint.textContent =
            'Senha confirmada (convite liberado por ' +
            owner.displayName +
            ')! Preencha seu cadastro rápido abaixo.';
        }
        setActiveView('brawl_signup');
      });
    }

    if (brawlSignupForm) {
      brawlSignupForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (brawlSignupFeedback) brawlSignupFeedback.hidden = true;

        const displayName = (brawlNameInput ? brawlNameInput.value : '').trim();
        const username = (brawlUsernameInput ? brawlUsernameInput.value : '').trim();
        const password = (brawlPasswordInput ? brawlPasswordInput.value : '').trim();
        const sex = brawlSexSelect ? brawlSexSelect.value : 'Masculino';
        const inviterName = brawlInviterSelect ? brawlInviterSelect.value : 'Ravenna';

        if (!displayName || !username || !password) {
          if (brawlSignupFeedback) {
            brawlSignupFeedback.className = 'inline-feedback inline-feedback--error';
            brawlSignupFeedback.textContent = 'Preencha Nome, Usuário e Senha pessoal para enviar.';
            brawlSignupFeedback.hidden = false;
          }
          return;
        }

        try {
          const result = await service.submitBrawlStarsRegistration(verifiedBrawlCode, {
            displayName: displayName,
            username: username,
            password: password,
            sex: sex,
            inviterName: inviterName,
          });
          if (brawlSignupFeedback) {
            brawlSignupFeedback.className = 'inline-feedback inline-feedback--info';
            brawlSignupFeedback.textContent =
              'Cadastro de ' +
              result.user.displayName +
              ' enviado via ⭐ Brawl Stars (convidado por ' +
              inviterName +
              ')! Aguarde a aprovação do Papai ou Responsável.';
            brawlSignupFeedback.hidden = false;
          }
          brawlSignupForm.reset();
          brawlUsernameManuallyEdited = false;
          showToast('Cadastro Brawl Stars enviado para aprovação!', 'success');
        } catch (err) {
          if (brawlSignupFeedback) {
            brawlSignupFeedback.className = 'inline-feedback inline-feedback--error';
            brawlSignupFeedback.textContent = err.message || 'Erro ao enviar cadastro Brawl Stars.';
            brawlSignupFeedback.hidden = false;
          }
        }
      });
    }

    async function enterLobbyAsUser(user) {
      if (!user) return;
      if (user.approvalStatus === 'pending') {
        if (loginFeedback) {
          loginFeedback.className = 'inline-feedback inline-feedback--info';
          loginFeedback.textContent =
            'Olá, ' +
            user.displayName +
            '! Seu cadastro está Pendente de Aprovação pelo Papai ou pelo Responsável' +
            (user.brawlInviterName
              ? ' (convite Brawl Stars: ' + user.brawlInviterName + ').'
              : ' por ' + formatChildLabel(user.invitedBy) + '.');
          loginFeedback.hidden = false;
        }
        return;
      }

      service.setSessionUserId(user.id);
      await service.setUserOnline(user);
      global.location.href = 'lobby.html';
    }

    if (passwordForm) {
      passwordForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (loginFeedback) loginFeedback.hidden = true;
        if (chooserBox) chooserBox.hidden = true;

        const typedPassword = (passwordInput ? passwordInput.value : '').trim();
        if (!typedPassword) return;

        const matches = await service.findUsersByPassword(typedPassword);

        if (matches.length === 0) {
          if (loginFeedback) {
            loginFeedback.className = 'inline-feedback inline-feedback--error';
            loginFeedback.textContent =
              typedPassword === '321'
                ? 'Nenhum perfil cadastrado com a senha 321 ainda. Peça para o Papai entrar com 123 e cadastrar Miguel e Sophia.'
                : 'Senha não encontrada no QG. Tente novamente ou peça ajuda ao Papai.';
            loginFeedback.hidden = false;
          }
          return;
        }

        if (matches.length === 1) {
          await enterLobbyAsUser(matches[0]);
          return;
        }

        if (chooserBox && chooserGrid) {
          chooserGrid.innerHTML = '';
          matches.forEach(function (user) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'profile-choice-btn tactile';

            const avatarDiv = document.createElement('div');
            avatarDiv.className = 'user-avatar-badge';
            renderAvatarContent(avatarDiv, user, service);

            const infoDiv = document.createElement('div');
            const nameStrong = document.createElement('strong');
            nameStrong.style.display = 'block';
            nameStrong.style.fontFamily = 'var(--font-display)';
            nameStrong.style.fontSize = '17px';
            nameStrong.textContent = user.displayName;

            const rankSpan = document.createElement('span');
            rankSpan.style.fontSize = '13px';
            rankSpan.style.color = 'var(--text-muted)';
            rankSpan.textContent =
              user.approvalStatus === 'pending'
                ? 'Pendente de aprovação'
                : user.rank + ' · @' + user.username;

            infoDiv.appendChild(nameStrong);
            infoDiv.appendChild(rankSpan);

            btn.appendChild(avatarDiv);
            btn.appendChild(infoDiv);
            btn.addEventListener('click', function () {
              enterLobbyAsUser(user);
            });
            chooserGrid.appendChild(btn);
          });
          chooserBox.hidden = false;
        }
      });
    }

    if (inviteForm) {
      inviteForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (inviteFeedback) inviteFeedback.hidden = true;

        try {
          const result = await service.submitInviteRegistration(inviteCodeInput.value, {
            username: inviteUsernameInput.value,
            displayName: inviteDisplayNameInput.value,
            sex: inviteSexSelect.value,
            password: invitePasswordInput.value,
          });
          if (inviteFeedback) {
            inviteFeedback.className = 'inline-feedback inline-feedback--info';
            inviteFeedback.textContent =
              'Cadastro de ' +
              result.user.displayName +
              ' enviado! Agora aguarde a aprovação do Papai ou do Responsável por ' +
              formatChildLabel(result.invite.createdByKind) +
              '.';
            inviteFeedback.hidden = false;
          }
          inviteForm.reset();
          inviteDisplayManuallyEdited = false;
          if (inviteOriginHint) inviteOriginHint.textContent = '';
          showToast('Cadastro pendente enviado para aprovação!', 'success');
        } catch (err) {
          if (inviteFeedback) {
            inviteFeedback.className = 'inline-feedback inline-feedback--error';
            inviteFeedback.textContent = err.message || 'Não foi possível concluir o cadastro.';
            inviteFeedback.hidden = false;
          }
        }
      });
    }

    const urlParams = new URLSearchParams(global.location.search || '');
    const inviteCodeParam = urlParams.get('convite');
    if (inviteCodeParam) {
      setActiveView('invite');
      if (inviteCodeInput) {
        inviteCodeInput.value = inviteCodeParam;
        inspectInviteCode(inviteCodeParam);
      }
    }

    service.subscribeToConfig(function (config) {
      if (!config) return;
      if (sealEl && config.familySeal) sealEl.textContent = config.familySeal;
      if (messageEl && config.familyMessage) messageEl.textContent = config.familyMessage;

      if (brawlInviterSelect) {
        const inviters =
          Array.isArray(config.brawlInviters) && config.brawlInviters.length === 3
            ? config.brawlInviters
            : ['Ravenna', 'Miguel', 'Eduardo'];
        const prevVal = brawlInviterSelect.value;
        brawlInviterSelect.innerHTML = '';
        inviters.forEach(function (name) {
          const opt = document.createElement('option');
          opt.value = name;
          opt.textContent = name;
          brawlInviterSelect.appendChild(opt);
        });
        if (prevVal && inviters.indexOf(prevVal) !== -1) {
          brawlInviterSelect.value = prevVal;
        }
      }

      if (photoSlotEl && photoFallbackEl) {
        const prev = photoSlotEl.querySelector('img.family-photo-img');
        if (prev) prev.remove();

        const rawUrl = (config.familyPhotoUrl || '').trim();
        const safeUrl = rawUrl ? sanitizeSafeUrl(service.resolvePhotoDisplaySrc(rawUrl)) : '';
        if (safeUrl) {
          const img = document.createElement('img');
          img.src = safeUrl;
          img.alt = 'Foto oficial da família QG do Papai';
          img.className = 'family-photo-img';
          img.referrerPolicy = 'no-referrer';
          img.addEventListener('load', function () { photoFallbackEl.style.display = 'none'; });
          img.addEventListener('error', function () {
            img.remove();
            photoFallbackEl.style.display = 'flex';
          });
          photoSlotEl.appendChild(img);
        } else {
          photoFallbackEl.style.display = 'flex';
        }
      }
    });
  }

  // =========================================================================
  // 2. Controlador do Lobby Padrão Pós-Login (lobby.html)
  // =========================================================================
  function initLobbyPage(service) {
    const logoutBtn = document.getElementById('btn-lobby-logout');
    const noSessionBox = document.getElementById('lobby-no-session');
    const mainContent = document.getElementById('lobby-main-content');

    const avatarFrame = document.getElementById('lobby-avatar-frame');
    const displayNameEl = document.getElementById('lobby-display-name');
    const metaLineEl = document.getElementById('lobby-meta-line');
    const rankBadgeEl = document.getElementById('lobby-rank-badge');
    const respBadgeEl = document.getElementById('lobby-responsible-badge');
    const adminBtn = document.getElementById('lobby-admin-btn');
    const personalPageBtn = document.getElementById('lobby-personal-page-btn');

    const meetAdminBlock = document.getElementById('lobby-meet-admin-block');
    const directMeetController = bindDirectMeetAdminBlock(service, {
      blockEl: meetAdminBlock,
      subtitleEl: document.getElementById('lobby-meet-admin-subtitle'),
      toggleBtn: document.getElementById('lobby-direct-meet-toggle'),
      enterLink: document.getElementById('lobby-direct-meet-enter'),
      form: document.getElementById('lobby-direct-meet-form'),
      urlInput: document.getElementById('lobby-direct-meet-url'),
    });

    const meetBanner = document.getElementById('lobby-meet-banner');
    const meetSubtitle = document.getElementById('lobby-meet-subtitle');
    const shortcutsRow = document.getElementById('lobby-shortcuts-row');
    const chatLink = document.getElementById('lobby-chat-link');
    const jogosLink = document.getElementById('lobby-jogos-link');
    const dailyMissionEl = document.getElementById('lobby-daily-mission');
    const callPapaiBtn = document.getElementById('lobby-call-papai-btn');

    const chatRoomsController = bindChatRoomsSection(service, {
      cardEl: document.getElementById('lobby-chat-rooms-card'),
      activeContainer: document.getElementById('lobby-active-chat-rooms'),
      fixedContainer: document.getElementById('lobby-fixed-chat-rooms'),
      previewEl: document.getElementById('lobby-chat-room-preview'),
    });

    const brawlPassCard = document.getElementById('lobby-brawl-pass-card');
    const brawlPassForm = document.getElementById('lobby-brawl-pass-form');
    const brawlPassInput = document.getElementById('lobby-brawl-pass-input');

    const invitesCard = document.getElementById('lobby-invites-card');
    const createInviteForm = document.getElementById('lobby-create-invite-form');
    const inviteGuestHintInput = document.getElementById('invite-guest-hint');
    const latestInviteBox = document.getElementById('latest-invite-box');
    const latestInviteCode = document.getElementById('latest-invite-code');
    const btnCopyInviteLink = document.getElementById('btn-copy-invite-link');
    const linkTestInvite = document.getElementById('link-test-invite');
    const myInvitesListEl = document.getElementById('lobby-my-invites-list');

    const approvalsCard = document.getElementById('lobby-approvals-card');
    const approvalsSubtitle = document.getElementById('lobby-approvals-subtitle');
    const approvalsListEl = document.getElementById('lobby-approvals-list');

    const quickControlsCard = document.getElementById('lobby-quick-controls-card');
    const quickMeetWrap = document.getElementById('lobby-quick-meet-wrap');
    const quickMeetActiveInput = document.getElementById('lobby-quick-meet-active');
    const quickMissionForm = document.getElementById('lobby-quick-mission-form');
    const quickMissionInput = document.getElementById('lobby-quick-mission-input');

    let currentUser = null;
    let currentUsers = [];
    let currentInvites = [];
    let currentDefaultGallery = [];
    let currentChatRooms = [];
    let currentConfig = null;
    let latestInviteUrl = '';

    const editProfileController = bindProfileEditLayer(
      service,
      {
        toggleBtn: document.getElementById('btn-lobby-toggle-edit-profile'),
        closeBtn: document.getElementById('btn-lobby-close-edit-profile'),
        layerEl: document.getElementById('lobby-edit-profile-layer'),
        displayNameForm: document.getElementById('lobby-displayname-form'),
        displayNameInput: document.getElementById('lobby-displayname-input'),
        defaultGalleryGrid: document.getElementById('lobby-default-gallery-grid'),
        privateFileInput: document.getElementById('lobby-private-photo-file'),
        privateGalleryGrid: document.getElementById('lobby-private-gallery-grid'),
      },
      function () { return currentUser; },
      function () { return currentDefaultGallery; }
    );

    bindOnlinePresenceBar(service, function () {
      return currentUser;
    });

    if (logoutBtn) {
      logoutBtn.addEventListener('click', async function () {
        if (currentUser) {
          await service.setUserOffline(currentUser.id);
        }
        service.setSessionUserId('');
        global.location.href = 'index.html';
      });
    }

    function renderInvitesSection() {
      if (!invitesCard || !currentUser) return;
      const isPapai = currentUser.rank === 'General' || currentUser.profileKind === 'papai';
      const perms = currentUser.permissions || {};
      const canInvite = isPapai || Boolean(perms.inviteUsers);

      invitesCard.hidden = !canInvite;
      if (!canInvite || !myInvitesListEl) return;

      const mine = (currentInvites || [])
        .filter(function (inv) {
          if (currentUser.profileKind === 'miguel' || currentUser.profileKind === 'sophia') {
            return inv.createdByKind === currentUser.profileKind;
          }
          return inv.createdByName === currentUser.displayName;
        })
        .slice()
        .reverse();

      if (mine.length === 0) {
        myInvitesListEl.innerHTML =
          '<p style="margin:0;font-size:13px;color:var(--text-muted);">Você ainda não gerou convites.</p>';
        return;
      }

      myInvitesListEl.innerHTML = mine
        .map(function (inv) {
          const st = formatInviteStatus(inv.status);
          return (
            '<div class="invite-row">' +
            '  <div class="invite-row__head">' +
            '    <strong style="font-family:var(--font-mono);">' +
            escapeHtml(inv.code) +
            '</strong>' +
            '    <span class="invite-status-text ' +
            st.cls +
            '">' +
            escapeHtml(st.text) +
            '</span>' +
            '  </div>' +
            '  <span style="font-size:13px;color:var(--text-secondary);">' +
            (inv.registeredDisplayName
              ? 'Convidado: ' + escapeHtml(inv.registeredDisplayName)
              : inv.guestHintName
              ? 'Para: ' + escapeHtml(inv.guestHintName)
              : 'Convite aberto') +
            '</span>' +
            '</div>'
          );
        })
        .join('');
    }

    function renderApprovalsSection() {
      if (!approvalsCard || !currentUser || !approvalsListEl) return;
      const canApproveAny = currentUser.rank === 'General' || currentUser.profileKind === 'papai';
      const perms = currentUser.permissions || {};
      const isResponsible =
        (Boolean(currentUser.isResponsible) || Boolean(perms.approvePending)) &&
        Boolean(currentUser.responsibleFor);
      const showApprovals = canApproveAny || isResponsible;

      approvalsCard.hidden = !showApprovals;
      if (!showApprovals) return;

      if (approvalsSubtitle) {
        approvalsSubtitle.textContent = canApproveAny
          ? 'Como General, você pode aprovar todos os convites pendentes'
          : 'Como Responsável por ' +
            formatChildLabel(currentUser.responsibleFor) +
            ', você aprova convites vinculados a ' +
            formatChildLabel(currentUser.responsibleFor);
      }

      const pendingUsers = (currentUsers || []).filter(function (u) {
        return u.approvalStatus === 'pending' && service.canUserApprovePending(currentUser, u);
      });

      if (pendingUsers.length === 0) {
        approvalsListEl.innerHTML =
          '<p style="margin:0;font-size:14px;color:var(--text-muted);">Nenhum cadastro aguardando sua aprovação no momento.</p>';
        return;
      }

      approvalsListEl.innerHTML = '';
      pendingUsers.forEach(function (pending) {
        const card = document.createElement('div');
        card.className = 'invite-row';

        const head = document.createElement('div');
        head.className = 'invite-row__head';

        const info = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = pending.displayName + ' (@' + pending.username + ')';
        const sub = document.createElement('div');
        sub.style.fontSize = '13px';
        sub.style.color = 'var(--text-muted)';
        sub.textContent =
          pending.sex +
          (pending.signupOrigin === 'brawl_stars'
            ? ' · ⭐ Brawl Stars (convidado por ' +
              (pending.brawlInviterName || formatChildLabel(pending.invitedBy)) +
              ')'
            : ' · Convidado por ' + formatChildLabel(pending.invitedBy));

        info.appendChild(title);
        info.appendChild(sub);

        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.gap = '8px';

        const approveBtn = document.createElement('button');
        approveBtn.type = 'button';
        approveBtn.className = 'btn btn--success btn--sm tactile';
        approveBtn.textContent = 'Aprovar';
        approveBtn.addEventListener('click', async function () {
          try {
            await service.approvePendingUser(pending.id, currentUser);
            showToast(pending.displayName + ' aprovado(a) no QG!', 'success');
          } catch (err) {
            showToast(err.message || 'Sem permissão.', 'error');
          }
        });

        const rejectBtn = document.createElement('button');
        rejectBtn.type = 'button';
        rejectBtn.className = 'btn btn--danger-outline btn--sm tactile';
        rejectBtn.textContent = 'Recusar';
        rejectBtn.addEventListener('click', async function () {
          try {
            await service.rejectPendingUser(pending.id, currentUser);
            showToast('Solicitação recusada.', 'success');
          } catch (err) {
            showToast(err.message || 'Sem permissão.', 'error');
          }
        });

        actions.appendChild(approveBtn);
        actions.appendChild(rejectBtn);

        head.appendChild(info);
        card.appendChild(head);
        card.appendChild(actions);
        approvalsListEl.appendChild(card);
      });
    }

    function renderQuickControls() {
      if (!quickControlsCard || !currentUser || !currentConfig) return;
      const isPapai = currentUser.rank === 'General' || currentUser.profileKind === 'papai';
      const perms = currentUser.permissions || {};
      const canMeet = !isPapai && Boolean(perms.toggleMeet);
      const canMission = !isPapai && Boolean(perms.editMission);

      quickControlsCard.hidden = !canMeet && !canMission;
      if (quickMeetWrap) quickMeetWrap.hidden = !canMeet;
      if (quickMissionForm) quickMissionForm.hidden = !canMission;

      if (quickMeetActiveInput) {
        quickMeetActiveInput.checked = Boolean(currentConfig.meetActive);
      }
      if (quickMissionInput && document.activeElement !== quickMissionInput) {
        quickMissionInput.value = currentConfig.dailyMission || '';
      }
    }

    function renderLobbyUser() {
      const sessionUid = service.getSessionUserId();
      currentUser = (currentUsers || []).find(function (u) {
        return u.id === sessionUid && u.approvalStatus === 'approved';
      }) || null;

      if (!currentUser) {
        if (noSessionBox) noSessionBox.hidden = false;
        if (mainContent) mainContent.hidden = true;
        return;
      }

      if (noSessionBox) noSessionBox.hidden = true;
      if (mainContent) mainContent.hidden = false;

      service.setUserOnline(currentUser);

      const perms = currentUser.permissions || {};
      const isPapai = currentUser.rank === 'General' || currentUser.profileKind === 'papai';

      renderAvatarContent(avatarFrame, currentUser, service);
      if (displayNameEl) displayNameEl.textContent = currentUser.displayName;
      if (metaLineEl) metaLineEl.textContent = '@' + currentUser.username + ' · ' + currentUser.sex;
      if (rankBadgeEl) {
        rankBadgeEl.textContent = '★ ' + currentUser.rank;
        rankBadgeEl.className = 'rank-tag ' + getRankClass(currentUser.rank);
      }

      if (respBadgeEl) {
        if ((currentUser.isResponsible || perms.approvePending) && currentUser.responsibleFor && !isPapai) {
          respBadgeEl.hidden = false;
          respBadgeEl.textContent =
            'Responsável por ' + formatChildLabel(currentUser.responsibleFor);
        } else {
          respBadgeEl.hidden = true;
        }
      }

      if (adminBtn) adminBtn.hidden = !isPapai;

      if (personalPageBtn) {
        if (currentUser.profileKind === 'miguel' || currentUser.profileKind === 'sophia') {
          personalPageBtn.hidden = false;
          personalPageBtn.href = currentUser.profileKind === 'miguel' ? 'miguel.html' : 'sophia.html';
        } else {
          personalPageBtn.hidden = true;
        }
      }

      const allowChat = isPapai || perms.chat !== false;
      const allowJogos = isPapai || perms.jogos !== false;

      if (chatLink) {
        chatLink.hidden = !allowChat;
        chatLink.href =
          'https://chat.qgdopapai.com.br?uid=' +
          encodeURIComponent(currentUser.id) +
          '&rank=' +
          encodeURIComponent(currentUser.rank);
      }
      if (jogosLink) {
        jogosLink.hidden = !allowJogos;
        jogosLink.href =
          'https://jogos.qgdopapai.com.br?uid=' +
          encodeURIComponent(currentUser.id) +
          '&rank=' +
          encodeURIComponent(currentUser.rank);
      }
      if (shortcutsRow) {
        shortcutsRow.hidden = !allowChat && !allowJogos;
      }

      if (callPapaiBtn) {
        callPapaiBtn.hidden = isPapai;
      }

      if (brawlPassCard) {
        const allowBrawlConfig = isPapai || Boolean(perms.configBrawlPassword);
        brawlPassCard.hidden = !allowBrawlConfig;
        if (allowBrawlConfig && brawlPassInput && document.activeElement !== brawlPassInput) {
          brawlPassInput.value = currentUser.brawlPassword || '';
        }
      }

      renderInvitesSection();
      renderApprovalsSection();
      renderQuickControls();
      syncLobbyMeetDisplay();
      editProfileController.refresh();
      chatRoomsController.render(currentChatRooms, currentUser);
    }

    function syncLobbyMeetDisplay() {
      if (!currentConfig) return;
      const isPapai = currentUser && (currentUser.rank === 'General' || currentUser.profileKind === 'papai');

      if (meetAdminBlock) {
        meetAdminBlock.hidden = !isPapai;
        if (isPapai) {
          directMeetController.sync(currentConfig);
        }
      }

      if (meetBanner) {
        const showUserMeet = Boolean(currentUser) && !isPapai && Boolean(currentConfig.meetActive);
        meetBanner.hidden = !showUserMeet;
        meetBanner.classList.remove('meet-banner--standby');
        if (showUserMeet) {
          meetBanner.href = sanitizeSafeUrl(currentConfig.meetUrl) || 'https://meet.google.com/new';
          if (meetSubtitle) meetSubtitle.textContent = 'Toque para entrar na sala de vídeo da família';
        }
      }
    }

    if (brawlPassInput) {
      brawlPassInput.addEventListener('input', function () {
        brawlPassInput.value = brawlPassInput.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
      });
    }

    if (brawlPassForm) {
      brawlPassForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!currentUser) return;
        const code = String(brawlPassInput ? brawlPassInput.value : '')
          .trim()
          .toUpperCase();
        if (!/^[A-Z0-9]{4}$/.test(code)) {
          showToast('Use exatamente 4 letras ou números na senha Brawl Stars.', 'error');
          return;
        }
        await service.updateUser(currentUser.id, { brawlPassword: code });
        showToast('Senha Brawl Stars (' + code + ') salva!', 'success');
      });
    }

    if (quickMeetActiveInput) {
      quickMeetActiveInput.addEventListener('change', async function () {
        await service.saveGlobalConfig({ meetActive: quickMeetActiveInput.checked });
        showToast(
          quickMeetActiveInput.checked ? 'Google Meet ativado!' : 'Google Meet desativado.',
          'success'
        );
      });
    }

    if (quickMissionForm) {
      quickMissionForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const txt = (quickMissionInput ? quickMissionInput.value : '').trim();
        if (!txt) return;
        await service.saveGlobalConfig({ dailyMission: txt });
        showToast('Missão do Dia atualizada!', 'success');
      });
    }

    if (createInviteForm) {
      createInviteForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!currentUser) return;
        const invite = await service.createInvite({
          createdByKind: currentUser.profileKind,
          createdByName: currentUser.displayName,
          guestHintName: inviteGuestHintInput ? inviteGuestHintInput.value : '',
        });
        if (inviteGuestHintInput) inviteGuestHintInput.value = '';
        if (latestInviteBox && latestInviteCode && linkTestInvite) {
          latestInviteCode.textContent = invite.code;
          latestInviteUrl = 'index.html?convite=' + encodeURIComponent(invite.code);
          linkTestInvite.href = latestInviteUrl;
          latestInviteBox.hidden = false;
        }
        showToast('Convite ' + invite.code + ' gerado!', 'success');
      });
    }

    if (btnCopyInviteLink) {
      btnCopyInviteLink.addEventListener('click', async function () {
        if (!latestInviteUrl) return;
        const fullUrl = new URL(latestInviteUrl, global.location.href).href;
        try {
          await navigator.clipboard.writeText(fullUrl);
          showToast('Link de convite copiado!', 'success');
        } catch (err) {
          showToast('Código: ' + (latestInviteCode ? latestInviteCode.textContent : ''), 'success');
        }
      });
    }

    if (callPapaiBtn) {
      callPapaiBtn.addEventListener('click', async function () {
        if (!currentUser) return;
        await service.addAlert(
          currentUser.displayName + ' (' + currentUser.rank + ')',
          'Chamou o Papai pelo Lobby!',
          'call'
        );
        showToast('Chamado enviado para o Papai!', 'success');
      });
    }

    service.subscribeToConfig(function (config) {
      currentConfig = config;
      if (dailyMissionEl) {
        dailyMissionEl.textContent = config.dailyMission || 'Divirta-se com a família no QG!';
      }
      syncLobbyMeetDisplay();
      renderQuickControls();
    });

    service.subscribeToUsers(function (users) {
      currentUsers = users || [];
      renderLobbyUser();
    });

    service.subscribeToDefaultGallery(function (photos) {
      currentDefaultGallery = photos || [];
      editProfileController.refresh();
    });

    service.subscribeToChatRooms(function (rooms) {
      currentChatRooms = rooms || [];
      chatRoomsController.render(currentChatRooms, currentUser);
    });

    service.subscribeToInvites(function (invites) {
      currentInvites = invites || [];
      renderInvitesSection();
    });
  }

  // =========================================================================
  // 3. Controlador Unificado das Páginas de Perfil (papai / miguel / sophia)
  // =========================================================================
  function initProfilePage(service) {
    const profileKey = document.body.getAttribute('data-profile');

    const avatarFrameEl = document.getElementById('profile-avatar-frame');
    const displayNameEl = document.getElementById('profile-display-name');
    const metaLineEl = document.getElementById('profile-meta-line');
    const rankBadgeEl = document.getElementById('profile-rank-badge');

    const meetBannerEl = document.getElementById('profile-meet-banner');

    let activeProfileUser = null;
    bindOnlinePresenceBar(service, function () {
      return activeProfileUser;
    });

    function renderHeroAndStatus(user, config) {
      activeProfileUser = user || null;
      if (user) {
        service.setUserOnline(user);
        renderAvatarContent(avatarFrameEl, user, service);
        if (displayNameEl) displayNameEl.textContent = user.displayName || user.username;
        if (metaLineEl) metaLineEl.textContent = '@' + user.username + ' · ' + (user.sex || '');
        if (rankBadgeEl) {
          rankBadgeEl.textContent = '★ ' + user.rank;
          rankBadgeEl.className = 'rank-tag ' + getRankClass(user.rank);
        }
      }

      if (config && meetBannerEl && profileKey !== 'papai') {
        const isActive = Boolean(config.meetActive);
        meetBannerEl.hidden = !isActive;
        meetBannerEl.classList.remove('meet-banner--standby');
        if (isActive) {
          meetBannerEl.href = sanitizeSafeUrl(config.meetUrl) || 'https://meet.google.com/new';
        }
      }
    }

    if (profileKey === 'papai') {
      initPapaiAdminLogic(service, renderHeroAndStatus);
    } else {
      initChildProfileLogic(service, profileKey, renderHeroAndStatus);
    }
  }

  // -------------------------------------------------------------------------
  // 3A. Lógica Exclusiva do Papai (Administração + 10 Permissões + Brawl Stars)
  // -------------------------------------------------------------------------
  function initPapaiAdminLogic(service, renderHeroAndStatus) {
    const hamburgerBtn = document.getElementById('btn-admin-hamburger');
    const hamburgerDrawer = document.getElementById('admin-hamburger-drawer');
    const navPendingCountEl = document.getElementById('nav-pending-count');

    const configForm = document.getElementById('papai-config-form');
    const onlineStatusSelect = document.getElementById('papai-online-status');
    const meetActiveInput = document.getElementById('papai-meet-active');
    const meetHintEl = document.getElementById('papai-meet-hint');
    const meetUrlInput = document.getElementById('papai-meet-url');
    const dailyMissionInput = document.getElementById('papai-daily-mission');
    const familyPhotoInput = document.getElementById('papai-family-photo');
    const brawlInviter1Input = document.getElementById('brawl-inviter-1');
    const brawlInviter2Input = document.getElementById('brawl-inviter-2');
    const brawlInviter3Input = document.getElementById('brawl-inviter-3');

    const papaiBrawlPassForm = document.getElementById('papai-brawl-pass-form');
    const papaiBrawlPassInput = document.getElementById('papai-brawl-pass-input');

    const alertsListEl = document.getElementById('papai-alerts-list');
    const approvalsListEl = document.getElementById('papai-approvals-list');

    const defaultPhotoLabelInput = document.getElementById('default-photo-label');
    const defaultPhotoBoyCheck = document.getElementById('default-photo-boy');
    const defaultPhotoGirlCheck = document.getElementById('default-photo-girl');
    const defaultPhotoFileInput = document.getElementById('default-photo-file');
    const defaultGalleryGrid = document.getElementById('default-gallery-grid');

    const usersListCard = document.getElementById('papai-users-list-card');
    const usersListEl = document.getElementById('papai-users-list');
    const usersCountEl = document.getElementById('papai-users-count');
    const btnLoadMoreUsers = document.getElementById('btn-load-more-users');
    const btnOpenCreateUser = document.getElementById('btn-open-create-user');

    const usersFormCard = document.getElementById('papai-users-form-card');
    const usersFormTitle = document.getElementById('papai-users-form-title');
    const usersFormSubtitle = document.getElementById('papai-users-form-subtitle');
    const userForm = document.getElementById('papai-user-form');
    const userIdInput = document.getElementById('form-user-id');
    const formKindGroup = document.getElementById('form-kind-group');
    const kindSelector = document.getElementById('profile-kind-selector');
    const usernameInput = document.getElementById('form-username');
    const displayNameInput = document.getElementById('form-display-name');
    const sexSelect = document.getElementById('form-sex');
    const rankSelect = document.getElementById('form-rank');
    const permissionsBox = document.getElementById('form-permissions-box');
    const permissionsListEl = document.getElementById('form-permissions-list');
    const permissionsRankHint = document.getElementById('form-permissions-rank-hint');
    const responsibleTargetWrap = document.getElementById('form-responsible-target-wrap');
    const responsibleForSelect = document.getElementById('form-responsible-for');
    const passwordInput = document.getElementById('form-password');
    const submitBtn = document.getElementById('form-user-submit-btn');
    const cancelBtn = document.getElementById('user-form-cancel-btn');

    const LOAD_MORE_BATCH = 5;
    let currentConfig = null;
    let currentUsers = [];
    let currentDefaultGallery = [];
    let extraVisibleCount = 0;
    let selectedKind = 'outro';
    let formPermissions = service.getDefaultPermissionsForRank('Soldado');
    let displayNameManuallyEdited = false;
    let pendingDeleteUserId = null;
    const revealedPasswords = new Set();

    const papaiDirectMeetController = bindDirectMeetAdminBlock(service, {
      blockEl: document.getElementById('papai-meet-admin-block'),
      subtitleEl: document.getElementById('profile-meet-subtitle'),
      toggleBtn: document.getElementById('papai-direct-meet-toggle'),
      enterLink: document.getElementById('papai-direct-meet-enter'),
      form: document.getElementById('papai-direct-meet-form'),
      urlInput: document.getElementById('papai-direct-meet-url'),
    });

    const papaiEditProfileController = bindProfileEditLayer(
      service,
      {
        toggleBtn: document.getElementById('btn-toggle-edit-profile'),
        closeBtn: document.getElementById('btn-close-edit-profile'),
        layerEl: document.getElementById('profile-edit-layer'),
        displayNameForm: document.getElementById('papai-displayname-form'),
        displayNameInput: document.getElementById('papai-displayname-input'),
        defaultGalleryGrid: document.getElementById('papai-edit-default-gallery-grid'),
        privateFileInput: document.getElementById('papai-private-photo-file'),
        privateGalleryGrid: document.getElementById('papai-private-gallery-grid'),
      },
      function () {
        return currentUsers.find(function (u) { return u.profileKind === 'papai'; }) || null;
      },
      function () { return currentDefaultGallery; }
    );

    function switchAdminSection(sectionKey) {
      const panels = document.querySelectorAll('.admin-section-panel');
      panels.forEach(function (panel) {
        if (sectionKey === 'all') {
          panel.hidden = false;
        } else {
          panel.hidden = panel.getAttribute('data-section') !== sectionKey;
        }
      });

      if (hamburgerDrawer) {
        hamburgerDrawer.querySelectorAll('.admin-nav-btn').forEach(function (btn) {
          btn.classList.toggle('is-active', btn.dataset.adminSection === sectionKey);
        });
      }
    }

    if (hamburgerBtn && hamburgerDrawer) {
      hamburgerBtn.addEventListener('click', function () {
        const nextOpen = hamburgerDrawer.hidden;
        hamburgerDrawer.hidden = !nextOpen;
        hamburgerBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      });

      hamburgerDrawer.addEventListener('click', function (event) {
        const btn = event.target.closest('.admin-nav-btn');
        if (!btn) return;
        switchAdminSection(btn.dataset.adminSection);
        hamburgerDrawer.hidden = true;
        hamburgerBtn.setAttribute('aria-expanded', 'false');
      });
    }

    switchAdminSection('users');

    function syncResponsibleVisibility() {
      if (responsibleTargetWrap) {
        const canApprove = selectedKind !== 'papai' && Boolean(formPermissions.approvePending);
        responsibleTargetWrap.hidden = !canApprove;
      }
    }

    function renderPermissionsCheckboxes() {
      if (!permissionsListEl) return;
      const catalog = Array.isArray(service.permissionsCatalog) ? service.permissionsCatalog : [];
      const isGeneral = selectedKind === 'papai' || (rankSelect && rankSelect.value === 'General');
      if (permissionsRankHint && rankSelect) {
        permissionsRankHint.textContent = 'Patente: ' + rankSelect.value;
      }

      permissionsListEl.innerHTML = '';
      catalog.forEach(function (permItem) {
        const lbl = document.createElement('label');
        lbl.className = 'perm-check perm-check--full';

        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.dataset.permKey = permItem.key;
        chk.checked = isGeneral ? true : Boolean(formPermissions[permItem.key]);
        chk.disabled = isGeneral;

        chk.addEventListener('change', function () {
          formPermissions[permItem.key] = chk.checked;
          if (permItem.key === 'approvePending') {
            syncResponsibleVisibility();
          }
        });

        const span = document.createElement('span');
        span.textContent = permItem.label;

        lbl.appendChild(chk);
        lbl.appendChild(span);
        permissionsListEl.appendChild(lbl);
      });

      if (permissionsBox) permissionsBox.hidden = false;
      syncResponsibleVisibility();
    }

    function populateRankOptions(kind, selectedRank) {
      if (!rankSelect) return;
      let options = [];
      if (kind === 'papai') {
        options = ['General'];
      } else if (kind === 'miguel' || kind === 'sophia') {
        options = ['Tenente', 'Capitão'];
      } else {
        options = ['Soldado', 'Recruta'];
      }
      if (selectedRank && options.indexOf(selectedRank) === -1) {
        options.push(selectedRank);
      }

      rankSelect.innerHTML = '';
      options.forEach(function (rankName) {
        const opt = document.createElement('option');
        opt.value = rankName;
        opt.textContent = rankName;
        rankSelect.appendChild(opt);
      });

      if (selectedRank && options.indexOf(selectedRank) !== -1) {
        rankSelect.value = selectedRank;
      }
      rankSelect.disabled = kind === 'papai';
    }

    if (rankSelect) {
      rankSelect.addEventListener('change', function () {
        formPermissions = service.getDefaultPermissionsForRank(rankSelect.value);
        renderPermissionsCheckboxes();
      });
    }

    function applyKindPreset(kind, isEditingExisting) {
      selectedKind = kind;
      if (kindSelector) {
        kindSelector.querySelectorAll('.segment-btn').forEach(function (btn) {
          btn.classList.toggle('is-active', btn.dataset.kind === kind);
        });
      }

      if (isEditingExisting) {
        renderPermissionsCheckboxes();
        return;
      }

      displayNameManuallyEdited = false;
      if (responsibleForSelect) responsibleForSelect.value = 'miguel';

      if (kind === 'miguel') {
        if (usernameInput) usernameInput.value = 'miguel';
        if (displayNameInput) displayNameInput.value = 'Miguel';
        if (sexSelect) sexSelect.value = 'Masculino';
        populateRankOptions('miguel', 'Tenente');
        formPermissions = service.getDefaultPermissionsForRank('Tenente');
        if (passwordInput) passwordInput.value = '321';
      } else if (kind === 'sophia') {
        if (usernameInput) usernameInput.value = 'sophia';
        if (displayNameInput) displayNameInput.value = 'Sophia';
        if (sexSelect) sexSelect.value = 'Feminino';
        populateRankOptions('sophia', 'Tenente');
        formPermissions = service.getDefaultPermissionsForRank('Tenente');
        if (passwordInput) passwordInput.value = '321';
      } else {
        if (usernameInput) usernameInput.value = '';
        if (displayNameInput) displayNameInput.value = '';
        if (sexSelect) sexSelect.value = 'Masculino';
        populateRankOptions('outro', 'Soldado');
        formPermissions = service.getDefaultPermissionsForRank('Soldado');
        if (passwordInput) passwordInput.value = '';
      }

      renderPermissionsCheckboxes();
    }

    function resetUserForm() {
      if (userIdInput) userIdInput.value = '';
      if (formKindGroup) formKindGroup.hidden = false;
      if (kindSelector) {
        kindSelector.querySelectorAll('.segment-btn').forEach(function (btn) {
          btn.disabled = false;
        });
      }
      if (usernameInput) usernameInput.disabled = false;
      if (sexSelect) sexSelect.disabled = false;
      applyKindPreset('outro', false);
      if (usersFormCard) usersFormCard.hidden = true;
    }

    function openCreateUserMode() {
      if (userIdInput) userIdInput.value = '';
      if (formKindGroup) formKindGroup.hidden = false;
      if (kindSelector) {
        kindSelector.querySelectorAll('.segment-btn').forEach(function (btn) {
          btn.disabled = false;
        });
      }
      if (usernameInput) usernameInput.disabled = false;
      if (sexSelect) sexSelect.disabled = false;
      applyKindPreset('outro', false);

      if (usersFormTitle) usersFormTitle.textContent = 'Criar Usuário';
      if (usersFormSubtitle) {
        usersFormSubtitle.textContent =
          'Escolha o tipo de cadastro, a patente e ajuste as 10 permissões do integrante';
      }
      if (submitBtn) submitBtn.textContent = 'Cadastrar usuário no QG';
      if (cancelBtn) {
        cancelBtn.textContent = 'Fechar';
        cancelBtn.hidden = false;
      }

      switchAdminSection('users');
      if (usersFormCard) {
        usersFormCard.hidden = false;
        usersFormCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      if (usernameInput) {
        setTimeout(function () { usernameInput.focus(); }, 180);
      }
    }

    function openEditUserMode(user) {
      if (!user) return;
      if (userIdInput) userIdInput.value = user.id;
      selectedKind = user.profileKind || 'outro';

      if (formKindGroup) formKindGroup.hidden = true;
      if (usernameInput) {
        usernameInput.value = user.username || '';
        usernameInput.disabled = selectedKind === 'papai';
      }
      if (displayNameInput) {
        displayNameInput.value = user.displayName || '';
        displayNameManuallyEdited = true;
      }
      if (sexSelect) {
        sexSelect.value = user.sex || 'Masculino';
        sexSelect.disabled = false;
      }

      populateRankOptions(selectedKind, user.rank);
      formPermissions = Object.assign(
        {},
        service.getDefaultPermissionsForRank(user.rank),
        user.permissions || {}
      );
      if (responsibleForSelect) responsibleForSelect.value = user.responsibleFor || 'miguel';
      renderPermissionsCheckboxes();

      if (passwordInput) passwordInput.value = user.password || '';
      if (usersFormTitle) usersFormTitle.textContent = 'Editar Usuário';
      if (usersFormSubtitle) {
        usersFormSubtitle.textContent =
          'Editando ' + user.displayName + ' (@' + user.username + ')';
      }
      if (submitBtn) submitBtn.textContent = 'Salvar alterações';
      if (cancelBtn) {
        cancelBtn.textContent = 'Cancelar';
        cancelBtn.hidden = false;
      }

      switchAdminSection('users');
      if (usersFormCard) {
        usersFormCard.hidden = false;
        usersFormCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    if (usernameInput && displayNameInput) {
      usernameInput.addEventListener('input', function () {
        if (displayNameManuallyEdited) return;
        const raw = usernameInput.value.trim();
        displayNameInput.value = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : '';
      });
      displayNameInput.addEventListener('input', function () {
        displayNameManuallyEdited = displayNameInput.value.trim().length > 0;
      });
    }

    if (kindSelector) {
      kindSelector.addEventListener('click', function (event) {
        const btn = event.target.closest('.segment-btn');
        if (!btn || btn.disabled) return;
        const editing = Boolean(userIdInput && userIdInput.value);
        if (!editing) {
          applyKindPreset(btn.dataset.kind, false);
        }
      });
    }

    if (btnOpenCreateUser) {
      btnOpenCreateUser.addEventListener('click', openCreateUserMode);
    }

    if (cancelBtn) {
      cancelBtn.addEventListener('click', function () {
        resetUserForm();
        if (usersListCard) {
          usersListCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    }

    // Inicia fechado/oculto com foco em Integrantes Cadastrados
    resetUserForm();

    // Controles do QG + 3 nomes Brawl Stars
    service.subscribeToConfig(function (config) {
      currentConfig = config;
      const papaiUser = currentUsers.find(function (u) { return u.profileKind === 'papai'; });
      renderHeroAndStatus(papaiUser, config);
      papaiDirectMeetController.sync(config);

      if (onlineStatusSelect) onlineStatusSelect.value = config.papaiOnlineStatus || 'online';
      if (meetActiveInput) {
        meetActiveInput.checked = Boolean(config.meetActive);
        if (meetHintEl) {
          meetHintEl.textContent = config.meetActive
            ? 'Botão ON visível para Miguel e Sophia'
            : 'Desativado para os filhos (visível aqui para teste)';
        }
      }
      if (meetUrlInput) meetUrlInput.value = config.meetUrl || '';
      if (dailyMissionInput) dailyMissionInput.value = config.dailyMission || '';
      if (familyPhotoInput) familyPhotoInput.value = config.familyPhotoUrl || '';

      const inviters =
        Array.isArray(config.brawlInviters) && config.brawlInviters.length === 3
          ? config.brawlInviters
          : ['Ravenna', 'Miguel', 'Eduardo'];
      if (brawlInviter1Input && document.activeElement !== brawlInviter1Input) {
        brawlInviter1Input.value = inviters[0] || 'Ravenna';
      }
      if (brawlInviter2Input && document.activeElement !== brawlInviter2Input) {
        brawlInviter2Input.value = inviters[1] || 'Miguel';
      }
      if (brawlInviter3Input && document.activeElement !== brawlInviter3Input) {
        brawlInviter3Input.value = inviters[2] || 'Eduardo';
      }
    });

    if (meetActiveInput) {
      meetActiveInput.addEventListener('change', async function () {
        await service.saveGlobalConfig({ meetActive: meetActiveInput.checked });
        showToast(
          meetActiveInput.checked ? 'Google Meet ativado!' : 'Google Meet desativado para os filhos.',
          'success'
        );
      });
    }

    if (onlineStatusSelect) {
      onlineStatusSelect.addEventListener('change', async function () {
        await service.saveGlobalConfig({ papaiOnlineStatus: onlineStatusSelect.value });
        showToast('Status do Papai atualizado!', 'success');
      });
    }

    if (configForm) {
      configForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const inv1 = (brawlInviter1Input ? brawlInviter1Input.value : '').trim() || 'Ravenna';
        const inv2 = (brawlInviter2Input ? brawlInviter2Input.value : '').trim() || 'Miguel';
        const inv3 = (brawlInviter3Input ? brawlInviter3Input.value : '').trim() || 'Eduardo';
        await service.saveGlobalConfig({
          papaiOnlineStatus: onlineStatusSelect ? onlineStatusSelect.value : 'online',
          meetActive: meetActiveInput ? meetActiveInput.checked : true,
          meetUrl: (meetUrlInput ? meetUrlInput.value : '').trim() || 'https://meet.google.com/new',
          dailyMission: (dailyMissionInput ? dailyMissionInput.value : '').trim(),
          familyPhotoUrl: (familyPhotoInput ? familyPhotoInput.value : '').trim(),
          brawlInviters: [inv1, inv2, inv3],
        });
        showToast('Controles do QG e Brawl Stars salvos!', 'success');
      });
    }

    if (papaiBrawlPassInput) {
      papaiBrawlPassInput.addEventListener('input', function () {
        papaiBrawlPassInput.value = papaiBrawlPassInput.value
          .replace(/[^a-zA-Z0-9]/g, '')
          .toUpperCase()
          .slice(0, 4);
      });
    }

    if (papaiBrawlPassForm) {
      papaiBrawlPassForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const papaiUser = currentUsers.find(function (u) { return u.profileKind === 'papai'; });
        if (!papaiUser) return;
        const code = String(papaiBrawlPassInput ? papaiBrawlPassInput.value : '')
          .trim()
          .toUpperCase();
        if (!/^[A-Z0-9]{4}$/.test(code)) {
          showToast('A senha Brawl Stars deve ter exatamente 4 letras ou números.', 'error');
          return;
        }
        await service.updateUser(papaiUser.id, { brawlPassword: code });
        showToast('Senha Brawl Stars do Papai (' + code + ') atualizada!', 'success');
      });
    }

    // Alertas e Chamadas
    service.subscribeToAlerts(function (alerts) {
      if (!alertsListEl) return;
      const ordered = (alerts || []).slice().reverse();
      if (ordered.length === 0) {
        alertsListEl.innerHTML =
          '<p style="margin:0;font-size:14px;color:var(--text-muted);">Nenhum chamado pendente no momento.</p>';
        return;
      }

      alertsListEl.innerHTML = ordered
        .map(function (alertItem) {
          return (
            '<div class="alert-row">' +
            '  <div class="alert-row__text">' +
            '    <strong>' +
            escapeHtml(alertItem.fromUser) +
            '</strong>' +
            '    <span>' +
            escapeHtml(alertItem.message) +
            '</span>' +
            '  </div>' +
            '  <button type="button" class="btn btn--secondary btn--sm tactile js-clear-alert" data-id="' +
            escapeHtml(alertItem.id) +
            '">OK</button>' +
            '</div>'
          );
        })
        .join('');
    });

    if (alertsListEl) {
      alertsListEl.addEventListener('click', async function (event) {
        const btn = event.target.closest('.js-clear-alert');
        if (!btn) return;
        await service.deleteAlert(btn.dataset.id);
        showToast('Alerta marcado como atendido.', 'success');
      });
    }

    // Galeria de Fotos Padrão
    service.subscribeToDefaultGallery(function (photos) {
      currentDefaultGallery = photos || [];
      papaiEditProfileController.refresh();
      if (!defaultGalleryGrid) return;
      if (!photos || photos.length === 0) {
        defaultGalleryGrid.innerHTML =
          '<p style="grid-column:1/-1;margin:8px 0 0;font-size:13px;color:var(--text-muted);">Nenhuma foto padrão enviada ainda.</p>';
        return;
      }

      const papaiUser = currentUsers.find(function (u) { return u.profileKind === 'papai'; });
      defaultGalleryGrid.innerHTML = '';

      photos.forEach(function (photo) {
        const tile = document.createElement('div');
        tile.className = 'photo-tile' + (papaiUser && papaiUser.avatarUrl === photo.url ? ' is-selected' : '');

        const img = document.createElement('img');
        img.className = 'photo-tile__thumb';
        img.src = sanitizeSafeUrl(service.resolvePhotoDisplaySrc(photo.url));
        img.alt = photo.label || 'Foto padrão';
        img.referrerPolicy = 'no-referrer';

        const meta = document.createElement('div');
        meta.className = 'photo-tile__meta';
        const tags = [];
        if (photo.forBoy) tags.push('Menino');
        if (photo.forGirl) tags.push('Menina');

        const titleSpan = document.createElement('span');
        titleSpan.textContent = (photo.label || 'Padrão') + (tags.length ? ' · ' + tags.join('/') : '');

        const actions = document.createElement('div');
        actions.className = 'photo-tile__actions';

        const useBtn = document.createElement('button');
        useBtn.type = 'button';
        useBtn.className = 'photo-tile__btn photo-tile__btn--use tactile';
        useBtn.textContent = 'Usar';
        useBtn.addEventListener('click', async function () {
          if (!papaiUser) return;
          await service.updateUser(papaiUser.id, { avatarUrl: photo.url });
          showToast('Foto aplicada ao perfil do Papai!', 'success');
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'photo-tile__btn photo-tile__btn--del tactile';
        delBtn.textContent = 'Remover';
        delBtn.addEventListener('click', async function () {
          await service.deleteDefaultPhoto(photo.id);
          showToast('Foto removida da galeria padrão.', 'success');
        });

        actions.appendChild(useBtn);
        actions.appendChild(delBtn);
        meta.appendChild(titleSpan);
        meta.appendChild(actions);

        tile.appendChild(img);
        tile.appendChild(meta);
        defaultGalleryGrid.appendChild(tile);
      });
    });

    if (defaultPhotoFileInput) {
      defaultPhotoFileInput.addEventListener('change', async function () {
        const file = defaultPhotoFileInput.files && defaultPhotoFileInput.files[0];
        if (!file) return;

        const forBoy = defaultPhotoBoyCheck ? defaultPhotoBoyCheck.checked : true;
        const forGirl = defaultPhotoGirlCheck ? defaultPhotoGirlCheck.checked : true;
        if (!forBoy && !forGirl) {
          showToast('Marque Menino e/ou Menina para a foto padrão.', 'error');
          defaultPhotoFileInput.value = '';
          return;
        }

        try {
          const uploaded = await service.uploadPhotoFile(file, 'padrao');
          const label = (defaultPhotoLabelInput ? defaultPhotoLabelInput.value : '').trim() || 'Avatar QG';
          await service.addDefaultPhoto({
            url: uploaded.url,
            label: label,
            forBoy: forBoy,
            forGirl: forGirl,
            simulated: uploaded.simulated,
          });
          if (defaultPhotoLabelInput) defaultPhotoLabelInput.value = '';
          defaultPhotoFileInput.value = '';
          showToast('Foto adicionada à galeria padrão!', 'success');
        } catch (err) {
          showToast(err.message || 'Não foi possível enviar a foto.', 'error');
          defaultPhotoFileInput.value = '';
        }
      });
    }

    function renderPapaiApprovals(users, papaiUser) {
      const pending = (users || []).filter(function (u) { return u.approvalStatus === 'pending'; });
      if (navPendingCountEl) navPendingCountEl.textContent = String(pending.length);
      if (!approvalsListEl) return;

      if (pending.length === 0) {
        approvalsListEl.innerHTML =
          '<p style="margin:0;font-size:14px;color:var(--text-muted);">Nenhum convite aguardando aprovação.</p>';
        return;
      }

      approvalsListEl.innerHTML = '';
      pending.forEach(function (u) {
        const row = document.createElement('div');
        row.className = 'invite-row';

        const title = document.createElement('strong');
        title.textContent = u.displayName + ' (@' + u.username + ')';

        const sub = document.createElement('span');
        sub.style.fontSize = '13px';
        sub.style.color = 'var(--text-muted)';
        sub.textContent =
          u.sex +
          (u.signupOrigin === 'brawl_stars'
            ? ' · ⭐ Brawl Stars (convidado por ' +
              (u.brawlInviterName || formatChildLabel(u.invitedBy)) +
              ')'
            : ' · Convidado por ' + formatChildLabel(u.invitedBy));

        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.gap = '8px';

        const approveBtn = document.createElement('button');
        approveBtn.type = 'button';
        approveBtn.className = 'btn btn--success btn--sm tactile';
        approveBtn.textContent = 'Aprovar';
        approveBtn.addEventListener('click', async function () {
          await service.approvePendingUser(u.id, papaiUser);
          showToast(u.displayName + ' aprovado(a) no QG!', 'success');
        });

        const rejectBtn = document.createElement('button');
        rejectBtn.type = 'button';
        rejectBtn.className = 'btn btn--danger-outline btn--sm tactile';
        rejectBtn.textContent = 'Recusar';
        rejectBtn.addEventListener('click', async function () {
          await service.rejectPendingUser(u.id, papaiUser);
          showToast('Cadastro recusado.', 'success');
        });

        actions.appendChild(approveBtn);
        actions.appendChild(rejectBtn);

        row.appendChild(title);
        row.appendChild(sub);
        row.appendChild(actions);
        approvalsListEl.appendChild(row);
      });
    }

    function partitionUsersForList(users) {
      const coreOrder = { papai: 1, miguel: 2, sophia: 3 };
      const baseUsers = [];
      const additionalUsers = [];

      (users || []).forEach(function (u) {
        if (coreOrder[u.profileKind]) {
          baseUsers.push(u);
        } else {
          additionalUsers.push(u);
        }
      });

      baseUsers.sort(function (a, b) {
        return (coreOrder[a.profileKind] || 99) - (coreOrder[b.profileKind] || 99);
      });

      return { baseUsers: baseUsers, additionalUsers: additionalUsers };
    }

    function renderUsersList() {
      if (!usersListEl) return;
      const parts = partitionUsersForList(currentUsers);
      const visibleExtras = parts.additionalUsers.slice(0, extraVisibleCount);
      const visibleUsers = parts.baseUsers.concat(visibleExtras);

      if (btnLoadMoreUsers) {
        const remaining = parts.additionalUsers.length - visibleExtras.length;
        btnLoadMoreUsers.hidden = remaining <= 0;
        btnLoadMoreUsers.textContent = 'Carregar mais';
      }

      usersListEl.innerHTML = '';

      visibleUsers.forEach(function (user) {
        const row = document.createElement('article');
        row.className = 'user-row';

        const head = document.createElement('div');
        head.className = 'user-row__head';

        const identity = document.createElement('div');
        identity.className = 'user-row__identity';

        const badge = document.createElement('div');
        badge.className = 'user-avatar-badge';
        renderAvatarContent(badge, user, service);

        const info = document.createElement('div');
        const nameH4 = document.createElement('h4');
        nameH4.className = 'user-row__name';
        nameH4.textContent = user.displayName + (user.approvalStatus === 'pending' ? ' (Pendente)' : '');

        const isPassVisible = revealedPasswords.has(user.id);
        const metaP = document.createElement('p');
        metaP.className = 'user-row__meta';
        metaP.textContent =
          '@' +
          user.username +
          ' · ' +
          user.sex +
          ' · Senha: ' +
          (isPassVisible ? user.password : '•••') +
          (user.brawlPassword ? ' · ⭐ ' + (isPassVisible ? user.brawlPassword : '••••') : '');

        const badgesWrap = document.createElement('div');
        const rankSpan = document.createElement('span');
        rankSpan.className = 'rank-tag ' + getRankClass(user.rank);
        rankSpan.style.marginTop = '4px';
        rankSpan.textContent = '★ ' + user.rank;
        badgesWrap.appendChild(rankSpan);

        if (user.isResponsible && user.responsibleFor) {
          const respSpan = document.createElement('span');
          respSpan.className = 'responsible-tag';
          respSpan.textContent = 'Responsável por ' + formatChildLabel(user.responsibleFor);
          badgesWrap.appendChild(respSpan);
        }

        info.appendChild(nameH4);
        info.appendChild(metaP);
        info.appendChild(badgesWrap);

        identity.appendChild(badge);
        identity.appendChild(info);

        const togglePassBtn = document.createElement('button');
        togglePassBtn.type = 'button';
        togglePassBtn.className = 'btn btn--secondary btn--sm tactile';
        togglePassBtn.textContent = isPassVisible ? 'Ocultar' : 'Ver senha';
        togglePassBtn.addEventListener('click', function () {
          if (revealedPasswords.has(user.id)) revealedPasswords.delete(user.id);
          else revealedPasswords.add(user.id);
          const nowVis = revealedPasswords.has(user.id);
          metaP.textContent =
            '@' +
            user.username +
            ' · ' +
            user.sex +
            ' · Senha: ' +
            (nowVis ? user.password : '•••') +
            (user.brawlPassword ? ' · ⭐ ' + (nowVis ? user.brawlPassword : '••••') : '');
          togglePassBtn.textContent = nowVis ? 'Ocultar' : 'Ver senha';
        });

        head.appendChild(identity);
        head.appendChild(togglePassBtn);

        const actions = document.createElement('div');
        actions.className = 'user-row__actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn btn--secondary btn--sm tactile';
        editBtn.textContent = 'Editar';
        editBtn.addEventListener('click', function () {
          openEditUserMode(user);
        });

        actions.appendChild(editBtn);

        if (user.profileKind !== 'papai') {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'btn btn--danger-outline btn--sm tactile';
          delBtn.textContent = pendingDeleteUserId === user.id ? 'Confirmar exclusão?' : 'Excluir';
          delBtn.addEventListener('click', async function () {
            if (pendingDeleteUserId !== user.id) {
              pendingDeleteUserId = user.id;
              delBtn.textContent = 'Confirmar exclusão?';
              return;
            }
            pendingDeleteUserId = null;
            await service.deleteUser(user.id);
            if (userIdInput && userIdInput.value === user.id) resetUserForm();
            showToast('Usuário removido do QG.', 'success');
          });
          actions.appendChild(delBtn);
        }

        row.appendChild(head);
        row.appendChild(actions);
        usersListEl.appendChild(row);
      });
    }

    if (btnLoadMoreUsers) {
      btnLoadMoreUsers.addEventListener('click', function () {
        extraVisibleCount += LOAD_MORE_BATCH;
        renderUsersList();
      });
    }

    // Usuários, Patentes, Responsáveis e Permissões
    service.subscribeToUsers(function (users) {
      currentUsers = users || [];
      const papaiUser = currentUsers.find(function (u) { return u.profileKind === 'papai'; });
      renderHeroAndStatus(papaiUser, currentConfig);
      renderPapaiApprovals(currentUsers, papaiUser);

      if (papaiUser && papaiBrawlPassInput && document.activeElement !== papaiBrawlPassInput) {
        papaiBrawlPassInput.value = papaiUser.brawlPassword || '2026';
      }

      const approvedUsers = currentUsers.filter(function (u) { return u.approvalStatus !== 'pending'; });
      if (usersCountEl) {
        usersCountEl.textContent =
          approvedUsers.length +
          (approvedUsers.length === 1 ? ' integrante aprovado no QG' : ' integrantes aprovados no QG');
      }

      renderUsersList();
      papaiEditProfileController.refresh();
    });

    if (userForm) {
      userForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const editingId = (userIdInput ? userIdInput.value : '').trim();
        const username = (usernameInput ? usernameInput.value : '').trim();
        const displayName = (displayNameInput ? displayNameInput.value : '').trim() || username;
        const sex = sexSelect ? sexSelect.value : 'Masculino';
        const rank = rankSelect ? rankSelect.value : 'Recruta';
        const password = (passwordInput ? passwordInput.value : '').trim();

        const nextPerms =
          selectedKind === 'papai'
            ? service.getDefaultPermissionsForRank('General')
            : Object.assign({}, formPermissions, {
                meet: true,
                adminMaster: false,
              });

        const isResponsible = selectedKind !== 'papai' && Boolean(nextPerms.approvePending);
        const responsibleFor = isResponsible && responsibleForSelect ? responsibleForSelect.value : '';

        if (!username || !password) {
          showToast('Preencha o nome de usuário e a senha.', 'error');
          return;
        }

        if (editingId) {
          await service.updateUser(editingId, {
            username: username,
            displayName: displayName,
            sex: sex,
            rank: rank,
            password: password,
            isResponsible: isResponsible,
            responsibleFor: responsibleFor,
            permissions: nextPerms,
          });
          showToast('Perfil e permissões de ' + displayName + ' atualizados!', 'success');
          resetUserForm();
          return;
        }

        if (selectedKind === 'miguel' || selectedKind === 'sophia') {
          const existingChild = await service.getUserByProfileKind(selectedKind);
          if (existingChild) {
            await service.updateUser(existingChild.id, {
              username: username,
              displayName: displayName,
              sex: sex,
              rank: rank,
              password: password,
              isResponsible: isResponsible,
              responsibleFor: responsibleFor,
              permissions: nextPerms,
            });
            showToast('Perfil e permissões de ' + displayName + ' atualizados!', 'success');
            resetUserForm();
            return;
          }
        }

        await service.addUser({
          profileKind: selectedKind,
          username: username,
          displayName: displayName,
          sex: sex,
          rank: rank,
          password: password,
          isResponsible: isResponsible,
          responsibleFor: responsibleFor,
          approvalStatus: 'approved',
          avatarUrl: '',
          permissions: nextPerms,
        });
        showToast(displayName + ' (' + rank + ') cadastrado(a) no QG!', 'success');
        resetUserForm();
      });
    }
  }

  // -------------------------------------------------------------------------
  // 3B. Lógica de Miguel e Sophia (Tenente / Capitão + Convites + Brawl Stars)
  // -------------------------------------------------------------------------
  function initChildProfileLogic(service, profileKind, renderHeroAndStatus) {
    const unregisteredNotice = document.getElementById('child-unregistered-notice');
    const contentWrap = document.getElementById('child-profile-content');
    const missionEl = document.getElementById('child-daily-mission');
    const callPapaiBtn = document.getElementById('btn-call-papai');
    const chatLink = document.getElementById('child-chat-link');
    const jogosLink = document.getElementById('child-jogos-link');

    const childBrawlPassCard = document.getElementById('child-brawl-pass-card');
    const childBrawlPassForm = document.getElementById('child-brawl-pass-form');
    const childBrawlPassInput = document.getElementById('child-brawl-pass-input');

    const childInviteCard = document.getElementById('child-invite-card');
    const childInviteForm = document.getElementById('child-create-invite-form');
    const childInviteHintInput = document.getElementById('child-invite-guest-hint');
    const childLatestInviteBox = document.getElementById('child-latest-invite-box');
    const childLatestInviteCode = document.getElementById('child-latest-invite-code');
    const childLinkTestInvite = document.getElementById('child-link-test-invite');
    const childInvitesList = document.getElementById('child-invites-list');

    let currentConfig = null;
    let currentUser = null;
    let defaultGallery = [];
    let currentChatRooms = [];
    let currentInvites = [];

    const childEditProfileController = bindProfileEditLayer(
      service,
      {
        toggleBtn: document.getElementById('btn-toggle-edit-profile'),
        closeBtn: document.getElementById('btn-close-edit-profile'),
        layerEl: document.getElementById('profile-edit-layer'),
        displayNameForm: document.getElementById('child-displayname-form'),
        displayNameInput: document.getElementById('child-displayname-input'),
        defaultGalleryGrid: document.getElementById('child-default-gallery-grid'),
        privateFileInput: document.getElementById('child-private-photo-file'),
        privateGalleryGrid: document.getElementById('child-private-gallery-grid'),
      },
      function () { return currentUser; },
      function () { return defaultGallery; }
    );

    const childChatRoomsController = bindChatRoomsSection(service, {
      cardEl: document.getElementById('child-chat-rooms-card'),
      activeContainer: document.getElementById('child-active-chat-rooms'),
      fixedContainer: document.getElementById('child-fixed-chat-rooms'),
      previewEl: document.getElementById('child-chat-room-preview'),
    });

    function renderChildInvites() {
      if (!childInvitesList || !currentUser) return;
      const mine = (currentInvites || [])
        .filter(function (inv) { return inv.createdByKind === profileKind; })
        .slice()
        .reverse();

      if (mine.length === 0) {
        childInvitesList.innerHTML =
          '<p style="margin:0;font-size:13px;color:var(--text-muted);">Nenhum convite gerado ainda.</p>';
        return;
      }

      childInvitesList.innerHTML = mine
        .map(function (inv) {
          const st = formatInviteStatus(inv.status);
          return (
            '<div class="invite-row">' +
            '  <div class="invite-row__head">' +
            '    <strong style="font-family:var(--font-mono);">' +
            escapeHtml(inv.code) +
            '</strong>' +
            '    <span class="invite-status-text ' +
            st.cls +
            '">' +
            escapeHtml(st.text) +
            '</span>' +
            '  </div>' +
            '  <span style="font-size:13px;color:var(--text-secondary);">' +
            (inv.registeredDisplayName
              ? 'Convidado: ' + escapeHtml(inv.registeredDisplayName)
              : inv.guestHintName
              ? 'Para: ' + escapeHtml(inv.guestHintName)
              : 'Convite aberto') +
            '</span>' +
            '</div>'
          );
        })
        .join('');
    }

    service.subscribeToConfig(function (config) {
      currentConfig = config;
      if (missionEl) missionEl.textContent = config.dailyMission || 'Divirta-se com segurança no QG!';
      renderHeroAndStatus(currentUser, config);
    });

    service.subscribeToDefaultGallery(function (photos) {
      defaultGallery = photos || [];
      childEditProfileController.refresh();
    });

    service.subscribeToChatRooms(function (rooms) {
      currentChatRooms = rooms || [];
      childChatRoomsController.render(currentChatRooms, currentUser);
    });

    service.subscribeToInvites(function (invites) {
      currentInvites = invites || [];
      renderChildInvites();
    });

    service.subscribeToUsers(function (users) {
      currentUser = (users || []).find(function (u) {
        return u.profileKind === profileKind;
      }) || null;

      if (!currentUser) {
        if (unregisteredNotice) unregisteredNotice.hidden = false;
        if (contentWrap) contentWrap.hidden = true;
        return;
      }

      if (unregisteredNotice) unregisteredNotice.hidden = true;
      if (contentWrap) contentWrap.hidden = false;

      const perms = currentUser.permissions || {};

      if (chatLink) {
        chatLink.hidden = perms.chat === false;
        chatLink.href =
          'https://chat.qgdopapai.com.br?uid=' +
          encodeURIComponent(currentUser.id) +
          '&rank=' +
          encodeURIComponent(currentUser.rank);
      }
      if (jogosLink) {
        jogosLink.hidden = perms.jogos === false;
        jogosLink.href =
          'https://jogos.qgdopapai.com.br?uid=' +
          encodeURIComponent(currentUser.id) +
          '&rank=' +
          encodeURIComponent(currentUser.rank);
      }
      if (childInviteCard) {
        childInviteCard.hidden = perms.inviteUsers === false;
      }
      if (childBrawlPassCard) {
        const allowBrawl = Boolean(perms.configBrawlPassword);
        childBrawlPassCard.hidden = !allowBrawl;
        if (allowBrawl && childBrawlPassInput && document.activeElement !== childBrawlPassInput) {
          childBrawlPassInput.value = currentUser.brawlPassword || '';
        }
      }

      renderHeroAndStatus(currentUser, currentConfig);
      childEditProfileController.refresh();
      childChatRoomsController.render(currentChatRooms, currentUser);
      renderChildInvites();
    });

    if (childBrawlPassInput) {
      childBrawlPassInput.addEventListener('input', function () {
        childBrawlPassInput.value = childBrawlPassInput.value
          .replace(/[^a-zA-Z0-9]/g, '')
          .toUpperCase()
          .slice(0, 4);
      });
    }

    if (childBrawlPassForm) {
      childBrawlPassForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!currentUser) return;
        const code = String(childBrawlPassInput ? childBrawlPassInput.value : '')
          .trim()
          .toUpperCase();
        if (!/^[A-Z0-9]{4}$/.test(code)) {
          showToast('Use exatamente 4 letras ou números na senha Brawl Stars.', 'error');
          return;
        }
        await service.updateUser(currentUser.id, { brawlPassword: code });
        showToast('Senha Brawl Stars (' + code + ') salva!', 'success');
      });
    }

    if (childInviteForm) {
      childInviteForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!currentUser) return;
        const invite = await service.createInvite({
          createdByKind: profileKind,
          createdByName: currentUser.displayName,
          guestHintName: childInviteHintInput ? childInviteHintInput.value : '',
        });
        if (childInviteHintInput) childInviteHintInput.value = '';
        if (childLatestInviteBox && childLatestInviteCode && childLinkTestInvite) {
          childLatestInviteCode.textContent = invite.code;
          childLinkTestInvite.href = 'index.html?convite=' + encodeURIComponent(invite.code);
          childLatestInviteBox.hidden = false;
        }
        showToast('Convite ' + invite.code + ' gerado!', 'success');
      });
    }

    if (callPapaiBtn) {
      callPapaiBtn.addEventListener('click', async function () {
        if (!currentUser) return;
        await service.addAlert(
          currentUser.displayName + ' (' + currentUser.rank + ')',
          'Chamou o Papai no QG agora!',
          'call'
        );
        showToast('Chamado enviado para o Papai!', 'success');
      });
    }
  }

  // =========================================================================
  // 4. Controlador da Página de Validação por Área / Módulo (validacao.html)
  // =========================================================================
  function initValidationPage(service) {
    const accordionContainer = document.getElementById('qa-accordion-container');
    const countOkEl = document.getElementById('qa-count-ok');
    const countErrEl = document.getElementById('qa-count-err');
    const countPendingEl = document.getElementById('qa-count-pending');
    const previewEl = document.getElementById('qa-log-preview');
    const copyBtn = document.getElementById('qa-copy-log-btn');
    const resetBtn = document.getElementById('qa-reset-btn');

    let itemsCache = [];
    const openLayers = new Set(['modulo_1', 'modulo_2']);
    let confirmResetArmed = false;

    function buildErrorPrompt(items) {
      const broken = (items || []).filter(function (i) { return i.status === 'error'; });
      if (broken.length === 0) return '';
      const lines = [
        'LOG DE CORREÇÕES — QG DO PAPAI (versao_v1.2)',
        'Por favor, corrija os itens marcados com problema na validação:',
        '',
      ];
      broken.forEach(function (item, idx) {
        const note = (item.note || '').trim() || 'Sem observação adicional.';
        const modLabel =
          item.moduleGroup === 'modulo_1'
            ? 'Módulo 1.0'
            : 'Módulo 2.0 · ' + (item.subversion || '2.0');
        lines.push(idx + 1 + '. [' + modLabel + '] ' + item.title);
        lines.push('   - Erro: ' + note);
      });
      return lines.join('\n');
    }

    function updateSummaryAndPreview(items) {
      const okCount = items.filter(function (i) { return i.status === 'ok'; }).length;
      const errCount = items.filter(function (i) { return i.status === 'error'; }).length;
      const pendingCount = items.length - okCount - errCount;

      if (countOkEl) countOkEl.textContent = String(okCount);
      if (countErrEl) countErrEl.textContent = String(errCount);
      if (countPendingEl) countPendingEl.textContent = String(pendingCount);
      if (previewEl) previewEl.value = buildErrorPrompt(items);
    }

    function renderAccordions(items) {
      itemsCache = items || [];
      updateSummaryAndPreview(itemsCache);
      if (!accordionContainer) return;

      const moduleMeta = {
        modulo_1: {
          title: 'Módulo 1.0 — Layout, Design & Identidade Visual',
          subtitle: 'Logotipos oficiais, Google Meet, atalhos, rodapés e Mobile-First',
          note: '',
        },
        modulo_2: {
          title: 'Módulo 2.0 — Usuários, Patentes & Permissões (2.4)',
          subtitle: 'Meet direto no Lobby/Admin, Editar Perfil organizado, Salas de Chat Ativas + 3 salas fixas, Brawl Stars e permissões',
          note: 'Atualização 2.4 (sobre 2.0 + 2.1 + 2.2 + 2.3): controle direto do Meet no Lobby/Admin do Papai (link, ligado verde/desligado cinza e entrar), Meet oculto nos usuários quando desligado, card limpo com Editar Perfil/Foto em camada organizada e Salas de Chat Ativas + 3 salas fixas (Família, Miguel/Papai, Sophia/Papai).',
        },
      };

      const order = ['modulo_1', 'modulo_2'];
      const grouped = new Map();
      order.forEach(function (m) { grouped.set(m, []); });
      itemsCache.forEach(function (item) {
        const mg = item.moduleGroup === 'modulo_1' ? 'modulo_1' : 'modulo_2';
        grouped.get(mg).push(item);
      });

      accordionContainer.innerHTML = '';

      order.forEach(function (modKey) {
        const groupItems = grouped.get(modKey) || [];
        const okInGroup = groupItems.filter(function (i) { return i.status === 'ok'; }).length;
        const allOk = groupItems.length > 0 && okInGroup === groupItems.length;
        const isOpen = openLayers.has(modKey);

        const layer = document.createElement('article');
        layer.className =
          'qa-version-layer' +
          (isOpen ? ' is-open' : '') +
          (allOk ? ' is-all-ok' : '');

        const headerBtn = document.createElement('button');
        headerBtn.type = 'button';
        headerBtn.className = 'qa-version-header tactile';
        headerBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');

        const left = document.createElement('div');
        const h2 = document.createElement('h2');
        h2.className = 'qa-version-header__title';
        h2.textContent = moduleMeta[modKey].title;

        const sub = document.createElement('p');
        sub.className = 'qa-version-header__sub';
        sub.textContent = allOk
          ? 'Tudo funcionando neste módulo!'
          : moduleMeta[modKey].subtitle;

        left.appendChild(h2);
        left.appendChild(sub);

        const right = document.createElement('div');
        right.className = 'qa-version-header__right';

        const countSpan = document.createElement('span');
        countSpan.className = 'qa-version-count';
        countSpan.textContent = okInGroup + '/' + groupItems.length;

        right.appendChild(countSpan);
        right.insertAdjacentHTML(
          'beforeend',
          '<svg class="qa-chevron" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
        );

        headerBtn.appendChild(left);
        headerBtn.appendChild(right);
        headerBtn.addEventListener('click', function () {
          if (openLayers.has(modKey)) openLayers.delete(modKey);
          else openLayers.add(modKey);
          layer.classList.toggle('is-open', openLayers.has(modKey));
          headerBtn.setAttribute('aria-expanded', openLayers.has(modKey) ? 'true' : 'false');
        });

        const body = document.createElement('div');
        body.className = 'qa-version-body';

        if (moduleMeta[modKey].note) {
          const noteBox = document.createElement('p');
          noteBox.className = 'qa-subversion-note';
          noteBox.textContent = moduleMeta[modKey].note;
          body.appendChild(noteBox);
        }

        const listDiv = document.createElement('div');
        listDiv.className = 'qa-list';

        groupItems.forEach(function (item) {
          const isOk = item.status === 'ok';
          const isErr = item.status === 'error';

          const card = document.createElement('div');
          card.className =
            'qa-item' + (isOk ? ' qa-item--ok' : isErr ? ' qa-item--error' : '');

          const titleH3 = document.createElement('h3');
          titleH3.className = 'qa-item__title';
          titleH3.textContent = item.title;

          const descP = document.createElement('p');
          descP.className = 'qa-item__desc';
          descP.textContent = item.description;

          const controls = document.createElement('div');
          controls.className = 'qa-controls';

          const okLabel = document.createElement('label');
          okLabel.className = 'qa-status-label qa-status-label--ok tactile' + (isOk ? ' is-active' : '');
          const okCheck = document.createElement('input');
          okCheck.type = 'checkbox';
          okCheck.checked = isOk;
          const okText = document.createElement('span');
          okText.textContent = 'Funcionando';
          okLabel.appendChild(okCheck);
          okLabel.appendChild(okText);

          const errLabel = document.createElement('label');
          errLabel.className = 'qa-status-label qa-status-label--error tactile' + (isErr ? ' is-active' : '');
          const errCheck = document.createElement('input');
          errCheck.type = 'checkbox';
          errCheck.checked = isErr;
          const errText = document.createElement('span');
          errText.textContent = 'Com Problema';
          errLabel.appendChild(errCheck);
          errLabel.appendChild(errText);

          const noteInput = document.createElement('input');
          noteInput.type = 'text';
          noteInput.className = 'qa-note-input';
          noteInput.value = item.note || '';
          noteInput.placeholder = 'Observação simples caso algo falhe...';
          noteInput.setAttribute('aria-label', 'Observação para ' + item.title);

          okCheck.addEventListener('change', async function () {
            const nextStatus = okCheck.checked ? 'ok' : 'pending';
            await service.saveValidationItem(item.id, nextStatus, noteInput.value);
            renderAccordions(await service.getValidationLogs());
          });

          errCheck.addEventListener('change', async function () {
            const nextStatus = errCheck.checked ? 'error' : 'pending';
            await service.saveValidationItem(item.id, nextStatus, noteInput.value);
            renderAccordions(await service.getValidationLogs());
          });

          noteInput.addEventListener('input', async function () {
            const target = itemsCache.find(function (i) { return i.id === item.id; });
            const st = target ? target.status : 'pending';
            if (target) target.note = noteInput.value;
            await service.saveValidationItem(item.id, st, noteInput.value);
            updateSummaryAndPreview(itemsCache);
          });

          controls.appendChild(okLabel);
          controls.appendChild(errLabel);
          card.appendChild(titleH3);
          card.appendChild(descP);
          card.appendChild(controls);
          card.appendChild(noteInput);
          listDiv.appendChild(card);
        });

        body.appendChild(listDiv);
        layer.appendChild(headerBtn);
        layer.appendChild(body);
        accordionContainer.appendChild(layer);
      });
    }

    async function copyText(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch (err) {
          // Segue para fallback
        }
      }
      if (previewEl) {
        previewEl.focus();
        previewEl.select();
        try {
          return document.execCommand('copy');
        } catch (err) {
          return false;
        }
      }
      return false;
    }

    if (copyBtn) {
      copyBtn.addEventListener('click', async function () {
        const logs = await service.getValidationLogs();
        const compiled = buildErrorPrompt(logs);
        if (!compiled) {
          showToast('Nenhum item marcado com problema! Tudo certo na versao_v1.2.', 'success');
          return;
        }
        if (previewEl) previewEl.value = compiled;
        const ok = await copyText(compiled);
        showToast(
          ok
            ? 'Log de correções copiado para a área de transferência!'
            : 'Log gerado acima — selecione e copie manualmente.',
          ok ? 'success' : 'error'
        );
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', async function () {
        if (!confirmResetArmed) {
          confirmResetArmed = true;
          resetBtn.textContent = 'Confirmar limpeza?';
          setTimeout(function () {
            confirmResetArmed = false;
            resetBtn.textContent = 'Limpar marcações';
          }, 4000);
          return;
        }
        confirmResetArmed = false;
        resetBtn.textContent = 'Limpar marcações';
        renderAccordions(await service.resetValidationLogs());
        showToast('Checklist reiniciado.', 'success');
      });
    }

    service.getValidationLogs().then(renderAccordions);
  }

  // =========================================================================
  // Inicialização Geral
  // =========================================================================
  document.addEventListener('DOMContentLoaded', function () {
    const service = global.QGDataService;
    if (!service) return;

    const page = document.body.getAttribute('data-page');
    if (page === 'home') initHomePage(service);
    else if (page === 'lobby') initLobbyPage(service);
    else if (page === 'profile') initProfilePage(service);
    else if (page === 'validation') initValidationPage(service);
  });
})(window);
