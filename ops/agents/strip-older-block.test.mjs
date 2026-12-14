import test from 'node:test';
import assert from 'node:assert/strict';
import { strip } from './strip-older-block.mjs';

const tag = ['TROLLZ1004', 'SPINE'].join('-');
const key = tag.toLowerCase().replace('-', '_');
const fixtures = {
  md: ['a\r\n\r\n', '<!-- ' + tag + ':START -->\r\nold\r\n<!-- ' + tag + ':END -->\r\n', '\r\nb', 'a\r\n\r\nb'],
  toml: ['a=1\n', '# --- ' + tag + ':START ---\nx\n# --- ' + tag + ':END ---\n', '', 'a=1\n'],
  yaml: ['a: 1\r\n', '# --- ' + tag + ':START ---\r\nx\r\n# --- ' + tag + ':END ---\r\n', 'b: 2\n', 'a: 1\r\nb: 2\n'],
  json: ['{\r\n\t"house_rules": "x"', ',\r\n\t"_' + key + '_start":1,"' + key + '":{"n":[1,2]},"_' + key + '_end":2', ',\r\n\t"b":1.00\r\n}\r\n', '{\r\n\t"house_rules": "x",\r\n\t"b":1.00\r\n}\r\n'],
};
for (const [ext, [before, block, after, expected]] of Object.entries(fixtures)) {
  test(ext + ' preserves surrounding bytes', () => {
    assert.equal(strip(ext, before + block + after), expected);
    assert.equal(strip(ext, expected), expected);
  });
}
