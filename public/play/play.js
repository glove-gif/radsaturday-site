(function () {
  "use strict";

  // Original retro trivia. No third-party names, characters or trademarks.
  var QUESTIONS = [
    { q: "What do people call a tape of songs they recorded off the radio themselves?", c: ["A mixtape", "A vinyl single", "A cassette album", "A reel"], a: 0 },
    { q: "Which decade is famous for neon, shoulder pads and boomboxes?", c: ["1960s", "1970s", "1980s", "2000s"], a: 2 },
    { q: "What is the 3.5-inch square storage disk, holding about 1.4 megabytes, that came before USB sticks?", c: ["A floppy disk", "A punch card", "A laser disc", "A drum"], a: 0 },
    { q: "How many squares does a standard puzzle cube have on each face?", c: ["4", "6", "9", "12"], a: 2 },
    { q: "What style of music is known for synthesizers, neon grids and sunset art?", c: ["Synthwave", "Polka", "Grunge", "Bluegrass"], a: 0 },
    { q: "Saturday mornings in the 80s and 90s were best known for what?", c: ["Cartoons", "Football", "Live news", "Opera"], a: 0 },
    { q: "What do you call the snowy static on an old analog TV with no signal?", c: ["Noise", "Snow", "Fog", "Haze"], a: 1 },
    { q: "A standard cassette labeled C60 plays for how many minutes in total, both sides together?", c: ["30 minutes", "60 minutes", "90 minutes", "120 minutes"], a: 1 },
    { q: "Which format let families rent movies on tape from a local shop?", c: ["Blu-ray", "VHS", "DVD", "Streaming"], a: 1 },
    { q: "What did an arcade cabinet usually need from you to keep playing?", c: ["A password", "A coin or token", "A library card", "A phone call"], a: 1 },
    { q: "What popular 80s fashion item had padded, wide shoulders?", c: ["Power suit jacket", "Tuxedo", "Kimono", "Poncho"], a: 0 },
    { q: "What were the bright, rounded letters on 1980s posters and cereal boxes often called?", c: ["Bubble letters", "Block serif", "Script", "Stencil"], a: 0 }
  ];


  // Game 2: which came out first? Original years, widely reported dates.
  var ORDER_QUESTIONS = [
    { q: "Which came out FIRST?", c: ["Compact cassette", "VHS tape", "3.5-inch floppy disk", "Audio CD"], a: 0 },
    { q: "Which came out FIRST?", c: ["8-inch floppy disk", "3.5-inch floppy disk", "Audio CD", "VHS tape"], a: 0 },
    { q: "Which came out FIRST?", c: ["Audio CD", "3.5-inch floppy disk", "Color TV broadcasting in the US", "Compact cassette"], a: 2 },
    { q: "Which came out FIRST?", c: ["VHS tape", "Compact cassette", "Audio CD", "3.5-inch floppy disk"], a: 1 }
  ];

  // Game 3: true or fake?
  var TF_QUESTIONS = [
    { q: "The compact cassette was introduced in 1963.", c: ["True", "Fake"], a: 0 },
    { q: "The 3.5-inch floppy disk was introduced in 1981.", c: ["True", "Fake"], a: 0 },
    { q: "A CD could hold about 200 minutes of audio.", c: ["True", "Fake"], a: 1 },
    { q: "A high-density 3.5-inch floppy held about 1.44 megabytes.", c: ["True", "Fake"], a: 0 },
    { q: "Floppy disks had a ceramic core instead of magnetic material.", c: ["True", "Fake"], a: 1 },
    { q: "Cassette tapes could be erased and recorded over.", c: ["True", "Fake"], a: 0 },
    { q: "Regular color TV broadcasts in the US began in 1954.", c: ["True", "Fake"], a: 0 },
    { q: "A standard audio CD holds about 74 minutes of music.", c: ["True", "Fake"], a: 0 }
  ];

  var POINTS = [3, 2, 1];
  var SECONDS = 15;

  var state = { players: [], questions: [], index: 0, scores: {}, timer: null, left: SECONDS, awarded: 0, revealed: false };

  var $ = function (id) { return document.getElementById(id); };

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function show(id) {
    ["setup", "play", "scores"].forEach(function (s) { $(s).hidden = s !== id; });
  }

  function startGame(e) {
    e.preventDefault();
    var names = $("names").value.split("\n").map(function (n) { return n.trim(); }).filter(Boolean);
    var err = $("setupError");
    if (names.length < 2 || names.length > 8) {
      err.textContent = "Add between 2 and 8 players.";
      err.hidden = false;
      return;
    }
    err.hidden = true;
    var count = parseInt($("count").value, 10);
    state.game = document.querySelector('input[name=game]:checked').value;
    state.players = names;
    state.scores = {};
    names.forEach(function (n) { state.scores[n] = 0; });
    var pool = state.game === 'order' ? ORDER_QUESTIONS : state.game === 'tf' ? TF_QUESTIONS : QUESTIONS;
    state.questions = shuffle(pool).slice(0, Math.min(count, pool.length));
    state.index = 0;
    nextQuestion();
  }

  function nextQuestion() {
    if (state.index >= state.questions.length) return finish();
    var item = state.questions[state.index];
    state.revealed = false;
    state.awarded = 0;
    state.left = SECONDS;
    $("progress").textContent = "Question " + (state.index + 1) + " of " + state.questions.length;
    $("question").textContent = item.q;
    var list = $("choices");
    list.innerHTML = "";
    item.c.forEach(function (text) {
      var li = document.createElement("li");
      li.textContent = text;
      list.appendChild(li);
    });
    renderWinners();
    $("revealBtn").hidden = false;
    $("nextBtn").hidden = true;
    $("timer").textContent = state.left;
    clearInterval(state.timer);
    state.timer = setInterval(tick, 1000);
    show("play");
  }

  function tick() {
    state.left -= 1;
    $("timer").textContent = Math.max(state.left, 0);
    if (state.left <= 0) {
      clearInterval(state.timer);
      reveal();
    }
  }

  function renderWinners() {
    var box = $("winners");
    box.innerHTML = "";
    state.players.forEach(function (name) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = name;
      btn.addEventListener("click", function () { award(name, btn); });
      box.appendChild(btn);
    });
  }

  function award(name, btn) {
    if (state.revealed || state.awarded >= POINTS.length || btn.classList.contains("done")) return;
    var pts = POINTS[state.awarded];
    state.scores[name] += pts;
    state.awarded += 1;
    btn.classList.add("done");
    var rank = document.createElement("span");
    rank.className = "rank";
    rank.textContent = " +" + pts;
    btn.appendChild(rank);
  }

  function reveal() {
    if (state.revealed) return;
    state.revealed = true;
    clearInterval(state.timer);
    var item = state.questions[state.index];
    var items = $("choices").children;
    for (var i = 0; i < items.length; i++) {
      if (i === item.a) items[i].classList.add("correct");
    }
    $("revealBtn").hidden = true;
    $("nextBtn").hidden = false;
    $("nextBtn").textContent = state.index + 1 < state.questions.length ? "Next question" : "See scores";
  }

  function next() {
    state.index += 1;
    if (state.index >= state.questions.length) return finish();
    nextQuestion();
  }

  function finish() {
    clearInterval(state.timer);
    var board = $("board");
    board.innerHTML = "";
    Object.keys(state.scores)
      .sort(function (a, b) { return state.scores[b] - state.scores[a]; })
      .forEach(function (name) {
        var li = document.createElement("li");
        li.innerHTML = "<span></span><strong></strong>";
        li.firstChild.textContent = name;
        li.lastChild.textContent = state.scores[name] + " pts";
        board.appendChild(li);
      });
    show("scores");
  }

  $("setupForm").addEventListener("submit", startGame);
  $("revealBtn").addEventListener("click", reveal);
  $("nextBtn").addEventListener("click", next);
  $("againBtn").addEventListener("click", function () { show("setup"); });
})();
