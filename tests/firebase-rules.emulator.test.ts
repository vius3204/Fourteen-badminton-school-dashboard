import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from "firebase/firestore";
import { get, ref, set } from "firebase/database";

const hasEmulators = Boolean(
  process.env.FIRESTORE_EMULATOR_HOST &&
  process.env.FIREBASE_DATABASE_EMULATOR_HOST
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

  it("allows public reads but denies writes to visitors and ordinary accounts", async () => {
    await env.withSecurityRulesDisabled(async context => {
      await setDoc(doc(context.firestore(), "fbcRecords/public-test"), {
        kind: "announcement",
      });
      await setDoc(doc(context.firestore(), "settings/public-test"), {
        visible: true,
      });
    });
    const anonymous = env.unauthenticatedContext().firestore();
    const member = env.authenticatedContext("member-1").firestore();
    await assertSucceeds(getDocs(collection(anonymous, "fbcRecords")));
    await assertSucceeds(getDoc(doc(anonymous, "settings/public-test")));
    await assertSucceeds(getDocs(collection(member, "fbcRecords")));
    await assertFails(
      setDoc(doc(anonymous, "fbcRecords/visitor-write"), { kind: "assessment" })
    );
    await assertFails(
      setDoc(doc(member, "fbcRecords/member-write"), { kind: "assessment" })
    );
    await assertFails(
      setDoc(doc(anonymous, "settings/visitor-write"), { visible: false })
    );
  });

  it("allows pembina to create/update assessments only, without deleting", async () => {
    await env.withSecurityRulesDisabled(async context => {
      await setDoc(doc(context.firestore(), "fbcRecords/existing-assessment"), {
        kind: "assessment",
        data: { score: 70 },
      });
      await setDoc(
        doc(context.firestore(), "fbcRecords/existing-transaction"),
        { kind: "transaction", data: { amount: 10 } }
      );
    });
    const coach = env
      .authenticatedContext("coach-1", { pembina: true })
      .firestore();
    await assertSucceeds(
      setDoc(doc(coach, "fbcRecords/new-assessment"), {
        kind: "assessment",
        data: { score: 80 },
      })
    );
    await assertSucceeds(
      setDoc(doc(coach, "fbcRecords/existing-assessment"), {
        kind: "assessment",
        data: { score: 90 },
      })
    );
    await assertFails(
      setDoc(doc(coach, "fbcRecords/new-plan"), { kind: "plan", data: {} })
    );
    await assertFails(
      setDoc(doc(coach, "fbcRecords/existing-transaction"), {
        kind: "assessment",
        data: { score: 60 },
      })
    );
    await assertFails(deleteDoc(doc(coach, "fbcRecords/existing-assessment")));
  });

  it("allows the custom-claim admin to manage every portal record", async () => {
    const admin = env
      .authenticatedContext("admin-1", { admin: true })
      .firestore();
    const record = doc(admin, "fbcRecords/admin-test");
    await assertSucceeds(
      setDoc(record, { kind: "transaction", data: { amount: 10 } })
    );
    await expect(assertSucceeds(getDoc(record))).resolves.toBeDefined();
    await assertSucceeds(deleteDoc(record));
  });

  it("keeps RTDB closed to ordinary accounts while permitting the explicit admin claim", async () => {
    const member = env.authenticatedContext("member-2").database();
    const admin = env
      .authenticatedContext("admin-2", { admin: true })
      .database();
    await assertFails(get(ref(member, "private/probe")));
    await assertFails(set(ref(member, "private/probe"), "no"));
    await assertSucceeds(set(ref(admin, "private/probe"), "admin-only"));
    await assertSucceeds(get(ref(admin, "private/probe")));
  });
});
