import { db } from "./firebase";
import {
  collection,
  getDocs,
  doc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  getDoc,
  arrayUnion,
  arrayRemove,
  runTransaction,
} from "firebase/firestore";

export interface ClassInfo {
  id: string;
  name: string;
  studentIds: string[];
}

export interface Student {
  id: string;
  name: string;
  classId: string;
  descriptors: number[][];
  photoKeys: string[];
  createdAt: string;
}

export interface UnrecognizedFace {
  /** Хуучин face-api embedding; face_recognition_core ашиглахад хоосон байж болно. */
  descriptor?: number[];
  cropKey: string;
}

/** Оюутны selfie-р ирц өгсөн бүртгэл (түүхэнд харагдана) */
export interface SelfieCheckInEntry {
  studentId: string;
  photoKey: string;
  timestamp: string;
}

export interface AttendanceRecord {
  id: string;
  classId: string;
  date: string;
  timestamp: string;
  presentStudentIds: string[];
  photoKey: string;
  unrecognizedFaces: UnrecognizedFace[];
  selfieCheckIns?: SelfieCheckInEntry[];
}

// --- Classes ---

const CLASSES_COLLECTION = "classes";

export async function getClasses(): Promise<ClassInfo[]> {
  const querySnapshot = await getDocs(collection(db, CLASSES_COLLECTION));
  return querySnapshot.docs.map((d) => {
    const data = d.data() as Omit<ClassInfo, "id"> & Partial<Pick<ClassInfo, "id">>;
    return {
      id: d.id,
      name: data.name,
      studentIds: Array.isArray(data.studentIds)
        ? [...new Set(data.studentIds)]
        : [],
    };
  });
}

export async function addClass(name: string): Promise<ClassInfo> {
  const newClassRef = doc(collection(db, CLASSES_COLLECTION));
  const newClass: ClassInfo = {
    id: newClassRef.id,
    name,
    studentIds: [],
  };
  await setDoc(newClassRef, newClass);
  return newClass;
}

export async function updateClass(id: string, name: string): Promise<void> {
  const classRef = doc(db, CLASSES_COLLECTION, id);
  await updateDoc(classRef, { name });
}

export async function deleteClass(id: string): Promise<void> {
  const classRef = doc(db, CLASSES_COLLECTION, id);
  await deleteDoc(classRef);

  // Also remove students from the class
  const students = await getStudentsByClass(id);
  for (const s of students) {
    await deleteStudent(s.id);
  }
}

export async function getClassById(id: string): Promise<ClassInfo | undefined> {
  const docRef = doc(db, CLASSES_COLLECTION, id);
  const docSnap = await getDoc(docRef);
  if (docSnap.exists()) {
    const data = docSnap.data() as Omit<ClassInfo, "id"> & Partial<Pick<ClassInfo, "id">>;
    return {
      id: docSnap.id,
      name: data.name,
      studentIds: Array.isArray(data.studentIds)
        ? [...new Set(data.studentIds)]
        : [],
    };
  }
  return undefined;
}

// --- Students ---

const STUDENTS_COLLECTION = "students";
const USERS_COLLECTION = "users";

export async function getStudents(): Promise<Student[]> {
  const querySnapshot = await getDocs(collection(db, STUDENTS_COLLECTION));
  return querySnapshot.docs.map((d) => {
    const data = d.data();
    // Handle legacy or mapped descriptors
    let descriptors: number[][] = [];
    if (data.descriptorsJson) {
      try {
        descriptors = JSON.parse(data.descriptorsJson);
      } catch { }
    } else if (Array.isArray(data.descriptors)) {
      // If stored as array of objects or flat?
      // Fallback if we managed to store it differently.
      // For now, we assume descriptorsJson usage.
      descriptors = [];
    }

    return {
      ...data,
      id: d.id,
      descriptors,
    } as Student;
  });
}

