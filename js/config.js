// Site settings. Edit these, commit, and GitHub Pages republishes within a minute.
export const CONFIG = {
  libraryName: 'Our Reading Room',
  tagline: 'Every book in the house, on paper, on screen and in your ears.',

  // Paste the web-app config from your Firebase project here (see README, step 2).
  // While this is null the site runs in demo mode: everything is saved in this browser only.
  // These values are safe to publish; the security rules in firestore.rules protect the data.
  firebase: {
    apiKey: 'AIzaSyB44zK6SW3lW0PUIGu30QaMeaHCa7Z3mOY',
    authDomain: 'reading-room-234a5.firebaseapp.com',
    projectId: 'reading-room-234a5',
    storageBucket: 'reading-room-234a5.firebasestorage.app',
    messagingSenderId: '540675794550',
    appId: '1:540675794550:web:7f802c4b026b0e172da157',
  },

  // Optional: a Google Books API key, used to find synopses Open Library doesn't have (README, step 6).
  googleBooksKey: '',
};
