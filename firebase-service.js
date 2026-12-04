/**
 * QG do Papai — Camada de Serviço e Persistência Desacoplada (Repository Pattern)
 *
 * Em MVP (Versão 1.0), persiste os dados em localStorage e emula assinaturas
 * em tempo real (pub/sub + evento storage entre abas).
 *
 * Para migrar para o Firebase Firestore no futuro, basta substituir a implementação
 * interna dos métodos abaixo pelas chamadas do SDK oficial (getDoc, setDoc,
 * collection, onSnapshot) mantendo exatamente a mesma interface pública.
 */

(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    CONFIG: 'qgdopapai_v1_config',
    USERS: 'qgdopapai_v1_usuarios',
    VALIDATION: 'qgdopapai_v1_logs_validacao',
    CUSTOM_COLLECTION_PREFIX: 'qgdopapai_v1_col_',
  };

  const FIRESTORE_COLLECTIONS = {
    CONFIG: 'qg_config',
    USERS: 'usuarios',
    VALIDATION_LOGS: 'logs_validacao',
  };

  const DEFAULT_CONFIG = {
    id: 'global',
    version: '1.0',
    meetActive: true,
    meetUrl: 'https://meet.google.com/new',
    meetLabel: 'Papai tá ON no Google Meet',
    dailyMission: 'Espalhar alegria, ajudar em casa e jogar uma partida juntos mais tarde!',
    familySeal: 'Clã Unido & Forte',
    familyMessage:
      'Este QG foi criado com muito amor pelo Papai para estarmos sempre pertinho — conversando, brincando e torcendo um pelo outro todos os dias.',
    familyPhotoUrl: '',
    updatedAt: new Date().toISOString(),
  };

  const DEFAULT_USERS = [
    {
      id: 'usr_papai',
      name: 'Papai',
      role: 'admin',
      avatar: 'papai',
      pin: '2026',
      permissions: {
        chat: true,
        jogos: true,
        admin: true,
        meet: true,
      },
      active: true,
      createdAt: '2026-01-01T10:00:00.000Z',
    },
    {
      id: 'usr_miguel',
      name: 'Miguel',
      role: 'filho',
      avatar: 'menino',
      pin: '1234',
      permissions: {
        chat: true,
        jogos: true,
        admin: false,
        meet: true,
      },
      active: true,
      createdAt: '2026-01-01T10:05:00.000Z',
    },
    {
      id: 'usr_sophia',
      name: 'Sophia',
      role: 'filho',
      avatar: 'menina',
      pin: '5678',
      permissions: {
        chat: true,
        jogos: true,
        admin: false,
        meet: true,
      },
      active: true,
      createdAt: '2026-01-01T10:10:00.000Z',
    },
  ];

  const DEFAULT_VALIDATION_ITEMS = [
    {
      id: 'val_home_logo',
      group: 'Hub Principal (index.html)',
      title: 'Logotipo horizontal oficial centralizado no topo',
      description: 'Verifica exibição responsiva de logo-horizontal.png sem cortes ou distorção.',
      status: 'pending',
      note: '',
    },
    {
      id: 'val_home_meet_banner',
      group: 'Hub Principal (index.html)',
      title: 'Banner "Papai tá ON no Google Meet" visível e clicável',
      description: 'Faixa de largura total visível na Versão 1.0 abrindo o link configurado na Sala de Comando.',
      status: 'pending',
      note: '',
    },
    {
      id: 'val_home_mission',
      group: 'Hub Principal (index.html)',
      title: 'Exibição da Mensagem / Missão do Dia',
      description: 'Texto dinâmico salvo na Sala de Comando aparece corretamente no Hub.',
      status: 'pending',
      note: '',
    },
    {
      id: 'val_home_cards',
      group: 'Hub Principal (index.html)',
      title: 'Grade de Cards Principais (Chat, Jogos, Sala de Comando)',
      description: 'Botões grandes com bom toque no celular apontando para chat.qgdopapai.com.br, jogos.qgdopapai.com.br e sala-de-comando.html.',
      status: 'pending',
      note: '',
    },
    {
      id: 'val_home_footer',
      group: 'Hub Principal (index.html)',
      title: 'Rodapé completo da família na Home',
      description: 'Espaço de foto da família, selo "Clã Unido & Forte", mensagem afetiva, logo-vertical.png pequeno e tag Versão: 1.0.',
      status: 'pending',
      note: '',
    },
    {
      id: 'val_admin_meet',
      group: 'Sala de Comando (sala-de-comando.html)',
      title: 'Toggle do Google Meet e campo de link da reunião',
      description: 'Liga/desliga o status ON/OFF e salva o URL personalizado no localStorage.',
      status: 'pending',
      note: '',
    },
    {
      id: 'val_admin_mission',
      group: 'Sala de Comando (sala-de-comando.html)',
      title: 'Edição da Mensagem / Missão do Dia',
      description: 'Salva e atualiza o recado exibido no Lobby da família.',
      status: 'pending',
      note: '',
    },
    {
      id: 'val_admin_users_crud',
      group: 'Sala de Comando (sala-de-comando.html)',
      title: 'Cadastro, edição e exclusão de usuários (Papai, Miguel, Sophia e Convidados)',
      description: 'Configuração de Nome, Avatar, PIN e permissões granulares (Chat, Jogos, Sala de Comando, Meet).',
      status: 'pending',
      note: '',
    },
    {
      id: 'val_admin_shortcuts',
      group: 'Sala de Comando (sala-de-comando.html)',
      title: 'Atalhos Administrativos para Chat e Jogos como Papai',
      description: 'Botões rápidos para abrir os subdomínios já identificados como Administrador.',
      status: 'pending',
      note: '',
    },
    {
      id: 'val_global_nav_qa',
      group: 'Navegação Global, Mobile-First e QA',
      title: 'Botão flutuante "Versão 1.0", rodapés internos e favicon',
      description: 'Botão flutuante no canto inferior direito em todas as páginas, rodapé compacto nas internas e logo-vertical.png na aba.',
      status: 'pending',
      note: '',
    },
    {
      id: 'val_mobile_ergonomics',
      group: 'Navegação Global, Mobile-First e QA',
      title: 'Ergonomia Mobile-First sem rolagem horizontal',
      description: 'Espaçamento confortável para o polegar, alto contraste ao ar livre e feedback visual ao toque.',
      status: 'pending',
      note: '',
    },
    {
      id: 'val_qa_generator',
      group: 'Navegação Global, Mobile-First e QA',
      title: 'Checklist persistente e Gerador de Log de Correções',
      description: 'Checkboxes/notas salvos localmente e botão de copiar apenas os itens com problema formatados para prompt.',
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
      if (!raw) {
        return clone(fallback);
      }
      return JSON.parse(raw);
    } catch (err) {
      console.warn('[QGDataService] Falha ao ler localStorage:', err);
      return clone(fallback);
    }
  }

  function safeWrite(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn('[QGDataService] Falha ao gravar localStorage:', err);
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
        console.error('[QGDataService] Erro em subscriber:', err);
      }
    });
  }

  function resolveCollectionKey(collectionName) {
    if (collectionName === FIRESTORE_COLLECTIONS.CONFIG) return STORAGE_KEYS.CONFIG;
    if (collectionName === FIRESTORE_COLLECTIONS.USERS) return STORAGE_KEYS.USERS;
    if (collectionName === FIRESTORE_COLLECTIONS.VALIDATION_LOGS) return STORAGE_KEYS.VALIDATION;
    return STORAGE_KEYS.CUSTOM_COLLECTION_PREFIX + collectionName;
  }

  function ensureSeedData() {
    if (!global.localStorage.getItem(STORAGE_KEYS.CONFIG)) {
      safeWrite(STORAGE_KEYS.CONFIG, DEFAULT_CONFIG);
    }
    if (!global.localStorage.getItem(STORAGE_KEYS.USERS)) {
      safeWrite(STORAGE_KEYS.USERS, DEFAULT_USERS);
    }
    if (!global.localStorage.getItem(STORAGE_KEYS.VALIDATION)) {
      safeWrite(STORAGE_KEYS.VALIDATION, DEFAULT_VALIDATION_ITEMS);
    }
  }

  function generateId(prefix) {
    const rand = Math.random().toString(36).slice(2, 7);
    return (prefix || 'item') + '_' + Date.now().toString(36) + '_' + rand;
  }

  ensureSeedData();

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('storage', function (event) {
      if (event.key === STORAGE_KEYS.CONFIG) {
        notify(FIRESTORE_COLLECTIONS.CONFIG, safeRead(STORAGE_KEYS.CONFIG, DEFAULT_CONFIG));
      } else if (event.key === STORAGE_KEYS.USERS) {
        notify(FIRESTORE_COLLECTIONS.USERS, safeRead(STORAGE_KEYS.USERS, DEFAULT_USERS));
      } else if (event.key === STORAGE_KEYS.VALIDATION) {
        notify(FIRESTORE_COLLECTIONS.VALIDATION_LOGS, safeRead(STORAGE_KEYS.VALIDATION, DEFAULT_VALIDATION_ITEMS));
      }
    });
  }

  const QGDataService = {
    mode: 'localStorage',
    collections: FIRESTORE_COLLECTIONS,

    // =========================================================================
    // Interface Genérica de Repositório (Compatível com Firestore / onSnapshot)
    // =========================================================================

    async getItems(collectionName) {
      ensureSeedData();
      const key = resolveCollectionKey(collectionName);
      if (collectionName === FIRESTORE_COLLECTIONS.USERS) {
        return safeRead(key, DEFAULT_USERS);
      }
      if (collectionName === FIRESTORE_COLLECTIONS.VALIDATION_LOGS) {
        return safeRead(key, DEFAULT_VALIDATION_ITEMS);
      }
      const data = safeRead(key, []);
      return Array.isArray(data) ? data : [data];
    },

    async addItem(collectionName, item) {
      const items = await this.getItems(collectionName);
      const now = new Date().toISOString();
      const newItem = Object.assign({}, item, {
        id: item.id || generateId(collectionName.slice(0, 3)),
        createdAt: item.createdAt || now,
        updatedAt: now,
      });
      items.push(newItem);
      safeWrite(resolveCollectionKey(collectionName), items);
      notify(collectionName, items);
      return clone(newItem);
    },

    async updateItem(collectionName, id, partial) {
      const items = await this.getItems(collectionName);
      const idx = items.findIndex(function (entry) {
        return entry.id === id;
      });
      if (idx === -1) {
        throw new Error('Registro não encontrado em ' + collectionName + ': ' + id);
      }
      const updated = Object.assign({}, items[idx], partial, {
        id: items[idx].id,
        updatedAt: new Date().toISOString(),
      });
      items[idx] = updated;
      safeWrite(resolveCollectionKey(collectionName), items);
      notify(collectionName, items);
      return clone(updated);
    },

    async deleteItem(collectionName, id) {
      const items = await this.getItems(collectionName);
      const filtered = items.filter(function (entry) {
        return entry.id !== id;
      });
      safeWrite(resolveCollectionKey(collectionName), filtered);
      notify(collectionName, filtered);
      return true;
    },

    subscribe(collectionName, callback) {
      if (!listeners.has(collectionName)) {
        listeners.set(collectionName, new Set());
      }
      listeners.get(collectionName).add(callback);

      // Emissão imediata do estado atual (comportamento equivalente ao onSnapshot inicial)
      if (collectionName === FIRESTORE_COLLECTIONS.CONFIG) {
        this.getGlobalConfig().then(callback);
      } else {
        this.getItems(collectionName).then(callback);
      }

      return function unsubscribe() {
        const set = listeners.get(collectionName);
        if (set) set.delete(callback);
      };
    },

    // =========================================================================
    // Métodos Específicos de Negócio — QG do Papai
    // =========================================================================

    async getGlobalConfig() {
      ensureSeedData();
      const saved = safeRead(STORAGE_KEYS.CONFIG, DEFAULT_CONFIG);
      return Object.assign({}, DEFAULT_CONFIG, saved);
    },

    async saveGlobalConfig(partial) {
      const current = await this.getGlobalConfig();
      const next = Object.assign({}, current, partial, {
        updatedAt: new Date().toISOString(),
      });
      safeWrite(STORAGE_KEYS.CONFIG, next);
      notify(FIRESTORE_COLLECTIONS.CONFIG, next);
      return clone(next);
    },

    subscribeToConfig(callback) {
      return this.subscribe(FIRESTORE_COLLECTIONS.CONFIG, callback);
    },

    async getUsers() {
      return this.getItems(FIRESTORE_COLLECTIONS.USERS);
    },

    async addUser(userInput) {
      return this.addItem(FIRESTORE_COLLECTIONS.USERS, userInput);
    },

    async updateUser(id, partial) {
      return this.updateItem(FIRESTORE_COLLECTIONS.USERS, id, partial);
    },

    async deleteUser(id) {
      return this.deleteItem(FIRESTORE_COLLECTIONS.USERS, id);
    },

    subscribeToUsers(callback) {
      return this.subscribe(FIRESTORE_COLLECTIONS.USERS, callback);
    },

    async getValidationLogs() {
      ensureSeedData();
      const saved = safeRead(STORAGE_KEYS.VALIDATION, DEFAULT_VALIDATION_ITEMS);
      // Mescla novos itens padrão caso a lista cresça em futuras revisões
      const byId = new Map(saved.map(function (item) { return [item.id, item]; }));
      const merged = DEFAULT_VALIDATION_ITEMS.map(function (def) {
        const existing = byId.get(def.id);
        return existing ? Object.assign({}, def, existing) : clone(def);
      });
      return merged;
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
      return clone(items[idx]);
    },

    async resetValidationLogs() {
      const fresh = clone(DEFAULT_VALIDATION_ITEMS);
      safeWrite(STORAGE_KEYS.VALIDATION, fresh);
      notify(FIRESTORE_COLLECTIONS.VALIDATION_LOGS, fresh);
      return fresh;
    },
  };

  global.QGDataService = QGDataService;
})(window);
