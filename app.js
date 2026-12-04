/**
 * QG do Papai — Controladores de Interface (Vanilla JS)
 *
 * Toda persistência passa exclusivamente por window.QGDataService
 * (definido em firebase-service.js), mantendo a UI desacoplada do storage.
 */

(function (global) {
  'use strict';

  const AVATAR_MAP = {
    papai: '🧔',
    menino: '👦',
    menina: '👧',
    estrela: '⭐',
    robo: '🤖',
    coroa: '👑',
  };

  const ROLE_LABELS = {
    admin: 'Administrador',
    filho: 'Filho(a)',
    convidado: 'Convidado',
  };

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
    }, 3200);
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatPermissionsSummary(perms) {
    const active = [];
    if (perms && perms.chat) active.push('Chat');
    if (perms && perms.jogos) active.push('Jogos');
    if (perms && perms.meet) active.push('Meet');
    if (perms && perms.admin) active.push('Sala de Comando');
    return active.length > 0 ? active.join(' · ') : 'Sem permissões ativas';
  }

  // =========================================================================
  // 1. Controlador da Home (index.html)
  // =========================================================================
  function initHomePage(service) {
    const missionEl = document.getElementById('home-daily-mission');
    const meetBannerEl = document.getElementById('home-meet-banner');
    const meetTitleEl = document.getElementById('home-meet-title');
    const meetSubtitleEl = document.getElementById('home-meet-subtitle');
    const sealEl = document.getElementById('home-family-seal');
    const messageEl = document.getElementById('home-family-message');
    const photoSlotEl = document.getElementById('home-family-photo-slot');
    const photoFallbackEl = document.getElementById('home-family-photo-fallback');

    function renderHomeConfig(config) {
      if (!config) return;

      if (missionEl) {
        missionEl.textContent = config.dailyMission || 'Espalhar alegria no QG!';
      }

      if (meetBannerEl) {
        meetBannerEl.href = config.meetUrl || 'https://meet.google.com/new';
        if (config.meetActive) {
          meetBannerEl.classList.remove('meet-banner--standby');
          if (meetTitleEl) meetTitleEl.textContent = 'Papai tá ON no Google Meet 🎥';
          if (meetSubtitleEl) {
            meetSubtitleEl.textContent = 'Toque aqui para entrar direto na sala de vídeo da família';
          }
        } else {
          // Na Versão 1.0 o banner permanece visível para validação visual e testes
          meetBannerEl.classList.add('meet-banner--standby');
          if (meetTitleEl) meetTitleEl.textContent = 'Papai tá ON no Google Meet 🎥';
          if (meetSubtitleEl) {
            meetSubtitleEl.textContent =
              'Visível para testes (v1.0) · Desativado na Sala de Comando';
          }
        }
      }

      if (sealEl && config.familySeal) {
        sealEl.textContent = config.familySeal;
      }

      if (messageEl && config.familyMessage) {
        messageEl.textContent = config.familyMessage;
      }

      if (photoSlotEl && photoFallbackEl) {
        const existingImg = photoSlotEl.querySelector('img.family-photo-img');
        if (existingImg) existingImg.remove();

        const photoUrl = (config.familyPhotoUrl || '').trim();
        if (photoUrl) {
          const img = document.createElement('img');
          img.src = photoUrl;
          img.alt = 'Foto oficial da família QG do Papai';
          img.className = 'family-photo-img';
          img.referrerPolicy = 'no-referrer';
          img.addEventListener('load', function () {
            photoFallbackEl.style.display = 'none';
          });
          img.addEventListener('error', function () {
            img.remove();
            photoFallbackEl.style.display = 'flex';
          });
          photoSlotEl.appendChild(img);
        } else {
          photoFallbackEl.style.display = 'flex';
        }
      }
    }

    service.subscribeToConfig(renderHomeConfig);
  }

  // =========================================================================
  // 2. Controlador da Sala de Comando (sala-de-comando.html)
  // =========================================================================
  function initAdminPage(service) {
    const configForm = document.getElementById('admin-config-form');
    const meetActiveInput = document.getElementById('config-meet-active');
    const meetHintEl = document.getElementById('admin-meet-status-hint');
    const meetUrlInput = document.getElementById('config-meet-url');
    const dailyMissionInput = document.getElementById('config-daily-mission');
    const familyPhotoInput = document.getElementById('config-family-photo');

    const userForm = document.getElementById('admin-user-form');
    const userIdInput = document.getElementById('user-id');
    const userNameInput = document.getElementById('user-name');
    const userRoleSelect = document.getElementById('user-role');
    const userPinInput = document.getElementById('user-pin');
    const userAvatarInput = document.getElementById('user-avatar');
    const avatarPicker = document.getElementById('avatar-picker');
    const permChat = document.getElementById('perm-chat');
    const permJogos = document.getElementById('perm-jogos');
    const permMeet = document.getElementById('perm-meet');
    const permAdmin = document.getElementById('perm-admin');
    const userSubmitBtn = document.getElementById('user-submit-btn');
    const userResetBtn = document.getElementById('user-form-reset-btn');
    const usersListEl = document.getElementById('users-list');
    const usersCountSubtitle = document.getElementById('users-count-subtitle');

    let pendingDeleteId = null;
    const revealedPins = new Set();
    let currentUsers = [];

    function updateMeetHint(isOn) {
      if (!meetHintEl) return;
      meetHintEl.textContent = isOn
        ? 'Status ON: chamada ativa para toda a família'
        : 'Status OFF: banner na Home exibe modo teste (v1.0)';
    }

    service.getGlobalConfig().then(function (config) {
      if (meetActiveInput) {
        meetActiveInput.checked = Boolean(config.meetActive);
        updateMeetHint(Boolean(config.meetActive));
      }
      if (meetUrlInput) meetUrlInput.value = config.meetUrl || '';
      if (dailyMissionInput) dailyMissionInput.value = config.dailyMission || '';
      if (familyPhotoInput) familyPhotoInput.value = config.familyPhotoUrl || '';
    });

    if (meetActiveInput) {
      meetActiveInput.addEventListener('change', async function () {
        const nextActive = meetActiveInput.checked;
        updateMeetHint(nextActive);
        await service.saveGlobalConfig({ meetActive: nextActive });
        showToast(
          nextActive
            ? 'Google Meet ativado! Papai tá ON.'
            : 'Google Meet colocado em espera.',
          'success'
        );
      });
    }

    if (configForm) {
      configForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const url = (meetUrlInput ? meetUrlInput.value : '').trim();
        const mission = (dailyMissionInput ? dailyMissionInput.value : '').trim();
        const photoUrl = (familyPhotoInput ? familyPhotoInput.value : '').trim();

        await service.saveGlobalConfig({
          meetActive: meetActiveInput ? meetActiveInput.checked : true,
          meetUrl: url || 'https://meet.google.com/new',
          dailyMission: mission,
          familyPhotoUrl: photoUrl,
        });
        showToast('Configurações do QG salvas com sucesso!', 'success');
      });
    }

    function setSelectedAvatar(avatarKey) {
      const key = AVATAR_MAP[avatarKey] ? avatarKey : 'menino';
      if (userAvatarInput) userAvatarInput.value = key;
      if (!avatarPicker) return;
      avatarPicker.querySelectorAll('.avatar-option').forEach(function (btn) {
        btn.classList.toggle('is-selected', btn.dataset.avatar === key);
      });
    }

    if (avatarPicker) {
      avatarPicker.addEventListener('click', function (event) {
        const btn = event.target.closest('.avatar-option');
        if (!btn) return;
        setSelectedAvatar(btn.dataset.avatar);
      });
    }

    if (userRoleSelect) {
      userRoleSelect.addEventListener('change', function () {
        if (userRoleSelect.value === 'admin' && permAdmin) {
          permAdmin.checked = true;
        }
      });
    }

    function resetUserForm() {
      if (userIdInput) userIdInput.value = '';
      if (userNameInput) userNameInput.value = '';
      if (userRoleSelect) userRoleSelect.value = 'filho';
      if (userPinInput) userPinInput.value = '';
      setSelectedAvatar('menino');
      if (permChat) permChat.checked = true;
      if (permJogos) permJogos.checked = true;
      if (permMeet) permMeet.checked = true;
      if (permAdmin) permAdmin.checked = false;
      if (userSubmitBtn) userSubmitBtn.textContent = 'Adicionar perfil ao QG';
      if (userResetBtn) userResetBtn.hidden = true;
    }

    if (userResetBtn) {
      userResetBtn.addEventListener('click', resetUserForm);
    }

    function startEditUser(user) {
      if (!user) return;
      if (userIdInput) userIdInput.value = user.id;
      if (userNameInput) userNameInput.value = user.name || '';
      if (userRoleSelect) userRoleSelect.value = user.role || 'filho';
      if (userPinInput) userPinInput.value = user.pin || '';
      setSelectedAvatar(user.avatar || 'menino');
      if (permChat) permChat.checked = Boolean(user.permissions && user.permissions.chat);
      if (permJogos) permJogos.checked = Boolean(user.permissions && user.permissions.jogos);
      if (permMeet) permMeet.checked = Boolean(user.permissions && user.permissions.meet);
      if (permAdmin) permAdmin.checked = Boolean(user.permissions && user.permissions.admin);

      if (userSubmitBtn) userSubmitBtn.textContent = 'Salvar alterações de ' + user.name;
      if (userResetBtn) userResetBtn.hidden = false;
      if (userNameInput) {
        userNameInput.focus();
        userNameInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    function renderUsersList(users) {
      currentUsers = users || [];
      if (usersCountSubtitle) {
        usersCountSubtitle.textContent =
          currentUsers.length +
          (currentUsers.length === 1 ? ' integrante cadastrado' : ' integrantes cadastrados');
      }
      if (!usersListEl) return;

      if (currentUsers.length === 0) {
        usersListEl.innerHTML =
          '<p style="margin:0;color:var(--text-muted);font-size:14px;">Nenhum perfil cadastrado ainda.</p>';
        return;
      }

      usersListEl.innerHTML = currentUsers
        .map(function (user) {
          const emoji = AVATAR_MAP[user.avatar] || '👤';
          const roleText = ROLE_LABELS[user.role] || 'Integrante';
          const showPin = revealedPins.has(user.id);
          const pinDisplay = showPin ? escapeHtml(user.pin || '----') : '••••';
          const isConfirmingDelete = pendingDeleteId === user.id;

          return (
            '<article class="user-row" data-user-id="' +
            escapeHtml(user.id) +
            '">' +
            '  <div class="user-row__head">' +
            '    <div class="user-row__identity">' +
            '      <div class="user-avatar-badge" aria-hidden="true">' +
            emoji +
            '</div>' +
            '      <div>' +
            '        <h3 class="user-row__name">' +
            escapeHtml(user.name) +
            '</h3>' +
            '        <p class="user-row__meta">' +
            escapeHtml(roleText) +
            ' · PIN: <strong style="font-family:var(--font-mono);">' +
            pinDisplay +
            '</strong></p>' +
            '      </div>' +
            '    </div>' +
            '    <button type="button" class="btn btn--secondary btn--sm tactile js-toggle-pin" data-id="' +
            escapeHtml(user.id) +
            '">' +
            (showPin ? 'Ocultar PIN' : 'Ver PIN') +
            '</button>' +
            '  </div>' +
            '  <div class="user-row__perms">' +
            '    <strong>Acessos:</strong> ' +
            escapeHtml(formatPermissionsSummary(user.permissions)) +
            '  </div>' +
            '  <div class="user-row__actions">' +
            '    <button type="button" class="btn btn--secondary btn--sm tactile js-edit-user" data-id="' +
            escapeHtml(user.id) +
            '">Editar perfil</button>' +
            '    <button type="button" class="btn btn--danger-outline btn--sm tactile js-delete-user" data-id="' +
            escapeHtml(user.id) +
            '">' +
            (isConfirmingDelete ? 'Confirmar exclusão?' : 'Excluir') +
            '</button>' +
            '  </div>' +
            '</article>'
          );
        })
        .join('');
    }

    if (usersListEl) {
      usersListEl.addEventListener('click', async function (event) {
        const toggleBtn = event.target.closest('.js-toggle-pin');
        if (toggleBtn) {
          const uid = toggleBtn.dataset.id;
          if (revealedPins.has(uid)) revealedPins.delete(uid);
          else revealedPins.add(uid);
          renderUsersList(currentUsers);
          return;
        }

        const editBtn = event.target.closest('.js-edit-user');
        if (editBtn) {
          const uid = editBtn.dataset.id;
          const found = currentUsers.find(function (u) { return u.id === uid; });
          startEditUser(found);
          return;
        }

        const deleteBtn = event.target.closest('.js-delete-user');
        if (deleteBtn) {
          const uid = deleteBtn.dataset.id;
          const target = currentUsers.find(function (u) { return u.id === uid; });
          const adminCount = currentUsers.filter(function (u) { return u.role === 'admin'; }).length;

          if (target && target.role === 'admin' && adminCount <= 1) {
            showToast('Mantenha pelo menos um Administrador no QG.', 'error');
            return;
          }

          if (pendingDeleteId !== uid) {
            pendingDeleteId = uid;
            renderUsersList(currentUsers);
            return;
          }

          pendingDeleteId = null;
          await service.deleteUser(uid);
          if (userIdInput && userIdInput.value === uid) {
            resetUserForm();
          }
          showToast('Perfil removido da base do QG.', 'success');
        }
      });
    }

    if (userForm) {
      userForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const editingId = (userIdInput ? userIdInput.value : '').trim();
        const name = (userNameInput ? userNameInput.value : '').trim();
        const role = userRoleSelect ? userRoleSelect.value : 'filho';
        const pin = (userPinInput ? userPinInput.value : '').trim();
        const avatar = userAvatarInput ? userAvatarInput.value : 'menino';

        if (!name || !pin) {
          showToast('Preencha o nome e o PIN do integrante.', 'error');
          return;
        }

        const payload = {
          name: name,
          role: role,
          avatar: avatar,
          pin: pin,
          permissions: {
            chat: permChat ? permChat.checked : true,
            jogos: permJogos ? permJogos.checked : true,
            meet: permMeet ? permMeet.checked : true,
            admin: permAdmin ? permAdmin.checked : false,
          },
          active: true,
        };

        if (editingId) {
          await service.updateUser(editingId, payload);
          showToast('Perfil de ' + name + ' atualizado!', 'success');
        } else {
          await service.addUser(payload);
          showToast(name + ' adicionado(a) ao QG do Papai!', 'success');
        }
        resetUserForm();
      });
    }

    service.subscribeToUsers(renderUsersList);
  }

  // =========================================================================
  // 3. Controlador da Página de Validação (validacao.html)
  // =========================================================================
  function initValidationPage(service) {
    const container = document.getElementById('qa-checklist-container');
    const countOkEl = document.getElementById('qa-count-ok');
    const countErrEl = document.getElementById('qa-count-err');
    const countPendingEl = document.getElementById('qa-count-pending');
    const previewEl = document.getElementById('qa-log-preview');
    const copyBtn = document.getElementById('qa-copy-log-btn');
    const resetBtn = document.getElementById('qa-reset-btn');

    let itemsCache = [];
    let confirmResetArmed = false;

    function buildErrorPrompt(items) {
      const broken = items.filter(function (item) {
        return item.status === 'error';
      });
      if (broken.length === 0) {
        return '';
      }
      const lines = [
        'LOG DE CORREÇÕES — QG DO PAPAI (Versão 1.0)',
        'Por favor, corrija os seguintes pontos encontrados na validação:',
        '',
      ];
      broken.forEach(function (item, index) {
        const noteText = (item.note || '').trim() || 'Sem observação adicional.';
        lines.push(
          index + 1 + '. [' + item.group + '] ' + item.title
        );
        lines.push('   - Problema relatado: ' + noteText);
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

      if (previewEl) {
        previewEl.value = buildErrorPrompt(items);
      }
    }

    function renderChecklist(items) {
      itemsCache = items || [];
      updateSummaryAndPreview(itemsCache);
      if (!container) return;

      const groupsOrder = [];
      const grouped = new Map();
      itemsCache.forEach(function (item) {
        if (!grouped.has(item.group)) {
          grouped.set(item.group, []);
          groupsOrder.push(item.group);
        }
        grouped.get(item.group).push(item);
      });

      container.innerHTML = groupsOrder
        .map(function (groupName) {
          const listHtml = grouped
            .get(groupName)
            .map(function (item) {
              const isOk = item.status === 'ok';
              const isErr = item.status === 'error';
              const itemClass = isOk
                ? 'qa-item qa-item--ok'
                : isErr
                ? 'qa-item qa-item--error'
                : 'qa-item';

              return (
                '<article class="' +
                itemClass +
                '" data-qa-id="' +
                escapeHtml(item.id) +
                '">' +
                '  <h3 class="qa-item__title">' +
                escapeHtml(item.title) +
                '</h3>' +
                '  <p class="qa-item__desc">' +
                escapeHtml(item.description) +
                '</p>' +
                '  <div class="qa-controls">' +
                '    <label class="qa-status-label qa-status-label--ok tactile ' +
                (isOk ? 'is-active' : '') +
                '">' +
                '      <input type="checkbox" class="js-qa-check" data-id="' +
                escapeHtml(item.id) +
                '" data-status="ok" ' +
                (isOk ? 'checked' : '') +
                ' />' +
                '      <span>Funcionando</span>' +
                '    </label>' +
                '    <label class="qa-status-label qa-status-label--error tactile ' +
                (isErr ? 'is-active' : '') +
                '">' +
                '      <input type="checkbox" class="js-qa-check" data-id="' +
                escapeHtml(item.id) +
                '" data-status="error" ' +
                (isErr ? 'checked' : '') +
                ' />' +
                '      <span>Com Problema</span>' +
                '    </label>' +
                '  </div>' +
                '  <input type="text" class="qa-note-input js-qa-note" data-id="' +
                escapeHtml(item.id) +
                '" value="' +
                escapeHtml(item.note || '') +
                '" placeholder="Observação curta (opcional ou descreva o erro aqui)..." aria-label="Observação para ' +
                escapeHtml(item.title) +
                '" />' +
                '</article>'
              );
            })
            .join('');

          return (
            '<div class="qa-group">' +
            '  <h2 class="qa-group-title">' +
            escapeHtml(groupName) +
            '</h2>' +
            '  <div class="qa-list">' +
            listHtml +
            '</div>' +
            '</div>'
          );
        })
        .join('');
    }

    if (container) {
      container.addEventListener('change', async function (event) {
        const checkbox = event.target.closest('.js-qa-check');
        if (!checkbox) return;

        const id = checkbox.dataset.id;
        const targetStatus = checkbox.dataset.status;
        const nextStatus = checkbox.checked ? targetStatus : 'pending';

        const card = checkbox.closest('.qa-item');
        const noteInput = card ? card.querySelector('.js-qa-note') : null;
        const noteVal = noteInput ? noteInput.value : '';

        await service.saveValidationItem(id, nextStatus, noteVal);
        itemsCache = await service.getValidationLogs();
        renderChecklist(itemsCache);
      });

      container.addEventListener('input', async function (event) {
        const input = event.target.closest('.js-qa-note');
        if (!input) return;

        const id = input.dataset.id;
        const current = itemsCache.find(function (item) { return item.id === id; });
        const status = current ? current.status : 'pending';

        await service.saveValidationItem(id, status, input.value);
        if (current) current.note = input.value;
        updateSummaryAndPreview(itemsCache);
      });
    }

    async function copyToClipboard(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch (err) {
          // Segue para fallback abaixo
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
        const latest = await service.getValidationLogs();
        const compiled = buildErrorPrompt(latest);
        if (!compiled) {
          showToast('Nenhum item marcado com problema! Tudo certo na v1.0.', 'success');
          return;
        }
        if (previewEl) previewEl.value = compiled;
        const copied = await copyToClipboard(compiled);
        if (copied) {
          showToast('Log de correções copiado para a área de transferência!', 'success');
        } else {
          showToast('Log gerado no quadro acima — selecione e copie manualmente.', 'error');
        }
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
        const fresh = await service.resetValidationLogs();
        renderChecklist(fresh);
        showToast('Checklist reiniciado com sucesso.', 'success');
      });
    }

    service.getValidationLogs().then(renderChecklist);
  }

  // =========================================================================
  // Inicialização por Página
  // =========================================================================
  document.addEventListener('DOMContentLoaded', function () {
    const service = global.QGDataService;
    if (!service) {
      console.error('[app.js] QGDataService não encontrado.');
      return;
    }

    const page = document.body.getAttribute('data-page');
    if (page === 'home') initHomePage(service);
    else if (page === 'admin') initAdminPage(service);
    else if (page === 'validation') initValidationPage(service);
  });
})(window);
