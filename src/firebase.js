import { initializeApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';

const firebaseConfig = {
  apiKey: 'AIzaSyBFkY105ax98wVFkGFWQBuUjgJ6I6I5QaY',
  authDomain: 'restaurant-b7da4.firebaseapp.com',
  databaseURL: 'https://restaurant-b7da4-default-rtdb.firebaseio.com',
  projectId: 'restaurant-b7da4',
  storageBucket: 'restaurant-b7da4.firebasestorage.app',
  messagingSenderId: '732322576111',
  appId: '1:732322576111:web:ccb4b9fce1387aeab18d1a',
  measurementId: 'G-P8DZC105VM',
};

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
