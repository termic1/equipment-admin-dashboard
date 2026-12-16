import React,{useEffect,useState} from 'react';
const when=v=>v?new Date(v).toLocaleString():'Unknown';
const versionOK=v=>typeof v==='string'&&/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(v);
const disabledDefault=v=>!v||versionOK(v)&&v.split('.').every(x=>Number(x)===0);
function downloadManifest(plan){
  const blob=new Blob([plan.text],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download='manifest.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function FirmwareHistory({api,project,id}){
  const [rows,R]=useState(null),[error,E]=useState('');
  useEffect(()=>{
    let alive=true;R(null);E('');
    const load=()=>api('/projects/'+encodeURIComponent(project.prefix)+'/devices/'+encodeURIComponent(id)+'/firmware-history').then(x=>{if(alive){R(x);E('')}}).catch(e=>{if(alive)E(e.message)});
    load();const timer=setInterval(load,30000);return()=>{alive=false;clearInterval(timer)};
  },[project.prefix,id]);
  return <div className="firmware-history">
    <h3>Observed firmware history</h3>
    <p className="muted">Recorded from live status messages since V1.4.0. A matching version is not proof that the OTA process or equipment self-test succeeded.</p>
    {error&&<p className="error" role="alert">{error}</p>}
    {!error&&(rows===null?<p>Loading firmware history…</p>:rows.length===0?<p>No live firmware observations yet.</p>:<div className="scroll"><table><thead><tr><th>Version</th><th>First observed</th></tr></thead><tbody>{rows.map((row,i)=><tr key={row.observed_at+'-'+i}><td>{row.version}</td><td>{when(row.observed_at)}</td></tr>)}</tbody></table></div>)}
  </div>;
}
export default function FirmwareManager({api,project,session}){
  const path='/projects/'+encodeURIComponent(project.prefix)+'/ota';
  const [data,D]=useState(null),[error,E]=useState(''),[busy,B]=useState(false),[selected,S]=useState([]),[version,V]=useState(''),[url,U]=useState(''),[password,P]=useState(''),[disableDefault,X]=useState(false),[plan,A]=useState(null),[history,H]=useState(null),[refresh,F]=useState(0);
  useEffect(()=>{
    let alive=true;
    const load=()=>api(path).then(x=>{if(alive){D(x);E('');S(old=>old.filter(id=>x.devices.some(d=>d.deviceId===id)))}}).catch(e=>{if(alive)E(e.message)});
    load();const timer=setInterval(load,15000);return()=>{alive=false;clearInterval(timer)};
  },[path,refresh]);
  const master=session.role==='master',canPlan=master&&!!data?.source&&!!data?.revision&&!data?.manifestError;
  const eligible=data?.devices?.filter(d=>versionOK(d.current))||[];
  const selectedRows=(data?.devices||[]).filter(d=>selected.includes(d.deviceId));
  const hasDefault=!disabledDefault(data?.defaultVersion);
  const stalePlan=!!plan&&(!data?.revision||data.revision!==plan.baseRevision);
  function toggle(id){A(null);S(old=>old.includes(id)?old.filter(x=>x!==id):old.length<20?[...old,id]:old)}
  function toggleGroup(){A(null);S(old=>old.length?[]:eligible.slice(0,20).map(d=>d.deviceId))}
  async function prepare(e){
    e.preventDefault();B(true);E('');A(null);
    try{
      const result=await api(path+'/plan','POST',{deviceIds:selected,version:version.trim(),url:url.trim(),revision:data.revision,disableDefault,masterPassword:password});
      A(result);
    }catch(e){E(e.message)}finally{P('');B(false)}
  }
  return <section className="firmware-manager">
    <header><h2>Firmware management</h2><button type="button" className="secondary-action" onClick={()=>{F(x=>x+1);A(null)}}>Refresh</button></header>
    <p className="muted">Offers come from the project's published manifest; installed versions come from device telemetry. Installation is still confirmed locally on the controller.</p>
    {error&&<p className="error" role="alert">{error}</p>}
    {!data?<p>Loading firmware information…</p>:<>
      {data.source?<p><a className="controlLink firmware-link" href={data.source.github} target="_blank" rel="noopener noreferrer">Open published GitHub manifest ↗</a>{data.checkedAt&&<small> · Checked {when(data.checkedAt)}</small>}</p>:<p>No firmware manifest configured for this project.</p>}
      {data.manifestError&&<p className="error" role="alert">Published manifest could not be verified: {data.manifestError}</p>}
      {data.source&&data.revision&&<p>Default offer: <b>{hasDefault?data.defaultVersion:'Disabled'}</b>{hasDefault&&<span className="muted"> · Devices without individual entries may receive this version.</span>}</p>}
      <div className="scroll" role="region" aria-label="Firmware offers" tabIndex={0}>
        <table className="firmware-table"><thead><tr>{canPlan&&<th><input type="checkbox" className="firmware-check" aria-label="Select up to 20 eligible devices" checked={selected.length>0&&selected.length===Math.min(20,eligible.length)} disabled={!eligible.length||busy} onChange={toggleGroup}/></th>}{['Device ID','Customer','Installed / reported','Manifest offer','Online','Controller OTA flag','Result','History'].map(x=><th key={x}>{x}</th>)}</tr></thead>
        <tbody>{data.devices.map(d=><tr key={d.deviceId}>
          {canPlan&&<td><input type="checkbox" className="firmware-check" aria-label={'Select '+d.deviceId} checked={selected.includes(d.deviceId)} disabled={busy||!versionOK(d.current)||(!selected.includes(d.deviceId)&&selected.length>=20)} onChange={()=>toggle(d.deviceId)}/></td>}
          <td>{d.deviceId}</td><td className="equipment-customer">{d.customer||'Unassigned'}</td><td>{d.current||'Unknown'}</td>
          <td>{d.offer?.version&&d.offer.hasBinary&&!disabledDefault(d.offer.version)?<>{d.offer.version}<small className="firmware-source">{d.offer.source}</small></>:'—'}</td>
          <td className={d.online?'online':'offline'}>{d.online?'Online':'Offline'}</td><td>{d.available===true?'Available':d.available===false?'Not available':'Unknown'}</td>
          <td className={d.state==='target reported'?'online':''}>{d.state}</td><td><button type="button" onClick={()=>H(d.deviceId===history?null:d.deviceId)}>{history===d.deviceId?'Hide':'History'}</button></td></tr>)}</tbody></table>
      </div>
      {!data.devices.length&&<p>No active devices registered.</p>}
      {history&&<article><b>{history}</b><FirmwareHistory {...{api,project}} id={history}/></article>}
      {canPlan&&<form className="firmware-plan" onSubmit={prepare}>
        <h3>Prepare a controlled firmware offer</h3>
        <p>{selected.length} device{selected.length===1?'':'s'} selected. The existing specific offers for other devices are preserved.</p>
        {selectedRows.length>0&&<p className="muted">{selectedRows.map(d=>d.deviceId).join(', ')}</p>}
        <div className="formgrid">
          <label>Target firmware version<input required placeholder="2.4.12" value={version} onChange={e=>{V(e.target.value);A(null)}} pattern="[0-9]{1,5}[.][0-9]{1,5}[.][0-9]{1,5}" disabled={busy}/></label>
          <label>GitHub application binary URL<input required type="url" placeholder={'https://raw.githubusercontent.com/termic1/geysersteam-firmware/main/'+data.source.folder+'/firmware.bin'} value={url} onChange={e=>{U(e.target.value);A(null)}} disabled={busy}/></label>
        </div>
        {hasDefault&&<label className="firmware-consent"><input type="checkbox" required checked={disableDefault} onChange={e=>{X(e.target.checked);A(null)}} disabled={busy}/>Disable the existing default offer in the generated manifest (explicit device entries are retained).</label>}
        <p className="muted">Use only a tested application binary for this project. Do not use bootloader, partition or merged images. Current firmware may retain a previously detected update; changing the manifest is not an immediate cancellation.</p>
        {project.prefix==='geysersteam'&&<p className="error">Sauna firmware V2.4.11 requires an idle-state OTA safety correction before broader deployment. Do not install an update during heating or other active operation.</p>}
        <label>Master password<input required type="password" autoComplete="current-password" value={password} onChange={e=>P(e.target.value)} disabled={busy}/></label>
        <button disabled={busy||!selected.length||hasDefault&&!disableDefault}>{busy?'Preparing…':'Prepare manifest'}</button>
      </form>}
      {plan&&<article className="firmware-result">
        <h3>Manifest prepared — not published</h3>
        <p>Version {plan.version} for {plan.deviceIds.length} selected device(s). Review the JSON, then manually commit it to the matching GitHub manifest. No device command has been sent.</p>
        <textarea aria-label="Prepared manifest JSON" readOnly value={plan.text} rows={Math.min(10,Math.max(3,plan.deviceIds.length+1))}/>
        <div className="location-actions"><button type="button" disabled={stalePlan} onClick={()=>downloadManifest(plan)}>Download manifest.json</button><a href={plan.source.github} className="controlLink" target="_blank" rel="noopener noreferrer">Open GitHub manifest ↗</a><button type="button" className="secondary-action" onClick={()=>A(null)}>Discard plan</button></div>
        {stalePlan&&<p className="error" role="alert">The published manifest changed or can no longer be verified. Prepare a fresh plan before downloading.</p>}
        <p className="muted">If the published file changed after this plan was prepared, discard the plan and refresh before committing to avoid overwriting newer changes.</p>
      </article>}
    </>}
  </section>;
}
