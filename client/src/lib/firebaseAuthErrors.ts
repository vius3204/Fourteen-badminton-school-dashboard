export function firebaseAuthErrorMessage(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  switch (code) {
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Email atau kata sandi tidak cocok.";
    case "auth/too-many-requests":
      return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
    case "auth/network-request-failed":
      return "Koneksi ke Firebase bermasalah. Periksa jaringan Anda.";
    case "auth/operation-not-allowed":
      return "Provider Email/Password belum diaktifkan di Firebase Console.";
    case "auth/invalid-email":
      return "Format email belum valid.";
    case "auth/user-disabled":
      return "Akun ini dinonaktifkan. Hubungi administrator klub.";
    default:
      return "Tidak dapat masuk. Periksa akun dan konfigurasi Firebase.";
  }
}
