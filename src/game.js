const byId = id => document.getElementById(id);
const game = byId("game");
const sections = {
  welcome: byId("welcome"),
  dialogue: byId("dialogue"),
  result: byId("result"),
  letter: byId("letter")
};
const levelBar = byId("sessions");
const lastQuestion = byId("last-question");
const speech = byId("speech");
const choices = byId("choices");
const sceneStatus = byId("scene-status");
const auraBadge = byId("aura-badge");
const turns = byId("turns");
const pausePanel = byId("pause");
const sceneRoom = createRoom(byId("room"));
const saveKey = "poka-nebo-svetleet-completed-v1";
const completed = new Set();

try {
  const previous = JSON.parse(localStorage.getItem(saveKey) || "[]");
  if (Array.isArray(previous)) {
    for (const session of GAME.sessions) {
      if (!previous.includes(session.id)) break;
      completed.add(session.id);
    }
  }
} catch {
  // The game is also playable with storage disabled.
}

let active = GAME.sessions.findIndex(session => !completed.has(session.id));
if (active < 0) active = 0;
let run = null;
let visibleOptions = [];
let screen = "welcome";
let busy = false;

const sessionButtons = GAME.sessions.map((session,index) => {
  const button = document.createElement("button");
  const number = document.createElement("span");
  const text = document.createElement("span");
  number.className = "session-number";
  number.setAttribute("aria-hidden","true");
  text.textContent = session.title;
  button.type = "button";
  button.className = "session-button";
  button.append(number,text);
  button.addEventListener("click", () => selectSession(index));
  levelBar.append(button);
  return button;
});

for (const swatch of Object.values(GAME.aura)) {
  const item = document.createElement("li");
  const dot = document.createElement("i");
  const text = document.createElement("span");
  dot.style.backgroundColor = swatch.color;
  dot.setAttribute("aria-hidden","true");
  text.textContent = swatch.name + " — " + swatch.meaning.toLowerCase();
  item.append(dot,text);
  byId("legend-list").append(item);
}

function isUnlocked(index) {
  return index === 0 || completed.has(GAME.sessions[index-1].id);
}

function updateNavigation() {
  for (const [index, button] of sessionButtons.entries()) {
    const session = GAME.sessions[index];
    const done = completed.has(session.id);
    const unlocked = isUnlocked(index);
    button.disabled = !unlocked;
    button.dataset.complete = String(done);
    button.firstElementChild.textContent = done ? "✓" : index+1;
    button.setAttribute("aria-label", "Сеанс " + (index+1) + ". " + session.title
      + (done ? ", пройден" : unlocked ? "" : ", откроется после предыдущего"));
    if (active === index) button.setAttribute("aria-current","step");
    else button.removeAttribute("aria-current");
  }
}

function show(name) {
  screen = name;
  game.dataset.screen = name;
  for (const [key,section] of Object.entries(sections)) section.hidden = name !== key;
  const showingReply = name === "dialogue" || name === "result";
  lastQuestion.hidden = !showingReply;
  sceneStatus.hidden = !showingReply;
  turns.hidden = name !== "dialogue";
}

function selectSession(index, { showGreeting = false } = {}) {
  if (!isUnlocked(index)) return;
  active = index;
  run = null;
  visibleOptions = [];
  speech.hidden = true;
  auraBadge.hidden = true;
  pausePanel.hidden = true;
  const canResume = completed.size > 0 && completed.size < GAME.sessions.length;
  const greetingButton = canResume ? "Продолжить игру" : "Начать игру";
  byId("welcome-title").textContent = showGreeting ? "Елена, с днём рождения!" : GAME.sessions[active].title;
  byId("welcome-copy").textContent = showGreeting
    ? "Три сеанса. В каждом у вас до десяти вопросов, чтобы помочь собеседнику найти свой ответ."
    : "У вас десять вопросов. Первый — «Ну как вы?»";
  byId("welcome-superpower").hidden = !showGreeting;
  byId("start").textContent = showGreeting ? greetingButton : "Начать сеанс";
  sceneRoom.update({mood:"welcome", session:GAME.sessions[active].id, aura:[]});
  updateNavigation();
  show("welcome");
}

function updateScene() {
  lastQuestion.textContent = "Елена · «" + run.question + "»";
  byId("patient-line").textContent = run.answer;
  speech.classList.remove("is-updated");
  speech.hidden = false;
  void speech.offsetWidth;
  speech.classList.add("is-updated");

  const swatches = byId("aura-swatches");
  swatches.replaceChildren();
  const names = run.aura.map((color) => {
    const item = document.createElement("span");
    item.className = "aura-dot";
    item.style.color = GAME.aura[color].color;
    swatches.append(item);
    return GAME.aura[color].name.toLowerCase();
  });
  const joined = names.length > 1 ? names.join(" и ") : names[0] || "";
  byId("aura-label").textContent = joined
    ? joined[0].toUpperCase()+joined.slice(1)+(names.length > 1 ? " ауры" : " аура")
    : "";
  auraBadge.hidden = !names.length;
  sceneRoom.update({
    mood: run.status === "success" ? "success" : "playing",
    session: run.session.id,
    aura: run.aura,
    props: run.prop,
    first: run.used === 1
  });
}

