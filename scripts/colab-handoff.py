"""Offline check of the packaged download cell with previous Studio media, no live Google session."""
import ast
import json
from pathlib import Path
from runpy import run_path
import shutil
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

root = Path(__file__).resolve().parents[1]
helper = run_path(str(root / 'runtime/tests/colab_test.py'))
notebook = json.loads((root / 'apps/web/dist/notebooks/Studio-Colab.ipynb').read_text())
steps = [''.join(cell['source']) for cell in notebook['cells'] if cell['cell_type'] == 'code']
if steps != helper['steps']:
    raise RuntimeError('Build Studio with the current notebook before checking its export.')
scope = helper['selection'](16384)
definitions = (ast.ClassDef, ast.FunctionDef, ast.Import, ast.ImportFrom)
body = [node for node in ast.parse(steps[1]).body if isinstance(node, definitions)]
exec(compile(ast.Module(body=body, type_ignores=[]), 'notebook', 'exec'), scope)

def export(kind, source, target):
    task = next(t for t in scope['tasks'].values() if t['kind'] == kind)
    with TemporaryDirectory() as folder:
        work = Path(folder)
        output = work / 'output'
        output.mkdir()
        render = scope['Render'](work, task)
        # Supply a previously recorded result at the ComfyUI boundary. No GPU work is requested.
        def local(path, data=None):
            if path == '/prompt':
                graph = data['prompt']
                if not any(node['inputs'].get('filename_prefix') == render.prefix for node in graph.values()):
                    raise AssertionError('The output prefix does not match the render job.')
                shutil.copyfile(source, output / (render.prefix + '_00001' + source.suffix))
                return {'prompt_id': 'recorded'}
            if path == '/history/recorded':
                return {'recorded': {'status': {'status_str': 'success'}}}
            raise AssertionError('Unexpected notebook request')
        files = SimpleNamespace(download=lambda path: shutil.copyfile(path, target))
        modules = {
            'google.colab': SimpleNamespace(files=files),
            'IPython.display': SimpleNamespace(display=lambda x: None, Image=lambda filename: filename,
                                                Video=lambda path, embed: path),
        }
        scope.update(comfy=local, render=render, task=task, process=SimpleNamespace(poll=lambda: None))
        with patch.dict(sys.modules, modules):
            exec(steps[2], scope)
        if target.read_bytes() != source.read_bytes() or render.job is not None:
            raise AssertionError('The download step did not finish cleanly.')

if __name__ == '__main__':
    target = Path(sys.argv[1])
    target.mkdir(parents=True, exist_ok=True)
    export('image', root / 'docs/local-runs/workflow.png', target / 'picture.png')
    export('video', root / 'docs/local-runs/postcard.mp4', target / 'film.mp4')
