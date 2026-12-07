import type { DatasetDef } from './compose';

/** Fictional. Northmere Teaching Hospital and everything said about it is invented. */
export const institution: DatasetDef = {
  id: 'institution',
  label: 'Institution insights',
  description: 'What field teams hear at Northmere Teaching Hospital',
  people: 'clinicians',
  reporting: { person: 'clinician' },
  places: 'departments',
  volume: [
    [0, 14],
    [9, 19],
    [15, 31],
    [19, 26],
    [23, 34],
  ],
  reach: [
    [0, 9],
    [15, 17],
    [23, 21],
  ],
  footprint: [
    [0, 3],
    [15, 5],
    [23, 6],
  ],
  tone: [
    [0, 0.05],
    [9, 0.22],
    [13, -0.22],
    [15, 0.1],
    [17, 0.28],
    [20, 0.36],
    [21, -0.05],
    [23, 0.4],
  ],
  topics: [
    {
      label: 'Formulary review',
      curve: [
        [0, 0.18],
        [11, 0.2],
        [13, 0.44],
        [17, 0.26],
        [23, 0.18],
      ],
      rising:
        'The pharmacy and therapeutics committee asked for budget-impact figures by department, and the chief pharmacist wanted them split by inpatient and outpatient use.',
      steady:
        'Formulary conversations ticked along, mostly clarifying which indications the existing listing covers.',
      easing:
        'With the committee decision made, formulary questions fell back to occasional clarifications from ward pharmacists.',
      watch:
        'The committee meets again next quarter, and a short evidence update ahead of that meeting would be well received.',
      headline: {
        up: 'Formulary review dominates as the committee asks for budget impact',
        flat: 'Formulary questions continue at a low, steady level',
        down: 'Formulary questions fall away after the committee decision',
      },
    },
    {
      label: 'Care pathway',
      curve: [
        [0, 0.3],
        [9, 0.34],
        [15, 0.22],
        [19, 0.36],
        [23, 0.38],
      ],
      rising:
        'The outpatient service is redesigning its pathway, and nurse specialists asked how the monitoring schedule could fit into existing clinic slots.',
      steady:
        'Pathway questions were steady and came mainly from nurse specialists working out who reviews patients between visits.',
      easing:
        'Pathway discussions quietened once the revised clinic template was agreed and circulated.',
      watch:
        'A worked example of the monitoring schedule from a comparable hospital is what the nursing lead has asked for.',
      headline: {
        up: 'Pathway redesign brings nurse specialists into the conversation',
        flat: 'Care-pathway questions hold steady',
        down: 'Pathway discussions quieten after the clinic template is agreed',
      },
    },
    {
      label: 'Research collaboration',
      curve: [
        [0, 0.26],
        [7, 0.2],
        [17, 0.24],
        [21, 0.3],
        [23, 0.28],
      ],
      rising:
        'Two investigators proposed a registry sub-study, and the research office asked what data-sharing terms would apply.',
      steady:
        'Research conversations continued with the same small group of investigators, centred on feasibility for a possible site.',
      easing:
        'Research interest dipped while the investigators most involved were committed to grant deadlines.',
      watch:
        'The research office wants a named contact for contracting before it will take a proposal to its board.',
      headline: {
        up: 'Investigators propose a registry sub-study',
        flat: 'Research conversations continue with a small core group',
        down: 'Research interest dips during grant season',
      },
    },
    {
      label: 'Education requests',
      curve: [
        [0, 0.26],
        [13, 0.14],
        [19, 0.2],
        [23, 0.16],
      ],
      rising:
        'Requests for teaching sessions rose with the new intake of trainees, particularly for case-based sessions rather than lectures.',
      steady:
        'Education requests were steady: a grand-round slot and two smaller departmental sessions.',
      easing:
        'Fewer teaching sessions were requested, in line with the rota pressure several departments described.',
      watch:
        'Trainees have asked for case-based material they can work through without a speaker present.',
      headline: {
        up: 'Teaching requests rise with the new trainee intake',
        flat: 'Education requests stay steady',
        down: 'Teaching requests drop under rota pressure',
      },
    },
  ],
  events: {
    4: 'The hospital appointed a new clinical director for the service, who asked for an introductory briefing within her first month.',
    9: 'A grand-round session drew the largest audience of the year and led to follow-up meetings in two further departments.',
    13: 'The pharmacy and therapeutics committee opened a formulary review and set a twelve-week timetable for evidence.',
    17: 'The committee approved the listing with a requirement to audit use after twelve months.',
    19: 'The outpatient service began redesigning its pathway after moving to a new clinic building.',
    22: 'The research office agreed in principle to host a registry sub-study, subject to contracting.',
  },
  eventTitles: {
    4: 'A new clinical director asks for an introductory briefing',
    9: 'The largest grand round of the year opens two more departments',
    13: 'The formulary review opens on a twelve-week timetable',
    17: 'The committee approves the listing, with an audit after a year',
    19: 'The outpatient pathway is redesigned around the new clinic',
    22: 'The research office agrees to host a registry sub-study',
  },
  regional: [
    'Most contact was with the outpatient service; the inpatient wards were harder to reach and raised different questions.',
    'The pharmacy department was the most consistent point of contact, with the same two pharmacists at nearly every meeting.',
    'Senior clinicians set the tone, but the most specific questions came from nurse specialists and pharmacists.',
  ],
  method:
    'Figures count interactions logged against this institution by any field team member; internal preparation meetings are excluded.',
  extras: [
    'Several meetings were rearranged at short notice, which is typical for this hospital during winter pressure.',
    'Requests were more often made in corridor conversations than in scheduled meetings, so some will be under-recorded.',
    'Where a question could not be answered on the day, the follow-up was sent within the week in every case recorded.',
    'Attendance at scheduled meetings was higher than at comparable institutions in the same territory.',
  ],
  quiet: {
    20: 'Nothing was logged at Northmere Teaching Hospital in {name}. The hospital was closed to visitors for a month-long accreditation inspection, so no meetings took place.',
  },
  coverage: [
    {
      title: 'Coverage by department',
      of: 1,
      items: [
        ['Outpatient service', 1.5],
        ['Pharmacy', 1.2],
        ['Inpatient wards', 0.6],
        ['Research office', 0.45],
        ['Medical education', 0.4],
      ],
    },
    {
      title: 'Coverage by role',
      of: 1,
      items: [
        ['Consultants', 1.2],
        ['Pharmacists', 1],
        ['Nurse specialists', 0.9],
        ['Trainees', 0.5],
      ],
    },
  ],
};
