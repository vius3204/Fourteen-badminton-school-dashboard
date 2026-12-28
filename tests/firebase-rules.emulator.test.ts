import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { get, ref, set } from "firebase/database";

const hasEmulators = Boolean(
  process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_DATABASE_EMULATOR_HOST,
);
const emulatorDescribe = describe.skipIf(!hasEmulators);
let env: RulesTestEnvironment;

emulatorDescribe("Firebase Security Rules (emulator)", () => {
  beforeAll(async () => {
    const [firestoreRules, databaseRules] = await Promise.all([
      readFile(new URL("../firestore.rules", import.meta.url), "utf8"),
      readFile(new URL("../database.rules.json", import.meta.url), "utf8"),
    ]);
    env = await initializeTestEnvironment({
      projectId: "demo-fourteen-badminton-club",
      firestore: { rules: firestoreRules },
      database: { rules: databaseRules },
    });
  });

  afterAll(async () => {
    await env?.cleanup();
  });

  it("denies anonymous and ordinary authenticated users access to private Firestore records", async () => {
    const anonymous = env.unauthenticatedContext().firestore();
    const member = env.authenticatedContext("member-1").firestore();
    await assertFails(getDocs(collection(anonymous, "fbcRecords")));
    await assertFails(setDoc(doc(anonymous, "fbcRecords/test"), { kind: "test" }));
    await assertFails(getDocs(collection(member, "fbcRecords")));
    await assertFails(setDoc(doc(member, "fbcRecords/test"), { kind: "test" }));
  });

  it("allows the custom-claim admin to read and write Firestore records", async () => {
    const admin = env.authenticatedContext("admin-1", { admin: true }).firestore();
    const record = doc(admin, "fbcRecords/admin-test");
    await assertSucceeds(setDoc(record, { kind: "transaction", data: { amount: 10 } }));
    await expect(assertSucceeds(getDoc(record))).resolves.toBeDefined();
  });

  it("keeps RTDB closed to ordinary accounts while permitting the explicit admin claim", async () => {
    const member = env.authenticatedContext("member-2").database();
    const admin = env.authenticatedContext("admin-2", { admin: true }).database();
    await assertFails(get(ref(member, "private/probe")));
    await assertFails(set(ref(member, "private/probe"), "no"));
    await assertSucceeds(set(ref(admin, "private/probe"), "admin-only"));
    await assertSucceeds(get(ref(admin, "private/probe")));
  });
});
