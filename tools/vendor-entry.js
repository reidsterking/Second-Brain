// Bundled once into web/vendor/firebase.js (npm run vendor). Re-run only when upgrading Firebase.
export { initializeApp } from 'firebase/app';
export { initializeAuth, getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail, setPersistence, indexedDBLocalPersistence, browserLocalPersistence } from 'firebase/auth';
export { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc,
  addDoc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, onSnapshot, query, orderBy, where, limit,
  serverTimestamp, Timestamp } from 'firebase/firestore';
