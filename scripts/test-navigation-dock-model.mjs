import assert from 'node:assert/strict';
import { normalize, movePage, removePage, addPage, pruneDraft, removeSlot, placeModule } from '../src/components/blocks/navigation-dock/model.ts';
const init=['home','chemistry','physics','biology','maths'], valid=[...init,'tools','maths-papers','maths-courses'];
let p=normalize({pages:[['home','Search'],['Kernel'],['maths','Booklet','tools']],page:2,display:'icons',dots:false},valid,init);
assert.deepEqual(p,{pages:[['home'],['maths','tools']],page:1,display:'icons',dots:false});
p=movePage(p,1,0);assert.deepEqual(p.pages,[['maths','tools'],['home']]);assert.equal(p.page,0);
p=addPage(p);assert.equal(p.pages.length,3);assert.deepEqual(p.pages[p.page],[]);
p=placeModule(p,'maths',0);assert.deepEqual(p.pages,[['tools'],['home'],['maths']]);assert.equal(p.page,2);
p=removeSlot(p,0);assert.deepEqual(p.pages[p.page],[]);p=pruneDraft(p,init);assert.deepEqual(p.pages,[['tools'],['home']]);assert.equal(p.page,1);
p=removePage(p,0);assert.deepEqual(p.pages,[['home']]);assert.deepEqual(removeSlot(p,0),p);
assert.deepEqual(normalize({pages:[['Kernel']]},valid,init).pages,[init]);
console.log('Navigation preference migration, exact page identity, empty draft, unique module transfer and final shortcut guard: PASS');

const grouped=normalize({pages:[["home","chemistry-papers","maths-papers"],["physics-courses","maths-courses","tools"],["chemistry-courses"]],page:1,display:"icons",dots:false},[...init,"tools","papers","courses","search","booklet"],init);
assert.deepEqual(grouped,{pages:[["home","papers"],["courses","tools"]],page:1,display:"icons",dots:false});
console.log("Grouped legacy paper/course preference migration: PASS");
