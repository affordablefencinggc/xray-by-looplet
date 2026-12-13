import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { serveChatGpt } from './chatGptHttp.server.ts';
import { runConversation, type ToolResult } from '../studio/assistant/conversation.ts';
import { connectAppMcp } from '../studio/assistant/mcp.ts';
import { assistantTurn } from '../studio/assistant/transport.ts';
import { chatGptConnection } from '../studio/assistant/chatGptConnection.ts';

type Bridge = NonNullable<Parameters<typeof serveChatGpt>[2]>;
async function listen(cli:Bridge) {
  const server = createServer((req,res)=>void serveChatGpt(req,res,cli));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const address=server.address();
  assert.ok(address && typeof address==='object');
  const origin = 'http://127.0.0.1:'+address.port;
  return {origin,close:()=>{server.close(); server.closeAllConnections();}};
}
test('only a local same-origin JSON request may initiate ChatGPT sign-in', async t=>{
  const actions:string[]=[];
  const {origin,close}=await listen({
    async connect(action){ actions.push(action);return {state:'pending',message:'Continue in browser'}; },
    async turn(){throw Error('no turns expected');},
  });
  t.after(close);
  const post=(headers:Record<string,string>,action:object={action:'login'})=>fetch(origin,{method:'POST',
    headers:{origin,'Content-Type':'application/json','X-Xray-Client':'live-assistant',...headers},body:JSON.stringify(action)});
  const denied: Record<string, string>[] = [{origin:'https://example.org'}, {origin:''},{'X-Xray-Client':''},{'X-Forwarded-For':'127.0.0.1'},{'Sec-Fetch-Site':'cross-site'}];
  for(const headers of denied){
    assert.equal((await post(headers)).status,403);
  }
  assert.equal((await post({'Content-Type':'text/plain'})).status,415);
  assert.equal((await post({}, {action:'login',args:['--version']})).status,400);
  assert.deepEqual(actions,[]);
  assert.equal((await post({})).status,200);
  assert.deepEqual(actions,['login']);
});

test('ChatGPT transport returns an MCP result to the same X-Ray conversation via the local server',async t=>{
  const calls:string[]=[];
  const prompts:string[]=[];
  const session=await connectAppMcp([{name:'read_drawing',description:'Read the active revision',
    inputSchema:{type:'object',properties:{},additionalProperties:false},
    async execute(){calls.push('read_drawing');return {content:[{type:'text',text:'S-101 Rev B'}]};}
  }]);
  t.after(()=>session.close());
  const {origin,close}=await listen({
    async connect(action){return {state:'connected',message:'Connected'};},
    async turn(turn,schema){
      assert.equal(JSON.parse(schema).additionalProperties,false);
      prompts.push(turn.prompt);
      const reply=prompts.length===1 ? {kind:'tool',tool:'read_drawing',arguments:'{}',text:''} :
        {kind:'answer',tool:'',arguments:'{}',text:'The current drawing is S-101 Rev B.'};
      return {text:JSON.stringify(reply),inputTokens:15,outputTokens:4};
    },
  });
  t.after(close);
  const real=globalThis.fetch;
  t.mock.method(globalThis,'fetch',async(path:string,options:RequestInit)=>{
    assert.equal(path,'/api/chatgpt-ai');
    return real(origin+path,{...options,headers:{...options.headers,origin}});
  });
  assert.equal((await chatGptConnection('status')).available,true);
  const answers:string[]=[];
  await runConversation({contents:[{role:'user',parts:[{text:'What drawing is open?'}]}],
    declarations:session.tools.map(d=>({name:d.name,description:d.description!,parametersJsonSchema:d.inputSchema})),
    signal:new AbortController().signal,assertContext(){},checkpoint(){},
    turn:(input,signal)=>assistantTurn(input,signal,'chatgpt'),
    async call(name,args){return await session.client.callTool({name,arguments:args}) as ToolResult;},
    emit(event){if(event.kind==='assistant')answers.push(event.text);},
  });
  assert.deepEqual(calls,['read_drawing']);
  assert.equal(prompts.length,2);
  assert.match(prompts[1],/S-101 Rev B/);
  assert.deepEqual(answers,['The current drawing is S-101 Rev B.']);
});

test('ChatGPT local HTTP server handles isolated web_search turns and returns grounded sources', async t => {
  const seenWebSearch: boolean[] = [];
  const { origin, close } = await listen({
    async connect() { return { state: 'connected', message: 'Connected' }; },
    async turn(turn) {
      seenWebSearch.push(Boolean(turn.webSearch));
      return {
        text: JSON.stringify({ kind: 'answer', tool: '', arguments: '{}', text: 'NCC 2025 is published at https://ncc.abcb.gov.au/.' }),
        inputTokens: 100, outputTokens: 20,
        sources: [{ title: 'NCC Online', url: 'https://ncc.abcb.gov.au/' }],
      };
    },
  });
  t.after(close);
  const real = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (path: string, options: RequestInit) => {
    assert.equal(path, '/api/chatgpt-ai');
    return real(origin + path, { ...options, headers: { ...options.headers, origin } });
  });
  const response = await assistantTurn({
    schema: 'xray.assistant-request/v1', requestId: crypto.randomUUID(), webSearch: true, declarations: [],
    contents: [{ role: 'user', parts: [{ text: 'What is the latest Australian NCC edition?' }] }],
  }, new AbortController().signal, 'chatgpt');
  assert.deepEqual(seenWebSearch, [true]);
  assert.equal(response.sources.length, 1);
  assert.equal(response.sources[0].url, 'https://ncc.abcb.gov.au/');
});
