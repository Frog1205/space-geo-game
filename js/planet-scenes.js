// 月球 / 火星 / 银河场景的按需加载入口：进入对应天体时才 import()（Q7），首页不再下载这些脚本与数据
import { createMoon } from './moon.js';
import { createMars } from './mars.js';
import { GalaxyScene } from './galaxy.js';
import { GALAXY_TYPES } from '../data/galaxy.js';
import { MOON_TYPES } from '../data/moon.js';
import { MARS_TYPES, MARS_COMPARE, compareNote } from '../data/mars.js';

export function createPlanetScenes(renderer, roots, onPick) {
  return {
    scenes: {
      moon: createMoon(renderer, { labelRoot: roots.moon, onPick }),
      mars: createMars(renderer, { labelRoot: roots.mars, onPick }),
      galaxy: new GalaxyScene(renderer, { labelRoot: roots.galaxy, onPick }),
    },
    data: { MOON_TYPES, MARS_TYPES, MARS_COMPARE, GALAXY_TYPES, compareNote },
  };
}
