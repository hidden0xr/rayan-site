import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../admin/index.html',import.meta.url),'utf8');
const part=source.slice(source.indexOf('function auditContent(d)'),source.indexOf('function contentAuditCard(pg)'));
assert.ok(part.startsWith('function auditContent'));
assert.ok(source.includes('const missing = auditContent(doc).missing'));
// Minimal DOM contract for the pure preflight logic. Full DOM behavior is checked in Studio.
const document={createElement(){return {content:{textContent:''},set innerHTML(s){this.content.textContent=s.replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&lt;br&gt;/g,'');}};}};
const ctx=vm.createContext({document, groupOf:el=>[el.group]});
vm.runInContext(part,ctx);
const audit=ctx.auditContent;
function el(ar,attrs={},group='one'){return {innerHTML:ar,group,closest:()=>null,hasAttribute:k=>Object.hasOwn(attrs,k),getAttribute:k=>attrs[k]??null};}
function doc(elements,metadata={}){return {querySelectorAll:()=>elements,querySelector:k=>metadata[k]??null,title:'عنوان',head:{group:'metadata'}};}
let a=audit(doc([el('استكشف أعمالي',{'data-en':'Explore my work'}),el('<br>',{'data-en':'<br>'})]));
assert.equal(a.records.length,1);assert.equal(a.missing.length,0);
a=audit(doc([el('<br>',{'data-en':'Explore my work'}),el('مرحبا',{'data-en':''}),el('',{'aria-label':'بحث','data-en-label':''})]));
assert.equal(a.missing.length,3);assert.equal(a.missing[0].language,'AR');assert.equal(a.missing[1].language,'EN');
const ar='هذه جملة طويلة جدًا تتكرر في أقسام متعددة ويستحسن مراجعة سبب تكرارها بالكامل.';
const en='This is an intentionally long sentence repeated across different sections for review.';
a=audit(doc([el(ar,{'data-en':en}),el(ar,{'data-en':en}),el(ar,{'data-en':en},'two')]));
assert.equal(a.duplicates.length,2);
a=audit(doc([],{'meta[name="x-title-en"]':{content:''}}));
assert.equal(a.missing.length,1);assert.equal(a.missing[0].section,'ظهور الموقع');
console.log('PASS: audit logic fixtures (mock DOM): both missing directions, empty placeholders, accessibility label, duplicates, metadata');
