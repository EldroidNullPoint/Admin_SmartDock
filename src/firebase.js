// Firebase bootstrap for the SmartDock administrator dashboard.
// Same project as the Android borrower app (eldroid-nullpoint).
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAyhHIxNn8FhmGnctZpYXg4mkv7wzWxv64",
  authDomain: "eldroid-nullpoint.firebaseapp.com",
  projectId: "eldroid-nullpoint",
  storageBucket: "eldroid-nullpoint.firebasestorage.app",
  messagingSenderId: "492442490277",
  appId: "1:492442490277:web:a829581c01b09478c4444c",
  measurementId: "G-GV52YPGFN3",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
