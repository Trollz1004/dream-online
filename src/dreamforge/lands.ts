/** The country a place sits in: its colours, its weather and what its people build. Drawn by view.ts. */
import type { Land } from './place.ts';

export type HouseForm = 'long' | 'tall' | 'wing' | 'round' | 'flat' | 'stilt';
export interface LandLook {
  /** Two ground colours that drift into each other, and the picture under them. */
  ground: [number, number]; tex: 'ground' | 'dirt' | 'rock' | ''; /** Lifts a dark picture. */ gain?: number;
  low: number; high: number; glare: number; fog: number; far: number;
  sun: number; power: number; ridges: [number, number, number]; steps?: boolean;
  /** How far the land rolls beyond the edge of the place, in metres. */
  roll: number;
  grass: number[]; blades: number; tall: number;
  trees: 'pine' | 'round' | 'cactus' | 'burnt' | 'bare'; wood: number;
  houses: HouseForm[]; walls: number[]; wallTex: 'rock' | 'facade' | ''; roof: 'slate' | 'thatch' | 'snow' | 'tile'; doors: number[];
  /** Colour of towers and temples, where it is not warm sandstone. */
  stone?: number; road: number; /** The night city: its haze, and how much of the land still shows in the street. */ haze: number; street: number; fall?: 'snow' | 'ember' | 'mote';
}

