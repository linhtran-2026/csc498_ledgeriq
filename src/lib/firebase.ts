import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';



const firebaseConfig = {
  apiKey: "AIzaSyCKPgChhVL988xe91QoqLMxDW9wDELlzKs",
  authDomain: "ledgeriq-f926c.firebaseapp.com",
  projectId: "ledgeriq-f926c",
  storageBucket: "ledgeriq-f926c.firebasestorage.app",
  messagingSenderId: "927184232686",
  appId: "1:927184232686:web:f662cfa228379f564b93ff",
  measurementId: "G-PKBT846SGX"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
export const auth = getAuth(app);
export const db = getFirestore(app);