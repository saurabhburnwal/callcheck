import { describe, expect, it } from 'vitest';
import { FAMILY_STORAGE_KEY, callLink, loadFamilyContact, normalizeIndianMobile, whatsAppLink } from '../src/lib/family';
import { speechErrorMessage } from '../src/hooks/useSpeechRecognition';

describe('normalizeIndianMobile', () => {
  it.each([
    ['9876543210', '9876543210'],
    ['98765 43210', '9876543210'],
    ['+91-98765-43210', '9876543210'],
    ['919876543210', '9876543210'],
    ['09876543210', '9876543210'],
  ])('accepts %s', (input, expected) => {
    expect(normalizeIndianMobile(input)).toBe(expected);
  });

  it.each(['', '12345', '1234567890', '98765432101', 'call me'])('rejects %s', (input) => {
    expect(normalizeIndianMobile(input)).toBeNull();
  });
});

describe('family links', () => {
  const contact = { name: 'Rahul', phone: '9876543210' };

  it('calls the number with the India country code', () => {
    expect(callLink(contact)).toBe('tel:+919876543210');
  });

  it('opens WhatsApp to the saved person, or to the contact picker when none is saved', () => {
    expect(whatsAppLink(contact, 'Call me now')).toBe('https://wa.me/919876543210?text=Call%20me%20now');
    expect(whatsAppLink(null, 'Call me now')).toBe('https://wa.me/?text=Call%20me%20now');
  });
});

describe('loadFamilyContact', () => {
  const storage = (value: string | null) => ({ getItem: (key: string) => (key === FAMILY_STORAGE_KEY ? value : null) });

  it('reads a saved contact', () => {
    expect(loadFamilyContact(storage(JSON.stringify({ name: ' Rahul ', phone: '98765 43210' })))).toEqual({
      name: 'Rahul',
      phone: '9876543210',
    });
  });

  it('ignores missing, damaged or invalid data', () => {
    expect(loadFamilyContact(storage(null))).toBeNull();
    expect(loadFamilyContact(storage('{not json'))).toBeNull();
    expect(loadFamilyContact(storage(JSON.stringify({ phone: '123' })))).toBeNull();
  });

  it('survives blocked storage', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadFamilyContact(blocked)).toBeNull();
  });
});

describe('speechErrorMessage', () => {
  it('explains a blocked microphone', () => {
    expect(speechErrorMessage('not-allowed')).toMatch(/microphone is blocked/i);
  });

  it('says nothing when the user stopped it', () => {
    expect(speechErrorMessage('aborted')).toBeNull();
  });

  it('always gives a fallback message', () => {
    expect(speechErrorMessage('something-new')).toMatch(/type instead/i);
  });
});
