// Journal questions, shared by the Journal app and its nightly notification.
export const PROMPTS = ['What is on your mind?', 'What went well today?', 'What did you learn?', 'What would make tomorrow great?', 'What are you avoiding?', 'Who made your day better?', 'What drained your energy?',
  'What are you looking forward to?', 'What surprised you today?', 'What would you tell yourself a year ago?', 'What made you laugh?', 'What do you want to remember about today?', 'What is one thing you can let go of?', 'Where did your time go today?'];
export const promptFor = day => { const d = new Date(day + 'T12:00'); return PROMPTS[(Math.floor(d / 864e5)) % PROMPTS.length]; };
