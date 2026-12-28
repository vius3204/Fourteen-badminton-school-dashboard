import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  getIdTokenResult,
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import type { AppRole } from "@shared/fbc";
import { firebaseAuth } from "@/lib/firebase";

type FirebaseAuthState = {
  user: User | null;
  loading: boolean;
  isAdmin: boolean;
  isPembina: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshClaims: () => Promise<AppRole>;
};

const FirebaseAuthContext = createContext<FirebaseAuthState | null>(null);

function roleFromClaims(claims: Record<string, unknown>): AppRole {
  if (claims.admin === true) return "pengurus";
  if (claims.pembina === true) return "pembina";
  return "public";
}

export function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isPembina, setIsPembina] = useState(false);

  useEffect(() => {
    let active = true;
    const unsubscribe = onIdTokenChanged(firebaseAuth, async currentUser => {
      if (!currentUser) {
        if (active) {
          setUser(null);
          setIsAdmin(false);
          setIsPembina(false);
          setLoading(false);
        }
        return;
      }
      try {
        const token = await getIdTokenResult(currentUser);
        if (active) {
          setUser(currentUser);
          setIsAdmin(token.claims.admin === true);
          setIsPembina(token.claims.pembina === true);
          setLoading(false);
        }
      } catch {
        if (active) {
          setUser(currentUser);
          setIsAdmin(false);
          setIsPembina(false);
          setLoading(false);
        }
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(firebaseAuth);
  }, []);

  const refreshClaims = useCallback(async (): Promise<AppRole> => {
    const currentUser = firebaseAuth.currentUser;
    if (!currentUser) {
      setIsAdmin(false);
      setIsPembina(false);
      return "public";
    }
    const token = await getIdTokenResult(currentUser, true);
    const admin = token.claims.admin === true;
    const pembina = token.claims.pembina === true;
    setUser(currentUser);
    setIsAdmin(admin);
    setIsPembina(pembina);
    return roleFromClaims(token.claims);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      isAdmin,
      isPembina,
      signIn,
      signOut,
      refreshClaims,
    }),
    [user, loading, isAdmin, isPembina, signIn, signOut, refreshClaims]
  );

  return (
    <FirebaseAuthContext.Provider value={value}>
      {children}
    </FirebaseAuthContext.Provider>
  );
}

export function useFirebaseAuth() {
  const value = useContext(FirebaseAuthContext);
  if (!value)
    throw new Error(
      "useFirebaseAuth harus dipakai di dalam FirebaseAuthProvider."
    );
  return value;
}
