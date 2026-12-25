import type { BuildModule } from './types';
import ground from './nature/ground';
import lake from './nature/lake';
import bridges from './nature/bridges';
import bats from './nature/bats';
import greenery from './nature/greenery';
import traffic from './nature/traffic';
import capitol from './landmarks/capitol';
import utTower from './landmarks/utTower';
import frost from './landmarks/frost';
import independent from './landmarks/independent';
import library from './landmarks/library';
import skyline from './landmarks/skyline';
import zilker from './places/zilker';
import sixth from './places/sixth';
import soco from './places/soco';
import greetings from './places/greetings';
import tacos from './places/tacos';
import northPole from './places/northPole';
import carver from './places/carver';
import eastside from './places/eastside';
import neighborhoods from './places/neighborhoods';
import cotton from './places/cotton';

/** Everything that makes up Austin, in build order. */
export const WORLD: [string, BuildModule][] = Object.entries({
  ground, lake, bridges, bats, greenery, traffic,
  capitol, utTower, frost, independent, library, skyline,
  zilker, sixth, soco, greetings, tacos, northPole,
  carver, eastside, neighborhoods, cotton,
});
