// Protocol fixtures only. These tests do not establish real-account eligibility.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {randomBytes,createCipheriv,createDecipheriv,createHash} from 'node:crypto';
import {generateKeyPair,exportJWK,SignJWT} from 'jose';
import {ChatGPTAuth} from '../src/auth.mjs';
import {ChatGPTProvider,consumeResponseStream,responseError} from '../src/provider.mjs';

const issuer='https://auth.openai.com';
const api='https://api.openai.com/v1';
const scopes='openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
const keys=await generateKeyPair('RS256');
const jwk={...await exportJWK(keys.publicKey),kid:'fixture-key',alg:'RS256',use:'sig'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','x-request-id':'fixture-request'}});
function fixtureStorage(){
  const key=randomBytes(32);
  return {isEncryptionAvailable:()=>true,getSelectedStorageBackend:()=> 'fixture-aes-gcm',
    encryptString(text){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);const bytes=Buffer.concat([cipher.update(text,'utf8'),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),bytes]);},
    decryptString(bytes){const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));decipher.setAuthTag(bytes.subarray(12,28));return Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8');}};
}
async function fixture(t,changes={}){
  const storageDir=mkdtempSync(path.join(tmpdir(),'solo-auth-fixture-'));t.after(()=>rmSync(storageDir,{recursive:true,force:true}));
  const state={authorizations:[],requests:[],time:Date.now(),refreshes:0,subject:'fixture-user',...changes};
  const safeStorage=fixtureStorage();
  const fetchImpl=async(url,options={})=>{
    state.requests.push({url,options});
    if(url.endsWith('openid-configuration'))return json({issuer,jwks_uri:`${issuer}/.well-known/jwks.json`,revocation_endpoint:`${issuer}/oauth/revoke`});
    if(url.endsWith('jwks.json'))return json({keys:[jwk]});
    if(url.endsWith('/oauth/revoke'))return json({},state.revocationStatus||200);
    if(url.endsWith('/oauth/token')){
      const form=options.body;
      if(form.get('grant_type')==='refresh_token'){
        if(state.refreshNetworkError)throw new Error('Network offline');
        state.refreshes++;if(state.refreshError)return json({error:state.refreshError},400);
        await new Promise(resolve=>setTimeout(resolve,5));
        return json({access_token:'fixture-renewed-access',refresh_token:'fixture-renewed-refresh',token_type:'Bearer',expires_in:3600,scope:scopes});
      }
      if(state.exchangeError)return json({error:state.exchangeError},400);
      const auth=state.authorizations.at(-1);
      assert.equal(form.get('client_id'),state.clientId||'oaiapp_fixture');
      assert.equal(form.get('redirect_uri'),auth.searchParams.get('redirect_uri'));
      assert.equal(form.get('resource'),api);
      assert.equal(createHash('sha256').update(form.get('code_verifier')).digest('base64url'),auth.searchParams.get('code_challenge'));
      let idToken=await new SignJWT({email:'fixture@example.invalid',nonce:state.badNonce?'bad':auth.searchParams.get('nonce'),...(state.badAzp?{azp:'other-client'}:{})})
        .setProtectedHeader({alg:'RS256',kid:'fixture-key'}).setIssuer(state.badIssuer?'https://invalid.example':issuer).setAudience(state.clientId||'oaiapp_fixture')
        .setSubject(state.subject).setIssuedAt(Math.floor(state.time/1000)).setExpirationTime(Math.floor(state.time/1000)+3600).sign(keys.privateKey);
      if(state.badSignature)idToken=idToken.slice(0,idToken.lastIndexOf('.')+1)+Buffer.alloc(256).toString('base64url');
      return json({access_token:'fixture-access-secret',refresh_token:'fixture-refresh-secret',id_token:idToken,token_type:'Bearer',expires_in:3600,scope:state.scope??scopes});
    }
    if(url===`${api}/models`)return json({models:[{slug:'fixture-model',display_name:'Fixture model',visibility:'list'},{slug:'hidden',display_name:'Hidden',visibility:'hide'}]});
    throw new Error(`Unexpected fixture URL ${url}`);
  };
  const openExternal=async(value)=>{
    const url=new URL(value);state.authorizations.push(url);
    if(state.noCallback)return;
    const callback=new URL(url.searchParams.get('redirect_uri'));
    callback.searchParams.set('state',state.unicodeState?'é'.repeat(url.searchParams.get('state').length):state.badState?'wrong':url.searchParams.get('state'));
    if(state.denied)callback.searchParams.set('error','access_denied');
    else {callback.searchParams.set('code','fixture-code');if(!state.omitClient)callback.searchParams.set('client_id',state.clientId||'oaiapp_fixture');}
    const response=await fetch(callback);state.callbackStatus=response.status;await response.text();
  };
  const options={storageDir,safeStorage,openExternal,fetchImpl,now:()=>state.time,signInTimeoutMs:state.timeout||3000};
  return {auth:new ChatGPTAuth(options),state,options,storageDir};
}

