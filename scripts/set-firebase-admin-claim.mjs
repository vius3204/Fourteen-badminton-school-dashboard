import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const [uidOrEmail, role, action = "grant"] = process.argv.slice(2);
if (
  !uidOrEmail ||
  !["admin", "pembina"].includes(role) ||
  !["grant", "revoke"].includes(action)
) {
  console.error(
    "Pemakaian: pnpm firebase:claim <UID|EMAIL> <admin|pembina> [grant|revoke]"
  );
  process.exit(2);
}

const projectId = process.env.FIREBASE_PROJECT_ID || "fourteen-badminton-club";
if (!getApps().length) {
  initializeApp({ credential: applicationDefault(), projectId });
}

try {
  const auth = getAuth();
  const user = uidOrEmail.includes("@")
    ? await auth.getUserByEmail(uidOrEmail.trim())
    : await auth.getUser(uidOrEmail.trim());
  const claims = { ...(user.customClaims ?? {}) };
  if (action === "grant") claims[role] = true;
  else delete claims[role];
  await auth.setCustomUserClaims(user.uid, claims);
  console.log(
    `Klaim ${role} ${action === "grant" ? "diberikan kepada" : "dicabut dari"} UID ${user.uid}.`
  );
  console.log(
    "Pengguna perlu refresh token (keluar/masuk atau tombol refresh di Pengaturan)."
  );
} catch (error) {
  const code =
    error && typeof error === "object" && "code" in error
      ? error.code
      : "unknown";
  console.error(
    `Gagal mengubah klaim Firebase (${String(code)}). Periksa UID/email, project, dan ADC.`
  );
  process.exitCode = 1;
}
