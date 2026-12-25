import { describe, expect, it } from 'vitest';
import {
  areAnswersEquivalent,
  normalizeAnswer,
  normalizeTypography,
  tokenizeWords,
} from '../src/core/evaluator/normalizer';

describe('normalizer', () => {
  it('converts typographic apostrophes and special spaces to ASCII', () => {
    expect(normalizeTypography('I’ve\u00A0seen\u00A0‘that’')).toBe("I've seen 'that'");
  });

  it('normalizes case, punctuation, and redundant whitespace', () => {
    expect(normalizeAnswer('  Hello,   WORLD!!!  ')).toBe('hello world');
    expect(normalizeAnswer('Does she work?')).toBe('does she work');
  });

  it('expands common negative and pronoun contractions', () => {
    expect(normalizeAnswer("Don't")).toBe('do not');
    expect(normalizeAnswer("doesn’t")).toBe('does not');
    expect(normalizeAnswer("didn't")).toBe('did not');
    expect(normalizeAnswer("haven't")).toBe('have not');
    expect(normalizeAnswer("hasn't")).toBe('has not');
    expect(normalizeAnswer("won't")).toBe('will not');
    expect(normalizeAnswer("can't")).toBe('can not');
    expect(normalizeAnswer("cannot")).toBe('can not');
    expect(normalizeAnswer("I'm")).toBe('i am');
    expect(normalizeAnswer("I've")).toBe('i have');
    expect(normalizeAnswer("he's")).toBe('he is');
  });

  it('treats contracted and expanded forms as equivalent', () => {
    expect(areAnswersEquivalent("I’ve already written this email", 'I have already written this email.')).toBe(true);
    expect(areAnswersEquivalent("He doesn't buy coffee every day!", 'he does not buy coffee every day')).toBe(true);
    expect(areAnswersEquivalent("They didn’t go", 'they did not go')).toBe(true);
    expect(areAnswersEquivalent("She won't come", 'she will not come')).toBe(true);
    expect(areAnswersEquivalent("We can't wait", 'we cannot wait')).toBe(true);
    expect(areAnswersEquivalent("We can't wait", 'we can not wait')).toBe(true);
  });

  it("handles ambiguous 's contractions for both is and has", () => {
    expect(areAnswersEquivalent("He's working now.", 'He is working now')).toBe(true);
    expect(areAnswersEquivalent("He's written an email.", 'He has written an email')).toBe(true);
    expect(areAnswersEquivalent("It's raining", 'It is raining')).toBe(true);
  });

  it('tokenizes normalized answers into words', () => {
    expect(tokenizeWords("I've  just bought  it!")).toEqual(['i', 'have', 'just', 'bought', 'it']);
    expect(tokenizeWords('   ')).toEqual([]);
  });
});