export async function getStudentsByClass(classId: string): Promise<Student[]> {
  const q = query(
    collection(db, STUDENTS_COLLECTION),
    where("classId", "==", classId)
  );
  const querySnapshot = await getDocs(q);

  const byQuery = querySnapshot.docs.map((d) => {
    const data = d.data();
    let descriptors: number[][] = [];
    if (data.descriptorsJson) {
      try {
        descriptors = JSON.parse(data.descriptorsJson);
      } catch {}
    }
    return {
      ...data,
      id: d.id,
      descriptors,
    } as Student;
  });

  // Fallback: if class has studentIds but students were stored without classId
  // (or inconsistent legacy data), resolve via classes/{classId}.studentIds.
  if (byQuery.length > 0) return byQuery;

  const cls = await getClassById(classId);
  const ids = cls?.studentIds ?? [];
  if (ids.length === 0) return [];

  const resolved = await Promise.all(ids.map((sid) => getStudentById(sid)));
  const found = resolved.filter(Boolean) as Student[];

  const foundIds = new Set(found.map((s) => s.id));
  const missingIds = ids.filter((sid) => !foundIds.has(sid));
  if (missingIds.length === 0) return found;

  // Second fallback: some projects store the "studentId" only on users/{uid}.
  // If students/{studentId} doc doesn't exist yet, we can still show the student name to teachers.
  const fromUsers: Student[] = [];
  const chunkSize = 10; // Firestore 'in' query limit
  for (let i = 0; i < missingIds.length; i += chunkSize) {
    const chunk = missingIds.slice(i, i + chunkSize);
    const uq = query(
      collection(db, USERS_COLLECTION),
      where("studentId", "in", chunk)
    );
    const us = await getDocs(uq);
    for (const docSnap of us.docs) {
      const u = docSnap.data() as any;
      if (!u?.studentId || typeof u.name !== "string") continue;
      fromUsers.push({
        id: u.studentId,
        name: u.name,
        classId,
        descriptors: [],
        photoKeys: [],
        createdAt: u.createdAt ?? new Date().toISOString(),
      });
    }
  }

  const combined = [...found, ...fromUsers];
  const uniqueById = new Map<string, Student>();
  for (const s of combined) {
    if (!s?.id) continue;
    if (!uniqueById.has(s.id)) uniqueById.set(s.id, s);
  }
  return [...uniqueById.values()];
}

export async function addStudent(
  name: string,
  classId: string,
  descriptors: number[][],
  photoKeys: string[]
): Promise<Student> {
  const newStudentRef = doc(collection(db, STUDENTS_COLLECTION));
  const newStudent: Student = {
    id: newStudentRef.id,
    name,
    classId,
    descriptors, // We will exclude this from the raw save below
    photoKeys,
    createdAt: new Date().toISOString(),
  };

  // Convert descriptors to JSON string for storage
  const dataToSave = {
    ...newStudent,
    descriptorsJson: JSON.stringify(descriptors),
  };
  // @ts-ignore - removing descriptors property before save to avoid mixing types if we were strict
  delete dataToSave.descriptors;

  await setDoc(newStudentRef, dataToSave);

  // Add student to class (idempotent)
  await updateDoc(doc(db, CLASSES_COLLECTION, classId), {
    studentIds: arrayUnion(newStudent.id),
  });

  return newStudent;
}

export async function updateStudent(id: string, updates: Partial<Student>): Promise<void> {
  const studentRef = doc(db, STUDENTS_COLLECTION, id);

  const dataToSave: any = { ...updates };
  if (updates.descriptors) {
    dataToSave.descriptorsJson = JSON.stringify(updates.descriptors);
    delete dataToSave.descriptors;
  }

  await updateDoc(studentRef, dataToSave);
}

/**
 * Үүсгэх үед Firestore ID-г өөрсдөө тогтоож (жишээ нь auth UID) students/{id} баримт үүсгэнэ.
 * Анхдагч `addStudent`-тэй ялгаа нь: id-г гаднаас өгнө, ингэснээр users/{uid}-той нэгэн адил id-тай болно.
 */
export async function addStudentWithId(
  id: string,
  name: string,
  classId: string,
  descriptors: number[][],
  photoKeys: string[]
): Promise<Student> {
  const newStudent: Student = {
    id,
    name,
    classId,
    descriptors,
    photoKeys,
    createdAt: new Date().toISOString(),
  };

  const dataToSave = {
    ...newStudent,
    descriptorsJson: JSON.stringify(descriptors),
  };
  // @ts-ignore
  delete dataToSave.descriptors;

  await setDoc(doc(db, STUDENTS_COLLECTION, id), dataToSave, { merge: true });
  await setDoc(
    doc(db, CLASSES_COLLECTION, classId),
    { studentIds: arrayUnion(id) },
    { merge: true }
  );
  return newStudent;
}

