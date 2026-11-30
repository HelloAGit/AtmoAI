import { test, before, after, beforeEach } from 'node:test';
import process from 'node:process';
import { URL } from 'node:url';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, deleteUser } from 'firebase/auth';
import { doc, setDoc, getDoc, getDocs, collection, query, orderBy, limit, updateDoc, deleteDoc, serverTimestamp, Timestamp } from 'firebase/firestore';

// Never run integration tests against production or create production accounts.
assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'Start the Firestore emulator first');
assert.ok(process.env.FIREBASE_AUTH_EMULATOR_HOST, 'Start the Auth emulator first');
const projectId = 'demo-atmoai';
let env;
before(async () => {
  env = await initializeTestEnvironment({ projectId, firestore: { host: '127.0.0.1', port: 8085, rules: await readFile(new URL('../../firestore.rules', import.meta.url), 'utf8') } });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });
const data = () => ({ownerUid:'alice',title:'Sky',createdAt:serverTimestamp(),cloudCoverPct:12,temperatureC:null,scattering:'Rayleigh-like'});
const path = 'users/alice/observations/one';
test('owner can create, query, update title and delete a valid summary', async () => {
  const db=env.authenticatedContext('alice').firestore(); const ref=doc(db,path);
  await assertSucceeds(setDoc(ref,data()));
  const snapshot=await assertSucceeds(getDocs(query(collection(db,'users/alice/observations'),orderBy('createdAt','desc'),limit(50))));
  assert.equal(snapshot.size,1);
  await assertSucceeds(updateDoc(ref,{title:'Evening sky'}));
  await assertSucceeds(deleteDoc(ref));
});
test('anonymous reads, lists and writes are denied',async () => {
  const db=env.unauthenticatedContext().firestore();
  await assertFails(setDoc(doc(db,path),data()));await assertFails(getDoc(doc(db,path)));
  await assertFails(getDocs(collection(db,'users/alice/observations')));
});
test('another user cannot read, list, create, update or delete owner data',async () => {
  await setDoc(doc(env.authenticatedContext('alice').firestore(),path),data());
  const db=env.authenticatedContext('bob').firestore();const ref=doc(db,path);
  await assertFails(getDoc(ref));await assertFails(getDocs(collection(db,'users/alice/observations')));
  await assertFails(setDoc(doc(db,'users/alice/observations/two'),data()));
  await assertFails(updateDoc(ref,{title:'Stolen'}));await assertFails(deleteDoc(ref));
});
test('owner identity and schema cannot be forged on create',async () => {
  const ref=doc(env.authenticatedContext('alice').firestore(),path);
  for(const extra of [{ownerUid:'bob'},{isAdmin:true},{gps:{latitude:50}},{photo:'bytes'},{email:'a@b.test'}]) await assertFails(setDoc(ref,{...data(),...extra}));
});
test('create enforces types, bounded strings, ranges and required fields',async () => {
  const ref=doc(env.authenticatedContext('alice').firestore(),path);
  for(const extra of [{title:''},{title:'x'.repeat(121)},{scattering:'x'.repeat(241)},{cloudCoverPct:101},{temperatureC:'warm'},{temperatureC:100},{createdAt:'today'}]) await assertFails(setDoc(ref,{...data(),...extra}));
  const incomplete=data(); delete incomplete.scattering;await assertFails(setDoc(ref,incomplete));
});
test('update cannot bypass validation, change ownership or alter creation time',async () => {
  const ref=doc(env.authenticatedContext('alice').firestore(),path);await setDoc(ref,data());
  for(const extra of [{ownerUid:'bob'},{createdAt:Timestamp.fromMillis(0)},{title:'x'.repeat(121)},{cloudCoverPct:-1},{isAdmin:true}]) await assertFails(updateDoc(ref,extra));
  await assertFails(setDoc(ref,{ownerUid:'alice',title:'Missing fields'}));
});
test('arbitrary parent documents and unrelated collections are denied',async () => {
  const db=env.authenticatedContext('alice').firestore();
  await assertFails(setDoc(doc(db,'users/alice'),{isAdmin:true}));
  await assertFails(setDoc(doc(db,'public/leak'),{email:'private'}));
});
test('email/password signup, signout and signin work with the real Auth emulator',async () => {
  const app=initializeApp({apiKey:'emulator-key',projectId},'auth-integration');const auth=getAuth(app);
  connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
  try {
    const email=`test-${Date.now()}@example.test`;const password='local-test-password-123';
    const created=await createUserWithEmailAndPassword(auth,email,password);const uid=created.user.uid;
    await signOut(auth);assert.equal(auth.currentUser,null);
    await assert.rejects(signInWithEmailAndPassword(auth,email,'wrong-password'));
    const signedIn=await signInWithEmailAndPassword(auth,email,password);assert.equal(signedIn.user.uid,uid);
    await deleteUser(signedIn.user);
  } finally { await deleteApp(app); }
});
