import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAmccrsConfig,fetchAmccrsRegister} from './lib/amccrs-source.mjs';

const page=(token='012345abcd')=>`<script>window['ninja_table_instance_0'] = {"table_id":"1","title":"Other"};</script>
<script>window['ninja_table_instance_1'] = {"table_id":"2383","title":"Lista Cladiri 2026"}</script>
<script>var ninja_footables={"ninja_table_public_nonce":"${token}"};</script>`;
const rows=Array.from({length:2801},(_,i)=>({value:{___id___:String(i)}}));

test('chooses the buildings register, not an unrelated table',()=>{
 assert.deepEqual(parseAmccrsConfig(page()),{nonce:'012345abcd',tableId:'2383'});
});
test('supports the table element in older markup',()=>{
 assert.equal(parseAmccrsConfig('<table data-footable_id="2383" aria-label="Lista Clădiri 2026"></table><script>var x={"ninja_table_public_nonce":"012345abcd"}</script>').tableId,'2383');
});
test('rejects absent and ambiguous configuration',()=>{
 assert.throws(()=>parseAmccrsConfig('<html>temporary page</html>'));
 assert.throws(()=>parseAmccrsConfig(page()+'<script>window["ninja_table_instance_3"] = {"table_id":"9","title":"Lista Cladiri 2026"}</script>'));
});
test('retries the full page/AJAX flow when configuration or nonce expires',async()=>{
 const responses=['unavailable',page('111111aaaa'),'0',page('222222bbbb'),JSON.stringify(rows)];
 const calls=[],waits=[],warnings=[];
 const result=await fetchAmccrsRegister({fetchImpl:async url=>{
  calls.push(String(url));return new Response(responses.shift());
 },sleep:async ms=>waits.push(ms),logger:m=>warnings.push(m)});
 assert.equal(result.raw.length,2801);
 assert.equal(calls.length,5);
 assert.match(calls[2],/111111aaaa/);
 assert.match(calls[4],/222222bbbb/);
 assert.deepEqual(waits,[2000,4000]);
 assert.ok(warnings.every(msg=>!msg.includes('111111aaaa')));
});
test('fails closed after bounded retries for a truncated corpus',async()=>{
 let calls=0;
 await assert.rejects(fetchAmccrsRegister({attempts:2,fetchImpl:async url=>{
  calls++;return new Response(String(url).includes('admin-ajax')?'[]':page());
 },sleep:async()=>{},logger:()=>{}}),/2 încercări eșuate/);
 assert.equal(calls,4);
});
