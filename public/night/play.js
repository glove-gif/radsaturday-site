// Phone side of Game Night. The phone shows what the host sends, and sends back only
// the player's own answers, votes, guesses and drawing strokes.
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => { const d = document.createElement("div"); d.textContent = String(s); return d.innerHTML; };

  let myId = sessionStorage.getItem("night-player-id");
  if (!myId) { myId = Math.random().toString(36).slice(2, 12); sessionStorage.setItem("night-player-id", myId); }

  let room = null;
  let state = { phase: "lobby" };
  let myName = "";
  let myScore = 0;
  let myWord = null;
  let joined = false;
  let drawing = false;
  let stroke = [];
  let lastSent = 0;
  let sentRound = -1;

  function send(payload) { if (room) room.send(Object.assign({ id: myId }, payload)); }

  function show(html) { $("screen").innerHTML = html; }
  function header() { return '<p class="score">Your night points: <b>' + myScore + "</b></p>"; }

  function render() {
    if (!joined) return;
    if (state.phase === "lobby") return show(header() + '<p class="big">You&rsquo;re in. Look at the TV.</p>');
    if (state.phase === "question") return renderTrivia();
    if (state.phase === "write") return renderWrite();
    if (state.phase === "vote") return renderVote();
    if (state.phase === "draw") return renderDraw();
    if (state.phase === "reveal") return show(header() + '<p class="big">Look at the TV.</p>');
    if (state.phase === "scores") return show(header() + '<p class="big">Night over. Thanks for playing!</p>');
  }

  function renderTrivia() {
    const letters = ["A", "B", "C", "D"];
    show(header() + '<p class="kicker">Cassette Quiz · round ' + state.round + " of " + state.total + "</p>" +
      '<p class="prompt">' + esc(state.prompt) + "</p>" +
      '<div class="answers">' + state.choices.map((c, i) =>
        '<button class="pick" data-value="' + i + '">' + letters[i] + " · " + esc(c) + "</button>").join("") + "</div>");
    bindPick("answer", (v) => Number(v), "round");
  }

  function renderWrite() {
    const trivia = state.game === "mic" ? "Mic Check" : "Odd One Out";
    show(header() + '<p class="kicker">' + trivia + "</p>" +
      '<p class="prompt">' + esc(state.prompt) + "</p>" +
      '<form id="writeForm"><textarea id="writeText" maxlength="80" rows="3" placeholder="' +
      (state.game === "mic" ? "Make it funny" : "Make it sound true") + '"></textarea><button type="submit">Send</button></form>' +
      '<p id="sent" class="small"></p>');
    $("writeForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const text = $("writeText").value.trim();
      if (!text) return;
      send({ t: "answer", round: state.round, value: text });
      $("sent").textContent = "Sent. Watch the TV.";
      $("writeForm").hidden = true;
    });
  }

  function renderVote() {
    if (state.game === "mic") {
      const pair = state.pair || [];
      const mine = pair.some((p) => p.id === myId);
      show(header() + '<p class="kicker">Mic Check · vote</p>' +
        (mine ? '<p class="prompt">You are in this one. Sit tight.</p>' :
          '<div class="answers">' + pair.map((p) => '<button class="pick" data-value="' + esc(p.id) + '">' + esc(p.text) + "</button>").join("") + "</div>"));
      if (!mine) bindPick("answer", (v) => v, "round");
      return;
    }
    const options = state.options || [];
    show(header() + '<p class="kicker">Odd One Out · find the truth</p><p class="prompt">' + esc(state.prompt) + "</p>" +
      '<div class="answers">' + options.map((o) => {
        const own = o.author === myId;
        return '<button class="pick" data-value="' + esc(o.key) + '"' + (own ? " disabled" : "") + ">" + esc(o.text) + (own ? " (yours)" : "") + "</button>";
      }).join("") + "</div>");
    bindPick("answer", (v) => v, "round");
  }

  function bindPick(event, convert, roundKey) {
    document.querySelectorAll("button.pick").forEach((b) => {
      b.addEventListener("click", () => {
        if (b.disabled) return;
        const value = convert(b.dataset.value);
        send({ t: event, round: state[roundKey], value: value });
        document.querySelectorAll("button.pick").forEach((x) => (x.disabled = true));
        b.classList.add("chosen");
      });
    });
  }

  function renderDraw() {
    const artist = state.artistId === myId;
    if (artist) {
      show(header() + '<p class="kicker">Pixel Sketch · you draw</p><p class="prompt">Draw: <b id="word">' + esc(myWord || "…") + "</b></p>" +
        '<canvas id="pad" width="600" height="400"></canvas><p class="small">One finger. No letters or numbers.</p>');
      setupPad();
      return;
    }
    show(header() + '<p class="kicker">Pixel Sketch · guess</p><p class="prompt">' + esc(state.artistName || "Someone") + " is drawing.</p>" +
      '<form id="guessForm"><input id="guessText" maxlength="30" autocomplete="off" placeholder="Your guess"><button type="submit">Guess</button></form>' +
      '<p id="guessNote" class="small"></p>');
    $("guessForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const text = $("guessText").value.trim();
      if (!text) return;
      send({ t: "guess", text: text });
      $("guessText").value = "";
    });
  }

  function setupPad() {
    const c = $("pad");
    const x = c.getContext("2d");
    x.lineCap = "round"; x.lineWidth = 6; x.strokeStyle = "#ff2d95";
    const pt = (e) => {
      const r = c.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      return [(t.clientX - r.left) / r.width, (t.clientY - r.top) / r.height];
    };
    const down = (e) => { e.preventDefault(); drawing = true; stroke = [pt(e)]; };
    const move = (e) => {
      if (!drawing) return; e.preventDefault();
      const p = pt(e); stroke.push(p);
      const prev = stroke[stroke.length - 2];
      x.beginPath(); x.moveTo(prev[0] * c.width, prev[1] * c.height); x.lineTo(p[0] * c.width, p[1] * c.height); x.stroke();
      const now = Date.now();
      if (now - lastSent > 120) { send({ t: "stroke", pts: stroke.slice(-20) }); lastSent = now; }
    };
    const up = () => { if (!drawing) return; drawing = false; send({ t: "stroke", pts: stroke.slice(-20), end: true }); stroke = []; };
    c.addEventListener("pointerdown", down); c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up); c.addEventListener("pointerleave", up);
    c.style.touchAction = "none";
  }

  function onMessage(msg) {
    if (msg.t === "roster" && Array.isArray(msg.players) && msg.players.some((p) => p.id === myId)) {
      const me = msg.players.find((p) => p.id === myId); myName = me ? me.name : myName;
      if (!joined) { joined = true; $("joinForm").hidden = true; render(); }
    }
    if (msg.t === "full" && msg.to === myId) { $("err").textContent = "That room is full."; }
    if (msg.t === "scores" && Array.isArray(msg.scores)) {
      const me = msg.scores.find((p) => p.id === myId); if (me) myScore = me.score;
      if (joined) render();
    }
    if (msg.t === "state") { state = msg; if (msg.phase !== "draw") { myWord = null; } if (joined) render(); }
    if (msg.t === "word" && msg.to === myId) { myWord = msg.word; if (joined) render(); }
    if (msg.t === "guessed" && msg.to === myId) { const n = $("guessNote"); if (n) n.textContent = msg.points ? "Correct! +" + msg.points : "Correct, but the points are gone."; }
  }

  $("joinForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const code = NightRoom.cleanCode($("code").value);
    const name = $("name").value.trim().slice(0, 20);
    if (code.length !== 4) { $("err").textContent = "Room codes have 4 letters."; return; }
    if (!name) { $("err").textContent = "Add a name."; return; }
    $("err").textContent = "Joining…";
    if (room) room.leave();
    room = NightRoom.connect(code, "player", {
      onStatus(status) {
        if (status === "SUBSCRIBED") send({ t: "join", name: name });
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") $("err").textContent = "Could not reach that room. Check the code.";
      },
      onMessage: onMessage
    });
  });

  const prefill = NightRoom.cleanCode(new URLSearchParams(location.search).get("code"));
  if (prefill) $("code").value = prefill;
})();
