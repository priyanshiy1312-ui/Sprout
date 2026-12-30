

export const QUOTES = {
  low: [
    "Small steps still move you forward. One tiny task is enough for today.",
    "Rest is part of learning too. Do the easiest thing first.",
    "You do not need a perfect day, just a gentle start.",
    "Ten calm minutes count. That is real progress.",
    "Be kind to yourself today; consistency beats intensity.",
    "One page, one problem, one small win — that is plenty.",
    "Low energy does not mean no progress. Start tiny.",
  ],
  okay: [
    "Steady effort today builds tomorrow's confidence.",
    "One focused block at a time — you are doing fine.",
    "Progress loves consistency. Keep the rhythm going.",
    "Finish one task, then decide the next. Simple and strong.",
    "You are closer than yesterday. Keep going at your pace.",
    "A normal day of honest work is a great day.",
    "Focus, breathe, continue — the streak takes care of itself.",
  ],
  great: [
    "Great energy today — aim it at your hardest task first.",
    "Use this momentum: one stretch goal is within reach.",
    "Today is a day to build, learn and finish strong.",
    "Channel the energy, protect the focus, enjoy the progress.",
    "Big days are made of finished small tasks. Stack them up.",
    "Push a little further today — future you says thanks.",
    "Energy is high; make it count with deep, calm focus.",
  ],
};


export function quoteForToday(energy, date = new Date()) {
  const list = QUOTES[energy] ?? QUOTES.okay;
  const dayNumber = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  );
  return list[dayNumber % list.length];
}