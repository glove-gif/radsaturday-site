// Shared realtime room layer for Rad Saturday Game Night.
// A room is a Supabase Realtime channel named by its 4-letter code. The TV host is the
// authority for game state; phones send their own answers and join requests.
(function () {
  const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O, so codes read cleanly

  function makeCode() {
    let s = "";
    for (let i = 0; i < 4; i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    return s;
  }

  function cleanCode(raw) {
    return String(raw || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  }

  function client() {
    const { supabaseUrl, supabaseKey } = window.NIGHT;
    return supabase.createClient(supabaseUrl, supabaseKey, {
      realtime: { params: { eventsPerSecond: 20 } },
      auth: { persistSession: false }
    });
  }

  // Joins a room. role is "host" or "player". handlers.onMessage receives every message
  // sent on the room's "msg" event by the other side. Returns { send, leave }.
  function connect(code, role, handlers) {
    const sb = client();
    const channel = sb.channel("room:" + code, {
      config: { broadcast: { self: false, ack: false } }
    });
    channel.on("broadcast", { event: "msg" }, ({ payload }) => {
      if (handlers.onMessage) handlers.onMessage(payload);
    });
    channel.subscribe((status) => {
      if (handlers.onStatus) handlers.onStatus(status);
    });
    return {
      send(payload) {
        return channel.send({ type: "broadcast", event: "msg", payload: Object.assign({ from: role }, payload) });
      },
      leave() {
        sb.removeChannel(channel);
      }
    };
  }

  window.NightRoom = { makeCode, cleanCode, connect };
})();
