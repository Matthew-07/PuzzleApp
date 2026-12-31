import { describe, expect, it } from 'vitest';
import { parseRoute } from '../src/router';

describe('parseRoute', () => {
  it('reads screens from the hash', () => {
    expect(parseRoute('')).toEqual({ screen: 'home' });
    expect(parseRoute('#/settings')).toEqual({ screen: 'settings' });
    expect(parseRoute('#/play/parks')).toEqual({ screen: 'play', puzzleId: 'parks' });
    expect(parseRoute('#/steps/parks')).toEqual({ screen: 'steps', puzzleId: 'parks' });
    expect(parseRoute('#/steps/parks/17')).toEqual({ screen: 'steps', puzzleId: 'parks', game: '17' });
    expect(parseRoute('#/history')).toEqual({ screen: 'history' });
    expect(parseRoute('#/new')).toEqual({ screen: 'home' });
  });
});
