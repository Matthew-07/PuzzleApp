import { parks } from '../src/puzzles/parks';
import { checkSamples } from './samples-checks';

checkSamples(parks.variants.filter(({ k }) => k === 1).map(({ id }) => id));