test('real cryptographic protocol fixture validates PKCE/JWT, discovers models, encrypts and reconnects',async t=>{
  const f=await fixture(t);const connected=await f.auth.signIn();
  assert.equal(connected.connected,true);assert.equal(connected.planEnabled,true);assert.equal(connected.connecting,false);
  const initial=f.state.authorizations[0];
  assert.equal(initial.origin,issuer);assert.equal(initial.pathname,'/api/accounts/authorize');assert.equal(initial.searchParams.get('scope'),scopes);
  assert.equal(initial.searchParams.get('client_id'),'dynamic_agent_client');assert.equal(initial.searchParams.get('agent_name_hint'),'Solo DnD World');
  const host=initial.searchParams.get('ext_agent_host_id');assert.match(host,/^urn:uuid:/);
  assert.deepEqual(await f.auth.models(),[{slug:'fixture-model',display_name:'Fixture model'}]);
  const bytes=readFileSync(path.join(f.storageDir,'chatgpt-connection.enc'));assert.equal(bytes.includes(Buffer.from('fixture-access-secret')),false);
  assert.equal(JSON.stringify(f.auth.status()).includes('fixture-access-secret'),false);
  const reopened=new ChatGPTAuth(f.options);assert.equal(reopened.status().connected,true);
  f.state.omitClient=true;await reopened.signIn();const returning=f.state.authorizations.at(-1);
  assert.equal(returning.searchParams.get('client_id'),'oaiapp_fixture');assert.equal(returning.searchParams.get('ext_agent_host_id'),host);
  assert.equal(returning.searchParams.has('agent_name_hint'),false);assert.equal(returning.searchParams.has('id_token_hint'),true);
});

test('granted identity alone does not enable plan inference',async t=>{
  const f=await fixture(t,{scope:'openid profile email'});assert.equal((await f.auth.signIn()).planEnabled,false);
  await assert.rejects(f.auth.accessToken(),{code:'plan_permission_required'});
  await assert.rejects(f.auth.models(),{code:'plan_permission_required'});
});

for(const [name,config,code]of [
  ['decline',{denied:true},'permission_declined'],['state mismatch',{badState:true},'oauth_state_mismatch'],
  ['missing issued ID',{omitClient:true},'invalid_oauth_callback'],['nonce mismatch',{badNonce:true},'identity_invalid'],
  ['issuer mismatch',{badIssuer:true},'identity_invalid'],['wrong authorized party',{badAzp:true},'identity_invalid'],
  ['Unicode callback state',{unicodeState:true},'oauth_state_mismatch'],['invalid signature',{badSignature:true},'identity_invalid']]){
  test(`rejects ${name} and closes callback server`,async t=>{
    const f=await fixture(t,config);await assert.rejects(f.auth.signIn(),{code});assert.equal(f.auth.status().connected,false);
    const callback=f.state.authorizations[0].searchParams.get('redirect_uri');await assert.rejects(fetch(callback));
  });
}

