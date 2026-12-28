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
import { firebaseAuth } from "@/lib/firebase";

type FirebaseAuthState = {
  user: User | null;
  loading: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshClaims: () => Promise<boolean>;
};

const FirebaseAuthContext = createContext<FirebaseAuthState | null>(null);

export function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let active = true;
    const unsubscribe = onIdTokenChanged(firebaseAuth, async currentUser => {
      if (!currentUser) {
        if (active) {
          setUser(null);
          setIsAdmin(false);
          setLoading(false);
        }
        return;
      }
      try {
        const token = await getIdTokenResult(currentUser);
        if (active) {
          setUser(currentUser);
          setIsAdmin(token.claims.admin === true);
          setLoading(false);
        }
      } catch {
        if (active) {
          setUser(currentUser);
          setIsAdmin(false);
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

  const refreshClaims = useCallback(async () => {
    const currentUser = firebaseAuth.currentUser;
    if (!currentUser) return false;
    const token = await getIdTokenResult(currentUser, true);
    const admin = token.claims.admin === true;
    setUser(currentUser);
    setIsAdmin(admin);
    return admin;
  }, []);

  const value = useMemo(
    () => ({ user, loading, isAdmin, signIn, signOut, refreshClaims }),
    [user, loading, isAdmin, signIn, signOut, refreshClaims],
  );

  return <FirebaseAuthContext.Provider value={value}>{children}</FirebaseAuthContext.Provider>;
}

export function useFirebaseAuth() {
  const value = useContext(FirebaseAuthContext);
  if (!value) throw new Error("useFirebaseAuth harus dipakai di dalam FirebaseAuthProvider.");
  return value;
}
