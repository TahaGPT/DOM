import { ariaFromState } from '../PressableX';

describe('ariaFromState (web): the state goes out as the attribute that is VALID for the role', () => {
  it('radios and switches use aria-checked, never aria-selected', () => {
    expect(ariaFromState({ selected: true, checked: true }, 'radio', true)).toEqual({ 'aria-checked': true });
    expect(ariaFromState({ checked: false }, 'switch', true)).toEqual({ 'aria-checked': false });
    expect(ariaFromState({ selected: true }, 'radio', true)).toEqual({ 'aria-checked': true });
  });
  it('tabs use aria-selected', () => expect(ariaFromState({ selected: false }, 'tab', true)).toEqual({ 'aria-selected': false }));
  it('a toggle-style button (a chip) uses aria-pressed, not aria-selected', () => {
    expect(ariaFromState({ selected: true }, 'button', true)).toEqual({ 'aria-pressed': true });
    expect(ariaFromState({ disabled: false, busy: false }, 'button', true)).toEqual({ 'aria-disabled': false, 'aria-busy': false });
  });
  it('a role with no state attribute gets none (a wrong attribute is a violation of its own)', () => {
    expect(ariaFromState({ selected: true }, undefined, true)).toEqual({});
    expect(ariaFromState({ selected: true }, 'link', true)).toEqual({});
    expect(ariaFromState({ expanded: true }, 'button', true)).toEqual({ 'aria-expanded': true });
  });
  it('on a phone nothing is added: accessibilityState is used as before', () => {
    expect(ariaFromState({ selected: true, checked: true, disabled: true }, 'radio', false)).toEqual({});
  });
  it('no state, no attributes', () => expect(ariaFromState(undefined, 'radio', true)).toEqual({}));
});
