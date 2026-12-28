import { useCallback, useEffect, useState } from "react";
import type { StoredFbcRecord } from "@shared/fbc";
import { subscribeFbcRecords } from "@/lib/fbcFirestore";

export function useFbcRecords(enabled: boolean) {
  const [records, setRecords] = useState<StoredFbcRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setRecords([]);
      setLoading(false);
      setError(null);
      return;
    }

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
      },
    );
  }, [enabled, revision]);

  const refresh = useCallback(() => setRevision(current => current + 1), []);
  return {
    records: enabled ? records : [],
    loading: enabled && loading,
    error: enabled ? error : null,
    refresh,
  };
}
