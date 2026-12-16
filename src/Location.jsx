import tzlookup from '@photostructure/tz-lookup';
import React,{useEffect,useState,useRef} from 'react';
export function controlURL(project,id){try{const fallback={geysersteam:'https://sauna-client.vercel.app',geysericemaker:'https://icemacker.vercel.app'};const u=new URL(project.config?.frontend||fallback[project.prefix]);if(u.protocol!=='https:'||u.username||u.password)return null;u.searchParams.set(project.config?.deviceParameter||'device',id);return u.href}catch{return null}}
export function Control({project,id,compact=false}){const url=controlURL(project,id);return url?<a className="controlLink" title="Open equipment control in a new tab" href={url} target="_blank" rel="noopener noreferrer">{compact?"Control ↗":"Open equipment control ↗"}</a>:<span className="muted">{compact?"Not configured":"No valid control URL configured."}</span>}
export const coords=c=>String(c?.latitude??'').trim()!==''&&String(c?.longitude??'').trim()!==''&&c?.latitude!=null&&c?.longitude!=null&&Number.isFinite(Number(c.latitude))&&Number.isFinite(Number(c.longitude))&&Math.abs(Number(c.latitude))<=90&&Math.abs(Number(c.longitude))<=180?[Number(c.latitude),Number(c.longitude)]:null;
function MapLink({point}){return <a target="_blank" rel="noopener noreferrer" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(point.join(','))}>Open map ↗</a>}
let mapsPromise;
function loadMaps(){
  if(mapsPromise)return mapsPromise;
  const key=(import.meta.env.VITE_GOOGLE_MAPS_API_KEY||'').trim();
  if(!key)return Promise.reject(Error('Configure VITE_GOOGLE_MAPS_API_KEY in Vercel and redeploy.'));
  const ready=window.google?.maps?.importLibrary?Promise.resolve():new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    window.equipmentMapsReady=resolve;
    window.gm_authFailure=()=>reject(Error('Google Maps authorization failed. Check key restrictions and billing.'));
    script.src='https://maps.googleapis.com/maps/api/js?key='+encodeURIComponent(key)+'&loading=async&callback=equipmentMapsReady';
    script.async=true;
    script.onerror=()=>{script.remove();reject(Error('Google Maps could not load.'))};
    document.head.appendChild(script);
  });
  mapsPromise=ready.then(async()=>{
    const maps=window.google.maps;
    const [library,markerLibrary,core]=await Promise.all([maps.importLibrary('maps'),maps.importLibrary('marker'),maps.importLibrary('core')]);
    return {Map:library.Map,InfoWindow:library.InfoWindow,Marker:markerLibrary.AdvancedMarkerElement,LatLngBounds:core.LatLngBounds,Point:core.Point};
  }).catch(e=>{mapsPromise=null;throw e});
  return mapsPromise;
}
function InstallationMap({rows,devices,project,session,onOpen}){
  const host=useRef(null),map=useRef(null),markers=useRef([]),info=useRef(null),lastBounds=useRef(''),latest=useRef(null);
  const [maps,M]=useState(null),[error,E]=useState('');
  latest.current={devices,project,session,onOpen};
  useEffect(()=>{
    let active=true;
    loadMaps().then(library=>{
      if(!active)return;
      const element=host.current;
      if(!(element instanceof HTMLElement)||!element.isConnected)throw Error('Map container is not available. Close and reopen the map.');
      map.current=new library.Map(element,{center:{lat:0,lng:0},zoom:2,mapTypeControl:false,mapId:import.meta.env.VITE_GOOGLE_MAP_ID||'DEMO_MAP_ID'});
      info.current=new library.InfoWindow();
      M(library);
    }).catch(e=>{if(active)E(e.message||'Unable to initialize Google Maps.')});
    return()=>{active=false;info.current?.close();markers.current.forEach(m=>m.map=null);markers.current=[];map.current=null;info.current=null;lastBounds.current=''};
  },[]);
  const points=rows.flatMap(r=>{const c=coords(r.customer),p=c||coords(r.estimate),d=devices.find(d=>d.device_id===r.device_id);return p?[{id:r.device_id,p,confirmed:!!c,name:r.customer?.company||r.device_id,online:!!d?.online,firmware:d?.firmware||'Unknown'}]:[]});
  const signature=JSON.stringify(points);
  useEffect(()=>{
    if(!maps||!map.current||!(host.current instanceof HTMLElement)||!host.current.isConnected)return;
    try{
      info.current?.close();markers.current.forEach(m=>m.map=null);markers.current=[];
      const bounds=new maps.LatLngBounds(),points=JSON.parse(signature);
      for(const p of points){
        const position={lat:p.p[0],lng:p.p[1]};bounds.extend(position);
        const color=!p.confirmed?'#e69a26':p.online?'#219653':'#cf4545';
        const flag=document.createElement('div');flag.style.cssText='font-size:32px;line-height:1;color:'+color+';text-shadow:0 0 2px #333';flag.textContent='⚑';
        const marker=new maps.Marker({map:map.current,position,title:p.name,content:flag});
        marker.addListener('click',()=>{
          const {devices,project,session,onOpen}=latest.current,d=devices.find(d=>d.device_id===p.id);
          const el=document.createElement('div');el.style.color='#17212b';
          const title=document.createElement('strong');title.textContent=p.name;el.append(title);
          const text=document.createElement('p');text.textContent=p.id+' · '+(p.online?'Online':'Offline')+' · '+(p.confirmed?'Confirmed':'Estimated')+' · Firmware '+p.firmware;el.append(text);
          if(d&&onOpen){const b=document.createElement('button');b.textContent='Device details';b.onclick=()=>onOpen(d);el.append(b)}
          const url=session.role!=='viewer'&&d&&!d.archived&&!d.registration_blocked&&controlURL(project,p.id);
          if(url){const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=' Open control';el.append(a)}
          info.current?.setContent(el);info.current?.open({map:map.current,anchor:marker});
        });markers.current.push(marker);
      }
      const boundsKey=JSON.stringify(points.map(x=>[x.id,x.p]).sort());
      if(boundsKey!==lastBounds.current){lastBounds.current=boundsKey;if(points.length===1){map.current.setCenter(bounds.getCenter());map.current.setZoom(15)}else if(points.length>1)map.current.fitBounds(bounds,50)}
    }catch(e){E(e.message||'Unable to display installation markers.')}
  },[maps,signature]);
  return <><p className="muted">Green: online · Red: offline · Orange: estimated location</p>{error&&<p className="error">{error}</p>}<div ref={host} className="installationMap"/><p>{points.length} of {rows.length} installations located.</p></>;
}
export function Locations({api,project,id,session,edit,U,run,busy,device,refreshDevices,devices=[],onOpen}){
  const [rows,R]=useState([]),[error,E]=useState(''),[notice,N]=useState(''),[now,Clock]=useState(Date.now()),[localAt,A]=useState(0),[sending,Sending]=useState(false);
  const [locationFeedback,setLocationFeedback]=useState(null);
  useEffect(()=>{const t=setInterval(()=>Clock(Date.now()),1000);return()=>clearInterval(t)},[]);
  const path='/projects/'+encodeURIComponent(project.prefix);
  useEffect(()=>{
    let active=true;
    const load=()=>api(path+'/locations').then(v=>{if(active){R(v);E('')}}).catch(e=>{if(active)E(e.message)});
    load();const t=setInterval(load,5000);
    return()=>{active=false;clearInterval(t)};
  },[path]);
  const selected=id?rows.filter(r=>r.device_id===id):rows;
  const row=selected[0],at=Math.max(localAt,row?.request?.at||0),remaining=Math.max(0,Math.ceil((at+60000-now)/1000)),received=!!(at&&row?.estimate?.receivedAt>=at);
  async function request(){
    Sending(true);N('');
    try{await api(path+'/devices/'+id+'/location','POST',{});A(Date.now());Clock(Date.now())}
    catch(e){N(e.message);if(e.message.includes('Wait one minute')){A(Date.now());Clock(Date.now())}}
    finally{Sending(false)}
  }
  function applyTimeZone(point,copyCoordinates=false){
    if(!point){setLocationFeedback({error:true,text:'Enter valid latitude and longitude first.'});return}
    let timezone='';
    try{
      timezone=tzlookup(point[0],point[1]);
      new Intl.DateTimeFormat('en-US',{timeZone:timezone});
    }catch{
      timezone='';
    }
    U(old=>({...old,customer:{...old.customer,...(copyCoordinates?{latitude:String(point[0]),longitude:String(point[1])}:{}),timezone}}));
    setLocationFeedback(timezone
      ? {text:(copyCoordinates?'Coordinates copied. ':'')+'Suggested time zone: '+timezone+'. Verify the location and time zone, then save installation details.'}
      : {error:true,text:(copyCoordinates?'Coordinates copied. ':'')+'Could not determine the time zone. Enter the IANA time zone manually before saving.'});
  }
  return <section>
    <h3>{id?'Installation location':'Project installation locations'}</h3>
    {error&&<p className="error">{error}</p>}
    {!id&&<InstallationMap {...{rows,devices,project,session,onOpen}}/>}
    {selected.map(r=>{
      const confirmed=coords(r.customer),estimated=coords(r.estimate);
      return <article key={r.device_id}>
        <b>{r.customer?.company||r.device_id}</b>
        <p>{['address','city','state','country'].map(k=>r.customer?.[k]).filter(Boolean).join(', ')||'No confirmed address'}</p>
        {confirmed&&<p>Confirmed coordinates: {confirmed.join(', ')} · <MapLink point={confirmed}/></p>}
        {estimated&&<p>Temporary Wi-Fi estimate: {estimated.join(', ')} · accuracy {Math.round(r.estimate.accuracy)} m · {new Date(r.estimate.receivedAt).toLocaleString()} · <MapLink point={estimated}/></p>}
        {!confirmed&&!estimated&&<p>No coordinates available.</p>}
        {id&&estimated&&session.role!=='viewer'&&<button type="button" disabled={busy} onClick={()=>applyTimeZone(estimated,true)}>Use estimated location + time zone</button>}
        {id&&at>0&&<p>{received?'Location received.':remaining?'Waiting for equipment location…':'Request window ended. You may retry if needed.'}</p>}
      </article>
    })}
    {id&&session.role!=='viewer'&&<>
      <form onSubmit={e=>{
        e.preventDefault();
        run(async()=>{await api(path+'/devices/'+id+'/customer','PUT',edit.customer);await refreshDevices();U(null)})
      }}>
        {[['latitude','Confirmed latitude'],['longitude','Confirmed longitude'],['timezone','Installation time zone (IANA, e.g. America/New_York)']].map(([k,label])=><label key={k}>{label}<input value={edit.customer[k]??''} onChange={e=>{
          setLocationFeedback(null);U({...edit,customer:{...edit.customer,[k]:e.target.value}})
        }}/></label>)}
        <div className="location-actions">
          <button type="button" className="secondary-action" disabled={busy||!coords(edit.customer)} onClick={()=>applyTimeZone(coords(edit.customer))}>Detect time zone</button>
          <button disabled={busy}>Save installation details</button>
        </div>
        {locationFeedback&&<p role="status" className={locationFeedback.error?'error':'success-message'}>{locationFeedback.text}</p>}
      </form>
      {project.config?.geolocation===true&&project.prefix==='geysersteam'&&!device?.archived&&!device?.registration_blocked&&<button disabled={busy||sending||remaining>0} onClick={request}>{sending?'Sending…':remaining?`Request again in ${remaining}s`:'Request updated Wi-Fi location'}</button>}
    </>}
    {notice&&remaining===0&&<p className="error">{notice}</p>}
    <p className="muted">Verify Wi-Fi estimates before saving them as confirmed installation coordinates. Only request location for authorized installations.</p>
  </section>;
}