export const LAND: Record<Land, LandLook> = {
  heath: { ground: [0xf0dcb4, 0xd2b487], tex: 'ground', low: 0xedad6b, high: 0x6b8c9e, glare: 0xff8033, fog: 0xd6ad7a, far: 290, sun: 0xffc283, power: 5, ridges: [0x7d6a58, 0x9a8570, 0xb49d83], roll: 4, grass: [0xb8893f, 0x9a6a34, 0xc9a35a, 0x7d5a30], blades: 1, tall: 1, trees: 'bare', wood: 26, houses: ['long', 'tall', 'wing'], walls: [0xe0cba8, 0xcdb594, 0xd8c4b0], wallTex: 'rock', roof: 'slate', doors: [0x7a2f22, 0x2f5a5c, 0x5a4a2a], road: 0xf0dcb8, haze: 0x33251a, street: 0.4 },
  meadow: { ground: [0xa4d85c, 0xcfe07a], tex: 'ground', gain: 2.1, low: 0xf3dcaa, high: 0x4f93bd, glare: 0xffd48a, fog: 0xcfd9bb, far: 330, sun: 0xffe0b0, power: 4.8, ridges: [0x6f8457, 0x8fa27c, 0xb1bfae], roll: 6, grass: [0x7fa23f, 0x98b850, 0x5f8a36, 0xb9c45c], blades: 1.4, tall: 0.9, trees: 'round', wood: 60, houses: ['long', 'wing', 'round'], walls: [0xf3e6cc, 0xe8d3ae, 0xf0dcc4], wallTex: '', roof: 'thatch', doors: [0x2f6b6e, 0xa8432c, 0x4f7038], road: 0xe8cfa0, haze: 0x183024, street: 0.45, fall: 'mote' },
  forest: { ground: [0x86a850, 0xa39a5c], tex: 'ground', gain: 1.6, low: 0xd6d6a2, high: 0x55786a, glare: 0xffe09a, fog: 0x93a384, far: 170, sun: 0xffe3a6, power: 4.2, ridges: [0x3d5040, 0x566a55, 0x7d8f7a], roll: 7, grass: [0x55752f, 0x6d8a3a, 0x3f5f2c, 0x86853f], blades: 1.2, tall: 1.1, trees: 'pine', wood: 330, houses: ['tall', 'long', 'round'], walls: [0x9a6b44, 0x84583a, 0xa97e52], wallTex: '', roof: 'thatch', doors: [0x3c5a34, 0x7a2f22, 0xc08a3a], stone: 0xb4bca4, road: 0xc2a878, haze: 0x10302c, street: 0.5, fall: 'mote' },
  snow: { ground: [0xf4f8fb, 0xd3dfe8], tex: '', low: 0xe6e3df, high: 0x6f98b8, glare: 0xffd9b8, fog: 0xc8d5de, far: 230, sun: 0xffe4cc, power: 3.6, ridges: [0x8a9dac, 0xb1c0cc, 0xe0e8ee], roll: 7, grass: [0xb9b39a, 0xd8dcd8], blades: 0.25, tall: 0.8, trees: 'pine', wood: 150, houses: ['tall', 'long', 'wing'], walls: [0x8a5c3c, 0x6f4a34, 0x9a8f86], wallTex: '', roof: 'snow', doors: [0xa8432c, 0x2f6b6e, 0xc08a3a], stone: 0xaec2d6, road: 0xc6cdd2, haze: 0x3c5262, street: 0.7, fall: 'snow' },
  desert: { ground: [0xf0c488, 0xe0a266], tex: '', low: 0xf8d29a, high: 0x3f8fae, glare: 0xffe0a0, fog: 0xe6bb88, far: 300, sun: 0xfff0d2, power: 5.6, ridges: [0xa9633a, 0xc07f50, 0xd9a97e], steps: true, roll: 6, grass: [0xc9a35a, 0xa88a4a], blades: 0.18, tall: 0.8, trees: 'cactus', wood: 46, houses: ['flat'], walls: [0xf0cf9e, 0xe8b987, 0xf5e0be], wallTex: '', roof: 'tile', doors: [0x2a7f86, 0x2f5f9a, 0xa8432c], road: 0xffe2b2, haze: 0x4a3216, street: 0.55 },
  shore: { ground: [0xb4d078, 0xdcd08c], tex: 'ground', gain: 1.9, low: 0xf6dcb8, high: 0x4b9ab8, glare: 0xffc890, fog: 0xcfd9d4, far: 330, sun: 0xffe2b8, power: 4.8, ridges: [0x6f8a8c, 0x8fa6a8, 0xb4c4c4], roll: 3, grass: [0xa9a850, 0x87923f, 0xcdbb70], blades: 0.9, tall: 1.15, trees: 'round', wood: 22, houses: ['long', 'stilt', 'tall'], walls: [0xf5f1e6, 0x7fb0b2, 0xc4573a, 0xe9c36a], wallTex: '', roof: 'slate', doors: [0xc4573a, 0x245a66, 0xf0e6d2], road: 0xf4dfae, haze: 0x12394a, street: 0.4 },
  marsh: { ground: [0x8a9c5c, 0x6e7c54], tex: 'ground', gain: 1.5, low: 0xcfcba0, high: 0x6b857f, glare: 0xe8d89a, fog: 0xa3ab8d, far: 150, sun: 0xf5e2b0, power: 3.2, ridges: [0x55644f, 0x74836c, 0x95a28b], roll: 1, grass: [0x8a8a3e, 0x6c7a38, 0xa79a50], blades: 1.5, tall: 2.1, trees: 'bare', wood: 80, houses: ['stilt', 'stilt', 'round'], walls: [0x8a7a5c, 0x74684f, 0x9a8a68], wallTex: '', roof: 'thatch', doors: [0x3c5a34, 0xb98a3a, 0x7a2f22], stone: 0xa4ac98, road: 0xa8926a, haze: 0x26361c, street: 0.5, fall: 'mote' },
  ash: { ground: [0x7c6c66, 0x564a48], tex: 'rock', gain: 1.4, low: 0xe0632c, high: 0x2f2120, glare: 0xff5a20, fog: 0x6b3826, far: 210, sun: 0xffa266, power: 3.6, ridges: [0x2b2221, 0x3b2c29, 0x523a33], roll: 7, grass: [0x4a3a32, 0x6a4a34], blades: 0.25, tall: 0.8, trees: 'burnt', wood: 60, houses: ['round', 'tall', 'long'], walls: [0x7a6a62, 0x5f524d, 0x8a7468], wallTex: 'rock', roof: 'slate', doors: [0xc4573a, 0xb98a3a, 0x3a2a24], stone: 0x8c8480, road: 0x8f7a70, haze: 0x4a160a, street: 0.5, fall: 'ember' },
};
