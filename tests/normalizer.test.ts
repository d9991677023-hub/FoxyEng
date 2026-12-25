import { describe, expect, it } from 'vitest';
import {
  areAnswersEquivalent,
  findMissingApostropheHint,
  normalizeAnswer,
  normalizeTypography,
  tokenizeWords,
} from '../src/core/evaluator/normalizer';

describe('normalizer', () => {
  it('converts typographic apostrophes, quotes, and special spaces to ASCII', () => {
    expect(normalizeTypography('I’ve\u00A0seen\u00A0‘that’')).toBe("I've seen 'that'");
    expect(normalizeTypography('didn\u2018t didn\u2019t didn\u201At didn\u201Bt')).toBe(
      "didn't didn't didn't didn't"
    );
    expect(normalizeTypography('didn\u2032t didn\u02BCt didn\u0060t didn\u00B4t')).toBe(
      "didn't didn't didn't didn't"
    );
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

  it('expands safe apostrophe-free contractions for mobile typing', () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ['dont', 'do not'],
      ['doesnt', 'does not'],
      ['didnt', 'did not'],
      ['havent', 'have not'],
      ['hasnt', 'has not'],
      ['hadnt', 'had not'],
      ['isnt', 'is not'],
      ['arent', 'are not'],
      ['wasnt', 'was not'],
      ['werent', 'were not'],
      ['wont', 'will not'],
      ['cant', 'can not'],
      ['wouldnt', 'would not'],
      ['couldnt', 'could not'],
      ['shouldnt', 'should not'],
      ['mustnt', 'must not'],
      ['im', 'i am'],
      ['youre', 'you are'],
      ['theyre', 'they are'],
      ['ive', 'i have'],
      ['youve', 'you have'],
      ['weve', 'we have'],
      ['theyve', 'they have'],
      ['thats', 'that is'],
      ['whats', 'what is'],
      ['whos', 'who is'],
      ['wheres', 'where is'],
      ['heres', 'here is'],
      ['theres', 'there is'],
    ];
    for (const [raw, expected] of cases) {
      expect(normalizeAnswer(raw)).toBe(expected);
    }

    expect(
      areAnswersEquivalent(
        'They didnt buy a new laptop yesterday',
        "They didn't buy a new laptop yesterday."
      )
    ).toBe(true);
    expect(findMissingApostropheHint('They didnt buy a new laptop yesterday')).toBe("didn't");
    expect(findMissingApostropheHint("They didn't buy a new laptop yesterday")).toBeNull();
  });

  it('does NOT expand ambiguous apostrophe-free words matching real English vocabulary', () => {
    expect(normalizeAnswer('He is ill')).toBe('he is ill');
    expect(normalizeAnswer('They were there')).toBe('they were there');
    expect(normalizeAnswer('its color is nice')).toBe('its color is nice');
    expect(normalizeAnswer('she feels well')).toBe('she feels well');
    expect(normalizeAnswer('the garden shed')).toBe('the garden shed');
    expect(normalizeAnswer('what the hell')).toBe('what the hell');
    expect(normalizeAnswer('show your id')).toBe('show your id');
    expect(normalizeAnswer('when they wed')).toBe('when they wed');
  });

  it('treats contracted and expanded forms as equivalent', () => {
    expect(areAnswersEquivalent("I’ve already written this email", 'I have already written this email.')).toBe(true);
    expect(areAnswersEquivalent("He doesn't buy coffee every day!", 'he does not buy coffee every day')).toBe(true);
    expect(areAnswersEquivalent("They didn’t go", 'they did not go')).toBe(true);
    expect(areAnswersEquivalent("They didn\u2018t go", "They didn't go.")).toBe(true);
    expect(areAnswersEquivalent('They didn`t go', "They didn't go.")).toBe(true);
    expect(areAnswersEquivalent('They didn\u02BCt go', "They didn't go.")).toBe(true);
    expect(areAnswersEquivalent("She won't come", 'she will not come')).toBe(true);
    expect(areAnswersEquivalent("We can't wait", 'we cannot wait')).toBe(true);
    expect(areAnswersEquivalent("We can't wait", 'we can not wait')).toBe(true);
  });

  it("handles ambiguous 's contractions for both is and has", () => {
    expect(areAnswersEquivalent("He's working now.", 'He is working now')).toBe(true);
    expect(areAnswersEquivalent("He's written an email.", 'He has written an email')).toBe(true);
    expect(areAnswersEquivalent('thats happened before', "that's happened before")).toBe(true);
    expect(areAnswersEquivalent("It's raining", 'It is raining')).toBe(true);
  });

  it('tokenizes normalized answers into words', () => {
    expect(tokenizeWords("I've  just bought  it!")).toEqual(['i', 'have', 'just', 'bought', 'it']);
    expect(tokenizeWords('   ')).toEqual([]);
  });
});
