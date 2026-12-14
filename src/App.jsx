
import React, { useEffect, useState } from "react";
import { supabase } from "./supabase";

const S = {
  page: { minHeight: "100vh", background: "#101411", color: "#f3f5f3", fontFamily: "Inter,Arial,sans-serif", padding: "28px 18px" },
  wrap: { maxWidth: 1100, margin: "0 auto" },
  panel: { background: "#1b211d", border: "1px solid #303a33", borderRadius: 14, padding: 20, marginBottom: 18 },
  input: { width: "100%", boxSizing: "border-box", padding: 11, marginTop: 6, borderRadius: 8, border: "1px solid #465148", background: "#101612", color: "white", fontSize: 15 },
  button: { padding: "11px 16px", borderRadius: 8, border: 0, background: "#b9f36b", color: "#17200f", fontWeight: 700, cursor: "pointer" },
  secondary: { padding: "10px 14px", borderRadius: 8, border: "1px solid #465148", background: "transparent", color: "white", cursor: "pointer" },
  muted: { color: "#a5b0a7", fontSize: 14 },
  label: { display: "block", fontSize: 14, marginTop: 10 },
};

const money = (n) => Number(n || 0).toFixed(2) + " €";

export default function App() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [tab, setTab] = useState("games");
  const [players, setPlayers] = useState([]);
  const [games, setGames] = useState([]);
  const [playerName, setPlayerName] = useState("");

  const [gameName, setGameName] = useState("");
  const [gameDate, setGameDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [entryFee, setEntryFee] = useState("10");
  const [rebuyFee, setRebuyFee] = useState("10");
  const [selectedPlayers, setSelectedPlayers] = useState([]);

  const [currentGame, setCurrentGame] = useState(null);
  const [gameRows, setGameRows] = useState([]);
  const [savedRows, setSavedRows] = useState([]);

  const [payments, setPayments] = useState([]);
  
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

    const [p, g] = await Promise.all([
      supabase.from("players").select("*").eq("active", true).order("name"),
      supabase.from("games").select("*").order("played_at", { ascending: false }),
    ]);

    if (p.error) setError(p.error.message);
    else setPlayers(p.data || []);

    if (g.error) setError(g.error.message);
    else setGames(g.data || []);

    setBusy(false);
  }

  async function login(e) {
  e.preventDefault();
  setBusy(true);
  setError("");

  const { data, error } = await supabase.auth.signInWithPassword({
    email: "adampeig2002@gmail.com",
    password,
  });

  if (error) setError("Contrasenya incorrecta.");
  else setSession(data.session);

  setBusy(false);
}

  async function logout() {
    await supabase.auth.signOut();
    setSession(null);
    setCurrentGame(null);
    setPlayers([]);
    setGames([]);
  }

  async function addPlayer(e) {
    e.preventDefault();
    if (!playerName.trim()) return;
    setBusy(true);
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
    const { error } = await supabase.from("players").update({ active: false }).eq("id", id);
    if (error) setError(error.message);
    else await loadData();
  }

  function togglePlayer(id) {
    setSelectedPlayers((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
    );
  }

  async function createGame(e) {
    e.preventDefault();
    if (!gameName.trim()) return setError("Posa un nom a la partida.");
    if (selectedPlayers.length < 2) return setError("Selecciona com a mínim dos jugadors.");
    if (Number(entryFee) < 0 || Number(rebuyFee) < 0) return setError("Els imports no poden ser negatius.");

    setBusy(true);
    setError("");

    const { data: game, error: gameError } = await supabase
      .from("games")
      .insert({
        name: gameName.trim(),
        played_at: gameDate,
        entry_fee: Number(entryFee),
        rebuy_fee: Number(rebuyFee),
        status: "open",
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

    const { error: participantsError } = await supabase.from("game_players").insert(rows);

    if (participantsError) {
      setError("Partida creada, però no s'han pogut afegir els participants: " + participantsError.message);
    } else {
      setGameName("");
      setSelectedPlayers([]);
      await loadData();
      await openGame(game);
    }
    setBusy(false);
  }

  async function openGame(game) {
    setBusy(true);
    setError("");

    const { data: rows, error } = await supabase
      .from("game_players")
      .select("*")
      .eq("game_id", game.id);

    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }

    

    const playerIds = (rows || []).map((r) => r.player_id);
    const { data: names, error: namesError } = await supabase
      .from("players")
      .select("id,name")
      .in("id", playerIds);

    if (namesError) {
      setError(namesError.message);
      setBusy(false);
      return;
    }

    const nameMap = Object.fromEntries((names || []).map((p) => [p.id, p.name]));
    const enriched = (rows || []).map((r) => ({
      ...r,
      player_name: nameMap[r.player_id] || "Jugador",
    }));

   const { data: paymentData, error: paymentError } = await supabase
  .from("payments")
  .select("*")
  .eq("session_id", game.id);

if (paymentError) {
  setError(paymentError.message);
  setBusy(false);
  return;
}

setCurrentGame(game);
setGameRows(enriched);
setSavedRows(enriched);
setPayments(paymentData || []);
setTab("detail");
setBusy(false);
  }
async function deleteGame(game) {
  if (!window.confirm(`Segur que vols eliminar "${game.name}" i tots els seus Bizums?`)) return;

  setBusy(true);
  setError("");

  try {
    const { error: paymentError } = await supabase
      .from("payments")
      .delete()
      .eq("session_id", game.id);

    if (paymentError) throw paymentError;

    const { error: playersError } = await supabase
      .from("game_players")
      .delete()
      .eq("game_id", game.id);

    if (playersError) throw playersError;

    const { error: gameError } = await supabase
      .from("games")
      .delete()
      .eq("id", game.id);

    if (gameError) throw gameError;

    setGames((current) => current.filter((g) => g.id !== game.id));
    alert("Partida eliminada correctament!");
  } catch (error) {
    setError(error.message);
  } finally {
    setBusy(false);
  }
}
  function changeRow(id, field, value) {
    setGameRows((current) =>
      current.map((r) => r.id === id ? { ...r, [field]: value } : r)
    );
  }

  function investment(row) {
  if (!currentGame) return 0;

  return Number(row.buyins || 0) * Number(currentGame.entry_fee || 0)
    + Number(row.rebuys || 0) * Number(currentGame.rebuy_fee || 0);
}

  function balance(row) {
    return Number(row.cashout || 0) - investment(row);
  }
  
function adjustCashouts() {
  const differenceCents = Math.round(
    (totalInvested - totalCashout) * 100
  );

  if (differenceCents === 0) return;

  const count = gameRows.length;
  if (count === 0) return;

  const baseAdjustment = Math.trunc(differenceCents / count);
  const extraCents = Math.abs(differenceCents % count);

  const adjustedRows = gameRows.map((row, index) => {
    const currentCents = Math.round(Number(row.cashout || 0) * 100);
    const extra = index < extraCents
      ? Math.sign(differenceCents)
      : 0;

    return {
      ...row,
      cashout: (currentCents + baseAdjustment + extra) / 100
    };
  });

  if (adjustedRows.some(row => row.cashout < 0)) {
    setError("L'ajust faria que algun cashout fos negatiu. Cal revisar els imports manualment.");
    return;
  }

  const average = Math.abs(differenceCents / count / 100);

  const confirmed = window.confirm(
    `Vols repartir la diferència de ${money(Math.abs(differenceCents / 100))} entre els ${count} jugadors?\\n\\n` +
    `Ajust aproximat per jugador: ${money(average)}\\n\\n` +
    `Els cashouts s'actualitzaran a la pantalla. Després hauràs de prémer "Desar resultats".`
  );

  if (!confirmed) return;

  setGameRows(adjustedRows);
  setError("");
}

function calculateTransfers() {
  const debtors = gameRows
    .map((row) => ({
      id: row.player_id,
      name: row.player_name,
      amount: Math.round(-balance(row) * 100),
    }))
    .filter((p) => p.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const creditors = gameRows
    .map((row) => ({
      id: row.player_id,
      name: row.player_name,
      amount: Math.round(balance(row) * 100),
    }))
    .filter((p) => p.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const transfers = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].amount, creditors[j].amount);

    transfers.push({
      from_player_id: debtors[i].id,
      to_player_id: creditors[j].id,
      amount: amount / 100,
      from_name: debtors[i].name,
      to_name: creditors[j].name,
    });

    debtors[i].amount -= amount;
    creditors[j].amount -= amount;

    if (debtors[i].amount === 0) i++;
    if (creditors[j].amount === 0) j++;
  }

  return transfers;
}
  const totalInvested = gameRows.reduce((sum, r) => sum + investment(r), 0);
  const totalCashout = gameRows.reduce((sum, r) => sum + Number(r.cashout || 0), 0);
  const difference = totalCashout - totalInvested;
  const isBalanced = Math.abs(difference) < 0.01;

 
async function saveResults() {
  setBusy(true);
  setError("");

  try {
    for (const row of gameRows) {
      const buyins = Number(row.buyins);
      const rebuys = Number(row.rebuys);
      const cashout = Number(row.cashout);

      if (
        !Number.isInteger(buyins) || buyins < 0 ||
        !Number.isInteger(rebuys) || rebuys < 0 ||
        !Number.isFinite(cashout) || cashout < 0
      ) {
        setError("Revisa les entrades, recompras i cashouts. No poden ser negatius.");
        return;
      }

      const { error } = await supabase
        .from("game_players")
        .update({
          buyins,
          rebuys,
          cashout
        })
        .eq("id", row.id)
        .eq("game_id", currentGame.id);

      if (error) throw error;
    }

    setSavedRows(gameRows);
    alert("Resultats desats correctament!");

  } catch (error) {
    setError(error.message);
  } finally {
    setBusy(false);
  }
}

    
async function generatePayments() {
  if (!isBalanced) {
    setError("Els comptes han de quadrar abans de generar els Bizums.");
    return;
  }

  if (payments.length > 0) {
    setError("Ja hi ha Bizums generats per aquesta partida.");
    return;
  }

  setBusy(true);
  setError("");

  const transfers = calculateTransfers();

  if (transfers.length === 0) {
    setError("No hi ha cap transferència pendent de generar.");
    setBusy(false);
    return;
  }

 const rows = transfers.map((t) => ({
  session_id: currentGame.id,
  from_player_id: t.from_player_id,
  to_player_id: t.to_player_id,
  amount: t.amount,
  paid_at: null,
}));

  const { data, error } = await supabase
    .from("payments")
    .insert(rows)
    .select("*");

  if (error) {
    setError(error.message);
  } else {
    setPayments(data || []);
    alert("Bizums generats correctament!");
  }

  setBusy(false);
}

async function markPaymentPaid(payment) {
  const newPaidAt = payment.paid_at
    ? null
    : new Date().toISOString();

  const { data, error } = await supabase
    .from("payments")
    .update({ paid_at: newPaidAt })
    .eq("id", payment.id)
    .select()
    .single();

  if (error) {
    setError(error.message);
  } else {
    setPayments((current) =>
      current.map((p) => p.id === payment.id ? data : p)
    );
  }
}


  if (checking) {
    return <main style={S.page}>Carregant Poker Club...</main>;
  }

  if (!session) {
    return (
      <main style={{ ...S.page, display: "grid", placeItems: "center" }}>
        <form onSubmit={login} style={{ ...S.panel, width: "min(390px,100%)", boxSizing: "border-box" }}>
          <div style={{ color: "#b9f36b", letterSpacing: 3, fontWeight: 800 }}>MENORKITA POKER NIGHTS ♠</div>
          <h1>Benvingut!</h1>
          <p style={S.muted}>Inicia sessió per entrar al club.</p>
          <label style={S.label}>Contrasenya</label>
          <input style={S.input} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          {error && <p style={{ color: "#ff8989" }}>{error}</p>}
          <button style={{ ...S.button, width: "100%" }} disabled={busy}>
            {busy ? "Entrant..." : "Entrar al club"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main style={S.page}>
      <div style={S.wrap}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 28 }}>
          <div>
            <div style={{ color: "#b9f36b", letterSpacing: 3, fontSize: 12, fontWeight: 800 }}>MENORKITA</div>
<h1 style={{ margin: "6px 0" }}>Poker Nights ♠</h1>
            <p style={S.muted}>Partides, jugadors i comptes clars.</p>
          </div>
          <button style={S.secondary} onClick={logout}>Sortir</button>
        </header>

        <nav style={{ display: "flex", gap: 9, marginBottom: 20, flexWrap: "wrap" }}>
          <button style={tab === "games" ? S.button : S.secondary} onClick={() => { setTab("games"); setCurrentGame(null); }}>Partides</button>
          <button style={tab === "new" ? S.button : S.secondary} onClick={() => { setTab("new"); setCurrentGame(null); }}>Nova partida</button>
          <button style={tab === "players" ? S.button : S.secondary} onClick={() => { setTab("players"); setCurrentGame(null); }}>Jugadors</button>
        </nav>

        {error && (
          <div style={{ ...S.panel, color: "#ff9999" }}>
            {error}
            <button style={{ ...S.secondary, marginLeft: 12 }} onClick={() => setError("")}>Tancar</button>
          </div>
        )}

        {tab === "games" && (
          <section style={S.panel}>
            <h2>Partides registrades</h2>
            <p style={S.muted}>{games.length} partides · {players.length} jugadors actius</p>
            {busy && <p style={S.muted}>Carregant...</p>}
            {!games.length && <p style={S.muted}>Encara no hi ha cap partida.</p>}
            {games.map((game) => (
              <div key={game.id} style={{ borderTop: "1px solid #354037", padding: "15px 0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <div>
                  <strong>{game.name}</strong>
                  <div style={S.muted}>{game.played_at} · Entrada: {money(game.entry_fee)} · Recompra: {money(game.rebuy_fee)}</div>
                  <div style={{ color: "#b9f36b", fontSize: 13, marginTop: 4 }}>{game.status}</div>
                </div>
<div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
  <button
    style={S.button}
    onClick={() => openGame(game)}
  >
    Obrir partida →
  </button>

  <button
    style={S.secondary}
    disabled={busy}
    onClick={() => {
      if (window.confirm(
        `Segur que vols esborrar la partida "${game.name}"? Aquesta acció no es pot desfer.`
      )) {
        deleteGame(game);
      }
    }}
  >
    🗑️ Eliminar
  </button>
</div>              </div>
            ))}
          </section>
        )}

        {tab === "detail" && currentGame && (
          <>
            <section style={S.panel}>
              <button style={S.secondary} onClick={() => { setTab("games"); setCurrentGame(null); }}>← Tornar a partides</button>
              <h2 style={{ fontSize: 28, marginBottom: 4 }}>{currentGame.name}</h2>
              <p style={S.muted}>{currentGame.played_at} · Entrada {money(currentGame.entry_fee)} · Recompra {money(currentGame.rebuy_fee)}</p>
              <h3>Resultats dels jugadors</h3>
              <p style={S.muted}>Modifica les entrades, recompras i diners retirats al final de la partida.</p>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 650 }}>
                  <thead>
                    <tr style={{ textAlign: "left", color: "#a5b0a7", fontSize: 13 }}>
                      <th style={{ padding: 10 }}>Jugador</th>
                      <th style={{ padding: 10 }}>Entrades</th>
                      <th style={{ padding: 10 }}>Recompres</th>
                      <th style={{ padding: 10 }}>Invertit</th>
                      <th style={{ padding: 10 }}>Cashout (€)</th>
                      <th style={{ padding: 10 }}>Balanç</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gameRows.map((row) => {
                      const b = balance(row);
                      return (
                        <tr key={row.id} style={{ borderTop: "1px solid #354037" }}>
                          <td style={{ padding: 10, fontWeight: 700 }}>{row.player_name}</td>
                          <td style={{ padding: 8 }}>
                            <input style={{ ...S.input, width: 75, margin: 0 }} type="number" min="0" step="1" value={row.buyins} onChange={(e) => changeRow(row.id, "buyins", e.target.value)} />
                          </td>
                          <td style={{ padding: 8 }}>
                            <input style={{ ...S.input, width: 75, margin: 0 }} type="number" min="0" step="1" value={row.rebuys} onChange={(e) => changeRow(row.id, "rebuys", e.target.value)} />
                          </td>
                          <td style={{ padding: 10, whiteSpace: "nowrap" }}>{money(investment(row))}</td>
                          <td style={{ padding: 8 }}>
                            <input style={{ ...S.input, width: 110, margin: 0 }} type="number" min="0" step="0.01" value={row.cashout} onChange={(e) => changeRow(row.id, "cashout", e.target.value)} />
                          </td>
                          <td style={{ padding: 10, whiteSpace: "nowrap", color: b > 0 ? "#b9f36b" : b < 0 ? "#ff8989" : "white", fontWeight: 700 }}>
                            {b > 0 ? "+" : ""}{money(b)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section style={S.panel}>
              <h3>Resum econòmic</h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 14 }}>
                <div><p style={S.muted}>Total invertit</p><h2>{money(totalInvested)}</h2></div>
                <div><p style={S.muted}>Total cashout</p><h2>{money(totalCashout)}</h2></div>
                <div><p style={S.muted}>Diferència</p><h2 style={{ color: isBalanced ? "#b9f36b" : "#ff8989" }}>{money(difference)}</h2></div>
              </div>

              {isBalanced ? (
                <p style={{ color: "#b9f36b" }}>✓ Els comptes quadren. El total retirat coincideix amb el total invertit.</p>
              ) : (
                <p style={{ color: "#ff8989" }}>⚠ Els comptes encara no quadren. Ajusta els cashouts fins que la diferència sigui 0,00 €.</p>
             
)}


<button style={S.button} disabled={busy} onClick={saveResults}>

                {busy ? "Desant..." : "Desar resultats"}
              </button>
              <p style={S.muted}>Els canvis només es guarden quan prems aquest botó.</p>
            </section>
           

            {/* PANELL DE BIZUMS */}
            <section style={S.panel}>
              <h3>💸 Liquidació de Bizums</h3>
              <p style={S.muted}>
                Transferències d'aquesta partida.
              </p>

              {payments.length === 0 ? (
                <>
                  <p style={S.muted}>Encara no s'han generat els Bizums.</p>
                  {!isBalanced && (
  <div style={{ marginBottom: 16 }}>
    <p style={{ color: "#ff8989" }}>
      Els cashouts no quadren. Reparteix la diferència entre tots els jugadors.
    </p>

    <button
      style={S.button}
      disabled={busy}
      onClick={adjustCashouts}
    >
      Repartir diferència entre tots els jugadors
    </button>
  </div>
)}
                  <button
                    style={S.button}
                    disabled={busy || !isBalanced}
                    onClick={generatePayments}
                  >
                    Generar Bizums automàticament
                  </button>
                  {!isBalanced && (
                    <p style={{ color: "#ff8989" }}>
                      Primer has de quadrar els cashouts.
                    </p>
                  )}
                </>
              ) : (
                <>
                  {payments.map((payment) => {
                    const from = gameRows.find(
                      (r) => r.player_id === payment.from_player_id
                    );
                    const to = gameRows.find(
                      (r) => r.player_id === payment.to_player_id
                    );
                    const paid = Boolean(payment.paid_at);

                    return (
                      <div
                        key={payment.id}
                        style={{
                          borderTop: "1px solid #354037",
                          padding: "15px 0",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 12,
                          flexWrap: "wrap",
                        }}
                      >
                        <div>
                          <strong>{from?.player_name || "Jugador"}</strong>
                          <span style={S.muted}> paga a </span>
                          <strong>{to?.player_name || "Jugador"}</strong>
                          <div style={{ fontSize: 20, fontWeight: 800, marginTop: 5 }}>
                            {money(payment.amount)}
                          </div>
                          <span style={{
                            color: paid ? "#b9f36b" : "#f2c66d",
                            fontSize: 13
                          }}>
                            {paid ? "✓ Pagat" : "● Pendent"}
                          </span>
                        </div>

                       <button
  style={paid ? S.secondary : S.button}
  disabled={busy}
  onClick={() => markPaymentPaid(payment)}
>
  {paid ? "Desfer pagament" : "Marcar com a pagat"}
</button>
                      </div>
                    );
                  })}

                  <div style={{ borderTop: "1px solid #354037", paddingTop: 15 }}>
                    <strong>
                      {payments.filter((p) => p.paid_at).length} de {payments.length} Bizums pagats
                    </strong>
                    <p style={S.muted}>
                      Total: {money(payments.reduce((s, p) => s + Number(p.amount), 0))}
                    </p>
                  </div>
                </>
              )}
            </section>
          </>
        )}


        {tab === "players" && (
          <section style={S.panel}>
            <h2>Jugadors</h2>
            <form onSubmit={addPlayer}>
              <label style={S.label}>Afegir jugador</label>
              <div style={{ display: "flex", gap: 9 }}>
                <input style={{ ...S.input, marginBottom: 0 }} value={playerName} onChange={(e) => setPlayerName(e.target.value)} placeholder="Nom del jugador" />
                <button style={S.button} disabled={busy}>Afegir</button>
              </div>
            </form>
            <div style={{ marginTop: 20 }}>
              {players.map((p) => (
                <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderTop: "1px solid #354037" }}>
                  <strong>{p.name}</strong>
                  <button style={S.secondary} onClick={() => removePlayer(p.id)}>Desactivar</button>
                </div>
              ))}
              {!players.length && <p style={S.muted}>Encara no hi ha jugadors.</p>}
            </div>
          </section>
        )}

        {tab === "new" && (
          <section style={S.panel}>
            <h2>Crear partida</h2>
            <form onSubmit={createGame}>
              <label style={S.label}>Nom de la partida</label>
              <input style={S.input} value={gameName} onChange={(e) => setGameName(e.target.value)} placeholder="Ex. Poker de dissabte" required />
              <label style={S.label}>Data</label>
              <input style={S.input} type="date" value={gameDate} onChange={(e) => setGameDate(e.target.value)} required />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={S.label}>Preu entrada (€)</label>
                  <input style={S.input} type="number" min="0" step="0.01" value={entryFee} onChange={(e) => setEntryFee(e.target.value)} required />
                </div>
                <div>
                  <label style={S.label}>Preu recompra (€)</label>
                  <input style={S.input} type="number" min="0" step="0.01" value={rebuyFee} onChange={(e) => setRebuyFee(e.target.value)} required />
                </div>
              </div>
              <h3>Participants</h3>
              <p style={S.muted}>Selecciona els jugadors que participaran.</p>
              {players.map((p) => (
                <label key={p.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 0" }}>
                  <input type="checkbox" checked={selectedPlayers.includes(p.id)} onChange={() => togglePlayer(p.id)} />
                  {p.name}
                </label>
              ))}
              {!players.length && <p style={S.muted}>Primer has d'afegir jugadors.</p>}
              <button style={{ ...S.button, marginTop: 18 }} disabled={busy || players.length < 2}>
                {busy ? "Guardant..." : "Crear partida"}
              </button>
            </form>
          </section>
        )}

        <p style={{ ...S.muted, textAlign: "center", marginTop: 28 }}>Menorkita Poker Nights · Dades desades al núvol</p>
      </div>
    </main>
  );
}
