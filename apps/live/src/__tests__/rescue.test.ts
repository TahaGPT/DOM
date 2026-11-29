import assert from 'node:assert/strict';
import test from 'node:test';
import { buildContactButtons, getRescueCopy, sanitizeMedicalNote } from '../rescue.ts';

test('getRescueCopy formats EN and UR bystander strings including 1122', () => {
  const en = getRescueCopy('en', 'Ali');
  assert.equal(en.heading, 'This rider may need help');
  assert.equal(en.contactsHeading, "Ali's emergency contacts");
  assert.match(en.emergencyLine, /1122/);
  assert.equal(en.revokedMessage, 'This tag is no longer active. If someone needs help, call 1122.');

  const ur = getRescueCopy('ur', 'Ali');
  assert.match(ur.contactsHeading, /Ali/);
  assert.match(ur.revokedMessage, /1122/);
});

test('buildContactButtons hides raw phone number from label and keeps tel: href', () => {
  const buttons = buildContactButtons(
    [{ id: 'c1', name: 'Ammi', phone_e164: '+923001111111' }],
    'en',
  );
  assert.equal(buttons.length, 1);
  assert.equal(buttons[0].label, 'Call Ammi');
  assert.equal(buttons[0].href, 'tel:+923001111111');
  assert.ok(!buttons[0].label.includes('300'));
});

test('sanitizeMedicalNote trims and caps at 200 chars', () => {
  assert.equal(sanitizeMedicalNote('   '), null);
  assert.equal(sanitizeMedicalNote('O+ blood'), 'O+ blood');
  assert.equal(sanitizeMedicalNote('a'.repeat(250))?.length, 200);
});

