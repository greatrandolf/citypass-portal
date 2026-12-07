import { ACTIVATION_TOKEN_FORMAT, buildActivationUrl, parseActivationFragment } from '@/utils/activation-link';

const TOKEN = 'Ab3_-'.padEnd(43, 'x');

describe('activation links', () => {
  it('builds <origin>/activate#token=<token>', () => {
    expect(buildActivationUrl('https://portal.example.test', TOKEN)).toBe(`https://portal.example.test/activate#token=${TOKEN}`);
    expect(buildActivationUrl('http://localhost:8091/', TOKEN)).toBe(`http://localhost:8091/activate#token=${TOKEN}`);
    expect(TOKEN).toMatch(ACTIVATION_TOKEN_FORMAT);
  });

  it('parses the fragment and rejects anything else', () => {
    expect(parseActivationFragment(`#token=${TOKEN}`)).toBe(TOKEN);
    expect(parseActivationFragment(`token=${TOKEN}`)).toBe(TOKEN);
    expect(parseActivationFragment(`#token=${TOKEN.slice(1)}`)).toBeNull();
    expect(parseActivationFragment(`#token=${TOKEN}x`)).toBeNull();
    expect(parseActivationFragment('#other=1')).toBeNull();
    expect(parseActivationFragment('')).toBeNull();
    expect(parseActivationFragment(null)).toBeNull();
  });
});
