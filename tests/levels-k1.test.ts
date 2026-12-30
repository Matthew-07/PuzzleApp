import { variants } from '../src/puzzles/parks/levels';
import { checkLevels } from './levels-checks';

checkLevels(variants.filter(({ k }) => k === 1).map(({ id }) => id));
