"""Build the Chrome Web Store ZIP locally. No network or submission step."""
import hashlib
import json
import re
from html import escape
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

from package import APP, DIST, ROOT, sources


def policy():
    """Use the same disclosures as the public policy, without unpacked-only features."""
    text = (ROOT / "docs/PRIVACY.md").read_text(encoding="utf-8")
    html = ['<!doctype html><html lang="en"><meta charset="utf-8">',
            '<meta name="viewport" content="width=device-width, initial-scale=1">',
            '<title>FeedSieve · Privacy / 隐私政策</title>',
            '<style>body{font:16px/1.6 system-ui;max-width:52rem;margin:auto;padding:2rem;'
            'overflow-wrap:anywhere;color-scheme:light dark}h2{border-bottom:1px solid}</style>',
            '<nav><a href="#en">English</a> · <a href="#zh-CN">简体中文</a></nav>']
    lang = 'en'
    for line in text.splitlines():
        if not line or line.startswith(('[English overview]', '**Auto check-in', '**自动签到', '| ---')):
            continue
        anchor = ''
        tag = 'p'
        if line.startswith('#'):
            hashes, line = line.split(' ', 1)
            tag = 'h' + str(len(hashes))
            if tag == 'h2':
                lang = 'zh-CN' if line == '中文' else 'en'
                anchor = f' id="{lang}"'
        elif line.startswith('|'):
            line = ' · '.join(part.strip() for part in line.strip('|').split('|'))
        line = escape(line).replace('**', '').replace(chr(96), '')
        line = re.sub(r'\[([^\]]+)\]\(\.\./[^)]+\)', r'\1', line)
        line = re.sub(r'\[([^\]]+)\]\((https://[^)]+)\)',
                      r'<a href="\2" rel="noreferrer">\1</a>', line)
        html.append(f'<{tag} lang="{lang}"{anchor}>{line}</{tag}>')
    html.append('</html>')
    return '\n'.join(html).encode()


# Only the GitHub build includes the daily reward feature. Remove its code,
# not just its switch. Require a review if any of these integration points move.
omit_lines = {
    'semantic-worker.js': ('v2ex-daily.js', 1),
    'v2ex-tools.js': ('v2Daily|v2exCheckIn', 2),
    'options.js': ('v2exCheckIn', 1),
    'i18n.js': ('签到', 3),
    'ui-en.js': ('签到', 2),
}
substitutions = {
    'engine.js': (',v2exCheckIn:false', ''),
    'ad-rules.js': ('autoDefault:true', 'autoDefault:false'),
    'options.html': ('https://github.com/NeiLianSheng/FeedSieve/blob/main/docs/PRIVACY.md',
                     'privacy.html'),
}


def prepare(name, data):
    if name == 'manifest.json':
        manifest = json.loads(data)
        manifest['content_scripts'][0]['js'].remove('v2ex-daily.js')
        return (json.dumps(manifest, indent=2) + '\n').encode()
    if name == 'THIRD_PARTY_NOTICES.md':
        return data.replace(b'extension/', b'')
    if name in omit_lines:
        pattern, count = omit_lines[name]
        lines = data.decode().splitlines(keepends=True)
        kept = [line for line in lines if not re.search(pattern, line)]
        if len(lines) - len(kept) != count:
            raise ValueError(f'Review store exclusions in {name}')
        return ''.join(kept).encode()
    if name in substitutions:
        old, new = substitutions[name]
        if data.count(old.encode()) != 1:
            raise ValueError(f'Review store settings in {name}')
        return data.replace(old.encode(), new.encode())
    return data


def build():
    version, files = sources()
    folder = DIST / f'chrome-store-{version}'
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f'FeedSieve-{version}-store.zip'
    pending = target.with_suffix('.tmp')
    with ZipFile(pending, 'w') as archive:
        def add(name, data):
            if name.endswith(('.js', '.mjs', '.json', '.html')) and any(
                    token in data for token in (b'v2ex-daily', b'v2exCheckIn', b'v2Daily', b'/mission/daily')):
                raise ValueError(f'Unexpected check-in reference in {name}')
            info = ZipInfo(name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data, compress_type=ZIP_DEFLATED)

        for path in files:
            if path.is_relative_to(APP):
                name = path.relative_to(APP).as_posix()
                if name == 'v2ex-daily.js':
                    continue
            elif path.name in ('LICENSE', 'THIRD_PARTY_NOTICES.md'):
                name = path.name
            else:
                continue
            add(name, prepare(name, path.read_bytes()))
        add('privacy.html', policy())
    with ZipFile(pending) as archive:
        names = set(archive.namelist())
        if archive.testzip() or len(names) != len(archive.namelist()) or not (
                set(omit_lines) | set(substitutions) | {'manifest.json', 'privacy.html'}) <= names:
            raise ValueError('Invalid store ZIP')
    digest = hashlib.sha256(pending.read_bytes()).hexdigest()
    pending.replace(target)
    target.with_suffix('.zip.sha256').write_bytes(f'{digest}  {target.name}\n'.encode())
    print(target, digest)


if __name__ == '__main__':
    build()
