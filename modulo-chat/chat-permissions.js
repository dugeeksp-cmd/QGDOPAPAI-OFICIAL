// MÓDULO DE CHAT ISOLADO — NÃO ALTERAR EM PROMPTS DE OUTRAS ÁREAS DO HUB SEM AUTORIZAÇÃO EXPRESSA

/**
 * Camada Independente de Permissões e Contrato de Sessão do Módulo de Chat.
 *
 * Este arquivo blinda o chat contra mudanças futuras de patentes ou permissões
 * globais do Hub. O chat consome exclusivamente um contrato simples:
 * {
 *   id: string,
 *   nome: string,
 *   sexo: 'Masculino' | 'Feminino',
 *   avatarUrl: string,
 *   profileKind: string,
 *   podeAcessarChat: boolean,
 *   podeCriarSalaChat: boolean,
 *   podeAprovarEntrada: boolean,
 *   isAdminChat: boolean
 * }
 */

(function (global) {
  'use strict';

  const CONTRACT_STORAGE_KEY = 'qgdopapai_chat_contract_v1';

  function normalizeContract(raw) {
    if (!raw || typeof raw !== 'object' || !raw.id) return null;
    const isAdmin = Boolean(raw.isAdminChat);
    return {
      id: String(raw.id),
      nome: String(raw.nome || raw.displayName || raw.username || 'Integrante').trim(),
      sexo: raw.sexo === 'Feminino' || raw.sex === 'Feminino' ? 'Feminino' : 'Masculino',
      avatarUrl: String(raw.avatarUrl || ''),
      profileKind: String(raw.profileKind || ''),
      podeAcessarChat:
        typeof raw.podeAcessarChat === 'boolean' ? raw.podeAcessarChat : true,
      podeCriarSalaChat: isAdmin || Boolean(raw.podeCriarSalaChat),
      podeAprovarEntrada: isAdmin || Boolean(raw.podeAprovarEntrada),
      isAdminChat: isAdmin,
    };
  }

  function saveContract(contractInput) {
    const normalized = normalizeContract(contractInput);
    try {
      if (normalized) {
        global.sessionStorage.setItem(CONTRACT_STORAGE_KEY, JSON.stringify(normalized));
      } else {
        global.sessionStorage.removeItem(CONTRACT_STORAGE_KEY);
      }
    } catch (err) {
      // Ignora erro de sessionStorage restrito
    }
    return normalized;
  }

  function readStoredContract() {
    try {
      if (global.QGChatSessionContract) {
        const direct = normalizeContract(global.QGChatSessionContract);
        if (direct) return direct;
      }
      const raw = global.sessionStorage.getItem(CONTRACT_STORAGE_KEY);
      if (!raw) return null;
      return normalizeContract(JSON.parse(raw));
    } catch (err) {
      return null;
    }
  }

  async function resolveSessionContract(hubService) {
    const stored = readStoredContract();
    if (stored) return stored;

    if (hubService && typeof hubService.getSessionUser === 'function') {
      try {
        const user = await hubService.getSessionUser();
        if (user && user.approvalStatus === 'approved') {
          const perms = user.permissions || {};
          const isAdmin =
            Boolean(perms.adminMaster) ||
            user.profileKind === 'papai' ||
            user.rank === 'General';
          return saveContract({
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
      } catch (err) {
        return null;
      }
    }
    return null;
  }

  function canAccessChat(contract) {
    return Boolean(contract && (contract.isAdminChat || contract.podeAcessarChat));
  }

  function canCreateRoom(contract) {
    return Boolean(contract && (contract.isAdminChat || contract.podeCriarSalaChat));
  }

  function canApproveEntry(contract, room) {
    if (!contract || !room) return false;
    if (contract.isAdminChat) return true;
    if (room.createdById && room.createdById === contract.id) return true;
    return Boolean(contract.podeAprovarEntrada);
  }

  function canViewExpiredHistory(contract) {
    return Boolean(contract && contract.isAdminChat);
  }

  function canSeeRoomInList(room, contract) {
    if (!room || !contract) return false;
    if (room.status === 'expired') return false;
    if (room.isFixed) {
      if (!Array.isArray(room.visibleTo) || room.visibleTo.length === 0) return true;
      if (contract.isAdminChat) return room.visibleTo.indexOf('papai') !== -1 || true;
      return Boolean(contract.profileKind && room.visibleTo.indexOf(contract.profileKind) !== -1);
    }
    if (!room.isPrivate) return true;
    if (contract.isAdminChat) return true;
    if (room.createdById === contract.id) return true;
    const invited = Array.isArray(room.invitedUserIds) ? room.invitedUserIds : [];
    const participants = Array.isArray(room.participants) ? room.participants : [];
    return invited.indexOf(contract.id) !== -1 || participants.indexOf(contract.id) !== -1;
  }

  function canAccessRoomDirectly(room, contract) {
    if (!room || !contract) return false;
    if (room.isFixed) return canSeeRoomInList(room, contract);
    if (contract.isAdminChat) return true;
    if (room.status === 'expired') return false;
    if (room.createdById === contract.id) return true;
    const participants = Array.isArray(room.participants) ? room.participants : [];
    const invited = Array.isArray(room.invitedUserIds) ? room.invitedUserIds : [];
    const approved = Array.isArray(room.approvedVisitorIds) ? room.approvedVisitorIds : [];
    return (
      participants.indexOf(contract.id) !== -1 ||
      invited.indexOf(contract.id) !== -1 ||
      approved.indexOf(contract.id) !== -1
    );
  }

  function getVisibleStickerLayers(contract) {
    if (!contract) return ['neutro'];
    if (contract.isAdminChat) return ['neutro', 'menino', 'menina'];
    return contract.sexo === 'Feminino' ? ['neutro', 'menina'] : ['neutro', 'menino'];
  }

  global.QGChatPermissions = {
    CONTRACT_STORAGE_KEY: CONTRACT_STORAGE_KEY,
    normalizeContract: normalizeContract,
    saveContract: saveContract,
    readStoredContract: readStoredContract,
    resolveSessionContract: resolveSessionContract,
    canAccessChat: canAccessChat,
    canCreateRoom: canCreateRoom,
    canApproveEntry: canApproveEntry,
    canViewExpiredHistory: canViewExpiredHistory,
    canSeeRoomInList: canSeeRoomInList,
    canAccessRoomDirectly: canAccessRoomDirectly,
    getVisibleStickerLayers: getVisibleStickerLayers,
  };
})(window);
