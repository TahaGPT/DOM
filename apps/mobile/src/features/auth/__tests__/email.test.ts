import { cleanCode, cleanEmail, codeComplete, emailProblem, passwordProblem } from '../email';

it('checks the email before sending', () => {
  expect(cleanEmail('  Ali@Example.COM ')).toBe('ali@example.com');
  expect(emailProblem(' ')).toBe('empty');
  expect(emailProblem('ali@example')).toBe('invalid');
  expect(emailProblem('a li@example.com')).toBe('invalid');
  expect(emailProblem('ali@example.com')).toBeNull();
});

it('needs 8 characters and refuses what the server would silently cut off', () => {
  expect(passwordProblem('')).toBe('empty');
  expect(passwordProblem('1234567')).toBe('short');
  expect(passwordProblem('12345678')).toBeNull();
  expect(passwordProblem('x'.repeat(73))).toBe('long');
  expect(passwordProblem('ب'.repeat(40))).toBe('long'); // 80 bytes
});

it('accepts codes pasted with spaces, 6 to 10 digits', () => {
  expect(cleanCode('12 34 56')).toBe('123456');
  expect(codeComplete('12345')).toBe(false);
  expect(codeComplete('12345678')).toBe(true);
});
