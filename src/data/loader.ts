export const loader = {
  modules: [
    { label: 'Workstations', count: 128 },
    { label: 'Benchmarks', count: 312 },
    { label: 'Commits', count: 1042 },
    { label: 'Telemetry', count: 2051 },
  ],
  status: { waiting: 'Waiting', syncing: 'Calibrating', live: 'Live' },
  caption: { loading: 'Calibrating system telemetry', done: 'Signal locked' },
  frames: [
    'story-halden',
    'manifesto-face',
    'story-solvane',
    'gallery-street',
    'story-mirelab',
    'journal-face',
    'story-aerowin',
    'manifesto-city',
  ].map((name) => `/images/${name}.jpg`),
};
