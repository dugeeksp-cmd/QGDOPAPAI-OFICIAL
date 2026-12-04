/**
 * QG do Papai — Controladores de Interface do Hub Central (versao_v2.1 · Vanilla JS)
 *
 * Toda persistência do Hub passa por window.QGDataService (core/js/firebase-service.js),
 * enquanto o módulo de chat isolado usa ./modulos/chat/ e window.QGChatRepository.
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
    if (
      (/^\.\//.test(str) && str.indexOf('..') === -1) ||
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

  function getRankClass(rank) {
    const map = {
      General: 'rank-tag--general',
      Coronel: 'rank-tag--tenente',
      Tenente: 'rank-tag--tenente',
      'Capitão': 'rank-tag--capitao',
      Soldado: 'rank-tag--soldado',
      Recruta: 'rank-tag--recruta',
    };
    return map[rank] || 'rank-tag--capitao';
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

  function syncChatSessionContract(user) {
    const permsApi = global.QGChatPermissions;
    if (!permsApi || typeof permsApi.saveContract !== 'function') return null;
    if (!user || user.approvalStatus !== 'approved') {
      return permsApi.saveContract(null);
    }
    const perms = user.permissions || {};
    const isAdmin = Boolean(perms.adminMaster) || user.profileKind === 'papai' || user.rank === 'General';
    return permsApi.saveContract({
      id: user.id,
      nome: user.displayName || user.username,
      sexo: user.sex,
      avatarUrl: user.avatarUrl || '',
      profileKind: user.profileKind || '',
      podeAcessarChat: isAdmin || perms.chat !== false,
      podeCriarSalaChat: isAdmin || Boolean(perms.createRooms),
      podeAprovarEntrada: isAdmin || Boolean(perms.moderateChat),
      isAdminChat: isAdmin,
    });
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
  // Helper Global: Botão Compacto Expansível do Google Meet (Papai / Admin)
  // =========================================================================
  function bindDirectMeetAdminBlock(service, els) {
    if (!els || (!els.blockEl && !els.compactBtn)) return { sync: function () {}, setOpen: function () {} };

    function setDrawerOpen(open) {
      if (els.drawerEl) {
        els.drawerEl.hidden = !open;
      }
      if (els.compactBtn) {
        els.compactBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      if (open && els.drawerEl) {
        els.drawerEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    function sync(config) {
      const isOn = Boolean(config && config.meetActive);
      const rawUrl = config && config.meetUrl ? String(config.meetUrl).trim() : '';
      const safeUrl = sanitizeSafeUrl(rawUrl);

      if (els.blockEl) {
        els.blockEl.classList.toggle('is-off', !isOn);
      }

      if (els.compactBtn) {
        els.compactBtn.classList.toggle('is-on', isOn);
        els.compactBtn.classList.toggle('is-off', !isOn);
      }

      if (els.compactStatusEl) {
        els.compactStatusEl.textContent = isOn ? 'Ligado · Configurar' : 'Desligado · Configurar';
      }

      if (els.toggleBtn) {
        els.toggleBtn.classList.toggle('is-on', isOn);
        els.toggleBtn.classList.toggle('is-off', !isOn);
        els.toggleBtn.textContent = isOn ? 'Ligado' : 'Desligado';
        els.toggleBtn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
      }

      if (els.subtitleEl) {
        els.subtitleEl.textContent = isOn
          ? 'Ligado · Visível para os usuários entrarem agora'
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

    if (els.compactBtn) {
      els.compactBtn.addEventListener('click', function () {
        const isCurrentlyClosed = els.drawerEl ? els.drawerEl.hidden : true;
        setDrawerOpen(isCurrentlyClosed);
      });
    }

    if (els.closeBtn) {
      els.closeBtn.addEventListener('click', function () {
        setDrawerOpen(false);
      });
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
        setDrawerOpen(false);
        showToast('Link do Google Meet salvo e aplicado!', 'success');
      });
    }

    return { sync: sync, setOpen: setDrawerOpen };
  }

  // =========================================================================
  // Helper Global: Módulos do QG (Liberados ou Modo Desenvolvedor) + Aviso Amigável
  // =========================================================================
  function renderDevModulesSection(service, config, sectionEl, bannerEl, gridEl, shouldDisplay, userObj, infoEls) {
    if (!sectionEl || !gridEl) return;
    if (!shouldDisplay) {
      sectionEl.hidden = true;
      if (infoEls && infoEls.cardEl) infoEls.cardEl.hidden = true;
      return;
    }

    const devOn = Boolean(config && config.developerMode);
    const official = (config && config.officialModules) || {};
    const stages = (config && config.moduleStages) || {};
    const catalog = Array.isArray(service.devModulesCatalog) ? service.devModulesCatalog : [];
    const userPerms = (userObj && userObj.permissions) || {};
    const isAdminMaster = Boolean(userObj && (userObj.rank === 'General' || userObj.profileKind === 'papai'));

    const visibleModules = catalog.filter(function (mod) {
      if (!(devOn || Boolean(official[mod.key]))) return false;
      if (mod.key === 'jogos' && !isAdminMaster && userObj && userPerms.jogos === false) {
        return false;
      }
      return true;
    });

    if (visibleModules.length === 0) {
      sectionEl.hidden = true;
      if (infoEls && infoEls.cardEl) infoEls.cardEl.hidden = true;
      return;
    }

    sectionEl.hidden = false;
    if (bannerEl) bannerEl.hidden = !devOn;

    if (infoEls && infoEls.closeBtn && infoEls.cardEl && infoEls.cardEl.dataset.boundClose !== '1') {
      infoEls.cardEl.dataset.boundClose = '1';
      infoEls.closeBtn.addEventListener('click', function () {
        infoEls.cardEl.hidden = true;
        gridEl.querySelectorAll('.admin-module-btn').forEach(function (b) {
          b.classList.remove('is-selected');
        });
      });
    }

    gridEl.innerHTML = '';
    visibleModules.forEach(function (mod) {
      const stageLabel = stages[mod.key] || mod.defaultStage || 'Em desenvolvimento';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'admin-module-btn tactile';
      btn.dataset.moduleKey = mod.key;
      btn.innerHTML =
        '<span class="admin-module-btn__icon" aria-hidden="true">' +
        escapeHtml(mod.icon) +
        '</span>' +
        '<span class="admin-module-btn__title">' +
        escapeHtml(mod.label) +
        '</span>' +
        '<span class="admin-module-btn__sub">' +
        escapeHtml(devOn && !official[mod.key] ? 'Em teste · ' + stageLabel : mod.sub) +
        '</span>';
      btn.addEventListener('click', function () {
        gridEl.querySelectorAll('.admin-module-btn').forEach(function (b) {
          b.classList.toggle('is-selected', b.dataset.moduleKey === mod.key);
        });
        if (infoEls && infoEls.cardEl) {
          if (infoEls.iconEl) infoEls.iconEl.textContent = mod.icon;
          if (infoEls.titleEl) infoEls.titleEl.textContent = mod.label;
          if (infoEls.tagEl) {
            infoEls.tagEl.textContent =
              devOn && !official[mod.key]
                ? 'Em teste · Modo Desenvolvedor (' + stageLabel + ')'
                : 'Em breve no QG · ' + stageLabel;
          }
          if (infoEls.textEl) {
            infoEls.textEl.textContent =
              mod.userDesc ||
              'Em breve no QG! O módulo ' + mod.label + ' está sendo preparado para a família.';
          }
          infoEls.cardEl.hidden = false;
          infoEls.cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          return;
        }
        showToast(
          mod.userDesc || 'Em breve! O módulo ' + mod.label + ' estará disponível aqui no QG.',
          'success'
        );
      });
      gridEl.appendChild(btn);
    });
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
      const list = (Array.isArray(user.personalPhotos) ? user.personalPhotos : []).filter(function (p) {
        const hidden = Array.isArray(p.hiddenForUserIds) ? p.hiddenForUserIds : [];
        return hidden.indexOf(user.id) === -1;
      });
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
  // Helper Global: Galeria em 3 Blocos (Fotos de Perfil, Mídia por Chat, Outros)
  // =========================================================================
  function bindGalleryLayer(service, els, getUser) {
    if (!els || !els.layerEl) return { refresh: function () {}, setOpen: function () {} };
    let activeChatTab = '';

    function setOpen(open) {
      els.layerEl.hidden = !open;
      if (els.toggleBtn) {
        els.toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      if (open) {
        refresh();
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

    function renderMediaTile(item) {
      const tile = document.createElement('div');
      tile.className = 'photo-tile';

      const safeSrc = sanitizeSafeUrl(service.resolvePhotoDisplaySrc(item.url));
      if (item.type === 'video') {
        const video = document.createElement('video');
        video.className = 'photo-tile__video';
        video.controls = true;
        video.playsInline = true;
        if (safeSrc) video.src = safeSrc;
        tile.appendChild(video);
      } else {
        const img = document.createElement('img');
        img.className = 'photo-tile__thumb';
        img.src = safeSrc;
        img.alt = item.label || 'Mídia da galeria';
        img.referrerPolicy = 'no-referrer';
        tile.appendChild(img);
      }

      const meta = document.createElement('div');
      meta.className = 'photo-tile__meta';
      const lbl = document.createElement('span');
      lbl.textContent = item.roomTitle
        ? item.roomTitle + (item.label ? ' · ' + item.label : '')
        : item.label || 'Mídia';
      meta.appendChild(lbl);
      tile.appendChild(meta);
      return tile;
    }

    function renderTileList(gridEl, items, emptyText) {
      if (!gridEl) return;
      gridEl.innerHTML = '';
      if (!items || items.length === 0) {
        gridEl.innerHTML =
          '<p style="grid-column:1/-1;margin:6px 0 0;font-size:13px;color:var(--text-muted);">' +
          escapeHtml(emptyText) +
          '</p>';
        return;
      }
      items.forEach(function (item) {
        gridEl.appendChild(renderMediaTile(item));
      });
    }

    async function refresh() {
      const user = typeof getUser === 'function' ? getUser() : null;
      if (!user) return;
      const data = await service.getUserGalleryData(user);

      renderTileList(
        els.profileGrid,
        data.profilePhotos || [],
        'Nenhuma foto de perfil enviada ainda.'
      );

      const chatTabLabels = {
        sala_familia: 'Chat Família',
        sala_miguel: 'Chat Papai & Miguel',
        sala_sophia: 'Chat Papai & Sophia',
      };
      const fixedKeys = Object.keys(data.fixedChatsMedia || {});
      if (fixedKeys.indexOf(activeChatTab) === -1) {
        activeChatTab = fixedKeys[0] || '';
      }

      if (els.chatTabsEl) {
        els.chatTabsEl.innerHTML = '';
        if (fixedKeys.length === 0) {
          els.chatTabsEl.innerHTML =
            '<span style="font-size:13px;color:var(--text-muted);">Sem conversas fixas disponíveis para este perfil.</span>';
        } else {
          fixedKeys.forEach(function (key) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'gallery-tab-btn tactile' + (key === activeChatTab ? ' is-active' : '');
            btn.textContent = chatTabLabels[key] || key;
            btn.addEventListener('click', function () {
              activeChatTab = key;
              refresh();
            });
            els.chatTabsEl.appendChild(btn);
          });
        }
      }

      const activeChatItems = activeChatTab ? (data.fixedChatsMedia[activeChatTab] || []).slice().reverse() : [];
      renderTileList(
        els.chatGrid,
        activeChatItems,
        activeChatTab
          ? 'Nenhuma foto ou vídeo enviado nesta conversa ainda.'
          : 'Sem mídias neste bloco.'
      );

      renderTileList(
        els.otherGrid,
        data.otherChatsMedia || [],
        'Nenhuma mídia trocada em outras salas ainda.'
      );
    }

    return { refresh: refresh, setOpen: setOpen };
  }

  // =========================================================================
  // Helper Global: Salas de Chat Ativas, 3 Salas Fixas & Criar Sala
  // =========================================================================
  function bindChatRoomsSection(service, els) {
    if (!els || !els.cardEl) return { render: function () {} };
    let latestRooms = [];
    let latestUsers = [];
    let latestUser = null;

    function buildRoomUrl(room) {
      return './modulos/chat/chat.html?room=' + encodeURIComponent(room.id);
    }

    function populateMembersGrid() {
      if (!els.membersGrid || !latestUser) return;
      const others = (latestUsers || []).filter(function (u) {
        return u.approvalStatus === 'approved' && u.id !== latestUser.id;
      });
      els.membersGrid.innerHTML = '';
      if (others.length === 0) {
        els.membersGrid.innerHTML =
          '<p style="grid-column:1/-1;margin:0;font-size:13px;color:var(--text-muted);">Nenhum outro integrante aprovado ainda.</p>';
        return;
      }
      others.forEach(function (u) {
        const lbl = document.createElement('label');
        lbl.className = 'perm-check';
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.value = u.id;
        if (u.profileKind === 'papai') chk.checked = true;
        const span = document.createElement('span');
        span.textContent = u.displayName || u.username;
        lbl.appendChild(chk);
        lbl.appendChild(span);
        els.membersGrid.appendChild(lbl);
      });
    }

    function setCreateDrawerOpen(open) {
      if (!els.createLayer) return;
      els.createLayer.hidden = !open;
      if (open) {
        populateMembersGrid();
        if (els.roomNameInput) {
          els.roomNameInput.value = '';
          setTimeout(function () { els.roomNameInput.focus(); }, 60);
        }
        if (els.privateCheck) els.privateCheck.checked = false;
        if (els.membersWrap) els.membersWrap.hidden = true;
      }
    }

    if (els.openCreateBtn) {
      els.openCreateBtn.addEventListener('click', function () {
        if (!els.createLayer) return;
        setCreateDrawerOpen(els.createLayer.hidden);
      });
    }

    if (els.cancelCreateBtn) {
      els.cancelCreateBtn.addEventListener('click', function () {
        setCreateDrawerOpen(false);
      });
    }

    if (els.privateCheck && els.membersWrap) {
      els.privateCheck.addEventListener('change', function () {
        els.membersWrap.hidden = !els.privateCheck.checked;
        if (els.privateCheck.checked) populateMembersGrid();
      });
    }

    if (els.createForm) {
      els.createForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!latestUser) return;
        const name = (els.roomNameInput ? els.roomNameInput.value : '').trim();
        if (!name) {
          showToast('Digite o nome da sala.', 'error');
          return;
        }
        const isPrivate = Boolean(els.privateCheck && els.privateCheck.checked);
        const invitedIds = [];
        if (isPrivate && els.membersGrid) {
          els.membersGrid.querySelectorAll('input[type="checkbox"]:checked').forEach(function (chk) {
            invitedIds.push(chk.value);
          });
        }
        try {
          const chatRepo = global.QGChatRepository;
          const room = chatRepo && typeof chatRepo.createRoom === 'function'
            ? await chatRepo.createRoom({
                name: name,
                isPrivate: isPrivate,
                invitedUserIds: invitedIds,
                createdByContract: syncChatSessionContract(latestUser),
                createdByUser: latestUser,
              })
            : await service.createChatRoom({
                name: name,
                isPrivate: isPrivate,
                invitedUserIds: invitedIds,
                createdByUser: latestUser,
              });
          setCreateDrawerOpen(false);
          showToast('Sala "' + room.defaultName + '" criada!', 'success');
          global.location.href = buildRoomUrl(room);
        } catch (err) {
          showToast(err.message || 'Erro ao criar sala.', 'error');
        }
      });
    }

    function render(rooms, user, allUsers) {
      latestRooms = rooms || latestRooms;
      if (Array.isArray(allUsers)) latestUsers = allUsers;
      latestUser = user || null;
      if (!latestUser) return;

      const isPapai = latestUser.rank === 'General' || latestUser.profileKind === 'papai';
      const perms = latestUser.permissions || {};
      const allowChat = isPapai || perms.chat !== false;
      const allowCreate = isPapai || Boolean(perms.createRooms);

      els.cardEl.hidden = !allowChat;
      if (!allowChat) return;

      if (els.openCreateBtn) {
        els.openCreateBtn.hidden = !allowCreate;
      }

      const chatRepo = global.QGChatRepository;
      const contract = syncChatSessionContract(latestUser);
      const filtered = chatRepo && contract && typeof chatRepo.filterRoomsForContract === 'function'
        ? chatRepo.filterRoomsForContract(latestRooms, contract)
        : service.filterChatRoomsForUser(latestRooms, latestUser);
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
            const link = document.createElement('a');
            link.href = buildRoomUrl(room);
            link.className = 'chat-room-btn tactile';
            const icon = room.isPrivate ? '🔒' : '🟢';
            const badgeText = room.isFixed ? 'Fixa' : room.isPrivate ? 'Privada' : 'Pública';
            link.innerHTML =
              '<span class="chat-room-btn__left">' +
              '  <span class="chat-room-btn__icon" aria-hidden="true">' + icon + '</span>' +
              '  <span>' +
              '    <span class="chat-room-btn__title">' + escapeHtml(room.displayTitle) + '</span>' +
              '    <span class="chat-room-btn__meta">' + escapeHtml(room.participantsLabel || 'Sala ativa') + '</span>' +
              '  </span>' +
              '</span>' +
              '<span class="chat-room-btn__badge">' + escapeHtml(badgeText) + '</span>';
            grid.appendChild(link);
          });
          els.activeContainer.appendChild(grid);
        }
      }

      if (els.fixedContainer) {
        els.fixedContainer.innerHTML = '';
        if (fixedRooms.length === 0) {
          els.fixedContainer.innerHTML =
            '<p class="chat-active-empty" style="grid-column:1/-1;">As salas fixas da família são exclusivas para Papai, Miguel e Sophia.</p>';
          return;
        }

        fixedRooms.forEach(function (room) {
          const link = document.createElement('a');
          link.href = buildRoomUrl(room);
          link.className = 'chat-room-btn tactile';
          const icon = room.slug === 'familia' ? '👨‍👩‍👧‍👦' : '💬';
          link.innerHTML =
            '<span class="chat-room-btn__left">' +
            '  <span class="chat-room-btn__icon" aria-hidden="true">' + icon + '</span>' +
            '  <span>' +
            '    <span class="chat-room-btn__title">' + escapeHtml(room.displayTitle) + '</span>' +
            '    <span class="chat-room-btn__meta">' + escapeHtml(room.participantsLabel || '') + '</span>' +
            '  </span>' +
            '</span>' +
            '<span class="chat-room-btn__badge">Abrir</span>';
          els.fixedContainer.appendChild(link);
        });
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
      syncChatSessionContract(user);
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

    const meetCompactBtn = document.getElementById('lobby-meet-compact-btn');
    const meetDrawerEl = document.getElementById('lobby-meet-expand-drawer');
    const directMeetController = bindDirectMeetAdminBlock(service, {
      compactBtn: meetCompactBtn,
      compactStatusEl: document.getElementById('lobby-meet-compact-status'),
      drawerEl: meetDrawerEl,
      closeBtn: document.getElementById('lobby-meet-close-btn'),
      subtitleEl: document.getElementById('lobby-meet-admin-subtitle'),
      toggleBtn: document.getElementById('lobby-direct-meet-toggle'),
      enterLink: document.getElementById('lobby-direct-meet-enter'),
      form: document.getElementById('lobby-direct-meet-form'),
      urlInput: document.getElementById('lobby-direct-meet-url'),
    });

    const devModulesSection = document.getElementById('lobby-dev-modules-section');
    const devModeBanner = document.getElementById('lobby-dev-mode-banner');
    const devModulesGrid = document.getElementById('lobby-dev-modules-grid');
    const lobbyModuleInfoEls = {
      cardEl: document.getElementById('lobby-module-info-card'),
      iconEl: document.getElementById('lobby-module-info-icon'),
      titleEl: document.getElementById('lobby-module-info-title'),
      tagEl: document.getElementById('lobby-module-info-tag'),
      textEl: document.getElementById('lobby-module-info-text'),
      closeBtn: document.getElementById('lobby-module-info-close'),
    };

    const meetBanner = document.getElementById('lobby-meet-banner');
    const meetSubtitle = document.getElementById('lobby-meet-subtitle');
    const shortcutsRow = document.getElementById('lobby-shortcuts-row');
    const chatLink = document.getElementById('lobby-chat-link');
    const dailyMissionEl = document.getElementById('lobby-daily-mission');
    const callPapaiBtn = document.getElementById('lobby-call-papai-btn');

    const approvalsCard = document.getElementById('lobby-approvals-card');
    const approvalsSubtitle = document.getElementById('lobby-approvals-subtitle');
    const approvalsListEl = document.getElementById('lobby-approvals-list');

    const quickControlsCard = document.getElementById('lobby-quick-controls-card');
    const quickMissionForm = document.getElementById('lobby-quick-mission-form');
    const quickMissionInput = document.getElementById('lobby-quick-mission-input');

    let currentUser = null;
    let currentUsers = [];
    let currentDefaultGallery = [];
    let currentConfig = null;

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

    const lobbyGalleryController = bindGalleryLayer(
      service,
      {
        toggleBtn: document.getElementById('btn-lobby-toggle-gallery'),
        closeBtn: document.getElementById('btn-lobby-close-gallery'),
        layerEl: document.getElementById('lobby-gallery-layer'),
        profileGrid: document.getElementById('lobby-gal-profile-grid'),
        chatTabsEl: document.getElementById('lobby-gal-chat-tabs'),
        chatGrid: document.getElementById('lobby-gal-chat-grid'),
        otherGrid: document.getElementById('lobby-gal-other-grid'),
      },
      function () { return currentUser; }
    );

    bindOnlinePresenceBar(service, function () {
      return currentUser;
    });

    if (logoutBtn) {
      logoutBtn.addEventListener('click', async function () {
        if (currentUser) {
          await service.setUserOffline(currentUser.id);
        }
        syncChatSessionContract(null);
        service.setSessionUserId('');
        global.location.href = 'index.html';
      });
    }

    function renderApprovalsSection() {
      if (!approvalsCard || !currentUser || !approvalsListEl) return;
      const canApproveAny = currentUser.rank === 'General' || currentUser.profileKind === 'papai';
      const perms = currentUser.permissions || {};
      const isResponsible =
        (Boolean(currentUser.isResponsible) || Boolean(perms.approvePending)) &&
        Boolean(currentUser.responsibleFor);
      const pendingUsers = (currentUsers || []).filter(function (u) {
        return u.approvalStatus === 'pending' && service.canUserApprovePending(currentUser, u);
      });
      const showApprovals = (canApproveAny || isResponsible) && pendingUsers.length > 0;

      approvalsCard.hidden = !showApprovals;
      if (!showApprovals) {
        approvalsListEl.innerHTML = '';
        return;
      }

      if (approvalsSubtitle) {
        approvalsSubtitle.textContent = canApproveAny
          ? 'Como General, você pode aprovar todos os convites pendentes'
          : 'Como Responsável por ' +
            formatChildLabel(currentUser.responsibleFor) +
            ', você aprova convites vinculados a ' +
            formatChildLabel(currentUser.responsibleFor);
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
      const canMission = !isPapai && Boolean(perms.editMission);

      quickControlsCard.hidden = !canMission;
      if (quickMissionForm) quickMissionForm.hidden = !canMission;
      if (quickMissionInput && document.activeElement !== quickMissionInput) {
        quickMissionInput.value = currentConfig.dailyMission || '';
      }
    }

    function syncLobbyMeetDisplay() {
      if (!currentConfig || !currentUser) return;
      const perms = currentUser.permissions || {};
      const isPapai = currentUser.rank === 'General' || currentUser.profileKind === 'papai';
      const canToggleMeet = isPapai || Boolean(perms.toggleMeet);
      const allowChat = isPapai || perms.chat !== false;

      if (meetCompactBtn) {
        meetCompactBtn.hidden = !canToggleMeet;
        if (canToggleMeet) {
          directMeetController.sync(currentConfig);
        } else {
          directMeetController.setOpen(false);
        }
      }

      const showUserMeet = !canToggleMeet && Boolean(currentConfig.meetActive);
      if (meetBanner) {
        meetBanner.hidden = !showUserMeet;
        if (showUserMeet) {
          meetBanner.href = sanitizeSafeUrl(currentConfig.meetUrl) || 'https://meet.google.com/new';
          if (meetSubtitle) meetSubtitle.textContent = 'Papai tá ON · Entrar';
        }
      }

      if (chatLink) {
        chatLink.hidden = !allowChat;
        chatLink.href = './modulos/chat/chat.html';
      }

      if (shortcutsRow) {
        const meetVisible = canToggleMeet || showUserMeet;
        const visibleCount = (meetVisible ? 1 : 0) + (allowChat ? 1 : 0);
        shortcutsRow.hidden = visibleCount === 0;
        shortcutsRow.classList.toggle('shortcuts-row--single', visibleCount === 1);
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
      syncChatSessionContract(currentUser);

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
        if (!isPapai) {
          personalPageBtn.hidden = false;
          personalPageBtn.href = 'usuario.html?uid=' + encodeURIComponent(currentUser.id);
        } else {
          personalPageBtn.hidden = true;
        }
      }

      if (callPapaiBtn) {
        callPapaiBtn.hidden = isPapai;
      }

      renderApprovalsSection();
      renderQuickControls();
      syncLobbyMeetDisplay();
      renderDevModulesSection(
        service,
        currentConfig,
        devModulesSection,
        devModeBanner,
        devModulesGrid,
        Boolean(currentUser && !isPapai),
        currentUser,
        lobbyModuleInfoEls
      );
      editProfileController.refresh();
      lobbyGalleryController.refresh();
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
      const isPapai = currentUser && (currentUser.rank === 'General' || currentUser.profileKind === 'papai');
      renderDevModulesSection(
        service,
        currentConfig,
        devModulesSection,
        devModeBanner,
        devModulesGrid,
        Boolean(currentUser && !isPapai),
        currentUser,
        lobbyModuleInfoEls
      );
    });

    service.subscribeToUsers(function (users) {
      currentUsers = users || [];
      renderLobbyUser();
    });

    service.subscribeToDefaultGallery(function (photos) {
      currentDefaultGallery = photos || [];
      editProfileController.refresh();
    });

    service.subscribeToMediaLibrary(function () {
      lobbyGalleryController.refresh();
    });
    const lobbyChatRepo = global.QGChatRepository;
    if (lobbyChatRepo && typeof lobbyChatRepo.subscribeMediaMeta === 'function') {
      lobbyChatRepo.subscribeMediaMeta(function () {
        lobbyGalleryController.refresh();
      });
    }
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
        syncChatSessionContract(user);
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

    initPapaiAdminLogic(service, renderHeroAndStatus);
  }

  // -------------------------------------------------------------------------
  // 3A. Lógica Exclusiva do Papai (Administração + 10 Permissões + Brawl Stars)
  // -------------------------------------------------------------------------
  function initPapaiAdminLogic(service, renderHeroAndStatus) {
    const hamburgerBtn = document.getElementById('btn-admin-hamburger');
    const hamburgerDrawer = document.getElementById('admin-hamburger-drawer');
    const navPendingCountEl = document.getElementById('nav-pending-count');
    const btnAdminDevMode = document.getElementById('btn-admin-dev-mode');
    const btnAdminPreviewUser = document.getElementById('btn-admin-preview-user');

    const topApprovalsCard = document.getElementById('papai-top-approvals-card');
    const topApprovalsListEl = document.getElementById('papai-top-approvals-list');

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
    let currentRanks = Array.isArray(service.ranks) ? service.ranks.slice() : [];
    let currentDefaultGallery = [];
    let extraVisibleCount = 0;
    let selectedKind = 'outro';
    let formPermissions = service.getDefaultPermissionsForRank('Soldado');
    let displayNameManuallyEdited = false;
    let pendingDeleteUserId = null;
    const revealedPasswords = new Set();

    const btnToggleNewRank = document.getElementById('btn-toggle-new-rank');
    const newRankDrawer = document.getElementById('new-rank-drawer');
    const newRankNameInput = document.getElementById('new-rank-name');
    const newRankCopyFromSelect = document.getElementById('new-rank-copy-from');
    const btnCreateRank = document.getElementById('btn-create-rank');
    const btnCancelNewRank = document.getElementById('btn-cancel-new-rank');
    const rankEditorSelect = document.getElementById('rank-editor-select');
    const rankExceptionsSummaryEl = document.getElementById('rank-exceptions-summary');
    const rankPermissionsListEl = document.getElementById('rank-permissions-list');
    const btnRankForceSave = document.getElementById('btn-rank-force-save');
    const btnRankSaveExceptions = document.getElementById('btn-rank-save-exceptions');

    const rankRemovalModal = document.getElementById('rank-removal-modal');
    const rankRemovalModalSubtitle = document.getElementById('rank-removal-modal-subtitle');
    const rankRemovalModalList = document.getElementById('rank-removal-modal-list');
    const btnRankModalClose = document.getElementById('btn-rank-modal-close');
    const btnRankModalCancel = document.getElementById('btn-rank-modal-cancel');
    const btnRankModalConfirm = document.getElementById('btn-rank-modal-confirm');
    const btnRankBulkRemove = document.getElementById('btn-rank-bulk-remove');
    const btnRankBulkKeep = document.getElementById('btn-rank-bulk-keep');

    let selectedRankId = 'Tenente';
    let rankDraftPermissions = service.getDefaultPermissionsForRank('Tenente');
    let hasUserEditedRankDraft = false;
    let pendingRemovalReview = null;

    const papaiDirectMeetController = bindDirectMeetAdminBlock(service, {
      compactBtn: document.getElementById('papai-meet-compact-btn'),
      compactStatusEl: document.getElementById('papai-meet-compact-status'),
      drawerEl: document.getElementById('papai-meet-expand-drawer'),
      closeBtn: document.getElementById('papai-meet-close-btn'),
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

    const papaiGalleryController = bindGalleryLayer(
      service,
      {
        toggleBtn: document.getElementById('btn-toggle-gallery'),
        closeBtn: document.getElementById('btn-close-gallery'),
        layerEl: document.getElementById('profile-gallery-layer'),
        profileGrid: document.getElementById('profile-gal-profile-grid'),
        chatTabsEl: document.getElementById('profile-gal-chat-tabs'),
        chatGrid: document.getElementById('profile-gal-chat-grid'),
        otherGrid: document.getElementById('profile-gal-other-grid'),
      },
      function () {
        return currentUsers.find(function (u) { return u.profileKind === 'papai'; }) || null;
      }
    );

    function syncPreviewUserLink(config) {
      const devOn = Boolean(config && config.developerMode);
      if (btnAdminDevMode) {
        btnAdminDevMode.classList.toggle('is-active', devOn);
        btnAdminDevMode.setAttribute('aria-pressed', devOn ? 'true' : 'false');
        const labelSpan = btnAdminDevMode.querySelector('span');
        if (labelSpan) {
          labelSpan.textContent = devOn
            ? '🛠️ Modo Desenvolvedor: Ativado'
            : '🛠️ Modo Desenvolvedor: Off';
        }
      }
      if (btnAdminPreviewUser) {
        btnAdminPreviewUser.hidden = !devOn;
        const firstMember = (currentUsers || []).find(function (u) {
          return u.profileKind !== 'papai' && u.approvalStatus === 'approved';
        });
        btnAdminPreviewUser.href = firstMember
          ? 'usuario.html?uid=' + encodeURIComponent(firstMember.id)
          : 'usuario.html?mode=visitante';
      }
    }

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
        hamburgerDrawer.querySelectorAll('.admin-nav-btn[data-admin-section]').forEach(function (btn) {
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
        if (!btn.dataset.adminSection) return;
        switchAdminSection(btn.dataset.adminSection);
        hamburgerDrawer.hidden = true;
        hamburgerBtn.setAttribute('aria-expanded', 'false');
      });
    }

    if (btnAdminDevMode) {
      btnAdminDevMode.addEventListener('click', async function () {
        const cfg = await service.getGlobalConfig();
        const nextDev = !Boolean(cfg && cfg.developerMode);
        await service.saveGlobalConfig({ developerMode: nextDev });
        showToast(
          nextDev
            ? 'Modo Desenvolvedor ativado! Módulos em teste visíveis na página do usuário.'
            : 'Modo Desenvolvedor desativado.',
          'success'
        );
      });
    }

    const adminModulesGrid = document.getElementById('admin-modules-grid');
    const adminModuleDetailDrawer = document.getElementById('admin-module-detail-drawer');
    const adminModuleDetailIcon = document.getElementById('admin-module-detail-icon');
    const adminModuleDetailTitle = document.getElementById('admin-module-detail-title');
    const adminModuleDetailStageBadge = document.getElementById('admin-module-detail-stage-badge');
    const adminModuleDetailClose = document.getElementById('admin-module-detail-close');
    const adminModuleDetailDesc = document.getElementById('admin-module-detail-desc');
    const adminModuleStageSelect = document.getElementById('admin-module-stage-select');
    const adminModuleActiveToggle = document.getElementById('admin-module-active-toggle');
    const adminModuleActiveLabel = document.getElementById('admin-module-active-label');
    const adminModuleValidationLink = document.getElementById('admin-module-validation-link');
    let selectedAdminModuleKey = null;

    function syncAdminModuleDetailDrawer(config) {
      if (!adminModuleDetailDrawer) return;
      const catalog = Array.isArray(service.devModulesCatalog) ? service.devModulesCatalog : [];
      const mod = catalog.find(function (m) { return m.key === selectedAdminModuleKey; }) || null;
      if (!mod) {
        adminModuleDetailDrawer.hidden = true;
        return;
      }

      const cfg = config || currentConfig || {};
      const official = cfg.officialModules || {};
      const stages = cfg.moduleStages || {};
      const isActive = Boolean(official[mod.key]);
      const currentStage = stages[mod.key] || mod.defaultStage || 'Em desenvolvimento';
      const stageOptions = Array.isArray(service.moduleStageOptions)
        ? service.moduleStageOptions
        : ['Ideia futura', 'Em desenvolvimento', 'Pronto para ativar', 'Em validação', 'Ativo no QG'];

      adminModuleDetailDrawer.hidden = false;
      if (adminModuleDetailIcon) adminModuleDetailIcon.textContent = mod.icon;
      if (adminModuleDetailTitle) adminModuleDetailTitle.textContent = mod.label;
      if (adminModuleDetailStageBadge) adminModuleDetailStageBadge.textContent = 'Estágio: ' + currentStage;
      if (adminModuleDetailDesc) {
        adminModuleDetailDesc.textContent = mod.adminDesc || mod.sub || '';
      }

      if (adminModuleStageSelect) {
        adminModuleStageSelect.innerHTML = '';
        stageOptions.forEach(function (st) {
          const opt = document.createElement('option');
          opt.value = st;
          opt.textContent = st;
          adminModuleStageSelect.appendChild(opt);
        });
        if (stageOptions.indexOf(currentStage) === -1) {
          const customOpt = document.createElement('option');
          customOpt.value = currentStage;
          customOpt.textContent = currentStage;
          adminModuleStageSelect.appendChild(customOpt);
        }
        adminModuleStageSelect.value = currentStage;
      }

      if (adminModuleActiveToggle) {
        adminModuleActiveToggle.checked = isActive;
      }
      if (adminModuleActiveLabel) {
        adminModuleActiveLabel.textContent = isActive
          ? 'Ativado · Visível no perfil dos usuários'
          : 'Desativado · Oculto para os usuários (visível só no Modo Desenvolvedor)';
      }

      if (adminModuleValidationLink) {
        const subParam = mod.validationSubGroup || 'v2_modulos_qg';
        const itemParam = mod.validationItemId || '';
        adminModuleValidationLink.href =
          'validacao.html?ver=versao_2_0&sub=' +
          encodeURIComponent(subParam) +
          (itemParam ? '&item=' + encodeURIComponent(itemParam) : '');
      }
    }

    function renderAdminModulesPanel(config) {
      if (!adminModulesGrid) return;
      const cfg = config || currentConfig || {};
      const official = cfg.officialModules || {};
      const stages = cfg.moduleStages || {};
      const catalog = Array.isArray(service.devModulesCatalog) ? service.devModulesCatalog : [];

      adminModulesGrid.innerHTML = '';
      catalog.forEach(function (mod) {
        const isActive = Boolean(official[mod.key]);
        const stageLabel = stages[mod.key] || mod.defaultStage || 'Em desenvolvimento';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className =
          'admin-module-btn tactile' + (selectedAdminModuleKey === mod.key ? ' is-selected' : '');
        btn.innerHTML =
          '<div class="admin-module-btn__top">' +
          '  <span class="admin-module-btn__icon" aria-hidden="true">' +
          escapeHtml(mod.icon) +
          '  </span>' +
          '  <span class="admin-module-btn__badge ' +
          (isActive ? 'is-active' : 'is-inactive') +
          '">' +
          (isActive ? 'Ativo' : 'Oculto') +
          '  </span>' +
          '</div>' +
          '<span class="admin-module-btn__title">' +
          escapeHtml(mod.label) +
          '</span>' +
          '<span class="admin-module-btn__sub">' +
          escapeHtml(stageLabel) +
          '</span>';

        btn.addEventListener('click', function () {
          selectedAdminModuleKey = selectedAdminModuleKey === mod.key ? null : mod.key;
          renderAdminModulesPanel(currentConfig);
          if (selectedAdminModuleKey && adminModuleDetailDrawer) {
            adminModuleDetailDrawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        });
        adminModulesGrid.appendChild(btn);
      });

      syncAdminModuleDetailDrawer(cfg);
    }

    if (adminModuleDetailClose) {
      adminModuleDetailClose.addEventListener('click', function () {
        selectedAdminModuleKey = null;
        renderAdminModulesPanel(currentConfig);
      });
    }

    if (adminModuleStageSelect) {
      adminModuleStageSelect.addEventListener('change', async function () {
        if (!selectedAdminModuleKey) return;
        const cfg = await service.getGlobalConfig();
        const nextStages = Object.assign({}, cfg.moduleStages || {});
        nextStages[selectedAdminModuleKey] = adminModuleStageSelect.value;
        await service.saveGlobalConfig({ moduleStages: nextStages });
        showToast('Estágio do módulo atualizado para "' + adminModuleStageSelect.value + '".', 'success');
      });
    }

    if (adminModuleActiveToggle) {
      adminModuleActiveToggle.addEventListener('change', async function () {
        if (!selectedAdminModuleKey) return;
        const cfg = await service.getGlobalConfig();
        const nextOfficial = Object.assign({}, cfg.officialModules || {});
        nextOfficial[selectedAdminModuleKey] = Boolean(adminModuleActiveToggle.checked);
        await service.saveGlobalConfig({ officialModules: nextOfficial });
        showToast(
          adminModuleActiveToggle.checked
            ? 'Módulo ativado e visível para os usuários!'
            : 'Módulo desativado e oculto dos usuários.',
          'success'
        );
      });
    }

    renderAdminModulesPanel(currentConfig);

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
      const activeRank = rankSelect ? rankSelect.value : 'Recruta';
      const isGeneral = selectedKind === 'papai' || activeRank === 'General';
      const rankDefaults = service.getDefaultPermissionsForRank(activeRank);
      if (permissionsRankHint && rankSelect) {
        permissionsRankHint.textContent = 'Patente: ' + activeRank;
      }

      permissionsListEl.innerHTML = '';
      catalog.forEach(function (permItem) {
        const lbl = document.createElement('label');
        lbl.className = 'perm-check perm-check--full';

        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.dataset.permKey = permItem.key;
        chk.checked = Boolean(formPermissions[permItem.key]);
        chk.disabled = selectedKind === 'papai';

        const excTag = document.createElement('span');
        excTag.className = 'perm-exception-tag';
        excTag.textContent = 'Exceção';
        excTag.hidden =
          selectedKind === 'papai' ||
          Boolean(chk.checked) === Boolean(rankDefaults && rankDefaults[permItem.key]);

        chk.addEventListener('change', function () {
          formPermissions[permItem.key] = chk.checked;
          excTag.hidden =
            selectedKind === 'papai' ||
            Boolean(chk.checked) === Boolean(rankDefaults && rankDefaults[permItem.key]);
          if (permItem.key === 'approvePending') {
            syncResponsibleVisibility();
          }
        });

        const span = document.createElement('span');
        span.textContent = permItem.label;

        lbl.appendChild(chk);
        lbl.appendChild(span);
        lbl.appendChild(excTag);
        permissionsListEl.appendChild(lbl);
      });

      if (permissionsBox) permissionsBox.hidden = false;
      syncResponsibleVisibility();
    }

    function populateRankOptions(kind, selectedRank) {
      if (!rankSelect) return;
      const availableRanks = (currentRanks && currentRanks.length ? currentRanks : service.ranks) || [];
      let options = [];
      if (kind === 'papai') {
        options = ['General'];
      } else {
        options = availableRanks
          .filter(function (r) { return r.id !== 'General'; })
          .map(function (r) { return r.id; });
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
      syncPreviewUserLink(config);
      renderAdminModulesPanel(config);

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

    function createPapaiApprovalRow(u, papaiUser) {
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
      return row;
    }

    function renderPapaiApprovals(users, papaiUser) {
      const pending = (users || []).filter(function (u) { return u.approvalStatus === 'pending'; });
      if (navPendingCountEl) navPendingCountEl.textContent = String(pending.length);

      if (topApprovalsCard) {
        topApprovalsCard.hidden = pending.length === 0;
      }
      if (topApprovalsListEl) {
        topApprovalsListEl.innerHTML = '';
        pending.forEach(function (u) {
          topApprovalsListEl.appendChild(createPapaiApprovalRow(u, papaiUser));
        });
      }

      if (!approvalsListEl) return;
      if (pending.length === 0) {
        approvalsListEl.innerHTML =
          '<p style="margin:0;font-size:14px;color:var(--text-muted);">Nenhum convite aguardando aprovação.</p>';
        return;
      }

      approvalsListEl.innerHTML = '';
      pending.forEach(function (u) {
        approvalsListEl.appendChild(createPapaiApprovalRow(u, papaiUser));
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

        const userExcKeys = user.permissionExceptions
          ? Object.keys(user.permissionExceptions)
          : [];
        if (userExcKeys.length > 0) {
          const excBadge = document.createElement('span');
          excBadge.className = 'user-exceptions-tag';
          excBadge.textContent =
            '⚡ ' +
            userExcKeys.length +
            (userExcKeys.length === 1 ? ' exceção' : ' exceções');
          badgesWrap.appendChild(excBadge);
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

        if (user.profileKind !== 'papai' && user.approvalStatus !== 'pending') {
          const openUserLink = document.createElement('a');
          openUserLink.href = 'usuario.html?uid=' + encodeURIComponent(user.id);
          openUserLink.className = 'btn btn--secondary btn--sm tactile';
          openUserLink.textContent = 'Abrir página';
          actions.appendChild(openUserLink);
        }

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
      syncPreviewUserLink(currentConfig);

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
      renderRankManagerUI();
      papaiEditProfileController.refresh();
      papaiGalleryController.refresh();
      refreshAdminChatRoomsMembers();
      refreshAdminGallerySelect();
    });

    // =========================================================================
    // Gestão de Patentes, Dois Botões de Salvar & Modal de Remoção/Exceções
    // =========================================================================
    function getSelectedRankObj() {
      return (
        (currentRanks || []).find(function (r) { return r.id === selectedRankId; }) ||
        (currentRanks && currentRanks[0]) ||
        null
      );
    }

    function renderRankExceptionsBanner() {
      if (!rankExceptionsSummaryEl) return;
      const rankObj = getSelectedRankObj();
      if (!rankObj) {
        rankExceptionsSummaryEl.className = 'rank-exceptions-banner is-clean';
        rankExceptionsSummaryEl.textContent = 'Selecione uma patente para configurar.';
        return;
      }

      const usersInRank = (currentUsers || []).filter(function (u) {
        return u.rank === rankObj.id;
      });
      const usersWithExc = usersInRank.filter(function (u) {
        return u.permissionExceptions && Object.keys(u.permissionExceptions).length > 0;
      });

      const generalNote =
        rankObj.id === 'General'
          ? ' (o acesso administrativo master do Papai permanece garantido).'
          : '';

      if (usersWithExc.length > 0) {
        const namesSummary = usersWithExc
          .map(function (u) {
            const count = Object.keys(u.permissionExceptions || {}).length;
            return u.displayName + ' (' + count + ')';
          })
          .join(', ');
        rankExceptionsSummaryEl.className = 'rank-exceptions-banner';
        rankExceptionsSummaryEl.textContent =
          '⚡ ' +
          usersInRank.length +
          ' integrante(s) na patente ' +
          rankObj.label +
          ' · Exceções individuais ativas em: ' +
          namesSummary +
          generalNote;
      } else {
        rankExceptionsSummaryEl.className = 'rank-exceptions-banner is-clean';
        rankExceptionsSummaryEl.textContent =
          usersInRank.length === 0
            ? 'Nenhum integrante cadastrado nesta patente ainda' + generalNote
            : usersInRank.length +
              ' integrante(s) na patente ' +
              rankObj.label +
              ' seguindo exatamente o padrão atual' +
              generalNote;
      }
    }

    function renderRankPermissionsEditorList() {
      if (!rankPermissionsListEl) return;
      const rankObj = getSelectedRankObj();
      const catalog = Array.isArray(service.permissionsCatalog) ? service.permissionsCatalog : [];
      const usersInRank = rankObj
        ? (currentUsers || []).filter(function (u) { return u.rank === rankObj.id; })
        : [];

      rankPermissionsListEl.innerHTML = '';
      catalog.forEach(function (permItem) {
        const lbl = document.createElement('label');
        lbl.className = 'perm-check perm-check--full';

        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.dataset.permKey = permItem.key;
        chk.checked = Boolean(rankDraftPermissions && rankDraftPermissions[permItem.key]);

        chk.addEventListener('change', function () {
          rankDraftPermissions[permItem.key] = chk.checked;
          hasUserEditedRankDraft = true;
        });

        const span = document.createElement('span');
        span.textContent = permItem.label;

        lbl.appendChild(chk);
        lbl.appendChild(span);

        const excCount = usersInRank.filter(function (u) {
          return (
            u.permissionExceptions &&
            Object.prototype.hasOwnProperty.call(u.permissionExceptions, permItem.key)
          );
        }).length;
        if (excCount > 0) {
          const excTag = document.createElement('span');
          excTag.className = 'perm-exception-tag';
          excTag.textContent = excCount === 1 ? '1 exceção' : excCount + ' exceções';
          lbl.appendChild(excTag);
        }

        rankPermissionsListEl.appendChild(lbl);
      });
    }

    function renderRankManagerUI(resetDraft) {
      if (!rankEditorSelect) return;
      const ranksList = (currentRanks && currentRanks.length ? currentRanks : service.ranks) || [];
      const exists = ranksList.some(function (r) { return r.id === selectedRankId; });
      if (!exists && ranksList.length > 0) {
        selectedRankId = ranksList[0].id;
        resetDraft = true;
      }

      rankEditorSelect.innerHTML = '';
      ranksList.forEach(function (r) {
        const count = (currentUsers || []).filter(function (u) { return u.rank === r.id; }).length;
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = r.label + ' (' + count + (count === 1 ? ' usuário)' : ' usuários)');
        rankEditorSelect.appendChild(opt);
      });
      rankEditorSelect.value = selectedRankId;

      if (newRankCopyFromSelect) {
        const prevCopy = newRankCopyFromSelect.value || 'Soldado';
        newRankCopyFromSelect.innerHTML = '';
        ranksList.forEach(function (r) {
          const opt = document.createElement('option');
          opt.value = r.id;
          opt.textContent = r.label;
          newRankCopyFromSelect.appendChild(opt);
        });
        if (ranksList.some(function (r) { return r.id === prevCopy; })) {
          newRankCopyFromSelect.value = prevCopy;
        }
      }

      if (resetDraft) {
        const rankObj = getSelectedRankObj();
        rankDraftPermissions = Object.assign(
          {},
          rankObj ? rankObj.permissions : service.getDefaultPermissionsForRank(selectedRankId)
        );
      }

      renderRankExceptionsBanner();
      renderRankPermissionsEditorList();
    }

    function closeRankRemovalModal() {
      pendingRemovalReview = null;
      if (rankRemovalModal) rankRemovalModal.hidden = true;
      if (rankRemovalModalList) rankRemovalModalList.innerHTML = '';
    }

    function renderRankRemovalModalItems() {
      if (!rankRemovalModalList || !pendingRemovalReview) return;
      const occurrences = pendingRemovalReview.preview.affectedRemovals || [];
      rankRemovalModalList.innerHTML = '';

      occurrences.forEach(function (occ) {
        const currentDecision = pendingRemovalReview.decisions[occ.occurrenceKey] || 'remove';

        const row = document.createElement('div');
        row.className = 'removal-review-row';

        const info = document.createElement('div');
        info.className = 'removal-review-row__info';

        const userEl = document.createElement('strong');
        userEl.className = 'removal-review-row__user';
        userEl.textContent = occ.displayName + ' (@' + occ.username + ')';

        const permEl = document.createElement('span');
        permEl.className = 'removal-review-row__perm';
        permEl.textContent = 'Permissão removida: ' + occ.permLabel;

        const originEl = document.createElement('span');
        originEl.className = 'removal-review-row__origin';
        originEl.textContent = occ.isPreviousException
          ? '⚡ O usuário possuía esta permissão por exceção individual anterior'
          : '🎖️ O usuário possuía esta permissão pelo padrão anterior da patente';

        info.appendChild(userEl);
        info.appendChild(permEl);
        info.appendChild(originEl);

        const choices = document.createElement('div');
        choices.className = 'removal-choice-group';

        const btnRemove = document.createElement('button');
        btnRemove.type = 'button';
        btnRemove.className =
          'removal-choice-btn is-remove tactile' + (currentDecision === 'remove' ? ' is-active' : '');
        btnRemove.textContent = 'Remover permissão';
        btnRemove.addEventListener('click', function () {
          pendingRemovalReview.decisions[occ.occurrenceKey] = 'remove';
          btnRemove.classList.add('is-active');
          btnKeep.classList.remove('is-active');
        });

        const btnKeep = document.createElement('button');
        btnKeep.type = 'button';
        btnKeep.className =
          'removal-choice-btn is-keep tactile' + (currentDecision === 'keep' ? ' is-active' : '');
        btnKeep.textContent = 'Manter exceção';
        btnKeep.addEventListener('click', function () {
          pendingRemovalReview.decisions[occ.occurrenceKey] = 'keep';
          btnKeep.classList.add('is-active');
          btnRemove.classList.remove('is-active');
        });

        choices.appendChild(btnRemove);
        choices.appendChild(btnKeep);

        row.appendChild(info);
        row.appendChild(choices);
        rankRemovalModalList.appendChild(row);
      });
    }

    function openRankRemovalModal(rankId, draftPerms, preview) {
      const decisions = {};
      (preview.affectedRemovals || []).forEach(function (occ) {
        decisions[occ.occurrenceKey] = 'remove';
      });
      pendingRemovalReview = {
        rankId: rankId,
        draftPerms: Object.assign({}, draftPerms),
        preview: preview,
        decisions: decisions,
      };

      if (rankRemovalModalSubtitle) {
        const count = (preview.affectedRemovals || []).length;
        rankRemovalModalSubtitle.textContent =
          'Patente ' +
          preview.rank.label +
          ': encontramos ' +
          count +
          (count === 1
            ? ' permissão ativa em usuário que seria retirada. Escolha o que fazer:'
            : ' permissões ativas em usuários que seriam retiradas. Escolha caso a caso:');
      }

      renderRankRemovalModalItems();
      if (rankRemovalModal) rankRemovalModal.hidden = false;
    }

    if (rankEditorSelect) {
      rankEditorSelect.addEventListener('change', function () {
        selectedRankId = rankEditorSelect.value;
        hasUserEditedRankDraft = false;
        renderRankManagerUI(true);
      });
    }

    if (btnToggleNewRank && newRankDrawer) {
      btnToggleNewRank.addEventListener('click', function () {
        const nextOpen = newRankDrawer.hidden;
        newRankDrawer.hidden = !nextOpen;
        btnToggleNewRank.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
        if (nextOpen && newRankNameInput) {
          setTimeout(function () { newRankNameInput.focus(); }, 100);
        }
      });
    }

    if (btnCancelNewRank && newRankDrawer) {
      btnCancelNewRank.addEventListener('click', function () {
        newRankDrawer.hidden = true;
        if (btnToggleNewRank) btnToggleNewRank.setAttribute('aria-expanded', 'false');
        if (newRankNameInput) newRankNameInput.value = '';
      });
    }

    if (btnCreateRank) {
      btnCreateRank.addEventListener('click', async function () {
        const name = (newRankNameInput ? newRankNameInput.value : '').trim();
        const copyFrom = newRankCopyFromSelect ? newRankCopyFromSelect.value : 'Soldado';
        if (!name) {
          showToast('Digite o nome da nova patente (ex: Coronel).', 'error');
          if (newRankNameInput) newRankNameInput.focus();
          return;
        }
        try {
          const created = await service.createRank({ name: name, copyFromRank: copyFrom });
          selectedRankId = created.id;
          rankDraftPermissions = Object.assign({}, created.permissions);
          hasUserEditedRankDraft = false;
          if (newRankNameInput) newRankNameInput.value = '';
          if (newRankDrawer) newRankDrawer.hidden = true;
          if (btnToggleNewRank) btnToggleNewRank.setAttribute('aria-expanded', 'false');
          showToast('Patente "' + created.label + '" criada! Ajuste e salve as permissões.', 'success');
        } catch (err) {
          showToast(err.message || 'Não foi possível criar a patente.', 'error');
        }
      });
    }

    if (btnRankForceSave) {
      btnRankForceSave.addEventListener('click', async function () {
        try {
          const res = await service.saveRankPermissions(selectedRankId, rankDraftPermissions, {
            mode: 'force',
          });
          rankDraftPermissions = Object.assign({}, res.rank.permissions);
          hasUserEditedRankDraft = false;
          renderRankManagerUI(false);
          showToast(
            'Forçar Salvar em ' +
              res.rank.label +
              ': ' +
              res.updatedUsersCount +
              ' usuário(s) padronizado(s) e ' +
              res.clearedExceptionsCount +
              ' exceção(ões) limpa(s).',
            'success'
          );
        } catch (err) {
          showToast(err.message || 'Erro ao forçar salvamento da patente.', 'error');
        }
      });
    }

    if (btnRankSaveExceptions) {
      btnRankSaveExceptions.addEventListener('click', async function () {
        try {
          const preview = await service.previewRankPermissionChanges(
            selectedRankId,
            rankDraftPermissions
          );
          if (preview.affectedRemovals.length > 0) {
            openRankRemovalModal(selectedRankId, rankDraftPermissions, preview);
            return;
          }
          const res = await service.saveRankPermissions(selectedRankId, rankDraftPermissions, {
            mode: 'with_exceptions',
            decisions: {},
          });
          rankDraftPermissions = Object.assign({}, res.rank.permissions);
          hasUserEditedRankDraft = false;
          renderRankManagerUI(false);
          showToast(
            'Patente ' +
              res.rank.label +
              ' salva! ' +
              res.updatedUsersCount +
              ' usuário(s) atualizado(s).',
            'success'
          );
        } catch (err) {
          showToast(err.message || 'Erro ao salvar permissões da patente.', 'error');
        }
      });
    }

    if (btnRankBulkRemove) {
      btnRankBulkRemove.addEventListener('click', function () {
        if (!pendingRemovalReview) return;
        (pendingRemovalReview.preview.affectedRemovals || []).forEach(function (occ) {
          pendingRemovalReview.decisions[occ.occurrenceKey] = 'remove';
        });
        renderRankRemovalModalItems();
      });
    }

    if (btnRankBulkKeep) {
      btnRankBulkKeep.addEventListener('click', function () {
        if (!pendingRemovalReview) return;
        (pendingRemovalReview.preview.affectedRemovals || []).forEach(function (occ) {
          pendingRemovalReview.decisions[occ.occurrenceKey] = 'keep';
        });
        renderRankRemovalModalItems();
      });
    }

    if (btnRankModalClose) {
      btnRankModalClose.addEventListener('click', closeRankRemovalModal);
    }
    if (btnRankModalCancel) {
      btnRankModalCancel.addEventListener('click', closeRankRemovalModal);
    }
    if (rankRemovalModal) {
      rankRemovalModal.addEventListener('click', function (event) {
        if (event.target === rankRemovalModal) {
          closeRankRemovalModal();
        }
      });
    }

    if (btnRankModalConfirm) {
      btnRankModalConfirm.addEventListener('click', async function () {
        if (!pendingRemovalReview) return;
        const review = pendingRemovalReview;
        try {
          const res = await service.saveRankPermissions(review.rankId, review.draftPerms, {
            mode: 'with_exceptions',
            decisions: review.decisions,
          });
          rankDraftPermissions = Object.assign({}, res.rank.permissions);
          hasUserEditedRankDraft = false;
          closeRankRemovalModal();
          renderRankManagerUI(false);
          showToast(
            'Salvo em ' +
              res.rank.label +
              ': ' +
              res.removedPermsCount +
              ' removida(s) e ' +
              res.keptExceptionsCount +
              ' mantida(s) como exceção.',
            'success'
          );
        } catch (err) {
          showToast(err.message || 'Erro ao confirmar alterações.', 'error');
        }
      });
    }

    service.subscribeToRanks(function (ranks) {
      const prevSelected = selectedRankId;
      currentRanks = Array.isArray(ranks) && ranks.length ? ranks : service.ranks;
      const shouldResetDraft =
        !hasUserEditedRankDraft ||
        prevSelected !== selectedRankId ||
        !rankPermissionsListEl ||
        !rankPermissionsListEl.children.length;
      renderRankManagerUI(shouldResetDraft);
      if (usersFormCard && !usersFormCard.hidden && rankSelect) {
        populateRankOptions(selectedKind, rankSelect.value);
      }
    });

    // =========================================================================
    // Administração de Chat, Salas (6h), Histórico do Papai & Figurinhas 3 Camadas
    // =========================================================================
    const btnAdminToggleHistory = document.getElementById('btn-admin-toggle-history');
    const adminRoomForm = document.getElementById('admin-room-form');
    const adminRoomEditId = document.getElementById('admin-room-edit-id');
    const adminRoomFormTitle = document.getElementById('admin-room-form-title');
    const adminRoomNameInput = document.getElementById('admin-room-name-input');
    const adminRoomPrivateCheck = document.getElementById('admin-room-private-check');
    const adminRoomMembersWrap = document.getElementById('admin-room-members-wrap');
    const adminRoomMembersGrid = document.getElementById('admin-room-members-grid');
    const adminRoomSubmitBtn = document.getElementById('admin-room-submit-btn');
    const adminRoomCancelBtn = document.getElementById('admin-room-cancel-btn');
    const adminChatRoomsList = document.getElementById('admin-chat-rooms-list');

    const adminChatHistoryCard = document.getElementById('admin-chat-history-card');
    const adminChatHistoryList = document.getElementById('admin-chat-history-list');
    const adminChatHistoryViewer = document.getElementById('admin-chat-history-viewer');

    const adminStickerForm = document.getElementById('admin-sticker-form');
    const stickerKindSelect = document.getElementById('sticker-kind-select');
    const stickerLayerSelect = document.getElementById('sticker-layer-select');
    const stickerLabelInput = document.getElementById('sticker-label-input');
    const stickerSymbolInput = document.getElementById('sticker-symbol-input');
    const stickerAnimSelect = document.getElementById('sticker-anim-select');
    const stickerUrlInput = document.getElementById('sticker-url-input');
    const stickerImageFile = document.getElementById('sticker-image-file');
    const stickerFileLabel = document.getElementById('sticker-file-label');
    const adminStickersNeutro = document.getElementById('admin-stickers-neutro');
    const adminStickersMenino = document.getElementById('admin-stickers-menino');
    const adminStickersMenina = document.getElementById('admin-stickers-menina');

    const adminGalleryUserSelect = document.getElementById('admin-gallery-user-select');
    const adminGalleryUserGrid = document.getElementById('admin-gallery-user-grid');

    let adminChatRoomsCache = [];
    let adminChatMessagesCache = [];
    let adminChatHistoryCache = [];
    let adminStickersCache = [];
    let selectedHistoryRoomId = '';
    let pendingStickerImageData = '';
    let pendingDeleteRoomId = null;
    let pendingDeleteMediaId = null;

    function refreshAdminChatRoomsMembers(selectedIds) {
      if (!adminRoomMembersGrid) return;
      const picked = Array.isArray(selectedIds) ? selectedIds : null;
      const currentChecked = picked || Array.from(
        adminRoomMembersGrid.querySelectorAll('input[type="checkbox"]:checked')
      ).map(function (c) { return c.value; });

      const candidates = (currentUsers || []).filter(function (u) {
        return u.approvalStatus === 'approved' && u.profileKind !== 'papai';
      });
      adminRoomMembersGrid.innerHTML = '';
      if (candidates.length === 0) {
        adminRoomMembersGrid.innerHTML =
          '<p style="grid-column:1/-1;margin:0;font-size:13px;color:var(--text-muted);">Nenhum integrante extra aprovado.</p>';
        return;
      }
      candidates.forEach(function (u) {
        const lbl = document.createElement('label');
        lbl.className = 'perm-check';
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.value = u.id;
        chk.checked = currentChecked.indexOf(u.id) !== -1;
        const span = document.createElement('span');
        span.textContent = u.displayName || u.username;
        lbl.appendChild(chk);
        lbl.appendChild(span);
        adminRoomMembersGrid.appendChild(lbl);
      });
    }

    function resetAdminRoomForm() {
      if (adminRoomEditId) adminRoomEditId.value = '';
      if (adminRoomFormTitle) adminRoomFormTitle.textContent = 'Criar nova sala';
      if (adminRoomNameInput) adminRoomNameInput.value = '';
      if (adminRoomPrivateCheck) adminRoomPrivateCheck.checked = false;
      if (adminRoomMembersWrap) adminRoomMembersWrap.hidden = true;
      if (adminRoomSubmitBtn) adminRoomSubmitBtn.textContent = 'Salvar sala';
      if (adminRoomCancelBtn) adminRoomCancelBtn.hidden = true;
      refreshAdminChatRoomsMembers([]);
    }

    if (adminRoomPrivateCheck && adminRoomMembersWrap) {
      adminRoomPrivateCheck.addEventListener('change', function () {
        adminRoomMembersWrap.hidden = !adminRoomPrivateCheck.checked;
        if (adminRoomPrivateCheck.checked) refreshAdminChatRoomsMembers();
      });
    }

    if (adminRoomCancelBtn) {
      adminRoomCancelBtn.addEventListener('click', resetAdminRoomForm);
    }

    if (btnAdminToggleHistory && adminChatHistoryCard) {
      btnAdminToggleHistory.addEventListener('click', function () {
        adminChatHistoryCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    if (adminRoomForm) {
      adminRoomForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const papaiUser = currentUsers.find(function (u) { return u.profileKind === 'papai'; });
        const name = (adminRoomNameInput ? adminRoomNameInput.value : '').trim();
        if (!name) {
          showToast('Informe o nome da sala.', 'error');
          return;
        }
        const isPrivate = Boolean(adminRoomPrivateCheck && adminRoomPrivateCheck.checked);
        const invitedIds = [];
        if (isPrivate && adminRoomMembersGrid) {
          adminRoomMembersGrid.querySelectorAll('input[type="checkbox"]:checked').forEach(function (chk) {
            invitedIds.push(chk.value);
          });
        }
        if (papaiUser && invitedIds.indexOf(papaiUser.id) === -1) {
          invitedIds.push(papaiUser.id);
        }

        const editId = (adminRoomEditId ? adminRoomEditId.value : '').trim();
        const chatRepo = global.QGChatRepository;
        try {
          if (editId) {
            const names = invitedIds
              .map(function (uid) {
                const found = currentUsers.find(function (u) { return u.id === uid; });
                return found ? found.displayName : '';
              })
              .filter(Boolean);
            const partial = {
              defaultName: name,
              isPrivate: isPrivate,
              invitedUserIds: isPrivate ? invitedIds : [],
              participants: isPrivate ? invitedIds : [],
              participantsLabel: isPrivate
                ? 'Privada · ' + (names.join(', ') || 'Papai')
                : 'Pública · QG do Papai',
            };
            if (chatRepo && typeof chatRepo.updateRoom === 'function') {
              await chatRepo.updateRoom(editId, partial);
            } else {
              await service.updateChatRoom(editId, partial);
            }
            showToast('Sala atualizada com sucesso!', 'success');
          } else {
            if (chatRepo && typeof chatRepo.createRoom === 'function') {
              await chatRepo.createRoom({
                name: name,
                isPrivate: isPrivate,
                invitedUserIds: invitedIds,
                createdByContract: syncChatSessionContract(papaiUser),
                createdByUser: papaiUser,
              });
            } else {
              await service.createChatRoom({
                name: name,
                isPrivate: isPrivate,
                invitedUserIds: invitedIds,
                createdByUser: papaiUser,
              });
            }
            showToast('Sala "' + name + '" criada!', 'success');
          }
          resetAdminRoomForm();
        } catch (err) {
          showToast(err.message || 'Erro ao salvar sala.', 'error');
        }
      });
    }

    function renderAdminChatRooms() {
      if (!adminChatRoomsList) return;
      const activeAndFixed = (adminChatRoomsCache || []).filter(function (r) {
        return r.status !== 'expired';
      });
      adminChatRoomsList.innerHTML = '';

      if (activeAndFixed.length === 0) {
        adminChatRoomsList.innerHTML =
          '<p style="margin:0;font-size:13px;color:var(--text-muted);">Nenhuma sala ativa.</p>';
        return;
      }

      activeAndFixed.forEach(function (room) {
        const row = document.createElement('div');
        row.className = 'user-row';

        const head = document.createElement('div');
        head.className = 'user-row__head';

        const left = document.createElement('div');
        const title = document.createElement('h4');
        title.className = 'user-row__name';
        title.textContent = (room.isPrivate ? '🔒 ' : room.isFixed ? '📌 ' : '🟢 ') + (room.defaultName || 'Sala');
        const meta = document.createElement('p');
        meta.className = 'user-row__meta';
        meta.textContent =
          (room.isFixed ? 'Fixa · ' : room.isPrivate ? 'Privada · ' : 'Pública · ') +
          (room.participantsLabel || '');
        left.appendChild(title);
        left.appendChild(meta);

        const openLink = document.createElement('a');
        openLink.href = './modulos/chat/chat.html?room=' + encodeURIComponent(room.id);
        openLink.className = 'btn btn--primary btn--sm tactile';
        openLink.textContent = 'Abrir chat';

        head.appendChild(left);
        head.appendChild(openLink);
        row.appendChild(head);

        if (!room.isFixed) {
          const actions = document.createElement('div');
          actions.className = 'user-row__actions';

          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'btn btn--secondary btn--sm tactile';
          editBtn.textContent = 'Editar';
          editBtn.addEventListener('click', function () {
            if (adminRoomEditId) adminRoomEditId.value = room.id;
            if (adminRoomFormTitle) adminRoomFormTitle.textContent = 'Editar sala';
            if (adminRoomNameInput) adminRoomNameInput.value = room.defaultName || '';
            if (adminRoomPrivateCheck) adminRoomPrivateCheck.checked = Boolean(room.isPrivate);
            if (adminRoomMembersWrap) adminRoomMembersWrap.hidden = !room.isPrivate;
            if (adminRoomSubmitBtn) adminRoomSubmitBtn.textContent = 'Salvar alterações';
            if (adminRoomCancelBtn) adminRoomCancelBtn.hidden = false;
            refreshAdminChatRoomsMembers(room.invitedUserIds || room.participants || []);
            if (adminRoomForm) adminRoomForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          });

          const simBtn = document.createElement('button');
          simBtn.type = 'button';
          simBtn.className = 'btn btn--secondary btn--sm tactile';
          simBtn.textContent = '⏱️ Simular 6h';
          simBtn.addEventListener('click', async function () {
            try {
              const chatRepo = global.QGChatRepository;
              if (chatRepo && typeof chatRepo.simulateRoomEmpty6Hours === 'function') {
                await chatRepo.simulateRoomEmpty6Hours(room.id);
              } else {
                await service.simulateRoomEmpty6Hours(room.id);
              }
              showToast('Sala expirada (6h vazia) e arquivada no Histórico do Papai!', 'success');
            } catch (err) {
              showToast(err.message || 'Erro ao simular expiração.', 'error');
            }
          });

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'btn btn--danger-outline btn--sm tactile';
          delBtn.textContent = pendingDeleteRoomId === room.id ? 'Confirmar?' : 'Excluir';
          delBtn.addEventListener('click', async function () {
            if (pendingDeleteRoomId !== room.id) {
              pendingDeleteRoomId = room.id;
              delBtn.textContent = 'Confirmar?';
              return;
            }
            pendingDeleteRoomId = null;
            const chatRepo = global.QGChatRepository;
            if (chatRepo && typeof chatRepo.deleteRoom === 'function') {
              await chatRepo.deleteRoom(room.id);
            } else {
              await service.deleteChatRoom(room.id);
            }
            showToast('Sala removida.', 'success');
          });

          actions.appendChild(editBtn);
          actions.appendChild(simBtn);
          actions.appendChild(delBtn);
          row.appendChild(actions);
        }

        adminChatRoomsList.appendChild(row);
      });
    }

    function renderAdminChatHistory() {
      if (!adminChatHistoryList) return;
      const byRoomId = new Map();
      (adminChatHistoryCache || []).forEach(function (entry) {
        if (entry && entry.id) byRoomId.set(entry.id, entry);
      });
      (adminChatRoomsCache || [])
        .filter(function (r) { return !r.isFixed && r.status === 'expired'; })
        .forEach(function (r) {
          if (!byRoomId.has(r.id)) byRoomId.set(r.id, r);
        });
      const expired = Array.from(byRoomId.values()).reverse();

      adminChatHistoryList.innerHTML = '';
      if (expired.length === 0) {
        adminChatHistoryList.innerHTML =
          '<p style="margin:0;font-size:13px;color:var(--text-muted);">Nenhuma sala expirada ainda. Use "⏱️ Simular 6h" em uma sala criada para testar.</p>';
        if (adminChatHistoryViewer) adminChatHistoryViewer.hidden = true;
        return;
      }

      expired.forEach(function (room) {
        const msgs =
          Array.isArray(room.messages) && room.messages.length > 0
            ? room.messages
            : (adminChatMessagesCache || []).filter(function (m) { return m.roomId === room.id; });
        const row = document.createElement('div');
        row.className = 'invite-row';

        const head = document.createElement('div');
        head.className = 'invite-row__head';

        const info = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = (room.isPrivate ? '🔒 ' : '🟢 ') + (room.defaultName || 'Sala arquivada');
        const sub = document.createElement('div');
        sub.style.fontSize = '12px';
        sub.style.color = 'var(--text-muted)';
        sub.textContent =
          'Criada por ' + (room.createdByName || 'Integrante') +
          ' · ' + msgs.length + (msgs.length === 1 ? ' mensagem arquivada' : ' mensagens arquivadas');
        info.appendChild(title);
        info.appendChild(sub);

        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className = 'btn btn--secondary btn--sm tactile';
        viewBtn.textContent = selectedHistoryRoomId === room.id ? 'Ocultar' : '👁️ Ver conversa';
        viewBtn.addEventListener('click', function () {
          selectedHistoryRoomId = selectedHistoryRoomId === room.id ? '' : room.id;
          renderAdminChatHistory();
        });

        head.appendChild(info);
        head.appendChild(viewBtn);
        row.appendChild(head);
        adminChatHistoryList.appendChild(row);
      });

      if (adminChatHistoryViewer) {
        const targetRoom = expired.find(function (r) { return r.id === selectedHistoryRoomId; });
        if (!targetRoom) {
          adminChatHistoryViewer.hidden = true;
          adminChatHistoryViewer.innerHTML = '';
          return;
        }
        const roomMsgs =
          Array.isArray(targetRoom.messages) && targetRoom.messages.length > 0
            ? targetRoom.messages
            : (adminChatMessagesCache || []).filter(function (m) {
                return m.roomId === targetRoom.id;
              });

        adminChatHistoryViewer.hidden = false;
        adminChatHistoryViewer.innerHTML = '';

        const vHead = document.createElement('div');
        vHead.style.display = 'flex';
        vHead.style.justifyContent = 'space-between';
        vHead.style.alignItems = 'center';
        vHead.style.gap = '8px';

        const vTitle = document.createElement('strong');
        vTitle.textContent = '📜 Conversa completa: ' + (targetRoom.defaultName || 'Sala');
        const vClose = document.createElement('button');
        vClose.type = 'button';
        vClose.className = 'btn btn--secondary btn--sm tactile';
        vClose.textContent = 'Fechar';
        vClose.addEventListener('click', function () {
          selectedHistoryRoomId = '';
          renderAdminChatHistory();
        });
        vHead.appendChild(vTitle);
        vHead.appendChild(vClose);
        adminChatHistoryViewer.appendChild(vHead);

        if (roomMsgs.length === 0) {
          const emptyP = document.createElement('p');
          emptyP.style.margin = '10px 0 0';
          emptyP.style.fontSize = '13px';
          emptyP.style.color = 'var(--text-muted)';
          emptyP.textContent = 'Esta sala expirou sem mensagens registradas.';
          adminChatHistoryViewer.appendChild(emptyP);
          return;
        }

        roomMsgs.forEach(function (msg) {
          const item = document.createElement('div');
          item.className = 'history-msg-row';
          const who = document.createElement('strong');
          who.style.fontSize = '13px';
          who.textContent =
            (msg.senderName || 'Integrante') +
            ' (' +
            new Date(msg.createdAt || Date.now()).toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            }) +
            ')';
          item.appendChild(who);

          if (msg.type === 'sticker' && msg.sticker) {
            const p = document.createElement('div');
            p.style.marginTop = '4px';
            p.textContent =
              '✨ Figurinha: ' +
              (msg.sticker.symbol || '') +
              ' ' +
              (msg.sticker.label || '');
            item.appendChild(p);
          } else if (msg.type === 'image') {
            const img = document.createElement('img');
            img.src = sanitizeSafeUrl(msg.mediaUrl);
            img.alt = msg.mediaLabel || 'Foto';
            img.className = 'chat-media-thumb';
            img.style.display = 'block';
            item.appendChild(img);
          } else if (msg.type === 'video') {
            const p = document.createElement('div');
            p.style.marginTop = '4px';
            p.textContent = '🎬 Vídeo: ' + (msg.mediaLabel || 'Vídeo');
            item.appendChild(p);
          } else if (msg.type === 'audio') {
            const p = document.createElement('div');
            p.style.marginTop = '4px';
            p.textContent = '🎤 Áudio (' + (msg.audioDurationSec || 1) + 's)';
            item.appendChild(p);
          } else {
            const p = document.createElement('div');
            p.style.marginTop = '4px';
            p.textContent = msg.text || '';
            item.appendChild(p);
          }
          adminChatHistoryViewer.appendChild(item);
        });
      }
    }

    function renderAdminStickers() {
      const targetMap = {
        neutro: adminStickersNeutro,
        menino: adminStickersMenino,
        menina: adminStickersMenina,
      };
      Object.keys(targetMap).forEach(function (layerKey) {
        const container = targetMap[layerKey];
        if (!container) return;
        const list = (adminStickersCache || []).filter(function (item) {
          return (item.layer || 'neutro') === layerKey;
        });
        container.innerHTML = '';
        if (list.length === 0) {
          container.innerHTML =
            '<p style="margin:0;font-size:12px;color:var(--text-muted);">Nenhum item nesta camada.</p>';
          return;
        }
        list.forEach(function (item) {
          const row = document.createElement('div');
          row.className = 'sticker-admin-item';

          const left = document.createElement('div');
          left.className = 'sticker-admin-item__left';

          const iconBox = document.createElement('div');
          iconBox.className = 'sticker-admin-item__icon';
          const safeImg = sanitizeSafeUrl(item.imageUrl);
          if (safeImg) {
            const img = document.createElement('img');
            img.src = safeImg;
            img.alt = item.label || 'Figurinha';
            iconBox.appendChild(img);
          } else {
            iconBox.textContent = item.symbol || '⭐';
          }

          const info = document.createElement('div');
          const lbl = document.createElement('strong');
          lbl.style.display = 'block';
          lbl.style.fontSize = '13px';
          lbl.textContent = item.label || 'Item';
          const kindSub = document.createElement('span');
          kindSub.style.fontSize = '11px';
          kindSub.style.color = 'var(--text-muted)';
          kindSub.textContent = item.kind === 'emoji' ? 'Emoji' : 'Figurinha · ' + (item.anim || 'pulse');
          info.appendChild(lbl);
          info.appendChild(kindSub);

          left.appendChild(iconBox);
          left.appendChild(info);

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'btn btn--danger-outline btn--sm tactile';
          delBtn.textContent = 'Excluir';
          delBtn.addEventListener('click', async function () {
            const chatRepo = global.QGChatRepository;
            if (chatRepo && typeof chatRepo.deleteStickerOrEmoji === 'function') {
              await chatRepo.deleteStickerOrEmoji(item.id);
            } else {
              await service.deleteStickerOrEmoji(item.id);
            }
            showToast('Item removido da camada.', 'success');
          });

          row.appendChild(left);
          row.appendChild(delBtn);
          container.appendChild(row);
        });
      });
    }

    if (stickerImageFile) {
      stickerImageFile.addEventListener('change', async function () {
        const file = stickerImageFile.files && stickerImageFile.files[0];
        if (!file) return;
        try {
          pendingStickerImageData = await service.compressStickerImage(file);
          if (stickerFileLabel) stickerFileLabel.textContent = '✅ Imagem pronta: ' + file.name;
          showToast('Imagem da figurinha preparada!', 'success');
        } catch (err) {
          pendingStickerImageData = '';
          showToast(err.message || 'Falha ao carregar imagem.', 'error');
        }
      });
    }

    if (adminStickerForm) {
      adminStickerForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const kind = stickerKindSelect ? stickerKindSelect.value : 'sticker';
        const layer = stickerLayerSelect ? stickerLayerSelect.value : 'neutro';
        const label = (stickerLabelInput ? stickerLabelInput.value : '').trim();
        const symbol = (stickerSymbolInput ? stickerSymbolInput.value : '').trim();
        const anim = stickerAnimSelect ? stickerAnimSelect.value : 'pulse';
        const manualUrl = (stickerUrlInput ? stickerUrlInput.value : '').trim();
        const imageUrl = pendingStickerImageData || sanitizeSafeUrl(manualUrl);

        if (!label || !symbol) {
          showToast('Preencha nome e emoji/ícone.', 'error');
          return;
        }

        const stickerPayload = {
          kind: kind,
          layer: layer,
          label: label,
          symbol: symbol,
          anim: anim,
          imageUrl: imageUrl,
        };
        const chatRepo = global.QGChatRepository;
        if (chatRepo && typeof chatRepo.addStickerOrEmoji === 'function') {
          await chatRepo.addStickerOrEmoji(stickerPayload);
        } else {
          await service.addStickerOrEmoji(stickerPayload);
        }

        pendingStickerImageData = '';
        if (stickerLabelInput) stickerLabelInput.value = '';
        if (stickerSymbolInput) stickerSymbolInput.value = '';
        if (stickerUrlInput) stickerUrlInput.value = '';
        if (stickerImageFile) stickerImageFile.value = '';
        if (stickerFileLabel) {
          stickerFileLabel.textContent = '🖼️ Ou enviar imagem local para figurinha (salva no navegador)';
        }
        showToast('Item adicionado na camada ' + layer + '!', 'success');
      });
    }

    function getOrderedUsersForAdminGallery() {
      const miguel = (currentUsers || []).find(function (u) { return u.profileKind === 'miguel'; });
      const sophia = (currentUsers || []).find(function (u) { return u.profileKind === 'sophia'; });
      const others = (currentUsers || [])
        .filter(function (u) {
          return u.profileKind !== 'miguel' && u.profileKind !== 'sophia';
        })
        .slice()
        .sort(function (a, b) {
          return String(a.displayName || a.username).localeCompare(String(b.displayName || b.username), 'pt-BR');
        });
      const ordered = [];
      if (miguel) ordered.push(miguel);
      if (sophia) ordered.push(sophia);
      return ordered.concat(others);
    }

    function refreshAdminGallerySelect() {
      if (!adminGalleryUserSelect) return;
      const previous = adminGalleryUserSelect.value;
      const ordered = getOrderedUsersForAdminGallery();
      adminGalleryUserSelect.innerHTML = '';

      ordered.forEach(function (u) {
        const opt = document.createElement('option');
        opt.value = u.id;
        opt.textContent = (u.displayName || u.username) + ' (@' + u.username + ')';
        adminGalleryUserSelect.appendChild(opt);
      });

      if (previous && ordered.some(function (u) { return u.id === previous; })) {
        adminGalleryUserSelect.value = previous;
      } else if (ordered[0]) {
        adminGalleryUserSelect.value = ordered[0].id;
      }
      renderAdminUserGallery();
    }

    async function renderAdminUserGallery() {
      if (!adminGalleryUserGrid || !adminGalleryUserSelect) return;
      const targetUserId = adminGalleryUserSelect.value;
      if (!targetUserId) {
        adminGalleryUserGrid.innerHTML =
          '<p style="grid-column:1/-1;margin:6px 0 0;font-size:13px;color:var(--text-muted);">Selecione um usuário.</p>';
        return;
      }

      const items = await service.getAdminUserGalleryItems(targetUserId);
      adminGalleryUserGrid.innerHTML = '';

      if (!items || items.length === 0) {
        adminGalleryUserGrid.innerHTML =
          '<p style="grid-column:1/-1;margin:6px 0 0;font-size:13px;color:var(--text-muted);">Este usuário ainda não possui fotos ou vídeos salvos.</p>';
        return;
      }

      items.forEach(function (item) {
        const tile = document.createElement('div');
        tile.className = 'photo-tile';

        const safeSrc = sanitizeSafeUrl(service.resolvePhotoDisplaySrc(item.url));
        if (item.type === 'video') {
          const video = document.createElement('video');
          video.className = 'photo-tile__video';
          video.controls = true;
          video.playsInline = true;
          if (safeSrc) video.src = safeSrc;
          tile.appendChild(video);
        } else {
          const img = document.createElement('img');
          img.className = 'photo-tile__thumb';
          img.src = safeSrc;
          img.alt = item.label || 'Mídia';
          img.referrerPolicy = 'no-referrer';
          tile.appendChild(img);
        }

        if (item.isHiddenForTarget) {
          const hiddenBadge = document.createElement('span');
          hiddenBadge.className = 'photo-tile__badge-hidden';
          hiddenBadge.textContent = 'Oculto para este usuário';
          tile.appendChild(hiddenBadge);
        }

        const meta = document.createElement('div');
        meta.className = 'photo-tile__meta';
        const lbl = document.createElement('span');
        lbl.textContent = (item.roomTitle || 'Mídia') + ' · ' + (item.label || '');

        const actions = document.createElement('div');
        actions.className = 'photo-tile__actions';

        const hideBtn = document.createElement('button');
        hideBtn.type = 'button';
        hideBtn.className = 'photo-tile__btn tactile';
        hideBtn.textContent = item.isHiddenForTarget ? 'Reexibir' : 'Ocultar';
        hideBtn.addEventListener('click', async function () {
          await service.toggleHideMediaForUser(item, targetUserId);
          showToast(
            item.isHiddenForTarget
              ? 'Mídia reexibida para este usuário.'
              : 'Mídia ocultada apenas para este usuário.',
            'success'
          );
          renderAdminUserGallery();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'photo-tile__btn photo-tile__btn--del tactile';
        delBtn.textContent = pendingDeleteMediaId === item.id ? 'Confirmar?' : 'Excluir';
        delBtn.addEventListener('click', async function () {
          if (pendingDeleteMediaId !== item.id) {
            pendingDeleteMediaId = item.id;
            delBtn.textContent = 'Confirmar?';
            return;
          }
          pendingDeleteMediaId = null;
          await service.deleteMediaEverywhere(item);
          showToast('Mídia excluída do sistema.', 'success');
          renderAdminUserGallery();
        });

        actions.appendChild(hideBtn);
        actions.appendChild(delBtn);
        meta.appendChild(lbl);
        meta.appendChild(actions);
        tile.appendChild(meta);
        adminGalleryUserGrid.appendChild(tile);
      });
    }

    if (adminGalleryUserSelect) {
      adminGalleryUserSelect.addEventListener('change', renderAdminUserGallery);
    }

    const adminChatRepo = global.QGChatRepository;
    if (adminChatRepo && typeof adminChatRepo.subscribeRooms === 'function') {
      adminChatRepo.subscribeRooms(function (rooms) {
        adminChatRoomsCache = rooms || [];
        renderAdminChatRooms();
        renderAdminChatHistory();
      });
      adminChatRepo.subscribeMessages(function (msgs) {
        adminChatMessagesCache = msgs || [];
        renderAdminChatHistory();
      });
      adminChatRepo.subscribeHistory(function (hist) {
        adminChatHistoryCache = hist || [];
        renderAdminChatHistory();
      });
      adminChatRepo.subscribeStickers(function (items) {
        adminStickersCache = items || [];
        renderAdminStickers();
      });
      adminChatRepo.subscribeMediaMeta(function () {
        papaiGalleryController.refresh();
        renderAdminUserGallery();
      });
    } else {
      service.subscribeToChatRooms(function (rooms) {
        adminChatRoomsCache = rooms || [];
        renderAdminChatRooms();
        renderAdminChatHistory();
      });

      service.subscribeToChatMessages(function (msgs) {
        adminChatMessagesCache = msgs || [];
        renderAdminChatHistory();
      });

      service.subscribeToStickers(function (items) {
        adminStickersCache = items || [];
        renderAdminStickers();
      });
    }

    service.subscribeToMediaLibrary(function () {
      papaiGalleryController.refresh();
      renderAdminUserGallery();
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
            ? Object.assign({}, formPermissions, {
                meet: true,
                adminMaster: true,
              })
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

  // =========================================================================
  // 3B. Página Única Dinâmica de Usuário via Firestore (usuario.html)
  // Atende Miguel, Sophia, novos usuários, duplicados e visitantes/convidados.
  // =========================================================================
  function initUserPage(service) {
    const urlParams = new URLSearchParams(global.location.search || '');
    const rawUidParam = (urlParams.get('uid') || urlParams.get('user') || urlParams.get('id') || '').trim();
    const modeParam = (urlParams.get('mode') || '').trim().toLowerCase();
    const isVisitorMode = modeParam === 'visitante' || rawUidParam === 'visitante';
    const resolvedTargetUid = isVisitorMode ? 'visitante' : rawUidParam || service.getSessionUserId() || '';

    const pageTitleEl = document.getElementById('user-page-title');
    const notFoundNotice = document.getElementById('user-not-found-notice');
    const contentWrap = document.getElementById('user-profile-content');

    const avatarFrameEl = document.getElementById('profile-avatar-frame');
    const displayNameEl = document.getElementById('profile-display-name');
    const metaLineEl = document.getElementById('profile-meta-line');
    const rankBadgeEl = document.getElementById('profile-rank-badge');
    const respBadgeEl = document.getElementById('user-responsible-badge');
    const heroActionsEl = document.getElementById('user-hero-actions');

    const approvalsCard = document.getElementById('user-approvals-card');
    const approvalsSubtitle = document.getElementById('user-approvals-subtitle');
    const approvalsListEl = document.getElementById('user-approvals-list');

    const meetCompactBtn = document.getElementById('user-meet-compact-btn');
    const meetDrawerEl = document.getElementById('user-meet-expand-drawer');
    const userDirectMeetController = bindDirectMeetAdminBlock(service, {
      compactBtn: meetCompactBtn,
      compactStatusEl: document.getElementById('user-meet-compact-status'),
      drawerEl: meetDrawerEl,
      closeBtn: document.getElementById('user-meet-close-btn'),
      subtitleEl: document.getElementById('user-meet-admin-subtitle'),
      toggleBtn: document.getElementById('user-direct-meet-toggle'),
      enterLink: document.getElementById('user-direct-meet-enter'),
      form: document.getElementById('user-direct-meet-form'),
      urlInput: document.getElementById('user-direct-meet-url'),
    });

    const meetBannerEl = document.getElementById('profile-meet-banner');
    const meetSubtitleEl = document.getElementById('profile-meet-subtitle');
    const shortcutsRow = document.getElementById('user-shortcuts-row');
    const chatLink = document.getElementById('user-chat-link');

    const devModulesSection = document.getElementById('user-dev-modules-section');
    const devModeBanner = document.getElementById('user-dev-mode-banner');
    const devModulesGrid = document.getElementById('user-dev-modules-grid');
    const userModuleInfoEls = {
      cardEl: document.getElementById('user-module-info-card'),
      iconEl: document.getElementById('user-module-info-icon'),
      titleEl: document.getElementById('user-module-info-title'),
      tagEl: document.getElementById('user-module-info-tag'),
      textEl: document.getElementById('user-module-info-text'),
      closeBtn: document.getElementById('user-module-info-close'),
    };

    const missionEl = document.getElementById('user-daily-mission');
    const callPapaiBtn = document.getElementById('btn-call-papai');

    const userBrawlPassCard = document.getElementById('user-brawl-pass-card');
    const userBrawlPassForm = document.getElementById('user-brawl-pass-form');
    const userBrawlPassInput = document.getElementById('user-brawl-pass-input');

    const userInviteCard = document.getElementById('user-invite-card');
    const userInviteForm = document.getElementById('user-create-invite-form');
    const userInviteHintInput = document.getElementById('user-invite-guest-hint');
    const userLatestInviteBox = document.getElementById('user-latest-invite-box');
    const userLatestInviteCode = document.getElementById('user-latest-invite-code');
    const userLinkTestInvite = document.getElementById('user-link-test-invite');
    const userInvitesList = document.getElementById('user-invites-list');

    const quickControlsCard = document.getElementById('user-quick-controls-card');
    const quickMeetWrap = document.getElementById('user-quick-meet-wrap');
    const quickMeetActiveInput = document.getElementById('user-quick-meet-active');
    const quickMissionForm = document.getElementById('user-quick-mission-form');
    const quickMissionInput = document.getElementById('user-quick-mission-input');

    let currentConfig = null;
    let currentUser = null;
    let fetchedFallbackUser = null;
    let allUsersCache = [];
    let defaultGallery = [];
    let currentChatRooms = [];
    let currentInvites = [];

    function createVisitorProfile() {
      return {
        id: 'visitante',
        profileKind: 'visitante',
        username: 'visitante',
        displayName: 'Visitante do QG',
        sex: 'Masculino',
        rank: 'Recruta',
        approvalStatus: 'approved',
        isVisitor: true,
        permissions: {
          chat: false,
          jogos: true,
          createRooms: false,
          inviteUsers: false,
          approvePending: false,
          configBrawlPassword: false,
          toggleMeet: false,
          editMission: false,
        },
      };
    }

    bindOnlinePresenceBar(service, function () {
      return currentUser && !currentUser.isVisitor ? currentUser : null;
    });

    const userEditProfileController = bindProfileEditLayer(
      service,
      {
        toggleBtn: document.getElementById('btn-toggle-edit-profile'),
        closeBtn: document.getElementById('btn-close-edit-profile'),
        layerEl: document.getElementById('profile-edit-layer'),
        displayNameForm: document.getElementById('user-displayname-form'),
        displayNameInput: document.getElementById('user-displayname-input'),
        defaultGalleryGrid: document.getElementById('user-default-gallery-grid'),
        privateFileInput: document.getElementById('user-private-photo-file'),
        privateGalleryGrid: document.getElementById('user-private-gallery-grid'),
      },
      function () { return currentUser && !currentUser.isVisitor ? currentUser : null; },
      function () { return defaultGallery; }
    );

    const userGalleryController = bindGalleryLayer(
      service,
      {
        toggleBtn: document.getElementById('btn-toggle-gallery'),
        closeBtn: document.getElementById('btn-close-gallery'),
        layerEl: document.getElementById('profile-gallery-layer'),
        profileGrid: document.getElementById('profile-gal-profile-grid'),
        chatTabsEl: document.getElementById('profile-gal-chat-tabs'),
        chatGrid: document.getElementById('profile-gal-chat-grid'),
        otherGrid: document.getElementById('profile-gal-other-grid'),
      },
      function () { return currentUser && !currentUser.isVisitor ? currentUser : null; }
    );

    const userChatRoomsController = bindChatRoomsSection(service, {
      cardEl: document.getElementById('user-chat-rooms-card'),
      activeContainer: document.getElementById('user-active-chat-rooms'),
      fixedContainer: document.getElementById('user-fixed-chat-rooms'),
      previewEl: document.getElementById('user-chat-room-preview'),
      openCreateBtn: document.getElementById('btn-user-open-create-room'),
      createLayer: document.getElementById('user-create-room-layer'),
      createForm: document.getElementById('user-create-room-form'),
      roomNameInput: document.getElementById('user-room-name-input'),
      privateCheck: document.getElementById('user-room-private-check'),
      membersWrap: document.getElementById('user-room-members-wrap'),
      membersGrid: document.getElementById('user-room-members-grid'),
      cancelCreateBtn: document.getElementById('btn-user-cancel-create-room'),
    });

    function renderUserApprovals() {
      if (!approvalsCard || !approvalsListEl || !currentUser || currentUser.isVisitor) {
        if (approvalsCard) approvalsCard.hidden = true;
        return;
      }

      const perms = currentUser.permissions || {};
      const isResponsible =
        (Boolean(currentUser.isResponsible) || Boolean(perms.approvePending)) &&
        Boolean(currentUser.responsibleFor);
      const pendingUsers = (allUsersCache || []).filter(function (u) {
        return u.approvalStatus === 'pending' && service.canUserApprovePending(currentUser, u);
      });

      const showApprovals = (currentUser.rank === 'General' || isResponsible) && pendingUsers.length > 0;
      approvalsCard.hidden = !showApprovals;
      if (!showApprovals) {
        approvalsListEl.innerHTML = '';
        return;
      }

      if (approvalsSubtitle && currentUser.responsibleFor) {
        approvalsSubtitle.textContent =
          'Pedidos vinculados a ' + formatChildLabel(currentUser.responsibleFor) + ' aguardando liberação';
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

    function renderUserInvites() {
      if (!userInvitesList || !currentUser || currentUser.isVisitor) return;
      const mine = (currentInvites || [])
        .filter(function (inv) {
          if (inv.createdByUserId && inv.createdByUserId === currentUser.id) return true;
          if (currentUser.profileKind === 'miguel' || currentUser.profileKind === 'sophia') {
            return inv.createdByKind === currentUser.profileKind;
          }
          return inv.createdByName === currentUser.displayName;
        })
        .slice()
        .reverse();

      if (mine.length === 0) {
        userInvitesList.innerHTML =
          '<p style="margin:0;font-size:13px;color:var(--text-muted);">Nenhum convite gerado ainda.</p>';
        return;
      }

      userInvitesList.innerHTML = mine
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

    function renderQuickControls() {
      if (!quickControlsCard || !currentUser || currentUser.isVisitor || !currentConfig) {
        if (quickControlsCard) quickControlsCard.hidden = true;
        return;
      }
      const perms = currentUser.permissions || {};
      const canMission = Boolean(perms.editMission);

      quickControlsCard.hidden = !canMission;
      if (quickMissionForm) quickMissionForm.hidden = !canMission;

      if (quickMissionInput && document.activeElement !== quickMissionInput) {
        quickMissionInput.value = currentConfig.dailyMission || '';
      }
    }

    function renderMeetAndModules() {
      if (!currentConfig) return;
      if (missionEl) {
        missionEl.textContent = currentConfig.dailyMission || 'Divirta-se com segurança no QG!';
      }

      const isVisitor = Boolean(currentUser && currentUser.isVisitor);
      const perms = (currentUser && currentUser.permissions) || {};
      const canToggleMeet = Boolean(currentUser && !isVisitor && perms.toggleMeet);
      const allowChat = Boolean(currentUser && !isVisitor && perms.chat !== false);

      if (meetCompactBtn) {
        meetCompactBtn.hidden = !canToggleMeet;
        if (canToggleMeet) {
          userDirectMeetController.sync(currentConfig);
        } else {
          userDirectMeetController.setOpen(false);
        }
      }

      const showMeetBanner = Boolean(currentUser && !canToggleMeet && currentConfig.meetActive);
      if (meetBannerEl) {
        meetBannerEl.hidden = !showMeetBanner;
        if (showMeetBanner) {
          meetBannerEl.href = sanitizeSafeUrl(currentConfig.meetUrl) || 'https://meet.google.com/new';
          if (meetSubtitleEl) meetSubtitleEl.textContent = 'Papai tá ON · Entrar';
        }
      }

      if (chatLink) {
        chatLink.hidden = !allowChat;
        chatLink.href = './modulos/chat/chat.html';
      }

      if (shortcutsRow) {
        const meetVisible = canToggleMeet || showMeetBanner;
        const visibleCount = (meetVisible ? 1 : 0) + (allowChat ? 1 : 0);
        shortcutsRow.hidden = visibleCount === 0;
        shortcutsRow.classList.toggle('shortcuts-row--single', visibleCount === 1);
      }

      renderDevModulesSection(
        service,
        currentConfig,
        devModulesSection,
        devModeBanner,
        devModulesGrid,
        Boolean(currentUser),
        currentUser,
        userModuleInfoEls
      );
      renderQuickControls();
    }

    function resolveActiveUserFromSources() {
      if (isVisitorMode) return createVisitorProfile();
      if (!resolvedTargetUid) return null;

      let match = (allUsersCache || []).find(function (u) {
        return u.id === resolvedTargetUid && u.approvalStatus !== 'pending';
      }) || null;

      if (!match && (resolvedTargetUid === 'miguel' || resolvedTargetUid === 'sophia')) {
        match = (allUsersCache || []).find(function (u) {
          return u.profileKind === resolvedTargetUid && u.approvalStatus !== 'pending';
        }) || null;
      }

      if (!match && fetchedFallbackUser && fetchedFallbackUser.approvalStatus !== 'pending') {
        match = fetchedFallbackUser;
      }

      if (match && match.profileKind === 'papai') {
        // Caso o Papai abra usuario.html sem uid específico, prioriza o primeiro integrante não-admin
        const altUser = (allUsersCache || []).find(function (u) {
          return u.profileKind !== 'papai' && u.approvalStatus === 'approved';
        });
        return altUser || null;
      }

      return match;
    }

    function renderUserPage() {
      currentUser = resolveActiveUserFromSources();

      if (!currentUser) {
        if (notFoundNotice) notFoundNotice.hidden = false;
        if (contentWrap) contentWrap.hidden = true;
        return;
      }

      if (notFoundNotice) notFoundNotice.hidden = true;
      if (contentWrap) contentWrap.hidden = false;

      const isVisitor = Boolean(currentUser.isVisitor);
      const perms = currentUser.permissions || {};

      if (!isVisitor) {
        service.setUserOnline(currentUser);
        syncChatSessionContract(currentUser);
      }

      const displayLabel = currentUser.displayName || currentUser.username || 'Integrante';
      document.title = displayLabel + ' — QG do Papai';
      if (pageTitleEl) {
        pageTitleEl.textContent = isVisitor ? 'Visitante do QG' : 'Quartel de ' + displayLabel;
      }

      renderAvatarContent(avatarFrameEl, currentUser, service);
      if (displayNameEl) displayNameEl.textContent = displayLabel;
      if (metaLineEl) {
        metaLineEl.textContent = isVisitor
          ? 'Acesso de visitante · Visualização limitada'
          : '@' + currentUser.username + ' · ' + (currentUser.sex || '');
      }
      if (rankBadgeEl) {
        rankBadgeEl.textContent = isVisitor ? 'Visitante' : '★ ' + currentUser.rank;
        rankBadgeEl.className = 'rank-tag ' + getRankClass(currentUser.rank);
      }
      if (respBadgeEl) {
        if (!isVisitor && (currentUser.isResponsible || perms.approvePending) && currentUser.responsibleFor) {
          respBadgeEl.hidden = false;
          respBadgeEl.textContent = 'Responsável por ' + formatChildLabel(currentUser.responsibleFor);
        } else {
          respBadgeEl.hidden = true;
        }
      }

      if (heroActionsEl) heroActionsEl.hidden = isVisitor;

      if (callPapaiBtn) callPapaiBtn.hidden = isVisitor;

      const chatRoomsCard = document.getElementById('user-chat-rooms-card');
      if (chatRoomsCard && isVisitor) {
        chatRoomsCard.hidden = true;
      }

      if (userInviteCard) {
        userInviteCard.hidden = isVisitor || !Boolean(perms.inviteUsers);
      }
      if (userBrawlPassCard) {
        const allowBrawl = !isVisitor && Boolean(perms.configBrawlPassword);
        userBrawlPassCard.hidden = !allowBrawl;
        if (allowBrawl && userBrawlPassInput && document.activeElement !== userBrawlPassInput) {
          userBrawlPassInput.value = currentUser.brawlPassword || '';
        }
      }

      renderUserApprovals();
      renderMeetAndModules();
      if (!isVisitor) {
        userEditProfileController.refresh();
        userGalleryController.refresh();
        userChatRoomsController.render(currentChatRooms, currentUser, allUsersCache);
        renderUserInvites();
      }
    }

    if (!isVisitorMode && resolvedTargetUid && typeof service.fetchUserByIdWithFallback === 'function') {
      service.fetchUserByIdWithFallback(resolvedTargetUid).then(function (u) {
        fetchedFallbackUser = u || null;
        renderUserPage();
      });
    }

    service.subscribeToConfig(function (config) {
      currentConfig = config;
      renderMeetAndModules();
    });

    service.subscribeToDefaultGallery(function (photos) {
      defaultGallery = photos || [];
      userEditProfileController.refresh();
    });

    const userChatRepo = global.QGChatRepository;
    if (userChatRepo && typeof userChatRepo.subscribeRooms === 'function') {
      userChatRepo.subscribeRooms(function (rooms) {
        currentChatRooms = rooms || [];
        if (currentUser && !currentUser.isVisitor) {
          userChatRoomsController.render(currentChatRooms, currentUser, allUsersCache);
        }
      });
    } else {
      service.subscribeToChatRooms(function (rooms) {
        currentChatRooms = rooms || [];
        if (currentUser && !currentUser.isVisitor) {
          userChatRoomsController.render(currentChatRooms, currentUser, allUsersCache);
        }
      });
    }

    service.subscribeToMediaLibrary(function () {
      userGalleryController.refresh();
    });
    if (userChatRepo && typeof userChatRepo.subscribeMediaMeta === 'function') {
      userChatRepo.subscribeMediaMeta(function () {
        userGalleryController.refresh();
      });
    }

    service.subscribeToInvites(function (invites) {
      currentInvites = invites || [];
      renderUserInvites();
    });

    service.subscribeToUsers(function (users) {
      allUsersCache = users || [];
      renderUserPage();
    });

    if (userBrawlPassInput) {
      userBrawlPassInput.addEventListener('input', function () {
        userBrawlPassInput.value = userBrawlPassInput.value
          .replace(/[^a-zA-Z0-9]/g, '')
          .toUpperCase()
          .slice(0, 4);
      });
    }

    if (userBrawlPassForm) {
      userBrawlPassForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!currentUser || currentUser.isVisitor) return;
        const code = String(userBrawlPassInput ? userBrawlPassInput.value : '')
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

    if (userInviteForm) {
      userInviteForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!currentUser || currentUser.isVisitor) return;
        const invite = await service.createInvite({
          createdByUserId: currentUser.id,
          createdByKind: currentUser.profileKind || 'outro',
          createdByName: currentUser.displayName,
          guestHintName: userInviteHintInput ? userInviteHintInput.value : '',
        });
        if (userInviteHintInput) userInviteHintInput.value = '';
        if (userLatestInviteBox && userLatestInviteCode && userLinkTestInvite) {
          userLatestInviteCode.textContent = invite.code;
          userLinkTestInvite.href = 'index.html?convite=' + encodeURIComponent(invite.code);
          userLatestInviteBox.hidden = false;
        }
        showToast('Convite ' + invite.code + ' gerado!', 'success');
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

    if (callPapaiBtn) {
      callPapaiBtn.addEventListener('click', async function () {
        if (!currentUser || currentUser.isVisitor) return;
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
  // 4. Módulo de Chat Isolado em ./modulos/chat/ (chat.html + js/chat.js)
  // =========================================================================


  // =========================================================================
  // 5. Controlador da Página de Validação (Versão mais recente no topo)
  // =========================================================================
  function initValidationPage(service) {
    const accordionContainer = document.getElementById('qa-accordion-container');
    const countOkEl = document.getElementById('qa-count-ok');
    const countErrEl = document.getElementById('qa-count-err');
    const countPendingEl = document.getElementById('qa-count-pending');
    const previewEl = document.getElementById('qa-log-preview');
    const copyBtn = document.getElementById('qa-copy-log-btn');
    const saveTxtBtn = document.getElementById('qa-save-txt-btn');
    const resetBtn = document.getElementById('qa-reset-btn');

    const urlParams = new URLSearchParams(global.location.search || '');
    const focusVerParam = (urlParams.get('ver') || '').trim();
    const focusSubParam = (urlParams.get('sub') || '').trim();
    const focusItemParam = (urlParams.get('item') || '').trim();
    let hasScrolledToFocusItem = false;

    let itemsCache = [];
    const openLayers = new Set([
      'versao_2_0',
      'v2_layout_estrutura',
      'v2_usuarios_permissoes',
      'v2_modulos_qg',
    ]);
    if (focusVerParam) openLayers.add(focusVerParam);
    if (focusSubParam) openLayers.add(focusSubParam);
    let confirmResetArmed = false;

    function resolveItemVersionGroup(item) {
      if (item.versionGroup) return item.versionGroup;
      if (item.moduleGroup === 'modulo_4') return 'versao_2_0';
      return 'versao_1_0';
    }

    function resolveItemSubGroup(item) {
      if (item.subGroup) return item.subGroup;
      if (item.moduleGroup === 'modulo_4') return 'v2_layout_estrutura';
      if (item.moduleGroup === 'modulo_1') return 'modulo_1';
      if (item.moduleGroup === 'modulo_3') return 'modulo_3';
      return 'modulo_2';
    }

    function buildErrorPrompt(items) {
      const broken = (items || []).filter(function (i) { return i.status === 'error'; });
      if (broken.length === 0) return '';
      const lines = [
        'LOG DE CORREÇÕES — QG DO PAPAI (versao_v2.1)',
        'Por favor, corrija os itens marcados com problema na validação:',
        '',
      ];
      broken.forEach(function (item, idx) {
        const note = (item.note || '').trim() || 'Sem observação adicional.';
        const modLabel =
          resolveItemVersionGroup(item) === 'versao_2_0'
            ? 'Versão 2.0'
            : item.moduleGroup === 'modulo_1'
            ? 'Versão 1.0 · Módulo 1.0'
            : item.moduleGroup === 'modulo_3'
            ? 'Versão 1.0 · Módulo 3.0'
            : 'Versão 1.0 · Módulo 2.0 (' + (item.subversion || '2.0') + ')';
        lines.push(idx + 1 + '. [' + modLabel + '] ' + item.title);
        lines.push('   - Erro: ' + note);
      });
      return lines.join('\n');
    }

    function buildFullTxtLog(items) {
      const errorText = buildErrorPrompt(items);
      if (errorText) return errorText;
      const lines = [
        'RELATÓRIO DE VALIDAÇÃO — QG DO PAPAI (versao_v2.1)',
        'Data: ' + new Date().toLocaleString('pt-BR'),
        'Modo de dados: ' +
          (service.isFirestoreActive && service.isFirestoreActive()
            ? 'Firebase Firestore (qgdopapai-com-br) + Cache Local'
            : 'LocalStorage'),
        '',
      ];
      (items || []).forEach(function (item, idx) {
        const statusLabel = item.status === 'ok' ? 'OK' : item.status === 'error' ? 'PROBLEMA' : 'PENDENTE';
        lines.push((idx + 1) + '. [' + statusLabel + '] ' + item.title);
        if (item.note) lines.push('   Obs: ' + item.note);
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

    function createValidationItemCard(item) {
      const isOk = item.status === 'ok';
      const isErr = item.status === 'error';
      const isFocused = Boolean(focusItemParam && focusItemParam === item.id);

      const card = document.createElement('div');
      card.id = 'qa-item-' + item.id;
      card.className =
        'qa-item' +
        (isOk ? ' qa-item--ok' : isErr ? ' qa-item--error' : '') +
        (isFocused ? ' qa-item--focused' : '');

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
      return card;
    }

    function renderAccordions(items) {
      itemsCache = items || [];
      updateSummaryAndPreview(itemsCache);
      if (!accordionContainer) return;

      // Versão mais recente sempre no topo (Versão 2.0 primeiro, Versão 1.0 congelada abaixo)
      const versionStructure = [
        {
          key: 'versao_2_0',
          title: 'Versão 2.0 — Hub Modular, Usuário Único & Módulos (versao_v2.1)',
          subtitle: 'Entrega atual no topo · Numeração sequencial dentro da Versão 2.0',
          note: 'Atualização versao_v2.1: Google Meet padronizado em 1º lugar (Chat em 2º) com expansão em cascata, Jogos movido para Módulos do QG com aviso explicativo amigável, limpeza do Lobby, painel de administração por módulo (Estágio, Ativação e Validação) e Versão 1.0 congelada.',
          subGroups: [
            {
              key: 'v2_layout_estrutura',
              title: 'Módulo 1.2 — Layout, Meet Compacto, Ordem dos Botões & Lobby Limpo',
              subtitle: 'Google Meet 1º + Chat 2º uniformes, expansão em cascata, Jogos em Módulos e limpeza do Lobby',
              note: '',
            },
            {
              key: 'v2_usuarios_permissoes',
              title: 'Módulo 2.1 — Usuários, Patentes, Exceções & Permissões',
              subtitle: 'Firestore qgdopapai-com-br, Patentes com 2 modos de salvar, Aprovações no topo e Modo Desenvolvedor',
              note: '',
            },
            {
              key: 'v2_modulos_qg',
              title: 'Módulo 4.1 — Módulos do QG (Jogos, Financeiro, Escolares, Tarefas e Rotinas)',
              subtitle: 'Controle de estágio, ativação para usuários e link direto de validação por módulo',
              note: '',
            },
          ],
        },
        {
          key: 'versao_1_0',
          title: 'Versão 1.0 — Base Original (Módulos 1.0, 2.0 e 3.0)',
          subtitle: 'Módulos anteriores preservados integralmente dentro da Versão 1.0',
          note: '',
          subGroups: [
            {
              key: 'modulo_1',
              title: 'Módulo 1.0 — Layout, Design & Identidade Visual',
              subtitle: 'Logotipos oficiais, Google Meet, atalhos, rodapés e Mobile-First',
              note: '',
            },
            {
              key: 'modulo_2',
              title: 'Módulo 2.0 — Usuários, Patentes & Permissões (2.4)',
              subtitle: 'Meet direto no Lobby/Admin, Editar Perfil organizado, Salas de Chat Ativas + 3 salas fixas, Brawl Stars e permissões',
              note: 'Atualização 2.4 (sobre 2.0 + 2.1 + 2.2 + 2.3): controle direto do Meet no Lobby/Admin do Papai (link, ligado verde/desligado cinza e entrar), Meet oculto nos usuários quando desligado, card limpo com Editar Perfil/Foto em camada organizada e Salas de Chat Ativas + 3 salas fixas (Família, Miguel/Papai, Sophia/Papai).',
            },
            {
              key: 'modulo_3',
              title: 'Módulo 3.0 — Chat Isolado, Firebase & Deploy FTP',
              subtitle: 'Deploy FTP automático, chat isolado, Firebase em tempo real e Galeria',
              note: 'Histórico v1.4: GitHub Pages ficou pendente/deixado para depois; deploy automático via FTP configurado para o domínio oficial (qgdopapai.com.br) na branch main.',
            },
          ],
        },
      ];

      const groupedBySub = new Map();
      itemsCache.forEach(function (item) {
        const subKey = resolveItemSubGroup(item);
        if (!groupedBySub.has(subKey)) groupedBySub.set(subKey, []);
        groupedBySub.get(subKey).push(item);
      });

      accordionContainer.innerHTML = '';

      versionStructure.forEach(function (ver) {
        const versionItems = ver.subGroups.reduce(function (acc, sg) {
          return acc.concat(groupedBySub.get(sg.key) || []);
        }, []);
        const okInVersion = versionItems.filter(function (i) { return i.status === 'ok'; }).length;
        const allVersionOk = versionItems.length > 0 && okInVersion === versionItems.length;
        const isVerOpen = openLayers.has(ver.key);

        const verLayer = document.createElement('article');
        verLayer.className =
          'qa-version-layer' +
          (isVerOpen ? ' is-open' : '') +
          (allVersionOk ? ' is-all-ok' : '');

        const verHeader = document.createElement('button');
        verHeader.type = 'button';
        verHeader.className = 'qa-version-header tactile';
        verHeader.setAttribute('aria-expanded', isVerOpen ? 'true' : 'false');

        const verLeft = document.createElement('div');
        const verH2 = document.createElement('h2');
        verH2.className = 'qa-version-header__title';
        verH2.textContent = ver.title;

        const verSub = document.createElement('p');
        verSub.className = 'qa-version-header__sub';
        verSub.textContent = allVersionOk
          ? 'Tudo funcionando nesta versão!'
          : ver.subtitle;

        verLeft.appendChild(verH2);
        verLeft.appendChild(verSub);

        const verRight = document.createElement('div');
        verRight.className = 'qa-version-header__right';

        const verCount = document.createElement('span');
        verCount.className = 'qa-version-count';
        verCount.textContent = okInVersion + '/' + versionItems.length;

        verRight.appendChild(verCount);
        verRight.insertAdjacentHTML(
          'beforeend',
          '<svg class="qa-chevron" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
        );

        verHeader.appendChild(verLeft);
        verHeader.appendChild(verRight);
        verHeader.addEventListener('click', function () {
          if (openLayers.has(ver.key)) openLayers.delete(ver.key);
          else openLayers.add(ver.key);
          verLayer.classList.toggle('is-open', openLayers.has(ver.key));
          verHeader.setAttribute('aria-expanded', openLayers.has(ver.key) ? 'true' : 'false');
        });

        const verBody = document.createElement('div');
        verBody.className = 'qa-version-body';

        if (ver.note) {
          const noteBox = document.createElement('p');
          noteBox.className = 'qa-subversion-note';
          noteBox.textContent = ver.note;
          verBody.appendChild(noteBox);
        }

        const nestedStack = document.createElement('div');
        nestedStack.className = 'qa-nested-stack';

        ver.subGroups.forEach(function (sg) {
          const groupItems = groupedBySub.get(sg.key) || [];
          const okInGroup = groupItems.filter(function (i) { return i.status === 'ok'; }).length;
          const allOk = groupItems.length > 0 && okInGroup === groupItems.length;
          const isSubOpen = openLayers.has(sg.key);

          const subLayer = document.createElement('section');
          subLayer.className =
            'qa-sub-layer' +
            (isSubOpen ? ' is-open' : '') +
            (allOk ? ' is-all-ok' : '');

          const subHeader = document.createElement('button');
          subHeader.type = 'button';
          subHeader.className = 'qa-sub-header tactile';
          subHeader.setAttribute('aria-expanded', isSubOpen ? 'true' : 'false');

          const subLeft = document.createElement('div');
          const subH3 = document.createElement('h3');
          subH3.className = 'qa-sub-header__title';
          subH3.textContent = sg.title;

          const subP = document.createElement('p');
          subP.className = 'qa-sub-header__sub';
          subP.textContent = allOk ? 'Tudo funcionando nesta área!' : sg.subtitle;

          subLeft.appendChild(subH3);
          subLeft.appendChild(subP);

          const subRight = document.createElement('div');
          subRight.className = 'qa-version-header__right';

          const subCount = document.createElement('span');
          subCount.className = 'qa-version-count';
          subCount.textContent = okInGroup + '/' + groupItems.length;

          subRight.appendChild(subCount);
          subRight.insertAdjacentHTML(
            'beforeend',
            '<svg class="qa-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
          );

          subHeader.appendChild(subLeft);
          subHeader.appendChild(subRight);
          subHeader.addEventListener('click', function () {
            if (openLayers.has(sg.key)) openLayers.delete(sg.key);
            else openLayers.add(sg.key);
            subLayer.classList.toggle('is-open', openLayers.has(sg.key));
            subHeader.setAttribute('aria-expanded', openLayers.has(sg.key) ? 'true' : 'false');
          });

          const subBody = document.createElement('div');
          subBody.className = 'qa-sub-body';

          if (sg.note) {
            const sgNote = document.createElement('p');
            sgNote.className = 'qa-subversion-note';
            sgNote.textContent = sg.note;
            subBody.appendChild(sgNote);
          }

          const listDiv = document.createElement('div');
          listDiv.className = 'qa-list';
          groupItems.forEach(function (item) {
            listDiv.appendChild(createValidationItemCard(item));
          });

          subBody.appendChild(listDiv);
          subLayer.appendChild(subHeader);
          subLayer.appendChild(subBody);
          nestedStack.appendChild(subLayer);
        });

        verBody.appendChild(nestedStack);
        verLayer.appendChild(verHeader);
        verLayer.appendChild(verBody);
        accordionContainer.appendChild(verLayer);
      });

      if (focusItemParam && !hasScrolledToFocusItem) {
        hasScrolledToFocusItem = true;
        const targetCard = document.getElementById('qa-item-' + focusItemParam);
        if (targetCard) {
          setTimeout(function () {
            targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 80);
        }
      }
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
          showToast('Nenhum item marcado com problema! Tudo certo na versao_v2.1.', 'success');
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

    if (saveTxtBtn) {
      saveTxtBtn.addEventListener('click', async function () {
        const logs = await service.getValidationLogs();
        const content = buildFullTxtLog(logs);
        try {
          const res = await fetch('core/php/salvar-log.php', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({
              version: 'versao_v2.1',
              content: content,
            }),
          });
          const ct = res.headers.get('content-type') || '';
          if (res.ok && ct.indexOf('application/json') !== -1) {
            const data = await res.json();
            if (data && data.ok) {
              showToast('Log salvo no servidor em ' + (data.url || './assets/logs/'), 'success');
              return;
            }
          }
        } catch (err) {
          // Segue para download local .txt
        }

        const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'log_versao_v2.1.txt';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        showToast('Arquivo log_versao_v2.1.txt baixado localmente.', 'success');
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
    else if (page === 'user') initUserPage(service);
    else if (page === 'validation') initValidationPage(service);
  });
})(window);
