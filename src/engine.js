function auraColors(value) {
  return Array.isArray(value) ? value : value ? [value] : [];
}

function sessionStart(session) {
  return {
    session,
    status: "playing",
    used: 1,
    step: 0,
    askedDetours: [],
    question: GAME.openingQuestion,
    answer: session.opening,
    aura: auraColors(session.openingAura),
    prop: null,
    pause: false
  };
}

function optionsFor(run) {
  const beat = run.session.beats[run.step];
  if (!beat || run.status !== "playing" || run.pause) return [];
  const detours = [...beat.detours, ...run.session.reserveDetours]
    .filter(([question]) => !run.askedDetours.includes(question))
    .slice(0, 2);

  return [
    { question: beat.serious[0], answer: beat.serious[1], advances: true },
    { question: beat.gentle[0], answer: beat.gentle[1], advances: true },
    ...detours.map(([question, answer]) => ({ question, answer, advances: false }))
  ];
}

function answerQuestion(run, option) {
  if (run.status !== "playing" || run.pause || !option || run.used >= GAME.questionLimit
      || run.askedDetours.includes(option.question)) return run;
  const beat = run.session.beats[run.step];
  const used = run.used + 1;
  const step = run.step + (option.advances ? 1 : 0);
  let status = "playing";
  if (step === run.session.beats.length) status = "success";
  else if (used === GAME.questionLimit) status = "failure";
  return {
    ...run,
    used,
    step,
    askedDetours: option.advances ? run.askedDetours : [...run.askedDetours, option.question],
    status,
    question: option.question,
    answer: option.answer,
    aura: option.advances ? auraColors(beat.aura) : run.aura,
    prop: option.advances ? beat.scene ?? run.prop : run.prop,
    pause: status === "playing" && option.advances && Boolean(beat.pause)
  };
}

function randomOrder(options) {
  const shuffled = [...options];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [shuffled[i],shuffled[j]] = [shuffled[j],shuffled[i]];
  }
  return shuffled;
}
