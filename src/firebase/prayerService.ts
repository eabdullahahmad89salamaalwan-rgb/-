import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, db, googleProvider } from './config';
import { handleFirestoreError, OperationType } from './errorHandler';
import type {
  CalcMethodId,
  FamilyGroupData,
  FamilyMemberData,
  PrayerLogRecord,
  UserLocation,
  UserProfileData,
} from '../types/prayer';

function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(
  user: User,
  fallbackLocation: UserLocation,
): Promise<UserProfileData> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;

  try {
    const snap = await getDoc(doc(db, 'users', uid));
    const displayName = clampString(user.displayName || 'مصلّي', 80) || 'مصلّي';
    const email = clampString(user.email || '', 160);

    // Sync isolated private email record
    const privateRef = doc(db, 'users', uid, 'private', 'info');
    const privateSnap = await getDoc(privateRef);
    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        uid,
        email,
        updatedAt: serverTimestamp(),
      });
    } else if (privateSnap.data()?.email !== email) {
      await updateDoc(privateRef, {
        email,
        updatedAt: serverTimestamp(),
      });
    }

    if (!snap.exists()) {
      const initialProfile: UserProfileData = {
        uid,
        displayName,
        mode: 'solo',
        familyId: '',
        cityName: clampString(fallbackLocation.cityName, 80) || 'القاهرة، مصر',
        lat: fallbackLocation.lat,
        lng: fallbackLocation.lng,
        calcMethod: fallbackLocation.calcMethod,
        locationLocked: fallbackLocation.locationLocked,
      };

      await setDoc(doc(db, 'users', uid), {
        ...initialProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return initialProfile;
    }

    const d = snap.data();
    return {
      uid,
      displayName: String(d.displayName || displayName),
      mode: d.mode === 'family' ? 'family' : 'solo',
      familyId: String(d.familyId || ''),
      cityName: String(d.cityName || fallbackLocation.cityName),
      lat: typeof d.lat === 'number' ? d.lat : fallbackLocation.lat,
      lng: typeof d.lng === 'number' ? d.lng : fallbackLocation.lng,
      calcMethod: (d.calcMethod as CalcMethodId) || fallbackLocation.calcMethod,
      locationLocked: Boolean(d.locationLocked),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} | ${privatePath}`);
  }
}

export async function updateUserProfileFields(
  uid: string,
  updates: Partial<
    Pick<
      UserProfileData,
      'displayName' | 'mode' | 'familyId' | 'cityName' | 'lat' | 'lng' | 'calcMethod' | 'locationLocked'
    >
  >,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const cleanUpdates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.displayName !== undefined) {
      cleanUpdates.displayName = clampString(updates.displayName, 80) || 'مصلّي';
    }
    if (updates.mode !== undefined) {
      cleanUpdates.mode = updates.mode;
    }
    if (updates.familyId !== undefined) {
      cleanUpdates.familyId = updates.familyId;
    }
    if (updates.cityName !== undefined) {
      cleanUpdates.cityName = clampString(updates.cityName, 80) || 'القاهرة، مصر';
    }
    if (updates.lat !== undefined) {
      cleanUpdates.lat = updates.lat;
    }
    if (updates.lng !== undefined) {
      cleanUpdates.lng = updates.lng;
    }
    if (updates.calcMethod !== undefined) {
      cleanUpdates.calcMethod = clampString(updates.calcMethod, 40);
    }
    if (updates.locationLocked !== undefined) {
      cleanUpdates.locationLocked = updates.locationLocked;
    }

    await updateDoc(doc(db, 'users', uid), cleanUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function generateFamilyInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function normalizeFamilyCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20);
}

export async function createFamilyGroup(
  uid: string,
  displayName: string,
  familyName: string,
): Promise<FamilyGroupData> {
  const cleanFamilyName = clampString(familyName, 60);
  const cleanDisplayName = clampString(displayName, 80) || 'مصلّي';
  if (cleanFamilyName.length < 2) {
    throw new Error('اسم الأسرة يجب أن يكون حرفين على الأقل.');
  }

  const code = generateFamilyInviteCode();
  const path = `families/${code}`;

  try {
    const batch = writeBatch(db);
    const familyRef = doc(db, 'families', code);
    const memberRef = doc(db, 'families', code, 'members', uid);
    const userRef = doc(db, 'users', uid);

    batch.set(familyRef, {
      id: code,
      name: cleanFamilyName,
      ownerId: uid,
      ownerName: cleanDisplayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(memberRef, {
      uid,
      familyId: code,
      displayName: cleanDisplayName,
      role: 'owner',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(userRef, {
      mode: 'family',
      familyId: code,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      id: code,
      name: cleanFamilyName,
      ownerId: uid,
      ownerName: cleanDisplayName,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function joinFamilyGroupByCode(
  uid: string,
  displayName: string,
  rawCode: string,
): Promise<FamilyGroupData> {
  const code = normalizeFamilyCode(rawCode);
  if (code.length < 4) {
    throw new Error('يرجى إدخال كود أسرة صحيح مكوّن من ٤ أحرف على الأقل.');
  }

  const familyPath = `families/${code}`;
  let familySnap;
  try {
    familySnap = await getDoc(doc(db, 'families', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, familyPath);
  }

  if (!familySnap.exists()) {
    throw new Error('لم يتم العثور على مجموعة أسرة بهذا الكود. تأكد من الكود وحاول مرة أخرى.');
  }

  const fData = familySnap.data();
  const cleanDisplayName = clampString(displayName, 80) || 'مصلّي';

  try {
    const memberRef = doc(db, 'families', code, 'members', uid);
    const memberSnap = await getDoc(memberRef);

    const batch = writeBatch(db);
    if (!memberSnap.exists()) {
      batch.set(memberRef, {
        uid,
        familyId: code,
        displayName: cleanDisplayName,
        role: fData.ownerId === uid ? 'owner' : 'member',
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(memberRef, {
        displayName: cleanDisplayName,
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'users', uid), {
      mode: 'family',
      familyId: code,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      id: code,
      name: String(fData.name || 'أسرتي'),
      ownerId: String(fData.ownerId || ''),
      ownerName: String(fData.ownerName || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${familyPath}/members/${uid}`);
  }
}

