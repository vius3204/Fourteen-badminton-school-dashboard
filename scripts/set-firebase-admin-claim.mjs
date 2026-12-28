import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const [uid, action = "grant"] = process.argv.slice(2);
if (!uid || !["grant", "revoke"].includes(action)) {
  console.error("Pemakaian: pnpm firebase:claim <UID> [grant|revoke]");
  process.exit(2);
}

const projectId = process.env.FIREBASE_PROJECT_ID || "fourteen-badminton-club";
if (!getApps().length) {
  initializeApp({ credential: applicationDefault(), projectId });
}

try {
  const auth = getAuth();
  const user = await auth.getUser(uid);
  const claims = { ...(user.customClaims ?? {}) };
  if (action === "grant") claims.admin = true;
  else delete claims.admin;
  await auth.setCustomUserClaims(uid, claims);
  console.log(`Klaim admin ${action === "grant" ? "diberikan kepada" : "dicabut dari"} UID ${uid}.`);
  console.log("Pengguna perlu refresh token (keluar/masuk atau tombol refresh di Pengaturan).");
} catch (error) {
  const code = error && typeof error === "object" && "code" in error ? error.code : "unknown";
  console.error(`Gagal mengubah klaim Firebase (${String(code)}). Periksa UID, project, dan ADC.`);
  process.exitCode = 1;
}
