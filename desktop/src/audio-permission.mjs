// A grant opens one microphone request for the foreground app, never video.
export function audioPermissions(getWindow,now=Date.now){
  let expires=0;
  // Electron consults check() for enumerateDevices() even after a stream is
  // closed. Keep names available to that window, never a reusable mic grant.
  const devices=new WeakSet();
  const permitted=(wc,info,origin)=>{
    const w=getWindow();
    return !!w&&!w.isDestroyed()&&wc===w.webContents&&w.isVisible()&&!w.isMinimized()&&
      info.isMainFrame===true&&wc.getURL()==='sdnd://app/index.html'&&
      [origin,info.embeddingOrigin,info.requestingUrl,info.securityOrigin].filter(Boolean)
        .every(s=>s==='sdnd://app'||s==='sdnd://app/'||s==='sdnd://app/index.html');
  };
  return {
    open(){expires=now()+8000;},
    clear(){expires=0;},
    check(wc,permission,origin,details={}){
      return permitted(wc,details,origin)&&(permission==='speaker-selection'||
        (permission==='media'&&details.mediaType==='audio'&&(devices.has(wc)||expires>now())));
    },
    request(wc,permission,callback,details={}){
      const eligible=permitted(wc,details);
      const approved=eligible&&permission==='media'&&expires>now()&&details.mediaTypes?.length===1&&details.mediaTypes[0]==='audio';
      if(approved){expires=0;devices.add(wc);}
      callback(approved||(eligible&&permission==='speaker-selection'));
    }
  };
}
