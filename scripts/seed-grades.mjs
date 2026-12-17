import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

const TOTAL_DUMMY_RECORDS = 100;

const FIRST_NAMES = [
  "Ahmad",
  "Aisyah",
  "Alif",
  "Annisa",
  "Bagas",
  "Daffa",
  "Fadhil",
  "Fatimah",
  "Hafiz",
  "Hana",
  "Ibrahim",
  "Khadijah",
  "Luqman",
  "Maryam",
  "Naufal",
  "Rafi",
  "Salma",
  "Syafiq",
  "Yusuf",
  "Zahra",
];

const LAST_NAMES = [
  "Pratama",
  "Saputra",
  "Rahmawati",
  "Hidayat",
  "Maulana",
  "Putri",
  "Fauzan",
  "Salsabila",
  "Ramadhan",
  "Nugroho",
  "Wijaya",
  "Kusuma",
  "Setiawan",
  "Permata",
  "Utami",
  "Santoso",
  "Azizah",
  "Hakim",
  "Kartika",
  "Mubarok",
];

function requiredEnvironmentValue(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} must be set in .env.local.`);
  }
  return value;
}

function scoreFor(index, offset, base = 70) {
  const spread = ((index * 17 + offset * 29) % 29); // 0..28
  return Math.min(100, base + spread);
}

function buildDummyGrade(index) {
  const number = index + 1;
  const padded = String(number).padStart(3, "0");
  const firstName = FIRST_NAMES[index % FIRST_NAMES.length];
  const lastName =
    LAST_NAMES[(Math.floor(index / FIRST_NAMES.length) * 3 + index) % LAST_NAMES.length];

  return {
    id: `dummy-grade-${padded}`,
    nis: `2026${padded}`,
    studentName: `${firstName} ${lastName}`,
    scores: {
      aqidah: scoreFor(index, 1, 72),
      bahasaArab: scoreFor(index, 2, 70),
      matematikaSains: scoreFor(index, 3, 68),
      bahasaInggris: scoreFor(index, 4, 71),
      fisika: scoreFor(index, 5, 66),
      kimia: scoreFor(index, 6, 67),
      biologi: scoreFor(index, 7, 70),
    },
    // Stagger timestamps so orderBy("createdAt", "desc") lists 2026001..2026100 cleanly.
    createdAt: Timestamp.fromDate(
      new Date(Date.now() - index * 60_000),
    ),
  };
}

async function main() {
  const projectId = requiredEnvironmentValue("FIREBASE_PROJECT_ID");
  const clientEmail = requiredEnvironmentValue("FIREBASE_CLIENT_EMAIL");
  const privateKey = requiredEnvironmentValue("FIREBASE_PRIVATE_KEY");

  const app =
    getApps().find((existingApp) => existingApp.name === "seed-grades") ??
    initializeApp(
      {
        credential: cert({
          projectId,
          clientEmail,
          privateKey: privateKey.replace(/\\n/g, "\n"),
        }),
        projectId,
      },
      "seed-grades",
    );

  const firestore = getFirestore(app);
  const records = Array.from({ length: TOTAL_DUMMY_RECORDS }, (_, index) =>
    buildDummyGrade(index),
  );

  const references = records.map((record) =>
    firestore.collection("grades").doc(record.id),
  );
  const existingSnapshots = await firestore.getAll(...references);

  const existingNisSnapshot = await firestore
    .collection("grades")
    .select("nis")
    .get();
  const existingNis = new Set(
    existingNisSnapshot.docs
      .map((doc) => doc.data().nis)
      .filter((nis) => typeof nis === "string"),
  );

  const batch = firestore.batch();
  let inserted = 0;
  let skipped = 0;

  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    if (existingSnapshots[index].exists || existingNis.has(record.nis)) {
      skipped += 1;
      continue;
    }

    batch.create(references[index], {
      nis: record.nis,
      studentName: record.studentName,
      scores: record.scores,
      createdAt: record.createdAt,
    });
    inserted += 1;
  }

  if (inserted > 0) {
    await batch.commit();
  }

  console.info(
    `Seeding complete: ${inserted} dummy grade records created, ${skipped} skipped.`,
  );
}

main().catch((error) => {
  console.error(
    "Could not seed dummy grade records:",
    error instanceof Error ? error.message : "Unexpected error.",
  );
  process.exitCode = 1;
});
