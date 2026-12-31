// Firebase setup. This config is public by design (it identifies the project, it is not a secret);
// access to data is controlled by firestore.rules, which only allow the signed-in owner.
import { initializeApp, initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, initializeFirestore,
  persistentLocalCache, persistentMultipleTabManager } from '../vendor/firebase.js';

export const app = initializeApp({
  apiKey: 'AIzaSyBC_MuxfmpKJpnChpCfrbs9-XGA6_2JMIg',
  authDomain: 'reids-brain-app.firebaseapp.com',
  projectId: 'reids-brain-app',
  storageBucket: 'reids-brain-app.firebasestorage.app',
  messagingSenderId: '1019521113116',
  appId: '1:1019521113116:web:528fadd0e63950efc513d9',
});
// initializeAuth (not getAuth) so iOS doesn't load Google's popup helper, which can stall startup in WKWebView.
export const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
// Offline-first: reads come from the on-device cache instantly, writes sync when online.
export const fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