test('issued registration survives expired code without creating another registration',async t=>{
  const f=await fixture(t,{exchangeError:'invalid_grant'});await assert.rejects(f.auth.signIn(),{code:'reauthorization_required'});
  assert.equal(f.auth.listAccounts().length,1);f.state.exchangeError=null;await f.auth.signIn();
  assert.equal(f.state.authorizations[1].searchParams.get('client_id'),'oaiapp_fixture');assert.equal(f.auth.listAccounts().length,1);
});

test('returning account identity cannot be replaced by another user',async t=>{
  const f=await fixture(t);await f.auth.signIn();f.state.subject='another-user';
  await assert.rejects(f.auth.signIn(),{code:'account_mismatch'});assert.equal(f.auth.status().connected,true);
  assert.equal(await f.auth.accessToken(),'fixture-access-secret');
});

test('registration mapping and host survive logout, revocation is attempted',async t=>{
  const f=await fixture(t);await f.auth.signIn();const account=f.auth.status().account.id;
  const out=await f.auth.signOut();assert.equal(out.connected,false);assert.equal(out.revocationConfirmed,true);
  assert.equal(out.account.id,account);await f.auth.signIn();
  const returning=f.state.authorizations.at(-1);assert.equal(returning.searchParams.get('client_id'),'oaiapp_fixture');assert.equal(returning.searchParams.has('id_token_hint'),false);
});

test('unconfirmed revocation is reported while tokens are cleared locally',async t=>{
  const f=await fixture(t,{revocationStatus:503});await f.auth.signIn();const out=await f.auth.signOut();
  assert.equal(out.connected,false);assert.equal(out.revocationConfirmed,false);assert.match(out.warning,/not confirmed/);
});

test('refresh rotation is serialized and persisted across restart',async t=>{
  const f=await fixture(t);await f.auth.signIn();f.state.time+=3550000;
  assert.deepEqual(await Promise.all([f.auth.accessToken(),f.auth.accessToken()]),['fixture-renewed-access','fixture-renewed-access']);assert.equal(f.state.refreshes,1);
  assert.equal(await new ChatGPTAuth(f.options).accessToken(),'fixture-renewed-access');
});

test('terminal refresh failure clears tokens but preserves registration',async t=>{
  const f=await fixture(t);await f.auth.signIn();f.state.time+=3550000;f.state.refreshError='refresh_token_reused';
  await assert.rejects(f.auth.accessToken(),{code:'reauthorization_required'});assert.equal(f.auth.status().connected,false);assert.equal(f.auth.listAccounts().length,1);
});

test('transient refresh failure retains encrypted connection for later retry',async t=>{
  const f=await fixture(t);await f.auth.signIn();f.state.time+=3550000;f.state.refreshNetworkError=true;
  await assert.rejects(f.auth.accessToken(),{code:'connection_unavailable'});assert.equal(f.auth.status().connected,true);
  f.state.refreshNetworkError=false;assert.equal(await new ChatGPTAuth(f.options).accessToken(),'fixture-renewed-access');
});

test('damaged credential store fails closed and is never overwritten',async t=>{
  const f=await fixture(t);await f.auth.signIn();const file=path.join(f.storageDir,'chatgpt-connection.enc');writeFileSync(file,'corrupt fixture');
  const reopened=new ChatGPTAuth(f.options);assert.equal(reopened.status().error.code,'credential_store_unreadable');
  await assert.rejects(reopened.signIn(),{code:'credential_store_unreadable'});assert.equal(readFileSync(file,'utf8'),'corrupt fixture');
});

