import assert from 'node:assert/strict';
import { normalize, movePage, removePage, addPage, pruneDraft, removeSlot, placeModule, railWidth, routeSelection } from '../src/components/blocks/navigation-dock/model.ts';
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

assert.equal(railWidth(0,'icons'),54);
assert.equal(railWidth(5,'icons'),242);
assert.equal(railWidth(5,'both'),332);
assert.equal(railWidth(5,'text'),railWidth(5,'both'));
console.log('Shared resting/swipe rail geometry: PASS');

const modules=init.map(id=>({id,href:id==='home'?'/':'/'+id+'/'})).concat(['papers','courses','tools','search','booklet'].map(id=>({id})));
const custom=normalize({pages:[['papers','tools'],['courses','booklet','home']],page:1,display:'icons'},modules.map(m=>m.id),init);
const paper='/papers/physics/wph14_2024_01/';
assert.equal(routeSelection(custom,modules,'physics',paper,'','/').active,'papers');
assert.equal(routeSelection(custom,modules,'physics',paper,'','/').prefs.page,0);
assert.equal(routeSelection(custom,modules,'physics',paper,'',paper).prefs.page,1);
assert.equal(routeSelection(custom,modules,'maths','/maths/courses/','','/').active,'courses');
assert.equal(routeSelection(custom,modules,'maths','/maths/courses/','','/').prefs.page,1);
console.log('Shared first-paint/live route selection and same-route page identity: PASS');