function updateMeter() {
  byId("turn-label").textContent = "Вопрос " + run.used + " из " + GAME.questionLimit;
  const meter = byId("meter");
  meter.replaceChildren();
  meter.setAttribute("aria-valuenow", String(run.used));
  for (let i=0; i<GAME.questionLimit; i++) {
    const segment = document.createElement("i");
    segment.setAttribute("aria-hidden","true");
    if (i < run.used) segment.className = "used";
    meter.append(segment);
  }
}

function showDialogue(focusFirst) {
  updateMeter();
  choices.replaceChildren();
  visibleOptions = randomOrder(optionsFor(run));
  choices.hidden = run.pause;
  pausePanel.hidden = !run.pause;
  for (const [index,option] of visibleOptions.entries()) {
    const button = document.createElement("button");
    const key = document.createElement("span");
    const text = document.createElement("span");
    button.type = "button";
    button.className = "question";
    key.className = "choice-key";
    key.setAttribute("aria-hidden","true");
    key.textContent = "ABCD"[index];
    text.textContent = option.question;
    button.append(key,text);
    button.addEventListener("click", event => pick(index, event.detail === 0));
    choices.append(button);
  }
  show("dialogue");
  if (focusFirst) {
    const focusTarget = run.pause ? byId("end-pause") : choices.firstElementChild;
    focusTarget?.focus({preventScroll:true});
  }
}

function startSession() {
  run = sessionStart(GAME.sessions[active]);
  updateScene();
  showDialogue(false);
}

function showResult() {
  const passed = run.status === "success";
  const isLast = active === GAME.sessions.length-1;
  if (passed) {
    completed.add(run.session.id);
    try {
      localStorage.setItem(saveKey,JSON.stringify([...completed]));
    } catch {
      // The completed sessions still count for this visit.
    }
    updateNavigation();
  }
  byId("result-title").textContent = passed ? "Сеанс пройден" : "Сеанс пока не пройден";
  byId("result-line").textContent = passed
    ? "Задано " + run.used + " из " + GAME.questionLimit + " вопросов. " + run.session.summary
    : "Заданы все десять вопросов. Можно начать разговор заново.";
  byId("epilogue").textContent = passed ? run.session.after : "";
  byId("continue").textContent = passed
    ? isLast ? "Открыть поздравление" : "Следующий сеанс"
    : "Пройти заново";
  byId("replay").hidden = !passed;
  visibleOptions = [];
  show("result");
  sections.result.focus({preventScroll:true});
}

function pick(index, keyboard) {
  if (screen !== "dialogue" || !visibleOptions[index] || busy) return;
  busy = true;
  run = answerQuestion(run, visibleOptions[index]);
  playGameSound(run.status === "success" ? SOUND_EFFECTS.sessionWon : SOUND_EFFECTS.choice);
  updateScene();
  if (run.status === "playing") showDialogue(keyboard);
  else showResult();
  window.setTimeout(() => { busy = false; }, 135);
}

function showLetter() {
  playGameSound(SOUND_EFFECTS.fanfare);
  const [title,...paragraphs] = GAME.birthdayLetter;
  byId("letter-title").textContent = title;
  byId("letter-body").replaceChildren(...paragraphs.map(text => {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    return paragraph;
  }));
  speech.hidden = true;
  auraBadge.hidden = true;
  sceneRoom.update({mood:"birthday", session:null, aura:[]});
  show("letter");
  sections.letter.focus({preventScroll:true});
}

byId("start").addEventListener("click",startSession);
byId("end-pause").addEventListener("click", () => {
  if (!run?.pause) return;
  run = {...run,pause:false};
  showDialogue(true);
});
byId("continue").addEventListener("click", () => {
  if (run.status !== "success") startSession();
  else if (active === GAME.sessions.length-1) showLetter();
  else {
    selectSession(active+1);
    startSession();
  }
});
byId("replay").addEventListener("click",startSession);
byId("back-to-sessions").addEventListener("click", () => selectSession(0));
document.addEventListener("keydown", event => {
  if (screen !== "dialogue" || run.pause || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
  const index = ["Digit1","Digit2","Digit3","Digit4"].indexOf(event.code);
  const letter = ["KeyA","KeyB","KeyC","KeyD"].indexOf(event.code);
  const choice = index >= 0 ? index : letter;
  if (choice >= 0 && visibleOptions[choice]) {
    event.preventDefault();
    pick(choice,true);
  }
});

selectSession(active, { showGreeting: true });
