"""NusaIT: local recovery drills and verified file snapshots (Python 3.11+)."""
import argparse
import hashlib
import http.client
import json
import shutil
import stat
import tempfile
from contextlib import contextmanager
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from threading import Thread

ROOT = Path(__file__).resolve().parent


def manifest(folder):
    if not folder.is_dir():
        raise ValueError('Expected a directory')
    entries = {}
    for item in sorted(folder.rglob('*')):
        info = item.lstat()
        if item.is_symlink() or getattr(info, 'st_file_attributes', 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
            raise ValueError('Links and junctions are not supported')
        relative = item.relative_to(folder).as_posix()
        if item.is_dir():
            entries[relative + '/'] = None
        elif item.is_file():
            with item.open('rb') as stream:
                entries[relative] = hashlib.file_digest(stream, 'sha256').hexdigest()
        else:
            raise ValueError('Only regular files and directories are supported')
    if not any(entries.values()):
        raise ValueError('No files to copy')
    return entries


def copy_verified(source, destination, restore=False):
    if source.is_symlink() or destination.is_symlink():
        raise ValueError('Source and destination must not be links')
    source, destination = source.resolve(), destination.resolve()
    if destination == source or source in destination.parents:
        raise ValueError('Destination must be outside the source tree')
    data = source / 'data' if restore else source
    if restore and (data.is_symlink() or data.resolve() != data):
        raise ValueError('Invalid snapshot folder')
    hashes = manifest(data)
    if restore and hashes != json.loads((source / 'manifest.json').read_text(encoding='utf-8')):
        raise ValueError('Snapshot integrity check failed')
    destination.mkdir(parents=True, exist_ok=False)
    target = destination if restore else destination / 'data'
    shutil.copytree(data, target, dirs_exist_ok=True)
    if manifest(target) != hashes:
        raise ValueError('Copy verification failed; discard the incomplete destination')
    if not restore:
        (destination / 'manifest.json').write_text(json.dumps(hashes, indent=2), encoding='utf-8')
    return sum(value is not None for value in hashes.values())


class Portal(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path != '/':
            self.send_error(404)
            return
        page = (ROOT / 'index.html').read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(page)))
        self.end_headers()
        self.wfile.write(page)

    def log_message(self, *args):
        pass


@contextmanager
def running(port=0):
    with HTTPServer(('127.0.0.1', port), Portal) as server:
        thread = Thread(target=server.serve_forever, args=(0.05,), daemon=True)
        thread.start()
        try:
            yield server.server_port
        finally:
            server.shutdown()
            thread.join()


def check(port):
    client = http.client.HTTPConnection('127.0.0.1', port, timeout=4)
    try:
        client.request('GET', '/')
        response = client.getresponse()
        if response.status != 200 or b'<title>NusaIT' not in response.read():
            raise ValueError('Unexpected portal response')
        return response.status
    finally:
        client.close()


def drill():
    with running() as port:
        before = check(port)
    try:
        check(port)
    except ConnectionRefusedError:
        outage = 'refused'
    else:
        raise ValueError('Expected a connection refusal')
    with running(port):
        after = check(port)
    with tempfile.TemporaryDirectory() as tmp:
        source, backup, restored = (Path(tmp) / name for name in ('files', 'snapshot', 'restored'))
        source.mkdir()
        inventory = source / 'assets.csv'
        original = b'asset,department\nPC-052,Sales\n'
        inventory.write_bytes(original)
        copy_verified(source, backup)
        inventory.unlink()
        copy_verified(backup, restored, restore=True)
        if (restored / inventory.name).read_bytes() != original:
            raise ValueError('Restored data mismatch')
    return {'schema': 'nusait.local.v1', 'utc': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
            'results': [before, outage, after, True]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='action', required=True)
    commands.add_parser('drill')
    for action in ('backup', 'restore'):
        sub = commands.add_parser(action)
        sub.add_argument('source', type=Path)
        sub.add_argument('destination', type=Path)
    args = parser.parse_args()
    try:
        if args.action == 'drill':
            result = drill()
            path = ROOT / 'results' / 'evidence.json'
            path.parent.mkdir(exist_ok=True)
            with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent, delete=False) as temp:
                json.dump(result, temp, indent=2)
            Path(temp.name).replace(path)
            print('HTTP 200 / refused / 200; restore verified:', path)
        else:
            count = copy_verified(args.source, args.destination, args.action == 'restore')
            print(f'{count} files verified in {args.destination}')
    except (OSError, ValueError, http.client.HTTPException, shutil.Error) as error:
        parser.exit(1, f'Failed: {error}\n')


if __name__ == '__main__':
    main()
