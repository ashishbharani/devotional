import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, collection, setDoc, getDoc, getDocs, deleteDoc } from 'firebase/firestore';

const address = process.env.FIRESTORE_EMULATOR_HOST || '';
const match = /^127\.0\.0\.1:(\d{1,5})$/.exec(address);
assert(match && Number(match[1]) >= 1024 && Number(match[1]) <= 65535, 'Explicit loopback Firestore emulator required; never connect to hosted Firestore');
const env = await initializeTestEnvironment({
  projectId: 'demo-dhc-favourites-rules',
  firestore: {host:'127.0.0.1', port:Number(match[1]), rules:readFileSync(new URL('../firestore.rules',import.meta.url),'utf8')},
});
const owner = env.authenticatedContext('synthetic-owner').firestore();
const other = env.authenticatedContext('synthetic-other').firestore();
const guest = env.unauthenticatedContext().firestore();
const ref = (db,id='A') => doc(db,'users','synthetic-owner','favourites',id);
const valid = {id:'A',title:'श्री राम',category:'Deities',group:'Rama',language:'Sanskrit',form:'Stotram',tier:'T2',location:'categories/01-deities-sub-deities-and-divine-forms/rama/#work-A',youtube:'https://www.youtube.com/results?search_query=Rama',savedAt:1760000000000,updatedAt:1760000000001};
try {
  await env.clearFirestore();
  await assertSucceeds(setDoc(ref(owner),valid));
  await assertSucceeds(getDoc(ref(owner)));
  await assertSucceeds(getDocs(collection(owner,'users','synthetic-owner','favourites')));
  await assertSucceeds(setDoc(ref(owner),{updatedAt:1760000000002},{merge:true}));
  await assertSucceeds(setDoc(ref(owner,'legacy'),{id:'legacy',title:'',location:''}));
  await assertSucceeds(setDoc(ref(owner,'legacy'),{category:'',savedAt:0},{merge:true}));
  for(const db of [guest,other]) {
    await assertFails(getDoc(ref(db)));
    await assertFails(getDocs(collection(db,'users','synthetic-owner','favourites')));
    await assertFails(setDoc(ref(db),valid));
    await assertFails(deleteDoc(ref(db)));
  }
  const invalid = [{id:'wrong'},{title:null},{title:'x'.repeat(4097)},{location:{}},{location:'x'.repeat(4097)},{category:1},{category:'x'.repeat(1025)},{group:[]},{group:'x'.repeat(2049)},{language:false},{language:'x'.repeat(513)},{form:null},{form:'x'.repeat(513)},{tier:'x'.repeat(65)},{youtube:{}},{youtube:'x'.repeat(8193)},{savedAt:-1},{savedAt:1.5},{savedAt:'1760000000000'},{updatedAt:253402300800000},{updatedAt:null},{unexpected:'x'}];
  for (const patch of invalid) await assertFails(setDoc(ref(owner),{...valid,...patch}));
  for (const field of ['id','title','location']) {
    const candidate={...valid};
    delete candidate[field];
    await assertFails(setDoc(ref(owner),candidate));
  }
  await assertFails(setDoc(doc(owner,'users','synthetic-owner','private','A'),valid));
  await env.withSecurityRulesDisabled(async c=>setDoc(ref(c.firestore(),'malformed'),{id:'malformed',title:'legacy',location:'',category:{old:true}}));
  await assertSucceeds(getDoc(ref(owner,'malformed')));
  await assertSucceeds(deleteDoc(ref(owner,'malformed')));
  await assertSucceeds(deleteDoc(ref(owner,'legacy')));
  await assertSucceeds(deleteDoc(ref(owner)));
  console.log('PASS isolated emulator owner/guest/isolation/legacy/field/length/time rules fixtures');
} finally {
  await env.cleanup();
}
