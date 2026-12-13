import test from 'node:test';
import assert from 'node:assert/strict';
import { assistantTurn, assistantStatus } from './transport.ts';
import { chatGptConnection } from './chatGptConnection.ts';
import { assistantRequestSchema, ASSISTANT_SYSTEM_INSTRUCTION } from './contract.ts';
import { parseChatGptReply, prepareChatGptTurn } from './chatGptProtocol.ts';
import { instructionProvenance } from './provenance.ts';
import { aiOffStorageKey } from '../aiPrivacy.ts';
import { REPORTED_TOKEN_CAP_KEY } from './usageCost.ts';
import { resolveAvailableDefaultProvider } from './provider.ts';

const request = assistantRequestSchema.parse({
  schema: 'xray.assistant-request/v1', requestId: crypto.randomUUID(), webSearch: false,
  contents: [{role:'user',parts:[{text:'Measure the fence'}]}],
  declarations:[{name:'measure',description:'Return length',parametersJsonSchema:{type:'object'}}],
});

test('ChatGPT prepares only the supplied tools, public history and numbered images', async () => {
  const picture = {mimeType:'image/png' as const,data:'iVBORw0KGgo='};
  const turn = prepareChatGptTurn({...request, contents: [
    {role:'model',parts:[{thought:true,text:'internal'},{text:'ready',thoughtSignature:'old-signature'}]},
    {role:'user',parts:[{inlineData:picture}, {text:'check segment 9'}]},
  ]});
  assert.ok(turn.prompt.startsWith(ASSISTANT_SYSTEM_INSTRUCTION));
  assert.ok(!turn.prompt.includes('old-signature') && !turn.prompt.includes(picture.data));
  const envelope = JSON.parse(turn.prompt.split('\n').at(-1)!);
  assert.deepEqual(envelope.tools,request.declarations);
  assert.deepEqual(envelope.conversation[0].parts,[{text:'ready'}]);
  assert.equal(envelope.conversation[1].parts[0].attachedImageNumber,1);
  assert.deepEqual(turn.images,[picture]);
  const receipt = await instructionProvenance({provider:'chatgpt',policyVersion:'x1',workflowVersion:'y2'});
  assert.equal(receipt.provider,'chatgpt');
});

test('ChatGPT rejects unexpected tool names, malformed calls, unsafe keys and ambiguous answers', () => {
  const call = {kind:'tool',text:'',tool:'measure',arguments:'{"index":1}'};
  const parse = (overrides: object) => parseChatGptReply(request,{text:JSON.stringify({...call,...overrides})});
  assert.deepEqual(parse({}).content.parts[0].functionCall,{id:request.requestId,name:'measure',args:{index:1}});
  for (const illegal of [{tool:'change_rates'},{arguments:'[]'},{arguments:'{"__proto__":1}'},{text:'Done'},
    {arguments:'NaN'},{kind:'answer',text:'Done'},{extra:1}]) assert.throws(()=>parse(illegal), /invalid answer/);
  assert.throws(()=>prepareChatGptTurn({...request,usageCap:{remainingTokens:4000}}),/token cap/);
  // Web search runs in a dedicated query-only turn (no declarations, no images) and returns grounded sources.
  const searchReq = assistantRequestSchema.parse({
    schema: 'xray.assistant-request/v1', requestId: crypto.randomUUID(), webSearch: true,
    contents: [{ role: 'user', parts: [{ text: 'NCC 2025 official site' }] }], declarations: [],
  });
  const searchTurn = prepareChatGptTurn(searchReq);
  assert.equal(searchTurn.webSearch, true);
  assert.deepEqual(searchTurn.images, []);
  const searchReply = parseChatGptReply(searchReq, {
    text: JSON.stringify({ kind: 'answer', text: 'NCC 2025 is at https://ncc.abcb.gov.au/.', tool: '', arguments: '{}' }),
    sources: [
      { title: 'Other', url: 'https://example.org/other' },
      { title: 'NCC Online', url: 'https://ncc.abcb.gov.au/' },
      { title: 'Bad', url: 'javascript:alert(1)' },
    ],
  });
  assert.equal(searchReply.sources[0]?.url, 'https://ncc.abcb.gov.au/');
  assert.equal(searchReply.sources.length, 2);
  // Web search turns cannot carry images or return tool calls.
  assert.throws(() => prepareChatGptTurn({ ...searchReq, contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/png', data: 'iVBORw0KGgo=' } }] }] }), /query-only/);
  assert.throws(() => parseChatGptReply(searchReq, { text: JSON.stringify({ kind: 'tool', text: '', tool: 'web_search', arguments: '{}' }) }), /invalid answer/);
  for(const selected of ['chatgpt','gemini'] as const) assert.equal(resolveAvailableDefaultProvider({
    explicit:false, selected, fallbackProvider:selected==='chatgpt'?'gemini':'chatgpt',fallbackAvailable:true,selectedAvailable:false,
  }),selected);
});

test('AI off and token caps stop the ChatGPT transport before any dispatch', async t => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const memory = new Map<string,string>();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>memory.get(key)??null}});
  t.after(()=>{if (oldStorage) Object.defineProperty(globalThis,'localStorage',oldStorage); else Reflect.deleteProperty(globalThis,'localStorage');});
  const fetch = t.mock.method(globalThis,'fetch',async () => { throw Error('unexpected connection'); });
  memory.set(aiOffStorageKey('job'),'1');
  assert.equal((await assistantStatus('chatgpt','job')).available,false);
  await assert.rejects(assistantTurn(request,new AbortController().signal,'chatgpt','job'), /AI is turned off/);
  memory.clear();
  memory.set(REPORTED_TOKEN_CAP_KEY,'4000');
  await assert.rejects(assistantTurn(request,new AbortController().signal,'chatgpt','job'), /token cap/);
  assert.equal(fetch.mock.calls.length,0);
});

test('ChatGPT status never accepts HTML, unknown states, or a response containing account details',async t=>{
  const responses=[new Response('<html/>'),Response.json({state:'unknown',message:''}),
    Response.json({state:'connected',message:'ok',token:'bad'}),Response.json({state:'signedOut',message:'Sign in'})];
  t.mock.method(globalThis,'fetch',async()=>responses.shift()!);
  for(let i=0;i<3;i++) assert.equal((await chatGptConnection('status')).state,'unavailable');
  assert.equal((await chatGptConnection('status')).state,'signedOut');
});
