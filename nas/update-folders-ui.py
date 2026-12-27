#!/usr/bin/env python3
"""Static files only; checks known fingerprints and preserves owner/mode, no restart."""
import hashlib,json,os,re,stat,sys,tempfile,urllib.request
from pathlib import Path
DATA=Path('/volume1/songchord-data')
APP=DATA/'app'
FILES=('index.html','songchord-nas.js','sw.js')
def digest(data):return hashlib.sha256(data).hexdigest()
def download(base,name,limit):
    with urllib.request.urlopen(base+name,timeout=30) as r: data=r.read(limit+1)
    if len(data)>limit: raise RuntimeError('Download zu gross: '+name)
    return data
def write(path,data,info):
    fd,tmp=tempfile.mkstemp(prefix='.songchord-ui-',dir=str(path.parent))
    try:
        with os.fdopen(fd,'wb') as f:
            f.write(data);f.flush();os.fsync(f.fileno())
            st=os.fstat(f.fileno())
            if (st.st_uid,st.st_gid)!=(info.st_uid,info.st_gid):os.fchown(f.fileno(),info.st_uid,info.st_gid)
            os.fchmod(f.fileno(),stat.S_IMODE(info.st_mode))
        os.replace(tmp,str(path))
    finally:
        if os.path.exists(tmp):os.unlink(tmp)
def main():
    os.umask(0o077)
    if len(sys.argv)!=2 or not re.fullmatch('[a-f0-9]{40}',sys.argv[1]):raise RuntimeError('Gepinnter Commit erforderlich')
    if DATA.stat().st_mode & 0o077:raise RuntimeError('Privater NAS-Ordner nicht ausreichend geschuetzt')
    base='https://raw.githubusercontent.com/stefkowski-cpu/songchord/'+sys.argv[1]+'/'
    manifest=json.loads(download(base,'nas/deploy-manifest.json',65536))
    server=APP/'nas/server.py'
    if server.is_symlink() or digest(server.read_bytes())!=manifest['nas/server.py']['sha256']:raise RuntimeError('Unbekannter Backend-Stand. Keine Datei geaendert.')
    previous={};staged={};infos={}
    for name in FILES:
        path=APP/name
        if path.is_symlink() or not path.is_file():raise RuntimeError('Unerwarteter Dateipfad: '+name)
        previous[name]=path.read_bytes();infos[name]=path.stat()
        if digest(previous[name]) not in manifest[name]['previous']+[manifest[name]['sha256']]:raise RuntimeError('Unbekannter Stand: '+name+' '+digest(previous[name])+'; keine Datei geaendert.')
        staged[name]=download(base,name,2*1024*1024)
        if digest(staged[name])!=manifest[name]['sha256']:raise RuntimeError('Pruefsumme falsch: '+name)
    if previous==staged: print('UI-Update bereits installiert.');return
    backup=Path(tempfile.mkdtemp(dir=str(DATA),prefix='ui-folders-backup-'))
    for name in FILES:(backup/name).write_bytes(previous[name])
    # Verify nothing changed since the read, before first replacement.
    for name in FILES:
        if (APP/name).read_bytes()!=previous[name]:raise RuntimeError('Dateistand inzwischen geaendert; Abbruch')
    done=[]
    try:
        for name in FILES:
            write(APP/name,staged[name],infos[name]);done.append(name)
            if digest((APP/name).read_bytes())!=manifest[name]['sha256']:raise RuntimeError('Nachpruefung fehlgeschlagen: '+name)
            print('OK:',name,flush=True)
    except Exception:
        for name in done:write(APP/name,previous[name],infos[name])
        raise
    print('Backup:',backup)
    print('OK: Server, Datenbank, Konfiguration unveraendert; kein Neustart')
    print('SONGCHORD V76 – ORDNER UND CREDITS AKTUALISIERT')
if __name__=='__main__':
    try:main()
    except Exception as e:sys.exit('Abbruch: '+str(e))
