"""Exercise MGU Store's partial download, on-unit Python build and archive copy without a BMW SDK."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]


class StoreBuild(unittest.TestCase):
    def test_redline(self):
        apps = json.loads((ROOT / 'mgu-repo.json').read_text(encoding='utf-8'))['apps']
        build = apps['build']
        folder = apps['path'].replace('*', 'redline')
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / 'repo'
            out = Path(tmp) / 'out'
            out.mkdir()
            # Use the same sparse inputs as a public repository install. Never copy a local SDK.
            for name in {folder, build['python'], *build['shared']} - {build['sdk']}:
                src, dest = ROOT / name, repo / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                if src.is_dir():
                    shutil.copytree(src, dest, ignore=shutil.ignore_patterns('__pycache__', 'node_modules'))
                else:
                    shutil.copyfile(src, dest)
            sdk = repo / build['sdk']
            sdk.mkdir()
            stub = b"throw new Error('mock SDK must not execute');\n"
            (sdk / 'index.js').write_bytes(stub)
            (sdk / 'package.json').write_text('{"name":"oap-sdk","version":"0.0.0"}', encoding='utf-8')

            app = repo / folder
            spec = json.loads((app / apps['manifest']).read_text(encoding='utf-8'))
            values = dict(id=spec['id'], version=spec['version'], dir=folder)
            command = [sys.executable, build['python'], *(a.format(**values) for a in build['args'])]
            # No npm, bundler or other host tools in the build environment.
            env = dict(MGU_OUT=str(out), HOME=tmp, TMPDIR=tmp, PATH=tmp)
            if 'SystemRoot' in os.environ:
                env['SystemRoot'] = os.environ['SystemRoot']
            subprocess.run(command, cwd=repo, env=env, check=True)
            shutil.copyfile(repo / build['output'].format(**values), out / '{id}@{version}.tgz'.format(**values))

            bundle = app / 'prebuilt/app.js'
            stage = repo / 'dist/redline'
            with tarfile.open(next(out.glob('*.tgz')), 'r:gz') as archive:
                package = json.load(archive.extractfile('package/package.json'))
                self.assertEqual(package['name'], spec['id'])
                self.assertEqual(package['version'], spec['version'])
                self.assertEqual(package['main'], 'javascript/app.js')
                js = archive.extractfile('package/javascript/app.js').read()
                self.assertEqual(js, (stage / 'source/javascript/app.js').read_bytes())
                # The packager adds translation credits before the compiled code.
                self.assertTrue(js.endswith(bundle.read_bytes().split(b'\n', 1)[1]))
                self.assertEqual(archive.extractfile('package/node_modules/oap-sdk/index.js').read(), stub)
                for hmi in ('ID7', 'ID8'):
                    self.assertIn(f'package/rhmiData/uiDescriptions/{hmi}/uiDescription.json', archive.getnames())
                self.assertFalse(any(n.endswith(('.ts', '/src.pack', '/prebuilt.pack')) for n in archive.getnames()))
            subprocess.run(['node', ROOT / 'kit/tools/test_redline_bundle.js', stage], check=True)

            with (app / 'src/main.ts').open('ab') as entry:
                entry.write(b'\n// changed after publishing\n')
            for message in ('outdated Store bundle', 'missing prebuilt/app.js'):
                result = subprocess.run(command, cwd=repo, env=env, capture_output=True, text=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(message, result.stderr)
                if bundle.exists():
                    bundle.unlink()


if __name__ == '__main__':
    unittest.main()
