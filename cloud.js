export async function api(path, options = {}) {
  const {body, headers, ...rest} = options;
  const response = await fetch('/api/' + path,{
    cache:'no-store',credentials:'same-origin',...rest,
    headers:{...(body !== undefined && !(body instanceof Blob) ? {'Content-Type':'application/json'} : {}),...headers},
    body:body instanceof Blob || body === undefined ? body : JSON.stringify(body)
  });
  const data = await response.json().catch(()=>null);
  if (!response.ok || !data) {
    const error = new Error(data?.error || 'Studybound could not reach its service.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export function readLocal(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); }
  catch { return null; }
}
export function writeLocal(key,value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key,JSON.stringify(value));
    return true;
  } catch { return false; }
}

export function createSync(onStatus) {
  let revision = 0;
  let key = '';
  let pending = null;
  let active = false;
  let conflict = false;
  let lastError = false;
  const status = () => conflict ? 'conflict' : active ? 'saving' : lastError ? 'offline' : key ? 'synced' : 'local';
  async function flush() {
    if (!key || active || conflict || !pending) return;
    active = true;
    onStatus();
    try {
      while (pending) {
        const snapshot = pending;
        const result = await api('workspace',{method:'PUT',body:{state:snapshot,revision}});
        revision = result.revision;
        if (pending === snapshot) pending = null;
        writeLocal(key,pending ? {revision,state:pending} : null);
      }
      lastError = false;
    } catch (error) {
      conflict = error.status === 409;
      lastError = !conflict;
    } finally {
      active = false;
      onStatus();
    }
  }
  return {
    status,
    async start(session) {
      const remote = await api('workspace');
      key = 'studybound-pending-' + session.workspace;
      return this.adopt(remote);
    },
    adopt(remote) {
      const queued = readLocal(key);
      revision = remote.revision;
      pending = queued?.state || null;
      conflict = Boolean(pending && queued.revision !== revision);
      lastError = false;
      onStatus();
      if (!conflict && pending) void flush();
      return pending || remote.state;
    },
    save(data) {
      if (!key) return false;
      pending = structuredClone(data);
      const previous = readLocal(key);
      const saved = writeLocal(key,{revision:conflict ? previous?.revision ?? -1 : revision,state:pending});
      void flush();
      return saved;
    },
    async load() {
      if (active) return null;
      const remote = await api('workspace');
      writeLocal(key,null);
      return this.adopt(remote);
    },
    retry() {
      if (conflict) return;
      void flush();
    },
    reset() {
      if (key) writeLocal(key,null);
      revision = 0;
      pending = null;
      conflict = false;
      lastError = false;
      onStatus();
    }
  };
}

export function downloadJSON(filename,value) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