test('multiple account registrations remain independent even with identical emails',async t=>{
  const f=await fixture(t);await f.auth.signIn();const first=f.auth.status().account.id;
  f.state.clientId='oaiapp_second';await f.auth.signIn({newAccount:true});const second=f.auth.status().account.id;
  assert.notEqual(first,second);assert.equal(f.auth.listAccounts().length,2);f.auth.selectAccount(first);assert.equal(f.auth.status().account.id,first);
});

test('timeout and cancellation close the loopback listener',async t=>{
  const f=await fixture(t,{noCallback:true,timeout:40});await assert.rejects(f.auth.signIn(),{code:'request_interrupted'});
  await assert.rejects(fetch(f.state.authorizations[0].searchParams.get('redirect_uri')));
  const pending=f.auth.signIn();setTimeout(()=>f.auth.cancelSignIn(),5);await assert.rejects(pending,{code:'request_interrupted'});
});

test('missing secure OS storage fails closed without preventing offline status',async t=>{
  const f=await fixture(t);const unavailable=new ChatGPTAuth({...f.options,safeStorage:{isEncryptionAvailable:()=>false}});
  assert.equal(unavailable.status().error.code,'secure_storage_unavailable');await assert.rejects(unavailable.signIn(),{code:'secure_storage_unavailable'});
  const plaintext=new ChatGPTAuth({...f.options,safeStorage:{...f.options.safeStorage,getSelectedStorageBackend:()=> 'basic_text'}});
  await assert.rejects(plaintext.signIn(),{code:'secure_storage_unavailable'});
});

function stream(events,{split=11}={}){
  const bytes=new TextEncoder().encode(events.map(event=>`data: ${JSON.stringify(event)}\r\n\r\n`).join(''));
  return new Response(new ReadableStream({start(controller){for(let i=0;i<bytes.length;i+=split)controller.enqueue(bytes.slice(i,i+split));controller.close();}}),{headers:{'Content-Type':'text/event-stream'}});
}
const completed=output=>({type:'response.completed',response:{id:'fixture-response',status:'completed',output}});
test('only an opted-in, interrupted DM round can retry once with the original payload',async()=>{
  for(const [code,enabled,n,success]of [
    ['server_error',true,2,true],['server_error',false,1,false],
    ['content_filter',true,1,false],['rate_limit_exceeded',true,1,false],
    ['stream_ended',true,2,true],['internal_error',true,2,false]
  ]){
    const requests=[],recovered=[];
    const provider=new ChatGPTProvider({auth:{models:async()=>[{slug:'known'}],accessToken:async()=> 'fixture-token'},
     fetchImpl:async(url,opts)=>{
       requests.push(opts.body);
       if(requests.length===2&&success)return stream([completed([])]);
       return stream(code==='stream_ended'?[]:[{type:'response.failed',response:{error:{code}}}]);
     }});
    const call=provider.respond({model:'known',input:[],recoverIncomplete:enabled,onRecovery:r=>recovered.push(r)});
    if(success)assert.deepEqual((await call).toolCalls,[]);
    else await assert.rejects(call,{code:'response_incomplete'});
    assert.equal(requests.length,n);
    assert.equal(new Set(requests).size,1);
    assert.deepEqual(recovered,n===2?[code]:[]);
  }
});
const message=text=>({type:'message',role:'assistant',content:[{type:'output_text',text}]});

test('split SSE including UTF-8 waits for completed output and preserves tool call identity',async()=>{
  const deltas=[];const call={type:'function_call',name:'read_state',namespace:'game',call_id:'call_fixture',arguments:'{}'};
  const result=await consumeResponseStream(stream([{type:'response.output_text.delta',delta:'A lantern glows —'},completed([message('A lantern glows —'),call])],{split:1}),{onDelta:text=>deltas.push(text)});
  assert.equal(result.text,'A lantern glows —');assert.deepEqual(deltas,['A lantern glows —']);assert.deepEqual(result.toolCalls,[{id:'call_fixture',name:'read_state',namespace:'game',arguments:{}}]);
});

