// Invoke the compiler in the pinned bundle directly. The Windows .cmd
// launcher can lose quoting in workspace paths that contain spaces.
import {spawnSync} from 'node:child_process';
import {cpSync,copyFileSync,existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const root=fileURLToPath(new URL('../',import.meta.url));
const require=createRequire(import.meta.url);
const env={...process.env};
const pkg=JSON.parse(readFileSync(join(root,'package.json'),'utf8'));
const version=pkg.build.toolsets.nsis;
const args=process.argv.slice(2);
const trusted=args.includes('--trusted-sign');
const overrides=[];
function checkPublisher(file){
  const check=file?`
    $signature=Get-AuthenticodeSignature -LiteralPath $env:SDND_CHECK_BINARY
    if($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Thumbprint -ne $env:SDND_SIGN_SHA1 -or !$signature.TimeStamperCertificate){
      throw 'Expected a valid, timestamped signature from the selected publisher.'
    }`:`
    $cert=Get-ChildItem -Path Cert:/CurrentUser/My,Cert:/LocalMachine/My -CodeSigningCert |
      Where-Object {$_.Thumbprint -eq $env:SDND_SIGN_SHA1 -and $_.HasPrivateKey} | Select-Object -First 1
    if(!$cert -or !$cert.Verify()){throw 'No trusted signing identity with a private key matches the specified thumbprint.'}`;
  const out=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'\n"+check],
    {windowsHide:true,stdio:'inherit',env:{...env,SDND_CHECK_BINARY:file||''}});
  if(out.error||out.status!==0)throw Error('Publisher verification failed'+(file?' for '+file:'')+'.');
}
if(trusted){
  if(process.platform!=='win32'||!/^[0-9a-f]{40}$/i.test(env.SDND_SIGN_SHA1||''))
    throw Error('Signed packaging requires Windows and SDND_SIGN_SHA1 for an installed code-signing certificate.');
  if(args.some(a=>!['--trusted-sign','--installer-only'].includes(a)))throw Error('Signed builds use only the project configuration.');
  checkPublisher();
  overrides.push('--config.directories.output=release/signed','--config.forceCodeSigning=true',
    '--config.win.signAndEditExecutable=true','--config.win.signtoolOptions.certificateSha1='+env.SDND_SIGN_SHA1);
}
let scratch;
try{
  if(process.platform==='win32'&&!env.ELECTRON_BUILDER_NSIS_DIR){
    const {getMakeNsisPath}=require('../node_modules/app-builder-lib/out/toolsets/windows.js');
    const entry=await getMakeNsisPath(version);
    const bundle=dirname(entry.path);
    const source=join(bundle,'windows');
    if(!existsSync(join(source,'Bin','makensis.exe')))throw Error('Missing Windows installer compiler.');
    scratch=mkdtempSync(join(tmpdir(),'sdnd-nsis-'));
    cpSync(source,scratch,{recursive:true});
    copyFileSync(join(bundle,'elevate.exe'),join(scratch,'elevate.exe'));
    env.ELECTRON_BUILDER_NSIS_DIR=scratch;
  }
  const targets=args.includes('--installer-only')?['nsis']:['nsis','zip'];
  const run=spawnSync(process.execPath,[
    join(root,'node_modules/electron-builder/cli.js'),'--win',...targets,'--x64','--publish','never',
    ...args.filter(a=>a!=='--installer-only'&&a!=='--trusted-sign'),...overrides
  ],{cwd:root,env,stdio:'inherit',windowsHide:true});
  if(run.error)throw run.error;
  if(trusted&&run.status===0){
    const directory=join(root,'release','signed');
    checkPublisher(join(directory,'win-unpacked',pkg.build.productName+'.exe'));
    checkPublisher(join(directory,'Solo-DnD-World-'+pkg.version+'-win-x64.exe'));
  }
  process.exitCode=run.status??1;
}finally{
  if(scratch&&dirname(scratch)===tmpdir())rmSync(scratch,{recursive:true,force:true});
}
