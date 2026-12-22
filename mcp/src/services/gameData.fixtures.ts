/** Small copies of the downloaded game data, for tests. */

import type { AffixData } from './affixes.js';
import type { GemData } from './gemIndex.js';
import type { KeywordData } from './keywordIndex.js';
import type { PassiveData } from './passiveIndex.js';

const statSet = (text: Record<string, string>, top: Record<string, string> = {}) => ({
  static: { stat_text: text },
  per_level: { '1': { stat_text: {} }, '20': { stat_text: top } },
});

export const GEM_DATA: GemData = {
  gems: {
    'Metadata/Items/Gem/SupportGemUhtredsRite': {
      base_item: { display_name: "Uhtred's Rite", release_state: 'released' },
      gem_type: 'support',
      grants_skills: ['SupportUhtredsRitePlayer'],
      is_lineage: true,
      support_text: 'Supports Skills with [Cooldown|Cooldowns].',
      tags: ['support', 'lineage'],
    },
    'Metadata/Items/Gems/SkillGemHeraldOfAsh': {
      base_item: { display_name: 'Herald of Ash', release_state: 'released' },
      gem_type: 'active',
      grants_skills: ['HeraldOfAshPlayer', 'HeraldOfAshExplosion'],
      tags: ['buff', 'persistent', 'herald', 'fire', 'grants_active_skill'],
    },
    'Metadata/Items/Gems/UniqueSkillGemHeraldOfAsh': {
      base_item: { display_name: 'Herald of Ash', release_state: 'released' },
      gem_type: 'active',
      grants_skills: ['UniqueHeraldOfAshPlayer'],
      tags: ['buff', 'persistent', 'herald', 'fire'],
    },
    'Metadata/Items/Gems/SkillGemOld': {
      base_item: { display_name: 'Old Gem', release_state: 'unreleased' },
      gem_type: 'active',
      grants_skills: [],
      tags: [],
    },
  },
  skills: {
    SupportUhtredsRitePlayer: {
      is_support: true,
      per_level: {},
      stat_sets: [
        statSet({
          a: "Supported Skills deal 20% more damage if you've\nused a Life [Flask] in the past 8 seconds",
        }),
      ],
      support_gem: { allowed_types: ['Cooldown'] },
    },
    HeraldOfAshPlayer: {
      active_skill: {
        description: 'Enemies you [Overkill] explode.',
        display_name: 'Herald of Ash',
        types: ['Buff', 'Herald'],
      },
      is_support: false,
      per_level: {},
      stat_sets: [
        statSet({ a: 'Ignites as though dealing 10%' }, { a: 'Ignites as though dealing 49%' }),
      ],
    },
    HeraldOfAshExplosion: {
      active_skill: { description: 'Boom.', display_name: 'Explosion', types: ['Area'] },
      is_support: false,
      per_level: {},
      stat_sets: [statSet({ b: 'Explosion radius is 1.2 metres' })],
    },
    UniqueHeraldOfAshPlayer: {
      active_skill: {
        description: 'Enemies you [Overkill] explode.',
        display_name: 'Herald of Ash',
        types: ['Buff', 'Herald'],
      },
      is_support: false,
      per_level: {},
      stat_sets: [statSet({}, { a: 'Ignites as though dealing 69%' })],
    },
  },
  pobGems: `return {
	["Metadata/Items/Gems/SkillGemUhtredsRiteSupport"] = {
		name = "Uhtred's Rite",
		gameId = "Metadata/Items/Gem/SupportGemUhtredsRite",
		gemFamily = "Uhtred of Kalguur",
		Tier = 0,
		naturalMaxLevel = 1,
	},
	["Metadata/Items/Gems/SkillGemHeraldOfAsh"] = {
		name = "Herald of Ash",
		gameId = "Metadata/Items/Gems/SkillGemHeraldOfAsh",
		Tier = 4,
		naturalMaxLevel = 20,
	},
}`,
  sourceUpdatedAt: Date.UTC(2026, 11, 20),
  pobUpdatedAt: Date.UTC(2026, 11, 19),
  gameVersion: '1.0.0.5.3',
};

export const KEYWORD_DATA: KeywordData = {
  keywords: {
    Overflow: {
      term: 'Overflow',
      definition:
        'Recovery which Overflows its maximum can be recovered up to 1.5 times that maximum.',
    },
    Ward: {
      term: 'Runic Ward',
      definition:
        'Runic Ward absorbs fatal damage.\r\nRecovery can [Overflow] it.\r\n• +1 to [Missing]',
    },
    Flask: {
      term: 'Flasks',
      definition: 'Flasks recover your Life or Mana\r\nCharges come from kills.',
    },
    Rune: { term: 'Ward Rune', definition: '<<Rune>><rgb(1,2,3)>{Ward Rune}' },
    Empty: { term: '', definition: '' },
  },
  sourceUpdatedAt: Date.UTC(2026, 11, 20),
  gameVersion: '1.0.0.5.3',
};

