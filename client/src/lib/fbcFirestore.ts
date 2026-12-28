import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Timestamp,
} from "firebase/firestore";
import {
  fbcRecordDataSchema,
  type FbcRecordData,
  type StoredFbcRecord,
} from "@shared/fbc";
import { firestore } from "@/lib/firebase";

const RECORDS_COLLECTION = "fbcRecords";

function asIsoString(value: unknown): string | null {
  if (value && typeof value === "object" && "toDate" in value) {
    const date = (value as Timestamp).toDate();
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (typeof value === "string" || value instanceof Date) {
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return null;
}

function parseRecord(snapshot: QueryDocumentSnapshot<DocumentData>): StoredFbcRecord | null {
  const raw = snapshot.data();
  const parsed = fbcRecordDataSchema.safeParse(raw.data);
  const createdAt = asIsoString(raw.createdAt);
  const updatedAt = asIsoString(raw.updatedAt);
  if (!parsed.success || parsed.data.kind !== raw.kind || !createdAt || !updatedAt) return null;
  return { id: snapshot.id, data: parsed.data, createdAt, updatedAt };
}

export function subscribeFbcRecords(
  onRecords: (records: StoredFbcRecord[]) => void,
  onError: (error: Error) => void,
): () => void {
  const recordsQuery = query(
    collection(firestore, RECORDS_COLLECTION),
    orderBy("updatedAt", "desc"),
  );
  return onSnapshot(
    recordsQuery,
    snapshot => onRecords(snapshot.docs.map(parseRecord).filter((row): row is StoredFbcRecord => row !== null)),
    error => onError(error),
  );
}

export async function upsertFbcRecord(input: { id?: string; data: FbcRecordData }): Promise<string> {
  const parsed = fbcRecordDataSchema.safeParse(input.data);
  if (!parsed.success) throw new Error("Data rekaman tidak valid.");

  const ref = input.id
    ? doc(firestore, RECORDS_COLLECTION, input.id)
    : doc(collection(firestore, RECORDS_COLLECTION));
  const existing = input.id ? await getDoc(ref) : null;
  const createdAt = existing?.exists() ? existing.data().createdAt : serverTimestamp();
  await setDoc(ref, {
    kind: parsed.data.kind,
    data: parsed.data,
    createdAt,
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function deleteFbcRecord(id: string): Promise<void> {
  await deleteDoc(doc(firestore, RECORDS_COLLECTION, id));
}
