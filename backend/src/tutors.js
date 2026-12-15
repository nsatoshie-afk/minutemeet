// SAMPLE DATA. These tutor profiles are made up for the demo.
// Every session, whichever tutor you pick, pays the one demo tutor node that this backend runs.
// Rates are in CKB per minute (testnet CKB).

module.exports = [
  {
    id: 'ada',
    name: 'Ada Okafor',
    subject: 'JAMB & WAEC maths',
    blurb: 'Past-question drills and quick fixes for the topics that keep costing you marks.',
    city: 'Lagos',
    ratePerMinuteCkb: '2',
    avatar: 'AO',
  },
  {
    id: 'tunde',
    name: 'Tunde Bello',
    subject: 'Coding help (JavaScript, Python)',
    blurb: 'Stuck on a bug or an assignment? Share your screen and we fix it together.',
    city: 'Ibadan',
    ratePerMinuteCkb: '3',
    avatar: 'TB',
  },
  {
    id: 'chiamaka',
    name: 'Chiamaka Eze',
    subject: 'Physics & chemistry',
    blurb: 'Exam prep for 100-level and 200-level science courses.',
    city: 'Enugu',
    ratePerMinuteCkb: '2.5',
    avatar: 'CE',
  },
  {
    id: 'musa',
    name: 'Musa Abdullahi',
    subject: 'IELTS speaking practice',
    blurb: 'Short mock speaking tests with feedback you can use the same day.',
    city: 'Abuja',
    ratePerMinuteCkb: '1.5',
    avatar: 'MA',
  },
  {
    id: 'grace',
    name: 'Grace Mensah',
    subject: 'Solidity & smart contracts',
    blurb: 'From your first contract to reading audits. Bring your code.',
    city: 'Accra',
    ratePerMinuteCkb: '4',
    avatar: 'GM',
  },
];
