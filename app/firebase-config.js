// BMVS members app: Firebase settings.
// Project bmvs-academy (Spark plan, Firestore asia-south1), Web app "BMVS Members App", 17 Dec 2026.
// Pavan garu's Firebase console -> Project settings -> Your apps -> Web app -> firebaseConfig.
// These values are not secret: every Firebase web app shows them to its visitors.
// Security comes from the Firestore rules (firestore.rules), not from hiding these.
window.BMVS_FIREBASE_CONFIG = {
  apiKey: "AIzaSyDUNge_aluWURhYbhPsG75ez8MIIy3y0DY",
  authDomain: "bmvs-academy.firebaseapp.com",
  projectId: "bmvs-academy",
  storageBucket: "bmvs-academy.firebasestorage.app",
  messagingSenderId: "674287229655",
  appId: "1:674287229655:web:b278c0e2e1adb187fbee92"
};
// SHA-256 of the Founder's Google email (lower case). Only this account may become admin.
window.BMVS_OWNER_EMAIL_SHA256 = "807887965e1315145debf41382b14acb1578cbcafebdf8aba0f4159a2d5fec58";
// Email + password login: free on Spark (no limit on logins; 150 password-reset emails a day).
// Pavan garu decides Google only vs Google + email. If on, also enable Email/Password in Firebase Authentication.
window.BMVS_EMAIL_LOGIN = true;
// Phone OTP needs the Blaze plan (about Rs 6 per SMS in India). Off until Pavan garu says yes.
window.BMVS_PHONE_LOGIN = false;
// Local testing only: connect to the Firebase emulators on this computer.
window.BMVS_USE_EMULATOR = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]emu=1/.test(location.search);
if (window.BMVS_USE_EMULATOR) {
  window.BMVS_FIREBASE_CONFIG = { apiKey: "demo-key", authDomain: "demo-bmvs.firebaseapp.com", projectId: "demo-bmvs", appId: "1:1:web:1" };
}
// Web push (free Firebase Cloud Messaging): public "Key pair" from Firebase console -> Project settings -> Cloud Messaging -> Web Push certificates. Not secret. Empty = notifications off.
window.BMVS_VAPID = "BLLfo1EpNrddkDz4V7Plx8-fx8rD-ooNoYssrvJ7E2JtYNRE2FUkpf9xOfSTOt97SIS7UpGSUjL-ArjvQ288I-I"; /* Web Push public key (public by design), set 27 Dec 2026 */
