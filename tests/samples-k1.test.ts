import { gradedVariants } from '../src/puzzles/parks/graded';
import { checkSamples } from './samples-checks';

checkSamples(gradedVariants.filter(({ k }) => k === 1).map(({ id }) => id));
