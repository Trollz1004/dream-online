import subprocess, sys, tempfile, os, pathlib, unittest
SCRIPT = pathlib.Path(__file__).with_name('install-studio-converter.py')
class InstallerPlanTest(unittest.TestCase):
    def test_dry_run_is_read_only_and_gated(self):
        with tempfile.TemporaryDirectory() as home:
            env = dict(os.environ, USERPROFILE=home, LOCALAPPDATA=home)
            default = subprocess.run([sys.executable, '-B', str(SCRIPT)], env=env, capture_output=True, text=True, check=True).stdout
            self.assertIn('TripoSR', default)
            self.assertNotIn('TripoSG.git', default)
            self.assertEqual(list(pathlib.Path(home).iterdir()), [])
            experimental = subprocess.run([sys.executable, '-B', str(SCRIPT), '--experimental-triposg'], env=env, capture_output=True, text=True, check=True).stdout
            self.assertIn('TripoSG.git', experimental)
            self.assertIn('NEVER-SHIP', experimental)
            self.assertEqual(list(pathlib.Path(home).iterdir()), [])
if __name__ == '__main__': unittest.main()