test('nested provider errors preserve the most specific stop reason before deciding to retry',async()=>{
 for(const [event,code] of [
   [{type:'error',error:{code:'internal_error'}},'internal_error'],
   [{type:'response.failed',response:{error:{type:'server_error',code:'rate_limit_exceeded'}}},'rate_limit_exceeded'],
   [{type:'response.incomplete',response:{error:{type:'server_error'},incomplete_details:{reason:'content_filter'}}},'content_filter'],
   [{type:'response.incomplete'},null]
 ])await assert.rejects(consumeResponseStream(stream([event])),{code:'response_incomplete',providerCode:code});
});
test('partial text, failed and incomplete streams never become success',async()=>{
  for(const events of [[{type:'response.output_text.delta',delta:'Partial'}],[{type:'response.failed',response:{error:{code:'fixture'}}}],[{type:'response.incomplete'}]])
    await assert.rejects(consumeResponseStream(stream(events)),{code:'response_incomplete'});
});

test('malformed tools and oversized streams fail without execution',async()=>{
  await assert.rejects(consumeResponseStream(stream([completed([{type:'function_call',name:'x',call_id:'x',arguments:'not json'}])])),{code:'invalid_tool_call'});
  await assert.rejects(consumeResponseStream(stream([completed([message('too much')])]),{maxBytes:2}),{code:'response_too_large'});
});

test('duplicate function call identities are rejected before local execution',async()=>{
  const call={type:'function_call',name:'read_state',namespace:'game',call_id:'duplicate',arguments:'{}'};
  await assert.rejects(consumeResponseStream(stream([completed([call,call])])),{code:'invalid_tool_call'});
});

test('provider disconnect interrupts a response without claiming completion',async()=>{
  let opened;
  const ready=new Promise(resolve=>opened=resolve);
  const provider=new ChatGPTProvider({auth:{models:async()=>[{slug:'known'}],accessToken:async()=> 'fixture-token',signOut:async()=>({connected:false})},
    fetchImpl:async()=>{opened();return new Response(new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('data: {"type":"response.output_text.delta","delta":"partial"}\n\n'));}}));}});
  const response=provider.respond({model:'known',input:[]});await ready;await provider.disconnect();
  await assert.rejects(response,{code:'request_interrupted'});
});

test('provider sends only supported HTTP fields, namespace and persisted history/tool results',async()=>{
  let seen;const auth={models:async()=>[{slug:'fixture-model'}],accessToken:async()=> 'fixture-oauth'};
  const provider=new ChatGPTProvider({auth,fetchImpl:async(url,options)=>{seen={url,options,body:JSON.parse(options.body)};return stream([completed([message('Done')])]);}});
  const input=[{role:'user',content:'Read the local state.'},{type:'function_call',name:'read_state',namespace:'game',call_id:'call_fixture',arguments:'{}'},{type:'function_call_output',call_id:'call_fixture',output:'{"revision":0}'}];
  const result=await provider.respond({model:'fixture-model',input,instructions:'Game instruction',tools:[{type:'function',name:'read_state',parameters:{type:'object',properties:{},additionalProperties:false},strict:true}]});
  assert.equal(result.text,'Done');assert.equal(seen.url,`${api}/responses`);assert.equal(seen.options.redirect,'error');assert.equal(seen.body.store,false);assert.equal(seen.body.stream,true);assert.equal(seen.body.tools[0].type,'namespace');assert.deepEqual(seen.body.input,input);
  for(const field of ['previous_response_id','conversation','temperature','max_output_tokens','metadata'])assert.equal(field in seen.body,false);
});

test('provider rejects undiscovered models and unsupported hosted tools before request',async()=>{
  const provider=new ChatGPTProvider({auth:{models:async()=>[{slug:'known'}]},fetchImpl:()=>{throw new Error('must not request');}});
  await assert.rejects(provider.respond({model:'absent',input:[]}),{code:'model_unavailable'});
  await assert.rejects(provider.respond({model:'known',input:[],tools:[{type:'mcp'}]}),{code:'unsupported_tool'});
});