export async function leaveFamilyGroup(uid: string, familyId: string): Promise<void> {
  const path = `families/${familyId}/members/${uid}`;
  try {
    if (familyId) {
      await deleteDoc(doc(db, 'families', familyId, 'members', uid));
    }
    await updateDoc(doc(db, 'users', uid), {
      mode: 'solo',
      familyId: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchFamilyGroup(familyId: string): Promise<FamilyGroupData | null> {
  if (!familyId) return null;
  const path = `families/${familyId}`;
  try {
    const snap = await getDoc(doc(db, 'families', familyId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: String(d.id || familyId),
      name: String(d.name || 'أسرتي'),
      ownerId: String(d.ownerId || ''),
      ownerName: String(d.ownerName || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePrayerLogToFirestore(params: {
  uid: string;
  memberName: string;
  familyId: string;
  log: Omit<PrayerLogRecord, 'id' | 'uid' | 'memberName' | 'familyId'>;
}): Promise<void> {
  const { uid, memberName, familyId, log } = params;
  const personalLogId = `${log.dateKey}_${log.prayerKey}`;
  const personalPath = `users/${uid}/prayerLogs/${personalLogId}`;
  const cleanOptionLabel = clampString(log.optionLabel, 80);
  const cleanExitLabel = clampString(log.exitTimeLabel, 40);
  const cleanMemberName = clampString(memberName, 80) || 'مصلّي';

  try {
    const personalRef = doc(db, 'users', uid, 'prayerLogs', personalLogId);
    const personalSnap = await getDoc(personalRef);

    const batch = writeBatch(db);
    if (!personalSnap.exists()) {
      batch.set(personalRef, {
        uid,
        dateKey: log.dateKey,
        prayerKey: log.prayerKey,
        optionId: log.optionId,
        optionLabel: cleanOptionLabel,
        exitTimeLabel: cleanExitLabel,
        respondedAtMs: log.respondedAtMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(personalRef, {
        optionId: log.optionId,
        optionLabel: cleanOptionLabel,
        exitTimeLabel: cleanExitLabel,
        respondedAtMs: log.respondedAtMs,
        updatedAt: serverTimestamp(),
      });
    }

    if (familyId) {
      const famLogId = `${log.dateKey}_${log.prayerKey}_${uid}`;
      const famRef = doc(db, 'families', familyId, 'prayerLogs', famLogId);
      const famSnap = await getDoc(famRef);

      if (!famSnap.exists()) {
        batch.set(famRef, {
          uid,
          familyId,
          memberName: cleanMemberName,
          dateKey: log.dateKey,
          prayerKey: log.prayerKey,
          optionId: log.optionId,
          optionLabel: cleanOptionLabel,
          exitTimeLabel: cleanExitLabel,
          respondedAtMs: log.respondedAtMs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(famRef, {
          optionId: log.optionId,
          optionLabel: cleanOptionLabel,
          exitTimeLabel: cleanExitLabel,
          memberName: cleanMemberName,
          respondedAtMs: log.respondedAtMs,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, personalPath);
  }
}

export function subscribePersonalLogs(
  uid: string,
  yearPrefix: string,
  onData: (logs: PrayerLogRecord[]) => void,
): Unsubscribe {
  const path = `users/${uid}/prayerLogs`;
  const q = query(
    collection(db, 'users', uid, 'prayerLogs'),
    where('uid', '==', uid),
    where('dateKey', '>=', `${yearPrefix}-01-01`),
    orderBy('dateKey', 'desc'),
    limit(500),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: PrayerLogRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          uid: String(d.uid),
          dateKey: String(d.dateKey),
          prayerKey: d.prayerKey,
          optionId: d.optionId,
          optionLabel: String(d.optionLabel),
          exitTimeLabel: String(d.exitTimeLabel || ''),
          respondedAtMs: Number(d.respondedAtMs || 0),
        };
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeFamilyMembers(
  familyId: string,
  onData: (members: FamilyMemberData[]) => void,
): Unsubscribe {
  const path = `families/${familyId}/members`;
  const q = query(
    collection(db, 'families', familyId, 'members'),
    where('familyId', '==', familyId),
    limit(50),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const members: FamilyMemberData[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          uid: String(d.uid),
          familyId: String(d.familyId),
          displayName: String(d.displayName || 'عضو'),
          role: d.role === 'owner' ? 'owner' : 'member',
        };
      });
      onData(members);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeFamilyLogs(
  familyId: string,
  yearPrefix: string,
  onData: (logs: PrayerLogRecord[]) => void,
): Unsubscribe {
  const path = `families/${familyId}/prayerLogs`;
  const q = query(
    collection(db, 'families', familyId, 'prayerLogs'),
    where('familyId', '==', familyId),
    where('dateKey', '>=', `${yearPrefix}-01-01`),
    orderBy('dateKey', 'desc'),
    limit(500),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: PrayerLogRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          uid: String(d.uid),
          familyId: String(d.familyId),
          memberName: String(d.memberName || 'عضو الأسرة'),
          dateKey: String(d.dateKey),
          prayerKey: d.prayerKey,
          optionId: d.optionId,
          optionLabel: String(d.optionLabel),
          exitTimeLabel: String(d.exitTimeLabel || ''),
          respondedAtMs: Number(d.respondedAtMs || 0),
        };
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}
