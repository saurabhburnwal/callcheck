import { describe, expect, it } from 'vitest';
import { sharedTextFromSearch } from '@/lib/share';

const q = (params: Record<string, string>) => `?${new URLSearchParams(params)}`;

describe('sharedTextFromSearch', () => {
  it('reads text shared from WhatsApp or SMS', () => {
    expect(sharedTextFromSearch(q({ text: 'You are under digital arrest. Pay now.' }), 4000)).toBe('You are under digital arrest. Pay now.');
  });

  it('joins title, text and url in order', () => {
    expect(sharedTextFromSearch(q({ title: 'CBI Notice', text: 'Pay fine today', url: 'https://fake.example' }), 4000)).toBe(
      'CBI Notice\nPay fine today\nhttps://fake.example',
    );
  });

  it('does not repeat a link that is already inside the text', () => {
    const text = 'Your parcel is held, verify at https://fake.example';
    expect(sharedTextFromSearch(q({ text, url: 'https://fake.example' }), 4000)).toBe(text);
  });

  it('drops a short title contained in the text', () => {
    expect(sharedTextFromSearch(q({ title: 'Police', text: 'Police says you are under arrest' }), 4000)).toBe('Police says you are under arrest');
  });

  it('ignores empty and whitespace-only params, and other params', () => {
    expect(sharedTextFromSearch(q({ title: '  ', text: '', source: 'app' }), 4000)).toBe('');
    expect(sharedTextFromSearch('', 4000)).toBe('');
  });

  it('limits the length', () => {
    expect(sharedTextFromSearch(q({ text: 'a'.repeat(5000) }), 4000)).toHaveLength(4000);
  });
});
