// Example mode only. This sample community powers the "Explore an example" tour.
// It is held in an isolated sandbox, never saved, never shown in the school directory,
// and never mixed with real communities.
import {
  S, createUser, createCommunity, addDefaultCategories, notify, DEFAULT_LEADER_PERMS, ensureSchool, ensureDept,
} from '../core/store.js';
import { uid } from '../core/util.js';

const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const ago = (ms) => Date.now() - ms;

export function seedExample() {
  const sch = ensureSchool('Example University');
  const dep = ensureDept(sch.id, 'Computer Science');
  const base = { school: sch.name, dept: dep.name, level: 100 };

  const ada = createUser({ ...base, username: 'AdaObi', role: 'leader', position: 'Class Representative', founding: true });
  const c = createCommunity({ schoolId: sch.id, deptId: dep.id, level: 100, founderId: ada.id, status: 'published' });
  ada.communityId = c.id;
  c.description = 'Example community that shows how CLASS CONNECT works.';
  c.courses = ['CSC 101', 'CSC 102', 'MTH 101', 'GST 111'];
  const d = S.data[c.id];
  addDefaultCategories(c.id);

  const tunde = createUser({ ...base, username: 'Tunde_Gov', communityId: c.id, role: 'leader', position: 'Governor' });
  DEFAULT_LEADER_PERMS.forEach((k) => (tunde.perms[k] = true));
  const alex = createUser({ ...base, username: 'AlexJohnson', communityId: c.id, role: 'leader', status: 'pending', position: 'Assistant Class Representative' });
  alex.appliedAt = ago(1 * DAY);
  const john = createUser({ ...base, username: 'JohnDoe', communityId: c.id });
  const maryam = createUser({ ...base, username: 'Maryam', communityId: c.id });
  const chidi = createUser({ ...base, username: 'Chidi_K', communityId: c.id });
  ['Bola', 'Emeka', 'Zainab', 'Femi', 'Ngozi', 'Ibrahim', 'Kemi', 'Segun'].forEach((n) => createUser({ ...base, username: n + '_' + (10 + n.length), communityId: c.id }));

  const cat = (n) => d.categories.find((x) => x.name === n).id;
  d.resources.push(
    { id: uid('r'), catId: cat('ORC'), title: 'Sample ORC guidelines', desc: 'Example of how a leader shares an official guideline PDF.', size: 1.1 * 1048576, ts: ago(5 * DAY), by: ada.id },
    { id: uid('r'), catId: cat('Manuals'), title: 'Sample lab manual', desc: 'Example manual uploaded by a leader.', size: 4.8 * 1048576, ts: ago(12 * DAY), by: tunde.id },
    { id: uid('r'), catId: cat('Timetables'), title: 'Sample lecture timetable', desc: 'Example weekly timetable.', size: 0.6 * 1048576, ts: ago(2 * DAY), by: ada.id },
  );
  d.timetable.push(
    { id: uid('t'), day: 'Mon', time: '8:00 – 10:00', course: 'CSC 101', venue: 'LT 2' },
    { id: uid('t'), day: 'Tue', time: '10:00 – 12:00', course: 'CSC 102', venue: 'Lab B' },
    { id: uid('t'), day: 'Thu', time: '2:00 – 4:00', course: 'CSC 101', venue: 'Lab A' },
  );
  d.info.push(
    { id: uid('i'), title: 'Contacting your class representative', body: 'Use Contact Class Representative on the Home screen. Messages are private. Send receipts and documents as PDF.' },
    { id: uid('i'), title: 'How General Chat works', body: 'Text messages only. VIP members can turn on Ghost Mode to post anonymously; leaders with permission can identify senders.' },
  );
  d.announcements.push(
    { id: uid('a'), title: 'Welcome to the example community', body: 'This is how a pinned announcement looks. Leaders can attach PDFs, pin, edit and delete announcements.', ts: ago(2 * HOUR), pinned: true, by: ada.id, attachments: [] },
    { id: uid('a'), title: 'Mid-semester test guidelines', body: 'Announcements can carry PDF attachments, like this one.', ts: ago(3 * DAY), pinned: false, by: tunde.id, attachments: [{ id: uid('att'), name: 'Guidelines-example.pdf', size: 540 * 1024, demo: true }] },
  );
  const a1 = { id: uid('as'), title: 'Algorithms and flowcharts', course: 'CSC 101', body: 'Swipe this card left to see the replies. Write about linear data structures and draw three flowcharts.', due: Date.now() + 9 * DAY, by: ada.id, attachments: [{ id: uid('att'), name: 'Assignment-brief-example.pdf', size: 310 * 1024, demo: true }], replies: [] };
  a1.replies.push(
    { id: uid('rp'), authorId: maryam.id, text: 'Should the flowchart be hand-drawn or typed?', ts: ago(5 * HOUR), attachments: [] },
    { id: uid('rp'), authorId: ada.id, text: 'Either is fine. Submit as one PDF.', ts: ago(4 * HOUR), attachments: [] },
  );
  d.assignments.push(a1);
  const q1 = { id: uid('q'), title: 'Introduction to computing: past question', course: 'CSC 101', body: 'Attempt Section B and submit your answer as text or one PDF. Leaders review answers before the class can see them.', ts: ago(1 * DAY), status: 'Open', by: ada.id, attachments: [{ id: uid('att'), name: 'Past-question-example.pdf', size: 780 * 1024, demo: true }] };
  d.questions.push(q1);
  d.answers.push(
    { id: uid('an'), qid: q1.id, authorId: maryam.id, text: 'An algorithm is a finite sequence of well-defined steps for solving a problem.', ts: ago(20 * HOUR), status: 'Approved', attachments: [] },
    { id: uid('an'), qid: q1.id, authorId: chidi.id, text: 'Section B attached as PDF.', ts: ago(8 * HOUR), status: 'Pending review', attachments: [{ id: uid('att'), name: 'Answer-example.pdf', size: 420 * 1024, demo: true }] },
  );
  const g1 = { id: uid('m'), senderId: chidi.id, text: 'Is the ORC out?', ts: ago(3 * HOUR), ghost: true, type: 'text' };
  d.chat.push(
    { id: uid('m'), senderId: ada.id, text: 'Welcome! Read the pinned announcement first.', ts: ago(5 * HOUR), ghost: false, type: 'text' }, g1,
    { id: uid('m'), senderId: ada.id, text: 'Yes, check the resources section.', ts: ago(3 * HOUR - 2 * MIN), ghost: false, type: 'text', replyTo: g1.id },
    { id: uid('m'), senderId: maryam.id, text: 'Thanks!', ts: ago(3 * HOUR - 4 * MIN), ghost: false, type: 'text' },
  );
  d.dms[john.id] = [
    { id: uid('m'), senderId: john.id, type: 'text', text: 'Good afternoon. How do I submit my dues receipt?', ts: ago(1 * DAY + 2 * HOUR) },
    { id: uid('m'), senderId: ada.id, type: 'text', text: 'Send it here as a PDF and I will confirm.', ts: ago(1 * DAY + HOUR) },
  ];
  d.dms[maryam.id] = [{ id: uid('m'), senderId: maryam.id, type: 'pdf', file: { id: uid('att'), name: 'Dues-receipt-example.pdf', size: 210 * 1024, demo: true }, ts: ago(6 * HOUR) }];
  d.leaderChat.push({ id: uid('m'), senderId: ada.id, type: 'text', text: 'Leaders: this space is hidden from students.', ts: ago(7 * HOUR) });

  const nt = (type, title, body, ms, route) => ({ type, title, body, ts: ago(ms), route, read: false, id: uid('n') });
  S.notifs[john.id] = [nt('assignment', 'New assignment posted', 'Algorithms and flowcharts', 2 * MIN, '/assignments'), nt('announcement', 'New announcement', 'Welcome to the example community', 2 * HOUR, '/announcements'), nt('dm', 'Message from your class representative', 'Send it here as a PDF and I will confirm.', 1 * DAY, '/contact-rep')];
  S.notifs[ada.id] = [nt('application', 'New leader application', 'AlexJohnson applied as Assistant Class Representative', 1 * DAY, '/leader/applications'), nt('dm', 'New private message', 'Maryam sent a PDF', 6 * HOUR, '/leader/inbox')];
  return { ada, john };
}
