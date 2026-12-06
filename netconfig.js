/* Stonefire Arena online config. Fill this in (no rebuild needed), then reload.
   Firebase: console.firebase.google.com -> Project settings -> Your apps -> Web app -> config.
   Enable Authentication (Email/Password, optionally Google) and create a Firestore database; paste firebase/firestore.rules into its Rules tab.
   Cloudinary: cloudinary.com -> Settings -> Upload -> Upload presets -> add an UNSIGNED preset. Never put the API secret in this file. */
window.STONEFIRE_NET = {
  firebase: {
  apiKey: "AIzaSyC9jF-ocy6HjsVzWVVlAyXW-4aIFgA79-A",
    authDomain: "crypto-6517d.firebaseapp.com",
    projectId: "crypto-6517d",
    storageBucket: "crypto-6517d.firebasestorage.app",
    messagingSenderId: "60263975159",
    appId: "1:60263975159:web:bd53dcaad86d6ed9592bf2"
},
  cloudinary: { cloudName: 'ddtdqrh1b', uploadPreset: 'profile-pictures' },
  // Optional TURN server for players behind strict NATs, e.g. [{ urls: 'turn:HOST:3478', username: 'u', credential: 'p' }]
  iceServers: [],
};