/**
 * Сурагчийн нэрийг шинэчилнэ. Хэрэв адил ID-тай users/{id} мөр байвал тэнд ч бас шинэчилнэ.
 */
export async function renameStudent(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Нэр хоосон байж болохгүй");

  const studentRef = doc(db, STUDENTS_COLLECTION, id);
  await updateDoc(studentRef, { name: trimmed });

  const userRef = doc(db, USERS_COLLECTION, id);
  const userSnap = await getDoc(userRef);
  if (userSnap.exists()) {
    await updateDoc(userRef, { name: trimmed });
  }
}

export async function addPhotoKeyToStudent(
  studentId: string,
  photoKey: string
): Promise<void> {
  const studentRef = doc(db, STUDENTS_COLLECTION, studentId);
  const studentSnap = await getDoc(studentRef);
  if (!studentSnap.exists()) return;
  const data = studentSnap.data();
  const photoKeys = data.photoKeys || [];
  await updateDoc(studentRef, { photoKeys: [...photoKeys, photoKey] });
}

export async function addDescriptorToStudent(
  studentId: string,
  descriptor: number[],
  photoKey?: string
): Promise<void> {
  const studentRef = doc(db, STUDENTS_COLLECTION, studentId);
  const studentSnap = await getDoc(studentRef);

  if (studentSnap.exists()) {
    const data = studentSnap.data();
    let descriptors: number[][] = [];
    if (data.descriptorsJson) {
      try {
        descriptors = JSON.parse(data.descriptorsJson);
      } catch { }
    }

    descriptors.push(descriptor);

    const updates: any = {
      descriptorsJson: JSON.stringify(descriptors)
    };

    if (photoKey) {
      const photoKeys = data.photoKeys || [];
      updates.photoKeys = [...photoKeys, photoKey];
    }

    await updateDoc(studentRef, updates);
  }
}

export async function deleteStudent(id: string): Promise<void> {
  const studentRef = doc(db, STUDENTS_COLLECTION, id);
  // Get student to know classId before deleting?
  const sSnap = await getDoc(studentRef);
  if (sSnap.exists()) {
    const sData = sSnap.data();
    const classId = sData.classId;

    await deleteDoc(studentRef);

    // Remove from class
    if (classId) {
      await updateDoc(doc(db, CLASSES_COLLECTION, classId), {
        studentIds: arrayRemove(id),
      });
    }
  }
}

export async function getStudentById(id: string): Promise<Student | undefined> {
  const docRef = doc(db, STUDENTS_COLLECTION, id);
  const docSnap = await getDoc(docRef);
  if (docSnap.exists()) {
    const data = docSnap.data();
    let descriptors: number[][] = [];
    if (data.descriptorsJson) {
      try { descriptors = JSON.parse(data.descriptorsJson); } catch { }
    }
    return { ...data, id: docSnap.id, descriptors } as Student;
  }
  return undefined;
}

/**
 * Хэрэглэгчийн `studentId` нь Firestore дээр бодитоор байхгүй тохиолдолд
 * минимал сурагчийн мөрийг үүсгэнэ/засна (id-г яг тэр studentId-р хадгална).
 */
export async function upsertStudentMinimal(
  studentId: string,
  name: string,
  classId: string
): Promise<void> {
  const ref = doc(db, STUDENTS_COLLECTION, studentId);
  const payload = {
    id: studentId,
    name,
    classId,
    photoKeys: [],
    descriptorsJson: "[]",
    createdAt: new Date().toISOString(),
  };
  await setDoc(ref, payload, { merge: true });
  await setDoc(doc(db, CLASSES_COLLECTION, classId), { studentIds: arrayUnion(studentId) }, { merge: true });
}

/**
 * Сурагчийг ангид "бүртгэх":
 * - students/{studentId}.classId-г шинэчилнэ
 * - өмнөх class.studentIds-оос хасна
 * - шинэ class.studentIds-д нэмнэ
 */