test('provider transmits only a selected supported reasoning effort and preserves default for legacy calls',async()=>{
  const bodies=[];let tokens=0;
  const auth={models:async()=>[{slug:'gpt-6.2-sol',reasoningEfforts:['low','high']}],accessToken:async()=>{tokens++;return 'fixture-token';}};
  const provider=new ChatGPTProvider({auth,fetchImpl:async(_url,options)=>{bodies.push(JSON.parse(options.body));return stream([completed([message('Done')])]);}});
  await provider.respond({model:'gpt-6.2-sol',input:[],reasoningEffort:'high'});
  assert.deepEqual(bodies[0].reasoning,{effort:'high'});
  await provider.respond({model:'gpt-6.2-sol',input:[]});
  assert.equal(Object.hasOwn(bodies[1],'reasoning'),false);
  await provider.respond({model:'gpt-6.2-sol',input:[],reasoningEffort:null});
  assert.equal(Object.hasOwn(bodies[2],'reasoning'),false);
  await assert.rejects(provider.respond({model:'gpt-6.2-sol',input:[],reasoningEffort:'max'}),{code:'unsupported_reasoning_effort'});
  assert.equal(tokens,3);assert.equal(bodies.length,3);
});

test('error classification preserves safe diagnostics and never returns provider prose',async()=>{
  const err=await responseError(json({error:{code:'subscription_sharing_usage_limit_exceeded',message:'fixture-secret',param:'model'}},429));
  assert.equal(err.code,'usage_limit');assert.equal(err.status,429);assert.equal(err.requestId,'fixture-request');assert.equal(err.providerCode,'subscription_sharing_usage_limit_exceeded');assert.equal(err.message.includes('fixture-secret'),false);
  assert.equal((await responseError(json({detail:'sensitive provider detail'},403))).code,'permission_denied');
  assert.equal((await responseError(json({error:{code:'subscription_sharing_user_not_eligible'}},403))).code,'account_ineligible');
});

test('separate ChatGPT image search accepts only structured hosted results without granting the DM a web tool',async()=>{
 const auth={models:async()=>[{slug:'known'}],accessToken:async()=> 'fixture'};
 const row={type:'image_result',image_url:'https://cdn.example.org/scene.png',source_website_url:'https://art.example.org/scene'};
 const requests=[];
 const provider=new ChatGPTProvider({auth,fetchImpl:async(_url,opts)=>{
  requests.push(JSON.parse(opts.body));
  return stream([completed([{type:'web_search_call',status:'completed',results:[row,{type:'text_result'}]},message('https://wrong.example.org')])]);
 }});
 const response=await provider.searchReferenceImages({model:'known',query:'old stone port',input:['secret campaign']});
 assert.deepEqual(response,{status:'results',results:[row]});
 const [request]=requests;
 assert.equal(request.tool_choice,'required');
 assert.deepEqual(request.tools,[{type:'web_search',search_content_types:['image'],image_settings:{max_results:6,caption:true}}]);
 assert.match(request.instructions,/fantasy illustrations/);
 assert.doesNotMatch(request.instructions,/public.domain|licen[cs]e/i);
 assert.deepEqual(request.include,['web_search_call.results','web_search_call.action.sources']);
 assert.deepEqual(request.input,[{role:'user',content:JSON.stringify({visualDescription:'old stone port'})}]);
 assert.equal(request.store,false);assert.equal(request.stream,true);
 await assert.rejects(provider.respond({model:'known',input:[],tools:[{type:'web_search'}]}),e=>e.code==='unsupported_tool');
 assert.equal(requests.length,1);
});
test('web-search denial is a nonfatal result and ordinary DM chat remains available',async()=>{
 const auth={models:async()=>[{slug:'known'}],accessToken:async()=> 'fixture'};
 const provider=new ChatGPTProvider({auth,fetchImpl:async(_url,opts)=>JSON.parse(opts.body).tools?json({error:{code:'denied',message:'Disabled'}},403):stream([completed([message('Done')])])});
 assert.equal((await provider.searchReferenceImages({model:'known',query:'empty quay'})).status,'denied');
 assert.equal((await provider.respond({model:'known',input:[]})).text,'Done');
});

