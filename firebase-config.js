/**
 * QG do Papai — Configuração Centralizada do Firebase (versao_v1.4)
 *
 * Preencha abaixo com as credenciais do seu projeto Firebase
 * (Console Firebase > Configurações do Projeto > Seus apps > SDK Web).
 *
 * Enquanto os campos estiverem vazios, o módulo de chat opera automaticamente
 * em modo local no navegador (localStorage) sem erros.
 *
 * IMPORTANTE: Nunca armazene arquivos binários pesados ou Base64 no Firestore.
 * Apenas URLs relativas/externas e metadados são gravados nas coleções exclusivas do chat.
 */

(function (global) {
  'use strict';

  const FIREBASE_CREDENTIALS = {
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: '',
  };

  const CHAT_COLLECTIONS = {
    rooms: 'chat_salas',
    messages: 'chat_mensagens',
    history: 'chat_historico',
    mediaMeta: 'chat_midias_meta',
    stickers: 'chat_figurinhas',
  };

  function hasValidValue(val) {
    const clean = String(val || '').trim();
    return Boolean(
      clean &&
        clean.indexOf('COLE_AQUI') === -1 &&
        clean.indexOf('SEU_') === -1 &&
        clean.indexOf('MY_') === -1
    );
  }

  global.QGFirebaseConfig = {
    credentials: FIREBASE_CREDENTIALS,
    chatCollections: CHAT_COLLECTIONS,
    isConfigured: function () {
      return (
        hasValidValue(FIREBASE_CREDENTIALS.apiKey) &&
        hasValidValue(FIREBASE_CREDENTIALS.projectId) &&
        hasValidValue(FIREBASE_CREDENTIALS.appId)
      );
    },
  };
})(window);
