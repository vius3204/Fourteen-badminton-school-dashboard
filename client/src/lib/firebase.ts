import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Firebase web config adalah identifier publik; Security Rules tetap menjadi
// batas keamanan. Nilai Vite memungkinkan konfigurasi berbeda saat deploy.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? "AIzaSyC5WwsGIyesxnmkU6R06q6BixXsDblJgwU",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "fourteen-badminton-club.firebaseapp.com",
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL ?? "https://fourteen-badminton-club-default-rtdb.firebaseio.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "fourteen-badminton-club",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? "fourteen-badminton-club.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "994143565052",
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? "1:994143565052:web:900b66f13bf77e42039379",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ?? "G-7H6NDPRRPQ",
};

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(firebaseApp);
export const firestore = getFirestore(firebaseApp);
