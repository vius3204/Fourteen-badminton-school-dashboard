import { useCallback, useEffect, useState } from "react";
import type { StoredFbcRecord } from "@shared/fbc";
import { subscribeFbcRecords } from "@/lib/fbcFirestore";

export function useFbcRecords() {
  const [records, setRecords] = useState<StoredFbcRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    setLoading(true);
    setError(null);
    return subscribeFbcRecords(
      next => {
        setRecords(next);
        setLoading(false);
        setError(null);
      },
      nextError => {
        setRecords([]);
        setLoading(false);
        setError(nextError);
      }
    );
  }, [revision]);

  const refresh = useCallback(() => setRevision(current => current + 1), []);
  return { records, loading, error, refresh };
}
