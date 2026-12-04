/**
 * QG do Papai — Configuração Centralizada do Firebase Firestore (versao_v2.0)
 *
 * Projeto: qgdopapai-com-br
 * SDK Modular Web v13.4.0 via ES Modules + Ponte global para o Hub Central e Módulos.
 *
 * IMPORTANTE: Nunca armazene arquivos binários pesados ou Base64 no Firestore.
 * Apenas URLs relativas/externas e metadados leves são gravados nas coleções.
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAfznsCDVIo-7MZ2SPaPLGCzYWBm5hhYFo",
  authDomain: "qgdopapai-com-br.firebaseapp.com",
  projectId: "qgdopapai-com-br",
  storageBucket: "qgdopapai-com-br.firebasestorage.app",
  messagingSenderId: "949531259929",
  appId: "1:949531259929:web:127aeaa800017ae4642688",
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

const CHAT_COLLECTIONS = {
  rooms: "chat_salas",
  messages: "chat_mensagens",
  history: "chat_historico",
  mediaMeta: "chat_midias_meta",
  stickers: "chat_figurinhas",
};

const HUB_COLLECTIONS = {
  CONFIG: "qg_config",
  USERS: "usuarios",
  DEFAULT_GALLERY: "galeria_padrao",
  ALERTS: "alertas_qg",
  PRESENCE: "presenca_online",
  INVITES: "convites",
  VALIDATION_LOGS: "logs_validacao",
};

function wrapCollectionRef(collectionName, constraints = []) {
  const baseCol = collection(db, collectionName);
  const qRef = constraints.length > 0 ? query(baseCol, ...constraints) : baseCol;

  return {
    doc(id) {
      const docRef = doc(db, collectionName, String(id));
      return {
        _rawRef: docRef,
        async get() {
          return getDoc(docRef);
        },
        async set(data, options) {
          return options ? setDoc(docRef, data, options) : setDoc(docRef, data);
        },
        async delete() {
          return deleteDoc(docRef);
        },
        onSnapshot(onNext, onError) {
          return onSnapshot(docRef, onNext, onError);
        },
      };
    },
    limit(n) {
      return wrapCollectionRef(collectionName, [...constraints, limit(n)]);
    },
    orderBy(field, direction = "asc") {
      return wrapCollectionRef(collectionName, [...constraints, orderBy(field, direction)]);
    },
    async get() {
      return getDocs(qRef);
    },
    onSnapshot(onNext, onError) {
      return onSnapshot(qRef, onNext, onError);
    },
  };
}

const firestoreBridge = {
  db,
  app,
  collection(name) {
    return wrapCollectionRef(name);
  },
  batch() {
    const batch = writeBatch(db);
    return {
      set(targetDocOrCollection, data, options) {
        // Aceita referência compat ou { collectionName, id }
        const rawRef = targetDocOrCollection && targetDocOrCollection._rawRef ? targetDocOrCollection._rawRef : targetDocOrCollection;
        if (options) batch.set(rawRef, data, options);
        else batch.set(rawRef, data);
      },
      async commit() {
        return batch.commit();
      },
    };
  },
  docRef(collectionName, id) {
    return doc(db, collectionName, String(id));
  },
};

if (typeof window !== "undefined") {
  window.QGFirebaseConfig = {
    credentials: firebaseConfig,
    chatCollections: CHAT_COLLECTIONS,
    hubCollections: HUB_COLLECTIONS,
    app,
    db,
    isConfigured() {
      return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
    },
  };

  window.QGFirestoreBridge = firestoreBridge;
  window.dispatchEvent(new CustomEvent("qg:firebase-ready", { detail: { db, app, bridge: firestoreBridge } }));
}
