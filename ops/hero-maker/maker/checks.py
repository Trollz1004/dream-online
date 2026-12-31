"""Hard stops. Plain Python, so they run without Blender: python checks.py NAME checks one settings file."""
import hashlib, json, os, re, sys

CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Roll', 'Spell_Simple_Shoot', 'Punch_Cross', 'Hit_Chest', 'Death01', 'Dance_Loop', 'Idle_Talking_Loop']
MORE_CLIPS = ['Sword_Idle', 'Sword_Attack']  # a hero who fights with a blade asks for these in "clips"
COLOURS = dict(coat='1d2a3a', leather='14161c', plate='59626c', cloth='1b1f27', suit='23272d', wood='6b4a2c', trim='d0a257', thread='d0a257', skin='f0d6c8', brows='20120d')
KEEP = dict(trim=.40, leather=.48, cloth=.6, coat=.55, seam=.5, eyes=.35, skin=.6, plate=.55, hair=.75)
LOOK = {'skin', 'hair', 'hair_colours', 'eyes', 'colours'}
ADULT_AGE = .5  # MakeHuman's slider: 0.5 is 25 years old
MOST_TRIANGLES = 55000

def adult_settings(body):
    """Every body is an adult's. There is no switch for this, on purpose."""
    age = body.get('macro', {}).get('age')
    if type(age) not in (int, float) or not ADULT_AGE <= age <= 1: sys.exit(f'body age must be between {ADULT_AGE} (25 years) and 1, not {age!r}')
    for name, weight in body.get('targets', {}).items():
        if 'macrodetails' in name or re.search(r'\bage\b|baby|child', name): sys.exit(f'"{name}" would change the age by another way: use "age"')
        if type(weight) not in (int, float) or not 0 <= weight <= 1: sys.exit(f'"{name}" must be between 0 and 1, not {weight!r}')

def adult_measures(height, head_bone):
    """The finished body, in metres: how tall it is and how high the head bone sits."""
    if not 1.6 < height < 2: sys.exit(f'the body is {height:.2f} m tall: an adult hero stands between 1.6 and 2 m')
    heads = height / ((height - head_bone) * 1.45)
    if not 6.5 < heads < 9: sys.exit(f'the body is {heads:.1f} heads tall: an adult hero is between 6.5 and 9')

def settings(name, S):
    if not re.fullmatch(r'[a-z][a-z0-9-]*', name): sys.exit(f'"{name}" is not a hero name: use small letters, numbers and dashes')
    if S.get('file') != f'dream-{name}.glb': sys.exit(f'"file" must be dream-{name}.glb, not {S.get("file")}')
    adult_settings(S.get('body', {}))
    look = S.get('look', {})
    for what, used, known in (('look', look, LOOK), ('colour', look.get('colours', {}), COLOURS), ('keep', S.get('keep', {}), KEEP), ('clip', S.get('clips', []), CLIPS + MORE_CLIPS)):
        wrong = sorted(set(used) - set(known))
        if wrong: sys.exit(f'unknown {what}: {", ".join(wrong)}. Known: {", ".join(sorted(known))}')
    for key, colour in look.get('colours', {}).items():
        if not re.fullmatch(r'[0-9a-fA-F]{6}', str(colour)): sys.exit(f'colour of {key} must be six hex digits, not {colour!r}')

def fingerprint(S):
    """Changes whenever the body in the settings does, so an old body is never dressed by mistake."""
    return hashlib.sha256(json.dumps(S['body'], sort_keys=True).encode()).hexdigest()

if __name__ == '__main__':
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with open(os.path.join(here, 'heroes', sys.argv[1] + '.json')) as f: settings(sys.argv[1], json.load(f))
    print(sys.argv[1], 'settings are fine')
