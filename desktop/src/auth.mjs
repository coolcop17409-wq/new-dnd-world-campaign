import {randomBytes,randomUUID,createHash,timingSafeEqual} from 'node:crypto';
import {createServer} from 'node:http';
import {existsSync,readFileSync,mkdirSync,openSync,writeFileSync,fsyncSync,closeSync,renameSync,unlinkSync} from 'node:fs';
import path from 'node:path';
import {API_ROOT,ConnectionError,networkError,responseError} from './provider.mjs';
import {publicModelEntry} from './model-settings.mjs';

const ISSUER='https://auth.openai.com';
const AUTHORIZE=`${ISSUER}/api/accounts/authorize`;
const TOKEN=`${ISSUER}/api/accounts/oauth/token`;
const SCOPES='openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
const DIRECT='chatgpt.tokens.use.direct';
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const opaque=()=>randomBytes(32).toString('base64url');
const safeEndpoint=value=>typeof value==='string'&&new URL(value).origin===ISSUER&&new URL(value).protocol==='https:';
const bounded=(signal,ms=30000)=>signal?AbortSignal.any([signal,AbortSignal.timeout(ms)]):AbortSignal.timeout(ms);

async function defaultVerifyIdentity(raw,{clientId,nonce,jwks,now}) {
  const {jwtVerify,createLocalJWKSet}=await import('jose');
  const {payload,protectedHeader}=await jwtVerify(raw,createLocalJWKSet(jwks),{
    issuer:ISSUER,audience:clientId,algorithms:['RS256'],clockTolerance:5,
    requiredClaims:nonce?['iss','aud','sub','exp','iat','nonce']:['iss','aud','sub','exp','iat'],currentDate:new Date(now)
  });
  if (!protectedHeader.kid || !payload.sub || (nonce&&!same(payload.nonce,nonce))) throw new Error('Invalid identity');
  if ((payload.azp!==undefined&&payload.azp!==clientId)||(Array.isArray(payload.aud)&&payload.aud.length>1&&payload.azp!==clientId)) throw new Error('Invalid authorized party');
  return payload;
}

