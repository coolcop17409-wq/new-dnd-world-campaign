import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

// This is a fixed, packaged Windows helper. No file paths, command text, campaign
// state, transcribed speech or user-controlled arguments enter this program.
// The only stdin control is "done". Closing the pipe revokes listening.
export const speechProgram = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$lib = [System.Speech.Recognition.SpeechRecognitionEngine].Assembly.Location
Add-Type -ReferencedAssemblies @('System.dll', $lib) -TypeDefinition @'
using System;
using System.Text;
using System.Threading;
using System.Speech.Recognition;
public static class DraftSpeech {
    static void Report(string message) {
        Console.WriteLine(message);
        Console.Out.Flush();
    }
    public static void Listen() {
        using (var engine = new SpeechRecognitionEngine())
        using (var finished = new ManualResetEvent(false)) {
            Exception fault = null;
            engine.LoadGrammar(new DictationGrammar());
            engine.SpeechRecognized += delegate(object sender, SpeechRecognizedEventArgs args) {
                Report("words " + Convert.ToBase64String(Encoding.UTF8.GetBytes(args.Result.Text)));
            };
            engine.RecognizeCompleted += delegate(object sender, RecognizeCompletedEventArgs args) {
                fault = args.Error;
                finished.Set();
            };
            engine.SetInputToDefaultAudioDevice();
            engine.RecognizeAsync(RecognizeMode.Multiple);
            Report("listening");
            var reader = new Thread(delegate() {
                string signal = Console.ReadLine();
                try {
                    if (signal == "done") engine.RecognizeAsyncStop();
                    else engine.RecognizeAsyncCancel();
                } catch (InvalidOperationException) { }
            });
            reader.IsBackground = true;
            reader.Start();
            if (!finished.WaitOne(140000) || fault != null) throw new Exception("Speech unavailable.");
            Report("finished");
        }
    }
}
'@
[DraftSpeech]::Listen()
`;
const unavailable = 'Windows speech recognition is unavailable. Check your default microphone, desktop microphone access and installed speech language. You can also focus the draft and press Windows + H.';

export class DraftDictation {
  #current = null;
  #notify;
  constructor(notify) { this.#notify = notify; }
  get active() { return this.#current !== null; }
  openMicrophone() {
    if (process.platform !== 'win32') {
      const hint = process.platform === 'darwin' ? 'Use your Mac’s Dictation shortcut in the draft.' : 'Use your system’s voice typing shortcut in the draft.';
      throw new Error(hint);
    }
    const exe = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    return spawn(exe, ['-NoLogo','-NoProfile','-NonInteractive','-Command',speechProgram], {
      windowsHide:true, shell:false, stdio:['pipe','pipe','ignore'],
      cwd:process.env.SystemRoot || 'C:\\Windows'
    });
  }
  start({campaignId, token}) {
    if (this.active) throw new Error('A microphone session is already active.');
    const child = this.openMicrophone();
    const session = {campaignId, token, child, stage:'starting', transcript:''};
    this.#current = session;
    const status = (stage, extra={}) => {
      if (this.#current!==session) return;
      session.stage=stage;
      this.#notify({type:'dictation',campaignId,token,stage,...extra});
    };
    const fail = () => { if(this.#current===session)this.#end('error', {message:unavailable}); };
    session.timer = setTimeout(fail, 18000);
    child.once('error',fail);
    child.once('close',fail);
    child.stdin.on('error',fail);
    child.stdout.on('error',fail);
    const lines = createInterface({input:child.stdout,crlfDelay:Infinity});
    lines.on('error',fail);
    lines.on('line',line=>{
      if (this.#current!==session) return;
      if (line==='listening' && session.stage==='starting') {
        clearTimeout(session.timer);
        session.timer = setTimeout(()=>this.finish({campaignId,token}), 120000);
        status('listening');
      } else if (line.startsWith('words ')) {
        const phrase=Buffer.from(line.slice(6),'base64').toString('utf8').replace(/\s+/g,' ').trim();
        if (!phrase) return;
        session.transcript=[session.transcript,phrase].filter(Boolean).join(' ');
        if (session.transcript.length>20000) return this.#end('error',{message:'Dictation exceeded the chat limit. Try a shorter passage.'});
        status(session.stage,{preview:session.transcript});
      } else if (line==='finished') {
        if(session.stage!=='finishing')return fail();
        if(!session.transcript)return this.#end('error',{message:'No speech detected. Check your microphone and try again.'});
        this.#end('complete',{text:session.transcript});
      }
    });
    return {started:true};
  }
  matches({campaignId,token}) {
    return !!this.#current && this.#current.campaignId===campaignId && this.#current.token===token;
  }
  finish(key) {
    const s=this.#current;
    if(!this.matches(key)||s.stage!=='listening')return false;
    s.stage='finishing';
    clearTimeout(s.timer);
    s.timer=setTimeout(()=>{
      if(this.#current===s)this.#end('error',{message:'Speech recognition timed out. Your original draft is unchanged.'});
    },8000);
    this.#notify({type:'dictation',campaignId:s.campaignId,token:s.token,stage:'finishing'});
    s.child.stdin.end('done\n');
    return true;
  }
  cancel(key) {
    if(!this.active || key&&!this.matches(key))return false;
    this.#end('cancelled');
    return true;
  }
  #end(stage, extra) {
    const {campaignId,token,child,timer}=this.#current;
    this.#current=null;
    clearTimeout(timer);
    if(!child.stdin.destroyed)child.stdin.destroy();
    if(child.exitCode===null&&!child.killed)child.kill();
    this.#notify({type:'dictation',campaignId,token,stage,...extra});
  }
}
