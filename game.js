(function () {
  const $ = id => document.getElementById(id);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const intro = $("screen-intro"), play = $("screen-play"), end = $("screen-end");
  const line = $("line"), choicesBox = $("choices"), after = $("after");
  const tipEl = $("tip"), nextBtn = $("next"), who = $("who");
  const tensionFill = $("tension-fill"), trustFill = $("trust-fill");
  const tensionNum = $("tension-num"), trustNum = $("trust-num");
  const windowEl = $("window");

  let state, index, typingTimer, skipTyping;

  const clamp = n => Math.max(0, Math.min(100, n));
  const fa = n => Number(n).toLocaleString("fa-IR");

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function updateMeters() {
    tensionFill.style.width = state.tension + "%";
    trustFill.style.width = state.trust + "%";
    tensionNum.textContent = fa(state.tension);
    trustNum.textContent = fa(state.trust);
    windowEl.classList.toggle("shake", state.tension >= 70 && !reduce);
  }

  // نمایش متن حرف‌به‌حرف؛ با کلیک روی متن، کامل می‌شود
  function typeText(text, done) {
    clearInterval(typingTimer);
    line.textContent = "";
    if (reduce) { line.textContent = text; done(); return; }
    let i = 0;
    skipTyping = () => {
      clearInterval(typingTimer);
      line.textContent = text;
      skipTyping = null;
      done();
    };
    typingTimer = setInterval(() => {
      i++;
      line.textContent = text.slice(0, i);
      if (i >= text.length) {
        clearInterval(typingTimer);
        skipTyping = null;
        done();
      }
    }, 28);
  }
  line.addEventListener("click", () => { if (skipTyping) skipTyping(); });

  function startGame() {
    state = { tension: gameInfo.startTension, trust: gameInfo.startTrust };
    index = 0;
    intro.hidden = true; end.hidden = true; play.hidden = false;
    updateMeters();
    showScene();
  }

  function showScene() {
    const scene = scenes[index];
    after.hidden = true;
    choicesBox.innerHTML = "";
    who.textContent = "ربایند";
    typeText(scene.claim, showChoices);
  }

  function showChoices() {
    const scene = scenes[index];
    choicesBox.innerHTML = "";
    shuffle(scene.choices).forEach(c => {
      const b = document.createElement("button");
      b.className = "choice";
      b.textContent = c.text;
      b.addEventListener("click", () => choose(c));
      choicesBox.append(b);
    });
  }

  function choose(c) {
    choicesBox.innerHTML = "";
    state.trust = clamp(state.trust + c.trust);
    state.tension = clamp(state.tension + c.tension);
    updateMeters();
    who.textContent = "ربایند";
    typeText(c.reply, () => {
      tipEl.textContent = "نکته: " + c.tip;
      after.hidden = false;
      nextBtn.textContent = index === scenes.length - 1 ? "پایان گفت‌وگو" : "ادامه";
      nextBtn.focus();
    });
  }

  nextBtn.addEventListener("click", () => {
    if (state.tension >= gameInfo.failTension) return finish("fail");
    index++;
    if (index >= scenes.length) {
      return finish(state.trust >= gameInfo.winTrust ? "good" : "neutral");
    }
    showScene();
  });

  function finish(kind) {
    const e = endings[kind];
    play.hidden = true; end.hidden = false;
    end.className = "end " + kind;
    $("end-title").textContent = e.title;
    $("end-text").textContent = e.text;
    $("end-stats").textContent =
      "اعتماد: " + fa(state.trust) + " از ۱۰۰   |   تنش: " + fa(state.tension) + " از ۱۰۰";
    windowEl.classList.remove("shake");
    window.scrollTo({ top: 0 });
  }

  $("start").addEventListener("click", startGame);
  $("retry").addEventListener("click", startGame);

  $("game-title").textContent = gameInfo.title;
  $("game-intro").textContent = gameInfo.intro;
  $("age-note").textContent = gameInfo.ageNote;
})();
