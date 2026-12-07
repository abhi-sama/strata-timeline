import type { DatasetDef } from './compose';

/**
 * Fictional. "Quelvotide" and the "ASTERLY-2" study do not exist; nor do the
 * institutions and territories mentioned below.
 */
export const therapy: DatasetDef = {
  id: 'therapy',
  label: 'Therapy insights',
  description: 'What HCPs are asking field medical about quelvotide',
  people: 'HCPs',
  reporting: { person: 'HCP' },
  places: 'institutions',
  volume: [
    [0, 62],
    [6, 88],
    [8, 126],
    [10, 104],
    [12, 178],
    [14, 142],
    [18, 156],
    [20, 171],
    [23, 164],
  ],
  reach: [
    [0, 34],
    [8, 58],
    [12, 86],
    [23, 79],
  ],
  footprint: [
    [0, 11],
    [12, 24],
    [23, 27],
  ],
  tone: [
    [0, 0.12],
    [6, 0.2],
    [8, 0.34],
    [10, -0.08],
    [12, 0.46],
    [14, 0.4],
    [15, 0.06],
    [17, 0.3],
    [18, 0.26],
    [19, -0.24],
    [20, 0.02],
    [21, 0.2],
    [23, 0.33],
  ],
  topics: [
    {
      label: 'Dosing interval',
      curve: [
        [0, 0.12],
        [10, 0.14],
        [16, 0.22],
        [18, 0.38],
        [23, 0.3],
      ],
      rising:
        'HCPs asked how the extended interval holds up in patients who miss a visit, and whether switching from the monthly schedule needs a loading step.',
      steady:
        'Questions stayed practical: how to handle a missed dose, and when a patient on the monthly schedule can be moved to the longer interval.',
      easing:
        'Most prescribers now treat the interval question as settled, and the remaining queries came from sites that started later.',
      watch:
        'Next, expect requests for a one-page dosing guide that nurses can use at the point of care.',
      headline: {
        up: 'Dosing-interval questions climb as sites weigh the longer schedule',
        flat: 'Dosing interval stays the most common practical question',
        down: 'Dosing-interval questions ease as the schedule beds in',
      },
    },
    {
      label: 'Long-term safety',
      curve: [
        [0, 0.2],
        [8, 0.18],
        [10, 0.42],
        [12, 0.22],
        [23, 0.16],
      ],
      rising:
        'Injection-site reactions drove most of the concern, with several HCPs asking for the exposure-adjusted rates rather than the headline percentages.',
      steady:
        'Safety conversations were routine, centred on monitoring frequency and what to tell patients about injection-site reactions.',
      easing:
        'Concern about injection-site reactions faded once the longer follow-up showed no rise in discontinuations.',
      watch:
        'The two-year safety follow-up is the data HCPs say they are waiting for before widening use.',
      headline: {
        up: 'Safety questions sharpen around injection-site reactions',
        flat: 'Safety conversations hold at a routine level',
        down: 'Safety concern recedes as longer follow-up reassures',
      },
    },
    {
      label: 'Patient selection',
      curve: [
        [0, 0.34],
        [6, 0.3],
        [12, 0.2],
        [23, 0.14],
      ],
      rising:
        'HCPs wanted clearer criteria for who benefits most, especially for patients with reduced renal function who were under-represented in the study.',
      steady:
        'Selection questions were steady, mostly about where quelvotide sits for patients who have already tried one prior therapy.',
      easing:
        'With the eligibility criteria now familiar, fewer HCPs asked who the right patient is and more asked how to start them.',
      watch:
        'Subgroup analyses by renal function would answer the question raised most often in this theme.',
      headline: {
        up: 'HCPs press for clearer patient-selection criteria',
        flat: 'Patient selection remains a steady line of questioning',
        down: 'Patient-selection questions give way to practical ones',
      },
    },
    {
      label: 'Comparative data',
      curve: [
        [0, 0.14],
        [7, 0.16],
        [8, 0.34],
        [12, 0.36],
        [16, 0.2],
        [23, 0.12],
      ],
      rising:
        'The interim results prompted direct requests for head-to-head context, and several HCPs asked how the response rate compares at matched time points.',
      steady:
        'Requests for comparative context continued at an even pace, usually framed around durability of response rather than speed of onset.',
      easing:
        'Interest in indirect comparisons cooled now that the primary results are published and widely read.',
      watch:
        'An indirect comparison with matched populations is the most requested piece of evidence in this theme.',
      headline: {
        up: 'Interim results trigger a wave of comparative-data requests',
        flat: 'Comparative questions continue at an even pace',
        down: 'Appetite for indirect comparisons cools',
      },
    },
    {
      label: 'Access and coverage',
      curve: [
        [0, 0.08],
        [14, 0.1],
        [18, 0.18],
        [20, 0.34],
        [23, 0.3],
      ],
      rising:
        'Formulary committees at several institutions opened reviews, and HCPs asked what evidence package pharmacy leads would need to support a submission.',
      steady:
        'Access came up at a steady rate, mostly as prior-authorisation friction rather than outright refusals.',
      easing:
        'Coverage questions dropped back as the first formulary decisions landed and local pathways became clearer.',
      watch:
        'Budget-impact material tailored to hospital pharmacy is the gap HCPs name most often.',
      headline: {
        up: 'Access questions rise as formulary reviews open',
        flat: 'Access friction continues at a steady rate',
        down: 'Coverage questions settle after first formulary decisions',
      },
    },
    {
      label: 'Real-world evidence',
      curve: [
        [0, 0.06],
        [16, 0.08],
        [21, 0.16],
        [22, 0.28],
        [23, 0.26],
      ],
      rising:
        'The first registry cut drew interest from HCPs who treat older patients, a group the study enrolled in small numbers.',
      steady:
        'Interest in real-world data was present but modest, usually as a closing question rather than the reason for the conversation.',
      easing:
        'Requests for real-world data thinned out while the registry is between analyses.',
      watch:
        'Registry results in patients over 75 would speak to the population HCPs are least sure about.',
      headline: {
        up: 'Registry data draws interest from HCPs treating older patients',
        flat: 'Real-world evidence stays a secondary question',
        down: 'Real-world evidence requests thin between registry cuts',
      },
    },
  ],
  events: {
    2: 'The ASTERLY-2 study opened its last group of sites, and investigators in the Coastal territory began asking about screening failures.',
    6: 'The ASTERLY-2 study completed enrolment, which shifted conversations from eligibility to what the interim analysis might show.',
    8: 'The interim analysis was presented at a regional congress, and attendance at follow-up meetings in the North region doubled.',
    10: 'A cluster of injection-site reactions reported at Linden Ridge Medical Center prompted questions well beyond that institution.',
    12: 'The primary results of ASTERLY-2 were published, and requests for the full dataset came from both academic centres and community practices.',
    14: 'The regulatory submission for the extended interval was filed, and HCPs began asking when the label might change.',
    17: 'A draft guideline update named the class for the first time, which several department heads raised unprompted.',
    18: 'The extended-interval data were presented, and three institutions asked for a protocol to move stable patients across.',
    20: 'The formulary committees at Northmere Teaching Hospital and St Aurel Clinic both scheduled reviews for the following quarter.',
    22: 'The first registry cut was shared with investigators, covering just over four hundred patients treated outside the study.',
  },
  eventTitles: {
    2: 'The last ASTERLY-2 sites open and screening questions follow',
    6: 'ASTERLY-2 completes enrolment and attention turns to the interim analysis',
    8: 'The interim analysis doubles follow-up meetings in the North region',
    10: 'Injection-site reactions at one centre raise questions everywhere',
    12: 'The ASTERLY-2 primary results bring requests for the full dataset',
    14: 'The extended-interval filing prompts questions about the label',
    17: 'A draft guideline names the class for the first time',
    18: 'Extended-interval data prompt requests for a switching protocol',
    20: 'Two formulary committees schedule reviews',
    22: 'The first registry cut reaches investigators',
  },
  regional: [
    'The North region accounted for the largest share of interactions, while the Coastal territory raised the most detailed questions per meeting.',
    'Community practices in the Inland territory were more reserved than academic centres, where the data were already well known.',
    'Academic centres generated most of the scientific questions; community HCPs focused on how to use the product day to day.',
    'The Coastal territory saw the sharpest change, driven by two large institutions with active journal clubs.',
  ],
  method:
    'Figures count interactions logged and tagged by field medical; notes without a theme tag are not included.',
  extras: [
    'A small number of HCPs asked the same question at consecutive visits, which suggests earlier answers did not land.',
    'Unsolicited requests for reprints made up roughly one interaction in ten.',
  ],
  quiet: {
    16: 'Nothing was logged for {name}. Field visits were paused for the whole month while the team moved to a new note-taking system, and no notes from that month were carried over.',
  },
  coverage: [
    {
      title: 'Coverage by institution',
      of: 0.58,
      items: [
        ['Linden Ridge Medical Center', 1.5],
        ['Northmere Teaching Hospital', 1.3],
        ['St Aurel Clinic', 1],
        ['Ostrel Bay General', 0.8],
        ['Varrow Heights Clinic', 0.55],
      ],
    },
    {
      title: 'Coverage by geography',
      of: 1,
      items: [
        ['North region', 1.5],
        ['Coastal territory', 1.15],
        ['Inland territory', 0.8],
        ['Metro territory', 0.6],
      ],
    },
  ],
};
