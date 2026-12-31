"""Where things live. HERO_WORK holds downloads and half-made files; nothing in it is committed."""
import os
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = os.path.dirname(os.path.dirname(HERE))
WORK = os.environ.get('HERO_WORK', os.path.join(REPO, 'artifacts', 'hero-maker'))
PACKS = os.path.join(WORK, 'packs')
TEX = os.path.join(WORK, 'tex')
RIG = os.path.join(WORK, 'skeleton.json')
OUT = os.path.join(WORK, 'out')
MODELS = os.path.join(REPO, 'public', 'assets', 'models')
BASE = os.path.join(REPO, 'public', 'assets', 'third_party', 'quaternius', 'UniversalBaseCharacter.glb')
for d in (WORK, PACKS, TEX, OUT): os.makedirs(d, exist_ok=True)
