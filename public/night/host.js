// TV host for Game Night. The host owns the game: it deals questions, collects answers from
// phones, decides points and tells every phone what to show next.
(function () {
  const C = window.NIGHT_CONTENT;
  const MAX_PLAYERS = 30;
  const code = NightRoom.makeCode();
  const $ = (id) => document.getElementById(id);
  const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

  let players = [];            // { id, name, score }
  let game = null;             // "trivia" | "mic" | "odd" | "sketch"
  let phase = "lobby";
  let round = 0;
  let total = 0;
  let deck = [];
  let answers = {};            // id -> value for the current question
  let timer = null;
  let endsAt = 0;
  let room;

  $("code").textContent = code;
  $("joinUrl").textContent = location.origin + "/night/join?code=" + code;

  function scoreOf(id) { return players.find((p) => p.id === id); }
  function addPoints(id, n) { const p = scoreOf(id); if (p && n) p.score += n; }
  function send(payload) { room.send(payload); }
  function broadcastRoster() {
    send({ t: "roster", players: players.map((p) => ({ id: p.id, name: p.name })) });
  }
  function broadcastScores() {
    send({ t: "scores", scores: players.map((p) => ({ id: p.id, name: p.name, score: p.score })) });
  }
  function setState(s) {
    phase = s.phase;
    send(Object.assign({ t: "state", game: game, round: round, total: total }, s));
    render();
  }
  function clearTimer() { if (timer) { clearTimeout(timer); timer = null; } }
  function startClock(seconds, onEnd) {
    clearTimer();
    endsAt = Date.now() + seconds * 1000;
    timer = setTimeout(() => { timer = null; onEnd(); }, seconds * 1000);
  }

  // ---- rendering on the TV --------------------------------------------------------
  function render() {
    $("count").textContent = players.length + (players.length === 1 ? " player" : " players");
    const list = $("roster");
    list.innerHTML = "";
    players.forEach((p) => { const li = document.createElement("li"); li.textContent = p.name + " · " + p.score; list.appendChild(li); });
    $("lobby").hidden = phase !== "lobby";
    $("stage").hidden = phase === "lobby";
    $("nowPlaying").textContent = game ? ({ trivia: "Cassette Quiz", mic: "Mic Check", odd: "Odd One Out", sketch: "Pixel Sketch" })[game] + " · round " + round + " of " + total : "";
  }

  function setStage(html) { $("stage").innerHTML = html; }
  function esc(s) { const d = document.createElement("div"); d.textContent = String(s); return d.innerHTML; }

  // ---- lobby --------------------------------------------------------------------
  function join(msg) {
    if (players.some((p) => p.id === msg.id)) { broadcastRoster(); return; }
    if (players.length >= MAX_PLAYERS) { send({ t: "full", to: msg.id }); return; }
    players.push({ id: String(msg.id).slice(0, 40), name: String(msg.name).slice(0, 20), score: 0 });
    render(); broadcastRoster();
  }

  function startGame(kind) {
    if (!window.RS_UNLOCKED) { $("warn").textContent = "Buy Game Volume 1 or enter an unlock code first."; return; }
    const need = kind === "mic" ? 3 : 2; // Mic Check votes need a third player to vote
    if (players.length < need) { $("warn").textContent = "Need at least " + need + " phones to start this one."; return; }
    clearTimer();
    game = kind; round = 0; players.forEach((p) => (p.score = 0));
    if (kind === "trivia") { deck = shuffle(C.trivia).slice(0, 10); total = deck.length; nextTrivia(); }
    if (kind === "mic") { deck = shuffle(C.mic).slice(0, 4); total = deck.length; nextMic(); }
    if (kind === "odd") { deck = shuffle(C.facts).slice(0, 4); total = deck.length; nextOdd(); }
    if (kind === "sketch") { deck = shuffle(players.map((p) => p.id)); total = deck.length; nextSketch(); }
    $("warn").textContent = "";
  }

  // ---- Cassette Quiz (trivia) ---------------------------------------------------
  function nextTrivia() {
    round++;
    if (round > total) return finish();
    const q = deck[round - 1];
    answers = {}; order = [];
    setState({ phase: "question", prompt: q.q, choices: q.choices, seconds: 15, endsAt: 0 });
    endsAt = Date.now() + 15000;
    setStage(triviaStage(q, null));
    startClock(15, revealTrivia);
  }
  let order = [];
  function revealTrivia() {
    clearTimer();
    const q = deck[round - 1];
    const correct = order.filter((id) => answers[id] === q.answer);
    [3, 2, 1].forEach((pts, i) => { if (correct[i]) addPoints(correct[i], pts); });
    setState({ phase: "reveal", prompt: q.q, choices: q.choices, answer: q.answer });
    broadcastScores();
    setStage(triviaStage(q, q.answer));
    startClock(6, nextTrivia);
  }
  function triviaStage(q, reveal) {
    const letters = ["A", "B", "C", "D"];
    return '<p class="kicker">Cassette Quiz</p><h2>' + esc(q.q) + "</h2>" +
      '<ol class="choices">' + q.choices.map((c, i) =>
        '<li class="' + (reveal === i ? "right" : "") + '"><b>' + letters[i] + "</b> " + esc(c) + "</li>").join("") + "</ol>";
  }

  // ---- Mic Check (write and vote) ---------------------------------------------
  let writes = {};
  let matchups = [];
  function nextMic() {
    round++;
    if (round > total) return finish();
    writes = {};
    const prompt = deck[round - 1];
    setState({ phase: "write", prompt: prompt, seconds: 45 });
    setStage('<p class="kicker">Mic Check</p><h2>' + esc(prompt) + "</h2><p>Write your funniest answer on your phone.</p>");
    startClock(45, startMicVotes);
  }
  function startMicVotes() {
    clearTimer();
    const ids = shuffle(Object.keys(writes));
    matchups = [];
    for (let i = 0; i + 1 < ids.length; i += 2) matchups.push([ids[i], ids[i + 1]]);
    // With an odd number of writers, the last one would never be voted on. Pair them with the first.
    if (ids.length % 2 === 1 && ids.length > 1) matchups.push([ids[ids.length - 1], ids[0]]);
    if (!matchups.length) { if (ids.length === 1) addPoints(ids[0], 1); return setTimeout(nextMic, 2000); }
    runMatchup(0);
  }
  let currentPair = [];
  function runMatchup(i) {
    if (i >= matchups.length) return setTimeout(nextMic, 2000);
    const [a, b] = matchups[i];
    currentPair = [a, b];
    votes = {};
    const pair = [{ id: a, text: writes[a] }, { id: b, text: writes[b] }];
    setState({ phase: "vote", pair: pair.map((x) => ({ id: x.id, text: x.text })), seconds: 15 });
    setStage('<p class="kicker">Mic Check · vote</p><h2>' + esc(pair[0].text) + '</h2><p class="vs">vs</p><h2>' + esc(pair[1].text) + "</h2>");
    startClock(15, () => {
      clearTimer();
      let va = 0, vb = 0;
      Object.keys(votes).forEach((voter) => { if (votes[voter] === a) va++; else if (votes[voter] === b) vb++; });
      addPoints(a, va); addPoints(b, vb);
      broadcastScores();
      setTimeout(() => runMatchup(i + 1), 4000);
    });
  }
  let votes = {};

  // ---- Odd One Out (bluffing) ----------------------------------------------------
  let fakes = {};
  let oddOptions = [];
  function nextOdd() {
    round++;
    if (round > total) return finish();
    const f = deck[round - 1];
    fakes = {};
    setState({ phase: "write", prompt: f.fact, seconds: 45 });
    setStage('<p class="kicker">Odd One Out</p><h2>' + esc(f.fact) + "</h2><p>Type a fake that sounds true.</p>");
    startClock(45, startOddVote);
  }
  function startOddVote() {
    clearTimer();
    const f = deck[round - 1];
    const normal = (s) => String(s).trim().toLowerCase();
    const seen = {};
    seen[normal(f.truth)] = true;
    const items = [{ id: "truth", text: f.truth, author: null }];
    Object.keys(fakes).forEach((id) => {
      const key = normal(fakes[id]);
      if (key && !seen[key]) { seen[key] = true; items.push({ id: "fake:" + id, text: fakes[id], author: id }); }
    });
    oddOptions = shuffle(items);
    votes = {};
    setState({ phase: "vote", prompt: f.fact, options: oddOptions.map((o) => ({ key: o.id, text: o.text, author: o.author })), seconds: 20 });
    setStage('<p class="kicker">Odd One Out · find the truth</p><h2>' + esc(f.fact) + "</h2>" +
      '<ol class="choices">' + oddOptions.map((o, i) => "<li><b>" + (i + 1) + "</b> " + esc(o.text) + "</li>").join("") + "</ol>");
    startClock(20, revealOdd);
  }
  function revealOdd() {
    clearTimer();
    const f = deck[round - 1];
    Object.keys(votes).forEach((voter) => {
      const pick = oddOptions.find((o) => o.id === votes[voter]);
      if (!pick) return;
      if (pick.id === "truth") addPoints(voter, 2);
      else if (pick.author) addPoints(pick.author, 1);
    });
    setState({ phase: "reveal", prompt: f.fact, truth: f.truth });
    broadcastScores();
    setStage('<p class="kicker">Odd One Out · the truth</p><h2>' + esc(f.fact).replace("____", "<u>" + esc(f.truth) + "</u>") + "</h2>");
    startClock(7, nextOdd);
  }

  // ---- Pixel Sketch (drawing) ------------------------------------------------------
  let artistId = null;
  let sketchWord = "";
  let correctOrder = [];
  function nextSketch() {
    round++;
    if (round > total) return finish();
    artistId = deck[round - 1];
    sketchWord = C.words[Math.floor(Math.random() * C.words.length)];
    correctOrder = [];
    clearCanvas();
    const artist = scoreOf(artistId);
    setState({ phase: "draw", artistId: artistId, artistName: artist ? artist.name : "", seconds: 60 });
    send({ t: "word", to: artistId, word: sketchWord });
    setStage('<p class="kicker">Pixel Sketch</p><h2>' + esc(artist ? artist.name : "Artist") + " is drawing</h2><p>Guess on your phone.</p><canvas id=\"board\" width=\"960\" height=\"540\"></canvas>");
    startClock(60, endSketch);
  }
  function endSketch() {
    clearTimer();
    const correct = correctOrder.length > 0;
    if (correct) addPoints(artistId, 1);
    setState({ phase: "reveal", word: sketchWord, artistName: (scoreOf(artistId) || {}).name || "" });
    broadcastScores();
    setStage('<p class="kicker">Pixel Sketch</p><h2>It was: ' + esc(sketchWord) + "</h2>");
    startClock(6, nextSketch);
  }
  function clearCanvas() { const c = $("board"); if (c) { const x = c.getContext("2d"); x.clearRect(0, 0, c.width, c.height); } }
  function drawStroke(pts, end) {
    const c = $("board"); if (!c || !pts) return;
    const x = c.getContext("2d");
    x.strokeStyle = "#ff2d95"; x.lineWidth = 8; x.lineCap = "round";
    x.beginPath();
    pts.forEach((p, i) => { const px = p[0] * c.width, py = p[1] * c.height; if (i === 0) x.moveTo(px, py); else x.lineTo(px, py); });
    x.stroke();
  }

  let finishToken = 0;
  function finish() {
    clearTimer();
    setState({ phase: "scores" });
    broadcastScores();
    const sorted = players.slice().sort((a, b) => b.score - a.score);
    setStage('<p class="kicker">Night points</p><ol class="choices">' + sorted.map((p) => "<li>" + esc(p.name) + " <b>" + p.score + "</b></li>").join("") + "</ol>");
    game = null; round = 0;
    const done = ++finishToken;
    setTimeout(() => { if (done === finishToken && phase === "scores") { phase = "lobby"; setState({ phase: "lobby" }); render(); } }, 15000);
  }

  // ---- messages from phones ----------------------------------------------------------
  function onMessage(msg) {
    if (msg.t === "join" && msg.id && msg.name) return join(msg);
    if (msg.t === "answer" && msg.id) {
      if (game === "trivia" && phase === "question" && msg.round === round && scoreOf(msg.id) && answers[msg.id] === undefined) {
        const v = Number(msg.value);
        if (v >= 0 && v <= 3) { answers[msg.id] = v; order.push(msg.id); if (order.length === players.length) revealTrivia(); }
      }
      if (game === "mic" && phase === "write" && msg.round === round && typeof msg.value === "string" && scoreOf(msg.id) && writes[msg.id] === undefined) {
        writes[msg.id] = msg.value.trim().slice(0, 80);
      }
      if (game === "mic" && phase === "vote" && scoreOf(msg.id) && votes[msg.id] === undefined) {
        if (currentPair.indexOf(msg.value) >= 0 && currentPair.indexOf(msg.id) < 0) votes[msg.id] = msg.value;
      }
      if (game === "odd" && phase === "write" && msg.round === round && typeof msg.value === "string" && scoreOf(msg.id) && msg.id !== undefined) {
        if (fakes[msg.id] === undefined) fakes[msg.id] = msg.value.trim().slice(0, 80);
      }
      if (game === "odd" && phase === "vote" && scoreOf(msg.id) && votes[msg.id] === undefined) {
        const pick = oddOptions.find((o) => o.id === msg.value);
        if (pick && pick.author !== msg.id) votes[msg.id] = msg.value;
      }
    }
    if (msg.t === "guess" && game === "sketch" && phase === "draw" && scoreOf(msg.id) && msg.id !== artistId) {
      const g = String(msg.text || "").trim().toLowerCase();
      if (g && g === sketchWord.toLowerCase() && correctOrder.indexOf(msg.id) < 0) {
        correctOrder.push(msg.id);
        const pts = [3, 2, 1][correctOrder.length - 1];
        if (pts) addPoints(msg.id, pts);
        send({ t: "guessed", to: msg.id, points: pts || 0 });
        broadcastScores();
        if (correctOrder.length >= 3 || correctOrder.length >= players.length - 1) endSketch();
      }
    }
    if (msg.t === "stroke" && game === "sketch" && phase === "draw" && msg.id === artistId && Array.isArray(msg.pts)) {
      drawStroke(msg.pts, msg.end);
      send({ t: "stroke", pts: msg.pts, end: msg.end });
    }
  }

  // ---- controls -----------------------------------------------------------------------
  document.querySelectorAll("[data-game]").forEach((b) => b.addEventListener("click", () => startGame(b.dataset.game)));
  $("skip").addEventListener("click", () => {
    if (phase === "question") revealTrivia();
    else if (phase === "write" && game === "mic") startMicVotes();
    else if (phase === "write" && game === "odd") startOddVote();
    else if (phase === "vote" && game === "odd") revealOdd();
    else if (phase === "draw") endSketch();
  });
  $("end").addEventListener("click", () => { clearTimer(); finish(); });

  room = NightRoom.connect(code, "host", {
    onStatus(status) {
      $("conn").textContent = status === "SUBSCRIBED" ? "Live. Room is open." : "Connecting… (" + status + ")";
    },
    onMessage: onMessage
  });
  render();
})();
