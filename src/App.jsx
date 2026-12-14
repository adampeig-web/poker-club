
import React, { useEffect, useState } from "react";
import { supabase } from "./supabase";

const styles = {
  page: { minHeight: "100vh", background: "#101411", color: "#f3f5f3", fontFamily: "Inter, Arial, sans-serif", padding: "28px 18px" },
  wrap: { maxWidth: 1050, margin: "0 auto" },
  panel: { background: "#1b211d", border: "1px solid #303a33", borderRadius: 14, padding: 20, marginBottom: 18 },
  input: { width: "100%", boxSizing: "border-box", padding: 12, marginTop: 7, marginBottom: 12, borderRadius: 8, border: "1px solid #465148", background: "#101612", color: "white" },
  button: { padding: "11px 16px", borderRadius: 8, border: 0, background: "#b9f36b", color: "#17200f", fontWeight: 700, cursor: "pointer" },
  secondary: { padding: "9px 13px", borderRadius: 8, border: "1px solid #465148", background: "transparent", color: "white", cursor: "pointer" },
  muted: { color: "#a5b0a7", fontSize: 14 },
};

export default function App() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [tab, setTab] = useState("games");
  const [players, setPlayers] = useState([]);
  const [games, setGames] = useState([]);
  const [playerName, setPlayerName] = useState("");

  const [gameName, setGameName] = useState("");
  const [gameDate, setGameDate] = useState(new Date().toISOString().slice(0, 10));
  const [entryFee, setEntryFee] = useState("10");
  const [rebuyFee, setRebuyFee] = useState("10");
  const [selectedPlayers, setSelectedPlayers] = useState([]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setError(error.message);
      setSession(data.session);
      setChecking(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) loadData();
  }, [session]);

  async function loadData() {
    setBusy(true);
    setError("");

    const [playersResult, gamesResult] = await Promise.all([
      supabase.from("players").select("*").eq("active", true).order("name"),
      supabase.from("games").select("*").order("played_at", { ascending: false }),
    ]);

    if (playersResult.error) setError(playersResult.error.message);
    else setPlayers(playersResult.data || []);

    if (gamesResult.error) setError(gamesResult.error.message);
    else setGames(gamesResult.data || []);

    setBusy(false);
  }

  async function login(event) {
    event.preventDefault();
    setBusy(true);
    setError("");

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) setError(error.message);
    else setSession(data.session);

    setBusy(false);
  }

  async function logout() {
    await supabase.auth.signOut();
    setSession(null);
    setPlayers([]);
    setGames([]);
  }

  async function addPlayer(event) {
    event.preventDefault();
    if (!playerName.trim()) return;

    setBusy(true);
    setError("");

    const { error } = await supabase.from("players").insert({
      name: playerName.trim(),
      active: true,
    });

    if (error) setError(error.message);
    else {
      setPlayerName("");
      await loadData();
    }
    setBusy(false);
  }

  async function removePlayer(id) {
    if (!window.confirm("Vols desactivar aquest jugador?")) return;

    const { error } = await supabase
      .from("players")
      .update({ active: false })
      .eq("id", id);

    if (error) setError(error.message);
    else await loadData();
  }

  function togglePlayer(id) {
    setSelectedPlayers((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }

  async function createGame(event) {
    event.preventDefault();
    if (!gameName.trim()) return setError("Posa un nom a la partida.");
    if (selectedPlayers.length < 2) return setError("Selecciona com a mínim dos jugadors.");
    if (Number(entryFee) < 0 || Number(rebuyFee) < 0) return setError("Les entrades no poden ser negatives.");

    setBusy(true);
    setError("");

    const { data: game, error: gameError } = await supabase
      .from("games")
      .insert({
        name: gameName.trim(),
        played_at: gameDate,
        entry_fee: Number(entryFee),
        rebuy_fee: Number(rebuyFee),
        status: "registrada",
      })
      .select()
      .single();

    if (gameError) {
      setError(gameError.message);
      setBusy(false);
      return;
    }

    const rows = selectedPlayers.map((playerId) => ({
      game_id: game.id,
      player_id: playerId,
      buyins: 1,
      rebuys: 0,
      cashout: 0,
    }));

    const { error: participantsError } = await supabase
      .from("game_players")
      .insert(rows);

    if (participantsError) {
      setError("La partida s'ha creat, però no s'han pogut afegir els jugadors: " + participantsError.message);
    } else {
      setGameName("");
      setSelectedPlayers([]);
      setTab("games");
      await loadData();
    }

    setBusy(false);
  }

  if (checking) {
    return <main style={styles.page}><div style={styles.wrap}>Carregant Poker Club...</div></main>;
  }

  if (!session) {
    return (
      <main style={{ ...styles.page, display: "grid", placeItems: "center" }}>
        <form onSubmit={login} style={{ ...styles.panel, width: "min(390px, 100%)", boxSizing: "border-box" }}>
          <div style={{ fontSize: 13, letterSpacing: 3, color: "#b9f36b", fontWeight: 800 }}>POKER CLUB</div>
          <h1 style={{ marginBottom: 6 }}>Benvingut!</h1>
          <p style={styles.muted}>Inicia sessió per entrar al club.</p>

          <label>Correu electrònic</label>
          <input style={styles.input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />

          <label>Contrasenya</label>
          <input style={styles.input} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />

          {error && <p style={{ color: "#ff8989" }}>{error}</p>}
          <button style={{ ...styles.button, width: "100%" }} disabled={busy}>
            {busy ? "Entrant..." : "Entrar al club"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <div style={styles.wrap}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 28 }}>
          <div>
            <div style={{ color: "#b9f36b", letterSpacing: 3, fontSize: 12, fontWeight: 800 }}>POKER CLUB</div>
            <h1 style={{ margin: "6px 0" }}>El nostre club</h1>
            <p style={styles.muted}>Partides, jugadors i comptes clars.</p>
          </div>
          <button style={styles.secondary} onClick={logout}>Sortir</button>
        </header>

        <nav style={{ display: "flex", gap: 9, marginBottom: 20, flexWrap: "wrap" }}>
          <button style={tab === "games" ? styles.button : styles.secondary} onClick={() => setTab("games")}>Partides</button>
          <button style={tab === "new" ? styles.button : styles.secondary} onClick={() => setTab("new")}>Nova partida</button>
          <button style={tab === "players" ? styles.button : styles.secondary} onClick={() => setTab("players")}>Jugadors</button>
        </nav>

        {error && (
          <div style={{ ...styles.panel, color: "#ff9999" }}>
            {error}
            <button style={{ ...styles.secondary, marginLeft: 12 }} onClick={() => setError("")}>Tancar</button>
          </div>
        )}

        {tab === "games" && (
          <>
            <section style={styles.panel}>
              <h2 style={{ marginTop: 0 }}>Partides registrades</h2>
              <p style={styles.muted}>{games.length} partides · {players.length} jugadors actius</p>
              {busy && <p style={styles.muted}>Carregant...</p>}
              {!games.length && <p style={styles.muted}>Encara no hi ha cap partida. Crea'n una per començar!</p>}

              {games.map((game) => (
                <div key={game.id} style={{ borderTop: "1px solid #354037", padding: "14px 0" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                    <div>
                      <strong>{game.name}</strong>
                      <div style={styles.muted}>{game.played_at} · Entrada: {Number(game.entry_fee).toFixed(2)} € · Recompra: {Number(game.rebuy_fee).toFixed(2)} €</div>
                    </div>
                    <span style={{ color: "#b9f36b", fontSize: 13 }}>{game.status}</span>
                  </div>
                </div>
              ))}
            </section>
          </>
        )}

        {tab === "players" && (
          <section style={styles.panel}>
            <h2 style={{ marginTop: 0 }}>Jugadors</h2>
            <form onSubmit={addPlayer}>
              <label>Afegir jugador</label>
              <div style={{ display: "flex", gap: 9 }}>
                <input style={{ ...styles.input, marginBottom: 0 }} value={playerName} onChange={(e) => setPlayerName(e.target.value)} placeholder="Nom del jugador" />
                <button style={styles.button} disabled={busy}>Afegir</button>
              </div>
            </form>

            <div style={{ marginTop: 20 }}>
              {players.map((player) => (
                <div key={player.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderTop: "1px solid #354037" }}>
                  <strong>{player.name}</strong>
                  <button style={styles.secondary} onClick={() => removePlayer(player.id)}>Desactivar</button>
                </div>
              ))}
              {!players.length && <p style={styles.muted}>Encara no hi ha jugadors.</p>}
            </div>
          </section>
        )}

        {tab === "new" && (
          <section style={styles.panel}>
            <h2 style={{ marginTop: 0 }}>Crear partida</h2>
            <form onSubmit={createGame}>
              <label>Nom de la partida</label>
              <input style={styles.input} value={gameName} onChange={(e) => setGameName(e.target.value)} placeholder="Ex. Poker de dissabte" required />

              <label>Data</label>
              <input style={styles.input} type="date" value={gameDate} onChange={(e) => setGameDate(e.target.value)} required />

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label>Preu entrada (€)</label>
                  <input style={styles.input} type="number" min="0" step="0.01" value={entryFee} onChange={(e) => setEntryFee(e.target.value)} required />
                </div>
                <div>
                  <label>Preu recompra (€)</label>
                  <input style={styles.input} type="number" min="0" step="0.01" value={rebuyFee} onChange={(e) => setRebuyFee(e.target.value)} required />
                </div>
              </div>

              <h3>Participants</h3>
              <p style={styles.muted}>Selecciona els jugadors que participaran.</p>
              {players.map((player) => (
                <label key={player.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 0" }}>
                  <input type="checkbox" checked={selectedPlayers.includes(player.id)} onChange={() => togglePlayer(player.id)} />
                  {player.name}
                </label>
              ))}
              {!players.length && <p style={styles.muted}>Primer has d'afegir jugadors.</p>}

              <button style={{ ...styles.button, marginTop: 18 }} disabled={busy || players.length < 2}>
                {busy ? "Guardant..." : "Crear partida"}
              </button>
            </form>
          </section>
        )}

        <p style={{ ...styles.muted, textAlign: "center", marginTop: 28 }}>Poker Club · Dades desades al núvol</p>
      </div>
    </main>
  );
}
