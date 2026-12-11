// All the words on the kiosk, in one place (edit here; nothing else needs to change).
export const TEXT = {
  title: 'The Invisible In-Between',
  hint: 'Drag to turn · tap a part',     // over the viewer until someone touches it
  open: 'Take apart',
  close: 'Put together',
  tagMall: 'The Mall · tap a number',
  tagPhotos: 'Then and now',
  today: 'Today',
  todayNote: 'Go and see it.',
};

// The five stations, in walking order (Public Garden -> Dartmouth St). Lines = the video script.
// still: true = BPL "no derivatives" photo: shown as it is, no 3D motion.
const DC = 'Digital Commonwealth', MIT = 'MIT Libraries', LOC = 'Library of Congress', WM = 'Wikimedia Commons';
const BPL_ND = 'Boston Public Library · CC BY-NC-ND';
export const STATIONS = [
  { line: 'The land was made.', photos: [
    { key: 's1_1', year: 'c. 1870', src: DC }, { key: 's1_2', year: '1941', src: BPL_ND, still: true }, { key: 's1_3', year: '1950s', src: MIT }] },
  { line: 'The trees were planted for walking.', photos: [
    { key: 's2_1', year: '1870s', src: DC }, { key: 's2_2', year: '1901', src: DC }, { key: 's2_3', year: '1938', src: BPL_ND, still: true }] },
  { line: 'People once walked here slowly.', photos: [
    { key: 's3_1', year: 'c. 1870', src: DC }, { key: 's3_2', year: '1959', src: MIT }, { key: 's3_3', year: '1973', src: DC }] },
  { line: 'The Mall chose who to remember.', photos: [
    { key: 's4_1', year: '1890', src: DC }, { key: 's4_2', year: '1904', src: LOC }, { key: 's4_3', year: '2009', src: WM }] },
  { line: "Now, it's your turn.", photos: [
    { key: 's5_1', year: '1882', src: DC }, { key: 's5_2', year: '1921', src: WM }, { key: 's5_3', year: '1960', src: DC }] },
];

// Viewer parts: what a tap shows. [name, a few words]
export const PARTS = {
  eyepiece: ['Eyepieces', 'One for each eye'],
  face: ['Face plate', 'Where your face rests'],
  back: ['Back shell', ''],
  lever: ['Lever', 'Pull it to change the picture'],
  lenswheel: ['Lens wheel', 'Turns with the photos'],
  lens: ['Lenses', 'Make the two photos one'],
  ring: ['Lens ring', 'Holds the lenses'],
  front: ['Front shell', ''],
  photobed: ['Photo wheel', 'Three old photos of this place'],
  cover: ['Photo cover', ''],
  films: ['Old photos', 'A left-eye and a right-eye picture'],
  tilt: ['Tilt joint', 'Set the angle, then lock it'],
  brass: ['Brass adapter', ''],
  stand: ['Stand', ''],
};
