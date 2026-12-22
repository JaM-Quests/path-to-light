const gameAudio = document.getElementById("game-audio");

function playGameSound(clip) {
  try {
    const session = navigator.audioSession;
    if (session && session.type !== "playback") session.type = "playback";
  } catch {
    // The audio element can still play with the browser's default audio session.
  }

  try {
    if (gameAudio.getAttribute("src") === clip) gameAudio.currentTime = 0;
    else gameAudio.src = clip;
    gameAudio.play()?.catch(() => {});
  } catch {
    // Audio may be unavailable, but the game can continue.
  }
}