export class ChatGPTAuth {
  #state;
  #loadError=null;
  #flow=null;
  #refreshes=new Map();
  #catalogues=new Map();
  #discovery=null;
  constructor({storageDir,safeStorage,openExternal,fetchImpl=globalThis.fetch,verifyIdentity=defaultVerifyIdentity,now=Date.now,signInTimeoutMs=180000}) {
    this.directory=path.resolve(storageDir);
    this.file=path.join(this.directory,'chatgpt-connection.enc');
    this.safeStorage=safeStorage; this.openExternal=openExternal; this.fetch=fetchImpl;
    this.verifyIdentity=verifyIdentity; this.now=now; this.signInTimeoutMs=signInTimeoutMs;
    this.#state={schemaVersion:1,hostId:`urn:uuid:${randomUUID()}`,activeId:null,registrations:[]};
    if (existsSync(this.file)) {
      try {
        this.#requireEncryption();
        const loaded=JSON.parse(this.safeStorage.decryptString(readFileSync(this.file)));
        if (loaded.schemaVersion!==1 || !/^urn:uuid:[0-9a-f-]{36}$/.test(loaded.hostId)||!Array.isArray(loaded.registrations)) throw new Error('Invalid connection file');
        this.#state=loaded;
      } catch(error) { this.#loadError=error instanceof ConnectionError?error:new ConnectionError('credential_store_unreadable','The protected ChatGPT connection cannot be opened. Your campaign saves remain available.',{category:'storage'}); }
    }
  }
  #requireEncryption() {
    if (!this.safeStorage?.isEncryptionAvailable?.() || this.safeStorage.getSelectedStorageBackend?.()==='basic_text')
      throw new ConnectionError('secure_storage_unavailable','An operating-system credential store is required to connect ChatGPT. Offline campaign references remain available.',{category:'storage'});
  }
  #save() {
    if(this.#loadError) throw this.#loadError;
    this.#requireEncryption();
    mkdirSync(this.directory,{recursive:true,mode:0o700});
    const tmp=`${this.file}.${randomUUID()}.tmp`;
    let fd;
    try {
      const encrypted=this.safeStorage.encryptString(JSON.stringify(this.#state));
      fd=openSync(tmp,'wx',0o600); writeFileSync(fd,encrypted); fsyncSync(fd); closeSync(fd); fd=undefined;
      renameSync(tmp,this.file);
      // Directory fsync is not supported by all platforms; file fsync is mandatory.
      if(process.platform!=='win32') {const dir=openSync(this.directory,'r');try{fsyncSync(dir);}finally{closeSync(dir);}}
    } catch {
      if(fd!==undefined)closeSync(fd);
      try{unlinkSync(tmp);}catch{}
      throw new ConnectionError('credential_store_unwritable','The ChatGPT connection could not be saved securely. Check the account-storage folder.',{category:'storage'});
    }
  }
  #registration(id=this.#state.activeId) {return this.#state.registrations.find(row=>row.id===id);}
  listAccounts() {
    return this.#state.registrations.map((row,index)=>({id:row.id,label:row.label||`Connection ${index+1}`,email:row.email||null,
      connected:!!row.accessToken,planEnabled:!!row.accessToken&&row.scopes?.includes(DIRECT),active:row.id===this.#state.activeId}));
  }
  status() {
    const account=this.#registration();
    let storageError=this.#loadError;
    try{this.#requireEncryption();}catch(error){storageError ||= error;}
    return {connected:!!account?.accessToken,planEnabled:!!account?.accessToken&&!!account?.scopes?.includes(DIRECT),
      account:account?this.listAccounts().find(row=>row.id===account.id):null,accounts:this.listAccounts(),
      connecting:!!this.#flow,error:storageError?{code:storageError.code,message:storageError.message}:null};
  }
  selectAccount(id) {
    if(this.#flow)throw new ConnectionError('connection_busy','Finish or cancel the current sign-in first.',{category:'validation'});
    if(!this.#registration(id))throw new ConnectionError('unknown_account','That ChatGPT connection was not found.',{category:'validation'});
    this.#state.activeId=id; this.#save(); return this.status();
  }
  cancelSignIn() {this.#flow?.abort();}
  async #getDiscovery(signal) {
    if(this.#discovery)return this.#discovery;
    const response=await this.fetch(`${ISSUER}/.well-known/openid-configuration`,{redirect:'error',signal:bounded(signal)});
    if(!response.ok)throw await responseError(response);
    const value=await response.json();
    if(value.issuer!==ISSUER||!safeEndpoint(value.jwks_uri)||!safeEndpoint(value.revocation_endpoint))
      throw new ConnectionError('identity_configuration_invalid','OpenAI identity configuration could not be verified.',{category:'authentication'});
    this.#discovery=value; return value;
  }
  async #identity(raw,clientId,nonce,signal) {
    try {
      if(typeof raw!=='string'||raw.length>65536)throw new Error('Invalid identity token');
      const config=await this.#getDiscovery(signal);
      const response=await this.fetch(config.jwks_uri,{redirect:'error',signal:bounded(signal)});
      if(!response.ok)throw await responseError(response);
      const identity=await this.verifyIdentity(raw,{clientId,nonce,jwks:await response.json(),now:this.now()});
      // Keep identity invariants enforced even when a verifier is injected for fixtures.
      if(identity.iss!==ISSUER||typeof identity.sub!=='string'||!identity.sub||
        !(identity.aud===clientId || Array.isArray(identity.aud)&&identity.aud.includes(clientId)) ||
        !Number.isFinite(identity.exp)||identity.exp*1000<=this.now()-5000 ||
        !Number.isFinite(identity.iat)||identity.iat*1000>this.now()+5000 ||
        (identity.azp!==undefined&&identity.azp!==clientId) ||
        (nonce&&!same(identity.nonce,nonce)))throw new Error('Invalid identity claims');
      return identity;
    }catch(error){
      if(error instanceof ConnectionError)throw error;
      if(error?.name==='AbortError'||error?.name==='TimeoutError')throw networkError(error);
      throw new ConnectionError('identity_invalid','ChatGPT identity verification failed. The previous account connection was preserved.',{category:'authentication'});
    }
  }
  async #tokenRequest(body,signal) {
    const response=await this.fetch(TOKEN,{method:'POST',redirect:'error',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(body),signal:bounded(signal)});
    if(!response.ok)throw await responseError(response);
    const value=await response.json();
    if(typeof value.access_token!=='string'||!value.access_token||value.token_type?.toLowerCase()!=='bearer'||!Number.isFinite(value.expires_in)||value.expires_in<=0)
      throw new ConnectionError('invalid_token_response','ChatGPT returned an incomplete connection. Please reconnect.',{category:'protocol'});
    return value;
  }
  async signIn({accountId,newAccount=false,enablePlan=false,signal}={}) {
    if(this.#loadError)throw this.#loadError;
    this.#requireEncryption();
    if(this.#flow)throw new ConnectionError('connection_busy','A ChatGPT sign-in is already open.',{category:'validation'});
    if(typeof this.openExternal!=='function')throw new ConnectionError('browser_unavailable','The system browser could not be opened.',{category:'connection'});
    let registration=newAccount?null:this.#registration(accountId||this.#state.activeId);
    if(!newAccount&&!accountId&&!registration)registration=this.#state.registrations.find(row=>!row.subject);
    if(accountId&&!registration)throw new ConnectionError('unknown_account','That ChatGPT connection was not found.',{category:'validation'});
    this.#save(); // Persist installation identity before opening authorization.
    const controller=new AbortController(); this.#flow=controller;
    const flowSignal=bounded(signal?AbortSignal.any([signal,controller.signal]):controller.signal,this.signInTimeoutMs);
    const state=opaque(),nonce=opaque(),verifier=randomBytes(48).toString('base64url');
    const challenge=createHash('sha256').update(verifier).digest('base64url');
    let server;
    let abortListener;
    try {
      let accept,reject;
      const callback=new Promise((resolve,rejectFn)=>{accept=resolve;reject=rejectFn;});
      // A rejection may arrive while openExternal is still returning.
      callback.catch(()=>{});
      let consumed=false;
      server=createServer((request,response)=>{
        const reply=(status,message)=>{response.writeHead(status,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'",'Referrer-Policy':'no-referrer'});response.end(message);};
        if(consumed){reply(409,'This sign-in attempt has already finished.');return;}
        let returned;
        try{returned=new URL(request.url,'http://127.0.0.1');}catch{reply(400,'Invalid callback.');return;}
        if(request.method!=='GET'||returned.pathname!=='/auth/callback'){reply(404,'Not found.');return;}
        if(!same(returned.searchParams.get('state'),state)){consumed=true;reply(400,'The sign-in state did not match. Return to the application and retry.');reject(new ConnectionError('oauth_state_mismatch','The sign-in response did not match this attempt. Please retry.',{category:'authentication'}));return;}
        consumed=true;
        const err=returned.searchParams.get('error');
        if(err){reply(200,'Sign-in was not completed. You can return to Solo DnD World.');reject(new ConnectionError(err==='access_denied'?'permission_declined':'authorization_failed',err==='access_denied'?'ChatGPT permission was declined. You can continue using offline references.':'ChatGPT could not complete sign-in. Please retry.',{category:'permission'}));return;}
        const code=returned.searchParams.get('code');
        const clientId=returned.searchParams.get('client_id')||registration?.clientId;
        if(!code||code.length>10000||!clientId||clientId==='dynamic_agent_client'||clientId.length>512||(registration&&clientId!==registration.clientId)){
          reply(400,'The authorization response was incomplete or did not match the selected connection.');reject(new ConnectionError('invalid_oauth_callback','ChatGPT returned an incomplete or mismatched registration.',{category:'authentication'}));return;
        }
        reply(200,'Authorization received. Return to Solo DnD World to finish connecting.');accept({code,clientId});
      });
      server.headersTimeout=10000; server.requestTimeout=10000;
      await new Promise((resolve,rejectFn)=>{server.once('error',rejectFn);server.listen(0,'127.0.0.1',resolve);});
      const redirectUri=`http://127.0.0.1:${server.address().port}/auth/callback`;
      abortListener=()=>reject(flowSignal.reason||new DOMException('Aborted','AbortError'));
      flowSignal.addEventListener('abort',abortListener,{once:true}); flowSignal.throwIfAborted();
      const url=new URL(AUTHORIZE);
      const parameters={client_id:registration?.clientId||'dynamic_agent_client',ext_agent_host_id:this.#state.hostId,
        response_type:'code',redirect_uri:redirectUri,scope:SCOPES,resource:API_ROOT,state,nonce,code_challenge_method:'S256',code_challenge:challenge};
      if(!registration)parameters.agent_name_hint='Solo DnD World';
      if(registration?.idToken)parameters.id_token_hint=registration.idToken;
      if(registration?.email)parameters.login_hint=registration.email;
      if(enablePlan)parameters.prompt='consent';
      for(const [key,value]of Object.entries(parameters))url.searchParams.set(key,value);
      await this.openExternal(url.href);
      const {code,clientId}=await callback;
      if(!registration){
        registration={id:randomUUID(),label:`Connection ${this.#state.registrations.length+1}`,clientId,subject:null,email:null,scopes:[]};
        this.#state.registrations.push(registration);this.#save();
      }
      const tokens=await this.#tokenRequest({grant_type:'authorization_code',client_id:clientId,code,code_verifier:verifier,redirect_uri:redirectUri,resource:API_ROOT},flowSignal);
      const identity=await this.#identity(tokens.id_token,clientId,nonce,flowSignal);
      flowSignal.throwIfAborted();
      if(registration.subject&&registration.subject!==identity.sub)throw new ConnectionError('account_mismatch','The returned account differs from the selected ChatGPT connection. Its credentials were preserved.',{category:'authentication'});
      const prior={...registration};
      Object.assign(registration,{subject:identity.sub,issuer:ISSUER,email:typeof identity.email==='string'?identity.email:null,
        accessToken:tokens.access_token,refreshToken:tokens.refresh_token||null,idToken:tokens.id_token,
        scopes:typeof tokens.scope==='string'?tokens.scope.split(/\s+/).filter(Boolean):[],expiresAt:this.now()+tokens.expires_in*1000,
        earliestRefreshAt:tokens.earliest_refresh_at??null});
      const previousActive=this.#state.activeId;this.#state.activeId=registration.id;
      try{this.#save();}catch(error){Object.keys(registration).forEach(key=>delete registration[key]);Object.assign(registration,prior);this.#state.activeId=previousActive;throw error;}
      this.#catalogues.delete(registration.id);
      return {...this.status(),connecting:false};
    }catch(error){throw networkError(error);}
    finally{
      if(abortListener)flowSignal.removeEventListener('abort',abortListener);
      server?.closeAllConnections();if(server?.listening)await new Promise(resolve=>server.close(resolve));
      this.#flow=null;
    }
  }
  async accessToken({signal}={}) {
    if(this.#loadError)throw this.#loadError;
    const registration=this.#registration();
    if(!registration?.accessToken)throw new ConnectionError('not_connected','Continue with ChatGPT to connect your account. Your campaign remains saved locally.',{category:'authentication'});
    if(!registration.scopes?.includes(DIRECT))throw new ConnectionError('plan_permission_required','This account is signed in without ChatGPT plan permission. Enable plan usage to play.',{category:'permission'});
    if(registration.expiresAt>this.now()+60000)return registration.accessToken;
    if(!registration.refreshToken)throw new ConnectionError('reauthorization_required','This connection needs a new sign-in.',{category:'authentication'});
    if(this.#refreshes.has(registration.id))return this.#refreshes.get(registration.id);
    const refreshing=this.#refresh(registration,signal);this.#refreshes.set(registration.id,refreshing);
    try{return await refreshing;}finally{this.#refreshes.delete(registration.id);}
  }
  async #refresh(registration,signal) {
    try{
      const tokens=await this.#tokenRequest({grant_type:'refresh_token',client_id:registration.clientId,refresh_token:registration.refreshToken,resource:API_ROOT},signal);
      if(tokens.id_token){const identity=await this.#identity(tokens.id_token,registration.clientId,null,signal);if(identity.sub!==registration.subject)throw new ConnectionError('account_mismatch','The renewed identity did not match this ChatGPT connection.',{category:'authentication'});}
      const prior={...registration};
      Object.assign(registration,{accessToken:tokens.access_token,refreshToken:tokens.refresh_token||registration.refreshToken,
        idToken:tokens.id_token||registration.idToken,scopes:typeof tokens.scope==='string'?tokens.scope.split(/\s+/).filter(Boolean):registration.scopes,
        expiresAt:this.now()+tokens.expires_in*1000,earliestRefreshAt:tokens.earliest_refresh_at??null});
      try{this.#save();}catch(error){Object.assign(registration,prior);throw error;}
      if(!registration.scopes.includes(DIRECT))throw new ConnectionError('plan_permission_required','ChatGPT plan permission is no longer enabled for this connection.',{category:'permission'});
      return registration.accessToken;
    }catch(error){
      if(error.code==='reauthorization_required'){delete registration.accessToken;delete registration.refreshToken;delete registration.idToken;this.#catalogues.delete(registration.id);this.#save();}
      throw networkError(error);
    }
  }
  async models({signal,refresh=false}={}) {
    const registration=this.#registration();
    const token=await this.accessToken({signal});
    const cached=this.#catalogues.get(registration.id);
    if(!refresh&&cached&&this.now()-cached.at<300000)return structuredClone(cached.models);
    try{
      const response=await this.fetch(`${API_ROOT}/models`,{headers:{Authorization:`Bearer ${token}`},redirect:'error',signal:bounded(signal)});
      if(!response.ok)throw await responseError(response);
      const value=await response.json();
      if(!Array.isArray(value.models))throw new ConnectionError('invalid_model_catalogue','ChatGPT returned an invalid account model list.',{category:'protocol'});
      const models=value.models.filter(row=>row.visibility==='list'&&typeof row.slug==='string'&&typeof row.display_name==='string').map(publicModelEntry);
      this.#catalogues.set(registration.id,{at:this.now(),models});return structuredClone(models);
    }catch(error){throw networkError(error);}
  }
  async signOut() {
    this.cancelSignIn();
    const registration=this.#registration();
    if(!registration)return {...this.status(),revocationConfirmed:true};
    const refreshing=this.#refreshes.get(registration.id);if(refreshing)await refreshing.catch(()=>{});
    let revocationConfirmed=!registration.refreshToken;
    if(registration.refreshToken){
      for(let attempt=0;attempt<2;attempt++){
        try{
          const config=await this.#getDiscovery();
          const response=await this.fetch(config.revocation_endpoint,{method:'POST',redirect:'error',headers:{'Content-Type':'application/x-www-form-urlencoded'},
            body:new URLSearchParams({token:registration.refreshToken,token_type_hint:'refresh_token',client_id:registration.clientId}),signal:AbortSignal.timeout(10000)});
          if(response.status===200){revocationConfirmed=true;break;}
          if(response.status<500)break;
        }catch{}
        if(attempt===0)await new Promise(resolve=>setTimeout(resolve,250));
      }
    }
    delete registration.accessToken;delete registration.refreshToken;delete registration.idToken;delete registration.expiresAt;
    this.#catalogues.delete(registration.id);this.#save();
    return {...this.status(),revocationConfirmed,warning:revocationConfirmed?null:'Signed out locally. Remote revocation was not confirmed; you can disconnect this app in ChatGPT settings.'};
  }
}
