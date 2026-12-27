/**
 * SBEUL PARTY — Initialisation Firebase (Auth Anonyme + RTDB + Cloud Functions europe-west1)
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getDatabase, ref, onValue, off, set } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";

const firebaseConfig = {
  apiKey: "AIzaSyB7KWdS9XXVuCwLHcWh-UkO_kHPywvPGIQ",
  authDomain: "party-time-5b9e3.firebaseapp.com",
  databaseURL: "https://party-time-5b9e3-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "party-time-5b9e3",
  storageBucket: "party-time-5b9e3.firebasestorage.app",
  messagingSenderId: "83984200528",
  appId: "1:83984200528:web:697cf2dbdd4ad98344f255"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);
export const functions = getFunctions(app, "europe-west1");
export const ROOMS_ROOT = "party-game-room";

export { ref, onValue, off, set };

/**
 * Connecte l'utilisateur en anonyme (persistant sur le navigateur pour la reconnexion auto).
 */
export function ensureAuth() {
  return new Promise((resolve, reject) => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        unsub();
        resolve(user);
      } else {
        try {
          const cred = await signInAnonymously(auth);
          unsub();
          resolve(cred.user);
        } catch (err) {
          unsub();
          reject(err);
        }
      }
    });
  });
}

/**
 * Appel sécurisé d'une Cloud Function autoritaire.
 */
export async function callFn(name, data = {}) {
  try {
    const fn = httpsCallable(functions, name);
    const res = await fn(data);
    return res.data;
  } catch (err) {
    const msg = (err && err.message) ? err.message : "Erreur serveur";
    showToast(`⚠️ ${msg}`);
    console.error(`[callFn:${name}]`, err);
    throw err;
  }
}

export function showToast(message, duration = 3000) {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), duration);
}
