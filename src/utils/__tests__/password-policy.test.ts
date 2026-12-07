import { PASSWORD_MESSAGES, validatePassword } from '@/utils/password-policy';

describe('validatePassword (mirrors the backend)', () => {
  it('accepts 10–128 characters with a letter and a digit', () => {
    expect(validatePassword('harbor-lamp-42', 'qa@example.test')).toBeNull();
  });

  it('reports the first broken rule', () => {
    expect(validatePassword('short1', 'qa@example.test')).toBe(PASSWORD_MESSAGES.length);
    expect(validatePassword(`a1${'x'.repeat(127)}`, 'qa@example.test')).toBe(PASSWORD_MESSAGES.length);
    expect(validatePassword('onlyletters', 'qa@example.test')).toBe(PASSWORD_MESSAGES.mix);
    expect(validatePassword('1234567890', 'qa@example.test')).toBe(PASSWORD_MESSAGES.mix);
    expect(validatePassword('Inspector42@example.TEST', 'inspector42@example.test')).toBe(PASSWORD_MESSAGES.email);
    expect(validatePassword('INSPECTOR42', 'inspector42@example.test')).toBe(PASSWORD_MESSAGES.email);
  });
});
