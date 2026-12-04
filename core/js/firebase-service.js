/**
 * QG do Papai — Camada de Serviço do Hub Central (Build versao_v2.1)
 *
 * Sincronização em tempo real com Firebase Firestore (projeto qgdopapai-com-br)
 * via window.QGFirestoreBridge, com cache imediato e fallback offline em localStorage.
 * Nunca grava mídia pesada/Base64 no Firestore (apenas URLs relativas e metadados).
 */

(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    CONFIG: 'qgdopapai_v2_config',
    USERS: 'qgdopapai_v2_usuarios',
    DEFAULT_GALLERY: 'qgdopapai_v2_galeria_padrao',
    ALERTS: 'qgdopapai_v2_alertas',
    PRESENCE: 'qgdopapai_v2_presenca',
    INVITES: 'qgdopapai_v2_convites',
    CHAT_ROOMS: 'qgdopapai_v2_salas_chat',
    CHAT_MESSAGES: 'qgdopapai_v2_mensagens_chat',
    STICKERS: 'qgdopapai_v2_figurinhas_emojis',
    MEDIA_LIBRARY: 'qgdopapai_v2_galeria_midias',
    VALIDATION: 'qgdopapai_v2_logs_validacao',
    RANKS: 'qgdopapai_v2_patentes',
    PREVIEW_CACHE: 'qgdopapai_v2_preview_cache',
    CUSTOM_COLLECTION_PREFIX: 'qgdopapai_v2_col_',
  };

  const BUILD_VERSION = 'versao_v2.1';
  const SESSION_UID_KEY = 'qgdopapai_v2_session_uid';
  const PRESENCE_TTL_MS = 60000;
  const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

  const FIRESTORE_COLLECTIONS = {
    CONFIG: 'qg_config',
    USERS: 'usuarios',
    RANKS: 'patentes',
    DEFAULT_GALLERY: 'galeria_padrao',
    ALERTS: 'alertas_qg',
    PRESENCE: 'presenca_online',
    INVITES: 'convites',
    CHAT_ROOMS: 'salas_chat',
    CHAT_MESSAGES: 'mensagens_chat',
    STICKERS: 'figurinhas_emojis',
    MEDIA_LIBRARY: 'galeria_midias',
    VALIDATION_LOGS: 'logs_validacao',
  };

  // Lista completa das 10 permissões granulares do sistema
  const PERMISSIONS_CATALOG = [
    { key: 'chat', label: 'Acessar Chat' },
    { key: 'jogos', label: 'Acessar Jogos' },
    { key: 'createRooms', label: 'Criar Salas Públicas e Privadas' },
    { key: 'inviteUsers', label: 'Convidar Novos Usuários para o QG' },
    { key: 'approvePending', label: 'Aprovar Cadastros Pendentes (como Responsável)' },
    { key: 'configBrawlPassword', label: 'Configurar Senha de Convite Brawl Stars (4 dígitos)' },
    { key: 'toggleMeet', label: 'Ativar / Desativar Botão "Papai tá ON no Google Meet"' },
    { key: 'editMission', label: 'Editar Missão / Aviso do Dia no Lobby' },
    { key: 'moderateChat', label: 'Moderar / Visualizar Histórico de Chats' },
    { key: 'manageGallery', label: 'Gerenciar Galeria de Avatares Padrão' },
  ];

  function getBuiltinDefaultPermissionsForRank(rank) {
    if (rank === 'General') {
      return {
        chat: true,
        jogos: true,
        createRooms: true,
        inviteUsers: true,
        approvePending: true,
        configBrawlPassword: true,
        toggleMeet: true,
        editMission: true,
        moderateChat: true,
        manageGallery: true,
        meet: true,
        adminMaster: true,
      };
    }
    if (rank === 'Coronel') {
      return {
        chat: true,
        jogos: true,
        createRooms: true,
        inviteUsers: true,
        approvePending: true,
        configBrawlPassword: true,
        toggleMeet: true,
        editMission: true,
        moderateChat: false,
        manageGallery: false,
        meet: true,
        adminMaster: false,
      };
    }
    if (rank === 'Tenente' || rank === 'Capitão') {
      return {
        chat: true,
        jogos: true,
        createRooms: true,
        inviteUsers: true,
        approvePending: false,
        configBrawlPassword: true,
        toggleMeet: false,
        editMission: false,
        moderateChat: false,
        manageGallery: false,
        meet: true,
        adminMaster: false,
      };
    }
    if (rank === 'Soldado') {
      return {
        chat: true,
        jogos: true,
        createRooms: false,
        inviteUsers: false,
        approvePending: false,
        configBrawlPassword: false,
        toggleMeet: false,
        editMission: false,
        moderateChat: false,
        manageGallery: false,
        meet: true,
        adminMaster: false,
      };
    }
    // Recruta ou outras patentes iniciais
    return {
      chat: true,
      jogos: true,
      createRooms: false,
      inviteUsers: false,
      approvePending: false,
      configBrawlPassword: false,
      toggleMeet: false,
      editMission: false,
      moderateChat: false,
      manageGallery: false,
      meet: true,
      adminMaster: false,
    };
  }

  const RANKS = [
    {
      id: 'General',
      label: 'General',
      order: 1,
      scope: 'papai',
      isSystem: true,
      permissions: getBuiltinDefaultPermissionsForRank('General'),
    },
    {
      id: 'Tenente',
      label: 'Tenente',
      order: 2,
      scope: 'filhos',
      isSystem: true,
      permissions: getBuiltinDefaultPermissionsForRank('Tenente'),
    },
    {
      id: 'Capitão',
      label: 'Capitão',
      order: 3,
      scope: 'filhos',
      isSystem: true,
      permissions: getBuiltinDefaultPermissionsForRank('Capitão'),
    },
    {
      id: 'Soldado',
      label: 'Soldado',
      order: 4,
      scope: 'outros',
      isSystem: true,
      permissions: getBuiltinDefaultPermissionsForRank('Soldado'),
    },
    {
      id: 'Recruta',
      label: 'Recruta',
      order: 5,
      scope: 'outros',
      isSystem: true,
      permissions: getBuiltinDefaultPermissionsForRank('Recruta'),
    },
  ];

  function normalizeRankPermissions(rankId, rawPerms) {
    const base = getBuiltinDefaultPermissionsForRank(rankId);
    const out = {};
    PERMISSIONS_CATALOG.forEach(function (perm) {
      if (rawPerms && Object.prototype.hasOwnProperty.call(rawPerms, perm.key)) {
        out[perm.key] = Boolean(rawPerms[perm.key]);
      } else {
        out[perm.key] = Boolean(base[perm.key]);
      }
    });
    out.meet = true;
    out.adminMaster = rankId === 'General';
    return out;
  }

  function normalizeRankDefinition(rankDef, fallbackOrder) {
    const id = String((rankDef && (rankDef.id || rankDef.label)) || 'Recruta').trim();
    const label = String((rankDef && (rankDef.label || rankDef.id)) || id).trim();
    return {
      id: id,
      label: label,
      order: Number(rankDef && rankDef.order) || fallbackOrder || 50,
      scope: (rankDef && rankDef.scope) || (id === 'General' ? 'papai' : 'outros'),
      isSystem: Boolean(rankDef && rankDef.isSystem),
      permissions: normalizeRankPermissions(id, rankDef && rankDef.permissions),
    };
  }

  function mergeRanksWithDefaults(savedList) {
    const saved = Array.isArray(savedList) ? savedList : [];
    const byId = new Map();
    saved.forEach(function (entry, idx) {
      const norm = normalizeRankDefinition(entry, 10 + idx);
      byId.set(norm.id, norm);
    });
    const merged = RANKS.map(function (def) {
      const existing = byId.get(def.id);
      if (!existing) return normalizeRankDefinition(def, def.order);
      return normalizeRankDefinition(
        Object.assign({}, def, existing, {
          id: def.id,
          label: existing.label || def.label,
          order: def.order,
          isSystem: true,
        }),
        def.order
      );
    });
    byId.forEach(function (entry, id) {
      if (!RANKS.some(function (def) { return def.id === id; })) {
        merged.push(entry);
      }
    });
    merged.sort(function (a, b) {
      if (a.order !== b.order) return a.order - b.order;
      return String(a.label).localeCompare(String(b.label), 'pt-BR');
    });
    return merged;
  }

  function getSavedRanksSync() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEYS.RANKS);
      if (!raw) return mergeRanksWithDefaults([]);
      return mergeRanksWithDefaults(JSON.parse(raw));
    } catch (err) {
      return mergeRanksWithDefaults([]);
    }
  }

  function getDefaultPermissionsForRank(rank) {
    const list = getSavedRanksSync();
    const found = list.find(function (r) {
      return r.id === rank || r.label === rank;
    });
    if (found && found.permissions) {
      return clone(found.permissions);
    }
    return getBuiltinDefaultPermissionsForRank(rank);
  }

  function computePermissionExceptions(rankPerms, userPerms) {
    const exceptions = {};
    PERMISSIONS_CATALOG.forEach(function (perm) {
      const k = perm.key;
      const rankVal = Boolean(rankPerms && rankPerms[k]);
      const userVal = Boolean(userPerms && userPerms[k]);
      if (userVal !== rankVal) {
        exceptions[k] = userVal;
      }
    });
    return exceptions;
  }

  const MODULE_STAGE_OPTIONS = [
    'Ideia futura',
    'Em desenvolvimento',
    'Pronto para ativar',
    'Em validação',
    'Ativo no QG',
  ];

  const DEV_MODULES_CATALOG = [
    {
      key: 'jogos',
      label: 'Jogos',
      icon: '🎮',
      sub: 'Diversão e partidas da família',
      defaultStage: 'Em desenvolvimento',
      adminDesc: 'Área de jogos da família e integração futura com jogos.qgdopapai.com.br.',
      userDesc:
        'Em breve no QG! O módulo Jogos será o espaço oficial para partidas, desafios e diversão segura da família.',
      validationSubGroup: 'v2_modulos_qg',
      validationItemId: 'v2_1_mod_jogos',
      href: './modulos/jogos/',
    },
    {
      key: 'financeiro',
      label: 'Financeiro',
      icon: '💰',
      sub: 'Mesada e controle financeiro',
      defaultStage: 'Ideia futura',
      adminDesc: 'Controle de mesada, cofrinho, metas e recompensas educativas.',
      userDesc:
        'Em breve no QG! Aqui você vai acompanhar sua mesada, cofrinho e conquistas combinadas com o Papai.',
      validationSubGroup: 'v2_modulos_qg',
      validationItemId: 'v2_1_mod_financeiro',
      href: './modulos/financeiro/',
    },
    {
      key: 'atividadesEscolares',
      label: 'Atividades Escolares',
      icon: '📚',
      sub: 'Lição de casa e estudos',
      defaultStage: 'Em desenvolvimento',
      adminDesc: 'Organização de lições de casa, provas, matérias e lembretes escolares.',
      userDesc:
        'Em breve no QG! Este espaço vai ajudar a organizar lições de casa, provas e estudos de um jeito simples.',
      validationSubGroup: 'v2_modulos_qg',
      validationItemId: 'v2_1_mod_atividades',
      href: './modulos/licao-de-casa/',
    },
    {
      key: 'tarefasDiarias',
      label: 'Tarefas Diárias',
      icon: '✅',
      sub: 'Missões e tarefas do dia',
      defaultStage: 'Em desenvolvimento',
      adminDesc: 'Checklist diário de tarefas de casa e missões combinadas com o Papai.',
      userDesc:
        'Em breve no QG! Aqui ficarão as suas missões e tarefas diárias para marcar conforme for concluindo.',
      validationSubGroup: 'v2_modulos_qg',
      validationItemId: 'v2_1_mod_tarefas',
      href: './modulos/tarefas/',
    },
    {
      key: 'rotinas',
      label: 'Rotinas',
      icon: '⏰',
      sub: 'Horários e hábitos da família',
      defaultStage: 'Ideia futura',
      adminDesc: 'Quadros de horários da manhã, tarde, estudos e hora de dormir.',
      userDesc:
        'Em breve no QG! O módulo Rotinas vai mostrar os horários combinados do dia e bons hábitos da família.',
      validationSubGroup: 'v2_modulos_qg',
      validationItemId: 'v2_1_mod_rotinas',
      href: './modulos/tarefas/',
    },
  ];

  const DEFAULT_CONFIG = {
    id: 'global',
    version: BUILD_VERSION,
    papaiOnlineStatus: 'online',
    meetActive: true,
    meetUrl: 'https://meet.google.com/new',
    developerMode: false,
    officialModules: {
      jogos: false,
      financeiro: false,
      atividadesEscolares: false,
      tarefasDiarias: false,
      rotinas: false,
    },
    moduleStages: {
      jogos: 'Em desenvolvimento',
      financeiro: 'Ideia futura',
      atividadesEscolares: 'Em desenvolvimento',
      tarefasDiarias: 'Em desenvolvimento',
      rotinas: 'Ideia futura',
    },
    dailyMission: 'Espalhar alegria, ajudar em casa e jogar uma partida juntos mais tarde!',
    familySeal: 'Clã Unido & Forte',
    familyMessage:
      'Este QG foi criado com muito amor pelo Papai para estarmos sempre pertinho — conversando, brincando e torcendo um pelo outro todos os dias.',
    familyPhotoUrl: '',
    brawlInviters: ['Ravenna', 'Miguel', 'Eduardo'],
    updatedAt: new Date().toISOString(),
  };

  // Sistema inicia APENAS com o usuário Papai (General, senha 123).
  const DEFAULT_USERS = [
    {
      id: 'papai',
      profileKind: 'papai',
      username: 'papai',
      displayName: 'Papai',
      sex: 'Masculino',
      rank: 'General',
      password: '123',
      brawlPassword: '2026',
      avatarUrl: '',
      avatarEmoji: '🧔',
      isResponsible: false,
      responsibleFor: '',
      approvalStatus: 'approved',
      invitedBy: '',
      brawlInviterName: '',
      signupOrigin: 'system',
      inviteId: '',
      personalPhotos: [],
      permissions: getDefaultPermissionsForRank('General'),
      createdAt: '2026-01-01T10:00:00.000Z',
    },
  ];

  const DEFAULT_GALLERY = [];

  const DEFAULT_CHAT_ROOMS = [
    {
      id: 'sala_familia',
      slug: 'familia',
      isFixed: true,
      isPrivate: false,
      isActive: false,
      status: 'active',
      defaultName: 'Família',
      participants: ['papai', 'miguel', 'sophia'],
      participantsLabel: 'Papai, Miguel e Sophia',
      visibleTo: ['papai', 'miguel', 'sophia'],
      invitedUserIds: [],
      approvedVisitorIds: [],
      joinRequests: [],
      activeMembers: [],
      emptySince: null,
      expiredAt: null,
      createdById: 'papai',
      createdByName: 'Papai',
      createdAt: '2026-01-01T10:00:00.000Z',
      nameByProfile: {
        papai: 'Família',
        miguel: 'Família',
        sophia: 'Família',
      },
    },
    {
      id: 'sala_miguel',
      slug: 'miguel',
      isFixed: true,
      isPrivate: false,
      isActive: false,
      status: 'active',
      defaultName: 'Miguel',
      participants: ['papai', 'miguel'],
      participantsLabel: 'Papai e Miguel',
      visibleTo: ['papai', 'miguel'],
      invitedUserIds: [],
      approvedVisitorIds: [],
      joinRequests: [],
      activeMembers: [],
      emptySince: null,
      expiredAt: null,
      createdById: 'papai',
      createdByName: 'Papai',
      createdAt: '2026-01-01T10:00:00.000Z',
      nameByProfile: {
        papai: 'Miguel',
        miguel: 'Papai',
      },
    },
    {
      id: 'sala_sophia',
      slug: 'sophia',
      isFixed: true,
      isPrivate: false,
      isActive: false,
      status: 'active',
      defaultName: 'Sophia',
      participants: ['papai', 'sophia'],
      participantsLabel: 'Papai e Sophia',
      visibleTo: ['papai', 'sophia'],
      invitedUserIds: [],
      approvedVisitorIds: [],
      joinRequests: [],
      activeMembers: [],
      emptySince: null,
      expiredAt: null,
      createdById: 'papai',
      createdByName: 'Papai',
      createdAt: '2026-01-01T10:00:00.000Z',
      nameByProfile: {
        papai: 'Sophia',
        sophia: 'Papai',
      },
    },
  ];

  const DEFAULT_STICKERS = [
    // Camada Neutro (todos os perfis)
    { id: 'stk_estrela', kind: 'sticker', layer: 'neutro', label: 'Estrela Brawl', symbol: '⭐', bgColor: '#fef3c7', accentColor: '#d97706', anim: 'pulse', imageUrl: '' },
    { id: 'stk_trofeu', kind: 'sticker', layer: 'neutro', label: 'Troféu QG', symbol: '🏆', bgColor: '#dbeafe', accentColor: '#1d4ed8', anim: 'bounce', imageUrl: '' },
    { id: 'stk_foguete', kind: 'sticker', layer: 'neutro', label: 'Foguete Clã', symbol: '🚀', bgColor: '#ede9fe', accentColor: '#6d28d9', anim: 'float', imageUrl: '' },
    { id: 'emo_escudo', kind: 'emoji', layer: 'neutro', label: 'Escudo QG', symbol: '🛡️', bgColor: '', accentColor: '', anim: '', imageUrl: '' },
    { id: 'emo_trofeu', kind: 'emoji', layer: 'neutro', label: 'Vitória', symbol: '🏆', bgColor: '', accentColor: '', anim: '', imageUrl: '' },
    { id: 'emo_fogo', kind: 'emoji', layer: 'neutro', label: 'Fogo', symbol: '🔥', bgColor: '', accentColor: '', anim: '', imageUrl: '' },
    // Camada Menino (masculino)
    { id: 'stk_raio', kind: 'sticker', layer: 'menino', label: 'Raio Turbo', symbol: '⚡', bgColor: '#fef9c3', accentColor: '#ca8a04', anim: 'wiggle', imageUrl: '' },
    { id: 'stk_controle', kind: 'sticker', layer: 'menino', label: 'Modo Gamer', symbol: '🎮', bgColor: '#dcfce7', accentColor: '#15803d', anim: 'bounce', imageUrl: '' },
    { id: 'emo_robo', kind: 'emoji', layer: 'menino', label: 'Robô', symbol: '🤖', bgColor: '', accentColor: '', anim: '', imageUrl: '' },
    { id: 'emo_leao', kind: 'emoji', layer: 'menino', label: 'Leão', symbol: '🦁', bgColor: '', accentColor: '', anim: '', imageUrl: '' },
    // Camada Menina (feminino)
    { id: 'stk_coroa', kind: 'sticker', layer: 'menina', label: 'Coroa Real', symbol: '👑', bgColor: '#fce7f3', accentColor: '#db2777', anim: 'float', imageUrl: '' },
    { id: 'stk_coracao', kind: 'sticker', layer: 'menina', label: 'Super Amor', symbol: '💖', bgColor: '#ffe4e6', accentColor: '#e11d48', anim: 'pulse', imageUrl: '' },
    { id: 'emo_borboleta', kind: 'emoji', layer: 'menina', label: 'Borboleta', symbol: '🦋', bgColor: '', accentColor: '', anim: '', imageUrl: '' },
    { id: 'emo_flor', kind: 'emoji', layer: 'menina', label: 'Florzinha', symbol: '🌸', bgColor: '', accentColor: '', anim: '', imageUrl: '' },
  ];

  const DEFAULT_ALERTS = [
    {
      id: 'alerta_boas_vindas',
      fromUser: 'Sistema QG',
      message: 'Build versao_v2.1 ativa! Hub Central e Módulos separados, Firebase Firestore conectado (qgdopapai-com-br) e caminhos 100% relativos.',
      type: 'info',
      read: false,
      createdAt: new Date().toISOString(),
    },
  ];

  // Sanfonas independentes por área funcional:
  // - modulo_1: Módulo 1.0 — Layout, Design & Identidade Visual
  // - modulo_2: Módulo 2.0 — Usuários, Patentes & Permissões (inclui itens 2.0, 2.1, 2.2, 2.3 e 2.4)
  // - modulo_3: Módulo 3.0 — Chat Isolado, Firebase & Deploy FTP
  // - modulo_4: Versão 2.0 — Arquitetura Modular (Hub/Módulos), Firebase Real & Logs
  const DEFAULT_VALIDATION_ITEMS = [
    // --- MÓDULO 1.0 — Layout, Design & Identidade Visual ---
    {
      id: 'v1_logos_favicon',
      moduleGroup: 'modulo_1',
      subversion: '1.0',
      title: 'Logotipos oficiais (horizontal no topo, vertical no favicon e rodapés)',
      description: 'logo-horizontal.png na Home e logo-vertical.png pequeno nos rodapés e aba do navegador.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v1_meet_banner',
      moduleGroup: 'modulo_1',
      subversion: '1.0',
      title: 'Banner "Papai tá ON no Google Meet" visível e clicável',
      description: 'Botão de destaque abrindo o link configurado da reunião.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v1_chat_jogos_links',
      moduleGroup: 'modulo_1',
      subversion: '1.0',
      title: 'Atalhos para Chat e Jogos nos subdomínios',
      description: 'Links apontando corretamente para chat.qgdopapai.com.br e jogos.qgdopapai.com.br.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v1_home_footer',
      moduleGroup: 'modulo_1',
      subversion: '1.0',
      title: 'Rodapé acolhedor da família na Home e compacto nas internas',
      description: 'Espaço para foto da família, mensagem afetiva do Papai e rodapé resumido nas demais páginas.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v1_mobile_first',
      moduleGroup: 'modulo_1',
      subversion: '1.0',
      title: 'Layout Mobile-First limpo sem rolagem horizontal',
      description: 'Botões grandes confortáveis para uso com o polegar e alto contraste.',
      status: 'pending',
      note: '',
    },

    // --- MÓDULO 2.0 — Usuários, Patentes & Permissões (inclui 2.0, 2.1 e 2.2) ---
    {
      id: 'v2_home_two_buttons',
      moduleGroup: 'modulo_2',
      subversion: '2.0',
      title: '[2.0] Porta de entrada dinâmica na Home (Membro Cadastrado / Visitante)',
      description: 'Exibe os botões iniciais e alterna o fluxo na própria tela com botão Voltar.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_home_visitor_flow',
      moduleGroup: 'modulo_2',
      subversion: '2.0',
      title: '[2.0] Fluxo de Visitante com aviso de "em construção" e botão Voltar',
      description: 'Substitui os botões iniciais na própria tela sem modais pesados.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_home_member_login',
      moduleGroup: 'modulo_2',
      subversion: '2.0',
      title: '[2.0] Login de Membro Cadastrado (Google reservado + senha 123 / 321)',
      description: 'Senha 123 entra como Papai; senha 321 permite escolher entre Miguel e Sophia quando ambos usam 321.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_initial_only_papai',
      moduleGroup: 'modulo_2',
      subversion: '2.0',
      title: '[2.0] Base inicial contendo apenas Papai (General, senha 123)',
      description: 'Miguel e Sophia não vêm pré-criados e são cadastrados pelo Papai na interface.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_papai_user_crud_ranks',
      moduleGroup: 'modulo_2',
      subversion: '2.0',
      title: '[2.0] Cadastro de usuários, Nome de exibição automático, Sexo e 5 Patentes',
      description: 'Hierarquia General > Tenente > Capitão > Soldado > Recruta controlada apenas pelo Admin Master.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_papai_default_gallery',
      moduleGroup: 'modulo_2',
      subversion: '2.0',
      title: '[2.0] Galeria de fotos padrão (upload.php / Menino e Menina)',
      description: 'Upload envia apenas URLs para /uploads/padrao/ sem Base64 pesado no Firestore.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_miguel_sophia_pages',
      moduleGroup: 'modulo_2',
      subversion: '2.0',
      title: '[2.0] Páginas miguel.html e sophia.html e área de avatares privados',
      description: 'Mostram status do Papai, Meet ativo, atalhos Chat/Jogos, escolha de foto padrão e upload privado.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_1_online_presence_bar',
      moduleGroup: 'modulo_2',
      subversion: '2.1',
      title: '[2.1] Barra "Quem está online" em tempo real no Lobby',
      description: 'Exibe mensagem amigável quando todos estão offline e mostra nome/avatar com bolinha verde quando ativos.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_1_lobby_and_hamburger',
      moduleGroup: 'modulo_2',
      subversion: '2.1',
      title: '[2.1] Lobby padrão pós-login e Menu Hambúrguer na Administração do Papai',
      description: 'Todos acessam o Lobby; Papai tem acesso à Sala de Comando organizada com menu hambúrguer.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_1_responsible_checkbox',
      moduleGroup: 'modulo_2',
      subversion: '2.1',
      title: '[2.1] Vínculo de Responsável por Miguel / Sophia para aprovação',
      description: 'Não altera a patente do usuário; vincula responsabilidade por Miguel ou Sophia para aprovar convites.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_1_invites_and_approval',
      moduleGroup: 'modulo_2',
      subversion: '2.1',
      title: '[2.1] Fluxo de convite por Miguel/Sophia, cadastro pendente e aprovação restrita',
      description: 'Convidado entra como Pendente até ser aprovado pelo Papai (General) ou pelo Responsável vinculado.',
      status: 'pending',
      note: '',
    },
    // --- Atualização 2.2 dentro do Módulo 2.0 ---
    {
      id: 'v2_2_brawl_entry_flow',
      moduleGroup: 'modulo_2',
      subversion: '2.2',
      title: '[2.2] Botão "⭐ Brawl Stars" abaixo de Visitante + verificação de 4 caracteres',
      description: 'Valida simultaneamente as senhas Brawl Stars configuradas nos perfis autorizados e exibe erro claro se inválida.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_2_brawl_quick_signup',
      moduleGroup: 'modulo_2',
      subversion: '2.2',
      title: '[2.2] Cadastro rápido Brawl Stars (Nome, Usuário, Senha, "Quem convidou você?")',
      description: 'Lista Ravenna, Miguel e Eduardo (editáveis pelo Papai) e envia o cadastro como Pendente de Aprovação.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_2_brawl_config_profiles',
      moduleGroup: 'modulo_2',
      subversion: '2.2',
      title: '[2.2] Configurar Senha Brawl Stars (4 dígitos) nos perfis e 3 nomes no Papai',
      description: 'Papai, Miguel, Sophia e usuários com permissão configuram sua própria senha de 4 caracteres independentemente.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_2_granular_permissions',
      moduleGroup: 'modulo_2',
      subversion: '2.2',
      title: '[2.2] Expansão automática das 10 permissões individuais por checkbox (exclusivo Papai)',
      description: 'Patente pré-marca defaults e abre as 10 checkboxes para o General personalizar inclusive em Recrutas.',
      status: 'pending',
      note: '',
    },
    // --- Atualização 2.3 dentro do Módulo 2.0 ---
    {
      id: 'v2_3_users_form_hidden_initial',
      moduleGroup: 'modulo_2',
      subversion: '2.3',
      title: '[2.3] Formulário de Criar/Gerenciar Usuários oculto ao abrir a Administração',
      description: 'Ao entrar na área do Papai, a tela foca primeiro em Integrantes Cadastrados sem formulário aberto.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_3_users_list_load_more',
      moduleGroup: 'modulo_2',
      subversion: '2.3',
      title: '[2.3] Lista inicial com Papai, Miguel e Sophia + botão "Carregar mais" em lotes',
      description: 'Exibe a base principal primeiro e revela usuários adicionais em lotes de 5 ao clicar em "Carregar mais".',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_3_create_user_flow',
      moduleGroup: 'modulo_2',
      subversion: '2.3',
      title: '[2.3] Botão "Criar usuário" abaixo da lista abrindo cadastro limpo',
      description: 'Exibe Tipo de cadastro (Miguel, Sophia, Outro usuário), campos limpos, 10 permissões e rolagem suave.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_3_edit_user_no_kind',
      moduleGroup: 'modulo_2',
      subversion: '2.3',
      title: '[2.3] Botão "Editar" abrindo edição preenchida sem "Tipo de cadastro"',
      description: 'Preenche os dados do integrante mantendo Patente, 10 Permissões, Senha e "Salvar alterações", sem exibir Tipo de cadastro.',
      status: 'pending',
      note: '',
    },
    // --- Atualização 2.4 dentro do Módulo 2.0 ---
    {
      id: 'v2_4_meet_direct_control',
      moduleGroup: 'modulo_2',
      subversion: '2.4',
      title: '[2.4] Controle direto do Google Meet no Lobby/Admin do Papai',
      description: 'Campo para digitar/salvar link do Meet, botão ligar/desligar (verde ligado, cinza desligado) e botão Entrar direto no bloco.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_4_meet_hidden_when_off',
      moduleGroup: 'modulo_2',
      subversion: '2.4',
      title: '[2.4] Google Meet oculto nas páginas de usuários quando desligado',
      description: 'Em Miguel, Sophia e usuários do Lobby, o bloco "Papai tá ON no Google Meet" só aparece quando ligado.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_4_profile_edit_layer',
      moduleGroup: 'modulo_2',
      subversion: '2.4',
      title: '[2.4] Card de usuário limpo + botão "Editar Perfil / Foto" com camada organizada',
      description: 'Remove status redundante do Papai dentro do card e abre camada organizada com nome de exibição, fotos padrão e upload privado.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_4_chat_rooms_lobby',
      moduleGroup: 'modulo_2',
      subversion: '2.4',
      title: '[2.4] Salas de Chat Ativas + 3 salas fixas padrão com visibilidade por perfil',
      description: 'Exibe "Nenhum chat online no momento" quando inativas e lista Família, Miguel/Papai e Sophia/Papai conforme quem está logado.',
      status: 'pending',
      note: '',
    },

    // --- MÓDULO 3.0 — Chat Isolado, Firebase & Deploy FTP ---
    {
      id: 'v3_0_pages_deploy_fix',
      moduleGroup: 'modulo_3',
      subversion: '3.0',
      title: '[3.0] Deploy automático via FTP ativo (GitHub Pages deixado para depois)',
      description: 'Observação: o GitHub Pages ficou pendente/deixado para depois; deploy-pages.yml removido e foco em deploy automático via FTP (.github/workflows/deploy-ftp.yml) no domínio oficial qgdopapai.com.br.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v3_0_chat_isolation',
      moduleGroup: 'modulo_3',
      subversion: '3.0',
      title: '[3.0] Módulo de Chat isolado (./modulos/chat/) com permissões independentes',
      description: 'Arquivos do chat isolados com aviso de proteção, contrato de sessão simples (sem depender de patentes) e links 100% relativos.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v3_0_firebase_config',
      moduleGroup: 'modulo_3',
      subversion: '3.0',
      title: '[3.0] Conexão Firebase via core/js/firebase-config.js em tempo real nas coleções exclusivas',
      description: 'Sincroniza chat_salas, chat_mensagens, chat_historico, chat_midias_meta e chat_figurinhas com fallback local automático.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v3_0_chat_layout_composer',
      moduleGroup: 'modulo_3',
      subversion: '3.0',
      title: '[3.0] Sala de Chat com texto, áudio, foto/vídeo e Figurinhas/Emojis em 3 camadas',
      description: 'Envio pela galeria/câmera com URLs e metadados leves (zero Base64 pesado no Firestore) e figurinhas Neutro/Menino/Menina.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v3_0_public_private_6h_history',
      moduleGroup: 'modulo_3',
      subversion: '3.0',
      title: '[3.0] Salas Públicas (Aceitar/Recusar), Privadas e Histórico 6h em chat_historico',
      description: 'Criador aprova/recusa entrada em sala pública; sala vazia por 6h expira e vai para o Histórico exclusivo do Papai.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v3_0_gallery_and_moderation',
      moduleGroup: 'modulo_3',
      subversion: '3.0',
      title: '[3.0] Galeria em 3 blocos e moderação na Galeria do Admin (Ocultar / Excluir)',
      description: 'Mídias preservadas após expiração de 6h e controle do Admin para ocultar apenas para um usuário ou excluir definitivamente.',
      status: 'pending',
      note: '',
    },

    // --- VERSÃO 2.0 — Layout, Design & Estrutura Única de Usuário ---
    {
      id: 'v2_0_hub_modulos_structure',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_layout_estrutura',
      subversion: '2.0',
      title: '[2.0] Separação clara entre Hub Central (core/, assets/) e Módulos (modulos/)',
      description: 'Páginas raiz limpas, recursos em assets/imagens/ e assets/logs/, núcleo em core/, chat ativo em modulos/chat/ e pastas base dos módulos futuros.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_0_relative_paths_and_logs',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_layout_estrutura',
      subversion: '2.0',
      title: '[2.0] Caminhos 100% relativos, versao_v2.0 e salvamento de log .txt (salvar-log.php)',
      description: 'Navegação relativa sem barra inicial absoluta, indicador versao_v2.0 em todas as telas e exportação/gravação de log em assets/logs/.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_0_meet_compact_expandable',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_layout_estrutura',
      subversion: '2.0',
      title: '[2.0] Botão compacto expansível do Google Meet (verde ligado / cinza desligado)',
      description: 'No padrão visual de Chat e Jogos: toca para abrir link + Ligado/Desligado e retorna ao botão compacto após salvar.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_0_admin_new_module_buttons',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_layout_estrutura',
      subversion: '2.0',
      title: '[2.0] Novos botões na Administração: Financeiro, Atividades Escolares, Tarefas Diárias e Rotinas',
      description: 'Estrutura visual/navegação inicial na área do Papai pronta para evolução modular.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_0_single_user_page_firestore',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_layout_estrutura',
      subversion: '2.0',
      title: '[2.0] Página única usuario.html via Firestore para todos os perfis (mantendo papai.html separado)',
      description: 'Carrega Miguel, Sophia, novos usuários, duplicados e visitantes dinamicamente por ID/sessão no Firestore com fallback local.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_0_validation_nested_order',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_layout_estrutura',
      subversion: '2.0',
      title: '[2.0] Validação com Versão 2.0 no topo e Versão 1.0 agrupando Módulos 1.0, 2.0 e 3.0',
      description: 'Versão mais recente sempre em primeiro lugar, com sanfonas internas organizadas por área e preservação total dos módulos antigos.',
      status: 'pending',
      note: '',
    },

    // --- VERSÃO 2.0 — Usuários & Permissões ---
    {
      id: 'v2_0_firebase_real_connection',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_usuarios_permissoes',
      subversion: '2.0',
      title: '[2.0] Conexão real com Firebase Firestore (projeto qgdopapai-com-br) e zero mídia pesada',
      description: 'SDK Modular v13.4.0 configurado em core/js/firebase-config.js sincronizando usuários, config, presença, convites, alertas e chat em tempo real.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_0_pending_approvals_top_autohide',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_usuarios_permissoes',
      subversion: '2.0',
      title: '[2.0] Aprovações Pendentes ocultas quando vazias e exibidas no topo quando houver pedidos',
      description: 'Some por completo sem solicitações e aparece no topo (antes do Google Meet) quando existir cadastro pendente.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_0_developer_mode_toggle',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_usuarios_permissoes',
      subversion: '2.0',
      title: '[2.0] Botão "Modo Desenvolvedor" no menu da Administração',
      description: 'Permite testar módulos em desenvolvimento na página do usuário; no uso normal só aparecem quando liberados oficialmente.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_0_rank_permissions_two_saves',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_usuarios_permissoes',
      subversion: '2.0',
      title: '[2.0] Gestão de Patentes com dois botões: "Forçar Salvar" e "Salvar com Exceções"',
      description: 'Permite editar permissões por patente (e criar novas patentes), aplicando padrão geral com limpeza de exceções ou preservando/revisando exceções.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_0_rank_removal_exception_modal',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_usuarios_permissoes',
      subversion: '2.0',
      title: '[2.0] Modal de revisão ao remover permissões da patente (Remover ou Manter exceção)',
      description: 'Lista cada usuário e permissão afetada antes de gravar no Firestore, permitindo remover ou manter exceção por ocorrência.',
      status: 'pending',
      note: '',
    },

    // --- VERSÃO 2.0 (Atualização 2.1) — Ajustes de Layout, Lobby Limpo & Administração de Módulos ---
    {
      id: 'v2_1_meet_uniform_order',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_layout_estrutura',
      subversion: '2.1',
      title: '[2.1] Botão Google Meet padronizado (1º) e Chat (2º) lado a lado + expansão em cascata',
      description: 'Google Meet no mesmo tamanho compacto do Chat, reordenado para 1º lugar (Chat em 2º) e expandindo em cascata empurrando os blocos abaixo.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_1_jogos_to_modules_card',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_layout_estrutura',
      subversion: '2.1',
      title: '[2.1] Botão Jogos movido para Módulos do QG com aviso amigável explicativo',
      description: 'Jogos sai dos atalhos principais para Módulos do QG e exibe card amigável no usuário/lobby explicando a finalidade de módulos sem página final.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_1_lobby_cleanup',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_layout_estrutura',
      subversion: '2.1',
      title: '[2.1] Limpeza do Lobby mantendo Missão do Dia e essenciais',
      description: 'Remove do Lobby os blocos extras de Salas de chat, Configurar senha Brawl Stars e Enviar convite, preservando-os na página do usuário.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_1_version_bump_and_links',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_usuarios_permissoes',
      subversion: '2.1',
      title: '[2.1] Versão versao_v2.1, Versão 1.0 congelada e links diretos de validação por módulo',
      description: 'Indicador flutuante/rodapés atualizados para versao_v2.1, numeração sequencial na Versão 2.0 e abertura automática da sanfona pelo link do módulo.',
      status: 'pending',
      note: '',
    },

    // --- VERSÃO 2.0 — Módulo 4.1: Módulos do QG ---
    {
      id: 'v2_1_admin_modules_panel',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_modulos_qg',
      subversion: '2.1',
      title: '[2.1] Painel de Módulos na Administração (Estágio, Ativar/Desativar e Validação)',
      description: 'Clicar em um módulo na Administração abre os controles de estágio, chave de ativação para os usuários e botão direto para sua validação.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_1_mod_jogos',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_modulos_qg',
      subversion: '2.1',
      title: '[2.1] Módulo Jogos — Estágio, ativação e aviso amigável no usuário',
      description: 'Controlado pelo Admin em Módulos do QG, respeita permissão do usuário e exibe aviso explicativo enquanto a página final não é lançada.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_1_mod_financeiro',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_modulos_qg',
      subversion: '2.1',
      title: '[2.1] Módulo Financeiro — Estágio, ativação e aviso amigável no usuário',
      description: 'Controlado pelo Admin com estágio editável, ativação/desativação em qg_config e aviso amigável no ambiente do usuário.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_1_mod_atividades',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_modulos_qg',
      subversion: '2.1',
      title: '[2.1] Módulo Atividades Escolares — Estágio, ativação e aviso amigável no usuário',
      description: 'Controlado pelo Admin com estágio editável, ativação/desativação em qg_config e aviso amigável no ambiente do usuário.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_1_mod_tarefas',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_modulos_qg',
      subversion: '2.1',
      title: '[2.1] Módulo Tarefas Diárias — Estágio, ativação e aviso amigável no usuário',
      description: 'Controlado pelo Admin com estágio editável, ativação/desativação em qg_config e aviso amigável no ambiente do usuário.',
      status: 'pending',
      note: '',
    },
    {
      id: 'v2_1_mod_rotinas',
      moduleGroup: 'modulo_4',
      versionGroup: 'versao_2_0',
      subGroup: 'v2_modulos_qg',
      subversion: '2.1',
      title: '[2.1] Módulo Rotinas — Estágio, ativação e aviso amigável no usuário',
      description: 'Controlado pelo Admin com estágio editável, ativação/desativação em qg_config e aviso amigável no ambiente do usuário.',
      status: 'pending',
      note: '',
    },
  ];

  const listeners = new Map();

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function safeRead(key, fallback) {
    try {
      const raw = global.localStorage.getItem(key);
      if (!raw) return clone(fallback);
      return JSON.parse(raw);
    } catch (err) {
      console.warn('[QGDataService] Erro ao ler localStorage:', err);
      return clone(fallback);
    }
  }

  function safeWrite(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn('[QGDataService] Erro ao gravar localStorage:', err);
      return false;
    }
  }

  function notify(channel, payload) {
    const subs = listeners.get(channel);
    if (!subs) return;
    subs.forEach(function (cb) {
      try {
        cb(clone(payload));
      } catch (err) {
        console.error('[QGDataService] Erro em listener:', err);
      }
    });
  }

  function resolveKey(collectionName) {
    if (collectionName === FIRESTORE_COLLECTIONS.CONFIG) return STORAGE_KEYS.CONFIG;
    if (collectionName === FIRESTORE_COLLECTIONS.USERS) return STORAGE_KEYS.USERS;
    if (collectionName === FIRESTORE_COLLECTIONS.RANKS) return STORAGE_KEYS.RANKS;
    if (collectionName === FIRESTORE_COLLECTIONS.DEFAULT_GALLERY) return STORAGE_KEYS.DEFAULT_GALLERY;
    if (collectionName === FIRESTORE_COLLECTIONS.ALERTS) return STORAGE_KEYS.ALERTS;
    if (collectionName === FIRESTORE_COLLECTIONS.PRESENCE) return STORAGE_KEYS.PRESENCE;
    if (collectionName === FIRESTORE_COLLECTIONS.INVITES) return STORAGE_KEYS.INVITES;
    if (collectionName === FIRESTORE_COLLECTIONS.CHAT_ROOMS) return STORAGE_KEYS.CHAT_ROOMS;
    if (collectionName === FIRESTORE_COLLECTIONS.CHAT_MESSAGES) return STORAGE_KEYS.CHAT_MESSAGES;
    if (collectionName === FIRESTORE_COLLECTIONS.STICKERS) return STORAGE_KEYS.STICKERS;
    if (collectionName === FIRESTORE_COLLECTIONS.MEDIA_LIBRARY) return STORAGE_KEYS.MEDIA_LIBRARY;
    if (collectionName === FIRESTORE_COLLECTIONS.VALIDATION_LOGS) return STORAGE_KEYS.VALIDATION;
    return STORAGE_KEYS.CUSTOM_COLLECTION_PREFIX + collectionName;
  }

  function normalizeUser(user) {
    const rank = user && user.rank ? user.rank : 'Recruta';
    const basePerms = getDefaultPermissionsForRank(rank);
    const mergedPerms = Object.assign({}, basePerms, user && user.permissions ? user.permissions : {});
    if (user && user.isResponsible) {
      mergedPerms.approvePending = true;
    }
    const isResp = Boolean((user && user.isResponsible) || mergedPerms.approvePending);
    const computedExceptions = computePermissionExceptions(basePerms, mergedPerms);

    return Object.assign(
      {
        profileKind: 'outro',
        sex: 'Masculino',
        rank: rank,
        brawlPassword: user && user.profileKind === 'papai' ? '2026' : '',
        avatarUrl: '',
        isResponsible: isResp && rank !== 'General',
        responsibleFor: isResp && rank !== 'General' ? (user && user.responsibleFor) || 'miguel' : '',
        approvalStatus: 'approved',
        invitedBy: '',
        brawlInviterName: '',
        signupOrigin: 'admin',
        inviteId: '',
        personalPhotos: [],
      },
      user,
      {
        permissions: mergedPerms,
        permissionExceptions: computedExceptions,
        isResponsible: isResp && rank !== 'General',
        responsibleFor:
          isResp && rank !== 'General' ? (user && user.responsibleFor) || 'miguel' : '',
      }
    );
  }

  function ensureSeedData() {
    if (!global.localStorage.getItem(STORAGE_KEYS.CONFIG)) {
      safeWrite(STORAGE_KEYS.CONFIG, DEFAULT_CONFIG);
    }
    if (!global.localStorage.getItem(STORAGE_KEYS.RANKS)) {
      safeWrite(STORAGE_KEYS.RANKS, mergeRanksWithDefaults([]));
    }
    if (!global.localStorage.getItem(STORAGE_KEYS.USERS)) {
      safeWrite(STORAGE_KEYS.USERS, DEFAULT_USERS);
    }
    if (!global.localStorage.getItem(STORAGE_KEYS.DEFAULT_GALLERY)) {
      safeWrite(STORAGE_KEYS.DEFAULT_GALLERY, DEFAULT_GALLERY);
    }
    if (!global.localStorage.getItem(STORAGE_KEYS.ALERTS)) {
      safeWrite(STORAGE_KEYS.ALERTS, DEFAULT_ALERTS);
    }
    if (!global.localStorage.getItem(STORAGE_KEYS.PRESENCE)) {
      safeWrite(STORAGE_KEYS.PRESENCE, []);
    }
    if (!global.localStorage.getItem(STORAGE_KEYS.INVITES)) {
      safeWrite(STORAGE_KEYS.INVITES, []);
    }
    if (!global.localStorage.getItem(STORAGE_KEYS.CHAT_ROOMS)) {
      safeWrite(STORAGE_KEYS.CHAT_ROOMS, DEFAULT_CHAT_ROOMS);
    }
    if (!global.localStorage.getItem(STORAGE_KEYS.CHAT_MESSAGES)) {
      safeWrite(STORAGE_KEYS.CHAT_MESSAGES, []);
    }
    if (!global.localStorage.getItem(STORAGE_KEYS.STICKERS)) {
      safeWrite(STORAGE_KEYS.STICKERS, DEFAULT_STICKERS);
    }
    if (!global.localStorage.getItem(STORAGE_KEYS.MEDIA_LIBRARY)) {
      safeWrite(STORAGE_KEYS.MEDIA_LIBRARY, []);
    }
    if (!global.localStorage.getItem(STORAGE_KEYS.VALIDATION)) {
      safeWrite(STORAGE_KEYS.VALIDATION, DEFAULT_VALIDATION_ITEMS);
    }
  }

  function generateId(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function slugifyUsername(name) {
    return String(name || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 28);
  }

  function prunePresence(list) {
    const now = Date.now();
    return (Array.isArray(list) ? list : []).filter(function (entry) {
      const ts = Number(entry && entry.lastSeenTs ? entry.lastSeenTs : 0);
      return now - ts <= PRESENCE_TTL_MS;
    });
  }

  function getFirestoreBridge() {
    return global.QGFirestoreBridge || null;
  }

  function sanitizeForFirestore(value) {
    if (value === null || value === undefined) return value;
    if (typeof value === 'string') {
      if (value.indexOf('data:') === 0 && value.length > 256) {
        return '';
      }
      return value;
    }
    if (Array.isArray(value)) {
      return value.map(sanitizeForFirestore);
    }
    if (typeof value === 'object') {
      const out = {};
      Object.keys(value).forEach(function (k) {
        const v = value[k];
        if (v !== undefined) {
          out[k] = sanitizeForFirestore(v);
        }
      });
      return out;
    }
    return value;
  }

  function syncDocToFirestore(collectionName, docId, data) {
    const db = getFirestoreBridge();
    if (!db || !docId) return;
    try {
      const clean = sanitizeForFirestore(data);
      db.collection(collectionName)
        .doc(String(docId))
        .set(clean, { merge: true })
        .catch(function (err) {
          console.warn('[QGDataService] Aviso Firestore (' + collectionName + '/' + docId + '):', err);
        });
    } catch (err) {
      console.warn('[QGDataService] Erro ao preparar gravação no Firestore:', err);
    }
  }

  function deleteDocFromFirestore(collectionName, docId) {
    const db = getFirestoreBridge();
    if (!db || !docId) return;
    try {
      db.collection(collectionName)
        .doc(String(docId))
        .delete()
        .catch(function (err) {
          console.warn('[QGDataService] Aviso ao excluir no Firestore (' + collectionName + '/' + docId + '):', err);
        });
    } catch (err) {
      console.warn('[QGDataService] Erro ao excluir no Firestore:', err);
    }
  }

  let hubFirestoreStarted = false;

  function mergeValidationWithDefaults(savedList) {
    const saved = Array.isArray(savedList) ? savedList : [];
    const byId = new Map(saved.map(function (item) { return [item.id, item]; }));
    return DEFAULT_VALIDATION_ITEMS.map(function (def) {
      const existing = byId.get(def.id);
      if (!existing) return clone(def);
      return Object.assign({}, def, {
        status: existing.status || def.status,
        note: typeof existing.note === 'string' ? existing.note : def.note,
        updatedAt: existing.updatedAt,
      });
    });
  }

  async function seedHubFirestoreIfEmpty(db) {
    try {
      const usersSnap = await db.collection(FIRESTORE_COLLECTIONS.USERS).limit(1).get();
      if (usersSnap.empty) {
        const localUsers = safeRead(STORAGE_KEYS.USERS, DEFAULT_USERS);
        const seedUsers = Array.isArray(localUsers) && localUsers.length > 0 ? localUsers : DEFAULT_USERS;
        await Promise.all(
          seedUsers.map(function (u) {
            return db.collection(FIRESTORE_COLLECTIONS.USERS).doc(u.id).set(sanitizeForFirestore(u), { merge: true });
          })
        );
      }

      const configDoc = await db.collection(FIRESTORE_COLLECTIONS.CONFIG).doc('global').get();
      if (!configDoc.exists) {
        const localCfg = safeRead(STORAGE_KEYS.CONFIG, DEFAULT_CONFIG);
        await db.collection(FIRESTORE_COLLECTIONS.CONFIG).doc('global').set(
          sanitizeForFirestore(Object.assign({}, DEFAULT_CONFIG, localCfg, { version: BUILD_VERSION })),
          { merge: true }
        );
      }

      const ranksSnap = await db.collection(FIRESTORE_COLLECTIONS.RANKS).limit(1).get();
      if (ranksSnap.empty) {
        const localRanks = mergeRanksWithDefaults(safeRead(STORAGE_KEYS.RANKS, []));
        await Promise.all(
          localRanks.map(function (r) {
            return db.collection(FIRESTORE_COLLECTIONS.RANKS).doc(r.id).set(sanitizeForFirestore(r), { merge: true });
          })
        );
      }
    } catch (err) {
      console.warn('[QGDataService] Aviso ao inicializar coleções do Hub no Firestore:', err);
    }
  }

  function bindHubFirestoreSnapshots() {
    if (hubFirestoreStarted) return;
    const db = getFirestoreBridge();
    if (!db) return;
    hubFirestoreStarted = true;
    QGDataService.mode = 'firestore+localStorage';

    seedHubFirestoreIfEmpty(db);

    db.collection(FIRESTORE_COLLECTIONS.CONFIG).doc('global').onSnapshot(
      function (docSnap) {
        if (!docSnap.exists) return;
        const raw = docSnap.data() || {};
        const data = Object.assign({}, DEFAULT_CONFIG, raw, {
          version: BUILD_VERSION,
          developerMode: Boolean(raw.developerMode),
          officialModules: Object.assign({}, DEFAULT_CONFIG.officialModules, raw.officialModules || {}),
          moduleStages: Object.assign({}, DEFAULT_CONFIG.moduleStages, raw.moduleStages || {}),
        });
        safeWrite(STORAGE_KEYS.CONFIG, data);
        notify(FIRESTORE_COLLECTIONS.CONFIG, data);
      },
      function (err) {
        console.warn('[QGDataService] Snapshot qg_config:', err);
      }
    );

    db.collection(FIRESTORE_COLLECTIONS.RANKS).onSnapshot(
      function (snap) {
        const rawList = [];
        snap.forEach(function (d) {
          rawList.push(Object.assign({ id: d.id }, d.data()));
        });
        if (rawList.length > 0) {
          const mergedRanks = mergeRanksWithDefaults(rawList);
          safeWrite(STORAGE_KEYS.RANKS, mergedRanks);
          notify(FIRESTORE_COLLECTIONS.RANKS, mergedRanks);
        }
      },
      function (err) {
        console.warn('[QGDataService] Snapshot patentes:', err);
      }
    );

    db.collection(FIRESTORE_COLLECTIONS.USERS).onSnapshot(
      function (snap) {
        const list = [];
        snap.forEach(function (d) {
          list.push(normalizeUser(Object.assign({ id: d.id }, d.data())));
        });
        if (list.length > 0) {
          safeWrite(STORAGE_KEYS.USERS, list);
          notify(FIRESTORE_COLLECTIONS.USERS, list);
        }
      },
      function (err) {
        console.warn('[QGDataService] Snapshot usuarios:', err);
      }
    );

    db.collection(FIRESTORE_COLLECTIONS.DEFAULT_GALLERY).onSnapshot(
      function (snap) {
        const list = [];
        snap.forEach(function (d) {
          list.push(Object.assign({ id: d.id }, d.data()));
        });
        safeWrite(STORAGE_KEYS.DEFAULT_GALLERY, list);
        notify(FIRESTORE_COLLECTIONS.DEFAULT_GALLERY, list);
      },
      function (err) {
        console.warn('[QGDataService] Snapshot galeria_padrao:', err);
      }
    );

    db.collection(FIRESTORE_COLLECTIONS.ALERTS).onSnapshot(
      function (snap) {
        const list = [];
        snap.forEach(function (d) {
          list.push(Object.assign({ id: d.id }, d.data()));
        });
        if (list.length > 0) {
          safeWrite(STORAGE_KEYS.ALERTS, list);
          notify(FIRESTORE_COLLECTIONS.ALERTS, list);
        }
      },
      function (err) {
        console.warn('[QGDataService] Snapshot alertas_qg:', err);
      }
    );

    db.collection(FIRESTORE_COLLECTIONS.PRESENCE).onSnapshot(
      function (snap) {
        const list = [];
        snap.forEach(function (d) {
          list.push(Object.assign({ userId: d.id }, d.data()));
        });
        const pruned = prunePresence(list);
        safeWrite(STORAGE_KEYS.PRESENCE, pruned);
        notify(FIRESTORE_COLLECTIONS.PRESENCE, pruned);
      },
      function (err) {
        console.warn('[QGDataService] Snapshot presenca_online:', err);
      }
    );

    db.collection(FIRESTORE_COLLECTIONS.INVITES).onSnapshot(
      function (snap) {
        const list = [];
        snap.forEach(function (d) {
          list.push(Object.assign({ id: d.id }, d.data()));
        });
        safeWrite(STORAGE_KEYS.INVITES, list);
        notify(FIRESTORE_COLLECTIONS.INVITES, list);
      },
      function (err) {
        console.warn('[QGDataService] Snapshot convites:', err);
      }
    );

    db.collection(FIRESTORE_COLLECTIONS.VALIDATION_LOGS).onSnapshot(
      function (snap) {
        const remoteList = [];
        snap.forEach(function (d) {
          remoteList.push(Object.assign({ id: d.id }, d.data()));
        });
        if (remoteList.length > 0) {
          const merged = mergeValidationWithDefaults(remoteList);
          safeWrite(STORAGE_KEYS.VALIDATION, merged);
          notify(FIRESTORE_COLLECTIONS.VALIDATION_LOGS, merged);
        }
      },
      function (err) {
        console.warn('[QGDataService] Snapshot logs_validacao:', err);
      }
    );
  }

  ensureSeedData();

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('qg:firebase-ready', bindHubFirestoreSnapshots);
    global.addEventListener('storage', function (event) {
      if (event.key === STORAGE_KEYS.CONFIG) {
        notify(FIRESTORE_COLLECTIONS.CONFIG, safeRead(STORAGE_KEYS.CONFIG, DEFAULT_CONFIG));
      } else if (event.key === STORAGE_KEYS.RANKS) {
        notify(FIRESTORE_COLLECTIONS.RANKS, mergeRanksWithDefaults(safeRead(STORAGE_KEYS.RANKS, [])));
      } else if (event.key === STORAGE_KEYS.USERS) {
        notify(FIRESTORE_COLLECTIONS.USERS, safeRead(STORAGE_KEYS.USERS, DEFAULT_USERS).map(normalizeUser));
      } else if (event.key === STORAGE_KEYS.DEFAULT_GALLERY) {
        notify(FIRESTORE_COLLECTIONS.DEFAULT_GALLERY, safeRead(STORAGE_KEYS.DEFAULT_GALLERY, DEFAULT_GALLERY));
      } else if (event.key === STORAGE_KEYS.ALERTS) {
        notify(FIRESTORE_COLLECTIONS.ALERTS, safeRead(STORAGE_KEYS.ALERTS, DEFAULT_ALERTS));
      } else if (event.key === STORAGE_KEYS.PRESENCE) {
        notify(FIRESTORE_COLLECTIONS.PRESENCE, prunePresence(safeRead(STORAGE_KEYS.PRESENCE, [])));
      } else if (event.key === STORAGE_KEYS.INVITES) {
        notify(FIRESTORE_COLLECTIONS.INVITES, safeRead(STORAGE_KEYS.INVITES, []));
      } else if (event.key === STORAGE_KEYS.CHAT_ROOMS) {
        notify(FIRESTORE_COLLECTIONS.CHAT_ROOMS, safeRead(STORAGE_KEYS.CHAT_ROOMS, DEFAULT_CHAT_ROOMS));
      } else if (event.key === STORAGE_KEYS.CHAT_MESSAGES) {
        notify(FIRESTORE_COLLECTIONS.CHAT_MESSAGES, safeRead(STORAGE_KEYS.CHAT_MESSAGES, []));
      } else if (event.key === STORAGE_KEYS.STICKERS) {
        notify(FIRESTORE_COLLECTIONS.STICKERS, safeRead(STORAGE_KEYS.STICKERS, DEFAULT_STICKERS));
      } else if (event.key === STORAGE_KEYS.MEDIA_LIBRARY) {
        notify(FIRESTORE_COLLECTIONS.MEDIA_LIBRARY, safeRead(STORAGE_KEYS.MEDIA_LIBRARY, []));
      } else if (event.key === STORAGE_KEYS.VALIDATION) {
        notify(FIRESTORE_COLLECTIONS.VALIDATION_LOGS, safeRead(STORAGE_KEYS.VALIDATION, DEFAULT_VALIDATION_ITEMS));
      }
    });
  }

  const QGDataService = {
    mode: getFirestoreBridge() ? 'firestore+localStorage' : 'localStorage',
    buildVersion: BUILD_VERSION,
    collections: FIRESTORE_COLLECTIONS,
    ranks: RANKS,
    permissionsCatalog: PERMISSIONS_CATALOG,
    devModulesCatalog: DEV_MODULES_CATALOG,
    moduleStageOptions: MODULE_STAGE_OPTIONS,
    getDefaultPermissionsForRank: getDefaultPermissionsForRank,
    computePermissionExceptions: computePermissionExceptions,
    isFirestoreActive: function () {
      return Boolean(getFirestoreBridge());
    },

    // =========================================================================
    // Repositório Unificado (Firestore em tempo real + cache localStorage)
    // =========================================================================

    async getItems(collectionName) {
      ensureSeedData();
      bindHubFirestoreSnapshots();
      const key = resolveKey(collectionName);
      if (collectionName === FIRESTORE_COLLECTIONS.USERS) {
        return safeRead(key, DEFAULT_USERS).map(normalizeUser);
      }
      if (collectionName === FIRESTORE_COLLECTIONS.RANKS) {
        return mergeRanksWithDefaults(safeRead(key, []));
      }
      if (collectionName === FIRESTORE_COLLECTIONS.DEFAULT_GALLERY) return safeRead(key, DEFAULT_GALLERY);
      if (collectionName === FIRESTORE_COLLECTIONS.ALERTS) return safeRead(key, DEFAULT_ALERTS);
      if (collectionName === FIRESTORE_COLLECTIONS.PRESENCE) return prunePresence(safeRead(key, []));
      if (collectionName === FIRESTORE_COLLECTIONS.INVITES) return safeRead(key, []);
      if (collectionName === FIRESTORE_COLLECTIONS.CHAT_ROOMS) return safeRead(key, DEFAULT_CHAT_ROOMS);
      if (collectionName === FIRESTORE_COLLECTIONS.CHAT_MESSAGES) return safeRead(key, []);
      if (collectionName === FIRESTORE_COLLECTIONS.STICKERS) return safeRead(key, DEFAULT_STICKERS);
      if (collectionName === FIRESTORE_COLLECTIONS.MEDIA_LIBRARY) return safeRead(key, []);
      if (collectionName === FIRESTORE_COLLECTIONS.VALIDATION_LOGS) return mergeValidationWithDefaults(safeRead(key, DEFAULT_VALIDATION_ITEMS));
      const data = safeRead(key, []);
      return Array.isArray(data) ? data : [data];
    },

    async addItem(collectionName, item) {
      const items = await this.getItems(collectionName);
      const now = new Date().toISOString();
      const created = Object.assign({}, item, {
        id: item.id || generateId(collectionName.slice(0, 3)),
        createdAt: item.createdAt || now,
        updatedAt: now,
      });
      items.push(created);
      safeWrite(resolveKey(collectionName), items);
      notify(collectionName, items);
      syncDocToFirestore(collectionName, created.id, created);
      return clone(created);
    },

    async updateItem(collectionName, id, partial) {
      const items = await this.getItems(collectionName);
      const idx = items.findIndex(function (entry) { return entry.id === id; });
      if (idx === -1) {
        throw new Error('Registro não encontrado em ' + collectionName + ': ' + id);
      }
      items[idx] = Object.assign({}, items[idx], partial, {
        id: items[idx].id,
        updatedAt: new Date().toISOString(),
      });
      safeWrite(resolveKey(collectionName), items);
      notify(collectionName, items);
      syncDocToFirestore(collectionName, items[idx].id, items[idx]);
      return clone(items[idx]);
    },

    async deleteItem(collectionName, id) {
      const items = await this.getItems(collectionName);
      const filtered = items.filter(function (entry) { return entry.id !== id; });
      safeWrite(resolveKey(collectionName), filtered);
      notify(collectionName, filtered);
      deleteDocFromFirestore(collectionName, id);
      return true;
    },

    subscribe(collectionName, callback) {
      if (!listeners.has(collectionName)) {
        listeners.set(collectionName, new Set());
      }
      listeners.get(collectionName).add(callback);

      if (collectionName === FIRESTORE_COLLECTIONS.CONFIG) {
        this.getGlobalConfig().then(callback);
      } else if (collectionName === FIRESTORE_COLLECTIONS.VALIDATION_LOGS) {
        this.getValidationLogs().then(callback);
      } else {
        this.getItems(collectionName).then(callback);
      }

      return function unsubscribe() {
        const set = listeners.get(collectionName);
        if (set) set.delete(callback);
      };
    },

    // =========================================================================
    // Sessão Ativa e Presença Online
    // =========================================================================

    setSessionUserId(userId) {
      try {
        if (userId) global.sessionStorage.setItem(SESSION_UID_KEY, userId);
        else global.sessionStorage.removeItem(SESSION_UID_KEY);
      } catch (err) {
        console.warn('[QGDataService] sessionStorage indisponível:', err);
      }
    },

    getSessionUserId() {
      try {
        return global.sessionStorage.getItem(SESSION_UID_KEY) || '';
      } catch (err) {
        return '';
      }
    },

    async getSessionUser() {
      const uid = this.getSessionUserId();
      if (!uid) return null;
      return this.getUserById(uid);
    },

    async getActivePresence() {
      const active = prunePresence(safeRead(STORAGE_KEYS.PRESENCE, []));
      safeWrite(STORAGE_KEYS.PRESENCE, active);
      return active;
    },

    async setUserOnline(user) {
      if (!user || !user.id) return [];
      const active = prunePresence(safeRead(STORAGE_KEYS.PRESENCE, [])).filter(function (p) {
        return p.userId !== user.id;
      });
      const entry = {
        userId: user.id,
        profileKind: user.profileKind || 'outro',
        displayName: user.displayName || user.username,
        rank: user.rank || 'Recruta',
        sex: user.sex || 'Masculino',
        avatarUrl: user.avatarUrl || '',
        lastSeenTs: Date.now(),
      };
      active.push(entry);
      safeWrite(STORAGE_KEYS.PRESENCE, active);
      notify(FIRESTORE_COLLECTIONS.PRESENCE, active);
      syncDocToFirestore(FIRESTORE_COLLECTIONS.PRESENCE, user.id, entry);
      return clone(active);
    },

    async setUserOffline(userId) {
      if (!userId) return [];
      const active = prunePresence(safeRead(STORAGE_KEYS.PRESENCE, [])).filter(function (p) {
        return p.userId !== userId;
      });
      safeWrite(STORAGE_KEYS.PRESENCE, active);
      notify(FIRESTORE_COLLECTIONS.PRESENCE, active);
      deleteDocFromFirestore(FIRESTORE_COLLECTIONS.PRESENCE, userId);
      return clone(active);
    },

    subscribeToPresence(callback) {
      return this.subscribe(FIRESTORE_COLLECTIONS.PRESENCE, callback);
    },

    // =========================================================================
    // Configuração Global do QG + Jogadores Brawl Stars
    // =========================================================================

    async getGlobalConfig() {
      ensureSeedData();
      bindHubFirestoreSnapshots();
      const saved = safeRead(STORAGE_KEYS.CONFIG, DEFAULT_CONFIG);
      const merged = Object.assign({}, DEFAULT_CONFIG, saved, {
        version: BUILD_VERSION,
        developerMode: Boolean(saved && saved.developerMode),
        officialModules: Object.assign({}, DEFAULT_CONFIG.officialModules, (saved && saved.officialModules) || {}),
        moduleStages: Object.assign({}, DEFAULT_CONFIG.moduleStages, (saved && saved.moduleStages) || {}),
      });
      if (!Array.isArray(merged.brawlInviters) || merged.brawlInviters.length !== 3) {
        merged.brawlInviters = DEFAULT_CONFIG.brawlInviters.slice();
      }
      return merged;
    },

    async saveGlobalConfig(partial) {
      const current = await this.getGlobalConfig();
      const next = Object.assign({}, current, partial, {
        version: BUILD_VERSION,
        updatedAt: new Date().toISOString(),
      });
      safeWrite(STORAGE_KEYS.CONFIG, next);
      notify(FIRESTORE_COLLECTIONS.CONFIG, next);
      syncDocToFirestore(FIRESTORE_COLLECTIONS.CONFIG, 'global', next);
      return clone(next);
    },

    subscribeToConfig(callback) {
      return this.subscribe(FIRESTORE_COLLECTIONS.CONFIG, callback);
    },

    // =========================================================================
    // Usuários, Patentes, Permissões e Senha Brawl Stars
    // =========================================================================

    async getUsers() {
      return this.getItems(FIRESTORE_COLLECTIONS.USERS);
    },

    async getUserById(id) {
      const users = await this.getUsers();
      return users.find(function (u) { return u.id === id; }) || null;
    },

    async fetchUserByIdWithFallback(id) {
      const targetId = String(id || '').trim();
      if (!targetId) return null;
      const db = getFirestoreBridge();
      if (db) {
        try {
          const docSnap = await db.collection(FIRESTORE_COLLECTIONS.USERS).doc(targetId).get();
          if (docSnap && docSnap.exists) {
            const remoteUser = normalizeUser(Object.assign({ id: docSnap.id }, docSnap.data()));
            const localUsers = safeRead(STORAGE_KEYS.USERS, DEFAULT_USERS).map(normalizeUser);
            const idx = localUsers.findIndex(function (u) { return u.id === remoteUser.id; });
            if (idx === -1) localUsers.push(remoteUser);
            else localUsers[idx] = remoteUser;
            safeWrite(STORAGE_KEYS.USERS, localUsers);
            return remoteUser;
          }
        } catch (err) {
          console.warn('[QGDataService] Fallback local ao buscar usuário no Firestore:', err);
        }
      }
      return this.getUserById(targetId);
    },

    async getUserByProfileKind(kind) {
      const users = await this.getUsers();
      return users.find(function (u) { return u.profileKind === kind; }) || null;
    },

    async findUsersByPassword(password) {
      const clean = String(password || '').trim();
      if (!clean) return [];
      const users = await this.getUsers();
      return users.filter(function (u) {
        return String(u.password || '') === clean;
      });
    },

    async findUserByBrawlPassword(code) {
      const clean = String(code || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{4}$/.test(clean)) return null;
      const users = await this.getUsers();
      return (
        users.find(function (u) {
          const canUseBrawl =
            u.approvalStatus === 'approved' &&
            (u.rank === 'General' || (u.permissions && u.permissions.configBrawlPassword));
          if (!canUseBrawl) return false;
          const userCode = String(u.brawlPassword || '').trim().toUpperCase();
          return /^[A-Z0-9]{4}$/.test(userCode) && userCode === clean;
        }) || null
      );
    },

    async addUser(userInput) {
      const safeUsername = slugifyUsername(userInput.username || userInput.displayName || 'usuario');
      const payload = normalizeUser(
        Object.assign({}, userInput, {
          id:
            userInput.id ||
            (userInput.profileKind === 'miguel' || userInput.profileKind === 'sophia'
              ? userInput.profileKind
              : generateId('usr')),
          username: safeUsername || generateId('usr'),
          displayName: (userInput.displayName || userInput.username || 'Integrante').trim(),
          brawlPassword: String(userInput.brawlPassword || '').trim().toUpperCase().slice(0, 4),
          personalPhotos: Array.isArray(userInput.personalPhotos) ? userInput.personalPhotos : [],
        })
      );
      return this.addItem(FIRESTORE_COLLECTIONS.USERS, payload);
    },

    async updateUser(id, partial) {
      const users = await this.getItems(FIRESTORE_COLLECTIONS.USERS);
      const idx = users.findIndex(function (entry) { return entry.id === id; });
      if (idx === -1) {
        throw new Error('Registro não encontrado em ' + FIRESTORE_COLLECTIONS.USERS + ': ' + id);
      }

      const nextPartial = Object.assign({}, partial);
      if (Object.prototype.hasOwnProperty.call(nextPartial, 'brawlPassword')) {
        nextPartial.brawlPassword = String(nextPartial.brawlPassword || '')
          .trim()
          .toUpperCase()
          .slice(0, 4);
      }

      const mergedRaw = Object.assign({}, users[idx], nextPartial, {
        id: users[idx].id,
        updatedAt: new Date().toISOString(),
      });
      if (nextPartial.permissions) {
        const approve = Boolean(nextPartial.permissions.approvePending);
        mergedRaw.isResponsible = approve;
        if (!approve) {
          mergedRaw.responsibleFor = '';
        }
      }

      const normalized = normalizeUser(mergedRaw);
      users[idx] = normalized;
      safeWrite(resolveKey(FIRESTORE_COLLECTIONS.USERS), users);
      notify(FIRESTORE_COLLECTIONS.USERS, users);
      syncDocToFirestore(FIRESTORE_COLLECTIONS.USERS, normalized.id, normalized);
      return clone(normalized);
    },

    async deleteUser(id) {
      await this.setUserOffline(id);
      return this.deleteItem(FIRESTORE_COLLECTIONS.USERS, id);
    },

    subscribeToUsers(callback) {
      return this.subscribe(FIRESTORE_COLLECTIONS.USERS, callback);
    },

    async getRanks() {
      const items = await this.getItems(FIRESTORE_COLLECTIONS.RANKS);
      return mergeRanksWithDefaults(items);
    },

    subscribeToRanks(callback) {
      return this.subscribe(FIRESTORE_COLLECTIONS.RANKS, callback);
    },

    async createRank(input) {
      const rawName = String((input && (input.name || input.label)) || '').trim();
      if (!rawName) {
        throw new Error('Informe o nome da nova patente.');
      }
      const cleanLabel = rawName.replace(/[\/\\#?]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!cleanLabel) {
        throw new Error('Nome de patente inválido.');
      }

      const ranks = await this.getRanks();
      const duplicate = ranks.find(function (r) {
        return (
          String(r.id).toLowerCase() === cleanLabel.toLowerCase() ||
          String(r.label).toLowerCase() === cleanLabel.toLowerCase()
        );
      });
      if (duplicate) {
        throw new Error('Já existe uma patente chamada "' + duplicate.label + '".');
      }

      const copyFrom = (input && input.copyFromRank) || 'Soldado';
      const basePermissions = getDefaultPermissionsForRank(copyFrom);
      const maxOrder = ranks.reduce(function (acc, r) {
        return Math.max(acc, Number(r.order) || 0);
      }, 5);

      const created = normalizeRankDefinition(
        {
          id: cleanLabel,
          label: cleanLabel,
          order: maxOrder + 1,
          scope: 'outros',
          isSystem: false,
          permissions: basePermissions,
          updatedAt: new Date().toISOString(),
        },
        maxOrder + 1
      );

      ranks.push(created);
      const merged = mergeRanksWithDefaults(ranks);
      safeWrite(STORAGE_KEYS.RANKS, merged);
      notify(FIRESTORE_COLLECTIONS.RANKS, merged);
      syncDocToFirestore(FIRESTORE_COLLECTIONS.RANKS, created.id, created);
      return clone(created);
    },

    async previewRankPermissionChanges(rankId, nextPermissionsRaw) {
      const ranks = await this.getRanks();
      const rankObj = ranks.find(function (r) {
        return r.id === rankId || r.label === rankId;
      });
      if (!rankObj) {
        throw new Error('Patente não encontrada: ' + rankId);
      }

      const prevPerms = normalizeRankPermissions(rankObj.id, rankObj.permissions);
      const nextPerms = normalizeRankPermissions(rankObj.id, nextPermissionsRaw);
      const addedKeys = [];
      const removedKeys = [];

      PERMISSIONS_CATALOG.forEach(function (perm) {
        const had = Boolean(prevPerms[perm.key]);
        const hasNext = Boolean(nextPerms[perm.key]);
        if (!had && hasNext) addedKeys.push(perm.key);
        else if (had && !hasNext) removedKeys.push(perm.key);
      });

      const users = await this.getUsers();
      const affectedUsers = users.filter(function (u) {
        return u.rank === rankObj.id;
      });

      const affectedRemovals = [];
      affectedUsers.forEach(function (user) {
        removedKeys.forEach(function (permKey) {
          const permMeta = PERMISSIONS_CATALOG.find(function (p) { return p.key === permKey; });
          const userHasPerm = Boolean(user.permissions && user.permissions[permKey]);
          const hadExceptionTrue = Boolean(
            user.permissionExceptions && user.permissionExceptions[permKey] === true
          );
          if (userHasPerm || hadExceptionTrue) {
            affectedRemovals.push({
              occurrenceKey: user.id + '::' + permKey,
              userId: user.id,
              displayName: user.displayName || user.username,
              username: user.username,
              profileKind: user.profileKind || 'outro',
              permKey: permKey,
              permLabel: permMeta ? permMeta.label : permKey,
              isPreviousException: hadExceptionTrue,
            });
          }
        });
      });

      return {
        rank: clone(rankObj),
        prevPermissions: prevPerms,
        nextPermissions: nextPerms,
        addedKeys: addedKeys,
        removedKeys: removedKeys,
        affectedUsersCount: affectedUsers.length,
        affectedRemovals: affectedRemovals,
      };
    },

    async saveRankPermissions(rankId, nextPermissionsRaw, options) {
      const opts = options || {};
      const mode = opts.mode === 'force' ? 'force' : 'with_exceptions';
      const decisions = opts.decisions && typeof opts.decisions === 'object' ? opts.decisions : {};

      const preview = await this.previewRankPermissionChanges(rankId, nextPermissionsRaw);
      const targetRank = preview.rank;
      const nextPerms = preview.nextPermissions;
      const addedKeys = preview.addedKeys;
      const removedKeys = preview.removedKeys;

      const ranks = await this.getRanks();
      const nowIso = new Date().toISOString();
      const updatedRank = normalizeRankDefinition(
        Object.assign({}, targetRank, {
          permissions: nextPerms,
          updatedAt: nowIso,
        }),
        targetRank.order
      );

      const nextRanks = ranks.map(function (r) {
        return r.id === updatedRank.id ? updatedRank : r;
      });
      safeWrite(STORAGE_KEYS.RANKS, nextRanks);
      notify(FIRESTORE_COLLECTIONS.RANKS, nextRanks);
      syncDocToFirestore(FIRESTORE_COLLECTIONS.RANKS, updatedRank.id, updatedRank);

      const users = await this.getUsers();
      let updatedUsersCount = 0;
      let clearedExceptionsCount = 0;
      let keptExceptionsCount = 0;
      let removedPermsCount = 0;

      const nextUsers = users.map(function (user) {
        if (user.rank !== updatedRank.id) return user;

        updatedUsersCount += 1;
        const previousExceptionsCount = user.permissionExceptions
          ? Object.keys(user.permissionExceptions).length
          : 0;

        let nextUserPerms;
        if (mode === 'force') {
          clearedExceptionsCount += previousExceptionsCount;
          nextUserPerms = Object.assign({}, nextPerms, {
            meet: true,
            adminMaster: updatedRank.id === 'General' || user.profileKind === 'papai',
          });
        } else {
          nextUserPerms = Object.assign({}, nextPerms, user.permissions || {});
          addedKeys.forEach(function (k) {
            nextUserPerms[k] = true;
          });
          removedKeys.forEach(function (k) {
            const decisionKey = user.id + '::' + k;
            const decision = decisions[decisionKey];
            if (decision === 'keep') {
              nextUserPerms[k] = true;
              keptExceptionsCount += 1;
            } else {
              if (user.permissions && user.permissions[k]) {
                removedPermsCount += 1;
              }
              nextUserPerms[k] = false;
            }
          });
          nextUserPerms.meet = true;
          nextUserPerms.adminMaster = updatedRank.id === 'General' || user.profileKind === 'papai';
        }

        const nextExceptions =
          mode === 'force' ? {} : computePermissionExceptions(nextPerms, nextUserPerms);
        const canApprove = Boolean(nextUserPerms.approvePending) && updatedRank.id !== 'General';

        const updatedUser = Object.assign({}, user, {
          permissions: nextUserPerms,
          permissionExceptions: nextExceptions,
          isResponsible: canApprove,
          responsibleFor: canApprove ? user.responsibleFor || 'miguel' : '',
          updatedAt: nowIso,
        });

        syncDocToFirestore(FIRESTORE_COLLECTIONS.USERS, updatedUser.id, updatedUser);
        return updatedUser;
      });

      safeWrite(STORAGE_KEYS.USERS, nextUsers);
      notify(FIRESTORE_COLLECTIONS.USERS, nextUsers);

      return {
        mode: mode,
        rank: clone(updatedRank),
        updatedUsersCount: updatedUsersCount,
        clearedExceptionsCount: clearedExceptionsCount,
        keptExceptionsCount: keptExceptionsCount,
        removedPermsCount: removedPermsCount,
      };
    },

    // =========================================================================
    // Convites (Padrão & Brawl Stars) e Aprovações
    // =========================================================================

    async getInvites() {
      return this.getItems(FIRESTORE_COLLECTIONS.INVITES);
    },

    subscribeToInvites(callback) {
      return this.subscribe(FIRESTORE_COLLECTIONS.INVITES, callback);
    },

    async createInvite(params) {
      const creatorKind =
        params.createdByKind === 'sophia'
          ? 'sophia'
          : params.createdByKind === 'miguel'
          ? 'miguel'
          : params.createdByKind === 'papai'
          ? 'papai'
          : 'outro';
      const rawPrefix =
        creatorKind === 'miguel'
          ? 'MIG'
          : creatorKind === 'sophia'
          ? 'SOP'
          : creatorKind === 'papai'
          ? 'QGP'
          : slugifyUsername(params.createdByName || 'QGU').toUpperCase().slice(0, 3) || 'QGU';
      const prefix = rawPrefix.padEnd(3, 'G');
      const randomNum = Math.floor(1000 + Math.random() * 9000);
      const code = prefix + '-' + randomNum;

      return this.addItem(FIRESTORE_COLLECTIONS.INVITES, {
        code: code,
        createdByUserId: params.createdByUserId || '',
        createdByKind: creatorKind,
        createdByName: params.createdByName || 'Integrante',
        guestHintName: (params.guestHintName || '').trim(),
        status: 'open',
        registeredUserId: '',
        approvedByName: '',
      });
    },

    async getInviteByCode(code) {
      const clean = String(code || '').trim().toUpperCase();
      if (!clean) return null;
      const invites = await this.getInvites();
      return invites.find(function (inv) { return String(inv.code || '').toUpperCase() === clean; }) || null;
    },

    async submitInviteRegistration(code, formInput) {
      const invite = await this.getInviteByCode(code);
      if (!invite) throw new Error('Código de convite não encontrado.');
      if (invite.status !== 'open') throw new Error('Este convite já foi utilizado.');

      const newUser = await this.addUser({
        profileKind: 'outro',
        username: formInput.username,
        displayName: formInput.displayName,
        sex: formInput.sex || 'Masculino',
        rank: 'Recruta',
        password: formInput.password,
        avatarUrl: '',
        approvalStatus: 'pending',
        invitedBy: invite.createdByKind,
        signupOrigin: 'invite_code',
        inviteId: invite.id,
        permissions: getDefaultPermissionsForRank('Recruta'),
      });

      await this.updateItem(FIRESTORE_COLLECTIONS.INVITES, invite.id, {
        status: 'pending_approval',
        registeredUserId: newUser.id,
        registeredDisplayName: newUser.displayName,
      });

      return { user: newUser, invite: invite };
    },

    async submitBrawlStarsRegistration(brawlCode, formInput) {
      const owner = await this.findUserByBrawlPassword(brawlCode);
      if (!owner) {
        throw new Error('Senha Brawl Stars inválida ou expirada.');
      }

      const inviterName = String(formInput.inviterName || '').trim();
      const inviterLower = inviterName.toLowerCase();
      let invitedByKind = owner.profileKind || 'papai';
      if (inviterLower.indexOf('miguel') !== -1) invitedByKind = 'miguel';
      else if (inviterLower.indexOf('sophia') !== -1) invitedByKind = 'sophia';

      const newUser = await this.addUser({
        profileKind: 'outro',
        username: formInput.username,
        displayName: formInput.displayName,
        sex: formInput.sex || 'Masculino',
        rank: 'Recruta',
        password: formInput.password,
        avatarUrl: '',
        approvalStatus: 'pending',
        invitedBy: invitedByKind,
        brawlInviterName: inviterName || owner.displayName,
        signupOrigin: 'brawl_stars',
        permissions: getDefaultPermissionsForRank('Recruta'),
      });

      await this.addAlert(
        '⭐ Brawl Stars (' + (inviterName || owner.displayName) + ')',
        newUser.displayName + ' solicitou entrada no QG via Brawl Stars.',
        'brawl_signup'
      );

      return { user: newUser, owner: owner };
    },

    canUserApprovePending(approver, pendingUser) {
      if (!approver || !pendingUser) return false;
      if (approver.rank === 'General' || approver.profileKind === 'papai') return true;
      const hasApprovePerm =
        Boolean(approver.isResponsible) ||
        Boolean(approver.permissions && approver.permissions.approvePending);
      if (
        approver.approvalStatus === 'approved' &&
        hasApprovePerm &&
        approver.responsibleFor &&
        pendingUser.invitedBy === approver.responsibleFor
      ) {
        return true;
      }
      return false;
    },

    async approvePendingUser(pendingUserId, approverUser) {
      const target = await this.getUserById(pendingUserId);
      if (!target) throw new Error('Usuário pendente não encontrado.');
      if (!this.canUserApprovePending(approverUser, target)) {
        throw new Error('Você não tem permissão para aprovar este cadastro.');
      }

      const updatedUser = await this.updateUser(target.id, {
        approvalStatus: 'approved',
        approvedByName: approverUser.displayName || approverUser.username,
      });

      if (target.inviteId) {
        try {
          await this.updateItem(FIRESTORE_COLLECTIONS.INVITES, target.inviteId, {
            status: 'approved',
            approvedByName: approverUser.displayName || approverUser.username,
          });
        } catch (err) {
          console.warn('[QGDataService] Convite associado não encontrado:', err);
        }
      }

      return updatedUser;
    },

    async rejectPendingUser(pendingUserId, approverUser) {
      const target = await this.getUserById(pendingUserId);
      if (!target) throw new Error('Usuário pendente não encontrado.');
      if (!this.canUserApprovePending(approverUser, target)) {
        throw new Error('Você não tem permissão para recusar este cadastro.');
      }

      if (target.inviteId) {
        try {
          await this.updateItem(FIRESTORE_COLLECTIONS.INVITES, target.inviteId, {
            status: 'rejected',
            approvedByName: approverUser.displayName || approverUser.username,
          });
        } catch (err) {
          console.warn('[QGDataService] Convite associado não encontrado:', err);
        }
      }

      await this.deleteUser(target.id);
      return true;
    },

    // =========================================================================
    // Galeria de Fotos Padrão & Upload
    // =========================================================================

    async getDefaultGallery() {
      return this.getItems(FIRESTORE_COLLECTIONS.DEFAULT_GALLERY);
    },

    async addDefaultPhoto(photoMeta) {
      return this.addItem(FIRESTORE_COLLECTIONS.DEFAULT_GALLERY, {
        url: photoMeta.url,
        label: photoMeta.label || 'Foto Padrão',
        forBoy: Boolean(photoMeta.forBoy),
        forGirl: Boolean(photoMeta.forGirl),
        simulated: Boolean(photoMeta.simulated),
      });
    },

    async deleteDefaultPhoto(photoId) {
      return this.deleteItem(FIRESTORE_COLLECTIONS.DEFAULT_GALLERY, photoId);
    },

    subscribeToDefaultGallery(callback) {
      return this.subscribe(FIRESTORE_COLLECTIONS.DEFAULT_GALLERY, callback);
    },

    async uploadPhotoFile(file, scope, userId) {
      if (!file) throw new Error('Selecione um arquivo de imagem.');
      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
      if (allowedTypes.indexOf(file.type) === -1) {
        throw new Error('Formato inválido. Use apenas JPG, PNG ou WEBP.');
      }

      const safeUser = slugifyUsername(userId || 'usuario') || 'usuario';
      const formData = new FormData();
      formData.append('file', file);
      formData.append('scope', scope === 'padrao' ? 'padrao' : 'usuarios');
      if (scope !== 'padrao') formData.append('userId', safeUser);

      try {
        const res = await fetch('upload.php', {
          method: 'POST',
          body: formData,
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.indexOf('application/json') !== -1) {
          const data = await res.json();
          if (data && data.ok && data.url) {
            return { url: data.url, simulated: false };
          }
          if (data && data.error) throw new Error(data.error);
        }
      } catch (networkErr) {
        if (networkErr && networkErr.message && networkErr.message.indexOf('Formato') !== -1) {
          throw networkErr;
        }
      }

      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      const fileSlug = 'foto_' + Date.now().toString(36) + '.' + ext;
      const simulatedUrl =
        scope === 'padrao'
          ? './uploads/padrao/' + fileSlug
          : './uploads/usuarios/' + safeUser + '/' + fileSlug;

      const microThumb = await createMicroPreviewThumbnail(file);
      if (microThumb) savePreviewCache(simulatedUrl, microThumb);

      return { url: simulatedUrl, simulated: true };
    },

    resolvePhotoDisplaySrc(url) {
      if (!url) return '';
      const cache = safeRead(STORAGE_KEYS.PREVIEW_CACHE, {});
      if (cache && typeof cache[url] === 'string' && cache[url]) return cache[url];
      if (typeof url === 'string' && (url.indexOf('/uploads/') === 0 || url.indexOf('uploads/') === 0)) {
        const rel = url.indexOf('/') === 0 ? '.' + url : './' + url;
        if (cache && typeof cache[rel] === 'string' && cache[rel]) return cache[rel];
        return rel;
      }
      return url;
    },

    // =========================================================================
    // Alertas / Chamadas no QG
    // =========================================================================

    async getAlerts() {
      return this.getItems(FIRESTORE_COLLECTIONS.ALERTS);
    },

    async addAlert(fromUser, message, type) {
      return this.addItem(FIRESTORE_COLLECTIONS.ALERTS, {
        fromUser: fromUser || 'Família',
        message: message,
        type: type || 'call',
        read: false,
      });
    },

    async deleteAlert(alertId) {
      return this.deleteItem(FIRESTORE_COLLECTIONS.ALERTS, alertId);
    },

    subscribeToAlerts(callback) {
      return this.subscribe(FIRESTORE_COLLECTIONS.ALERTS, callback);
    },

    // =========================================================================
    // Salas de Chat, Mensagens, Regra de 6h e Histórico do Papai
    // =========================================================================

    async expireStaleChatRooms() {
      const rooms = safeRead(STORAGE_KEYS.CHAT_ROOMS, DEFAULT_CHAT_ROOMS);
      const now = Date.now();
      let changed = false;
      const updated = (rooms || []).map(function (room) {
        if (room.isFixed || room.status === 'expired') return room;
        const emptySince = room.emptySince ? Number(room.emptySince) : 0;
        const activeMembers = Array.isArray(room.activeMembers) ? room.activeMembers : [];
        if (activeMembers.length === 0 && emptySince && now - emptySince >= SIX_HOURS_MS) {
          changed = true;
          return Object.assign({}, room, {
            status: 'expired',
            isActive: false,
            expiredAt: new Date(now).toISOString(),
          });
        }
        return room;
      });
      if (changed) {
        safeWrite(STORAGE_KEYS.CHAT_ROOMS, updated);
        notify(FIRESTORE_COLLECTIONS.CHAT_ROOMS, updated);
      }
      return updated;
    },

    async getChatRooms() {
      const saved = await this.expireStaleChatRooms();
      const byId = new Map((saved || []).map(function (r) { return [r.id, r]; }));
      const fixedMerged = DEFAULT_CHAT_ROOMS.map(function (def) {
        const existing = byId.get(def.id);
        return existing ? Object.assign({}, def, existing) : clone(def);
      });
      const extraRooms = (saved || []).filter(function (r) {
        return !DEFAULT_CHAT_ROOMS.some(function (def) { return def.id === r.id; });
      });
      return fixedMerged.concat(extraRooms);
    },

    canUserSeeRoomInLobby(room, user) {
      if (!room || !user) return false;
      if (room.status === 'expired') return false;
      const kind = user.profileKind || '';
      const isPapai = user.rank === 'General' || kind === 'papai';
      if (room.isFixed) {
        if (!Array.isArray(room.visibleTo) || room.visibleTo.length === 0) return true;
        return Boolean(kind && room.visibleTo.indexOf(kind) !== -1);
      }
      if (!room.isPrivate) return true;
      if (isPapai) return true;
      if (room.createdById === user.id) return true;
      const invited = Array.isArray(room.invitedUserIds) ? room.invitedUserIds : [];
      const participants = Array.isArray(room.participants) ? room.participants : [];
      return invited.indexOf(user.id) !== -1 || participants.indexOf(user.id) !== -1;
    },

    canUserAccessRoomDirectly(room, user) {
      if (!room || !user) return false;
      const kind = user.profileKind || '';
      const isPapai = user.rank === 'General' || kind === 'papai';
      if (room.isFixed) {
        return this.canUserSeeRoomInLobby(room, user);
      }
      if (isPapai) return true;
      if (room.status === 'expired') return false;
      if (room.createdById === user.id) return true;
      const participants = Array.isArray(room.participants) ? room.participants : [];
      const invited = Array.isArray(room.invitedUserIds) ? room.invitedUserIds : [];
      const approved = Array.isArray(room.approvedVisitorIds) ? room.approvedVisitorIds : [];
      return (
        participants.indexOf(user.id) !== -1 ||
        invited.indexOf(user.id) !== -1 ||
        approved.indexOf(user.id) !== -1
      );
    },

    filterChatRoomsForUser(rooms, user) {
      const self = this;
      const kind = user && user.profileKind ? user.profileKind : '';
      const all = Array.isArray(rooms) && rooms.length ? rooms : DEFAULT_CHAT_ROOMS;

      const withTitle = all.map(function (room) {
        const displayTitle =
          (room.nameByProfile && kind && room.nameByProfile[kind]) || room.defaultName || 'Sala';
        return Object.assign({}, room, { displayTitle: displayTitle });
      });

      const fixedRooms = withTitle.filter(function (room) {
        return Boolean(room.isFixed) && self.canUserSeeRoomInLobby(room, user);
      });

      const activeRooms = withTitle.filter(function (room) {
        if (room.status === 'expired') return false;
        if (room.isFixed) return Boolean(room.isActive) && self.canUserSeeRoomInLobby(room, user);
        return self.canUserSeeRoomInLobby(room, user);
      });

      const expiredRooms = withTitle.filter(function (room) {
        return !room.isFixed && room.status === 'expired';
      });

      return {
        fixedRooms: fixedRooms,
        activeRooms: activeRooms,
        expiredRooms: expiredRooms,
      };
    },

    async createChatRoom(input) {
      const creator = input.createdByUser;
      if (!creator) throw new Error('Usuário não identificado.');
      const name = String(input.name || '').trim();
      if (!name) throw new Error('Informe o nome da sala.');

      const isPrivate = Boolean(input.isPrivate);
      const invitedIds = Array.isArray(input.invitedUserIds) ? input.invitedUserIds.slice() : [];
      if (invitedIds.indexOf(creator.id) === -1) invitedIds.push(creator.id);

      const allUsers = await this.getUsers();
      const participantNames = [];
      invitedIds.forEach(function (uid) {
        const found = allUsers.find(function (u) { return u.id === uid; });
        if (found && participantNames.indexOf(found.displayName) === -1) {
          participantNames.push(found.displayName);
        }
      });

      const newRoom = {
        id: generateId('sala'),
        slug: slugifyUsername(name) || generateId('sl'),
        isFixed: false,
        isPrivate: isPrivate,
        isActive: true,
        status: 'active',
        defaultName: name,
        participants: invitedIds,
        participantsLabel: isPrivate
          ? 'Privada · ' + (participantNames.join(', ') || creator.displayName)
          : 'Pública · Criada por ' + creator.displayName,
        visibleTo: [],
        invitedUserIds: isPrivate ? invitedIds : [],
        approvedVisitorIds: [creator.id],
        joinRequests: [],
        activeMembers: [],
        emptySince: Date.now(),
        expiredAt: null,
        createdById: creator.id,
        createdByName: creator.displayName || creator.username,
        createdAt: new Date().toISOString(),
      };

      const rooms = await this.getChatRooms();
      rooms.push(newRoom);
      safeWrite(STORAGE_KEYS.CHAT_ROOMS, rooms);
      notify(FIRESTORE_COLLECTIONS.CHAT_ROOMS, rooms);
      return clone(newRoom);
    },

    async updateChatRoom(roomId, partial) {
      const rooms = await this.getChatRooms();
      const idx = rooms.findIndex(function (r) { return r.id === roomId; });
      if (idx === -1) throw new Error('Sala não encontrada.');
      rooms[idx] = Object.assign({}, rooms[idx], partial, {
        id: rooms[idx].id,
        updatedAt: new Date().toISOString(),
      });
      safeWrite(STORAGE_KEYS.CHAT_ROOMS, rooms);
      notify(FIRESTORE_COLLECTIONS.CHAT_ROOMS, rooms);
      return clone(rooms[idx]);
    },

    async deleteChatRoom(roomId) {
      const rooms = await this.getChatRooms();
      const target = rooms.find(function (r) { return r.id === roomId; });
      if (target && target.isFixed) {
        throw new Error('As 3 salas fixas padrão não podem ser excluídas.');
      }
      const next = rooms.filter(function (r) { return r.id !== roomId; });
      safeWrite(STORAGE_KEYS.CHAT_ROOMS, next);
      notify(FIRESTORE_COLLECTIONS.CHAT_ROOMS, next);
      return true;
    },

    async requestJoinPublicRoom(roomId, user) {
      if (!user) return null;
      const rooms = await this.getChatRooms();
      const idx = rooms.findIndex(function (r) { return r.id === roomId; });
      if (idx === -1) return null;
      const room = rooms[idx];
      if (this.canUserAccessRoomDirectly(room, user)) return clone(room);

      const reqs = Array.isArray(room.joinRequests) ? room.joinRequests.slice() : [];
      const existing = reqs.find(function (rq) { return rq.userId === user.id; });
      if (!existing) {
        reqs.push({
          userId: user.id,
          displayName: user.displayName || user.username,
          rank: user.rank || 'Recruta',
          status: 'pending',
          requestedAt: new Date().toISOString(),
        });
      } else if (existing.status === 'rejected') {
        return clone(room);
      }
      rooms[idx] = Object.assign({}, room, { joinRequests: reqs });
      safeWrite(STORAGE_KEYS.CHAT_ROOMS, rooms);
      notify(FIRESTORE_COLLECTIONS.CHAT_ROOMS, rooms);
      return clone(rooms[idx]);
    },

    async respondJoinRequest(roomId, requesterId, accept) {
      const rooms = await this.getChatRooms();
      const idx = rooms.findIndex(function (r) { return r.id === roomId; });
      if (idx === -1) return null;
      const room = rooms[idx];
      const reqs = (Array.isArray(room.joinRequests) ? room.joinRequests : []).map(function (rq) {
        if (rq.userId !== requesterId) return rq;
        return Object.assign({}, rq, { status: accept ? 'approved' : 'rejected' });
      });
      const approved = Array.isArray(room.approvedVisitorIds) ? room.approvedVisitorIds.slice() : [];
      const participants = Array.isArray(room.participants) ? room.participants.slice() : [];
      if (accept) {
        if (approved.indexOf(requesterId) === -1) approved.push(requesterId);
        if (participants.indexOf(requesterId) === -1) participants.push(requesterId);
      }
      rooms[idx] = Object.assign({}, room, {
        joinRequests: reqs,
        approvedVisitorIds: approved,
        participants: participants,
      });
      safeWrite(STORAGE_KEYS.CHAT_ROOMS, rooms);
      notify(FIRESTORE_COLLECTIONS.CHAT_ROOMS, rooms);
      return clone(rooms[idx]);
    },

    async enterChatRoom(roomId, user) {
      if (!user) return null;
      const rooms = await this.getChatRooms();
      const idx = rooms.findIndex(function (r) { return r.id === roomId; });
      if (idx === -1) return null;
      const room = rooms[idx];
      const activeMembers = Array.isArray(room.activeMembers) ? room.activeMembers.slice() : [];
      if (activeMembers.indexOf(user.id) === -1) activeMembers.push(user.id);
      rooms[idx] = Object.assign({}, room, {
        activeMembers: activeMembers,
        emptySince: null,
      });
      safeWrite(STORAGE_KEYS.CHAT_ROOMS, rooms);
      notify(FIRESTORE_COLLECTIONS.CHAT_ROOMS, rooms);
      return clone(rooms[idx]);
    },

    async leaveChatRoom(roomId, userId) {
      if (!userId) return null;
      const rooms = await this.getChatRooms();
      const idx = rooms.findIndex(function (r) { return r.id === roomId; });
      if (idx === -1) return null;
      const room = rooms[idx];
      const activeMembers = (Array.isArray(room.activeMembers) ? room.activeMembers : []).filter(function (id) {
        return id !== userId;
      });
      rooms[idx] = Object.assign({}, room, {
        activeMembers: activeMembers,
        emptySince: activeMembers.length === 0 ? room.emptySince || Date.now() : null,
      });
      safeWrite(STORAGE_KEYS.CHAT_ROOMS, rooms);
      notify(FIRESTORE_COLLECTIONS.CHAT_ROOMS, rooms);
      return clone(rooms[idx]);
    },

    async simulateRoomEmpty6Hours(roomId) {
      const rooms = await this.getChatRooms();
      const idx = rooms.findIndex(function (r) { return r.id === roomId; });
      if (idx === -1) throw new Error('Sala não encontrada.');
      if (rooms[idx].isFixed) throw new Error('Salas fixas não expiram.');
      rooms[idx] = Object.assign({}, rooms[idx], {
        activeMembers: [],
        emptySince: Date.now() - (SIX_HOURS_MS + 2000),
      });
      safeWrite(STORAGE_KEYS.CHAT_ROOMS, rooms);
      return this.expireStaleChatRooms();
    },

    subscribeToChatRooms(callback) {
      return this.subscribe(FIRESTORE_COLLECTIONS.CHAT_ROOMS, callback);
    },

    async getChatMessages(roomId) {
      const all = await this.getItems(FIRESTORE_COLLECTIONS.CHAT_MESSAGES);
      if (!roomId) return all;
      return (all || []).filter(function (m) { return m.roomId === roomId; });
    },

    async sendChatMessage(roomId, msgInput) {
      const rooms = await this.getChatRooms();
      const room = rooms.find(function (r) { return r.id === roomId; });
      const msgId = generateId('msg');
      const nowIso = new Date().toISOString();
      const payload = {
        id: msgId,
        roomId: roomId,
        roomTitle: room ? room.defaultName : 'Chat',
        isFixedRoom: Boolean(room && room.isFixed),
        senderId: msgInput.senderId,
        senderName: msgInput.senderName || 'Integrante',
        senderSex: msgInput.senderSex || 'Masculino',
        senderAvatarUrl: msgInput.senderAvatarUrl || '',
        type: msgInput.type || 'text',
        text: msgInput.text || '',
        sticker: msgInput.sticker || null,
        mediaUrl: msgInput.mediaUrl || '',
        mediaMime: msgInput.mediaMime || '',
        mediaLabel: msgInput.mediaLabel || '',
        audioUrl: msgInput.audioUrl || '',
        audioDurationSec: msgInput.audioDurationSec || 0,
        isSimulatedAudio: Boolean(msgInput.isSimulatedAudio),
        isLocalVideoFallback: Boolean(msgInput.isLocalVideoFallback),
        hiddenForUserIds: [],
        createdAt: nowIso,
      };

      const messages = safeRead(STORAGE_KEYS.CHAT_MESSAGES, []);
      messages.push(payload);
      safeWrite(STORAGE_KEYS.CHAT_MESSAGES, messages);
      notify(FIRESTORE_COLLECTIONS.CHAT_MESSAGES, messages);

      if (room && !room.isActive) {
        await this.updateChatRoom(room.id, { isActive: true });
      }

      if (payload.type === 'image' || payload.type === 'video') {
        const participantIds = room && Array.isArray(room.participants) ? room.participants.slice() : [];
        if (payload.senderId && participantIds.indexOf(payload.senderId) === -1) {
          participantIds.push(payload.senderId);
        }
        await this.addMediaRecord({
          id: 'med_' + msgId,
          messageId: msgId,
          roomId: roomId,
          roomTitle: room ? room.defaultName : 'Chat',
          isFixedRoom: Boolean(room && room.isFixed),
          senderId: payload.senderId,
          senderName: payload.senderName,
          participantIds: participantIds,
          type: payload.type,
          url: payload.mediaUrl,
          label: payload.mediaLabel || (payload.type === 'video' ? 'Vídeo no chat' : 'Foto no chat'),
          isLocalVideoFallback: payload.isLocalVideoFallback,
          hiddenForUserIds: [],
          createdAt: nowIso,
        });
      }

      return clone(payload);
    },

    subscribeToChatMessages(callback) {
      return this.subscribe(FIRESTORE_COLLECTIONS.CHAT_MESSAGES, callback);
    },

    // =========================================================================
    // Figurinhas e Emojis (3 Camadas Diretas: Neutro, Menino, Menina)
    // =========================================================================

    async getStickersAndEmojis() {
      return this.getItems(FIRESTORE_COLLECTIONS.STICKERS);
    },

    async addStickerOrEmoji(item) {
      return this.addItem(FIRESTORE_COLLECTIONS.STICKERS, {
        kind: item.kind === 'emoji' ? 'emoji' : 'sticker',
        layer: item.layer === 'menino' || item.layer === 'menina' ? item.layer : 'neutro',
        label: String(item.label || '').trim() || 'Item QG',
        symbol: String(item.symbol || '').trim() || '⭐',
        bgColor: item.bgColor || '#eff6ff',
        accentColor: item.accentColor || '#1d4ed8',
        anim: item.anim || 'pulse',
        imageUrl: item.imageUrl || '',
      });
    },

    async deleteStickerOrEmoji(id) {
      return this.deleteItem(FIRESTORE_COLLECTIONS.STICKERS, id);
    },

    subscribeToStickers(callback) {
      return this.subscribe(FIRESTORE_COLLECTIONS.STICKERS, callback);
    },

    // =========================================================================
    // Galeria do Usuário (3 Blocos) & Moderação da Galeria no Admin do Papai
    // =========================================================================

    async getMediaLibrary() {
      return this.getItems(FIRESTORE_COLLECTIONS.MEDIA_LIBRARY);
    },

    async addMediaRecord(record) {
      const list = safeRead(STORAGE_KEYS.MEDIA_LIBRARY, []);
      list.push(record);
      safeWrite(STORAGE_KEYS.MEDIA_LIBRARY, list);
      notify(FIRESTORE_COLLECTIONS.MEDIA_LIBRARY, list);
      return clone(record);
    },

    subscribeToMediaLibrary(callback) {
      return this.subscribe(FIRESTORE_COLLECTIONS.MEDIA_LIBRARY, callback);
    },

    async getUserGalleryData(user) {
      if (!user) return { profilePhotos: [], fixedChatsMedia: {}, otherChatsMedia: [] };
      const allMedia = await this.getMediaLibrary();
      const rooms = await this.getChatRooms();
      const uid = user.id;
      const kind = user.profileKind || '';
      const isPapai = user.rank === 'General' || kind === 'papai';

      const profilePhotos = (Array.isArray(user.personalPhotos) ? user.personalPhotos : [])
        .filter(function (photo) {
          const hiddenList = Array.isArray(photo.hiddenForUserIds) ? photo.hiddenForUserIds : [];
          return hiddenList.indexOf(uid) === -1;
        })
        .map(function (photo) {
          return {
            id: photo.id,
            source: 'profile',
            ownerUserId: uid,
            type: 'image',
            url: photo.url,
            label: 'Foto de Perfil',
            createdAt: photo.createdAt || '',
          };
        });

      const fixedChatsMedia = {};
      if (isPapai || kind === 'miguel') fixedChatsMedia.sala_familia = [];
      if (isPapai || kind === 'sophia') fixedChatsMedia.sala_familia = [];
      if (isPapai || kind === 'miguel') fixedChatsMedia.sala_miguel = [];
      if (isPapai || kind === 'sophia') fixedChatsMedia.sala_sophia = [];

      const otherChatsMedia = [];

      (allMedia || []).forEach(function (item) {
        const hiddenList = Array.isArray(item.hiddenForUserIds) ? item.hiddenForUserIds : [];
        if (hiddenList.indexOf(uid) !== -1) return;

        const room = rooms.find(function (r) { return r.id === item.roomId; });
        const participants = Array.isArray(item.participantIds) ? item.participantIds : [];
        const roomParticipants = room && Array.isArray(room.participants) ? room.participants : [];

        if (item.roomId === 'sala_familia' || item.roomId === 'sala_miguel' || item.roomId === 'sala_sophia') {
          const allowedFixed =
            isPapai ||
            (item.roomId === 'sala_familia' && (kind === 'miguel' || kind === 'sophia')) ||
            (item.roomId === 'sala_miguel' && kind === 'miguel') ||
            (item.roomId === 'sala_sophia' && kind === 'sophia');
          if (allowedFixed && fixedChatsMedia[item.roomId]) {
            fixedChatsMedia[item.roomId].push(Object.assign({}, item, { source: 'media_library' }));
          }
          return;
        }

        const isParticipant =
          isPapai ||
          item.senderId === uid ||
          participants.indexOf(uid) !== -1 ||
          roomParticipants.indexOf(uid) !== -1;
        if (isParticipant) {
          otherChatsMedia.push(Object.assign({}, item, { source: 'media_library' }));
        }
      });

      return {
        profilePhotos: profilePhotos.slice().reverse(),
        fixedChatsMedia: fixedChatsMedia,
        otherChatsMedia: otherChatsMedia.slice().reverse(),
      };
    },

    async getAdminUserGalleryItems(targetUserId) {
      if (!targetUserId) return [];
      const users = await this.getUsers();
      const targetUser = users.find(function (u) { return u.id === targetUserId; });
      const allMedia = await this.getMediaLibrary();
      const rooms = await this.getChatRooms();
      const items = [];

      if (targetUser && Array.isArray(targetUser.personalPhotos)) {
        targetUser.personalPhotos.forEach(function (photo) {
          const hiddenList = Array.isArray(photo.hiddenForUserIds) ? photo.hiddenForUserIds : [];
          items.push({
            id: photo.id,
            source: 'profile',
            ownerUserId: targetUser.id,
            type: 'image',
            url: photo.url,
            label: 'Foto de Perfil',
            roomTitle: 'Perfil de ' + targetUser.displayName,
            isHiddenForTarget: hiddenList.indexOf(targetUserId) !== -1,
            createdAt: photo.createdAt || '',
          });
        });
      }

      (allMedia || []).forEach(function (item) {
        const room = rooms.find(function (r) { return r.id === item.roomId; });
        const participants = Array.isArray(item.participantIds) ? item.participantIds : [];
        const roomParticipants = room && Array.isArray(room.participants) ? room.participants : [];
        const belongs =
          item.senderId === targetUserId ||
          participants.indexOf(targetUserId) !== -1 ||
          roomParticipants.indexOf(targetUserId) !== -1;
        if (!belongs) return;
        const hiddenList = Array.isArray(item.hiddenForUserIds) ? item.hiddenForUserIds : [];
        items.push(
          Object.assign({}, item, {
            source: 'media_library',
            isHiddenForTarget: hiddenList.indexOf(targetUserId) !== -1,
          })
        );
      });

      return items.reverse();
    },

    async toggleHideMediaForUser(item, targetUserId) {
      if (!item || !targetUserId) return false;
      if (item.source === 'profile') {
        const user = await this.getUserById(item.ownerUserId || targetUserId);
        if (!user) return false;
        const nextPhotos = (user.personalPhotos || []).map(function (p) {
          if (p.id !== item.id) return p;
          const hidden = Array.isArray(p.hiddenForUserIds) ? p.hiddenForUserIds.slice() : [];
          const pos = hidden.indexOf(targetUserId);
          if (pos === -1) hidden.push(targetUserId);
          else hidden.splice(pos, 1);
          return Object.assign({}, p, { hiddenForUserIds: hidden });
        });
        await this.updateUser(user.id, { personalPhotos: nextPhotos });
        return true;
      }

      const list = safeRead(STORAGE_KEYS.MEDIA_LIBRARY, []);
      const next = list.map(function (entry) {
        if (entry.id !== item.id) return entry;
        const hidden = Array.isArray(entry.hiddenForUserIds) ? entry.hiddenForUserIds.slice() : [];
        const pos = hidden.indexOf(targetUserId);
        if (pos === -1) hidden.push(targetUserId);
        else hidden.splice(pos, 1);
        return Object.assign({}, entry, { hiddenForUserIds: hidden });
      });
      safeWrite(STORAGE_KEYS.MEDIA_LIBRARY, next);
      notify(FIRESTORE_COLLECTIONS.MEDIA_LIBRARY, next);

      if (item.messageId) {
        const msgs = safeRead(STORAGE_KEYS.CHAT_MESSAGES, []);
        const nextMsgs = msgs.map(function (m) {
          if (m.id !== item.messageId) return m;
          const hidden = Array.isArray(m.hiddenForUserIds) ? m.hiddenForUserIds.slice() : [];
          const pos = hidden.indexOf(targetUserId);
          if (pos === -1) hidden.push(targetUserId);
          else hidden.splice(pos, 1);
          return Object.assign({}, m, { hiddenForUserIds: hidden });
        });
        safeWrite(STORAGE_KEYS.CHAT_MESSAGES, nextMsgs);
        notify(FIRESTORE_COLLECTIONS.CHAT_MESSAGES, nextMsgs);
      }
      return true;
    },

    async deleteMediaEverywhere(item) {
      if (!item) return false;
      if (item.source === 'profile') {
        const user = await this.getUserById(item.ownerUserId);
        if (!user) return false;
        const nextPhotos = (user.personalPhotos || []).filter(function (p) { return p.id !== item.id; });
        const nextAvatar = user.avatarUrl === item.url ? '' : user.avatarUrl;
        await this.updateUser(user.id, { personalPhotos: nextPhotos, avatarUrl: nextAvatar });
        return true;
      }

      const list = safeRead(STORAGE_KEYS.MEDIA_LIBRARY, []);
      const next = list.filter(function (entry) { return entry.id !== item.id; });
      safeWrite(STORAGE_KEYS.MEDIA_LIBRARY, next);
      notify(FIRESTORE_COLLECTIONS.MEDIA_LIBRARY, next);

      if (item.messageId) {
        const msgs = safeRead(STORAGE_KEYS.CHAT_MESSAGES, []);
        const nextMsgs = msgs.filter(function (m) { return m.id !== item.messageId; });
        safeWrite(STORAGE_KEYS.CHAT_MESSAGES, nextMsgs);
        notify(FIRESTORE_COLLECTIONS.CHAT_MESSAGES, nextMsgs);
      }
      return true;
    },

    async saveChatMediaPreview(file) {
      if (!file) throw new Error('Selecione uma mídia.');
      const isVideo = file.type.indexOf('video/') === 0;
      const isImage = file.type.indexOf('image/') === 0;
      if (!isImage && !isVideo) {
        throw new Error('Selecione uma imagem ou vídeo válido.');
      }

      if (isImage) {
        const dataUrl = await compressChatImage(file);
        return { type: 'image', url: dataUrl, isLocalVideoFallback: false, label: file.name || 'Foto' };
      }

      if (file.size <= 420 * 1024) {
        const videoDataUrl = await readBlobAsDataUrl(file);
        return { type: 'video', url: videoDataUrl, isLocalVideoFallback: false, label: file.name || 'Vídeo' };
      }

      const objectUrl = URL.createObjectURL(file);
      return {
        type: 'video',
        url: objectUrl,
        isLocalVideoFallback: true,
        label: file.name || 'Vídeo local',
      };
    },

    async compressStickerImage(file) {
      if (!file) throw new Error('Selecione uma imagem de figurinha.');
      return compressChatImage(file, 220, 0.82);
    },

    // =========================================================================
    // Validação Modular por Área Funcional (Preservando módulos anteriores)
    // =========================================================================

    async getValidationLogs() {
      ensureSeedData();
      bindHubFirestoreSnapshots();
      const saved = safeRead(STORAGE_KEYS.VALIDATION, DEFAULT_VALIDATION_ITEMS);
      return mergeValidationWithDefaults(saved);
    },

    async saveValidationItem(itemId, status, note) {
      const items = await this.getValidationLogs();
      const idx = items.findIndex(function (item) { return item.id === itemId; });
      if (idx === -1) return null;
      items[idx] = Object.assign({}, items[idx], {
        status: status,
        note: typeof note === 'string' ? note : items[idx].note,
        updatedAt: new Date().toISOString(),
      });
      safeWrite(STORAGE_KEYS.VALIDATION, items);
      notify(FIRESTORE_COLLECTIONS.VALIDATION_LOGS, items);
      syncDocToFirestore(FIRESTORE_COLLECTIONS.VALIDATION_LOGS, items[idx].id, items[idx]);
      return clone(items[idx]);
    },

    async resetValidationLogs() {
      const fresh = clone(DEFAULT_VALIDATION_ITEMS);
      safeWrite(STORAGE_KEYS.VALIDATION, fresh);
      notify(FIRESTORE_COLLECTIONS.VALIDATION_LOGS, fresh);
      fresh.forEach(function (item) {
        syncDocToFirestore(FIRESTORE_COLLECTIONS.VALIDATION_LOGS, item.id, item);
      });
      return fresh;
    },
  };

  function savePreviewCache(urlKey, dataUrl) {
    const cache = safeRead(STORAGE_KEYS.PREVIEW_CACHE, {});
    cache[urlKey] = dataUrl;
    safeWrite(STORAGE_KEYS.PREVIEW_CACHE, cache);
  }

  function createMicroPreviewThumbnail(file) {
    return new Promise(function (resolve) {
      const reader = new FileReader();
      reader.onload = function () {
        const img = new Image();
        img.onload = function () {
          try {
            const maxDim = 180;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve('');
              return;
            }
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/jpeg', 0.78));
          } catch (err) {
            resolve('');
          }
        };
        img.onerror = function () { resolve(''); };
        img.src = String(reader.result || '');
      };
      reader.onerror = function () { resolve(''); };
      reader.readAsDataURL(file);
    });
  }

  function compressChatImage(file, maxDimArg, qualityArg) {
    const maxDim = maxDimArg || 720;
    const quality = qualityArg || 0.78;
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () {
        const img = new Image();
        img.onload = function () {
          try {
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(String(reader.result || ''));
              return;
            }
            ctx.drawImage(img, 0, 0, w, h);
            const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
            resolve(canvas.toDataURL(mime, quality));
          } catch (err) {
            resolve(String(reader.result || ''));
          }
        };
        img.onerror = function () { reject(new Error('Não foi possível ler a imagem selecionada.')); };
        img.src = String(reader.result || '');
      };
      reader.onerror = function () { reject(new Error('Falha ao carregar o arquivo de imagem.')); };
      reader.readAsDataURL(file);
    });
  }

  function readBlobAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('Falha ao ler arquivo de mídia.')); };
      reader.readAsDataURL(file);
    });
  }

  global.QGDataService = QGDataService;
})(window);
