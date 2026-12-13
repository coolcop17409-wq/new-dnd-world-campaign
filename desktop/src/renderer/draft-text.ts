// Insert at the caret, including replacing any explicit selection. Keep the
// entire original draft when cancelling, or if it changed during recognition.
export function insertDictation(value:string,words:string,start:number,end:number){
  const left=value.slice(0,start), right=value.slice(end);
  const phrase=words.trim();
  if(!phrase)return {value,caret:start};
  const prefix=left+(/[\p{L}\p{N}"'”’)\].,!?]$/u.test(left)&&!/^[,.:;!?]/.test(phrase)?" ":"")+phrase;
  return {value:prefix+(/^[\p{L}\p{N}(“]/u.test(right)?" ":"")+right,caret:prefix.length};
}