export async function assignStudentToClass(
  studentId: string,
  newClassId: string
): Promise<void> {
  const studentRef = doc(db, STUDENTS_COLLECTION, studentId);
  const nextClassRef = doc(db, CLASSES_COLLECTION, newClassId);

  await runTransaction(db, async (tx) => {
    const studentSnap = await tx.get(studentRef);
    if (!studentSnap.exists()) return;

    const sData = studentSnap.data() as Student;
    const prevClassId = sData.classId;

    if (prevClassId === newClassId) return;

    tx.update(studentRef, { classId: newClassId });

    if (prevClassId) {
      const prevClassRef = doc(db, CLASSES_COLLECTION, prevClassId);
      tx.update(prevClassRef, { studentIds: arrayRemove(studentId) });
    }

    // Ensure membership
    tx.update(nextClassRef, { studentIds: arrayUnion(studentId) });
  });
}

/**
 * Idempotent: ensure classes/{classId}.studentIds contains studentId.
 * Uses setDoc(merge) so it works even if the class doc is missing the field.
 */
export async function ensureStudentInClass(
  classId: string,
  studentId: string
): Promise<void> {
  const classRef = doc(db, CLASSES_COLLECTION, classId);
  await setDoc(classRef, { studentIds: arrayUnion(studentId) }, { merge: true });
}


// --- Attendance Records ---

const ATTENDANCE_COLLECTION = "attendance_records";

export async function getAttendanceRecords(): Promise<AttendanceRecord[]> {
  const querySnapshot = await getDocs(collection(db, ATTENDANCE_COLLECTION));
  return querySnapshot.docs.map(d => {
    const data = d.data();
    // Handle unrecognizedFaces descriptors if needed (also JSON?)
    // UnrecognizedFace has descriptor: number[].
    // If we store it as map in Firestore, it handles number[] fine.
    return data as AttendanceRecord;
  });
}

export async function addAttendanceRecord(
  record: Omit<AttendanceRecord, "id">
): Promise<AttendanceRecord> {
  const newRecordRef = doc(collection(db, ATTENDANCE_COLLECTION));
  const newRecord: AttendanceRecord = {
    ...record,
    id: newRecordRef.id,
  };

  // Clean up any undefined
  const dataToSave = JSON.parse(JSON.stringify(newRecord));
  await setDoc(newRecordRef, dataToSave);
  return newRecord;
}

export async function getAttendanceByDate(date: string): Promise<AttendanceRecord[]> {
  const q = query(collection(db, ATTENDANCE_COLLECTION), where("date", "==", date));
  const snap = await getDocs(q);
  return snap.docs.map(d => d.data() as AttendanceRecord);
}

export async function getAttendanceByClassAndDate(
  classId: string,
  date: string
): Promise<AttendanceRecord[]> {
  const q = query(
    collection(db, ATTENDANCE_COLLECTION),
    where("classId", "==", classId),
    where("date", "==", date)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => d.data() as AttendanceRecord);
}

export async function deleteAttendanceRecord(id: string): Promise<void> {
  await deleteDoc(doc(db, ATTENDANCE_COLLECTION, id));
}

/**
 * Оюутан selfie-р ирц өгөх: тухайн өдөр, ангийн бүх ирцийн бүртгэлд сурагчийг нэмнэ.
 * Бүртгэл байхгүй бол шинэ мөр үүсгэнэ.
 */
export async function recordStudentSelfieAttendance(
  classId: string,
  studentId: string,
  selfiePhotoKey: string
): Promise<void> {
  const date = new Date().toISOString().split("T")[0];
  const now = new Date().toISOString();
  const entry: SelfieCheckInEntry = {
    studentId,
    photoKey: selfiePhotoKey,
    timestamp: now,
  };

  const existing = await getAttendanceByClassAndDate(classId, date);

  if (existing.length === 0) {
    await addAttendanceRecord({
      classId,
      date,
      timestamp: now,
      presentStudentIds: [studentId],
      photoKey: selfiePhotoKey,
      unrecognizedFaces: [],
      selfieCheckIns: [entry],
    });
    return;
  }

  const sorted = [...existing].sort(
    (a, b) =>
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  const primaryId = sorted[0].id;

  for (const rec of sorted) {
    const ref = doc(db, ATTENDANCE_COLLECTION, rec.id);
    const newPresent = rec.presentStudentIds.includes(studentId)
      ? rec.presentStudentIds
      : [...rec.presentStudentIds, studentId];
    const payload: Record<string, unknown> = { presentStudentIds: newPresent };
    if (rec.id === primaryId) {
      payload.selfieCheckIns = [...(rec.selfieCheckIns ?? []), entry];
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await updateDoc(ref, payload as any);
  }
}

