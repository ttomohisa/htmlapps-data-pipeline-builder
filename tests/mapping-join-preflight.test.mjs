import test from 'node:test';
import assert from 'node:assert/strict';
import utils from '../src/data-table-utils.mjs';
import recipes from '../src/recipe-utils.mjs';

const { mapInputColumns, summarizeJoin, joinTables } = utils;
const table=(...ids)=>({columns:['id'],rows:ids.map(id=>({id}))});
const keys=[{left:'id',right:'id'}];
test('preflight, preview and full joins reject unsupported types and keep the legacy default',()=>{
  const left=table(1,2),right=table(2);
  for(const type of ['outer','',false,null,42,['inner']]){
    assert.throws(()=>summarizeJoin(left,right,{keys,type}),{code:'INVALID_JOIN_TYPE'});
    assert.throws(()=>joinTables(left,right,{keys,type,limit:100}),{code:'INVALID_JOIN_TYPE'});
    assert.throws(()=>joinTables(left,right,{keys,type}),{code:'INVALID_JOIN_TYPE'});
  }
  assert.deepEqual(joinTables(left,right,{keys}),joinTables(left,right,{keys,type:'inner'}));
  assert.equal(summarizeJoin(left,right,{keys,type:'LEFT'}).projected,2n);
});

test('mapping binds actual→expected without changing file, other columns, nested values or Parquet column types',()=>{
  const input={columns:['商品コード','値'], rows:[{'商品コード':'001','値':{n:2}}], parquetSchema:[{name:'商品コード',type:'BYTE_ARRAY'},{name:'値',type:'INT32'}],totalRows:1};
  const before=structuredClone(input);
  const out=mapInputColumns(input,[{from:'商品コード',to:'品番'}]);
  assert.deepEqual(out.columns,['品番','値']);assert.equal(out.rows[0].品番,'001');
  assert.deepEqual(out.parquetSchema,[{name:'品番',type:'BYTE_ARRAY'},{name:'値',type:'INT32'}]);
  assert.deepEqual(input,before);assert.equal(out.totalRows,1);
  assert.deepEqual(mapInputColumns({columns:[' A ','B'],rows:[{' A ':1,B:2}]},[{from:' A ',to:'B'},{from:'B',to:' A '}]).rows,[{B:1,' A ':2}]);
  assert.equal(mapInputColumns(input,[]),input);
});
test('only input mappings are session-only, while Rename Columns still round-trips',()=>{
  const mappings=[{from:'code',to:'sku'}];
  const graph={nodes:[
    {id:'a',type:'csv-input',data:{header:true,mappings}},
    {id:'b',type:'rename-columns',data:{mappings}}
  ],edges:[]};
  for(const saved of [recipes.parsePipeline(recipes.stringifyPipeline(graph)),recipes.makeRecipe({name:'Test',graph}).graph]){
    assert.deepEqual(saved.nodes[0].data,{header:true});
    assert.deepEqual(saved.nodes[1].data,{mappings});
  }
  assert.deepEqual(graph.nodes[0].data.mappings,mappings);
});
test('mapping rejects output collisions, duplicate source, missing column, ambiguous headers and blank targets',()=>{
  const input={columns:['id','sku'],rows:[]};
  for(const [rules,code] of [
    [[{from:'id',to:'sku'}],'COLUMN_NAME_COLLISION'],
    [[{from:'id',to:'a'},{from:'sku',to:'a'}],'COLUMN_NAME_COLLISION'],
    [[{from:'id',to:'z'},{from:'id',to:'x'}],'INVALID_INPUT_MAPPING'],
    [[{from:'bad',to:'z'}],'COLUMN_NOT_FOUND'],[[{from:'id',to:'  '}],'INVALID_INPUT_MAPPING']
  ]) assert.throws(()=>mapInputColumns(input,rules),{code});
  assert.throws(()=>mapInputColumns({columns:['a','a'],rows:[]},[{from:'a',to:'b'}]),{code:'COLUMN_NAME_COLLISION'});
});
test('input name suggestions follow table edges only up to a schema boundary and use correct side of a join',()=>{
 const graph={nodes:[{id:'a',type:'csv-input'},{id:'b',type:'csv-input'},{id:'s',type:'sort',data:{keys:[{column:'date'}]}},{id:'j',type:'join',data:{keys:[{left:'saleId',right:'sku'}]}},{id:'g',type:'group-by',data:{groupColumns:['generated']}}],
  edges:[['a','s','in'],['s','j','left'],['b','j','right'],['j','g','in']].map(([a,b,p])=>({source:{nodeId:a},target:{nodeId:b,portId:p}}))};
 assert.deepEqual(recipes.suggestedInputColumns(graph,'a'),['date','saleId']);
 assert.deepEqual(recipes.suggestedInputColumns(graph,'b'),['sku']);
});
for(const [type,expected] of [['inner',6],['left',8],['right',9],['full',11]]){
  test(type+' estimates exact totals before joining; null never matches, duplicate count is distinct keys',()=>{
    const l=table('A','A','B',null),r=table('A','A','A','C','C',null);
    const result=summarizeJoin(l,r,{keys,type});
    assert.deepEqual({...result,examples:undefined},{projected:BigInt(expected),leftRows:4,rightRows:6,leftDuplicates:1,rightDuplicates:2,leftUnmatched:2,rightUnmatched:3,examples:undefined});
    const all=joinTables(l,r,{keys,type});assert.equal(all.rows.length,expected);
    assert.deepEqual(result.examples,[{values:['A'],left:2,right:3,pairs:6n}]);
    const small=joinTables(l,r,{keys,type,limit:3});assert.equal(small.totalRows,expected);assert.deepEqual(small.rows,all.rows.slice(0,3));
  });
}
test('non-null empty string matches; number != string, composite separator and nested-array values do not alias',()=>{
 const options={keys:[{left:'a',right:'a'},{left:'b',right:'b'}],type:'inner'};
 const left={columns:['a','b'],rows:[{a:'x\u001estring:y',b:'z'},{a:['x,string:y'],b:0},{a:'',b:1},{a:'0',b:1},{a:null,b:1}]};
 const right={columns:['a','b'],rows:[{a:'x',b:'y\u001estring:z'},{a:['x','y'],b:0},{a:'',b:1},{a:0,b:1},{a:null,b:1}]};
 assert.equal(summarizeJoin(left,right,options).projected,1n);
 assert.equal(joinTables(left,right,options).rows.length,1);
});
test('preflight includes unmatched input when opposite table is empty and rejects invalid keys',()=>{
 assert.equal(summarizeJoin(table(2,3),table(),{keys,type:'full'}).projected,2n);
 assert.equal(summarizeJoin(table(),table(),{keys}).projected,0n);
 assert.throws(()=>summarizeJoin(table(1),table(1),{keys:[{left:'id',right:''}]}),{code:'INVALID_JOIN'});
 assert.throws(()=>summarizeJoin(table(1),table(1),{keys:[{left:'no',right:'id'}]}),{code:'COLUMN_NOT_FOUND'});
});
test('large duplicate expansion is counted without generating joined rows; preview stays bounded',()=>{
 const data={columns:['id'],rows:Array.from({length:15000},()=>({id:'X'}))};
 assert.equal(summarizeJoin(data,data,{keys}).projected,225000000n);
 const preview=joinTables(data,data,{keys,limit:101});assert.equal(preview.rows.length,101);assert.equal(preview.totalRows,225000000);
});
test('full evaluation refuses excessive joins before allocating rows, never silently truncating',()=>{
 const data={columns:['id'],rows:Array(1001).fill({id:'X'})};
 assert.throws(()=>joinTables(data,data,{keys}),{code:'JOIN_OUTPUT_TOO_LARGE',projected:1002001n,cells:2004002n});
 const cols=['id',...Array.from({length:20},(_,i)=>'c'+i)],wide={columns:cols,rows:Array(501).fill({id:'X'})};
 assert.throws(()=>joinTables(wide,wide,{keys}),{code:'JOIN_OUTPUT_TOO_LARGE',projected:251001n,cells:10542042n});
 assert.equal(joinTables(wide,wide,{keys,limit:10}).rows.length,10);
 const different={...data,rows:Array(1001).fill({id:'Y'})};assert.equal(joinTables(data,different,{keys}).rows.length,0);
});
test('keys preserve spelling, case, whitespace, native dates and BigInt values',()=>{
 const make=values=>({columns:[' id '],rows:values.map(v=>({' id ':v}))});
 const values=['Ab',' ab','ab','aB','AB',' ab ','001','1',1,1n,new Date('2024-01-01Z'),'2024-01-01T00:00:00.000Z'];
 const data=make(values), options={keys:[{left:' id ',right:' id '}]};
 assert.equal(summarizeJoin(data,data,options).projected,BigInt(values.length));assert.equal(joinTables(data,data,options).rows.length,values.length);
 assert.equal(joinTables(table(1),table(1),options).rows.length,1,'legacy recipe padding around an unpadded column is accepted');
 assert.throws(()=>summarizeJoin(data,data,{keys:[{left:'ID',right:' id '}]}),{code:'COLUMN_NOT_FOUND'});
});