test('a completed image tool can carry structured results in the done event without trusting deltas or incomplete streams',async()=>{
 const row={type:'image_result',image_url:'https://cdn.example.org/glass.png',source_website_url:'https://art.example.org/scene'};
 const item={id:'search-a',type:'web_search_call',status:'completed'};
 const done={type:'response.output_item.done',item:{...item,results:[row]}};
 const sequence=[
  [done,completed([item,message('https://ignored.example.org')])],
  [done,completed([{...item,status:'failed'}])],
  [done,{type:'response.failed',response:{error:{code:'subscription_sharing_usage_limit_exceeded'}}}],
  [done],
  [done,completed([{...item,results:[]}])]
 ];
 const auth={models:async()=>[{slug:'known'}],accessToken:async()=> 'fixture'};
 const provider=new ChatGPTProvider({auth,fetchImpl:async()=>stream(sequence.shift(),{split:1})});
 const search=()=>provider.searchReferenceImages({model:'known',query:'stone arches'});
 assert.deepEqual(await search(),{status:'results',results:[row]});
 assert.deepEqual((await search()).results,[]);
 assert.equal((await search()).status,'usage_limit');
 assert.equal((await search()).status,'unavailable');
 assert.deepEqual(await search(),{status:'empty',results:[]});
});

test('an explicit image-settings validation failure permits ordinary web search for structured sources on the same account',async()=>{
 const auth={models:async()=>[{slug:'known'}],accessToken:async()=> 'fixture'};
 const sources=[{type:'url',url:'https://gallery.example.org/painting'},{type:'oai-sports',url:'https://ignored.example.org/'},{type:'url',url:'https://gallery.example.org/painting'}];
 const requests=[];
 const provider=new ChatGPTProvider({auth,fetchImpl:async(_url,opts)=>{
  const body=JSON.parse(opts.body);requests.push(body);
  if(body.tools[0].image_settings)return json({error:{code:'invalid_parameter',param:'tools[0].image_settings'}},400);
  return stream([completed([{type:'web_search_call',status:'completed',action:{type:'search',sources}},message('https://ignored.example.org/')])]);
 }});
 for(const query of ['stone quay','handwritten ledger']){
  const result=await provider.searchReferenceImages({model:'known',query});
  assert.deepEqual(result,{status:'results',results:[{type:'web_source',source_website_url:sources[0].url}]});
 }
 assert.equal(requests.length,3);
 for(const body of requests.slice(1)){
  assert.equal(body.tool_choice,'required');
  assert.deepEqual(body.tools,[{type:'web_search'}]);
  assert.deepEqual(body.include,['web_search_call.action.sources']);
  assert.equal(body.store,false);assert.equal(body.stream,true);
 }
});

test('web query validation, account policy, transport failure and rate limits cannot trigger a source retry',async()=>{
 let tries=0;
 const auth={models:async()=>[{slug:'known'}],accessToken:async()=> 'fixture'};
 const provider=new ChatGPTProvider({auth,fetchImpl:async()=>{
  const status=[403,429,500,400][tries++];
  return json({error:{code:'refused',param:status===400?'tools':'tools[0].image_settings'}},status);
 }});
 const search=(query='old ledger')=>provider.searchReferenceImages({model:'known',query});
 for(const query of ['www.address.example','https://example.org/','token=secret','name@example.org'])assert.equal((await search(query)).status,'blocked');
 for(const status of ['denied','usage_limit','unavailable','unsupported'])assert.equal((await search()).status,status);
 assert.equal(tries,4);
});