export const TREE_DATA: PassiveData = {
  version: '1_0',
  treeLua: `return {
	nodes={
		[1]={
			classesStart={
				[1]="Warrior"
			},
			name="WARRIOR",
			stats={
			}
		},
		[10]={
			isKeystone=true,
			name="Eternal Youth",
			stats={
				[1]="50% less Life Recovery from Flasks"
			}
		},
		[11]={
			isNotable=true,
			name="Blood of Rage",
			stats={
				[1]="Gain 8 Rage when you use a Life Flask"
			}
		},
		[12]={
			name="Flask Recovery",
			stats={
				[1]="10% increased Life Recovery from Flasks"
			}
		},
		[13]={
			name="Flask Recovery",
			stats={
				[1]="10% increased Life Recovery from Flasks"
			}
		},
		[14]={
			ascendancyName="Titan",
			isNotable=true,
			name="Mountain Splitter",
			options={
				[1]={
					effectId=5,
					name="Choice",
					stats={
						[1]="Grants Skill: Life Flask Slam"
					}
				}
			},
			stats={
				[1]="Select a Skill"
			}
		},
		[15]={
			isJewelSocket=true,
			name="Jewel Socket",
			stats={
			}
		},
		[16]={
			isOnlyImage=true,
			name="Decoration",
			stats={
			}
		}
	}
}`,
  pobUpdatedAt: Date.UTC(2026, 11, 19),
  gameVersion: '1.0.0.5.3',
  atlas: [
    {
      file: 'Atlas',
      tree: 'atlas',
      json: JSON.stringify({
        passives: {
          '1': { name: 'Atlas Start', is_atlas_root: true, stat_text: [] },
          '11': {
            name: 'Royal Tithe',
            is_notable: true,
            stat_text: [
              '15% increased progress towards an [AudienceWithTheKing|Audience With The King] when offering Tribute',
            ],
            atlas_subtree: { id: 'Ritual' },
          },
          '12': {
            name: 'Increased Tribute',
            stat_text: [
              'Monsters Sacrificed at [ContainsRitual|Ritual Altars] grant 5% increased Tribute',
            ],
            atlas_subtree: { id: 'Ritual' },
          },
          '13': { name: '[DNT-UNUSED] Wall Tower', is_notable: true, stat_text: ['Unused'] },
          '14': {
            name: 'Flask Hoard',
            stat_text: ['Life Flasks found in Maps have 10% more charges'],
          },
        },
      }),
    },
    {
      file: 'BrequelTree',
      tree: 'genesis',
      json: JSON.stringify({
        passives: {
          '10': {
            name: 'Twisted Pursuit',
            is_notable: true,
            stats: { brequel_reward_belt_chance_: 5 },
          },
        },
      }),
    },
  ],
};

const uniqueFile = `return {
[[
Meginord's Girdle
Rawhide Belt
Skills which require Glory generate 10 Glory every
second if you have used a Life Flask Recently
]],[[
Blood of the Warrior
Gargantuan Life Flask
(15-30)% of Damage taken during effect Recouped as Life
]],[[
The Coming Calamity
Heroic Armour
Implicits: 1
Grants Skill: Level (1-20) Herald of Ash
+(30-40)% to all Elemental Resistances
]],
}`;

export const AFFIX_DATA: AffixData = {
  mods: {
    FlaskCharges: {
      domain: 'item',
      generation_type: 'suffix',
      groups: ['FlaskCharges'],
      name: 'of the Flask',
      required_level: 1,
      spawn_weights: [{ tag: 'belt', weight: 1 }],
      text: 'Life Flasks gain (0.1-0.2) charges per Second',
    },
  },
  bases: {
    belt: {
      domain: 'item',
      drop_level: 1,
      item_class: 'Belt',
      name: 'Rawhide Belt',
      release_state: 'released',
      tags: ['belt'],
    },
    flask: {
      domain: 'flask',
      drop_level: 1,
      item_class: 'LifeFlask',
      name: 'Gargantuan Life Flask',
      release_state: 'released',
      tags: ['flask'],
    },
    armour: {
      domain: 'item',
      drop_level: 1,
      item_class: 'Body Armour',
      name: 'Heroic Armour',
      release_state: 'released',
      tags: ['body_armour'],
    },
  },
  augments: {},
  uniqueFiles: [uniqueFile],
  weights: {},
  uniquesUpdatedAt: Date.UTC(2026, 11, 19),
  sourceUpdatedAt: Date.UTC(2026, 11, 20),
  gameVersion: '1.0.0.5.3',
};
