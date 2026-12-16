import React from 'react';

export function LifecycleStatus({device,session,change,busy}){
  return <div className="lifecycle-status">
    {session.role==='viewer'
      ? <span className="lifecycle-label">{device.lifecycle||'installed'}</span>
      : <select className="lifecycle-select" aria-label="Installation status" value={device.lifecycle||'installed'} disabled={busy} onChange={e=>change(device,'status',e.target.value)}>
          {['factory','installed','service','retired'].map(x=><option key={x} value={x}>{x[0].toUpperCase()+x.slice(1)}</option>)}
        </select>}
    {(device.archived||device.registration_blocked)&&<div className="lifecycle-flags">
      {device.archived&&<span className="lifecycle-flag">Archived</span>}
      {device.registration_blocked&&<span className="lifecycle-flag blocked">Blocked</span>}
    </div>}
  </div>;
}

export function LifecycleActions({device,session,change,busy}){
  if(session.role==='viewer')return <span className="muted">—</span>;
  return <div className="lifecycle-actions">
    <button type="button" className="secondary-action" disabled={busy} onClick={()=>change(device,'archive',!device.archived)}>{device.archived?'Restore':'Archive'}</button>
    {session.role==='master'&&<button type="button" className={device.registration_blocked?'secondary-action':'danger-action'} disabled={busy} onClick={()=>change(device,'block',!device.registration_blocked)}>{device.registration_blocked?'Unblock':'Block'}</button>}
  </div>;
}
