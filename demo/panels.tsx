import { type TimelinePanel, defaultPanels } from '../src';

/**
 * A panel the demo adds to the built-in ones, the way a host would. It reads
 * the `extra` the mock source attaches to each summary and says what the
 * summary was generated from.
 */
const provenancePanel: TimelinePanel = {
  id: 'provenance',
  title: 'About this summary',
  placement: 'below',
  when: ({ summary }) => typeof summary.extra?.method === 'string' || typeof summary.extra?.notes === 'number',
  render: ({ summary }) => {
    if (typeof summary.extra?.method === 'string') {
      return <p className="demo-provenance">{summary.extra.method} All records are fictional.</p>;
    }
    const { notes, authors, untagged } = summary.extra as { notes: number; authors: number; untagged: number };
    return (
      <p className="demo-provenance">
        Generated from {notes.toLocaleString('en')} field notes written by {authors}{' '}
        {authors === 1 ? 'team member' : 'team members'}.{' '}
        {untagged > 0 ? `${untagged} ${untagged === 1 ? 'note' : 'notes'} without a theme tag ${untagged === 1 ? 'was' : 'were'} left out. ` : ''}
        Sample data: nothing here describes a real product, person or place.
      </p>
    );
  },
};

export const demoPanels: TimelinePanel[] = [...defaultPanels, provenancePanel];
